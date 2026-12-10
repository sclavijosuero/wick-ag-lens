---
name: wick-ag-lens
description: Run deterministic, real-time SPA accessibility audits, step-by-step delta diffs, and token-efficient browser workflows using WICK-AG-Lens (CLI/MCP), agent-browser, and Playwright MCP. Use when auditing webpages, testing WCAG compliance, checking focus order, or navigating authenticated user journeys. Read-only: it reports findings and never edits files; to fix violations, the user runs the separate /wick-ag-lens-self-heal skill.
---

# WICK-AG-Lens & Token-Efficient Browser Orchestration

Follow this exact routing hierarchy and token-hygiene protocol for all web auditing and browser automation tasks.

## 0. Read-Only Boundary (ALWAYS ENFORCE)
This skill reports; it does not fix. **Do not edit, create, move or delete any project file** (source, styles, markup, tests, config) while using it, even when the findings are obvious and the fix is one line, and even when the user's request only says "audit". The only files you may write are report files the user asked for (for example `wick-report.json`).
After the report, **stop**. If the user may want the problems fixed, say in one sentence that they can run `/wick-ag-lens-self-heal`, and wait. Only start fixing if the user explicitly asks you to fix, and then use that skill: it carries the guardrails that keep the fixes safe.

## 1. Strict Token-Efficiency Guardrails (ALWAYS ENFORCE)
1. **No Base64 Screenshots in Context:**
   - **NEVER** set `includeScreenshot: true` in `wick-ag-lens` or call `browser_take_screenshot` in Playwright MCP unless the user explicitly requests a visual report or layout inspection.
   - If a visual report is requested, redirect CLI output directly to disk (`-s > ./wick-report.json`) rather than loading Base64 strings into LLM context.
2. **Scope the Analysis by Default (WCAG 2.0 and 2.1, levels A and AA):**
   - Pass `wcagVersions: ["2.0", "2.1"]` and `wcagLevels: ["A", "AA"]`. The filters apply per rule **and per result type** (for example, text contrast reports only AA failures, not AAA ones), exactly like the extension's version and level checkboxes. Add `"2.2"` or `"AAA"` only when the user asks for them.
   - To cut noise further, pass targeted `requestedAudits` (e.g., `["v-heading-errors", "v-unlabeled-inputs", "v-placeholder-label", "v-label-in-name"]`).
   - **Never invent an audit id.** Look the ids up: the WICK MCP tool `list_audits` (`ids` to check a few, `details` for what/why/fix), or `npx wick-ag-lens audits` (add `--id <list> --details`, or `--json`) from a terminal. An id that does not exist is rejected with an error and suggestions; it does not run silently.
3. **Never Dump Raw JSON or Full DOM Trees:**
   - In Playwright MCP, never call `browser_snapshot` repeatedly without a state change; prefer targeted `browser_evaluate` queries.
   - Parse WICK-AG-Lens delta logs internally and output only the structured Markdown summary below.

---

## 2. Tool Routing Strategy (Choose the Cheapest Route That Works)

**The tiers.**
- **Tier 1: selectors known.** You already know the URL, the login and the selectors (or can read them with one baseline audit), so there is nothing to scout. Audit with the WICK CLI (`wick-ag-lens audit`, one shell command) or, when there is no terminal, with the WICK MCP tools (the `wick-ag-lens:*` tools, this package's own MCP server; Playwright MCP is a different, browser-only server).
- **Tier 2: page or login unknown, terminal available.** Scout the page and log in first, with `agent-browser` (or Playwright MCP if that is what you have), then audit with the CLI. Use the WICK MCP tools for the audit only when you must read each step's findings before choosing the next action.
- **Tier 3: no terminal.** Scout with Playwright MCP and audit with the WICK MCP tools (`wick-ag-lens:*`). It is the most expensive route: use it only when there is no shell.

**How to choose.** Check what you have, in this order, and take the first match. The order follows the cost in tokens and the effort to set up. The multiples are rough estimates of what the same journey costs, with Tier 2 (`agent-browser` + CLI) as 1× (see the cost table in the guide, <https://github.com/sclavijosuero/wick-ag-lens/blob/main/cli/README.md#how-the-skill-routes-tasks>, or `node_modules/wick-ag-lens/README.md` when the package is installed):
1. **A terminal is available, and the selectors are known: Tier 1 with the CLI** (about 0.6×). Only the `wick-ag-lens` package is needed.
2. **A terminal is available, and the page or its login is unknown to you** (you must explore it first): **Tier 2 with the CLI**. Scout with `agent-browser` (1×). If `agent-browser` is missing but Playwright MCP is available, scout with Playwright MCP (about 1.4×).
3. **No terminal, the WICK MCP tools (`wick-ag-lens:*`) are available, and the selectors are known: Tier 1 with the WICK MCP tools** (about 1.7×).
4. **No terminal, but Playwright MCP and the WICK MCP tools (`wick-ag-lens:*`) are available: Tier 3** (about 2.5×).
5. **None of these**: tell the user which tool is missing; do not guess selectors.

Do not choose the WICK MCP tools just because they are installed. Every WICK MCP reply stays in context (about 100K tokens or more on a long journey), while the CLI writes the report to a file. With a terminal, audit with the WICK MCP tools (Tier 2 with the WICK MCP tools, about 2.1×) only when you need each step's findings in order to decide the next action.

State the tier you chose, whether you audit with the CLI or the WICK MCP tools, and why, in one line, before you start.

### Tier 1: Selectors Known (Nothing to Scout)
Use this whenever the target URL and CSS selectors (including login forms) are known.
- **With a terminal (the default): use the CLI route below.** Write one command with every `--step`, and keep the report in a file.
- **With no terminal: use the WICK MCP tools:**
1. Call `wick-ag-lens:audit_baseline` with `url`, `includeScreenshot: false`, `wcagVersions: ["2.0", "2.1"]` and `wcagLevels: ["A", "AA"]`.
   - For protected pages, pass `loginUrl` + `authSteps` (`[{ action, target, value }]`), `user`/`pass`, `authScript`, or an existing `authState` JSON path directly into `audit_baseline`. To log in only once, add `saveAuthState: "<file>"` to that first call (it needs a login method) and pass the file as `authState` in later calls instead of the credentials; the reply's `auth_state.saved` confirms the write.
2. Chain `wick-ag-lens:interact_and_diff` (`click`, `fill`, `select`, `press`, `hover`, `wait`) to step through the SPA and inspect only `new_findings` and `resolved_findings` per step.
3. **Keep the report as a file, for free:** after the last step call `wick-ag-lens:get_audit_trail` with `outputFile: "./wick-report.json"`. The server writes the whole report itself and replies with a short confirmation and `global_summary`, so it costs almost no tokens. Never retype the report, and avoid calling `get_audit_trail` without `outputFile` unless you need the whole trail in context: on a long journey that is about 100K tokens or more.

### Tier 2: Scout First, Then Audit (Best for Unknown SPAs & Complex Auth)
When bash/terminal access is available and selectors are unknown or require dynamic exploration:
1. **Scout & Authenticate with `agent-browser`.** Check it first with `npx --no-install agent-browser --version`. If that works, run every `agent-browser` command in this skill as `npx --no-install agent-browser <command>` (a project install is not on PATH); if you have it globally, plain `agent-browser <command>` also works. Only treat it as missing if the `npx --no-install` check fails too. `--no-install` makes `npx` run only a copy that is already installed and never download one. (If it is not installed but Playwright MCP is, scout with Playwright MCP instead: sign in, export the session with `browser_storage_state(filename: "./auth-state.json")`, which needs `--caps=storage`, and use that file below; it costs about 53% more tokens for the browsing part.) With `agent-browser`, use its CLI commands (`open`, `snapshot -i`, `click @e1`, `fill @e2 "..."`), `agent-browser auth login <profile>`, or `agent-browser --auto-connect` to navigate and authenticate using compact `@e` accessibility-tree references (fewer tokens than Playwright MCP: about 35% fewer, or Playwright MCP about 53% more, in our benchmark of the two browsing tools alone, without this skill, on a 15-step journey; it varies with page size and task length).
2. **Hand Off to WICK-AG-Lens:**
   - Export session state via `agent-browser state save ./auth-state.json`, then run the **CLI route** below with `-a ./auth-state.json` to run the deep deterministic DOM audit. The report goes to a file, not into context.
   - Only if you need each step's findings before choosing the next action, call `wick-ag-lens:audit_baseline` with `authState: "./auth-state.json"` instead (the WICK MCP tools; every reply then stays in context).
   - *Blind-Spot Fallback:* If `agent-browser` cannot see an interactive element because it lacks ARIA roles/labels, run one baseline audit on that URL (the CLI with no `--step`, or `wick-ag-lens:audit_baseline`) to extract the raw `selector` and `htmlSnippet` of the unlabeled element.

### Tier 3: Playwright MCP + WICK MCP (Fallback When No Bash Access Exists)
Use only in sandboxed environments without terminal access (e.g., Claude Desktop) when dynamic page discovery is needed before auditing:
1. Use Playwright MCP (`--caps=core,storage`) minimally to navigate or extract selectors.
2. If the page needs a login, sign in with Playwright MCP, then export the session with `browser_storage_state(filename: "state.json")` (needs `--caps=storage`) and pass it to `wick-ag-lens:audit_baseline` as `authState: "state.json"`.
3. Immediately hand off to `wick-ag-lens:audit_baseline` and `wick-ag-lens:interact_and_diff` for all accessibility assertions and delta tracking.

### The CLI Route (the Default Whenever a Terminal Exists)
Execute the CLI via bash and write the output to a JSON file, so stdout stays clean and the report stays out of context:
```bash
npx wick-ag-lens audit "<URL>" \
  --wcag-version "2.0,2.1" --wcag-level "A,AA" \
  --login-url "<LOGIN_URL>" \
  --auth-step "fill::#user::<USER>" \
  --auth-step "fill::#password::<PASS>" \
  --auth-step "click::#btn-login" \
  --step "click::<SELECTOR>" > ./wick-report.json
```
- **Logged-in session from Tier 2:** replace the `--login-url` and `--auth-step` lines with `-a ./auth-state.json` (saved by `agent-browser state save ./auth-state.json`, or exported by Playwright MCP's `browser_storage_state`).
- **Keep files inside the project folder.** Under Git Bash on Windows, `/tmp` in a shell command and in Node can be different folders; use `./` paths, or the path that `agent-browser state save` prints.
- **Steps:** `--step` takes any Playwright selector (`#id`, `text=Brand`, `button:has-text("Brand")`). For `select`, the value can be the option's visible text. If a step fails (for example a timeout because an earlier step already closed the dialog), the CLI prints an error and writes **no JSON**, so earlier steps are lost: scout the page first (`agent-browser snapshot -i`) and add only steps that apply at that point.
- **`@e` refs are not selectors.** Refs such as `@e12` exist only inside the `agent-browser` session and cannot be used in `--step`. Turn each snapshot line into a Playwright selector from its role and name: `textbox "Email"` becomes `role=textbox[name="Email"]`, `button "Sign in"` becomes `role=button[name="Sign in"]`, or use `text=Sign in`.
- **Names that change with state.** Some names change after an action (for example a cart button named by its item count), so a name-based selector may only match after an earlier step. Prefer a stable CSS selector: run one baseline audit with no `--step` and copy the ids from its `new_findings` (for example `#cart-btn`).
- **The saved file is not pure JSON:** stdout starts with `[Audit]` progress lines, and the JSON begins at the first line that is exactly `{`. Cut everything above it before parsing (for example `JSON.parse(text.slice(text.search(/^\{$/m)))`).
- **Structure of the report:** each step has `new_findings` and `resolved_findings`: tab (`Violations & Warnings`, `Informative & Structure`) -> category (for example `Forms & Controls`) -> a list of audits `{ auditId, audit, severity, totalElemsNew, elements: [{ selector, htmlSnippet, issueText, legend }] }`. Walk it recursively to find the objects that have an `auditId`.
- **Read it without loading it:** parse the file with a short script (Node is available) that prints only, per step, the audit ids and selectors of `new_findings` and `resolved_findings`, plus `global_summary`. Never print the whole file.

If the user wants a visual report, tell them to open `node_modules/wick-ag-lens/report-template/wick-ag-lens-viewer.html` in a browser and drop the saved JSON file onto it (leading `[Audit]` log lines are tolerated).

---

## 3. Required Output Format
Present all audit results to the user in this exact layout:
- **Health Summary:** The report's `global_summary`: the issues still active when the last step finished (each counted once, even if it persisted across steps), for each severity the audits use, in this order: `Critical`, `Serious`, `Moderate`, `Minor`, and `Manual` (needs a human check; the tool cannot decide pass or fail, e.g. focus-ring visibility or contrast over images). Show a count for every level, including `0`. Do not count `Informative` items: they describe page structure (headings, landmarks, focus order) and are context, not issues. Say that the counts describe the final state: issues that appeared and were fixed earlier are not in them, so cover those in the delta highlights.
- **Step-by-Step Delta Highlights:** Briefly note which user actions introduced new accessibility barriers or resolved existing ones.
- **Prioritized Remediation Table:** Group by severity (`Critical` → `Serious` → `Moderate` → `Minor`) with columns: `Severity | Audit ID | Step | Selector | Fix`. Include the `htmlSnippet` for each issue. Take the `Fix` text from the report's `audit_dictionary`, not from memory: look up the finding's `auditId` and use `info.fix` (it is HTML, so strip the tags), adding `info.why` and its WCAG link when the user needs the reason. Then show the corrected code for that specific `htmlSnippet` as an example. `interact_and_diff` returns only one step and no dictionary, and audits first seen in later steps are added to the dictionary then, so get it from the final report before writing the table: on the MCP routes save it with `get_audit_trail` and `outputFile`, then read only the audits you need with a short script (Node is available when there is a terminal); with no terminal (Tier 3), call `get_audit_trail` without `outputFile`, which puts the whole report in context. List `Manual` findings in a separate "Needs manual review" list after the table, saying what a person must verify; do not present them as confirmed failures.
- **Detection Confidence:** Each audit in `audit_dictionary` has `info.detection` (`rule`, `pattern` or `best-effort`) and, when it is not `rule`, `info.detection_note` with its known limit. Findings from `rule` audits apply a defined rule, so they are the most dependable, though they still do not prove the page is fully accessible. For `pattern` and `best-effort` findings, add a `Needs confirmation` mark in the table (or a `Confidence` column) and quote the `detection_note` so the user knows what to verify before acting. Do not present them as proven failures, and do not treat an empty result from these audits as proof the page is clean (for example, `v-unfocusable` cannot see click handlers added in JavaScript).