import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  UpdateManager,
  compareSemver,
  parseVersionTag,
  isAllowedUpdateUrl,
  parseSha256Sums,
  verifyFileSha256,
  selectPlatformAsset,
} = require('../electron/updateManager.cjs');

test('UpdateManager: SemVer parsing and comparison handles v01.31 vs 1.32.0 cleanly', () => {
  assert.deepEqual(parseVersionTag('v01.31'), [1, 31, 0]);
  assert.deepEqual(parseVersionTag('v1.32.0'), [1, 32, 0]);
  assert.equal(compareSemver('1.32.0', 'v01.31'), 1);
  assert.equal(compareSemver('v1.32.0', '1.32.0'), 0);
  assert.equal(compareSemver('1.31.0', '1.32.0'), -1);
  assert.equal(compareSemver('2.0.0', '1.99.9'), 1);
});

test('UpdateManager: Strict HTTPS host allowlist blocks untrusted URLs', () => {
  assert.equal(
    isAllowedUpdateUrl('https://github.com/abundoi/novapdfpro-releases/releases/download/v1.32.0/NovaPDFPro-Setup-x64.exe'),
    true
  );
  assert.equal(
    isAllowedUpdateUrl('https://release-assets.githubusercontent.com/some-asset'),
    true
  );
  assert.equal(isAllowedUpdateUrl('https://novapdf.appmys.com/latest.json'), true);
  assert.equal(isAllowedUpdateUrl('http://github.com/abundoi/novapdfpro-releases'), false);
  assert.equal(isAllowedUpdateUrl('https://evil.example.com/NovaPDFPro-Setup-x64.exe'), false);
  assert.equal(isAllowedUpdateUrl('file:///C:/Windows/System32/cmd.exe'), false);
});

test('UpdateManager: SHA-256 verification detects valid and tampered installers', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novapdfpro-upd-test-'));
  try {
    const sampleFile = path.join(tmpDir, 'sample.bin');
    const payload = Buffer.from('NovaPDFPro verified installer payload v1.32.0');
    fs.writeFileSync(sampleFile, payload);
    const expectedHash = crypto.createHash('sha256').update(payload).digest('hex');

    const parsed = parseSha256Sums(`${expectedHash}  NovaPDFPro-Setup-x64.exe\n`);
    assert.equal(parsed['NovaPDFPro-Setup-x64.exe'], expectedHash);

    const ok = await verifyFileSha256(sampleFile, expectedHash);
    assert.equal(ok.verified, true);
    assert.equal(ok.actual, expectedHash);

    const tampered = await verifyFileSha256(sampleFile, '0'.repeat(64));
    assert.equal(tampered.verified, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('UpdateManager: Platform asset selection picks correct installer per OS/arch', () => {
  const assets = [
    { name: 'NovaPDFPro-Setup-x64.exe', browser_download_url: 'https://github.com/abundoi/novapdfpro-releases/a' },
    { name: 'NovaPDFPro-1.32.0-mac-arm64.dmg', browser_download_url: 'https://github.com/abundoi/novapdfpro-releases/b' },
    { name: 'NovaPDFPro-1.32.0-mac-x64.dmg', browser_download_url: 'https://github.com/abundoi/novapdfpro-releases/c' },
    { name: 'NovaPDFPro.dmg', browser_download_url: 'https://github.com/abundoi/novapdfpro-releases/d' },
  ];
  assert.equal(selectPlatformAsset(assets, 'win32', 'x64')?.name, 'NovaPDFPro-Setup-x64.exe');
  assert.equal(selectPlatformAsset(assets, 'darwin', 'arm64')?.name, 'NovaPDFPro-1.32.0-mac-arm64.dmg');
  assert.equal(selectPlatformAsset(assets, 'darwin', 'x64')?.name, 'NovaPDFPro-1.32.0-mac-x64.dmg');
});

test('UpdateManager: User preferences persist skipVersion and autoCheckOnStartup locally', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novapdfpro-prefs-test-'));
  try {
    const mgr = new UpdateManager(tmpDir, tmpDir, '1.31.0');
    assert.equal(mgr.getPreferences().autoCheckOnStartup, true);
    assert.equal(mgr.getPreferences().skippedVersion, null);

    mgr.savePreferences({ autoCheckOnStartup: false });
    mgr.skipVersion('v1.32.0');

    const reloaded = new UpdateManager(tmpDir, tmpDir, '1.31.0');
    assert.equal(reloaded.getPreferences().autoCheckOnStartup, false);
    assert.equal(reloaded.getPreferences().skippedVersion, '1.32.0');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Security Hardening: Production locks, refresh signature verification, backup containment & upgrade preservation', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const mainSrc = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8');
  const licSrc = fs.readFileSync(path.join(root, 'electron/licenseManager.cjs'), 'utf8');
  const macWorkflow = fs.readFileSync(path.join(root, '.github/workflows/build-macos.yml'), 'utf8');
  const setupCs = fs.readFileSync(path.join(root, 'installer/NovaPDFPro-Setup.cs'), 'utf8');

  // 1. Packaged release lock in main.cjs & licenseManager.cjs
  assert.ok(mainSrc.includes('app.isPackaged'), 'main.cjs must lock productionRelease when app.isPackaged');
  assert.ok(licSrc.includes('app.isPackaged'), 'licenseManager.cjs must lock productionRelease when app.isPackaged');

  // 2. macOS CI workflow bakes productionRelease:true
  assert.ok(
    macWorkflow.includes('"productionRelease":true'),
    'macOS build workflow must bake productionRelease:true into electron/build-config.json'
  );

  // 3. licenseManager.refresh() verifies Ed25519 signature before writing license.dat
  const refreshSection = licSrc.slice(licSrc.indexOf('async refresh('), licSrc.indexOf('async deactivate('));
  assert.ok(
    refreshSection.includes('verifyEd25519Token(resp.data.token, this.machineFingerprint)'),
    'licenseManager.refresh() must verify Ed25519 signature before storing refreshed token'
  );

  // 4. fs:save-backup enforces basename & containment inside paths.backups
  const backupSection = mainSrc.slice(mainSrc.indexOf("ipcMain.handle('fs:save-backup'"), mainSrc.indexOf("ipcMain.handle('fs:list-backups'"));
  assert.ok(/path\s*\.\s*basename\(/.test(backupSection), 'fs:save-backup must strip directory traversal with path.basename');
  assert.ok(backupSection.includes('fullPath.startsWith(resolvedBackups)'), 'fs:save-backup must enforce containment');

  // 5. update:install enforces containment inside paths.temp/updates
  assert.ok(
    mainSrc.includes("const updatesRoot = path.resolve(paths.temp, 'updates') + path.sep;"),
    'update:install must restrict launch to verified updates cache directory'
  );

  // 6. Windows installer preserves user license data on upgrade
  assert.ok(
    setupCs.includes('license key, validity & local settings will be preserved'),
    'Windows installer must perform in-place upgrade preserving user license data'
  );
});
