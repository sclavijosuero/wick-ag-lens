#!/usr/bin/env node
// Token usage and ESTIMATED cost of a Claude Code session, read from its transcript.
//
//   node scripts/usage-report.js                          the newest session of the project in the current folder
//   node scripts/usage-report.js --session <id>           a specific session (the file name without .jsonl)
//   node scripts/usage-report.js --file <path.jsonl>      a transcript file you point to
//   node scripts/usage-report.js --since 2026-12-10T09:00 only messages from this time on (to measure a single run)
//   node scripts/usage-report.js --no-subagents           leave out the subagent transcripts
//   node scripts/usage-report.js --json                   machine-readable output
//   node scripts/usage-report.js --prices <file.json>     use another price file (default: scripts/usage-prices.json)
//
// CLAUDE CODE ONLY. It reads the transcripts that Claude Code writes under ~/.claude/projects/. Other tools (Cursor,
// Codex, Cline, Copilot...) do not write this format, so there is nothing for it to read: use that tool's own usage page.
//
// Why a script and not the agent: a model cannot see its own token counts, so any figure it "reports" is a guess.
// These numbers are the API's own usage fields, summed. Only counts, model names and timestamps are read (no message text is printed).
//
// The cost is an ESTIMATE from the list prices in scripts/usage-prices.json (a dated file you keep up to date), not a bill.
// The message still being written when you run this is not in the transcript yet, so the totals can be a little low.
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

if (flag('--help') || flag('-h')) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 16).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}

const fail = (message) => { console.error(message); process.exit(1); };

// 1. Find the transcript(s)
const projectsRoot = path.join(os.homedir(), '.claude', 'projects');
let mainFile = value('--file');
let sessionId;
if (mainFile) {
  mainFile = path.resolve(mainFile);
  if (!fs.existsSync(mainFile)) fail(`Transcript not found: ${mainFile}`);
  sessionId = path.basename(mainFile, '.jsonl');
} else {
  if (!fs.existsSync(projectsRoot)) fail(`No Claude Code transcripts here (${projectsRoot} does not exist). This script only works with Claude Code.`);
  const wanted = (value('--project') || process.cwd()).replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
  const dirName = fs.readdirSync(projectsRoot).find((d) => d.toLowerCase() === wanted);
  if (!dirName) fail(`No Claude Code project folder for ${value('--project') || process.cwd()} (looked for "${wanted}" in ${projectsRoot}). Run this from the project folder, or pass --file.`);
  const dir = path.join(projectsRoot, dirName);
  const wantedSession = value('--session');
  if (wantedSession) {
    mainFile = path.join(dir, `${wantedSession}.jsonl`);
    if (!fs.existsSync(mainFile)) fail(`Session not found: ${mainFile}`);
  } else {
    const sessions = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'))
      .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    if (!sessions.length) fail(`No sessions in ${dir}`);
    mainFile = path.join(dir, sessions[0].f);
  }
  sessionId = path.basename(mainFile, '.jsonl');
}

const files = [mainFile];
if (!flag('--no-subagents')) {
  const subDir = path.join(path.dirname(mainFile), sessionId, 'subagents');
  if (fs.existsSync(subDir)) for (const f of fs.readdirSync(subDir)) if (f.endsWith('.jsonl')) files.push(path.join(subDir, f));
}

// 2. Prices
const pricesFile = path.resolve(value('--prices') || path.join(__dirname, 'usage-prices.json'));
const prices = JSON.parse(fs.readFileSync(pricesFile, 'utf8'));
const priceFor = (model) => { const key = Object.keys(prices.models).find((k) => model.toLowerCase().includes(k)); return key ? prices.models[key] : null; };
const asOfAgeDays = Math.floor((Date.now() - new Date(prices.asOf).getTime()) / 86400000);

// 3. Sum usage per model. A message can appear on several lines (one per content block): keep the largest value of each field.
const since = value('--since') ? new Date(value('--since')).getTime() : null;
if (value('--since') && Number.isNaN(since)) fail(`--since is not a date: ${value('--since')}`);
const byId = new Map();
const toolUses = new Map(); const toolErrors = new Set(); // for the activity section
let first = null; let last = null;
for (const file of files) {
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line) continue;
    let o; try { o = JSON.parse(line); } catch { continue; }
    const m = o.message;
    const time = o.timestamp ? new Date(o.timestamp).getTime() : null;
    if (since && time && time < since) continue;
    if (m && Array.isArray(m.content)) {
      for (const b of m.content) {
        if (b && b.type === 'tool_use' && b.id && !toolUses.has(b.id)) toolUses.set(b.id, { name: b.name, input: b.input || {} });
        else if (b && b.type === 'tool_result' && b.is_error && b.tool_use_id) toolErrors.add(b.tool_use_id);
      }
    }
    if (!m || m.role !== 'assistant' || !m.usage) continue;
    if (time) { if (!first || time < first) first = time; if (!last || time > last) last = time; }
    const u = m.usage;
    const cc = u.cache_creation || {};
    const has = Object.keys(cc).length > 0;
    const row = {
      model: m.model || 'unknown',
      input: u.input_tokens || 0,
      output: u.output_tokens || 0,
      cacheRead: u.cache_read_input_tokens || 0,
      write5m: has ? (cc.ephemeral_5m_input_tokens || 0) : (u.cache_creation_input_tokens || 0),
      write1h: has ? (cc.ephemeral_1h_input_tokens || 0) : 0,
    };
    const key = `${file}|${m.id || o.uuid}`;
    const old = byId.get(key);
    if (!old) byId.set(key, row);
    else for (const k of ['input', 'output', 'cacheRead', 'write5m', 'write1h']) old[k] = Math.max(old[k], row[k]);
  }
}

const models = {};
for (const r of byId.values()) {
  const t = models[r.model] || (models[r.model] = { model: r.model, calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, write5m: 0, write1h: 0 });
  t.calls++; t.input += r.input; t.output += r.output; t.cacheRead += r.cacheRead; t.write5m += r.write5m; t.write1h += r.write1h;
  t.cacheWrite = t.write5m + t.write1h;
}
let totalCost = 0; let unpriced = [];
for (const t of Object.values(models)) {
  const p = priceFor(t.model);
  if (!p) { t.cost = null; unpriced.push(t.model); continue; }
  const m = prices.cacheWriteMultiplier;
  t.cost = (t.input * p.input + t.output * p.output + t.cacheRead * p.cacheRead
    + t.write5m * p.input * m['5m'] + t.write1h * p.input * m['1h']) / 1e6;
  totalCost += t.cost;
}
const rows = Object.values(models).sort((a, b) => (b.input + b.output + b.cacheRead + b.cacheWrite) - (a.input + a.output + a.cacheRead + a.cacheWrite));
const sum = (k) => rows.reduce((a, r) => a + r[k], 0);

// Activity: how much the agent did. Counted from the tool calls in the transcript (every attempted call, failed ones included).
const activity = (() => {
  const byTool = {}; const failedByTool = {}; const mcp = {};
  const edited = new Set(); const imagesViewed = new Set(); const skills = [];
  const urls = new Set(); let cliAudits = 0; let cliSteps = 0; let auditsListed = 0; let agentBrowser = 0; let guardrailRuns = 0; let shellEdits = 0; let mcpBaselines = 0; let mcpSteps = 0;
  // Edits made through the shell instead of the Edit/Write tools (a heuristic read from the command text, so it can be off by a few).
  // Redirects to .json/.log/.txt files and to /dev/null or nul are not counted: those are reports and output, not source edits.
  const SHELL_WRITE = [
    /\bsed\s+(?:-[a-z]*i|--in-place)/i, /\bperl\s+-[a-z]*i/i, /\btee\s+(?!-a\s*\/dev)/i,
    /(?<![0-9&>])>>?\s*(?!&|\/dev\/null|nul\b|\$null)[^\s|;&<>]+(?<!\.json|\.log|\.txt)(?=[\s;|&]|$)/i,
    /\b(?:Set-Content|Add-Content|Out-File)\b/i, /\b(?:writeFileSync|appendFileSync|writeFile|appendFile)\b/, /\bgit\s+apply\b|\bpatch\s+-p/i,
    /\bpython\d?\b.*\bwrite\(/i, /\[System\.IO\.File\]::Write/i,
  ];
  const AUDIT_RUN = /\baudit\s+["']?((?:https?|file):\/\/[^\s"']+)/gi;
  for (const [id, t] of toolUses) {
    byTool[t.name] = (byTool[t.name] || 0) + 1;
    if (toolErrors.has(id)) failedByTool[t.name] = (failedByTool[t.name] || 0) + 1;
    const mm = /^mcp__(.+?)__(.+)$/.exec(t.name);
    if (mm) { mcp[mm[1]] = mcp[mm[1]] || {}; mcp[mm[1]][mm[2]] = (mcp[mm[1]][mm[2]] || 0) + 1; }
    if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(t.name) && t.input.file_path) edited.add(t.input.file_path);
    if (t.name === 'Read' && /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(t.input.file_path || '')) imagesViewed.add(t.input.file_path);
    if (t.name === 'Skill' && t.input.skill) skills.push(t.input.skill);
    if (/audit_baseline$/.test(t.name)) mcpBaselines++;
    if (/interact_and_diff$/.test(t.name)) mcpSteps++;
    if (t.name === 'Bash' && typeof t.input.command === 'string') {
      const cmd = t.input.command;
      const runs = [...cmd.matchAll(AUDIT_RUN)];
      cliAudits += runs.length;
      for (const r of runs) urls.add(r[1]);
      if (runs.length) cliSteps += (cmd.match(/--step\b/g) || []).length;
      auditsListed += (cmd.match(/(?:wick-ag-lens|index\.js)\s+audits\b/g) || []).length;
      if (/\bagent-browser\b/.test(cmd)) agentBrowser++;
      if (/guardrail-check/.test(cmd)) guardrailRuns++;
      if (SHELL_WRITE.some((re) => re.test(cmd))) shellEdits++;
    }
  }
  const totalFailed = Object.values(failedByTool).reduce((a, b) => a + b, 0);
  return {
    toolCalls: toolUses.size, failedToolCalls: totalFailed, byTool, failedByTool, mcp,
    cliAuditRuns: cliAudits, cliStepFlags: cliSteps, distinctUrlsAudited: urls.size,
    cliScansEstimate: cliAudits + cliSteps, // each audit run = 1 baseline scan + 1 scan per --step
    mcpBaselineScans: mcpBaselines, mcpStepScans: mcpSteps,
    auditListCommands: auditsListed, agentBrowserCommands: agentBrowser, guardrailCheckRuns: guardrailRuns,
    shellEditCommands: shellEdits,
    editCalls: [...toolUses.values()].filter((t) => /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(t.name)).length,
    filesEdited: edited.size, imagesViewed: imagesViewed.size, skillsInvoked: skills,
  };
})();

if (flag('--json')) {
  console.log(JSON.stringify({
    tool: 'Claude Code transcript only',
    transcript: mainFile, subagentTranscripts: files.length - 1,
    from: first && new Date(first).toISOString(), to: last && new Date(last).toISOString(),
    models: rows, total: { calls: sum('calls'), input: sum('input'), output: sum('output'), cacheRead: sum('cacheRead'), cacheWrite: sum('cacheWrite'), estimatedCostUsd: unpriced.length ? null : totalCost },
    activity,
    prices: { asOf: prices.asOf, file: pricesFile, unpricedModels: unpriced },
    estimate: true,
  }, null, 2));
  process.exit(0);
}

// 4. Print
const n = (x) => x.toLocaleString('en-US');
const usd = (x) => (x == null ? 'n/a' : `$${x.toFixed(2)}`);
const header = ['Model', 'Calls', 'Input', 'Output', 'Cache read', 'Cache write', 'Est. cost'];
const body = rows.map((r) => [r.model, n(r.calls), n(r.input), n(r.output), n(r.cacheRead), n(r.cacheWrite), usd(r.cost)]);
body.push(['TOTAL', n(sum('calls')), n(sum('input')), n(sum('output')), n(sum('cacheRead')), n(sum('cacheWrite')), unpriced.length ? `${usd(totalCost)}+` : usd(totalCost)]);
const widths = header.map((h, i) => Math.max(h.length, ...body.map((r) => r[i].length)));
const fmt = (r) => r.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join('  ');

console.log('Claude Code usage report (estimate)');
console.log(`Transcript: ${mainFile}${files.length > 1 ? ` (+ ${files.length - 1} subagent transcript${files.length > 2 ? 's' : ''})` : ''}`);
if (first) console.log(`From ${new Date(first).toISOString()} to ${new Date(last).toISOString()}${since ? `  (only messages since ${value('--since')})` : ''}`);
console.log('');
console.log(fmt(header));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const r of body) console.log(fmt(r));
console.log('');
const a = activity;
const top = Object.entries(a.byTool).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k.length > 28 ? k.slice(0, 27) + '…' : k} ${v}`).join(' | ');
console.log('Activity (counted from the tool calls in the transcript, failed calls included)');
console.log(`  Tool calls: ${n(a.toolCalls)} (${a.failedToolCalls} failed)`);
if (top) console.log(`    ${top}`);
console.log(`  WICK CLI: ${a.cliAuditRuns} audit run${a.cliAuditRuns === 1 ? '' : 's'} on ${a.distinctUrlsAudited} distinct URL${a.distinctUrlsAudited === 1 ? '' : 's'}, ${a.cliStepFlags} --step flag${a.cliStepFlags === 1 ? '' : 's'}  =>  about ${a.cliScansEstimate} scans (1 baseline per run + 1 per step; read from the command text)`);
if (a.mcpBaselineScans || a.mcpStepScans) console.log(`  WICK MCP: ${a.mcpBaselineScans} audit_baseline + ${a.mcpStepScans} interact_and_diff  =>  ${a.mcpBaselineScans + a.mcpStepScans} scans`);
const mcpServers = Object.entries(a.mcp).map(([srv, tools]) => `${srv}: ${Object.values(tools).reduce((x, y) => x + y, 0)}`).join(', ');
if (mcpServers) console.log(`  MCP calls by server: ${mcpServers}`);
console.log(`  Edits: ${a.editCalls} edit/write call${a.editCalls === 1 ? '' : 's'} on ${a.filesEdited} file${a.filesEdited === 1 ? '' : 's'}${a.shellEditCommands ? ` + about ${a.shellEditCommands} shell command${a.shellEditCommands === 1 ? '' : 's'} that write files (sed, redirects, Set-Content, node writeFile...; estimated from the command text)` : ''} | images opened: ${a.imagesViewed} | guardrail-check runs: ${a.guardrailCheckRuns} | audit-list commands: ${a.auditListCommands}${a.agentBrowserCommands ? ` | agent-browser commands: ${a.agentBrowserCommands}` : ''}`);
console.log(`  Skills invoked: ${a.skillsInvoked.length ? a.skillsInvoked.join(', ') : 'none (a skill the agent read by hand does not appear here)'}`);
console.log('');
console.log(`Prices: list prices "as of ${prices.asOf}" from ${path.relative(process.cwd(), pricesFile) || pricesFile} (${prices.unit}); cache writes at ${prices.cacheWriteMultiplier['5m']}x (5 min) or ${prices.cacheWriteMultiplier['1h']}x (1 hour) the input price.`);
console.log('This is an estimate, not a bill.');
if (asOfAgeDays > 30) console.log(`WARNING: the price file is ${asOfAgeDays} days old. Check the current prices and update it.`);
if (/not verified|copied/i.test(prices.source || '')) console.log('WARNING: the price file says its values are copied and not verified against the current price list.');
if (unpriced.length) console.log(`No price for: ${unpriced.join(', ')}. Their cost is not counted (the total is a minimum).`);
console.log('Claude Code only: this reads Claude Code transcripts. Cursor, Codex, Cline, Copilot and other tools do not write them; use their own usage pages.');
console.log('The reply still being written is not in the transcript yet, so the totals can be slightly low.');
