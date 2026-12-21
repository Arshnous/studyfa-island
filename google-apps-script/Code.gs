/**
 * Studyfa Island v6.0 — Google Sheets Backend (by Arshnous)
 * - Returns lessonsText in doGet() for class leaderboard & dual PDFs
 * - Admin cleanup actions (cleanup_test / reset_all) strictly gated by salted SHA-256 hash
 *
 * نحوه آپدیت روی همان لینک قبلی (۱۵ ثانیه، لینک عوض نمی‌شود!):
 * 1. Google Sheet خودت -> Extensions -> Apps Script
 * 2. Ctrl+A -> Delete -> Ctrl+V -> Ctrl+S
 * 3. Deploy -> Manage deployments -> آیکون مداد (Edit) -> Version: New version -> Deploy
 */

var USERS_SHEET = 'Users';
var DAILY_SHEET = 'DailyLog';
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

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) {
    return jsonOut({ ok: false, error: 'busy' });
  }
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    if (raw.length > 8192) return jsonOut({ ok: false, error: 'payload_too_large' });
    var data = JSON.parse(raw);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // Admin-only cleanup actions protected by salted SHA-256 hash
    if (data.action === 'cleanup_test' || data.action === 'reset_all') {
      if (String(data.adminHash || '') !== ADMIN_HASH) {
        return jsonOut({ ok: false, error: 'unauthorized' });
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
    var todayMinutes = clampInt(data.todayMinutes, 0, 1440);
    var streakDays = clampInt(data.streakDays, 0, 3650);
    var leagueName = safeCell(data.leagueName || '').slice(0, 32);
    var leagueRank = clampInt(data.leagueRank, 0, 10000);
    var appVersion = safeCell(data.appVersion || '').slice(0, 20);
    var isAbadi = data.isAbadiStudent === true || String(data.counselor || '').indexOf('ابدی') >= 0;
    var counselorLabel = isAbadi ? 'آقای ابدی' : 'سایر';

    var lessonPairs = [];
    if (data.byLessonMinutes && typeof data.byLessonMinutes === 'object') {
      var keys = Object.keys(data.byLessonMinutes).slice(0, MAX_LESSONS);
      for (var i = 0; i < keys.length; i++) {
        var lk = safeCell(keys[i]).slice(0, 28);
        var lm = clampInt(data.byLessonMinutes[keys[i]], 0, 1440);
        if (lk && lm > 0) lessonPairs.push(lk + ': ' + lm + 'د');
      }
    }
    var lessonsText = safeCell(lessonPairs.join(' | '));

    var now = new Date();
    var tz = Session.getScriptTimeZone() || 'Asia/Tehran';
    var dateStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
    var stampStr = Utilities.formatDate(now, tz, 'yyyy-MM-dd HH:mm');

    var usersSh = ensureSheet(ss, USERS_SHEET, [
      'آخرین آپدیت', 'نام نمایشی', 'مطالعه امروز (دقیقه)', 'استریک (روز)',
      'لیگ', 'رتبه لیگ', 'درس‌های امروز', 'نسخه برنامه', 'شناسه یکتا', 'مشاور',
    ]);
    var dailySh = ensureSheet(ss, DAILY_SHEET, [
      'تاریخ', 'نام نمایشی', 'مطالعه (دقیقه)', 'استریک (روز)',
      'لیگ', 'رتبه لیگ', 'درس‌ها', 'شناسه یکتا', 'مشاور',
    ]);

    var userRow = [stampStr, displayName, todayMinutes, streakDays, leagueName, leagueRank, lessonsText, appVersion, deviceId, counselorLabel];
    var uVals = usersSh.getDataRange().getValues();
    var foundUserRow = -1;
    for (var r = 1; r < uVals.length; r++) {
      if (String(uVals[r][8] || '') === deviceId) { foundUserRow = r + 1; break; }
    }
    if (foundUserRow > 0) usersSh.getRange(foundUserRow, 1, 1, userRow.length).setValues([userRow]);
    else if (uVals.length < MAX_ROWS_USERS) usersSh.appendRow(userRow);

    var dailyRow = [dateStr, displayName, todayMinutes, streakDays, leagueName, leagueRank, lessonsText, deviceId, counselorLabel];
    var dVals = dailySh.getDataRange().getValues();
    var foundDailyRow = -1;
    for (var d = dVals.length - 1; d >= Math.max(1, dVals.length - 1500); d--) {
      if (String(dVals[d][0] || '') === dateStr && String(dVals[d][7] || '') === deviceId) { foundDailyRow = d + 1; break; }
    }
    if (foundDailyRow > 0) dailySh.getRange(foundDailyRow, 1, 1, dailyRow.length).setValues([dailyRow]);
    else dailySh.appendRow(dailyRow);

    return jsonOut({ ok: true, updatedAt: stampStr, date: dateStr, counselor: counselorLabel });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(USERS_SHEET);
  if (!sh) return jsonOut({ ok: true, count: 0, board: [] });

  var vals = sh.getDataRange().getValues();
  var board = [];
  for (var i = 1; i < vals.length; i++) {
    var counselor = String(vals[i][9] || 'سایر');
    board.push({
      displayName: String(vals[i][1] || 'کاربر'),
      todayMinutes: Number(vals[i][2]) || 0,
      streakDays: Number(vals[i][3]) || 0,
      leagueName: String(vals[i][4] || ''),
      leagueRank: Number(vals[i][5]) || 0,
      lessonsText: String(vals[i][6] || ''),
      updatedAt: String(vals[i][0] || ''),
      counselor: counselor,
      isAbadi: counselor.indexOf('ابدی') >= 0,
    });
  }
  board.sort(function (a, b) { return b.todayMinutes - a.todayMinutes; });
  return jsonOut({ ok: true, count: board.length, board: board.slice(0, 200) });
}
