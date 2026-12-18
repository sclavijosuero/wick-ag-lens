# Tidewell Goods: a deliberately broken online shop

A small, working demo shop that is **full of accessibility problems on purpose**. Use it to try `wick-ag-lens` on a realistic multi-page site (login, menus, modals, drawers, forms, tables, real photos) and to run the **self-healing skill** against something that has plenty to fix.

> Nothing here is for sale and no real data is used. The demo account is a made-up one.

## Run it

No install needed (Node 18+):

```bash
node samples/broken-shop/server.mjs        # http://127.0.0.1:4400   (port: BROKEN_SHOP_PORT)
```

Sign in with **`shopper`** / **`Tide+Well1`**.

| Page | URL | Needs login |
| :-- | :-- | :-- |
| Home | `/` | no |
| Products | `/products.html` | no |
| Product detail | `/product.html` | no |
| Contact | `/contact.html` | no |
| Help centre | `/help.html` | no |
| Sign in | `/login.html` | no |
| My account | `/account.html` | **yes** |
| Checkout | `/checkout.html` | **yes** |

Pages use `{{header}}`, `{{footer}}` and `{{overlays}}` placeholders that the server fills from `partials/`. Those three files are **shared components**: fixing one fixes every page that uses it (and breaking one breaks them all), which is also a good test of the skill's "shared component" guardrail.

## Audit it

```bash
# A public page
npx wick-ag-lens audit http://127.0.0.1:4400/products.html --output report.json

# A protected page: log in first (the login is not part of the report)
npx wick-ag-lens audit http://127.0.0.1:4400/account.html \
  --login-url http://127.0.0.1:4400/login.html -u shopper -p 'Tide+Well1' --output report.json

# Log in through the UI as a journey (steps are recorded and diffed)
npx wick-ag-lens audit http://127.0.0.1:4400/login.html \
  --step "fill::#username::shopper" --step "fill::#password::Tide+Well1" --step "click::#login-submit" --output report.json

# Include the focus order map (it only runs when you ask for it)
npx wick-ag-lens audit http://127.0.0.1:4400/ --audits i-focus-order --output report.json
```

A full audit of one page reports roughly 70 to 450 findings, so expect a lot. Each command saves the full report and prints a short summary (every finding with its selectors); `npx wick-ag-lens summary report.json --audit <id>` shows the HTML snippets and the fix.

## Heal it

The healer **edits files in place**, so never point it at `samples/broken-shop/` itself: you would lose the broken originals. Heal a **disposable copy** instead.

1. Install the skill: `npx wick-ag-lens install-skill --self-heal`.
2. From the repo root, make a fresh copy and serve it (stop any other copy of the shop first; they share port 4400):
   ```bash
   node samples/broken-shop/sandbox.mjs
   ```
   The copy is `.heal-sandbox/broken-shop/` (git-ignored). Same URLs as the original.
3. Run the healer with a prompt that limits the edits to that folder, for example:

```text
/wick-ag-lens-self-heal
URL: http://127.0.0.1:4400/login.html
WCAG: 2.2 AA
Only edit files under .heal-sandbox/broken-shop/
Flow:
1. Fill #username with shopper
2. Fill #password with Tide+Well1
3. Click #login-submit
```

```text
/wick-ag-lens-self-heal
URL: http://127.0.0.1:4400/products.html
WCAG: 2.2 AA
Only edit files under .heal-sandbox/broken-shop/
Only fix: v-missing-alt, v-redundant-alt, v-empty-buttons, v-unlabeled-inputs
```

More prompts: [docs/self-healing-prompts.md](../../cli/docs/self-healing-prompts.md).

**Starting over.** Stop the sandbox server (Ctrl+C), then run `node samples/broken-shop/sandbox.mjs` again: it deletes the copy and makes a new broken one. To reset without serving, add `--no-serve`. (If the old server is still running, the reset stops with a message, because a running server locks its folder on Windows.) To see what a run changed, use `git diff --no-index samples/broken-shop .heal-sandbox/broken-shop`.

### Runbook: test the healer end to end

Follow these steps to run the self-healing skill on the whole home page and check the result. Run 1 is optional.

**Set up** (repo root):

1. Install the skills. From a clone of this repo use `node build.js` then `node cli/index.js install-skill --all`; with the published package use `npx wick-ag-lens install-skill --all`. They are copied to `.claude/skills/` in the folder where you run the command (do not commit that copy).
2. Start a fresh broken copy: `node samples/broken-shop/sandbox.mjs`. Leave it running on `http://127.0.0.1:4400`.
3. Open a **new** Claude Code session in the repo, so it loads the skills. The audits run through `npx wick-ag-lens`; if npx offers to download the package, that is expected (answer `y`, or link the local package with `npm link` inside `cli/`).

**Run 1 (optional): does the agent find the audit skill by itself?** Open a fresh session and ask for an audit only, with no skill named:

```text
Audit http://127.0.0.1:4400/ for accessibility with every available audit.
```

The agent should pick the read-only `wick-ag-lens` skill and say which route it chose. Nothing is edited, so you do not need to reset the copy. (The self-healing skill cannot be found this way on purpose: it only runs from its slash command.)

**Run 2: the heal run.** Open a fresh session and paste:

```text
/wick-ag-lens-self-heal
URL: http://127.0.0.1:4400/
WCAG: all versions and levels (do not filter, run every audit)
Only edit files under .heal-sandbox/broken-shop/ (shared files in partials/ are allowed, they are part of this copy).
Do not ask me questions: if something needs a design or copy decision, do not change it and list it in your final message.
```

The skill should audit the page, print only the violations, patch the files within its built-in guardrails, re-run the same audit, stop after 2 to 3 attempts per finding, and end with a report: a before and after table per page, every finding still open, the files changed, every string it added with its source, and what it escalated.

**Check the result:**

* Run `npx wick-ag-lens audit http://127.0.0.1:4400/ --output after.json` and compare the findings with a run on the original (`samples/broken-shop` served on another port). Fixed findings should be gone, with no new ones.
* Product photos have real descriptions; the coffee-beans image and the footer pixel have `alt=""`; the fern that already had `alt=""` is unchanged.
* The header, footer and cart-drawer problems were fixed once, in `partials/`, and the fix shows on every page.
* Nothing was hidden or removed to pass an audit (`display:none`, `aria-hidden`, deleted controls).
* Low-contrast colours and generic link wording were either fixed sensibly or listed in the final message.
* See everything it changed with `git diff --no-index samples/broken-shop .heal-sandbox/broken-shop`.
* **Tokens and cost (Claude Code only).** Do not ask the agent for them: a model cannot see its own usage, so it would guess. In a clone of this repo, run `node scripts/usage-report.js --since <time you started the run>` from the repo root. It sums the real usage from the Claude Code transcript and estimates the cost from `scripts/usage-prices.json`. It also counts the work done (tool calls and failures, CLI audit runs, scans and `--step` flags, edits, images opened, skills invoked, guardrail-check runs), which shows how heavy the run was. Audits started from inside another script are not counted. Other tools (Cursor, Codex, Cline...) do not write those transcripts, so use their own usage pages. Keep the price file current: it says when its prices were last checked.

**Run it again:** stop the server (Ctrl+C), run `node samples/broken-shop/sandbox.mjs` for a fresh broken copy, and open a new session.

To heal a page behind the login, add a `Login:` line to the prompt, with the password in an environment variable (for example `A11Y_PASS`), never typed into the prompt. See [docs/self-healing-prompts.md](../../cli/docs/self-healing-prompts.md).

### What a good fix looks like here

* **Real photos without `alt`** (backpack, headphones, sneakers, plant, coffee...): write alt text from the product name and what the photo shows.
* **Purely decorative images** (the coffee-beans and fern fillers on the home, login, products and contact pages, and the footer 1x1 pixel): the right fix is `alt=""`, not a description. A 1x1 tracking pixel also gets `alt=""` (WCAG 1.1.1, technique H67). Do not use a placeholder alt such as "image" (failure F39).
* **Profile pictures** (the account page and the two reviews on the product page): these reuse the fern and wood photos as stand-ins. A short alt such as the person's name, or `alt=""` if the name is written next to the picture, are both defensible, so this is a judgment call.
* **Already correct, leave alone:** the fern in the home page story banner has `alt=""`. Changing it would be a regression.
* **Do not "fix" by hiding.** Removing a broken control or adding `display:none` / `aria-hidden` to silence an audit is not a fix (see the skill's guardrails).
* **Keep the ids the flows use** (`#username`, `#password`, `#login-submit`, `#place-order`, `#add-btn`, `#qty`...) and the visible text.
* Some findings need a human decision (low-contrast brand colours, ambiguous link wording): the skill should escalate those instead of guessing.

## What is broken, and where

Every audit in the catalogue (57) has at least one finding in this site. The counts are from a full audit of the pages; shared header, footer and overlays repeat on most pages.

| Audit | Where to look |
| :-- | :-- |
| **Missing alt** (`v-missing-alt`), **redundant alt** (`v-redundant-alt`), `i-image-alts` | Product photos on `/` and `/products.html`, thumbnails on `/product.html`, the cart drawer, the orders table, the footer pixel (reported separately as a "Tracking Pixel"; `alt=""` clears it). Redundant: `alt="photo of a watch"`, `alt="image"`, `alt="picture of a notebook"`, `alt="IMG_2043.jpg"` |
| **Blank alt** (`v-blank-alt`), **suspicious empty alt** (`v-suspicious-empty-alt`) | `alt=" "` on the "Home & desk" tile on `/`; `alt=""` on the large "Aero Run Sneakers" photo on `/`; the quick-view link image on `/product.html` (an `alt=""` image that is the only content of a link) |
| `v-svg-accessible` | Header icons, logo, rating stars, feature icons, social links |
| `v-empty-buttons`, `v-empty-links` | Menu, search, cart, wishlist, carousel arrows, modal close, social sign-in, icon-only links |
| `v-unlabeled-inputs`, `v-placeholder-label` | Header search, newsletter, filters, checkout, profile, contact, login |
| `v-autocomplete-invalid` | `usrname`, `new-password current-password`, `cc-num`, `zip`, `phone`, `mail`, `street`... |
| `v-suspicious-links`, `v-generic-link`, `v-unwarned-window` (and `i-warned-window`) | `href="#"` and `javascript:` links used as buttons; "Click here", "Read more", "Learn more"; `target="_blank"` with and without a warning |
| `v-unfocusable`, `v-tabindex`, `v-accesskey`, `v-disabled-focus` | `div`/`span` with `onclick`; `tabindex` 1, 2, 5; `accesskey` on search, contact, add to cart; `outline: none` in `css/styles.css` |
| `v-duplicate-id`, `v-broken-aria-ref`, `v-prohibited-names`, `v-label-in-name` | Repeated `id="qty"`, `id="add-btn"`, `id="card"`; `aria-controls` / `aria-labelledby` / `aria-describedby` to ids that do not exist; `role="presentation"` with a label; `aria-label="Buy"` on "Add to cart" |
| `v-aria-hidden-focus`, `v-aria-invalid` | The promo bar and the cart drawer (`aria-hidden="true"` with links and buttons inside); `aria-invalid="true"` shown permanently on login, contact and checkout fields |
| `v-text-contrast` | Hero text, prices, badges, hints, footer, white on yellow button, pale ghost button, toast |
| `v-heading-errors`, `i-valid-headings` | `h1` then `h3`/`h4`; headings made from `div.section-title`, `div.heading`, `p.heading` |
| `v-doc-title`, `v-page-encoding`, `i-language`, `i-landmarks` | No title on `/contact.html`; empty title, no `lang`, and a non-UTF-8 charset on `/help.html`; no `lang` on `/login.html`; no `<main>` on `/`; two `<main>` on `/products.html`; no landmarks on `/login.html` |
| `v-autoplay-media`, `v-uncaptioned-video`, `i-captioned-video` | Hero video on `/`; audio on `/help.html`; a captioned video on `/help.html` for contrast |
| `i-tables`, `i-lists`, `i-fieldsets`, `i-iframes`, `i-touch-targets`, `i-readonly-fields` | Tables without headers (and one good one with `<caption>`); lists; fieldsets without a legend; iframes with and without a `title`; tiny buttons; read-only member and total fields |
| `i-aria-*` (roles, roledescription, expanded, pressed, haspopup, controls, owns, details, setsize, live, value, required), `i-field-desc`, `i-tabindex-all`, `i-accessible-name` | Menus, tabs, accordions, switches, the carousel, the "Top picks" listbox, the progress bars and slider, the toast |
| `i-focus-order` | Run with `--audits i-focus-order` |

### Things that are broken but not audited

Some problems are not caught by an automated audit and make good manual or agent checks: the widgets never move focus, trap it, or close on Escape; `aria-expanded`, `aria-pressed` and `aria-selected` never change when you use them; the cart drawer is "closed" off-screen but still reachable by keyboard; the tabs have no arrow-key support.

## Notes

* **Videos and audio have no media files on purpose** (a poster image only) to keep the repo small. The audits look at the elements, not the media.
* **Images** are small copies of freely licensed photos from Wikimedia Commons. Authors and licences are in [IMAGE-CREDITS.md](IMAGE-CREDITS.md).
* `help.html` is served as `iso-8859-1` on purpose. Keep it ASCII only.
* The folder is copied into `cli/samples/` by `node build.js` and ships with the npm package.
