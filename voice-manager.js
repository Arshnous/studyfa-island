/**
 * Studyfa Island v4.0 — Zero-Manual-Step Offline Persian Voice Engine (by Arshnous)
 * Bundles tiny whisper.cpp CLI right inside resources/whisper/ plus quantized Persian
 * model (ggml-small-q5_1.bin, ~181MB) — NO Python, NO manual zip, NO downloads, NO API keys!
 */
const { app } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');

const MODEL_CANDIDATES = ['ggml-small-q5_1.bin', 'ggml-base-q5_1.bin'];
const MODEL_FILENAME = 'ggml-small-q5_1.bin';
const MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin';
const MODEL_SIZE_MB = 181;

class VoiceManager {
  constructor(userDataDir) {
    this.voiceDir = path.join(userDataDir, 'voice');
    this.modelPath = path.join(this.voiceDir, MODEL_FILENAME);
    this.localBridgeUrl = 'http://127.0.0.1:47821';
    this.downloading = false;
    this.downloadProgress = 0;
    this.downloadGotMb = 0;
    this.downloadTotalMb = MODEL_SIZE_MB;
    this.downloadError = null;
  }

  getPartialBytes() {
    const partPath = `${this.modelPath}.part`;
    try {
      if (fs.existsSync(partPath)) return fs.statSync(partPath).size;
    } catch { /* ignore */ }
    return 0;
  }

  findBundledCli() {
    const roots = [
      path.join(process.resourcesPath || '', 'whisper'),
      path.join(__dirname, 'resources', 'whisper'),
      path.join(this.voiceDir, 'bin'),
    ];
    const names = ['whisper-cli.exe', 'main.exe'];
    // Strictly prefer whisper-cli.exe over deprecated main.exe (alphabetical readdir picked main.exe first!)
    const walk = (dir, targetName, depth = 0) => {
      if (!dir || depth > 3 || !fs.existsSync(dir)) return null;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          const hit = walk(full, targetName, depth + 1);
          if (hit) return hit;
        } else if (entry.name.toLowerCase() === targetName) {
          return full;
        }
      }
      return null;
    };
    for (const targetName of names) {
      for (const r of roots) {
        const hit = walk(r, targetName);
        if (hit) return hit;
      }
    }
    return null;
  }

  checkExternalBridge() {
    return new Promise((resolve) => {
      const req = http.get(`${this.localBridgeUrl}/health`, { timeout: 800 }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          try {
            const j = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            resolve(Boolean(j?.ok && j?.whisper?.ready));
          } catch { resolve(false); }
        });
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => { req.destroy(); resolve(false); });
    });
  }

  findBundledModel() {
    const candidates = [];
    for (const name of MODEL_CANDIDATES) {
      candidates.push(path.join(process.resourcesPath || '', 'whisper', 'models', name));
      candidates.push(path.join(__dirname, 'resources', 'whisper', 'models', name));
      candidates.push(path.join(this.voiceDir, name));
    }
    for (const p of candidates) {
      try {
        if (p && fs.existsSync(p) && fs.statSync(p).size > 20_000_000) {
          return p;
        }
      } catch { /* ignore */ }
    }
    return null;
  }

  async getStatus() {
    const hasExt = await this.checkExternalBridge();
    const modelPath = this.findBundledModel();
    const hasModel = Boolean(modelPath);
    const cliPath = this.findBundledCli();
    const partialBytes = this.getPartialBytes();
    const partialMb = Math.round((partialBytes / (1024 * 1024)) * 10) / 10;
    return {
      ready: hasExt || (hasModel && Boolean(cliPath)),
      mode: hasExt ? 'external_bridge' : hasModel && cliPath ? 'whisper_cpp' : 'needs_model',
      hasModel,
      hasCli: Boolean(cliPath),
      bundled: Boolean(modelPath && modelPath !== this.modelPath),
      modelSizeMb: MODEL_SIZE_MB,
      hasPartial: !hasModel && partialBytes > 100_000,
      partialMb,
      downloading: this.downloading,
      downloadProgress: this.downloadProgress,
      downloadGotMb: this.downloadGotMb,
      downloadTotalMb: this.downloadTotalMb,
      downloadError: this.downloadError,
    };
  }

  async transcribeWavBuffer(wavBuf, hint = '') {
    // 1. Prefer faster-whisper bridge if running locally on creator's PC
    if (await this.checkExternalBridge()) {
      return new Promise((resolve) => {
        const u = new URL(`${this.localBridgeUrl}/transcribe?hint=${encodeURIComponent(hint)}`);
        const req = http.request(
          { hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: 'POST', timeout: 20000, headers: { 'Content-Type': 'audio/wav', 'Content-Length': wavBuf.length } },
          (res) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => {
              try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
              catch { resolve({ ok: false, error: 'پاسخ نامعتبر' }); }
            });
          }
        );
        req.on('error', () => resolve({ ok: false, error: 'سرویس صدا قطع شد' }));
        req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'زمان تمام شد' }); });
        req.write(wavBuf); req.end();
      });
    }

    // 2. Built-in whisper.cpp CLI + bundled quantized Persian model (zero downloads!)
    const cli = this.findBundledCli();
    const activeModel = this.findBundledModel();
    if (!cli || !activeModel) {
      return {
        ok: false,
        needsSetup: true,
        error: 'مدل صوتی آفلاین در دسترس نیست.',
      };
    }

    // Fast PCM16 RMS silence gate (returns in ~1ms instead of Whisper hallucinating "ال ال"!)
    if (wavBuf && wavBuf.length > 44 && wavBuf.slice(0, 4).toString('ascii') === 'RIFF') {
      const sampleCount = Math.floor((wavBuf.length - 44) / 2);
      if (sampleCount < 1600) {
        return { ok: true, text: '', silent: true };
      }
      let sumSq = 0;
      for (let i = 0; i < sampleCount; i++) {
        const s = wavBuf.readInt16LE(44 + i * 2) / 32768;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / sampleCount);
      if (rms < 0.0055) {
        return { ok: true, text: '', silent: true, rms };
      }
    }

    fs.mkdirSync(this.voiceDir, { recursive: true });
    const stamp = Date.now();
    const tmpWav = path.join(this.voiceDir, `cmd-${stamp}.wav`);
    const tmpBase = path.join(this.voiceDir, `cmd-${stamp}`);
    const tmpTxt = `${tmpBase}.txt`;
    fs.writeFileSync(tmpWav, wavBuf);

    return new Promise((resolve) => {
      // IMPORTANT: Do NOT pass non-ASCII Persian --prompt via argv on Windows!
      // whisper-cli.exe parses argv in the ANSI codepage (CP1252) which turns Persian
      // into literal '????', poisoning Whisper's output into '?????'!
      // -otxt writes clean UTF-8 regardless of Windows system locale.
      const threads = String(Math.min(8, Math.max(4, (os.cpus() || []).length - 2)));
      const args = [
        '-m', activeModel,
        '-f', tmpWav,
        '-l', 'fa',
        '-nt', '-np',
        '-t', threads,
        '-bs', '2',
        '-bo', '2',
        '-otxt', '-of', tmpBase,
      ];
      const proc = spawn(cli, args, { windowsHide: true, cwd: path.dirname(cli) });
      let stderr = '';
      let settled = false;
      const done = (payload) => {
        if (settled) return;
        settled = true;
        clearTimeout(killer);
        cleanup();
        resolve(payload);
      };
      proc.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
      const killer = setTimeout(() => {
        try { proc.kill(); } catch { /* ignore */ }
        done({ ok: false, error: 'زمان تشخیص صدا تمام شد — دوباره امتحان کن' });
      }, 15000);
      const cleanup = () => {
        try { fs.unlinkSync(tmpWav); } catch { /* ignore */ }
        try { fs.unlinkSync(tmpTxt); } catch { /* ignore */ }
      };
      proc.on('close', (code) => {
        let text = '';
        try {
          if (fs.existsSync(tmpTxt)) {
            text = fs.readFileSync(tmpTxt, 'utf8').replace(/\[.*?\]/g, '').trim();
          }
        } catch { /* ignore */ }
        // Guard against pure-punctuation / '?' outputs
        const hasLetters = /[\p{L}\p{N}]/u.test(text);
        if (!hasLetters) text = '';
        if (code !== 0 && !text) {
          done({ ok: false, error: stderr.slice(0, 120) || 'خطا در اجرای موتور صدا' });
        } else {
          done({ ok: true, text, silent: !text });
        }
      });
      proc.on('error', (err) => {
        done({ ok: false, error: err.message });
      });
    });
  }

  _downloadFile(url, destPath, onProgress) {
    return new Promise((resolve, reject) => {
      let retriedFresh = false;
      const go = (u, startOffset = 0, depth = 0) => {
        if (depth > 8) { reject(new Error('Too many redirects')); return; }
        const mod = u.startsWith('https:') ? https : http;
        const headers = { 'User-Agent': 'Studyfa-Island/4.2' };
        if (startOffset > 0) headers.Range = `bytes=${startOffset}-`;

        const req = mod.get(u, { headers }, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            go(new URL(res.headers.location, u).href, startOffset, depth + 1);
            return;
          }
          if (res.statusCode === 416 && startOffset > 0 && !retriedFresh) {
            res.resume();
            retriedFresh = true;
            try { fs.unlinkSync(destPath); } catch { /* ignore */ }
            go(url, 0, 0);
            return;
          }
          if (res.statusCode !== 200 && res.statusCode !== 206) {
            res.resume();
            reject(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          const isPartial = res.statusCode === 206 && startOffset > 0;
          const contentLen = parseInt(res.headers['content-length'] || '0', 10);
          let total = isPartial ? startOffset + contentLen : contentLen;
          const cr = res.headers['content-range'];
          if (cr && /\/(\d+)$/.test(cr)) {
            total = parseInt(cr.match(/\/(\d+)$/)[1], 10);
          }
          let got = isPartial ? startOffset : 0;
          const out = fs.createWriteStream(destPath, { flags: isPartial ? 'a' : 'w' });
          let lastEmit = 0;
          const emit = (force = false) => {
            if (!onProgress) return;
            const now = Date.now();
            if (!force && now - lastEmit < 120) return;
            lastEmit = now;
            const pct = total > 0 ? Math.min(100, Math.round((got / total) * 100)) : 0;
            onProgress({
              pct,
              gotBytes: got,
              totalBytes: total,
              gotMb: Math.round((got / (1024 * 1024)) * 10) / 10,
              totalMb: total > 0 ? Math.round((total / (1024 * 1024)) * 10) / 10 : MODEL_SIZE_MB,
              resumed: isPartial,
            });
          };
          emit(true);
          res.on('data', (chunk) => {
            got += chunk.length;
            emit(false);
          });
          res.pipe(out);
          out.on('finish', () => {
            emit(true);
            out.close(() => {
              if (total > 0 && got < total) {
                reject(new Error(`دانلود ناقص بود (${Math.round(got / 1048576)}/${Math.round(total / 1048576)} MB) — دوباره بزن تا ادامه پیدا کنه`));
              } else {
                resolve({ total, got });
              }
            });
          });
          out.on('error', (err) => reject(err));
          res.on('error', (err) => reject(err));
        });
        req.setTimeout(45000, () => {
          req.destroy(new Error('اتصال قطع شد — روی دانلود بزن تا از همین‌جا ادامه پیدا کنه'));
        });
        req.on('error', reject);
      };
      const existing = this.getPartialBytes();
      go(url, existing > 0 ? existing : 0, 0);
    });
  }

  async downloadModelPack(onProgress) {
    if (this.downloading) return { ok: false, error: 'دانلود در حال انجام است' };
    this.downloading = true;
    this.downloadError = null;
    try {
      fs.mkdirSync(this.voiceDir, { recursive: true });
      const tmp = `${this.modelPath}.part`;
      const result = await this._downloadFile(MODEL_URL, tmp, (p) => {
        this.downloadProgress = p.pct;
        this.downloadGotMb = p.gotMb;
        this.downloadTotalMb = p.totalMb;
        if (onProgress) onProgress(p);
      });
      const stat = fs.statSync(tmp);
      if (stat.size < 180_000_000 || (result.total > 0 && stat.size !== result.total)) {
        throw new Error('فایل مدل کامل دانلود نشده — دوباره امتحان کن');
      }
      if (fs.existsSync(this.modelPath)) fs.unlinkSync(this.modelPath);
      fs.renameSync(tmp, this.modelPath);
      this.downloading = false;
      this.downloadProgress = 100;
      this.downloadGotMb = Math.round((stat.size / (1024 * 1024)) * 10) / 10;
      return { ok: true, status: await this.getStatus() };
    } catch (err) {
      this.downloading = false;
      this.downloadError = err.message;
      return { ok: false, error: err.message, status: await this.getStatus() };
    }
  }
}

module.exports = { VoiceManager };
