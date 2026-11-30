# WICK-AG-Lens Privacy Policy

*Last updated: 2026-11-29. Applies to WICK-AG-Lens version 3.0.0 and later.*

WICK-AG-Lens is an accessibility inspector. It has two parts: a **Chrome DevTools extension** and an **npm package** (a command-line tool and an MCP server). This policy covers both.

**In short: WICK-AG-Lens does not collect, store on a server, sell or share any personal data, and contains no analytics or tracking.** Everything it does happens on your own computer.

## The Chrome extension

### What it does with the pages you inspect
When you open the WICK-AG-Lens tab in Chrome DevTools, the extension reads the page you are inspecting (its elements, styles, text and attributes) to find accessibility problems and to draw its overlays. This analysis runs **entirely inside your browser**. The page content is never sent anywhere by the extension.

### What it stores
The extension uses Chrome's `storage` permission to remember your **settings only**, in your browser's local extension storage (`chrome.storage.local`): the selected mode (Inspect, Simulate or PDF), which audits are switched on, which groups are collapsed, the simulation sliders, the WCAG version and level filters, and the PDF auto-scan switch. This data stays on your device. It contains no page content and no personal information. Removing the extension, or clearing its data, deletes it.

### Network requests
The extension makes **one kind of network request**, and only when you use PDF Mode: it downloads the PDF document that is open in your tab, from that same address, so it can analyze the file. The file is analyzed locally in your browser and is not uploaded, stored or sent to any other server.

The extension does not load remote code, scripts or fonts, and has no analytics, advertising, error-reporting or other third-party service.

### Why it asks for access to all websites
Accessibility problems can be on any website, so the extension has to be able to run on whichever page you choose to inspect. It does that only so it can read the page for the analysis described above. See the permission explanations in [`store/chrome-web-store-listing.md`](store/chrome-web-store-listing.md).

### Clipboard
The "copy" buttons (a selector, an HTML snippet, or a report) write to your clipboard only when you click them.

## The npm package (command-line tool and MCP server)

The package runs on your machine. It opens the web address **you give it** in a local headless browser (Playwright), audits it, and writes the result to your terminal, or to a file you choose. It makes **no network requests of its own**: the only traffic is the browser loading the page you asked it to audit. It has no telemetry.

If you connect the MCP server to an AI assistant, the audit results are returned to that assistant, and what happens to them is governed by that assistant's own privacy policy and settings. Sign-in details you pass to the tool (user names, passwords, saved session files) are used to sign in to the page you named and are not sent anywhere else. Saved session files are written on your machine; protect them like any credential.

## Children
WICK-AG-Lens is a developer tool and is not directed at children.

## Changes
If this policy changes, the new version will be published at this address with a new "last updated" date.

## Contact
Questions or concerns: open an issue at <https://github.com/sclavijosuero/wick-ag-lens/issues>.
