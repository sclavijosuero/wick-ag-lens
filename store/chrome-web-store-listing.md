# Chrome Web Store: submission pack for version 3.1.0

> **To be submitted with 3.1.0.** The extension changed since 3.0.0: two new audits (Blank Alt Text and Suspicious Empty Alt, 57 in total) and updated info text for four audits. The store version becomes 3.1.0, the same as the npm package and `extension/manifest.json`.

Everything to paste into the Developer Dashboard (<https://chrome.google.com/webstore/devconsole>) for the **existing** item (it is an update, not a new item). Nothing here is submitted automatically.

Upload: `dist/wick-ag-lens-extension-3.1.0.zip` (made by `npm run pack:extension`).

## What changes in this update
The manifest keeps the same permissions as the live 2.5.0 (`storage` and access to all sites, content script on all pages and frames), so the store review should be straightforward. The extension itself changed in a small way, checked by comparing the code with the 2.5.0 tag: every audit now shows how reliable its detection is (in the info panel, the on-page toast and copied reports), the extension now uses the DOM helpers shared with the new command-line tool, and the panel header says v3.0.0. Version 3.0.0 is also the monorepo release that adds the command-line tool, the MCP server and the AI agent skill, which are not part of the extension. **Check before uploading:** the zip version (3.0.0) must be higher than the version currently live. The store rejects an equal or lower number.

## Store listing

**Name** (from the manifest, 37 characters): `WICK-AG-Lens: Accessibility Inspector`
*(The live store page URL uses the slug `accessibility-inspector`. Changing the name does not change the URL.)*

**Summary** (from the manifest `description`, 57 characters, limit 132): `Visual accessibility inspector for Web Developers and QA.`

*Optional, stronger summary (limit 132; if used, change `description` in `extension/manifest.json` to match, because the store takes the summary from the manifest):*
`Inspect WCAG accessibility issues in DevTools: 57 audits, focus order, disability simulation and PDF checks.` (107 characters)

**Category:** Accessibility *(matches the live 2.5.0 listing; no change)*

**Language:** English

**Detailed description** (paste as plain text; the store does not render Markdown):

```
WICK-AG-Lens is a visual accessibility inspector built into Chrome DevTools. It highlights accessibility problems directly on the live page, so developers and QA testers can see what is wrong, where, why it matters and how to fix it.

WHAT YOU GET
• WCAG filtering: show only the WCAG 2.0, 2.1 or 2.2 criteria and the A, AA or AAA levels you care about, across all 57 audits.
• Visual overlays: every finding is labeled on the page with its severity. Click a badge to see the CSS selector, an HTML snippet, what the audit highlights, why it matters and how to fix it, with a link to the official W3C criterion.
• Focus order mapping: traces the keyboard focus path with numbered markers and connecting lines, and flags elements hidden from assistive technology.
• Element lists and locator: list every element an audit found, see its computed accessible name, and jump to it on the page.
• Disability simulation: experience the page with color blindness (achromatopsia, protanopia, deuteranopia, tritanopia) and impaired vision (double vision, loss of contrast, yellowing, cataracts, central or peripheral field loss). Each simulation is labeled "Strict" or "Approximate" so you know how accurate it is.
• PDF mode: open a PDF in a tab and check its structure for accessibility: tags, document title, language and text-extraction permission.
• One-click reports: copy a selector, a snippet or a full report to your clipboard.
• Live updates: the highlights follow single-page-app changes as the page changes.

THE 57 AUDITS
Tab 1, "Violations & Warnings" (29 audits, the actionable failures):
• Structure & Document: missing document title, page encoding, auto-playing media, heading hierarchy errors.
• Images & Media: inaccessible SVGs, missing alt text, uncaptioned video, redundant alt text, blank alt text, suspicious empty alt.
• Links & Navigation: empty links, suspicious link targets, generic link text, new-window links without a warning.
• Forms & Controls: unlabeled form inputs, empty buttons, placeholder used as label, invalid autocomplete.
• Keyboard Navigation: unfocusable clickable elements, tabindex violations, accesskey attributes, disabled focus outlines.
• ARIA Names and States: prohibited author names, label-in-name mismatch, duplicate IDs, broken ARIA references, focusable content inside aria-hidden, invalid ARIA states.
• Visual & Contrast: text color contrast.

Tab 2, "Informative & Structure" (28 audits, page structure shown for review):
• Structure & Document: heading order, landmark regions, tables and grids, lists, language definitions.
• Images, Media & Links: image alternatives, captioned video, iframe titles, links that warn about opening a new window.
• Forms & Controls: fieldsets and captions, touch target sizes, read-only fields.
• Keyboard Navigation: tabindex comparison, focus order.
• ARIA Roles, Names and Relationships: roles and attributes, aria-roledescription, accessible name resolution, form field descriptions, aria-details, aria-controls, aria-owns, list set and position.
• ARIA States: live regions, required fields, aria-expanded, aria-pressed, aria-value properties, aria-haspopup.

HONEST ABOUT ITS LIMITS
Automated checks find only part of the accessibility problems. Each audit states how reliable its detection is (rule-based, pattern-based or best-effort), and some findings need a person to confirm them. Use WICK-AG-Lens alongside manual testing with a keyboard and a screen reader.

PRIVATE BY DESIGN
Everything runs inside your browser. The extension collects no data, sends nothing to any server and has no analytics. It saves only your own settings on your device.

ALSO AVAILABLE AS AN NPM PACKAGE
WICK-AG-Lens is also published as the free npm package "wick-ag-lens", with the same 57 accessibility audits. It includes a command-line tool for CI pipelines and an MCP server for AI coding assistants. You do not need it to use this extension; the extension works on its own.
• npm: https://www.npmjs.com/package/wick-ag-lens
• Source code, documentation and issue tracker: https://github.com/sclavijosuero/wick-ag-lens
```

**Homepage URL:** `https://github.com/sclavijosuero/wick-ag-lens`
**Support URL:** `https://sclavijosuero.github.io/wick-ag-lens/` *(matches the live 2.5.0 listing)*
**Privacy policy URL:** `https://gist.github.com/sclavijosuero/f86ccdc7b9cf4866ca2e195a1a1f3e67` *(matches the live 2.5.0 listing; make sure the gist's text still matches the data disclosures and the 3.0.0 behavior)*

## Graphics (all exist in `extension/assets/images/`)
| Slot | Required size | File |
| :-- | :-- | :-- |
| Store icon | 128×128 | `extension/assets/icons/icon128.png` (already in the zip) |
| Small promo tile | 440×280 | `wick-ag-lens-promotile.png` |
| Marquee promo tile (optional) | 1400×560 | `marquee-promo-tile.png` |
| Screenshots (1 to 5 allowed) | 1280×800 | see below |

**Screenshots: six exist, the store accepts five.** Suggested order, with why:
1. `web-store-screenshot-1.png`: Inspect mode with focus-order lines, labels and the audit list. The best overview.
2. `web-store-screenshot-2.png`: the info panel with selector, snippet, why it matters and the WCAG link.
3. `web-store-screenshot-3.png`: the element list with computed accessible names and the locator button.
4. `web-store-screenshot-4.png`: Simulate mode (impaired vision).
5. `web-store-screenshot-6.png`: PDF mode.

Left out: `web-store-screenshot-5.png` (the built-in documentation panel; the least distinctive).

**Known problem:** screenshots 1 to 5 show "WICK-AG-Lens v2.4.0" in the panel header and screenshot 6 shows "v2.5.0". The store does not check this, but visitors may notice. Retake them on 3.0.0 if you want the listing to be fully current; this is optional.

## Privacy practices tab

**Single purpose** (required):
`Help developers and testers find and fix web accessibility problems by analyzing the page open in Chrome DevTools and showing the results on the page and in a DevTools panel.`

**Permission justifications** (the dashboard asks for one per permission):

| Permission | Justification to paste |
| :-- | :-- |
| `storage` | `Saves the user's own settings on their device (selected mode, which audits are on, filters, simulation sliders and the PDF auto-scan switch) so they are still there the next time DevTools is opened. No page content or personal data is stored.` |
| Host permission `<all_urls>` | `The extension must run on whichever site the user chooses to inspect, because accessibility problems can be on any site. It reads the page's elements, styles and attributes to run the audits and draw the on-page highlights, and, in PDF mode, downloads the PDF open in the tab so it can be analyzed locally. All of this happens in the browser. Nothing is sent to any server.` |
| Content script on all URLs (`content_scripts` matching `<all_urls>`, all frames) | `The content script runs the audits inside the inspected page and its frames, and draws the highlights. It is needed on every page because the user can open the tool on any page. It waits for requests from the extension's own DevTools panel, and runs the audits and draws the highlights when the panel asks.` |

**Remote code:** answer **No**. The extension loads no remote scripts (all scripts are bundled; none is fetched, and there is no `eval`).

**Data usage disclosures** (the checkboxes):
- Tick **Web history** and **User activity**, and leave every other data type unchecked. This matches the live 2.5.0 listing, which declares exactly these two. Keep them as they are so the declaration does not change between versions.
- Tick all three certifications: no sale or transfer of user data to third parties outside the approved use cases, no use of data unrelated to the single purpose, no use of data for creditworthiness or lending.
- The extension reads the page and its elements locally and never sends anything out of the browser. If the review team asks why data is declared, say it is read and analyzed locally only, and point them to the privacy policy.

> **Note on the content-script sentence.** It is based on reading `extension/content/content.js`: on load the script registers a message listener and sends a "ready" message to the extension's own panel, and the audits and highlights are driven by messages from the panel. I did not trace every code path, for example the page-change observer. If you want certainty before you submit, test it: with DevTools closed, confirm that no highlights or overlay elements appear on a page.

## "What's new" text (for the dashboard's update notes and the GitHub release)
```
Version 3.1.0: two new alt-text audits
• New audit "Blank Alt Text" (Serious): flags images whose alt holds only spaces. Only alt="" marks an image as decorative.
• New audit "Suspicious Empty Alt" (Moderate, best-effort): flags alt="" images that look like content, such as the only content of a link or button, an image with a title, or a large image. Each result needs a person to confirm.
• The info text of "Display Image Alternatives", "Empty Links", "Empty Buttons" and "Missing Alt Text" now explains blank and empty alt values. "Display Image Alternatives" shows a spaces-only alt as blank, not as decorative.
• 57 audits in total.
```
*(Checked against the code, not only the changelog: comparing the extension files with the v2.5.0 tag shows the detection-level display and the shared DOM helpers as the clear changes. I did not review the 5 removed lines of the audit config, and the shared selector helper may also change the selectors the extension shows. The README changelog's iframe-numbering item concerns the command line, because the changelog says the CLI now numbers iframes "like the extension". Skim the changelog before you paste this text.)*

## Submission steps (you do these; nothing was done for you)
1. `npm run pack:extension`, then `npm run release:check`.
2. Dashboard → the item → **Package** → upload the zip.
3. **Store listing**: paste the text above, set the graphics.
4. **Privacy practices**: paste the single purpose and the permission justifications, set remote code to No, tick the certifications, add the privacy policy URL.
5. **Submit for review**. Reviews of an update with unchanged permissions are usually quick, but wide host permission can trigger a longer review.
6. Choose **publish automatically after approval**, or **defer publishing** if you want npm to go out first (see [RELEASING.md](../RELEASING.md)).
