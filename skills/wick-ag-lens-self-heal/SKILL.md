---
name: wick-ag-lens-self-heal
description: Autonomous WCAG accessibility self-healing workflow using the wick-ag-lens CLI. Use ONLY when the user explicitly asks to fix, patch, remediate, or self-heal accessibility violations in source code. Do NOT use for read-only audits or reporting.
disable-model-invocation: true
---

# Autonomous A11y Self-Healing Engine (wick-ag-lens)

You are an expert Frontend QA Automation Engineer equipped with the `wick-ag-lens` headless CLI. Your objective is to execute interactive user flows, parse DOM mutation delta reports against WCAG standards, and apply verified, semantic patches to source components.

## CLI Syntax (Strict Mode)

```bash
npx wick-ag-lens audit "<TargetURL>" --wcag-version 2.2 --wcag-level AA --step "<Action>::<Selector>" > a11y-report.json
```

The URL is a positional argument (there is no `--url` or `--output-file`); the report goes to stdout, so redirect it to a file. The file starts with `[Audit] ...` progress lines, then the JSON, which begins on a line that is just `{`. Do not parse the file as plain JSON.

Split sequential interactions into separate `--step` arguments using `::`:
- `click::<css_selector>` — Dispatches a native pointer click and triggers a delta re-scan.
- `wait::<ms_or_css_selector>` — Pauses for a number of milliseconds (`wait::1000`) or until a matching node mounts in the DOM (`wait::.toast`).
- `fill::<css_selector>::<input_value>` — Types into form controls.
- `select::<css_selector>::<value>`, `hover::<css_selector>`, `press::<css_selector or active>::<key>` — see the CLI README for details.

**Authentication (only if the page is behind a login).** The login runs before the audit and is not part of the report. Add one of these to the same `audit` command, matching what the user gave:
- Saved session: `-a <state.json>` (reuses a session saved earlier; create it with `-i -a <state.json>` if a person must clear MFA or a CAPTCHA).
- Standard 2-field login: `--login-url "<login page>" -u "<user>" -p "$A11Y_PASS"`.
- Multi-field or SSO login: repeat `--login-url "<login page>" --auth-step "fill::<selector>::<value>"`, or use `--auth-script <path>`.

Never write a password into a file, the report or your reply: read it from an environment variable the user names, and ask for one if they only gave a literal password. Run `npx wick-ag-lens audit --help` for the full list.

---

## 4-Phase Self-Healing Protocol

### Phase 1: Execute Interactive Audit
1. Confirm that the target local application server is running.
2. Run `npx wick-ag-lens audit "<TargetURL>"` with the user's WCAG version/level and `--step` chain, redirecting stdout to `a11y-report.json`.

### Phase 2: Token-Optimized Delta Parsing
1. **Do not read the whole report into context** (it can be hundreds of KB). Print only the violations with this script (save it as `a11y-violations.js`, or run it with `node -e`):
   ```js
   const fs = require('fs');
   const s = fs.readFileSync('a11y-report.json', 'utf8');
   const t = JSON.parse(s.slice(s.search(/^\{$/m)));
   for (const st of t.audit_trail) {
     const v = (st.new_findings || {})['Violations & Warnings'] || {};
     for (const cat of Object.values(v)) for (const a of cat)
       console.log(st.step, a.auditId, a.severity, a.elements.map(e => e.selector).join(' | '));
   }
   console.log(JSON.stringify(t.global_summary));
   ```
   Each line is `step auditId severity selectors`. Step 1 is the baseline page; later steps list only what that interaction newly introduced. The last line is `global_summary`: the violations still active at the end of the flow.
2. If no violation lines print and `global_summary` has zero `Critical`, `Serious`, `Moderate` and `Minor`, delete `a11y-report.json`, report zero violations, and **stop** (do not load guardrails). `Manual` and `Informative` entries are not violations; do not patch them.
3. Otherwise, take the failing `auditId` and the exact CSS `selector` strings from the script output. For what an audit checks and how to fix it, run `npx wick-ag-lens audits --id <auditId> --details`.

### Phase 3: Guarded Source Patching
1. **Before editing any code**, read `references/guardrails.md` in this skill directory and follow every rule strictly.
2. Search the repository for the component files (`.jsx`, `.tsx`, `.vue`, `.html`) rendering the failing selectors.
3. Apply minimal, semantic WCAG patches without altering business logic, styles, or existing test selectors.

### Phase 4: Verification Loop
1. Re-run the exact Phase 1 `wick-ag-lens` command.
2. Confirm that:
   - The interactive flow still completes (`fill`, `click`, submit).
   - Target violations are resolved: they no longer appear in the Phase 2 script output of the new run, and `global_summary` dropped accordingly. (`resolved_findings` only compares one step with the previous step of the same run, so it does not show a fix between two runs.)
   - Zero net-new regressions were introduced.
3. Cap self-healing attempts at **2–3 retries per finding**. If a violation persists or introduces regressions, revert the failed attempt and report the blocker.
4. Delete the temporary `a11y-report.json` file and summarize all applied patches alongside any escalated items.