const { test, expect } = require('@playwright/test');
const { audit } = require('../helpers/cli');
const { SCENARIOS, MEDIUM } = require('../helpers/scenarios');
const { runCli } = require('../helpers/runners');
const { viewerUrl, openReport, expectViewerMatchesJson } = require('../helpers/viewer');

// THE HTML REPORT VIEWER. It is the way people READ an audit, so it must show exactly what the JSON says.
// Each journey (short, medium, long) is audited with screenshots, loaded into the viewer, and for every step the New / Still
// present / Resolved badges are compared with the numbers the JSON itself gives (the JSON is frozen by journeys.spec.js), and
// the screenshot must load. A screenshot of the viewer per step is attached to the test.
test.describe.configure({ timeout: 240_000 });

for (const scenario of SCENARIOS) {
  test(`viewer: ${scenario.title}, every step matches the JSON`, { tag: '@viewer' }, async ({ page, baseURL }, testInfo) => {
    const { report, stdout } = await runCli(scenario, scenario.target('public', baseURL), { screenshots: true });
    await openReport(page, stdout, report.audit_trail.length);
    await expect(page.locator('button.step')).toHaveCount(report.audit_trail.length);
    await expectViewerMatchesJson(page, report, testInfo, `viewer-${scenario.id}`);

    // the focus-order tab shows the tab sequence of each step
    for (const n of scenario.audits.includes('i-focus-order') ? [1, Math.ceil(report.audit_trail.length / 2), report.audit_trail.length] : []) {
      await page.locator('button.step').nth(n - 1).click();
      await expect(page.locator('button.tab.map .count')).toHaveText(String(report.audit_trail[n - 1].page_state_maps.focus_order.elements.length));
    }
  });
}

test('viewer: the medium journey shows resolved and new findings together, the reappearing ones, and the aria-hidden stops', { tag: '@viewer' }, async ({ page, baseURL }, testInfo) => {
  const { stdout } = await runCli(MEDIUM, MEDIUM.target('public', baseURL), { screenshots: true });
  await openReport(page, stdout, 9);
  const steps = page.locator('button.step');
  await expect(steps.nth(0)).toContainText('navigate');
  await expect(steps.nth(1)).toContainText('#open-menu');
  await expect(steps.nth(6)).toContainText('#open-dialog');

  await steps.nth(4).click();                                                         // fix form: one new, four resolved
  await expect(page.locator('.pill.new')).toContainText('1 new');
  await expect(page.locator('.pill.res')).toContainText('4 resolved');
  await page.locator('button.tab.resolved').click();
  await expect(page.locator('#tableHost')).toContainText('Unfocusable Clickable');

  await steps.nth(8).click();                                                         // menu opened again
  await expect(page.locator('.pill.re')).toContainText('2 reappeared');

  await steps.nth(6).click();                                                         // dialog open: three stops hidden from assistive technology
  await page.locator('button.tab.map').click();
  await expect(page.locator('#tableHost tbody tr', { hasText: '(Hidden from AT)' })).toHaveCount(3);
  await testInfo.attach('viewer-focus-order-step-7', { body: await page.screenshot(), contentType: 'image/png' });
});

test('viewer: a 3.0.0 report file (log lines + JSON), no-screenshot placeholder, and an invalid file', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout, stderr } = await audit(`${baseURL}/good.html`);
  expect(stderr).toMatch(/^\[Audit\]/m);                                              // progress lines go to stderr now
  // files saved by 3.0.0 had the progress lines in front of the JSON: they must still load
  await openReport(page, `[Audit] Preparing scan on ${baseURL}/good.html at 1280x800...\n${stdout}`, 1);
  await expect(page.locator('#meta')).toContainText('1 steps');
  await expect(page.locator('.noimg')).toHaveText('No screenshot for this step.');

  await page.goto(viewerUrl);
  await page.setInputFiles('#fileInput', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.locator('#err')).toContainText('audit_trail');
});

// A file dropped on the page (not picked with the button) takes the same path: both report layouts must load, and a read failure
// says why instead of a bare "Could not read file."
const dropFile = (page, name, text) => page.evaluate(({ name, text }) => {
  const dt = new DataTransfer();
  dt.items.add(new File([text], name, { type: 'application/json' }));
  window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
}, { name, text });

test('viewer: dropping a report in format 2 or in the old layout loads it; a failed read says why', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout, report } = await audit(`${baseURL}/focus-demo.html`, ['--audits', 'v-empty-buttons,v-missing-alt', '--step', 'click::#show-more']);
  await page.goto(viewerUrl);
  await dropFile(page, 'new-layout.json', stdout);                         // report format 2, as the CLI prints it
  await expect(page.locator('#meta')).toContainText('new-layout.json · 2 steps');
  await dropFile(page, 'old-layout.json', JSON.stringify(report));         // the layout of 3.1.0 and earlier (expanded)
  await expect(page.locator('#meta')).toContainText('old-layout.json · 2 steps');
  await expect(page.locator('button.step')).toHaveCount(2);

  // a file the browser cannot read: the message carries the browser's reason and a way out
  await page.goto(viewerUrl);
  await page.evaluate(() => {
    const dt = new DataTransfer();
    const f = new File(['{}'], 'locked.json');
    f.text = () => Promise.reject(new DOMException('The requested file could not be read', 'NotReadableError'));
    Object.defineProperty(dt, 'files', { value: [f] });
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('#err')).toContainText('Could not read "locked.json" (NotReadableError');
  await expect(page.locator('#err')).toContainText('Open JSON file');
});

test('viewer: steps that share a screenshot show the same image, and say so', { tag: '@viewer' }, async ({ page, baseURL }) => {
  // baseline, wait, click (the page changes), wait, wait: the report keeps 2 images for 5 steps
  const { stdout, raw } = await audit(`${baseURL}/focus-demo.html`, ['--audits', 'v-empty-buttons,v-missing-alt', '-s',
    '--step', 'wait::300', '--step', 'click::#show-more', '--step', 'wait::300', '--step', 'wait::300']);
  expect(raw.audit_trail.map((s) => s.screenshot)).toEqual(['s1', 's1', 's2', 's2', 's2']);
  await openReport(page, stdout, 5);

  const srcOfStep = async (n) => {
    await page.locator('button.step').nth(n - 1).click();
    await expect(page.locator('.viewer-wrap img')).toBeVisible();
    return page.locator('.viewer-wrap img').getAttribute('src');
  };
  const same = page.locator('.sameshot');
  const first = await srcOfStep(1);
  await expect(same).toHaveCount(0);                                     // nothing to compare with
  expect(await srcOfStep(2)).toBe(first);                                // step 2 shows the image of step 1 ...
  await expect(same).toHaveText('Same screenshot as step 1: the page did not change visually.');
  const changed = await srcOfStep(3);
  expect(changed).not.toBe(first);                                       // ... the click changed the page: a new image, no note
  await expect(same).toHaveCount(0);
  expect(await srcOfStep(4)).toBe(changed);
  await expect(same).toHaveText('Same screenshot as step 3: the page did not change visually.');
  expect(await srcOfStep(5)).toBe(changed);
  await expect(same).toHaveText('Same screenshot as step 4: the page did not change visually.');
});

test('viewer: each step of the timeline shows how long its audits ran, with a bar and the slowest step marked', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout, report } = await audit(`${baseURL}/focus-demo.html`, ['--audits', 'v-empty-buttons,v-missing-alt,i-focus-order', '--step', 'click::#show-more', '--step', 'wait::300']);
  await openReport(page, stdout, 3);
  const times = report.audit_trail.map((st) => st.execution_time_ms);
  const blocks = page.locator('button.step .time');
  await expect(blocks).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await expect(blocks.nth(i)).toContainText(`Audits ran in ${times[i]} ms`);
    await expect(blocks.nth(i).locator('svg')).toBeVisible();                 // the stopwatch icon
    await expect(blocks.nth(i).locator('.bar i')).toBeVisible();              // the bar, sized against the slowest step
  }
  // the slowest step(s) are marked; the longest bar is full width
  const max = Math.max(...times);
  const slowest = page.locator('button.step .time.slowest');
  expect(await slowest.count()).toBe(times.filter((t) => t === max).length);
  await expect(slowest.first()).toContainText('slowest');
  await expect(slowest.first().locator('.bar i')).toHaveAttribute('style', 'width:100%');
  // and the fastest in green, unless all the steps took the same time
  const min = Math.min(...times);
  const fastest = page.locator('button.step .time.fastest');
  expect(await fastest.count()).toBe(min === max ? 0 : times.filter((t) => t === min).length);
  if (min !== max) await expect(fastest.first()).toContainText('fastest');
  // it is a real block, not small print: bigger text than the muted info lines under the chips
  const sizes = await page.evaluate(() => ({
    label: parseFloat(getComputedStyle(document.querySelector('button.step .time .label')).fontSize),
    info: parseFloat(getComputedStyle(document.querySelector('button.step .info')).fontSize),
  }));
  expect(sizes.label).toBeGreaterThan(sizes.info);
});

// A report made with --boxes (tests/fixtures/pages/boxes-demo.html, every element at a known pixel position, screenshot 1280 x 800):
// the target button of a row highlights the element over the screenshot, in percentages of the image.
const BOXES_AUDITS = ['--audits', 'v-empty-buttons,v-empty-links,v-missing-alt', '-s', '--boxes'];

test('viewer: a row highlights its element on the screenshot; small and zero-size elements get a marker; off-screen ones are disabled', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout } = await audit(`${baseURL}/boxes-demo.html`, [...BOXES_AUDITS, '--step', 'wait::100']);
  await openReport(page, stdout, 2);
  const rowOf = (sel) => page.locator('tr.row', { hasText: sel });
  const locateOf = (sel) => rowOf(sel).locator('button.locate');

  await expect(page.locator('button.locate')).toHaveCount(5);
  await expect(page.locator('.bx')).toHaveCount(0);                                // nothing is drawn until you ask

  // far below the fold: it has a box in the report, but it is not on the screenshot
  await expect(locateOf('#below')).toBeDisabled();
  await expect(locateOf('#below')).toHaveAttribute('title', /Outside the screenshot/);

  // a normal box: [100, 50, 120, 40] of 1280 x 800
  await locateOf('#big').click();
  const focus = page.locator('.bx.focus');
  await expect(focus).toHaveCount(1);
  await expect(focus).toHaveAttribute('style', 'left:7.8125%;top:6.25%;width:9.375%;height:5%');
  await expect(focus).not.toHaveClass(/\bpt\b/);
  await expect(locateOf('#big')).toHaveAttribute('aria-pressed', 'true');

  // zero-size ([300, 60, 0, 0]) and 2 x 2 px ([400, 60, 2, 2]): a small square marker at the position, not a box
  await locateOf('#zero').click();
  await expect(focus).toHaveClass(/\bpt\b/);
  await expect(focus).toHaveAttribute('style', 'left:23.4375%;top:7.5%');
  await locateOf('#tiny').click();
  await expect(focus).toHaveClass(/\bpt\b/);
  await expect(focus).toHaveAttribute('style', 'left:31.25%;top:7.5%');

  // inside the iframe: the frame's offset, border and padding are added ([525, 235, 60, 20])
  await locateOf('#inframe').click();
  await expect(focus).toHaveAttribute('style', 'left:41.015625%;top:29.375%;width:4.6875%;height:2.5%');

  // click the same button again, or press Escape: the highlight goes
  await locateOf('#inframe').click();
  await expect(page.locator('.bx.focus')).toHaveCount(0);
  await locateOf('#big').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.bx.focus')).toHaveCount(0);

  // hovering a box shows a tooltip; clicking it opens the info panel (it does not jump to the table), and the table is one button away
  await locateOf('#big').click();
  await page.locator('.bx.focus').hover();
  await expect(page.locator('#btip')).toContainText('#big');
  await page.locator('.bx.focus').click();
  const panel = page.locator('#ipanel');
  await expect(panel).toBeVisible();
  await expect(page.locator('#btip')).toHaveCount(0);                                  // no tooltip on the element whose panel is open
  await expect(panel).toContainText('#big');
  await expect(panel).toContainText("Why it's important");
  await expect(panel).toHaveClass(/at-(left|right)/);
  await expect(page.locator('tr.row.flash')).toHaveCount(0);
  await expect(rowOf('#big')).toHaveClass(/\bsel\b/);                                 // selected in the table too
  await expect(page.locator('.bx.focus')).toHaveCount(1);
  // the table's target button only highlights: it selects the row and the box, and closes a panel that was open for another element
  await locateOf('#tiny').click();
  await expect(page.locator('#ipanel')).toHaveCount(0);
  await expect(rowOf('#tiny')).toHaveClass(/\bsel\b/);
  await expect(rowOf('#big')).not.toHaveClass(/\bsel\b/);
  await expect(page.locator('.bx.focus')).toHaveCount(1);
  await page.locator('.bx.focus').click();                                            // a box clicked on the image opens the panel for it
  await expect(panel).toContainText('#tiny');
  await panel.getByRole('button', { name: 'Show in the table' }).click();
  await expect(rowOf('#tiny')).toHaveClass(/flash/);
  await panel.getByRole('button', { name: 'Close the details' }).click();
  await expect(page.locator('#ipanel')).toHaveCount(0);
  await expect(page.locator('.bx.focus')).toHaveCount(0);
  await expect(page.locator('tr.row.sel')).toHaveCount(0);
  await locateOf('#big').click();
  await page.locator('.bx.focus').click();
  await page.keyboard.press('Escape');                                                // Escape closes the panel and clears the selection
  await expect(page.locator('#ipanel')).toHaveCount(0);

  // every row has a button that goes back up to the screenshot
  await expect(page.locator('tr.row button.uptop')).toHaveCount(5);
  await page.locator('tr.row button.uptop').last().click();
  await expect(page.locator('#shotCard')).toBeInViewport();

  // Moderate is no longer drawn with a dashed line
  expect(await page.evaluate(() => { const d = document.createElement('span'); d.className = 'bxsw'; d.dataset.sev = 'Moderate'; document.body.append(d); return getComputedStyle(d).borderTopStyle; })).toBe('solid');

  // "Show all boxes": every row that is on the screenshot (4 of the 5)
  await expect(page.getByText(/Boxes of the "New findings" table below: 4 of 5 elements are on the screenshot; the other 1 lie outside/)).toBeVisible();
  await page.keyboard.press('Escape');                                              // the highlighted one is always drawn on top, so clear it first
  await page.getByRole('button', { name: 'Show all boxes' }).click();
  await expect(page.locator('.bx.all')).toHaveCount(4);
  await page.locator('.bx.all').first().hover();                                    // the pointer on a big box does not lift it over the small ones
  expect(await page.locator('.bx.all').first().evaluate((e) => getComputedStyle(e).zIndex)).toBe('auto');
  const order = await page.locator('.bx.all').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(order[0]).toContain('#big');                                                 // biggest first, so the small ones are drawn on top and stay clickable
  expect(order[1]).toContain('#inframe');                                             // then smaller ones; the tiny and zero-size markers come last
  // the legend lists the severities that are drawn, and the boxes follow the table filters (search and severity)
  await expect(page.locator('#boxLegend .lg')).not.toHaveCount(0);
  await page.getByPlaceholder(/Search (group|selector)/).fill('Missing Alt');
  const shown = await page.locator('tr.row button.locate:not([disabled])').count();               // the search is on the labels (audit, category, group), not on selectors or HTML
  expect(shown).toBeGreaterThan(0); expect(shown).toBeLessThan(4);
  await expect(page.locator('.bx.all')).toHaveCount(shown);
  await expect(page.getByText(/table below \(filtered: search "Missing Alt"\): \d+ of \d+ elements are on the screenshot/)).toBeVisible();
  await page.getByPlaceholder(/Search (group|selector)/).fill('#inframe');                         // a selector matches nothing now
  await expect(page.locator('tr.row')).toHaveCount(0);
  await page.getByPlaceholder(/Search (group|selector)/).fill('Missing Alt');
  await page.getByPlaceholder(/Search (group|selector)/).fill('');
  await expect(page.locator('.bx.all')).toHaveCount(4);
  await page.getByLabel('Filter by severity').selectOption('Critical');
  await expect(page.locator('.bx.all')).toHaveCount(4);                              // all 5 findings are Critical: 4 of them are on the screenshot
  await expect(page.locator('#boxLegend .lg')).toHaveCount(1);
  await page.getByLabel('Filter by severity').selectOption('Minor');                // none: nothing is drawn, and the note says so
  await expect(page.locator('.bx.all')).toHaveCount(0);
  await expect(page.getByText('Nothing in the table to draw.')).toBeVisible();
  await page.getByLabel('Filter by severity').selectOption('');
  await page.getByRole('button', { name: 'Hide all boxes' }).click();
  await expect(page.locator('.bx.all')).toHaveCount(0);

  // the findings that persist have a box too, in the layout of THIS step
  await page.locator('button.step').nth(1).click();
  await page.locator('button.tab.persist').click();
  await expect(page.locator('button.locate')).toHaveCount(5);
  await locateOf('#big').click();
  await expect(page.locator('.bx.focus')).toHaveAttribute('style', 'left:7.8125%;top:6.25%;width:9.375%;height:5%');
});

test('viewer: the focus order tab can draw the tab path over the screenshot, and a numbered stop goes to its row', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout } = await audit(`${baseURL}/boxes-demo.html`, ['--audits', 'i-focus-order', '-s', '--boxes']);
  await openReport(page, stdout, 1);
  await page.getByPlaceholder(/Search group/).fill('zzz');                          // a search typed on the findings must not hide the focus order
  await page.getByRole('tab', { name: /Display Focus Order/ }).click();
  await expect(page.getByPlaceholder(/Search selector/)).toHaveValue('');
  const stops = page.locator('.fstop');
  expect(await stops.count()).toBeGreaterThanOrEqual(2);                            // the numbers are the analysis: shown as soon as the tab opens
  await expect(page.locator('.fedge.down')).toHaveCount(1);
  await expect(page.locator('svg.fpath')).toHaveCount(0);                           // the line that joins them is optional

  await page.getByRole('button', { name: 'Show focus path' }).click();
  await expect(page.getByText(/stops are on the screenshot/)).toBeVisible();      // says what is and is not drawn
  const n = await stops.count();
  expect(n).toBeGreaterThanOrEqual(2);                                                // the stops that are on the screenshot
  await expect(page.locator('svg.fpath polyline.over:not(.dash)').first()).toBeAttached();   // the purple line between stops that follow each other (it is cut where a stop is not on the screenshot)
  // #below (y = 2000) is a stop too, but not on the screenshot: an arrow on the bottom edge with its number, and a dashed line to it
  const edge = page.locator('.fedge.down');
  await expect(edge).toHaveCount(1);
  await expect(edge).toHaveText(/↓ \d/);
  await expect(edge).toHaveAttribute('title', /below the visible area/);
  await expect(page.locator('svg.fpath polyline.over.dash').first()).toBeAttached();
  await edge.click();
  await expect(page.locator('tr.row.flash')).toHaveCount(1);                           // it goes to the row of the first hidden stop
  await expect(page.locator('tr.row.flash')).toHaveCount(0);                           // (the flash lasts a moment)
  const labels = await stops.allTextContents();
  expect(labels[0]).toBe('1');                                                        // in tab order

  // a numbered stop selects its row in the list and highlights the element
  await stops.first().click();
  await expect(page.locator('tr.row.flash')).toHaveCount(1);
  await expect(page.locator('.bx.focus')).toHaveCount(1);

  // the same switch takes the line away (the numbers stay), and the numbers only exist on the focus order tab
  await page.getByRole('button', { name: 'Hide focus path' }).click();
  await expect(page.locator('svg.fpath')).toHaveCount(0);
  expect(await stops.count()).toBe(n);
  await page.getByRole('button', { name: 'Show focus path' }).click();
  await page.getByRole('tab', { name: /New findings/ }).click();
  await expect(page.getByPlaceholder(/Search group/)).toHaveValue('zzz');          // and each search keeps its own text
  await expect(stops).toHaveCount(0);
});

test('viewer: the findings are a tree (group, category, audit): violations first, informative last and folded; a Tree / List switch; the selection opens its branch', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout } = await audit(`${baseURL}/boxes-demo.html`, ['--audits', 'v-empty-buttons,v-missing-alt,i-language,i-touch-targets', '-s', '--boxes']);
  await openReport(page, stdout, 1);
  const groups = page.locator('tr.node.group .nodebtn');
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(0)).toContainText('Violations & Warnings');
  await expect(groups.nth(1)).toContainText('Informative & Structure');          // last
  await expect(groups.nth(0)).toHaveAttribute('aria-expanded', 'true');
  await expect(groups.nth(1)).toHaveAttribute('aria-expanded', 'false');         // the informative notes start folded
  // the categories are in the order of the extension: Images & Media before Forms & Controls
  const cats = page.locator('tr.node.cat .nodebtn .nm');
  await expect(cats).toHaveText(['Images & Media', 'Forms & Controls']);
  await expect(page.locator('tr.node.group', { hasText: 'Violations & Warnings' }).locator('.chip')).not.toHaveCount(0);   // how bad it is, folded or not
  await groups.nth(1).click();
  await expect(groups.nth(1)).toHaveAttribute('aria-expanded', 'true');
  await expect(cats).toHaveText(['Images & Media', 'Forms & Controls', 'Structure & Document', 'Forms & Controls']);

  // fold everything and open it again
  await page.getByRole('button', { name: 'Collapse all' }).click();
  await expect(page.locator('tr.row')).toHaveCount(0);
  await expect(page.locator('tr.node')).toHaveCount(2);
  await page.getByRole('button', { name: 'Expand all' }).click();
  expect(await page.locator('tr.row').count()).toBeGreaterThan(2);

  // a search or a severity filter opens the branches again, even after Collapse all, and only the matches are listed
  await page.getByRole('button', { name: 'Collapse all' }).click();
  await page.getByPlaceholder(/Search (group|selector)/).fill('Empty Button');
  await expect(page.locator('tr.node.cat .nodebtn .nm')).toHaveText(['Forms & Controls']);
  await expect(page.locator('tr.row').first()).toBeVisible();
  await page.getByPlaceholder(/Search (group|selector)/).fill('');
  await page.getByRole('button', { name: 'Expand all' }).click();

  // a box clicked on the screenshot selects its row, even when its branch is folded
  await page.getByRole('button', { name: 'Collapse all' }).click();
  await page.getByRole('button', { name: 'Show all boxes' }).click();
  await page.locator('.bx.all').last().click();
  await expect(page.locator('tr.row.sel').first()).toBeVisible();
  await expect(page.locator('#ipanel')).toBeVisible();

  // the flat list is still there
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page.locator('tr.node')).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Audit' })).toBeVisible();
  await page.getByRole('button', { name: 'Tree', exact: true }).click();
  await expect(page.locator('tr.node.group')).toHaveCount(2);
});

test('viewer: the timeline column can be resized with the mouse or the keyboard, and goes back to its width', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout } = await audit(`${baseURL}/good.html`);
  await openReport(page, stdout, 1);
  const side = page.locator('aside');
  const split = page.getByRole('separator', { name: /Resize the steps timeline/ });
  const width = async () => Math.round((await side.boundingBox()).width);
  expect(await width()).toBe(320);                                                   // the default is what it always was
  const box = await split.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 200, { steps: 4 });
  await page.mouse.up();
  expect(await width()).toBeGreaterThan(440);
  await split.focus();
  await page.keyboard.press('ArrowLeft');
  expect(await width()).toBeGreaterThan(400);
  const b2 = await split.boundingBox();
  await page.mouse.move(b2.x + 3, b2.y + 200);
  await page.mouse.down(); await page.mouse.move(0, b2.y + 200, { steps: 4 }); await page.mouse.up();
  expect(await width()).toBe(220);                                                   // never smaller than the minimum
  await split.dblclick();
  expect(await width()).toBe(320);
});

test('viewer: a resolved finding can be looked at in the step where it was last on the page, and shows a picture of where it was', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout } = await audit(`${baseURL}/resolve-demo.html`, ['--audits', 'v-empty-buttons', '-s', '--boxes', '--step', 'click::#fix', '--step', 'wait::100']);
  await openReport(page, stdout, 3);
  await page.locator('button.step').nth(1).click();                                  // step 2: the empty button is gone
  await page.locator('button.tab.resolved').click();
  const row = page.locator('tr.row').first();
  await expect(row).toContainText('#gone');

  // expanded, the row shows a picture of where it was (the screenshot of step 1, cropped; the report is not asked for anything new)
  await row.click();
  const thumb = page.locator('button.thumb');
  await expect(thumb).toBeVisible();
  await expect(thumb.locator('.bx')).toHaveCount(1);
  await expect(page.getByText(/Last seen at step 1, resolved at step 2/).first()).toBeVisible();

  // the button of the row goes to step 1, on the row, with the element highlighted
  await page.getByRole('button', { name: /Go to step 1, where #gone was last on the page/ }).click();
  await expect(page.locator('button.step[aria-current="true"]')).toContainText('navigate');
  await expect(page.locator('.returnbar')).toContainText('You are at step 1');
  await expect(page.locator('.returnbar')).toContainText('resolved at step 2');
  await expect(page.locator('.bx.focus')).toHaveCount(1);
  await expect(page.locator('.bx.focus')).toHaveAttribute('style', 'left:11.71875%;top:11.25%;width:6.25%;height:3.75%');   // [150, 90, 80, 30] of 1280 x 800
  await expect(page.locator('tr.row.flash')).toContainText('#gone');

  // and the bar takes you back to the resolved list of step 2
  await page.getByRole('button', { name: 'Back to step 2' }).click();
  await expect(page.locator('button.step[aria-current="true"]')).toContainText('#fix');
  await expect(page.locator('button.tab.resolved')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.returnbar')).toHaveCount(0);

  // the thumbnail also goes there; the bar goes away when you pick another step by hand
  await page.locator('tr.row').first().click();
  await page.locator('button.thumb').click();
  await expect(page.locator('.returnbar')).toBeVisible();
  await page.locator('button.step').nth(2).click();
  await expect(page.locator('.returnbar')).toHaveCount(0);
});

test('viewer: an expanded row shows a picture of where its element is (a crop; the whole screenshot with an arrow when it is off the screen)', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout } = await audit(`${baseURL}/boxes-demo.html`, ['--audits', 'v-empty-buttons,v-empty-links,v-missing-alt', '-s', '--boxes']);
  await openReport(page, stdout, 1);
  // on the screenshot: a crop with the element marked, and a click shows it on the large screenshot
  await page.locator('tr.row', { hasText: '#big' }).click();
  const thumb = page.locator('tr.detail button.thumb');
  await expect(thumb).toHaveCount(1);
  await expect(thumb.locator('.bx')).toHaveCount(1);
  await expect(page.getByText('On the screenshot of step 1.')).toBeVisible();
  await thumb.click();
  await expect(page.locator('#overlay .bx.focus')).toHaveCount(1);
  // zero-size: a small square marker in the crop
  await page.locator('tr.row', { hasText: '#zero' }).click();
  await expect(page.locator('tr.detail button.thumb .bx.pt')).toHaveCount(1);
  // far below the fold: the edge of the screenshot, a striped area for what lies beyond it, and the distance (nothing to click: there is nothing to show)
  await page.locator('tr.row', { hasText: '#below' }).click();
  await expect(page.locator('tr.detail .thumb.static')).toHaveCount(1);
  await expect(page.locator('tr.detail .thumb.static .beyond-label')).toHaveText('↓ 1,220 px below');
  await expect(page.locator('tr.detail div.thumb.static')).toHaveCount(1);                 // a plain box, not a button
  await expect(page.getByText(/below the visible area \(about 1,220 px\)/)).toBeVisible();
});

test('viewer: a report without boxes has no target buttons and nothing to draw on', { tag: '@viewer' }, async ({ page, baseURL }) => {
  const { stdout } = await audit(`${baseURL}/boxes-demo.html`, ['--audits', 'v-empty-buttons,v-empty-links,v-missing-alt', '-s']);
  await openReport(page, stdout, 1);
  await expect(page.locator('tr.row').first()).toBeVisible();
  await expect(page.locator('button.locate')).toHaveCount(0);
  await expect(page.locator('#overlay')).toHaveCount(0);
});

test('viewer: the theme button shows the current choice and cycles Auto, Light, Dark', { tag: '@viewer' }, async ({ page }) => {
  await page.goto(viewerUrl);
  const btn = page.locator('#themeBtn');
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme || 'auto');
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* blocked */ } });
  await page.reload();
  await expect(btn).toHaveText('Theme: Auto');
  expect(await theme()).toBe('auto');
  await expect(btn).toHaveAttribute('title', /Auto \(follows your system\).*Click for Light/);
  await btn.click();
  await expect(btn).toHaveText('Theme: Light');
  expect(await theme()).toBe('light');
  await btn.click();
  await expect(btn).toHaveText('Theme: Dark');
  expect(await theme()).toBe('dark');
  await btn.click();
  await expect(btn).toHaveText('Theme: Auto');
  expect(await theme()).toBe('auto');
});

// The promo screenshots of the viewer (documentation) on a realistic storefront: step 2 reveals two defects, step 3 one more.
test.describe('viewer: the focus-order tab on a storefront', () => {
  test.use({ viewport: { width: 1400, height: 1165 }, deviceScaleFactor: 2 });

  test('the full tab sequence of each step, and the findings that arrive with it', { tag: '@viewer' }, async ({ page, baseURL }, testInfo) => {
    const shot = async (name) => testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
    const { stdout } = await audit(`${baseURL}/focus-demo.html`, [
      '-s', '--audits', 'i-focus-order,v-empty-buttons,v-missing-alt,v-empty-links', '--step', 'click::#show-more', '--step', 'click::#get-started',
    ]);
    await page.goto(viewerUrl);
    await page.setInputFiles('#fileInput', { name: 'report.json', mimeType: 'application/json', buffer: Buffer.from(stdout) });
    const steps = page.locator('button.step'); const mapTab = page.locator('button.tab.map');
    const findingsTab = page.locator('button.tab.new'); const rows = page.locator('#tableHost tbody tr');

    await expect(steps).toHaveCount(3);
    await expect(page.locator('#main img').first()).toBeVisible();
    await expect(page.locator('#tabBody')).not.toContainText(/Empty Button|Missing Alt|Empty Link|v-empty-buttons|v-missing-alt|v-empty-links/);
    await expect(mapTab.locator('.count')).toHaveText('14');
    await mapTab.click();
    await expect(rows).toHaveCount(14);
    await expect(rows.first()).toContainText('#logo');
    await expect(rows.last()).toContainText('#subscribe');
    await shot('viewer-demo-step-1-focus-order');

    await steps.nth(1).click();
    await findingsTab.click();
    await expect(page.locator('#tabBody')).toContainText(/Empty Button|v-empty-buttons/);
    await expect(page.locator('#tabBody')).toContainText(/Missing Alt|v-missing-alt/);
    await expect(page.locator('#tabBody')).not.toContainText(/Empty Link|v-empty-links/);
    await shot('viewer-demo-step-2-new-findings');
    await mapTab.click();
    await expect(rows).toHaveCount(16);
    await expect(page.locator('#tableHost')).toContainText('#wishlist');
    await shot('viewer-demo-step-2-focus-order');

    await steps.nth(2).click();
    await findingsTab.click();
    await expect(page.locator('#tabBody')).toContainText(/Empty Link|v-empty-links/);
    await expect(page.locator('#tabBody')).not.toContainText(/Empty Button|Missing Alt|v-empty-buttons|v-missing-alt/);
    await mapTab.click();
    await expect(rows).toHaveCount(18);
    await expect(rows.nth(11)).toContainText('#arrivals-icon');
    await shot('viewer-demo-step-3-focus-order');
  });
});
