import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import catalog from './audit-catalog.cjs';
import reportFormat from './report-format.cjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class WICKScanner {
    constructor() {
        this.browser = null;
        this.context = null;
        this.page = null;
        this.auditTrail = [];   // the steps as the audit builds them (the old layout: selector, htmlSnippet, issueText, legend on every element)
        this.elementTable = new reportFormat.ElementTable();   // gives every distinct element one id for the whole session (see report-format.cjs)
        this.lastSnapshot = [];
        this.stepCounter = 0;
        this.auditDictionary = {};
        this.topLevelMetadata = {
            timestamp: new Date().toISOString(),
            global_summary: { Critical: 0, Serious: 0, Moderate: 0, Minor: 0, Manual: 0, Informative: 0 }
        };
    }

    async init(options = {}) {
        this.browser = await chromium.launch({ headless: !options.interactive });
        const viewportWidth = options.width || 1280;
        const viewportHeight = options.height || 800;

        const contextOpts = {
            viewport: { width: viewportWidth, height: viewportHeight },
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        };
        
        if (options.authState && fs.existsSync(options.authState)) {
            contextOpts.storageState = options.authState;
        }
        
        this.context = await this.browser.newContext(contextOpts);
        await this.context.addInitScript("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})");
        this.page = await this.context.newPage();
    }

    async navigateSafely(url, timeout = 45000) {
        await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout });
        try {
            await this.page.waitForLoadState('networkidle', { timeout: 8000 });
        } catch (e) {
            console.error('[Audit] Background network activity still active after 8s; proceeding with DOM evaluation...');
        }
    }

    async executeStep(step) {
        switch (step.action) {
            case 'fill':
                await this.page.fill(step.target, step.value ?? '');
                break;
            case 'select':
                await this.page.selectOption(step.target, step.value ?? '');
                break;
            case 'click':
                await this.page.click(step.target);
                break;
            case 'hover':
                await this.page.hover(step.target);
                break;
            case 'press': {
                const key = step.value || 'Enter';
                if (!step.target || step.target.toLowerCase() === 'active') {
                    await this.page.keyboard.press(key);
                } else {
                    await this.page.press(step.target, key);
                }
                break;
            }
            case 'wait':
                if (/^\d+$/.test(step.target)) {
                    await this.page.waitForTimeout(parseInt(step.target, 10));
                } else {
                    await this.page.waitForSelector(step.target, { timeout: 15000 });
                }
                break;
            default:
                throw new Error(`Unknown step action: "${step.action}". Supported actions: click, fill, select, press, hover, wait.`);
        }
    }

    async authenticate(loginUrl, steps = []) {
        if (!loginUrl || steps.length === 0) return;
        console.error(`[Auth] Navigating to ${loginUrl}...`);
        await this.navigateSafely(loginUrl);

        for (const step of steps) {
            await this.executeStep(step);
        }

        try {
            await this.page.waitForURL((currentUrl) => currentUrl.href !== loginUrl, { timeout: 8000 });
        } catch (e) {
            await this.page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
        }
        console.error('[Auth] Login sequence complete.');
    }

    // Persists the current session (cookies + localStorage) as a standard Playwright storageState file, which can be
    // reloaded later with `-a` / `authState` or by Playwright and `agent-browser`.
    // An EMPTY session (e.g. a login that failed) is not written, so a good existing file is never replaced by a
    // logged-out one. The file holds live session cookies, so it is created owner-only where the OS supports it.
    // Returns { saved, path, cookies, origins }; callers decide how to report it (the MCP server must not write to stdout).
    async saveAuthState(filePath) {
        const resolved = path.resolve(filePath);
        const state = await this.context.storageState();
        const cookies = state.cookies.length;
        const origins = state.origins.length;
        if (cookies === 0 && origins === 0) return { saved: false, path: resolved, cookies, origins };

        fs.mkdirSync(path.dirname(resolved), { recursive: true });
        fs.writeFileSync(resolved, JSON.stringify(state, null, 2), { mode: 0o600 });
        try { fs.chmodSync(resolved, 0o600); } catch (e) { /* best effort (e.g. Windows) */ }
        return { saved: true, path: resolved, cookies, origins };
    }

    async authenticateWithScript(scriptPath) {
        console.error(`[Auth] Executing custom login script: ${scriptPath}`);
        const fullPath = path.resolve(process.cwd(), scriptPath);
        const moduleUrl = process.platform === 'win32' ? `file://${fullPath.replace(/\\/g, '/')}` : fullPath;
        
        const customAuth = await import(moduleUrl);
        await customAuth.default(this.page);
        console.error('[Auth] Custom login script complete.');
    }

    // Where the audit engine files are. Installed from npm, build.js has put them in a core/ folder next to this file.
    // In a repository checkout, fall back to the root /core. Fails loudly instead of letting every frame fail quietly,
    // which would produce a report that says "no issues" on every page.
    resolveCorePath() {
        return catalog.findCorePath(__dirname);   // shared with the audit list (audit-catalog.cjs)
    }

    async injectCore(frameOrPage) {
        const corePath = this.resolveCorePath();
        await frameOrPage.addScriptTag({ content: fs.readFileSync(path.join(corePath, 'shared-utils.js'), 'utf-8') });
        await frameOrPage.addScriptTag({ content: fs.readFileSync(path.join(corePath, 'a11y-config.js'), 'utf-8') });
        await frameOrPage.addScriptTag({ content: fs.readFileSync(path.resolve(__dirname, './cli-adapter.js'), 'utf-8') });
    }

    async extractAllFrames(filters = {}) {
        const mergedAudits = new Map();
        const frames = this.page.frames();
        
        const requestedAudits = filters.requestedAudits || [];
        const wcagVersions = filters.wcagVersions || [];
        const wcagLevels = filters.wcagLevels || [];
        
        this.resolveCorePath();   // throws a clear error if the engine files are missing (see resolveCorePath)

        // Inject everywhere first, so every frame can already receive the iframe numbering its parent posts while running
        const injected = [];
        for (const frame of frames) {
            try { await this.injectCore(frame); injected.push(true); } catch (e) { injected.push(false); }
        }

        for (let i = 0; i < frames.length; i++) {
            const frame = frames[i];
            if (!injected[i]) continue;
            try {
                // Top document: no prefix. Child frames: null = use the prefix/depth the parent posted (same numbering as the extension)
                const prefix = i === 0 ? "" : null;
                const depth = i === 0 ? 0 : null;
                
                const frameResults = await frame.evaluate(async ([audits, pref, dep, versions, levels]) => {
                    await new Promise((r) => setTimeout(r, 0));   // let the parent's postMessage arrive first
                    return window.A11yCliAdapter ? window.A11yCliAdapter.run(audits, pref, dep, versions, levels) : [];
                }, [requestedAudits, prefix, depth, wcagVersions, wcagLevels]);
                
                for (const audit of frameResults) {
                    if (!mergedAudits.has(audit.auditId)) {
                        mergedAudits.set(audit.auditId, audit);
                    } else {
                        mergedAudits.get(audit.auditId).elements.push(...audit.elements);
                    }
                }
            } catch (e) {
                // Ignore cross-origin execution context errors
            }
        }
        return Array.from(mergedAudits.values());
    }

    buildHierarchy(unifiedSnapshot, countKey) {
        const hierarchy = {};
        for (const audit of unifiedSnapshot) {
            if (!audit.elements || audit.elements.length === 0) continue; // Ensure empty arrays are not added to JSON

            if (!hierarchy[audit.tab]) hierarchy[audit.tab] = {};
            if (!hierarchy[audit.tab][audit.category]) hierarchy[audit.tab][audit.category] = [];
            
            const entry = {
                auditId: audit.auditId,
                audit: audit.auditLabel,
                severity: audit.severity
            };

            if (countKey) {
                entry[countKey] = audit.elements.length;
            }

            entry.elements = audit.elements;

            hierarchy[audit.tab][audit.category].push(entry);
        }
        return hierarchy;
    }

    calculateHealthScores(unifiedSnapshot) {
        const scores = { Critical: 0, Serious: 0, Moderate: 0, Minor: 0, Manual: 0, Informative: 0 };
        for (const audit of unifiedSnapshot) {
            const rawSev = audit.severity || 'Informative';
            const sev = rawSev.charAt(0).toUpperCase() + rawSev.slice(1).toLowerCase();
            if (scores[sev] !== undefined) {
                scores[sev] += audit.elements.length;
            }
        }
        return scores;
    }

    async generateStepData(interactionObj, filters, includeScreenshot, screenshotQuality = 70) {
        const startTime = performance.now();
        const currentSnapshot = await this.extractAllFrames(filters);
        const executionTimeMs = Math.round(performance.now() - startTime);

        let focusOrderState = null;
        const currentStandardSnapshot = [];

        // 1. Intercept i-focus-order and build the dictionary
        for (const audit of currentSnapshot) {
            if (!this.auditDictionary[audit.auditId] && audit.info) {
                this.auditDictionary[audit.auditId] = {
                    auditLabel: audit.auditLabel,
                    info: audit.info
                };
            }

            if (audit.auditId === 'i-focus-order') {
                focusOrderState = {
                    auditId: audit.auditId,
                    audit: audit.auditLabel,
                    totalElems: audit.elements.length,
                    elements: audit.elements
                };
            } else {
                currentStandardSnapshot.push(audit);
            }
        }

        let screenshotBase64 = null;
        if (includeScreenshot) {
            const parsedQuality = Number.isFinite(Number(screenshotQuality)) ? Number(screenshotQuality) : 70;
            const quality = Math.min(100, Math.max(1, Math.round(parsedQuality)));
            const buffer = await this.page.screenshot({ type: 'jpeg', quality });
            screenshotBase64 = buffer.toString('base64');
        }

        // 2. Fix Double-Counting: Overwrite global_summary with the current active DOM state
        const healthScores = this.calculateHealthScores(currentStandardSnapshot);
        this.topLevelMetadata.global_summary = { ...healthScores };

        const diffedNew = [];
        const diffedResolved = [];

        // 3. Strict Delta-Diffing using Unique Hashes
        if (this.lastSnapshot.length === 0) {
            for (const audit of currentStandardSnapshot) {
                if (audit.elements.length > 0) diffedNew.push(audit);
            }
        } else {
            for (const currAudit of currentStandardSnapshot) {
                const baseAudit = this.lastSnapshot.find(a => a.auditId === currAudit.auditId) || { elements: [] };
                
                // Identity = selector + issue text + occurrence number, so elements that share one selector (e.g. duplicate ids)
                // are counted one by one: going from 2 to 3 of them reports 1 new, not 0.
                const keyed = (elements) => {
                    const seen = new Map();
                    return elements.map(el => {
                        const base = `${el.selector}|${el.issueText}`;
                        const n = (seen.get(base) || 0) + 1;
                        seen.set(base, n);
                        return { el, key: `${base}#${n}` };
                    });
                };
                const baseKeyed = keyed(baseAudit.elements);
                const currKeyed = keyed(currAudit.elements);
                const baseSet = new Set(baseKeyed.map(x => x.key));
                const currSet = new Set(currKeyed.map(x => x.key));

                const newElems = currKeyed.filter(x => !baseSet.has(x.key)).map(x => x.el);
                if (newElems.length > 0) {
                    diffedNew.push({ ...currAudit, elements: newElems });
                }

                const resolvedElems = baseKeyed.filter(x => !currSet.has(x.key)).map(x => x.el);
                if (resolvedElems.length > 0) {
                    diffedResolved.push({ ...currAudit, elements: resolvedElems });
                }
            }
            
            for (const baseAudit of this.lastSnapshot) {
                if (!currentStandardSnapshot.find(a => a.auditId === baseAudit.auditId)) {
                    if (baseAudit.elements.length > 0) {
                        diffedResolved.push({ ...baseAudit, elements: baseAudit.elements });
                    }
                }
            }
        }

        const pageStateMaps = {};
        if (focusOrderState) {
            pageStateMaps.focus_order = focusOrderState;
        }

        const logEntry = {
            step: ++this.stepCounter,
            interaction: interactionObj,
            url: this.page.url(),
            execution_time_ms: executionTimeMs,
            screenshot_base64: screenshotBase64 || undefined,   // only present when -s / includeScreenshot is on (omitted otherwise, to keep the JSON small)
            health_scores: healthScores,
            page_state_maps: Object.keys(pageStateMaps).length > 0 ? pageStateMaps : undefined,
            new_findings: this.buildHierarchy(diffedNew, 'totalElemsNew'),
            resolved_findings: this.buildHierarchy(diffedResolved, 'totalElemsResolved')
        };

        // Note: Only the standard (non-focus-order) snapshot is cached for the next step's diff
        this.lastSnapshot = currentStandardSnapshot; 
        this.auditTrail.push(logEntry);
        return logEntry;
    }

    async runBaseline(url, filters = {}, includeScreenshot = false, timingOpts = {}, screenshotQuality = 70) {
        if (this.page.url() !== url) {
            await this.navigateSafely(url);
        }

        if (timingOpts.waitForSelector) {
            console.error(`[Audit] Waiting for selector: ${timingOpts.waitForSelector}...`);
            await this.page.waitForSelector(timingOpts.waitForSelector, { timeout: 15000 });
        }

        if (timingOpts.waitMs && timingOpts.waitMs > 0) {
            console.error(`[Audit] Waiting ${timingOpts.waitMs}ms for SPA hydration...`);
            await this.page.waitForTimeout(timingOpts.waitMs);
        }
        
        console.error('[Audit] Smooth scrolling to trigger lazy-loaded content...');
        await this.page.evaluate(async () => {
            await new Promise((resolve) => {
                let totalHeight = 0;
                const distance = 250;
                const timer = setInterval(() => {
                    const scrollHeight = document.body.scrollHeight;
                    window.scrollBy(0, distance);
                    totalHeight += distance;
                    if (totalHeight >= scrollHeight - window.innerHeight) {
                        clearInterval(timer);
                        resolve();
                    }
                }, 100);
            });
        });
        
        await this.page.waitForTimeout(1500);
        await this.page.evaluate(() => window.scrollTo(0, 0));

        return await this.generateStepData(
            { action: "navigate", selector: "Initial Page Load" }, 
            filters, 
            includeScreenshot,
            screenshotQuality
        );
    }

    async interactAndAudit(step, filters = {}, includeScreenshot = false, screenshotQuality = 70) {
        if (!this.page) throw new Error("Browser not initialized.");

        const waitForAuditComplete = this.page.evaluate(() => {
            return new Promise(resolve => {
                document.addEventListener('wick-audit-complete', resolve, { once: true });
                setTimeout(resolve, 2500); 
            });
        }).catch(() => {});

        await this.executeStep(step);
        await this.page.waitForLoadState('domcontentloaded').catch(() => {});
        await waitForAuditComplete;

        const interactionObj = {
            action: step.action,
            selector: step.target || 'active'
        };
        if (step.value !== undefined) {
            interactionObj.value = step.value;
        }

        return await this.generateStepData(
            interactionObj, 
            filters, 
            includeScreenshot,
            screenshotQuality
        );
    }

    // The report in format 2: one element_table, and findings that point to it (see report-format.cjs)
    getAuditTrail() {
        return reportFormat.encodeReport({
            ...this.topLevelMetadata,
            audit_trail: this.auditTrail,
            audit_dictionary: this.auditDictionary
        }, this.elementTable);
    }

    // One step on its own in format 2, with the element_table entries it needs (the same ids as getAuditTrail uses)
    encodeStep(step) {
        return reportFormat.encodeStep(step, this.elementTable);
    }

    async close() {
        if (this.browser) await this.browser.close();
    }
}