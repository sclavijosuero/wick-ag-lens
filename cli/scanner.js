import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import catalog from './audit-catalog.cjs';
import reportFormat from './report-format.cjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// JPEG quality of the screenshots when none is given (-q / screenshotQuality). 50 keeps text readable at about a third less size than 70.
export const DEFAULT_SCREENSHOT_QUALITY = 50;

// How the scanner decides the page is ready to be audited (after a step, and after the page load).
//   The page is SETTLED when, for SETTLE_QUIET_MS in a row, (a) no relevant DOM change happened in any frame and (b) no network
//   request was in flight. The wait never exceeds a cap, so a page that never goes quiet (a ticking clock, a carousel) is audited
//   anyway, exactly as before: STEP_SETTLE_CAP_MS after a step, PAGE_SETTLE_CAP_MS after the page load. If requests are still in
//   flight at the cap, the wait goes on until they finish, up to the hard maximum.
export const SETTLE_QUIET_MS = 1250;
const STEP_SETTLE_CAP_MS = 2500;
const STEP_SETTLE_HARD_MAX_MS = 8000;
const PAGE_SETTLE_CAP_MS = 10000;
const PAGE_SETTLE_HARD_MAX_MS = 15000;
const SETTLE_POLL_MS = 50;
// Requests that count as "the page is still loading". Streams and sockets stay open on purpose and would block the wait for ever.
const SETTLE_REQUEST_TYPES = new Set(['document', 'stylesheet', 'image', 'font', 'script', 'xhr', 'fetch', 'other']);

// Runs in every document and frame (context.addInitScript): remembers when the DOM last changed. The observed changes are the
// ones the Chrome extension's observer watches (extension/content/content.js), so a page counts as "changing" in both.
const SETTLE_OBSERVER_SCRIPT = `(() => {
  if (window.__wickSettle) return;
  let last = performance.now();
  new MutationObserver(() => { last = performance.now(); }).observe(document, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'disabled', 'inert', 'aria-hidden', 'aria-expanded', 'open', 'data-state']
  });
  Object.defineProperty(window, '__wickSettle', { value: { quietMs: () => performance.now() - last } });
})();`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class WICKScanner {
    constructor() {
        this.browser = null;
        this.context = null;
        this.page = null;
        this.auditTrail = [];   // the steps as the audit builds them (the old layout: selector, htmlSnippet, issueText, legend on every element)
        this.elementTable = new reportFormat.ElementTable();   // gives every distinct element one id for the whole session (see report-format.cjs)
        this.lastSnapshot = [];
        this.inflight = new Set();          // requests that count for the settle wait (see SETTLE_REQUEST_TYPES)
        this.lastNetworkAt = Date.now();    // when a counted request last started or finished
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
        await this.context.addInitScript(SETTLE_OBSERVER_SCRIPT);
        this.page = await this.context.newPage();
        const counted = (r) => SETTLE_REQUEST_TYPES.has(r.resourceType());
        const finished = (r) => { if (this.inflight.delete(r)) this.lastNetworkAt = Date.now(); };
        this.page.on('request', (r) => { if (counted(r)) { this.inflight.add(r); this.lastNetworkAt = Date.now(); } });
        this.page.on('requestfinished', finished);
        this.page.on('requestfailed', finished);
    }

    // The shortest time any frame has been free of relevant DOM changes. A frame that cannot be asked (it is navigating) counts as
    // changing; a child frame that cannot be asked at all (for example it was just removed) is ignored.
    async domQuietMs() {
        const frames = this.page.frames();
        const quiet = await Promise.all(frames.map((frame, i) =>
            frame.evaluate(() => (window.__wickSettle ? window.__wickSettle.quietMs() : Infinity))
                .catch(() => (i === 0 ? 0 : Infinity))));
        return Math.min(...quiet);
    }

    // Waits until the page is settled (see SETTLE_QUIET_MS) or the cap is reached. Counted from the moment it is called, which is
    // right after the action: the time the action itself took is not part of the quiet window.
    async waitForSettle({ capMs = STEP_SETTLE_CAP_MS, hardMaxMs = STEP_SETTLE_HARD_MAX_MS } = {}) {
        const start = Date.now();
        for (;;) {
            const now = Date.now();
            const elapsed = now - start;
            const pending = this.inflight.size;
            const quiet = Math.min(elapsed, pending ? 0 : now - this.lastNetworkAt, await this.domQuietMs());
            if (quiet >= SETTLE_QUIET_MS) return { settled: true, waitedMs: elapsed };
            if (elapsed >= hardMaxMs || (elapsed >= capMs && !pending)) {
                console.error(`[Audit] The page was still changing after ${(elapsed / 1000).toFixed(1)}s${pending ? ' (requests in flight)' : ''}; auditing it as it is.`);
                return { settled: false, waitedMs: elapsed };
            }
            await sleep(SETTLE_POLL_MS);
        }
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
                
                // Boxes (--boxes): where this frame's content starts in the top page's viewport, so every box is in the same coordinates
                const boxOffset = filters.includeBoxes ? (i === 0 ? { dx: 0, dy: 0 } : await this.frameOffset(frame)) : null;

                const frameResults = await frame.evaluate(async ([audits, pref, dep, versions, levels, boxes]) => {
                    await new Promise((r) => setTimeout(r, 0));   // let the parent's postMessage arrive first
                    return window.A11yCliAdapter ? window.A11yCliAdapter.run(audits, pref, dep, versions, levels, boxes) : [];
                }, [requestedAudits, prefix, depth, wcagVersions, wcagLevels, boxOffset]);
                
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

    // Where a child frame's content starts in the top page's viewport (CSS px), or null when it cannot be known (the frame has no
    // box: it is hidden). Playwright's boundingBox() is relative to the main frame's viewport, so nested frames add up correctly.
    async frameOffset(frame) {
        try {
            const holder = await frame.frameElement();
            const box = await holder.boundingBox();
            if (!box) return null;
            const inset = await holder.evaluate((el) => {   // the frame's border and padding sit between its outer box and its content
                const cs = getComputedStyle(el);
                return [el.clientLeft + (parseFloat(cs.paddingLeft) || 0), el.clientTop + (parseFloat(cs.paddingTop) || 0)];
            });
            return { dx: box.x + inset[0], dy: box.y + inset[1] };
        } catch (e) {
            return null;
        }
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

    async generateStepData(interactionObj, filters, includeScreenshot, screenshotQuality = DEFAULT_SCREENSHOT_QUALITY) {
        const startTime = performance.now();
        // Boxes are only measured when the screenshot is taken too: they are drawn over it (see "element_boxes" below)
        const boxesOn = Boolean(filters.includeBoxes && includeScreenshot);
        const currentSnapshot = await this.extractAllFrames({ ...filters, includeBoxes: boxesOn });
        const executionTimeMs = Math.round(performance.now() - startTime);

        // One box per element of this step, whichever audits returned it (the audits keep reporting what is on the page now,
        // so this covers the findings that persist from earlier steps too). Taken out of the audits: they only carry findings.
        let elementBoxes;
        if (boxesOn) {
            const seen = new Map();
            for (const audit of currentSnapshot) {
                for (const el of audit.elements) {
                    if (!el.box) continue;
                    const key = `${el.selector}\u0000${el.htmlSnippet}`;
                    if (!seen.has(key)) seen.set(key, { selector: el.selector, htmlSnippet: el.htmlSnippet, box: el.box });
                    delete el.box;   // the findings carry no box: it is kept once per element, below
                }
            }
            elementBoxes = [...seen.values()];
        }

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
            const parsedQuality = Number.isFinite(Number(screenshotQuality)) ? Number(screenshotQuality) : DEFAULT_SCREENSHOT_QUALITY;
            const quality = Math.min(100, Math.max(1, Math.round(parsedQuality)));
            // animations: 'disabled' makes two shots of an unchanged page byte-identical (a spinner or a carousel would differ by a few pixels
            // each time), so the report can store that image once (see screenshot_table in report-format.cjs)
            const buffer = await this.page.screenshot({ type: 'jpeg', quality, animations: 'disabled' });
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
            viewport: boxesOn ? this.page.viewportSize() || undefined : undefined,   // the size the boxes are measured in (the screenshot is this size)
            element_boxes: elementBoxes,   // [{ selector, htmlSnippet, box: [x, y, width, height] }], only with boxes (see report-format.cjs)
            page_state_maps: Object.keys(pageStateMaps).length > 0 ? pageStateMaps : undefined,
            new_findings: this.buildHierarchy(diffedNew, 'totalElemsNew'),
            resolved_findings: this.buildHierarchy(diffedResolved, 'totalElemsResolved')
        };

        // Note: Only the standard (non-focus-order) snapshot is cached for the next step's diff
        this.lastSnapshot = currentStandardSnapshot; 
        this.auditTrail.push(logEntry);
        return logEntry;
    }

    async runBaseline(url, filters = {}, includeScreenshot = false, timingOpts = {}, screenshotQuality = DEFAULT_SCREENSHOT_QUALITY) {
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
        
        // instead of a fixed pause: until the page (lazy content the scroll triggered included) is quiet, with a long cap for slow pages
        await this.waitForSettle({ capMs: PAGE_SETTLE_CAP_MS, hardMaxMs: PAGE_SETTLE_HARD_MAX_MS });
        await this.page.evaluate(() => window.scrollTo(0, 0));

        return await this.generateStepData(
            { action: "navigate", selector: "Initial Page Load" }, 
            filters, 
            includeScreenshot,
            screenshotQuality
        );
    }

    async interactAndAudit(step, filters = {}, includeScreenshot = false, screenshotQuality = DEFAULT_SCREENSHOT_QUALITY) {
        if (!this.page) throw new Error("Browser not initialized.");

        await this.executeStep(step);
        await this.page.waitForLoadState('domcontentloaded').catch(() => {});
        await this.waitForSettle();   // quiet DOM and no requests in flight for SETTLE_QUIET_MS, at most the step cap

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