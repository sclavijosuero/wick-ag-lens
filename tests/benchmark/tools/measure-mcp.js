// Measures how big every reply of the wick-ag-lens MCP server is on the benchmark journey. No LLM, no tokens spent.
//   FIXTURE_PORT=4470 node tests/fixtures/server.js          (in another terminal)
//   node tests/benchmark/tools/measure-mcp.js [http://127.0.0.1:4470] [out.json] [--full]
//   (--full asks every call for the raw JSON; without it the replies are the short text view, the default since 4.0.0)
// It calls the tools in the order an agent would (audit_baseline, 15 x interact_and_diff, get_audit_trail with and without
// outputFile) and records, per call: bytes, an estimated token range (bytes / 4 to bytes / 3, a rule of thumb for JSON; the real
// count depends on the model's tokenizer) and the time. It measures the TOOL side only: it says nothing about what an agent decides.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { SHOP_PATH, LOGIN_PATH, CREDENTIALS, AUDITS, STEPS } = require('../journey');

const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const BASE = positional[0] || 'http://127.0.0.1:4470';
const OUT = positional[1];
// Default: measure the replies an agent gets today (the short text view). --full measures the raw JSON replies (full: true), as in 3.1.0 and earlier.
const replyMode = process.argv.includes('--full') ? { full: true } : {};
const PKG = path.join(__dirname, '..', '..', '..', 'cli');
const tokens = (bytes) => ({ low: Math.round(bytes / 4), high: Math.round(bytes / 3) });

async function connect() {
  const sdk = (p) => import(pathToFileURL(require.resolve(`@modelcontextprotocol/sdk/${p}`, { paths: [PKG] })).href);
  const { Client } = await sdk('client/index.js');
  const { StdioClientTransport } = await sdk('client/stdio.js');
  const client = new Client({ name: 'wick-measure', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(PKG, 'mcp-server.js')], cwd: PKG, stderr: 'ignore' }));
  return client;
}

async function session(name, filters) {
  const client = await connect();
  const calls = [];
  const call = async (label, tool, args) => {
    const t0 = Date.now();
    const res = await client.callTool({ name: tool, arguments: args });
    const text = res.content.find((c) => c.type === 'text')?.text ?? '';
    if (res.isError) throw new Error(`${label}: ${text.slice(0, 300)}`);
    const bytes = Buffer.byteLength(text);
    calls.push({ label, tool, bytes, tokens: tokens(bytes), ms: Date.now() - t0 });
    return text;
  };
  try {
    const { tools } = await client.listTools();
    const schemaBytes = Buffer.byteLength(JSON.stringify(tools));
    await call('baseline', 'audit_baseline', { url: BASE + SHOP_PATH, loginUrl: BASE + LOGIN_PATH, user: CREDENTIALS.user, pass: CREDENTIALS.password, ...filters, ...replyMode });
    for (const [i, s] of STEPS.entries()) {
      const [action, target, value] = s.split('::');
      await call(`step ${i + 1}: ${s}`, 'interact_and_diff', { action, target, ...(value !== undefined ? { value } : {}), ...filters, ...replyMode });
    }
    const file = path.join(os.tmpdir(), `wick-measure-${name}.json`);
    const confirmation = await call('get_audit_trail with outputFile', 'get_audit_trail', { outputFile: file });
    await call('get_audit_trail (default: short view)', 'get_audit_trail', {});
    const full = await call('get_audit_trail (full)', 'get_audit_trail', { full: true });
    const fileBytes = fs.statSync(file).size;
    fs.rmSync(file, { force: true });
    return { name, filters, schema: { tools: tools.length, bytes: schemaBytes, tokens: tokens(schemaBytes) }, fileBytes, calls, confirmationText: confirmation, fullBytes: Buffer.byteLength(full) };
  } finally { await client.close(); }
}

(async () => {
  const results = [];
  // 1) the benchmark's own settings: the 30 audits, no WCAG filter
  results.push(await session('benchmark-30-audits', { requestedAudits: AUDITS }));
  // 2) what the skill passes in Tier 1: every audit, WCAG 2.0 and 2.1, levels A and AA
  results.push(await session('skill-defaults', { wcagVersions: ['2.0', '2.1'], wcagLevels: ['A', 'AA'] }));
  for (const r of results) {
    const steps = r.calls.filter((c) => c.tool === 'interact_and_diff');
    const sum = (a) => a.reduce((x, c) => x + c.bytes, 0);
    const perCall = r.calls.filter((c) => c.tool !== 'get_audit_trail');
    r.summary = {
      baselineBytes: r.calls[0].bytes,
      stepsBytes: sum(steps), stepAvgBytes: Math.round(sum(steps) / steps.length), stepMaxBytes: Math.max(...steps.map((c) => c.bytes)),
      allPerCallRepliesBytes: sum(perCall),
      confirmationBytes: r.calls.find((c) => c.label.includes('outputFile')).bytes,
      fullTrailBytes: r.fullBytes,
    };
    r.summary.tokens = Object.fromEntries(Object.entries(r.summary).filter(([k]) => k.endsWith('Bytes')).map(([k, v]) => [k.replace('Bytes', ''), tokens(v)]));
  }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
  for (const r of results) {
    console.log(`\n== ${r.name} ==  tools listed: ${r.schema.tools}, schemas ${r.schema.bytes} B (~${r.schema.tokens.low}-${r.schema.tokens.high} tokens)`);
    for (const c of r.calls) console.log(`${String(c.bytes).padStart(8)} B  ~${String(c.tokens.low).padStart(6)}-${String(c.tokens.high).padStart(6)} tok  ${String(c.ms).padStart(5)} ms  ${c.label}`);
    console.log('summary', JSON.stringify(r.summary.tokens), 'file on disk', r.fileBytes, 'B');
  }
})().catch((e) => { console.error(e); process.exit(1); });
