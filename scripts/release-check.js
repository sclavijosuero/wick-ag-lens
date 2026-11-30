// Pre-flight check before publishing. Read-only: it changes nothing, uploads nothing and publishes nothing.
//
//   node scripts/release-check.js        (or: npm run release:check)
//
// Run `npm run pack:extension` first (it builds and makes the extension zip). Exit code 1 if a check fails;
// warnings do not fail the run but should be read.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync, execSync } = require('child_process');

const root = path.join(__dirname, '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let failed = 0, warned = 0;
const ok = (m) => console.log(`  ok    ${m}`);
const fail = (m) => { failed++; console.log(`  FAIL  ${m}`); };
const warn = (m) => { warned++; console.log(`  warn  ${m}`); };
const check = (cond, good, bad) => (cond ? ok(good) : fail(bad));

const rootPkg = JSON.parse(rd('package.json'));
const cliPkg = JSON.parse(rd('cli/package.json'));
const manifest = JSON.parse(rd('extension/manifest.json'));
const version = cliPkg.version;

console.log(`\nRelease check for version ${version}\n`);

// ---- versions
console.log('Versions');
check(rootPkg.version === version && manifest.version === version,
  `root package, cli package and extension manifest are all ${version}`,
  `versions differ: root ${rootPkg.version}, cli ${version}, extension ${manifest.version}`);
check(/^\d+\.\d+\.\d+$/.test(manifest.version), 'the manifest version is plain numbers (the Chrome store rejects suffixes like -beta)', `manifest version "${manifest.version}" is not N.N.N`);
// Version numbers typed into source files (they are not read from package.json, so they can be forgotten)
const typedVersions = [
  ['cli/index.js', /\.version\('([^']+)'\)/, 'the version printed by `wick-ag-lens --version`'],
  ['cli/mcp-server.js', /new McpServer\(\{[^}]*?version:\s*"([^"]+)"/s, 'the version the MCP server reports to clients'],
  ['extension/panel/panel.html', /<h1>WICK-AG-Lens v(\d[\w.-]*)<\/h1>/, 'the version in the extension panel header'],
  ['extension/devtools.js', /WICK-AG-Lens v(\d[\w.-]*) Panel Created/, 'the version in the extension console message'],
];
for (const [file, re, what] of typedVersions) {
  const m = rd(file).match(re);
  check(m && m[1] === version, `${file} says ${version} (${what})`,
    `${file} ${m ? `says ${m[1]}` : 'has no version text this check can find (did the code change?)'}, expected ${version} (${what})`);
}
const readme = rd('README.md');
check(new RegExp(`^### v${version.replace(/\./g, '\\.')}\\b`, 'm').test(readme), `README Changelog has an entry for v${version}`, `README Changelog has no entry for v${version}`);

// ---- build copies in step with the sources
console.log('\nBuilt copies');
function sameTree(a, b) {
  const list = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).filter((f) => fs.statSync(path.join(d, f)).isFile()).sort() : []);
  const fa = list(a), fb = list(b);
  return fa.length > 0 && JSON.stringify(fa) === JSON.stringify(fb) && fa.every((f) => fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f))));
}
for (const [src, dst] of [['core', 'extension/core'], ['core', 'cli/core'], ['skills', 'cli/skills'], ['samples', 'cli/samples']]) {
  check(sameTree(path.join(root, src), path.join(root, dst)), `${dst} matches ${src}`, `${dst} is stale or missing: run node build.js`);
}
check(fs.existsSync(path.join(root, 'cli/LICENSE.md')), 'cli/LICENSE.md exists (the license ships in the npm package)', 'cli/LICENSE.md is missing: run node build.js');

// ---- npm package
console.log('\nnpm package (npm pack --dry-run, nothing is published)');
let files = [];
try {
  const out = execSync('npm pack ./cli --dry-run --json --ignore-scripts', { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const info = JSON.parse(out)[0];
  files = info.files.map((f) => f.path.split('\\').join('/'));
  ok(`${info.name}@${info.version}: ${files.length} files, ${(info.size / 1024).toFixed(1)} KB packed, ${(info.unpackedSize / 1024).toFixed(1)} KB unpacked`);
} catch (e) { fail('npm pack --dry-run failed: ' + e.message.split('\n')[0]); }
for (const f of ['package.json', 'README.md', 'LICENSE.md', 'index.js', 'mcp-server.js', 'scanner.js', 'cli-adapter.js', 'core/a11y-config.js', 'skills/wick-ag-lens/SKILL.md', 'report-template/wick-ag-lens-viewer.html']) {
  check(files.includes(f), `contains ${f}`, `does NOT contain ${f}`);
}
check(!files.some((f) => /(^|\/)(tests|node_modules|\.npmrc|\.env)/.test(f) || /\.(pem|key)$/.test(f)), 'no tests, node_modules, .npmrc, .env or keys inside', 'the tarball contains tests, node_modules, .npmrc, .env or key files');
check(cliPkg.bin && Object.values(cliPkg.bin).every((b) => fs.existsSync(path.join(root, 'cli', b))), 'every "bin" file exists', 'a "bin" file is missing');
for (const b of Object.values(cliPkg.bin || {})) {
  const first = fs.readFileSync(path.join(root, 'cli', b), 'utf8').split('\n')[0];
  check(first.startsWith('#!'), `${b} starts with a #! line (needed to run as a command)`, `${b} has no #! line`);
}
const cliReadme = rd('cli/README.md');
const outside = [...cliReadme.matchAll(/\]\((\.\.\/[^)#\s]+)/g)].map((m) => m[1]);
if (outside.length) warn(`cli/README.md has ${outside.length} relative links that start with ../ (for example ${outside[0]}). They work on GitHub but break on the npm page, because the files are not in the package. Use absolute GitHub URLs or accept broken links.`);

// ---- extension zip
console.log('\nChrome extension zip');
const zipPath = path.join(root, 'dist', `wick-ag-lens-extension-${version}.zip`);
if (!fs.existsSync(zipPath)) {
  fail(`${path.relative(root, zipPath)} not found: run npm run pack:extension`);
} else {
  const buf = fs.readFileSync(zipPath);
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const names = [];
  let bad = 0;
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const dataStart = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
    const raw = buf.subarray(dataStart, dataStart + csize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    let c = 0xffffffff;
    for (let k = 0; k < data.length; k++) { c ^= data[k]; for (let b = 0; b < 8; b++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; }
    if (((c ^ 0xffffffff) >>> 0) !== crc || data.length !== usize) bad++;
    names.push(name);
    p += 46 + nl + el + cl;
  }
  check(bad === 0, `all ${n} entries read back with a matching checksum (${(buf.length / 1024).toFixed(1)} KB)`, `${bad} entries are corrupt`);
  check(names.includes('manifest.json'), 'manifest.json is at the zip root (not inside a folder)', 'manifest.json is not at the zip root');
  const needed = new Set([manifest.devtools_page, ...Object.values(manifest.icons || {}), ...manifest.content_scripts.flatMap((c) => c.js)]);
  const missing = [...needed].filter((f) => !names.includes(f));
  check(missing.length === 0, 'devtools page, icons and content scripts named in the manifest are in the zip', `missing from the zip: ${missing.join(', ')}`);
  check(!names.includes('README.md'), 'README.md is not in the zip', 'README.md is in the zip');
  const docs = fs.readFileSync(path.join(root, 'extension/core/docs-content.js'), 'utf8');
  const shown = [...docs.matchAll(/assets\/images\/([\w.-]+)/g)].map((m) => `assets/images/${m[1]}`);
  check(shown.every((f) => names.includes(f)), `the ${new Set(shown).size} images the in-panel docs show are in the zip`, 'an image shown by the in-panel docs is missing from the zip');
  check(!names.some((f) => /web-store-screenshot|marquee-promo-tile/.test(f)), 'no store screenshots or marquee tile in the zip', 'store screenshots or the marquee tile are in the zip');
  check(!names.some((f) => /node_modules|\.env|\.pem|\.key$/.test(f)), 'no node_modules, .env or key files in the zip', 'forbidden files in the zip');
}

// ---- store assets
console.log('\nChrome Web Store assets');
const png = (f) => { const b = fs.readFileSync(path.join(root, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const dir = 'extension/assets/images/';
const shots = fs.readdirSync(path.join(root, dir)).filter((f) => /^web-store-screenshot-\d+\.png$/.test(f)).sort();
const okShots = shots.filter((f) => { const [w, h] = png(dir + f); return (w === 1280 && h === 800) || (w === 640 && h === 400); });
check(okShots.length === shots.length && shots.length > 0, `${shots.length} screenshots, all 1280x800`, 'a screenshot is not 1280x800 or 640x400');
if (shots.length > 5) warn(`${shots.length} screenshots exist but the store accepts at most 5. Choose 5 (store/chrome-web-store-listing.md says which).`);
const [pw, ph] = png(dir + 'wick-ag-lens-promotile.png');
check(pw === 440 && ph === 280, 'small promo tile is 440x280', `small promo tile is ${pw}x${ph}, needs 440x280`);
const [mw, mh] = png(dir + 'marquee-promo-tile.png');
check(mw === 1400 && mh === 560, 'marquee promo tile is 1400x560', `marquee promo tile is ${mw}x${mh}, needs 1400x560`);
const [iw, ih] = png('extension/assets/icons/icon128.png');
check(iw === 128 && ih === 128, 'icon128.png is 128x128', `icon128.png is ${iw}x${ih}`);
check(manifest.description.length <= 132, `manifest description is ${manifest.description.length} characters (limit 132)`, `manifest description is ${manifest.description.length} characters, the limit is 132`);
check(manifest.name.length <= 75, `manifest name is ${manifest.name.length} characters (limit 75)`, 'manifest name is longer than 75 characters');

// ---- git state
console.log('\nGit');
try {
  const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim();
  dirty ? warn(`the working tree has uncommitted changes (${dirty.split('\n').length} files). Publish from a clean, pushed commit.`) : ok('working tree is clean');
  const tags = execFileSync('git', ['tag', '--list', `v${version}`], { cwd: root, encoding: 'utf8' }).trim();
  tags ? warn(`tag v${version} already exists`) : ok(`tag v${version} is not used yet (create it after publishing)`);
} catch (e) { warn('could not read git state: ' + e.message.split('\n')[0]); }

console.log(`\n${failed ? 'FAILED' : 'Passed'}: ${failed} failing, ${warned} warning${warned === 1 ? '' : 's'}.\n`);
process.exit(failed ? 1 : 0);
