// When is the page ready to be audited after a step? The scanner (cli/scanner.js, waitForSettle) audits when, for 1.25 s in a row,
// no relevant DOM change happened and no network request was in flight, and never waits longer than its cap. These tests drive the
// scanner directly (the CLI and the MCP server both use it) against tests/fixtures/pages/settle-demo.html, where every image
// added without alt text is a finding that says WHEN the audit ran.
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');
const { pkgDir } = require('../helpers/paths');
const { selectorsFor } = require('../helpers/cli');

test.describe.configure({ timeout: 120_000 });

async function withScanner(baseURL, fn) {
  const { WICKScanner, SETTLE_QUIET_MS } = await import(pathToFileURL(path.join(pkgDir, 'scanner.js')).href);
  const scanner = new WICKScanner();
  await scanner.init({});
  try {
    const filters = { requestedAudits: ['v-missing-alt'] };
    await scanner.runBaseline(`${baseURL}/settle-demo.html`, filters);
    const step = async (target) => {
      const t0 = Date.now();
      const result = await scanner.interactAndAudit({ action: 'click', target }, filters);
      return { result, ms: Date.now() - t0 };
    };
    return await fn({ step, SETTLE_QUIET_MS });
  } finally {
    await scanner.close();
  }
}

test('settle: a step that changes nothing is audited after the quiet window, not after a fixed 2.5 s', { tag: '@cli' }, async ({ baseURL }) => {
  await withScanner(baseURL, async ({ step, SETTLE_QUIET_MS }) => {
    expect(SETTLE_QUIET_MS).toBe(1250);
    const { result, ms } = await step('#nothing');
    expect(ms).toBeGreaterThanOrEqual(SETTLE_QUIET_MS);    // it did wait for the quiet window
    expect(ms).toBeLessThan(2200);                         // the old fixed wait was 2.5 s
    expect(selectorsFor(result, 'v-missing-alt')).toEqual([]);
  });
});

test('settle: a request in flight is waited for, even when the DOM does not change for longer than the quiet window', { tag: '@cli' }, async ({ baseURL }) => {
  await withScanner(baseURL, async ({ step }) => {
    // /delay/1800 answers after 1.8 s, and the image is added only then: a 1.25 s quiet window alone would audit too early
    const { result, ms } = await step('#fetch');
    expect(selectorsFor(result, 'v-missing-alt')).toEqual(['#from-fetch']);
    expect(ms).toBeGreaterThanOrEqual(1800);               // it waited for the answer (without the request check the audit would run at 1.25 s)
    expect(ms).toBeLessThan(3500);                         // and the cap (2.5 s after the action) still ends the wait
  });
});

test('settle: changes that keep arriving less than the quiet window apart restart it, so the last one is audited too', { tag: '@cli' }, async ({ baseURL }) => {
  await withScanner(baseURL, async ({ step }) => {
    const { result } = await step('#staged');              // images at 0 s, 0.9 s and 1.8 s
    expect(selectorsFor(result, 'v-missing-alt').sort()).toEqual(['#s1', '#s2', '#s3']);
  });
});

test('settle: a page that never goes quiet is audited at the cap, it does not hang', { tag: '@cli' }, async ({ baseURL }) => {
  await withScanner(baseURL, async ({ step }) => {
    await step('#forever');                                // starts an attribute change every 100 ms, for ever
    const { result, ms } = await step('#nothing');         // a page that is still changing: audited when the 2.5 s cap is reached
    expect(ms).toBeGreaterThanOrEqual(2400);
    expect(ms).toBeLessThan(4500);
    expect(result.step).toBeGreaterThan(1);
  });
});
