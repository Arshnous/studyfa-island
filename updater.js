/**
 * Auto-Updater Wrapper (electron-updater) — Created by Arshnous
 * Works seamlessly once Arshnous sets a GitHub Releases repo (or generic HTTP update URL).
 * Gracefully reports "unconfigured" without errors until a feed URL/repo is configured.
 */
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

const DEFAULT_FEED = {
  provider: 'github',
  owner: 'Arshnous',
  repo: 'studyfa-island',
};

class UpdateManager {
  constructor(userDataDir, onStatus, onBeforeInstall = null) {
    this.configPath = path.join(userDataDir, 'update-config.json');
    this.logPath = path.join(userDataDir, 'update-debug.log');
    this.onStatus = onStatus;
    this.onBeforeInstall = onBeforeInstall;
    this.status = { state: 'idle', message: '', version: app.getVersion(), availableVersion: '', progress: 0 };
    this._listenersAttached = false;
    this._activeFeedKey = '';
    this._checking = false;
    this._retryTimer = null;
  }

  loadFeedConfig() {
    if (fs.existsSync(this.configPath)) {
      try {
        const cfg = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        if (cfg?.url && /^https?:\/\//i.test(cfg.url)) return cfg;
        if (cfg?.provider === 'github' && cfg?.owner && cfg?.repo) return cfg;
      } catch { /* fall back to default */ }
    }
    return { ...DEFAULT_FEED };
  }

  saveFeedConfig(feed) {
    fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(feed || {}, null, 2), 'utf8');
  }

  _log(msg) {
    try { fs.appendFileSync(this.logPath, `[${new Date().toISOString()}] ${msg}\n`, 'utf8'); } catch { /* ignore */ }
  }

  _emit(patch) {
    this.status = { ...this.status, ...patch };
    this._log(`${this.status.state} | v=${this.status.availableVersion || '-'} | p=${this.status.progress || 0}% | ${this.status.message || ''}`);
    if (this.onStatus) this.onStatus(this.status);
  }

  init() {
    if (!autoUpdater || !app.isPackaged) return;
    const feed = this.loadFeedConfig();
    if (!feed) {
      this._emit({ state: 'unconfigured', message: 'آدرس سرور آپدیت هنوز تنظیم نشده' });
      return;
    }
    try {
      autoUpdater.autoDownload = true;
      autoUpdater.allowDowngrade = false;
      autoUpdater.autoInstallOnAppQuit = false; // Handled explicitly via silent quitAndInstall(true, true)
      const feedKey = feed.provider === 'github' ? `gh:${feed.owner}/${feed.repo}` : `url:${feed.url}`;
      if (this._activeFeedKey !== feedKey) {
        if (feed.provider === 'github') {
          autoUpdater.setFeedURL({ provider: 'github', owner: feed.owner, repo: feed.repo });
        } else {
          autoUpdater.setFeedURL({ provider: 'generic', url: feed.url });
        }
        this._activeFeedKey = feedKey;
      }
      if (!this._listenersAttached) {
        this._listenersAttached = true;
        autoUpdater.on('checking-for-update', () => this._emit({ state: 'checking', message: 'در حال بررسی نسخه جدید…' }));
        autoUpdater.on('update-available', (info) => {
          this._checking = false;
          if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
          this._emit({ state: 'downloading', availableVersion: info.version, progress: 0, message: `در حال دریافت نسخه ${info.version}…` });
        });
        autoUpdater.on('download-progress', (p) => {
          const pct = Math.round(p.percent || 0);
          this._emit({ state: 'downloading', progress: pct, message: `در حال دریافت نسخه جدید… ${pct}٪` });
        });
        autoUpdater.on('update-downloaded', (info) => {
          this._checking = false;
          if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
          this._emit({ state: 'ready', availableVersion: info.version, progress: 100, message: `نسخه ${info.version} آماده نصب است!` });
        });
        autoUpdater.on('update-not-available', () => {
          this._checking = false;
          if (this._retryTimer) { clearTimeout(this._retryTimer); this._retryTimer = null; }
          this._emit({ state: 'latest', message: 'به‌روزترین نسخه نصبه' });
        });
        autoUpdater.on('error', (err) => {
          this._checking = false;
          this._emit({ state: 'error', message: err?.message || 'خطا در بررسی آپدیت' });
          if (!this._retryTimer) {
            this._retryTimer = setTimeout(() => { this._retryTimer = null; this.checkNow(); }, 20000);
          }
        });
      }
      if (this.status.state === 'idle' || this.status.state === 'unconfigured') {
        this._emit({ state: 'ready_feed', message: `متصل به ${feed.owner ? `${feed.owner}/${feed.repo}` : feed.url}` });
      }
    } catch (err) {
      this._emit({ state: 'error', message: err?.message || 'خطا' });
    }
  }

  async checkNow() {
    if (!autoUpdater || !app.isPackaged) {
      this._emit({ state: 'unconfigured', message: 'بررسی خودکار فقط در نسخه نصب‌شده با سرور آپدیت فعال می‌شه' });
      return this.status;
    }
    const feed = this.loadFeedConfig();
    if (!feed) {
      this._emit({ state: 'unconfigured', message: 'برای آپدیت خودکار همه کاربرها، یک لینک GitHub Releases یا سرور تنظیم کن' });
      return this.status;
    }
    if (this.status.state === 'downloading' || this.status.state === 'ready') {
      if (this.onStatus) this.onStatus(this.status);
      return this.status;
    }
    if (this._checking) return this.status;
    try {
      this._checking = true;
      this.init();
      await autoUpdater.checkForUpdates();
    } catch (err) {
      this._checking = false;
      this._emit({ state: 'error', message: err?.message || 'خطا در اتصال به سرور آپدیت' });
    }
    return this.status;
  }

  installNow() {
    if (autoUpdater && this.status.state === 'ready') {
      this._log('Calling quitAndInstall(true, true)...');
      if (typeof this.onBeforeInstall === 'function') this.onBeforeInstall();
      // isSilent=true (zero setup wizard!), isForceRunAfter=true (auto-relaunch updated app!)
      setTimeout(() => {
        try { autoUpdater.quitAndInstall(true, true); }
        catch (err) { this._log('quitAndInstall ERR: ' + err.message); }
      }, 200);
    }
  }
}

module.exports = { UpdateManager };
