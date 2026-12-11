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
    const report = JSON.parse(res.stdout);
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

  test('MCP: summaryOnly replies name the same findings as the full reply; get_audit_trail summary and auditId', { tag: '@mcp' }, async ({ baseURL }) => {
    const client = await connectMcp();
    try {
      const audits = ['v-empty-buttons', 'v-missing-alt'];
      const base = await callTool(client, 'audit_baseline', { url: `${baseURL}/focus-demo.html`, requestedAudits: audits, summaryOnly: true });
      expect(base.isError).toBe(false);
      expect(base.text).toMatch(/^Step 1: page load/);
      const diff = await callTool(client, 'interact_and_diff', { action: 'click', target: '#show-more', requestedAudits: audits, summaryOnly: true });
      expect(diff.text).toMatch(/^Step 2: click #show-more/);
      expect(diff.text).toMatch(/v-empty-buttons\s+\(1\)\s+#wishlist/);
      expect(diff.text).toMatch(/v-missing-alt\s+\(1\)\s+#promo/);

      const full = await callTool(client, 'get_audit_trail', {});
      expect(diff.text.length).toBeLessThan(JSON.stringify(full.json.audit_trail[1]).length);
      const summary = await callTool(client, 'get_audit_trail', { summary: true });
      expect(summary.text).toContain('2 step(s)');
      expect(summary.text).toMatch(/v-empty-buttons\s+\(1\)\s+#wishlist/);
      const details = await callTool(client, 'get_audit_trail', { auditId: 'v-missing-alt' });
      expect(details.text).toContain('#promo');
      expect(details.text).toMatch(/^Fix:/m);
      const bad = await callTool(client, 'get_audit_trail', { auditId: 'v-missing-alts' });
      expect(bad.isError).toBe(true);
    } finally { await client.close(); }
  });
});
