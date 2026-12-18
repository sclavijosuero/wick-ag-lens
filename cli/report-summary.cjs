'use strict';
// Short, plain-text views of an audit report, for people and agents that should not load the whole JSON.
// Used by `wick-ag-lens summary`, by `audit --output` and by the MCP options summaryOnly / summary.
//
// A summary never drops what has to be fixed: for every new finding it lists the audit id, the severity, the
// element count and every selector. The snippets, the issue texts and the fix are in formatAuditDetails().

const { TAB_NAMES, plain } = require('./audit-catalog.cjs');

const VIOLATIONS = TAB_NAMES['tab-violations'];
const SEVERITY_ORDER = ['Critical', 'Serious', 'Moderate', 'Minor', 'Manual', 'Informative'];
const HEALTH_KEYS = SEVERITY_ORDER;

// A report file as saved by `audit > file` or `audit --output file`. Files written by 3.0.0 start with
// "[Audit] ..." progress lines, so the JSON is read from the first line that is exactly "{".
function parseReport(text) {
  let s = String(text).replace(/^﻿/, '');
  if (!/^\s*\{/.test(s)) {
    const at = s.search(/^\{(?:\s*$|\s*")/m);
    if (at < 0) throw new Error('Not a WICK-AG-Lens report: no JSON object found.');
    s = s.slice(at);
  }
  const report = JSON.parse(s);
  if (!Array.isArray(report.audit_trail)) throw new Error('Not a WICK-AG-Lens report: no "audit_trail" array.');
  return report;
}

// Every finding of one side (new_findings / resolved_findings) of a step as a flat list
function findingsOf(step, side = 'new_findings', { informative = false } = {}) {
  const out = [];
  for (const [tab, cats] of Object.entries(step[side] || {})) {
    if (!informative && tab !== VIOLATIONS) continue;
    for (const [category, audits] of Object.entries(cats || {})) {
      for (const a of audits || []) {
        out.push({
          tab, category, auditId: a.auditId, audit: a.audit, severity: a.severity || 'Informative',
          count: a.totalElemsNew ?? a.totalElemsResolved ?? (a.elements || []).length,
          elements: a.elements || [],
        });
      }
    }
  }
  const rank = (s) => { const i = SEVERITY_ORDER.indexOf(s); return i < 0 ? 99 : i; };
  return out.sort((x, y) => rank(x.severity) - rank(y.severity) || x.auditId.localeCompare(y.auditId));
}

const health = (h) => HEALTH_KEYS.map((k) => `${k} ${h?.[k] ?? 0}`).join(', ');

function interactionText(i = {}) {
  if (i.action === 'navigate') return 'page load';
  const v = i.value !== undefined && i.action !== 'fill' ? ` "${i.value}"` : (i.action === 'fill' ? ' (value given)' : '');
  return `${i.action} ${i.selector || ''}${v}`.trim();
}

// One step: what was done, the page state, and every new finding with all its selectors
function formatStep(step, opts = {}) {
  const lines = [];
  lines.push(`Step ${step.step}: ${interactionText(step.interaction)}  ${step.url || ''}`.trimEnd());
  lines.push(`  Page now: ${health(step.health_scores)}`);
  const added = findingsOf(step, 'new_findings', opts);
  if (!added.length) lines.push('  New: none');
  for (const f of added) {
    const sels = f.elements.map((e) => e.selector).filter(Boolean);
    const more = f.count > sels.length ? ` (+${f.count - sels.length} more)` : '';
    lines.push(`  ${f.severity.padEnd(11)} ${f.auditId}  (${f.count})  ${sels.join(', ')}${more}`);
  }
  const gone = findingsOf(step, 'resolved_findings', opts);
  if (gone.length) {
    lines.push(`  Resolved: ${gone.map((f) => `${f.auditId} (${f.count})`).join(', ')}`);
  }
  return lines.join('\n');
}

// The whole report. opts: { informative, step }
function formatSummary(report, opts = {}) {
  const steps = (report.audit_trail || []).filter((s) => opts.step === undefined || s.step === Number(opts.step));
  const lines = [];
  lines.push(`WICK-AG-Lens report: ${(report.audit_trail || []).length} step(s)${report.timestamp ? `, ${report.timestamp}` : ''}`);
  lines.push(`Final page: ${health(report.global_summary)}`);
  if (report.error) {
    lines.push(`STEP FAILED: step ${report.error.step} (${interactionText(report.error.interaction)}): ${report.error.message}`);
    lines.push('  The steps above it were audited and are kept.');
  }
  lines.push(opts.informative ? 'Showing: violations and informative/structure findings' : 'Showing: violations and warnings (add --informative for structure findings)');
  for (const s of steps) lines.push('', formatStep(s, opts));
  lines.push('', opts.hint || 'Details of one audit (snippets, issue text, how to fix): wick-ag-lens summary <file> --audit <id>');
  return lines.join('\n');
}

// Everything about one audit: every element in every step, and how to fix it
function formatAuditDetails(report, auditId, opts = {}) {
  const lines = [];
  const dict = (report.audit_dictionary || {})[auditId];
  let found = 0;
  for (const s of report.audit_trail || []) {
    if (opts.step !== undefined && s.step !== Number(opts.step)) continue;
    for (const f of findingsOf(s, 'new_findings', { informative: true })) {
      if (f.auditId !== auditId) continue;
      if (!found) lines.push(`${auditId}: ${f.audit || dict?.auditLabel || ''}  [${f.severity}; ${f.category}]`);
      found++;
      lines.push('', `Step ${s.step} (${interactionText(s.interaction)}): ${f.count} element(s)`);
      for (const e of f.elements) {
        lines.push(`  - ${e.selector}`);
        if (e.htmlSnippet) lines.push(`    html:  ${String(e.htmlSnippet).replace(/\s+/g, ' ').trim()}`);
        const issue = plain(e.issueText);
        if (issue) lines.push(`    issue: ${issue}`);
      }
    }
  }
  if (!found) lines.push(`${auditId}: no findings in this report${opts.step !== undefined ? ` at step ${opts.step}` : ''}.`);
  if (dict?.info) {
    const i = dict.info;
    lines.push('');
    if (i.what) lines.push(`What: ${plain(i.what)}`);
    if (i.why) lines.push(`Why:  ${plain(i.why)}`);
    if (i.fix) lines.push(`Fix:  ${plain(i.fix)}`);
    const refs = Array.isArray(i.wcag_references) ? i.wcag_references.map((r) => (typeof r === 'string' ? r : r.label || r.id || r.url || JSON.stringify(r))) : (i.wcag_references ? [plain(i.wcag_references)] : []);
    if (refs.length) lines.push(`WCAG: ${refs.join('; ')}`);
    if (i.detection) lines.push(`Detection: ${i.detection}${i.detection === 'rule' ? '' : ' (needs confirmation)'}`);
    if (i.detection_note) lines.push(`Limit: ${plain(i.detection_note)}`);
  }
  return lines.join('\n');
}

// A compact JSON form of the summary (for --json and scripts)
function summaryJson(report, opts = {}) {
  const pick = (f) => ({ auditId: f.auditId, severity: f.severity, count: f.count, selectors: f.elements.map((e) => e.selector) });
  return {
    steps: (report.audit_trail || []).length,
    global_summary: report.global_summary,
    ...(report.error ? { error: report.error } : {}),
    audit_trail: (report.audit_trail || [])
      .filter((s) => opts.step === undefined || s.step === Number(opts.step))
      .map((s) => ({
        step: s.step, interaction: s.interaction, url: s.url, health_scores: s.health_scores,
        new: findingsOf(s, 'new_findings', opts).map(pick),
        resolved: findingsOf(s, 'resolved_findings', opts).map((f) => ({ auditId: f.auditId, count: f.count })),
      })),
  };
}

module.exports = { parseReport, findingsOf, formatStep, formatSummary, formatAuditDetails, summaryJson };
