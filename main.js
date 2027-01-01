const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  Notification,
  globalShortcut,
  ipcMain,
  shell,
  clipboard,
  screen,
  nativeImage,
  session,
  dialog,
} = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { BridgeServer } = require('./bridge-server');
const { VoiceManager } = require('./voice-manager');
const { FocusGuard } = require('./focus-guard');
const { UpdateManager } = require('./updater');
const { CommunitySync, generateDeviceId, DEFAULT_COMMUNITY_ENDPOINT } = require('./community-sync');
const { buildPodiumHtml, isSafePhotoUrl } = require('./podium-renderer');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const STUDYFA_APP_URL = 'https://studyfa.ir/app';
const STUDYFA_STATS_URL = 'https://studyfa.ir/statistics';
const STUDYFA_TIMER_URL = 'https://studyfa.ir/timer';
const STUDYFA_LEADERBOARD_URL = 'https://studyfa.ir/leaderboard';
const STUDYFA_FRIENDS_URL = 'https://studyfa.ir/friends';
const STUDYFA_GROUPS_URL = 'https://studyfa.ir/groups';
const STUDYFA_PARK_URL = 'https://studyfa.ir/park';
const ADMIN_PIN_SALT = 'studyfa-abadi-v6::';
const ADMIN_PIN_HASH = 'e8ab33a2805241d7886737cff8eb726a4fba00fc0a130f5bf428a327e5e435cf';
let adminUnlocked = false;
const STUDYFA_PWA_ID = 'ojjaefegnehboiecdpnehjhnlkeicjfh';
const CHROME_PROXY_EXE = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome_proxy.exe';
const CHROME_EXE = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const ISLAND_W = 600;
const PARK_ISLAND_W = 900;
const ISLAND_H = 700;
let isParkWide = false;

const DRIVER_SCRIPT = fs.readFileSync(path.join(__dirname, 'shared', 'studyfa-driver.js'), 'utf8');
const EXT_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'studyfa-extension')
  : path.join(__dirname, 'studyfa-extension');

let islandWin = null;
let studyfaWin = null;
let syncWin = null;
let tray = null;
let bridgeServer = null;
let voiceManager = null;
let focusGuard = null;
let updateManager = null;
let communitySync = null;
let communityTimer = null;
let updateTimer = null;
let updateBlocking = false;
let pollTimer = null;
let socialTimer = null;
let isQuitting = false;
let isIslandExpanded = false;
let syncBusy = false;

let liveState = {
  connected: false,
  source: 'embedded',
  pageType: 'unknown',
  lessons: [],
  timerRunning: false,
  timerPaused: false,
  timerText: '00:00:00',
  activeLesson: '',
  needsVerification: false,
};

let socialCache = {
  userName: '',
  todayText: '',
  todaySeconds: 0,
  todayByLesson: {},
  todayDateKey: '',
  statsTodaySyncedAt: 0,
  streakDays: 0,
  recordText: '',
  recordSeconds: 0,
  league: null,
  friends: [],
  group: null,
  myGroups: [],
  park: null,
  friendsSyncedAt: 0,
  groupSyncedAt: 0,
  parkSyncedAt: 0,
  lastSocialSyncAt: 0,
  lastLiveTimerSnap: null, // { key, lessonNorm, timerSec, atMs, running } — persisted across midnight/restarts!
  midnightCarry: null,     // { forKey, fromKey, lessonNorm, carrySec, maxCarrySec }
};

let lastTimerSnapSaveAt = 0;

const TEHRAN_OFFSET_MS = 3.5 * 3600 * 1000; // Iran Standard Time (UTC+03:30, no DST since 2022)

function getTehranNow(nowMs = Date.now(), offsetDays = 0) {
  return new Date(Number(nowMs) + TEHRAN_OFFSET_MS + offsetDays * 86400000);
}

function maxPossibleSecToday(nowMs = Date.now()) {
  const t = getTehranNow(nowMs);
  return Math.min(86400, t.getUTCHours() * 3600 + t.getUTCMinutes() * 60 + t.getUTCSeconds() + 60);
}

function parseRowTimestampMs(raw) {
  if (!raw) return NaN;
  if (raw instanceof Date) return raw.getTime();
  const s = String(raw).trim();
  if (!s) return NaN;
  if (/^\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}/.test(s)) {
    const iso = s.replace(' ', 'T') + (s.length <= 16 ? ':00' : '') + '+03:30';
    const ms = Date.parse(iso);
    if (!Number.isNaN(ms)) return ms;
  }
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? NaN : ms;
}

function isImpossibleTodayRow(row, refNowMs = Date.now()) {
  const mins = Number(row?.todayMinutes) || 0;
  if (mins <= 0) return false;
  if (mins > 1440) return true;
  const rowMs = parseRowTimestampMs(row?.updatedAt);
  if (!Number.isNaN(rowMs)) {
    const rowT = getTehranNow(rowMs);
    const refT = getTehranNow(refNowMs);
    const sameTehranDay =
      rowT.getUTCFullYear() === refT.getUTCFullYear() &&
      rowT.getUTCMonth() === refT.getUTCMonth() &&
      rowT.getUTCDate() === refT.getUTCDate();
    if (sameTehranDay) {
      const rowElapsedMin = rowT.getUTCHours() * 60 + rowT.getUTCMinutes() + 2;
      if (mins > rowElapsedMin) return true;
    }
  }
  const nowMaxMin = Math.ceil(maxPossibleSecToday(refNowMs) / 60) + 1;
  return mins > nowMaxMin;
}

function normLessonKey(name) {
  return String(name || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه')
    .replace(/[\u200c\u200f\u200e\u064b-\u065f\u0670]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, '')
    .toLowerCase();
}

let activeSessionTrack = null; // { key, lessonNorm, baseServerSec, baseLessonSec, hadFreshStats, hadServerSec, lastSec, coldStarted }
let pendingFinishedSession = null; // { lesson, lessonNorm, seconds, finishedAt, baseServerSec, baseLessonSec }

function parseTimerClockSeconds(timerText) {
  const s = String(timerText || '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).trim();
  const m = s.match(/^(\d{1,3}):(\d{2}):(\d{2})$/);
  if (m) return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10);
  const m2 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m2) return parseInt(m2[1], 10) * 60 + parseInt(m2[2], 10);
  return 0;
}

let lastVerificationFlag = false;
let verificationClearStreak = 0;
let lastVerificationAlertAt = 0;
let lastTickAt = Date.now();
let continuousStudySec = 0;
let lastWasRunning = false;
let breakAlertSentForBlock = 0;

const IS_BETA = !app.isPackaged || process.argv.includes('--beta');
if (IS_BETA) {
  app.setName('Studyfa Island Beta');
  app.setPath('userData', path.join(app.getPath('appData'), 'Studyfa Island Beta'));
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}
app.setAppUserModelId(IS_BETA ? 'com.arshnous.studyfa-island-beta' : 'com.arshnous.studyfa-island');

// ---------------------------------------------------------------------------
// Config / Tasks / Stats Persistence
// ---------------------------------------------------------------------------
const cfgPath = () => path.join(app.getPath('userData'), 'config.json');
const statsPath = () => path.join(app.getPath('userData'), 'stats.json');
const tasksPath = () => path.join(app.getPath('userData'), 'tasks.json');
const quizPath = () => path.join(app.getPath('userData'), 'quiz-state.json');
const calendarPath = () => path.join(app.getPath('userData'), 'calendar.json');
const eventPath = () => path.join(app.getPath('userData'), 'event-state.json');
const syllabusPath = () => path.join(app.getPath('userData'), 'syllabus.json');

const ALLOWED_SYLLABUS_BIOMES = new Set(['tech', 'physics', 'math', 'chem', 'lang', 'biz', 'scholar']);
const ALLOWED_SYLLABUS_STATES = new Set(['off', 'todo', 'done']);
const ALLOWED_SYLLABUS_TRACKS = new Set(['fanni', 'tajrobi', 'riazi', 'ensani']);

function defaultSyllabusState() {
  return {
    version: 1,
    track: 'fanni',
    trackChosen: false,
    viewMode: 'grid',
    skyMode: 'auto',
    soundOn: true,
    hypeSeen: false,
    hypeBannerDismissed: false,
    seeded: false,
    dismissedLessons: [],
    courses: [],
  };
}

function sanitizeSyllabusState(raw) {
  const def = defaultSyllabusState();
  if (!raw || typeof raw !== 'object') return def;
  const courses = [];
  if (Array.isArray(raw.courses)) {
    for (const c of raw.courses.slice(0, 32)) {
      if (!c || typeof c !== 'object') continue;
      const name = String(c.name || '').trim().slice(0, 64);
      if (!name) continue;
      const mode = c.mode === 'module' || c.mode === 'chapter' || c.mode === 'single' ? c.mode : 'chapter';
      const biome = ALLOWED_SYLLABUS_BIOMES.has(c.biome) ? c.biome : 'scholar';
      const units = [];
      if (Array.isArray(c.units)) {
        for (const u of c.units.slice(0, 40)) {
          if (!u || typeof u !== 'object') continue;
          const tIn = u.tags && typeof u.tags === 'object' ? u.tags : {};
          const custom = [];
          if (Array.isArray(u.custom)) {
            for (const ct of u.custom.slice(0, 16)) {
              if (!ct || typeof ct !== 'object') continue;
              const lbl = String(ct.label || '').trim().slice(0, 22);
              if (!lbl) continue;
              custom.push({
                id: String(ct.id || `ct_${custom.length}`).slice(0, 36),
                label: lbl,
                state: ALLOWED_SYLLABUS_STATES.has(ct.state) ? ct.state : 'todo',
              });
            }
          }
          units.push({
            id: String(u.id || `u_${units.length}`).slice(0, 40),
            title: String(u.title || 'بخش').trim().slice(0, 64) || 'بخش',
            pct: Math.max(0, Math.min(100, Math.round(Number(u.pct) || 0))),
            note: String(u.note || '').slice(0, 240),
            tags: {
              study: ALLOWED_SYLLABUS_STATES.has(tIn.study) ? tIn.study : 'off',
              practice: ALLOWED_SYLLABUS_STATES.has(tIn.practice) ? tIn.practice : 'off',
              test: ALLOWED_SYLLABUS_STATES.has(tIn.test) ? tIn.test : 'off',
              review: ALLOWED_SYLLABUS_STATES.has(tIn.review) ? tIn.review : 'off',
            },
            custom,
          });
        }
      }
      courses.push({
        id: String(c.id || `c_${courses.length}`).slice(0, 40),
        name,
        biome,
        mode,
        pinned: Boolean(c.pinned),
        matchLesson: String(c.matchLesson || '').slice(0, 64),
        updatedAt: Math.max(0, Math.floor(Number(c.updatedAt) || 0)),
        units: units.length ? units : [{
          id: `u_${courses.length}_0`,
          title: mode === 'single' ? 'کل درس' : (mode === 'module' ? 'پودمان ۱' : 'فصل ۱'),
          pct: 0, note: '',
          tags: { study: 'todo', practice: 'off', test: 'off', review: 'off' },
          custom: [],
        }],
      });
    }
  }
  return {
    version: 1,
    track: ALLOWED_SYLLABUS_TRACKS.has(raw.track) ? raw.track : 'fanni',
    trackChosen: Boolean(raw.trackChosen),
    viewMode: raw.viewMode === 'sky' ? 'sky' : 'grid',
    skyMode: (raw.skyMode === 'day' || raw.skyMode === 'sunset' || raw.skyMode === 'night') ? raw.skyMode : 'auto',
    soundOn: raw.soundOn !== false,
    hypeSeen: Boolean(raw.hypeSeen),
    hypeBannerDismissed: Boolean(raw.hypeBannerDismissed),
    seeded: Boolean(raw.seeded),
    dismissedLessons: Array.isArray(raw.dismissedLessons)
      ? Array.from(new Set(raw.dismissedLessons.map((x) => String(x || '').trim().slice(0, 64)).filter(Boolean))).slice(0, 80)
      : [],
    courses,
  };
}

function loadSyllabusState() {
  return sanitizeSyllabusState(loadJson(syllabusPath(), null));
}

const WOLF_EVENT = {
  id: 'wolfcut-kargar-24h',
  startMs: Date.parse('2026-12-27T00:00:00+03:30'), // ۱۲ امشب (۶ دی ۱۴۰۵ ساعت ۰۰:۰۰)
  endMs: Date.parse('2026-12-28T00:00:00+03:30'),   // ۱۲ شب فردا (۷ دی ۱۴۰۵ ساعت ۰۰:۰۰)
  hairId: 10,
};

function defaultEventState() {
  return {
    eventId: WOLF_EVENT.id,
    seconds: 0,
    wonHairId: 0,
    wonEventId: '',
    unlockedHairs: [],
    unlockedOutfits: [],
    unlockedAccessories: [],
  };
}

function loadEventState() {
  const def = defaultEventState();
  const parsed = loadJson(eventPath(), null);
  if (!parsed || typeof parsed !== 'object') return def;
  const maxPossibleSec = Math.max(0, Math.min(86400, Math.floor((Date.now() - WOLF_EVENT.startMs) / 1000) + 120));
  const rawSec = Math.max(0, Math.floor(Number(parsed.seconds) || 0));
  const sec = parsed.eventId === WOLF_EVENT.id ? Math.min(rawSec, Math.max(0, maxPossibleSec)) : 0;
  return {
    eventId: WOLF_EVENT.id,
    seconds: sec,
    wonHairId: Math.max(0, Math.floor(Number(parsed.wonHairId) || 0)),
    wonEventId: String(parsed.wonEventId || '').slice(0, 48),
    unlockedHairs: Array.isArray(parsed.unlockedHairs) ? parsed.unlockedHairs.map(Number).filter((n) => Number.isFinite(n) && n >= 0) : [],
    unlockedOutfits: Array.isArray(parsed.unlockedOutfits) ? parsed.unlockedOutfits.map(Number).filter((n) => Number.isFinite(n) && n >= 0) : [],
    unlockedAccessories: Array.isArray(parsed.unlockedAccessories) ? parsed.unlockedAccessories.map(Number).filter((n) => Number.isFinite(n) && n >= 0) : [],
  };
}

function recordWolfEventSeconds(seconds) {
  const sec = Math.max(0, Math.min(6, Number(seconds) || 0));
  const now = Date.now();
  if (sec <= 0 || now < WOLF_EVENT.startMs || now >= WOLF_EVENT.endMs) return;
  const cur = loadEventState();
  const capSec = Math.min(86400, Math.floor((now - WOLF_EVENT.startMs) / 1000) + 60);
  cur.seconds = Math.min(capSec, (Number(cur.seconds) || 0) + sec);
  saveJson(eventPath(), cur);
}

// ===== 5-Day 3D Islands Event — Legendary 1/1 «چ.خ» Defense-Teacher Owl =====
const CHKH_EVENT = {
  id: 'chkh-owl-5d',
  startMs: Date.parse('2026-12-28T14:50:00+03:30'),
  endMs: Date.parse('2027-01-02T23:59:59+03:30'),
  petId: 5,
  dailyCapPts: 150,
  totalCapPts: 750,
  caps: { activePts: 60, progressPts: 30, completePts: 60, createPts: 20, taskPts: 10, studyPts: 50 },
};
const chkhEventPath = () => path.join(app.getPath('userData'), 'chkh-event.json');
let lastChkhHeartbeatMs = 0;
let lastChkhStudyLaunchMs = 0;

function defaultChkhEventState() {
  return {
    eventId: CHKH_EVENT.id,
    points: 0,
    activeSeconds: 0,
    daily: {},
    unitCooldowns: {},
    awardedCompleteIds: [],
    wonPetId: 0,
    wonEventId: '',
  };
}

function loadChkhEventState() {
  const def = defaultChkhEventState();
  const parsed = loadJson(chkhEventPath(), null);
  if (!parsed || typeof parsed !== 'object' || parsed.eventId !== CHKH_EVENT.id) return def;
  const daily = parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : {};
  let sumPts = 0;
  let sumSec = 0;
  const cleanDaily = {};
  for (const [dk, row] of Object.entries(daily)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dk) || !row || typeof row !== 'object') continue;
    const activeSec = Math.max(0, Math.min(86400, Math.floor(Number(row.activeSec) || 0)));
    const activePts = Math.min(CHKH_EVENT.caps.activePts, Math.floor(activeSec / 60));
    const progressPts = Math.max(0, Math.min(CHKH_EVENT.caps.progressPts, Math.floor(Number(row.progressPts) || 0)));
    const completePts = Math.max(0, Math.min(CHKH_EVENT.caps.completePts, Math.floor(Number(row.completePts) || 0)));
    const createPts = Math.max(0, Math.min(CHKH_EVENT.caps.createPts, Math.floor(Number(row.createPts) || 0)));
    const taskPts = Math.max(0, Math.min(CHKH_EVENT.caps.taskPts, Math.floor(Number(row.taskPts) || 0)));
    const studyPts = Math.max(0, Math.min(CHKH_EVENT.caps.studyPts, Math.floor(Number(row.studyPts) || 0)));
    const totalPts = Math.min(CHKH_EVENT.dailyCapPts, activePts + progressPts + completePts + createPts + taskPts + studyPts);
    cleanDaily[dk] = { activeSec, activePts, progressPts, completePts, createPts, taskPts, studyPts, totalPts };
    sumPts += totalPts;
    sumSec += activeSec;
  }
  const awarded = Array.isArray(parsed.awardedCompleteIds)
    ? Array.from(new Set(parsed.awardedCompleteIds.map((x) => String(x || '').slice(0, 48)).filter(Boolean))).slice(0, 400)
    : [];
  const cds = parsed.unitCooldowns && typeof parsed.unitCooldowns === 'object' ? parsed.unitCooldowns : {};
  const cleanCds = {};
  for (const [k, ts] of Object.entries(cds).slice(0, 400)) {
    const n = Number(ts) || 0;
    if (k && n > 0) cleanCds[String(k).slice(0, 48)] = n;
  }
  const nowMs = Date.now();
  const elapsedDays = nowMs < CHKH_EVENT.startMs ? 0 : Math.max(1, Math.floor((Math.min(nowMs, CHKH_EVENT.endMs) - CHKH_EVENT.startMs) / 86400000) + 1);
  const ptsCap = Math.min(CHKH_EVENT.totalCapPts, elapsedDays * CHKH_EVENT.dailyCapPts);
  return {
    eventId: CHKH_EVENT.id,
    points: Math.min(Math.max(ptsCap, 0), sumPts),
    activeSeconds: sumSec,
    daily: cleanDaily,
    unitCooldowns: cleanCds,
    awardedCompleteIds: awarded,
    wonPetId: Number(parsed.wonPetId) === CHKH_EVENT.petId ? CHKH_EVENT.petId : 0,
    wonEventId: String(parsed.wonEventId || '').slice(0, 48),
  };
}

function chkhSummary(st) {
  const s = st || loadChkhEventState();
  const dk = todayKey();
  const today = s.daily[dk] || { activeSec: 0, activePts: 0, progressPts: 0, completePts: 0, createPts: 0, taskPts: 0, studyPts: 0, totalPts: 0 };
  return {
    eventId: CHKH_EVENT.id,
    points: s.points,
    activeSeconds: s.activeSeconds,
    activeMinutes: Math.floor(s.activeSeconds / 60),
    todayPoints: today.totalPts,
    dailyCapPts: CHKH_EVENT.dailyCapPts,
    totalCapPts: CHKH_EVENT.totalCapPts,
    today,
    wonPetId: s.wonPetId,
    wonEventId: s.wonEventId,
  };
}

function applyChkhAction(payload = {}) {
  const now = Date.now();
  const st = loadChkhEventState();
  if (now < CHKH_EVENT.startMs || now >= CHKH_EVENT.endMs) return { ok: false, awarded: 0, summary: chkhSummary(st) };
  const dk = todayKey();
  if (!st.daily[dk]) st.daily[dk] = { activeSec: 0, activePts: 0, progressPts: 0, completePts: 0, createPts: 0, taskPts: 0, studyPts: 0, totalPts: 0 };
  const d = st.daily[dk];
  const type = String(payload?.type || '');
  const unitId = String(payload?.unitId || '').slice(0, 48);
  let awarded = 0;
  const beforeTotal = d.totalPts;

  if (type === 'heartbeat') {
    if (now - lastChkhHeartbeatMs >= 8000) {
      const addSec = Math.max(5, Math.min(20, Math.round(Number(payload?.seconds) || 10)));
      lastChkhHeartbeatMs = now;
      d.activeSec = Math.min(86400, d.activeSec + addSec);
      const nextActivePts = Math.min(CHKH_EVENT.caps.activePts, Math.floor(d.activeSec / 60));
      awarded = Math.max(0, nextActivePts - d.activePts);
      d.activePts = nextActivePts;
    }
  } else if (type === 'progress' && unitId) {
    const delta = Math.abs(Number(payload?.deltaPct) || 0);
    const lastTs = Number(st.unitCooldowns[unitId]) || 0;
    if (delta >= 10 && now - lastTs >= 5 * 60 * 1000 && d.progressPts < CHKH_EVENT.caps.progressPts) {
      const add = Math.min(3, CHKH_EVENT.caps.progressPts - d.progressPts);
      d.progressPts += add;
      st.unitCooldowns[unitId] = now;
      awarded = add;
    }
  } else if (type === 'complete' && unitId) {
    if (!st.awardedCompleteIds.includes(unitId) && d.completePts < CHKH_EVENT.caps.completePts) {
      const add = Math.min(15, CHKH_EVENT.caps.completePts - d.completePts);
      d.completePts += add;
      st.awardedCompleteIds.push(unitId);
      awarded = add;
    }
  } else if (type === 'create') {
    if (d.createPts < CHKH_EVENT.caps.createPts) {
      const add = Math.min(4, CHKH_EVENT.caps.createPts - d.createPts);
      d.createPts += add;
      awarded = add;
    }
  } else if (type === 'task') {
    if (d.taskPts < CHKH_EVENT.caps.taskPts) {
      const add = Math.min(2, CHKH_EVENT.caps.taskPts - d.taskPts);
      d.taskPts += add;
      awarded = add;
    }
  } else if (type === 'study_launch') {
    if (now - lastChkhStudyLaunchMs >= 10 * 60 * 1000 && d.studyPts < CHKH_EVENT.caps.studyPts) {
      const add = Math.min(10, CHKH_EVENT.caps.studyPts - d.studyPts);
      d.studyPts += add;
      lastChkhStudyLaunchMs = now;
      awarded = add;
    }
  }

  d.totalPts = Math.min(CHKH_EVENT.dailyCapPts, d.activePts + d.progressPts + d.completePts + d.createPts + d.taskPts + d.studyPts);
  const realAwarded = Math.max(0, d.totalPts - beforeTotal);
  st.daily[dk] = d;
  // Recompute exact totals
  st.points = 0; st.activeSeconds = 0;
  for (const row of Object.values(st.daily)) {
    st.points += Math.min(CHKH_EVENT.dailyCapPts, Number(row.totalPts) || 0);
    st.activeSeconds += Number(row.activeSec) || 0;
  }
  st.points = Math.min(CHKH_EVENT.totalCapPts, st.points);
  saveJson(chkhEventPath(), st);
  return { ok: true, awarded: realAwarded, summary: chkhSummary(st) };
}
const cachePath = () => path.join(app.getPath('userData'), 'social-cache.json');
const profilePhotoPath = () => path.join(app.getPath('userData'), 'profile-avatar.jpg');
const profilePhotoSmPath = () => path.join(app.getPath('userData'), 'profile-avatar-sm.jpg');

function loadProfilePhotoDataUrl() {
  try {
    const fp = profilePhotoPath();
    if (!fs.existsSync(fp)) return '';
    const buf = fs.readFileSync(fp);
    if (!buf || buf.length < 16 || buf.length > 512 * 1024) return '';
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch { return ''; }
}
function loadSharedPhotoDataUrl() {
  try {
    const fp = profilePhotoSmPath();
    if (!fs.existsSync(fp)) return '';
    const buf = fs.readFileSync(fp);
    const url = `data:image/jpeg;base64,${buf.toString('base64')}`;
    return url.length <= 6000 ? url : '';
  } catch { return ''; }
}

const DEFAULT_WHITELIST = [
  'acrobat', 'acrord32', 'sumatrapdf', 'foxitpdfreader', 'spotplayer',
  'onenote', 'obsidian', 'notion', 'code', 'notepad', 'winword', 'powerpnt',
  'excel', 'gemini', 'vlc', 'kmplayer64',
];

const ONBOARDING_VERSION = 3;

function defaultConfig() {
  return {
    onboardingDone: false,
    onboardingVersion: 0,
    lessons: ['ریاضی', 'فیزیک', 'شیمی', 'زیست', 'ادبیات', 'عربی', 'زبان انگلیسی', 'دینی'],
    hiddenLessons: [],
    lessonAliases: {},
    settings: {
      theme: 'christmas', // 'christmas' | 'obsidian' | 'sage' | 'cozy' | 'violet' | 'amber' | 'arctic' | ...
      seasonalThemeApplied: 'christmas-2026',
      uiLayout: 'bento', // 'bento' (default v9.0 studio) | 'classic' (previous compact vertical layout)
      autoTheme: false,
      themeRotateMinutes: 0,
      dayTheme: 'arctic',
      nightTheme: 'obsidian',
      zenMode: false,
      parkAvatarCode: '',
      parkAvatarDone: false,
      parkAvatarVersion: 0,
      parkSeat: -1,
      parkSeatChosen: false,
      parkWeatherAudio: false,
      parkFriendAliases: {}, // Local-only map: normalized Sheet display name -> local Studyfa handle (NEVER synced to Sheet!)
      wonPetId: 0, // Unlocked strictly for verified 7-day Abadi Pet Contest winner!
      wonPetSeason: '',
      lastSeenContestId: '',
      cosmosFaction: '',
      shareFocusReport: false, // Strictly OPT-IN (OFF by default)!
      examTitle: 'کنکور',
      examDate: '',
      glassOpacity: 0.92,
      ambientVisuals: true,
      cardTemplate: 'emerald', // 'obsidian' | 'emerald' | 'gold'
      podiumTemplate: 'gold', // 'gold' | 'enderman' | 'editorial' | 'esport'
      podiumRatio: '4x5', // '4x5' | '9x16'
      rivalName: '',
      competitiveAlerts: true,
      position: 'top-center', // top-center | top-right | top-left | bottom-right
      autoHide: false,
      connectionMode: 'embedded', // embedded | chrome
      focusGuardMode: 'strict', // strict | gentle | off
      whitelistApps: [...DEFAULT_WHITELIST],
      dailyGoalMinutes: 240,
      breakReminderMinutes: 50,
      autoListenFollowUp: true,
      soundChimes: true,
      voicePrompts: true,
      verificationAlert: true,
      keepStudyfaHiddenOnStart: true,
      launchAtLogin: false,
      ambientSound: 'none',
      ambientVolume: 0.35,
    },
    community: {
      enabled: true, // Default ON for Arshnous class mode (transparently disclosed in onboarding & Settings)
      classPolicyVersion: 1,
      counselorPolicyVersion: 1,
      counselorCheckDone: false,
      isAbadiStudent: false,
      displayName: '',
      deviceId: generateDeviceId(),
      endpointUrl: '',
      lastSentAt: 0,
    },
    studyfaWindowBounds: { width: 1140, height: 800 },
  };
}

function loadJson(p, fallback) {
  if (!fs.existsSync(p)) return fallback;
  try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch { return fallback; }
}
function saveJson(p, val) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(val, null, 2), 'utf8');
}

const JUNK_LESSONS = new Set([
  'مدیریت', 'افزودن', 'روشن کلاسیک', 'جنگل', 'تمرکز تیره', 'مطالعه شبانه', 'ساده', 'پوسته',
  'انتخاب موضوع', 'موضوع مطالعه', 'حالت ضبط', 'حالت تمرکز', 'تاریخچه', 'تاریخچه مطالعه',
  'تاریخچه امروز', 'در حال مطالعه', 'در مکث', 'مکث شده', 'متوقف', 'وضعیت مطالعه',
  'جلسه فعلی', 'جلسه مطالعه', 'مطالعه امروز', 'مطالعه فعال', 'گزارش امروز', 'گزارش مطالعه',
  'فعالیت امروز', 'برنامه امروز', 'آمار امروز', 'آمار مطالعه', 'مجموع مطالعه', 'سهم موضوع',
  'سهم موضوعات', 'اتاق مطالعه', 'بیرون از اتاق', 'دوستان آنلاین', 'تایمر', 'زمان سنج',
  'بدون موضوع', 'بدون عنوان', 'سایر', 'تو', 'شما', 'کاربر',
]);
const JUNK_LESSON_SUBS = [
  'دوستان', 'دنبال', 'تاریخچه', 'در حال مطالعه', 'در مکث', 'مجموع مطالعه', 'سهم موضوع',
  'بیرون از اتاق', 'اتاق مطالعه', 'گروه های', 'پارک تمرکز', 'وضعیت مطالعه', 'جلسه فعلی',
  'انتخاب موضوع', 'موضوع مطالعه', 'گزارش امروز', 'فعالیت امروز', 'مطالعه امروز',
];
function normLessonLabel(l) {
  return String(l || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه')
    .replace(/[\u200c\u200f\u200e\u064b-\u065f\u0670]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim().toLowerCase();
}
function isCleanLesson(l) {
  const s = String(l || '').trim();
  if (!s || s.length < 2 || s.length > 48) return false;
  const n = normLessonLabel(s);
  if (!n || n.length < 2 || JUNK_LESSONS.has(n)) return false;
  if (/^(تاریخچه|گزارش|وضعیت|لیست|مجموع|میانگین|نتایج|برنامه|تنظیمات|پروفایل|جزئیات|اعلان)\s/.test(n)) return false;
  return !JUNK_LESSON_SUBS.some((sub) => n.includes(sub));
}
function isKnownSocialPersonName(rawName) {
  const k = normLessonKey(rawName);
  if (!k || k.length < 2) return false;
  // Never reject a name that is literally one of the user's real Studyfa subjects!
  try {
    const srvKeys = Object.keys(socialCache.todayByLesson || {}).map(normLessonKey);
    if (srvKeys.includes(k)) return false;
    const cfg = loadConfig();
    if (Array.isArray(cfg.lessons) && cfg.lessons.some((l) => isCleanLesson(l) && normLessonKey(l) === k)) return false;
    if (cfg.community?.displayName && normLessonKey(cfg.community.displayName) === k) return true;
  } catch { /* ignore */ }
  if (socialCache.userName && normLessonKey(socialCache.userName) === k) return true;
  const names = [];
  for (const f of socialCache.friends || []) if (f?.name) names.push(f.name);
  for (const m of socialCache.park?.members || []) if (m?.name) names.push(m.name);
  for (const m of socialCache.group?.liveMembers || []) if (m?.name) names.push(m.name);
  for (const m of socialCache.group?.offlineMembers || []) if (m?.name) names.push(m.name);
  return names.some((nm) => normLessonKey(nm) === k);
}

function parseLessonsMinutes(rawText, todayMinutes = 0) {
  const toEn = (v) => String(v || '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const items = [];
  const parts = String(rawText || '').split(/[|،;\n]+/);
  for (const part of parts) {
    const clean = part.trim();
    if (!clean) continue;
    const m = clean.match(/^(.+?)\s*[:：]\s*(.+)$/);
    if (!m) continue;
    const name = m[1].trim();
    const durRaw = toEn(m[2]).replace('٫', '.').trim();
    if (!isCleanLesson(name)) continue;
    let mins = 0;
    const hMatch = durRaw.match(/(\d+(?:\.\d+)?)\s*(?:ساعت|س|h)/i);
    const mMatch = durRaw.match(/(\d+)\s*(?:دقیقه|د|m)/i);
    if (hMatch) mins += Math.round(parseFloat(hMatch[1]) * 60);
    if (mMatch) mins += parseInt(mMatch[1], 10);
    if (!hMatch && !mMatch) {
      const onlyNum = durRaw.match(/(\d+)/);
      if (onlyNum) mins = parseInt(onlyNum[1], 10);
    }
    if (mins > 0) items.push({ name, minutes: mins });
  }
  items.sort((a, b) => b.minutes - a.minutes);
  const trackedSum = items.reduce((s, x) => s + x.minutes, 0);
  const total = Math.max(0, Math.round(Number(todayMinutes) || 0));
  return { items, trackedSum, remainder: total - trackedSum >= 5 ? total - trackedSum : 0 };
}

function fmtMinCompactFa(m) {
  const n = Math.max(0, Math.round(Number(m) || 0));
  const h = Math.floor(n / 60);
  const r = n % 60;
  const fa = (x) => String(x).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  if (h > 0 && r > 0) return `${fa(h)} ساعت و ${fa(r)}د`;
  if (h > 0) return `${fa(h)} ساعت`;
  return `${fa(r)} دقیقه`;
}

function renderLessonsHtml(rawText, todayMinutes) {
  const { items, remainder } = parseLessonsMinutes(rawText, todayMinutes);
  if (!items.length && !remainder) return '<span class="lesson-empty">—</span>';
  const rows = items.map((it) => `
    <div class="ls-row">
      <span class="ls-name">${escHtml(it.name)}</span>
      <span class="ls-time">${escHtml(fmtMinCompactFa(it.minutes))}</span>
    </div>`).join('');
  const remRow = remainder > 0
    ? `<div class="ls-row ls-rem"><span class="ls-name">سایر (در حال همگام‌سازی)</span><span class="ls-time">${escHtml(fmtMinCompactFa(remainder))}</span></div>`
    : '';
  return `<div class="ls-list">${rows}${remRow}</div>`;
}

function loadConfig() {
  const def = defaultConfig();
  const parsed = loadJson(cfgPath(), null);
  if (!parsed) { saveJson(cfgPath(), def); return def; }
  const cleanedLessons = Array.isArray(parsed.lessons)
    ? parsed.lessons.filter(isCleanLesson)
    : def.lessons;
  const upgradedClassPolicy = Number(parsed.community?.classPolicyVersion || 0) < 1;
  const alreadyCheckedCounselor = parsed.community?.counselorCheckDone === true;
  const needsXmasDefault = String(parsed.settings?.seasonalThemeApplied || '') !== 'christmas-2026';
  const mergedSettings = {
    ...def.settings,
    ...(parsed.settings || {}),
    ...(needsXmasDefault ? {
      theme: 'christmas',
      autoTheme: false,
      themeRotateMinutes: 0,
      seasonalThemeApplied: 'christmas-2026',
    } : {}),
    uiLayout: parsed.settings?.uiLayout === 'classic' ? 'classic' : 'bento',
    parkFriendAliases: (parsed.settings?.parkFriendAliases && typeof parsed.settings.parkFriendAliases === 'object' && !Array.isArray(parsed.settings.parkFriendAliases))
      ? parsed.settings.parkFriendAliases
      : {},
    wonPetId: Math.max(0, Math.min(4, Number(parsed.settings?.wonPetId) || 0)),
    wonPetSeason: String(parsed.settings?.wonPetSeason || ''),
    lastSeenContestId: String(parsed.settings?.lastSeenContestId || ''),
    whitelistApps: Array.isArray(parsed.settings?.whitelistApps) ? parsed.settings.whitelistApps : def.settings.whitelistApps,
  };
  const out = {
    ...def,
    ...parsed,
    lessons: cleanedLessons.length > 0 ? cleanedLessons : def.lessons,
    settings: mergedSettings,
    community: {
      ...def.community,
      ...(parsed.community || {}),
      enabled: upgradedClassPolicy ? true : Boolean(parsed.community?.enabled),
      classPolicyVersion: 1,
      counselorPolicyVersion: 1,
      // Strictly ask ONCE on very first run; NEVER re-ask or wipe an already-answered counselor choice!
      counselorCheckDone: alreadyCheckedCounselor,
      isAbadiStudent: alreadyCheckedCounselor ? Boolean(parsed.community?.isAbadiStudent) : false,
      lastSentAt: Number(parsed.community?.lastSentAt || 0),
      deviceId: parsed.community?.deviceId || def.community.deviceId,
    },
    studyfaWindowBounds: { ...def.studyfaWindowBounds, ...(parsed.studyfaWindowBounds || {}) },
  };
  if (needsXmasDefault) {
    try { saveJson(cfgPath(), out); } catch {}
  }
  return out;
}

function todayKey(offsetDays = 0) {
  const t = getTehranNow(Date.now(), offsetDays);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

function capLessonsMap(mapObj, maxTotalSec) {
  const cap = Math.max(0, Math.round(Number(maxTotalSec) || 0));
  if (cap === 0) return {};
  const clean = {};
  for (const [k, v] of Object.entries(mapObj || {})) {
    const sec = Math.max(0, Math.round(Number(v) || 0));
    if (isCleanLesson(k) && sec > 0) clean[k] = Math.min(sec, cap);
  }
  const sum = Object.values(clean).reduce((s, v) => s + v, 0);
  if (sum > cap + 60) {
    const ratio = cap / sum;
    for (const k of Object.keys(clean)) {
      clean[k] = Math.floor(clean[k] * ratio);
    }
  }
  return clean;
}

function tehranMidnightMsForKey(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) return NaN;
  return Date.parse(`${dateKey}T00:00:00+03:30`);
}

function buildMidnightCarryFromSnap(tk, prevSnap) {
  if (!prevSnap || !prevSnap.key || prevSnap.key >= tk) return null;
  const carrySec = Math.max(0, Math.floor(Number(prevSnap.timerSec) || 0));
  if (carrySec <= 0) return null;
  let maxCarrySec = carrySec;
  if (prevSnap.running && Number(prevSnap.atMs) > 0) {
    const midMs = tehranMidnightMsForKey(tk);
    if (!Number.isNaN(midMs) && midMs > Number(prevSnap.atMs)) {
      const gapSec = Math.max(0, Math.floor((midMs - Number(prevSnap.atMs)) / 1000));
      maxCarrySec = carrySec + Math.min(gapSec, 7 * 86400);
    }
  }
  return {
    forKey: tk,
    fromKey: prevSnap.key,
    lessonNorm: String(prevSnap.lessonNorm || ''),
    carrySec,
    maxCarrySec,
  };
}

function ensureTehranCacheFresh(tk) {
  let dirty = false;
  if (socialCache.lastLiveTimerSnap && socialCache.lastLiveTimerSnap.key && socialCache.lastLiveTimerSnap.key < tk) {
    const nextCarry = buildMidnightCarryFromSnap(tk, socialCache.lastLiveTimerSnap);
    if (nextCarry) {
      socialCache.midnightCarry = nextCarry;
      dirty = true;
    }
    socialCache.lastLiveTimerSnap = null;
    dirty = true;
  }
  if (socialCache.midnightCarry && socialCache.midnightCarry.forKey !== tk) {
    socialCache.midnightCarry = null;
    dirty = true;
  }
  if (socialCache.todayDateKey && socialCache.todayDateKey !== tk) {
    socialCache.todayDateKey = tk;
    socialCache.todaySeconds = 0;
    socialCache.todayText = '';
    socialCache.todayByLesson = {};
    socialCache.statsTodaySyncedAt = 0;
    pendingFinishedSession = null;
    activeSessionTrack = null;
    dirty = true;
  }
  if (dirty) saveJson(cachePath(), socialCache);
}

function getMidnightCarrySeconds(key, liveNorm, rawLiveSec) {
  const c = socialCache.midnightCarry;
  if (!c || c.forKey !== key) return 0;
  const lessonMismatch = Boolean(c.lessonNorm && liveNorm && c.lessonNorm !== liveNorm);
  if (lessonMismatch || rawLiveSec + 30 < Number(c.carrySec || 0)) {
    socialCache.midnightCarry = null;
    saveJson(cachePath(), socialCache);
    return 0;
  }
  const maxC = Math.max(Number(c.carrySec || 0), Number(c.maxCarrySec || 0));
  if (maxC > Number(c.carrySec || 0) && rawLiveSec >= maxC - 120) {
    return Math.min(rawLiveSec, maxC);
  }
  return Math.min(rawLiveSec, Number(c.carrySec || 0));
}

function syncLiveTimerPersist(tk, stateNow, nowMs = Date.now()) {
  const active = Boolean(stateNow?.timerRunning || stateNow?.timerPaused);
  if (!active) {
    if (socialCache.lastLiveTimerSnap || socialCache.midnightCarry) {
      socialCache.lastLiveTimerSnap = null;
      socialCache.midnightCarry = null;
      saveJson(cachePath(), socialCache);
    }
    return;
  }
  const rawSec = parseTimerClockSeconds(stateNow.timerText);
  if (rawSec <= 0) return;
  const lessonNorm = normLessonKey(isCleanLesson(stateNow.activeLesson) ? stateNow.activeLesson : '');
  const running = Boolean(stateNow.timerRunning);
  const prev = socialCache.lastLiveTimerSnap;
  if (prev && prev.key && prev.key < tk) {
    const nextCarry = buildMidnightCarryFromSnap(tk, prev);
    if (nextCarry) socialCache.midnightCarry = nextCarry;
  }
  const c = socialCache.midnightCarry;
  if (c && c.forKey === tk && ((c.lessonNorm && lessonNorm && c.lessonNorm !== lessonNorm) || rawSec + 30 < Number(c.carrySec || 0))) {
    socialCache.midnightCarry = null;
  }
  const structuralChange = !prev || prev.key !== tk || prev.lessonNorm !== lessonNorm || prev.running !== running || rawSec + 30 < Number(prev.timerSec || 0);
  socialCache.lastLiveTimerSnap = { key: tk, lessonNorm, timerSec: rawSec, atMs: nowMs, running };
  if (structuralChange || nowMs - lastTimerSnapSaveAt >= 15000) {
    lastTimerSnapSaveAt = nowMs;
    saveJson(cachePath(), socialCache);
  }
}

function lookupServerLessonSec(byLessonObj, lessonName) {
  const target = normLessonKey(lessonName);
  if (!target || !byLessonObj || typeof byLessonObj !== 'object') return 0;
  let total = 0;
  for (const [k, v] of Object.entries(byLessonObj)) {
    if (isCleanLesson(k) && normLessonKey(k) === target) {
      total += Math.max(0, Number(v) || 0);
    }
  }
  return total;
}

function computeUncountedLiveSession(key, serverTodaySec, maxSecToday, hasFreshServerStats) {
  const rawLiveSec = (liveState.timerRunning || liveState.timerPaused)
    ? parseTimerClockSeconds(liveState.timerText)
    : 0;
  const liveActiveLesson = isCleanLesson(liveState.activeLesson) ? String(liveState.activeLesson).trim() : '';
  const liveNorm = normLessonKey(liveActiveLesson);

  if (rawLiveSec <= 0) {
    activeSessionTrack = null;
    return { uncountedSec: 0, liveActiveLesson, rawLiveSec: 0 };
  }

  // Subtract yesterday's pre-midnight portion BEFORE clamping to maxSecToday so overnight timers NEVER count 2 days on League/Counselor panel!
  const carrySec = getMidnightCarrySeconds(key, liveNorm, rawLiveSec);
  const liveActiveSec = Math.min(maxSecToday, Math.max(0, rawLiveSec - carrySec));
  if (liveActiveSec <= 0) {
    activeSessionTrack = null;
    return { uncountedSec: 0, liveActiveLesson, rawLiveSec };
  }

  const serverLessonSec = hasFreshServerStats ? lookupServerLessonSec(socialCache.todayByLesson, liveActiveLesson) : 0;
  const isNewSession =
    !activeSessionTrack ||
    activeSessionTrack.key !== key ||
    (liveNorm && activeSessionTrack.lessonNorm && liveNorm !== activeSessionTrack.lessonNorm) ||
    liveActiveSec + 30 < activeSessionTrack.lastSec;

  if (isNewSession) {
    activeSessionTrack = {
      key,
      lessonNorm: liveNorm,
      baseServerSec: serverTodaySec,
      baseLessonSec: serverLessonSec,
      hadFreshStats: hasFreshServerStats,
      hadServerSec: serverTodaySec > 0,
      lastSec: liveActiveSec,
      coldStarted: liveActiveSec >= 120,
    };
  } else {
    if (!activeSessionTrack.lessonNorm && liveNorm) activeSessionTrack.lessonNorm = liveNorm;
    if (!activeSessionTrack.hadFreshStats && hasFreshServerStats) {
      activeSessionTrack.hadFreshStats = true;
      activeSessionTrack.hadServerSec = serverTodaySec > 0;
      activeSessionTrack.baseServerSec = serverTodaySec;
      activeSessionTrack.baseLessonSec = serverLessonSec;
    } else if (!activeSessionTrack.hadServerSec && serverTodaySec > 0) {
      activeSessionTrack.hadServerSec = true;
      activeSessionTrack.baseServerSec = serverTodaySec;
    }
    activeSessionTrack.lastSec = Math.max(activeSessionTrack.lastSec, liveActiveSec);
  }

  const baseSrv = Math.max(0, Number(activeSessionTrack.baseServerSec) || 0);
  const baseLsn = Math.max(0, Number(activeSessionTrack.baseLessonSec) || 0);
  const serverDelta = Math.max(0, serverTodaySec - baseSrv);
  const lessonDelta = hasFreshServerStats ? Math.max(0, serverLessonSec - baseLsn) : 0;
  const absorbThreshold = Math.max(30, liveActiveSec - 90);
  const hasLessonRows = hasFreshServerStats && Object.keys(socialCache.todayByLesson || {}).length > 0;

  // If Studyfa already absorbed this live session, NEVER add it a second time!
  if (hasLessonRows && liveNorm) {
    if (lessonDelta >= absorbThreshold && serverTodaySec >= Math.max(0, liveActiveSec - 90)) {
      return { uncountedSec: 0, liveActiveLesson, rawLiveSec: liveActiveSec };
    }
  } else if (serverDelta >= absorbThreshold && serverTodaySec >= Math.max(0, liveActiveSec - 90)) {
    return { uncountedSec: 0, liveActiveLesson, rawLiveSec: liveActiveSec };
  }

  // Cold-start protection: app opened mid-session/paused after Studyfa already recorded this exact lesson block.
  if (activeSessionTrack.coldStarted && hasFreshServerStats && liveNorm && serverLessonSec > 0) {
    const exactMatch = Math.abs(serverLessonSec - liveActiveSec) <= 90;
    const exceedsDay = serverTodaySec + liveActiveSec > maxSecToday;
    if (exceedsDay && serverLessonSec >= Math.max(60, liveActiveSec - 120)) {
      return { uncountedSec: 0, liveActiveLesson, rawLiveSec: liveActiveSec };
    }
    if (exactMatch && !liveState.timerRunning && liveState.timerPaused) {
      return { uncountedSec: 0, liveActiveLesson, rawLiveSec: liveActiveSec };
    }
  }

  const cappedUncounted = Math.min(liveActiveSec, Math.max(0, maxSecToday - serverTodaySec));
  return { uncountedSec: cappedUncounted, liveActiveLesson, rawLiveSec: liveActiveSec };
}

function computeMergedToday(st) {
  const key = todayKey();
  ensureTehranCacheFresh(key);
  const maxSec = maxPossibleSecToday();
  const today = st.daily[key] || { totalSeconds: 0, byLesson: {}, sessions: 0 };
  const hasFreshServerStats = socialCache.todayDateKey === key && Number(socialCache.statsTodaySyncedAt || 0) > 0;
  const serverIsToday = socialCache.todayDateKey === key;
  const rawServerLessonsSum = serverIsToday
    ? Object.entries(socialCache.todayByLesson || {})
      .filter(([k, v]) => isCleanLesson(k) && Number(v) > 0)
      .reduce((s, [, v]) => s + Number(v), 0)
    : 0;
  const rawSrvToday = serverIsToday
    ? (Number(socialCache.todaySeconds || 0) > 0 ? Number(socialCache.todaySeconds || 0) : rawServerLessonsSum)
    : 0;
  const serverTodaySec = Math.min(maxSec, Math.max(0, rawSrvToday));

  const { uncountedSec: liveActiveSec, liveActiveLesson } = computeUncountedLiveSession(
    key,
    serverTodaySec,
    maxSec,
    hasFreshServerStats
  );

  // Brief bridge right after clicking "پایان" until Studyfa /app or /statistics absorbs the session
  let pendingSec = 0;
  let pendingLesson = '';
  if (pendingFinishedSession) {
    const age = Date.now() - pendingFinishedSession.finishedAt;
    const statsRefreshed = Number(socialCache.statsTodaySyncedAt || 0) > pendingFinishedSession.finishedAt;
    const pendRaw = Math.max(0, Number(pendingFinishedSession.seconds || 0));
    const pendLessonName = isCleanLesson(pendingFinishedSession.lesson) ? String(pendingFinishedSession.lesson).trim() : '';
    const baseSrv = Math.max(0, Number(pendingFinishedSession.baseServerSec) || 0);
    const baseLsn = Math.max(0, Number(pendingFinishedSession.baseLessonSec) || 0);
    const srvLessonNow = hasFreshServerStats ? lookupServerLessonSec(socialCache.todayByLesson, pendLessonName) : 0;
    const absorbThresh = Math.max(30, pendRaw - 90);
    const absorbedByApp = serverTodaySec - baseSrv >= absorbThresh;
    const absorbedByLesson = hasFreshServerStats && pendLessonName && (srvLessonNow - baseLsn >= absorbThresh);
    if (age < 25000 && !statsRefreshed && !absorbedByApp && !absorbedByLesson && pendRaw > 0) {
      pendingSec = Math.min(pendRaw, Math.max(0, maxSec - serverTodaySec));
      pendingLesson = pendLessonName;
    } else {
      pendingFinishedSession = null;
    }
  }

  let mergedByLesson = {};
  let effectiveToday = 0;

  const wolfEventSec = (key === '2026-12-27')
    ? Math.max(0, Math.floor(Number(loadEventState().seconds) || 0))
    : 0;
  const verifiedInAppSec = Math.min(maxSec, Math.max(0, Math.round(Number(today.inAppActiveSeconds) || 0), wolfEventSec));

  if (hasFreshServerStats) {
    // Authoritative Studyfa /statistics ("امروز") + uncounted live session, NEVER below verified in-app active time!
    // Uses Math.max (never +), so zero double-counting while protecting against partial/502 Studyfa drops!
    for (const [k, v] of Object.entries(socialCache.todayByLesson || {})) {
      if (isCleanLesson(k) && Number(v) > 0) mergedByLesson[k] = Number(v);
    }
    const addSec = liveActiveSec > 0 ? liveActiveSec : pendingSec;
    const addLesson = liveActiveSec > 0 ? liveActiveLesson : pendingLesson;
    if (addSec > 0 && addLesson) {
      mergedByLesson[addLesson] = (mergedByLesson[addLesson] || 0) + addSec;
    }
    effectiveToday = Math.min(maxSec, Math.max(serverTodaySec + addSec, verifiedInAppSec));
    mergedByLesson = capLessonsMap(mergedByLesson, effectiveToday);
  } else {
    // Fallback before first /statistics sync today (e.g. offline / 502 / Chrome mode)
    for (const [k, v] of Object.entries(today.byLesson || {})) {
      if (isCleanLesson(k) && Number(v) > 0) mergedByLesson[k] = Number(v);
    }
    if (serverIsToday && socialCache.todayByLesson && typeof socialCache.todayByLesson === 'object') {
      for (const [k, v] of Object.entries(socialCache.todayByLesson)) {
        if (isCleanLesson(k) && Number(v) > 0) mergedByLesson[k] = Math.max(mergedByLesson[k] || 0, Number(v));
      }
    }
    const addSec = liveActiveSec > 0 ? liveActiveSec : pendingSec;
    const addLesson = liveActiveSec > 0 ? liveActiveLesson : pendingLesson;
    if (addSec > 0 && addLesson) {
      mergedByLesson[addLesson] = Math.max(mergedByLesson[addLesson] || 0, addSec);
    }
    const localSafe = Math.min(maxSec, Math.max(0, Number(today.totalSeconds) || 0));
    effectiveToday = Math.min(maxSec, Math.max(localSafe, serverTodaySec + addSec, verifiedInAppSec));
    mergedByLesson = capLessonsMap(mergedByLesson, effectiveToday);
  }

  return { key, today, maxSec, hasFreshServerStats, serverTodaySec, effectiveToday, mergedByLesson };
}

function loadStats() {
  const s = loadJson(statsPath(), { daily: {} });
  return s && typeof s.daily === 'object' ? s : { daily: {} };
}

function recordStudySeconds(seconds, lessonName = '', isNewSession = false, isActiveTick = false) {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  if (sec <= 0 && !isNewSession) return;
  const st = loadStats();
  const key = todayKey();
  if (!st.daily[key]) st.daily[key] = { totalSeconds: 0, inAppActiveSeconds: 0, byLesson: {}, sessions: 0, distractions: 0, pauses: 0, longestBlockSec: 0 };
  st.daily[key].totalSeconds += sec;
  if (isActiveTick && sec > 0) {
    const cap = maxPossibleSecToday();
    st.daily[key].inAppActiveSeconds = Math.min(cap, Math.round((Number(st.daily[key].inAppActiveSeconds) || 0) + Math.min(6, sec)));
  }
  const lesson = String(lessonName || 'مطالعه آزاد').trim() || 'مطالعه آزاد';
  st.daily[key].byLesson[lesson] = (st.daily[key].byLesson[lesson] || 0) + sec;
  if (isNewSession) st.daily[key].sessions += 1;
  if (continuousStudySec > (st.daily[key].longestBlockSec || 0)) {
    st.daily[key].longestBlockSec = Math.round(continuousStudySec);
  }
  saveJson(statsPath(), st);
}

let currentFgCategory = 'studyfa';
let lastFgSampleAt = 0;
function classifyStudyCategory(lowerProc) {
  const p = String(lowerProc || '').toLowerCase();
  if (!p || p === 'studyfa island' || p === 'electron' || p === 'explorer' || p === 'searchhost' || p === 'shellexperiencehost' || p === 'startmenuexperiencehost' || p === 'dwm' || p === 'lockapp' || p === 'applicationframehost' || p === 'textinputhost') return 'studyfa';
  if (/spotplayer|vlc|kmplayer|potplayer|mpv/.test(p)) return 'video';
  if (/acrobat|acrord32|sumatrapdf|foxitpdfreader|pdf/.test(p)) return 'pdf';
  if (/onenote|obsidian|notion|code|notepad|winword|powerpnt|excel|gemini/.test(p)) return 'notes';
  return 'other';
}
function recordFocusCategorySeconds(seconds, cat) {
  const sec = Math.max(0, Math.min(10, Math.round(Number(seconds) || 0)));
  if (sec <= 0 || !['studyfa', 'video', 'pdf', 'notes', 'other'].includes(cat)) return;
  const st = loadStats();
  const key = todayKey();
  if (!st.daily[key]) st.daily[key] = { totalSeconds: 0, byLesson: {}, sessions: 0, distractions: 0, pauses: 0, longestBlockSec: 0 };
  if (!st.daily[key].focusCats || typeof st.daily[key].focusCats !== 'object') {
    st.daily[key].focusCats = { studyfa: 0, video: 0, pdf: 0, notes: 0, other: 0 };
  }
  st.daily[key].focusCats[cat] = (st.daily[key].focusCats[cat] || 0) + sec;
  saveJson(statsPath(), st);
}

function recordFocusEvent(kind) {
  const st = loadStats();
  const key = todayKey();
  if (!st.daily[key]) st.daily[key] = { totalSeconds: 0, byLesson: {}, sessions: 0, distractions: 0, pauses: 0, longestBlockSec: 0 };
  if (kind === 'distraction') st.daily[key].distractions = (st.daily[key].distractions || 0) + 1;
  else if (kind === 'pause') st.daily[key].pauses = (st.daily[key].pauses || 0) + 1;
  saveJson(statsPath(), st);
}

function computeFocusScore(todayRec, effectiveSec) {
  if (effectiveSec < 60) return null;
  const distractions = Number(todayRec?.distractions || 0);
  const pauses = Number(todayRec?.pauses || 0);
  const longest = Number(todayRec?.longestBlockSec || 0);
  const penaltyD = Math.min(40, distractions * 4);
  const penaltyP = Math.min(20, Math.max(0, pauses - 3) * 2);
  const bonus = Math.min(10, Math.floor(longest / 2700) * 5);
  return Math.max(10, Math.min(100, 100 - penaltyD - penaltyP + bonus));
}

function computeMonthlyTier(monthSeconds) {
  const hrs = Math.max(0, Number(monthSeconds || 0) / 3600);
  const tiers = [
    { id: 'bronze', name: 'برنزی', min: 0, color: '#d97706' },
    { id: 'silver', name: 'نقره‌ای', min: 15, color: '#cbd5e1' },
    { id: 'gold', name: 'طلایی', min: 35, color: '#fbbf24' },
    { id: 'platinum', name: 'پلاتین', min: 65, color: '#38bdf8' },
    { id: 'diamond', name: 'الماس', min: 100, color: '#a78bfa' },
    { id: 'legend', name: 'قهرمان کلاس', min: 150, color: '#34d399' },
  ];
  let idx = 0;
  for (let i = 0; i < tiers.length; i++) if (hrs >= tiers[i].min) idx = i;
  const cur = tiers[idx];
  const next = tiers[idx + 1] || null;
  const pct = next ? Math.min(99, Math.max(4, Math.round(((hrs - cur.min) / (next.min - cur.min)) * 100))) : 100;
  const hoursToNext = next ? Math.max(1, Math.ceil(next.min - hrs)) : 0;
  return { id: cur.id, name: cur.name, color: cur.color, nextName: next ? next.name : '', hoursToNext, pct, monthHours: Math.round(hrs * 10) / 10 };
}

function computeSubjectKings(rows) {
  const leaders = new Map();
  for (const r of rows || []) {
    const nm = String(r.displayName || '').trim() || 'کاربر';
    const { items } = parseLessonsMinutes(r.lessonsText, r.todayMinutes);
    for (const it of items) {
      const prev = leaders.get(it.name);
      if (!prev || it.minutes > prev.minutes) {
        leaders.set(it.name, { lesson: it.name, name: nm, minutes: it.minutes });
      }
    }
  }
  return Array.from(leaders.values()).sort((a, b) => b.minutes - a.minutes).slice(0, 8);
}

function buildBadges(summary) {
  const totalHrs = summary.totalSeconds / 3600;
  const streak = Math.max(summary.streak, socialCache.streakDays || 0);
  const rank = socialCache.league?.myRank || 0;
  return [
    { id: 'first-hour', title: 'شروع قدرتمند', desc: '۱ ساعت مطالعه امروز', icon: '⚡', unlocked: totalHrs >= 1 },
    { id: 'four-hours', title: 'قهرمان روز', desc: '۴ ساعت مطالعه در یک روز', icon: '🔥', unlocked: totalHrs >= 4 },
    { id: 'streak-7', title: 'استمرار ۷ روزه', desc: '۷ روز مطالعه پیاپی', icon: '🌿', unlocked: streak >= 7 },
    { id: 'streak-20', title: 'آهنین ۲۰ روزه', desc: '۲۰ روز مطالعه پیاپی', icon: '💎', unlocked: streak >= 20 },
    { id: 'rank-top3', title: 'روی سکو', desc: 'رتبه ۱ تا ۳ در لیگ', icon: '🏆', unlocked: rank >= 1 && rank <= 3 },
    { id: 'rank-1', title: 'صدرنشین لیگ', desc: 'نفر اول لیگ هفتگی', icon: '👑', unlocked: rank === 1 },
  ];
}

function getStatsSummary() {
  const st = loadStats();
  const { key, today, maxSec, hasFreshServerStats, effectiveToday, mergedByLesson } = computeMergedToday(st);

  // Self-heal previously double-counted or physically impossible stats.json totals
  if (hasFreshServerStats && Number(today.totalSeconds || 0) > effectiveToday + 120) {
    if (!st.daily[key]) st.daily[key] = { totalSeconds: 0, byLesson: {}, sessions: 0, distractions: 0, pauses: 0, longestBlockSec: 0 };
    st.daily[key].totalSeconds = effectiveToday;
    saveJson(statsPath(), st);
  } else if (Number(today.totalSeconds || 0) > maxSec) {
    if (!st.daily[key]) st.daily[key] = { totalSeconds: 0, byLesson: {}, sessions: 0, distractions: 0, pauses: 0, longestBlockSec: 0 };
    st.daily[key].totalSeconds = maxSec;
    saveJson(statsPath(), st);
  }

  // Last 7 days & last 30 days summary for charts
  const weekly = [];
  let monthTotalSeconds = 0;
  for (let i = 6; i >= 0; i--) {
    const k = todayKey(-i);
    const val = i === 0 ? effectiveToday : (st.daily[k]?.totalSeconds || 0);
    weekly.push({ key: k, seconds: val });
  }
  for (let i = 0; i < 30; i++) {
    const k = todayKey(-i);
    monthTotalSeconds += i === 0 ? effectiveToday : (st.daily[k]?.totalSeconds || 0);
  }

  // Local streak fallback
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const k = todayKey(-i);
    const sec = i === 0 ? effectiveToday : (st.daily[k]?.totalSeconds || 0);
    if (sec >= 60) streak++;
    else if (i > 0) break;
  }

  const chkhSum = chkhSummary();
  const tasksList = loadJson(tasksPath(), []);
  const doneTasksToday = Array.isArray(tasksList)
    ? tasksList.filter((t) => t && t.done).length
    : 0;
  const cosmosTaskBonus = Math.min(10, doneTasksToday * 5);
  const cosmosSyllabusBonus = (Number(chkhSum.todayPoints) || 0) > 0 ? 15 : 0;
  const cosmosCheerBonus = (socialCache.cosmosCheerDay === key ? Math.min(5, Number(socialCache.cosmosCheerPts) || 0) : 0);
  const cosmosBonusToday = Math.min(30, cosmosTaskBonus + cosmosSyllabusBonus + cosmosCheerBonus);

  const out = {
    todayKey: key,
    totalSeconds: effectiveToday,
    localTodaySeconds: today.totalSeconds,
    wolfEventSeconds: Math.floor(Number(loadEventState().seconds) || 0),
    chkhEventPoints: chkhSum.points,
    chkhEventSeconds: chkhSum.activeSeconds,
    cosmosBonusToday,
    byLesson: mergedByLesson,
    sessions: today.sessions,
    distractions: today.distractions || 0,
    pauses: today.pauses || 0,
    longestBlockSec: today.longestBlockSec || 0,
    focusCats: today.focusCats && typeof today.focusCats === 'object' ? today.focusCats : { studyfa: 0, video: 0, pdf: 0, notes: 0, other: 0 },
    focusScore: computeFocusScore(today, effectiveToday),
    tier: computeMonthlyTier(monthTotalSeconds),
    streak: Math.max(streak, socialCache.streakDays || 0),
    recordSeconds: socialCache.recordSeconds || 0,
    recordText: socialCache.recordText || '',
    weekly,
    monthTotalSeconds,
    continuousStudySec,
  };
  out.badges = buildBadges(out);
  return out;
}

function loadTasks() {
  const list = loadJson(tasksPath(), []);
  return Array.isArray(list) ? list : [];
}

function defaultQuizState() {
  return {
    cards: {}, // id -> { box: 1..5, dueAt: ms, seen, right, wrong }
    xp: 0,
    streak: 0,
    bestStreak: 0,
    totalAnswered: 0,
    totalRight: 0,
    dailyDate: '',
    dailyAnswered: 0,
    dailyBonusDrops: 0,
    seedGrowth: 0,
    starterDropClaimed: false,
    wateredDateKey: '',
    wateredStudyDropsUsed: 0,
    wateredBonusDropsUsed: 0,
  };
}

function loadQuizState() {
  const def = defaultQuizState();
  const parsed = loadJson(quizPath(), null);
  if (!parsed || typeof parsed !== 'object') return def;
  const cleanCards = {};
  if (parsed.cards && typeof parsed.cards === 'object' && !Array.isArray(parsed.cards)) {
    for (const [k, v] of Object.entries(parsed.cards)) {
      if (!v || typeof v !== 'object' || k.length > 32) continue;
      cleanCards[k] = {
        box: Math.max(1, Math.min(5, Math.floor(Number(v.box) || 1))),
        dueAt: Math.max(0, Number(v.dueAt) || 0),
        seen: Math.max(0, Math.floor(Number(v.seen) || 0)),
        right: Math.max(0, Math.floor(Number(v.right) || 0)),
        wrong: Math.max(0, Math.floor(Number(v.wrong) || 0)),
      };
    }
  }
  return {
    cards: cleanCards,
    xp: Math.max(0, Math.floor(Number(parsed.xp) || 0)),
    streak: Math.max(0, Math.floor(Number(parsed.streak) || 0)),
    bestStreak: Math.max(0, Math.floor(Number(parsed.bestStreak) || 0)),
    totalAnswered: Math.max(0, Math.floor(Number(parsed.totalAnswered) || 0)),
    totalRight: Math.max(0, Math.floor(Number(parsed.totalRight) || 0)),
    dailyDate: String(parsed.dailyDate || '').slice(0, 12),
    dailyAnswered: Math.max(0, Math.floor(Number(parsed.dailyAnswered) || 0)),
    dailyBonusDrops: Math.max(0, Math.min(3, Math.floor(Number(parsed.dailyBonusDrops) || 0))),
    seedGrowth: Math.max(0, Math.min(999, Math.floor(Number(parsed.seedGrowth) || 0))),
    starterDropClaimed: Boolean(parsed.starterDropClaimed),
    wateredDateKey: String(parsed.wateredDateKey || '').slice(0, 12),
    wateredStudyDropsUsed: Math.max(0, Math.floor(Number(parsed.wateredStudyDropsUsed) || 0)),
    wateredBonusDropsUsed: Math.max(0, Math.floor(Number(parsed.wateredBonusDropsUsed) || 0)),
  };
}

const VALID_CAL_TYPES = new Set(['exam', 'mock', 'study', 'deadline', 'note']);

function defaultCalendarState() {
  return {
    events: [],
    showOccasions: true,
    showReminders: true,
    dismissedReminderDate: '',
  };
}

function sanitizeCalendarEvents(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const date = String(raw.date || '').trim().slice(0, 10);
    const title = String(raw.title || '').trim().slice(0, 90);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) continue;
    const type = VALID_CAL_TYPES.has(raw.type) ? raw.type : 'note';
    const time = /^\d{2}:\d{2}$/.test(String(raw.time || '').trim()) ? String(raw.time).trim() : '';
    const id = String(raw.id || `${date}-${out.length}-${Date.now()}`).replace(/[^\w-]/g, '').slice(0, 48);
    out.push({
      id: id || `ev-${Date.now()}-${out.length}`,
      date,
      title,
      type,
      lesson: String(raw.lesson || '').trim().slice(0, 40),
      time,
      note: String(raw.note || '').trim().slice(0, 180),
      done: Boolean(raw.done),
      goalMin: Math.max(0, Math.min(720, Math.floor(Number(raw.goalMin) || 0))),
    });
    if (out.length >= 500) break;
  }
  return out;
}

function loadCalendarState() {
  const def = defaultCalendarState();
  const parsed = loadJson(calendarPath(), null);
  if (!parsed || typeof parsed !== 'object') return def;
  return {
    events: sanitizeCalendarEvents(parsed.events),
    showOccasions: parsed.showOccasions !== false,
    showReminders: parsed.showReminders !== false,
    dismissedReminderDate: String(parsed.dismissedReminderDate || '').slice(0, 12),
  };
}

function getStudyHistoryMap() {
  const st = loadStats();
  const key = todayKey();
  const todaySum = getStatsSummary();
  const out = {};
  const keys = Object.keys(st.daily || {}).sort().slice(-400);
  for (const k of keys) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
    const rec = st.daily[k];
    if (!rec || typeof rec !== 'object') continue;
    out[k] = {
      seconds: Math.max(0, Math.floor(Number(rec.totalSeconds) || 0)),
      byLesson: rec.byLesson && typeof rec.byLesson === 'object' ? rec.byLesson : {},
    };
  }
  out[key] = {
    seconds: Math.max(0, Math.floor(Number(todaySum.totalSeconds) || 0)),
    byLesson: todaySum.byLesson && typeof todaySum.byLesson === 'object' ? todaySum.byLesson : {},
  };
  return out;
}

// ---------------------------------------------------------------------------
// Island Window Positioning & Broadcast
// ---------------------------------------------------------------------------
function positionIsland() {
  if (!islandWin || islandWin.isDestroyed()) return;
  const cfg = loadConfig();
  const pos = cfg.settings.position || 'top-center';
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
  const targetW = isParkWide ? Math.min(PARK_ISLAND_W, Math.max(ISLAND_W, width - 20)) : ISLAND_W;
  let posX = Math.round(x + (width - targetW) / 2);
  let posY = y;
  if (pos === 'top-right') { posX = x + width - targetW; posY = y; }
  else if (pos === 'top-left') { posX = x; posY = y; }
  else if (pos === 'bottom-right') { posX = x + width - targetW; posY = y + height - ISLAND_H; }
  const curB = islandWin.getBounds();
  if (curB.x !== posX || curB.y !== posY || curB.width !== targetW || curB.height !== ISLAND_H) {
    islandWin.setBounds({ x: posX, y: posY, width: targetW, height: ISLAND_H });
  }
}

function pushPayload() {
  if (!islandWin || islandWin.isDestroyed()) return;
  islandWin.webContents.send('studyfa-state', {
    state: liveState,
    social: socialCache,
    stats: getStatsSummary(),
  });
}

function handleIncomingState(next, source, opts = {}) {
  const isBg = Boolean(opts.isBackgroundSync);
  if (next.pageType === 'login' || next.pageType === 'server_error') {
    if (!isBg) {
      liveState = { ...liveState, connected: false, source, pageType: next.pageType };
      pushPayload();
    }
    return;
  }

  const rawCandLesson = String(next.activeLesson || '').trim();
  const safeNextLesson = (isCleanLesson(rawCandLesson) && !isKnownSocialPersonName(rawCandLesson)) ? rawCandLesson : '';
  const safePrevLesson = (isCleanLesson(liveState.activeLesson) && !isKnownSocialPersonName(liveState.activeLesson)) ? String(liveState.activeLesson).trim() : '';

  if (!isBg) {
    const now = Date.now();
    const dtSec = Math.min(5, Math.max(0, (now - lastTickAt) / 1000));
    lastTickAt = now;

    if (next.timerRunning && !next.timerPaused && !next.needsVerification) {
      continuousStudySec += dtSec;
      if (dtSec >= 0.8) {
        recordStudySeconds(dtSec, safeNextLesson || safePrevLesson || 'مطالعه آزاد', false, true);
        // Pure in-app active study time ONLY for the 24h «ولف کات کارگر» event!
        recordWolfEventSeconds(dtSec);
      }
      lastWasRunning = true;
    } else {
      if (lastWasRunning && next.timerPaused) recordFocusEvent('pause');
      lastWasRunning = false;
      if (!next.timerRunning && !next.timerPaused) {
        continuousStudySec = 0;
        breakAlertSentForBlock = 0;
      }
    }
  }

  // Harvest real appStats / statsToday / league / friends / groups if present in snapshot
  let cacheChanged = false;
  if (next.appStats) {
    if (next.appStats.userName && !next.appStats.userName.includes('خوش برگشتی')) {
      socialCache.userName = next.appStats.userName;
      cacheChanged = true;
    }
    if (next.appStats.todaySeconds >= 0) {
      const tk = todayKey();
      ensureTehranCacheFresh(tk);
      const staleDate = socialCache.todayDateKey && socialCache.todayDateKey !== tk;
      const statsFresh = !staleDate && socialCache.statsTodaySyncedAt && (Date.now() - socialCache.statsTodaySyncedAt < 5 * 60 * 1000);
      const safeAppSec = Math.min(maxPossibleSecToday(), Math.max(0, Number(next.appStats.todaySeconds) || 0));
      if (staleDate || (!statsFresh && safeAppSec > 0)) {
        socialCache.todaySeconds = safeAppSec;
        socialCache.todayText = next.appStats.todayText || '';
        if (staleDate) {
          socialCache.todayByLesson = {};
          socialCache.statsTodaySyncedAt = 0;
        }
        socialCache.todayDateKey = tk;
        cacheChanged = true;
      }
    }
    if (next.appStats.streakDays > 0) { socialCache.streakDays = next.appStats.streakDays; cacheChanged = true; }
    if (next.appStats.recordSeconds > 0) { socialCache.recordSeconds = next.appStats.recordSeconds; socialCache.recordText = next.appStats.recordText; cacheChanged = true; }
    if (Array.isArray(next.appStats.recentLessons) && next.appStats.recentLessons.length > 0) {
      mergeLessons(next.appStats.recentLessons);
    }
  }
  if (next.statsToday && next.statsToday.isToday && (next.statsToday.totalText || Object.keys(next.statsToday.byLesson || {}).length > 0)) {
    const tk = todayKey();
    ensureTehranCacheFresh(tk);
    const maxSec = maxPossibleSecToday();
    const rawIncomingSrv = Math.min(maxSec, Math.max(0, Number(next.statsToday.todaySeconds || 0)));
    const prevSrv = (socialCache.todayDateKey === tk) ? Math.max(0, Number(socialCache.todaySeconds || 0)) : 0;
    const prevValidSrv = prevSrv <= maxSec ? prevSrv : 0;
    // Same Tehran day totals are monotonically non-decreasing: never let a partial/502/stale /statistics drop erase hours!
    const incomingShrank = prevValidSrv > 0 && rawIncomingSrv < prevValidSrv - 90;
    const safeSrvSec = incomingShrank ? prevValidSrv : rawIncomingSrv;
    socialCache.todayDateKey = tk;
    socialCache.todaySeconds = safeSrvSec;
    if (!incomingShrank && next.statsToday.totalText) socialCache.todayText = next.statsToday.totalText;
    if (incomingShrank) {
      const mergedMap = { ...(socialCache.todayByLesson || {}) };
      for (const [k, v] of Object.entries(next.statsToday.byLesson || {})) {
        if (isCleanLesson(k) && Number(v) > 0) mergedMap[k] = Math.max(Number(mergedMap[k] || 0), Number(v));
      }
      socialCache.todayByLesson = capLessonsMap(mergedMap, safeSrvSec);
    } else {
      socialCache.todayByLesson = capLessonsMap(next.statsToday.byLesson, safeSrvSec);
    }
    socialCache.statsTodaySyncedAt = Date.now();
    // Keep historical stats.json synced accurately using the overlap-safe merge (never server + raw liveSec!)
    const st = loadStats();
    if (!st.daily[tk]) st.daily[tk] = { totalSeconds: 0, byLesson: {}, sessions: 0, distractions: 0, pauses: 0, longestBlockSec: 0 };
    st.daily[tk].serverSeconds = safeSrvSec;
    st.daily[tk].serverByLesson = { ...socialCache.todayByLesson };
    const merged = computeMergedToday(st);
    st.daily[tk].totalSeconds = merged.effectiveToday;
    saveJson(statsPath(), st);
    const names = Object.keys(socialCache.todayByLesson).filter(isCleanLesson);
    if (names.length > 0) mergeLessons(names);
    cacheChanged = true;
  }
  if (next.league && (next.league.myRank > 0 || next.league.leagueName)) {
    socialCache.league = next.league;
    cacheChanged = true;
  }
  if (Array.isArray(next.friends)) {
    socialCache.friends = next.friends;
    socialCache.friendsSyncedAt = Date.now();
    cacheChanged = true;
  }
  if (next.group && next.group.name && next.group.name !== 'خوش برگشتی') {
    socialCache.group = { ...next.group, verifiedMine: 7 };
    socialCache.groupSyncedAt = Date.now();
    cacheChanged = true;
  }
  if (Array.isArray(next.myGroups) && next.myGroups.length > 0) {
    socialCache.myGroups = next.myGroups;
    cacheChanged = true;
  }
  if (next.park && typeof next.park === 'object') {
    socialCache.park = next.park;
    socialCache.parkSyncedAt = Date.now();
    cacheChanged = true;
  }
  if (cacheChanged) {
    socialCache.lastSocialSyncAt = Date.now();
    saveJson(cachePath(), socialCache);
  }
  if (Array.isArray(next.lessons) && next.lessons.length > 0) mergeLessons(next.lessons);

  if (isBg) {
    // Background sync updates socialCache ONLY — never clobber active timer state or trigger bogus pauses!
    pushPayload();
    return;
  }

  const finalCandLesson = (isCleanLesson(rawCandLesson) && !isKnownSocialPersonName(rawCandLesson)) ? rawCandLesson : '';
  const finalPrevLesson = (isCleanLesson(liveState.activeLesson) && !isKnownSocialPersonName(liveState.activeLesson)) ? String(liveState.activeLesson).trim() : '';
  const lessonChanged = Boolean(
    finalCandLesson && finalPrevLesson &&
    normLessonKey(finalCandLesson) !== normLessonKey(finalPrevLesson)
  );
  const timerStillActive = Boolean(next.timerRunning || next.timerPaused);
  const cleanIncomingLessons = Array.isArray(next.lessons) ? next.lessons.filter(isCleanLesson) : [];
  liveState = {
    connected: Boolean(next.connected),
    source,
    pageType: next.pageType || 'unknown',
    lessons: cleanIncomingLessons.length > 0 ? cleanIncomingLessons : liveState.lessons,
    timerRunning: Boolean(next.timerRunning),
    timerPaused: Boolean(next.timerPaused),
    timerText: !timerStillActive
      ? '00:00:00'
      : (next.timerText && next.timerText !== '00:00:00'
        ? next.timerText
        : (!lessonChanged ? liveState.timerText : '00:00:00')),
    activeLesson: timerStillActive ? (finalCandLesson || finalPrevLesson) : '',
    needsVerification: Boolean(next.needsVerification),
  };
  const liveTk = todayKey();
  ensureTehranCacheFresh(liveTk);
  syncLiveTimerPersist(liveTk, liveState, Date.now());

  // Presence / Math Verification Guard (100% honest — NEVER reads/solves/clicks/bypasses!)
  const cfg = loadConfig();
  if (liveState.needsVerification) {
    verificationClearStreak = 0;
    const nowMs = Date.now();
    if (!lastVerificationFlag && nowMs - lastVerificationAlertAt > 25000 && cfg.settings.verificationAlert) {
      lastVerificationAlertAt = nowMs;
      if (source === 'embedded' && studyfaWin && !studyfaWin.isDestroyed()) {
        bringStudyfaToFront(studyfaWin);
      }
      if (Notification.isSupported()) {
        const n = new Notification({
          title: 'استادیفا — سؤال تأیید حضور!',
          body: 'تا ۳ دقیقه وقت داری خودت روی استادیفا جواب بدی تا تایمر متوقف نشه.',
          icon: path.join(__dirname, 'src', 'assets', 'icons', 'app.png'),
        });
        n.on('click', () => showStudyfaWindow());
        n.show();
      }
      if (islandWin && !islandWin.isDestroyed()) {
        islandWin.setIgnoreMouseEvents(false);
        islandWin.showInactive();
        islandWin.webContents.send('island-alert', {
          type: 'verification',
          title: 'سؤال تأیید حضور استادیفا!',
          desc: 'تا ۳ دقیقه وقت داری خودت جواب بدی تا تایمر متوقف نشه',
        });
      }
    }
    lastVerificationFlag = true;
  } else if (lastVerificationFlag) {
    // Require 3 consecutive clear polls (~4.5s) before resetting so DOM flicker never replays voice/banner!
    verificationClearStreak++;
    if (verificationClearStreak >= 3) {
      lastVerificationFlag = false;
      verificationClearStreak = 0;
      if (islandWin && !islandWin.isDestroyed()) {
        islandWin.webContents.send('island-alert', { type: 'verification_clear' });
      }
    }
  }

  // Pomodoro Break Reminder
  const breakMins = Number(cfg.settings.breakReminderMinutes || 0);
  if (breakMins > 0 && liveState.timerRunning) {
    const idx = Math.floor(continuousStudySec / (breakMins * 60));
    if (idx >= 1 && idx > breakAlertSentForBlock) {
      breakAlertSentForBlock = idx;
      if (islandWin && !islandWin.isDestroyed()) {
        islandWin.webContents.send('island-alert', {
          type: 'break',
          minutes: Math.round(continuousStudySec / 60),
          title: `${Math.round(continuousStudySec / 60)} دقیقه مطالعه عالی!`,
          desc: 'وقت یه استراحت کوتاه ۵ دقیقه‌ایه — موافقی؟',
        });
      }
    }
  }

  pushPayload();
}

function mergeLessons(list) {
  const cfg = loadConfig();
  const hidden = new Set((Array.isArray(cfg.hiddenLessons) ? cfg.hiddenLessons : []).map((l) => normLessonKey(l)));
  const aliased = new Set(Object.values(cfg.lessonAliases && typeof cfg.lessonAliases === 'object' ? cfg.lessonAliases : {}).map((l) => normLessonKey(l)));
  const seen = new Set(cfg.lessons.map((l) => normLessonKey(l)).filter(Boolean));
  let changed = false;
  for (const raw of list) {
    const clean = String(raw || '').trim();
    const key = normLessonKey(clean);
    // Never resurrect hidden/deleted/renamed lessons or create Arabic/Persian yeh duplicates!
    if (isCleanLesson(clean) && key && !seen.has(key) && !hidden.has(key) && !aliased.has(key)) {
      cfg.lessons.unshift(clean);
      seen.add(key);
      changed = true;
    }
  }
  if (changed) {
    cfg.lessons = cfg.lessons.slice(0, 28);
    saveJson(cfgPath(), cfg);
    if (islandWin && !islandWin.isDestroyed()) {
      islandWin.webContents.send('config-updated', cfg);
    }
  }
}

// ---------------------------------------------------------------------------
// Embedded Studyfa Window + Hidden Background Social Sync Window
// ---------------------------------------------------------------------------
async function injectDriver(wc) {
  if (!wc || wc.isDestroyed()) return;
  try { await wc.executeJavaScript(DRIVER_SCRIPT, true); } catch { /* ignore */ }
}

function createStudyfaWindow(showNow = false) {
  if (studyfaWin && !studyfaWin.isDestroyed()) {
    if (showNow) { studyfaWin.show(); studyfaWin.focus(); }
    return studyfaWin;
  }
  const cfg = loadConfig();
  const b = cfg.studyfaWindowBounds || { width: 1140, height: 800 };
  const iconPath = path.join(__dirname, 'build', 'icon.ico');

  studyfaWin = new BrowserWindow({
    width: b.width,
    height: b.height,
    minWidth: 420,
    minHeight: 580,
    title: IS_BETA ? 'Studyfa Island BETA (لوکال) — استادیفا' : 'Studyfa Island — استادیفا (Arshnous)',
    backgroundColor: '#151018',
    autoHideMenuBar: true,
    show: showNow,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      partition: 'persist:studyfa',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  studyfaWin.on('resized', () => {
    if (!studyfaWin || studyfaWin.isDestroyed()) return;
    const next = loadConfig();
    const nb = studyfaWin.getBounds();
    next.studyfaWindowBounds = { width: nb.width, height: nb.height };
    saveJson(cfgPath(), next);
  });

  studyfaWin.on('close', (e) => {
    if (!isQuitting) { e.preventDefault(); studyfaWin.hide(); }
  });

  studyfaWin.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const host = new URL(url).hostname.toLowerCase();
      if (host.endsWith('studyfa.ir')) { studyfaWin.loadURL(url); return { action: 'deny' }; }
      if (host.endsWith('google.com') || host.endsWith('accounts.google.com')) {
        return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 660, autoHideMenuBar: true, webPreferences: { partition: 'persist:studyfa' } } };
      }
    } catch { /* external */ }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  studyfaWin.webContents.on('did-finish-load', () => {
    injectDriver(studyfaWin.webContents);
    studyfaWin.webContents.executeJavaScript(`(() => {
      const t = (document.title || '') + '\\n' + (document.body?.innerText || '').slice(0, 600);
      if (/(?:^|\\b)(502\\s*bad\\s*gateway|503\\s*service\\s*(?:temporarily\\s*)?unavailable|504\\s*gateway\\s*time-?out|error\\s*code\\s*50[234])(?:\\b|$)/i.test(t) && !document.getElementById('sf-island-502')) {
        const b = document.createElement('div');
        b.id = 'sf-island-502';
        b.dir = 'rtl';
        b.style.cssText = 'position:fixed;inset:16px 16px auto 16px;z-index:2147483647;background:#1e1b24;color:#fff;border:1px solid #ef4444;border-radius:14px;padding:16px 18px;font-family:Tahoma,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:space-between;gap:12px;';
        b.innerHTML = '<div><div style="font-weight:700;color:#fca5a5;margin-bottom:4px;">سرور استادیفا الان موقتاً خطای ۵۰۲ می‌دهد (از سمت سایت استادیفا)</div><div style="font-size:12px;color:#d1d5db;">مشکل از حساب تو یا برنامه نیست؛ ساعت مطالعه‌ات لوکال محفوظ می‌ماند. چند لحظه صبر کن و دوباره امتحان کن.</div></div><button type="button" style="background:#ef4444;color:#fff;border:0;border-radius:10px;padding:8px 14px;font-weight:700;cursor:pointer;white-space:nowrap;">تلاش مجدد</button>';
        b.querySelector('button').onclick = () => location.reload();
        document.body.appendChild(b);
      }
    })()`, true).catch(() => {});
  });
  studyfaWin.webContents.on('did-navigate-in-page', () => injectDriver(studyfaWin.webContents));
  studyfaWin.loadURL(STUDYFA_APP_URL);
  return studyfaWin;
}

function getSyncWindow() {
  if (syncWin && !syncWin.isDestroyed()) return syncWin;
  syncWin = new BrowserWindow({
    width: 1100,
    height: 800,
    show: false,
    webPreferences: {
      partition: 'persist:studyfa',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  return syncWin;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function runBackgroundSocialSync(routes = ['app', 'statistics', 'leaderboard', 'friends']) {
  const cfg = loadConfig();
  if (cfg.settings.connectionMode !== 'embedded') return socialCache;
  const waitUntil = Date.now() + 14000;
  while (syncBusy && Date.now() < waitUntil) await wait(250);
  if (syncBusy) return socialCache;
  syncBusy = true;
  try {
    const win = getSyncWindow();
    const map = { app: STUDYFA_APP_URL, statistics: STUDYFA_STATS_URL, leaderboard: STUDYFA_LEADERBOARD_URL, friends: STUDYFA_FRIENDS_URL };
    for (const r of routes) {
      if (isQuitting) break;
      await win.loadURL(map[r]);
      if (r === 'statistics') {
        for (let i = 0; i < 14; i++) {
          await wait(450);
          const ready = await win.webContents.executeJavaScript('/سهم موضوع/.test(document.body.innerText || "")').catch(() => false);
          if (ready) break;
        }
        await injectDriver(win.webContents);
        const stSnap = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.runAction({ action: 'ensure_stats_today' })`, true).catch(() => null);
        if (stSnap && stSnap.pageType !== 'login' && stSnap.pageType !== 'server_error') {
          handleIncomingState({ ...stSnap, connected: true }, 'embedded', { isBackgroundSync: true });
        }
        continue;
      }
      if (r === 'friends') {
        for (let i = 0; i < 12; i++) {
          await wait(400);
          const ready = await win.webContents.executeJavaScript(`Boolean(document.querySelector('.person-row, [class*="person-row"]')) || /هنوز دوستی|هیچ دوستی|دوستی ندار|ورود به حساب|خوش برگشتی/.test(document.body.innerText || "")`).catch(() => false);
          if (ready) { await wait(350); break; }
        }
        await injectDriver(win.webContents);
        const frSnap = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.snapshot()`, true).catch(() => null);
        if (frSnap && frSnap.pageType !== 'login' && frSnap.pageType !== 'server_error') {
          handleIncomingState({ ...frSnap, connected: true }, 'embedded', { isBackgroundSync: true });
        }
        continue;
      }
      await wait(r === 'leaderboard' ? 5200 : 3800);
      await injectDriver(win.webContents);
      const snap = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.snapshot()`, true).catch(() => null);
      if (snap && snap.pageType !== 'login' && snap.pageType !== 'server_error') {
        handleIncomingState({ ...snap, connected: true }, 'embedded', { isBackgroundSync: true });
      }
    }
  } catch { /* ignore */ }
  finally { syncBusy = false; }
  return socialCache;
}

let lastCheerHttp = { status: 0, at: 0 };
let groupVerifiedThisSession = false;

async function runGroupSync() {
  const cfg = loadConfig();
  if (cfg.settings.connectionMode !== 'embedded') return socialCache.group;
  const waitUntil = Date.now() + 9000;
  while (syncBusy && Date.now() < waitUntil) await wait(200);
  if (syncBusy) return socialCache.group;
  syncBusy = true;
  try {
    const win = getSyncWindow();
    const needsDiscovery = !groupVerifiedThisSession || socialCache.group?.verifiedMine !== 7 || !socialCache.group?.url;
    let targetUrl = needsDiscovery ? '' : socialCache.group.url;
    if (needsDiscovery) {
      await win.loadURL(STUDYFA_GROUPS_URL);
      let sawLoginWall = false;
      for (let i = 0; i < 18; i++) {
        await wait(550);
        const probe = await win.webContents.executeJavaScript(`(() => {
          const t = document.body.innerText || '';
          const pw = Boolean(document.querySelector('input[type="password"]'));
          return {
            login: pw && /ورود به حساب|خوش برگشتی|با کد پیامکی/.test(t),
            ready: /گروه‌های من|گروه های من|هنوز عضو/.test(t),
          };
        })()`, true).catch(() => ({ login: false, ready: false }));
        if (probe.login) { sawLoginWall = true; break; }
        if (probe.ready) { await wait(700); break; }
      }
      if (sawLoginWall) return socialCache.group;
      await injectDriver(win.webContents);
      const listRes = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.runAction({ action: 'list_my_groups' })`, true).catch(() => null);
      if (listRes?.pageType === 'login' || listRes?.status === 'needs_login') return socialCache.group;
      if (listRes?.ok) {
        groupVerifiedThisSession = true;
        if (Array.isArray(listRes.myGroups) && listRes.myGroups.length > 0) {
          socialCache.myGroups = listRes.myGroups;
          targetUrl = listRes.myGroups[0].url;
          saveJson(cachePath(), socialCache);
        } else {
          // Verified logged-in user is NOT a member of any group — purge any stale cached group!
          socialCache.myGroups = [];
          socialCache.group = null;
          saveJson(cachePath(), socialCache);
          pushPayload();
          return null;
        }
      }
    }
    if (targetUrl) {
      await win.loadURL(targetUrl);
      let sawLoginWall = false;
      for (let i = 0; i < 18; i++) {
        await wait(600);
        const probe = await win.webContents.executeJavaScript(`(() => {
          const t = document.body.innerText || '';
          const pw = Boolean(document.querySelector('input[type="password"]'));
          const h1 = (document.querySelector('main h1')?.innerText || '').trim();
          return { login: pw && /ورود به حساب|خوش برگشتی/.test(t), h1 };
        })()`, true).catch(() => ({ login: false, h1: '' }));
        if (probe.login) { sawLoginWall = true; break; }
        if (probe.h1 && !probe.h1.includes('بارگذاری')) { await wait(600); break; }
      }
      if (sawLoginWall) return socialCache.group;
      await injectDriver(win.webContents);
      const grpRes = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.runAction({ action: 'read_group_room' })`, true).catch(() => null);
      if (grpRes?.group?.name && grpRes.group.name !== 'خوش برگشتی' && grpRes.pageType !== 'login') {
        const nowTs = Date.now();
        socialCache.group = { ...grpRes.group, verifiedMine: 7 };
        socialCache.groupSyncedAt = nowTs;
        socialCache.lastSocialSyncAt = nowTs;
        saveJson(cachePath(), socialCache);
        pushPayload();
      }
    }
  } catch { /* ignore */ }
  finally { syncBusy = false; }
  return socialCache.group;
}

async function runParkSync() {
  const cfg = loadConfig();
  if (cfg.settings.connectionMode !== 'embedded') return socialCache.park;
  const waitUntil = Date.now() + 9000;
  while (syncBusy && Date.now() < waitUntil) await wait(200);
  if (syncBusy) return socialCache.park;
  syncBusy = true;
  try {
    const win = getSyncWindow();
    await win.loadURL(STUDYFA_PARK_URL);
    let sawLoginWall = false;
    for (let i = 0; i < 16; i++) {
      await wait(550);
      const probe = await win.webContents.executeJavaScript(`(() => {
        const t = document.body.innerText || '';
        const pw = Boolean(document.querySelector('input[type="password"]'));
        return { login: pw && /ورود به حساب|خوش برگشتی|با کد پیامکی/.test(t), ready: Boolean(document.querySelector('section.fp-main .fp-seat-picker, section.fp-main .fp-park')) || /هنوز عضو پارکی|ساخت پارک|ترک پارک/.test(t) };
      })()`, true).catch(() => ({ login: false, ready: false }));
      if (probe.login) { sawLoginWall = true; break; }
      if (probe.ready) { await wait(550); break; }
    }
    if (sawLoginWall) return socialCache.park;
    await injectDriver(win.webContents);
    const res = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.runAction({ action: 'read_focus_park' })`, true).catch(() => null);
    if (res?.pageType === 'login' || res?.status === 'needs_login') return socialCache.park;
    if (res?.ok && res.park) {
      const nowTs = Date.now();
      socialCache.park = res.park;
      socialCache.parkSyncedAt = nowTs;
      socialCache.lastSocialSyncAt = nowTs;
      saveJson(cachePath(), socialCache);
      pushPayload();
    }
  } catch { /* ignore */ }
  finally { syncBusy = false; }
  return socialCache.park;
}

async function runCheerFriend(friendName, cheerTitle) {
  const cfg = loadConfig();
  const tightLocal = (s) => String(s || '').replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200f\u200e\u064b-\u065f\u0670\s]+/g, '').toLowerCase();
  const targetKey = tightLocal(friendName);
  const selfKeys = [tightLocal(socialCache.userName), tightLocal(cfg.community?.displayName)].filter(Boolean);
  if (targetKey && selfKeys.includes(targetKey)) {
    return { ok: false, status: 'self_blocked', message: 'نمی‌تونی به خودت ری‌اکشن بدی!' };
  }
  if (cfg.settings.connectionMode === 'chrome') {
    return bridgeServer.sendCommand('cheer_friend', { friendName, cheerTitle }, 9000);
  }
  const waitUntil = Date.now() + 9000;
  while (syncBusy && Date.now() < waitUntil) await wait(180);
  if (syncBusy) {
    return { ok: false, status: 'busy', message: 'در حال همگام‌سازی استادیفا هستم — ۲ ثانیه دیگه دوباره بزن' };
  }
  syncBusy = true;
  try {
    const win = getSyncWindow();
    const curUrl = win.webContents.getURL() || '';
    const onCheerablePage = curUrl.includes('/friends') || /\/groups\/[0-9a-f-]{8,}/i.test(curUrl);
    let alreadyHasBtn = false;
    if (onCheerablePage) {
      alreadyHasBtn = await win.webContents.executeJavaScript(
        `Array.from(document.querySelectorAll('button[aria-label*="برای"]')).some(b => (b.getAttribute('aria-label')||'').toLowerCase().includes(${JSON.stringify(String(friendName || '').toLowerCase())}))`,
        true
      ).catch(() => false);
    }
    if (!alreadyHasBtn) {
      await win.loadURL(STUDYFA_FRIENDS_URL);
      for (let i = 0; i < 16; i++) {
        await wait(350);
        const cnt = await win.webContents.executeJavaScript(`document.querySelectorAll('button[aria-label*="برای"]').length`, true).catch(() => 0);
        if (cnt > 0) break;
      }
    }
    await injectDriver(win.webContents);
    const startedAt = Date.now();
    const res = await win.webContents.executeJavaScript(
      `window.__studyfaIslandDriver?.runAction(${JSON.stringify({ action: 'cheer_friend', friendName, cheerTitle })})`,
      true
    ).catch(() => ({ ok: false, status: 'exec_error', message: 'خطا در ارسال تشویق' }));

    const httpWaitEnd = Date.now() + 2600;
    while (lastCheerHttp.at < startedAt - 50 && res?.status === 'clicked' && Date.now() < httpWaitEnd) {
      await wait(120);
    }

    if (lastCheerHttp.at >= startedAt - 50) {
      if (lastCheerHttp.status === 429) {
        return { ok: false, status: 'cooldown', httpStatus: 429, message: `همین چند دقیقه پیش ${friendName} رو تشویق کردی؛ کمی بعد دوباره بزن` };
      }
      if (lastCheerHttp.status >= 200 && lastCheerHttp.status < 300) {
        const dk = todayKey();
        if (socialCache.cosmosCheerDay !== dk) {
          socialCache.cosmosCheerDay = dk;
          socialCache.cosmosCheerPts = 0;
        }
        socialCache.cosmosCheerPts = Math.min(5, (Number(socialCache.cosmosCheerPts) || 0) + 5);
        saveJson(socialCachePath(), socialCache);
        return { ok: true, status: 'cheered', httpStatus: lastCheerHttp.status, message: `تشویق «${cheerTitle}» برای ${friendName} فرستاده شد! 🎉` };
      }
      if (lastCheerHttp.status >= 400) {
        return { ok: false, status: 'http_error', httpStatus: lastCheerHttp.status, message: `استادیفا تشویق را رد کرد (کد ${lastCheerHttp.status})` };
      }
    }
    if (res && !res.ok) return res;
    return { ok: false, status: 'no_request', message: `درخواست تشویق برای ${friendName} به سرور استادیفا نرسید — دوباره امتحان کن` };
  } catch (err) {
    return { ok: false, status: 'error', message: err.message || 'خطا در ارسال تشویق' };
  } finally {
    syncBusy = false;
  }
}

function bringStudyfaToFront(win) {
  if (!win || win.isDestroyed()) return;
  try {
    if (win.isMinimized()) win.restore();
    win.show();
    win.setAlwaysOnTop(true, 'floating');
    if (typeof win.moveTop === 'function') win.moveTop();
    win.focus();
    win.flashFrame(true);
    setTimeout(() => {
      if (!win.isDestroyed()) {
        try { win.setAlwaysOnTop(false); win.flashFrame(false); } catch { /* ignore */ }
      }
    }, 3800);
  } catch { /* ignore */ }
}

function showStudyfaWindow(targetUrl = null) {
  const cfg = loadConfig();
  if (cfg.settings.connectionMode === 'chrome') {
    launchChromeStudyfa();
    return;
  }
  const win = createStudyfaWindow(true);
  if (targetUrl) {
    try {
      const targetPath = new URL(targetUrl).pathname;
      if (!win.webContents.getURL().includes(targetPath)) win.loadURL(targetUrl);
    } catch { /* ignore */ }
  }
  bringStudyfaToFront(win);
}

function launchChromeStudyfa() {
  if (fs.existsSync(CHROME_PROXY_EXE)) {
    spawn(CHROME_PROXY_EXE, ['--profile-directory=Default', `--app-id=${STUDYFA_PWA_ID}`], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  if (fs.existsSync(CHROME_EXE)) {
    spawn(CHROME_EXE, ['--profile-directory=Default', `--app=${STUDYFA_TIMER_URL}`], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  shell.openExternal(STUDYFA_TIMER_URL);
}

function focusMandatoryUpdate() {
  if (!islandWin || islandWin.isDestroyed()) return;
  if (studyfaWin && !studyfaWin.isDestroyed()) studyfaWin.hide();
  islandWin.setAlwaysOnTop(true, 'screen-saver');
  islandWin.setIgnoreMouseEvents(false);
  islandWin.show();
  islandWin.focus();
  if (updateManager) islandWin.webContents.send('update-status', updateManager.status);
}

async function executeStudyfaAction(action, payload = {}) {
  if (updateBlocking) {
    focusMandatoryUpdate();
    return { ok: false, status: 'update_required', message: 'ابتدا باید آپدیت اجباری برنامه را نصب کنی!' };
  }
  const cfg = loadConfig();
  if (cfg.settings.connectionMode === 'chrome') {
    const snap = bridgeServer.getSnapshot();
    if (!snap.connected) {
      launchChromeStudyfa();
      bridgeServer.sendCommand(action, payload, 0);
      return { ok: true, status: 'opened_without_extension', message: 'استادیفا در کروم باز شد — افزونه را فعال کن یا به حالت بدون افزونه برگرد' };
    }
    return bridgeServer.sendCommand(action, payload, 9500);
  }

  const win = createStudyfaWindow(false);
  const wc = win.webContents;
  if (wc.isLoading()) {
    await new Promise((res) => { const t = setTimeout(res, 6500); wc.once('did-finish-load', () => { clearTimeout(t); res(); }); });
  }
  const curUrl = wc.getURL() || '';
  if (action === 'start_timer' || action === 'switch_lesson') {
    if (!curUrl.includes('/timer') && !curUrl.includes('/login')) {
      win.loadURL(STUDYFA_TIMER_URL);
      await new Promise((res) => { const t = setTimeout(res, 6500); wc.once('did-finish-load', () => { clearTimeout(t); res(); }); });
      await wait(900);
    }
  }
  if (action === 'focus_timer' || curUrl.includes('/login')) {
    win.show(); win.focus();
  }
  await injectDriver(wc);
  try {
    const runJsWithTimeout = (code, ms = 8500) => Promise.race([
      wc.isDestroyed() ? Promise.resolve(null) : wc.executeJavaScript(code, true),
      new Promise((_res, rej) => setTimeout(() => rej(new Error('زمان پاسخ‌دهی صفحه استادیفا تمام شد')), ms)),
    ]);
    const res = await runJsWithTimeout(
      `window.__studyfaIslandDriver ? window.__studyfaIslandDriver.runAction(${JSON.stringify({ action, ...payload })}) : { ok: false, message: 'صفحه آماده نیست' }`,
      8500
    );
    if (res?.status === 'needs_login' || res?.status === 'needs_user_verification' || res?.status === 'start_button_not_found') {
      bringStudyfaToFront(win);
    }
    if (res?.ok && (action === 'finish_session' || action === 'switch_lesson' || action === 'start_timer' || action === 'pause_timer' || action === 'resume_timer')) {
      if (action === 'finish_session' || action === 'switch_lesson') {
        const tk = todayKey();
        ensureTehranCacheFresh(tk);
        const maxSec = maxPossibleSecToday();
        const hasFreshSrv = socialCache.todayDateKey === tk && Number(socialCache.statsTodaySyncedAt || 0) > 0;
        const srvNow = socialCache.todayDateKey === tk ? Math.min(maxSec, Math.max(0, Number(socialCache.todaySeconds || 0))) : 0;
        const finLesson = res.finishedLesson || liveState.activeLesson || '';
        const { uncountedSec } = computeUncountedLiveSession(tk, srvNow, maxSec, hasFreshSrv);
        if (uncountedSec > 0) {
          pendingFinishedSession = {
            lesson: finLesson,
            lessonNorm: normLessonKey(finLesson),
            seconds: uncountedSec,
            finishedAt: Date.now(),
            baseServerSec: srvNow,
            baseLessonSec: hasFreshSrv ? lookupServerLessonSec(socialCache.todayByLesson, finLesson) : 0,
          };
        } else {
          pendingFinishedSession = null;
        }
        activeSessionTrack = null;
        // Let syncLiveTimerPersist() clear lastLiveTimerSnap & midnightCarry once Studyfa confirms stop/reset/lesson change
        // (avoids losing carry on a 1-frame stale snapshot right after clicking Finish!)
        recordStudySeconds(0, finLesson, true);
        setTimeout(() => {
          runBackgroundSocialSync(['app', 'statistics']).then(() => runCommunitySync(true)).catch(() => {});
        }, 2500);
      }
      if (action === 'finish_session') { continuousStudySec = 0; breakAlertSentForBlock = 0; }
      runCommunitySync(false);
    }
    const snap = await runJsWithTimeout(`window.__studyfaIslandDriver?.snapshot()`, 4000).catch(() => null);
    if (res?.ok && res.matchedLesson && isCleanLesson(res.matchedLesson)) {
      mergeLessons([res.matchedLesson]);
    }
    if (snap) {
      if (res?.ok && res.matchedLesson && (snap.timerRunning || snap.timerPaused) && !snap.activeLesson) {
        snap.activeLesson = res.matchedLesson;
      }
      handleIncomingState({ ...snap, connected: true }, 'embedded');
    }
    return res;
  } catch (err) {
    return { ok: false, message: err.message || 'خطا در اجرای دستور' };
  }
}

async function runCommunitySync(force = false, opts = {}) {
  if (IS_BETA) return { ok: false, status: 'beta_blocked', message: 'نسخه BETA اجازه ارسال به شیت واقعی ندارد' };
  if (!communitySync) return { ok: false, status: 'not_ready', message: 'آماده نیست' };
  const cfg = loadConfig();
  if (!cfg.community?.enabled) return { ok: false, status: 'disabled', message: 'اشتراک‌گذاری آمار خاموش است' };
  const sharedPhoto = opts.clearPhoto ? '' : loadSharedPhotoDataUrl();
  const res = await communitySync.syncNow({
    communityCfg: cfg.community,
    settings: cfg.settings,
    stats: getStatsSummary(),
    social: socialCache,
    liveState,
    appVersion: app.getVersion(),
    photoDataUrl: sharedPhoto || undefined,
    clearPhoto: Boolean(opts.clearPhoto),
    force,
  });
  if (res?.ok && res.lastSentAt) {
    cfg.community.lastSentAt = res.lastSentAt;
    saveJson(cfgPath(), cfg);
  }
  return res;
}

async function runFullSocialCycle() {
  if (isQuitting) return;
  await runBackgroundSocialSync(['app', 'statistics', 'leaderboard', 'friends']);
  if (isQuitting) return;
  await runGroupSync();
  if (isQuitting) return;
  await runParkSync();
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  let pollBusy = false;
  pollTimer = setInterval(async () => {
    if (pollBusy) return;
    const cfg = loadConfig();
    if (cfg.settings.connectionMode === 'chrome') {
      handleIncomingState(bridgeServer.getSnapshot(), 'chrome');
      return;
    }
    if (!studyfaWin || studyfaWin.isDestroyed()) return;
    if (studyfaWin.webContents.isLoading()) return;
    pollBusy = true;
    try {
      const wc = studyfaWin.webContents;
      const runP = (fn, ms = 3500) => Promise.race([
        fn(),
        new Promise((_res, rej) => setTimeout(() => rej(new Error('poll_timeout')), ms)),
      ]);
      await runP(() => injectDriver(wc), 3000);
      if (wc.isDestroyed()) return;
      const snap = await runP(() => wc.executeJavaScript(`window.__studyfaIslandDriver?.snapshot()`, true), 3500);
      if (snap) handleIncomingState({ ...snap, connected: true }, 'embedded');
    } catch { /* ignore transient timeout */ }
    finally { pollBusy = false; }
  }, 1000);

  if (socialTimer) clearInterval(socialTimer);
  // First full sync (incl. group & park) shortly after launch, then every 3 minutes so caches never go stale!
  setTimeout(() => runFullSocialCycle().catch(() => {}), 6500);
  socialTimer = setInterval(() => runFullSocialCycle().catch(() => {}), 3 * 60 * 1000);

  if (communityTimer) clearInterval(communityTimer);
  setTimeout(() => runCommunitySync(false), 12000);
  communityTimer = setInterval(() => runCommunitySync(false), 2 * 60 * 1000);
}

// ---------------------------------------------------------------------------
// Dynamic Island Window & Tray & Hotkeys
// ---------------------------------------------------------------------------
function createIslandWindow() {
  islandWin = new BrowserWindow({
    width: ISLAND_W,
    height: ISLAND_H,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    focusable: true,
    show: false,
    icon: path.join(__dirname, 'src', 'assets', 'icons', 'app.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  islandWin.setAlwaysOnTop(true, 'screen-saver');
  islandWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  islandWin.setIgnoreMouseEvents(true, { forward: true });
  positionIsland();
  islandWin.loadFile(path.join(__dirname, 'src', 'index.html'));

  islandWin.once('ready-to-show', () => {
    const cfg = loadConfig();
    const needsCounselor = !cfg.community?.counselorCheckDone;
    const needsGuide = needsCounselor || !cfg.onboardingDone || Number(cfg.onboardingVersion || 0) < ONBOARDING_VERSION;
    if (needsGuide || process.argv.includes('--open')) {
      islandWin.setIgnoreMouseEvents(false);
      islandWin.show();
      islandWin.focus();
    } else {
      islandWin.showInactive();
    }
  });
  islandWin.on('focus', () => {
    if (isIslandExpanded && !islandWin.isDestroyed()) {
      try { islandWin.setIgnoreMouseEvents(false); } catch { /* ignore */ }
    }
  });
  islandWin.on('show', () => {
    if (isIslandExpanded && !islandWin.isDestroyed()) {
      try { islandWin.setIgnoreMouseEvents(false); } catch { /* ignore */ }
    }
  });
  islandWin.on('close', (e) => { if (!isQuitting) { e.preventDefault(); islandWin.webContents.send('island-command', { type: 'collapse' }); } });
  screen.on('display-metrics-changed', positionIsland);
  screen.on('display-added', positionIsland);
  screen.on('display-removed', positionIsland);
}

function registerHotkeys() {
  if (IS_BETA) {
    globalShortcut.register('CommandOrControl+Alt+Space', () => {
      if (updateBlocking) return focusMandatoryUpdate();
      islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus();
      islandWin.webContents.send('island-command', { type: 'toggle' });
    });
    globalShortcut.register('CommandOrControl+Alt+V', () => {
      if (updateBlocking) return focusMandatoryUpdate();
      islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus();
      islandWin.webContents.send('island-command', { type: 'voice' });
    });
    globalShortcut.register('CommandOrControl+Alt+S', () => {
      if (updateBlocking) return focusMandatoryUpdate();
      if (studyfaWin && !studyfaWin.isDestroyed() && studyfaWin.isVisible()) studyfaWin.hide();
      else showStudyfaWindow();
    });
    return;
  }
  globalShortcut.register('Alt+Space', () => {
    if (updateBlocking) return focusMandatoryUpdate();
    islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus();
    islandWin.webContents.send('island-command', { type: 'toggle' });
  }) || globalShortcut.register('CommandOrControl+Shift+Space', () => {
    if (updateBlocking) return focusMandatoryUpdate();
    islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus();
    islandWin.webContents.send('island-command', { type: 'toggle' });
  });
  globalShortcut.register('Alt+V', () => {
    if (updateBlocking) return focusMandatoryUpdate();
    islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus();
    islandWin.webContents.send('island-command', { type: 'voice' });
  });
  globalShortcut.register('Alt+S', () => {
    if (updateBlocking) return focusMandatoryUpdate();
    if (studyfaWin && !studyfaWin.isDestroyed() && studyfaWin.isVisible()) studyfaWin.hide();
    else showStudyfaWindow();
  });
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'src', 'assets', 'icons', 'tray.png'));
  tray = new Tray(icon);
  tray.setToolTip(IS_BETA ? 'Studyfa Island BETA (لوکال) — تست آپدیت‌ها' : 'Studyfa Island v8.4.5 — ساخته‌شده توسط Arshnous');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'باز کردن استادیفا آیلند (Alt+Space)', click: () => { islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus(); islandWin.webContents.send('island-command', { type: 'open' }); } },
    { label: 'نمایش پنجره استادیفا (Alt+S)', click: () => showStudyfaWindow() },
    { label: 'به‌روزرسانی لیگ و دوستان', click: () => runBackgroundSocialSync(['app', 'leaderboard', 'friends']) },
    { type: 'separator' },
    { label: 'تنظیمات و تم‌ها', click: () => { islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus(); islandWin.webContents.send('island-command', { type: 'settings' }); } },
    { label: 'خروج کامل', click: () => { isQuitting = true; app.quit(); } },
  ]));
  tray.on('click', () => { islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus(); islandWin.webContents.send('island-command', { type: 'toggle' }); });
}

// ---------------------------------------------------------------------------
// IPC Handlers
// ---------------------------------------------------------------------------
ipcMain.handle('get-bootstrap', async () => ({
  config: loadConfig(),
  state: liveState,
  social: socialCache,
  stats: getStatsSummary(),
  tasks: loadTasks(),
  quizState: loadQuizState(),
  calendarState: loadCalendarState(),
  eventState: loadEventState(),
  studyHistory: getStudyHistoryMap(),
  voice: await voiceManager.getStatus(),
  update: updateManager.status,
  communityConfigured: Boolean(DEFAULT_COMMUNITY_ENDPOINT),
  extDir: EXT_DIR,
  isBeta: IS_BETA,
  version: app.getVersion(),
  profilePhoto: loadProfilePhotoDataUrl(),
}));

ipcMain.handle('pick-profile-photo', async () => {
  try {
    const pick = await dialog.showOpenDialog(islandWin && !islandWin.isDestroyed() ? islandWin : undefined, {
      title: 'انتخاب عکس پروفایل',
      properties: ['openFile'],
      filters: [{ name: 'تصاویر', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    });
    if (pick.canceled || !pick.filePaths?.length) return { ok: false, canceled: true };
    const img = nativeImage.createFromPath(pick.filePaths[0]);
    if (img.isEmpty()) return { ok: false, message: 'فایل تصویر معتبر نیست' };
    const sz = img.getSize();
    const side = Math.min(sz.width, sz.height);
    const cropped = img.crop({
      x: Math.max(0, Math.floor((sz.width - side) / 2)),
      y: Math.max(0, Math.floor((sz.height - side) / 2)),
      width: side,
      height: side,
    });
    const resized = cropped.resize({ width: 160, height: 160, quality: 'good' });
    const jpg = resized.toJPEG(84);
    fs.writeFileSync(profilePhotoPath(), jpg);
    // Generate compact shared copy (<= 6000 base64 chars) so ALL users see it via Google Sheet!
    let smUrl = '';
    for (const [dim, q] of [[64, 68], [56, 62], [48, 56], [42, 48]]) {
      const smBuf = cropped.resize({ width: dim, height: dim, quality: 'good' }).toJPEG(q);
      const cand = `data:image/jpeg;base64,${smBuf.toString('base64')}`;
      if (cand.length <= 5800) { fs.writeFileSync(profilePhotoSmPath(), smBuf); smUrl = cand; break; }
    }
    const dataUrl = `data:image/jpeg;base64,${jpg.toString('base64')}`;
    if (smUrl && !IS_BETA) runCommunitySync(true).catch(() => {});
    return { ok: true, dataUrl, shared: Boolean(smUrl && !IS_BETA) };
  } catch (err) {
    return { ok: false, message: err.message || 'خطا در خواندن تصویر' };
  }
});

ipcMain.handle('clear-profile-photo', () => {
  try {
    for (const fp of [profilePhotoPath(), profilePhotoSmPath()]) {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }
    if (!IS_BETA) runCommunitySync(true, { clearPhoto: true }).catch(() => {});
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err.message || 'خطا در حذف تصویر' };
  }
});

ipcMain.handle('save-config', (_e, nextCfg) => {
  const prev = loadConfig();
  const merged = {
    ...prev,
    ...nextCfg,
    hiddenLessons: Array.isArray(nextCfg?.hiddenLessons) ? nextCfg.hiddenLessons : (Array.isArray(prev.hiddenLessons) ? prev.hiddenLessons : []),
    lessonAliases: nextCfg?.lessonAliases && typeof nextCfg.lessonAliases === 'object' ? nextCfg.lessonAliases : (prev.lessonAliases && typeof prev.lessonAliases === 'object' ? prev.lessonAliases : {}),
    settings: {
      ...prev.settings,
      ...(nextCfg?.settings || {}),
      uiLayout: nextCfg?.settings?.uiLayout === 'classic' ? 'classic' : (nextCfg?.settings?.uiLayout === 'bento' ? 'bento' : (prev.settings.uiLayout || 'bento')),
      seasonalThemeApplied: String(nextCfg?.settings?.seasonalThemeApplied || prev.settings.seasonalThemeApplied || 'christmas-2026'),
    },
    community: {
      ...prev.community,
      ...(nextCfg?.community || {}),
      counselorPolicyVersion: 1,
      // Once answered, never let stale renderer state flip counselorCheckDone back to false!
      counselorCheckDone: Boolean(nextCfg?.community?.counselorCheckDone || prev.community.counselorCheckDone),
      deviceId: nextCfg?.community?.deviceId || prev.community.deviceId,
    },
  };
  saveJson(cfgPath(), merged);
  positionIsland();
  if (typeof merged?.settings?.launchAtLogin === 'boolean') {
    try { app.setLoginItemSettings({ openAtLogin: merged.settings.launchAtLogin }); } catch { /* ignore */ }
  }
  return { ok: true, config: merged };
});

ipcMain.handle('save-tasks', (_e, list) => {
  saveJson(tasksPath(), Array.isArray(list) ? list : []);
  return { ok: true };
});
ipcMain.handle('get-quiz-state', () => loadQuizState());
ipcMain.handle('save-quiz-state', (_e, nextState) => {
  const cur = loadQuizState();
  const safe = { ...cur, ...(nextState && typeof nextState === 'object' ? nextState : {}) };
  saveJson(quizPath(), safe);
  return { ok: true, quizState: loadQuizState() };
});
ipcMain.handle('get-calendar-state', () => loadCalendarState());
ipcMain.handle('save-calendar-state', (_e, nextState) => {
  const cur = loadCalendarState();
  const safe = {
    events: nextState && Array.isArray(nextState.events) ? sanitizeCalendarEvents(nextState.events) : cur.events,
    showOccasions: typeof nextState?.showOccasions === 'boolean' ? nextState.showOccasions : cur.showOccasions,
    showReminders: typeof nextState?.showReminders === 'boolean' ? nextState.showReminders : cur.showReminders,
    dismissedReminderDate: typeof nextState?.dismissedReminderDate === 'string'
      ? nextState.dismissedReminderDate.slice(0, 12)
      : cur.dismissedReminderDate,
  };
  saveJson(calendarPath(), safe);
  return { ok: true, calendarState: loadCalendarState() };
});
ipcMain.handle('get-study-history', () => getStudyHistoryMap());
ipcMain.handle('get-syllabus-state', () => loadSyllabusState());
ipcMain.handle('save-syllabus-state', (_e, nextState) => {
  const safe = sanitizeSyllabusState(nextState);
  saveJson(syllabusPath(), safe);
  return { ok: true, syllabusState: safe };
});
ipcMain.handle('get-event-state', () => loadEventState());
ipcMain.handle('get-chkh-event-state', () => chkhSummary());
ipcMain.handle('chkh-event-action', (_e, payload) => applyChkhAction(payload));
ipcMain.handle('save-chkh-event-winner', (_e, petId) => {
  const st = loadChkhEventState();
  if (Number(petId) === CHKH_EVENT.petId) {
    st.wonPetId = CHKH_EVENT.petId;
    st.wonEventId = CHKH_EVENT.id;
    saveJson(chkhEventPath(), st);
  }
  return { ok: true, summary: chkhSummary(st) };
});
ipcMain.handle('save-event-state', (_e, nextState) => {
  const cur = loadEventState();
  const safe = {
    ...cur,
    ...(nextState && typeof nextState === 'object' ? {
      wonHairId: Math.max(0, Math.floor(Number(nextState.wonHairId ?? cur.wonHairId) || 0)),
      wonEventId: typeof nextState.wonEventId === 'string' ? nextState.wonEventId.slice(0, 48) : cur.wonEventId,
      unlockedHairs: Array.isArray(nextState.unlockedHairs) ? Array.from(new Set(nextState.unlockedHairs.map(Number).filter(Number.isFinite))) : cur.unlockedHairs,
      unlockedOutfits: Array.isArray(nextState.unlockedOutfits) ? Array.from(new Set(nextState.unlockedOutfits.map(Number).filter(Number.isFinite))) : cur.unlockedOutfits,
      unlockedAccessories: Array.isArray(nextState.unlockedAccessories) ? Array.from(new Set(nextState.unlockedAccessories.map(Number).filter(Number.isFinite))) : cur.unlockedAccessories,
    } : {}),
  };
  saveJson(eventPath(), safe);
  return { ok: true, eventState: loadEventState() };
});

ipcMain.handle('studyfa-action', (_e, { action, lesson, finishPrevious } = {}) => executeStudyfaAction(action, { lesson, finishPrevious }));
ipcMain.handle('sync-social', (_e, routes) => runBackgroundSocialSync(routes || ['app', 'statistics', 'leaderboard', 'friends']));
ipcMain.handle('sync-group', () => runGroupSync());
ipcMain.handle('sync-park', () => runParkSync());
ipcMain.handle('cheer-friend', (_e, { name, cheer }) => runCheerFriend(name, cheer));
ipcMain.handle('show-studyfa', (_e, url) => { showStudyfaWindow(url || null); return { ok: true }; });
ipcMain.handle('focus-guard-snooze', (_e, { procName, minutes }) => { focusGuard.snoozeApp(procName, minutes || 10); return { ok: true }; });

ipcMain.handle('copy-text', (_e, text) => { clipboard.writeText(String(text || '')); return { ok: true }; });
ipcMain.handle('copy-image-dataurl', (_e, dataUrl) => {
  const img = nativeImage.createFromDataURL(dataUrl);
  clipboard.writeImage(img);
  return { ok: true };
});
ipcMain.handle('save-summary-image', async (_e, dataUrl) => {
  const img = nativeImage.createFromDataURL(dataUrl);
  const outDir = path.join(app.getPath('pictures'), 'Studyfa Island');
  fs.mkdirSync(outDir, { recursive: true });
  const fp = path.join(outDir, `studyfa-${todayKey()}.png`);
  fs.writeFileSync(fp, img.toPNG());
  await shell.showItemInFolder(fp);
  return { ok: true, path: fp };
});
async function renderLeaguePodiumImage({ template = 'gold', ratio = '4x5', action = 'preview', rows = null } = {}) {
  const cfg = loadConfig();
  let sourceRows = Array.isArray(rows) ? rows : null;
  if (!sourceRows) {
    const boardRes = await communitySync.fetchBoard(cfg.community);
    if (!boardRes?.ok) return { ok: false, message: 'اتصال به Google Sheet برقرار نشد' };
    sourceRows = boardRes.board || [];
  }
  const tightStr = (s) => String(s || '').replace(/[يی]/g, 'ی').replace(/[كک]/g, 'ک').replace(/ة/g, 'ه').replace(/[\u200c\u200f\u200e\u064b-\u065f\u0670\s]+/g, '').toLowerCase();
  const myTight = cfg.community?.isAbadiStudent ? tightStr(cfg.community?.displayName || '') : '';
  const localPhoto = myTight ? loadProfilePhotoDataUrl() : '';

  const podiumRefNowMs = Date.now();
  const abadiRows = sourceRows
    .filter((r) => r && Boolean(r.isAbadi || String(r.counselor || '').includes('ابدی')))
    .filter((r) => r.isToday === false || !isImpossibleTodayRow(r, podiumRefNowMs))
    .map((r) => {
      const rowIsToday = r.isToday !== false;
      const mins = rowIsToday ? Math.max(0, Math.round(Number(r.todayMinutes) || 0)) : 0;
      const lessonsText = rowIsToday ? String(r.lessonsText || '') : '';
      const isMe = Boolean(myTight && tightStr(r.displayName) === myTight);
      const safeRemote = isSafePhotoUrl(r.photoUrl, false) ? String(r.photoUrl).trim() : '';
      const topItem = parseLessonsMinutes(lessonsText, mins).items[0];
      return {
        displayName: String(r.displayName || 'دانش‌آموز').trim(),
        todayMinutes: mins,
        streakDays: Math.max(0, Math.round(Number(r.streakDays) || 0)),
        lessonsText,
        topLesson: topItem ? topItem.name : '',
        photoUrl: (isMe && localPhoto) ? localPhoto : safeRemote,
        isLocalPhoto: Boolean(isMe && localPhoto),
      };
    })
    .sort((a, b) => (b.todayMinutes - a.todayMinutes) || (b.streakDays - a.streakDays));

  const totalClassMinutes = abadiRows.reduce((s, r) => s + r.todayMinutes, 0);
  const topKing = computeSubjectKings(abadiRows)[0]?.lesson || '';
  const dateFa = new Date().toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const logoPath = path.join(__dirname, 'src', 'assets', 'icons', 'app.png');
  let logoDataUrl = '';
  try { logoDataUrl = `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`; } catch { /* ignore */ }
  const built = buildPodiumHtml({
    template,
    ratio,
    top3: abadiRows.slice(0, 3),
    totalClassMinutes,
    topKingLesson: topKing,
    dateFa,
    fontsDir: path.join(__dirname, 'src', 'assets', 'fonts'),
    logoPath,
    logoDataUrl,
  });

  // Render exact 1080×1350 or 1080×1920 regardless of host monitor height (prevents Windows 1392px clamp!)
  const win = new BrowserWindow({
    width: built.width,
    height: built.height,
    frame: false,
    useContentSize: true,
    enableLargerThanScreen: true,
    show: false,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, javascript: false },
  });
  let lastImg = null;
  const onPaint = (_e, _d, img) => { lastImg = img; };
  try {
    win.webContents.on('paint', onPaint);
    win.setContentSize(built.width, built.height);
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(built.html));
    await wait(520);
    let img = null;
    try {
      win.webContents.debugger.attach('1.3');
      const shot = await win.webContents.debugger.sendCommand('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: built.width, height: built.height, scale: 1 },
      });
      if (shot?.data) img = nativeImage.createFromBuffer(Buffer.from(shot.data, 'base64'));
    } catch { /* fallback to paint/capturePage */ }
    finally { try { if (win.webContents.debugger.isAttached()) win.webContents.debugger.detach(); } catch { /* ignore */ } }
    if (!img || img.isEmpty()) {
      if (typeof win.webContents.invalidate === 'function') win.webContents.invalidate();
      await wait(260);
      img = (lastImg && !lastImg.isEmpty()) ? lastImg : await win.webContents.capturePage();
    }
    if (!img || img.isEmpty()) return { ok: false, message: 'ساخت تصویر ناموفق بود' };
    if (action === 'copy') {
      clipboard.writeImage(img);
      return { ok: true, width: built.width, height: built.height, message: 'تصویر ۳ نفر برتر کپی شد!' };
    }
    if (action === 'save') {
      const outDir = path.join(app.getPath('pictures'), 'Studyfa Island');
      fs.mkdirSync(outDir, { recursive: true });
      const fp = path.join(outDir, `abadi-top3-${todayKey()}-${built.template}-${built.ratio}.png`);
      fs.writeFileSync(fp, img.toPNG());
      await shell.showItemInFolder(fp);
      return { ok: true, path: fp, width: built.width, height: built.height, message: 'تصویر با کیفیت اصلی ذخیره شد!' };
    }
    const prevImg = img.resize({ width: built.ratio === '9x16' ? 320 : 420 });
    return { ok: true, dataUrl: prevImg.toDataURL(), width: built.width, height: built.height, count: Math.min(3, abadiRows.length) };
  } catch (err) {
    return { ok: false, message: err.message || 'خطا در ساخت تصویر لیگ' };
  } finally {
    win.webContents.removeListener('paint', onPaint);
    if (!win.isDestroyed()) win.destroy();
  }
}
ipcMain.handle('render-league-podium', (_e, opts) => renderLeaguePodiumImage(opts || {}));
ipcMain.handle('open-ext-folder', async () => { await shell.openPath(EXT_DIR); return { ok: true, path: EXT_DIR }; });
ipcMain.handle('open-external', (_e, url) => { if (typeof url === 'string' && /^https?:\/\//i.test(url)) shell.openExternal(url); return { ok: true }; });

ipcMain.handle('voice-status', () => voiceManager.getStatus());
ipcMain.handle('voice-transcribe', (_e, { wavBytes, hint } = {}) => {
  if (!wavBytes) return { ok: true, text: '', silent: true };
  return voiceManager.transcribeWavBuffer(Buffer.from(wavBytes), hint || '');
});
ipcMain.handle('voice-download-pack', (_e, variant) => voiceManager.downloadModelPack((pct) => {
  if (islandWin && !islandWin.isDestroyed()) islandWin.webContents.send('voice-download-progress', pct);
}, typeof variant === 'string' ? variant : 'base'));
ipcMain.handle('voice-download-cancel', () => voiceManager.cancelDownload());
ipcMain.handle('voice-import-model', async () => {
  const res = await dialog.showOpenDialog(islandWin && !islandWin.isDestroyed() ? islandWin : undefined, {
    title: 'انتخاب فایل مدل صدای فارسی (ggml-base-q5_1.bin یا ggml-small-q5_1.bin)',
    filters: [{ name: 'Whisper GGML Model', extensions: ['bin'] }],
    properties: ['openFile'],
  });
  if (res.canceled || !res.filePaths?.[0]) return { ok: false, cancelled: true, status: await voiceManager.getStatus() };
  return voiceManager.importModelFile(res.filePaths[0]);
});
ipcMain.handle('open-mic-settings', async (_e, target = 'privacy') => {
  const allowed = target === 'sound' ? 'ms-settings:sound' : 'ms-settings:privacy-microphone';
  await shell.openExternal(allowed);
  return { ok: true };
});

ipcMain.handle('update-check', () => updateManager.checkNow());
ipcMain.handle('update-install', () => { updateManager.installNow(); return { ok: true }; });
ipcMain.handle('update-save-feed', (_e, feed) => { updateManager.saveFeedConfig(feed); updateManager.init(); return { ok: true }; });
ipcMain.handle('update-get-feed', () => updateManager.loadFeedConfig());
const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtMinFa = (m) => {
  const n = Math.max(0, Math.round(Number(m) || 0));
  const h = Math.floor(n / 60);
  const r = n % 60;
  const fa = (x) => String(x).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  if (h > 0 && r > 0) return `${fa(h)} ساعت و ${fa(r)} دقیقه`;
  if (h > 0) return `${fa(h)} ساعت`;
  return `${fa(r)} دقیقه`;
};

function fmtStampFa(raw) {
  const s = String(raw || '').trim();
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s.slice(0, 21);
  try {
    return d.toLocaleString('fa-IR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  } catch { return s.slice(0, 21); }
}

async function renderSinglePdf(title, subtitle, rows, showCounselorCol, filename, periodLabel = 'امروز') {
  const isTodayPdf = periodLabel === 'امروز';
  const refNowMs = Date.now();
  const badSet = new Set(isTodayPdf ? rows.filter((r) => isImpossibleTodayRow(r, refNowMs)) : []);
  const validRows = rows.filter((r) => !badSet.has(r));
  const totalMin = validRows.reduce((s, r) => s + (Number(r.todayMinutes) || 0), 0);
  const dateFa = new Date().toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const faNum = (x) => String(x ?? 0).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const fontUrl = `file:///${path.join(__dirname, 'src', 'assets', 'fonts', 'Vazirmatn-Regular.ttf').replace(/\\/g, '/')}`;
  const fontBoldUrl = `file:///${path.join(__dirname, 'src', 'assets', 'fonts', 'Vazirmatn-Bold.ttf').replace(/\\/g, '/')}`;
  const colSpan = showCounselorCol ? 8 : 7;
  const trs = rows.length
    ? rows.map((r, i) => {
      const bad = badSet.has(r);
      return `
      <tr class="${bad ? 'row-invalid' : ''}">
        <td class="num">${bad ? '⚠️' : faNum(i + 1)}</td>
        <td class="name">${escHtml(r.displayName || 'کاربر')}${bad ? '<br><span class="bad-badge">⚠️ داده غیرواقعی (نسخه قدیمی)</span>' : ''}</td>
        ${showCounselorCol ? `<td class="num">${escHtml(r.isAbadi ? 'آقای ابدی' : 'سایر')}</td>` : ''}
        <td class="time">${bad ? `<span class="bad-time">${escHtml(fmtMinFa(r.todayMinutes))}</span>` : escHtml(fmtMinFa(r.todayMinutes))}</td>
        <td class="lessons">${renderLessonsHtml(r.lessonsText, r.todayMinutes)}</td>
        <td class="num">${faNum(r.streakDays || 0)} روز</td>
        <td class="lg">${r.leagueName ? `${escHtml(r.leagueName)}${r.leagueRank ? `<br><span class="lg-rank">رتبه ${faNum(r.leagueRank)}</span>` : ''}` : (r.leagueRank ? `رتبه ${faNum(r.leagueRank)}` : '—')}</td>
        <td class="muted">${escHtml(fmtStampFa(r.updatedAt))}</td>
      </tr>`;
    }).join('')
    : `<tr><td colspan="${colSpan}" style="text-align:center;padding:24px;color:#64748b;">هنوز گزارشی ثبت نشده است.</td></tr>`;

  const kings = computeSubjectKings(validRows);
  const kingsHtml = kings.length
    ? `<div class="kings-box"><div class="kings-title">پادشاهان هر درس امروز</div><div class="kings-grid">${kings.map((k) => `<div class="king-chip"><b>${escHtml(k.lesson)}</b><span>${escHtml(k.name)}</span><em>${escHtml(fmtMinCompactFa(k.minutes))}</em></div>`).join('')}</div></div>`
    : '';
  const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><style>
    @font-face { font-family: Vazirmatn; src: url('${fontUrl}'); font-weight: 400; }
    @font-face { font-family: Vazirmatn; src: url('${fontBoldUrl}'); font-weight: 700; }
    body { font-family: Vazirmatn, Tahoma, sans-serif; margin: 28px; color: #0f172a; background: #ffffff; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #10b981; padding-bottom: 14px; margin-bottom: 18px; }
    h1 { margin: 0; font-size: 21px; font-weight: 700; color: #064e3b; }
    .sub { color: #475569; font-size: 12px; margin-top: 4px; }
    .kpis { display: flex; gap: 12px; margin-bottom: 14px; }
    .kpi { flex: 1; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 10px 14px; }
    .kpi span { display: block; font-size: 11px; color: #475569; }
    .kpi strong { font-size: 16px; color: #065f46; }
    .kings-box { background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; padding: 9px 12px; margin-bottom: 16px; }
    .kings-title { font-size: 11px; font-weight: 700; color: #92400e; margin-bottom: 6px; }
    .kings-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .king-chip { display: inline-flex; align-items: center; gap: 6px; background: #ffffff; border: 1px solid #fcd34d; border-radius: 999px; padding: 3px 9px; font-size: 10px; }
    .king-chip b { color: #92400e; }
    .king-chip span { color: #0f172a; font-weight: 700; }
    .king-chip em { font-style: normal; color: #047857; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th { background: #0f172a; color: #ffffff; padding: 9px 7px; text-align: right; font-weight: 700; }
    td { padding: 8px 7px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: center; width: 66px; }
    .name { font-weight: 700; }
    .time { font-weight: 700; color: #047857; white-space: nowrap; }
    .lessons { font-size: 10px; color: #0f172a; min-width: 195px; width: 225px; }
    .ls-list { display: flex; flex-direction: column; gap: 3px; }
    .ls-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 6px; padding: 3px 7px; }
    .ls-name { font-weight: 700; color: #0f172a; }
    .ls-time { font-weight: 700; color: #047857; white-space: nowrap; }
    .ls-rem { background: transparent; border-style: dashed; }
    .ls-rem .ls-name, .ls-rem .ls-time { color: #64748b; font-weight: 400; }
    .lesson-empty { color: #94a3b8; }
    .lg { white-space: nowrap; font-size: 10.5px; text-align: center; }
    .lg-rank { color: #64748b; font-size: 9.5px; }
    .muted { color: #64748b; font-size: 10px; text-align: center; white-space: nowrap; }
    .row-invalid td { background: #fff7ed !important; }
    .bad-badge { display: inline-block; margin-top: 2px; font-size: 9px; font-weight: 700; color: #c2410c; background: #ffedd5; border: 1px solid #fdba74; border-radius: 999px; padding: 1px 6px; }
    .bad-time { text-decoration: line-through; color: #c2410c; }
    .foot { margin-top: 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style></head><body>
    <div class="hdr">
      <div><h1>${escHtml(title)}</h1><div class="sub">${escHtml(subtitle)} • ${escHtml(dateFa)}</div></div>
      <div class="sub">Studyfa Island • @Arshnous</div>
    </div>
    <div class="kpis">
      <div class="kpi"><span>تعداد ثبت‌شده</span><strong>${badSet.size > 0 ? `${faNum(validRows.length)} معتبر (${faNum(badSet.size)} نامعتبر)` : `${faNum(rows.length)} نفر`}</strong></div>
      <div class="kpi"><span>مجموع مطالعه (${escHtml(periodLabel)})</span><strong>${escHtml(fmtMinFa(totalMin))}</strong></div>
      <div class="kpi"><span>نفر اول (${escHtml(periodLabel)})</span><strong>${escHtml(validRows[0]?.displayName || '—')}</strong></div>
    </div>
    ${kingsHtml}
    <table>
      <thead><tr><th class="num">رتبه</th><th>نام</th>${showCounselorCol ? '<th class="num">مشاور</th>' : ''}<th>مطالعه (${escHtml(periodLabel)})</th><th>درس‌ها و ساعت</th><th class="num">استریک</th><th>لیگ</th><th>آخرین آپدیت</th></tr></thead>
      <tbody>${trs}</tbody>
    </table>
    <div class="foot">تولید‌شده توسط Studyfa Island — ساخته‌شده توسط Arshnous</div>
  </body></html>`;

  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await wait(240);
    const pdfBuf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
    const outDir = path.join(app.getPath('pictures'), 'Studyfa Island');
    fs.mkdirSync(outDir, { recursive: true });
    const fp = path.join(outDir, filename);
    fs.writeFileSync(fp, pdfBuf);
    return fp;
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

function getBackupDir() {
  return path.join(app.getPath('pictures'), 'Studyfa Island', 'backups');
}

function createLocalBackup() {
  try {
    const dir = getBackupDir();
    fs.mkdirSync(dir, { recursive: true });
    const cfg = loadConfig();
    const payload = {
      schema: 'studyfa-island-backup-v1',
      version: app.getVersion(),
      savedAt: new Date().toISOString(),
      lessons: cfg.lessons || [],
      hiddenLessons: cfg.hiddenLessons || [],
      settings: cfg.settings || {},
      tasks: loadTasks(),
      quizState: loadQuizState(),
      calendarState: loadCalendarState(),
      eventState: loadEventState(),
      chkhEventState: loadChkhEventState(),
      syllabusState: loadSyllabusState(),
      stats: loadStats(),
    };
    const fp = path.join(dir, `studyfa-backup-${todayKey()}.json`);
    fs.writeFileSync(fp, JSON.stringify(payload, null, 2), 'utf8');
    // Keep last 14 daily backups so disk stays lean
    const files = fs.readdirSync(dir).filter((f) => /^studyfa-backup-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    while (files.length > 14) {
      const old = files.shift();
      try { fs.unlinkSync(path.join(dir, old)); } catch { /* ignore */ }
    }
    return { ok: true, path: fp, count: files.length };
  } catch (err) {
    return { ok: false, message: err.message || 'خطا در ساخت بکاپ' };
  }
}

async function restoreLocalBackup() {
  try {
    const pick = await dialog.showOpenDialog(islandWin && !islandWin.isDestroyed() ? islandWin : undefined, {
      title: 'انتخاب فایل پشتیبان Studyfa Island',
      defaultPath: getBackupDir(),
      properties: ['openFile'],
      filters: [{ name: 'Studyfa Backup JSON', extensions: ['json'] }],
    });
    if (pick.canceled || !pick.filePaths?.length) return { ok: false, canceled: true, message: 'لغو شد' };
    const data = JSON.parse(fs.readFileSync(pick.filePaths[0], 'utf8'));
    if (!data || typeof data !== 'object' || (!data.stats && !data.tasks && !data.settings)) {
      return { ok: false, message: 'فایل انتخاب‌شده معتبر نیست' };
    }
    if (data.stats && typeof data.stats.daily === 'object') saveJson(statsPath(), data.stats);
    if (Array.isArray(data.tasks)) saveJson(tasksPath(), data.tasks);
    if (data.quizState && typeof data.quizState === 'object') saveJson(quizPath(), data.quizState);
    if (data.calendarState && typeof data.calendarState === 'object') {
      saveJson(calendarPath(), {
        ...defaultCalendarState(),
        events: sanitizeCalendarEvents(data.calendarState.events),
        showOccasions: data.calendarState.showOccasions !== false,
        showReminders: data.calendarState.showReminders !== false,
      });
    }
    if (data.eventState && typeof data.eventState === 'object') {
      saveJson(eventPath(), { ...defaultEventState(), ...data.eventState });
    }
    if (data.syllabusState && typeof data.syllabusState === 'object') {
      saveJson(syllabusPath(), sanitizeSyllabusState(data.syllabusState));
    }
    if (data.chkhEventState && typeof data.chkhEventState === 'object') {
      saveJson(chkhEventPath(), data.chkhEventState);
    }
    const cur = loadConfig();
    const nextCfg = {
      ...cur,
      lessons: Array.isArray(data.lessons) && data.lessons.length ? data.lessons.filter(isCleanLesson) : cur.lessons,
      hiddenLessons: Array.isArray(data.hiddenLessons) ? data.hiddenLessons : (cur.hiddenLessons || []),
      settings: data.settings && typeof data.settings === 'object' ? { ...cur.settings, ...data.settings } : cur.settings,
    };
    saveJson(cfgPath(), nextCfg);
    if (islandWin && !islandWin.isDestroyed()) {
      islandWin.webContents.send('config-updated', nextCfg);
      pushPayload();
    }
    return { ok: true, message: 'آمار، درس‌ها و تسک‌ها با موفقیت بازیابی شدند!' };
  } catch (err) {
    return { ok: false, message: err.message || 'خطا در بازیابی فایل' };
  }
}

async function renderFocusPdfReport(rows, filename) {
  const faNum = (x) => String(x ?? 0).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const dateFa = new Date().toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const fontUrl = `file:///${path.join(__dirname, 'src', 'assets', 'fonts', 'Vazirmatn-Regular.ttf').replace(/\\/g, '/')}`;
  const fontBoldUrl = `file:///${path.join(__dirname, 'src', 'assets', 'fonts', 'Vazirmatn-Bold.ttf').replace(/\\/g, '/')}`;
  const consentedRows = rows.filter((r) => r.focusReport && r.focusReport.consented === true);
  const trs = rows.length
    ? rows.map((r, i) => {
      const fr = r.focusReport && r.focusReport.consented === true ? r.focusReport : null;
      if (!fr) {
        return `<tr><td class="num">${faNum(i + 1)}</td><td class="name">${escHtml(r.displayName || 'کاربر')}</td><td colspan="5" class="priv">رضایت ثبت نشده (خصوصی — پیش‌فرض خاموش)</td></tr>`;
      }
      const c = fr.cats || {};
      const chips = [
        ['استادیفا', Number(c.studyfa) || 0, '#047857'],
        ['ویدیو آموزشی', Number(c.video) || 0, '#2563eb'],
        ['PDF و جزوه', Number(c.pdf) || 0, '#7c3aed'],
        ['یادداشت/کد', Number(c.notes) || 0, '#0f766e'],
        ['غیرمطالعه', Number(c.other) || 0, '#dc2626'],
      ].filter(([, m]) => m > 0)
        .map(([lbl, m, col]) => `<span class="cat-chip" style="border-color:${col};color:${col}"><b>${lbl}:</b> ${faNum(m)}د</span>`).join('');
      return `<tr>
        <td class="num">${faNum(i + 1)}</td>
        <td class="name">${escHtml(r.displayName || 'کاربر')}</td>
        <td class="num score">${fr.score != null ? `${faNum(fr.score)}٪` : '—'}</td>
        <td class="num">${faNum(fr.distractions || 0)}</td>
        <td class="num">${faNum(fr.pauses || 0)}</td>
        <td class="num">${escHtml(fmtMinCompactFa(fr.longestMin || 0))}</td>
        <td class="cats">${chips || '<span class="priv">هنوز ثبت نشده</span>'}</td>
      </tr>`;
    }).join('')
    : `<tr><td colspan="7" style="text-align:center;padding:24px;color:#64748b;">هنوز دانش‌آموزی ثبت نشده است.</td></tr>`;

  const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><style>
    @font-face { font-family: Vazirmatn; src: url('${fontUrl}'); font-weight: 400; }
    @font-face { font-family: Vazirmatn; src: url('${fontBoldUrl}'); font-weight: 700; }
    body { font-family: Vazirmatn, Tahoma, sans-serif; margin: 28px; color: #0f172a; background: #fff; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #7c3aed; padding-bottom: 12px; margin-bottom: 16px; }
    h1 { margin: 0; font-size: 20px; font-weight: 700; color: #4c1d95; }
    .sub { color: #475569; font-size: 11.5px; margin-top: 4px; }
    .note { background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 10px; padding: 9px 12px; font-size: 10.5px; color: #4c1d95; margin-bottom: 14px; }
    .kpis { display: flex; gap: 12px; margin-bottom: 14px; }
    .kpi { flex: 1; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 14px; }
    .kpi span { display: block; font-size: 10.5px; color: #475569; }
    .kpi strong { font-size: 16px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #1e1b4b; color: #fff; padding: 8px 6px; text-align: right; }
    td { padding: 8px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: center; white-space: nowrap; }
    .score { font-weight: 700; color: #047857; }
    .name { font-weight: 700; }
    .priv { color: #64748b; font-style: italic; font-size: 10px; }
    .cats { min-width: 220px; }
    .cat-chip { display: inline-block; margin: 2px 3px 2px 0; padding: 2px 7px; border-radius: 999px; border: 1px solid #cbd5e1; font-size: 9.5px; background: #fff; white-space: nowrap; }
    .foot { margin-top: 22px; text-align: center; font-size: 10.5px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style></head><body>
    <div class="hdr">
      <div><h1>گزارش تمرکز و استفاده از برنامه‌های آموزشی (با رضایت دانش‌آموز)</h1><div class="sub">کلاس آقای ابدی • ${escHtml(dateFa)}</div></div>
      <div class="sub">Studyfa Island • @Arshnous</div>
    </div>
    <div class="note">این گزارش فقط برای دانش‌آموزانی نمایش داده می‌شود که خودشان گزینه «اشتراک‌گذاری گزارش تمرکز» را در تنظیمات روشن کرده‌اند. هیچ نام برنامه شخصی، عنوان پنجره، چت یا تاریخچه مرورگر ذخیره یا ارسال نمی‌شود.</div>
    <div class="kpis">
      <div class="kpi"><span>کل دانش‌آموزان آقای ابدی</span><strong>${faNum(rows.length)} نفر</strong></div>
      <div class="kpi"><span>با رضایت فعال</span><strong>${faNum(consentedRows.length)} نفر</strong></div>
    </div>
    <table>
      <thead><tr><th class="num">#</th><th>نام دانش‌آموز</th><th class="num">تمرکز</th><th class="num">خروج</th><th class="num">مکث</th><th class="num">طولانی‌ترین بلوک</th><th>دسته‌بندی زمان حین مطالعه</th></tr></thead>
      <tbody>${trs}</tbody>
    </table>
    <div class="foot">تولید‌شده توسط Studyfa Island — ساخته‌شده توسط Arshnous</div>
  </body></html>`;

  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } });
  try {
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await wait(240);
    const pdfBuf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
    const outDir = path.join(app.getPath('pictures'), 'Studyfa Island');
    fs.mkdirSync(outDir, { recursive: true });
    const fp = path.join(outDir, filename);
    fs.writeFileSync(fp, pdfBuf);
    return fp;
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

async function exportClassPdfReport(period = 'today') {
  const res = await communitySync.fetchBoard(loadConfig().community);
  if (!res?.ok) return { ok: false, message: 'اتصال به Google Sheet برقرار نشد — اینترنت را بررسی کن' };
  if (period === 'focus') {
    if (res.apiVersion && parseFloat(res.apiVersion) < 8.3) {
      return { ok: false, message: 'ابتدا نسخه جدید Code.gs v8.3 را روی Google Sheet Deploy کن!' };
    }
    const bToday = String(res.todayKey || '').trim() || todayKey();
    const abadiRows = (res.board || [])
      .filter((r) => Boolean(r.isAbadi))
      .map((r) => {
        const rowIsToday = typeof r.isToday === 'boolean' ? r.isToday : (!r.rowDate || String(r.rowDate).slice(0, 10) === bToday);
        return rowIsToday ? r : { ...r, isToday: false, todayMinutes: 0, lessonsText: '', isStudying: false, activeLesson: '' };
      })
      .sort((a, b) => (b.todayMinutes || 0) - (a.todayMinutes || 0));
    try {
      const fp = await renderFocusPdfReport(abadiRows, `focus-report-abadi-${todayKey()}.pdf`);
      await shell.showItemInFolder(fp);
      const cCnt = abadiRows.filter((r) => r.focusReport?.consented).length;
      return { ok: true, paths: [fp], message: `گزارش PDF تمرکز ذخیره شد (${cCnt} نفر از ${abadiRows.length} نفر رضایت فعال دارند)` };
    } catch (err) {
      return { ok: false, message: err.message || 'خطا در ساخت PDF تمرکز' };
    }
  }
  const p = period === 'yesterday' || period === 'week' ? period : 'today';
  const bTodayKey = String(res.todayKey || '').trim() || todayKey();
  let sourceRows = p === 'today'
    ? (res.board || []).map((r) => {
        const rowIsToday = typeof r.isToday === 'boolean' ? r.isToday : (!r.rowDate || String(r.rowDate).slice(0, 10) === bTodayKey);
        return rowIsToday ? r : { ...r, isToday: false, todayMinutes: 0, lessonsText: '', isStudying: false, activeLesson: '' };
      })
    : (res.board || []);
  let label = 'امروز';
  let slug = todayKey();
  let titleSuffix = '';
  if (p === 'yesterday') {
    if (!Array.isArray(res.yesterday)) {
      return { ok: false, message: 'ابتدا نسخه جدید Code.gs v8.0 را روی Google Sheet Deploy کن (۱۵ ثانیه!)' };
    }
    sourceRows = res.yesterday;
    label = 'دیروز';
    slug = `yesterday-${res.yesterdayKey || todayKey(-1)}`;
    titleSuffix = ' (دیروز)';
  } else if (p === 'week') {
    if (!Array.isArray(res.last7Days)) {
      return { ok: false, message: 'ابتدا نسخه جدید Code.gs v8.0 را روی Google Sheet Deploy کن (۱۵ ثانیه!)' };
    }
    sourceRows = res.last7Days;
    label = '۷ روز اخیر';
    slug = `week-${todayKey()}`;
    titleSuffix = ' (۷ روز اخیر)';
  }
  const allRows = sourceRows.slice().sort((a, b) => (b.todayMinutes || 0) - (a.todayMinutes || 0));
  const abadiRows = allRows.filter((r) => Boolean(r.isAbadi));
  try {
    const pAbadi = await renderSinglePdf(`گزارش دانش‌آموزان آقای ابدی${titleSuffix}`, `لیگ کلاسی آقای ابدی • ${label}`, abadiRows, false, `abadi-students-${slug}.pdf`, label);
    const pAll = await renderSinglePdf(`گزارش کل کاربران Studyfa Island${titleSuffix}`, `تمام کاربران ثبت‌شده • ${label}`, allRows, true, `all-users-${slug}.pdf`, label);
    await shell.showItemInFolder(pAbadi);
    return {
      ok: true,
      paths: [pAbadi, pAll],
      abadiCount: abadiRows.length,
      allCount: allRows.length,
      message: `۲ فایل PDF (${label}) ذخیره شد: آقای ابدی (${abadiRows.length} نفر) و کل (${allRows.length} نفر)`,
    };
  } catch (err) {
    return { ok: false, message: err.message || 'خطا در ساخت ۲ فایل PDF' };
  }
}

function checkAdminPassword(pw) {
  const hash = crypto.createHash('sha256').update(ADMIN_PIN_SALT + String(pw || ''), 'utf8').digest('hex');
  return hash === ADMIN_PIN_HASH;
}

ipcMain.handle('admin-unlock', (_e, pw) => {
  if (checkAdminPassword(pw)) {
    adminUnlocked = true;
    return { ok: true };
  }
  return { ok: false, message: 'رمز ادمین اشتباه است' };
});
ipcMain.handle('admin-lock', () => { adminUnlocked = false; return { ok: true }; });
ipcMain.handle('admin-cleanup-test', async () => {
  if (!adminUnlocked) return { ok: false, status: 'unauthorized', message: 'ابتدا با رمز ادمین وارد شو' };
  return communitySync.adminAction(loadConfig().community, 'cleanup_test', ADMIN_PIN_HASH);
});
ipcMain.handle('admin-set-broadcast', async (_e, text) => {
  if (!adminUnlocked) return { ok: false, status: 'unauthorized', message: 'ابتدا با رمز ادمین وارد شو' };
  return communitySync.adminAction(loadConfig().community, 'set_broadcast', ADMIN_PIN_HASH, { text: String(text || '').trim().slice(0, 180) });
});
ipcMain.handle('admin-set-class-events', async (_e, events) => {
  if (!adminUnlocked) return { ok: false, status: 'unauthorized', message: 'ابتدا با رمز ادمین وارد شو' };
  const clean = sanitizeCalendarEvents(events).slice(0, 60).map((ev) => ({
    id: ev.id,
    date: ev.date,
    title: ev.title,
    type: ev.type,
    time: ev.time,
    note: ev.note,
  }));
  return communitySync.adminAction(loadConfig().community, 'set_class_events', ADMIN_PIN_HASH, { events: clean });
});
ipcMain.handle('backup-now', () => createLocalBackup());
ipcMain.handle('backup-restore', () => restoreLocalBackup());
ipcMain.handle('backup-open-folder', async () => {
  const dir = getBackupDir();
  fs.mkdirSync(dir, { recursive: true });
  await shell.openPath(dir);
  return { ok: true, path: dir };
});

ipcMain.handle('community-sync-now', (_e, force = true) => {
  if (IS_BETA) return { ok: false, status: 'beta_blocked', message: 'نسخه BETA اجازه نوشتن روی شیت واقعی را ندارد (ایمن!)' };
  return runCommunitySync(Boolean(force));
});
ipcMain.handle('community-get-board', () => communitySync.fetchBoard(loadConfig().community));
ipcMain.handle('community-export-pdf', (_e, period = 'today') => {
  if (!adminUnlocked) return { ok: false, status: 'unauthorized', message: 'خروجی PDF فقط مخصوص ادمین (Arshnous) است' };
  return exportClassPdfReport(period);
});

ipcMain.handle('set-ignore-mouse', (_e, ignore) => {
  if (!islandWin || islandWin.isDestroyed()) return;
  try {
    if (ignore && !isIslandExpanded) islandWin.setIgnoreMouseEvents(true, { forward: true });
    else islandWin.setIgnoreMouseEvents(false);
  } catch { /* ignore */ }
});
ipcMain.handle('set-expanded', (_e, expanded, shouldFocus = false) => {
  isIslandExpanded = Boolean(expanded);
  if (!islandWin || islandWin.isDestroyed()) return;
  try {
    if (isIslandExpanded) {
      islandWin.setIgnoreMouseEvents(false);
      if (shouldFocus) { islandWin.show(); islandWin.focus(); }
    } else {
      islandWin.setIgnoreMouseEvents(true, { forward: true });
      if (isParkWide) { isParkWide = false; positionIsland(); }
      if (islandWin.isFocused()) islandWin.blur();
    }
  } catch { /* ignore */ }
});
ipcMain.handle('set-park-wide', (_e, wide) => {
  const next = Boolean(wide) && isIslandExpanded;
  if (next === isParkWide) return true;
  isParkWide = next;
  positionIsland();
  return true;
});
ipcMain.handle('quit-app', () => { isQuitting = true; app.quit(); });

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
app.on('second-instance', () => {
  if (updateBlocking) return focusMandatoryUpdate();
  islandWin.setIgnoreMouseEvents(false); islandWin.show(); islandWin.focus();
  islandWin.webContents.send('island-command', { type: 'open' });
});

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(() => {
  const allowPerm = (perm) => perm === 'media' || perm === 'audioCapture' || perm === 'notifications';
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(allowPerm(perm)));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => allowPerm(perm));
  // Track real HTTP status of Studyfa cheer API so UI NEVER lies about cheer success!
  const studyfaSession = session.fromPartition('persist:studyfa');
  studyfaSession.webRequest.onCompleted({ urls: ['https://studyfa.ir/api/v1/social/cheer*', 'https://*.studyfa.ir/api/v1/social/cheer*'] }, (details) => {
    if (details.method === 'POST') {
      lastCheerHttp = { status: details.statusCode, at: Date.now() };
    }
  });
  socialCache = { ...socialCache, ...loadJson(cachePath(), {}) };

  voiceManager = new VoiceManager(app.getPath('userData'));
  updateManager = new UpdateManager(
    app.getPath('userData'),
    (status) => {
      if (status.state === 'downloading' || status.state === 'ready') {
        updateBlocking = true;
        focusMandatoryUpdate();
      } else if (islandWin && !islandWin.isDestroyed()) {
        islandWin.webContents.send('update-status', status);
      }
    },
    () => { isQuitting = true; }
  );
  updateManager.init();
  communitySync = new CommunitySync();

  bridgeServer = new BridgeServer((snap) => {
    if (loadConfig().settings.connectionMode === 'chrome') handleIncomingState(snap, 'chrome');
  });
  if (!IS_BETA) bridgeServer.start();

  focusGuard = new FocusGuard(({ procName, lower, title }) => {
    const cfg = loadConfig();
    if (!liveState.timerRunning || cfg.settings.focusGuardMode === 'off') return;
    const wl = (cfg.settings.whitelistApps || []).map((w) => w.toLowerCase().trim());
    if (wl.some((w) => w && lower.includes(w))) return;
    // Also skip if user already snoozed gently for 10 min
    if (cfg.settings.focusGuardMode === 'gentle') {
      focusGuard.snoozeApp(lower, 10);
    }
    recordFocusEvent('distraction');
    pushPayload();
    if (islandWin && !islandWin.isDestroyed()) {
      islandWin.setIgnoreMouseEvents(false);
      islandWin.show();
      islandWin.webContents.send('focus-guard-alert', {
        procName,
        title: title.slice(0, 60),
        lesson: liveState.activeLesson || 'درس',
      });
    }
  }, (lowerProc) => {
    const now = Date.now();
    const cat = classifyStudyCategory(lowerProc);
    const dtSec = lastFgSampleAt > 0 ? Math.min(5, Math.max(0, (now - lastFgSampleAt) / 1000)) : 0;
    lastFgSampleAt = now;
    currentFgCategory = cat;
    if (liveState.timerRunning && !liveState.timerPaused && dtSec >= 0.8) {
      recordFocusCategorySeconds(dtSec, cat);
    }
  });
  focusGuard.start();

  const cfg = loadConfig();
  if (cfg.settings.connectionMode === 'embedded') {
    createStudyfaWindow(!cfg.settings.keepStudyfaHiddenOnStart && cfg.onboardingDone);
  }
  createIslandWindow();
  createTray();
  registerHotkeys();
  startPolling();

  // Automatic daily local backup (keeps last 14 days silently inside Pictures/Studyfa Island/backups)
  setTimeout(() => createLocalBackup(), 15000);
  // Mandatory auto-update check immediately (2s after launch) and every 3 minutes!
  setTimeout(() => { if (updateManager.loadFeedConfig()) updateManager.checkNow(); }, 2000);
  if (updateTimer) clearInterval(updateTimer);
  updateTimer = setInterval(() => { if (updateManager.loadFeedConfig()) updateManager.checkNow(); }, 3 * 60 * 1000);
});

app.on('before-quit', () => {
  isQuitting = true;
  if (pollTimer) clearInterval(pollTimer);
  if (socialTimer) clearInterval(socialTimer);
  if (communityTimer) clearInterval(communityTimer);
  if (updateTimer) clearInterval(updateTimer);
  globalShortcut.unregisterAll();
  if (bridgeServer) bridgeServer.stop();
  if (focusGuard) focusGuard.stop();
});

app.on('window-all-closed', (e) => { if (!isQuitting) e.preventDefault(); });
