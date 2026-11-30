// Builds the "Audit Reference" tables (every audit id, its name and what it means) from the engine itself,
// core/a11y-config.js, so the documentation cannot drift from the code.
//
//   node scripts/audit-reference.js            print the tables (markdown) to the screen
//   node scripts/audit-reference.js --write    put them into cli/README.md, between the two marker comments
//
// It uses the same catalog as `npx wick-ag-lens audits` and the MCP tool list_audits (cli/audit-catalog.cjs),
// so the README table, the CLI and the MCP always agree.
// tests/package/audit-reference.spec.js fails when cli/README.md differs from what this script builds.

const fs = require('fs');
const path = require('path');
const catalog = require('../cli/audit-catalog.cjs');

const root = path.join(__dirname, '..');
const README = path.join(root, 'cli', 'README.md');
const START = '<!-- audit-reference:start (generated from core/a11y-config.js by scripts/audit-reference.js: do not edit by hand) -->';
const END = '<!-- audit-reference:end -->';

const cell = (s) => s.replace(/\|/g, '\\|');

function table(audits) {
  const rows = audits.map((a) => {
    const wcag = [...new Set(a.wcag.map((w) => `${w.version} ${w.level}`))].join(', ');
    return `| \`${a.id}\` | ${cell(a.name)} | ${cell(a.category)} | ${a.severity} | ${wcag} | ${a.detection_label} | ${cell(a.description)} |`;
  });
  return ['| ID | Name | Category | Severity | WCAG (version level) | Detection | What it flags |',
    '| :-- | :-- | :-- | :-- | :-- | :-- | :-- |', ...rows].join('\n');
}

// The generated block, markers included (no trailing newline)
function buildReferenceBlock() {
  const audits = catalog.listAudits();
  const out = [START, ''];
  for (const tabName of Object.values(catalog.TAB_NAMES)) {
    const list = audits.filter((a) => a.tab === tabName);
    const prefix = list[0].id.slice(0, 2);
    out.push(`### ${tabName} (${list.length} audits, ids start with \`${prefix}\`)`, '', table(list), '');
  }
  out.push(END);
  return out.join('\n');
}

// Pull the generated block out of a README text (markers included), or null
function extractBlock(text) {
  const t = text.replace(/\r\n/g, '\n');
  const a = t.indexOf('<!-- audit-reference:start');
  const b = t.indexOf(END);
  return a === -1 || b === -1 ? null : t.slice(a, b + END.length);
}

module.exports = { loadAudits: () => catalog.listAudits(), buildReferenceBlock, extractBlock, START, END };

if (require.main === module) {
  const block = buildReferenceBlock();
  if (!process.argv.includes('--write')) { console.log(block); process.exit(0); }
  let text = fs.readFileSync(README, 'utf8');
  const crlf = text.includes('\r\n');
  if (crlf) text = text.replace(/\r\n/g, '\n');
  const a = text.indexOf('<!-- audit-reference:start');
  const b = text.indexOf(END);
  if (a === -1 || b === -1) { console.error('Markers not found in cli/README.md'); process.exit(1); }
  text = text.slice(0, a) + block + text.slice(b + END.length);
  fs.writeFileSync(README, crlf ? text.replace(/\n/g, '\r\n') : text);
  console.log(`Wrote the audit reference (${catalog.listAudits().length} audits) into cli/README.md`);
}
