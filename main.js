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

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const STUDYFA_APP_URL = 'https://studyfa.ir/app';
const STUDYFA_TIMER_URL = 'https://studyfa.ir/timer';
const STUDYFA_LEADERBOARD_URL = 'https://studyfa.ir/leaderboard';
const STUDYFA_FRIENDS_URL = 'https://studyfa.ir/friends';
const STUDYFA_GROUPS_URL = 'https://studyfa.ir/groups';
const ADMIN_PIN_SALT = 'studyfa-abadi-v6::';
const ADMIN_PIN_HASH = 'e8ab33a2805241d7886737cff8eb726a4fba00fc0a130f5bf428a327e5e435cf';
let adminUnlocked = false;
const STUDYFA_PWA_ID = 'ojjaefegnehboiecdpnehjhnlkeicjfh';
const CHROME_PROXY_EXE = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome_proxy.exe';
const CHROME_EXE = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const ISLAND_W = 600;
const ISLAND_H = 680;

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
  streakDays: 0,
  recordText: '',
  recordSeconds: 0,
  league: null,
  friends: [],
  group: null,
  myGroups: [],
  lastSocialSyncAt: 0,
};

let lastVerificationFlag = false;
let lastTickAt = Date.now();
let continuousStudySec = 0;
let breakAlertSentForBlock = 0;

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}
app.setAppUserModelId('com.arshnous.studyfa-island');

// ---------------------------------------------------------------------------
// Config / Tasks / Stats Persistence
// ---------------------------------------------------------------------------
const cfgPath = () => path.join(app.getPath('userData'), 'config.json');
const statsPath = () => path.join(app.getPath('userData'), 'stats.json');
const tasksPath = () => path.join(app.getPath('userData'), 'tasks.json');
const cachePath = () => path.join(app.getPath('userData'), 'social-cache.json');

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
    settings: {
      theme: 'obsidian', // 'obsidian' (B+ default) | 'sage' (A) | 'cozy' (C)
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
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}
function saveJson(p, val) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(val, null, 2), 'utf8');
}

const JUNK_LESSONS = new Set(['مدیریت', 'افزودن', 'روشن کلاسیک', 'جنگل', 'تمرکز تیره', 'مطالعه شبانه', 'ساده', 'پوسته', 'انتخاب موضوع', 'حالت ضبط', 'حالت تمرکز']);
function isCleanLesson(l) {
  const s = String(l || '').trim();
  if (!s || s.length < 2) return false;
  if (JUNK_LESSONS.has(s)) return false;
  if (s.includes('دوستان') || s.includes('دنبال')) return false;
  return true;
}

function loadConfig() {
  const def = defaultConfig();
  const parsed = loadJson(cfgPath(), null);
  if (!parsed) { saveJson(cfgPath(), def); return def; }
  const cleanedLessons = Array.isArray(parsed.lessons)
    ? parsed.lessons.filter(isCleanLesson)
    : def.lessons;
  const upgradedClassPolicy = Number(parsed.community?.classPolicyVersion || 0) < 1;
  const upgradedCounselorPolicy = Number(parsed.community?.counselorPolicyVersion || 0) < 1;
  return {
    ...def,
    ...parsed,
    lessons: cleanedLessons.length > 0 ? cleanedLessons : def.lessons,
    settings: {
      ...def.settings,
      ...(parsed.settings || {}),
      whitelistApps: Array.isArray(parsed.settings?.whitelistApps) ? parsed.settings.whitelistApps : def.settings.whitelistApps,
    },
    community: {
      ...def.community,
      ...(parsed.community || {}),
      enabled: upgradedClassPolicy ? true : Boolean(parsed.community?.enabled),
      classPolicyVersion: 1,
      counselorPolicyVersion: 1,
      counselorCheckDone: upgradedCounselorPolicy ? false : Boolean(parsed.community?.counselorCheckDone),
      isAbadiStudent: upgradedCounselorPolicy ? false : Boolean(parsed.community?.isAbadiStudent),
      lastSentAt: upgradedCounselorPolicy ? 0 : Number(parsed.community?.lastSentAt || 0),
      deviceId: parsed.community?.deviceId || def.community.deviceId,
    },
    studyfaWindowBounds: { ...def.studyfaWindowBounds, ...(parsed.studyfaWindowBounds || {}) },
  };
}

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function loadStats() {
  const s = loadJson(statsPath(), { daily: {} });
  return s && typeof s.daily === 'object' ? s : { daily: {} };
}

function recordStudySeconds(seconds, lessonName = '', isNewSession = false) {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  if (sec <= 0 && !isNewSession) return;
  const st = loadStats();
  const key = todayKey();
  if (!st.daily[key]) st.daily[key] = { totalSeconds: 0, byLesson: {}, sessions: 0 };
  st.daily[key].totalSeconds += sec;
  const lesson = String(lessonName || 'مطالعه آزاد').trim() || 'مطالعه آزاد';
  st.daily[key].byLesson[lesson] = (st.daily[key].byLesson[lesson] || 0) + sec;
  if (isNewSession) st.daily[key].sessions += 1;
  saveJson(statsPath(), st);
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
  const key = todayKey();
  const today = st.daily[key] || { totalSeconds: 0, byLesson: {}, sessions: 0 };
  // Prefer real server-verified today seconds when higher!
  const effectiveToday = Math.max(today.totalSeconds, socialCache.todaySeconds || 0);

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

  const out = {
    todayKey: key,
    totalSeconds: effectiveToday,
    localTodaySeconds: today.totalSeconds,
    byLesson: today.byLesson,
    sessions: today.sessions,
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

// ---------------------------------------------------------------------------
// Island Window Positioning & Broadcast
// ---------------------------------------------------------------------------
function positionIsland() {
  if (!islandWin || islandWin.isDestroyed()) return;
  const cfg = loadConfig();
  const pos = cfg.settings.position || 'top-center';
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
  let posX = Math.round(x + (width - ISLAND_W) / 2);
  let posY = y;
  if (pos === 'top-right') { posX = x + width - ISLAND_W; posY = y; }
  else if (pos === 'top-left') { posX = x; posY = y; }
  else if (pos === 'bottom-right') { posX = x + width - ISLAND_W; posY = y + height - ISLAND_H; }
  islandWin.setBounds({ x: posX, y: posY, width: ISLAND_W, height: ISLAND_H });
}

function pushPayload() {
  if (!islandWin || islandWin.isDestroyed()) return;
  islandWin.webContents.send('studyfa-state', {
    state: liveState,
    social: socialCache,
    stats: getStatsSummary(),
  });
}

function handleIncomingState(next, source) {
  const now = Date.now();
  const dtSec = Math.min(5, Math.max(0, (now - lastTickAt) / 1000));
  lastTickAt = now;

  if (next.timerRunning && !next.needsVerification) {
    continuousStudySec += dtSec;
    if (dtSec >= 0.8) recordStudySeconds(dtSec, next.activeLesson || 'مطالعه آزاد', false);
  } else if (!next.timerRunning && !next.timerPaused) {
    continuousStudySec = 0;
    breakAlertSentForBlock = 0;
  }

  // Harvest real appStats / league / friends if present in snapshot
  let cacheChanged = false;
  if (next.appStats) {
    if (next.appStats.userName) { socialCache.userName = next.appStats.userName; cacheChanged = true; }
    if (next.appStats.todaySeconds > 0) { socialCache.todaySeconds = next.appStats.todaySeconds; socialCache.todayText = next.appStats.todayText; cacheChanged = true; }
    if (next.appStats.streakDays > 0) { socialCache.streakDays = next.appStats.streakDays; cacheChanged = true; }
    if (next.appStats.recordSeconds > 0) { socialCache.recordSeconds = next.appStats.recordSeconds; socialCache.recordText = next.appStats.recordText; cacheChanged = true; }
    if (Array.isArray(next.appStats.recentLessons) && next.appStats.recentLessons.length > 0) {
      mergeLessons(next.appStats.recentLessons);
    }
  }
  if (next.league && (next.league.myRank > 0 || next.league.leagueName)) {
    socialCache.league = next.league;
    cacheChanged = true;
  }
  if (Array.isArray(next.friends) && next.friends.length > 0) {
    socialCache.friends = next.friends;
    cacheChanged = true;
  }
  if (next.group && next.group.name) {
    socialCache.group = next.group;
    cacheChanged = true;
  }
  if (Array.isArray(next.myGroups) && next.myGroups.length > 0) {
    socialCache.myGroups = next.myGroups;
    cacheChanged = true;
  }
  if (cacheChanged) {
    socialCache.lastSocialSyncAt = Date.now();
    saveJson(cachePath(), socialCache);
  }
  if (Array.isArray(next.lessons) && next.lessons.length > 0) mergeLessons(next.lessons);

  liveState = {
    connected: Boolean(next.connected),
    source,
    pageType: next.pageType || 'unknown',
    lessons: Array.isArray(next.lessons) && next.lessons.length > 0 ? next.lessons : liveState.lessons,
    timerRunning: Boolean(next.timerRunning),
    timerPaused: Boolean(next.timerPaused),
    timerText: next.timerText && next.timerText !== '00:00:00' ? next.timerText : (next.timerRunning || next.timerPaused ? liveState.timerText : '00:00:00'),
    activeLesson: next.activeLesson || (next.timerRunning || next.timerPaused ? liveState.activeLesson : ''),
    needsVerification: Boolean(next.needsVerification),
  };

  // Presence / Math Verification Guard (100% honest — NEVER auto-answers!)
  const cfg = loadConfig();
  if (liveState.needsVerification && !lastVerificationFlag && cfg.settings.verificationAlert) {
    if (source === 'embedded' && studyfaWin && !studyfaWin.isDestroyed()) {
      studyfaWin.show();
      studyfaWin.setAlwaysOnTop(true, 'floating');
      studyfaWin.focus();
      setTimeout(() => { if (studyfaWin && !studyfaWin.isDestroyed()) studyfaWin.setAlwaysOnTop(false); }, 3500);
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
      islandWin.webContents.send('island-alert', {
        type: 'verification',
        title: 'سؤال تأیید حضور استادیفا!',
        desc: 'تا ۳ دقیقه وقت داری خودت جواب بدی تا تایمر متوقف نشه',
      });
    }
  }
  lastVerificationFlag = liveState.needsVerification;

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
  const seen = new Set(cfg.lessons.map((l) => l.trim()));
  let changed = false;
  for (const raw of list) {
    const clean = String(raw || '').trim();
    if (isCleanLesson(clean) && !seen.has(clean)) {
      cfg.lessons.unshift(clean);
      seen.add(clean);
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
    title: 'Studyfa Island — استادیفا (Arshnous)',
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

  studyfaWin.webContents.on('did-finish-load', () => injectDriver(studyfaWin.webContents));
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

async function runBackgroundSocialSync(routes = ['app', 'leaderboard', 'friends']) {
  const cfg = loadConfig();
  if (cfg.settings.connectionMode !== 'embedded' || syncBusy) return socialCache;
  syncBusy = true;
  try {
    const win = getSyncWindow();
    const map = { app: STUDYFA_APP_URL, leaderboard: STUDYFA_LEADERBOARD_URL, friends: STUDYFA_FRIENDS_URL };
    for (const r of routes) {
      if (isQuitting) break;
      await win.loadURL(map[r]);
      await wait(r === 'leaderboard' ? 5200 : 3800);
      await injectDriver(win.webContents);
      const snap = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.snapshot()`, true).catch(() => null);
      if (snap && snap.pageType !== 'login') {
        handleIncomingState({ ...snap, connected: true }, 'embedded');
      }
    }
  } catch { /* ignore */ }
  finally { syncBusy = false; }
  return socialCache;
}

let lastCheerHttp = { status: 0, at: 0 };

async function runGroupSync() {
  const cfg = loadConfig();
  if (cfg.settings.connectionMode !== 'embedded') return socialCache.group;
  const waitUntil = Date.now() + 9000;
  while (syncBusy && Date.now() < waitUntil) await wait(200);
  if (syncBusy) return socialCache.group;
  syncBusy = true;
  try {
    const win = getSyncWindow();
    let targetUrl = socialCache.group?.url || socialCache.myGroups?.[0]?.url || '';
    if (!targetUrl) {
      await win.loadURL(STUDYFA_GROUPS_URL);
      for (let i = 0; i < 16; i++) {
        await wait(600);
        const ready = await win.webContents.executeJavaScript(`document.querySelectorAll('a[href*="/groups/"]').length`, true).catch(() => 0);
        if (ready > 0) { await wait(500); break; }
      }
      await injectDriver(win.webContents);
      const listRes = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.runAction({ action: 'list_my_groups' })`, true).catch(() => null);
      if (listRes?.myGroups?.length) {
        socialCache.myGroups = listRes.myGroups;
        targetUrl = listRes.myGroups[0].url;
        saveJson(cachePath(), socialCache);
      }
    }
    if (targetUrl) {
      await win.loadURL(targetUrl);
      for (let i = 0; i < 16; i++) {
        await wait(600);
        const h1 = await win.webContents.executeJavaScript(`(document.querySelector('main h1')?.innerText || '').trim()`, true).catch(() => '');
        if (h1 && !h1.includes('بارگذاری')) { await wait(600); break; }
      }
      await injectDriver(win.webContents);
      const grpRes = await win.webContents.executeJavaScript(`window.__studyfaIslandDriver?.runAction({ action: 'read_group_room' })`, true).catch(() => null);
      if (grpRes?.group?.name) {
        socialCache.group = grpRes.group;
        socialCache.lastSocialSyncAt = Date.now();
        saveJson(cachePath(), socialCache);
        pushPayload();
      }
    }
  } catch { /* ignore */ }
  finally { syncBusy = false; }
  return socialCache.group;
}

async function runCheerFriend(friendName, cheerTitle) {
  const cfg = loadConfig();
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
  win.show();
  win.focus();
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
    const res = await wc.executeJavaScript(
      `window.__studyfaIslandDriver ? window.__studyfaIslandDriver.runAction(${JSON.stringify({ action, ...payload })}) : { ok: false, message: 'صفحه آماده نیست' }`,
      true
    );
    if (res?.status === 'needs_login' || res?.status === 'needs_user_verification' || res?.status === 'start_button_not_found') {
      win.show(); win.focus();
    }
    if (res?.ok && (action === 'finish_session' || action === 'switch_lesson' || action === 'start_timer' || action === 'pause_timer' || action === 'resume_timer')) {
      if (action === 'finish_session' || action === 'switch_lesson') {
        recordStudySeconds(0, res.finishedLesson || liveState.activeLesson || '', true);
      }
      if (action === 'finish_session') { continuousStudySec = 0; breakAlertSentForBlock = 0; }
      runCommunitySync(action === 'finish_session');
    }
    const snap = await wc.executeJavaScript(`window.__studyfaIslandDriver?.snapshot()`, true).catch(() => null);
    if (snap) handleIncomingState({ ...snap, connected: true }, 'embedded');
    return res;
  } catch (err) {
    return { ok: false, message: err.message || 'خطا در اجرای دستور' };
  }
}

async function runCommunitySync(force = false) {
  if (!communitySync) return { ok: false, status: 'not_ready', message: 'آماده نیست' };
  const cfg = loadConfig();
  if (!cfg.community?.enabled) return { ok: false, status: 'disabled', message: 'اشتراک‌گذاری آمار خاموش است' };
  const res = await communitySync.syncNow({
    communityCfg: cfg.community,
    stats: getStatsSummary(),
    social: socialCache,
    appVersion: app.getVersion(),
    force,
  });
  if (res?.ok && res.lastSentAt) {
    cfg.community.lastSentAt = res.lastSentAt;
    saveJson(cfgPath(), cfg);
  }
  return res;
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    const cfg = loadConfig();
    if (cfg.settings.connectionMode === 'chrome') {
      handleIncomingState(bridgeServer.getSnapshot(), 'chrome');
      return;
    }
    if (!studyfaWin || studyfaWin.isDestroyed()) return;
    try {
      await injectDriver(studyfaWin.webContents);
      const snap = await studyfaWin.webContents.executeJavaScript(`window.__studyfaIslandDriver?.snapshot()`, true);
      if (snap) handleIncomingState({ ...snap, connected: true }, 'embedded');
    } catch { /* ignore */ }
  }, 1500);

  if (socialTimer) clearInterval(socialTimer);
  // First background sync shortly after launch, then every 4 minutes
  setTimeout(() => runBackgroundSocialSync(['app', 'leaderboard', 'friends']), 6500);
  socialTimer = setInterval(() => runBackgroundSocialSync(['app', 'leaderboard', 'friends']), 4 * 60 * 1000);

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
    const needsCounselor = !cfg.community?.counselorCheckDone || Number(cfg.community?.counselorPolicyVersion || 0) < 1;
    const needsGuide = needsCounselor || !cfg.onboardingDone || Number(cfg.onboardingVersion || 0) < ONBOARDING_VERSION;
    if (needsGuide || process.argv.includes('--open')) {
      islandWin.setIgnoreMouseEvents(false);
      islandWin.show();
      islandWin.focus();
    } else {
      islandWin.showInactive();
    }
  });
  islandWin.on('close', (e) => { if (!isQuitting) { e.preventDefault(); islandWin.webContents.send('island-command', { type: 'collapse' }); } });
  screen.on('display-metrics-changed', positionIsland);
  screen.on('display-added', positionIsland);
  screen.on('display-removed', positionIsland);
}

function registerHotkeys() {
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
  tray.setToolTip('Studyfa Island v6.0.0 — ساخته‌شده توسط Arshnous');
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
  voice: await voiceManager.getStatus(),
  update: updateManager.status,
  communityConfigured: Boolean(DEFAULT_COMMUNITY_ENDPOINT),
  extDir: EXT_DIR,
  version: app.getVersion(),
}));

ipcMain.handle('save-config', (_e, nextCfg) => {
  const prev = loadConfig();
  const merged = {
    ...prev,
    ...nextCfg,
    community: {
      ...prev.community,
      ...(nextCfg?.community || {}),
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

ipcMain.handle('studyfa-action', (_e, { action, lesson, finishPrevious } = {}) => executeStudyfaAction(action, { lesson, finishPrevious }));
ipcMain.handle('sync-social', (_e, routes) => runBackgroundSocialSync(routes || ['app', 'leaderboard', 'friends']));
ipcMain.handle('sync-group', () => runGroupSync());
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
ipcMain.handle('open-ext-folder', async () => { await shell.openPath(EXT_DIR); return { ok: true, path: EXT_DIR }; });
ipcMain.handle('open-external', (_e, url) => { if (typeof url === 'string' && /^https?:\/\//i.test(url)) shell.openExternal(url); return { ok: true }; });

ipcMain.handle('voice-status', () => voiceManager.getStatus());
ipcMain.handle('voice-transcribe', (_e, { wavBytes, hint }) => voiceManager.transcribeWavBuffer(Buffer.from(wavBytes), hint || ''));
ipcMain.handle('voice-download-pack', () => voiceManager.downloadModelPack((pct) => {
  if (islandWin && !islandWin.isDestroyed()) islandWin.webContents.send('voice-download-progress', pct);
}));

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

async function renderSinglePdf(title, subtitle, rows, showCounselorCol, filename) {
  const totalMin = rows.reduce((s, r) => s + (Number(r.todayMinutes) || 0), 0);
  const dateFa = new Date().toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
  const faNum = (x) => String(x ?? 0).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const fontUrl = `file:///${path.join(__dirname, 'src', 'assets', 'fonts', 'Vazirmatn-Regular.ttf').replace(/\\/g, '/')}`;
  const fontBoldUrl = `file:///${path.join(__dirname, 'src', 'assets', 'fonts', 'Vazirmatn-Bold.ttf').replace(/\\/g, '/')}`;
  const colSpan = showCounselorCol ? 8 : 7;
  const trs = rows.length
    ? rows.map((r, i) => `
      <tr>
        <td class="num">${faNum(i + 1)}</td>
        <td class="name">${escHtml(r.displayName || 'کاربر')}</td>
        ${showCounselorCol ? `<td class="num">${escHtml(r.isAbadi ? 'آقای ابدی' : 'سایر')}</td>` : ''}
        <td class="time">${escHtml(fmtMinFa(r.todayMinutes))}</td>
        <td class="lessons">${escHtml(r.lessonsText || '—')}</td>
        <td class="num">${faNum(r.streakDays || 0)} روز</td>
        <td>${escHtml([r.leagueName, r.leagueRank ? `رتبه ${faNum(r.leagueRank)}` : ''].filter(Boolean).join(' • ') || '—')}</td>
        <td class="muted">${escHtml(String(r.updatedAt || '').slice(0, 21))}</td>
      </tr>`).join('')
    : `<tr><td colspan="${colSpan}" style="text-align:center;padding:24px;color:#64748b;">هنوز گزارشی ثبت نشده است.</td></tr>`;

  const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><style>
    @font-face { font-family: Vazirmatn; src: url('${fontUrl}'); font-weight: 400; }
    @font-face { font-family: Vazirmatn; src: url('${fontBoldUrl}'); font-weight: 700; }
    body { font-family: Vazirmatn, Tahoma, sans-serif; margin: 28px; color: #0f172a; background: #ffffff; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #10b981; padding-bottom: 14px; margin-bottom: 18px; }
    h1 { margin: 0; font-size: 21px; font-weight: 700; color: #064e3b; }
    .sub { color: #475569; font-size: 12px; margin-top: 4px; }
    .kpis { display: flex; gap: 12px; margin-bottom: 18px; }
    .kpi { flex: 1; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 10px 14px; }
    .kpi span { display: block; font-size: 11px; color: #475569; }
    .kpi strong { font-size: 16px; color: #065f46; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th { background: #0f172a; color: #ffffff; padding: 9px 7px; text-align: right; font-weight: 700; }
    td { padding: 8px 7px; border-bottom: 1px solid #e2e8f0; }
    tr:nth-child(even) td { background: #f8fafc; }
    .num { text-align: center; width: 66px; }
    .name { font-weight: 700; }
    .time { font-weight: 700; color: #047857; }
    .lessons { font-size: 10px; color: #334155; max-width: 170px; }
    .muted { color: #64748b; font-size: 10px; direction: ltr; text-align: left; }
    .foot { margin-top: 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style></head><body>
    <div class="hdr">
      <div><h1>${escHtml(title)}</h1><div class="sub">${escHtml(subtitle)} • ${escHtml(dateFa)}</div></div>
      <div class="sub">Studyfa Island • @Arshnous</div>
    </div>
    <div class="kpis">
      <div class="kpi"><span>تعداد ثبت‌شده</span><strong>${faNum(rows.length)} نفر</strong></div>
      <div class="kpi"><span>مجموع مطالعه امروز</span><strong>${escHtml(fmtMinFa(totalMin))}</strong></div>
      <div class="kpi"><span>نفر اول امروز</span><strong>${escHtml(rows[0]?.displayName || '—')}</strong></div>
    </div>
    <table>
      <thead><tr><th class="num">رتبه</th><th>نام</th>${showCounselorCol ? '<th class="num">مشاور</th>' : ''}<th>مطالعه امروز</th><th>درس‌های امروز</th><th class="num">استریک</th><th>لیگ</th><th>آخرین آپدیت</th></tr></thead>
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

async function exportClassPdfReport() {
  const res = await communitySync.fetchBoard(loadConfig().community);
  if (!res?.ok) return { ok: false, message: 'اتصال به Google Sheet برقرار نشد — اینترنت را بررسی کن' };
  const allRows = (res.board || []).slice().sort((a, b) => (b.todayMinutes || 0) - (a.todayMinutes || 0));
  const abadiRows = allRows.filter((r) => Boolean(r.isAbadi));
  const dk = todayKey();
  try {
    const pAbadi = await renderSinglePdf('گزارش دانش‌آموزان آقای ابدی', 'لیگ کلاسی آقای ابدی', abadiRows, false, `abadi-students-${dk}.pdf`);
    const pAll = await renderSinglePdf('گزارش کل کاربران Studyfa Island', 'تمام کاربران ثبت‌شده', allRows, true, `all-users-${dk}.pdf`);
    await shell.showItemInFolder(pAbadi);
    return {
      ok: true,
      paths: [pAbadi, pAll],
      abadiCount: abadiRows.length,
      allCount: allRows.length,
      message: `۲ فایل PDF ذخیره شد: آقای ابدی (${abadiRows.length} نفر) و کل کاربران (${allRows.length} نفر)`,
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

ipcMain.handle('community-sync-now', (_e, force = true) => runCommunitySync(Boolean(force)));
ipcMain.handle('community-get-board', () => communitySync.fetchBoard(loadConfig().community));
ipcMain.handle('community-export-pdf', () => {
  if (!adminUnlocked) return { ok: false, status: 'unauthorized', message: 'خروجی PDF فقط مخصوص ادمین (Arshnous) است' };
  return exportClassPdfReport();
});

ipcMain.handle('set-ignore-mouse', (_e, ignore) => {
  if (!islandWin || islandWin.isDestroyed()) return;
  if (ignore && !isIslandExpanded) islandWin.setIgnoreMouseEvents(true, { forward: true });
  else if (!ignore) islandWin.setIgnoreMouseEvents(false);
});
ipcMain.handle('set-expanded', (_e, expanded, shouldFocus = false) => {
  isIslandExpanded = Boolean(expanded);
  if (!islandWin || islandWin.isDestroyed()) return;
  if (isIslandExpanded) {
    islandWin.setIgnoreMouseEvents(false);
    if (shouldFocus) { islandWin.show(); islandWin.focus(); }
  } else {
    islandWin.setIgnoreMouseEvents(true, { forward: true });
    if (islandWin.isFocused()) islandWin.blur();
  }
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

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media' || perm === 'audioCapture' || perm === 'notifications'));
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
  bridgeServer.start();

  focusGuard = new FocusGuard(({ procName, lower, title }) => {
    const cfg = loadConfig();
    if (!liveState.timerRunning || cfg.settings.focusGuardMode === 'off') return;
    const wl = (cfg.settings.whitelistApps || []).map((w) => w.toLowerCase().trim());
    if (wl.some((w) => w && lower.includes(w))) return;
    // Also skip if user already snoozed gently for 10 min
    if (cfg.settings.focusGuardMode === 'gentle') {
      focusGuard.snoozeApp(lower, 10);
    }
    if (islandWin && !islandWin.isDestroyed()) {
      islandWin.setIgnoreMouseEvents(false);
      islandWin.show();
      islandWin.webContents.send('focus-guard-alert', {
        procName,
        title: title.slice(0, 60),
        lesson: liveState.activeLesson || 'درس',
      });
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
