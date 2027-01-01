/**
 * Studyfa Island — Opt-In Community Stats Sync (by Arshnous)
 * Strictly transparent & consent-based:
 *   - Disabled by default until the user explicitly opts in (onboarding or Settings).
 *   - Uses a random local UUID deviceId (never MAC, username, cookies, tokens, app titles, or audio).
 *   - Handles Google Apps Script HTTP 302 -> GET redirects cleanly.
 */
const crypto = require('crypto');
const http = require('http');
const https = require('https');

// Set to Arshnous's deployed Google Apps Script Web App URL once ready (https://script.google.com/macros/s/.../exec)
const DEFAULT_COMMUNITY_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyxWiPOUwY79D1ZsOg-Q9RuBaZImcAVWzDH0mwGG8m7LwB0f_dneb5_BFSmXI1hY-dm/exec';
const SYNC_COOLDOWN_MS = 90 * 1000;

function isValidEndpoint(url) {
  const s = String(url || '').trim();
  return /^https:\/\/[a-z0-9.-]+/i.test(s) || /^http:\/\/127\.0\.0\.1(:\d+)?\//i.test(s);
}

function generateDeviceId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return crypto.randomBytes(16).toString('hex');
}

function httpPostFollowRedirect(url, jsonBody, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    const bodyBuf = Buffer.from(jsonBody, 'utf8');
    const request = (targetUrl, method, isFirst, depth) => {
      if (depth > maxRedirects) {
        reject(new Error('Too many redirects'));
        return;
      }
      const mod = targetUrl.startsWith('https:') ? https : http;
      const u = new URL(targetUrl);
      const headers = {
        'User-Agent': 'Studyfa-Island/4.3',
        Accept: 'application/json,text/plain,*/*',
      };
      if (isFirst && method === 'POST') {
        headers['Content-Type'] = 'application/json; charset=utf-8';
        headers['Content-Length'] = bodyBuf.length;
      }
      const req = mod.request(
        { hostname: u.hostname, port: u.port || (targetUrl.startsWith('https:') ? 443 : 80), path: u.pathname + u.search, method, headers, timeout: 15000 },
        (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            const nextUrl = new URL(res.headers.location, targetUrl).href;
            // Google Apps Script /exec responds with 302 -> script.googleusercontent.com expecting GET!
            const nextMethod = res.statusCode === 307 || res.statusCode === 308 ? method : 'GET';
            request(nextUrl, nextMethod, nextMethod === 'POST', depth + 1);
            return;
          }
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            resolve({ statusCode: res.statusCode || 0, text });
          });
        }
      );
      req.on('timeout', () => req.destroy(new Error('زمان اتصال به سرور آمار تمام شد')));
      req.on('error', reject);
      if (isFirst && method === 'POST') req.write(bodyBuf);
      req.end();
    };
    request(url, 'POST', true, 0);
  });
}

function httpGetJson(url, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    const go = (targetUrl, depth) => {
      if (depth > maxRedirects) {
        reject(new Error('Too many redirects'));
        return;
      }
      const mod = targetUrl.startsWith('https:') ? https : http;
      const req = mod.get(targetUrl, { headers: { 'User-Agent': 'Studyfa-Island/4.3', Accept: 'application/json' }, timeout: 12000 }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          go(new URL(res.headers.location, targetUrl).href, depth + 1);
          return;
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          try { resolve({ statusCode: res.statusCode || 0, json: JSON.parse(text) }); }
          catch { resolve({ statusCode: res.statusCode || 0, json: null }); }
        });
      });
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
    };
    go(url, 0);
  });
}

class CommunitySync {
  constructor() {
    this.lastSentAt = 0;
    this.lastError = '';
  }

  getEndpoint(communityCfg) {
    const custom = String(communityCfg?.endpointUrl || '').trim();
    if (isValidEndpoint(custom)) return custom;
    return isValidEndpoint(DEFAULT_COMMUNITY_ENDPOINT) ? DEFAULT_COMMUNITY_ENDPOINT : '';
  }

  buildPayload({ communityCfg, settings, stats, social, liveState, appVersion, photoDataUrl, clearPhoto }) {
    const normFa = (v) => String(v || '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه')
      .replace(/[\u200c\u200f\u200e\u064b-\u065f\u0670]/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim().toLowerCase();
    const JUNK = new Set([
      'مدیریت', 'افزودن', 'روشن کلاسیک', 'جنگل', 'تمرکز تیره', 'مطالعه شبانه', 'ساده', 'پوسته',
      'انتخاب موضوع', 'موضوع مطالعه', 'حالت ضبط', 'حالت تمرکز', 'تاریخچه', 'تاریخچه مطالعه',
      'تاریخچه امروز', 'در حال مطالعه', 'در مکث', 'مکث شده', 'متوقف', 'وضعیت مطالعه',
      'جلسه فعلی', 'جلسه مطالعه', 'مطالعه امروز', 'مطالعه فعال', 'گزارش امروز', 'گزارش مطالعه',
      'فعالیت امروز', 'برنامه امروز', 'آمار امروز', 'آمار مطالعه', 'مجموع مطالعه', 'سهم موضوع',
      'سهم موضوعات', 'اتاق مطالعه', 'بیرون از اتاق', 'دوستان آنلاین', 'تایمر', 'زمان سنج',
      'بدون موضوع', 'بدون عنوان', 'سایر', 'تو', 'شما', 'کاربر',
    ]);
    const JUNK_SUBS = ['دوستان', 'دنبال', 'تاریخچه', 'در حال مطالعه', 'در مکث', 'مجموع مطالعه', 'سهم موضوع', 'بیرون از اتاق', 'اتاق مطالعه', 'گروه های', 'پارک تمرکز', 'وضعیت مطالعه', 'جلسه فعلی', 'انتخاب موضوع', 'موضوع مطالعه', 'گزارش امروز', 'فعالیت امروز', 'مطالعه امروز'];
    const isClean = (raw) => {
      const s = String(raw || '').trim();
      if (!s || s.length < 2 || s.length > 34) return false;
      const n = normFa(s);
      if (!n || n.length < 2 || JUNK.has(n)) return false;
      if (/^(تاریخچه|گزارش|وضعیت|آمار|لیست|مجموع|میانگین|نتایج|برنامه|تنظیمات|پروفایل|جزئیات|اعلان)\s/.test(n)) return false;
      return !JUNK_SUBS.some((sub) => n.includes(sub));
    };
    // Hard physical ceiling in Iran Standard Time (UTC+03:30, no DST): cannot study more than elapsed minutes since 00:00!
    const tehranShifted = new Date(Date.now() + 3.5 * 3600 * 1000);
    const maxTehranMin = Math.min(1440, tehranShifted.getUTCHours() * 60 + tehranShifted.getUTCMinutes() + 1);
    const rawTodayMin = Math.max(0, Math.round((Number(stats?.totalSeconds) || 0) / 60));
    const safeTodayMin = Math.min(rawTodayMin, maxTehranMin);

    const byLessonMinutes = {};
    const rawBy = stats?.byLesson || {};
    for (const [k, sec] of Object.entries(rawBy)) {
      const name = String(k || '').trim();
      const m = Math.min(safeTodayMin, Math.round((Number(sec) || 0) / 60));
      if (!isClean(name) || m <= 0) continue;
      byLessonMinutes[name.slice(0, 28)] = m;
    }
    const sortedEntries = Object.entries(byLessonMinutes).sort((a, b) => b[1] - a[1]).slice(0, 15);
    const lessonsSum = sortedEntries.reduce((s, [, m]) => s + m, 0);
    if (lessonsSum > safeTodayMin + 2 && safeTodayMin > 0) {
      const ratio = safeTodayMin / lessonsSum;
      for (const entry of sortedEntries) entry[1] = Math.floor(entry[1] * ratio);
    }
    const cleanedLessons = Object.fromEntries(sortedEntries.filter(([, m]) => m > 0));
    const isAbadi = Boolean(communityCfg?.isAbadiStudent);
    const name = String(communityCfg?.displayName || social?.userName || 'کاربر بدون نام').trim().slice(0, 40) || 'کاربر بدون نام';
    const isStudying = Boolean(liveState?.timerRunning && !liveState?.timerPaused);
    return {
      schemaVersion: 3,
      deviceId: String(communityCfg?.deviceId || ''),
      displayName: name,
      isAbadiStudent: isAbadi,
      counselor: isAbadi ? 'آقای ابدی' : 'سایر',
      todayMinutes: safeTodayMin,
      wolfEventId: 'wolfcut-kargar-24h',
      wolfEventMinutes: Math.max(0, Math.min(1440, Math.floor((Number(stats?.wolfEventSeconds) || 0) / 60))),
      chkhEventId: 'chkh-owl-5d',
      chkhEventPoints: Math.max(0, Math.min(750, Math.floor(Number(stats?.chkhEventPoints) || 0))),
      chkhEventMinutes: Math.max(0, Math.min(7200, Math.floor((Number(stats?.chkhEventSeconds) || 0) / 60))),
      cosmosSeasonId: 'cosmos-dey-1405',
      cosmosFaction: (isAbadi && (settings?.cosmosFaction === 'solar' || settings?.cosmosFaction === 'lunar')) ? settings.cosmosFaction : '',
      cosmosBonusToday: isAbadi ? Math.max(0, Math.min(30, Math.floor(Number(stats?.cosmosBonusToday) || 0))) : 0,
      streakDays: Math.max(0, Math.round(Number(stats?.streak) || 0)),
      leagueName: String(social?.league?.leagueName || '').slice(0, 32),
      leagueRank: Math.max(0, Math.round(Number(social?.league?.myRank) || 0)),
      byLessonMinutes: cleanedLessons,
      focusScore: stats?.focusScore != null ? Math.round(Number(stats.focusScore)) : null,
      distractions: Math.max(0, Math.round(Number(stats?.distractions) || 0)),
      avatar: String(settings?.parkAvatarCode || '').slice(0, 24),
      isStudying,
      activeLesson: isStudying && isClean(liveState?.activeLesson) ? String(liveState.activeLesson).trim().slice(0, 28) : '',
      parkSeat: (settings?.parkSeatChosen || (typeof settings?.parkSeat === 'number' && settings.parkSeat >= 0 && settings.parkSeat !== 6)) && typeof settings?.parkSeat === 'number' && settings.parkSeat >= 0 && settings.parkSeat < 10 ? Math.floor(settings.parkSeat) : -1,
      focusReport: settings?.shareFocusReport === true
        ? {
          consented: true,
          score: stats?.focusScore != null ? Math.round(Number(stats.focusScore)) : null,
          distractions: Math.max(0, Math.round(Number(stats?.distractions) || 0)),
          pauses: Math.max(0, Math.round(Number(stats?.pauses) || 0)),
          longestMin: Math.max(0, Math.round((Number(stats?.longestBlockSec) || 0) / 60)),
          cats: {
            studyfa: Math.max(0, Math.round((Number(stats?.focusCats?.studyfa) || 0) / 60)),
            video: Math.max(0, Math.round((Number(stats?.focusCats?.video) || 0) / 60)),
            pdf: Math.max(0, Math.round((Number(stats?.focusCats?.pdf) || 0) / 60)),
            notes: Math.max(0, Math.round((Number(stats?.focusCats?.notes) || 0) / 60)),
            other: Math.max(0, Math.round((Number(stats?.focusCats?.other) || 0) / 60)),
          },
        }
        : null,
      appVersion: String(appVersion || ''),
      ...(clearPhoto ? { clearPhoto: true, photoDataUrl: '' } : (photoDataUrl ? { photoDataUrl } : {})),
    };
  }

  async syncNow({ communityCfg, settings, stats, social, liveState, appVersion, photoDataUrl, clearPhoto, force = false }) {
    if (!communityCfg?.enabled) {
      return { ok: false, status: 'disabled', message: 'اشتراک‌گذاری آمار خاموش است' };
    }
    const endpoint = this.getEndpoint(communityCfg);
    if (!endpoint) {
      return { ok: false, status: 'unconfigured', message: 'لینک سرور آمار هنوز تنظیم نشده' };
    }
    if (!force && Date.now() - this.lastSentAt < SYNC_COOLDOWN_MS) {
      return { ok: true, status: 'throttled', message: 'آمار به‌تازگی ارسال شده' };
    }
    const payload = this.buildPayload({ communityCfg, settings, stats, social, liveState, appVersion, photoDataUrl, clearPhoto });
    if (!payload.deviceId || payload.deviceId.length < 8) {
      return { ok: false, status: 'missing_device_id', message: 'شناسه دستگاه ساخته نشده' };
    }
    try {
      const res = await httpPostFollowRedirect(endpoint, JSON.stringify(payload));
      let parsed = null;
      try { parsed = JSON.parse(res.text); } catch { /* ignore */ }
      if (res.statusCode >= 200 && res.statusCode < 300 && (parsed?.ok !== false)) {
        this.lastSentAt = Date.now();
        this.lastError = '';
        return { ok: true, status: 'sent', lastSentAt: this.lastSentAt, message: 'آمار مطالعه امروز ارسال شد!' };
      }
      this.lastError = parsed?.error || `HTTP ${res.statusCode}`;
      return { ok: false, status: 'http_error', message: `خطا در ارسال آمار (${this.lastError})` };
    } catch (err) {
      this.lastError = err.message || 'error';
      return { ok: false, status: 'network_error', message: this.lastError };
    }
  }

  async fetchBoard(communityCfg) {
    const endpoint = this.getEndpoint(communityCfg);
    if (!endpoint) return { ok: false, board: [] };
    try {
      const res = await httpGetJson(endpoint);
      if (res.statusCode >= 200 && res.statusCode < 300 && res.json?.ok && Array.isArray(res.json.board)) {
        const normRow = (r) => ({
          ...r,
          lessonsText: String(r.lessonsText || ''),
          counselor: String(r.counselor || (r.isAbadi ? 'آقای ابدی' : 'سایر')),
          isAbadi: Boolean(r.isAbadi || String(r.counselor || '').includes('ابدی')),
        });
        const board = res.json.board.map(normRow);
        return {
          ok: true,
          apiVersion: String(res.json.apiVersion || '6.0'),
          count: res.json.count || board.length,
          broadcast: res.json.broadcast && typeof res.json.broadcast === 'object'
            ? { text: String(res.json.broadcast.text || ''), updatedAt: String(res.json.broadcast.updatedAt || '') }
            : { text: '', updatedAt: '' },
          classEvents: Array.isArray(res.json.classEvents)
            ? res.json.classEvents.slice(0, 60).filter((ev) => ev && /^\d{4}-\d{2}-\d{2}$/.test(String(ev.date || '')) && String(ev.title || '').trim())
            : [],
          wolfEventBoard: Array.isArray(res.json.wolfEventBoard) ? res.json.wolfEventBoard.slice(0, 100) : [],
          chkhEventBoard: Array.isArray(res.json.chkhEventBoard) ? res.json.chkhEventBoard.slice(0, 100) : [],
          cosmosSeason: res.json.cosmosSeason && typeof res.json.cosmosSeason === 'object' ? res.json.cosmosSeason : null,
          board,
          yesterdayKey: String(res.json.yesterdayKey || ''),
          yesterday: Array.isArray(res.json.yesterday) ? res.json.yesterday.map(normRow) : null,
          last7Days: Array.isArray(res.json.last7Days) ? res.json.last7Days.map(normRow) : null,
        };
      }
      return { ok: false, board: [] };
    } catch {
      return { ok: false, board: [] };
    }
  }

  async adminAction(communityCfg, action, adminHash, extra = {}) {
    const endpoint = this.getEndpoint(communityCfg);
    if (!endpoint) return { ok: false, message: 'لینک سرور تنظیم نشده' };
    try {
      const res = await httpPostFollowRedirect(endpoint, JSON.stringify({ ...extra, action, adminHash }));
      let parsed = null;
      try { parsed = JSON.parse(res.text); } catch { /* ignore */ }
      if (res.statusCode >= 200 && res.statusCode < 300 && parsed?.ok) {
        return { ok: true, ...parsed };
      }
      return { ok: false, message: parsed?.error === 'unauthorized' ? 'ابتدا نسخه جدید Code.gs را روی شیت Deploy کن' : (parsed?.error || `HTTP ${res.statusCode}`) };
    } catch (err) {
      return { ok: false, message: err.message || 'خطای شبکه' };
    }
  }
}

module.exports = { CommunitySync, DEFAULT_COMMUNITY_ENDPOINT, generateDeviceId, isValidEndpoint };
