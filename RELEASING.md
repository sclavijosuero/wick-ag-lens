# Releasing WICK-AG-Lens

How to publish a version of the **npm package** (`wick-ag-lens`) and the **Chrome extension**. Written for the maintainer. Nothing in the repository publishes anything by itself: the scripts below only build and check. Every upload, `npm publish`, tag and push is a manual step you run on purpose.

Current version: **4.0.0** (root `package.json`, `cli/package.json` and `extension/manifest.json` must always match).

## Where things stand (preparing 4.0.0)
- **npm:** `wick-ag-lens` 3.1.0 is already published (it is the `latest` tag on the registry), so 4.0.0 is an **update**: it only needs a higher version number. It is a major version because the JSON report layout and the MCP default replies changed (see the v4.0.0 changelog entry).
- **Chrome Web Store:** 3.1.0 is the version submitted to the store (two new audits). **4.0.0 does not change the extension**: `core/` and the extension's behaviour are the same, and only the version strings in `extension/` differ, so section 3 is skipped for this release. The manifest in the repo says 4.0.0 because `release:check` requires all versions to match. If the 3.1.0 submission is not done yet, upload the `dist/wick-ag-lens-extension-3.1.0.zip` that was already built (do not rebuild it: a rebuild now writes 4.0.0 into the manifest).
- `cli/.npmrc` points at the public registry (`https://registry.npmjs.org`).

## 1. Prepare (about 10 minutes)
1. Be on `main`, with everything committed and pushed.
2. Install and build:
   ```bash
   npm run setup          # first time only
   npm run pack:extension # runs the build, then writes dist/wick-ag-lens-extension-<version>.zip
   npm run release:check  # read-only pre-flight; must say "Passed"
   ```
3. Run the tests: `npm test` (the whole suite) or at least `npx playwright test --project=package` and `npm run test:cli`.
4. Read the `release:check` warnings:
   - **Relative links in `cli/README.md`:** links that start with `../` work on GitHub but break on the npm page, because the files they point to are not in the package. Decide whether to accept this or replace them with absolute GitHub URLs before publishing.
   - **Screenshots:** the store takes five; see `store/chrome-web-store-listing.md`.

## 2. Publish to npm
```bash
cd cli
npm whoami                 # confirm you are logged in as the account that should own the package
npm pack --dry-run         # last look at what will be uploaded (4.0.0: 60 files, about 479 KB packed; the sample shop photos are most of that)
npm publish --access public --dry-run   # rehearsal, publishes nothing
npm publish --access public            # THE REAL PUBLISH. Irreversible for this version number.
```
Notes:
- `prepublishOnly` runs `node build.js` automatically, so `core/`, `skills/`, `samples/` and `LICENSE.md` are fresh.
- **A published version can never be reused or truly removed** (you can only deprecate it, and unpublishing is limited to 72 hours). Be sure before the real publish.
- If your npm account uses two-factor authentication, have the one-time code ready.
- Consider publishing first with a pre-release tag to rehearse in public: `npm publish --tag next` (then users get it only with `wick-ag-lens@next`). The version number is still consumed.

After it is live, verify from a clean folder:
```bash
mkdir /tmp/verify && cd /tmp/verify && npm init -y
npm install wick-ag-lens
npx wick-ag-lens --help
npx wick-ag-lens audit https://example.com --audits "v-doc-title"   # should print JSON
npx playwright install chromium   # needed once on a new machine
```
Check the npm page renders the README and shows the license.

## 3. Publish the Chrome extension
**Version policy.** The version number is the same in the repo, the npm package and the extension manifest (`release:check` enforces it), but the **store is updated only when the extension itself changes** (anything in `extension/` or `core/`, which is copied into the zip). A release that changes only the CLI, the skills, the samples or the docs skips this section, and the store keeps its older version until the extension next changes; the next store upload then carries that release's number. To see whether the extension changed since the version on the store:
```bash
git diff vLIVE_STORE_VERSION -- extension core
```
Ignore differences that are only the version string. If nothing else shows, skip this section. **3.1.0: not skipped** (`core/a11y-config.js` and `core/docs-content.js` changed: two new audits). **4.0.0: skipped** (only the version strings changed in `extension/`).

When you do submit: follow [`store/chrome-web-store-listing.md`](store/chrome-web-store-listing.md): it has the text, permission justifications, graphics and steps. The upload is `dist/wick-ag-lens-extension-3.1.0.zip`. Order matters: **push `PRIVACY.md` to `main` first**, because the dashboard needs its public URL.

Because both go out under the same version, a sensible order is: npm first (it is quick and verifiable), then submit the extension for review, and choose "defer publishing" in the dashboard if you want the extension to go live only after you have confirmed npm works.

## 4. Tag and announce (after npm is live, and the store too if you submitted it)
```bash
git tag -a v4.0.0 -m "v4.0.0: Smaller Reports and Replies"
git push origin v4.0.0
```
Then create the GitHub release for the tag (`gh release create v4.0.0 --notes-file ...`, or in the web page) using the v4.0.0 entry of the README changelog, and, only if you submitted the extension in this release, attach `dist/wick-ag-lens-extension-<version>.zip` if you want a downloadable copy.

## 5. After publishing
- Install the package fresh and run one audit (step 2 above).
- Install the extension from the store on a clean Chrome profile and open the panel on a page.
- Update any "install" links that referred to an unpublished state.

## Next release
1. Change the version in **all three** files (`package.json`, `cli/package.json`, `extension/manifest.json`).
2. Add a `### vX.Y.Z` entry to the README changelog (`release:check` fails without it).
3. Repeat sections 1 to 5 (skip section 3 if the extension did not change, see the version policy there). The extension version must be higher than the live one; the npm version must be higher than any version ever published.

## What the scripts do
| Command | What it does | Changes anything outside the repo? |
| :-- | :-- | :-- |
| `node build.js` | Copies `core/`, `skills/`, `samples/` and `LICENSE.md` into `extension/` and `cli/` | No |
| `npm run pack:extension` | Runs the build, then writes `dist/wick-ag-lens-extension-<version>.zip` (the store upload, with only the files the extension needs) | No (writes into the git-ignored `dist/`) |
| `npm run release:check` | Checks versions, the build copies, the npm tarball (dry run), the zip (reads every entry back), store image sizes and git state | No |
| `npm run pack:tarball` | Writes the npm tarball into `dist/` for a local test install | No |
| `node scripts/usage-report.js` | Not part of a release. Sums the token usage of a Claude Code session from its transcript, estimates the cost from `scripts/usage-prices.json` (a dated price list you keep current), and counts the activity (tool calls, CLI audit runs and scans, edits, images opened). **Claude Code only**: Cursor, Codex and other tools do not write these transcripts. Read-only | No (reads `~/.claude/projects/`) |
