// How long the audits of each step take, with and without screenshots. Use it to see what a change to the audits costs:
//
//   node tests/benchmark/tools/measure-timing.js                                  run, print the table
//   node tests/benchmark/tools/measure-timing.js --out tests/benchmark/reports/audit-timing-baseline.json
//   (change the audits)
//   node tests/benchmark/tools/measure-timing.js --compare tests/benchmark/reports/audit-timing-baseline.json
//
// Options: --runs N (default 3, the table shows the MEDIAN of each step), --audits "<list>" (default: all audits; the same
// syntax as audit --audits, e.g. "v-*"), --out <file> (save the numbers), --compare <file> (show the change against a saved run),
// --only <text> (only the journeys whose name contains this text, e.g. --only stress), --boxes (a third mode: screenshots + --boxes).
//
// What is measured: execution_time_ms of every step of the report (the time the audits take once the page is stable,
// see the viewer's "Audits ran in N ms"), and the wall time of the whole run. Screenshots are taken AFTER the audits, so
// they do not count in execution_time_ms: the two columns show whether they disturb the audits, and the wall time shows what
// they cost overall. The journey is samples/steps-demo.html (every step action, no network, nothing random), so two runs
// of the same code agree to a few ms. Compare numbers taken on the same machine, with nothing heavy running.

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const root = path.resolve(__dirname, '..', '..', '..');
const cli = path.join(root, 'cli', 'index.js');
const { expandReport } = require(path.join(root, 'cli', 'report-format.cjs'));

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : fallback; };
const RUNS = Number(arg('--runs', 3));
const AUDITS = arg('--audits', '');
const OUT = arg('--out', '');
const COMPARE = arg('--compare', '');
const ONLY = arg('--only', '');
const BOXES = process.argv.includes('--boxes');
const MODES = [['noImages', []], ['withImages', ['-s']], ...(BOXES ? [['withBoxes', ['-s', '--boxes']]] : [])];

const JOURNEYS = {
  'steps-demo (11 steps, every step action)': {
    url: pathToFileURL(path.join(root, 'samples', 'steps-demo.html')).href,
    steps: ['click::#open-panel', 'fill::#email::not-an-email', 'fill::#email::jdoe@example.com', 'select::#country::US',
      'hover::#help', 'press::#search::Enter', 'wait::.toast', 'wait::300', 'press::active::Tab', 'press::active::Escape'],
  },
  'dedupe-demo (6 steps, 3 of them change nothing)': {
    url: pathToFileURL(path.join(root, 'samples', 'steps-demo.html')).href,
    steps: ['click::#open-panel', 'wait::300', 'wait::300', 'fill::#email::jdoe@example.com', 'wait::300'],
  },
  // Hundreds of audited elements (tests/fixtures/pages/stress-many-elements.html): 250 rows x 6 elements at load, +150 rows per click
  'stress (about 1,500 elements, then 2,400)': {
    url: pathToFileURL(path.join(root, 'tests', 'fixtures', 'pages', 'stress-many-elements.html')).href,
    steps: ['click::#load-more', 'wait::300', 'click::#load-more'],
  },
};

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

function runOnce(journey, flags) {
  const file = path.join(os.tmpdir(), `wick-timing-${process.pid}-${Date.now()}.json`);
  const args = [cli, 'audit', journey.url, ...(AUDITS ? ['--audits', AUDITS] : []),
    ...journey.steps.flatMap((s) => ['--step', s]), ...flags, '-o', file];
  const t0 = Date.now();
  const res = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 180_000 });
  const wall = Date.now() - t0;
  if (res.status !== 0) throw new Error(`audit failed (${res.status}): ${res.stderr}`);
  const report = expandReport(JSON.parse(fs.readFileSync(file, 'utf8')));
  fs.rmSync(file, { force: true });
  return { wall, steps: report.audit_trail.map((s) => ({ action: s.interaction.action, selector: s.interaction.selector, ms: s.execution_time_ms })) };
}

function measure() {
  const result = { measured: new Date().toISOString(), node: process.version, platform: `${os.platform()} ${os.arch()}`, cpus: os.cpus().length,
    audits: AUDITS || 'all', runs: RUNS, journeys: {} };
  for (const [name, journey] of Object.entries(JOURNEYS)) {
    if (ONLY && !name.includes(ONLY)) continue;
    const j = { steps: [], modes: {} };
    for (const [mode, flags] of MODES) {
      const runs = [];
      for (let i = 0; i < RUNS; i++) { process.stderr.write(`${name} / ${mode} / run ${i + 1} of ${RUNS}\n`); runs.push(runOnce(journey, flags)); }
      j.steps = runs[0].steps.map((s) => ({ action: s.action, selector: s.selector }));
      j.modes[mode] = {
        stepMedianMs: runs[0].steps.map((_, k) => median(runs.map((r) => r.steps[k].ms))),
        totalAuditMedianMs: median(runs.map((r) => r.steps.reduce((a, s) => a + s.ms, 0))),
        wallMedianMs: median(runs.map((r) => r.wall)),
        everyRun: runs.map((r) => ({ wallMs: r.wall, stepMs: r.steps.map((s) => s.ms) })),
      };
    }
    result.journeys[name] = j;
  }
  return result;
}

const pad = (v, n) => String(v).padStart(n);
const delta = (now, then) => (then === undefined ? '' : `${now - then >= 0 ? '+' : ''}${now - then} (${then ? (((now - then) / then) * 100).toFixed(0) : '0'}%)`);

const LABELS = { noImages: 'no images', withImages: 'with images', withBoxes: 'with boxes' };

function print(result, base) {
  console.log(`Audit time per step, median of ${result.runs} run(s), audits: ${result.audits}, ${result.platform}, ${result.cpus} cpus, node ${result.node}`);
  for (const [name, j] of Object.entries(result.journeys)) {
    const b = base && base.journeys[name];
    const modes = Object.keys(j.modes);
    console.log(`\n${name}${b ? `   (in brackets: change against ${base.measured.slice(0, 10)})` : ''}`);
    console.log(`${'step'.padEnd(4)} ${'action'.padEnd(9)}` + modes.map((m) => pad(LABELS[m], b ? 24 : 12)).join(''));
    const cell = (m, now, then) => pad(`${now} ms${b && then !== undefined ? ` [${delta(now, then)}]` : ''}`, b ? 24 : 12);
    j.steps.forEach((s, k) => {
      console.log(`${pad(k + 1, 4)} ${s.action.padEnd(9)}` + modes.map((m) => cell(m, j.modes[m].stepMedianMs[k], b && b.modes[m] && b.modes[m].stepMedianMs[k])).join(''));
    });
    console.log(`${'all'.padEnd(4)} ${'audits'.padEnd(9)}` + modes.map((m) => cell(m, j.modes[m].totalAuditMedianMs, b && b.modes[m] && b.modes[m].totalAuditMedianMs)).join(''));
    console.log(`${'all'.padEnd(4)} ${'wall run'.padEnd(9)}` + modes.map((m) => cell(m, j.modes[m].wallMedianMs, b && b.modes[m] && b.modes[m].wallMedianMs)).join(''));
  }
}

const base = COMPARE ? JSON.parse(fs.readFileSync(COMPARE, 'utf8')) : null;
const result = measure();
print(result, base);
if (OUT) {
  fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
  console.log(`\nSaved ${path.resolve(OUT)}`);
}
