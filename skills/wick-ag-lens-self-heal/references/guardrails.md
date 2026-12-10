# Guardrails & Patching Rules

Follow these rules strictly when applying accessibility fixes. A finding is only considered resolved if the fix is semantic, non-destructive, and preserves full user functionality.

## 1. Never Use Destructive Fixes (No Reward Hacking)
- **DO NOT** resolve a finding by hiding, removing, disabling, or detaching an element (`display: none`, `visibility: hidden`, `opacity: 0`, `hidden`, `disabled`, or `aria-hidden="true"` on interactive controls).
- **DO** apply semantic fixes (`<label for="...">`, `aria-label`, `aria-labelledby`, proper landmark/button elements) so the control remains visible and operable.
- **Verify usability:** After patching, re-run the interactive flow (`fill`, `click`, submit) to confirm the affected element can still be interacted with and the flow completes. If the flow breaks, revert the patch.

## 2. Prefer Native HTML Over "ARIA-Washing"
- Use native HTML elements (`<button>`, `<a>`, `<label>`, `<nav>`, `<main>`) before reaching for `role="..."` attributes.
- If a non-semantic element must be given an interactive `role`, ensure full keyboard parity (`tabindex="0"` and `Enter`/`Space` key handlers).
- **DO NOT** insert generic or placeholder accessible names (e.g., `alt="image"`, `alt="icon"`, `aria-label="button"`, `aria-label="click here"`). Derive meaningful text from surrounding context, or escalate to the user if intent is unclear.

## 3. Preserve Existing Selectors, IDs, and Event Bindings
- Keep existing `data-testid`, `data-cy`, `class`, `name`, `id`, and event handlers intact so CSS, JavaScript, and existing E2E tests do not break.
- When wiring a `<label for="...">` to an input that lacks an `id`, add a unique `id` rather than renaming an existing one.

## 4. Respect Design Tokens for Contrast Fixes
- Check for existing CSS variables, Tailwind classes, or theme tokens before changing colors.
- **DO NOT** hardcode arbitrary hex values (`#000000`, `#ffffff`) that violate the project's design system. If no compliant token exists, skip the edit and flag it for design review.

## 5. Never Use Positive `tabindex`
- **DO NOT** add `tabindex` values greater than `0` (e.g., `tabindex="1"`). Only use `tabindex="0"` or `tabindex="-1"` when programmatic focus management is genuinely required.

## 6. Verify Zero Net-New Regressions
- Re-run the `wick-ag-lens` audit after each patch and inspect the diff report.
- Confirm both that the target issue no longer appears in the new run's violations **and** that no net-new violations were introduced (e.g., duplicate `id`s, nested interactive elements, or broken heading hierarchy).

## 7. Limit Blast Radius & Retry Loops
- Keep edits minimal and scoped to the failing component.
- Before modifying a shared base component (e.g., a global `Button` or `Input` used across many pages), warn the user and confirm the scope.
- Cap self-healing attempts at **2–3 retries per finding**. If a violation persists or introduces regressions, stop, revert the failed attempt, and report the blocker.

## 8. Escalate Instead of Guessing ("Do Not Auto-Fix")
Do not auto-patch issues that require product, copy, or UX judgment. Instead, leave a concise summary in your final response for:
- Complex data visualizations, charts, or editorial imagery needing descriptive `alt` text.
- Ambiguous link or button copy ("Learn more", "Click here") where context is missing.
- Major layout, reading-order, or visual design refactors.