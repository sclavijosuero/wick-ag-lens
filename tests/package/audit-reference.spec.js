// The audit ids are documented in three places and used by the CLI and the MCP. This keeps them true:
//  - the Audit Reference in cli/README.md equals what scripts/audit-reference.js builds from core/a11y-config.js
//  - the root README has a row (with its ID) and a logic anchor for every audit, and no old numeric anchors
//  - the counts written in the docs are the real count
//  - every audit id the docs or the skill mention exists
// If you add an audit to core/a11y-config.js: run `node scripts/audit-reference.js --write`, then add its row to the root README.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { repoRoot } = require('../helpers/paths');
const catalog = require(path.join(repoRoot, 'cli', 'audit-catalog.cjs'));
const { buildReferenceBlock, extractBlock } = require(path.join(repoRoot, 'scripts', 'audit-reference.js'));

const read = (...p) => fs.readFileSync(path.join(repoRoot, ...p), 'utf8').replace(/\r\n/g, '\n');
const audits = catalog.listAudits();
const ids = audits.map((a) => a.id);

test.describe('audit ids are documented and true', { tag: '@docs' }, () => {
  test('the catalog has the expected shape', () => {
    expect(new Set(ids).size, 'duplicate audit ids').toBe(ids.length);
    for (const a of audits) {
      expect(a.id, a.name).toMatch(/^[vi]-[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(a.wcag.length, `${a.id} has no WCAG criterion`).toBeGreaterThan(0);
      expect(a.description, `${a.id} has no description`).not.toBe('');
    }
  });

  test('cli/README.md Audit Reference equals the generated one (run: node scripts/audit-reference.js --write)', () => {
    const block = extractBlock(read('cli', 'README.md'));
    expect(block, 'markers missing in cli/README.md').not.toBeNull();
    expect(block).toBe(buildReferenceBlock());
    for (const id of ids) expect(block).toContain('`' + id + '`');
  });

  test('root README: every audit has a row with its ID and a logic anchor; no numeric anchors', () => {
    const readme = read('README.md');
    for (const a of audits) {
      expect(readme, `row of ${a.id}`).toContain(`| **${a.name}** | \`${a.id}\` |`);
      expect(readme, `anchor of ${a.id}`).toContain(`<a id="${a.id}"></a>`);
      expect(readme, `View link of ${a.id}`).toContain(`[View](#${a.id})`);
    }
    expect(readme).not.toMatch(/<a id="[vi]-\d+"><\/a>|\(#[vi]-\d+\)/);
    // every [View](#id) resolves to an anchor
    const anchors = new Set([...readme.matchAll(/<a id="([^"]+)"><\/a>/g)].map((m) => m[1]));
    for (const m of readme.matchAll(/\[View\]\(#([\w-]+)\)/g)) expect(anchors.has(m[1]), `dead link #${m[1]}`).toBe(true);
  });

  test('the audit count written in the docs is the real count', () => {
    const n = ids.length;
    expect(read('README.md')).toContain(`complete list of ${n} heuristic evaluations`);
    expect(read('README.md')).toContain(`the ${n}-rule Audit Library`);
    const block = buildReferenceBlock();
    const sum = [...block.matchAll(/\((\d+) audits, ids start/g)].reduce((s, m) => s + Number(m[1]), 0);
    expect(sum).toBe(n);
  });

  test('every audit id mentioned in the docs and the skill exists', () => {
    const known = new Set(ids);
    const files = [['README.md'], ['cli', 'README.md'], ['skills', 'wick-ag-lens', 'SKILL.md'], ['tests', 'README.md']];
    for (const f of files) {
      const text = read(...f);
      // a whole audit-id-like word: v-xxx or i-xxx with at least one more hyphenated part
      for (const m of text.matchAll(/(?<![\w/.-])([vi]-[a-z]+(?:-[a-z0-9]+)+)(?![\w-])/g)) {
        expect(known.has(m[1]), `${f.join('/')} mentions "${m[1]}", which is not an audit id`).toBe(true);
      }
    }
  });
});
