'use strict';
// The list of audits (id, name, what it means) read from the engine itself, core/a11y-config.js.
// One source for: `wick-ag-lens audits`, the MCP tool `list_audits`, the check that rejects an unknown audit id,
// and the table in the README (scripts/audit-reference.js). It is CommonJS (.cjs) so that both the ES modules of
// this package and plain Node scripts can load it.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TAB_NAMES = {
  'tab-violations': 'Violations & Warnings',
  'tab-informative': 'Informative & Structure',
};

// Where the engine files are. Installed from npm, build.js has put them in a core/ folder next to this file.
// In a repository checkout, fall back to the root /core. Fails loudly: a silent failure would produce a report
// that says "no issues" on every page.
function findCorePath(fromDir = __dirname) {
  const candidates = [path.resolve(fromDir, 'core'), path.resolve(fromDir, '../core')];
  const found = candidates.find((dir) => fs.existsSync(path.join(dir, 'a11y-config.js')) && fs.existsSync(path.join(dir, 'shared-utils.js')));
  if (!found) {
    throw new Error(`WICK-AG-Lens engine files (core/a11y-config.js, core/shared-utils.js) not found. Looked in: ${candidates.join(' and ')}. In a repository checkout run "node build.js"; if you installed the package, reinstall it.`);
  }
  return found;
}

let cache = null;
function loadConfig() {
  if (cache) return cache;
  const ctx = { window: {}, document: {} };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(findCorePath(), 'a11y-config.js'), 'utf8'), ctx);
  cache = ctx.window.A11Y_CONFIG;
  return cache;
}

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// The engine's texts are HTML (<code>, <em>, <strong>, <a>): turn them into plain text, code spans in backticks.
function plain(html) {
  return decode(
    String(html || '').replace(/<(?!\/?code>)[^>]+>/g, '')   // drop every tag except <code>
      .replace(/<\/?code>/g, '`'))
    .replace(/\s+/g, ' ').trim();
}

// Every audit, in the order the Chrome extension shows them (tab, category, position).
//   default fields: id, name, tab, category, severity, wcag, detection, description
//   with details:   + what, why, fix (and detection_note when the detection is not rule-based)
function listAudits({ ids, details = false } = {}) {
  const cfg = loadConfig();
  const wanted = ids && ids.length ? new Set(ids) : null;
  const out = [];
  for (const tab of cfg.tabs) {
    for (const cat of tab.categories) {
      for (const f of cat.features) {
        if (wanted && !wanted.has(f.id)) continue;
        const wcag = [];
        for (const w of f.wcag || []) if (!wcag.some((x) => x.version === w.version && x.level === w.level)) wcag.push({ version: w.version, level: w.level });
        const level = cfg.detectionLevels[f.detection] || {};
        const item = {
          id: f.id,
          name: f.label,
          tab: TAB_NAMES[tab.id] || tab.id,
          category: cat.label,
          severity: f.severity || 'Informative',
          wcag,
          detection: f.detection,
          detection_label: level.label || f.detection,
          description: plain(f.desc),
        };
        if (details) {
          item.what = plain((f.info || {}).what);
          item.why = plain((f.info || {}).why);
          item.fix = plain((f.info || {}).fix);
          if (f.detectionNote) item.detection_note = plain(f.detectionNote);
        }
        out.push(item);
      }
    }
  }
  return out;
}

function allIds() { return listAudits().map((a) => a.id); }

// The ids in `ids` that are not an audit of this package (empty list = all fine)
function unknownIds(ids) {
  const known = new Set(allIds());
  return (ids || []).filter((id) => !known.has(id));
}

// A one-line help text for errors: the closest known ids, so a typo is easy to fix
function suggest(id, max = 3) {
  const known = allIds();
  const score = (a, b) => { // shared leading/trailing words, cheap and good enough for "v-missing-alts"
    const wa = a.split('-'), wb = b.split('-');
    return wa.filter((w) => wb.includes(w)).length;
  };
  return known.map((k) => [k, score(id, k)]).filter(([, s]) => s > 1).sort((a, b) => b[1] - a[1]).slice(0, max).map(([k]) => k);
}

function unknownIdsMessage(unknown, how) {
  const parts = unknown.map((id) => {
    const s = suggest(id);
    return s.length ? `${id} (did you mean ${s.join(' or ')}?)` : id;
  });
  return `Unknown audit id${unknown.length > 1 ? 's' : ''}: ${parts.join(', ')}. ${how}`;
}

// Turns an audit selection into the exact list of ids to run. Each entry is an exact id, a glob, or either with a
// leading "!" to remove what it matches. Entries apply left to right on a selection that starts empty (or, when the
// first entry is a "!", on every audit). A glob uses "*" (any characters) and "?" (one character).
//   ["v-*"]                    every violation audit
//   ["*", "!i-focus-order"]    everything but the focus order  (same as ["!i-focus-order"])
// An empty list returns [] ("no selection", which callers treat as "run everything"). Throws on a typo: an exact id
// that does not exist, a glob or "!" entry that matches no audit at all, or a selection that ends up empty.
function resolveAuditSelection(entries) {
  const list = (entries || []).map((e) => String(e).trim()).filter(Boolean);
  if (!list.length) return [];
  const ids = allIds();
  const hasWildcard = (s) => /[*?]/.test(s);
  const toRegExp = (p) => new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');

  const unknown = [];
  const noMatch = [];
  for (const entry of list) {
    const pattern = entry.startsWith('!') ? entry.slice(1).trim() : entry;
    if (!pattern) { noMatch.push(entry); continue; }
    if (hasWildcard(pattern)) {
      const re = toRegExp(pattern);
      if (!ids.some((id) => re.test(id))) noMatch.push(entry);
    } else if (!ids.includes(pattern)) {
      unknown.push(pattern);
    }
  }
  if (unknown.length) throw new Error(unknownIdsMessage(unknown, 'List the valid ids with "npx wick-ag-lens audits" (or the list_audits tool).'));
  if (noMatch.length) {
    throw new Error(`No audit matches: ${noMatch.join(', ')}. Check the pattern against "npx wick-ag-lens audits" (ids start with v- or i-).`);
  }

  const selected = new Set(list[0].startsWith('!') ? ids : []);
  for (const entry of list) {
    const negate = entry.startsWith('!');
    const pattern = negate ? entry.slice(1).trim() : entry;
    const re = toRegExp(pattern);
    for (const id of ids) {
      if (!re.test(id)) continue;
      if (negate) selected.delete(id); else selected.add(id);
    }
  }
  if (!selected.size) throw new Error(`The audit selection "${list.join(',')}" leaves no audit to run.`);
  return ids.filter((id) => selected.has(id));
}

// Plain text for a terminal: grouped by tab, one line per audit
function formatTable(audits, { details = false } = {}) {
  const lines = [];
  let tab = null;
  const wid = Math.max(...audits.map((a) => a.id.length), 2);
  const sevw = Math.max(...audits.map((a) => a.severity.length), 8);
  for (const a of audits) {
    if (a.tab !== tab) {
      if (tab !== null) lines.push('');
      tab = a.tab;
      lines.push(`${tab}  (ids start with ${a.id.startsWith('v-') ? 'v-' : 'i-'})`);
      lines.push('-'.repeat(Math.min(100, tab.length + 24)));
    }
    const wcag = a.wcag.map((w) => `${w.version} ${w.level}`).join(', ');
    lines.push(`${a.id.padEnd(wid)}  ${a.severity.padEnd(sevw)}  ${a.name}  [${a.category}; WCAG ${wcag}; ${a.detection_label}]`);
    lines.push(`${' '.repeat(wid + 2)}${a.description}`);
    if (details) {
      lines.push(`${' '.repeat(wid + 2)}What:  ${a.what}`, `${' '.repeat(wid + 2)}Why:   ${a.why}`, `${' '.repeat(wid + 2)}Fix:   ${a.fix}`);
      if (a.detection_note) lines.push(`${' '.repeat(wid + 2)}Limit: ${a.detection_note}`);
    }
  }
  return lines.join('\n');
}

module.exports = { findCorePath, listAudits, allIds, unknownIds, unknownIdsMessage, resolveAuditSelection, formatTable, plain, TAB_NAMES };
