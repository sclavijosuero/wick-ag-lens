# WICK-AG-Lens: Accessibility Inspector & Automation Suite

WICK-AG-Lens is an open-source, multi-environment web accessibility inspection suite built for Web Developers, QA Engineers, and AI Agents. Powered by a single shared heuristic rules engine, it operates across:

1. **Chrome DevTools Extension ([`extension/README.md`](./extension/README.md)):** Generates real-time visual overlays, focus-order SVG paths, X-Ray clipped element previews, disability simulations, and PDF gatekeeper audits directly inside Chrome DevTools.
2. **Headless CLI, MCP Server & `agent-browser` Integration ([`cli/README.md`](./cli/README.md)):** Runs deterministic Playwright accessibility audits in CI/CD pipelines and equips AI agents (Claude Code, Claude Desktop, Cursor, Windsurf, Copilot) with real-time DOM delta-diffing, multi-step authentication, `agent-browser` session handoffs, and a token-efficient Agent Skill.

Designed for modern web applications, WICK-AG-Lens features a real-time sync engine that automatically re-audits the DOM when new elements are injected or revealed, seamlessly handling Single Page Application (SPA) routing and client-side state transitions.

&nbsp;
![WICK-AG-Lens: Accessibility Inspector overview features](extension/assets/images/overview.png)

[![npm version](https://img.shields.io/npm/v/wick-ag-lens.svg)](https://www.npmjs.com/package/wick-ag-lens)
&nbsp;

---

## Documentation Suite

| Guide | Target Audience | Covers |
| :--- | :--- | :--- |
| **[Root `README.md`](./README.md)** *(This File)* | All Users & Contributors | Suite overview, monorepo architecture, SPA rendering internals, the 57-rule Audit Library & Search Predicates, system compatibility, the Playwright test suite, and changelog. |
| **[Chrome Extension Guide](./extension/README.md)** | Web Developers & Manual QA | Chrome Web Store installation, DevTools UI controls, Disability Simulation Mode, PDF Gatekeeper Mode, X-Ray vision, and extension-specific bounds. |
| **[CLI, MCP & AI Guide](./cli/README.md)** | Automation QA, DevOps & AI Agents | Headless CLI flags & examples, 5 auth strategies, MCP Server tools, `agent-browser` integration, bundled `SKILL.md`, JSON delta-diff schema, and an offline HTML report viewer. |
| **[Audit prompts](./cli/docs/audit-prompts.md)** | Anyone auditing with an AI agent | Step by step and ready-to-paste prompts for the read-only audit skill: one page, journeys, logins, scope, route and model |
| **[Self-healing prompts](./cli/docs/self-healing-prompts.md)** | Developers fixing with an AI agent | Step by step and ready-to-paste prompts for the opt-in self-healing skill: flows, logins, scoping, headless and CI |

---

## Quick Start with an AI Agent

**Audit a site (read-only):**
1. In your project: `npm install -D wick-ag-lens` and `npx playwright install chromium`. Optional but recommended for journeys and logins: `npm install -D agent-browser`, so the agent can scout pages it does not know.
2. Install the audit skill: `npx wick-ag-lens install-skill`.
3. Ask your agent: *"Audit the accessibility of <URL>. Audit the page after each step of this journey: <steps>. Scope: WCAG 2.0 and 2.1, levels A and AA. Use the wick-ag-lens skill."*
4. You get a health summary, what each step changed, and a remediation table (selector, HTML and fix for every finding). Nothing in your project is edited.

**Fix what it found (opt-in, edits your source files):**
1. Install the healing skill: `npx wick-ag-lens install-skill --self-heal`. Start your app and work on a clean git branch.
2. Type `/wick-ag-lens-self-heal`, then the URL, the WCAG scope and the flow, one step per line.
3. Read its final report (before and after counts, what is left and why, files changed, text added and its source), then review `git diff`.

Logins, more prompts and headless runs: [audit prompts](./cli/docs/audit-prompts.md) and [self-healing prompts](./cli/docs/self-healing-prompts.md). To try both on a deliberately broken shop, see the [Tidewell Goods sample](./samples/broken-shop/README.md).

---

## Table of Contents
1. [Features Overview](#features-overview)
2. [Monorepo Architecture & Building](#monorepo-architecture--building)
3. [SPA Rendering & State Handling](#spa-rendering--state-handling)
4. [Audit Library & Ruleset](#audit-library--ruleset)
5. [Search Predicates and Logic Definitions](#search-predicates-and-logic-definitions)
6. [Shared Limitations & Technical Bounds](#shared-limitations--technical-bounds)
7. [Compatibility](#compatibility)
8. [Automated Test Suite (Playwright)](#automated-test-suite-playwright)
9. [Development & Testing Sites](#development--testing-sites)
10. [License](#license)
11. [Contributing](#contributing)
12. [Changelog](#changelog)

---

## Features Overview

* **Unified 57-Rule Heuristic Engine:** Evaluates actionable violations and structural accessibility patterns across WCAG 2.0, 2.1, and 2.2 at conformance levels A, AA, and AAA—guaranteeing identical results between visual browser debugging and headless CI/AI scans.
* **Visual Chrome DevTools Extension:** Highlights issues on-page with interactive code-preview toasts, cross-iframe focus order tracing, X-Ray hatched overlays for clipped elements, Disability Simulation filters, and a binary PDF Gatekeeper scanner. *(See [`extension/README.md`](./extension/README.md))*
* **Headless CLI, AI MCP Server & `agent-browser` Support:** Automates multi-step SPA journeys in CI/CD via Playwright, exposes stateful delta-diff tools (`audit_baseline`, `interact_and_diff`, `get_audit_trail`, `list_audits`) over MCP, prints short summaries that keep every selector (`--output`, `summary`, and the MCP replies, which are short text by default), pairs with `agent-browser` for low-token scouting and encrypted credential vault handoffs, and includes two bundled agent skills: a read-only audit skill and an opt-in self-healing skill. *(See [`cli/README.md`](./cli/README.md))*
* **Real-Time SPA & DOM Sync:** Detects client-side history routing and dynamic DOM mutations (modals, drawers, lazy-loaded components) to re-evaluate the accessibility tree without manual refreshes.
* **WCAG Criteria Filtering:** Dynamically restricts executed audits and badge outputs by specific WCAG versions (`2.0`, `2.1`, `2.2`) and conformance levels (`A`, `AA`, `AAA`).
* **Shadow DOM & Cross-Iframe Traversal:** Pierces open Web Components and recursively traverses same-origin and nested iframes to aggregate unified accessibility findings.

---

## Monorepo Architecture & Building

> **Note for End-Users:** This section describes the internal repository structure of `wick-ag-lens` for contributors and maintainers. If you are using the Chrome extension, CLI, MCP server, or `agent-browser` to audit your own applications, you do **not** need to run these build steps—skip directly to [Visual Extension Installation](./extension/README.md) or [Headless CLI Automation](./cli/README.md).

To maintain a single source of truth across all execution environments—and keep the Chrome Web Store extension clean of heavy Node dependencies like Playwright—this repository uses a lightweight monorepo architecture. The browser extension, Headless CLI, MCP Server, and `agent-browser` workflows all run against the exact same underlying heuristic ruleset:

* `/core`: The central heuristic rules and DOM traversal engine (`a11y-config.js` and `shared-utils.js`).
* `/extension`: The visual Chrome DevTools extension artifact.
* `/cli`: The Node.js Playwright runner, Headless CLI (`index.js`), and MCP Server (`mcp-server.js`) used for automated pipelines and `agent-browser` handoffs.
* `/skills`: Portable AI agent skills: `skills/wick-ag-lens/` (read-only accessibility audits) and `skills/wick-ag-lens-self-heal/` (opt-in fixing, run only with `/wick-ag-lens-self-heal`).
* `/samples`: Sample pages, a sample login server and a login script, shipped in the npm package so you can try journeys and logins without your own app (see [`cli/docs/sample-journeys.md`](./cli/docs/sample-journeys.md)).
* `/tests`: The Playwright test suite (dev only, never published). See [Automated Test Suite](#automated-test-suite-playwright).

### 1. The Monorepo Build Process (Contributors Only)
Whenever changes are made to the heuristic rules in the root `/core` folder or the agent instructions in `/skills`, the repository must be built to propagate those updates into the target packages.

Run the build script from the repository root:
```bash
node build.js
```
This script copies `/core` into both `/extension/core` (for the Chrome extension) and `/cli/core` (for the headless package), copies `/samples` into `/cli/samples`, and copies `/skills` into `/cli/skills` so the skill is bundled inside the published npm package.

### 2. Version Control (Gitignore)
To prevent Git from tracking duplicate build artifacts and bloating repository history, the generated folders are explicitly ignored. The root `.gitignore` excludes:
```text
/cli/node_modules/
/cli/core/
/cli/skills/
/cli/samples/
/extension/core/
/reports/
*-state.json
```
*Note: Only the root `/core`, `/skills` and `/samples` folders are committed to GitHub (the copies inside `/cli` and `/extension` are build output).*

### 3. Publishing & Distribution
**Publishing the Extension:**
Once built, the `/extension` folder is completely standalone. It can be loaded locally via `chrome://extensions/` (Developer Mode) or zipped directly for the Chrome Web Store.

**Publishing the CLI, MCP Server & Bundled Skill (npm):**
The Headless CLI, MCP Server, and bundled `skills/` directory are distributed together as a single npm package (and `cli/package.json` includes a `prepublishOnly` hook that automatically runs `node ../build.js`). To publish a new release:
1. Run `node build.js` in the repository root so `/cli` contains the latest `/core` engine and `/skills` directory.
2. Navigate into the CLI directory: `cd cli`
3. *(Optional)* Preview the exact files that will be bundled into the npm tarball: `npm pack --dry-run`
4. Publish to the registry: `npm publish`

End-users and AI agents can then run the CLI (`npx wick-ag-lens`), launch the MCP server (`npx -y --package=wick-ag-lens wick-mcp`), or install the bundled skills with `npx wick-ag-lens install-skill` (`--self-heal` or `--all` for the healing skill).

---

## SPA Rendering & State Handling

Automated and visual accessibility testing in modern Single Page Applications (SPAs) introduces a classic race condition: the gap between when an action occurs and when the DOM has *actually* finished hydrating. WICK-AG-Lens uses a coordinated architecture across both its visual extension and headless runner to ensure no elements are missed during rapid state changes.

### Who Decides When the Page is Rendered? (The Hybrid Approach)
* **Action Readiness (Playwright / User):** In headless CLI and MCP workflows, Playwright waits for the target element to exist, become visible, stop animating, and receive pointer events before executing an action. In the browser, the human visually assesses readiness.
* **Audit Readiness (WICK-AG-Lens):** Once an interaction completes, control passes to the WICK engine to decide when the DOM is ready to be *scanned*. In the extension, an internal double-debounce on a MutationObserver waits for client-side routers and dynamic mutations to settle. In the CLI and MCP server, a *settle detector* does it: the page must have no DOM changes and no requests in flight for 1.25 s (with a cap, so a page that never stops changing is still audited). See [How the CLI Decides When the Page Is Ready to Audit](./cli/README.md#how-the-cli-decides-when-the-page-is-ready-to-audit).
* **The Failsafe (Headless Timing Controls):** Because some enterprise SPAs use detached loaders or custom animations that evade standard observer hooks, the CLI and MCP server expose explicit `waitMs` (`--wait-ms`) and `waitForSelector` (`--wait-for-selector`) parameters to halt baseline scanning until key components mount.

### How the Systems Handle Fast, Sequential Clicks

**The Visual Extension (Asynchronous Human Interaction)**
Humans click unpredictably. To prevent the extension from scanning half-rendered states or blocking the main thread during rapid clicks, it relies on a Dual-Debounce `MutationObserver`:
* If a user clicks a tab and immediately opens a dropdown, the DOM mutates repeatedly.
* Every mutation resets an internal `750ms` countdown timer.
* The WICK audit engine fires only once the DOM remains completely quiet for that full `750ms` window, capturing the final settled layout.

**The Headless CLI & MCP Server (Synchronous Step Execution)**
Automation scripts click faster than humans, which would normally break SPAs. The CLI and MCP server prevent race conditions by enforcing strict, blocking sequential execution:
* When multiple `--step` flags (or sequential `interact_and_diff` calls) are executed, they never run concurrently.
* Step 1 executes its action, halts until the settle detector reports the page quiet, and computes the accessibility delta-diff.
* Step 2 is blocked from locating or interacting with its target until Step 1's delta-diff is recorded in the timeline.

---

## Audit Library & Ruleset

The following details the complete list of 57 heuristic evaluations performed by the shared `/core` inspector engine, their classification, standard outputs, and corresponding W3C WCAG guidelines. The **ID** column is the audit id you pass to `--audits` (CLI) or `requestedAudits` (MCP); `npx wick-ag-lens audits` prints the same list, and the [Audit Reference](./cli/README.md#audit-reference-every-audit-id) adds a one-line description of each.

---

### Detection Levels

Every audit declares how reliable its detection is. The level is shown in the **Detection** column of the tables below, in the Chrome extension (the info panel, the on-page toast and the copied reports) and in the JSON report (`audit_dictionary[auditId].info.detection` and `detection_note`). Treat findings from audits that are not **Rule-based** as candidates to confirm, not as proven failures.

| Level | Meaning | Audits |
| :--- | :--- | :--- |
| **Rule-based** | The audit applies a defined rule to the page's elements and attributes, and a reported element matches that rule. A clean result does not by itself mean the page meets WCAG. | 43 |
| **Pattern-based** | A clear rule, but it relies on a fixed pattern (a word list, an attribute or a text comparison), so it can miss variations. | 7 |
| **Best-effort** | An approximation: results can include false positives or misses. Confirm by hand before acting. | 7 |

The audits that are not Rule-based, and what limits them:

| Audit | Level | Known limit |
| :--- | :--- | :--- |
| **Heading Hierarchy Errors** (`v-heading-errors`) | Best-effort | Skipped levels are exact. 'Fake headings' are guessed from class names containing 'heading' or 'title' plus short text, so some results may be false positives. |
| **Redundant Alt Text** (`v-redundant-alt`) | Best-effort | Matches the English words image, img, photo, picture and graphic anywhere in the alt text. Legitimate descriptions that use those words can be reported, and other languages are missed. |
| **Suspicious Empty Alt** (`v-suspicious-empty-alt`) | Best-effort | Cannot know whether an image is decorative. It reports an exactly empty alt only when the image is the only content of a link or button, has a title attribute, or is large (at least 150 by 150 px). A large decorative banner is reported although it is correct, and a small meaningful image with an empty alt is not found. |
| **Generic Link Text** (`v-generic-link`) | Best-effort | Matches a fixed list of English phrases (click here, read more, learn more, more, link, here). Other languages and other vague wording are not found, and a longer link text containing one of these words can match. |
| **Unfocusable Clickables** (`v-unfocusable`) | Best-effort | Only finds div, span and section elements with an onclick attribute. Click handlers attached in JavaScript (addEventListener, frameworks) cannot be seen, so an empty result does not prove there are none. |
| **Disabled Focus Outlines** (`v-disabled-focus`) | Best-effort | Reads the page's CSS rules, so it cannot see cascade overrides or a focus style applied another way. Treat results as candidates to check by hand. |
| **Text Color Contrast** (`v-text-contrast`) | Best-effort | Colors are computed, but text over images or gradients cannot be decided and is flagged for manual review. Overlapping elements are not modelled. |
| **Suspicious Link Targets** (`v-suspicious-links`) | Pattern-based | Only detects links whose href is '#' or starts with 'javascript:'. Fake buttons built in other ways are not found. |
| **Unwarned New Window Links** (`v-unwarned-window`) | Pattern-based | Looks for the English phrase 'new window' or 'new tab' in the link text or aria-label. A warning written another way, or in another language, is not recognised. |
| **Placeholder as Label** (`v-placeholder-label`) | Pattern-based | Checks for a label[for] and ARIA names only. Other valid ways of naming a field are not considered. |
| **Label in Name Mismatch** (`v-label-in-name`) | Pattern-based | Compares text after removing case, punctuation and extra spaces, as a substring match. An unusual label can be judged differently from how a user hears it. |
| **Warned New Window Links** (`i-warned-window`) | Pattern-based | Looks for the English phrase 'new window' or 'new tab' in the link text or aria-label. A warning written another way, or in another language, is not recognised. |
| **Display Focus Order** (`i-focus-order`) | Pattern-based | Simulated from tabindex, DOM order and frame structure. It does not press Tab, so scripted focus changes are not reflected. |
| **Accessible Name Resolution** (`i-accessible-name`) | Pattern-based | Simulates the browser's name fallback order (aria-labelledby, aria-label, labels and text, title). It approximates the browser's accessible name algorithm. |

All other audits are **Rule-based**.

---


### Tab 1: Violations & Warnings

#### Structure & Document

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Document Title** | `v-doc-title` | Critical | `"Missing Document Title"` | [2.4.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html) | [View](#v-doc-title) | Rule-based |
| **Page Encoding** | `v-page-encoding` | Moderate | `Encoding: {val}` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#v-page-encoding) | Rule-based |
| **Auto-playing Media** | `v-autoplay-media` | Serious | `"Autoplay Media"` | [1.4.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/audio-control.html) | [View](#v-autoplay-media) | Rule-based |
| **Heading Hierarchy Errors** | `v-heading-errors` | Moderate | `"{TAG} (Skipped)"` or `"Fake Heading"` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#v-heading-errors) | Best-effort |

* **Document Title:** Checks if the document is missing a `<title>` tag or if it is empty. **Screen readers announce the page title first.**
* **Page Encoding:** Checks if the document character set is defined (UTF-8). **Ensures text is parsed and pronounced correctly.**
* **Auto-playing Media:** Flags audio or video elements set to `autoplay`. **Unexpected audio conflicts with screen reader announcements.**
* **Heading Hierarchy Errors:** Flags skipped levels (e.g., `H1` to `H3`) or fake non-semantic headings. **Note: Starting a page directly with an `H2` is not flagged as a skipped level.** Skipping levels confuses screen reader navigation.

#### Images & Media

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Inaccessible SVGs** | `v-svg-accessible` | Critical | `"Inaccessible SVG"` | [1.1.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html) | [View](#v-svg-accessible) | Rule-based |
| **Missing Alt Text** | `v-missing-alt` | Critical | `"Missing alt"` or `"Tracking Pixel"` | [1.1.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html) | [View](#v-missing-alt) | Rule-based |
| **Uncaptioned Video** | `v-uncaptioned-video` | Critical | `"<video> (No Captions)"` | [1.2.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded.html) | [View](#v-uncaptioned-video) | Rule-based |
| **Redundant Alt Text** | `v-redundant-alt` | Minor | `Redundant alt: "{text}"` | [1.1.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html) | [View](#v-redundant-alt) | Best-effort |
| **Blank Alt Text** | `v-blank-alt` | Serious | `"Blank alt (spaces only)"` | [1.1.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html) | [View](#v-blank-alt) | Rule-based |
| **Suspicious Empty Alt** | `v-suspicious-empty-alt` | Moderate | `"Empty alt, check: {reason}"` | [1.1.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html) | [View](#v-suspicious-empty-alt) | Best-effort |

* **Inaccessible SVGs:** Flags inline `<svg>` elements exposed to screen readers lacking an accessible name. **Screen readers will read out raw SVG code nodes.**
* **Missing Alt Text:** Flags `<img>` elements completely lacking an `alt` attribute. Explicitly segregates 1x1 tracking pixels. **Screen readers will read the raw image filename or URL** if the attribute is missing.
* **Uncaptioned Video:** Flags `<video>` elements missing nested `<track>` elements. **Deaf or hard of hearing users require captions** for video content.
* **Redundant Alt Text:** Flags `alt` attributes containing words like *'image of'* or *'photo of'*. **Screen readers automatically announce images**, making these prefixes redundant.
* **Blank Alt Text:** Flags `<img>` elements whose `alt` holds only spaces (for example `alt=" "`). **Only `alt=""` tells assistive technology to skip an image**; a blank value is announced differently by different screen readers, and is a common way to silence a missing-alt report.
* **Suspicious Empty Alt (Best-effort):** Flags `alt=""` images that look like content: the only content of a link or button, an image with a `title` attribute, or a large image (at least 150 by 150 px). **An empty alt hides the image from assistive technology**, so a meaningful image or an unnamed link is lost. It cannot know the intent, so each result needs a person to confirm the image is decorative.

#### Links & Navigation

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Empty Links** | `v-empty-links` | Critical | `"Empty Link"` | [2.4.4 (A)](https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html) | [View](#v-empty-links) | Rule-based |
| **Suspicious Link Targets** | `v-suspicious-links` | Critical / Serious | `"Fake Button (JS)"` or `"Fake Button (#)"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#v-suspicious-links) | Pattern-based |
| **Generic Link Text** | `v-generic-link` | Moderate | `Generic link: "{text}"` | [2.4.4 (A)](https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html) | [View](#v-generic-link) | Best-effort |
| **Unwarned New Window Links** | `v-unwarned-window` | Moderate | `'target="_blank" (No Warning)'` | [3.2.5 (AAA)](https://www.w3.org/WAI/WCAG22/Understanding/change-on-request.html) | [View](#v-unwarned-window) | Pattern-based |

* **Empty Links:** Flags `<a>` tags lacking readable text or accessible names. **Screen readers will read the URL**, which is often confusing. A link whose only content is an `alt=""` image is not flagged here; see Suspicious Empty Alt. 
* **Suspicious Link Targets:** Flags anchor tags missing routing context acting as buttons (missing `role='button'`). **Using links to trigger JS actions confuses screen readers.** 
* **Generic Link Text:** Flags ambiguous link text like *'Click Here'* or *'Read More'* using exact word boundaries. **Users navigating via a Links List will lack context.** 
* **Unwarned New Window Links:** Flags `target='_blank'` links without text or ARIA warnings. **Unexpectedly opening new tabs disorients cognitive and screen reader users.** 

#### Forms & Controls

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Unlabeled Form Inputs** | `v-unlabeled-inputs` | Critical | `"Unlabeled Input"` | [3.3.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html) | [View](#v-unlabeled-inputs) | Rule-based |
| **Empty Buttons** | `v-empty-buttons` | Critical | `"Empty Button"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#v-empty-buttons) | Rule-based |
| **Placeholder as Label** | `v-placeholder-label` | Serious | `"Placeholder as Label"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#v-placeholder-label) | Pattern-based |
| **Invalid Autocomplete** | `v-autocomplete-invalid` | Moderate | `Invalid autocomplete="{val}"` | [1.3.5 (AA)](https://www.w3.org/WAI/WCAG22/Understanding/identify-input-purpose.html) | [View](#v-autocomplete-invalid) | Rule-based |

* **Unlabeled Form Inputs:** Flags form controls missing `<label>` wrappers, `aria-label`s, or `for` attributes. **Screen readers cannot announce what the input is for.** 
* **Empty Buttons:** Flags buttons without readable text or an `aria-label`. **Screen readers will only announce 'Button'**, providing no context. A button whose only content is an `alt=""` image is not flagged here; see Suspicious Empty Alt. 
* **Placeholder as Label:** Flags inputs relying solely on the `placeholder` attribute. **Placeholders disappear on typing** and often lack sufficient contrast.
* **Invalid Autocomplete:** Flags fields where `autocomplete` contains unrecognized HTML5 tokens. **Invalid tokens prevent browsers and password managers from functioning correctly.**

#### Keyboard Navigation

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Unfocusable Clickables** | `v-unfocusable` | Critical | `"Unfocusable Clickable"` | [2.1.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html) | [View](#v-unfocusable) | Best-effort |
| **Tabindex Violations** | `v-tabindex` | Serious | `tabindex="{val}"` | [2.4.3 (A)](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) | [View](#v-tabindex) | Rule-based |
| **Accesskey Attributes** | `v-accesskey` | Moderate | `accesskey="{val}"` | [2.1.4 (A)](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html) | [View](#v-accesskey) | Rule-based |
| **Disabled Focus Outlines (Heuristic)** | `v-disabled-focus` | Manual | `"Manual Check: Focus Ring"` | [2.4.7 (AA)](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) | [View](#v-disabled-focus) | Best-effort |

* **Unfocusable Clickables:** Flags generic elements with `onclick` handlers lacking a `tabindex` and a valid semantic `role`. **Keyboard users cannot tab to or activate these elements.** 
* **Tabindex Violations:** Flags elements dynamically forcing focus order via `tabindex > 0`. **Overrides natural DOM focus order**, creating unpredictable navigation paths. 
* **Accesskey Attributes:** Flags explicit `accesskey` definitions. **Often conflicts with native browser or screen reader shortcuts.** 
* **Disabled Focus Outlines (Heuristic):** Parses page CSS via heuristic evaluation to find focusable elements where `outline: none` or `0` is applied on the `:focus` state. **Because this is a static CSS check, it cannot account for complex CSS cascade overrides and marks findings for manual review.**

#### ARIA Names (Errors)

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Prohibited Author Names** | `v-prohibited-names` | Serious | `Prohibited name on role="{role}"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#v-prohibited-names) | Rule-based |
| **Label in Name Mismatch** | `v-label-in-name` | Serious | `"Mismatch: "{txt}" != "{aria}""` | [2.5.3 (A)](https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html) | [View](#v-label-in-name) | Pattern-based |
| **Duplicate ID Attributes** | `v-duplicate-id` | Critical | `Duplicate ID: "{id}" ({v} vis, {h} hid)` or `[Hidden]` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#v-duplicate-id) | Rule-based |
| **Broken ARIA References** | `v-broken-aria-ref` | Critical | `Broken Ref: {attr}="{id}"` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#v-broken-aria-ref) | Rule-based |

* **Prohibited Author Names:** Flags structural roles (like `presentation`) containing `aria-label` or `aria-labelledby`. **Adding a name to a transparent structural role breaks its semantics.**
* **Label in Name Mismatch:** Flags interactive elements where the visible text is completely overridden by an `aria-label` that does not include the visible text. **Voice dictation users rely on visible text commands.**
* **Duplicate ID Attributes:** Flags multiple elements sharing the identical `id` attribute. **Screen readers and label mappings will only find the first ID.**
* **Broken ARIA References:** Flags ARIA relationship attributes pointing to non-existent DOM IDs. **A broken reference means the relationship is completely lost.**

#### ARIA States (Errors)

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Focusable in Aria-Hidden** | `v-aria-hidden-focus` | Critical | `"aria-hidden (Focusable)"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#v-aria-hidden-focus) | Rule-based |
| **Invalid ARIA State** | `v-aria-invalid` | Serious | `'aria-invalid="true"'` | [3.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html) | [View](#v-aria-invalid) | Rule-based |

* **Focusable in Aria-Hidden:** Flags active controls trapped in `aria-hidden='true'` trees. **Keyboard users can reach them, but screen readers cannot.**
* **Invalid ARIA State:** Flags form controls explicitly marked `aria-invalid='true'`. **Identifies application-enforced validation errors.** 

#### Visual & Contrast

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Text Color Contrast** | `v-text-contrast` | Critical | `AA Fail`, `AAA Fail`, `Manual Check` | [1.4.3 (AA)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [1.4.6 (AAA)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html) | [View](#v-text-contrast) | Best-effort |

* **Text Color Contrast:** Traverses the DOM to calculate the effective contrast ratio between text and its background. Dynamically evaluates `font-size` and `font-weight` against WCAG large-text thresholds. Elements over images/gradients are flagged for manual review. 

---

### Tab 2: Informative & Structure

#### Structure & Document

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Valid Heading Order** | `i-valid-headings` | Informative | `<{tag}>` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#i-valid-headings) | Rule-based |
| **Landmark Regions** | `i-landmarks` | Informative | `<{role or tag}>` | [2.4.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/bypass-blocks.html) | [View](#i-landmarks) | Rule-based |
| **Table & Grid Structure** | `i-tables` | Informative | `<{tag}>` or `role="{role}"` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#i-tables) | Rule-based |
| **Lists and List Items** | `i-lists` | Informative | `<{tag}>` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#i-lists) | Rule-based |
| **Language Definitions** | `i-language` | Informative | `"Missing Root Lang"`, `Root lang="{val}"`, or `lang="{val}"` | [3.1.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html) | [View](#i-language) | Rule-based |

* **Valid Heading Order:** Standard `H1-H6` structural outline. **Verifies the logical outline of the page.** 
* **Landmark Regions:** HTML5 and ARIA structural landmark containers. **Allows screen reader users to jump quickly between page sections.** 
* **Table & Grid Structure:** Native `<table>` and ARIA data grids. **Visually maps data structures and verifies custom UI grids implement semantic headers.** 
* **Lists and List Items:** Unordered (`<ul>`), ordered (`<ol>`), and definition lists (`<dl>`). **Ensures related items are programmatically grouped.** 
* **Language Definitions:** Phonetic shifts and root `lang` declarations. **Screen readers rely on the language tag to load the correct accent and pronunciation rules.** 

#### Images & Media

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Display Image Alternatives** | `i-image-alts` | Informative | `alt="{val}"`, `alt=""`, `"alt=\"\" blank (spaces only)"`, `"Missing alt"`, or `"[Pixel] ..."` | [1.1.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html) | [View](#i-image-alts) | Rule-based |
| **Captioned Video** | `i-captioned-video` | Informative | `"<video> (Captioned)"` | [1.2.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded.html) | [View](#i-captioned-video) | Rule-based |
| **Iframe Context & Titles** | `i-iframes` | Informative | `title="{title}"`, `"Hidden Iframe"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-iframes) | Rule-based |

* **Display Image Alternatives:** Extracts and visually prints the `alt` text directly over all `<img>` elements, explicitly segregating 1x1 tracking pixels. **Allows rapid visual auditing of alternative text descriptions.** An alt with only spaces is marked as blank, not as decorative.
* **Captioned Video:** Videos containing `<track>` elements. **Confirms proper multimedia accessibility setup.** 
* **Iframe Context & Titles:** Analyzes third-party embed context and `title` attributes. **Screen readers announce the title to inform the user** what the sub-document contains. 

#### Links & Navigation

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Warned New Window Links** | `i-warned-window` | Informative | `'target="_blank" (Warned)'` | [3.2.5 (AAA)](https://www.w3.org/WAI/WCAG22/Understanding/change-on-request.html) | [View](#i-warned-window) | Pattern-based |

* **Warned New Window Links:** `target='_blank'` links with proper warning. **Confirms proper communication of context shifts to assistive technologies.** 

#### Forms & Controls

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Fieldsets & Captions** | `i-fieldsets` | Informative | `<{tag}>` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#i-fieldsets) | Rule-based |
| **Touch Target Sizes** | `i-touch-targets` | Informative | `{width}x{height}px` | [2.5.8 (AA)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) | [View](#i-touch-targets) | Rule-based |
| **Read-Only Fields** | `i-readonly-fields` | Informative | `"readonly"` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#i-readonly-fields) | Rule-based |

* **Fieldsets & Captions:** Visual grouping containers (`<fieldset>`). **Crucial for grouping related radio buttons or complex form sections.** 
* **Touch Target Sizes:** Calculates interactive pixel bounds (`width` / `height`). **Undersized targets prevent users with fine motor impairments from activating controls accurately.** 
* **Read-Only Fields:** Inputs marked as `readonly` or `aria-readonly`. **Read-only fields must remain focusable** (unlike disabled fields) so screen readers can access their content.

#### Keyboard Navigation

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Tabindex (Comparison)** | `i-tabindex-all` | Informative | `tabindex="{val}"` | [2.4.3 (A)](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) | [View](#i-tabindex-all) | Rule-based |
| **Display Focus Order** | `i-focus-order` | Informative | `#{num}: <{tag}>` | [2.4.3 (A)](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) | [View](#i-focus-order) | Pattern-based |

* **Tabindex (Comparison):** Visual comparison of all `tabindex` usages. **Provides a sweeping visual map of the programmatic focus strategy.** 
* **Display Focus Order:** Sequential trace of naturally focusable elements. Utilizes hierarchical decimal prefixing (e.g., `[Iframe] #4.1`) for isolated DOM boundaries, connected by dynamic SVG paths and numerical pills. **Simulates the exact path of the `TAB` key route.** 

#### ARIA Roles (Identity)

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ARIA Roles & Attributes** | `i-aria-roles` | Informative | `role="{val}"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-roles) | Rule-based |
| **Aria-Roledescription** | `i-aria-roledescription` | Informative | `roledescription="{val}"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-roledescription) | Rule-based |

* **ARIA Roles & Attributes:** Maps explicit `role` definitions. **Allows rapid structural auditing of custom widget semantics.**
* **Aria-Roledescription:** Custom semantic overrides via `aria-roledescription`. **Overrides the native role announcement** (e.g., turning 'button' into 'slide').

#### ARIA Names & Relationships

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Accessible Name Resolution** | `i-accessible-name` | Informative | `"[id] {name}"`, `"[aria] {name}"`, `"[text] {name}"`, or `"Missing Name"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-accessible-name) | Pattern-based |
| **Form Field Descriptions** | `i-field-desc` | Informative | `"aria-describedby"` or `"title"` | [3.3.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html) | [View](#i-field-desc) | Rule-based |
| **Aria-Details** | `i-aria-details` | Informative | `"aria-details"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-details) | Rule-based |
| **Aria-Controls** | `i-aria-controls` | Informative | `"aria-controls"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-controls) | Rule-based |
| **Aria-Owns** | `i-aria-owns` | Informative | `"aria-owns"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-owns) | Rule-based |
| **List Set & Position** | `i-aria-setsize` | Informative | `"Item X of Y"` | [1.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html) | [View](#i-aria-setsize) | Rule-based |

* **Accessible Name Resolution:** Computes the final accessible name by simulating the browser's fallback calculation sequence: `aria-labelledby`, then `aria-label`, then native associated labels/text, and finally `title`. **Reveals exactly what a screen reader will announce.** 
* **Form Field Descriptions:** Supplemental instructional text (`aria-describedby`). **Ensures extended hints or error messages are programmatically tied to inputs.** 
* **Aria-Details:** Highlights elements utilizing `aria-details`. **Links complex, rich explanations to an element** (allows structured HTML in the description).
* **Aria-Controls:** Remote DOM visibility targets (`aria-controls`). **Links trigger mechanisms to their targets.** 
* **Aria-Owns:** Remote programmatic ownership (`aria-owns`). **Reconstructs accessibility tree hierarchy for disjointed widgets.** 
* **List Set & Position:** Virtual list mapping (`aria-setsize`, `aria-posinset`). **Tells screen readers the total size of a list and the element's position**, even if all items aren't in the DOM.

#### ARIA States (Conditions)

| Audit | ID | Classification | Badge Output | WCAG Criteria | Logic | Detection |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **ARIA Live Regions** | `i-aria-live` | Informative | `aria-live="{val}"` | [4.1.3 (AA)](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) | [View](#i-aria-live) | Rule-based |
| **Required Fields** | `i-required-fields` | Informative | `"required"` or `'aria-required="true"'` | [3.3.1 (A)](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html) | [View](#i-required-fields) | Rule-based |
| **Aria-Expanded State** | `i-aria-expanded` | Informative | `aria-expanded="{val}"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-expanded) | Rule-based |
| **Aria-Pressed State** | `i-aria-pressed` | Informative | `aria-pressed="{val}"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-pressed) | Rule-based |
| **Aria-Value Properties** | `i-aria-value` | Informative | `value="{val}"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-value) | Rule-based |
| **Aria-Haspopup** | `i-aria-haspopup` | Informative | `haspopup="{val}"` | [4.1.2 (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) | [View](#i-aria-haspopup) | Rule-based |

* **ARIA Live Regions:** Maps dynamic `aria-live` injection containers. **Ensures dynamic content updates are announced to screen readers.** 
* **Required Fields:** Mandatory input enforcement (`required` / `aria-required`). **Ensures required status is programmatically available.** 
* **Aria-Expanded State:** Expandable/collapsible widget states (`aria-expanded`). **Visualizes the current programmatic state of accordions and menus.** 
* **Aria-Pressed State:** Toggle button states (`aria-pressed`). **Visualizes the programmatic state of toggle buttons** (e.g., Mute/Unmute, Play/Pause).
* **Aria-Value Properties:** Slider & progress bar states (`valuenow`, `valuetext`). **Ensures visual slider values match their programmatic data.**
* **Aria-Haspopup:** Elements triggering overlays (`aria-haspopup`). **Prepares users for a context shift** by announcing an interactive overlay.

---

## Search Predicates and Logic Definitions

Elements hidden via CSS parameters like `display: none` or `visibility: hidden`, or by using the HTML `inert` attribute, are excluded by the global DOM processing logic before the specific audits run.

**DOM Traversal:** WICK-AG-Lens utilizes a custom deep `querySelectorAll` function (`querySelectorAllDeep`) combined with bottom-up ancestor mapping. This allows the scanner to pierce standard (open) Shadow DOM boundaries and fully traverse the internal DOM of same-origin iframes, guaranteeing accurate visibility tracking across complex widget architectures.

**Self-Auditing Guard:** Injected extension UI elements (overlay boxes and information toast panels) are explicitly excluded from audits to prevent false positives.

### Tab 1: Violations & Warnings

* <a id="v-doc-title"></a>**Document Title:** Uses the CSS selector `html`. The logic checks if `document.title` is missing or entirely empty strings.
* <a id="v-page-encoding"></a>**Page Encoding:** Uses the CSS selector `html`. The logic evaluates `document.characterSet` to ensure it is defined and set to UTF-8.
* <a id="v-autoplay-media"></a>**Auto-playing Media:** Uses the CSS selector `audio[autoplay], video[autoplay]`. Elements matching the selector are flagged.
* <a id="v-heading-errors"></a>**Heading Hierarchy Errors:** Uses the CSS selector `h1, h2, h3, h4, h5, h6, [role='heading'], [class*='heading'], [class*='title']`. The logic tracks the integer level of headings, intentionally ignoring missing H1s at the start of the document. It flags an element if the current heading level skips sequentially past the previous tracked level. It also flags generic elements without a role attribute if the text length is under 80 characters, utilizing a heuristic wrapper safeguard to actively ignore generic containers that correctly wrap (or are wrapped by) valid native headings to prevent false positives. Outputs are separated into distinct "Skipped Level" and "Fake Heading" legends.
* <a id="v-svg-accessible"></a>**Inaccessible SVGs:** Uses the CSS selector `svg:not([aria-hidden='true']):not([aria-hidden='1'])`. The logic ignores SVGs explicitly hidden from screen readers. For exposed SVGs, it checks if it lacks an `aria-label`, lacks a nested `<title>`, and is not nested within an interactive parent (like a `<button>`) that already provides an accessible name.
* <a id="v-missing-alt"></a>**Missing Alt Text:** Uses the CSS selector `img:not([alt])`. Evaluates `getBoundingClientRect()` to distinctly categorize sub-2px tracking pixels apart from standard image violations to reduce UI noise.
* <a id="v-uncaptioned-video"></a>**Uncaptioned Video:** Uses the CSS selector `video`. The logic queries descendants for `track[kind="captions"], track[kind="subtitles"]`. If the result length is 0, the video is flagged.
* <a id="v-redundant-alt"></a>**Redundant Alt Text:** Uses the CSS selector `img[alt]`. The logic reads the alt attribute and uses the regular expression `/\b(image|img|photo|picture|graphic)\b/i` to identify redundant terms before flagging.
* <a id="v-blank-alt"></a>**Blank Alt Text:** Uses the CSS selector `img[alt]`. The logic reads the alt attribute and flags the image when the value is not exactly empty but is empty after trimming whitespace (for example `alt=" "`). An exactly empty `alt=""` is never flagged by this audit.
* <a id="v-suspicious-empty-alt"></a>**Suspicious Empty Alt (Best-effort):** Uses the CSS selector `img[alt='']`. The logic skips images with `role="presentation"` or `role="none"`, images inside `aria-hidden="true"`, and 1x1 tracking pixels (2 px or less in both directions). It flags an image when one of these is true: it is inside an `a[href]`, `button`, `[role='button']` or `[role='link']` that has no text, no `aria-label`, `aria-labelledby` or `title`, and no other image with a non-empty alt; it has a non-empty `title` attribute; or its rendered size is at least 150 by 150 px. The result is a prompt to review, not proof: a large decorative banner is flagged, and a small meaningful image is missed.
* <a id="v-empty-links"></a>**Empty Links:** Uses the CSS selector `a[href]`. The logic evaluates the text content, ARIA labels, and child image alt text. If all sources of accessible names are empty, it triggers a violation. A child `img` with any `alt` attribute counts as a name, even `alt=""`; a link whose only content is such an image is reported by Suspicious Empty Alt.
* <a id="v-suspicious-links"></a>**Suspicious Link Targets:** Uses the CSS selector `a[href='#'], a[href^='javascript:']`. The logic ignores elements that possess `role="button"`. It categorizes the remaining matches based on whether the `href` prefix is javascript or a hash.
* <a id="v-generic-link"></a>**Generic Link Text:** Uses the CSS selector `a[href]`. The logic trims the text content and applies an exact word boundary regular expression `/\b(click here|read more|learn more|more|link|here)\b/i` to flag matching elements.
* <a id="v-unwarned-window"></a>**Unwarned New Window Links:** Uses the CSS selector `a[target='_blank']`. The logic concatenates the text content and `aria-label` to test against the regular expression `/new (window|tab)/`. If no match is found, it flags a violation.
* <a id="v-unlabeled-inputs"></a>**Unlabeled Form Inputs:** Uses the CSS selector `input:not([type='hidden']):not([type='submit']):not([type='button']), select, textarea`. The logic searches the document for a `<label>` with a `for` attribute matching the input ID. It also checks the element for `aria-label` or `aria-labelledby` attributes, or if it is nested directly inside a `label` element. If all checks fail, it is flagged.
* <a id="v-empty-buttons"></a>**Empty Buttons:** Uses the CSS selector `button, [role='button']`. The logic checks the text content of the element, the presence of `aria-label` or `aria-labelledby`, and the presence of child `img[alt]` elements. If the trimmed text is empty and alternative names are missing, it flags a violation. A child `img` with any `alt` attribute counts as a name, even `alt=""`; a button whose only content is such an image is reported by Suspicious Empty Alt.
* <a id="v-placeholder-label"></a>**Placeholder as Label:** Uses the CSS selector `input[placeholder], textarea[placeholder]`. The logic checks if the element lacks a `label[for]` referencing its ID and lacks `aria-label` or `aria-labelledby` attributes.
* <a id="v-autocomplete-invalid"></a>**Invalid Autocomplete:** Uses the CSS selector `input[autocomplete], select[autocomplete], textarea[autocomplete]`. The logic splits the token values and validates them against the official W3C HTML5 autocomplete token registry.
* <a id="v-unfocusable"></a>**Unfocusable Clickables:** Uses the CSS selector `div[onclick], span[onclick], section[onclick]`. The Javascript logic evaluates each element to ensure it lacks a `role` attribute or lacks a `tabindex` attribute before flagging a violation.
* <a id="v-tabindex"></a>**Tabindex Violations:** Uses the CSS selector `[tabindex]`. The logic parses the attribute value as a base 10 integer and triggers a violation if the value is strictly greater than 0.
* <a id="v-accesskey"></a>**Accesskey Attributes:** Uses the CSS selector `[accesskey]`. All elements matching this selector are flagged.
* <a id="v-disabled-focus"></a>**Disabled Focus Outlines (Heuristic):** Uses the base CSS selector `a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])`. The Javascript logic iterates through `document.styleSheets` and checks each `CSSRule.STYLE_RULE` to see if the selector includes `:focus` or `:focus-visible`. It reads the `outline`, `outlineWidth`, `boxShadow`, and `border` properties. If outline rules contain `none` or `0px` and no fallback border or shadow is provided in the same rule, the selector is recorded. Any interactive element matching that recorded selector is flagged for manual review, as the script cannot natively account for subsequent CSS cascade overrides.
* <a id="v-prohibited-names"></a>**Prohibited Author Names:** Uses the CSS selector `[role='presentation'], [role='none'], [role='generic']`. The logic triggers a violation if the matched element has an `aria-label` or `aria-labelledby` attribute.
* <a id="v-label-in-name"></a>**Label in Name Mismatch:** Uses the CSS selector `button[aria-label], a[href][aria-label], [role='button'][aria-label], [role='link'][aria-label]`. The logic normalizes whitespace, strips punctuation, and lowercases both the visible `innerText` and the computed `aria-label`. If the visible text is not found as a substring within the `aria-label`, it throws a violation.
* <a id="v-duplicate-id"></a>**Duplicate ID Attributes:** Uses the CSS selector `[id]`. The logic tracks processed IDs to prevent redundant processing. When a duplicate is found, it uses `document.querySelectorAll` with `CSS.escape()` to fetch all colliding nodes. It evaluates `offsetWidth/offsetHeight` to categorize each node as visible or hidden, explicitly registering hidden duplicates with a lighter-colored legend so they appear distinctly in the Details Modal without rendering layout-breaking zero-pixel boxes on the screen.
* <a id="v-broken-aria-ref"></a>**Broken ARIA References:** Targets elements using `[aria-labelledby], [aria-describedby], [aria-controls], [aria-owns], [aria-errormessage], [aria-details], [aria-activedescendant]`. The logic splits the attribute values by whitespace into individual ID strings and checks if `document.getElementById()` returns null. Flags the element if any referenced ID is missing from the DOM.
* <a id="v-aria-hidden-focus"></a>**Focusable in Aria-Hidden:** Uses the CSS selector `a[href], area[href], button, input:not([type='hidden']), select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable='false']), [tabindex]`. The logic skips disabled or `aria-disabled='true'` controls, controls removed from the tab order with a negative `tabindex` (e.g. `-1`), and controls that are `inert` or not rendered (`display: none`, `visibility: hidden`), since none of them can receive keyboard focus. For the remaining controls, it uses a bottom-up DOM traversal to check if the element or any ancestor possesses `aria-hidden='true'`. Pierces Shadow DOMs and iframes to ensure accurate detection of ghost focus traps.
* <a id="v-aria-invalid"></a>**Invalid ARIA State:** Uses the CSS selector `[aria-invalid='true']`. Elements matching the selector are flagged.
* <a id="v-text-contrast"></a>**Text Color Contrast:** Uses the CSS selector targeting standard text elements like `h1`, `p`, `span`, `button`. The logic verifies child text nodes exist. It uses `window.getComputedStyle` to retrieve colors, dynamically factoring in `font-size` and `font-weight` against WCAG large-text thresholds. It calculates the WCAG relative luminance formula and dynamically evaluates failures against the user's active UI filters (AA vs AAA) so strict AAA failures are correctly caught even when AA filters are unchecked. Elements over background images or CSS gradients are automatically flagged for manual review.

### Tab 2: Informative & Structure

* <a id="i-valid-headings"></a>**Valid Heading Order:** Uses the CSS selector `h1, h2, h3, h4, h5, h6`. Elements matching the selector are highlighted.
* <a id="i-landmarks"></a>**Landmark Regions:** Uses the CSS selector `main, nav, header, footer, aside, [role='main'], [role='navigation'], [role='banner'], [role='contentinfo']`. The logic retrieves the role attribute or the HTML tag name for the badge output.
* <a id="i-tables"></a>**Table & Grid Structure:** Uses the CSS selector `table, caption, th, [role='table'], [role='grid'], [role='treegrid'], [role='columnheader'], [role='rowheader']`. The logic applies a dashed style to header roles and tags, and applies a solid style for grid and table containers.
* <a id="i-lists"></a>**Lists and List Items:** Uses the CSS selector `ul, ol, li, dl, dt, dd`. Elements matching the selector are highlighted.
* <a id="i-language"></a>**Language Definitions:** Uses the CSS selector `html, [lang], [xml\\:lang]`. The logic checks if the element is the root html tag. It flags the element if the root tag is missing a language attribute. It categorizes root language declarations separately from inline phonetic shifts.
* <a id="i-image-alts"></a>**Display Image Alternatives:** Uses the CSS selector `img`. The logic calculates bounding box dimensions to isolate tracking pixels, and assigns distinct legends based on whether the `alt` attribute is completely missing, exactly empty (decorative), blank (only spaces, shown in red), or populated.
* <a id="i-captioned-video"></a>**Captioned Video:** Uses the CSS selector `video`. The logic checks for child `track[kind="captions"]` or `track[kind="subtitles"]` elements to highlight the video.
* <a id="i-iframes"></a>**Iframe Context & Titles:** Uses the CSS selector `iframe`. The logic checks if the iframe has `aria-hidden` set to true or `tabindex` set to -1. It flags missing titles if the `title` attribute is missing or empty, otherwise, it outputs the title text.
* <a id="i-warned-window"></a>**Warned New Window Links:** Uses the CSS selector `a[target='_blank']`. The logic combines the text content and `aria-label` to test against the regular expression `/new (window|tab)/`. Matches are highlighted.
* <a id="i-fieldsets"></a>**Fieldsets & Captions:** Uses the CSS selector `fieldset, legend`. Elements matching the selector are highlighted.
* <a id="i-touch-targets"></a>**Touch Target Sizes:** Uses a CSS selector targeting interactive elements and roles like `button`, `link`, `checkbox`, `slider`. The logic uses `getBoundingClientRect()` to compute width and height. It finds the minimum of the two dimensions and categorizes the element based on strict WCAG thresholds: `< 24px` (WCAG 2.2 AA Fail), `24-43px` (WCAG 2.1 AAA Fail), and `44px+` (WCAG 2.1 AAA Pass).
* <a id="i-readonly-fields"></a>**Read-Only Fields:** Uses the CSS selector `[readonly], [aria-readonly='true']`. Highlights controls marked as read-only.
* <a id="i-tabindex-all"></a>**Tabindex (Comparison):** Uses the CSS selector `[tabindex]`. The logic parses the attribute as an integer and assigns different visual legends based on whether the value is equal to 0, less than 0, or greater than 0.
* <a id="i-focus-order"></a>**Display Focus Order:** Uses the CSS selector `a[href], area[href], button, input:not([type='hidden']), select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable='false']), [tabindex]:not([tabindex='-1'])`, skipping disabled controls and anything with a negative `tabindex`. Traces and numbers the natural sequential path of focusable elements using hierarchical decimal prefixing for cross-frame focus tracking. It dynamically flags elements that receive keyboard focus but are hidden from Assistive Technologies via `aria-hidden='true'` on the element or an ancestor.
* <a id="i-aria-roles"></a>**ARIA Roles & Attributes:** Uses the CSS selector `[role]`. The logic retrieves the value of the role attribute for display.
* <a id="i-aria-roledescription"></a>**Aria-Roledescription:** Uses the CSS selector `[aria-roledescription]`. Retrieves the value of the attribute for display.
* <a id="i-accessible-name"></a>**Accessible Name Resolution:** Uses a CSS selector targeting interactive widgets. The logic simulates the browser's native fallback sequence, sequentially checking `aria-labelledby`, `aria-label`, native associated labels/inner text, and finally the `title` attribute to print exactly what the screen reader will announce.
* <a id="i-field-desc"></a>**Form Field Descriptions:** Uses the CSS selector `[aria-describedby], [title]`. The logic outputs the presence of these specific attributes to the badge.
* <a id="i-aria-details"></a>**Aria-Details:** Uses the CSS selector `[aria-details]`. Elements matching the selector are highlighted.
* <a id="i-aria-controls"></a>**Aria-Controls:** Uses the CSS selector `[aria-controls]`. Elements matching the selector are highlighted.
* <a id="i-aria-owns"></a>**Aria-Owns:** Uses the CSS selector `[aria-owns]`. Elements matching the selector are highlighted.
* <a id="i-aria-setsize"></a>**List Set & Position:** Uses the CSS selector `[aria-setsize], [aria-posinset]`. The logic retrieves the position and set size values for the badge output.
* <a id="i-aria-live"></a>**ARIA Live Regions:** Uses the CSS selector `[aria-live]`. The logic retrieves the value of the aria-live attribute for display.
* <a id="i-required-fields"></a>**Required Fields:** Uses the CSS selector `[required], [aria-required='true']`. The logic distinguishes between HTML required attributes and ARIA required attributes for the output.
* <a id="i-aria-expanded"></a>**Aria-Expanded State:** Uses the CSS selector `[aria-expanded]`. The logic categorizes the element based on whether the attribute equals true or false.
* <a id="i-aria-pressed"></a>**Aria-Pressed State:** Uses the CSS selector `[aria-pressed]`. The logic categorizes the toggle button state based on whether the attribute equals true, false, or mixed.
* <a id="i-aria-value"></a>**Aria-Value Properties:** Uses the CSS selector `[aria-valuenow], [aria-valuetext]`. Retrieves the active numerical or text value of the slider/progress bar.
* <a id="i-aria-haspopup"></a>**Aria-Haspopup:** Uses the CSS selector `[aria-haspopup]`. Retrieves the overlay type parameter for display.

---

## Shared Limitations & Technical Bounds

The following technical bounds apply to the core DOM inspection engine across both the visual extension and headless automation environments (see [`extension/README.md`](./extension/README.md#extension-limitations--technical-bounds) and [`cli/README.md`](./cli/README.md#cli--mcp-limitations--technical-bounds) for environment-specific constraints):

* **Visibility Filtering:** Elements hidden via `display: none`, `visibility: hidden`, `hidden`, or `inert` are strictly excluded from all analysis to match native accessibility tree behavior.
* **Z-Index Occlusion:** Visibility calculations rely on computed CSS properties. The engine does not calculate 3D geometric occlusion (e.g., an element technically "visible" in the DOM but visually covered by a high `z-index` modal).
* **Focus Order:** Mirrors standard browser `Tab` execution, prioritizing `tabindex > 0`, respecting native Radio Group bundling, and tracing hierarchical paths inside nested iframes.
* **Shadow DOMs:** Standard (open) Web Components are fully traversed and supported. Explicitly `closed` Shadow Roots remain inaccessible by browser design.
* **Iframes & Cross-Origin Policies:** Both the visual extension and headless Playwright scanner traverse active iframes to aggregate findings, though strict browser Same-Origin Policies restrict cross-origin frame DOM injection when blocked by frame sandboxing headers.

---

## Compatibility

### Visual Chrome Extension
* **Browser:** Google Chrome `100.0` or higher (and Chromium-based browsers supporting Manifest V3 DevTools panels).
* **Permissions:** Operates on user-permitted URLs using `storage` and host permissions (`<all_urls>`).

### Headless CLI, MCP Server & `agent-browser`
* **Runtime:** Node.js `18.0.0` or higher (ES Modules support and `fs.cpSync` build compatibility).
* **Browser Engine:** Playwright Chromium (`playwright >= 1.40.1`).
* **Operating Systems:** Windows, macOS, and Linux (including headless CI/CD containers).
* **AI Clients & Companions:** Compatible with any MCP-compliant client (Claude Desktop, Claude Code CLI/VS Code Extension, Cursor, Windsurf, Cline) and Vercel's [`agent-browser`](https://agent-browser.dev/) CLI.

---

## Automated Test Suite (Playwright)

The repository has its own automated tests, so the claims in this documentation are backed by something you can run. They use [Playwright Test](https://playwright.dev/docs/intro) to drive the **real CLI, the real MCP server, the real HTML report viewer and the real `agent-browser`** against local, deliberately flawed pages (served offline, so results are deterministic).

![Playwright UI running the WICK-AG-Lens test suite](tests/images/playwright-ui.png)
*The Playwright UI (`npm run test:ui`) running the suite: tests grouped by project, with a timeline, action log and an attached screenshot for each step.*

> **Dev only:** the tests live at the repository root, outside `cli/` and `extension/`, and a test checks that nothing from `tests/` is published. What *is* published to help you learn is the sample pages, the sample server and the side-by-side guides: [`cli/docs/sample-journeys.md`](./cli/docs/sample-journeys.md) and [`cli/docs/auth-examples.md`](./cli/docs/auth-examples.md).

```bash
npm run setup     # one-time: root deps + cli deps + Chromium
npm test          # builds, then runs every test
npm run test:ui   # interactive Playwright UI
```

What is tested, how the tests are grouped and tagged (`@journeys`, `@logins`, `@viewer`, `@cli`, `@mcp`, `@agent-browser`, ...), and how to run a subset: see [`tests/README.md`](./tests/README.md).

**Benchmarks (token cost, and the skill across models):** two small measurements with AI agents back the claims about the skill: [`agent-browser` vs Playwright MCP](./tests/benchmark/reports/guided-2026-11-25.md) and the [skill run on Haiku, Sonnet and Opus](./tests/benchmark/reports/skill-eval-2026-11-27.md). A summary is in [`cli/README.md`](./cli/README.md#what-we-measured).

---

## Development & Testing Sites

The following deliberately inaccessible and accessible demonstration websites were utilized extensively during the development and testing of WICK-AG-Lens to verify the accuracy of the heuristic audits:

* **[W3C Before and After Demonstration (BAD)](https://www.w3.org/WAI/demos/bad/)**
* **[ABI Testing Dojo Demo](https://abi-testing-dojo-demo.azurewebsites.net/)**
* **[AccessComputing: Accessible University (AU) Demo Site](https://projects.accesscomputing.uw.edu/au/)**
* **[Deque University Demo Sites](https://dequeuniversity.com/demo/)**
* **[Intopia Accessibility Testing Playground](https://intopia.github.io/exercise/testing.html)**
* **[Desjardins](https://www.desjardins.com/qc/fr.html)**
* **[https://www.sfgov.org/sites/default/files/Documents/accessible_sampledoc1.pdf](https://www.sfgov.org/sites/default/files/Documents/accessible_sampledoc1.pdf)**
* **[https://www.w3.org/WAI/WCAG21/working-examples/pdf-headers-footers/headers-footers-word.pdf](https://www.w3.org/WAI/WCAG21/working-examples/pdf-headers-footers/headers-footers-word.pdf)**
* **[https://www.w3.org/WAI/WCAG20/Techniques/working-examples/PDF4/decorative-image.pdf](https://www.w3.org/WAI/WCAG20/Techniques/working-examples/PDF4/decorative-image.pdf)**

---

## License
WICK-AG-Lens is available under the MIT License. Reference the [LICENSE.md](./LICENSE.md) file for standard permissions and limitations.

---

## Contributing

First off, thanks for taking the time to contribute!

To contribute, please follow the process described in **[CONTRIBUTING.md](CONTRIBUTING.md "CONTRIBUTING.md")**
Any PR needs to be done over the current *develop-next* branch.

And if you like the project but just don't have the time to contribute, that's fine. There are other easy ways to support the project and show your appreciation, which we would also be very happy about:
- Star the project
- Promote it on social media
- Refer this project in your project's readme
- Mention the project at local meetups and tell your friends/colleagues
- Buying me a coffee or contributing to a training session, so I can keep learning and sharing cool stuff with all of you.

<a href="https://www.buymeacoffee.com/sclavijosuero" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" style="height: 40px !important;width: 150px !important;" ></a>

Thank you for your support!

### Credits

Special thanks to the following individuals whose work, feedback, and testing resources contributed to WICK-AG-Lens:

* **[Abigail Armijo](https://www.linkedin.com/in/abigailarmijo/):** For valuable accessibility and usability feedback, and as the author of the [**ABI Testing Dojo Demo**](https://abi-testing-dojo-demo.azurewebsites.net/) website, which was extensively used during testing—especially for validating enterprise authentication workflows and SPA interactions.
* **[Rocio Alvarado](https://www.linkedin.com/in/rocioalvarado/):** For valuable accessibility and usability feedback throughout development.
* **[Russ Weakley](https://www.linkedin.com/in/russweakley/):** Whose article, [*Using the browser console for accessibility testing - Part 2*](https://www.maxdesign.com.au/articles/console2.html), inspired the original creation of the WICK-AG-Lens Chrome extension, and his website [**Intopia Accessibility Testing Playground**](https://intopia.github.io/exercise/testing.html) served as a key testing reference during the project's development.

---

## Changelog

### v4.0.0: Smaller Reports and Replies (breaking)
- **Reports are about half the size (report format 2).** Each page element used to be written out in full every time a finding or a focus-order list mentioned it. Now the report has one `element_table` and the findings point to it: `{ "el": "e12", "issue": "...", "type": "..." }`, with the element's `sel` and `html` written once. The element keys are shorter too (`selector` is `sel`, `htmlSnippet` is `html`, `issueText` is `issue`, `legend` is `type`). The 8-step Tidewell journey goes from 615 KB to 297 KB (52% smaller), and nothing is dropped. The report has `report_format: 2`, and the CLI's stdout, `--output` files, and MCP `full: true` replies all use it.
- **Old reports still open.** `summary` and the report viewer read the new layout and the 3.1.0 and 3.0.0 files. In your own code, `require("wick-ag-lens/report-format.cjs").expandReport(report)` gives the old layout back from either.
- **The MCP server replies with the short text view by default.** `audit_baseline` and `interact_and_diff` return the step's counts and every new finding with its selectors, and `get_audit_trail` returns the summary of the whole journey. Pass `full: true` for the raw JSON. Before, the raw JSON was the default (a 15-step journey measured about 826 KB of replies, roughly 200K to 275K tokens), and `get_audit_trail` with no arguments sent the whole journey again. On a live 5-step journey the replies went from 188 KB to 4.6 KB.
- **JSON replies are compact** (no indentation), which alone is about a quarter to a third smaller. The CLI's stdout JSON stays indented.
- **Choose audits with globs and exclusions.** `--audits` (CLI) and `requestedAudits` (MCP) no longer need every id listed: `'v-*'` runs only the violations, `'!i-focus-order'` runs everything except the focus order, `'v-*,i-focus-order'` adds one informative audit to all violations, and `'v-*-link*,!v-generic-link'` mixes both. Entries apply left to right, and a typo (an unknown id, or a pattern that matches nothing) is rejected before any browser starts. The same syntax works in `audits --id`, `list_audits`, `summary --audit` and `get_audit_trail` `auditId`. Plain id lists keep working unchanged. See [Choosing Which Audits Run](./cli/README.md#choosing-which-audits-run).
- **Smaller screenshots.** The default JPEG quality is now 50 (was 70; `-q` / `screenshotQuality` still set it). An image that is identical to the one of the step before (a `wait`, a key press that moves nothing) is stored once in a new `screenshot_table`, and each step points to it with `screenshot` instead of carrying `screenshot_base64`. Screenshots are taken with CSS animations disabled so unchanged pages give identical images. The viewer shows the shared image and a "Same screenshot as step N" note. On the 6-step `samples/steps-demo.html` journey in `cli/docs/sample-journeys.md` (open panel, three `wait::300`, one fill) the report keeps 3 images and is about half the size.
- **Faster journeys.** The CLI and MCP server no longer wait a fixed 2.5 s after every step (and 1.5 s before the baseline). A settle detector audits as soon as the DOM has been quiet for 1.25 s and the page's requests have finished, with a cap for pages that never stop changing. A step that changes nothing takes about 1.3–1.6 s instead of 2.5 s, and a 4-step journey on a page of 1,500–2,400 audited elements ran 24% faster.
- **Element boxes.** `--boxes` (CLI) and `includeBoxes` (MCP), with a screenshot, record where every element the audits return is on the screenshot, zero-size elements included. Off by default. In the viewer, the target button of a row highlights its element over the image, a small square marks zero-size or tiny elements, hovering a box shows a tooltip, clicking it opens an info panel for the element (selector, why it matters, how to fix, and a button to its row in the table), and "Show all boxes" draws them all. The findings are listed as a tree (group, category and audit, as in the extension, violations first and informative notes last and folded), with a Tree / List switch and a button on every row that goes back up to the screenshot. The Display Focus Order tab draws the numbered tab stops over the screenshot as soon as it opens, as the extension does, and a numbered stop takes you to its row; "Show focus path" adds the line that joins them. A resolved finding has a button that goes to the step where it was last on the page, with a small picture of where it was.
- **Viewer.** The Theme button shows its choice (Auto, Light, Dark) and cycles through them, dropped files that cannot be read now say why, and each step of the timeline shows how long its audits ran as a block with a bar, the slowest step marked in orange and the fastest in green. The timeline column can be resized (drag it, or use the arrow keys; double-click resets it). The search of the findings looks only at the group, category and audit names, not at selectors or HTML, and the focus order tab has a search of its own.
- **Short MCP errors.** A mistake in the arguments (an unknown id, no baseline yet) now returns just the message. Unexpected errors still include the stack.
- **Migration:** code that reads the JSON must use `expandReport` or the new keys, and code that parses MCP replies must pass `full: true`. `summaryOnly` is still accepted; `summaryOnly: false` means `full: true`. The audits, the extension's behaviour and the saved-file options (`--output`, `outputFile`) are unchanged. The extension's version number follows the package (4.0.0), but nothing in it changed, so the Chrome Web Store keeps its current version.

### v3.1.0: The Self-Healing Update
- **Opt-in self-healing skill (`wick-ag-lens-self-heal`):** audits a page or a user journey, patches the source files and re-audits to confirm. It runs only from its slash command, `/wick-ag-lens-self-heal`, and follows built-in guardrails: no "fixing" by hiding things, no invented content, a failing colour is only adjusted minimally and reported, and anything that needs a decision is escalated.
- **`install-skill` command:** `npx wick-ag-lens install-skill` installs the audit skill into `.claude/skills/`; add `--self-heal`, `--all` or `--global`.
- **Shorter audit skill:** `wick-ag-lens` is less than half its old size, says when not to use it, and never edits files.
- **Tidewell Goods sample shop:** a deliberately broken 8-page shop (`samples/broken-shop/`) where every one of the 57 audits finds something, with a disposable-copy command for trying the healer.
- **Clean output:** progress lines go to stderr, so stdout is pure JSON and the MCP server no longer writes log lines into its protocol channel.
- **A failed step keeps the report:** the steps before it are saved, with an `error` entry and exit code 1.
- **Short views that keep every selector:** `audit --output <file>` and the new `summary` command (`--audit <ids>` for snippets and fixes); in MCP, `summaryOnly` on `audit_baseline` / `interact_and_diff`, and `summary` / `auditId` on `get_audit_trail`.
- **Two new audits (57 in total, 29 in Violations & Warnings), so the extension changes too:**
  - **Blank Alt Text** (`v-blank-alt`, Serious, rule-based): an `alt` that holds only spaces. Only `alt=""` marks an image as decorative.
  - **Suspicious Empty Alt** (`v-suspicious-empty-alt`, Moderate, best-effort): `alt=""` on an image that looks like content (the only content of a link or button, an image with a `title`, or a large image). It cannot know the intent, so each result needs a person to confirm.
  - **Updated:** Display Image Alternatives now shows a spaces-only alt as blank (red), not as decorative. The info text of Empty Links, Empty Buttons and Missing Alt Text now says that an `alt=""` image counts as a name and where such images are reported.
  - The extension version is 3.1.0, the same as the npm package, so the Chrome Web Store update carries 3.1.0.

### v3.0.0: The Automation Update
- **Transformed into a Comprehensive Monorepo:** Restructured the project into a unified suite (`/core`, `/extension`, `/cli`, `/skills`), establishing a single source of truth for the heuristic rules engine and portable AI agent skills.
- **Launched Headless CLI for CI/CD:** Introduced a robust Node.js/Playwright CLI for automated accessibility testing, featuring interactive state-injection (`-i`, `-a`) to seamlessly bypass enterprise WAFs, Captchas, and intrusive cookie banners.
- **Introduced AI MCP Server & Bundled Agent Skill:** Empowered AI agents (like Claude) with native tools (`audit_baseline`, `interact_and_diff`, `get_audit_trail`) and a portable, npm-bundled `SKILL.md` (`skills/wick-ag-lens/SKILL.md`) enforcing token-efficient multi-tool routing across WICK-AG-Lens, `agent-browser`, and Playwright MCP.
- **Added `agent-browser` Integration & Session State Handoffs:** Enabled seamless interoperability with Vercel's `agent-browser` CLI via Playwright-compatible `storageState` exports (`agent-browser state save`, `agent-browser auth login`, and `--auto-connect` → `-a` / `authState`), supporting low-token AI scouting and raw DOM blind-spot resolution.
- **Headless Session Save & Reuse:** Any login method can now save its session without a human or a visible browser: the CLI writes the state when `-a <file>` is combined with a login, and the MCP `audit_baseline` tool accepts `saveAuthState`. Later runs reuse it with just `-a` / `authState`. Failed logins are never saved, and the file is created owner-only. Covered by the `@auth` Playwright tests.
- **Advanced Enterprise Authentication:** Engineered five authentication strategies including 2-field shorthand (`-u`/`-p`), multi-step authentication pipelines (`--auth-step`), custom script escapes (`--auth-script`), interactive capture (`-i`), and external session state handoffs (`-a` / `authState`).
- **Generic Multi-Step Interactions & SPA Support:** Added repeatable user-journey testing via the `--step` flag (`click`, `fill`, `select`, `press`, `hover`, `wait`) to capture step-by-step delta diffs of new or resolved violations, backed by explicit SPA hydration timing controls (`--wait-ms`, `--wait-for-selector`).
- **Engine-Level WCAG Filtering:** Added `--wcag-version` and `--wcag-level` parameters to filter heuristic rules at the core engine level prior to DOM execution.
- **Optimized JSON Timeline & Dictionary Schema:** Streamlined report payloads with deduplicated `global_summary` tracking, isolated `page_state_maps` (`focus_order`), structured `interaction` metadata objects, per-audit `totalElemsNew` / `totalElemsResolved` element counters, and a root-level `audit_dictionary`.
- **Integrated Visual State Capture:** Added raw Base64 JPEG screenshot generation (`-s`) synchronized perfectly with the audit timeline to provide multimodal AI agents and visual regression reports with exact layout context.
- **Detection Levels for Every Audit:** Each of the 57 audits now discloses how reliable its detection is (`Rule-based`, `Pattern-based` or `Best-effort`) and, when it is not rule-based, its known limit. Shown in the extension (info panel, on-page toast, copied reports), in the JSON `audit_dictionary` (`info.detection`, `info.detection_note`), in the HTML report viewer and in the README tables. The bundled skill tells agents to mark such findings "Needs confirmation" and to report all severities (`Critical` to `Manual`) with fixes taken from `audit_dictionary`.
- **Stable Selectors & Iframe Focus Order:** `:nth-of-type` is added to a selector only when a same-tag sibling exists, so an element keeps its selector when other elements are added next to it and is not re-reported as new at a later step. The CLI now numbers focus-order stops inside iframes like the extension (`[Iframe] #2.1`).
- **Samples, Guides & Test Suite:** The npm package ships sample pages (`samples/`) and guides (`docs/`, including login methods side by side), and a Playwright test suite (CLI, MCP, report viewer, `agent-browser`, package contents and docs) verifies the documented behavior.
- **Engine & Package Optimization:** Centralized DOM traversal (`querySelectorAllDeep`) to guarantee perfect mathematical parity between the visual browser extension and headless environments, while optimizing the Chrome Web Store and npm package payloads.

### v2.5.0: The Structural Expansion, DOM Integrity, & PDF Update
* **Introduced PDF Gatekeeper Auditing Engine (PDF Mode):** Analyzes raw PDF binary streams directly in the browser to evaluate structural WCAG and PDF/UA prerequisites (Tags, Title, Language, Extraction Permissions).
* **Added PDF Technical Details Modal:** Provides explicit evaluation findings, raw technical stream inspection outputs, scope guidance, and software-specific remediation instructions.
* Added 14 new high-value audits across both the Violations and Informative tabs.
* Introduced comprehensive ARIA state mapping including `aria-pressed`, `aria-valuenow`, `aria-haspopup`, `aria-roledescription`, and `aria-setsize`.
* Added highly requested `Inaccessible SVGs` check that smartly ignores properly nested or purely decorative vector images while flagging true failures.
* Re-introduced and completely rebuilt the `Duplicate ID Attributes` audit using modern `CSS.escape()` parsing to avoid crashes on dynamically generated framework IDs.
* Added the `Broken ARIA References` audit to strictly validate relationship graphs (`aria-labelledby`, `describedby`, `controls`, `owns`, etc.) against the physical DOM.
* Implemented new error boundary checks including `Document Title`, `Page Encoding`, and `Invalid Autocomplete` tokens.
* Fixed `Unchecked runtime.lastError` warnings triggered by back/forward cache (bfcache) tab navigation by wrapping DevTools messages in a safe evaluation helper.
* Reordered all DevTools tabs and audit groups to strictly follow a manual accessibility tester's cognitive flow (Identity > Properties > State).
* Scaled up "Toggle All" master switch UI sizes for better UX visibility.
* Fixed a UI rendering bug in the "Touch Target Sizes" audit where failures under 24px were hidden due to an incorrect WCAG version mapping in the filter UI.
* Fixed a filtering short-circuit bug in "Text Color Contrast" where AAA failures were inadvertently hidden if the AA filter was unchecked, and expanded the rule's mapping to strictly cover permutations across WCAG 2.0, 2.1, and 2.2.
* Split the "Heading Hierarchy Errors" audit into two distinct legend categories ("Skipped Level" and "Fake Heading") with independent colors.
* Enhanced the "Heading Hierarchy Errors" heuristic engine with wrapper safeguards to prevent false positives on generic structural `<div>` elements containing valid nested headings.
* Clarified "Heading Hierarchy Errors" documentation to note that starting a document directly with an `H2` is explicitly allowed and does not trigger a skipped level warning.

### v2.4.2: Adjusting some other permissions
* Adjusted chrome extension permissions (removed "scripting" permission).

### v2.4.1: Adjusting permissions
* Adjusted chrome extension permissions (removed unnecesary "activeTab").

### v2.4.0: The Simulation Update
* Introduced a dedicated "Simulate Mode" featuring an entire suite of Disability Simulation rendering tools.
* Added 4 Color Blindness profiles (plus an Off option) utilizing rigorous SVG `feColorMatrix` implementations (Achromatopsia, Protanopia, Deuteranopia via Viénot models, and Tritanopia).
* Added 5 interactive Impaired Vision conditions with live-updating intensity sliders (Diplopia, Loss of Contrast, Yellowing/Aging Lens, Cataracts, and strict geometric Field Loss).
* Upgraded the "Display Focus Order" audit in Inspect Mode to physically draw connecting SVG pathways and dynamic numerical tracking pills across the layout to completely visualize keyboard navigation routes.
* Resolved a critical ReferenceError in the MutationObserver that prevented SPA soft-updates (modals, dropdowns) from dynamically resyncing.
* Split and overhauled the DevTools footer to house isolated, mode-specific "Restrictions & Bounds" with independent viewport scrolling.
* Refined the DevTools UI with grouped headers, unified flex layouts, and precise "Strict Simulation" accuracy tags.

### v2.3.0: The Real-Time SPA Update
* Engineered a Dual-Debounce MutationObserver to automatically handle Single Page Application (SPA) navigations.
* Implemented "Soft Updates" for dynamic DOM mutations and visibility toggles, silently re-auditing newly injected or revealed elements (modals, dropdowns) without flickering the UI.
* Expanded MutationObserver attribute filters to seamlessly monitor and react to `class`, `style`, `hidden`, `inert`, `aria-hidden`, and `aria-expanded` state changes.
* Added "Hard Wipes" for URL changes to instantly clear stale overlays during client-side routing.
* Upgraded the on-page DevTools info toast to display a clean, truncated HTML code snippet alongside the CSS selector.
* Applied rich VS Code-style dark theme syntax highlighting to the HTML preview box and added dedicated "Copy to Clipboard" actions for both snippets.

### v2.2.0: The Architecture & UX Update
* Added *Accessible Name Resolution* audit to accurately simulate screen reader label fallbacks (`aria-labelledby` > `aria-label` > native text > `title`).
* Implemented cross-frame data aggregation, allowing the extension to perfectly merge nested iframe elements into the global reports and view lists.
* Overhauled Informative badges with a sleek "DevTools" aesthetic (slate background with thick colored accent borders).
* Introduced "X-Ray Vision" for off-screen/clipped elements (e.g., carousel slides), rendering them with a ghosted hatched pattern and a `[Hidden]` label.
* Added hierarchical decimal tracking (e.g., `[Iframe] #4.1`) to the Focus Order audit to perfectly trace keyboard paths inside isolated sub-documents.
* Replaced physical highlight borders with CSS `outline`, permanently eliminating layout reflow loops and infinite scroll-bar expansion bugs.
* Applied rich inline code formatting to all documentation and info panels.

### v2.1.0
* Introduced dynamic WCAG Version (2.0, 2.1, 2.2) and Conformance Level (A, AA, AAA) UI filtering.
* Re-engineered DOM traversal for visibility calculations to seamlessly cross Shadow DOMs and same-origin iframes.
* Enhanced the Focus Order trace and "Focusable in Aria-Hidden" audits to dynamically detect "ghost focus" traps using deep bottom-up traversal.
* Updated Text Color Contrast to dynamically evaluate font-size and weight against thresholds, and explicitly flag complex backgrounds.
* Updated Generic Link text regex to strictly enforce word boundaries.
* Added DevTools UI toast notification system.

### v2.0.0
* Major release. Replaced icons and incorporated WCAG 2.2 AAA compliant styling changes.
* Added new heuristic auditing capabilities (Disabled Focus Outlines).
* Removed standard duplicate ID auditing in favor of expanded keyboard navigation tools.
* Rebranded to WICK-AG-Lens.

### v1.0.0
* Initial release (Chrome extension previously called **a11y-inspector**).
* Introduced targeted visual overlays, precision element locator, one-click clipboard reporting, and WCAG reference modals.
* Included base suite of audits for headings, images, forms, keyboard/interactive elements, links, and ARIA DOM integrity.
* Full support for evaluating DOM elements across nested frames and same-origin iframes.