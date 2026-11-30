// `wick-ag-lens audits`, the MCP tool list_audits, and the rejection of an unknown audit id (CLI and MCP).
// No page is opened: these check the list and the validation only.
const { test, expect } = require('@playwright/test');
const { spawnSync } = require('child_process');
const { cliEntry, pkgDir } = require('../helpers/paths');
const { connectMcp, callTool } = require('../helpers/mcp');

const cli = (...args) => spawnSync(process.execPath, [cliEntry, ...args], { cwd: pkgDir, encoding: 'utf8' });

test.describe('audit catalog', () => {
  test('CLI: audits --json lists every audit with its fields', { tag: '@cli' }, () => {
    const run = cli('audits', '--json');
    expect(run.status).toBe(0);
    const list = JSON.parse(run.stdout);
    expect(list.length).toBeGreaterThanOrEqual(55);
    for (const a of list) {
      expect(Object.keys(a)).toEqual(expect.arrayContaining(['id', 'name', 'tab', 'category', 'severity', 'wcag', 'detection', 'description']));
    }
    expect(list.map((a) => a.id)).toEqual(expect.arrayContaining(['v-empty-buttons', 'i-focus-order']));
  });

  test('CLI: audits --id --details returns what, why and fix; the table prints ids', { tag: '@cli' }, () => {
    const one = JSON.parse(cli('audits', '--id', 'v-empty-buttons', '--details', '--json').stdout);
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ id: 'v-empty-buttons', name: 'Empty Buttons' });
    expect(one[0].what).toBeTruthy();
    expect(one[0].why).toBeTruthy();
    expect(one[0].fix).toBeTruthy();
    const table = cli('audits').stdout;
    expect(table).toContain('Violations & Warnings');
    expect(table).toContain('v-empty-buttons');
  });

  test('CLI: an unknown id is rejected (audit --audits and audits --id), with a suggestion, before any browser starts', { tag: '@cli' }, () => {
    const audit = cli('audit', 'http://127.0.0.1:1/', '--audits', 'v-empty-buttons,v-empty-buton');
    expect(audit.status).not.toBe(0);
    expect(audit.stderr).toContain('Unknown audit id: v-empty-buton');
    expect(audit.stderr).toContain('did you mean');
    expect(audit.stdout).not.toContain('[Audit]');
    const lookup = cli('audits', '--id', 'nope');
    expect(lookup.status).not.toBe(0);
    expect(lookup.stderr).toContain('Unknown audit id');
  });

  test('MCP: list_audits returns the catalog, filters by ids, adds details, and rejects unknown ids', { tag: '@mcp' }, async () => {
    const client = await connectMcp();
    try {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toContain('list_audits');

      const all = await callTool(client, 'list_audits', {});
      expect(all.isError).toBe(false);
      expect(all.json.count).toBe(all.json.audits.length);
      expect(all.json.count).toBeGreaterThanOrEqual(55);

      const some = await callTool(client, 'list_audits', { ids: ['i-focus-order'], details: true });
      expect(some.json.audits).toHaveLength(1);
      expect(some.json.audits[0].id).toBe('i-focus-order');
      expect(some.json.audits[0].fix).toBeTruthy();

      const bad = await callTool(client, 'list_audits', { ids: ['v-nope'] });
      expect(bad.isError).toBe(true);
      expect(bad.text).toContain('Unknown audit id');

      // the audit tools reject an unknown id too, before opening a browser
      const baseline = await callTool(client, 'audit_baseline', { url: 'http://127.0.0.1:1/', requestedAudits: ['v-nope'] });
      expect(baseline.isError).toBe(true);
      expect(baseline.text).toContain('Unknown audit id');
      const step = await callTool(client, 'interact_and_diff', { action: 'wait', target: '1', requestedAudits: ['v-nope'] });
      expect(step.isError).toBe(true);
    } finally {
      await client.close();
    }
  });
});
