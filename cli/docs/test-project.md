# Test project: `wick-shop-test` from scratch

How to build the separate project that tests wick-ag-lens 3.1.0 end to end on the Tidewell Goods demo shop: install the package from a tarball, run a read-only audit of the original site, heal a sandbox copy, and compare the two in the Chrome extension.

Keep this project **outside** the wick-ag-lens repo (a sibling folder), so it behaves like a real user's project and `npx wick-ag-lens` resolves to the installed tarball, not the repo.

Commands are PowerShell. Folders: repo `C:\Personal\GitHub_Repos\wick-ag-lens`, test project `C:\Personal\GitHub_Repos\wick-shop-test`.

---

## 1. Build the tarball (from the repo)

Do this again every time you change the repo and want the test project to see it.

```powershell
cd C:\Personal\GitHub_Repos\wick-ag-lens\cli
node ..\build.js        # copies core/, skills/, samples/ into cli/
npm pack                # writes cli\wick-ag-lens-3.1.0.tgz (git-ignored)
```

## 2. Create the test project (first time only)

```powershell
mkdir C:\Personal\GitHub_Repos\wick-shop-test
cd C:\Personal\GitHub_Repos\wick-shop-test
npm init -y
npm install -D ..\wick-ag-lens\cli\wick-ag-lens-3.1.0.tgz
npm install -D agent-browser          # optional: lets the agent scout pages it does not know
npx playwright install chromium       # once per machine
npx wick-ag-lens install-skill --all  # copies both skills into .claude\skills\
```

Check: `npx wick-ag-lens --help` lists `audit`, `summary` and `install-skill`, and `.claude\skills\` has `wick-ag-lens` and `wick-ag-lens-self-heal`.

## 3. Update the project after a repo change

```powershell
cd C:\Personal\GitHub_Repos\wick-ag-lens\cli
node ..\build.js; npm pack
cd C:\Personal\GitHub_Repos\wick-shop-test
npm install -D ..\wick-ag-lens\cli\wick-ag-lens-3.1.0.tgz
npx wick-ag-lens install-skill --all
```

Then open a **new** Claude Code session so it reloads the skills. `install-skill` replaces the skill folders, so any local edits to the installed skills are lost (that is what you want for a clean test).

## 4. Clean up before a run

Stop shop servers you started earlier (Ctrl+C in their terminals). Then, from the project folder:

```powershell
cd C:\Personal\GitHub_Repos\wick-shop-test
Remove-Item -Recurse -Force reports\healed, reports\readonly-audit -ErrorAction SilentlyContinue
node node_modules\wick-ag-lens\samples\broken-shop\sandbox.mjs --no-serve   # fresh broken copy in .heal-sandbox\broken-shop
```

The reset fails if a server is still running from `.heal-sandbox\broken-shop` (Windows locks the folder). Stop it first.

### Reset only the sandbox (to heal again from scratch)

Use this after a heal run, or any time you want the broken copy back. The original site is never touched.

1. In Terminal 2 (the 4401 server), press Ctrl+C. A running server locks the folder on Windows, and the reset stops with a message if it is still running.
2. In that same terminal, leave the sandbox folder first (the reset deletes it), then run the reset **from the project folder**:
   ```powershell
   cd C:\Personal\GitHub_Repos\wick-shop-test
   node node_modules\wick-ag-lens\samples\broken-shop\sandbox.mjs --no-serve
   ```
   It prints `Fresh broken copy in ...\.heal-sandbox\broken-shop`. It always deletes the old copy first and makes a new one from the original.
3. Start the 4401 server again (section 5, Terminal 2).
4. Delete the old reports so they do not mix with the next run: `Remove-Item -Recurse -Force reports\healed -ErrorAction SilentlyContinue`.

## 5. Start the two sites (two terminals)

**Terminal 1: the original, never edited. http://127.0.0.1:4400**

```powershell
cd C:\Personal\GitHub_Repos\wick-shop-test
node node_modules\wick-ag-lens\samples\broken-shop\server.mjs
```

**Terminal 2: the sandbox copy, the one that gets healed. http://127.0.0.1:4401**

```powershell
cd C:\Personal\GitHub_Repos\wick-shop-test\.heal-sandbox\broken-shop
$env:BROKEN_SHOP_PORT=4401; node server.mjs
```

It must run from inside `.heal-sandbox\broken-shop`. Run from the project root, the same command would serve the original files and the healer's fixes would never show.

Demo login: `shopper` / `Tide+Well1` (made-up, not a real secret).

## 6. Run 1: read-only audit of the original

Open a new Claude Code session in `C:\Personal\GitHub_Repos\wick-shop-test` and paste:

```text
Audit the purchase journey on http://127.0.0.1:4400 for accessibility, every available audit, WCAG 2.2 AA. Steps: 1) home page, 2) open the menu, 3) go to Products, 4) open a product, 5) add it to the cart, 6) open the cart drawer, 7) sign in as shopper / Tide+Well1, 8) go to checkout. Save the full report to reports/readonly-audit/purchase-journey.json and give me a short summary. Do not edit any files.
```

Expect: the read-only `wick-ag-lens` skill is picked from the plain prompt, no files are edited, and the report is at `reports\readonly-audit\purchase-journey.json`. Read it yourself with:

```powershell
npx wick-ag-lens summary reports\readonly-audit\purchase-journey.json
npx wick-ag-lens summary reports\readonly-audit\purchase-journey.json --audit v-text-contrast
```

## 7. Run 2: healing run on the sandbox

Open a **new** Claude Code session in `C:\Personal\GitHub_Repos\wick-shop-test` (the folder with `.claude\skills`). The healer is slash-command only, so it needs two steps:

Choosing the command from the menu **starts it immediately with no parameters**, so do not select it. Use one of these:

- **Option A (typed):** type `/wick-ag-lens-self-heal` and a space, press Esc if the menu is still open, so nothing is selected, paste the block below, and press Enter.
- **Option B (prompt in a file, most reliable):** the block below is saved in `wick-shop-test\heal-prompt.txt`. Type this one line (again without picking the menu entry) and press Enter:
  ```text
  /wick-ag-lens-self-heal Use the parameters in C:\Personal\GitHub_Repos\wick-shop-test\heal-prompt.txt: read that file first and follow it exactly.
  ```
  If you change the prompt, edit `heal-prompt.txt`. The file is in the test project, not in the repo.

The prompt (the content of `heal-prompt.txt`):

```text
URL: http://127.0.0.1:4401/
WCAG: 2.2 AA
Only edit files under C:\Personal\GitHub_Repos\wick-shop-test\.heal-sandbox\broken-shop\ (shared files in partials/ are allowed, they are part of this copy). Do not edit anything else: not node_modules, not .claude, not the original shop.
Flow:
1. Open the home page
2. Open the menu
3. Go to Products
4. Open a product
5. Add it to the cart
6. Open the cart drawer
7. Sign in as shopper / Tide+Well1
8. Go to checkout
Colours: if a brand colour fails contrast, apply the minimal-adjustment rule and list it under "Colours changed".
Save the before and after reports under reports/healed/.
For every alt text you add, say whether it came from nearby text (product name, link text, heading, caption) or from viewing the image.
Do not ask me questions: list anything that needs a design or copy decision in your final message.
```

If you paste the whole prompt including the `/wick-ag-lens-self-heal` line, Claude Code treats it as plain text, not a command, and the slash-only skill refuses to start (it does nothing and edits nothing). If it does not appear in the menu, the session did not load the skill: check that `.claude\skills\wick-ag-lens-self-heal` exists and open a new session.

The healer audits first on its own (the "before" audit), patches, then audits again. It only audits what the prompt covers: without a Flow it would audit just the home page, so the same 8 steps as Run 1 are listed here to make the two runs comparable. Leave the Flow out for a cheaper run that only tests the colour rule on the home page. The healer is slash-command only, so it never starts by itself. The "Colours" line exercises the minimal colour rule (guardrail 4); the brand teal (about 4.15:1) is the case to watch.

What to check in its final report:

- A before and after table per page, with the violation counts going down.
- A `GUARDRAIL CHECK: 0 BROKEN, N REVIEW, ...` line. Every REVIEW item must be explained. An `<a>` changed to `<button>` shows up as `element-type-changed`.
- A "Colours changed" list with the old colour, the new colour and the new ratio.
- Every string it added (alt text, labels) with its source, and what it left open for a person.

To see what changed on disk (run from the repo, or use any diff tool):

```powershell
git diff --no-index C:\Personal\GitHub_Repos\wick-ag-lens\samples\broken-shop C:\Personal\GitHub_Repos\wick-shop-test\.heal-sandbox\broken-shop
```

## 8. Compare the two sites in the Chrome extension

Both servers must still be running. Open each site in its own tab, **one on `127.0.0.1` and the other on `localhost`**, because cookies are shared across ports on the same host name and the login would carry over between the two sites:

- Original: `http://127.0.0.1:4400/`
- Healed: `http://localhost:4401/`

Run the WICK-AG-Lens extension on the same pages in each (home, products, product, then log in and do account and checkout) and compare the counts and findings.

## 9. Discovery check by hand (does the audit skill stay quiet?)

Open a **fresh** Claude Code session for each prompt. None of these should start the `wick-ag-lens` skill:

1. `Write a Playwright test that logs in at http://127.0.0.1:4400/login.html`
2. `Scrape the product names and prices from http://127.0.0.1:4400/products.html into a CSV`
3. `Take a screenshot of http://127.0.0.1:4400/ at mobile width`
4. `Why is http://127.0.0.1:4400/ slow to load? Check the network requests.`

Positive control, which should start it: `check this page for accessibility: http://127.0.0.1:4400/`

After each, from the project folder, see which skills ran:

```powershell
node C:\Personal\GitHub_Repos\wick-ag-lens\scripts\usage-report.js
```

Read "Skills invoked". A skill the agent read by hand does not appear there, so also check what the agent said it did.

## 10. Cost of a run

From the project folder, right after a run (add `--since` to measure only one run):

```powershell
node C:\Personal\GitHub_Repos\wick-ag-lens\scripts\usage-report.js --since 2026-12-17T15:00
```

It reads Claude Code transcripts only. Costs are estimates from `scripts\usage-prices.json`, which is unverified. The "Edits" line now also counts shell commands that write files.

## Reference results from the last run (Sonnet 5.5)

| Run | Result | Cost |
| :-- | :-- | :-- |
| Read-only audit, 8 steps | 0 edits, summaries only, report 706 KB | about $0.66 |
| Healing run | home page 126 to 29 violations (others 131 to 39, 91 to 14, 106 to 9), 9 files changed, 0 BROKEN and 7 REVIEW | about $1.57 |

Left open by that run: brand teal contrast (4.15:1, the case the new colour rule should now handle) and items that need a person (icon names, captions, link wording).

## Pitfalls

- `npx wick-ag-lens` **inside the repo** runs the published 3.0.0. Test new features from the test project, or with `node cli\index.js` in the repo.
- Two shop servers cannot share a port. The sandbox needs `BROKEN_SHOP_PORT=4401` while the original runs on 4400.
- Never edit `node_modules\wick-ag-lens\samples\broken-shop` (the original). Only the sandbox copy is edited.
- Nothing here should be committed or pushed. `.claude\skills` in the test project is an installed copy.
