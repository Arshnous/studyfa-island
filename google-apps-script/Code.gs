/**
 * Studyfa Island v8.5.1 — Google Sheets Backend (by Arshnous)
 * - Adds Asia/Tehran (+03:30) physical wall-clock firewall on todayMinutes & byLessonMinutes
 * - Adds shared class calendar events (`classEvents` / `set_class_events`)
 * - Adds 24h «ولف کات کارگر» live in-app event leaderboard (`wolfEventBoard` / `wolfEventMinutes`)
 * - One-time bug-compensation exception: ONLY Hadi Kargar (`WOLF_KARGAR_DEVICE_ID`) counts from his Studyfa total on 2026-12-27
 * - Backwards-compatible with v6/v7 (`board` unchanged)
 * - Adds `Settings` tab for Admin daily homework/broadcast note (`set_broadcast`)
 * - Returns `broadcast`, `yesterday`, and `last7Days` in `doGet()` for dual PDFs
 * - Admin actions strictly gated by salted SHA-256 hash
 *
 * نحوه آپدیت روی همان لینک قبلی (۱۵ ثانیه — لینک عوض نمی‌شود!):
 * 1. Google Sheet خودت -> Extensions -> Apps Script
 * 2. Ctrl+A -> Delete -> Ctrl+V -> Ctrl+S
 * 3. Deploy -> Manage deployments -> آیکون مداد (Edit) -> Version: New version -> Deploy
 */

var USERS_SHEET = 'Users';
var DAILY_SHEET = 'DailyLog';
var SETTINGS_SHEET = 'Settings';
var MAX_NAME_LEN = 40;
var MAX_LESSONS = 15;
var MAX_ROWS_USERS = 2000;
var ADMIN_HASH = 'e8ab33a2805241d7886737cff8eb726a4fba00fc0a130f5bf428a327e5e435cf';

function safeCell(val) {
  var s = String(val == null ? '' : val).replace(/[\r\n\t]+/g, ' ').trim();
  if (s.length > 240) s = s.slice(0, 240);
  if (/^[=+\-@]/.test(s)) return "'" + s;
  return s;
}

function clampInt(n, minVal, maxVal) {
  var x = Math.round(Number(n) || 0);
  if (x < minVal) return minVal;
  if (x > maxVal) return maxVal;
  return x;
}

function ensureSheet(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    return sh;
  }
  var lastCol = Math.max(1, sh.getLastColumn());
  var curHeaders = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  if (curHeaders.length < headers.length) {
    for (var i = curHeaders.length; i < headers.length; i++) {
      sh.getRange(1, i + 1).setValue(headers[i]);
    }
  }
  return sh;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function removeMatchingRows(sh, predicate) {
  var vals = sh.getDataRange().getValues();
  var removed = 0;
  for (var r = vals.length - 1; r >= 1; r--) {
    if (predicate(vals[r])) {
      sh.deleteRow(r + 1);
      removed++;
    }
  }
  return removed;
}

function sanitizeClassEvents(list) {
  if (!Array.isArray(list)) return [];
  var validTypes = { exam: true, mock: true, study: true, deadline: true, note: true };
  var out = [];
  for (var i = 0; i < list.length && out.length < 60; i++) {
    var ev = list[i];
    if (!ev || typeof ev !== 'object') continue;
    var date = String(ev.date || '').trim().slice(0, 10);
    var title = safeCell(ev.title || '').slice(0, 90);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) continue;
    var type = validTypes[ev.type] ? ev.type : 'exam';
    var time = /^\d{2}:\d{2}$/.test(String(ev.time || '').trim()) ? String(ev.time).trim() : '';
    var id = String(ev.id || ('cls-' + date + '-' + out.length)).replace(/[^\w-]/g, '').slice(0, 48);
    out.push({
      id: id,
      date: date,
      title: title,
      type: type,
      time: time,
      note: safeCell(ev.note || '').slice(0, 160),
    });
  }
  return out;
}

var WOLF_EVENT_ID = 'wolfcut-kargar-24h';
var WOLF_EVENT_DATE = '2026-12-27';
var WOLF_START_MS = Date.parse('2026-12-27T00:00:00+03:30');
var WOLF_END_MS = Date.parse('2026-12-28T00:00:00+03:30');
// One-time fair bug-compensation exception strictly pinned to Hadi Kargar's deviceId (unspoofable!)
var WOLF_KARGAR_DEVICE_ID = 'eed27608-008d-40e0-80d5-e0e708a227e3';

function isWolfKargarException(deviceId, isAbadi) {
  return Boolean(isAbadi) && String(deviceId || '').trim() === WOLF_KARGAR_DEVICE_ID;
}

function getWolfElapsedCap(nowMs) {
  if (nowMs < WOLF_START_MS) return 0;
  var refMs = Math.min(nowMs, WOLF_END_MS);
  return clampInt(Math.floor((refMs - WOLF_START_MS) / 60000) + 1, 0, 1440);
}

function readWolfEventBoard(ss, tz, nowMs, usersVals, dailyVals) {
  var obj = {};
  var sh = ss.getSheetByName(SETTINGS_SHEET);
  if (sh) {
    var vals = sh.getDataRange().getValues();
    for (var i = 1; i < vals.length; i++) {
      if (String(vals[i][0] || '') === 'wolfEventBoardJson') {
        try {
          var parsed = JSON.parse(String(vals[i][1] || '{}'));
          if (parsed && typeof parsed === 'object') obj = parsed;
        } catch (e) { obj = {}; }
        break;
      }
    }
  }

  // Apply Studyfa fallback ONLY for Hadi Kargar on 2026-12-27 (persists post-midnight via DailyLog!)
  var capMin = getWolfElapsedCap(nowMs || Date.now());
  if (capMin > 0) {
    var kMin = 0;
    var kName = '';
    var kUpd = '';
    var uRows = Array.isArray(usersVals) ? usersVals : [];
    for (var u = 1; u < uRows.length; u++) {
      var uId = String(uRows[u][8] || '').trim();
      var uIsAbadi = String(uRows[u][9] || '').indexOf('ابدی') >= 0;
      if (!isWolfKargarException(uId, uIsAbadi)) continue;
      if (normDateStr(uRows[u][0], tz) !== WOLF_EVENT_DATE) continue;
      var um = clampInt(uRows[u][2], 0, capMin);
      if (um >= kMin) {
        kMin = um;
        kName = String(uRows[u][1] || 'محمد هادی کارگر').trim();
        var rawTs = uRows[u][0];
        kUpd = (rawTs && typeof rawTs.getTime === 'function')
          ? Utilities.formatDate(rawTs, tz, 'yyyy-MM-dd HH:mm')
          : String(rawTs || '').trim();
      }
    }
    var dRows = Array.isArray(dailyVals) ? dailyVals : [];
    for (var d = 1; d < dRows.length; d++) {
      var dId = String(dRows[d][7] || '').trim();
      var dIsAbadi = String(dRows[d][8] || '').indexOf('ابدی') >= 0;
      if (!isWolfKargarException(dId, dIsAbadi)) continue;
      if (normDateStr(dRows[d][0], tz) !== WOLF_EVENT_DATE) continue;
      var dm = clampInt(dRows[d][2], 0, capMin);
      if (dm > kMin) {
        kMin = dm;
        if (!kName) kName = String(dRows[d][1] || 'محمد هادی کارگر').trim();
        if (!kUpd) kUpd = WOLF_EVENT_DATE + ' 23:59';
      }
    }
    if (kMin > 0) {
      var existing = obj[WOLF_KARGAR_DEVICE_ID] && typeof obj[WOLF_KARGAR_DEVICE_ID] === 'object'
        ? obj[WOLF_KARGAR_DEVICE_ID]
        : {};
      var prevMin = clampInt(existing.minutes, 0, 1440);
      obj[WOLF_KARGAR_DEVICE_ID] = {
        displayName: kName || String(existing.displayName || 'محمد هادی کارگر').trim(),
        minutes: Math.max(prevMin, kMin),
        isAbadi: true,
        updatedAt: kUpd || String(existing.updatedAt || ''),
        source: 'studyfa_exception',
      };
    }
  }

  var list = Object.keys(obj).map(function (k) {
    var r = obj[k] || {};
    var isExc = isWolfKargarException(k, r.isAbadi) && (r.source === 'studyfa_exception' || capMin > 0);
    return {
      deviceId: k,
      displayName: String(r.displayName || '').trim(),
      minutes: clampInt(r.minutes, 0, 1440),
      updatedAt: String(r.updatedAt || ''),
      isAbadi: Boolean(r.isAbadi),
      source: isExc ? 'studyfa_exception' : 'in_app',
      exceptionNote: isExc ? 'استثنای باگ برنامه (از استادیفا)' : '',
    };
  }).filter(function (x) { return x.displayName && x.minutes > 0; });
  list.sort(function (a, b) { return b.minutes - a.minutes; });
  return list.slice(0, 100);
}

function recordWolfEventScore(ss, deviceId, displayName, isAbadi, rawMinutes, nowMs, stampStr, sourceTag) {
  if (!deviceId || !isAbadi) return;
  if (nowMs < WOLF_START_MS || nowMs >= WOLF_END_MS) return;
  var elapsedCap = clampInt(Math.floor((nowMs - WOLF_START_MS) / 60000) + 1, 0, 1440);
  var safeMin = clampInt(rawMinutes, 0, elapsedCap);
  if (safeMin <= 0) return;
  var sh = ensureSheet(ss, SETTINGS_SHEET, ['key', 'value']);
  var vals = sh.getDataRange().getValues();
  var mapObj = {};
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0] || '') === 'wolfEventBoardJson') {
      try { mapObj = JSON.parse(String(vals[i][1] || '{}')) || {}; } catch (e) { mapObj = {}; }
      break;
    }
  }
  var prevEntry = mapObj[deviceId] && typeof mapObj[deviceId] === 'object' ? mapObj[deviceId] : {};
  var prev = Number(prevEntry.minutes) || 0;
  var finalSource = (sourceTag === 'studyfa_exception' || prevEntry.source === 'studyfa_exception') ? 'studyfa_exception' : 'in_app';
  mapObj[deviceId] = {
    displayName: safeCell(displayName).slice(0, 40),
    minutes: Math.max(prev, safeMin),
    isAbadi: true,
    updatedAt: stampStr,
    source: finalSource,
  };
  writeSetting(ss, 'wolfEventBoardJson', JSON.stringify(mapObj));
}

// ===== 5-Day 3D Islands Event — Legendary 1/1 «چ.خ» Defense-Teacher Owl (v8.6.0) =====
var CHKH_EVENT_ID = 'chkh-owl-5d';
var CHKH_START_MS = Date.parse('2026-12-28T14:50:00+03:30');
var CHKH_END_MS = Date.parse('2027-01-02T23:59:59+03:30');
var CHKH_MAX_PER_DAY = 150;
var CHKH_MAX_TOTAL = 750;

function getChkhElapsedCap(nowMs) {
  if (nowMs < CHKH_START_MS) return 0;
  var refMs = Math.min(nowMs, CHKH_END_MS);
  var days = Math.max(1, Math.floor((refMs - CHKH_START_MS) / 86400000) + 1);
  return clampInt(days * CHKH_MAX_PER_DAY, 0, CHKH_MAX_TOTAL);
}

function getChkhMinutesCap(nowMs) {
  if (nowMs < CHKH_START_MS) return 0;
  var refMs = Math.min(nowMs, CHKH_END_MS);
  return clampInt(Math.floor((refMs - CHKH_START_MS) / 60000) + 1, 0, 7200);
}

function readChkhEventBoard(ss, nowMs) {
  var sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh) return [];
  var vals = sh.getDataRange().getValues();
  var obj = {};
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0] || '') === 'chkhEventBoardJson') {
      try { obj = JSON.parse(String(vals[i][1] || '{}')) || {}; } catch (e) { obj = {}; }
      break;
    }
  }
  var ptCap = getChkhElapsedCap(nowMs || Date.now());
  var minCap = getChkhMinutesCap(nowMs || Date.now());
  var keys = Object.keys(obj);
  var list = keys.map(function (k) {
    var r = obj[k] || {};
    return {
      displayName: String(r.displayName || '').trim(),
      points: clampInt(r.points, 0, Math.max(ptCap, 1)),
      minutes: clampInt(r.minutes, 0, Math.max(minCap, 1)),
      isAbadi: Boolean(r.isAbadi),
      updatedAt: String(r.updatedAt || ''),
    };
  }).filter(function (x) { return x.displayName && (x.points > 0 || x.minutes > 0); });
  list.sort(function (a, b) {
    if (b.points !== a.points) return b.points - a.points;
    return b.minutes - a.minutes;
  });
  return list.slice(0, 100);
}

function recordChkhEventScore(ss, deviceId, displayName, isAbadi, rawPoints, rawMinutes, nowMs, stampStr) {
  if (!deviceId) return;
  if (nowMs < CHKH_START_MS || nowMs >= CHKH_END_MS) return;
  var ptCap = getChkhElapsedCap(nowMs);
  var minCap = getChkhMinutesCap(nowMs);
  var safePts = clampInt(rawPoints, 0, ptCap);
  var safeMin = clampInt(rawMinutes, 0, minCap);
  if (safePts <= 0 && safeMin <= 0) return;
  var sh = ensureSheet(ss, SETTINGS_SHEET, ['key', 'value']);
  var vals = sh.getDataRange().getValues();
  var mapObj = {};
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0] || '') === 'chkhEventBoardJson') {
      try { mapObj = JSON.parse(String(vals[i][1] || '{}')) || {}; } catch (e) { mapObj = {}; }
      break;
    }
  }
  var prevEntry = mapObj[deviceId] && typeof mapObj[deviceId] === 'object' ? mapObj[deviceId] : {};
  mapObj[deviceId] = {
    displayName: safeCell(displayName).slice(0, 40),
    points: Math.max(Number(prevEntry.points) || 0, safePts),
    minutes: Math.max(Number(prevEntry.minutes) || 0, safeMin),
    isAbadi: Boolean(isAbadi),
    updatedAt: stampStr,
  };
  writeSetting(ss, 'chkhEventBoardJson', JSON.stringify(mapObj));
}

function readClassEvents(ss) {
  var sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh) return [];
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0] || '') === 'classEventsJson') {
      try {
        var parsed = JSON.parse(String(vals[i][1] || '[]'));
        return sanitizeClassEvents(parsed);
      } catch (e) { return []; }
    }
  }
  return [];
}

function readBroadcast(ss) {
  var sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh) return { text: '', updatedAt: '' };
  var tz = Session.getScriptTimeZone() || 'Asia/Tehran';
  var vals = sh.getDataRange().getValues();
  var text = '', updatedAt = '';
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0] || '') === 'broadcastText') text = String(vals[i][1] || '').trim();
    if (String(vals[i][0] || '') === 'broadcastUpdatedAt') {
      var rawTs = vals[i][1];
      updatedAt = (rawTs && typeof rawTs.getTime === 'function')
        ? Utilities.formatDate(rawTs, tz, 'yyyy-MM-dd HH:mm')
        : String(rawTs || '').trim();
    }
  }
  return { text: text, updatedAt: updatedAt };
}

function sanitizePhotoUrl(val) {
  var s = String(val || '').trim();
  if (!s || s.length > 6200) return '';
  if (/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+\/=]+$/.test(s)) return s;
  return '';
}

function sanitizeFocusReport(val) {
  if (!val || typeof val !== 'object' || val.consented !== true) return '';
  var c = val.cats && typeof val.cats === 'object' ? val.cats : {};
  var clean = {
    consented: true,
    score: val.score != null ? clampInt(val.score, 0, 100) : null,
    distractions: clampInt(val.distractions, 0, 9999),
    pauses: clampInt(val.pauses, 0, 9999),
    longestMin: clampInt(val.longestMin, 0, 1440),
    cats: {
      studyfa: clampInt(c.studyfa, 0, 1440),
      video: clampInt(c.video, 0, 1440),
      pdf: clampInt(c.pdf, 0, 1440),
      notes: clampInt(c.notes, 0, 1440),
      other: clampInt(c.other, 0, 1440),
    },
  };
  return JSON.stringify(clean);
}

function parseFocusReportCell(raw) {
  var s = String(raw || '').trim();
  if (!s || s.charAt(0) !== '{') return null;
  try {
    var obj = JSON.parse(s);
    if (!obj || obj.consented !== true) return null;
    return obj;
  } catch (e) { return null; }
}

function writeSetting(ss, key, value) {
  var sh = ensureSheet(ss, SETTINGS_SHEET, ['key', 'value']);
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0] || '') === key) {
      sh.getRange(i + 1, 2).setValue(value);
      return;
    }
  }
  sh.appendRow([key, value]);
}

function parseLessonsIntoMap(raw, targetMap) {
  var parts = String(raw || '').split(/[|،;]+/);
  for (var i = 0; i < parts.length; i++) {
    var m = parts[i].trim().match(/^(.+?)\s*[:：]\s*(\d+)/);
    if (!m) continue;
    var name = m[1].trim();
    var mins = parseInt(m[2], 10) || 0;
    if (name && mins > 0) targetMap[name] = (targetMap[name] || 0) + mins;
  }
}

function mapToLessonsText(mapObj) {
  var keys = Object.keys(mapObj).sort(function (a, b) { return mapObj[b] - mapObj[a]; }).slice(0, MAX_LESSONS);
  var out = [];
  for (var i = 0; i < keys.length; i++) out.push(keys[i] + ': ' + mapObj[keys[i]] + 'د');
  return out.join(' | ');
}

function normDateStr(val, tz) {
  if (!val) return '';
  if (val instanceof Date) return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  return String(val).trim().slice(0, 10);
}

// ===== Cosmic Mega-Season: Solara vs Lunaria & 7-Day Dey Orbit (v8.7.0, Mr. Abadi ONLY!) =====
var COSMOS_SEASON_ID = 'cosmos-dey-1405';
var COSMOS_START_MS = Date.parse('2027-01-01T09:00:00+03:30');
var COSMOS_END_MS = Date.parse('2027-01-08T23:59:59+03:30');
var COSMOS_ECLIPSE_MS = COSMOS_END_MS - 2 * 3600 * 1000;
var COSMOS_KEY = 'cosmosSeasonJson';

function getCosmosMultiplier(faction, nowMs, tz) {
  if (nowMs >= COSMOS_ECLIPSE_MS && nowMs < COSMOS_END_MS) return 1.5;
  var d = new Date(nowMs);
  var h = parseInt(Utilities.formatDate(d, tz, 'H'), 10) || 0;
  var m = parseInt(Utilities.formatDate(d, tz, 'm'), 10) || 0;
  var hm = h + m / 60;
  if (faction === 'solar' && hm >= 5 && hm < 12) return 1.5;
  if (faction === 'lunar' && (hm >= 19 || hm < 0.5)) return 1.5;
  return 1.0;
}

function readCosmosRaw(ss) {
  var sh = ss.getSheetByName(SETTINGS_SHEET);
  if (!sh) return {};
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0] || '') === COSMOS_KEY) {
      try {
        var parsed = JSON.parse(String(vals[i][1] || '{}'));
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (e) { return {}; }
    }
  }
  return {};
}

function computeCosmosOrbitStats(entry, nowDateKey) {
  var dayMin = entry.dayMin && typeof entry.dayMin === 'object' ? entry.dayMin : {};
  var dayBonus = entry.dayBonus && typeof entry.dayBonus === 'object' ? entry.dayBonus : {};
  var keys = Object.keys(dayMin).sort();
  var completed = 0;
  var score = 0;
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (k < '2027-01-01' || k > '2027-01-08') continue;
    var mn = clampInt(dayMin[k], 0, 1440);
    var bn = clampInt(dayBonus[k], 0, 30);
    if (mn >= 60) completed++;
    score += Math.min(360, mn) + bn; // Healthy cap 6h/day for Orbit Score so sleep-deprived grinding can't dominate!
  }
  // Automatic 1-time Exam Night Shield if user missed ONLY 1 past day (saves 6/7 finishers to Planet 7!)
  var missedPast = 0;
  for (var d = 1; d <= 8; d++) {
    var dk = '2027-01-0' + d;
    if (dk >= nowDateKey) break;
    if ((Number(dayMin[dk]) || 0) < 60) missedPast++;
  }
  var shieldUsed = missedPast === 1 && completed >= 1;
  var orbitDay = Math.min(7, Math.max(1, completed + (completed >= 6 && missedPast === 1 ? 1 : 0)));
  if (completed >= 7) orbitDay = 7;
  score += completed * 80;
  return { completed: completed, orbitDay: orbitDay, shieldUsed: shieldUsed, orbitScore: score };
}

function recordCosmosProgress(ss, deviceId, displayName, isAbadi, todayMinutes, dateStr, requestedFaction, rawBonusToday, nowMs, tz, stampStr) {
  if (!isAbadi) return; // STRICTLY Mr. Abadi class ONLY!
  if (nowMs < COSMOS_START_MS || nowMs >= COSMOS_END_MS) return;
  if (dateStr < '2027-01-01' || dateStr > '2027-01-08') return;

  var mapObj = readCosmosRaw(ss);
  var e = mapObj[deviceId];
  if (!e || typeof e !== 'object') {
    e = { name: displayName, faction: '', factionPts: 0, dayMin: {}, dayBonus: {}, updatedAt: stampStr };
  }
  e.name = displayName;
  e.updatedAt = stampStr;

  // Manual 1-time immutable faction lock!
  var cleanReq = (requestedFaction === 'solar' || requestedFaction === 'lunar') ? requestedFaction : '';
  if (!e.faction && cleanReq) {
    e.faction = cleanReq;
  }

  if (!e.dayMin || typeof e.dayMin !== 'object') e.dayMin = {};
  if (!e.dayBonus || typeof e.dayBonus !== 'object') e.dayBonus = {};

  var prevDayMin = Math.max(0, Number(e.dayMin[dateStr]) || 0);
  var nextDayMin = Math.max(prevDayMin, clampInt(todayMinutes, 0, 1440));
  var deltaMin = nextDayMin - prevDayMin;
  e.dayMin[dateStr] = nextDayMin;

  var prevBonus = Math.max(0, Number(e.dayBonus[dateStr]) || 0);
  var nextBonus = Math.max(prevBonus, clampInt(rawBonusToday, 0, 30));
  e.dayBonus[dateStr] = nextBonus;

  if (e.faction && deltaMin > 0) {
    var mult = getCosmosMultiplier(e.faction, nowMs, tz);
    var addPts = Math.round(deltaMin * mult);
    e.factionPts = clampInt((Number(e.factionPts) || 0) + addPts, 0, 12000);
  }
  mapObj[deviceId] = e;
  writeSetting(ss, COSMOS_KEY, JSON.stringify(mapObj));
}

function readCosmosSeason(ss, todayKey) {
  var mapObj = readCosmosRaw(ss);
  var solarPower = 0, lunarPower = 0;
  var solarBoard = [], lunarBoard = [], orbitBoard = [], members = [];
  var ids = Object.keys(mapObj);
  for (var i = 0; i < ids.length; i++) {
    var e = mapObj[ids[i]];
    if (!e || typeof e !== 'object') continue;
    var orb = computeCosmosOrbitStats(e, todayKey);
    var fPts = clampInt(e.factionPts, 0, 12000);
    var nm = String(e.name || 'دانش‌آموز');
    var rec = {
      displayName: nm,
      faction: e.faction === 'solar' || e.faction === 'lunar' ? e.faction : '',
      factionPts: fPts,
      orbitDay: orb.orbitDay,
      orbitScore: orb.orbitScore,
      completedDays: orb.completed,
      shieldUsed: orb.shieldUsed,
      todayMinutes: e.dayMin ? (Number(e.dayMin[todayKey]) || 0) : 0,
    };
    members.push(rec); // NO deviceId leaked!
    if (rec.faction === 'solar') {
      solarPower += fPts;
      solarBoard.push({ name: nm, pts: fPts });
    } else if (rec.faction === 'lunar') {
      lunarPower += fPts;
      lunarBoard.push({ name: nm, pts: fPts });
    }
    if (orb.orbitScore > 0) {
      orbitBoard.push({ name: nm, pts: orb.orbitScore, day: orb.orbitDay });
    }
  }
  solarBoard.sort(function (a, b) { return b.pts - a.pts; });
  lunarBoard.sort(function (a, b) { return b.pts - a.pts; });
  orbitBoard.sort(function (a, b) { return b.pts - a.pts; });
  return {
    seasonId: COSMOS_SEASON_ID,
    solarPower: solarPower,
    lunarPower: lunarPower,
    solarBoard: solarBoard.slice(0, 10),
    lunarBoard: lunarBoard.slice(0, 10),
    orbitBoard: orbitBoard.slice(0, 10),
    members: members.slice(0, 120),
  };
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) {
    return jsonOut({ ok: false, error: 'busy' });
  }
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    if (raw.length > 16384) return jsonOut({ ok: false, error: 'payload_too_large' });
    var data = JSON.parse(raw);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var now = new Date();
    var tz = Session.getScriptTimeZone() || 'Asia/Tehran';
    var dateStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
    var stampStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm');

    // Admin-only actions protected by salted SHA-256 hash
    if (data.action === 'cleanup_test' || data.action === 'reset_all' || data.action === 'set_broadcast' || data.action === 'set_class_events') {
      if (String(data.adminHash || '') !== ADMIN_HASH) {
        return jsonOut({ ok: false, error: 'unauthorized' });
      }
      if (data.action === 'set_broadcast') {
        var msg = safeCell(data.text || '').slice(0, 180);
        writeSetting(ss, 'broadcastText', msg);
        writeSetting(ss, 'broadcastUpdatedAt', msg ? stampStr : '');
        return jsonOut({ ok: true, action: 'set_broadcast', broadcast: { text: msg, updatedAt: msg ? stampStr : '' } });
      }
      if (data.action === 'set_class_events') {
        var cleanEvs = sanitizeClassEvents(data.events);
        writeSetting(ss, 'classEventsJson', JSON.stringify(cleanEvs));
        return jsonOut({ ok: true, action: 'set_class_events', classEvents: cleanEvs });
      }
      var uSh = ss.getSheetByName(USERS_SHEET);
      var dSh = ss.getSheetByName(DAILY_SHEET);
      var removedUsers = 0, removedDaily = 0;
      if (data.action === 'cleanup_test') {
        if (uSh) removedUsers = removeMatchingRows(uSh, function (row) {
          var nm = String(row[1] || '');
          var id = String(row[8] || '');
          return nm.indexOf('تست اتصال') >= 0 || id.indexOf('qa-smoke') === 0;
        });
        if (dSh) removedDaily = removeMatchingRows(dSh, function (row) {
          var nm = String(row[1] || '');
          var id = String(row[7] || '');
          return nm.indexOf('تست اتصال') >= 0 || id.indexOf('qa-smoke') === 0;
        });
      } else {
        if (uSh && uSh.getLastRow() > 1) { removedUsers = uSh.getLastRow() - 1; uSh.deleteRows(2, removedUsers); }
        if (dSh && dSh.getLastRow() > 1) { removedDaily = dSh.getLastRow() - 1; dSh.deleteRows(2, removedDaily); }
      }
      return jsonOut({ ok: true, action: data.action, removedUsers: removedUsers, removedDaily: removedDaily });
    }

    var deviceId = safeCell(data.deviceId || '').slice(0, 64);
    if (!deviceId || deviceId.length < 8) {
      return jsonOut({ ok: false, error: 'invalid_device_id' });
    }

    var displayName = safeCell(data.displayName || 'کاربر بدون نام').slice(0, MAX_NAME_LEN) || 'کاربر بدون نام';
    // Physical wall-clock firewall in Asia/Tehran (+03:30): block impossible double-counted minutes even from older clients!
    var tHour = parseInt(Utilities.formatDate(now, tz, 'H'), 10) || 0;
    var tMin = parseInt(Utilities.formatDate(now, tz, 'm'), 10) || 0;
    var maxElapsedMin = Math.min(1440, tHour * 60 + tMin + 2);
    var todayMinutes = clampInt(data.todayMinutes, 0, maxElapsedMin);
    var streakDays = clampInt(data.streakDays, 0, 3650);
    var leagueName = safeCell(data.leagueName || '').slice(0, 32);
    var leagueRank = clampInt(data.leagueRank, 0, 10000);
    var appVersion = safeCell(data.appVersion || '').slice(0, 20);
    var isAbadi = data.isAbadiStudent === true || String(data.counselor || '').indexOf('ابدی') >= 0;
    var counselorLabel = isAbadi ? 'آقای ابدی' : 'سایر';
    var avatarCode = safeCell(data.avatar || '').slice(0, 24);
    var isStudyingFlag = data.isStudying === true ? 1 : 0;
    var activeLessonStr = isStudyingFlag ? safeCell(data.activeLesson || '').slice(0, 28) : '';
    var parkSeatNum = (typeof data.parkSeat === 'number' && data.parkSeat >= 0 && data.parkSeat < 10) ? Math.floor(data.parkSeat) : -1;
    var hasPhotoField = Object.prototype.hasOwnProperty.call(data, 'photoDataUrl') || data.clearPhoto === true;
    var incomingPhoto = data.clearPhoto === true ? '' : sanitizePhotoUrl(data.photoDataUrl);
    var hasFocusField = Object.prototype.hasOwnProperty.call(data, 'focusReport');
    var incomingFocus = data.focusReport === null ? '' : sanitizeFocusReport(data.focusReport);

    var lessonPairs = [];
    if (data.byLessonMinutes && typeof data.byLessonMinutes === 'object') {
      var keys = Object.keys(data.byLessonMinutes).slice(0, MAX_LESSONS);
      var parsedLessons = [];
      var lessonsSum = 0;
      for (var i = 0; i < keys.length; i++) {
        var lk = safeCell(keys[i]).slice(0, 28);
        var lm = clampInt(data.byLessonMinutes[keys[i]], 0, todayMinutes);
        if (lk && lm > 0) {
          parsedLessons.push({ k: lk, m: lm });
          lessonsSum += lm;
        }
      }
      if (lessonsSum > todayMinutes + 2 && todayMinutes > 0) {
        var ratio = todayMinutes / lessonsSum;
        for (var p = 0; p < parsedLessons.length; p++) {
          parsedLessons[p].m = Math.floor(parsedLessons[p].m * ratio);
        }
      }
      for (var q = 0; q < parsedLessons.length; q++) {
        if (parsedLessons[q].m > 0) lessonPairs.push(parsedLessons[q].k + ': ' + parsedLessons[q].m + 'د');
      }
    }
    var lessonsText = safeCell(lessonPairs.join(' | '));

    var usersSh = ensureSheet(ss, USERS_SHEET, [
      'آخرین آپدیت', 'نام نمایشی', 'مطالعه امروز (دقیقه)', 'استریک (روز)',
      'لیگ', 'رتبه لیگ', 'درس‌های امروز', 'نسخه برنامه', 'شناسه یکتا', 'مشاور',
      'آواتار', 'در حال مطالعه', 'درس فعلی', 'صندلی پارک', 'عکس پروفایل', 'گزارش تمرکز',
    ]);
    var dailySh = ensureSheet(ss, DAILY_SHEET, [
      'تاریخ', 'نام نمایشی', 'مطالعه (دقیقه)', 'استریک (روز)',
      'لیگ', 'رتبه لیگ', 'درس‌ها', 'شناسه یکتا', 'مشاور',
    ]);

    var uVals = usersSh.getDataRange().getValues();
    var foundUserRow = -1;
    for (var r = 1; r < uVals.length; r++) {
      if (String(uVals[r][8] || '') === deviceId) { foundUserRow = r + 1; break; }
    }
    var existingPhoto = foundUserRow > 0 ? String(uVals[foundUserRow - 1][14] || '') : '';
    var finalPhoto = hasPhotoField ? incomingPhoto : existingPhoto;
    var existingFocus = foundUserRow > 0 ? String(uVals[foundUserRow - 1][15] || '') : '';
    var finalFocus = hasFocusField ? incomingFocus : existingFocus;
    var userRow = [stampStr, displayName, todayMinutes, streakDays, leagueName, leagueRank, lessonsText, appVersion, deviceId, counselorLabel, avatarCode, isStudyingFlag, activeLessonStr, parkSeatNum, finalPhoto, finalFocus];
    if (foundUserRow > 0) usersSh.getRange(foundUserRow, 1, 1, userRow.length).setValues([userRow]);
    else if (uVals.length < MAX_ROWS_USERS) usersSh.appendRow(userRow);

    var dailyRow = [dateStr, displayName, todayMinutes, streakDays, leagueName, leagueRank, lessonsText, deviceId, counselorLabel];
    var dVals = dailySh.getDataRange().getValues();
    var foundDailyRow = -1;
    for (var d = dVals.length - 1; d >= Math.max(1, dVals.length - 1500); d--) {
      if (normDateStr(dVals[d][0], tz) === dateStr && String(dVals[d][7] || '') === deviceId) { foundDailyRow = d + 1; break; }
    }
    if (foundDailyRow > 0) dailySh.getRange(foundDailyRow, 1, 1, dailyRow.length).setValues([dailyRow]);
    else dailySh.appendRow(dailyRow);

    // Record pure in-app 24h «ولف کات کارگر» event score (never Studyfa web total — EXCEPT Hadi Kargar bug compensation!)
    var isKargarExc = isWolfKargarException(deviceId, isAbadi);
    var wolfCandidateMin = (data.wolfEventId === WOLF_EVENT_ID) ? (Number(data.wolfEventMinutes) || 0) : 0;
    if (isKargarExc && dateStr === WOLF_EVENT_DATE && todayMinutes > wolfCandidateMin) {
      wolfCandidateMin = todayMinutes;
    }
    if (wolfCandidateMin > 0 && (data.wolfEventId === WOLF_EVENT_ID || (isKargarExc && dateStr === WOLF_EVENT_DATE))) {
      recordWolfEventScore(ss, deviceId, displayName, isAbadi, wolfCandidateMin, now.getTime(), stampStr, isKargarExc ? 'studyfa_exception' : 'in_app');
    }

    // Record fair-play 5-day 3D Islands «ج.خ» Legendary Owl event score (OPEN to ALL users!)
    if (data.chkhEventId === CHKH_EVENT_ID) {
      recordChkhEventScore(ss, deviceId, displayName, isAbadi, data.chkhEventPoints, data.chkhEventMinutes, now.getTime(), stampStr);
    }

    // Record Mr. Abadi Cosmic Mega-Season (Solara vs Lunaria + 7-Day Dey Orbit!)
    if (isAbadi && data.cosmosSeasonId === COSMOS_SEASON_ID) {
      recordCosmosProgress(
        ss, deviceId, displayName, isAbadi, todayMinutes, dateStr,
        String(data.cosmosFaction || ''), data.cosmosBonusToday, now.getTime(), tz, stampStr
      );
    }

    return jsonOut({ ok: true, updatedAt: stampStr, date: dateStr, counselor: counselorLabel });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tz = Session.getScriptTimeZone() || 'Asia/Tehran';
  var now = new Date();
  var todayKey = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  var sh = ss.getSheetByName(USERS_SHEET);
  var usersVals = [];
  var board = [];
  if (sh) {
    var vals = sh.getDataRange().getValues();
    usersVals = vals;
    for (var i = 1; i < vals.length; i++) {
      var counselor = String(vals[i][9] || 'سایر');
      var rowDate = normDateStr(vals[i][0], tz);
      var rawUpd = vals[i][0];
      var updMs = rawUpd && typeof rawUpd.getTime === 'function'
        ? rawUpd.getTime()
        : Date.parse(/^\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}/.test(String(rawUpd || '')) ? String(rawUpd).replace(' ', 'T') + ':00+03:30' : String(rawUpd || ''));
      var freshLive = !isNaN(updMs) && (now.getTime() - updMs) <= 8 * 60 * 1000;
      var studyFlag = Number(vals[i][11]) === 1 || String(vals[i][11] || '') === 'true';
      board.push({
        displayName: String(vals[i][1] || 'کاربر'),
        todayMinutes: Number(vals[i][2]) || 0,
        streakDays: Number(vals[i][3]) || 0,
        leagueName: String(vals[i][4] || ''),
        leagueRank: Number(vals[i][5]) || 0,
        lessonsText: String(vals[i][6] || ''),
        updatedAt: String(vals[i][0] || ''),
        rowDate: rowDate,
        isToday: rowDate === todayKey,
        counselor: counselor,
        isAbadi: counselor.indexOf('ابدی') >= 0,
        avatar: String(vals[i][10] || ''),
        isStudying: Boolean(studyFlag && freshLive),
        activeLesson: studyFlag && freshLive ? String(vals[i][12] || '') : '',
        parkSeat: vals[i][13] !== '' && vals[i][13] != null ? Number(vals[i][13]) : -1,
        photoUrl: sanitizePhotoUrl(vals[i][14] || ''),
        focusReport: parseFocusReportCell(vals[i][15] || ''),
      });
    }
    board.sort(function (a, b) { return b.todayMinutes - a.todayMinutes; });
  }

  // Yesterday & Last 7 Days from DailyLog (deduplicated per date + deviceId so old v6 logs never double-count!)
  var yDate = new Date(now.getTime() - 24 * 3600 * 1000);
  var yesterdayKey = Utilities.formatDate(yDate, tz, 'yyyy-MM-dd');
  var weekSet = {};
  for (var wd = 0; wd < 7; wd++) {
    var dt = new Date(now.getTime() - wd * 24 * 3600 * 1000);
    weekSet[Utilities.formatDate(dt, tz, 'yyyy-MM-dd')] = true;
  }

  var dailyDedup = {};
  var dSh = ss.getSheetByName(DAILY_SHEET);
  var dailyVals = [];
  if (dSh) {
    var dVals = dSh.getDataRange().getValues();
    dailyVals = dVals;
    for (var j = 1; j < dVals.length; j++) {
      var dk = normDateStr(dVals[j][0], tz);
      if (!dk || (!weekSet[dk] && dk !== yesterdayKey)) continue;
      var nm = String(dVals[j][1] || 'کاربر');
      var did = String(dVals[j][7] || nm);
      var key = dk + '||' + did;
      dailyDedup[key] = {
        dk: dk,
        did: did,
        displayName: nm,
        todayMinutes: Number(dVals[j][2]) || 0,
        streakDays: Number(dVals[j][3]) || 0,
        leagueName: String(dVals[j][4] || ''),
        leagueRank: Number(dVals[j][5]) || 0,
        lessonsText: String(dVals[j][6] || ''),
        counselor: String(dVals[j][8] || 'سایر'),
      };
    }
  }

  var yesterday = [];
  var weekMap = {};
  var dedupKeys = Object.keys(dailyDedup);
  for (var q = 0; q < dedupKeys.length; q++) {
    var rec = dailyDedup[dedupKeys[q]];
    var isAb = rec.counselor.indexOf('ابدی') >= 0;
    if (rec.dk === yesterdayKey) {
      yesterday.push({
        displayName: rec.displayName, todayMinutes: rec.todayMinutes, streakDays: rec.streakDays,
        leagueName: rec.leagueName, leagueRank: rec.leagueRank, lessonsText: rec.lessonsText,
        updatedAt: rec.dk, counselor: rec.counselor, isAbadi: isAb,
      });
    }
    if (weekSet[rec.dk]) {
      if (!weekMap[rec.did]) {
        weekMap[rec.did] = {
          displayName: rec.displayName, todayMinutes: 0, streakDays: rec.streakDays,
          leagueName: rec.leagueName, leagueRank: rec.leagueRank, lessonsMap: {},
          updatedAt: rec.dk, counselor: rec.counselor, isAbadi: isAb, daysCount: 0,
        };
      }
      var agg = weekMap[rec.did];
      agg.todayMinutes += rec.todayMinutes;
      agg.daysCount += 1;
      agg.displayName = rec.displayName;
      agg.counselor = rec.counselor;
      agg.isAbadi = isAb;
      if (rec.streakDays > agg.streakDays) agg.streakDays = rec.streakDays;
      if (rec.leagueName) agg.leagueName = rec.leagueName;
      if (rec.leagueRank) agg.leagueRank = rec.leagueRank;
      if (rec.dk > agg.updatedAt) agg.updatedAt = rec.dk;
      parseLessonsIntoMap(rec.lessonsText, agg.lessonsMap);
    }
  }
  yesterday.sort(function (a, b) { return b.todayMinutes - a.todayMinutes; });
  var last7Days = Object.keys(weekMap).map(function (k) {
    var a = weekMap[k];
    return {
      displayName: a.displayName, todayMinutes: a.todayMinutes, streakDays: a.streakDays,
      leagueName: a.leagueName, leagueRank: a.leagueRank,
      lessonsText: mapToLessonsText(a.lessonsMap),
      updatedAt: a.daysCount + ' روز ثبت‌شده', counselor: a.counselor, isAbadi: a.isAbadi,
    };
  }).sort(function (a, b) { return b.todayMinutes - a.todayMinutes; });

  return jsonOut({
    ok: true,
    apiVersion: '8.7.0',
    todayKey: todayKey,
    count: board.length,
    broadcast: readBroadcast(ss),
    classEvents: readClassEvents(ss),
    wolfEventBoard: readWolfEventBoard(ss, tz, now.getTime(), usersVals, dailyVals),
    chkhEventBoard: readChkhEventBoard(ss, now.getTime()),
    cosmosSeason: readCosmosSeason(ss, todayKey),
    board: board.slice(0, 200),
    yesterdayKey: yesterdayKey,
    yesterday: yesterday.slice(0, 200),
    last7Days: last7Days.slice(0, 200),
  });
}
