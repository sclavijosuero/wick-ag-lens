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
