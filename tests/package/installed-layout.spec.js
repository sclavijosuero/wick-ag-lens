// The package must work from the folder npm puts it in, not only from this repository.
//
// Why this exists: the scanner once loaded the audit engine from '../core'. That is the repository's root /core folder,
// so every other test passed. In an installed package '../core' is node_modules/core, which does not exist, the failure
// was swallowed per frame, and every audit came back "no issues" with exit code 0.
//
// What it does: packs the package exactly as `npm pack` would, unpacks it into a temp folder that has no /core beside it
// (so the repository layout cannot help), gives it the dependencies of cli/ through a link, and audits a page with
// known problems. It must find them.
const { test, expect } = require('@playwright/test');
const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { repoRoot } = require('../helpers/paths');

test.describe('installed package layout', () => {
  let tmp;
  test.beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wick-installed-'));
    // Constant command strings, no user input (on Windows `npm` is a .cmd shim that needs a shell).
    const out = execSync(`npm pack ./cli --json --ignore-scripts --pack-destination "${tmp}"`, { cwd: repoRoot, encoding: 'utf8' });
    const tgz = JSON.parse(out)[0].filename;
    execSync(`tar -xzf "${tgz}"`, { cwd: tmp });   // creates <tmp>/package
    fs.symlinkSync(path.join(repoRoot, 'cli', 'node_modules'), path.join(tmp, 'package', 'node_modules'), 'junction');
    fs.writeFileSync(path.join(tmp, 'broken.html'),
      '<!doctype html><html><head><meta charset="utf-8"></head><body><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><button></button><input type="text"></body></html>');
  });
  test.afterAll(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* best effort */ } });

  test('the unpacked package finds the problems in a broken page (it does not report "no issues") @docs', () => {
    const url = 'file:///' + path.join(tmp, 'broken.html').split('\\').join('/');
    const stdout = execSync(`node index.js audit "${url}" --audits="v-empty-buttons,v-unlabeled-inputs,v-missing-alt"`,
      { cwd: path.join(tmp, 'package'), encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
    const report = JSON.parse(stdout.slice(stdout.search(/^\{$/m)));
    expect(Object.keys(report.audit_dictionary).length, 'audits that reported something').toBeGreaterThan(0);
    const total = ['Critical', 'Serious', 'Moderate', 'Minor'].reduce((n, k) => n + report.global_summary[k], 0);
    expect(total, 'issues found in a page with an unnamed button, an unlabeled input and an image without alt').toBeGreaterThan(0);
  });

  test('without its engine files the package fails with a clear error, not with an empty report @docs', () => {
    fs.rmSync(path.join(tmp, 'package', 'core'), { recursive: true, force: true });
    const url = 'file:///' + path.join(tmp, 'broken.html').split('\\').join('/');
    let failed = null;
    try {
      execSync(`node index.js audit "${url}" --audits="v-empty-buttons"`, { cwd: path.join(tmp, 'package'), encoding: 'utf8', stdio: 'pipe' });
    } catch (e) { failed = String(e.stderr || '') + String(e.stdout || ''); }
    expect(failed, 'the command must fail').not.toBeNull();
    expect(failed).toContain('engine files');
  });
});
