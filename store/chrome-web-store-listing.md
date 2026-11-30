# Chrome Web Store: submission pack for version 3.0.0

Everything to paste into the Developer Dashboard (<https://chrome.google.com/webstore/devconsole>) for the **existing** item (it is an update, not a new item). Nothing here is submitted automatically.

Upload: `dist/wick-ag-lens-extension-3.0.0.zip` (made by `npm run pack:extension`).

## What changes in this update
The extension itself behaves like 2.5.0: the manifest keeps the same permissions (`storage` and access to all sites). Version 3.0.0 is the monorepo release that adds the command-line tool, the MCP server and the AI agent skill; the audit engine is now shared between the extension and the command line. So this is a low-risk update for the store review. **Check before uploading:** the zip version (3.0.0) must be higher than the version currently live. The store rejects an equal or lower number.

## Store listing

**Name** (from the manifest, 37 characters): `WICK-AG-Lens: Accessibility Inspector`
*(The live store page URL uses the slug `accessibility-inspector`. Changing the name does not change the URL.)*

**Summary** (from the manifest `description`, 57 characters, limit 132): `Visual accessibility inspector for Web Developers and QA.`

*Optional, stronger summary (limit 132; if used, change `description` in `extension/manifest.json` to match, because the store takes the summary from the manifest):*
`Inspect WCAG accessibility issues in DevTools: 55 audits, focus order, disability simulation and PDF checks.` (107 characters)

**Category:** Developer Tools

**Language:** English

**Detailed description** (paste as plain text; the store does not render Markdown):

```
WICK-AG-Lens is a visual accessibility inspector built into Chrome DevTools. It highlights accessibility problems directly on the live page, so developers and QA testers can see what is wrong, where, why it matters and how to fix it.

WHAT YOU GET
• 55 audits in two tabs: "Violations & Warnings" (actionable failures) and "Informative & Structure" (page structure such as headings, landmarks and focus order).
• WCAG filtering: show only the WCAG 2.0, 2.1 or 2.2 criteria and the A, AA or AAA levels you care about.
• Visual overlays: every finding is labeled on the page with its severity. Click a badge to see the CSS selector, an HTML snippet, what the audit highlights, why it matters and how to fix it, with a link to the official W3C criterion.
• Focus order mapping: traces the keyboard focus path with numbered markers and connecting lines, and flags elements hidden from assistive technology.
• Element lists and locator: list every element an audit found, see its computed accessible name, and jump to it on the page.
• Disability simulation: experience the page with color blindness (achromatopsia, protanopia, deuteranopia, tritanopia) and impaired vision (double vision, loss of contrast, yellowing, cataracts, central or peripheral field loss). Each simulation is labeled "Strict" or "Approximate" so you know how accurate it is.
• PDF mode: open a PDF in a tab and check its structure for accessibility: tags, document title, language and text-extraction permission.
• One-click reports: copy a selector, a snippet or a full report to your clipboard.
• Live updates: the highlights follow single-page-app changes as the page changes.

HONEST ABOUT ITS LIMITS
Automated checks find only part of the accessibility problems. Each audit states how reliable its detection is (rule-based, pattern-based or best-effort), and some findings need a person to confirm them. Use WICK-AG-Lens alongside manual testing with a keyboard and a screen reader.

PRIVATE BY DESIGN
Everything runs inside your browser. The extension collects no data, sends nothing to any server and has no analytics. It saves only your own settings on your device.

ALSO FOR AUTOMATION
The same 55 audits are available as a free command-line tool and an MCP server for CI pipelines and AI coding assistants (npm package "wick-ag-lens"). Documentation, source code and issue tracker: https://github.com/sclavijosuero/wick-ag-lens
```

**Homepage URL:** `https://github.com/sclavijosuero/wick-ag-lens`
**Support URL:** `https://github.com/sclavijosuero/wick-ag-lens/issues`
**Privacy policy URL:** `https://github.com/sclavijosuero/wick-ag-lens/blob/main/PRIVACY.md` *(the file must be on the default branch and pushed before you submit)*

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
- Collects none of the listed data types. Leave all boxes **unchecked**.
- Tick all three certifications: no sale or transfer of user data to third parties, no use of data unrelated to the single purpose, no use of data for creditworthiness or lending.
- The store may ask you to consider "website content" as handled data, because the extension reads the page. It is read and analyzed locally and never leaves the browser, so it is not "collected" in the store's sense. If the review team asks, point them to `PRIVACY.md`.

> **Note on the content-script sentence.** It is based on reading `extension/content/content.js`: on load the script registers a message listener and sends a "ready" message to the extension's own panel, and the audits and highlights are driven by messages from the panel. I did not trace every code path, for example the page-change observer. If you want certainty before you submit, test it: with DevTools closed, confirm that no highlights or overlay elements appear on a page.

## "What's new" text (for the dashboard's update notes and the GitHub release)
```
Version 3.0.0: the Automation Update
• The audit engine is now shared with a new command-line tool and MCP server (npm package "wick-ag-lens"), so the extension and automated runs report the same findings.
• Each audit now tells you how reliable its detection is (rule-based, pattern-based or best-effort) and what its known limits are.
• More stable selectors, and numbered focus-order stops inside iframes.
```
*(Taken from the README changelog, v3.0.0. The extension-visible items are the three above; the rest of that entry concerns the command line.)*

## Submission steps (you do these; nothing was done for you)
1. `npm run pack:extension`, then `npm run release:check`.
2. Dashboard → the item → **Package** → upload the zip.
3. **Store listing**: paste the text above, set the graphics.
4. **Privacy practices**: paste the single purpose and the permission justifications, set remote code to No, tick the certifications, add the privacy policy URL.
5. **Submit for review**. Reviews of an update with unchanged permissions are usually quick, but wide host permission can trigger a longer review.
6. Choose **publish automatically after approval**, or **defer publishing** if you want npm to go out first (see [RELEASING.md](../RELEASING.md)).
