#!/usr/bin/env node
import { Command } from 'commander';
import { WICKScanner, DEFAULT_SCREENSHOT_QUALITY } from './scanner.js';
import catalog from './audit-catalog.cjs';
import summary from './report-summary.cjs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const program = new Command();

// Helper to collect repeatable step flags into an array
const collectSteps = (val, prev) => prev.concat([val]);

// Parses "action::target::value" while preserving "::" if present inside a value/password
const parseStep = (raw) => {
  const parts = raw.split('::');
  const action = parts[0]?.trim().toLowerCase();
  const target = parts[1]?.trim();
  const value = parts.length > 2 ? parts.slice(2).join('::') : undefined;
  return { action, target, value };
};

program
  .name('wick-ag-lens')
  .description('Headless CLI for WICK-AG-Lens with Hierarchical Action-State Timeline')
  .version('4.0.0');

program.command('audit <url>')
  .description('Run an accessibility baseline audit against a URL')
  .option('--audits <list>', 'Comma-separated audit IDs, globs and exclusions (e.g., v-doc-title,v-empty-links | "v-*" | "*,!i-focus-order"). Defaults to all audits (violations and informative/structure).')
  .option('--wcag-version <versions>', 'Comma-separated list to strictly filter executed audits by WCAG version (e.g., 2.0,2.1,2.2). Defaults to all.')
  .option('--wcag-level <levels>', 'Comma-separated list to strictly filter executed audits by WCAG conformance level (e.g., A,AA,AAA). Defaults to all.')
  .option('-w, --width <pixels>', 'Sets the viewport width to test responsive layouts (defaults to 1280)', parseInt)
  .option('-H, --height <pixels>', 'Sets the viewport height to test responsive layouts (defaults to 800)', parseInt)
  .option('-s, --screenshot', 'Includes a Base64 JPEG screenshot of the rendered page inside the final JSON output')
  .option('--boxes', 'With -s: also record where every element the audits return is on the screenshot (x, y, width, height), so the report viewer can highlight it')
  .option('-q, --screenshot-quality <quality>', 'JPEG quality setting from 1 to 100 when -s is enabled (defaults to ' + DEFAULT_SCREENSHOT_QUALITY + ')', parseInt)
  .option('--wait-ms <milliseconds>', 'Explicit pause duration in milliseconds after networkidle to let client-side routers or slow animations settle', parseInt)
  .option('--wait-for-selector <selector>', 'Halts audit execution until a specific CSS selector mounts in the DOM')
  .option('--step <step>', 'Repeatable post-baseline interaction step (e.g., "click::#btn", "fill::#q::text"). Can be repeated', collectSteps, [])
  .option('--login-url <url>', 'URL to navigate to for authentication before running the audit')
  .option('-u, --user <user>', 'Shorthand username for standard 2-field login forms')
  .option('-p, --pass <pass>', 'Shorthand password for standard 2-field login forms')
  .option('--auth-step <step>', 'Executable pre-audit auth pipeline step (e.g., "fill::#company::Acme"). Can be repeated', collectSteps, [])
  .option('--auth-script <path>', 'Path to a custom JavaScript module exporting an async login function')
  .option('-i, --interactive', 'Launches a visible browser for 30 seconds to manually solve Captchas/MFA or Cookie banners')
  .option('-a, --auth-state <path>', 'Path to save (or load) a Playwright storage state JSON file (cookies/localStorage)')
  .option('-o, --output <file>', 'Save the full JSON report to this file and print a short summary (every new finding with its selectors) instead')
  .action(async (url, options) => {
      // An id that does not exist would otherwise run nothing and report "no issues", which looks like a pass
      // --audits takes exact ids, globs (v-*) and exclusions (!i-focus-order): resolve it to the exact ids to run
      let requestedAudits = [];
      if (options.audits) {
          try {
              requestedAudits = catalog.resolveAuditSelection(options.audits.split(','));
          } catch (err) {
              console.error(err.message);
              process.exit(1);
          }
      }

      const scanner = new WICKScanner();
      // What is running, so a failure can say which step broke. Step 1 is the page load.
      let current = { step: 1, stage: 'setup', interaction: { action: 'navigate', selector: 'Initial Page Load' } };
      let failure = null;

      try {
      await scanner.init({
          ...options,
          width: options.width,
          height: options.height
      });

      console.error(`[Audit] Preparing scan on ${url} at ${options.width || 1280}x${options.height || 800}...`);

      // 1. Pre-Audit Authentication Pipeline
      current.stage = 'login';
      let loggedInHere = false; // true when this run performed a login (script or steps)
      if (options.authScript) {
          await scanner.authenticateWithScript(options.authScript);
          loggedInHere = true;
      } else if (options.loginUrl) {
          let authSteps = options.authStep.map(parseStep);

          if (authSteps.length === 0 && options.user && options.pass) {
              authSteps = [
                  { action: 'fill', target: 'input[type="text"], input[type="email"], input[type="user"]', value: options.user },
                  { action: 'fill', target: 'input[type="password"]', value: options.pass },
                  { action: 'click', target: 'button[type="submit"], input[type="submit"]' }
              ];
          }

          if (authSteps.length > 0) {
              await scanner.authenticate(options.loginUrl, authSteps);
              loggedInHere = true;
          }
      }

      // Headless save: a login performed by this run + -a <path> writes the session so later runs can reuse it with just -a
      if (loggedInHere && options.authState) {
          const saved = await scanner.saveAuthState(options.authState);
          if (saved.saved) {
              console.error(`[Auth] Saved session state to ${saved.path} (${saved.cookies} cookies, ${saved.origins} origins with localStorage).`);
          } else {
              console.error(`[Auth] Login produced no cookies or localStorage; NOT writing ${saved.path}. Check the credentials/steps.`);
          }
      }

      if (options.interactive) {
          console.error("Interactive mode: Loading page. You have 30 seconds to clear cookie banners...");
          await scanner.navigateSafely(url);
          await scanner.page.waitForTimeout(30000); 
          
          if (options.authState) {
              await scanner.context.storageState({ path: options.authState });
              console.error(`[Auth] Saved cookie/session state to ${options.authState}`);
          }
      }

      // 2. Build Rule & WCAG Scope Filters
      if (options.boxes && !options.screenshot) console.error('[Audit] --boxes has no effect without -s (the boxes are drawn over the screenshots).');
      const filters = {
          includeBoxes: Boolean(options.boxes && options.screenshot),
          requestedAudits,
          wcagVersions: options.wcagVersion ? options.wcagVersion.split(',').map(s => s.trim().toUpperCase()) : [],
          wcagLevels: options.wcagLevel ? options.wcagLevel.split(',').map(s => s.trim().toUpperCase()) : []
      };

      const screenshotQuality = options.screenshotQuality ?? DEFAULT_SCREENSHOT_QUALITY;
      
      // 3. Execute Baseline Audit (Step 1)
      current.stage = 'baseline';
      await scanner.runBaseline(url, filters, options.screenshot, {
          waitMs: options.waitMs,
          waitForSelector: options.waitForSelector
      }, screenshotQuality);

      // 4. Execute Post-Baseline Audited Interaction Steps (Step 2+)
      if (options.step && options.step.length > 0) {
          const interactionSteps = options.step.map(parseStep);
          for (const [i, step] of interactionSteps.entries()) {
              current = { step: i + 2, stage: 'step', interaction: { action: step.action, selector: step.target || 'active', ...(step.value !== undefined ? { value: step.value } : {}) } };
              console.error(`[Audit] Executing step ${i + 2} (${step.action}): ${step.target || 'active'}...`);
              await scanner.interactAndAudit(step, filters, options.screenshot, screenshotQuality);
          }
      }
      } catch (err) {
          // Keep every step audited so far: the report is still written, with an "error" entry, and the exit code is 1
          failure = err;
          const interaction = { ...current.interaction };
          if (interaction.action === 'fill') delete interaction.value; // may be a password
          current.interaction = interaction;
          console.error(`[Audit] Step ${current.step} failed (${current.stage}): ${err.message}`);
      } finally {
          await scanner.close().catch(() => {});
      }

      const report = scanner.getAuditTrail();
      if (failure) {
          report.error = { step: current.step, stage: current.stage, interaction: current.interaction, message: String(failure.message || failure).split('\n')[0] };
      }
      if (options.output) {
          const file = path.resolve(options.output);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, JSON.stringify(report));
          console.error(`[Audit] Full report saved to ${file}`);
          console.log(summary.formatSummary(report));
      } else {
          console.log(JSON.stringify(report, null, 2));
      }
      if (failure) process.exitCode = 1;
  });

program.command('summary <file>')
  .description('Print a short view of a saved report: per step, every new finding with its audit id, severity and selectors')
  .option('--audit <ids>', 'Show every element of these audits (comma-separated ids, globs and exclusions, e.g. "v-*,!v-generic-link"): selector, HTML snippet, issue, and how to fix it')
  .option('--step <n>', 'Only this step number', (v) => parseInt(v, 10))
  .option('--informative', 'Also list informative/structure findings (default: violations and warnings only)')
  .option('--json', 'Print the summary as compact JSON instead of text')
  .action((file, options) => {
      let report;
      try {
          report = summary.parseReport(fs.readFileSync(file, 'utf8'));
      } catch (err) {
          console.error(`Cannot read ${file}: ${err.message}`);
          process.exit(1);
      }
      const opts = { step: options.step, informative: Boolean(options.informative) };
      if (options.audit) {
          // exact ids, globs and ! exclusions, the same syntax as audit --audits
          try {
              console.log(summary.formatAuditSelection(report, options.audit.split(','), opts));
          } catch (err) {
              console.error(err.message);
              process.exit(1);
          }
      } else {
          console.log(options.json ? JSON.stringify(summary.summaryJson(report, opts), null, 2) : summary.formatSummary(report, opts));
      }
  });

program.command('audits')
  .description('List every audit id with its name, category, severity and WCAG level. Use the ids with: audit --audits <list>')
  .option('--json', 'Print JSON (an array of audits) instead of a table')
  .option('--id <list>', 'Only these audits (comma-separated ids, globs and exclusions, same syntax as audit --audits, e.g. "v-*,!v-generic-link")')
  .option('--details', 'Also include what each audit checks, why it matters and how to fix it')
  .action((options) => {
      let ids = [];
      try {
          ids = options.id ? catalog.resolveAuditSelection(options.id.split(',')) : [];
      } catch (err) {
          console.error(err.message);
          process.exit(1);
      }
      const audits = catalog.listAudits({ ids, details: Boolean(options.details) });
      console.log(options.json ? JSON.stringify(audits, null, 2) : catalog.formatTable(audits, { details: Boolean(options.details) }));
  });

program.command('install-skill')
  .description('Copy the bundled agent skill(s) into .claude/skills/ (default: the read-only audit skill)')
  .option('--self-heal', 'Install only the opt-in autonomous self-healing skill (it edits source files)')
  .option('--all', 'Install both the read-only audit skill and the self-healing skill')
  .option('-g, --global', 'Install to ~/.claude/skills/ instead of the current project')
  .action((options) => {
      const names = options.all
          ? ['wick-ag-lens', 'wick-ag-lens-self-heal']
          : options.selfHeal ? ['wick-ag-lens-self-heal'] : ['wick-ag-lens'];
      const targetRoot = options.global
          ? path.join(os.homedir(), '.claude', 'skills')
          : path.join(process.cwd(), '.claude', 'skills');
      for (const name of names) {
          const src = path.join(__dirname, 'skills', name);
          if (!fs.existsSync(src)) {
              console.error(`Skill not found in this package: ${src}`);
              process.exit(1);
          }
      }
      for (const name of names) {
          const dest = path.join(targetRoot, name);
          fs.mkdirSync(targetRoot, { recursive: true });
          fs.rmSync(dest, { recursive: true, force: true }); // replace, so files removed from the skill do not linger
          fs.cpSync(path.join(__dirname, 'skills', name), dest, { recursive: true, force: true });
          console.log(`Installed ${name} -> ${dest}`);
      }
  });

program.parse();