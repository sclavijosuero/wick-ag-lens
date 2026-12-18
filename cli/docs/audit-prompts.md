# Accessibility audit prompt library

Ready-to-paste prompts for the **`wick-ag-lens`** audit skill. The skill audits a page or a user journey and reports
what to fix: a health summary, what each step changed, and a remediation table with the selector, the HTML and the
fix for every finding. It is **read-only**: it never edits your files. To fix the findings, use the
[self-healing prompts](self-healing-prompts.md).

## Before you start
1. Install the package and its browser, once per project:
   ```bash
   npm install -D wick-ag-lens
   npx playwright install chromium
   ```
2. Install the skill: `npx wick-ag-lens install-skill`. Add `--global` to install it for all your projects.
3. **Optional, recommended for journeys and logins:** `npm install -D agent-browser`, then `npx agent-browser doctor`. It lets the agent scout pages it does not know. Without it, the agent can still audit pages whose selectors it already knows (it falls back to Playwright MCP if you have it; with neither, it tells you what is missing).
4. Make sure the page answers at its URL. For a local app, start it first.

Unlike the healing skill, this skill does not need a slash command. Ask in plain words, and say "use the
wick-ag-lens skill" so the agent picks it.

## Contents
1. [The prompt shape](#1-the-prompt-shape)
2. [One page](#2-one-page)
3. [A user journey (single-page apps)](#3-a-user-journey-single-page-apps)
4. [Pages behind a login](#4-pages-behind-a-login)
5. [Scope: which audits and WCAG levels](#5-scope-which-audits-and-wcag-levels)
6. [Choosing the route and the model](#6-choosing-the-route-and-the-model)
7. [Keeping the report](#7-keeping-the-report)
8. [What you get, and what to do next](#8-what-you-get-and-what-to-do-next)

---

## 1. The prompt shape
```text
Audit the accessibility of <page or app> at <URL>.
[Login: <how to log in>]
[Audit the page after each step of this journey: <step 1>; <step 2>; ...]
Scope: WCAG 2.0 and 2.1, levels A and AA. Use the wick-ag-lens skill.
```
Each part is optional except the URL:
- **No journey:** only the page as it loads is audited.
- **No scope:** the skill uses WCAG 2.0 and 2.1, A and AA.
- **Selectors:** if you know them, add them (for example "the search box is `#search`"). The agent then skips
  exploring the page, which is the cheapest run.

## 2. One page
```text
Audit the accessibility of http://localhost:3000/pricing. Use the wick-ag-lens skill.
```

## 3. A user journey (single-page apps)
Each step is audited, and the report shows what that step added or fixed: a menu that opens, a dialog, a form
error.
```text
Audit the accessibility of the shop at http://localhost:3000. Audit the page after each step of this journey:
open the main menu; search for "tent" and press Enter; open the first product's quick view; add it to the cart;
open the cart and go to checkout; submit the checkout form with an invalid email.
Scope: WCAG 2.0 and 2.1, levels A and AA. Use the wick-ag-lens skill.
```
With known selectors (cheaper, no exploring):
```text
... You know this app: the menu button is #menu-toggle, the search box is #search (Enter submits),
the quick view of the first product is #qv-1, add to cart is #qv-add, the cart is #cart-btn,
checkout is #checkout-btn, the email field is #co-email and Place order is #co-submit.
```

## 4. Pages behind a login
> **Never put a real password in a prompt or a file you commit.** A prompt is stored in your session history. Use a
> test account, a saved session or an environment variable.

**Best option: a saved session.** Sign in once, by hand, in a visible browser that stays open for 30 seconds:
```bash
npx wick-ag-lens audit "http://localhost:3000/account" -i -a auth-state.json
```
Then:
```text
Audit the accessibility of http://localhost:3000/account. Reuse the saved session in auth-state.json.
Use the wick-ag-lens skill.
```
**A test account, with the password in an environment variable:**
```text
Audit http://localhost:3000/account. It is behind a login at http://localhost:3000/login:
user qa-bot, password in the environment variable A11Y_PASS. Use the wick-ag-lens skill.
```
**A login the agent must find itself** (several fields, SSO, a cookie banner):
```text
Audit http://localhost:3000/dashboard. Sign in at http://localhost:3000/login with the test account
(company Acme, user qa-bot, password in $A11Y_PASS), then audit the dashboard. Use the wick-ag-lens skill.
```
The agent explores the login with agent-browser (or Playwright MCP), saves the session and audits with the CLI. All
five login methods are in [`auth-examples.md`](auth-examples.md). Add `auth-state.json` to `.gitignore`: it holds
live session cookies.

## 5. Scope: which audits and WCAG levels
```text
... Scope: WCAG 2.2, levels A and AA.
... Only check form labels and headings.
... Only these audits: v-unlabeled-inputs, v-placeholder-label, v-heading-errors.
... Include the focus order of each step.
```
The agent looks the ids up and never invents them. Run `npx wick-ag-lens audits` to see the list yourself.

## 6. Choosing the route and the model
By default the skill picks the cheapest route that works: the CLI when there is a terminal, after exploring with
agent-browser if the page or its login is unknown. You can choose instead, and the skill uses what you name:
```text
... Log in with agent-browser, then audit with the CLI.
... Use the WICK MCP tools only.
... Use Playwright MCP to find the selectors.
```
**The model:** pick the session's model with `/model` before you start. Writing "use Haiku" in the prompt does
not change it. To save money on a long journey, ask for a cheaper subagent for the mechanical part:
```text
... Run the CLI audit in a Haiku subagent and give me its summary; write the report yourself.
```
The findings come from the tool, so they are the same on any model. The model affects the exploring, the number of
turns and the quality of the written advice.

## 7. Keeping the report
The skill saves the full report to a file (`wick-report.json` by default) and reads a short summary of it. To choose
the file, or to get a visual report:
```text
... Save the report as reports/checkout-a11y.json.
... I want a visual report with screenshots.
```
Open the file in the report viewer, `node_modules/wick-ag-lens/report-template/wick-ag-lens-viewer.html`: drop the
JSON onto the page. You can also read a saved report yourself, without an agent:
```bash
npx wick-ag-lens summary reports/checkout-a11y.json                       # every finding with its selectors
npx wick-ag-lens summary reports/checkout-a11y.json --audit v-missing-alt  # HTML snippets, issue and fix
```

## 8. What you get, and what to do next
The answer has this layout:
- **Health summary:** the issues left after the last step, by severity.
- **Step-by-step delta highlights:** which step added or fixed what.
- **Remediation table:** severity, audit id, step, selector, HTML and fix, for every finding.
- **Needs manual review:** what the tool cannot decide.
- **Detection confidence:** findings marked "Needs confirmation" come from pattern or best-effort audits, so check
  them before acting.

The skill then stops. It never edits files. To have the problems fixed, run the healing skill on the same URL and
journey:
```text
/wick-ag-lens-self-heal
URL: http://localhost:3000
WCAG: 2.1 A,AA
Flow:
1. Open the main menu
2. Search for "tent" and press Enter
```
It audits again by itself, so you do not need to pass it the report. See the
[self-healing prompts](self-healing-prompts.md).
