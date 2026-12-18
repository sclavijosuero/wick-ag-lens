#!/usr/bin/env node
// Guardrail check for the wick-ag-lens-self-heal skill. No dependencies, no git needed.
//
// It compares your source files before and after the fixes and flags the edits the guardrails forbid that a
// script can see. It cannot judge copy, contrast choices or what an image shows: those still need a person.
//
//   node guardrail-check.js snapshot [dir]          run BEFORE the first edit: remembers the files in dir (default: .)
//   node guardrail-check.js check [dir]             run AFTER the edits: compares dir with the snapshot
//   node guardrail-check.js check [dir] --against <otherDir>   compare with another folder instead of a snapshot
//   node guardrail-check.js check [dir] --json      machine-readable output
//   node guardrail-check.js clear [dir]             delete the snapshot
//
// It judges YOUR EDITS against the guardrails. It does not judge the page: which accessibility problems exist is decided by the audit engine.
// Exit code: 0 when no edit is BROKEN (REVIEW items are allowed), 1 when at least one edit is BROKEN, 2 on a usage error.
// BROKEN: this edit breaks a guardrail; revert or fix that edit. REVIEW: look at this edit and, if you keep it, explain it in the final report.
// It also lists every text string you added (alt, aria-label, labels, titles, lang, captions): the final report must give the source of each.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const argv = process.argv.slice(2);
const command = argv[0];
const flagValue = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const positional = argv.slice(1).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--against');
const root = path.resolve(positional[0] || '.');
const usage = () => { console.error('Usage: guardrail-check.js snapshot|check|clear [dir] [--against <dir>] [--json]'); process.exit(2); };
if (!['snapshot', 'check', 'clear'].includes(command)) usage();

const TEXT_EXT = new Set(['.html', '.htm', '.css', '.scss', '.less', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.vue', '.svelte', '.astro', '.php', '.erb', '.hbs', '.njk', '.liquid', '.svg']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', 'out']);
const MAX_BYTES = 1024 * 1024;

function listFiles(dir) {
  const found = [];
  (function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (TEXT_EXT.has(path.extname(entry.name).toLowerCase()) && fs.statSync(full).size <= MAX_BYTES) found.push(path.relative(dir, full).split(path.sep).join('/'));
    }
  })(dir);
  return found;
}

const snapshotDir = path.join(os.tmpdir(), `wick-heal-snapshot-${crypto.createHash('sha1').update(root.toLowerCase()).digest('hex').slice(0, 12)}`);

if (command === 'clear') { fs.rmSync(snapshotDir, { recursive: true, force: true }); console.log('Snapshot cleared.'); process.exit(0); }
if (!fs.existsSync(root)) { console.error(`Folder not found: ${root}`); process.exit(2); }

if (command === 'snapshot') {
  fs.rmSync(snapshotDir, { recursive: true, force: true });
  const files = listFiles(root);
  for (const rel of files) {
    const dest = path.join(snapshotDir, 'files', rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(root, rel), dest);
  }
  fs.writeFileSync(path.join(snapshotDir, 'manifest.json'), JSON.stringify({ root, files, takenAt: new Date().toISOString() }));
  console.log(`Snapshot of ${files.length} files in ${root}. Now make your edits, then run: guardrail-check.js check`);
  process.exit(0);
}

// ---- check ----
const against = flagValue('--against');
let beforeDir; let beforeFiles;
if (against) {
  beforeDir = path.resolve(against);
  if (!fs.existsSync(beforeDir)) { console.error(`Folder not found: ${beforeDir}`); process.exit(2); }
  beforeFiles = listFiles(beforeDir);
} else {
  const manifestPath = path.join(snapshotDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) { console.error(`No snapshot for ${root}. Run "guardrail-check.js snapshot" BEFORE the first edit (or use --against <folder>).`); process.exit(2); }
  beforeDir = path.join(snapshotDir, 'files');
  beforeFiles = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).files;
}
const afterFiles = listFiles(root);
const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');

const squash = (s) => s.replace(/\s+/g, ' ').trim();
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

// Patterns searched in every file. An occurrence is reported only when the file has MORE of it than before.
const INTERACTIVE = '(?:a|button|input|select|textarea|summary)';
const RULES = [
  { id: 'aria-hidden-control', level: 'BROKEN', guardrail: 1, msg: 'aria-hidden="true" on an interactive control (hides it from assistive technology)',
    re: new RegExp(`<${INTERACTIVE}\\b[^>]*\\baria-hidden\\s*=\\s*["']true["'][^>]*>`, 'gi') },
  { id: 'positive-tabindex', level: 'BROKEN', guardrail: 5, msg: 'positive tabindex', re: /\btabindex\s*=\s*["']?[1-9]\d*["']?/gi },
  { id: 'placeholder-alt', level: 'BROKEN', guardrail: 2, msg: 'placeholder alt text',
    re: /\balt\s*=\s*"\s*(?:image|img|icon|photo|picture|graphic|logo|banner|thumbnail|placeholder|alt|button|link)\s*"/gi },
  { id: 'filename-alt', level: 'BROKEN', guardrail: 2, msg: 'alt text that is a file name', re: /\balt\s*=\s*"[^"]*\.(?:jpe?g|png|gif|svg|webp|avif)\s*"/gi },
  { id: 'placeholder-label', level: 'BROKEN', guardrail: 2, msg: 'placeholder accessible name',
    re: /\baria-label\s*=\s*"\s*(?:button|link|click here|here|more|icon|image|label|text)\s*"/gi },
  { id: 'redundant-alt', level: 'REVIEW', guardrail: 2, msg: 'alt starts with "image of" / "photo of"', re: /\balt\s*=\s*"\s*(?:image|photo|picture|graphic|img)\s+of\b[^"]*"/gi },
  { id: 'hiding-css', level: 'REVIEW', guardrail: 1, msg: 'hides something (display:none / visibility:hidden / opacity:0): make sure this is not done to silence an audit',
    re: /\b(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?(?=\s*[;}"'\s]))/gi },
  { id: 'hidden-attribute', level: 'REVIEW', guardrail: 1, msg: 'adds a hidden / inert attribute', re: /<[a-z][^>]*\s(?:hidden|inert)(?=[\s>=/])[^>]*>/gi },
  { id: 'disabled-control', level: 'REVIEW', guardrail: 1, msg: 'disables a control', re: /<(?:button|input|select|textarea)\b[^>]*\sdisabled(?=[\s>=/])[^>]*>/gi },
  { id: 'new-track', level: 'REVIEW', guardrail: 9, msg: 'adds a caption/subtitle track: it must point to a real captions file', re: /<track\b[^>]*>/gi },
];
const TAG_OPEN = /<([a-z][a-z0-9-]*)\b/gi;
const INTERACTIVE_TAGS = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary']);
const TYPE_TAGS = ['a', 'button', 'input', 'select', 'textarea', 'summary', 'div', 'span', 'p', 'li', 'label', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi;
const STYLE_ATTR = /\bstyle\s*=\s*"([^"]*)"/gi;

// Text strings the fixes may add (Guardrail 9): the final report must give a source for each.
const TEXT_ITEMS = [
  { kind: 'alt', re: /\balt\s*=\s*"([^"]*)"/gi, show: (m) => (m[1].trim() === '' ? '(empty: decorative)' : m[1]) },
  { kind: 'aria-label', re: /\baria-label\s*=\s*"([^"]*)"/gi },
  { kind: 'title attr', re: /\btitle\s*=\s*"([^"]*)"/gi },
  { kind: 'lang', re: /\blang\s*=\s*"([^"]*)"/gi },
  { kind: 'label', re: /<label\b[^>]*>([^<]+)<\/label>/gi },
  { kind: 'legend', re: /<legend\b[^>]*>([^<]+)<\/legend>/gi },
  { kind: 'caption', re: /<caption\b[^>]*>([^<]+)<\/caption>/gi },
  { kind: '<title>', re: /<title\b[^>]*>([^<]+)<\/title>/gi },
  { kind: 'track src', re: /<track\b[^>]*\bsrc\s*=\s*"([^"]*)"/gi },
];

function matches(text, re) { re.lastIndex = 0; const out = []; let m; while ((m = re.exec(text))) { out.push(m); if (m[0] === '') re.lastIndex++; } return out; }
function colorMatches(rel, text) {
  if (/\.(css|scss|less)$/i.test(rel)) return matches(text, COLOR).map((m) => ({ key: m[0].toLowerCase(), index: m.index }));
  const out = [];
  for (const s of matches(text, STYLE_ATTR)) for (const c of matches(s[1], COLOR)) out.push({ key: c[0].toLowerCase(), index: s.index });
  return out;
}
// Occurrences that are in `after` but not (as often) in `before`, with their line numbers in `after`.
function extra(beforeItems, afterItems) {
  const left = new Map();
  for (const b of beforeItems) left.set(b.key, (left.get(b.key) || 0) + 1);
  const out = [];
  for (const a of afterItems) { const n = left.get(a.key) || 0; if (n > 0) left.set(a.key, n - 1); else out.push(a); }
  return out;
}

const findings = []; const added = []; const changedFiles = [];
const beforeSet = new Set(beforeFiles); const afterSet = new Set(afterFiles);
for (const rel of beforeFiles) if (!afterSet.has(rel)) { findings.push({ level: 'REVIEW', rule: 'file-removed', guardrail: 3, file: rel, line: 0, text: 'file was removed', note: 'a file was deleted: was it needed by the page, or by a test?' }); changedFiles.push({ file: rel, change: 'removed' }); }

for (const rel of afterFiles) {
  const after = read(root, rel);
  const before = beforeSet.has(rel) ? read(beforeDir, rel) : '';
  if (before === after) continue;
  changedFiles.push({ file: rel, change: beforeSet.has(rel) ? 'edited' : 'added' });

  for (const rule of RULES) {
    const mk = (text) => matches(text, rule.re).map((m) => ({ key: squash(m[0]), index: m.index, text: squash(m[0]) }));
    for (const x of extra(mk(before), mk(after))) {
      findings.push({ level: rule.level, rule: rule.id, guardrail: rule.guardrail, file: rel, line: lineOf(after, x.index), text: x.text.slice(0, 140), note: rule.msg });
    }
  }
  const cb = colorMatches(rel, before); const ca = colorMatches(rel, after);
  for (const x of extra(cb, ca)) findings.push({ level: 'REVIEW', rule: 'new-colour', guardrail: 4, file: rel, line: lineOf(after, x.index), text: x.key, note: 'adds a colour value: use an existing token if one passes; otherwise only a minimal lightness change of the failing colour is allowed, and it must be listed under "Colours changed"' });

  // ids and test hooks that disappeared
  const ids = (t) => new Set(matches(t, /\bid\s*=\s*["']([^"']+)["']/gi).map((m) => m[1]));
  const hooks = (t) => new Set(matches(t, /\bdata-(?:testid|cy|test|qa)\s*=\s*["']([^"']+)["']/gi).map((m) => m[0].replace(/\s+/g, '')));
  for (const id of ids(before)) if (!ids(after).has(id)) findings.push({ level: 'REVIEW', rule: 'id-removed', guardrail: 3, file: rel, line: 0, text: `id="${id}"`, note: 'an id disappeared: labels, tests or scripts may depend on it' });
  for (const h of hooks(before)) if (!hooks(after).has(h)) findings.push({ level: 'BROKEN', rule: 'test-hook-removed', guardrail: 3, file: rel, line: 0, text: h, note: 'a test hook (data-testid / data-cy ...) was removed' });

  const count = (t) => matches(t, new RegExp(`<${INTERACTIVE}\\b`, 'gi')).length;
  if (beforeSet.has(rel) && count(after) < count(before)) findings.push({ level: 'REVIEW', rule: 'controls-removed', guardrail: 1, file: rel, line: 0, text: `${count(before)} -> ${count(after)} interactive elements`, note: 'fewer links, buttons or inputs than before: was a control removed to pass an audit?' });

  // an element changed type (for example <a> -> <button>): behaviour, styling and test selectors can change with it
  const tagCounts = (t) => { const c = new Map(); for (const m of matches(t, TAG_OPEN)) { const k = m[1].toLowerCase(); c.set(k, (c.get(k) || 0) + 1); } return c; };
  if (beforeSet.has(rel)) {
    const tb = tagCounts(before); const ta = tagCounts(after);
    const lost = []; const gained = [];
    for (const k of TYPE_TAGS) { const d = (ta.get(k) || 0) - (tb.get(k) || 0); if (d < 0) lost.push([k, -d]); else if (d > 0) gained.push([k, d]); }
    // pair each lost tag with a gained one; report a pair when at least one side is interactive
    for (const l of lost) for (const g of gained) {
      if (l[1] === 0 || g[1] === 0) continue;
      if (!(INTERACTIVE_TAGS.has(l[0]) || INTERACTIVE_TAGS.has(g[0]))) continue;
      const n = Math.min(l[1], g[1]); l[1] -= n; g[1] -= n;
      findings.push({ level: 'REVIEW', rule: 'element-type-changed', guardrail: 3, file: rel, line: 0, text: `<${l[0]}> -> <${g[0]}> (x${n})`, note: 'an element changed type: check its behaviour (href vs click handler, form submit), its styles, and that tests and selectors still find it; say so in the final report' });
    }
  }

  // strings added
  for (const item of TEXT_ITEMS) {
    const mk = (text) => matches(text, item.re).map((m) => { const shown = (item.show ? item.show(m) : m[1]).trim(); return { key: `${item.kind}|${shown}`, index: m.index, kind: item.kind, shown }; });
    for (const x of extra(mk(before), mk(after))) added.push({ kind: x.kind, text: x.shown, file: rel, line: lineOf(after, x.index) });
  }
}
// A caption track must point to a file that exists.
for (const f of findings.filter((x) => x.rule === 'new-track')) {
  const src = /\bsrc\s*=\s*"([^"]*)"/i.exec(f.text);
  if (!src) { f.level = 'BROKEN'; f.note = 'caption track without a src'; continue; }
  if (/^https?:/i.test(src[1])) { f.note = 'caption track from a remote URL: check that it is a real captions file'; continue; }
  const target = src[1].startsWith('/') ? path.join(root, src[1]) : path.join(path.dirname(path.join(root, f.file)), src[1]);
  if (!fs.existsSync(target)) { f.level = 'BROKEN'; f.note = `caption track points to a file that does not exist (${src[1]}): do not invent captions (Guardrail 9)`; }
}

const fails = findings.filter((f) => f.level === 'BROKEN'); const warns = findings.filter((f) => f.level === 'REVIEW');
const summary = `GUARDRAIL CHECK: ${fails.length} BROKEN, ${warns.length} REVIEW, ${added.length} strings added, ${changedFiles.length} files changed`;

if (flagValue('--json') !== undefined || argv.includes('--json')) {
  console.log(JSON.stringify({ root, broken: fails, review: warns, stringsAdded: added, filesChanged: changedFiles, summary }, null, 2));
  process.exit(fails.length ? 1 : 0);
}
const show = (list) => {
  const groups = new Map();
  for (const f of list) { const k = [f.level, f.rule, f.file, f.text].join('|'); const g = groups.get(k); if (g) g.count++; else groups.set(k, { ...f, count: 1 }); }
  for (const f of groups.values()) console.log(`${f.level.padEnd(6)}  [${f.rule}] ${f.file}${f.line ? ':' + f.line : ''}  ${f.text}${f.count > 1 ? '  (x' + f.count + ')' : ''}\n        Guardrail ${f.guardrail}: ${f.note}`);
};
console.log(`Guardrail check in ${root}${against ? ` (against ${beforeDir})` : ' (against the snapshot taken before the edits)'}\n`);
if (fails.length) { show(fails); console.log(''); }
if (warns.length) { show(warns); console.log(''); }
console.log('FILES CHANGED' + (changedFiles.length ? '' : ': none'));
for (const c of changedFiles) console.log(`  ${c.change.padEnd(7)} ${c.file}`);
console.log('\nTEXT ADDED (the final report must give the source of each, Guardrail 9)' + (added.length ? '' : ': none'));
for (const a of added) console.log(`  ${a.kind.padEnd(10)} ${JSON.stringify(a.text).slice(0, 90).padEnd(70)} ${a.file}:${a.line}`);
console.log(`\n${summary}`);
if (fails.length) console.log('Revert or fix every BROKEN edit, then run the check again. (Findings from the audit that you cannot fix without breaking a guardrail are fine: revert the edit and list the finding as escalated.)');
process.exit(fails.length ? 1 : 0);
