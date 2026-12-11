// Regenerates tests/benchmark/skill-eval/reference.js (the per-step answer key of the skill evaluation) from two real runs
// of the journey in golden.js with the wick-ag-lens CLI. No LLM, no tokens.
//   FIXTURE_PORT=4470 node tests/fixtures/server.js          (in another terminal)
//   node tests/benchmark/skill-eval/regenerate-reference.js [baseUrl]   (default http://127.0.0.1:4470)
// Both runs must give identical per-step counts, or nothing is written.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { SHOP_PATH, LOGIN_PATH, CREDENTIALS } = require('../journey');
const { SCOPE, STEPS, countsOf } = require('./golden');

const base = process.argv[2] || 'http://127.0.0.1:4470';
const cliDir = path.join(__dirname, '..', '..', '..', 'cli');
const refFile = path.join(__dirname, 'reference.js');

function run() {
  const args = ['index.js', 'audit', base + SHOP_PATH, ...SCOPE, '--login-url', base + LOGIN_PATH, '-u', CREDENTIALS.user, '-p', CREDENTIALS.password];
  for (const s of STEPS) args.push('--step', s);
  const report = JSON.parse(execFileSync(process.execPath, args, { cwd: cliDir, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString());
  if (report.error) throw new Error(`Step ${report.error.step} failed: ${report.error.message}`);
  return report.audit_trail.map((s) => ({ new: countsOf(s.new_findings), resolved: countsOf(s.resolved_findings) }));
}

const a = run();
const b = run();
if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('The two runs differ: not freezing a reference.'); process.exit(1); }

const rows = a.map((r, i) => `  { step: ${i + 1}, does: ${JSON.stringify(i === 0 ? 'page load (signed in)' : STEPS[i - 1])},\n    new: ${JSON.stringify(r.new)},\n    resolved: ${JSON.stringify(r.resolved)} }`);
const header = `// THE EXPECTED RESULT of the skill-eval journey (golden.js) on bench-shop.html, FROZEN from two identical CLI runs by
// regenerate-reference.js. One row per step of the audit trail (step 1 is the page load): how many elements each audit reported as
// NEW and as RESOLVED. score-subagent.js compares an agent's saved report with it, step by step. Regenerate it after changing the
// page, the journey or the tool on purpose.
`;
fs.writeFileSync(refFile, `${header}const REFERENCE = [\n${rows.join(',\n')},\n];\n\nmodule.exports = { REFERENCE };\n`);
console.log(`reference.js rewritten: ${a.length} steps.`);
