const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

const GITHUB_OWNER = 'abundoi';
const GITHUB_REPO = 'novapdfpro-releases';
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

const ALLOWED_UPDATE_HOSTS = new Set([
  'api.github.com',
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com',
  'novapdf.appmys.com',
]);

const MAX_REDIRECTS = 5;

function parseVersionTag(raw) {
  const clean = String(raw || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = clean.split('.').map((p) => {
    const n = parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function compareSemver(a, b) {
  const pa = parseVersionTag(a);
  const pb = parseVersionTag(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

function isAllowedUpdateUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_UPDATE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function parseSha256Sums(text) {
  const map = {};
  const lines = String(text || '').split(/\r?\n/);
  for (const line of lines) {
    const match = line.trim().match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (match) {
      map[match[2].trim()] = match[1].toLowerCase();
    }
  }
  return map;
}

function verifyFileSha256(filePath, expectedHex) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => {
      const actual = hash.digest('hex').toLowerCase();
      if (!expectedHex) {
        return resolve({ actual, verified: false });
      }
      const expected = String(expectedHex).trim().toLowerCase();
      const aBuf = Buffer.from(actual, 'utf8');
      const eBuf = Buffer.from(expected, 'utf8');
      const verified = aBuf.length === eBuf.length && crypto.timingSafeEqual(aBuf, eBuf);
      resolve({ actual, expected, verified });
    });
  });
}

function httpsGetText(urlStr, userAgent, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (!isAllowedUpdateUrl(urlStr)) {
      return reject(new Error(`Blocked untrusted update host: ${urlStr}`));
    }
    if (redirectCount > MAX_REDIRECTS) {
      return reject(new Error('Too many redirects while checking for updates'));
    }

    const req = https.get(
      urlStr,
      {
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/vnd.github+json, application/json, text/plain',
        },
        timeout: 10000,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          return resolve(httpsGetText(nextUrl, userAgent, redirectCount + 1));
        }
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 2 * 1024 * 1024) {
            req.destroy();
            reject(new Error('Update metadata response exceeded safety limit'));
          }
        });
        res.on('end', () => {
          resolve({ status: res.statusCode || 500, body });
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Update check timed out'));
    });
  });
}

function httpsDownloadFile(urlStr, destPath, userAgent, onProgress, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (!isAllowedUpdateUrl(urlStr)) {
      return reject(new Error(`Blocked untrusted download host: ${urlStr}`));
    }
    if (redirectCount > MAX_REDIRECTS) {
      return reject(new Error('Too many redirects during update download'));
    }

    const req = https.get(
      urlStr,
      {
        headers: {
          'User-Agent': userAgent,
          Accept: 'application/octet-stream',
        },
        timeout: 30000,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          return resolve(httpsDownloadFile(nextUrl, destPath, userAgent, onProgress, redirectCount + 1));
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Download failed with HTTP ${res.statusCode}`));
        }

        const totalBytes = parseInt(res.headers['content-length'] || '0', 10) || 0;
        let receivedBytes = 0;
        const fileStream = fs.createWriteStream(destPath);

        res.on('data', (chunk) => {
          receivedBytes += chunk.length;
          if (typeof onProgress === 'function') {
            const percent = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : 0;
            onProgress({ receivedBytes, totalBytes, percent });
          }
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          fileStream.close(() => resolve({ destPath, sizeBytes: receivedBytes }));
        });
        fileStream.on('error', (err) => {
          try {
            if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
          } catch {
            // Ignore cleanup error
          }
          reject(err);
        });
      }
    );

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Update download timed out'));
    });
  });
}

function selectPlatformAsset(assets, platform = process.platform, arch = process.arch) {
  if (!Array.isArray(assets)) return null;
  if (platform === 'win32') {
    return (
      assets.find((a) => /^NovaPDFPro-Setup-x64\.exe$/i.test(a.name)) ||
      assets.find((a) => /\.exe$/i.test(a.name)) ||
      null
    );
  }
  if (platform === 'darwin') {
    if (arch === 'arm64') {
      return (
        assets.find((a) => /mac-arm64\.dmg$/i.test(a.name)) ||
        assets.find((a) => /^NovaPDFPro\.dmg$/i.test(a.name)) ||
        assets.find((a) => /\.dmg$/i.test(a.name)) ||
        null
      );
    }
    return (
      assets.find((a) => /mac-x64\.dmg$/i.test(a.name)) ||
      assets.find((a) => /^NovaPDFPro\.dmg$/i.test(a.name)) ||
      assets.find((a) => /\.dmg$/i.test(a.name)) ||
      null
    );
  }
  return null;
}

class UpdateManager {
  constructor(baseStorageDir, tempDir, currentVersion) {
    this.baseStorageDir = baseStorageDir;
    this.tempDir = tempDir;
    this.currentVersion = String(currentVersion || '1.32.0').replace(/^v/i, '');
    this.prefsPath = path.join(baseStorageDir, 'update-prefs.json');
    this.userAgent = `NovaPDFPro-Desktop/${this.currentVersion}`;
    this.lastCheckResult = null;
  }

  getPreferences() {
    const defaults = {
      autoCheckOnStartup: true,
      skippedVersion: null,
      lastCheckedAt: null,
    };
    try {
      if (fs.existsSync(this.prefsPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.prefsPath, 'utf8'));
        return { ...defaults, ...parsed };
      }
    } catch {
      // Ignore corrupt prefs
    }
    return defaults;
  }

  savePreferences(patch) {
    const next = { ...this.getPreferences(), ...patch };
    try {
      const dir = path.dirname(this.prefsPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.prefsPath, JSON.stringify(next, null, 2), 'utf8');
    } catch {
      // Ignore write error
    }
    return next;
  }

  skipVersion(version) {
    return this.savePreferences({ skippedVersion: version ? String(version).replace(/^v/i, '') : null });
  }

  async checkForUpdates({ manual = false } = {}) {
    const prefs = this.getPreferences();
    const nowIso = new Date().toISOString();

    try {
      const resp = await httpsGetText(LATEST_RELEASE_API, this.userAgent);
      if (resp.status !== 200) {
        return {
          success: false,
          offline: false,
          currentVersion: this.currentVersion,
          updateAvailable: false,
          error: `Release server returned HTTP ${resp.status}`,
          prefs,
        };
      }

      const release = JSON.parse(resp.body);
      const rawTag = String(release.tag_name || '').trim();
      const latestVersion = rawTag.replace(/^v/i, '') || this.currentVersion;
      const assets = Array.isArray(release.assets) ? release.assets : [];

      // Try to read optional latest.json manifest and SHA256SUMS files from the same release
      let manifest = null;
      const checksums = {};

      const manifestAsset = assets.find((a) => a.name === 'latest.json');
      if (manifestAsset && manifestAsset.browser_download_url && isAllowedUpdateUrl(manifestAsset.browser_download_url)) {
        try {
          const mResp = await httpsGetText(manifestAsset.browser_download_url, this.userAgent);
          if (mResp.status === 200) {
            manifest = JSON.parse(mResp.body);
            if (manifest && manifest.checksums && typeof manifest.checksums === 'object') {
              for (const [k, v] of Object.entries(manifest.checksums)) {
                checksums[k] = String(v).toLowerCase();
              }
            }
          }
        } catch {
          // Optional manifest
        }
      }

      const sumAssets = assets.filter((a) => /^SHA256SUMS/i.test(a.name));
      for (const sa of sumAssets) {
        if (!sa.browser_download_url || !isAllowedUpdateUrl(sa.browser_download_url)) continue;
        try {
          const sResp = await httpsGetText(sa.browser_download_url, this.userAgent);
          if (sResp.status === 200) {
            Object.assign(checksums, parseSha256Sums(sResp.body));
          }
        } catch {
          // Optional checksum file
        }
      }

      const effectiveLatest = (manifest && manifest.version) ? String(manifest.version).replace(/^v/i, '') : latestVersion;
      const isNewer = compareSemver(effectiveLatest, this.currentVersion) > 0;
      const platformAsset = selectPlatformAsset(assets);
      const expectedSha256 = platformAsset ? checksums[platformAsset.name] || null : null;

      const updatedPrefs = this.savePreferences({ lastCheckedAt: nowIso });
      const isSkipped = !manual && updatedPrefs.skippedVersion === effectiveLatest;

      const result = {
        success: true,
        offline: false,
        currentVersion: this.currentVersion,
        latestVersion: effectiveLatest,
        releaseName: release.name || `NovaPDFPro v${effectiveLatest}`,
        releaseDate: release.published_at || release.created_at || nowIso,
        releaseNotes: (manifest && Array.isArray(manifest.releaseNotes) && manifest.releaseNotes.length)
          ? manifest.releaseNotes
          : String(release.body || '')
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter(Boolean)
              .slice(0, 12),
        recommended: manifest?.recommended !== false,
        updateAvailable: isNewer,
        shouldPrompt: isNewer && !isSkipped,
        isSkipped,
        assetName: platformAsset?.name || null,
        downloadUrl: platformAsset?.browser_download_url || null,
        sizeBytes: platformAsset?.size || 0,
        expectedSha256,
        releasePageUrl: release.html_url || `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
        prefs: updatedPrefs,
      };

      this.lastCheckResult = result;
      return result;
    } catch (err) {
      return {
        success: false,
        offline: true,
        currentVersion: this.currentVersion,
        updateAvailable: false,
        error: err.message || 'Unable to check for updates (offline)',
        prefs,
      };
    }
  }

  async downloadUpdate({ downloadUrl, assetName, expectedSha256 }, onProgress) {
    if (!downloadUrl || !isAllowedUpdateUrl(downloadUrl)) {
      return { success: false, error: 'Blocked untrusted or missing update download URL.' };
    }
    const safeFileName = path.basename(String(assetName || 'NovaPDFPro-Update.bin').replace(/[<>:"/\\|?*]/g, '_'));
    const destDir = path.join(this.tempDir, 'updates');
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    const destPath = path.join(destDir, safeFileName);

    try {
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      await httpsDownloadFile(downloadUrl, destPath, this.userAgent, onProgress);

      const integrity = await verifyFileSha256(destPath, expectedSha256);
      if (expectedSha256 && !integrity.verified) {
        try {
          fs.unlinkSync(destPath);
        } catch {
          // Ignore
        }
        return {
          success: false,
          error: `Security verification failed: SHA-256 mismatch (expected ${expectedSha256.slice(0, 16)}…, got ${integrity.actual.slice(0, 16)}…). Downloaded file was discarded.`,
        };
      }

      return {
        success: true,
        filePath: destPath,
        sha256: integrity.actual,
        verified: Boolean(expectedSha256 && integrity.verified),
      };
    } catch (err) {
      try {
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      } catch {
        // Ignore
      }
      return { success: false, error: err.message || 'Update download failed' };
    }
  }
}

module.exports = {
  UpdateManager,
  parseVersionTag,
  compareSemver,
  isAllowedUpdateUrl,
  parseSha256Sums,
  verifyFileSha256,
  selectPlatformAsset,
};
