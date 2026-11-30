// Builds the Chrome Web Store upload: dist/wick-ag-lens-extension-<version>.zip
//
//   node scripts/package-extension.js        (or: npm run pack:extension)
//
// What it does, in order:
//   1. runs `node build.js`, so extension/core is a fresh copy of /core;
//   2. checks that the manifest version matches the npm package version;
//   3. zips the extension folder, WITHOUT the files the store does not need:
//        - README.md (documentation for GitHub, not for the extension),
//        - every image in assets/images that the extension itself does not show.
//      The in-panel documentation (core/docs-content.js) shows some of those images, so the script reads
//      docs-content.js and keeps exactly the images it references. Store screenshots and promo tiles stay out.
//   4. prints the content of the zip and its size.
//
// It only writes into dist/ (git-ignored). It never uploads anything.
// No dependencies: it writes the zip itself with Node's zlib (entries are sorted and carry a fixed date, so the same
// sources give the same zip).

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const extDir = path.join(root, 'extension');
const distDir = path.join(root, 'dist');

// ---------- 1. build
execFileSync(process.execPath, [path.join(root, 'build.js')], { cwd: root, stdio: 'inherit' });

// ---------- 2. versions
const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
const cliPkg = JSON.parse(fs.readFileSync(path.join(root, 'cli', 'package.json'), 'utf8'));
if (manifest.version !== cliPkg.version) {
  console.error(`Version mismatch: extension manifest ${manifest.version} vs npm package ${cliPkg.version}. Fix before packaging.`);
  process.exit(1);
}

// ---------- 3. which files go in
const docsContent = fs.readFileSync(path.join(extDir, 'core', 'docs-content.js'), 'utf8');
const shownImages = new Set([...docsContent.matchAll(/assets\/images\/([\w.-]+)/g)].map((m) => `assets/images/${m[1]}`));

function walk(dir, base = '') {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const rel = base ? `${base}/${name}` : name;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) out.push(...walk(full, rel));
    else out.push(rel);
  }
  return out;
}

const all = walk(extDir);
const included = all.filter((rel) => {
  if (rel === 'README.md') return false;
  if (rel.startsWith('assets/images/')) return shownImages.has(rel);
  if (/\.(map|log)$/.test(rel) || rel.startsWith('.')) return false;
  return true;
});
for (const img of shownImages) {
  if (!all.includes(img)) { console.error(`docs-content.js shows ${img}, but the file does not exist.`); process.exit(1); }
}

// ---------- 4. write the zip (deflate, no zip64: the extension is a few MB)
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

const DOS_TIME = 0;                              // 00:00:00
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // 2026-01-01, fixed on purpose
const parts = [];
const central = [];
let offset = 0;
for (const rel of included) {
  const data = fs.readFileSync(path.join(extDir, rel));
  const name = Buffer.from(rel, 'utf8');
  const packed = zlib.deflateRawSync(data, { level: 9 });
  const useDeflate = packed.length < data.length;
  const body = useDeflate ? packed : data;
  const method = useDeflate ? 8 : 0;
  const crc = crc32(data);

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(method, 8); local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
  parts.push(local, name, body);

  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0x0800, 8);
  cd.writeUInt16LE(method, 10); cd.writeUInt16LE(DOS_TIME, 12); cd.writeUInt16LE(DOS_DATE, 14);
  cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(data.length, 24);
  cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(offset, 42);
  central.push(cd, name);
  offset += local.length + name.length + body.length;
}
const cdBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(included.length, 8); end.writeUInt16LE(included.length, 10);
end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(offset, 16);

fs.mkdirSync(distDir, { recursive: true });
const zipPath = path.join(distDir, `wick-ag-lens-extension-${manifest.version}.zip`);
fs.writeFileSync(zipPath, Buffer.concat([...parts, cdBuf, end]));

const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log(`\nWrote ${path.relative(root, zipPath)} (${kb(fs.statSync(zipPath).size)}), ${included.length} files, manifest.json at the zip root.`);
console.log(`Left out: README.md and ${all.filter((r) => r.startsWith('assets/images/')).length - shownImages.size} images the extension does not show (store screenshots, promo tiles).`);
for (const rel of included) console.log('  ' + rel);
