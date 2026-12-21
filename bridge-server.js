/**
 * Zero-dependency Node HTTP bridge server for optional Chrome Extension mode.
 * Bound strictly to 127.0.0.1:47822 (never collides with Python voice server on 47821).
 */
const http = require('http');
const crypto = require('crypto');

const BRIDGE_PORT = 47822;

class BridgeServer {
  constructor(onStateChange) {
    this.onStateChange = onStateChange;
    this.server = null;
    this.state = {
      lastSeen: 0,
      url: '',
      pageType: 'unknown',
      lessons: [],
      timerRunning: false,
      timerPaused: false,
      timerText: '00:00:00',
      activeLesson: '',
      needsVerification: false,
      lastResult: null,
    };
    this.pendingCommand = null;
    this.waiters = new Map();
  }

  getSnapshot() {
    const age = this.state.lastSeen > 0 ? (Date.now() - this.state.lastSeen) / 1000 : null;
    return {
      connected: age !== null && age < 8,
      lastSeenAgo: age !== null ? Number(age.toFixed(1)) : null,
      url: this.state.url,
      pageType: this.state.pageType,
      lessons: this.state.lessons,
      timerRunning: this.state.timerRunning,
      timerPaused: this.state.timerPaused,
      timerText: this.state.timerText,
      activeLesson: this.state.activeLesson,
      needsVerification: this.state.needsVerification,
      lastResult: this.state.lastResult,
    };
  }

  sendCommand(action, payload = {}, timeoutMs = 10000) {
    const id = crypto.randomBytes(6).toString('hex');
    const cmd = { id, action, ...payload, createdAt: Date.now() / 1000 };
    this.pendingCommand = cmd;

    if (timeoutMs <= 0) {
      return Promise.resolve({ ok: true, queued: true, id });
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiters.delete(id);
        if (this.pendingCommand && this.pendingCommand.id === id) {
          this.pendingCommand = null;
        }
        resolve({
          ok: false,
          status: 'timeout',
          connected: this.getSnapshot().connected,
          message: 'افزونه کروم پاسخ نداد',
        });
      }, timeoutMs);

      this.waiters.set(id, (result) => {
        clearTimeout(timer);
        this.waiters.delete(id);
        resolve(result);
      });
    });
  }

  _readJson(req) {
    return new Promise((resolve) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
        } catch {
          resolve({});
        }
      });
    });
  }

  _sendJson(res, obj, code = 200) {
    const body = JSON.stringify(obj);
    res.writeHead(code, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end(body);
  }

  start() {
    if (this.server) return;
    this.server = http.createServer(async (req, res) => {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        });
        res.end();
        return;
      }

      const urlPath = (req.url || '').split('?')[0];

      if (req.method === 'GET' && urlPath === '/health') {
        this._sendJson(res, { ok: true, bridge: this.getSnapshot() });
        return;
      }

      if (req.method === 'GET' && urlPath === '/bridge/state') {
        this._sendJson(res, this.getSnapshot());
        return;
      }

      if (req.method === 'POST' && urlPath === '/bridge/heartbeat') {
        const data = await this._readJson(req);
        this.state.lastSeen = Date.now();
        if (typeof data.url === 'string') this.state.url = data.url;
        if (typeof data.pageType === 'string') this.state.pageType = data.pageType;
        if (Array.isArray(data.lessons) && data.lessons.length > 0) {
          this.state.lessons = data.lessons.map((x) => String(x).trim()).filter(Boolean).slice(0, 32);
        }
        if ('timerRunning' in data) this.state.timerRunning = Boolean(data.timerRunning);
        if ('timerPaused' in data) this.state.timerPaused = Boolean(data.timerPaused);
        if (typeof data.timerText === 'string') this.state.timerText = data.timerText;
        if (typeof data.activeLesson === 'string') this.state.activeLesson = data.activeLesson;
        if ('needsVerification' in data) this.state.needsVerification = Boolean(data.needsVerification);

        if (this.onStateChange) this.onStateChange(this.getSnapshot());

        let cmd = null;
        if (this.pendingCommand) {
          if (Date.now() / 1000 - this.pendingCommand.createdAt <= 20) {
            cmd = this.pendingCommand;
          }
          this.pendingCommand = null;
        }
        this._sendJson(res, { ok: true, command: cmd });
        return;
      }

      if (req.method === 'POST' && urlPath === '/bridge/result') {
        const data = await this._readJson(req);
        this.state.lastSeen = Date.now();
        if (Array.isArray(data.lessons) && data.lessons.length > 0) {
          this.state.lessons = data.lessons.map((x) => String(x).trim()).filter(Boolean).slice(0, 32);
        }
        if ('timerRunning' in data) this.state.timerRunning = Boolean(data.timerRunning);
        if ('timerPaused' in data) this.state.timerPaused = Boolean(data.timerPaused);
        if (typeof data.activeLesson === 'string' && data.activeLesson) this.state.activeLesson = data.activeLesson;
        this.state.lastResult = { ...data, receivedAt: Date.now() / 1000 };

        if (data.id && this.waiters.has(data.id)) {
          this.waiters.get(data.id)(data);
        }
        if (this.onStateChange) this.onStateChange(this.getSnapshot());
        this._sendJson(res, { ok: true });
        return;
      }

      this._sendJson(res, { ok: false, error: 'not_found' }, 404);
    });

    this.server.on('error', (err) => {
      console.warn('[BridgeServer] Could not listen on 47822:', err.message);
    });
    this.server.listen(BRIDGE_PORT, '127.0.0.1');
  }

  stop() {
    if (this.server) {
      try {
        this.server.close();
      } catch {
        // Ignore
      }
      this.server = null;
    }
  }
}

module.exports = { BridgeServer, BRIDGE_PORT };
