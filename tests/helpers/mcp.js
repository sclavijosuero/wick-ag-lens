const { pathToFileURL } = require('url');
const { test } = require('@playwright/test');
const { mcpEntry, pkgDir } = require('./paths');
// Replies with full: true are in format 2 (element_table, see cli/report-format.cjs). `json` is the reply read through expand(),
// which gives the old layout back (selector, htmlSnippet, issueText, legend on each element); `raw` is what the server sent.
const { expand } = require(require('path').join(pkgDir, 'report-format.cjs'));

// Use the MCP SDK shipped with the package under test (its own node_modules).
// extraEnv is merged into the server process environment (the SDK only forwards a minimal safe set by default).
async function connectMcp(extraEnv = {}) {
  const sdk = (p) => import(pathToFileURL(
    require.resolve(`@modelcontextprotocol/sdk/${p}`, { paths: [pkgDir] })).href);
  const { Client } = await sdk('client/index.js');
  const { StdioClientTransport } = await sdk('client/stdio.js');

  const client = new Client({ name: 'wick-tests', version: '0.0.0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [mcpEntry], cwd: pkgDir, env: extraEnv,
  }));
  return client;
}

// Calls a tool as a visible step, attaching the request and response.
function callTool(client, name, args) {
  return test.step(`MCP ${name}`, async () => {
    const info = test.info();
    await info.attach(`${name}-request`, { body: JSON.stringify(args, null, 2), contentType: 'application/json' });
    const result = await client.callTool({ name, arguments: args });
    const text = result.content.find((c) => c.type === 'text')?.text ?? '';
    await info.attach(`${name}-response`, { body: text || '(empty)', contentType: 'text/plain' });
    const raw = safeJson(text);
    return { isError: !!result.isError, text, raw, json: expand(raw) };
  });
}
const safeJson = (t) => { try { return JSON.parse(t); } catch { return undefined; } };

module.exports = { connectMcp, callTool };
