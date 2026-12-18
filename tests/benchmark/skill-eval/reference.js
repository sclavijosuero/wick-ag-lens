// THE EXPECTED RESULT of the skill-eval journey (golden.js) on bench-shop.html, FROZEN from two identical CLI runs by
// regenerate-reference.js. One row per step of the audit trail (step 1 is the page load): how many elements each audit reported as
// NEW and as RESOLVED. score-subagent.js compares an agent's saved report with it, step by step. Regenerate it after changing the
// page, the journey or the tool on purpose.
const REFERENCE = [
  { step: 1, does: "page load (signed in)",
    new: {"i-accessible-name":37,"i-aria-controls":4,"i-aria-expanded":4,"i-aria-haspopup":1,"i-aria-live":1,"i-aria-pressed":5,"i-aria-roles":2,"i-field-desc":1,"i-image-alts":9,"i-landmarks":5,"i-language":1,"i-lists":9,"i-tabindex-all":1,"i-valid-headings":11,"v-broken-aria-ref":5,"v-duplicate-id":8,"v-empty-buttons":6,"v-empty-links":3,"v-generic-link":3,"v-missing-alt":5,"v-placeholder-label":2,"v-redundant-alt":1,"v-suspicious-links":1,"v-svg-accessible":41,"v-text-contrast":8,"v-unfocusable":4,"v-unlabeled-inputs":3},
    resolved: {} },
  { step: 2, does: "fill::#search::tent",
    new: {"i-image-alts":2,"i-lists":3,"v-missing-alt":2},
    resolved: {} },
  { step: 3, does: "press::#search::Enter",
    new: {"i-accessible-name":1,"i-image-alts":1,"i-valid-headings":1,"v-duplicate-id":2,"v-text-contrast":1},
    resolved: {"i-accessible-name":13,"i-aria-pressed":3,"i-image-alts":9,"i-lists":9,"i-valid-headings":6,"v-duplicate-id":8,"v-empty-buttons":3,"v-missing-alt":5,"v-redundant-alt":1,"v-svg-accessible":27,"v-text-contrast":3,"v-unfocusable":3} },
  { step: 4, does: "click::#filter-brand",
    new: {"i-accessible-name":3,"i-aria-expanded":1,"i-fieldsets":2,"v-unlabeled-inputs":2},
    resolved: {"i-aria-expanded":1,"v-broken-aria-ref":1} },
  { step: 5, does: "click::#brand-panel input[type=\"checkbox\"] >> nth=0",
    new: {},
    resolved: {} },
  { step: 6, does: "click::#qv-1",
    new: {"i-accessible-name":4,"i-aria-pressed":1,"i-aria-roles":1,"i-field-desc":1,"i-image-alts":1,"i-valid-headings":1,"v-aria-hidden-focus":11,"v-broken-aria-ref":2,"v-duplicate-id":5,"v-empty-buttons":1,"v-missing-alt":1,"v-svg-accessible":1,"v-text-contrast":2,"v-unlabeled-inputs":1},
    resolved: {"v-duplicate-id":2} },
  { step: 7, does: "click::#qv-add",
    new: {"i-accessible-name":1,"v-duplicate-id":2},
    resolved: {"i-accessible-name":5,"i-aria-pressed":1,"i-aria-roles":1,"i-field-desc":1,"i-image-alts":1,"i-valid-headings":1,"v-aria-hidden-focus":11,"v-broken-aria-ref":2,"v-duplicate-id":5,"v-empty-buttons":1,"v-missing-alt":1,"v-svg-accessible":1,"v-text-contrast":2,"v-unlabeled-inputs":1} },
  { step: 8, does: "click::#cart-btn",
    new: {"i-accessible-name":6,"i-aria-expanded":1,"i-aria-live":1,"i-aria-roles":2,"i-image-alts":1,"i-landmarks":1,"i-tabindex-all":1,"i-valid-headings":1,"v-aria-hidden-focus":11,"v-broken-aria-ref":1,"v-duplicate-id":3,"v-empty-buttons":1,"v-generic-link":2,"v-heading-errors":1,"v-missing-alt":1,"v-placeholder-label":1,"v-svg-accessible":1,"v-tabindex":1,"v-text-contrast":2,"v-unfocusable":1,"v-unlabeled-inputs":2},
    resolved: {"i-aria-expanded":1,"v-broken-aria-ref":1,"v-duplicate-id":2} },
  { step: 9, does: "click::#checkout-btn",
    new: {"i-accessible-name":7,"i-aria-controls":1,"i-aria-expanded":1,"i-aria-live":1,"i-field-desc":1,"i-fieldsets":2,"i-required-fields":2,"i-valid-headings":1,"v-text-contrast":1,"v-unlabeled-inputs":1},
    resolved: {} },
  { step: 10, does: "fill::#co-email::not-an-email",
    new: {"v-aria-invalid":1,"v-broken-aria-ref":1},
    resolved: {} },
  { step: 11, does: "click::#co-submit",
    new: {},
    resolved: {} },
];

module.exports = { REFERENCE };
