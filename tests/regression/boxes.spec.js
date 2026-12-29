// Element boxes (--boxes / includeBoxes): where every element the audits return is on the screenshot, in CSS pixels of the top page.
// tests/fixtures/pages/boxes-demo.html places each element at a known pixel position, so the expected boxes are exact: a normal box,
// a zero-size element (it keeps its x and y), a very small one, one far below the fold, and one inside an iframe.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { runCli } = require('../helpers/cli');
const { connectMcp, callTool } = require('../helpers/mcp');
const { pkgDir } = require('../helpers/paths');
const { expand } = require(path.join(pkgDir, 'report-format.cjs'));

const AUDITS = ['--audits', 'v-empty-buttons,v-empty-links,v-missing-alt'];

// { '#id': [x, y, w, h] } of a step, from the expanded layout
const boxesOf = (step) => Object.fromEntries((step.element_boxes || []).map((b) => [b.selector, b.box]));

const EXPECTED = {
  '#big': [100, 50, 120, 40],
  '#zero': [300, 60, 0, 0],
  '#tiny': [400, 60, 2, 2],
  '#below': [100, 2000, 120, 40],
  '#inframe': [525, 235, 60, 20],
};

test('boxes: every returned element gets its [x, y, width, height]; a zero-size element keeps its position; frames add their offset', { tag: '@cli' }, async ({ baseURL }, testInfo) => {
  const file = testInfo.outputPath('out', 'boxes.json');
  expect((await runCli(['audit', `${baseURL}/boxes-demo.html`, ...AUDITS, '-s', '--boxes', '-o', file])).code).toBe(0);
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const step = raw.audit_trail[0];

  expect(step.viewport).toEqual({ width: 1280, height: 800 });
  expect(boxesOf(expand(raw).audit_trail[0])).toMatchObject(EXPECTED);

  // in the report: one entry per element, by its element_table id
  for (const id of Object.keys(step.boxes)) expect(raw.element_table[id], id).toBeTruthy();
  expect(JSON.stringify(step)).not.toContain('"element_boxes"');       // the array is the expanded layout only
  expect(JSON.stringify(raw.audit_trail)).not.toMatch(/"box"/);        // and no finding carries a box of its own

  // nothing is lost: expanding and encoding again gives the same report
  const { encodeReport, ElementTable } = require(path.join(pkgDir, 'report-format.cjs'));
  expect(encodeReport(expand(raw), new ElementTable())).toEqual(raw);
});

test('boxes: off by default, and with no effect without a screenshot', { tag: '@cli' }, async ({ baseURL }, testInfo) => {
  const plain = await runCli(['audit', `${baseURL}/boxes-demo.html`, ...AUDITS, '-s']);
  expect(plain.code).toBe(0);
  expect(plain.stdout).not.toMatch(/"boxes"|"viewport"/);

  const noShot = await runCli(['audit', `${baseURL}/boxes-demo.html`, ...AUDITS, '--boxes']);
  expect(noShot.code).toBe(0);
  expect(noShot.stdout).not.toMatch(/"boxes"|"viewport"/);
  expect(noShot.stderr).toContain('--boxes has no effect without -s');
});

test('boxes: a later step lists the boxes of everything on the page, the findings that persist included', { tag: '@cli' }, async ({ baseURL }, testInfo) => {
  const file = testInfo.outputPath('out', 'boxes-steps.json');
  expect((await runCli(['audit', `${baseURL}/boxes-demo.html`, ...AUDITS, '-s', '--boxes', '--step', 'wait::100', '-o', file])).code).toBe(0);
  const steps = expand(JSON.parse(fs.readFileSync(file, 'utf8'))).audit_trail;
  expect(boxesOf(steps[1])).toMatchObject(EXPECTED);          // step 2 reports no new finding, yet every element still has its box
  expect(Object.keys(steps[1].new_findings)).toHaveLength(0);
});

test('boxes (MCP): includeBoxes needs includeScreenshot, and shows in the full JSON', { tag: '@mcp' }, async ({ baseURL }) => {
  const client = await connectMcp();
  try {
    const url = `${baseURL}/boxes-demo.html`;
    const requestedAudits = ['v-empty-buttons', 'v-empty-links', 'v-missing-alt'];
    const both = await callTool(client, 'audit_baseline', { url, requestedAudits, includeScreenshot: true, includeBoxes: true, full: true });
    expect(both.isError, both.text).toBe(false);
    expect(boxesOf(both.json.audit_trail[0])).toMatchObject(EXPECTED);
    expect(both.json.audit_trail[0].viewport).toEqual({ width: 1280, height: 800 });

    const noShot = await callTool(client, 'audit_baseline', { url, requestedAudits, includeBoxes: true, full: true });
    expect(noShot.json.audit_trail[0].element_boxes).toBeUndefined();

    const shotOnly = await callTool(client, 'audit_baseline', { url, requestedAudits, includeScreenshot: true, full: true });
    expect(shotOnly.json.audit_trail[0].element_boxes).toBeUndefined();
  } finally { await client.close(); }
});

// Nested same-origin frames and shadow roots (tests/fixtures/pages/nested-boxes-demo.html): the top page has a shadow root, the first frame
// (border and padding) has one and holds a second frame (border and padding), which has a shadow root inside a shadow root. The reference
// positions come from Playwright itself (locators pierce open shadow roots, and boundingBox() is relative to the top page), so the report
// is checked against the browser and not against numbers typed by hand.
test('boxes: elements in nested frames and in (nested) shadow roots are placed in the coordinates of the top page', { tag: '@cli' }, async ({ baseURL, page }, testInfo) => {
  const url = `${baseURL}/nested-boxes-demo.html`;
  const file = testInfo.outputPath('out', 'nested.json');
  expect((await runCli(['audit', url, '--audits', 'v-empty-buttons,v-empty-links', '-s', '--boxes', '-o', file])).code).toBe(0);
  const step = expand(JSON.parse(fs.readFileSync(file, 'utf8'))).audit_trail[0];
  const reported = {};
  for (const b of step.element_boxes) { const id = /\bid="([^"]+)"/.exec(b.htmlSnippet || '')?.[1]; if (id) reported[id] = b.box; }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  const a = page.frameLocator('#frame-a'), b = a.frameLocator('#frame-b');
  const where = {                                                                  // id -> where the browser says it is
    'top-light': page.locator('#top-light'),            // top page
    'top-shadow': page.locator('#top-shadow'),          // top page, inside a shadow root
    'a-light': a.locator('#a-light'),                   // first frame
    'a-shadow': a.locator('#a-shadow'),                 // first frame, inside a shadow root
    'b-light': b.locator('#b-light'),                   // second frame (a frame inside a frame)
    'b-zero': b.locator('#b-zero'),                     // second frame, zero size
    'b-shadow': b.locator('#b-shadow'),                 // second frame, inside a shadow root
    'b-deep': b.locator('#b-deep'),                     // second frame, inside a shadow root inside a shadow root
  };
  for (const [id, locator] of Object.entries(where)) {
    expect(reported[id], `${id} has a box in the report`).toBeTruthy();
    const truth = await locator.boundingBox();
    expect(truth, `${id} is on the page`).toBeTruthy();
    const expected = [truth.x, truth.y, truth.width, truth.height].map(Math.round);
    for (let i = 0; i < 4; i++) expect(Math.abs(reported[id][i] - expected[i]), `${id} [${reported[id]}] against the browser [${expected}]`).toBeLessThanOrEqual(1);
  }
  // a sanity check that it is not all in one place: the deepest element is well inside the second frame, far from the top left corner
  expect(reported['b-deep'][0]).toBeGreaterThan(200);
  expect(reported['b-deep'][1]).toBeGreaterThan(300);
});
