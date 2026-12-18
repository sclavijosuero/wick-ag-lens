// Disposable copy of the broken shop, so the self-healing skill can edit it without destroying the originals.
//
//   node samples/broken-shop/sandbox.mjs              reset the copy, then serve it   (run from your project root)
//   node samples/broken-shop/sandbox.mjs --no-serve   only reset the copy
//
// The copy lives in ./.heal-sandbox/broken-shop (relative to where you run this; it is git-ignored in this repo).
// Point the healer at that folder: "Only edit files under .heal-sandbox/broken-shop/".
// Run this again at any time to throw away the changes and get the broken site back.
// Same port as the original (BROKEN_SHOP_PORT, default 4400), so stop the original server first.
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const source = path.dirname(fileURLToPath(import.meta.url));
const target = path.resolve(process.cwd(), '.heal-sandbox', 'broken-shop');

if (target === source || target.startsWith(source + path.sep)) {
  console.error('Refusing to run: the sandbox folder would be inside the source folder.');
  process.exit(1);
}

try {
  fs.rmSync(target, { recursive: true, force: true });
} catch (error) {
  console.error(`Could not remove ${target} (${error.code}).`);
  console.error('A server started from this folder is probably still running: stop it (Ctrl+C) and run this again.');
  process.exit(1);
}
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.cpSync(source, target, {
  recursive: true,
  filter: (file) => path.basename(file) !== 'sandbox.mjs',
});
console.log(`Fresh broken copy in ${target}`);

if (process.argv.includes('--no-serve')) process.exit(0);

console.log('Serving the copy. Press Ctrl+C to stop. Re-run this command to reset it.');
const child = spawn(process.execPath, ['server.mjs'], { cwd: target, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => child.kill('SIGINT'));
process.on('SIGTERM', () => child.kill('SIGTERM'));
