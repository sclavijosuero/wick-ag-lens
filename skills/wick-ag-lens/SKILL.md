---
name: wick-ag-lens
description: Audit web pages for WCAG accessibility with WICK-AG-Lens (CLI or MCP) - single pages, step-by-step SPA journeys with new and resolved findings per step, focus order, and logged-in flows. Use when the user asks to audit or check a page's accessibility or WCAG compliance. Not for general browser automation, scraping or end-to-end testing. Read-only - it reports findings and never edits files; to fix violations, the user runs the separate /wick-ag-lens-self-heal skill.
---

# WICK-AG-Lens accessibility audit

## 0. Read-only (always)
- This skill reports. It does not fix.
- **Do not edit, create, move or delete any project file** (source, styles, markup, tests, config). This holds even
  when a fix is one line and even when the request only says "audit".
- The only files you may write are the report files below.
- After the report, **stop**. If the user may want fixes, say in one sentence that they can run
  `/wick-ag-lens-self-heal`. That skill carries the guardrails.

## 1. Token rules (always)
1. **No screenshots in context.** Add `-s` (MCP: `includeScreenshot`) only when the user asks for a visual report,
   and then only with `--output`, so the images stay in the file.
2. **Default scope: WCAG 2.0 and 2.1, levels A and AA.** Add 2.2 or AAA only when asked. To narrow further, pass
   `--audits <ids>`. It takes exact ids, globs and `!` exclusions, so do not list dozens of ids: `'v-*'` (violations
   only), `'!i-focus-order'` (everything but one audit), `'v-*,i-focus-order'`. Quote it (bash: single quotes).
3. **Never invent an audit id.** Look ids up with `npx wick-ag-lens audits` (`--id <list> --details`) or the MCP
   tool `list_audits`. An unknown id, or a pattern that matches nothing, is rejected.
4. **Never load the full JSON report into context.** Read it through `summary`, as below.

## 2. Choose the route
If the user names a route or tools (for example "agent-browser + CLI", "MCP only", "Playwright MCP"), use it,
even if a cheaper route exists. Say in one line if it costs noticeably more, but do not switch. Otherwise, take
the first route that matches below.

State the route and why, in one line, before you start.
1. **A terminal and known selectors (or a single page): use the CLI route below.** This is the cheapest route.
2. **A terminal, but the page or its login is unknown:** scout first with `agent-browser` (or Playwright MCP), save
   the session, then use the CLI route. See `references/routing.md` in this skill's folder.
3. **No terminal:** use the WICK MCP tools (their replies are the short view by default; never pass `full: true`). See `references/routing.md`.
4. **None of these:** say which tool is missing. Do not guess selectors.

Do not pick the WICK MCP tools just because they are installed. Use them with a terminal only when you must see
each step's findings before choosing the next action.

## 3. The CLI route
Put every interaction in one command. The full report goes to the file, and stdout gets a short summary.
```bash
npx wick-ag-lens audit "<URL>" --wcag-version 2.0,2.1 --wcag-level A,AA \
  --step "click::<SELECTOR>" --step "fill::<SELECTOR>::<TEXT>" \
  --output ./wick-report.json
```
- **Login:** use one of these.
  - Saved session: `-a ./auth-state.json`.
  - Username and password: `--login-url <url> -u <user> -p "$PASS"`.
  - Custom form: `--auth-step "fill::#user::<USER>"` (repeatable).
  - Login script: `--auth-script ./login.mjs`.

  Never write a password into a file.
- **Steps:** `action::selector::value`. Actions: `click`, `fill`, `select`, `press`, `hover`, `wait`. Any
  Playwright selector works (`#id`, `text=Brand`, `role=button[name="Add"]`).
- **If a step fails:** the CLI exits 1, but the steps before it are kept. The summary starts with `STEP FAILED`
  and names the step. Fix or drop that step and run again, or report the steps that ran and say which step
  failed.
- **Paths:** keep files inside the project folder (`./`). On Windows, `/tmp` differs between Git Bash and Node.

**Read the results without loading the report:**
- The summary printed by `audit --output` is the list of what to fix. For each step it shows:
  - the action, the URL and the page counts;
  - one line per **new** finding: severity, audit id, element count and **every selector**;
  - the resolved audits.
  Reprint it with `npx wick-ag-lens summary ./wick-report.json`, adding `--step <n>`, `--informative` or `--json`
  when you need them.
- For the remediation table, run `npx wick-ag-lens summary ./wick-report.json --audit <id>,<id>,...` with the
  audits you will report. For every element it gives the selector, the HTML snippet and the issue text, and for
  the audit it gives What, Why, **Fix**, the WCAG link and the detection type. One call can cover all the audits.
- Visual report: tell the user to open `node_modules/wick-ag-lens/report-template/wick-ag-lens-viewer.html` and
  drop the JSON file onto it.

## 4. Model use
You cannot change the model this session runs on, so choose how to split the work:
- **Mechanical work** means running the CLI command and returning the `summary` text. If you can start a subagent
  with a smaller, cheaper model (for example `model: "haiku"` on the Agent tool), you may hand it this work. Give
  it the exact command and ask for the summary output verbatim. It may need more turns to get a selector right,
  but the findings come from the tool, so they are the same.
- **Analysis** means choosing what to report, writing the fixes and judging the detection limits. Do it yourself,
  from the summary and the `--audit` details. Do not delegate it.
- If no subagent is available, do both yourself. Never skip `--audit` details to save tokens: the user needs the
  exact elements and fixes.

## 5. Required output format
- **Health Summary:** the report's `global_summary`. This is the issues still present after the last step, one
  count each for `Critical`, `Serious`, `Moderate`, `Minor` and `Manual` (including 0s).
  - Do not count `Informative`: it is page structure, not issues.
  - Say that these counts describe the final state.
- **Step-by-Step Delta Highlights:** which actions introduced or resolved barriers. Include issues that appeared
  and were later fixed, since they are not in the final counts.
- **Prioritized Remediation Table:** grouped `Critical` → `Serious` → `Moderate` → `Minor`.
  - Columns: `Severity | Audit ID | Step | Selector | Fix`.
  - Include the HTML snippet of each issue (the `html:` line in `summary --audit`).
  - Take the Fix text from `summary --audit`, never from memory. Then show the corrected code for that snippet.
  - Cover every selector the summary lists. If there are many, group identical fixes and list their selectors.
    Do not drop any.
- **Needs manual review:** the `Manual` findings, after the table. Say what a person must verify, and do not
  present them as failures.
- **Detection Confidence:** `summary --audit` prints `Detection: rule | pattern | best-effort` and a `Limit`.
  - Mark `pattern` and `best-effort` findings `Needs confirmation`, and quote their limit.
  - An empty result from those audits does not prove the page is clean.
