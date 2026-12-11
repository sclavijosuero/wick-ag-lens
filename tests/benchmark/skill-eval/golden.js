// The skill-eval journey as CLI steps, and how a run is scored step by step against its frozen result (reference.js).
// The prose journey the agents get is in arms.js (JOURNEY); these are the same actions with the selectors of the KNOWN prompt.
// A run that drives the journey wrong can still find the same set of audits (the union over all steps barely changes), so
// the score compares each step's new / resolved counts, in order.

const SCOPE = ['--wcag-version', '2.0,2.1', '--wcag-level', 'A,AA'];   // the prompt's scope; all 55 audits

const STEPS = [
  'fill::#search::tent',                              //  1 search for "tent"
  'press::#search::Enter',                            //  2 submit the search
  'click::#filter-brand',                             //  3 open the Brand filter
  'click::#brand-panel input[type="checkbox"] >> nth=0', //  4 pick one brand
  'click::#qv-1',                                     //  5 quick view of the first product
  'click::#qv-add',                                   //  6 add it to the cart
  'click::#cart-btn',                                 //  7 open the cart
  'click::#checkout-btn',                             //  8 go to checkout
  'fill::#co-email::not-an-email',                    //  9 a malformed email
  'click::#co-submit',                                // 10 Place order
];

// { auditId: element count } of one side of a step, sorted
function countsOf(findings) {
  const m = {};
  for (const tab of Object.values(findings || {})) for (const cat of Object.values(tab || {})) for (const a of cat || []) {
    m[a.auditId] = (m[a.auditId] || 0) + (a.elements || []).length;
  }
  return Object.fromEntries(Object.entries(m).sort());
}

const signature = (step) => JSON.stringify([countsOf(step.new_findings), countsOf(step.resolved_findings)]);
const refSignature = (row) => JSON.stringify([row.new, row.resolved]);

// How many reference steps the run reproduced, in order. Extra steps in the run (a wait, a retry with no effect) are
// skipped, a step with different counts is not matched. exact = the run has exactly the reference steps, nothing else.
function scoreAgainst(reference, report) {
  const run = (report && report.audit_trail) || [];
  let j = 0; let matched = 0; const missed = [];
  for (const row of reference) {
    const want = refSignature(row);
    let k = j;
    while (k < run.length && signature(run[k]) !== want) k++;
    if (k < run.length) { matched++; j = k + 1; } else missed.push(row.step);
  }
  return { matched, of: reference.length, exact: matched === reference.length && run.length === reference.length, missedSteps: missed };
}

module.exports = { SCOPE, STEPS, countsOf, scoreAgainst };
