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

  test('CLI: audits --id accepts globs and ! exclusions (the same selection syntax as audit --audits)', { tag: '@cli' }, () => {
    const ids = (...sel) => {
      const run = cli('audits', '--id', sel.join(','), '--json');
      return { status: run.status, list: run.status === 0 ? JSON.parse(run.stdout).map((a) => a.id) : [], stderr: run.stderr };
    };
    const all = JSON.parse(cli('audits', '--json').stdout).map((a) => a.id);

    const violations = ids('v-*');
    expect(violations.list.length).toBeGreaterThan(0);
    expect(violations.list.every((id) => id.startsWith('v-'))).toBe(true);
    expect(violations.list).toEqual(all.filter((id) => id.startsWith('v-')));

    // a list that starts with "!" means "everything except"; "*,!x" is the same thing
    const noFocus = ids('!i-focus-order');
    expect(noFocus.list).toEqual(all.filter((id) => id !== 'i-focus-order'));
    expect(ids('*', '!i-focus-order').list).toEqual(noFocus.list);

    // globs and exact ids combine; an exclusion removes from what was selected so far
    expect(ids('v-*', 'i-focus-order').list).toEqual(all.filter((id) => id.startsWith('v-') || id === 'i-focus-order'));
    expect(ids('v-*-link*', '!v-generic-link').list).toEqual(['v-empty-links', 'v-suspicious-links']);
    expect(ids('v-doc-title', 'v-empty-links').list).toEqual(['v-doc-title', 'v-empty-links']);

    // typos fail loudly: a pattern matching nothing, a selection that ends up empty, an unknown exact id
    const none = ids('x-*');
    expect(none.status).not.toBe(0);
    expect(none.stderr).toContain('No audit matches: x-*');
    const empty = ids('v-*', '!v-*');
    expect(empty.status).not.toBe(0);
    expect(empty.stderr).toContain('leaves no audit to run');
    expect(ids('!v-doc-titel').stderr).toContain('Unknown audit id');

    // audit --audits rejects the same typos before any browser starts
    const audit = cli('audit', 'http://127.0.0.1:1/', '--audits', 'x-*');
    expect(audit.status).not.toBe(0);
    expect(audit.stderr).toContain('No audit matches: x-*');
    expect(audit.stdout).not.toContain('[Audit]');
  });

  test('MCP: list_audits and requestedAudits accept globs and ! exclusions', { tag: '@mcp' }, async () => {
    const client = await connectMcp();
    try {
      const violations = await callTool(client, 'list_audits', { ids: ['v-*'] });
      expect(violations.isError).toBe(false);
      expect(violations.json.audits.every((a) => a.id.startsWith('v-'))).toBe(true);

      const all = await callTool(client, 'list_audits', {});
      const noFocus = await callTool(client, 'list_audits', { ids: ['*', '!i-focus-order'] });
      expect(noFocus.json.count).toBe(all.json.count - 1);
      expect(noFocus.json.audits.map((a) => a.id)).not.toContain('i-focus-order');

      const bad = await callTool(client, 'audit_baseline', { url: 'http://127.0.0.1:1/', requestedAudits: ['x-*'] });
      expect(bad.isError).toBe(true);
      expect(bad.text).toContain('No audit matches');
    } finally {
      await client.close();
    }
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
