# Self-healing prompt library

Ready-to-paste prompts for the opt-in **`wick-ag-lens-self-heal`** skill. The skill runs your flow, finds WCAG violations, **edits your source files** to fix them, and re-audits to confirm. For install and an overview, see [Autonomous Self-Healing](../README.md#autonomous-self-healing-opt-in).

**Before you start**

1. Install the package and its browser, once per project: `npm install -D wick-ag-lens`, then `npx playwright install chromium`.
2. Install the skill: `npx wick-ag-lens install-skill --self-heal` (add `--global` for all projects).
3. Start your app, so the URL answers.
4. Work on a clean git branch. The skill patches files; `git diff` is your review.

You do not need to run an audit first: the skill audits before and after it patches. To only see the problems, without any edits, use the read-only audit skill and its [audit prompts](audit-prompts.md).

The skill is slash-command only (`disable-model-invocation: true`), so every prompt starts with `/wick-ag-lens-self-heal`. The workflow, CLI syntax and patching rules are already in the skill, so a prompt only needs the **URL**, the **WCAG scope** and the **flow**.

## Contents

1. [The prompt shape](#1-the-prompt-shape)
2. [Single-page app flows](#2-single-page-app-flows)
3. [Authenticated flows](#3-authenticated-flows)
4. [Focused fixes and scoping](#4-focused-fixes-and-scoping)
5. [Headless and CI](#5-headless-and-ci)
6. [Tips](#6-tips)

---

## 1. The prompt shape

```text
/wick-ag-lens-self-heal
URL: <where the app is running>
WCAG: <version> <level>        e.g. 2.2 AA, or 2.1 A,AA
Flow:
1. <what to click, type or wait for>
2. ...
```

* **Flow** steps are plain English. The skill turns them into `--step` actions: `click`, `fill`, `select`, `hover`, `press` and `wait`. Name elements by something stable (an `id`, a `data-testid`, a visible label) to help it find the right selector.
* Leave **Flow** out to audit only the page as it loads.

---

## 2. Single-page app flows

**Navigation menu and a dropdown that mounts later**

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000
WCAG: 2.2 AA
Flow:
1. Click the main navigation menu button
2. Click the profile icon link
3. Wait for the profile dropdown drawer to mount
```

**A modal: open it, check focus, close it**

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000/settings
WCAG: 2.1 A,AA
Flow:
1. Click the "Account settings" button
2. Wait for the dialog to appear
3. Press Tab twice, then Escape
```

**A form with validation errors**

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000/signup
WCAG: 2.2 AA
Flow:
1. Click Submit with every field empty
2. Wait for the error messages
3. Fill the email field with "not-an-email"
4. Press Enter in the email field
```

**A route change after a click** (the skill audits again after each step, so what a new view adds is attributed to the step that caused it)

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000
WCAG: 2.2 AA
Flow:
1. Click the "Pricing" link
2. Wait for the pricing table
3. Select "Annual" in the billing dropdown
```

---

## 3. Authenticated flows

> **Never put a real password in a prompt, a script or a committed file.** A prompt is stored in your session history. Use a **saved session** (below) or an environment variable your shell expands.

**Best option: log in once, reuse the saved session.** Capture it once with a person present (handles MFA and cookie banners), then every heal run reuses it:

```bash
npx wick-ag-lens audit "http://localhost:3000/account" -i -a auth-state.json
```

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000/account
WCAG: 2.2 AA
Session: reuse the saved login in auth-state.json (the CLI's -a option)
Flow:
1. Click the "Billing" tab
2. Wait for the invoice table
```

**A standard login page** (user, password, submit button; the CLI's `--login-url`, `-u`, `-p`):

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000/dashboard
WCAG: 2.1 A,AA
Login: page http://localhost:3000/login, user qa-user@example.test, password from the environment variable A11Y_PASS
Flow:
1. Click the "Reports" menu item
```

**A multi-step or SSO login** (several fields, a second screen, an identity provider): describe the screens, or point the skill at a script:

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000/portal
WCAG: 2.2 AA
Login: use the custom login script ./scripts/a11y-login.mjs (the CLI's --auth-script)
Flow:
1. Click the "Claims" tab
```

More login methods, side by side, are in [auth-examples.md](auth-examples.md).

---

## 4. Focused fixes and scoping

**Only certain audits**

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000
WCAG: 2.2 AA
Only fix these audits: v-empty-buttons, v-missing-alt, v-unlabeled-inputs
```

List the available audit ids with `npx wick-ag-lens audits`.

**Report the plan first, change nothing yet**

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000
WCAG: 2.2 AA
Do not edit any file yet. Run the audit, then list each violation with the source file you would change and the fix.
```

**Keep the blast radius small**

```text
/wick-ag-lens-self-heal
URL: http://localhost:3000
WCAG: 2.2 AA
Only edit files under src/pages/checkout/. Ask me before changing any shared component.
```

For a **read-only** audit with no edits, use the other skill instead: `/wick-ag-lens` (installed by `npx wick-ag-lens install-skill`).

---

## 5. Headless and CI

**A `package.json` script** (one command, no prompt to type):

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

**A prompt kept in a file**, so the whole team runs the same flow ([`samples/prompts/self-heal-flow.md`](../samples/prompts/self-heal-flow.md) is a template):

```bash
claude -p "$(cat a11y/heal-flow.md)"
```

or piped:

```bash
cat a11y/heal-flow.md | claude -p
```

**Running without a person at the keyboard.** In print mode (`-p`) nobody can approve prompts, so Claude Code needs permission up front. Allow only what the skill needs, and nothing broader:

* run the `wick-ag-lens` CLI (`audit` and `summary`) and the skill's guardrail check (`node .claude/skills/wick-ag-lens-self-heal/scripts/guardrail-check.js`);
* read files and edit source files.

See Claude Code's `--allowedTools` and `--permission-mode` options (`claude --help`) and your own organization's rules before enabling edits in unattended runs.

**Recommended CI pattern: heal on a branch, review as a pull request.** Do not let a pipeline commit to `main`.

1. Start the app in the background and wait until the URL answers.
2. Run the heal prompt on a fresh branch.
3. If `git diff --quiet` is false, push the branch and open a pull request for a person to review.
4. Keep a separate, **read-only** audit (`npx wick-ag-lens audit ...`) as the gate that fails the build.

---

## 6. Tips

* **The healer is slash-command only, on purpose.** It edits your files, so it starts only when you type `/wick-ag-lens-self-heal`. In a test with that restriction removed, an agent on Sonnet chose it from a plain request and fixed a copy of the demo shop, so the restriction (`disable-model-invocation: true` in the skill) is the only thing that keeps it opt-in. To change that on your own install, see the note in [`cli/README.md`](../README.md#autonomous-self-healing-opt-in).

* **Re-run to confirm.** The skill re-audits after patching and stops after 2–3 attempts per finding, reporting anything it could not fix safely.
* **Colours.** For a contrast failure it uses an existing colour variable or token if one passes. If none does, it darkens or lightens the failing colour just enough to reach 4.5:1 (3:1 for large text), keeps the hue, changes it once where it is defined, and lists every change (old value, new value, ratio, where it is used) in a "Colours changed" section for design review. It escalates a colour it cannot calculate, such as text over an image.
* **It will not do everything.** Ambiguous link text, and descriptive `alt` text for charts, diagrams, screenshots or sensitive images, are escalated to you in its final message instead of guessed. It never invents captions, transcripts or names for controls it cannot identify. See the Guardrails section of the skill's `SKILL.md`.
* **Alt text and images.** It takes alt text from the page first (the product name, link text, a caption). If that is not enough it opens the image and describes what is plainly visible, and labels every alt text in the final report with one of three fixed labels: `nearby text: "..."`, `viewed the image, needs human review` or `decorative`, and lists the decorative images in their own group (file, page, reason). Never people, medical images, charts or text-heavy images. For sensitive sites (healthcare, finance, children), add the line `Images: do not look at them` to the prompt and it will escalate instead of looking.
* **A report you can check.** The final message has a before and after table per page, every finding still open, the files changed, and each added string with its source. If a number or a source is missing, ask for it.
* **A guardrail checker.** The skill takes a snapshot of your source before its edits and runs `scripts/guardrail-check.js` (installed with the skill) afterwards. It flags edits that break a guardrail (`BROKEN`: `aria-hidden` on controls, positive `tabindex`, placeholder or file-name alt text, removed test hooks, caption tracks pointing at missing files), edits to look at (`REVIEW`: hiding, new colours, removed ids or controls, an element that changed type such as `<a>` to `<button>`), and lists every string the fixes added. It judges the agent's edits, not the page.
* **"Needs confirmation" audits.** Some audits are pattern or best-effort checks. Treat their findings as candidates and check the page yourself.
* **Cost.** The skill never loads the full report into the conversation; it reads the short summary that `audit --output` prints (every violation with its selectors), and the snippets and fixes of the audits it patches (`summary --audit`). A bigger flow costs more because each step is audited.
* **Review every change.** `git diff` after each run. The patches are meant to be minimal and semantic (labels, names, roles), but you own what you merge.
