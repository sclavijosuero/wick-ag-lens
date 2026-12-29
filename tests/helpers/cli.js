const { execFile } = require('child_process');
const { test } = require('@playwright/test');
const path = require('path');
const { cliEntry, pkgDir } = require('./paths');
// A report is in format 2 (element_table, see cli/report-format.cjs). Tests that check what was found read it through expand(),
// which gives the old layout back (selector, htmlSnippet, issueText, legend on each element). `raw` is what the CLI printed.
const { expand } = require(path.join(pkgDir, 'report-format.cjs'));

// The CLI prints the JSON report on stdout (progress lines go to stderr). Files saved by 3.0.0 have "[Audit] ..."
// lines in front of the JSON, so this still reads from the first line that is exactly "{".
function extractJson(stdout) {
  const start = stdout.search(/^\{$/m);
  if (start === -1) throw new Error(`No JSON found in CLI output:\n${stdout}`);
  return JSON.parse(stdout.slice(start));
}

function exec(args, timeout) {
  return new Promise((resolve) => {
    execFile(process.execPath, [cliEntry, ...args],
      { cwd: pkgDir, timeout, maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => resolve({
        code: error ? (error.code ?? 1) : 0, stdout, stderr,
      }));
  });
}

// Shown as a step in the Playwright UI / HTML report, with the full output attached.
function runCli(args, { timeout = 80_000 } = {}) {
  return test.step(`wick-ag-lens ${args.join(' ')}`, async () => {
    const res = await exec(args, timeout);
    const info = test.info();
    await info.attach('cli-command', { body: `wick-ag-lens ${args.join(' ')}\nexit code: ${res.code}`, contentType: 'text/plain' });
    await info.attach('cli-stdout', { body: res.stdout || '(empty)', contentType: 'text/plain' });
    if (res.stderr) await info.attach('cli-stderr', { body: res.stderr, contentType: 'text/plain' });
    return res;
  });
}

async function audit(url, extraArgs = []) {
  const res = await runCli(['audit', url, ...extraArgs]);
  if (res.code !== 0) throw new Error(`CLI exited ${res.code}\n${res.stderr}\n${res.stdout}`);
  const raw = extractJson(res.stdout);
  return { ...res, raw, report: expand(raw) };
}

// Flatten an audit step's findings into [{auditId, severity, elements, ...}]
function findingsOf(step) {
  return Object.values(step.new_findings || {})
    .flatMap((groups) => Object.values(groups).flat());
}
const idsOf = (step) => findingsOf(step).map((f) => f.auditId);

// Selectors reported for one audit in a step's findings
const selectorsFor = (step, auditId) =>
  findingsOf(step).filter((f) => f.auditId === auditId).flatMap((f) => f.elements.map((e) => e.selector));

// Elements of the focus-order state map for a step
const focusMap = (step) => step.page_state_maps?.focus_order?.elements ?? [];

// Decodes every step's screenshot_base64, checks it is a real JPEG, and attaches it to the
// current test (Attachments tab in the Playwright UI / HTML report). Returns the decoded buffers.
async function attachScreenshots(report, prefix = 'page') {
  const info = test.info();
  const buffers = [];
  for (const step of report.audit_trail) {
    if (!step.screenshot_base64) continue;
    const buf = Buffer.from(step.screenshot_base64, 'base64');
    buffers.push(buf);
    await info.attach(`${prefix}-step-${step.step}`, { body: buf, contentType: 'image/jpeg' });
  }
  return buffers;
}
const isJpeg = (buf) => buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

module.exports = { runCli, audit, extractJson, findingsOf, idsOf, selectorsFor, focusMap, attachScreenshots, isJpeg };
