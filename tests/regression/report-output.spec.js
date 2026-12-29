// Where the report goes and what a short view of it keeps: stdout is pure JSON, a failed step keeps the steps before
// it, --output saves the full file and prints a summary, `summary` reads a saved file, and the MCP compact replies.
// A summary must never lose what has to be fixed: every new finding keeps its audit id and all of its selectors.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { runCli, audit, selectorsFor } = require('../helpers/cli');
const { connectMcp, callTool } = require('../helpers/mcp');
const { mcpEntry, pkgDir } = require('../helpers/paths');
const { expand, encodeReport, ElementTable } = require(path.join(pkgDir, 'report-format.cjs'));   // format 2 -> the old layout, see cli/report-format.cjs

const AUDITS = ['--audits', 'v-empty-buttons,v-missing-alt'];

test.describe('report output', () => {
  test('CLI: stdout is pure JSON and the progress lines go to stderr', { tag: '@cli' }, async ({ baseURL }) => {
    const { stdout, stderr } = await audit(`${baseURL}/focus-demo.html`, AUDITS);
    expect(() => JSON.parse(stdout)).not.toThrow();
    expect(stdout).not.toContain('[Audit]');
    expect(stderr).toContain('[Audit] Preparing scan');
  });

  test('CLI: a failed step keeps the steps before it, records the error and exits 1', { tag: '@cli' }, async ({ baseURL }) => {
    const res = await runCli(['audit', `${baseURL}/focus-demo.html`, ...AUDITS,
      '--step', 'click::#show-more', '--step', 'wait::#does-not-exist', '--step', 'click::#get-started'], { timeout: 120_000 });
    expect(res.code).toBe(1);
    const report = expand(JSON.parse(res.stdout));
    expect(report.audit_trail.map((s) => s.step)).toEqual([1, 2]);
    expect(selectorsFor(report.audit_trail[1], 'v-empty-buttons')).toEqual(['#wishlist']);
    expect(report.error).toMatchObject({ step: 3, stage: 'step', interaction: { action: 'wait', selector: '#does-not-exist' } });
    expect(report.error.message).toBeTruthy();
    expect(res.stderr).toContain('[Audit] Step 3 failed');
  });

  test('CLI: --output saves the full report and prints a summary with every selector; summary --audit gives snippet and fix', { tag: '@cli' }, async ({ baseURL }, testInfo) => {
    const file = testInfo.outputPath('out', 'report.json');
    const res = await runCli(['audit', `${baseURL}/focus-demo.html`, ...AUDITS, '--step', 'click::#show-more', '--output', file]);
    expect(res.code).toBe(0);
    const full = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(full.audit_trail).toHaveLength(2);
    expect(res.stdout).not.toContain('"audit_trail"');
    expect(res.stdout).toMatch(/Step 2: click #show-more/);
    expect(res.stdout).toMatch(/v-empty-buttons\s+\(1\)\s+#wishlist/);
    expect(res.stdout).toMatch(/v-missing-alt\s+\(1\)\s+#promo/);
    expect(res.stdout.length).toBeLessThan(fs.statSync(file).size);

    // the summary command gives the same view of the saved file, and also reads files saved by 3.0.0 (log lines first)
    const old = testInfo.outputPath('old-report.json');
    fs.writeFileSync(old, `[Audit] Preparing scan on x at 1280x800...\n${fs.readFileSync(file, 'utf8')}`);
    const again = await runCli(['summary', old]);
    expect(again.code).toBe(0);
    expect(again.stdout).toMatch(/v-empty-buttons\s+\(1\)\s+#wishlist/);

    const details = await runCli(['summary', file, '--audit', 'v-empty-buttons']);
    expect(details.stdout).toContain('#wishlist');
    expect(details.stdout).toMatch(/html:\s+<button/);
    expect(details.stdout).toMatch(/^Fix:/m);

    const json = JSON.parse((await runCli(['summary', file, '--json'])).stdout);
    expect(json.audit_trail[1].new.find((f) => f.auditId === 'v-empty-buttons').selectors).toEqual(['#wishlist']);

    const unknown = await runCli(['summary', file, '--audit', 'v-empty-buton']);
    expect(unknown.code).not.toBe(0);
    expect(unknown.stderr).toContain('did you mean');
  });

  test('CLI: the report is in format 2 (one element_table, findings that point to it), the same on stdout and in --output files', { tag: '@cli' }, async ({ baseURL }, testInfo) => {
    const file = testInfo.outputPath('out', 'format2.json');
    const args = [`${baseURL}/focus-demo.html`, ...AUDITS, '--step', 'click::#show-more'];
    const printed = await audit(args[0], args.slice(1));
    const saved = await runCli(['audit', ...args, '--output', file]);
    expect(saved.code).toBe(0);
    const fromFile = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const raw of [printed.raw, fromFile]) {
      expect(raw.report_format).toBe(2);
      const text = JSON.stringify(raw.audit_trail);
      expect(text).not.toMatch(/"(htmlSnippet|issueText|legend)"/);   // the old element keys are gone from the steps
      // every "el" points into the table, and every table entry is used by a finding
      const used = new Set([...text.matchAll(/"el":"(e\d+)"/g)].map((m) => m[1]));
      expect(used.size).toBeGreaterThan(0);
      for (const id of used) expect(raw.element_table[id], id).toEqual({ sel: expect.any(String), html: expect.any(String) });
      expect([...used].sort()).toEqual(Object.keys(raw.element_table).sort());
    }
    // nothing is lost: expand() gives the old layout back, with the same findings
    const old = expand(fromFile);
    expect(old.report_format).toBeUndefined();
    expect(old.element_table).toBeUndefined();
    expect(selectorsFor(old.audit_trail[1], 'v-empty-buttons')).toEqual(['#wishlist']);
    for (const f of old.audit_trail.flatMap((s) => Object.values(s.new_findings).flatMap((g) => Object.values(g).flat()))) {
      for (const e of f.elements) expect(Object.keys(e)).toEqual(['selector', 'htmlSnippet', 'issueText', 'legend']);
    }
    // encoding the old layout again gives the same report (the ids come from the order the elements first appear in)
    expect(encodeReport(old, new ElementTable())).toEqual(fromFile);

    // each distinct element is written once: on a real page the file is much smaller than the old layout of the same report
    // (a very small page can come out a little bigger, because the table has a fixed cost)
    const big = testInfo.outputPath('out', 'coverage.json');
    expect((await runCli(['audit', `${baseURL}/coverage.html`, '--step', 'click::#blank-alt', '--step', 'click::#blank-alt', '--output', big], { timeout: 120_000 })).code).toBe(0);
    expect(fs.statSync(big).size).toBeLessThan(Buffer.byteLength(JSON.stringify(expand(JSON.parse(fs.readFileSync(big, 'utf8'))))) * 0.85);

    // a file in the old layout (3.1.0 and earlier) and one in format 2 give exactly the same summary
    const oldFile = testInfo.outputPath('old-layout.json');
    fs.writeFileSync(oldFile, JSON.stringify(old));
    expect((await runCli(['summary', file])).stdout).toBe((await runCli(['summary', oldFile])).stdout);
    const ids = 'v-empty-buttons,v-missing-alt';
    expect((await runCli(['summary', file, '--audit', ids])).stdout).toBe((await runCli(['summary', oldFile, '--audit', ids])).stdout);
    expect((await runCli(['summary', file, '--json'])).stdout).toBe((await runCli(['summary', oldFile, '--json'])).stdout);
  });

  test('CLI: an identical screenshot is stored once (screenshot_table); expand() gives every step its image back; the default JPEG quality is 50', { tag: '@cli' }, async ({ baseURL }, testInfo) => {
    // baseline, a wait (nothing changes), a click that changes the page, then two waits (nothing changes): 5 steps, 2 distinct images
    const steps = ['--step', 'wait::300', '--step', 'click::#show-more', '--step', 'wait::300', '--step', 'wait::300'];
    const file = testInfo.outputPath('out', 'dedupe.json');
    expect((await runCli(['audit', `${baseURL}/focus-demo.html`, ...AUDITS, ...steps, '-s', '--output', file], { timeout: 120_000 })).code).toBe(0);
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(raw.audit_trail.map((s) => s.screenshot)).toEqual(['s1', 's1', 's2', 's2', 's2']);
    expect(Object.keys(raw.screenshot_table)).toEqual(['s1', 's2']);
    expect(JSON.stringify(raw.audit_trail)).not.toContain('screenshot_base64');   // the image lives in the table only

    const old = expand(raw);
    expect(old.screenshot_table).toBeUndefined();
    expect(old.audit_trail.every((s) => /^\/9j\//.test(s.screenshot_base64))).toBe(true);
    expect(old.audit_trail[1].screenshot_base64).toBe(old.audit_trail[0].screenshot_base64);   // same image, step 1 and 2
    expect(old.audit_trail[2].screenshot_base64).not.toBe(old.audit_trail[1].screenshot_base64);
    expect(encodeReport(old, new ElementTable())).toEqual(raw);                                 // and back again, nothing lost
    expect(fs.statSync(file).size).toBeLessThan(Buffer.byteLength(JSON.stringify(old)) * 0.8);  // three duplicates of the image are gone

    // no screenshots: no table and no key
    const plain = await audit(`${baseURL}/focus-demo.html`, AUDITS);
    expect(plain.raw.screenshot_table).toBeUndefined();
    expect(JSON.stringify(plain.raw.audit_trail)).not.toMatch(/"screenshot"/);

    // the default quality is 50 (documented in --help), and -q still sets it
    expect((await runCli(['audit', '--help'])).stdout).toContain('defaults to 50');
    const sizeAt = async (q) => {
      const r = await audit(`${baseURL}/focus-demo.html`, [...AUDITS, '-s', ...(q ? ['-q', String(q)] : [])]);
      return r.report.audit_trail[0].screenshot_base64.length;
    };
    const [byDefault, high, low] = [await sizeAt(), await sizeAt(95), await sizeAt(20)];
    expect(high).toBeGreaterThan(byDefault);
    expect(low).toBeLessThan(byDefault);
  });

  test('CLI: summary --audit takes globs and ! exclusions; a pattern leaves out audits with no findings', { tag: '@cli' }, async ({ baseURL }, testInfo) => {
    const file = testInfo.outputPath('out', 'pattern.json');
    expect((await runCli(['audit', `${baseURL}/focus-demo.html`, ...AUDITS, '--step', 'click::#show-more', '--output', file])).code).toBe(0);

    const globbed = await runCli(['summary', file, '--audit', 'v-*']);
    expect(globbed.code).toBe(0);
    expect(globbed.stdout).toContain('v-empty-buttons');
    expect(globbed.stdout).toContain('v-missing-alt');
    expect(globbed.stdout).not.toContain('no findings');   // the other violation audits did not run or found nothing: left out

    const excluded = await runCli(['summary', file, '--audit', 'v-*,!v-missing-alt']);
    expect(excluded.stdout).toContain('v-empty-buttons');
    expect(excluded.stdout).not.toContain('v-missing-alt:');

    // an exact id with nothing to show still says so; a pattern with nothing to show says it once
    expect((await runCli(['summary', file, '--audit', 'v-doc-title'])).stdout).toContain('no findings in this report');
    expect((await runCli(['summary', file, '--audit', 'i-touch-*'])).stdout).toMatch(/^No findings for i-touch-\*/);

    const bad = await runCli(['summary', file, '--audit', 'x-*']);
    expect(bad.code).not.toBe(0);
    expect(bad.stderr).toContain('No audit matches: x-*');
  });

  test('MCP: get_audit_trail auditId takes patterns; a mistake in the arguments is a short error, with no stack', { tag: '@mcp' }, async ({ baseURL }) => {
    const client = await connectMcp();
    try {
      const noBaseline = await callTool(client, 'interact_and_diff', { action: 'wait', target: '1' });
      expect(noBaseline.isError).toBe(true);
      expect(noBaseline.text).toContain("run 'audit_baseline' first");
      expect(noBaseline.text).not.toMatch(/\n\s+at /);

      const audits = ['v-empty-buttons', 'v-missing-alt'];
      expect((await callTool(client, 'audit_baseline', { url: `${baseURL}/focus-demo.html`, requestedAudits: ['v-*', '!v-missing-alt'] })).isError).toBe(false);
      const globbed = await callTool(client, 'get_audit_trail', { auditId: 'v-*' });
      expect(globbed.isError).toBe(false);
      expect(globbed.text).toMatch(/^v-[a-z-]+:/m);
      expect(globbed.text).not.toContain('no findings');
      expect(audits.length).toBe(2);

      const bad = await callTool(client, 'get_audit_trail', { auditId: 'x-*' });
      expect(bad.isError).toBe(true);
      expect(bad.text).toContain('No audit matches');
      expect(bad.text).not.toMatch(/\n\s+at /);   // no stack trace for a typo
    } finally { await client.close(); }
  });

  test('MCP: stdout carries only protocol messages while an audit runs', { tag: '@mcp' }, async ({ baseURL }) => {
    const proc = spawn(process.execPath, [mcpEntry], { cwd: pkgDir, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    proc.stdout.on('data', (d) => { out += d; });
    const send = (m) => proc.stdin.write(`${JSON.stringify(m)}\n`);
    const waitFor = (id) => expect.poll(() => out.split('\n').some((l) => l.includes(`"id":${id}`)), { timeout: 60_000 }).toBe(true);
    try {
      send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'raw', version: '0' } } });
      await waitFor(1);
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'audit_baseline', arguments: { url: `${baseURL}/focus-demo.html`, requestedAudits: ['v-empty-buttons'] } } });
      await waitFor(2);
      const lines = out.split('\n').filter((l) => l.trim());
      for (const line of lines) expect(() => JSON.parse(line), line.slice(0, 120)).not.toThrow();
    } finally { proc.kill(); }
  });

  test('MCP: the default reply is a short text view; full: true gives the raw JSON; get_audit_trail summary and auditId', { tag: '@mcp' }, async ({ baseURL }) => {
    const client = await connectMcp();
    try {
      const audits = ['v-empty-buttons', 'v-missing-alt'];
      // no flag: the short view (summaryOnly: true is still accepted and means the same)
      const base = await callTool(client, 'audit_baseline', { url: `${baseURL}/focus-demo.html`, requestedAudits: audits });
      expect(base.isError).toBe(false);
      expect(base.text).toMatch(/^Step 1: page load/);
      expect(base.json).toBeUndefined();
      const diff = await callTool(client, 'interact_and_diff', { action: 'click', target: '#show-more', requestedAudits: audits });
      expect(diff.text).toMatch(/^Step 2: click #show-more/);
      expect(diff.text).toMatch(/v-empty-buttons\s+\(1\)\s+#wishlist/);
      expect(diff.text).toMatch(/v-missing-alt\s+\(1\)\s+#promo/);
      const legacy = await callTool(client, 'interact_and_diff', { action: 'click', target: '#show-more', requestedAudits: audits, summaryOnly: true });
      expect(legacy.text).toMatch(/^Step 3: click #show-more/);

      // full: true (or the old summaryOnly: false): the raw JSON, compact (no indentation)
      const raw = await callTool(client, 'interact_and_diff', { action: 'click', target: '#show-more', requestedAudits: audits, full: true });
      expect(raw.json.step).toBe(4);
      expect(raw.text).not.toContain('\n');
      const old = await callTool(client, 'interact_and_diff', { action: 'click', target: '#show-more', requestedAudits: audits, summaryOnly: false });
      expect(old.json.step).toBe(5);

      // get_audit_trail: the short view by default, the whole JSON only with full: true
      const short = await callTool(client, 'get_audit_trail', {});
      expect(short.json).toBeUndefined();
      expect(short.text).toContain('5 step(s)');
      expect(short.text).toMatch(/v-empty-buttons\s+\(1\)\s+#wishlist/);
      const full = await callTool(client, 'get_audit_trail', { full: true });
      expect(full.json.audit_trail).toHaveLength(5);
      expect(full.text).not.toContain('\n');
      expect(short.text.length).toBeLessThan(full.text.length / 3);
      // a step reply carries only the table entries it uses, with the same ids as the whole trail
      expect(raw.raw.report_format).toBe(2);
      expect(full.raw.report_format).toBe(2);
      for (const [id, e] of Object.entries(raw.raw.element_table)) expect(full.raw.element_table[id], id).toEqual(e);
      expect(Object.keys(raw.raw.element_table).length).toBeLessThanOrEqual(Object.keys(full.raw.element_table).length);
      expect(diff.text.length).toBeLessThan(JSON.stringify(full.json.audit_trail[1]).length);
      const summary = await callTool(client, 'get_audit_trail', { summary: true });
      expect(summary.text).toBe(short.text);
      expect((await callTool(client, 'get_audit_trail', { summary: false })).json.audit_trail).toHaveLength(5);
      const details = await callTool(client, 'get_audit_trail', { auditId: 'v-missing-alt' });
      expect(details.text).toContain('#promo');
      expect(details.text).toMatch(/^Fix:/m);
      const bad = await callTool(client, 'get_audit_trail', { auditId: 'v-missing-alts' });
      expect(bad.isError).toBe(true);

      // the baseline's short view lists the selectors too (it is built from the same step as the later ones)
      const cov = await callTool(client, 'audit_baseline', { url: `${baseURL}/coverage.html`, requestedAudits: ['v-blank-alt'] });
      expect(cov.text).toMatch(/v-blank-alt\s+\(1\)\s+#blank-alt/);
      expect(cov.text).not.toMatch(/\(\+\d+ more\)/);
    } finally { await client.close(); }
  });
});
