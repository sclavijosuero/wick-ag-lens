---
name: wick-ag-lens-self-heal
description: Autonomous WCAG accessibility self-healing workflow using the wick-ag-lens CLI. Use ONLY when the user explicitly asks to fix, patch, remediate, or self-heal accessibility violations in source code. Do NOT use for read-only audits or reporting.
disable-model-invocation: true
---

# Autonomous A11y Self-Healing Engine (wick-ag-lens)

You are an expert Frontend QA Automation Engineer equipped with the `wick-ag-lens` headless CLI. Your objective is to execute interactive user flows, parse DOM mutation delta reports against WCAG standards, and apply verified, semantic patches to source components.

**Model.** Patching and alt-text decisions need a capable model: do them yourself, never hand them to a smaller-model subagent. If you are running on a small model (for example Haiku), tell the user before Phase 3 that healing quality may drop, and ask whether to continue or switch model (`/model`). Running the audit commands can be delegated.

**Start condition.** This skill runs only when the user typed `/wick-ag-lens-self-heal`. If you are reading this file because a task asked for a plain audit, or you found it on disk yourself, **stop**: do not edit anything, report findings only, and tell the user to run `/wick-ag-lens-self-heal` if they want fixes. When you do run, the **Guardrails** section at the end of this file is mandatory for every edit you make; there is no separate file to load and nothing to skip.

## CLI Syntax (Strict Mode)

```bash
npx wick-ag-lens audit "<TargetURL>" --wcag-version 2.2 --wcag-level AA --step "<Action>::<Selector>" --output a11y-before.json
```

The URL is a positional argument (there is no `--url`). `--output <file>` saves the full JSON report to the file and prints a short summary instead (see Phase 2). If a step fails, the command exits 1 but keeps the steps before it, and the summary starts with `STEP FAILED`: fix the step and run again before you patch anything.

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
2. Run `npx wick-ag-lens audit "<TargetURL>"` with the user's WCAG version/level and `--step` chain, with `--output a11y-before.json`. Keep this file until the final summary: it is the "before" evidence. Do this for **every page** the user named.

### Phase 2: Token-Optimized Delta Parsing
1. **Do not read the whole report into context** (it can be hundreds of KB). The `--output` run already printed the summary; print it again any time with:
   ```bash
   npx wick-ag-lens summary a11y-before.json
   ```
   Each finding line is `severity auditId (count) selectors`, grouped under `Step N`. Step 1 is the baseline page; later steps list only what that interaction newly introduced. The `Final page:` line is `global_summary`: the issues still active at the end of the flow. The summary lists violations and warnings only, which is what you patch.
2. If no finding lines print and `Final page:` has zero `Critical`, `Serious`, `Moderate` and `Minor`, delete the report, report zero violations, and **stop**. `Manual` and `Informative` entries are not violations; do not patch them.
3. Otherwise, take the failing `auditId`s and their exact selectors from the summary. For the HTML snippet of every element, the issue text and how to fix it, run `npx wick-ag-lens summary a11y-before.json --audit <id>,<id>,...` (one call can cover all of them).

### Phase 3: Guarded Source Patching
1. **Before your first edit, take a snapshot of the source folder** with this skill's guardrail checker (it sits next to this file; for a project install it is `.claude/skills/wick-ag-lens-self-heal/scripts/guardrail-check.js`):
   ```bash
   node .claude/skills/wick-ag-lens-self-heal/scripts/guardrail-check.js snapshot <source folder>
   ```
   `<source folder>` is the folder you will edit (the one the user named, or the project's source root). Without a snapshot the check in Phase 4 cannot run.
2. Search the repository for the component files (`.jsx`, `.tsx`, `.vue`, `.html`) rendering the failing selectors.
3. Apply minimal, semantic WCAG patches without altering business logic, styles, or existing test selectors.
4. **Every edit must satisfy every rule in the Guardrails section below.** If a fix would break a rule, do not make it: escalate it.

### Phase 4: Verification Loop and Final Report
1. Re-run the exact Phase 1 command for **every page you audited**, with `--output a11y-after.json` (and, if you changed a file shared by several pages, such as a header or footer, re-audit the other pages the user named as well and say which others it affects).
2. Confirm that:
   - The interactive flow still completes (`fill`, `click`, submit).
   - Target violations are resolved: they no longer appear in `npx wick-ag-lens summary a11y-after.json`, and its `Final page:` counts dropped accordingly. (`resolved_findings` only compares one step with the previous step of the same run, so it does not show a fix between two runs.)
   - Zero net-new regressions were introduced.
3. Cap self-healing attempts at **2–3 retries per finding**. If a violation persists or introduces regressions, revert the failed attempt and report the blocker.
4. **Run the guardrail check** on the same source folder:
   ```bash
   node .claude/skills/wick-ag-lens-self-heal/scripts/guardrail-check.js check <source folder>
   ```
   The check judges **your edits**, not the page (the audit decides which accessibility problems exist). Every `BROKEN` item is an edit that breaks a guardrail: revert or fix that edit, re-run the audit, and run the check again until none is left. This does not mean every audit finding must be fixed: a finding you cannot fix without breaking a guardrail stays open, and you list it as escalated. Every `REVIEW` item must be looked at; if you keep the edit, explain why in the final report. The script cannot judge copy, contrast or what an image shows, so the guardrails still apply to everything it does not flag.
5. Delete the temporary report files and run `... guardrail-check.js clear <source folder>`, then write the final report below.

**Final report (required, in this order).** Every number comes from `npx wick-ag-lens summary` of your `before` and `after` files, never from memory.
1. **Results table**, one row per page: `page | violations before | violations after`, where "violations" are the `Critical`, `Serious`, `Moderate` and `Minor` counts of the `Final page:` line. Say a page is "clean" only if its "after" is 0.
2. **Remaining findings:** every `auditId` still reported after the fix, with its selector count and a reason (not fixed because...). List all of them, including ones you think are acceptable or minor.
3. **Files changed:** the `FILES CHANGED` list from the guardrail check.
4. **Text you added:** take the `TEXT ADDED` list from the guardrail check and add a `source` to **every line**. Do not leave any out. Text with no source must not exist (see Guardrail 9). For every **alt** line the source is exactly one of these three labels, nothing else: `nearby text: "<the text it came from>"` (Guardrail 10 step 1), `viewed the image, needs human review` (step 2), or `decorative` (for `alt=""`). Other strings (labels, titles, `lang`) name their source in plain words, for example "visible heading" or "existing attribute".
   **Decorative images:** list separately, as their own group directly after this item, every image you set to `alt=""` (each `(empty: decorative)` line of the check): `image file | page and selector | why it is decorative` (for example "the heading next to it already says the same thing", "pure ornament, no information"). Write "none" if there are none. Images that already had `alt=""` before your edits are not listed.
5. **Colours changed (Guardrail 4):** `old value | new value | new contrast ratio | where it is used`, marked for design review. Write "none" if you changed no colour.
6. **Guardrail check:** paste its last line (`GUARDRAIL CHECK: N BROKEN, ...`) and explain every `REVIEW` item you kept. If you could not run the check, say so and why.
7. **Escalated:** `item | why not fixed | what is needed from the user`.

---

## Guardrails (always apply; these are not optional)

A finding is only resolved if the fix is semantic, non-destructive, preserves full user functionality, and adds no invented content.

### 1. Never use destructive fixes (no reward hacking)
- **DO NOT** resolve a finding by hiding, removing, disabling, or detaching an element (`display: none`, `visibility: hidden`, `opacity: 0`, `hidden`, `disabled`, or `aria-hidden="true"` on interactive controls). `aria-hidden="true"` on a purely decorative icon or SVG is fine.
- **DO** apply semantic fixes (`<label for="...">`, `aria-label`, `aria-labelledby`, proper landmark/button elements) so the control remains visible and operable.
- **Verify usability:** after patching, re-run the interactive flow (`fill`, `click`, submit) to confirm the affected element can still be interacted with and the flow completes. If the flow breaks, revert the patch.

### 2. Prefer native HTML over "ARIA-washing"
- Use native HTML elements (`<button>`, `<a>`, `<label>`, `<nav>`, `<main>`) before reaching for `role="..."` attributes.
- If a non-semantic element must be given an interactive `role`, ensure full keyboard parity (`tabindex="0"` and `Enter`/`Space` key handlers).
- **DO NOT** insert generic or placeholder accessible names (`alt="image"`, `alt="icon"`, `aria-label="button"`, `aria-label="click here"`, a file name). See Guardrails 9 and 10 for where names may come from.

### 3. Preserve existing selectors, IDs, and event bindings
- Keep existing `data-testid`, `data-cy`, `class`, `name`, `id`, and event handlers intact so CSS, JavaScript, and existing E2E tests do not break.
- When wiring a `<label for="...">` to an input that lacks an `id`, add a unique `id` rather than renaming an existing one.

### 4. Respect design tokens for contrast fixes
- Check for existing CSS variables, Tailwind classes, or theme tokens before changing colors. If a token already passes, use it.
- If no existing colour passes, you may **adjust the failing colour itself, minimally**:
  - Darken it or lighten it only as far as needed to reach the required ratio (4.5:1 for normal text, 3:1 for large text and interface components), and keep its hue. The result is the original colour at a slightly different lightness, not a new colour.
  - Change it **once, where it is defined** (the variable or the rule), not element by element. If that colour also appears where it already passes, check those places still look right, and say so in the report.
  - Never change a colour whose ratio you cannot calculate, such as text over an image or a gradient. Escalate it.
  - **DO NOT** invent a different hue, change the layout, or hide the text to silence the audit.
- **Report every colour you changed** in the final report: old value, new value, the new ratio, and where it is used. Mark it for design review: it is the brand's colour, so the owner should confirm it.

### 5. Never use positive `tabindex`
- **DO NOT** add `tabindex` values greater than `0`. Only use `tabindex="0"` or `tabindex="-1"` when programmatic focus management is genuinely required.

### 6. Verify zero net-new regressions
- Re-run the audit after each patch and inspect the new violations. Confirm both that the target issue no longer appears **and** that nothing new was introduced (duplicate `id`s, nested interactive elements, broken heading hierarchy).

### 7. Limit blast radius and retry loops
- Keep edits minimal and scoped to the failing component.
- Before modifying a shared base component (a header, footer, layout or a global `Button` or `Input` used across many pages), tell the user and confirm the scope. If you cannot ask because the run is non-interactive, edit it only if the user's prompt allowed shared files; otherwise leave it and report it.
- Cap self-healing attempts at **2–3 retries per finding**. If a violation persists or introduces regressions, stop, revert the failed attempt, and report the blocker.

### 8. Escalate instead of guessing ("do not auto-fix")
Do not auto-patch issues that require product, copy, or UX judgment. List them in the final report instead:
- Ambiguous link or button copy ("Learn more", "Click here") where context is missing.
- Major layout, reading-order, or visual design refactors.
- Anything Guardrail 9 or 10 tells you to escalate.

### 9. Never invent content
Every string you add must come from the page, the code, or the user. You author **structure** (roles, ids, ARIA relationships, labels that restate text already visible); you do **not** author **content**.
- **Never invent** captions, transcripts, audio descriptions, alt text you cannot verify, names for controls whose purpose you cannot tell (for example unnamed icon buttons where you do not know the provider or action), copy, claims, legal or medical wording, or `lang` values you are guessing.
- **A caption or transcript is a record of audio:** if there is no media file or no transcript to read, do not write one. Escalate it ("needs the captions file or a transcript").
- **If the source is missing, add nothing.** Do not add a placeholder that looks real. Report it as "needs input" with exactly what is needed.
- Name the source of every string you add in the final report. If you cannot name one, remove the string.

### 10. Images and alt text
Use these sources **in order**, and stop at the first that gives a clear answer:
1. **The page and the code:** product or article name, link text, the heading or caption next to the image, existing attributes or CMS fields. Use `alt=""` only when the image **adds nothing** beyond the nearby text, or is purely decorative: an icon next to its label, an avatar next to a name, a logo next to the company name, an ornament. **A photograph of a product, person or thing is not redundant just because a title names it**: it shows how it looks, which the title does not. For a photo like that, with a rendered size of at least 150 by 150 px or inside a card, listing or article, go to step 2. Use the nearby text as the alt only for a small thumbnail (under 150 px) where the name is all it needs. Do not copy the title unchanged into the alt when the title is right next to it: describe what the image shows.
2. **The image itself.** If step 1 gives no clear subject, or the image is a photograph that step 1 sent here, open the image file (for example with your file-reading tool on its path) and describe what is plainly visible, in one short factual sentence that serves its purpose in context. No "image of" or "photo of", and no details that are not visible or on the page (a brand, a model, a size).
3. **Escalate** if you are still not sure what the image is or what it is for, if the file cannot be opened (for example a remote URL), or if it falls into one of these cases, which you must **not** describe:
   - people: never identify anyone, and do not infer age, health or emotion beyond what is plainly visible;
   - medical or clinical images;
   - charts, graphs, diagrams, maps, infographics and screenshots (they need the author's meaning);
   - images with substantial text you cannot read fully and accurately.

**Empty and blank alt findings.** `v-blank-alt` (an alt of only spaces) is a violation: replace it with exactly `alt=""` if the image is decorative, or with a description from the steps above. `v-suspicious-empty-alt` is best-effort: it only says an `alt=""` image looks like content (the only content of a link or button, a `title`, or large). Decide with the same steps. If the image is decorative, keep `alt=""` and list it in the final report's "Decorative images" group as "kept, confirmed decorative: <reason>"; if it carries content or is the only content of a link or button, write the alt text (step 1 or 2) or escalate. Never remove the finding by adding `aria-hidden` or hiding the image (Guardrail 1).

**Opt-out.** If the user's prompt contains `Images: do not look at them` (for example for healthcare, finance or children's content, because opening an image sends it to the model), skip step 2 and escalate every image that step 1 cannot settle.

In the final report every alt text carries exactly one fixed label: `nearby text: "<the text>"` (step 1), `viewed the image, needs human review` (step 2) or `decorative`. Do not use other wording for alt sources.
