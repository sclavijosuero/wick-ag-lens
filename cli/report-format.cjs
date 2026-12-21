'use strict';

// The layout of a saved report ("format 2").
//
// Before, every finding repeated its element in full: { selector, htmlSnippet, issueText, legend }. A page element that
// appears in several steps (every focus-order list repeats all of them) was written out again each time, so most of a
// report was the same selectors and HTML snippets over and over.
//
// Now the report carries ONE element_table, and every finding points to it:
//
//   "element_table": { "e12": { "sel": "html > body > a", "html": "<a href=\"x\">See</a>" } }
//   ... "elements": [ { "el": "e12", "issue": "#2: <a>", "type": "Valid Focus" } ]
//
// el = the element (look it up in element_table), issue = what was found on it (was issueText), type = the legend label
// (was legend). Nothing is dropped: expandReport() turns a format 2 report back into the old layout, and a report
// without report_format (3.1.0 and earlier) is returned as it is.
//
// Screenshots work the same way. A step used to carry its own "screenshot_base64"; two steps where the page did not change
// (a wait, a key press that moves nothing) carried the same 60-90 KB image twice. Now the report has a "screenshot_table"
// and a step points to its image with "screenshot":
//
//   "screenshot_table": { "s1": "<base64 JPEG>" }      ... { "step": 3, "screenshot": "s1", ... }
//
// An identical image is stored once. expandReport() puts "screenshot_base64" back on every step.
//
// Boxes (--boxes / includeBoxes, only together with screenshots) follow the same idea. The scanner builds, per step, an array
// "element_boxes": [{ selector, htmlSnippet, box: [x, y, width, height] }] for every element the audits returned (a box is in CSS
// pixels in the top page's viewport, the same size as the screenshot; "viewport" says that size). In a report it becomes
//
//   "boxes": { "e12": [10, 20, 32, 14] }            one entry per element of that step, by its element_table id
//
// The elements of the step's findings are in element_table already; boxes of elements that only persist from earlier steps
// point to entries that earlier steps used. expandReport() gives the array back.
//
// A reply that carries a single step (MCP interact_and_diff with full: true) has its own element_table with only the
// elements that step uses. The ids are the same as in the whole report, because they come from one counter per session.

const crypto = require('crypto');

const REPORT_FORMAT = 2;

// The parts of a step that hold elements. Everything else (interaction, url, health_scores, screenshot...) is left alone.
const ELEMENT_PARTS = ['new_findings', 'resolved_findings', 'page_state_maps'];

const isElement = (o) => o && typeof o === 'object' && !Array.isArray(o) && typeof o.selector === 'string' && typeof o.htmlSnippet === 'string';

// One per scanner session: gives an element (selector + HTML snippet) the same id every time it is met.
class ElementTable {   // (it also holds the screenshots: the name is kept)
  constructor() {
    this.ids = new Map();
    this.entries = {};
    this.count = 0;
    this.shotIds = new Map();   // sha1 of an image -> its id
    this.shots = {};
    this.shotCount = 0;
  }
  // the id of this screenshot (base64): the same image always gets the same id
  shotFor(base64) {
    const key = crypto.createHash('sha1').update(base64).digest('hex');
    let id = this.shotIds.get(key);
    if (!id) {
      id = `s${++this.shotCount}`;
      this.shotIds.set(key, id);
      this.shots[id] = base64;
    }
    return id;
  }
  subsetShots(used) {
    const out = {};
    [...used].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).forEach((id) => { out[id] = this.shots[id]; });
    return out;
  }
  idFor(selector, html) {
    const key = `${selector}\u0000${html}`;
    let id = this.ids.get(key);
    if (!id) {
      id = `e${++this.count}`;
      this.ids.set(key, id);
      this.entries[id] = { sel: selector, html };
    }
    return id;
  }
  // the entries for these ids, in id order
  subset(used) {
    const out = {};
    [...used].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).forEach((id) => { out[id] = this.entries[id]; });
    return out;
  }
}

function encodeNode(node, table, used) {
  if (Array.isArray(node)) return node.map((n) => encodeNode(n, table, used));
  if (!node || typeof node !== 'object') return node;
  if (isElement(node)) {
    const { selector, htmlSnippet, issueText, legend, ...rest } = node;
    const id = table.idFor(selector, htmlSnippet);
    used.add(id);
    const out = { el: id };
    if (issueText !== undefined) out.issue = issueText;
    if (legend !== undefined) out.type = legend;
    return Object.assign(out, rest);
  }
  const out = {};
  for (const [k, v] of Object.entries(node)) out[k] = encodeNode(v, table, used);
  return out;
}

// Keys stay in their order: the elements of the parts become table ids, the screenshot becomes a table id
function encodeStepParts(step, table, used, usedShots) {
  const out = {};
  for (const [k, v] of Object.entries(step)) {
    if (k === 'element_boxes' && Array.isArray(v)) {
      const boxes = {};
      for (const b of v) {
        const id = table.idFor(b.selector, b.htmlSnippet);
        used.add(id);
        boxes[id] = b.box;
      }
      out.boxes = boxes;
    } else if (k === 'screenshot_base64' && typeof v === 'string' && v) {
      const id = table.shotFor(v);
      usedShots.add(id);
      out.screenshot = id;
    } else if (ELEMENT_PARTS.includes(k) && v !== undefined) {
      out[k] = encodeNode(v, table, used);
    } else {
      out[k] = v;
    }
  }
  return out;
}

// A whole report (what getAuditTrail returns): one element_table at the top, steps that point to it.
function encodeReport(report, table) {
  const used = new Set();
  const usedShots = new Set();
  const { audit_trail, audit_dictionary, ...meta } = report;
  const steps = (audit_trail || []).map((s) => encodeStepParts(s, table, used, usedShots));
  const out = { report_format: REPORT_FORMAT, ...meta, element_table: table.subset(used) };
  if (usedShots.size) out.screenshot_table = table.subsetShots(usedShots);   // only when the run took screenshots
  out.audit_trail = steps;
  if (audit_dictionary !== undefined) out.audit_dictionary = audit_dictionary;
  return out;
}

// One step on its own (MCP interact_and_diff with full: true): carries the entries it needs.
function encodeStep(step, table) {
  const used = new Set();
  const usedShots = new Set();
  const encoded = encodeStepParts(step, table, used, usedShots);
  return {
    report_format: REPORT_FORMAT,
    element_table: table.subset(used),
    ...(usedShots.size ? { screenshot_table: table.subsetShots(usedShots) } : {}),
    ...encoded,
  };
}

function expandNode(node, entries) {
  if (Array.isArray(node)) return node.map((n) => expandNode(n, entries));
  if (!node || typeof node !== 'object') return node;
  if (typeof node.el === 'string' && entries[node.el]) {
    const { el, issue, type, ...rest } = node;
    const out = { selector: entries[el].sel, htmlSnippet: entries[el].html };
    if (issue !== undefined) out.issueText = issue;
    if (type !== undefined) out.legend = type;
    return Object.assign(out, rest);
  }
  const out = {};
  for (const [k, v] of Object.entries(node)) out[k] = expandNode(v, entries);
  return out;
}

const isFormat2 = (o) => Boolean(o) && typeof o === 'object' && Number(o.report_format) >= 2;

// Back to the old layout (selector, htmlSnippet, issueText, legend on every element), whatever the input:
// a format 2 step (with its own element_table, or the table of the report it belongs to), or anything older, unchanged.
function expandStep(step, entries, shots) {
  if (!step || typeof step !== 'object') return step;
  const table = entries || step.element_table || {};
  const images = shots || step.screenshot_table || {};
  const { report_format, element_table, screenshot_table, ...rest } = step;
  const out = {};
  for (const [k, v] of Object.entries(rest)) {
    if (k === 'screenshot' && typeof v === 'string' && images[v] !== undefined) out.screenshot_base64 = images[v];
    else if (k === 'boxes' && v && typeof v === 'object' && !Array.isArray(v)) {
      out.element_boxes = Object.entries(v).filter(([id]) => table[id]).map(([id, box]) => ({ selector: table[id].sel, htmlSnippet: table[id].html, box }));
    }
    else if (ELEMENT_PARTS.includes(k) && v !== undefined) out[k] = expandNode(v, table);
    else out[k] = v;
  }
  return out;
}

function expandReport(report) {
  if (!isFormat2(report)) return report;
  const { report_format, element_table, screenshot_table, ...rest } = report;
  const entries = element_table || {};
  const shots = screenshot_table || {};
  return { ...rest, audit_trail: (report.audit_trail || []).map((s) => expandStep(s, entries, shots)) };
}

// Either of them: a whole report, or a single step reply
function expand(value) {
  if (!isFormat2(value)) return value;
  return Array.isArray(value.audit_trail) ? expandReport(value) : expandStep(value);
}

module.exports = { REPORT_FORMAT, ElementTable, encodeReport, encodeStep, expandReport, expandStep, expand };
