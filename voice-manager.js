/**
 * Studyfa Island — Zero-Bug Offline Persian Voice Engine (by Arshnous)
 * - Bundles whisper.cpp CLI + VC++ runtime DLLs inside resources/whisper/
 * - Two 1-click GGML Persian models:
 *     - 'base'  (ggml-base-q5_1.bin,  ~57MB, RECOMMENDED default — fast download & fast CPU!)
 *     - 'small' (ggml-small-q5_1.bin, ~181MB, high-accuracy option)
 * - Proxy-aware download via Electron net.request (honors Windows VPN/System Proxy!)
 *   with automatic HTTP Range resume, auto-retry on stalls/resets, cancel, speed & ETA,
 *   plus 1-click local .bin import for Telegram/browser/IDM downloads.
 * - Safe on Persian/Unicode Windows usernames (uses cwd + relative ASCII filenames).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');

let electronNet = null;
try {
  electronNet = require('electron').net || null;
} catch {
  electronNet = null;
}

const MODELS = {
  base: {
    id: 'base',
    filename: 'ggml-base-q5_1.bin',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin',
    sizeMb: 57,
    minBytes: 55_000_000,
    label: 'سریع و کم‌حجم (پیشنهادی)',
  },
  small: {
    id: 'small',
    filename: 'ggml-small-q5_1.bin',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin',
    sizeMb: 181,
    minBytes: 180_000_000,
    label: 'دقیق‌تر',
  },
};

// Prefer 'small' if user already has it; otherwise default to lightweight 'base' (57MB).
const MODEL_PRIORITY = ['small', 'base'];
const DEFAULT_VARIANT = 'base';
const GGML_MAGIC = Buffer.from([0x6c, 0x6d, 0x67, 0x67]); // 'lmgg'

const HALLUCINATION_RX = /^(?:ممنون\s*(?:از\s*)?(?:شما|تماشا[یي]\s*شما)?|مرسی\s*(?:از\s*)?(?:شما|تماشا[یي]\s*شما)?|زیرنویس.*|پایان|خدانگهدار|خداحافظ|تشکر|با\s*تشکر|موسیقی|سکوت|thank you.*|thanks for watching.*|subtitles?.*|♪+)$/i;

function isAsciiPath(p) {
  return /^[\x00-\x7F]*$/.test(String(p || ''));
}

function isValidGgmlFile(filePath, minBytes = 20_000_000) {
  let fd = null;
  try {
    if (!filePath || !fs.existsSync(filePath)) return false;
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size < minBytes) return false;
    fd = fs.openSync(filePath, 'r');
    const hdr = Buffer.alloc(4);
    const n = fs.readSync(fd, hdr, 0, 4, 0);
    return n === 4 && hdr.equals(GGML_MAGIC);
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
  }
}

function mapSpawnExitError(code, stderrText) {
  const s = String(stderrText || '').trim();
  const uCode = code >>> 0;
  if (uCode === 0xC0000135) {
    return 'فایل سیستمی موتور صدا (VC++ Runtime) پیدا نشد — برنامه را به آخرین نسخه آپدیت کن.';
  }
  if (uCode === 0xC000007B || uCode === 0xC0000005 || uCode === 0xC0000142) {
    return 'موتور صدا روی این ویندوز خطا داد — نسخه برنامه را آپدیت کن یا آنتی‌ویروس را بررسی کن.';
  }
  if (/failed to open|failed to load model|invalid model/i.test(s)) {
    return 'فایل مدل صدا خراب یا ناقص است — یک‌بار دوباره دانلود یا ایمپورت کن.';
  }
  if (/access is denied|permission denied/i.test(s)) {
    return 'آنتی‌ویروس یا دسترسی ویندوز جلوی اجرای موتور صدا را گرفت.';
  }
  return s ? s.slice(0, 140) : 'خطا در اجرای موتور صدا — دوباره امتحان کن.';
}

function cleanWhisperText(raw) {
  let text = String(raw || '')
    .replace(/^\uFEFF/, '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:موسیقی|سکوت|خنده|نفس|سرفه|آهنگ|music|silence|applause|laughter|blank_audio)[^)]*\)/gi, ' ')
    .replace(/[♪♫]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip outer quotes/punctuation noise
  text = text.replace(/^[«»"'.,،!؟?\-–—:;]+|[«»"'.,،!؟?\-–—:;]+$/g, '').trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return '';
  if (HALLUCINATION_RX.test(text)) return '';
  return text;
}

class VoiceManager {
  constructor(userDataDir) {
    this.voiceDir = path.join(userDataDir, 'voice');
    this.modelPath = path.join(this.voiceDir, MODELS[DEFAULT_VARIANT].filename);
    this.localBridgeUrl = 'http://127.0.0.1:47821';
    this.downloading = false;
    this.downloadVariant = DEFAULT_VARIANT;
    this.downloadProgress = 0;
    this.downloadGotMb = 0;
    this.downloadTotalMb = MODELS[DEFAULT_VARIANT].sizeMb;
    this.downloadSpeedMbps = 0;
    this.downloadEtaSec = null;
    this.downloadRetryNote = '';
    this.downloadError = null;
    this._cancelRequested = false;
    this._activeReq = null;
    this._activeProc = null;
    this._seq = 0;
  }

  getSpec(variant) {
    return MODELS[variant] || MODELS[DEFAULT_VARIANT];
  }

  getModelPath(variant = DEFAULT_VARIANT) {
    return path.join(this.voiceDir, this.getSpec(variant).filename);
  }

  getPartPath(variant = DEFAULT_VARIANT) {
    return `${this.getModelPath(variant)}.part`;
  }

  getPartialBytes(variant = DEFAULT_VARIANT) {
    const p = this.getPartPath(variant);
    try {
      if (fs.existsSync(p)) return fs.statSync(p).size;
    } catch { /* ignore */ }
    return 0;
  }

  findBestPartial() {
    for (const v of MODEL_PRIORITY) {
      const bytes = this.getPartialBytes(v);
      if (bytes > 100_000) {
        return { variant: v, bytes, mb: Math.round((bytes / 1048576) * 10) / 10, totalMb: MODELS[v].sizeMb };
      }
    }
    return null;
  }

  findBundledCli() {
    const roots = [
      path.join(process.resourcesPath || '', 'whisper'),
      path.join(__dirname, 'resources', 'whisper'),
      path.join(this.voiceDir, 'bin'),
    ];
    const names = ['whisper-cli.exe', 'main.exe'];
    const walk = (dir, targetName, depth = 0) => {
      if (!dir || depth > 3 || !fs.existsSync(dir)) return null;
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
      for (const entry of entries) {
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
      const req = http.get(`${this.localBridgeUrl}/health`, { timeout: 650 }, (res) => {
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

  findBundledModelInfo() {
    for (const id of MODEL_PRIORITY) {
      const spec = MODELS[id];
      const candidates = [
        path.join(process.resourcesPath || '', 'whisper', 'models', spec.filename),
        path.join(__dirname, 'resources', 'whisper', 'models', spec.filename),
        path.join(this.voiceDir, spec.filename),
      ];
      for (const p of candidates) {
        if (p && isValidGgmlFile(p, spec.minBytes)) {
          return { path: p, variant: id, sizeMb: spec.sizeMb, bundled: path.dirname(p) !== this.voiceDir };
        }
      }
    }
    return null;
  }

  findBundledModel() {
    const info = this.findBundledModelInfo();
    return info ? info.path : null;
  }

  async getStatus() {
    const hasExt = await this.checkExternalBridge();
    const modelInfo = this.findBundledModelInfo();
    const hasModel = Boolean(modelInfo);
    const cliPath = this.findBundledCli();
    const partial = !hasModel ? this.findBestPartial() : null;
    const activeVariant = modelInfo ? modelInfo.variant : (this.downloading ? this.downloadVariant : (partial ? partial.variant : DEFAULT_VARIANT));
    const activeSpec = this.getSpec(activeVariant);
    return {
      ready: hasExt || (hasModel && Boolean(cliPath)),
      mode: hasExt ? 'external_bridge' : hasModel && cliPath ? 'whisper_cpp' : (!cliPath && hasModel ? 'missing_cli' : 'needs_model'),
      hasModel,
      hasCli: Boolean(cliPath),
      modelVariant: modelInfo ? modelInfo.variant : null,
      modelLabel: modelInfo ? MODELS[modelInfo.variant].label : null,
      bundled: Boolean(modelInfo?.bundled),
      modelSizeMb: MODELS[DEFAULT_VARIANT].sizeMb,
      smallModelSizeMb: MODELS.small.sizeMb,
      baseModelSizeMb: MODELS.base.sizeMb,
      downloadVariant: activeVariant,
      downloadUrl: activeSpec.url,
      hasPartial: Boolean(partial),
      partialVariant: partial ? partial.variant : null,
      partialMb: partial ? partial.mb : 0,
      partialTotalMb: partial ? partial.totalMb : MODELS[DEFAULT_VARIANT].sizeMb,
      downloading: this.downloading,
      downloadProgress: this.downloadProgress,
      downloadGotMb: this.downloadGotMb,
      downloadTotalMb: this.downloadTotalMb,
      downloadSpeedMbps: this.downloadSpeedMbps,
      downloadEtaSec: this.downloadEtaSec,
      downloadRetryNote: this.downloadRetryNote,
      downloadError: this.downloadError,
    };
  }

  _resolveSafeModelArg(activeModel) {
    // whisper-cli.exe parses argv with ANSI CP1252 on Windows, corrupting Persian paths!
    // Always run with cwd = this.voiceDir, using relative ASCII filename whenever possible.
    if (path.dirname(activeModel) === this.voiceDir) {
      return path.basename(activeModel);
    }
    if (isAsciiPath(activeModel)) {
      return activeModel;
    }
    // Non-ASCII external model dir: copy/hardlink once into this.voiceDir so relative basename works.
    try {
      fs.mkdirSync(this.voiceDir, { recursive: true });
      const target = path.join(this.voiceDir, path.basename(activeModel));
      if (!isValidGgmlFile(target, 20_000_000)) {
        try { fs.linkSync(activeModel, target); } catch { fs.copyFileSync(activeModel, target); }
      }
      return path.basename(target);
    } catch {
      return activeModel;
    }
  }

  async transcribeWavBuffer(wavBuf, hint = '') {
    if (!wavBuf || wavBuf.length < 44) {
      return { ok: true, text: '', silent: true };
    }

    // 1. Prefer faster-whisper bridge if running locally on creator's PC
    if (await this.checkExternalBridge()) {
      return new Promise((resolve) => {
        const u = new URL(`${this.localBridgeUrl}/transcribe?hint=${encodeURIComponent(hint)}`);
        const req = http.request(
          { hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: 'POST', timeout: 22000, headers: { 'Content-Type': 'audio/wav', 'Content-Length': wavBuf.length } },
          (res) => {
            const chunks = [];
            res.on('data', (c) => chunks.push(c));
            res.on('end', () => {
              try {
                const j = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                if (j && j.ok && typeof j.text === 'string') j.text = cleanWhisperText(j.text);
                resolve(j);
              } catch { resolve({ ok: false, error: 'پاسخ نامعتبر از سرویس صدا' }); }
            });
          }
        );
        req.on('error', () => resolve({ ok: false, error: 'سرویس صدای محلی قطع شد' }));
        req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'زمان تشخیص صدا تمام شد' }); });
        req.write(wavBuf); req.end();
      });
    }

    // 2. Built-in whisper.cpp CLI + validated GGML Persian model
    const cli = this.findBundledCli();
    const modelInfo = this.findBundledModelInfo();
    if (!cli) {
      return {
        ok: false,
        needsSetup: true,
        error: 'فایل موتور صدا (whisper-cli.exe) پیدا نشد — لطفاً آخرین نسخه برنامه را دوباره نصب کن.',
      };
    }
    if (!modelInfo) {
      return {
        ok: false,
        needsSetup: true,
        error: 'بسته صدای فارسی هنوز دانلود نشده — روی «دانلود سریع صدا» بزن.',
      };
    }

    // Fast PCM16 RMS silence gate (after frontend DC removal & gentle normalization!)
    if (wavBuf.slice(0, 4).toString('ascii') === 'RIFF') {
      const sampleCount = Math.floor((wavBuf.length - 44) / 2);
      if (sampleCount < 2400) {
        return { ok: true, text: '', silent: true };
      }
      let sumSq = 0;
      for (let i = 0; i < sampleCount; i++) {
        const s = wavBuf.readInt16LE(44 + i * 2) / 32768;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / sampleCount);
      if (rms < 0.0018) {
        return { ok: true, text: '', silent: true, rms };
      }
    }

    // Terminate any previous orphaned whisper-cli so CPUs don't fight
    if (this._activeProc) {
      try { this._activeProc.kill(); } catch { /* ignore */ }
      this._activeProc = null;
    }

    fs.mkdirSync(this.voiceDir, { recursive: true });
    const stamp = `${Date.now()}-${++this._seq}`;
    const relWav = `cmd-${stamp}.wav`;
    const relBase = `cmd-${stamp}`;
    const tmpWav = path.join(this.voiceDir, relWav);
    const tmpTxt = path.join(this.voiceDir, `${relBase}.txt`);
    fs.writeFileSync(tmpWav, wavBuf);

    const modelArg = this._resolveSafeModelArg(modelInfo.path);
    const cpuCount = Math.max(1, (os.cpus() || []).length || 2);
    const threads = String(Math.min(8, Math.max(1, cpuCount > 4 ? cpuCount - 2 : cpuCount)));
    const cliDir = path.dirname(cli);
    const childEnv = { ...process.env, PATH: `${cliDir}${path.delimiter}${process.env.PATH || ''}` };

    return new Promise((resolve) => {
      // Do NOT pass non-ASCII Persian --prompt via argv on Windows (CP1252 turns it into '????').
      // Use greedy decoding (-bs 1 -bo 1), suppress non-speech tokens (-sns), and disable slow
      // temperature fallback loops (-nf) for 2–3× faster Persian command recognition!
      const args = [
        '-m', modelArg,
        '-f', relWav,
        '-l', 'fa',
        '-nt', '-np', '-sns', '-nf',
        '-t', threads,
        '-bs', '1',
        '-bo', '1',
        '-otxt', '-of', relBase,
      ];
      let proc;
      try {
        proc = spawn(cli, args, { windowsHide: true, cwd: this.voiceDir, env: childEnv });
      } catch (err) {
        try { fs.unlinkSync(tmpWav); } catch { /* ignore */ }
        resolve({ ok: false, error: mapSpawnExitError(-1, err?.message) });
        return;
      }
      this._activeProc = proc;
      let stderr = '';
      let settled = false;
      const cleanup = () => {
        if (this._activeProc === proc) this._activeProc = null;
        try { fs.unlinkSync(tmpWav); } catch { /* ignore */ }
        try { fs.unlinkSync(tmpTxt); } catch { /* ignore */ }
      };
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
        done({ ok: false, error: 'تشخیص صدا طول کشید — دوباره امتحان کن (یا نسخه سریع ۵۷MB را بگیر).' });
      }, 35000);
      proc.on('close', (code) => {
        let text = '';
        try {
          if (fs.existsSync(tmpTxt)) {
            text = cleanWhisperText(fs.readFileSync(tmpTxt, 'utf8'));
          }
        } catch { /* ignore */ }
        if (code !== 0 && !text) {
          done({ ok: false, error: mapSpawnExitError(code, stderr) });
        } else {
          done({ ok: true, text, silent: !text, variant: modelInfo.variant });
        }
      });
      proc.on('error', (err) => {
        done({ ok: false, error: mapSpawnExitError(-1, err?.message) });
      });
    });
  }

  _downloadOnce(url, destPath, spec, onProgress) {
    return new Promise((resolve, reject) => {
      let retriedFresh = false;
      let finished = false;
      let stallTimer = null;
      let outStream = null;
      let currentReq = null;

      const clearAll = () => {
        if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }
        if (this._activeReq === currentReq) this._activeReq = null;
      };
      const fail = (err) => {
        if (finished) return;
        finished = true;
        clearAll();
        try { outStream?.destroy(); } catch { /* ignore */ }
        try { currentReq?.abort?.(); } catch { /* ignore */ }
        try { currentReq?.destroy?.(); } catch { /* ignore */ }
        reject(this._cancelRequested ? new Error('CANCELLED') : err);
      };
      const bumpStall = () => {
        if (stallTimer) clearTimeout(stallTimer);
        stallTimer = setTimeout(() => {
          fail(new Error('سرعت دانلود متوقف شد — در حال تلاش مجدد…'));
        }, 28000);
      };

      const startRequest = (u, startOffset = 0, depth = 0) => {
        if (this._cancelRequested) { fail(new Error('CANCELLED')); return; }
        if (depth > 10) { fail(new Error('تعداد ریدایرکت‌ها بیش از حد بود')); return; }
        bumpStall();

        const useElectronNet = Boolean(electronNet && typeof electronNet.request === 'function');
        const headers = { 'User-Agent': 'Studyfa-Island/8.4' };
        if (startOffset > 0) headers.Range = `bytes=${startOffset}-`;

        const handleResponse = (res, statusCode, resHeaders) => {
          if (this._cancelRequested) { res.resume?.(); fail(new Error('CANCELLED')); return; }
          const getHeader = (name) => {
            const v = resHeaders?.[name] ?? resHeaders?.[name.toLowerCase()];
            return Array.isArray(v) ? v[0] : v;
          };
          const loc = getHeader('location');
          if (statusCode >= 300 && statusCode < 400 && loc) {
            res.resume?.();
            startRequest(new URL(loc, u).href, startOffset, depth + 1);
            return;
          }
          if (statusCode === 416 && startOffset > 0 && !retriedFresh) {
            res.resume?.();
            retriedFresh = true;
            try { fs.unlinkSync(destPath); } catch { /* ignore */ }
            startRequest(url, 0, 0);
            return;
          }
          if (statusCode !== 200 && statusCode !== 206) {
            res.resume?.();
            fail(new Error(`خطای سرور (${statusCode}) — دوباره امتحان کن یا فایل را دستی ایمپورت کن`));
            return;
          }
          const isPartial = statusCode === 206 && startOffset > 0;
          const contentLen = parseInt(getHeader('content-length') || '0', 10);
          let total = isPartial ? startOffset + contentLen : contentLen;
          const cr = getHeader('content-range');
          if (cr && /\/(\d+)$/.test(cr)) {
            total = parseInt(cr.match(/\/(\d+)$/)[1], 10);
          }
          let got = isPartial ? startOffset : 0;
          const sessionStartAt = Date.now();
          const sessionStartBytes = got;
          outStream = fs.createWriteStream(destPath, { flags: isPartial ? 'a' : 'w' });
          let lastEmit = 0;

          const emit = (force = false) => {
            if (!onProgress) return;
            const now = Date.now();
            if (!force && now - lastEmit < 160) return;
            lastEmit = now;
            const elapsedSec = Math.max(0.25, (now - sessionStartAt) / 1000);
            const speedBytes = Math.max(0, (got - sessionStartBytes) / elapsedSec);
            const speedMbps = Math.round((speedBytes / 1048576) * 100) / 100;
            const remBytes = total > got ? total - got : 0;
            const etaSec = speedBytes > 10000 && remBytes > 0 ? Math.round(remBytes / speedBytes) : null;
            const pct = total > 0 ? Math.min(100, Math.round((got / total) * 100)) : 0;
            onProgress({
              variant: spec.id,
              pct,
              gotBytes: got,
              totalBytes: total,
              gotMb: Math.round((got / 1048576) * 10) / 10,
              totalMb: total > 0 ? Math.round((total / 1048576) * 10) / 10 : spec.sizeMb,
              speedMbps,
              etaSec,
              resumed: isPartial,
              retryNote: this.downloadRetryNote,
            });
          };

          emit(true);
          res.on('data', (chunk) => {
            if (this._cancelRequested) { fail(new Error('CANCELLED')); return; }
            bumpStall();
            got += chunk.length;
            if (!outStream.write(chunk)) {
              res.pause?.();
              outStream.once('drain', () => res.resume?.());
            }
            emit(false);
          });
          res.on('end', () => {
            if (finished) return;
            outStream.end(() => {
              if (finished) return;
              finished = true;
              clearAll();
              emit(true);
              if (total > 0 && got < total) {
                reject(new Error(`دانلود ناقص بود (${Math.round(got / 1048576)}/${Math.round(total / 1048576)} MB)`));
              } else {
                resolve({ total, got });
              }
            });
          });
          res.on('error', (err) => fail(err));
          res.on('aborted', () => fail(new Error('اتصال قطع شد')));
          outStream.on('error', (err) => fail(err));
        };

        if (useElectronNet) {
          try {
            const req = electronNet.request({ url: u, method: 'GET', redirect: 'manual' });
            currentReq = req;
            this._activeReq = req;
            for (const [k, v] of Object.entries(headers)) req.setHeader(k, v);
            req.on('redirect', (_status, _method, redirectUrl) => {
              if (this._cancelRequested) { fail(new Error('CANCELLED')); return; }
              try { req.abort(); } catch { /* ignore */ }
              startRequest(new URL(redirectUrl, u).href, startOffset, depth + 1);
            });
            req.on('response', (res) => handleResponse(res, res.statusCode, res.headers));
            req.on('error', (err) => fail(err));
            req.end();
            return;
          } catch {
            // Fall through to Node https below
          }
        }

        const mod = u.startsWith('https:') ? https : http;
        const req = mod.get(u, { headers }, (res) => handleResponse(res, res.statusCode, res.headers));
        currentReq = req;
        this._activeReq = req;
        req.setTimeout(35000, () => fail(new Error('اتصال قطع شد')));
        req.on('error', (err) => fail(err));
      };

      const existing = fs.existsSync(destPath) ? (() => { try { return fs.statSync(destPath).size; } catch { return 0; } })() : 0;
      startRequest(url, existing > 0 ? existing : 0, 0);
    });
  }

  cancelDownload() {
    if (!this.downloading) return { ok: true, cancelled: false };
    this._cancelRequested = true;
    try { this._activeReq?.abort?.(); } catch { /* ignore */ }
    try { this._activeReq?.destroy?.(); } catch { /* ignore */ }
    return { ok: true, cancelled: true };
  }

  async downloadModelPack(onProgress, variant = DEFAULT_VARIANT) {
    const chosenId = MODELS[variant] ? variant : DEFAULT_VARIANT;
    const spec = MODELS[chosenId];
    if (this.downloading) return { ok: false, error: 'دانلود در حال انجام است', status: await this.getStatus() };
    this.downloading = true;
    this.downloadVariant = chosenId;
    this.downloadError = null;
    this.downloadRetryNote = '';
    this.downloadTotalMb = spec.sizeMb;
    this.downloadSpeedMbps = 0;
    this.downloadEtaSec = null;
    this._cancelRequested = false;

    const maxAttempts = 3;
    try {
      fs.mkdirSync(this.voiceDir, { recursive: true });
      const tmp = this.getPartPath(chosenId);
      const finalPath = this.getModelPath(chosenId);

      let result = null;
      let lastErr = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        if (this._cancelRequested) throw new Error('CANCELLED');
        this.downloadRetryNote = attempt > 1 ? `تلاش مجدد (${attempt} از ${maxAttempts})…` : '';
        try {
          result = await this._downloadOnce(spec.url, tmp, spec, (p) => {
            this.downloadProgress = p.pct;
            this.downloadGotMb = p.gotMb;
            this.downloadTotalMb = p.totalMb;
            this.downloadSpeedMbps = p.speedMbps;
            this.downloadEtaSec = p.etaSec;
            if (onProgress) onProgress(p);
          });
          lastErr = null;
          break;
        } catch (err) {
          if (err?.message === 'CANCELLED' || this._cancelRequested) throw new Error('CANCELLED');
          lastErr = err;
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1500 * attempt));
          }
        }
      }
      if (lastErr) throw lastErr;

      if (!isValidGgmlFile(tmp, spec.minBytes) || (result?.total > 0 && fs.statSync(tmp).size !== result.total)) {
        try { fs.unlinkSync(tmp); } catch { /* ignore */ }
        throw new Error('فایل دانلودشده کامل یا معتبر نبود — یک‌بار دیگر بزن تا دوباره دانلود شود');
      }

      if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
      fs.renameSync(tmp, finalPath);

      this.downloading = false;
      this.downloadProgress = 100;
      this.downloadGotMb = Math.round((fs.statSync(finalPath).size / 1048576) * 10) / 10;
      this.downloadRetryNote = '';
      this.downloadSpeedMbps = 0;
      this.downloadEtaSec = null;
      return { ok: true, variant: chosenId, status: await this.getStatus() };
    } catch (err) {
      this.downloading = false;
      this.downloadRetryNote = '';
      this.downloadSpeedMbps = 0;
      this.downloadEtaSec = null;
      if (err?.message === 'CANCELLED') {
        this.downloadError = null;
        return { ok: false, cancelled: true, error: 'دانلود متوقف شد — هر وقت خواستی از همین‌جا ادامه پیدا می‌کنه.', status: await this.getStatus() };
      }
      const friendly = /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION/i.test(err?.message || '')
        ? 'اتصال به سرور دانلود برقرار نشد — VPN یا اینترنت را چک کن، یا فایل مدل را دستی انتخاب کن.'
        : (err?.message || 'دانلود ناموفق بود — دوباره امتحان کن.');
      this.downloadError = friendly;
      return { ok: false, error: friendly, status: await this.getStatus() };
    }
  }

  async importModelFile(srcPath) {
    try {
      if (!srcPath || !fs.existsSync(srcPath)) {
        return { ok: false, error: 'فایل انتخاب‌شده پیدا نشد.', status: await this.getStatus() };
      }
      const st = fs.statSync(srcPath);
      if (st.size < MODELS.base.minBytes) {
        return { ok: false, error: 'این فایل کوچک‌تر از مدل واقعی Whisper است (حداقل ۵۵MB برای نسخه سریع).', status: await this.getStatus() };
      }
      if (!isValidGgmlFile(srcPath, MODELS.base.minBytes)) {
        return { ok: false, error: 'فایل انتخاب‌شده فرمت معتبر مدل GGML ندارد — باید ggml-base-q5_1.bin یا ggml-small-q5_1.bin باشد.', status: await this.getStatus() };
      }
      fs.mkdirSync(this.voiceDir, { recursive: true });
      const variant = st.size >= MODELS.small.minBytes ? 'small' : 'base';
      const dest = this.getModelPath(variant);
      fs.copyFileSync(srcPath, `${dest}.tmp`);
      if (fs.existsSync(dest)) fs.unlinkSync(dest);
      fs.renameSync(`${dest}.tmp`, dest);
      this.downloadError = null;
      return { ok: true, variant, status: await this.getStatus() };
    } catch (err) {
      return { ok: false, error: err?.message || 'خطا در کپی فایل مدل', status: await this.getStatus() };
    }
  }
}

module.exports = { VoiceManager, MODELS, isValidGgmlFile, cleanWhisperText };
