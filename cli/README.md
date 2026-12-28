# WICK-AG-Lens CLI, MCP Server, Audit/Self-Heal Skills & `agent-browser` Support Guide

> [**← Back to Main Project Documentation**](https://github.com/sclavijosuero/wick-ag-lens/blob/main/README.md) | [**Chrome DevTools Extension Guide →**](https://github.com/sclavijosuero/wick-ag-lens/blob/main/extension/README.md)

The **WICK-AG-Lens CLI & MCP Package** utilizes Playwright to inject the shared WICK-AG-Lens core accessibility heuristics into a headless browser. It equips CI/CD pipelines and AI coding agents (Claude Code, Claude Desktop, Cursor, Windsurf, Copilot) with deterministic DOM auditing, multi-step authentication, real-time SPA delta-diffing, **`agent-browser`** session handoffs, and a bundled **AI Agent Skill (`SKILL.md`)**.

It runs the **same 57 heuristic rulesets as the Chrome extension**, across the same two tabs: **Violations & Warnings** (actionable failures, 29 rules) and **Informative & Structure** (valid page architecture and semantic patterns, 28 rules). *(See the full [Audit Library & Ruleset](https://github.com/sclavijosuero/wick-ag-lens/blob/main/README.md#audit-library--ruleset).)* The WCAG **Version** (`2.0`, `2.1`, `2.2`) and **Level** (`A`, `AA`, `AAA`) filters work like the extension's checkboxes: `--wcag-version` / `--wcag-level` (MCP: `wcagVersions` / `wcagLevels`) restrict both which rules run and, for rules that report several kinds of result (text contrast, touch targets, language of parts), which of those results are reported.

---

## Table of Contents
1. [Installation & Compatibility](#installation--compatibility)
2. [Headless CLI Automation](#headless-cli-automation)
3. [Step Actions & Keyboard Reference](#step-actions--keyboard-reference)
4. [CLI Usage Examples](#cli-usage-examples)
5. [Authentication Strategies (5 Methods)](#authentication-strategies-5-methods)
6. [Screenshots and Element Boxes](#screenshots-and-element-boxes)
7. [Handling Enterprise Firewalls & Cookie Banners](#handling-enterprise-firewalls--cookie-banners)
8. [MCP Server & AI Agent Integration](#mcp-server--ai-agent-integration)
9. [AI Agent Skill Setup (`SKILL.md`)](#ai-agent-skill-setup-skillmd)
10. [Integrating with `agent-browser` & Playwright MCP](#integrating-with-agent-browser--playwright-mcp)
11. [CLI & MCP JSON Output Format](#cli--mcp-json-output-format)
12. [Sample Pages (Try It Without a Server)](#sample-pages-try-it-without-a-server)
13. [Visual HTML Report Viewer](#visual-html-report-viewer)
14. [Audit Reference: Every Audit ID](#audit-reference-every-audit-id)
15. [CLI & MCP Limitations & Technical Bounds](#cli--mcp-limitations--technical-bounds)

---

## Installation & Compatibility

### Compatibility
* **Node.js:** `18.0.0` or higher (ES Modules support required).
* **Browser Engine:** Playwright Chromium (`playwright >= 1.40.1`).
* **Operating Systems:** Windows, macOS, and Linux (including headless Docker/CI containers).
* **AI Companions:** Any MCP-compatible client (Claude Desktop, Claude Code CLI/VS Code Extension, Cursor, Windsurf, Cline) and Vercel's [`agent-browser`](https://agent-browser.dev/) CLI.

### Setup

**Use it in your own project** (most users). In your project folder:
```bash
npm install --save-dev wick-ag-lens
npx playwright install chromium
```
Then run it from that folder with `npx wick-ag-lens audit <url>`. Every example in this guide uses that form.

**Optional: let the agent scout pages it does not know** (recommended for user journeys and logins). In the same project:
```bash
npm install --save-dev agent-browser
npx agent-browser doctor        # checks that it can find Chrome or Chromium
```
[`agent-browser`](https://agent-browser.dev/) lets the agent browse the page, find the selectors and sign in before it runs the audit. Without it, the agent can still audit pages whose selectors it already knows, and it can fall back to Playwright MCP if your AI client has that configured. If it has neither, it tells you which tool is missing; it does not guess selectors. The version used in our evaluation is 0.44.0.

**Work on this repository** (contributors). In a clone of the repository:
```bash
cd cli
npm install
npx playwright install chromium
```
From a clone, run the commands as `node index.js audit <url>` inside the `cli` folder instead of `npx wick-ag-lens audit <url>`; everything else is the same.

---

## Headless CLI Automation

Run a baseline audit against any public URL:
```bash
npx wick-ag-lens audit https://example.com
```
*(From a clone of the repository: `node index.js audit https://example.com`, inside the `cli` folder.)*

### Getting Help in the Terminal

Every command describes itself, so you can find an option or an audit id without opening this document:

```bash
npx wick-ag-lens --help          # the commands: audit, audits, summary, install-skill
npx wick-ag-lens audit --help    # every option of the audit command (--audits, --step, --wcag-level, --output, ...)
npx wick-ag-lens audits          # every audit id, with name, severity and WCAG level
npx wick-ag-lens audits --help   # its options (--id, --details, --json)
npx wick-ag-lens summary --help  # its options (--audit, --step, --informative, --json)
```

The WICK MCP server has no help command: your AI client shows each tool's description and parameters in its tool list, and the `list_audits` tool returns the audit ids. `agent-browser` has its own `agent-browser --help`.

### CLI Options

You can pass several arguments to customize the run:

* `--audits <list>`: Comma-separated list of the audits to run. Each entry is an exact id (`v-doc-title`), a glob (`v-*` = every violation audit) or an exclusion with a leading `!` (`!i-focus-order`). See [Choosing Which Audits Run](#choosing-which-audits-run) for the rules and many examples. If omitted, all available audits (both **Violations & Warnings** and **Informative & Structure**) are evaluated by default. An id that does not exist, or a pattern that matches no audit, is rejected with an error (and "did you mean" suggestions) instead of running nothing. List every id with `npx wick-ag-lens audits`, or see the [Audit Reference](#audit-reference-every-audit-id).
* `--wcag-version <versions>`: Comma-separated list to strictly filter executed audits by WCAG version (e.g., `2.0,2.1,2.2`). If omitted, all supported versions are evaluated by default. Filters apply per rule **and per result type**: for example text contrast reports only the AA failures when `AAA` is not selected, exactly like the extension's checkboxes.
* `--wcag-level <levels>`: Comma-separated list to strictly filter executed audits by WCAG conformance level (e.g., `A,AA,AAA`). If omitted, all supported levels are evaluated by default.

### Listing the Audit IDs (`audits`)

You do not need the source code to find an id. This prints every audit with its id, name, category, severity and WCAG level (the same list as the [Audit Reference](#audit-reference-every-audit-id)):

```bash
npx wick-ag-lens audits                                 # all audits, grouped by tab
npx wick-ag-lens audits --id v-empty-buttons --details  # one or a few, with what / why / fix
npx wick-ag-lens audits --json                          # machine-readable (an array)
npx wick-ag-lens audits --id 'v-*,!v-generic-link'      # preview what a selection would run (same syntax as --audits)
```

### Choosing Which Audits Run

You do not have to list every audit you want. Each entry of `--audits` (CLI) or `requestedAudits` (MCP) is one of:

| Entry | Meaning |
| --- | --- |
| `v-doc-title` | One exact audit id. |
| `v-*` | A glob. `*` matches any characters, `?` matches exactly one. |
| `!i-focus-order` | An **exclusion**: remove what this id or glob matches from the selection so far. |

**The rules**

1. Entries apply **left to right**, on a selection that starts **empty**.
2. A plain entry adds what it matches. A `!` entry removes what it matches.
3. If the **first** entry starts with `!`, the selection starts as **every audit** instead. So `!i-focus-order` means "everything except the focus order", exactly like `*,!i-focus-order`.
4. Ids start with `v-` (**Violations & Warnings** tab) or `i-` (**Informative & Structure** tab), so `v-*` and `i-*` select a whole tab.
5. Typos fail loudly instead of running nothing: an exact id that does not exist, a glob or `!` entry that matches no audit at all, or a selection that ends up empty is an error, and no browser is started.
6. Omitting `--audits` still runs everything. The `--wcag-version` and `--wcag-level` filters are applied **on top** of the audits you select.

**Quote the list.** `*` and `!` are special characters in shells. In **bash/zsh** use single quotes (`'v-*,!v-generic-link'`): inside double quotes, bash history expansion turns `!i-focus-order` into an "event not found" error. In **PowerShell** single or double quotes both work. In **cmd.exe** use double quotes.

**Examples** (bash; the MCP form is the same list as a JSON array)

| `--audits` | What runs |
| --- | --- |
| `'v-*'` | Only the violations and warnings. No informative audits (no focus order, no heading outline, and so on). |
| `'i-*'` | Only the informative and structure audits. |
| `'!i-focus-order'` | Everything except the focus order. No need to list the other audits. |
| `'*,!i-focus-order'` | The same as above, written explicitly. |
| `'!i-*'` | Everything except the informative audits (the same as `'v-*'`). |
| `'!i-focus-order,!i-touch-targets'` | Everything except those two audits. |
| `'!i-*-order'` | Everything except informative audits whose id ends in `-order` (a glob can be excluded too). |
| `'v-*,i-focus-order'` | All violations, plus only the focus order from the informative tab. |
| `'v-*,i-focus-order,i-touch-targets'` | All violations, plus those two informative audits. |
| `'v-*,!v-generic-link'` | All violations except the generic-link-text check. |
| `'v-*-link*'` | Every violation audit with `-link` in its id (for example `v-empty-links` and `v-suspicious-links`, but also `v-generic-link`). |
| `'v-*-link*,!v-generic-link'` | The link audits, minus the generic-link one: `v-empty-links` and `v-suspicious-links`. |
| `'v-missing-?lt'` | `?` matches one character: this selects `v-missing-alt` only. |
| `'v-doc-title,v-empty-links'` | Exactly these two audits (the original syntax, unchanged). |
| `'v-*,!v-*'` | **Error**: the selection ends up empty. |
| `'x-*'` | **Error**: no audit matches the pattern (ids start with `v-` or `i-`). |
| a misspelled id | **Error**: unknown id, with a "did you mean" suggestion. |

**Order matters.** `'v-*,!v-generic-link'` removes the audit after adding the violations, so it ends up excluded. `'!v-generic-link,v-*'` removes it first and then `v-*` adds it back, so it **runs**. Put the exclusions after what they remove.

**Preview a selection** without running a page: `npx wick-ag-lens audits --id 'v-*,!v-generic-link'` lists exactly the audits that selection would run (the MCP tool `list_audits` takes the same list in `ids`).

**Real command lines**

```bash
# CI gate: only violations, only the WCAG 2.1 A/AA ones, no informative audits
npx wick-ag-lens audit "https://example.com" --audits 'v-*' --wcag-version 2.0,2.1 --wcag-level A,AA

# Everything, but skip the (slow, large) focus-order map
npx wick-ag-lens audit "https://example.com" --audits '!i-focus-order'

# Violations plus the focus order, over a two-step journey
npx wick-ag-lens audit "https://example.com" --audits 'v-*,i-focus-order' --step "click::#open-nav"
```

```powershell
npx wick-ag-lens audit "https://example.com" --audits 'v-*,!v-generic-link'
```

MCP equivalents:

```jsonc
{ "url": "https://example.com", "requestedAudits": ["v-*"] }                        // only violations
{ "url": "https://example.com", "requestedAudits": ["!i-focus-order"] }             // all but the focus order
{ "url": "https://example.com", "requestedAudits": ["v-*", "i-focus-order"] }       // violations + focus order
```

The WICK MCP server has the same list as the `list_audits` tool, so an AI agent can look ids up without reading any documentation.
* `-w, --width <pixels>`: Sets the viewport width to test responsive layouts (defaults to `1280`).
* `-H, --height <pixels>`: Sets the viewport height to test responsive layouts (defaults to `800`).
* `-s, --screenshot`: Includes a Base64 JPEG screenshot of the rendered page inside the final JSON output.
* `--boxes`: **With `-s`.** Also records where every element the audits return is on the screenshot, so the [report viewer](#visual-html-report-viewer) can highlight it. Off by default; without `-s` it has no effect (a line on stderr says so). See [Element boxes](#element-boxes---boxes--includeboxes).
- `-q, --screenshot-quality <quality>`: Sets the JPEG screenshot quality on a `1`–`100` scale when `-s` is enabled (defaults to `50`: text stays readable and the report is smaller; raise it for sharper images). An image that is identical to the previous step's is stored once, see [`screenshot_table`](#3-element_table-each-page-element-written-once).
* `--wait-for-selector <selector>`: **Once, before the baseline audit (step 1).** After the page loads, waits until a CSS selector is in the DOM (up to 15 seconds, then the run fails). Use it when the page builds itself after load (a SPA, a late widget), so step 1 audits the finished page. It adds no step to the report. Runs before `--wait-ms` when both are given.
* `--wait-ms <milliseconds>`: **Once, before the baseline audit (step 1).** After the page has loaded (and after `--wait-for-selector`, if given), pauses for a fixed time, on top of the automatic wait for the page to settle ([how it works](#how-the-cli-decides-when-the-page-is-ready-to-audit)). It adds no step to the report. Prefer `--wait-for-selector` when there is an element to wait for; use this when there is not.
* `--step <step>`: Executable post-baseline interaction step (e.g., `click::#open-modal`, `fill::#email::invalid`). Can be repeated to build a multi-step user journey; each step captures a full accessibility delta diff. To wait **between** actions, use a `wait::` step (see [Waiting: before the baseline or between steps](#waiting-before-the-baseline-or-between-steps)).
* `--login-url <url>`: URL to navigate to for authentication before running the audit.
* `-u, --user <user>`: Shorthand username for standard 2-field login forms.
* `-p, --pass <pass>`: Shorthand password for standard 2-field login forms.
* `--auth-step <step>`: Executable pre-audit auth pipeline step (e.g., `fill::#company::Acme`). Can be repeated.
* `--auth-script <path>`: Path to a custom JavaScript module exporting an async login function.
* `-i, --interactive`: Launches a visible browser for 30 seconds to manually solve Captchas/MFA or Cookie banners.
* `-a, --auth-state <path>`: Path to a Playwright storage state JSON file (cookies/localStorage), compatible with Playwright and `agent-browser state save`.
  * **Load:** if the file exists, the session is loaded into the browser before the audit, so protected pages are audited logged in. No login flags are needed.
  * **Save after a login (headless):** combine `-a` with a login (`--login-url` + `--auth-step` or `-u`/`-p`, or `--auth-script`) and the session that login created is written to the file. Later runs then only need `-a`. See [Log In Once, Save the Session, Reuse It](#log-in-once-save-the-session-reuse-it-headless). If the login produces no cookies or localStorage (for example, wrong credentials), nothing is written, so a good existing file is never replaced by a logged-out one.
  * **Save in interactive mode:** with `-i`, the session is also written after the 30-second manual window (CAPTCHAs, MFA).
  * `-a` on its own (no login flags, no `-i`) only loads; it never creates or changes the file.
  * The file holds live session cookies in plaintext. It is created owner-only (`0600`) where the OS supports it; keep it out of version control.
* `-o, --output <file>`: Saves the full JSON report to the file (missing folders are created, an existing file is replaced) and prints a short summary on stdout instead of the JSON. See [Saving the Report and Reading It Short](#saving-the-report-and-reading-it-short---output-summary).

### Saving the Report and Reading It Short (`--output`, `summary`)

**Where the output goes.** The report is the only thing on stdout; progress lines (`[Audit] ...`, `[Auth] ...`) go to stderr. So `audit ... > report.json` writes plain JSON. (Files saved by 3.0.0 have the progress lines in front of the JSON; `summary` and the viewer still read them.)

**A failed step keeps the report.** If a step fails (for example a selector that never appears), the steps before it are kept, the report gets an `error` entry (`{ step, stage, interaction, message }`; a `fill` value is left out), the browser is closed, and the exit code is `1`.

**`--output` and `summary`.** A full report is often 100-500 KB. To keep it out of a terminal or an agent's context without losing what has to be fixed:
```bash
npx wick-ag-lens audit "https://example.com" --step "click::#menu" --output ./wick-report.json   # full JSON to the file, summary on stdout
npx wick-ag-lens summary ./wick-report.json                     # the same summary again
npx wick-ag-lens summary ./wick-report.json --audit v-missing-alt,v-empty-buttons   # snippets, issues and the fix
```
* The **summary** lists, per step: the action, the URL, the page's counts, every **new** finding as `severity  auditId  (count)  selector, selector, ...` (all selectors), and the resolved audits. Violations and warnings only; add `--informative` for structure findings. `--step <n>` limits it to one step; `--json` prints the same data as compact JSON.
* **`--audit <ids>`** takes the same list as `audit --audits`: exact ids, globs and `!` exclusions (see [Choosing Which Audits Run](#choosing-which-audits-run)). With a pattern, audits that have no findings in the report are left out, so `--audit 'v-*'` prints only the violation audits that found something. An exact id with no findings still prints a "no findings" line. For each audit it prints every element (selector, HTML snippet, issue text) in every step, then what it checks, why it matters, how to fix it, the WCAG link, and its detection type and limit.
* An unknown id is rejected with a suggestion, as in `audit --audits`.

---

## Step Actions & Keyboard Reference

Both `--auth-step` (which executes silently before the baseline scan to establish a session) and `--step` (which executes sequentially after the baseline scan and records an accessibility diff per step) use the `action::target::value` format.

### Supported Actions
| Action | Syntax | Behavior |
| :--- | :--- | :--- |
| **`click`** | `click::<selector>` | Clicks the target element (buttons, links, tabs, accordions, checkboxes). |
| **`fill`** | `fill::<selector>::<value>` | Clears an input or textarea and enters `<value>`, firing standard DOM input events. |
| **`select`** | `select::<selector>::<value>` | Chooses an `<option>` inside a native `<select>` element by option value or label. |
| **`press`** | `press::<selector>::<key>` | Focuses `<selector>` and dispatches `<key>`. Use `active` as the selector (`press::active::<key>`) to send keystrokes to the currently focused element without resetting tab order. |
| **`hover`** | `hover::<selector>` | Moves the cursor over `<selector>` to reveal tooltips, dropdowns, or hover states. |
| **`wait`** | `wait::<ms_or_selector>` | Waits at this point of the journey, for a duration in milliseconds (`wait::1000`, digits only) or until a CSS selector appears (`wait::.toast-alert`, up to 15 seconds, then the run fails). Like every step, it adds an entry to the report (normally with no changes). |

### Supported Keys for `press`
The `press` action accepts standard **W3C `KeyboardEvent.key`** names (case-sensitive):
* **Navigation & Focus:** `Enter`, `Tab`, `Escape`, `Space`, `Backspace`, `Delete`, `Home`, `End`, `PageUp`, `PageDown`
* **Directional Arrows:** `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`
* **Function Keys:** `F1` – `F12`
* **Characters & Digits:** `a`–`z`, `A`–`Z`, `0`–`9`
* **Modifier Combinations (joined with `+`):** `Shift+Tab`, `Control+a`, `Alt+ArrowDown`, `Meta+Enter` *(Supported modifiers: `Shift`, `Control`, `Alt`, `Meta`, `ControlOrMeta`)*

### Waiting: before the baseline or between steps

`--wait-for-selector` and `--wait-ms` wait the same ways as a `wait::` step, but at a different moment:

| | `--wait-for-selector` / `--wait-ms` | `--step "wait::<ms_or_selector>"` |
| :-- | :-- | :-- |
| **When it runs** | Once, right after the page loads, before the baseline audit | At its position in the journey, after the steps before it |
| **Report** | Adds nothing: step 1 simply starts later, on the settled page | Adds its own entry to `audit_trail` (usually with no changes) |
| **Waits for** | A selector (`--wait-for-selector`), then a fixed time (`--wait-ms`). Either or both | A fixed time (digits only, `wait::1500`) or a selector (anything else, `wait::.toast`) |
| **Timeout** | 15 seconds for the selector, then the run fails | 15 seconds for the selector, then the run fails |
| **WICK MCP** | `waitForSelector`, `waitMs` on `audit_baseline` | `interact_and_diff` with action `wait` |
| **Use it when** | The page builds itself after load, and the baseline would otherwise audit a half-built page | Something appears after an action (a toast after a search, the password field on the second screen of a login) |

* **Wait for something, not for time.** A selector wait ends as soon as the page is ready; a fixed pause is slow when the page is early and flaky when it is late.
* These waits are in addition to the automatic wait described in [How the CLI Decides When the Page Is Ready to Audit](#how-the-cli-decides-when-the-page-is-ready-to-audit), which always runs before the baseline and after every step.
* A baseline taken too early reports problems that later show up as "resolved" or "new" in step 2. If that happens, add a baseline wait rather than a `wait::` step.
* `--auth-step` can also use `wait::` (for example between the two screens of a login); those waits run before the audit and appear in no report.

---

### How the CLI Decides When the Page Is Ready to Audit

Audits run on a **settled** page. A click, a fill or a key press starts work in the page (a router renders, a request is sent, a menu animates), and an audit taken a moment too early would report a half-built page, then report the same elements as new or resolved in the next step. So after the page load and after every step, the scanner waits until the page is quiet, and only then audits. This is not the extension's mechanism (the extension has a 750 ms debounce on a long-lived page, see the [main README](https://github.com/sclavijosuero/wick-ag-lens/blob/main/README.md#how-the-systems-handle-fast-sequential-clicks)); the CLI and the MCP server use the following, which needs nothing from the extension.

**What "quiet" means.** The page is settled when, for **1.25 seconds in a row**, both of these are true:

1. **The DOM is not changing.** A `MutationObserver` that the scanner puts in every page and every iframe (before the page's own scripts run, so it survives navigations) records when something relevant last changed: elements added or removed, or one of the attributes `class`, `style`, `hidden`, `disabled`, `inert`, `aria-hidden`, `aria-expanded`, `open`, `data-state` (the same changes the extension reacts to). Text typed into a field is not a change. Every change restarts the 1.25 s.
2. **No request is in flight.** The scanner counts the page's own requests (documents, scripts, styles, images, fonts, `fetch` and XHR) from the moment they start until they finish or fail. While one is open the page is not settled, and the 1.25 s counts from when the last one finished. Streams that stay open on purpose (server-sent events, WebSockets) are not counted, or they would block the wait for ever.

**How long it can take.** The wait never goes on without limit:

| After | The page is audited at the latest after | If requests are still in flight at that moment |
| :-- | :-- | :-- |
| a `--step` (and each `interact_and_diff`) | **2.5 s** | it keeps waiting for them, up to **8 s** |
| the page load (the baseline, step 1) | **10 s** | it keeps waiting for them, up to **15 s** |

A page that never goes quiet (a ticking clock, an auto-advancing carousel) is audited at that limit, with a line on stderr, `The page was still changing after 2.5s; auditing it as it is.` The same limit applies to a page that is simply slow: use `--wait-for-selector` or a `wait::` step for something you know must appear.

**What a step does, in order.**

1. The action runs (click, fill, select, press, hover, or wait).
2. The scanner waits for the page to load its document (`domcontentloaded`), then for the page to settle as above. The clock starts when the action has finished.
3. The audits run on the settled page (a few milliseconds to a few hundred, see `execution_time_ms`). They do not change the page, so they cannot restart the wait.
4. The delta is recorded, and the next step starts.

**The baseline (step 1)** follows the same idea: it opens the page (up to 45 s for `domcontentloaded`, then up to 8 s for the network to go idle), waits for `--wait-for-selector` and `--wait-ms` if you gave them, scrolls the page once to trigger lazy content, waits for it to settle, scrolls back to the top, and audits.

**What this means in practice.**

* A step that changes nothing (a `wait::300`, a key press that moves nothing) costs about 1.3 to 1.6 s instead of a fixed 2.5 s. A 10-step journey is about 10 to 15 seconds faster than in 3.x.
* A response that arrives late (an API that takes 1.8 s, then renders) is audited, because the request is in flight. Several changes less than 1.25 s apart are audited together, after the last one.
* One thing cannot be seen: a render that starts from a bare `setTimeout` later than 1.25 s after the action, with no request and no earlier change. Wait for it with `wait::<selector>`.
* `execution_time_ms` in each step is only the time the audits took. It does not include any of the waiting above.

## CLI Usage Examples

### 1. WCAG Version & Level Filter: 2.0 & 2.1, Levels A & AA (`--wcag-version`, `--wcag-level`)
Filters the rule engine to run only rules mapped to WCAG versions `2.0` and `2.1` at conformance levels `A` and `AA` (which together represent standard WCAG 2.1 AA compliance), excluding Level AAA and WCAG 2.2 checks.
```bash
npx wick-ag-lens audit "https://example.com" --wcag-version="2.0,2.1" --wcag-level="A,AA"
```

### 2. Targeted Audit Subset (`--audits`)
Runs in **bash**, only a specific comma-separated list of rule IDs instead of the full suite—ideal for fast CI smoke checks on high-priority issues like document titles, image alt text, empty links, and unlabeled form inputs.
```bash
npx wick-ag-lens audit "https://example.com" \
  --audits "v-doc-title,v-missing-alt,v-empty-links,v-unlabeled-inputs"
```
The same command in **PowerShell**, which continues lines with a backtick (`` ` ``) instead of `\`:
```powershell
npx wick-ag-lens audit "https://example.com" `
  --audits "v-doc-title,v-missing-alt,v-empty-links,v-unlabeled-inputs"
```

Instead of listing ids, `--audits` also accepts globs and exclusions, see [Choosing Which Audits Run](#choosing-which-audits-run):
```bash
npx wick-ag-lens audit "https://example.com" --audits 'v-*'                    # all violations, no informative audits
npx wick-ag-lens audit "https://example.com" --audits '!i-focus-order'         # everything except the focus order
npx wick-ag-lens audit "https://example.com" --audits 'v-*,i-focus-order'      # all violations plus the focus order
```

### 3. Focus Order Mapping & Dynamic Shift Detection (`i-focus-order`)
Maps the complete tab-focus sequence of the page on initial load (Step 1), then opens a navigation drawer (Step 2, the `--step` below) and outputs the updated focus sequence in `page_state_maps.focus_order`. The page load is always Step 1 and needs no flag.
```bash
npx wick-ag-lens audit "https://example.com" \
  --audits "i-focus-order" \
  --step "click::button#open-nav-drawer"
```

### 4. Mobile Layout & Responsive Test (iPhone 13 Viewport)
Emulates a `390x844` mobile viewport to catch responsive reflow issues, mobile menu accessibility flaws, and undersized touch targets.
```bash
npx wick-ag-lens audit "https://www.mywebapp.com/" -w 390 -H 844
```

### 5. Single Interaction & Delta Diff with Screenshot
Captures a baseline audit on page load, clicks the navigation menu button, waits for the DOM to settle, and logs only the newly introduced or resolved findings along with Base64 screenshots at each step.
```bash
npx wick-ag-lens audit "https://example.com" \
  --step "click::button#open-navigation-menu" \
  -s
```

### 6. Multi-Step Navigation & Theme Toggle Sequence
Executes a sequence of UI interactions—opening a menu, navigating to settings, and toggling dark mode—producing an isolated step-by-step accessibility diff (such as new color-contrast violations in dark mode). The `-s` flag saves a screenshot at every step, the page load included (4 here), for the [report viewer](#visual-html-report-viewer).
```bash
npx wick-ag-lens audit "https://example.com" \
  --step "click::button#open-menu" \
  --step "click::a#settings-link" \
  --step "click::button#toggle-dark-mode" \
  -s
```

### 7. Single-Page Application (SPA) Hydration & Targeted Rules
A dashboard that builds itself after the page loads would be audited half-built. This waits for it **before the baseline**, then audits only the rules you care about.
```bash
npx wick-ag-lens audit "https://example.com/analytics" \
  --wait-for-selector ".dashboard-chart-ready" \
  --wait-ms 1500 \
  --audits "v-heading-errors,v-unlabeled-inputs,i-accessible-name"
```
What happens, in order:
1. The page loads.
2. `--wait-for-selector` holds until `.dashboard-chart-ready` is in the DOM (up to 15 seconds, then the run fails). This is the real "the page is ready" signal.
3. `--wait-ms 1500` then pauses another 1.5 seconds so animations can finish. Optional: keep it only if the widget keeps changing after it mounts.
4. The baseline audit runs (step 1) on the settled page, with only the three listed rules.

The report has **one** entry (step 1): both waits happen before it and add no entry. There is no `--step`, so nothing else is recorded. To keep waiting *after* an action (for example for a toast after a click), use a `wait::` step instead; see [Waiting: before the baseline or between steps](#waiting-before-the-baseline-or-between-steps).

### 8. Keyboard Focus Trap & Modal Escape Testing
Opens a modal dialog, presses `Tab` twice on the element that has focus (`active`), then presses `Escape`, and records what the audits see after every action. The command only performs the keystrokes.
```bash
npx wick-ag-lens audit "https://example.com/settings" \
  --step "click::#open-profile-modal" \
  --step "press::active::Tab" \
  --step "press::active::Tab" \
  --step "press::active::Escape"
```

### 9. Form Validation, Dropdown Selection & Hover States
Audits the accessibility of a form as it changes. It selects a country in a dropdown, enters an invalid zip code, submits the form, waits for the validation error banner to appear, and hovers over the help badge to show its tooltip. The audits run after every action, so the report shows which findings each state introduces (for example the error messages and the tooltip) and which ones it resolves.
```bash
npx wick-ag-lens audit "https://example.com/checkout" \
  --step "select::select#country::US" \
  --step "fill::input#zip-code::000" \
  --step "click::button#submit-order" \
  --step "wait::.validation-error-banner" \
  --step "hover::span.cvv-help-tooltip"
```

### 10. Standard 2-Field Login Shorthand
Authenticates through a standard username/password login page before navigating to the protected target URL and running the baseline audit.
```bash
npx wick-ag-lens audit "https://example.com/account" \
  --login-url "https://example.com/login" \
  -u "jdoe@example.com" \
  -p "SuperSecret123"
```

> **Reminder:** `-u` and `-p` only work if the login page matches these selectors. If it doesn't, use `--auth-step` instead (see [example 11](#11-enterprise-multi-field-auth--post-login-spa-workflow)).
> * `-u`: filled into `input[type="text"], input[type="email"], input[type="user"]`
> * `-p`: filled into `input[type="password"]`
> * Then clicks (automatically) `button[type="submit"], input[type="submit"]`


### 11. Enterprise Multi-Field Auth + Post-Login SPA Workflow
Logs into a 3-field corporate portal using `--auth-step`, then uses `--step` to navigate SPA menus, filter a data grid, submit via keyboard, and capture screenshots. Only the seven audits in `--audits` run, and of those, only the ones mapped to WCAG 2.0/2.1 Level A & AA (both filters apply together).
```bash
npx wick-ag-lens audit "https://abi-testing-dojo-demo.azurewebsites.net/" \
  --audits="v-heading-errors,i-touch-targets,v-unlabeled-inputs,i-focus-order,v-placeholder-label,v-label-in-name,i-accessible-name" \
  --wcag-version "2.0,2.1" \
  --wcag-level "A,AA" \
  --login-url "https://abi-testing-dojo-demo.azurewebsites.net/login" \
  --auth-step "fill::#company::Contoso" \
  --auth-step "fill::#user::jdoe" \
  --auth-step "fill::#password::Admin+123" \
  --auth-step "click::#btn-login" \
  --step "click::button.menu-button[title='Security']" \
  --step "click::button.submenu-button[title='Companies']" \
  --step "fill::input[placeholder='Search...']::Contoso" \
  --step "press::active::Enter" \
  -s
```

### 12. Log In Once, Reuse the Session in Every Later Run
Logs in headlessly on the first run and saves the session; every later run reuses it without a login. See [Log In Once, Save the Session, Reuse It](#log-in-once-save-the-session-reuse-it-headless).
```bash
# First run: log in and save
npx wick-ag-lens audit "https://example.com/portal" --login-url "https://example.com/login" -u "jdoe@example.com" -p "$PASS" -a auth-state.json
# Next runs: just reuse
npx wick-ag-lens audit "https://example.com/portal/reports" -a auth-state.json
```

### 13. Manual MFA / Cookie Banner Capture & Headless Session Reuse
Opens a visible browser window for 30 seconds (`-i`), so you can manually clear cookie banners or complete Multi-Factor Authentication (MFA), saves the authenticated cookies/storage to `auth-state.json`, and reuses that session in subsequent headless CI runs.
```bash
# Step A: Interactive capture (run once locally)
npx wick-ag-lens audit "https://example.com/portal" -i -a auth-state.json

# Step B: Headless CI audit reusing the saved session
npx wick-ag-lens audit "https://example.com/portal" -a auth-state.json --wcag-level="A,AA"
```

### 14. Custom JavaScript Authentication Module
Delegates complex SSO, OAuth, or multi-page redirect logins to a custom Playwright script (`async (page) => { ... }`) before running the audit.
```bash
TEST_USER="jdoe@example.com" TEST_PASS="$APP_PASSWORD" \
npx wick-ag-lens audit "https://example.com/workspace" \
  --auth-script "./scripts/sso-login.mjs" \
  --step "click::button#new-project"
```
Basic example of `./scripts/sso-login.mjs`: an ES module whose default export receives the Playwright `page`, signs in, and returns once the logged-in page is ready. Read the credentials from environment variables (`TEST_USER`, `TEST_PASS`) so they never end up in the file. For a longer, multi-screen SSO script, see [Custom Authentication Script](#3-custom-authentication-script---auth-script--authscript).
```javascript
// scripts/sso-login.mjs

export default async function (page) {
  await page.goto('https://example.com/login');
  await page.fill('#email', process.env.TEST_USER);
  await page.fill('#password', process.env.TEST_PASS);
  await page.click('button[type="submit"]');
  await page.waitForURL('**/workspace');   // wait until the login has finished
}
```

---

## Authentication Strategies (5 Methods)

WICK-AG-Lens supports **five distinct methods** to authenticate and bypass login screens across both the CLI (`-u`/`-p`, `--auth-step`, `--auth-script`, `-i`/`-a`) and the WICK MCP server (`user`/`pass`, `authSteps`, `authScript`, `authState`).

> **Want to compare the methods?** [`docs/auth-examples.md`](./docs/auth-examples.md) shows the **same audit and interaction implemented once per login method**, side by side, for the CLI and for WICK MCP.

> **Behind Okta, Microsoft Entra ID or another SSO?** Follow the [Step-by-Step SSO Guide](#auditing-an-app-behind-single-sign-on-sso-step-by-step-guide), which also shows how to put the sign-in in an automated Playwright test.

### 1. Standard 2-Field Login (Shorthand)
Use `-u` and `-p` alongside `--login-url` (or `loginUrl`, `user`, and `pass` in WICK MCP `audit_baseline`) for straightforward single-page login forms.

* **When to use:** Simple forms consisting of a username or email field, a password field, and a submit button on a single page. Under the hood, this automatically compiles into a 3-step pipeline targeting:
  1. **Username / Email:** `input[type="text"], input[type="email"], input[type="user"]`
  2. **Password:** `input[type="password"]`
  3. **Submit:** `button[type="submit"], input[type="submit"]`

```bash
npx wick-ag-lens audit "https://example.com/account" \
  --login-url "https://example.com/login" \
  -u "jdoe@example.com" \
  -p "SuperSecret123"
```

### 2. Complex & Multi-Step Action Pipeline
**When to use:** Forms that require extra fields (like "Company" or "Tenant ID"), or Single Sign-On (SSO) flows (like Okta or Microsoft) where you must submit an email on screen one and enter a password on screen two.
You can chain multiple `--auth-step` flags using the `action::selector::value` format (or pass an `authSteps` array in WICK MCP `audit_baseline`).
*Supported actions: `fill`, `select`, `click`, `press`, `hover`, `wait` (accepts milliseconds or a CSS selector).*

*Example (Multi-Field Form - Username, Password, and Company):*
```bash
npx wick-ag-lens audit https://app.com/dashboard \
  --login-url https://app.com/login \
  --auth-step "fill::input[name='company']::MyCompany" \
  --auth-step "fill::input[name='username']::admin" \
  --auth-step "fill::input[type='password']::1234" \
  --auth-step "click::button[type='submit']"
```

*Example (Multi-Page SSO - Wait for password field to appear):*
```bash
npx wick-ag-lens audit https://app.com/dashboard \
  --login-url https://app.com/login \
  --auth-step "fill::#email-input::admin@company.com" \
  --auth-step "click::#next-btn" \
  --auth-step "wait::#password-input" \
  --auth-step "fill::#password-input::secret123" \
  --auth-step "click::#submit-btn"
```

### 3. Custom Authentication Script (`--auth-script` / `authScript`)
For complex enterprise authentication flows—such as multi-page SSO redirects (Okta, Microsoft Entra ID / Azure AD), OAuth handshakes, or conditional prompts—pass a custom ES module exporting an `async (page) => { ... }` function. The scanner passes the active Playwright `page` instance directly into your function before navigating to the target audit URL.

* **CLI Command:**
```bash
TEST_USER="jdoe@contoso.com" TEST_PASS="Admin+123" \
npx wick-ag-lens audit "https://app.contoso.com/dashboard" \
  --auth-script "./scripts/sso-login.mjs" \
  --step "click::button#open-reports"
```

* **Example Script (`./scripts/sso-login.mjs`):** the script is an ES module, so name it `.mjs` (a plain `.js` file fails with `Unexpected token 'export'` unless its folder has `"type": "module"` in `package.json`).
```javascript
export default async function (page) {
  // 1. Navigate to the protected app to trigger the SSO identity provider redirect
  await page.goto('https://app.contoso.com/login', { waitUntil: 'domcontentloaded' });

  // 2. Step 1 of SSO: Enter corporate email and advance
  const emailInput = page.locator('input[type="email"]');
  await emailInput.waitFor({ state: 'visible', timeout: 15000 });
  await emailInput.fill(process.env.TEST_USER);
  await page.click('input[type="submit"], button[type="submit"]');

  // 3. Step 2 of SSO: Wait for password screen to mount, fill credentials, and sign in
  const passwordInput = page.locator('input[type="password"]');
  await passwordInput.waitFor({ state: 'visible', timeout: 15000 });
  await passwordInput.fill(process.env.TEST_PASS);
  await page.click('input[type="submit"], button[type="submit"]');

  // 4. Optional: Dismiss "Stay signed in?" prompt if presented by the IdP
  const staySignedInBtn = page.locator('input#idBtn_Back, button[data-testid="dismiss-prompt"]');
  if (await staySignedInBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
    await staySignedInBtn.click();
  }

  // 5. Wait until redirected back to the authenticated application shell
  await page.waitForURL('https://app.contoso.com/**', { timeout: 20000 });
  await page.waitForSelector('nav.main-navigation', { timeout: 15000 });
}
```

### 4. Interactive State Capture (The "Human Bypass")
**When to use:** Sites with aggressive bot mitigation (Akamai, Cloudflare), invisible reCAPTCHAs, or MFA push notifications to your phone. Launches a visible browser for 30 seconds (`-i`) and exports cookies and `localStorage` to a reusable JSON file (`-a`).
*(See [Handling Enterprise Firewalls & Cookie Banners](#handling-enterprise-firewalls--cookie-banners) below for full instructions).*

### 5. External Browser & `agent-browser` State Handoff (`-a` / `authState`)
**When to use:** AI-driven workflows, encrypted credential vaults, or reusing an active Chrome session you are already logged into without writing login scripts or waiting on a 30-second interactive timer.

Because `agent-browser` and Playwright share the standard `storageState` JSON format (`cookies` and `localStorage`), you can authenticate externally using any of three protocols and pass the exported file straight into WICK-AG-Lens via `-a <path>` (CLI) or `authState` (WICK MCP):

* **Protocol A — AI-Driven Interactive Login (`agent-browser state save`):** An AI agent navigates unfamiliar login forms using compact `@e` accessibility snapshots and saves the resulting session state. `$APP_PASSWORD` is an environment variable you set in your terminal first, so the password is not typed into the command (see how to set it in Protocol B below):
  ```bash
  agent-browser open https://app.example.com/login
  agent-browser snapshot -i
  # Prints the interactive elements, each with a reference (yours will differ):
  #   - heading "Sign in" [level=1, ref=e1]
  #   - textbox "User" [ref=e2]
  #   - textbox "Password" [ref=e3]
  #   - button "Sign in" [ref=e4]

  # The agent reads those lines and picks the references by role and label:
  agent-browser fill @e2 "jdoe@example.com"
  agent-browser fill @e3 "$APP_PASSWORD"
  agent-browser click @e4
  agent-browser wait --url "**/dashboard"
  agent-browser state save auth-state.json

  # Hand off session state to WICK-AG-Lens
  npx wick-ag-lens audit "https://app.example.com/dashboard" -a auth-state.json
  ```
  * **How the `@e` snapshots work:** `agent-browser snapshot -i` prints the interactive elements of the page as short text lines, each with a numbered reference (`@e2`, `@e3`, ...). The numbers are **not fixed**: they depend on the page. The AI agent reads each line's role and label (`textbox "User"`, `button "Sign in"`) to decide which reference is the user field, the password field or the button, so no CSS selectors are needed and the short text costs far fewer tokens than the full DOM. References describe the page at the moment of the snapshot, so after the page changes (a navigation, a new step in the login), take a new `snapshot -i` before using them again.

  More in the [agent-browser snapshots guide](https://agent-browser.dev/snapshots).
* **Protocol B — Encrypted Credential Vault (`agent-browser auth login`):** Store credentials once in `agent-browser`'s AES-256-GCM encrypted vault (`~/.agent-browser/auth/`) so raw passwords never appear in CLI flags or AI prompts, then export the session state. It has two parts, linked only by the name you choose (`my-app`):
  ```bash
  # Part 1 (once): save the login under the name "my-app" in the encrypted vault
  echo "$APP_PASSWORD" | agent-browser auth save my-app \
    --url "https://app.example.com/login" \
    --username "jdoe@example.com" \
    --password-stdin

  # Part 2 (every time you need a session): log in with the saved profile, export the session, audit with it
  agent-browser auth login my-app
  agent-browser state save auth-state.json
  npx wick-ag-lens audit "https://app.example.com/dashboard" -a auth-state.json
  ```
  * **Part 1:** `--password-stdin` makes `agent-browser` read the password from the piped input instead of a `--password` flag, so it stays out of the command line. The login is stored encrypted under the name `my-app`. You do this once.
  * **Part 2:** `auth login my-app` signs in with the saved login, `state save` writes the session to a file, and `-a` gives that file to WICK-AG-Lens, which never sees the password.
  * **Keep the password out of your shell history:** do not type it inside `echo "..."`. Put it in `$APP_PASSWORD` first. In Git Bash (what you type is not shown and is not saved to history):
    ```text
    $ read -s -p "Password: " APP_PASSWORD
    Password:                      <- type or paste the password here, then press Enter
    $
    ```
    The value can come from anywhere (a CI secret, a password-manager CLI, ...); the commands only need the variable to exist. In PowerShell it is `$env:APP_PASSWORD`.
  * **Non-standard login pages:** if `agent-browser` does not find the fields, add `--username-selector`, `--password-selector` or `--submit-selector` (CSS selectors) to `auth save`.

  **More information:** [agent-browser Security guide](https://agent-browser.dev/security) (the auth vault).
* **Protocol C — Live Chrome Session Reuse (`--auto-connect`):** Attach `agent-browser` to an already-authenticated local Chrome window (launched with remote debugging) to extract cookies/storage past corporate SSO, hardware security keys, or 2FA:
  1. **Start Chrome yourself with remote debugging on.** `agent-browser` cannot attach to a normal Chrome window: the flag `--remote-debugging-port` must be present when Chrome starts. Close every Chrome window first, because a Chrome that is already running ignores the flag. Then launch it from a terminal:
     ```bash
     # Windows
     "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
     # macOS
     "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222
     # Linux
     google-chrome --remote-debugging-port=9222
     ```
  2. **Log in by hand in that window**, as you normally would (SSO, security key, 2FA). Leave the window open.
  3. **Export the session.** With `--auto-connect`, `agent-browser` finds that running Chrome on the debugging port and saves its cookies and `localStorage` to a file. Nothing is typed or clicked in the window.
  4. **Audit with the file.** WICK-AG-Lens opens its **own** browser and loads the file (`-a`), so it does not touch your Chrome window.
  ```bash
  agent-browser --auto-connect state save auth-state.json
  npx wick-ag-lens audit "https://app.example.com/dashboard" -a auth-state.json
  ```
  More about attaching to a running Chrome: [agent-browser CDP mode](https://agent-browser.dev/cdp-mode).
  > **Security:** `--remote-debugging-port` lets any program on your machine control that Chrome and read its cookies. Use it only on a machine you trust, and close that Chrome when you finish. `sessionStorage` is not saved (see [What the handoff covers](#what-the-handoff-covers-and-what-it-does-not)).

&nbsp;

> **No external tool needed:** WICK-AG-Lens can also create the state file itself, headlessly, from any of its own login methods. See [Log In Once, Save the Session, Reuse It](#log-in-once-save-the-session-reuse-it-headless).

*(Security Note: Saved `storageState` files contain live session tokens in plaintext—always exclude `*-state.json` in `.gitignore` and delete temporary state files after your audit completes).*

#### What the handoff covers, and what it does not
The handoff passes a **file**, not a browser. `agent-browser` and WICK-AG-Lens each run their **own** browser; the only thing that travels between them is the `storageState` file.

| | Covered | Not covered |
| :-- | :-- | :-- |
| **Carried in the file** | Cookies, and `localStorage` of every origin that was open when `state save` ran | `sessionStorage`, in-memory tokens, the open tabs and the page the user was on |
| **Session lifetime** | Once loaded, the session lives in WICK-AG-Lens's browser for the **whole** audit: every `--step` (CLI) or `interact_and_diff` call (WICK MCP) reuses it | The file is a snapshot: if the server expires the session, or rotates a token, the file goes stale (sign in again and save a new one) |
| **Apps that keep the token only in `sessionStorage`** | | They will look logged out. Log in **inside** WICK-AG-Lens instead (`--auth-step` / `authSteps`, or `--auth-script` / `authScript`): that browser, and its `sessionStorage`, stay open for the whole journey |
| **Sharing one live browser** | | Attaching WICK-AG-Lens to the browser `agent-browser` is driving (over the Chrome DevTools Protocol) is **not implemented**; it is being evaluated |

What happens, in order, when you use the handoff:

```mermaid
sequenceDiagram
    autonumber
    participant AB as agent-browser (its own browser)
    participant F as state file (storageState)
    participant W as WICK-AG-Lens (its own browser)
    AB->>AB: open the login page, read the snapshot, fill and submit
    AB->>F: state save: cookies + localStorage
    Note over AB,F: sessionStorage is not written
    AB-->>AB: closed (optional): nothing else is needed from it
    W->>F: -a / authState: load the file into a NEW browser context
    W->>W: baseline: open the target URL, already signed in
    loop every --step / interact_and_diff
        W->>W: act, settle, audit, report only what changed
    end
    W-->>W: JSON report (url of step 1 tells you whether the login held)
```

If a handoff did not work, look at `audit_trail[0].url` in the report: if it is the sign-in page, the file did not carry a valid session.

> Not shown, because it is not implemented: a second path where WICK-AG-Lens connects to the running `agent-browser` browser and shares its live session (including `sessionStorage`).

### Log In Once, Save the Session, Reuse It (Headless)

Logging in on every run is slow, and some logins cannot be repeated at all (rate limits, MFA, one-time codes). WICK-AG-Lens can save the session created by **any** of its login methods and reuse it afterwards, with no browser window and no human:

| | Save the session after logging in | Reuse it later (no login) |
| :--- | :--- | :--- |
| **CLI** | login flags **+ `-a <file>`** | `-a <file>` alone |
| **WICK MCP** | `audit_baseline` login arguments **+ `saveAuthState: "<file>"`** | `audit_baseline` with `authState: "<file>"` |

**CLI**
```bash
# Run 1: log in (any method: -u/-p, --auth-step pipeline or --auth-script) and save the session
npx wick-ag-lens audit "https://app.example.com/dashboard" \
  --login-url "https://app.example.com/login" \
  --auth-step "fill::#company::Northwind" \
  --auth-step "fill::#user::jdoe" \
  --auth-step "fill::#password::$APP_PASSWORD" \
  --auth-step "click::#btn-login" \
  -a ./auth/app-state.json
# [Auth] Saved session state to /path/auth/app-state.json (3 cookies, 1 origins with localStorage).

# Run 2, 3, 4...: no credentials, no login steps. Just reuse the saved session
npx wick-ag-lens audit "https://app.example.com/reports" -a ./auth/app-state.json
```

**WICK MCP** (`audit_baseline` arguments)
```jsonc
// Session 1: log in and save. The reply gains an "auth_state" key describing what was written.
{
  "url": "https://app.example.com/dashboard",
  "loginUrl": "https://app.example.com/login",
  "authSteps": [
    { "action": "fill", "target": "#company", "value": "Northwind" },
    { "action": "fill", "target": "#user", "value": "jdoe" },
    { "action": "fill", "target": "#password", "value": "..." },
    { "action": "click", "target": "#btn-login" }
  ],
  "saveAuthState": "./auth/app-state.json"
}
// Reply (excerpt): { "audit_trail": [...], "auth_state": { "saved": true, "path": "...", "cookies": 3, "origins": 1 } }

// Any later session: no login arguments at all
{ "url": "https://app.example.com/reports", "authState": "./auth/app-state.json" }
```

**Good to know**
* **Refreshing an expired session:** run the login flags with `-a` (or `saveAuthState`) again. The file is overwritten with the fresh session.
* **Failed logins are not saved.** If the login leaves the browser with no cookies and no localStorage (wrong password, wrong selectors), the file is not written. The CLI prints `NOT writing ...`; WICK MCP replies with `"auth_state": { "saved": false, "reason": "..." }`. A login that fails but still sets cookies (for example an anonymous session cookie) cannot be detected, so verify the audited URL.
* **`saveAuthState` needs a login.** On WICK MCP, passing it without `authScript`, `loginUrl` + `authSteps`, or `loginUrl` + `user`/`pass` is rejected with an error before anything runs.
* **Compatible with other tools:** the file is a standard Playwright `storageState`, so it also works with Playwright and `agent-browser`.
* **Keep it secret:** the file contains live session cookies. Add it to `.gitignore` (for example `*-state.json`), never commit it, and delete it when no longer needed.

### Auditing an App Behind Single Sign-On (SSO): Step-by-Step Guide

With SSO, the app does not show a login form itself. It sends the browser to an **identity provider** (Okta, Microsoft Entra ID / Azure AD, Auth0, Keycloak...) on **another website**, you sign in there, and the provider sends you back to the app. WICK-AG-Lens drives a real browser, so it follows these redirects like a user would. You only have to describe what to click and type on the provider's pages.

**Step 1: Choose your approach**

| Your sign-in | Use (CLI / WICK MCP) | Section |
| :--- | :--- | :--- |
| Provider pages with a user name and password (one or two screens), no MFA | `--auth-step` / `authSteps` | [Recipe A](#recipe-a-sign-in-with-auth-steps-most-common) |
| Conditional prompts, "Stay signed in?" pages, logic that steps cannot express | `--auth-script` / `authScript` | [Recipe B](#recipe-b-sign-in-with-a-script) |
| MFA, CAPTCHA, push approval, hardware key | Sign in by hand once, save the session | [Recipe C](#recipe-c-mfa-or-captcha-sign-in-once-by-hand-reuse-the-session) |
| You run the audit many times (CI, agents) | Add `-a` / `saveAuthState` to any of the above | [Recipe D](#recipe-d-sign-in-once-reuse-everywhere) |

#### Recipe A: Sign in with auth steps (most common)

1. **Open the protected page, not the provider.** Set `--login-url` (WICK MCP: `loginUrl`) to a page of your app that needs a login. It redirects the browser to the provider, so you do not need to know the provider's address.
2. **Describe the provider's pages**, one `--auth-step` per action (`fill`, `click`, `wait`...), in the order a person would do them. Find the selectors with your browser's DevTools on the provider's sign-in page.
3. **Wait for the second screen.** Most providers ask for the user name first and show the password field afterwards. Put a `wait::<password selector>` between the two screens.
4. **Finish with a `wait` on something that only exists inside your app** (a navigation bar, the user's name). This guarantees the browser is back from the provider before the audit starts.
5. **Audit as usual.** The positional URL is the page you want audited.

```bash
npx wick-ag-lens audit "https://app.example.com/dashboard" \
  --audits "v-missing-alt,v-empty-buttons" \
  --login-url "https://app.example.com/dashboard" \
  --auth-step "fill::#username::$SSO_USER" \
  --auth-step "click::#next" \
  --auth-step "wait::#password" \
  --auth-step "fill::#password::$SSO_PASSWORD" \
  --auth-step "click::#sign-in" \
  --auth-step "wait::nav.main-navigation"
```
The same in WICK MCP (`audit_baseline` arguments): `loginUrl` is the protected page and `authSteps` is the same list as `{ "action": "fill", "target": "#username", "value": "..." }` objects. Later `interact_and_diff` calls keep the signed-in session.

#### Recipe B: Sign in with a script

Use it when the steps are not enough, for example to dismiss an optional "Stay signed in?" prompt. Your script receives the Playwright `page` and must leave it signed in on the app. See the full example in [Custom Authentication Script](#3-custom-authentication-script---auth-script--authscript). **Save the script as `.mjs`** (for example `sso-login.mjs`): it is an ES module, and a plain `.js` file fails with `Unexpected token 'export'` unless its folder has `"type": "module"` in `package.json`.

#### Recipe C: MFA or CAPTCHA (sign in once by hand, reuse the session)

A robot cannot answer an MFA prompt, so a person (or another tool) signs in once and WICK-AG-Lens reuses the result:

1. Run with `-i -a sso-state.json`. A visible browser opens for 30 seconds: sign in and approve the MFA. The session is saved to `sso-state.json`. (Or save the file with `agent-browser` or Playwright; see [External Browser & `agent-browser` State Handoff](#5-external-browser--agent-browser-state-handoff--a--authstate).)
2. Audit with only `-a sso-state.json` (WICK MCP: `authState`). No login steps and no provider visit.
3. When the session expires, repeat step 1.

#### Recipe D: Sign in once, reuse everywhere

Add `-a <file>` (WICK MCP: `saveAuthState`) to Recipe A or B and the session is saved right after the login; every later run needs only `-a <file>`. The saved file holds the cookies of **both** websites (the app and the provider), which is what makes the reuse work. Details and examples: [Log In Once, Save the Session, Reuse It](#log-in-once-save-the-session-reuse-it-headless).

**Step 2: Check that you really are signed in**

A sign-in that silently failed produces an audit of the *provider's sign-in page*, which looks like a normal report. Always look at the first step of the JSON report (`audit_trail[0]`):
* `url` must be the page you asked for, on **your app's** address. If it is the provider's address, the login did not complete.
* For extra certainty, audit something that exists only after sign-in and check it is there.

**Step 3: Put it in an automated test (CLI, best practice)**

Run the audit from your own Playwright Test suite so a broken sign-in or a new accessibility problem fails the build. Three tests are enough: a **control** (not signed in, you end on the provider, proving the page really is protected), the **sign-in** itself, and a **save and reuse**.

```javascript
// sso.spec.js - run with: npx playwright test sso.spec.js
import { test, expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';

// Starts a program and lets us `await` it.
const run = promisify(execFile);
// Full path of the installed CLI file.
const WICK = createRequire(import.meta.url).resolve('wick-ag-lens/index.js');

const APP_URL = 'https://app.example.com';
// The page we audit. Opening it redirects to the login provider when nobody is signed in, so it is also what we pass to --login-url and where we land after signing in.
const DASHBOARD_URL = `${APP_URL}/dashboard`;
// Host name only (no https://) of the site that shows the sign-in screens; the test compares it with `new URL(...).host`.
const LOGIN_PROVIDER_HOST = 'login.example-idp.com';

/*
 * The sign-in steps (--auth-step). They run BEFORE the audit starts, so they are not steps of the audit_trail:
 * the audit's step 1 is the baseline of the page you land on after the sign-in.
 */
const SIGN_IN = [
  // Sign-in screen 1, on the login provider's page: user name.
  `fill::#username::${process.env.SSO_USER}`,
  'click::#next',
  // Sign-in screen 2, still on the login provider's page: it appears after screen 1.
  'wait::#password',
  `fill::#password::${process.env.SSO_PASSWORD}`,
  'click::#sign-in',
  // Back on the app: wait for an element that only exists inside the app,
  // so the audit never starts before the browser has returned from the login provider.
  'wait::nav.main-navigation',
].flatMap((step) => ['--auth-step', step]);


/*
 * Runs `wick-ag-lens audit <args>` and returns its audit_trail
 * (the list of steps; step 1 is the baseline).
 */
async function audit(args) {
  
  // maxBuffer: Node's default (1 MB) is too small for a big report. timeout: stops a hung run after 2 minutes.
  const { stdout } = await run(process.execPath, [WICK, 'audit', ...args],
    { maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });

  // stdout is the JSON report (progress lines go to stderr).
  return JSON.parse(stdout).audit_trail;
}


test('control: without signing in, the protected page ends on the identity provider', async () => {
  const [step] = await audit([DASHBOARD_URL, '--audits', 'v-doc-title']);
  expect(new URL(step.url).host).toBe(LOGIN_PROVIDER_HOST);
});

test('signs in through SSO and audits the protected page', async () => {
  const [step] = await audit([DASHBOARD_URL, '--audits', 'v-doc-title', '--login-url', DASHBOARD_URL, ...SIGN_IN]);
  // Back on the app, not stuck on the identity provider.
  expect(step.url).toBe(DASHBOARD_URL);
});

test('signs in once, saves the session, then reuses it with no login', async ({}, testInfo) => {
  // Under test-results/ (git-ignored): never commit it.
  const state = testInfo.outputPath('sso-state.json');

  // Login + save.
  await audit([DASHBOARD_URL, '--login-url', DASHBOARD_URL, ...SIGN_IN, '-a', state]);
  // No login flags at all.
  const [step] = await audit([DASHBOARD_URL, '-a', state]);
  expect(step.url).toBe(DASHBOARD_URL);
});
```
To assert accessibility results too, check `step.new_findings` (for example that a rule you care about reports nothing). The WICK MCP equivalent, called with the official MCP SDK client, is in [Session Protocol & Reading the Results](#session-protocol--reading-the-results).

A complete, runnable version of these tests (CLI and WICK MCP) runs against a local fake identity provider on a different origin: see [`tests/regression/login-methods.spec.js`](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/regression/login-methods.spec.js) in the repository (the SSO method is one of the five it runs, with the CLI and with WICK MCP). It is the best place to copy patterns from.

**Best practices**
* **Use a dedicated test account** without MFA for automated audits, or sign in by hand once (Recipe C) and reuse the saved session.
* **Keep secrets out of files.** Pass the user name and password through environment variables (as above), never write them in scripts, READMEs or CI logs. Note that `--auth-step` values are visible in the process list while the command runs; for shared machines, prefer a saved session (Recipe C or D) or `--auth-script` reading `process.env`.
* **Never commit saved sessions.** Add `*-state.json` to `.gitignore`; the file contains live cookies.
* **Wait for something, not for time.** End the steps with a `wait::<selector>` on an app-only element instead of a fixed number of milliseconds.
* **Always keep the control test.** If the "not signed in" test ever stops ending on the provider, your protected page is no longer protected (or the provider changed) and the signed-in test proves nothing.
* **Refresh expired sessions.** If a reused session starts landing on the provider again, run the login again with `-a` to replace the file.

---

## Screenshots and Element Boxes

Two options record what the page looked like at every step. Both are off by default.

| Option | CLI | WICK MCP | What it adds to the report |
| :--- | :--- | :--- | :--- |
| Screenshot | `-s` | `includeScreenshot: true` | A JPEG screenshot of the visible viewport after every step. |
| Element boxes (new in 4.0.0) | `-s --boxes` | `includeScreenshot: true` and `includeBoxes: true` | Where every element the audits return is on that screenshot. It needs the screenshot: without it, `--boxes` has no effect. |

The [report viewer](#visual-html-report-viewer) shows the screenshot of each step, and with boxes it can highlight the elements over it.

### Screenshots (`-s`)

When you use the `-s` flag (or `includeScreenshot: true` in WICK MCP), the snapshot is embedded dynamically after every action (baseline, clicks, etc.) directly in the JSON output. Each distinct image is written once in `screenshot_table`, and the step points to it with `screenshot` (see [the report layout](#3-element_table-each-page-element-written-once)).

It is exported as a **raw Base64 string** (e.g., `/9j/4AA...`) without the HTML Data URI prefix. This raw format is intentional, as multimodal AI agents using the WICK MCP server require clean Base64 data without HTML prefixes to process visual inputs.

To view the image manually:
1. **In the Browser:** Open a new tab, type `data:image/jpeg;base64,` into the address bar, paste your raw string immediately after it, and hit Enter.
2. **In HTML Custom Reports:** Prepend the prefix inside an image tag's source attribute: 
   `<img src="data:image/jpeg;base64,[YOUR_RAW_STRING]" alt="Audit Screenshot">`

### Element boxes (`--boxes` / `includeBoxes`)

With `-s`, add `--boxes` (WICK MCP: `includeScreenshot: true` and `includeBoxes: true`) to also record **where each element is on the screenshot**. It is off by default, and it has no effect without a screenshot (the CLI prints a line on stderr). The [report viewer](#visual-html-report-viewer) uses the boxes to draw the elements over the image, with a tooltip and an info panel for each, to show the numbered focus order stops, and to show a picture of the element in every expanded row.

```bash
npx wick-ag-lens audit "https://example.com" --step "click::#menu" -s --boxes -o report.json
```

* **Which elements:** every element the audits return at that step, so the findings that persist from earlier steps are included, and so are the focus-order stops. To record fewer, run fewer audits (for example `--audits '!i-focus-order'`).
* **What is recorded:** `[x, y, width, height]` in CSS pixels of the top page's viewport, the same size as the screenshot (`viewport` says it, normally `1280 × 800`). Elements inside same-origin and cross-origin iframes use the same coordinates (the frame's own offset, border and padding are added).
* **Zero-size elements keep their position.** An empty link, an image of 0 × 0 px or a collapsed element still has an `x` and a `y`, which is often exactly what the audit is about. The viewer marks a width or height of only a few pixels (both under 4) with a small square instead of a box.
* **Elements outside the screenshot** (below the fold, or inside a scrolled container) have a box too, but they cannot be drawn: the viewer disables their button and says why. The screenshot is the visible viewport only.
* **Where it is in the report:** the step has `viewport` and `boxes` (`{ "e12": [x, y, w, h] }`, by `element_table` id), see [the JSON format](#cli--mcp-json-output-format). Read it back with `expandReport()`, which gives `element_boxes: [{ selector, htmlSnippet, box }]`.
* **Cost:** the boxes are read in the same pass as the audits (one rectangle per element). On a page of about 1,500 audited elements it adds a fraction of the audit time (see the measurements in `tests/benchmark/reports/`), and about 20 bytes per element to the report.
* **MCP:** `includeBoxes` shows in the full JSON (`full: true`) and in a saved file (`get_audit_trail` with `outputFile`). The default short text view lists no boxes.
* **In the viewer:** see [Element Boxes on the Screenshot](#element-boxes-on-the-screenshot--s---boxes), [Display Focus Order](#display-focus-order) and [Resolved Findings](#resolved-findings).

---

## Handling Enterprise Firewalls & Cookie Banners

Modern enterprise websites often use aggressive bot mitigation (e.g., Akamai), heavy front-end frameworks (e.g., Adobe Experience Manager) with lazy-loaded footers, and intrusive Cookie Consent banners. 

When running a standard headless audit, these protections can result in incomplete scans (missing lazy-loaded elements) or broken CSS selectors (because an injected cookie banner shifts the DOM hierarchy).

WICK CLI solves this using a **Two-Step State Injection Workflow**. By capturing a human-verified browser state once, you can run perfect, fully-hydrated headless audits indefinitely.

### Step 1: The One-Time Setup (Interactive Mode)
Use the `-i` (interactive) flag to launch a visible browser, and the `-a` (auth-state) flag to specify where to save the session data.

```bash
npx wick-ag-lens audit "https://www.mywebsite.com/main.html" --audits="i-focus-order" -i -a "mywebsite-state.json"
```

1. A Chromium window will open and wait for 30 seconds.
2. Manually click "Accept" or "Decline" on the site's cookie banner (or manually log in past any MFA/Captchas).
3. Wait for the 30-second timer to expire. 
4. The CLI will automatically save your pristine, banner-free session (cookies and local storage) into `mywebsite-state.json`.

### Step 2: Fully Automated Headless Audits
For all future runs (or in your CI/CD pipeline), drop the `-i` flag but keep the `-a` flag pointing to your saved state file.

```bash
npx wick-ag-lens audit "https://www.mywebsite.com/main.html" --audits="i-focus-order" -a "mywebsite-state.json"
```

**What happens under the hood:**
* Playwright runs completely headless at maximum speed.
* It injects your saved cookies before the page loads, preventing the cookie banner from rendering and altering the DOM tree.
* It deletes the `navigator.webdriver` flag to spoof a standard human session.
* It performs an automated top-to-bottom scroll (then back to the top) to force `IntersectionObserver` elements (like heavy footers and widgets) to hydrate before capturing the structural accessibility snapshot.

### Troubleshooting Edge Cases: WAF Sinkholes & SPA Timing
Even with state injection, enterprise sites with aggressive Web Application Firewalls (WAFs) and complex client-side routing can present two unique challenges for headless automation:

**1. Akamai "Sinkholing" (Bot Mitigation)**
Enterprise WAFs (such as Akamai or Cloudflare) sometimes detect subtle headless behaviors. Instead of blocking the connection outright, they "sinkhole" the bot by serving a fake 404 "Page Not Found" screen.
* **Resolution:** Target the **root domain** (e.g., `https://www.example.com/`) rather than a deeply nested regional route (e.g., `/qc/fr.html`). Initializing at the root allows the server to evaluate injected cookies and trigger natural HTTP redirects, authenticating the session and bypassing the sinkhole.

**2. SPA Hydration Timing**
Complex Single Page Applications (SPAs) may momentarily display a skeleton screen or 404 placeholder while client-side routes resolve. If Playwright's `networkidle` lifecycle event resolves during that window, the audit may run against the transient state rather than the fully rendered view.
* **Resolution:** Use the built-in timing options to delay baseline execution until the target component mounts:
  * `--wait-for-selector <selector>`: Before the baseline, waits until a specific DOM element (e.g., a persistent nav or hero container) is present.
  * `--wait-ms <milliseconds>`: Before the baseline (and after the selector wait), pauses for a fixed time to allow dynamic scripts to hydrate.
  * To wait *between* steps instead, see [Waiting: before the baseline or between steps](#waiting-before-the-baseline-or-between-steps).

*Example (Waiting for SPA Hydration):*
```bash
npx wick-ag-lens audit https://www.example.com/ --wait-ms 3000 -a "example-state.json"
```

---

## MCP Server & AI Agent Integration

The WICK MCP server (an MCP, Model Context Protocol, server) exposes WICK-AG-Lens tools directly to AI agents (like Claude), allowing them to authenticate, navigate pages, execute full user interactions, and receive delta logs of accessibility barriers created or resolved by their actions. It also pairs seamlessly with external browser automation tools—including Vercel's **`agent-browser`** CLI and the official **Playwright MCP**—via standard session state handoffs.

### Which MCP Is Which

Three different things are called "MCP" in this guide. They do different jobs:

| Name used here | What it is | Its tools | What it does |
| :-- | :-- | :-- | :-- |
| **WICK MCP** | This package's own MCP server (`wick-ag-lens`), started with `npx -y --package=wick-ag-lens wick-mcp` (or `node cli/mcp-server.js` from a clone of the repository). In the agent's tool list its tools appear as `wick-ag-lens:*` | `audit_baseline`, `interact_and_diff`, `get_audit_trail`, `list_audits` | Runs the accessibility audits. It is the same audit engine as the CLI |
| **Playwright MCP** | A separate, general-purpose browser server (`@playwright/mcp`), not part of this package | `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_storage_state`... | Only drives a browser (scouting the page, logging in). It runs no WICK-AG-Lens audits |
| **MCP SDK client** | The official library (`@modelcontextprotocol/sdk`) that code uses to call any MCP server | None. It is not a server | Appears only in the test example below, where it calls the WICK MCP server |

From here on, "WICK MCP" always means the first row and "Playwright MCP" the second. **WICK CLI** is this package's command-line tool (`wick-ag-lens audit`, the same audit engine as WICK MCP, run from a shell). In the CLI and authentication sections above, "MCP" next to the CLI also means WICK MCP. `agent-browser` is neither: it is a command-line tool, not an MCP server.
### Exposed WICK MCP Tools
* `audit_baseline`: Authenticates (if configured) and runs a full baseline audit scan on a target URL. Supports (and, like `interact_and_diff`, `full`: see below):
  * **Authentication:** `loginUrl`, shorthand `user`/`pass`, ordered `authSteps` (`[{ action, target, value }]`), `authScript` (custom JS module path), `authState` (path to an existing Playwright/`agent-browser` storageState JSON file; it is only loaded, never written), and `saveAuthState` (path where the session created by the login above is **written**, to be reused later through `authState`; see [Log In Once, Save the Session, Reuse It](#log-in-once-save-the-session-reuse-it-headless)).
  * **Scope & Filtering:** `requestedAudits` (exact ids, globs and `!` exclusions: `["v-*"]`, `["!i-focus-order"]`, `["v-*", "i-focus-order"]`; see [Choosing Which Audits Run](#choosing-which-audits-run)), `wcagVersions`, and `wcagLevels`.
  * **Viewport & Timing:** `viewportWidth`, `viewportHeight`, `waitMs`, `waitForSelector`, `includeScreenshot` (Base64 JPEG visual context) and `screenshotQuality` (`1`-`100`, defaults to `50`).
* `interact_and_diff`: Executes a post-baseline interaction (`action`: `"click" | "fill" | "select" | "press" | "hover" | "wait"`, `target`, `value`), waits for the page to settle (the same [settle detector](#how-the-cli-decides-when-the-page-is-ready-to-audit) as the CLI: 1.25 s without DOM changes or requests in flight, at most 2.5 s), and returns a delta log of `new_findings` and `resolved_findings`. Also supports `requestedAudits`, `wcagVersions`, `wcagLevels`, `includeScreenshot` and `screenshotQuality`.
* **The default reply is a short text view.** `audit_baseline` and `interact_and_diff` reply with the page counts, every new finding with its severity, audit id, count and all selectors, and the resolved audits. A step that is about 19-100 KB of JSON becomes a few hundred bytes to a few KB. The full data stays in the session for `get_audit_trail`. Pass `full: true` (on `audit_baseline`, `interact_and_diff` and `get_audit_trail`) for the raw JSON instead: it is large, so use it only when the agent needs the data itself in the conversation. `summaryOnly` is still accepted so existing prompts keep working (it is the default now, and `summaryOnly: false` means `full: true`).
* `list_audits`: Lists the audit ids this server can run, with name, category, severity and WCAG level (`ids` to look up a few, `details` to add what / why / fix). `ids` takes the same globs and `!` exclusions as `requestedAudits`, so `["v-*", "!v-generic-link"]` previews exactly what that selection would run. Call it instead of guessing an id: an unknown id, or a pattern that matches nothing, in `requestedAudits` is rejected with an error. The full list is about 17 KB, so ask for the ids you need.
* `get_audit_trail`: Reports on the whole session. By default the reply is the **text summary** of every step (the same as the CLI `summary` command). With `full: true` it is the full chronological Action-State timeline log as JSON, with `global_summary`, `page_state_maps` (`focus_order`), and `audit_dictionary` (very large on a long journey). With `outputFile` (a path), the full trail is **written to that file** and the reply is only a short confirmation (see [Saving the report to a file, and what it costs in tokens](#saving-the-report-to-a-file-and-what-it-costs-in-tokens)). With `auditId` (one id or several, comma-separated), the reply is every element of those audits (selector, HTML snippet, issue) plus what / why / fix and the detection limit. Both can be combined with `outputFile`.

### Session Protocol & Reading the Results

The server keeps **one stateful browser session**. Call the tools in this order:

1. **`audit_baseline`: always first.** Opens a fresh browser, authenticates if configured, loads the `url` and runs the baseline audits scan. Calling it again **closes the previous session** and starts a new one.
2. **`interact_and_diff`: zero or more times.** Each call performs one interaction on the page the baseline opened and audits what changed. Interactions never run concurrently. Calling it before a baseline returns an error (`No active baseline found. Please run 'audit_baseline' first.`).
3. **`get_audit_trail`: any time after the baseline.** Reports on the whole session so far.

#### What each tool returns

Every tool replies with a single MCP `content` item of `type: "text"`. By default `audit_baseline`, `interact_and_diff` and `get_audit_trail` reply with a plain-text short view. With `full: true` the `text` is a compact **JSON string** (no indentation): parse `content[0].text` to get the object. `list_audits` and the `outputFile` confirmation are always JSON. If something fails, `isError` is `true` and the text is an error message (with a stack trace) instead of JSON, so check `isError` before parsing.

| Tool | Parsed JSON | Use it for |
| :--- | :--- | :--- |
| `audit_baseline`, `interact_and_diff` (default) | **Text**: the step's counts and every new finding with all selectors | Driving a journey step by step with a small context |
| `get_audit_trail` (default) | **Text**: the whole journey's summary | Seeing every step's findings at once |
| `get_audit_trail` with `auditId` | **Text**: every element and the fix of the named audits | Writing the remediation without loading the full trail |
| `get_audit_trail` with `outputFile` | A **short confirmation** (JSON): `output_file` (`{ saved, path, bytes, steps }`) and `global_summary`. The full trail goes to the file instead | Keeping the whole report without loading it into the conversation |
| `audit_baseline` with `full: true` | The **full trail** as JSON: `global_summary`, `audit_trail` (one step), `audit_dictionary`, plus `auth_state` (`{ saved, path, cookies, origins }`, only when `saveAuthState` was passed) | The raw starting state of the page |
| `interact_and_diff` with `full: true` | **One step object** only: `step`, `interaction`, `url`, `execution_time_ms`, `health_scores`, `new_findings`, `resolved_findings` (+ `page_state_maps`, `screenshot_base64` when requested). It does **not** repeat earlier steps | The raw data of what this interaction broke or fixed |
| `get_audit_trail` with `full: true` | The **full trail** as JSON, with every step so far | The complete session as data. Very large: prefer `outputFile` |

The full trail has the structure described in [CLI & MCP JSON Output Format](#cli--mcp-json-output-format). Rule descriptions and remediation text live once in `audit_dictionary`: look up a finding's `auditId` there. To choose which audits to run, get the ids from `list_audits` (or the [Audit Reference](#audit-reference-every-audit-id)). To keep an agent's context small, leave `full` off (the default), leave `includeScreenshot` off unless you need it, and filter with `requestedAudits`, `wcagVersions` and `wcagLevels`; then get the snippets and fixes of the audits you report with `get_audit_trail` and `auditId`.

#### Saving the report to a file, and what it costs in tokens

`get_audit_trail` takes an optional `outputFile`: the server writes the full trail (the JSON that `full: true` returns) to that path, creates missing folders, replaces an existing file, and replies with a short confirmation. The file is what the [report viewer](#visual-html-report-viewer) opens, and what any later analysis reads. The model does not have to write it out, so **saving costs almost nothing**. What costs tokens is anything that puts the full report in the model's context, or has the model type it.

The sizes below were **measured with the full JSON replies** (`full: true`; before the short view became the default, so the default replies are far smaller) on the benchmark shop's 15-step journey (login, then 16 entries) by calling the real server, with no model involved ([`tests/benchmark/reports/mcp-reply-sizes-2026-11-28.md`](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/benchmark/reports/mcp-reply-sizes-2026-11-28.md)). The **token figures are estimates** (bytes divided by 3 to 4, a rule of thumb for JSON; the real count depends on the model). A smaller page or a shorter journey is proportionally smaller. "Input" is what the model reads, "output" is what it writes.

The key point: **the replies of the individual calls already carry the findings.** The baseline and the 15 step replies add up to about 95K-130K tokens of context, and the full trail (about 430 KB, 108K-144K tokens) repeats the same data. Calling `get_audit_trail` with `full: true` therefore roughly **doubles** what the report costs in context.

| Call | What comes back | Size | Estimated tokens |
| :-- | :-- | :-- | :-- |
| `audit_baseline` | One entry plus the rule dictionary. Always returned | about 100 KB | **25K-34K**, and it stays in context for every later call |
| `interact_and_diff` (15 calls) | One step each. Always returned: it is the per-step feedback the agent needs | 9-40 KB each, about 19 KB on average | **5K-6K on average** (largest 10K-13K), **73K-97K** for the 15 |
| `get_audit_trail` with `full: true` (and no `outputFile`) | The whole trail again, on top of the replies above | about 430 KB | **108K-144K**, and it stays in context for every later call |
| `get_audit_trail` **with** `outputFile` | A short confirmation. The trail goes to a file written by the server | about 320 bytes | **80-105** (plus about 25 output tokens for the parameter) |
| The 4 tool schemas | Part of every request, with or without a saved file | about 6 KB | **1.5K-2.0K on every turn** |

Three more cases:

* **CLI route:** `--output ./wick-report.json` (or the shell redirect) is part of the command, so keeping the file costs nothing extra. The model reads only the summary and the `summary --audit` details it needs, usually a few thousand tokens.
* **Tier 3 (no terminal):** the save is free, the read is not. With no shell, the agent can read the file back only through a file-reading tool or by calling `get_audit_trail` with `full: true`, either of which is 108K-144K input tokens. Use `outputFile` when the goal is the file for the viewer or for analysis, not the agent's own written summary.
* **Do not let the model write the file itself** from what it read. It has to read the report first and then type it back, about 108K-144K output tokens (roughly $1-3 per run), and it can introduce typos. Use `outputFile` or the CLI redirect instead.

In short: **the CLI redirect and `outputFile` are free ways to keep the report. Putting the full report in the model's context, or having the model write it, is what costs tokens.** What each full route costs in tokens and dollars is in [Table 2](#table-2-report-size-tokens-and-cost-by-route) under [How the Skill Routes Tasks](#how-the-skill-routes-tasks).

#### Example: driving the protocol from a Playwright test

This is how the package's own test suite calls the server (see [`tests/regression/audits.spec.js`](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/regression/audits.spec.js)). The WICK MCP server is the one being called. The caller is the official MCP SDK client (`@modelcontextprotocol/sdk`, a generic library for calling any MCP server from code), so it talks to the server exactly as an AI agent would. No Playwright MCP server is involved: Playwright is only the test runner.

```js
import { test, expect } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createRequire } from 'node:module';

// Where the installed package keeps its MCP server
const MCP_SERVER = createRequire(import.meta.url).resolve('wick-ag-lens/mcp-server.js');

// Call a tool and parse the JSON text it returns (the tools reply with a short text view unless you pass full: true)
async function call(client, name, args) {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content.find((c) => c.type === 'text')?.text ?? '';
  return { isError: !!res.isError, text, json: res.isError ? undefined : JSON.parse(text) };
}

test('baseline -> interact_and_diff -> get_audit_trail', async () => {
  const client = new Client({ name: 'my-tests', version: '1.0.0' });
  await client.connect(new StdioClientTransport({
    command: 'node', args: [MCP_SERVER],
  }));

  try {
    // 1. Baseline: full trail with a single step
    const baseline = await call(client, 'audit_baseline', {
      url: 'https://example.com/shop', requestedAudits: ['v-empty-buttons'], full: true,
    });
    expect(baseline.isError).toBe(false);
    expect(baseline.json.audit_trail).toHaveLength(1);

    // 2. Interact: a single step object containing only what this click changed
    const diff = await call(client, 'interact_and_diff', { action: 'click', target: '#show-more', full: true });
    expect(diff.json.step).toBe(2);
    expect(Object.keys(diff.json.new_findings).length).toBeGreaterThan(0);

    // 3. Trail: the whole session, with the shared rule dictionary
    const trail = await call(client, 'get_audit_trail', { full: true });
    expect(trail.json.audit_trail.map((s) => s.step)).toEqual([1, 2]);
    expect(trail.json.audit_dictionary).toHaveProperty('v-empty-buttons');
  } finally {
    await client.close(); // stops the server and its browser
  }
});
```

### Handling Cookie Banners Dynamically with AI
When building CLI tools for humans, workarounds like 30-second pauses and interactive (`-i`) flags are necessary to handle obstacles like Cookie Consent banners. However, when exposing these same tools via the WICK MCP server, **the AI becomes the human.** 

If you hook this up to an AI agent that has access to WICK-AG-Lens MCP tools, the AI can handle banners and firewalls dynamically, eliminating the need for manual state injection:

1. **The AI Discovers the Banner (Baseline)**
   The AI calls `audit_baseline`. It inspects the returned JSON (and optional screenshot) and identifies a cookie consent banner blocking the underlying page structure.
2. **The AI Uses the Diff Tool to Clear the Banner**
   The AI dynamically locates the CSS selector for the "Accept Cookies" button (e.g., `#onetrust-accept-btn-handler`) and calls the interaction tool:
   `interact_and_diff(action: "click", target: "#onetrust-accept-btn-handler")`
3. **The Clean State is Achieved**
   Under the hood, WICK-AG-Lens clicks that exact button, waits for the DOM to settle (removing the banner and restoring the page structure), and generates the new accessibility delta snapshot automatically.

### Running & Testing the WICK MCP Server
To test the server using the Anthropic MCP Inspector:
```bash
npx @modelcontextprotocol/inspector npx -y --package=wick-ag-lens wick-mcp
```
From a clone of the repository: `cd cli`, then `npx @modelcontextprotocol/inspector node mcp-server.js`.

To use the server from an AI client, add this entry to the client's `mcpServers` configuration:
```json
{
  "mcpServers": {
    "wick-ag-lens": {
      "command": "npx",
      "args": ["-y", "--package=wick-ag-lens", "wick-mcp"]
    }
  }
}
```
This entry needs no path: `npx` fetches the package from npm the first time. If the client cannot start `npx` directly on Windows, use `"command": "cmd", "args": ["/c", "npx", "-y", "--package=wick-ag-lens", "wick-mcp"]`.

**Working from a clone of the repository instead?** Point `node` at the **absolute** path of `cli/mcp-server.js`: `"command": "node", "args": ["/absolute/path/to/wick-ag-lens/cli/mcp-server.js"]`. On Windows write it with forward slashes (`C:/Users/you/wick-ag-lens/cli/mcp-server.js`) or doubled backslashes.

Where the entry goes depends on the client:

* **Claude Desktop:** `claude_desktop_config.json`, in `%APPDATA%\Claude\` on Windows or `~/Library/Application Support/Claude/` on macOS. In the app, **Settings → Developer → Edit Config** opens the file's folder. Create the file if it does not exist, and **restart Claude Desktop** after saving.
* **Claude Code:** `.mcp.json` in your project's root folder (create it), or run `claude mcp add wick-ag-lens -- npx -y --package=wick-ag-lens wick-mcp`. `.mcp.json` is meant to be committed so the whole team gets the server; Claude Code asks for approval the first time it sees it.
* **Cursor:** `.cursor/mcp.json` in the project, or `~/.cursor/mcp.json` for all projects. Same `mcpServers` block.

Other MCP clients (Windsurf, Cline, ...) use the same `mcpServers` block in their own settings file; check the client's documentation for its location. After restarting the client, the tools `audit_baseline`, `interact_and_diff`, `get_audit_trail` and `list_audits` should appear in its list of MCP tools.

---

## Integrating with `agent-browser` & Playwright MCP

### Integrating with `agent-browser` (Token-Efficient AI Scouting)
[`agent-browser`](https://agent-browser.dev/) is an open-source browser automation CLI built for AI agents that reads the browser's accessibility tree and outputs compact text snapshots with short element references (such as `@e1`), cutting LLM token consumption significantly compared to raw DOM dumps.

Because `agent-browser` operates on the **accessibility tree** while WICK-AG-Lens inspects the **full raw HTML/CSS DOM**, the two tools complement each other in a bidirectional AI workflow:

1. **Scout & Session Handoff (`agent-browser` → WICK-AG-Lens):**
   * **Lightweight Navigation & Auth Protocols:** An AI agent uses `agent-browser` (`open`, `snapshot -i`, `click @e1`, `fill @e2 "..."`), `agent-browser auth login <profile>` (AES-256-GCM encrypted credential vault), or `agent-browser --auto-connect` (attaching to an already-authenticated Chrome session) to bypass complex login flows using minimal tokens.
   * **Zero-Conversion State Sharing:** Running `agent-browser state save auth-state.json` exports a standard Playwright `storageState` JSON file (cookies and `localStorage`). It is a file hand-over between two separate browsers: `sessionStorage` is not included (see [what the handoff covers](#what-the-handoff-covers-and-what-it-does-not)).
   * **Deep DOM Audit:** The AI passes `auth-state.json` directly into WICK-AG-Lens via the CLI (`-a auth-state.json`) or WICK MCP (`audit_baseline` with `authState: "auth-state.json"`) to run all 57 heuristic DOM/CSS audits without repeating the login flow.

2. **Accessibility Blind-Spot Resolution (WICK-AG-Lens → `agent-browser`):**
   * Because `agent-browser` relies on semantic roles and accessible names to generate `@e` tags, poorly coded interactive controls (such as `<div onclick="...">` without a `role`, or unlabeled inputs) are ambiguous in its snapshots (a clickable `<div>` is listed only as a generic "clickable", never as a button).
   * When an agent gets stuck because a control is missing from `agent-browser`'s accessibility snapshot, it can invoke WICK-AG-Lens on that URL. WICK-AG-Lens inspects the raw DOM and returns the exact CSS `selector` and `htmlSnippet` of the inaccessible element (e.g., `v-unfocusable` or `v-unlabeled-inputs`), allowing the AI to target the raw selector and unblock the workflow.

**Example Workflow (`agent-browser` + WICK-AG-Lens):**
```bash
# 1. Authenticate via AI scouting (or `agent-browser auth login my-app`)
agent-browser open https://shop.example.com/login
agent-browser snapshot -i
agent-browser fill @e1 "jdoe@example.com"
agent-browser fill @e2 "SuperSecret123"
agent-browser click @e3
agent-browser wait --url "**/dashboard"

# 2. Export authenticated session state (cookies & localStorage)
agent-browser state save auth-state.json

# 3. Hand off session state to WICK CLI (or pass authState to WICK MCP audit_baseline)
npx wick-ag-lens audit "https://shop.example.com/dashboard" \
  -a auth-state.json \
  --wcag-version="2.0,2.1" \
  --wcag-level="A,AA"
```

### Integrating with Third-Party Playwright MCP Servers
If your AI agent uses a general-purpose browser automation MCP server (such as the official `@playwright/mcp`) in environments without shell access, you can orchestrate the same session handoff between the two MCP servers:

1. **The Navigation Agent (Playwright MCP):** Your AI uses Playwright MCP to navigate the web, bypass captchas, log into complex portals, and establish the session state.
2. **State Sharing:** The AI instructs Playwright MCP to export the current browser session state (`cookies` and `localStorage`) to a file (e.g., `state.json`).
3. **The Audit Agent (WICK-AG-Lens MCP):** The AI calls `wick-ag-lens:audit_baseline`, passing `authState: "state.json"`. WICK-AG-Lens boots its own headless Playwright instance, injects the cookies, and runs the audit on the exact page the first agent left off on.

**Example Handoff Workflow (Playwright MCP + WICK MCP):**
* *AI Action 1 (Playwright MCP):* `browser_navigate(url: "https://shop.example.com")`
* *AI Action 2 (Playwright MCP):* Authenticate, then export the storage state to `state.json` with `browser_storage_state(filename: "state.json")` (requires Playwright MCP's `--caps=storage`).
* *AI Action 3 (WICK-AG-Lens MCP):* `audit_baseline(url: "https://shop.example.com/dashboard", authState: "state.json")`

**Example Workflow (Playwright MCP + WICK-AG-Lens MCP):** the same login as the `agent-browser` example above. These are **not terminal commands**: they are the tool calls an AI client (Claude Code, Claude Desktop, Cursor...) that has both MCP servers configured makes when you ask it, in plain words, to log in and audit the dashboard. In order:
```text
# 1. Authenticate via Playwright MCP
browser_navigate(url: "https://shop.example.com/login")
browser_snapshot()
#   Lists the page's elements, each with a ref (yours will differ):
#     textbox "Email" [ref=e12]   textbox "Password" [ref=e15]   button "Sign in" [ref=e18]
browser_fill_form(fields: [
  { name: "Email",    type: "textbox", ref: "e12", value: "jdoe@example.com" },
  { name: "Password", type: "textbox", ref: "e15", value: "<password from your secret store>" }
])
browser_click(element: "Sign in button", ref: "e18")
browser_wait_for(text: "Dashboard")

# 2. Export the authenticated session (cookies & localStorage) to state.json
#    Needs the Playwright MCP "storage" capability (start it with --caps=storage); it is not on by default.
browser_storage_state(filename: "state.json")

# 3. Hand off the session to WICK-AG-Lens MCP
audit_baseline(url: "https://shop.example.com/dashboard", authState: "state.json",
               wcagVersions: ["2.0", "2.1"], wcagLevels: ["A", "AA"])
```

---

## AI Agent Skill Setup (`SKILL.md`)

WICK-AG-Lens includes a portable, token-efficient **Agent Skill** ([`skills/wick-ag-lens/SKILL.md`](https://github.com/sclavijosuero/wick-ag-lens/blob/main/skills/wick-ag-lens/SKILL.md)) that teaches AI coding assistants how to orchestrate **WICK-AG-Lens CLI/MCP**, **`agent-browser`**, and **Playwright MCP** while preventing Base64 screenshot bloat and noisy informative payloads from exhausting context windows.

### How the Skill Routes Tasks

The skill picks the cheapest route that works. In this section **WICK MCP** is this package's audit server and **Playwright MCP** is the separate browser server (see [Which MCP Is Which](#which-mcp-is-which)). A **route** is a combination of three things: who scouts the page (if anyone), who runs the audit (the WICK CLI or the WICK MCP tools), and what happens to the report. The three tiers group the routes:

This section goes in this order: the tiers, the order the skill follows, the analysis the numbers come from, **Table 1** (what each route needs and what the agent does) and **Table 2** (report size, tokens and cost for the same routes, row for row).

* **Tier 1: selectors known.** You already know the URL, the login and the selectors (or can read them with one baseline audit), so there is nothing to scout. The audit runs with the WICK CLI (one shell command), or with the WICK MCP tools when there is no terminal.
* **Tier 2: page or login unknown, terminal available.** The agent scouts the page and logs in first, with `agent-browser` or, if that is what you have, Playwright MCP, then audits with the CLI. It uses the WICK MCP tools for the audit only when it must read each step's findings before choosing the next action. Scouting with `agent-browser` uses fewer tokens than Playwright MCP: about 35% fewer, or Playwright MCP about 53% more, in [our benchmark](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/benchmark/reports/guided-2026-11-25.md) of the browsing tools alone, without the skill, 15 steps, 5 runs each; it varies with page size, task length and tool versions.
* **Tier 3: no terminal.** The agent scouts with Playwright MCP and audits with the WICK MCP tools. It is the most expensive route and is used only when there is no shell (for example, Claude Desktop).

**The order the skill follows**, from the cheapest route to the most expensive. The multiples are estimates of the same journey's cost, with Tier 2 (`agent-browser` + CLI) as 1× (Sonnet, from Table 2 below). The setup is what each route needs beyond the `wick-ag-lens` package; Table 1 lists it in full.

1. **A terminal, and the selectors are known:** Tier 1 with the CLI, about 0.6×. Setup: nothing else.
2. **A terminal, and the page or login is unknown:** Tier 2 with the CLI, scouting with `agent-browser`, 1×. Setup: `agent-browser`. If `agent-browser` is missing, it scouts with Playwright MCP instead, about 1.4×. Setup: a Playwright MCP entry in the client's MCP config.
3. **No terminal, the WICK MCP, and the selectors are known:** Tier 1 with the WICK MCP tools, about 1.7×. Setup: a WICK MCP entry in the client's MCP config.
4. **No terminal, Playwright MCP and the WICK MCP:** Tier 3, about 2.5×. Setup: two MCP entries.
5. **None of these:** the skill says which tool is missing and does not guess.

The WICK MCP tools put every reply in context (about 100K tokens or more on a long journey with the full JSON replies, `full: true`; much less with the default short view, see [Exposed WICK MCP Tools](#exposed-wick-mcp-tools)), while the CLI writes the report to a file. So the skill does not choose the WICK MCP tools just because they are installed. With a terminal it audits with them (Tier 2 with the WICK MCP tools, about 2.1×) only when it needs each step's findings in order to decide the next action.

#### The analysis behind the numbers

All numbers on this page come from the same kind of analysis, so they can be compared:

* **Page:** the benchmark shop (`bench-shop`), a realistic store behind a login that is **deliberately full of accessibility problems**. A normal page produces much smaller reports.
* **Journey:** log in, then 15 actions, for example searching "tent", opening and ticking a brand filter, opening the quick view, adding to the cart, going to checkout, typing an invalid email and placing the order. The tool audits after the page loads and after each action.
* **Settings:** WCAG 2.0 and 2.1, levels A and AA, all 57 audits available (33 reported something), no screenshots.
* **Result:** about 75 active issues plus 93 informative items at the end. The JSON report is about **420 KB** (roughly 110K–145K tokens if it were all read into context).
* **Journey length:** the skill evaluation used an 11-point version of the journey (report about 300 KB); the guided benchmark and the WICK MCP reply sizes used the 15-action one.

#### Table 1: the routes, what each needs and what the agent does

"Available to the agent" is a capability, not an installation: for example, the agent either has a shell tool or it does not. "Needs explicit setup" is what you must install or configure first. The wick-ag-lens package can instead be fetched on first use by `npx`, which makes its install optional.

| Tier | Route | Available to the agent (not installed) | Needs explicit setup | Fetched on first use by `npx` (instead of installing) | Scouting tool | Audit tool | How the journey is given | Selectors needed? | What the agent does | Agent's weight |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| Tier 1 | WICK MCP, selectors known | Nothing beyond the WICK MCP tools. No terminal needed | wick-ag-lens package installed in your project. The WICK MCP entry in the client's MCP config, then a client restart or approval. Node.js installed. Chromium for Playwright installed | The wick-ag-lens package, if the entry uses `npx -y --package=wick-ag-lens wick-mcp`, so the project install is not needed | None | WICK MCP: `audit_baseline`, then `interact_and_diff` once per step | The user gives each step with its selector, for example `click::#cart-btn` | **Yes**, supplied by the user. The agent doesn't look for them | **Before:** nothing. **During:** calls `audit_baseline`, then `interact_and_diff` once per step, in order. **Reading:** reads every reply (the findings, about 100K+ tokens), because the replies are the results | Medium to heavy: one model turn per step |
| Tier 1 | WICK CLI, selectors known | A shell tool (terminal) | wick-ag-lens package installed in your project. Node.js installed. Chromium for Playwright installed | The wick-ag-lens package, through `npx wick-ag-lens audit`, so the project install is not needed | None | WICK CLI, one command | The user gives each step with its selector, as `--step "click::#cart-btn"` flags | **Yes**, supplied by the user | **Before:** nothing. **During:** writes one command with all the `--step` flags, runs it and waits. **Reading:** runs a short script on the saved file and reads a 1–3K summary | Light |
| Tier 2 | `agent-browser` scouting + WICK CLI (benchmark approach A) | A shell tool (terminal) | wick-ag-lens package installed in your project. `agent-browser` installed in the project (see [Setup](#setup); the benchmark ran it as `npx --no-install agent-browser ...`). A Chrome or Chromium that `agent-browser` can find (`npx agent-browser doctor`). Node.js installed. Chromium for Playwright installed | The wick-ag-lens package, through `npx wick-ag-lens audit`. `agent-browser` too in principle, but untested here | `agent-browser` | WICK CLI, one command | Plain-language steps, for example "search tent, open the filter, add to cart". The agent builds the command and the selectors | **No.** The agent finds them while scouting | **Before:** scouts with `agent-browser` (snapshot, log in, turns snapshot lines into selectors, saves the session). **During:** assembles the CLI command from the plain-language steps and runs it. **Reading:** reads a short summary from the saved file | Medium: scouting is most of the cost |
| Tier 2 | Playwright MCP scouting + WICK CLI (benchmark approach B) | A shell tool (terminal) | wick-ag-lens package installed in your project. A Playwright MCP entry in the client's MCP config, with `--caps=core,storage`. Node.js installed. Chromium for Playwright installed | The wick-ag-lens package, through `npx wick-ag-lens audit`. The Playwright MCP package, if its entry uses `npx` | Playwright MCP | WICK CLI, one command | Plain-language steps, as above | **No.** Found while scouting | **Before:** scouts with Playwright MCP (snapshot, log in, builds selectors), which takes about 53% more tokens than `agent-browser`. **During:** assembles the CLI command and runs it. **Reading:** reads a short summary from the saved file | Medium to heavy: scouting costs more |
| Tier 2 | `agent-browser` scouting + WICK MCP | A shell tool (terminal) | wick-ag-lens package installed in your project. The WICK MCP entry in the client's MCP config, with a client restart or approval. `agent-browser` installed. A Chrome or Chromium that `agent-browser` can find. Node.js installed. Chromium for Playwright installed | The wick-ag-lens package, through the entry (`npx -y --package=wick-ag-lens wick-mcp`). `agent-browser` too in principle, but untested here | `agent-browser` | WICK MCP, one call per step | Plain-language steps, as above | **No.** Found while scouting | **Before:** scouts with `agent-browser` and saves the session. **During:** calls the WICK MCP once per step, passing the saved session as `authState`. **Reading:** reads every reply (the findings) | Heavy: scouting plus every reply |
| Tier 3 | Playwright MCP scouting + WICK MCP, no terminal | Nothing: the agent has no shell by definition | wick-ag-lens package installed in your project. A Playwright MCP entry in the client's MCP config, with `--caps=core,storage`. The WICK MCP entry in the client's MCP config. A client restart or approval. Node.js installed. Chromium for Playwright installed | The wick-ag-lens package and the Playwright MCP package, if their entries use `npx` | Playwright MCP | WICK MCP, one call per step | Plain-language steps, as above | **No.** Found while scouting | **Before:** scouts with Playwright MCP and exports the session (storage state). **During:** calls the WICK MCP once per step. **Reading:** reads every reply. With no terminal, it can't read a saved file back cheaply | Heaviest |

In every route the agent ends by writing the final answer in the skill's format: the tier and why, a Health Summary, step-by-step highlights, a remediation table, a manual-review list and the detection confidence. That costs about 5–14K output tokens. The audit itself is run by wick's own code in its own browser and costs no model tokens while it runs. A person or CI can also run the CLI directly with known selectors: that uses no model tokens and gives the same JSON file.

#### Table 2: report size, tokens and cost by route

* **Fresh tokens** are what the model reads for the first time plus what it writes (new input plus output). This is the number to compare with "the agent used about 100K tokens".
* **Total tokens** also count every re-read of the context. Each model turn re-sends the conversation, and the part already seen is read from the cache at about 5% of the input price. The total is large by design and is not what you pay for.
* **Cost** is calculated from three kinds of tokens at three different prices, not from the total. In the measured Sonnet row, the cache re-reads are the biggest token count but only $0.08 of the $0.36. The figures assume prompt caching works (without it, re-reading would cost about 20 times more).
* Token counts are Sonnet's. Costs are in USD, at list prices.

| Tier | Route | What happens to the report | Is the report's content in the model's context? | Size of the report | Fresh tokens | Total tokens (incl. cache re-reads) | Cost Haiku | Cost Sonnet | Cost Opus | Measured or estimated |
| :-- | :-- | :-- | :-- | :-- | --: | --: | --: | --: | --: | :-- |
| Tier 1 | WICK MCP, selectors known | Saved to a file, by calling `get_audit_trail` with the `outputFile` option | The findings come back in the call replies. The file adds about 100 tokens | A file on disk of about 410–430 KB. The findings reach the model as call replies totalling about 375–395 KB (baseline about 100 KB, each step about 19 KB) | 166K | 1.87M | $0.05 | $0.62 | $1.34 | **Estimate.** Built from the measured sizes of the MCP replies (baseline about 100 KB, each step about 19 KB) turned into tokens, plus the model's own work. No agent has run this route |
| Tier 1 | WICK MCP, selectors known | No file: the agent never calls `get_audit_trail` | The findings come back in the call replies | No file. The findings reach the model as call replies totalling about 375–395 KB (baseline about 100 KB, each step about 19 KB) | 166K | 1.87M | $0.05 | $0.62 | $1.34 | **Estimate.** Built from the measured sizes of the MCP replies (baseline about 100 KB, each step about 19 KB) turned into tokens, plus the model's own work. It is the same as the saved-file row minus about 100 tokens. No agent has run this route |
| Tier 1 | WICK MCP, selectors known | Full report returned into context, no file (`get_audit_trail` without `outputFile`) | The call replies, plus the whole trail a second time | No file. Call replies of about 375–395 KB, plus the full trail of about 410–430 KB returned a second time | 292K | 2.24M | $0.07 | $0.96 | $2.02 | **Estimate.** The two rows above plus the measured size of the full trail (about 430 KB, roughly 108K–144K tokens) returned a second time. No agent has run this route |
| Tier 1 | WICK CLI, selectors known | Saved to a file by the shell redirect | No. Only a short summary | A file on disk of about 420 KB. The model reads only a summary of 1–3K tokens | 51K | 0.53M | $0.03 | $0.22 | $0.53 | **Estimate.** The measured `agent-browser` + WICK CLI run with the scouting part removed. Scouting is assumed to be about 40% of a run, which is a guess because it was never measured on its own. No agent has run this route |
| Tier 2 | `agent-browser` scouting + WICK CLI (benchmark approach A) | Saved to a file by the shell redirect | No. Only a short summary | A file on disk of about 300 KB in the skill evaluation (11-point journey) and about 421 KB in the guided benchmark (15 actions). The model reads only a short summary | 85K | 0.89M | $0.04 | $0.36 | $0.88 | **Measured.** Average of 3 real runs per model (Haiku, Sonnet, Opus) in the skill evaluation. The guided benchmark's 5 Sonnet runs gave about 66K fresh tokens, 1.0M total and $0.33 |
| Tier 2 | `agent-browser` scouting + WICK CLI (benchmark approach A) | Printed into context instead of redirected (a mistake the skill warns against) | Yes, the whole report | The whole file, about 421 KB, printed into context | 211K | 1.26M | $0.06 | $0.70 | $1.56 | **Estimate.** The measured run above plus the measured size of the full report (about 421 KB, roughly 108K–144K tokens) printed into context instead of saved. No agent has run it this way |
| Tier 2 | Playwright MCP scouting + WICK CLI (benchmark approach B) | Saved to a file by the shell redirect | No. Only a short summary | A file on disk of about 421 KB (guided benchmark, 15 actions). The model reads only a short summary | 108K | 1.64M | $0.06 | $0.49 | $1.31 | **Sonnet is measured:** average of 5 real runs in the guided benchmark. **Haiku and Opus are estimates:** the measured `agent-browser` cost for each model, scaled by the measured +48% for Playwright MCP |
| Tier 2 | `agent-browser` scouting + WICK MCP | Saved to a file, by calling `get_audit_trail` with the `outputFile` option | The findings come back in the call replies. The file adds about 100 tokens | A file on disk of about 410–430 KB. The findings reach the model as call replies totalling about 375–395 KB | 200K | 2.20M | $0.07 | $0.77 | $1.69 | **Estimate.** The measured `agent-browser` + WICK CLI run plus the measured sizes of the MCP replies (about +115K new input and +1.2M cache reads, no extra output). No agent has run this route |
| Tier 2 | `agent-browser` scouting + WICK MCP | No file: the agent never calls `get_audit_trail` | The findings come back in the call replies | No file. The findings reach the model as call replies totalling about 375–395 KB | 200K | 2.20M | $0.07 | $0.77 | $1.69 | **Estimate.** The measured `agent-browser` + WICK CLI run plus the measured sizes of the MCP replies (about +115K new input and +1.2M cache reads, no extra output). It is the same as the saved-file row minus about 100 tokens. No agent has run this route |
| Tier 2 | `agent-browser` scouting + WICK MCP | Full report returned into context, no file | The call replies, plus the whole trail a second time | No file. Call replies of about 375–395 KB, plus the full trail of about 410–430 KB returned a second time | 326K | 2.58M | $0.09 | $1.11 | $2.37 | **Estimate.** The two rows above plus the full trail returned a second time (+126K new input and +0.25M cache reads). No agent has run this route |
| Tier 3 | Playwright MCP scouting + WICK MCP, no terminal | Saved to a file, by calling `get_audit_trail` with the `outputFile` option | The findings come back in the call replies. With no shell, reading the file back costs 108–144K tokens | A file on disk of about 410–430 KB. The findings reach the model as call replies totalling about 375–395 KB | 223K | 2.96M | $0.09 | $0.90 | $2.01 | **Estimate.** The measured Playwright MCP scouting run (guided benchmark) plus the measured sizes of the MCP replies. No agent has run this route |
| Tier 3 | Playwright MCP scouting + WICK MCP, no terminal | No file: the agent never calls `get_audit_trail` | The findings come back in the call replies | No file. The findings reach the model as call replies totalling about 375–395 KB | 223K | 2.96M | $0.09 | $0.90 | $2.01 | **Estimate.** The measured Playwright MCP scouting run (guided benchmark) plus the measured sizes of the MCP replies. It is the same as the saved-file row minus about 100 tokens. No agent has run this route |
| Tier 3 | Playwright MCP scouting + WICK MCP, no terminal | Full report returned into context, no file | The call replies, plus the whole trail a second time | No file. Call replies of about 375–395 KB, plus the full trail of about 410–430 KB returned a second time | 349K | 3.34M | $0.11 | $1.24 | $2.69 | **Estimate.** The two rows above plus the full trail returned a second time (+126K new input and +0.25M cache reads). No agent has run this route |

Reading the table:

* **The WICK MCP rows above assume the full JSON replies (`full: true`), as measured before the short view became the default.** By default the replies carry the same findings as text. Measured on the Tidewell shop (an 8-step purchase journey): the saved report is about 723 KB, and its text summary, which is what the default replies return step by step, is about 33 KB (roughly 9K tokens). So the "call replies" part of those rows (about 375-395 KB on the 15-step benchmark) shrinks by about an order of magnitude with the default replies. The dollar figures for MCP routes with the default replies have not been re-measured with an agent run; treat the rows above as upper bounds.
* **Saving the report to a file costs nothing extra on any route.** What adds cost is putting the full report in context: the "full report returned into context" rows add about 126K fresh tokens (about $0.34 on Sonnet).
* **The WICK MCP routes cost 2 to 4 times the CLI routes** because the audit findings arrive as tool replies and stay in context for every later turn. These figures were measured with the full JSON replies, before the short view became the default; with the default replies each step is a few KB, so the gap should be smaller, but it has not been measured yet.
* **Caveats:** the MCP rows were sized on the 15-step journey, so they are probably about 25% high against the 11-point CLI baseline. Their cost is an estimate until an agent runs them. The CLI-only row relies on the guess that scouting is about 40% of a run. Haiku and Opus figures for the Playwright MCP row are scaled from Sonnet.
* **Sources:** the [skill evaluation](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/benchmark/reports/skill-eval-2026-11-27.md) (3 runs per model), the [guided benchmark](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/benchmark/reports/guided-2026-11-25.md) (5 runs per approach, Sonnet) and the [WICK MCP reply sizes](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/benchmark/reports/mcp-reply-sizes-2026-11-28.md) (measured with no model).

### What We Measured
Two measurements back the claims about the skill. Both are small and indicative, not statistical:
* **Token cost of the browsing tool** — [`agent-browser` vs Playwright MCP](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/benchmark/reports/guided-2026-11-25.md): the same 15-step journey, 5 runs each, with the agent given the steps in a prompt and the skill **not** used (it measures the browsing tools alone). `agent-browser` used about 35% fewer tokens (the same gap seen from the other side: Playwright MCP used about 53% more); it varies with page size and task length.
* **The skill across models** — [skill evaluation](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/benchmark/reports/skill-eval-2026-11-27.md): the same purchase journey on a login-protected demo shop, 3 runs each on Haiku 5.5, Sonnet 5.5 and Opus 5.5, with the agent not told which route to take. All 9 runs chose Tier 2 + CLI and stated why, and found the same 33 audits with a correctly formatted report. Estimated cost per run (list prices): Haiku about $0.04, Sonnet about $0.36, Opus about $0.87, so the stronger models did not find more on this task. Haiku needed about twice the model calls. Limits: one page, only the Tier 2 route was exercised, the agents were told to read the skill file (automatic discovery was not tested), and costs are estimated from transcripts.

**Why the model barely changes the result.** The 57 audits are run by WICK-AG-Lens's own code, in its own browser, and that code is deterministic: the same page and journey give the same findings whichever model started the run, and no model can make it find more. The model does the work around the audit: it scouts the page and logs in (the largest share of the tokens on the CLI routes), turns what it saw into one WICK CLI command, reads a short summary of the saved report, and writes the final answer in the skill's format (about 5–14K output tokens). The skill fixes the route, the commands and the format, which leaves little room for a stronger model to do better. The differences we saw were in the scouting and driving: one Sonnet run forgot to press Enter, and one Haiku run wandered and took twice the steps. What the evaluation did not score is the quality of the written remediation advice, so "no difference" holds for what the tool finds, not for how well the answer is worded.

**Choosing the model and the route yourself.** Neither skill forces a model or a route; you can.
* **The model of the session:** pick it with `/model` (or start with `claude --model sonnet`). Writing "use Haiku" in a prompt does not switch the model the session runs on.
* **A cheaper model for the mechanical part:** ask for it in the prompt, for example "run the CLI audit in a Haiku subagent and give me its summary". The agent starts that subagent with the model you named (unless an administrator set `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`). The audit skill keeps the analysis and the remediation table for the main model, and the self-healing skill never hands patching or alt-text decisions to a smaller model: if it runs on one, it warns you before patching and asks whether to continue.
* **The route:** name it in the prompt, for example "log in with agent-browser, then audit with the CLI" or "use the WICK MCP tools only". The audit skill uses the route you name, even when a cheaper one exists, and only says so in one line if it costs noticeably more.

### Try the Skill on Your Own Site
**Run an accessibility audit with an AI agent, step by step:**
1. **Install the package and its browser** in your project (once): `npm install -D wick-ag-lens`, then `npx playwright install chromium`.
2. **Install the skill:** `npx wick-ag-lens install-skill` (add `--global` for all your projects; other ways are in Options 1 and 2 below).
3. **Make sure the page answers** at its URL (start your app if it is local).
4. **Ask your agent**, in plain words (replace the URL, login and journey with yours):
   ```text
   Audit the accessibility of <your app> at <URL>. It is behind a login (a saved session in auth-state.json,
   or a test account with the password in $A11Y_PASS).
   Audit the page after each step of this journey: <step 1>; <step 2>; <step 3>.
   Scope: WCAG 2.0 and 2.1, levels A and AA. Use the wick-ag-lens skill.
   ```
5. **Read the answer.** The agent says which route it chose and why. It then gives a health summary, what each step changed, and a remediation table with the selector, HTML and fix for every finding. The full report is saved to a file you can open in the [report viewer](#visual-html-report-viewer).
6. **To fix the findings,** run the separate [self-healing skill](#autonomous-self-healing-opt-in). The audit skill never edits files.

More prompts are in [`docs/audit-prompts.md`](docs/audit-prompts.md): one page, journeys, logins, scope, choosing the route or the model, keeping the report.

On the demo shop above this took about 12 to 31 model calls and cost roughly $0.04 to $0.90 depending on the model; your page and journey will differ. Check the result against your own knowledge of the page: several audits are marked "Needs confirmation" because they are pattern or best-effort checks.

### Option 1: Install via Skills CLI (Recommended)
Run the following command in your project or global environment to install the skill automatically across supported AI tools:
```bash
npx skills add sclavijosuero/wick-ag-lens
```
This installs the skill into the current project, in `.agents/skills/wick-ag-lens/` (used by Cursor, Codex, Cline and other agents), and links it for Claude Code in `.claude/skills/`. Add `-g` to install it for your user, for all projects, instead. It also writes a `skills-lock.json` file that records what was installed.

### Option 2: Copy from the npm Package or Repository
If you installed `wick-ag-lens` via npm, the easiest way is `npx wick-ag-lens install-skill` (add `-g` for every project; see [Autonomous Self-Healing](#autonomous-self-healing-opt-in) for `--self-heal` and `--all`). To copy it by hand, the skill is bundled inside the package as a folder:
```text
node_modules/wick-ag-lens/skills/wick-ag-lens/          (SKILL.md and references/routing.md)
```
Copy the **whole folder** (not only `SKILL.md`: the skill reads `references/routing.md` for the scouting and no-terminal routes) into your AI assistant's skills directory:
* **Claude Code (Global):** `~/.claude/skills/wick-ag-lens/` (or `%USERPROFILE%\.claude\skills\wick-ag-lens\` on Windows)
* **Project-Scoped (Claude Code / Cursor / Copilot / Codex):** `.claude/skills/wick-ag-lens/` or `.agents/skills/wick-ag-lens/`

### Autonomous Self-Healing (Opt-In)

The audit skill above is **read-only**: it reports violations and never edits your code. A second skill, **`wick-ag-lens-self-heal`**, goes one step further. It runs your interactive flow, reads the violations, patches the source components, and re-runs the audit until the diff is clean. Because it edits files, it is **opt-in** and only runs when you invoke it by name (`disable-model-invocation: true`).

**Fix accessibility problems with an AI agent, step by step:**
1. Install the package and its browser, as for the audit (see [Try the Skill on Your Own Site](#try-the-skill-on-your-own-site)).
2. Install the skill (below), start your app, and work on a clean git branch.
3. Type the slash command with the URL, the WCAG scope and the flow (below). You do not need to run an audit first: the skill audits before and after it patches.
4. Read its final report: the before and after counts per page, every finding left with its reason, the files changed, the text it added and where that text came from, the guardrail check, and what it escalated to you.
5. Review the changes with `git diff` before you commit.

**Install it:**
```bash
npx wick-ag-lens install-skill --self-heal
```
Add `--global` to install it for your user instead of the current project, or `--all` to install both skills.

The skills are copied to `.claude/skills/` in the folder where you run the command, and that folder is not git-ignored by default, so they show up as untracked files. Commit them if you want your whole team to get the skills when they pull (the self-healing skill still only runs when someone types its slash command). Otherwise add `.claude/skills/` to your `.gitignore` and let each person run the command, or use `--global` to install into `~/.claude/skills/`, outside any project.

**Run it** with the slash command. The workflow and CLI syntax already live in the skill, so the prompt only needs the URL, the WCAG scope and the flow:
```text
/wick-ag-lens-self-heal
URL: http://localhost:3000
WCAG: 2.2 AA
Flow:
1. Click the main navigation menu button
2. Click the profile icon link
3. Wait for the profile dropdown drawer to mount
```

**Run it headless** (scripts, CI) by adding a `package.json` script that calls Claude Code in print mode:
```json
{
  "scripts": {
    "a11y:heal": "claude -p \"/wick-ag-lens-self-heal URL: http://localhost:3000 | WCAG: 2.2 AA | Flow: click main nav -> click profile icon -> wait for profile dropdown\""
  }
}
```
```bash
npm run a11y:heal
```
The target app must already be running at that URL. Review the resulting changes with `git diff` before committing: the skill patches your source files.

**If the page is behind a login**, save the session once (a visible browser opens for 30 seconds, so you can sign in and clear MFA or a cookie banner), then reuse it in every run:
```bash
npx wick-ag-lens audit "http://localhost:3000/account" -i -a auth-state.json
```
```json
{
  "scripts": {
    "a11y:heal": "claude -p \"/wick-ag-lens-self-heal URL: http://localhost:3000/account | WCAG: 2.2 AA | Session: reuse auth-state.json (-a) | Flow: click Billing tab -> wait for invoice table\""
  }
}
```
Do not put a password in the script. The other login methods (user and password, multi-step or SSO, custom script) are in [`docs/auth-examples.md`](docs/auth-examples.md) and [`docs/self-healing-prompts.md`](docs/self-healing-prompts.md#3-authenticated-flows). Add `auth-state.json` to `.gitignore`: it holds live session cookies.

**Why the healer is slash-command only.** This is a decision, not a missing feature. In a test with that restriction removed, an agent on Sonnet chose the healer from a plain request ("fix the accessibility problems of ... and audit after each step of this journey") and fixed a copy of the demo shop. So the only thing that keeps the healer from starting on its own is `disable-model-invocation: true` in its `SKILL.md`, and we keep it: a skill that edits your files should start only when you type its slash command. The read-only audit skill needs no command and is found from a plain request. If you want the healer found automatically in your own setup, remove that line from your installed copy, change its "Start condition" paragraph to say it runs when the user explicitly asks to fix problems, and test it on a disposable copy first.

**Colours.** For a contrast failure the healer uses an existing colour variable or token if one passes. If none does, it darkens or lightens the failing colour just enough to reach 4.5:1 (3:1 for large text), keeps the hue, changes it once where it is defined, and lists every change (old value, new value, ratio, where it is used) in its final report for design review. It escalates a colour it cannot calculate, such as text over an image.

More prompts (single-page apps, authenticated flows, CI) are in [`docs/self-healing-prompts.md`](docs/self-healing-prompts.md). To try the skill without your own app, use the bundled [broken sample shop](#sample-pages-try-it-without-a-server).

### Recommended Multi-Tool MCP Configuration
When pairing `wick-ag-lens` with `agent-browser` and Playwright MCP, keep `agent-browser` out of `mcpServers` (it runs via CLI with zero upfront schema tokens) and pass `--caps=core,storage` to Playwright MCP: `core` keeps the tool schema small, and `storage` adds the `browser_storage_state` tool, which exports the session for the [Playwright MCP handoff](#integrating-with-third-party-playwright-mcp-servers). If you never hand a session off from Playwright MCP, use `--caps=core`:
```json
{
  "mcpServers": {
    "wick-ag-lens": {
      "command": "npx",
      "args": ["-y", "--package=wick-ag-lens", "wick-mcp"]
    },
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest", "--headless", "--caps=core,storage"]
    }
  }
}
```
*(In VS Code, you can run this directly via the **Claude Code** extension or integrated terminal without needing the web console, and inspect exact token usage per MCP server and skill using `/context` or `/cost`.)*

---

## CLI & MCP JSON Output Format

When executing WICK-AG-Lens programmatically via the Headless CLI or consuming it as an AI agent through the WICK MCP Server, the output is generated as a structured JSON payload. This payload provides a complete historical timeline of the session, tracking the accessibility state across multiple pages, interactions, and DOM mutations.

The root JSON object contains `report_format` (`2`), `timestamp` (when the report was produced), `global_summary`, `element_table`, `screenshot_table` (only when screenshots were taken), `audit_trail`, and `audit_dictionary`. When a CLI step failed, it also has `error` (`{ step, stage, interaction, message }`): the steps before the failure are in `audit_trail`, and the exit code is `1`. MCP `audit_baseline` adds `auth_state` when `saveAuthState` was passed.

### 1. `global_summary`
A high-level rollup of the **active, unresolved issues** remaining on the page at the exact moment the final step concluded (deduplicated so persistent issues across steps are never double-counted).

### 2. `audit_dictionary`
To drastically reduce JSON bloat across multi-step journeys, repetitive metadata for each audit rule (such as the rule's descriptive label, "what/why/fix" instructions, WCAG tags, and official WCAG reference links) is extracted into this single root-level dictionary placed at the bottom of the JSON payload. 
The timeline steps reference these rules solely by their `auditId` (e.g., `v-doc-title`), which you can look up in this dictionary to retrieve the full educational context and remediation steps.

Each entry's `info` also says how reliable the audit's detection is:
* `detection`: one of `"rule"` (a defined rule applied to the page's elements and attributes), `"pattern"` (a clear rule that relies on a fixed pattern such as a word list or an attribute, so it can miss variations) or `"best-effort"` (an approximation that can report false positives or miss real problems). Always present.
* `detection_note`: the audit's known limit in plain text. Empty for `"rule"` audits.

Treat findings from `"pattern"` and `"best-effort"` audits as candidates to confirm, and do not read an empty result from them as proof the page is clean. The same levels appear in the Detection column of the [audit tables](https://github.com/sclavijosuero/wick-ag-lens/blob/main/README.md#audit-library--ruleset) and in the Chrome extension.

### 3. `element_table` (each page element, written once)
A page element that shows up in several steps (every focus-order list repeats all of them) used to be written out in full each time, so most of a report was the same selectors and HTML snippets over and over. Since version 4.0.0 the report keeps each distinct element **once**, here, under an id (`"e12"`), and the findings point to it:

```json
"element_table": { "e12": { "sel": "html > body > a", "html": "<a href=\"help.html\">See details</a>" } }
... "elements": [ { "el": "e12", "issue": "#2: <a> (Hidden from AT)", "type": "Focusable in Aria-Hidden" } ]
```

* `el`: the id of the element: look it up in `element_table` for its `sel` (CSS selector) and `html` (HTML snippet). The same element always has the same id, in the whole report and in the single-step reply of `interact_and_diff` with `full: true`.
* `issue`: what the audit found on this element (called `issueText` before 4.0.0).
* `type`: the legend label (called `legend` before 4.0.0).

**Screenshots work the same way (`screenshot_table`).** With `-s`, a step used to carry its own `screenshot_base64`, so two steps where the page did not change (a `wait`, a key press that moves nothing) carried the same 20-80 KB image twice. Now the report has a top-level `screenshot_table` and each step points to its image:

```json
"screenshot_table": { "s1": "/9j/4AAQSkZJRg...", "s2": "/9j/4AAQSkZJRg..." }
... { "step": 2, "screenshot": "s1" }, { "step": 3, "screenshot": "s1" }, { "step": 4, "screenshot": "s2" }
```

* Steps that show the same image share one id, and the image is stored once. Screenshots are taken with CSS animations disabled, so two shots of an unchanged page are byte-identical; a page that really changes (a click, a fill, a focus ring) gets a new image.
* The report viewer shows the shared image on each of those steps and adds a note "Same screenshot as step N".
* A run without `-s` has no `screenshot_table` and no `screenshot` keys. `expandReport()` puts `screenshot_base64` back on every step.
* A short journey that shows it: `click::#open-panel`, `wait::300`, `wait::300`, `fill::#email::jdoe@example.com`, `wait::300` on `samples/steps-demo.html` gives 6 steps but only 3 images, and a file about half the size of the old layout.

Nothing is dropped: it is the same information in about half the space (about 52% smaller on the 8-step Tidewell journey). The `summary` command and the report viewer read the new layout and the old one, so reports saved by 3.1.0 and earlier still open. To read the new layout in your own code, expand it back to the old one:

```js
const { expandReport } = require("wick-ag-lens/report-format.cjs");
const report = expandReport(JSON.parse(text));   // elements have selector, htmlSnippet, issueText, legend again
```

`expandReport` returns a report without `report_format` (the 3.1.0 and earlier layout) unchanged, so the same code reads both.

### 4. `audit_trail` (The Timeline Steps)
An array of objects representing every state-change in the automated session. Each object in this array is referred to as a "step". 

* **Step 1 is always the Baseline Scan.** It represents the state of the DOM immediately after navigating to the target URL and letting initial hydration finish.
* **Steps 2+ are Delta Diffs.** They represent the isolated structural changes to the page's accessibility caused by a specific user interaction (like clicking a menu, filling a form, or pressing a key).

#### Understanding a Step Object
Each step in the `audit_trail` contains:
* `step`: The integer sequence number.
* `interaction`: An object detailing the action that triggered the state change (`action`, `selector`, and optional `value`). For Step 1, this defaults to `"navigate" : "Initial Page Load"`.
* `url`: The active URL of the page when the snapshot was taken (crucial for tracking multi-page SPA routes).
* `execution_time_ms`: How long the audits of the step took (the time between the page being settled and the audits finishing). It does **not** include the wait for the page to settle, the screenshot, or the action itself.
* `viewport`: `{ width, height }` of the screenshot, only when boxes were recorded (see [Element boxes](#element-boxes---boxes--includeboxes)). The boxes are in these pixels.
* `boxes`: Only with `--boxes` / `includeBoxes`: `{ "e12": [x, y, width, height] }`, the position of each element that was on the page at this step, by its `element_table` id. This includes the elements of findings that persist from earlier steps (the step's findings only list what is new), so every finding listed in the viewer has a box in the current layout.
* `screenshot`: The id of this step's screenshot in the top-level `screenshot_table` (a raw Base64 JPEG of the visual viewport, JPEG quality `50` by default; set it with `-q` / `screenshotQuality`). The key is present **only** when `-s` / `includeScreenshot: true` is passed; without it the key is omitted to keep the JSON small. Steps whose page did not change share one id (before 4.0.0 each step had its own `screenshot_base64`).
* `health_scores`: A point-in-time snapshot of the active violation counts specifically at that step.
* `page_state_maps`: Optional state snapshots (such as `focus_order` when `i-focus-order` is enabled) isolated from delta math so full tab sequences remain intact without inflating violation counts.
* `new_findings`: Grouped accessibility violations and informative elements that were **not present** in the previous step but appeared as a result of the interaction. Each element is `{ el, issue, type }`, and `el` points into `element_table`.
* `resolved_findings`: Grouped accessibility violations and informative elements that **were present** in the previous step but disappeared as a result of the interaction.

---

### The Delta-Diff: `new_findings` VS `resolved_findings`
The core power of the WICK CLI is its ability to perform **structural DOM diffing**. When you pass an interaction flag (like `--step "click::button#open-menu"`), the engine doesn't just run a brand-new, isolated scan. It compares the new DOM against the previous state and splits the results into two critical buckets:

#### `new_findings` (Things that broke or appeared)
This object lists elements that became newly visible or were dynamically injected into the DOM during this step. 
* *Example:* If you click `#open-menu` and the dropdown contains links missing `aria-label`s, those specific failing links will appear in `new_findings`.
* *Note:* Even if a page has 50 existing contrast errors from the baseline scan, they **will not** be repeated here. This bucket only contains the delta of *new* violations caused by opening the menu.

#### `resolved_findings` (Things that were fixed or hidden)
This object lists elements that were present in the previous step but are no longer active, visible, or failing in the current step. 
* *Example:* If Step 3 clicks `#close-modal`, all the accessibility violations that existed inside that modal will be recorded in `resolved_findings` because closing the modal successfully removed them from the active accessibility tree.
* *AI Agent Usage:* For AI agents trying to fix code iteratively via the WICK MCP server, seeing violations appear in `resolved_findings` after applying a patch confirms the fix was successful.

#### Audit Node Counters
Inside both the `new_findings` and `resolved_findings` buckets, audits are grouped by Category (e.g., "Images & Media"). Each audit node contains two integer counters to help CI/CD pipelines quickly parse the diff size without iterating through the raw CSS selectors:
* `totalElemsNew`: The count of newly introduced elements for this specific rule during this step.
* `totalElemsResolved`: The count of previously existing elements for this specific rule that were cleared during this step.

---

### Complete Example (With `i-focus-order`, Deltas & Generating Options)

#### Options Used to Generate This Output
* **CLI Command:**
  ```bash
  npx wick-ag-lens audit "https://example.com" \
    --audits "v-doc-title,v-empty-buttons,i-focus-order" \
    --wcag-version "2.0,2.1" \
    --wcag-level "A,AA" \
    --step "click::button#open-modal" \
    -s
  ```

* **Equivalent WICK MCP Tool Calls:**
  1. `audit_baseline`:
     ```json
     {
       "url": "https://example.com",
       "requestedAudits": ["v-doc-title", "v-empty-buttons", "i-focus-order"],
       "wcagVersions": ["2.0", "2.1"],
       "wcagLevels": ["A", "AA"],
       "includeScreenshot": true
     }
     ```
  2. `interact_and_diff`:
     ```json
     {
       "action": "click",
       "target": "button#open-modal",
       "requestedAudits": ["v-doc-title", "v-empty-buttons", "i-focus-order"],
       "wcagVersions": ["2.0", "2.1"],
       "wcagLevels": ["A", "AA"],
       "includeScreenshot": true
     }
     ```

#### Resulting JSON Output
The MCP tools reply with a short text view unless you pass `full: true`; with it, `audit_baseline` and `get_audit_trail` return this JSON and `interact_and_diff` returns one step with its own `element_table` (only the entries that step uses, with the same ids).

```json
{
  "report_format": 2,
  "timestamp": "2026-11-22T20:50:00.000Z",
  "global_summary": {
    "Critical": 1,
    "Serious": 0,
    "Moderate": 0,
    "Minor": 0,
    "Manual": 0,
    "Informative": 0
  },
  "element_table": {
    "e1": {
      "sel": "html",
      "html": "<html lang=\"en\"> ... </html>"
    },
    "e2": {
      "sel": "header > nav > a.home-link",
      "html": "<a class=\"home-link\" href=\"/\">Home</a>"
    },
    "e3": {
      "sel": "main > button#open-modal",
      "html": "<button id=\"open-modal\">Account Settings</button>"
    },
    "e4": {
      "sel": "footer > a.privacy-link",
      "html": "<a class=\"privacy-link\" href=\"/privacy\">Privacy Policy</a>"
    },
    "e5": {
      "sel": "div.modal-body > button.close",
      "html": "<button class=\"close\"></button>"
    }
  },
  "screenshot_table": {
    "s1": "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//...",
    "s2": "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//..."
  },
  "audit_trail": [
    {
      "step": 1,
      "interaction": {
        "action": "navigate",
        "selector": "Initial Page Load"
      },
      "url": "https://example.com/",
      "execution_time_ms": 42,
      "screenshot": "s1",
      "health_scores": {
        "Critical": 1,
        "Serious": 0,
        "Moderate": 0,
        "Minor": 0,
        "Manual": 0,
        "Informative": 0
      },
      "page_state_maps": {
        "focus_order": {
          "auditId": "i-focus-order",
          "audit": "Display Focus Order",
          "totalElems": 3,
          "elements": [
            {
              "el": "e2",
              "issue": "#1: <a>",
              "type": "Focus Order"
            },
            {
              "el": "e3",
              "issue": "#2: <button>",
              "type": "Focus Order"
            },
            {
              "el": "e4",
              "issue": "#3: <a>",
              "type": "Focus Order"
            }
          ]
        }
      },
      "new_findings": {
        "Violations & Warnings": {
          "Structure & Document": [
            {
              "auditId": "v-doc-title",
              "audit": "Document Title",
              "severity": "Critical",
              "totalElemsNew": 1,
              "elements": [
                {
                  "el": "e1",
                  "issue": "Missing Document Title",
                  "type": "Violation"
                }
              ]
            }
          ]
        }
      },
      "resolved_findings": {}
    },
    {
      "step": 2,
      "interaction": {
        "action": "click",
        "selector": "button#open-modal"
      },
      "url": "https://example.com/",
      "execution_time_ms": 28,
      "screenshot": "s2",
      "health_scores": {
        "Critical": 1,
        "Serious": 0,
        "Moderate": 0,
        "Minor": 0,
        "Manual": 0,
        "Informative": 0
      },
      "page_state_maps": {
        "focus_order": {
          "auditId": "i-focus-order",
          "audit": "Display Focus Order",
          "totalElems": 4,
          "elements": [
            {
              "el": "e2",
              "issue": "#1: <a>",
              "type": "Focus Order"
            },
            {
              "el": "e3",
              "issue": "#2: <button>",
              "type": "Focus Order"
            },
            {
              "el": "e5",
              "issue": "#3: <button>",
              "type": "Focus Order"
            },
            {
              "el": "e4",
              "issue": "#4: <a>",
              "type": "Focus Order"
            }
          ]
        }
      },
      "new_findings": {
        "Violations & Warnings": {
          "Forms & Controls": [
            {
              "auditId": "v-empty-buttons",
              "audit": "Empty Buttons",
              "severity": "Critical",
              "totalElemsNew": 1,
              "elements": [
                {
                  "el": "e5",
                  "issue": "Empty Button",
                  "type": "Violation"
                }
              ]
            }
          ]
        }
      },
      "resolved_findings": {
        "Violations & Warnings": {
          "Structure & Document": [
            {
              "auditId": "v-doc-title",
              "audit": "Document Title",
              "severity": "Critical",
              "totalElemsResolved": 1,
              "elements": [
                {
                  "el": "e1",
                  "issue": "Missing Document Title",
                  "type": "Violation"
                }
              ]
            }
          ]
        }
      }
    }
  ],
  "audit_dictionary": {
    "v-doc-title": {
      "auditLabel": "Document Title",
      "info": {
        "what": "Checks if the document is missing a <title> tag or if it is empty.",
        "why": "Screen readers announce the page title first when a user navigates to a page.",
        "fix": "Add a descriptive, non-empty <title> element inside the document <head>.",
        "wcag_levels": ["2.0 A"],
        "wcag_references": [
          {
            "url": "https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html",
            "title": "WCAG 2.4.2: Page Titled"
          }
        ]
      }
    },
    "v-empty-buttons": {
      "auditLabel": "Empty Buttons",
      "info": {
        "what": "Flags buttons without readable text or an accessible name.",
        "why": "Screen readers will only announce 'Button', providing no context for its action.",
        "fix": "Provide descriptive inner text, an aria-label, or an aria-labelledby attribute.",
        "wcag_levels": ["2.0 A"],
        "wcag_references": [
          {
            "url": "https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html",
            "title": "WCAG 4.1.2: Name, Role, Value"
          }
        ]
      }
    },
    "i-focus-order": {
      "auditLabel": "Display Focus Order",
      "info": {
        "what": "Traces and numbers the natural sequential path of focusable elements.",
        "why": "Simulates the exact path of the TAB key route across main documents and iframes.",
        "fix": "Ensure interactive elements follow a logical visual and DOM reading sequence.",
        "wcag_levels": ["2.0 A"],
        "wcag_references": [
          {
            "url": "https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html",
            "title": "WCAG 2.4.3: Focus Order"
          }
        ]
      }
    }
  }
}
```
---

## Sample Pages (Try It Without a Server)

The package ships two small, self-contained **journey pages** (no network access, no server needed) so you can try every audit and every `--step` action in seconds. They are installed with the package, in `samples/`, next to a tiny sample login server and a login script (see the end of this section):

| Page | Shows |
| :--- | :--- |
| `samples/steps-demo.html` | **Every step action**, each producing a different, small diff: `click`, `fill`, `select`, `hover`, `press` (with a selector and with `active`) and `wait` (a selector and milliseconds). |
| `samples/shop-journey.html` | A **9-step journey** with violations and structural results that appear, stay, get resolved, and reappear; the focus order changes at nearly every step. |

**Open them with a `file:///` URL.** From the folder where the package is installed:
```bash
# prints something like file:///.../node_modules/wick-ag-lens/samples/steps-demo.html
node -p "require('url').pathToFileURL(require.resolve('wick-ag-lens/samples/steps-demo.html')).href"
```

**Every step action in one run** (`steps-demo.html`):
```bash
npx wick-ag-lens audit "<file URL of steps-demo.html>"   --audits "v-empty-buttons,v-aria-invalid,v-unlabeled-inputs,v-empty-links,v-missing-alt,v-generic-link,i-focus-order"   --step "click::#open-panel"   --step "fill::#email::not-an-email"   --step "fill::#email::jdoe@example.com"   --step "select::#country::US"   --step "hover::#help"   --step "press::#search::Enter"   --step "wait::.toast"   --step "wait::300"   --step "press::active::Tab"   --step "press::active::Escape"   -s > steps-report.json
```
What each step reports (the audits above, every other result is unchanged):

| Step | Action | New | Resolved |
| :-- | :-- | :-- | :-- |
| 1 | page load | nothing (a clean page, 3 tab stops) | |
| 2 | `click::#open-panel` | Empty Button `#panel-close` | |
| 3 | `fill::#email::not-an-email` | Invalid ARIA State `#email` | |
| 4 | `fill::#email::jdoe@example.com` | | Invalid ARIA State `#email` |
| 5 | `select::#country::US` | Unlabeled Input `#state` | |
| 6 | `hover::#help` | Empty Link `#help-link` | |
| 7 | `press::#search::Enter` | Missing Alt Text `#result-img` | |
| 8 | `wait::.toast` | Generic Link Text `#toast-link` (the toast mounts a few seconds after the search) | |
| 9 | `wait::300` | nothing | |
| 10 | `press::active::Tab` | nothing (only moves the focus) | |
| 11 | `press::active::Escape` | | Empty Button `#panel-close`, Unlabeled Input `#state` (the panel closes) |

Open `steps-report.json` in the [report viewer](#visual-html-report-viewer) to see these steps, their screenshots and the focus order. Add `?late=1` to the URL and `--wait-for-selector ".recommendations-ready"` to try the SPA-hydration example from [Usage Example 7](#7-single-page-application-spa-hydration--targeted-rules): the widget only mounts after about four seconds.

**Behind a login, with every tool.** The package also ships a tiny sample server (`node node_modules/wick-ag-lens/samples/server.mjs`) that serves the same `steps-demo.html` publicly and behind a sign-in page. [docs/sample-journeys.md](docs/sample-journeys.md) runs that one journey with **no login and with each login method**, through the **CLI, WICK MCP and agent-browser**, so you can compare them side by side.

**A whole broken shop, for the self-healing skill.** The package also ships **Tidewell Goods** (`samples/broken-shop/`), an 8-page demo shop with a login, menus, modals, a cart drawer, forms, tables and real photos, built to be full of accessibility problems: every audit finds something in it. It is the quickest way to try the [self-healing skill](#autonomous-self-healing-opt-in). The healer edits files in place, so heal a disposable copy and keep the original broken:
```bash
# Copies the shop to ./.heal-sandbox/broken-shop and serves it on http://127.0.0.1:4400 (sign in: shopper / Tide+Well1)
node node_modules/wick-ag-lens/samples/broken-shop/sandbox.mjs
```
Then point the healer at that folder (for example, add `Only edit files under .heal-sandbox/broken-shop/` to the prompt). Run the command again to throw the changes away and get the broken shop back. What is broken and where is listed in [`samples/broken-shop/README.md`](https://github.com/sclavijosuero/wick-ag-lens/blob/main/samples/broken-shop/README.md).

The same pages are the base of the package's automated tests (see [`tests/README.md`](https://github.com/sclavijosuero/wick-ag-lens/blob/main/tests/README.md) in the repository), which assert the exact findings of every step above.

---

## Visual HTML Report Viewer

The package ships a self-contained, offline viewer that turns the JSON output into a browsable report. It is a single HTML file with no dependencies: the JSON is read locally in your browser and is never uploaded.

What you see depends on how the audit was run:

| Run the audit with | The viewer shows |
| :--- | :--- |
| Nothing extra | The steps timeline, the findings as a tree (group, category, audit) with details for every element, and the focus order list. |
| `-s` (`includeScreenshot` in MCP) | Also **the screenshot of every step**. |
| `-s --boxes` (`includeScreenshot` and `includeBoxes` in MCP) | Also **the position of every element** on that screenshot: boxes drawn over the image, a tooltip and an info panel for each box, the numbered focus order stops, and a picture of the element in every expanded row. `--boxes` needs `-s`: without a screenshot it has no effect. New in 4.0.0. |

See [Screenshots and Element Boxes](#screenshots-and-element-boxes) for what is recorded and what it costs.

### Open a Report

**Where to find the viewer** (included in the npm package and tarball):

| Install type | Path |
| :--- | :--- |
| Local install | `node_modules/wick-ag-lens/report-template/wick-ag-lens-viewer.html` |
| Global install | `<npm root -g>/wick-ag-lens/report-template/wick-ag-lens-viewer.html` (run `npm root -g` to get the folder) |
| Source repo | `cli/report-template/wick-ag-lens-viewer.html` |

**How to use it:**
1. Save an audit to a file, with `--output` or a plain redirect (the progress lines go to stderr; files saved by 3.0.0 with `[Audit] ...` lines in front of the JSON also load). Add `-s --boxes` to get the screenshots and the element boxes:
   ```bash
   npx wick-ag-lens audit "https://example.com" --step "click::#menu" -s --boxes --output report.json
   ```
   For WICK MCP, call `get_audit_trail` with `outputFile` (for example `./wick-report.json`): the server writes the JSON for you and nothing large goes through the conversation. Make the audits with `includeScreenshot: true` and `includeBoxes: true`.
2. Open `wick-ag-lens-viewer.html` in any browser (double-click it, or use a `file:///` URL).
3. Drag `report.json` onto the page, or click **Open JSON file**.

When first opened, the viewer waits for a file (drag & drop area):

![WICK-AG-Lens report viewer, empty state with the drag and drop area](https://raw.githubusercontent.com/sclavijosuero/wick-ag-lens/main/cli/assets/images/report-viewer-empty.png)

> Any file containing an `audit_trail` array is accepted, including the 3.1.0 and 3.0.0 files.

### The Page at a Glance

Once a report is loaded, the left column is the whole run: the distinct findings counted once, and the **steps timeline**. The right side is the selected step: its screenshot, and below it the findings of that step.

![WICK-AG-Lens report viewer with an audit report loaded](https://raw.githubusercontent.com/sclavijosuero/wick-ag-lens/main/cli/assets/images/report-viewer-loaded.png)

**Steps timeline.** One block per step: the action, the findings by severity, how many are new, still present or resolved, and the informative notes. Each block also shows how long its audits ran, with a bar sized against the slowest step: the **slowest** is marked in orange and the **fastest** in green. Click a step, or use the `↑` and `↓` keys, to move between steps. Drag the bar between the timeline and the page to resize the column (or use `←` and `→` on it; double-click or `Home` resets it). The width is remembered.

### Findings: Tabs and Tree

The findings of the selected step are in four tabs: **New findings** (first detected at this step), **Still present** (found in earlier steps and still on the page), **Resolved** (no longer on the page) and, when the audit was run, **Display Focus Order**.

In the first three tabs the findings are a **tree**, in the same organization as the extension:

1. **Group:** *Violations & Warnings* first, *Informative & Structure* last.
2. **Category:** in the order of the extension (Structure & Document, Images & Media, Links & Navigation, and so on).
3. **Audit:** the most serious first, then in the order of the audit list. Under each audit are its elements, one row each, with severity, issue text and selector.

Every header shows how many elements it holds and their severities, so a folded group still tells you how bad it is. Violations start open and the informative notes start folded (and the audits start folded when there are many rows); **Expand all** and **Collapse all** change everything at once. A **Tree / List** switch gives the flat list of the older versions, with the most serious first.

![The findings tree, with the details of one element expanded: selector, HTML, a picture of where it is on the screenshot, and what, why and how to fix](https://raw.githubusercontent.com/sclavijosuero/wick-ag-lens/main/cli/assets/images/report-viewer-tree.png)

* **Search** looks only at the group, category and audit names (not at selectors or HTML), and the **severity** dropdown filters by severity or issues only. While a filter is on, every branch is open. The Display Focus Order tab has a search of its own.
* **Click a row** to expand it: selector, HTML, the audit's description, why it matters, how to fix it, how reliable its detection is, and the WCAG links. In a report made with `--boxes`, the expanded row also shows **a picture of the element**: a crop of the screenshot around it with the element marked. An element beyond the visible area has no crop, so the picture shows the nearest edge, a striped area for what lies beyond it, and the distance (for example `↓ 29 px below`) in the colour of its severity. Click the crop to show the element on the large screenshot.
* **Back to the screenshot:** every row has an up arrow button that scrolls back to the top of the report, so you do not have to scroll up a long list.

### Element Boxes on the Screenshot (`-s --boxes`)

In a report made with `-s --boxes`, every row has a **target button**: it highlights that element over the screenshot and scrolls the screenshot into view. The button is disabled, with a tooltip that says why, for an element that is not on the screenshot (below the fold or in a scrolled container).

![The screenshot with all the element boxes shown, and the info panel of one element open](https://raw.githubusercontent.com/sclavijosuero/wick-ag-lens/main/cli/assets/images/report-viewer-boxes.png)

* **Show all boxes** draws one box for every row of the tab you are looking at, filters included: a search or a severity filter changes the boxes too, and a note under the button counts how many elements are on the screenshot. A small square marks an element of width 0 or only a few pixels, so it is not lost. Boxes are drawn biggest first, so a small element is never hidden under the box around it.
* **Colour and line** tell the severity (so it also works without colour), and a legend lists the severities that are drawn:

  | Severity | Line |
  | :--- | :--- |
  | Critical | 3 px, solid |
  | Serious | 2.5 px, solid |
  | Moderate | 2 px, solid |
  | Minor | 2.5 px, dotted |
  | Manual | 4 px, double |
  | Informative | 1.5 px, solid |

* **Hover a box** for a tooltip: the severity and audit, the issue, the selector and the size.
* **Click a box** to open an **info panel** for the element, in the corner of the screenshot opposite to the box so it does not cover it: the selector and the HTML (each with a copy button), what the audit highlights, why it matters, how to fix it and the WCAG links. **Show in the table** goes to its row, opening its branch of the tree. Close the panel with ✕ or `Esc`.
* **One selection everywhere:** the highlighted box, the selected row of the table and the panel always agree. The target button of a row only highlights the box (and closes a panel that was open for another element); only a click on a box opens the panel.

### Display Focus Order

The **Display Focus Order** tab lists every tab stop in order. In a report made with `-s --boxes`, the numbered stops are drawn over the screenshot as soon as the tab opens, as in the extension, and a flagged stop (focusable but `aria-hidden`) is red. Click a number to go to that element's row. **Show focus path** adds the line that joins the stops, in order. A stop that is outside the screenshot is not hidden: an arrow with its number sits on the edge it is beyond (`↓ 11–12` for two stops below), and with the path on, the line to it is dashed.

![The Display Focus Order tab: numbered tab stops over the screenshot, joined by the focus path](https://raw.githubusercontent.com/sclavijosuero/wick-ag-lens/main/cli/assets/images/report-viewer-focus-order.png)

### Resolved Findings

An element that is gone from the page has no box on the current screenshot, so the **Resolved** tab looks at the step before, where it was last on the page. Each row has a history button that goes to that step, on the right tab and row, with the element highlighted on that step's screenshot. A bar at the top says where you are and has a **Back to step N** button. The expanded row shows a picture of where the element was.

![A resolved element shown in the last step where it was on the page, with the bar to go back](https://raw.githubusercontent.com/sclavijosuero/wick-ag-lens/main/cli/assets/images/report-viewer-resolved.png)

### Theme and Keyboard

The viewer has a dark theme: the **Theme** button cycles Auto (follows your system), Light and Dark, and remembers the choice.

![WICK-AG-Lens report viewer with an audit report loaded, dark theme](https://raw.githubusercontent.com/sclavijosuero/wick-ag-lens/main/cli/assets/images/report-viewer-loaded-dark.png)

| Key | What it does |
| :--- | :--- |
| `↑` / `↓` | Previous / next step |
| `Esc` | Clears the highlighted element and closes the info panel |
| `←` / `→` on the timeline bar | Resizes the timeline column (`Shift` for bigger steps, `Home` to reset) |

---

## Audit Reference: Every Audit ID

Every audit has a stable id. You use it in three places: `--audits` on the CLI, `requestedAudits` on the WICK MCP tools, and `auditId` in the reports. The prefix tells the tab: `v-` is **Violations & Warnings**, `i-` is **Informative & Structure**.

```bash
npx wick-ag-lens audit https://example.com --audits v-empty-buttons,v-missing-alt
```

The tables below are generated from the engine (`core/a11y-config.js`), so they list exactly what your installed version runs. The terminal and the MCP give the same list: `npx wick-ag-lens audits` and the `list_audits` tool. The name is what the Chrome extension shows. For the full logic of each audit, see the [Audit Library & Ruleset](https://github.com/sclavijosuero/wick-ag-lens/blob/main/README.md#audit-library--ruleset).

<!-- audit-reference:start (generated from core/a11y-config.js by scripts/audit-reference.js: do not edit by hand) -->

### Violations & Warnings (29 audits, ids start with `v-`)

| ID | Name | Category | Severity | WCAG (version level) | Detection | What it flags |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| `v-doc-title` | Document Title | Structure & Document | Critical | 2.0 A | Rule-based | Missing or empty `<title>` element |
| `v-page-encoding` | Page Encoding | Structure & Document | Moderate | 2.0 A | Rule-based | Missing `UTF-8` character encoding |
| `v-autoplay-media` | Auto-playing Media | Structure & Document | Serious | 2.0 A | Rule-based | Audio/Video elements set to `autoplay` |
| `v-heading-errors` | Heading Hierarchy Errors | Structure & Document | Moderate | 2.0 A | Best-effort | Skipped levels (e.g., `H1` to `H3`) or fake non-semantic headings |
| `v-svg-accessible` | Inaccessible SVGs | Images & Media | Critical | 2.0 A | Rule-based | Inline `<svg>` elements missing accessible names or `aria-hidden` |
| `v-missing-alt` | Missing Alt Text | Images & Media | Critical | 2.0 A | Rule-based | Images lacking an `alt` attribute |
| `v-uncaptioned-video` | Uncaptioned Video | Images & Media | Critical | 2.0 A | Rule-based | Video elements missing `<track>` elements |
| `v-redundant-alt` | Redundant Alt Text | Images & Media | Minor | 2.0 A | Best-effort | `alt` text containing 'image of' or 'photo of' |
| `v-blank-alt` | Blank Alt Text | Images & Media | Serious | 2.0 A | Rule-based | Images whose `alt` contains only spaces |
| `v-suspicious-empty-alt` | Suspicious Empty Alt | Images & Media | Moderate | 2.0 A | Best-effort | Images with an empty `alt` that look like content, not decoration |
| `v-empty-links` | Empty Links | Links & Navigation | Critical | 2.0 A | Rule-based | Links without readable text or an `aria-label` |
| `v-suspicious-links` | Suspicious Link Targets | Links & Navigation | Critical | 2.0 A | Pattern-based | Links missing routing context acting as buttons (missing `role='button'`) |
| `v-generic-link` | Generic Link Text | Links & Navigation | Moderate | 2.0 A | Best-effort | Ambiguous text like 'Click Here' |
| `v-unwarned-window` | Unwarned New Window Links | Links & Navigation | Moderate | 2.0 AAA | Pattern-based | `target='_blank'` links without an accessible warning |
| `v-unlabeled-inputs` | Unlabeled Form Inputs | Forms & Controls | Critical | 2.0 A | Rule-based | Inputs missing programmatic names (e.g., `aria-label`) |
| `v-empty-buttons` | Empty Buttons | Forms & Controls | Critical | 2.0 A | Rule-based | Buttons without readable text or an `aria-label` |
| `v-placeholder-label` | Placeholder as Label | Forms & Controls | Serious | 2.0 A | Pattern-based | Inputs relying solely on the `placeholder` attribute |
| `v-autocomplete-invalid` | Invalid Autocomplete | Forms & Controls | Moderate | 2.1 AA | Rule-based | Inputs with invalid or conflicting `autocomplete` tokens |
| `v-unfocusable` | Unfocusable Clickables | Keyboard Navigation | Critical | 2.0 A | Best-effort | Clickable `<div>` or `<span>` elements missing keyboard support |
| `v-tabindex` | Tabindex Violations | Keyboard Navigation | Serious | 2.0 A | Rule-based | Elements dynamically forcing focus order via `tabindex` |
| `v-accesskey` | Accesskey Attributes | Keyboard Navigation | Moderate | 2.1 A | Rule-based | Explicit `accesskey` definitions |
| `v-disabled-focus` | Disabled Focus Outlines (Heuristic) | Keyboard Navigation | Manual | 2.0 AA | Best-effort | Interactive elements hiding `:focus` rings without fallbacks |
| `v-duplicate-id` | Duplicate ID Attributes | ARIA Names (Errors) | Critical | 2.0 A | Rule-based | Multiple elements sharing the exact same `id` |
| `v-broken-aria-ref` | Broken ARIA References | ARIA Names (Errors) | Critical | 2.0 A | Rule-based | ARIA relationship attributes pointing to non-existent DOM IDs |
| `v-prohibited-names` | Prohibited Author Names | ARIA Names (Errors) | Serious | 2.0 A | Rule-based | Structural roles containing `aria-label` |
| `v-label-in-name` | Label in Name Mismatch | ARIA Names (Errors) | Serious | 2.1 A | Pattern-based | Visible text is not included in the `aria-label` |
| `v-aria-hidden-focus` | Focusable in Aria-Hidden | ARIA States (Errors) | Critical | 2.0 A | Rule-based | Active controls trapped in `aria-hidden='true'` trees |
| `v-aria-invalid` | Invalid ARIA State | ARIA States (Errors) | Serious | 2.0 A | Rule-based | Form controls explicitly marked `aria-invalid='true'` |
| `v-text-contrast` | Text Color Contrast | Visual & Contrast | Critical | 2.0 AA, 2.0 AAA, 2.1 AA, 2.1 AAA, 2.2 AA, 2.2 AAA | Best-effort | Evaluates effective contrast ratio between text and its background. |

### Informative & Structure (28 audits, ids start with `i-`)

| ID | Name | Category | Severity | WCAG (version level) | Detection | What it flags |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| `i-valid-headings` | Valid Heading Order | Structure & Document | Informative | 2.0 A | Rule-based | Standard `H1-H6` structural outline |
| `i-landmarks` | Landmark Regions | Structure & Document | Informative | 2.0 A | Rule-based | HTML5 and ARIA structural landmark containers |
| `i-tables` | Table & Grid Structure | Structure & Document | Informative | 2.0 A | Rule-based | Native `<table>` and ARIA data grids |
| `i-lists` | Lists and List Items | Structure & Document | Informative | 2.0 A | Rule-based | Unordered (`<ul>`), ordered (`<ol>`), and definition lists (`<dl>`) |
| `i-language` | Language Definitions | Structure & Document | Informative | 2.0 A, 2.0 AA | Rule-based | Phonetic shifts and root `lang` declarations |
| `i-image-alts` | Display Image Alternatives | Images & Media | Informative | 2.0 A | Rule-based | Prints `alt` text for all images |
| `i-captioned-video` | Captioned Video | Images & Media | Informative | 2.0 A | Rule-based | Videos containing `<track>` elements |
| `i-iframes` | Iframe Context & Titles | Images & Media | Informative | 2.0 A | Rule-based | Analyzes third-party embed context and `title` attributes |
| `i-warned-window` | Warned New Window Links | Links & Navigation | Informative | 2.0 AAA | Pattern-based | `target='_blank'` links with proper warning |
| `i-fieldsets` | Fieldsets & Captions | Forms & Controls | Informative | 2.0 A | Rule-based | Visual grouping containers (`<fieldset>`) |
| `i-touch-targets` | Touch Target Sizes | Forms & Controls | Informative | 2.2 AA, 2.1 AAA | Rule-based | Calculates interactive pixel bounds (`width` / `height`) |
| `i-readonly-fields` | Read-Only Fields | Forms & Controls | Informative | 2.0 A | Rule-based | Inputs marked as `readonly` or `aria-readonly` |
| `i-tabindex-all` | Tabindex (Comparison) | Keyboard Navigation | Informative | 2.0 A | Rule-based | Visual comparison of all `tabindex` usages |
| `i-focus-order` | Display Focus Order | Keyboard Navigation | Informative | 2.0 A | Pattern-based | Sequential trace of naturally focusable elements |
| `i-aria-roles` | ARIA Roles & Attributes | ARIA Roles (Identity) | Informative | 2.0 A | Rule-based | Maps explicit `role` definitions |
| `i-aria-roledescription` | Aria-Roledescription | ARIA Roles (Identity) | Informative | 2.0 A | Rule-based | Custom semantic overrides via `aria-roledescription` |
| `i-accessible-name` | Accessible Name Resolution | ARIA Names & Relationships | Informative | 2.0 A | Pattern-based | Computes and prints the resolved accessible name |
| `i-field-desc` | Form Field Descriptions | ARIA Names & Relationships | Informative | 2.0 A | Rule-based | Supplemental instructional text (`aria-describedby`) |
| `i-aria-details` | Aria-Details | ARIA Names & Relationships | Informative | 2.0 A | Rule-based | Complex contextual links via `aria-details` |
| `i-aria-controls` | Aria-Controls | ARIA Names & Relationships | Informative | 2.0 A | Rule-based | Remote DOM visibility targets (`aria-controls`) |
| `i-aria-owns` | Aria-Owns | ARIA Names & Relationships | Informative | 2.0 A | Rule-based | Remote programmatic ownership (`aria-owns`) |
| `i-aria-setsize` | List Set & Position | ARIA Names & Relationships | Informative | 2.0 A | Rule-based | Virtual list mapping (`aria-setsize`, `aria-posinset`) |
| `i-aria-live` | ARIA Live Regions | ARIA States (Conditions) | Informative | 2.1 AA | Rule-based | Maps dynamic `aria-live` injection containers |
| `i-required-fields` | Required Fields | ARIA States (Conditions) | Informative | 2.0 A | Rule-based | Mandatory input enforcement (`required` / `aria-required`) |
| `i-aria-expanded` | Aria-Expanded State | ARIA States (Conditions) | Informative | 2.0 A | Rule-based | Expandable/collapsible widget states (`aria-expanded`) |
| `i-aria-pressed` | Aria-Pressed State | ARIA States (Conditions) | Informative | 2.0 A | Rule-based | Toggle button states (`aria-pressed`) |
| `i-aria-value` | Aria-Value Properties | ARIA States (Conditions) | Informative | 2.0 A | Rule-based | Slider & progress bar states (`valuenow`, `valuetext`) |
| `i-aria-haspopup` | Aria-Haspopup | ARIA States (Conditions) | Informative | 2.0 A | Rule-based | Elements triggering overlays (`aria-haspopup`) |

<!-- audit-reference:end -->

---

## CLI & MCP Limitations & Technical Bounds

*(For core DOM engine bounds shared across both environments, see [Shared Limitations & Technical Bounds](https://github.com/sclavijosuero/wick-ag-lens/blob/main/README.md#shared-limitations--technical-bounds)).*

* **WAF Mitigation & Bot Sinkholes:** Because the CLI utilizes Headless Playwright, aggressive enterprise Web Application Firewalls (like Akamai or Cloudflare) may flag the automated session and serve a dummy 404 page. Overcoming this requires utilizing the State Injection feature (`-a` / `authState`) to pass pre-authenticated, human-verified cookies (or cookies exported from `agent-browser state save`).
* **Synchronous Step Execution:** The CLI executes interaction steps (`--step`) in a strictly synchronous, blocking pipeline. It will not execute Step 2 until Step 1 has settled (1.25 s without DOM changes or requests in flight, at most 2.5 s, see [how the CLI decides](#how-the-cli-decides-when-the-page-is-ready-to-audit)) and completed its accessibility delta-diff. This is not the extension's 750 ms debounce.
* **Late renders without a request:** a page that renders from a plain `setTimeout` more than 1.25 s after an action, with no request and no earlier DOM change, is audited before it renders. Use `wait::<selector>` for it.
* **Cross-Origin Iframe Interactions:** While the WICK engine can successfully audit the *DOM* of cross-origin iframes, Playwright's strict execution context prevents the generic `--step` interaction flags (like `click::iframe-button`) from targeting elements deeply nested inside cross-origin sandbox frames without writing a custom `--auth-script` escape.
* **JSON Payload Size (Screenshots):** Using the `-s` (`includeScreenshot: true`) flag encodes a full `1280x800` layout into a raw Base64 string at every single step. In multi-step user journeys (e.g., 10+ steps), this can dramatically bloat the final JSON file size and increase LLM token usage in AI workflows.

### Security: what the WICK MCP server can do on your machine

The WICK MCP server runs with **your user account's permissions** and does what the connected client (usually an AI assistant) asks, so treat whatever can send it requests as able to do the following:

* **Write files anywhere you can write.** `get_audit_trail` with `outputFile` and `audit_baseline` with `saveAuthState` write to any path the client names. They create missing folders and replace an existing file without asking.
* **Run JavaScript from a file.** `audit_baseline` with `authScript` loads the module at the path it is given and runs it with full access to your machine. The CLI option `--auth-script` does the same, but there you typed the path yourself.
* **Open any address.** The audit visits whatever `url` and `loginUrl` it is given, including pages on your local network, and passes the sign-in details it is given to those pages.
* **Save sign-in sessions.** A file written with `saveAuthState` (or the CLI `-a` option) holds session cookies and local storage. It is created owner-only where the operating system supports it. Keep it out of git and delete it when you are done.
* **Error replies include a stack trace** with local file paths.

What to do about it: connect the server only to clients you trust, do not let an assistant that is reading untrusted pages or documents drive it unattended (a malicious page could try to talk the assistant into calling these options), and prefer a dedicated test account over real credentials. The WICK CLI has none of the "client decides" risk: it does only what is on the command line you run.
