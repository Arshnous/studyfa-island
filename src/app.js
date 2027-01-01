(() => {
  const soundscapes = new window.FocusSoundscapes();

  let config = { onboardingDone: true, lessons: [], settings: { theme: 'obsidian', autoTheme: false, themeRotateMinutes: 0, dayTheme: 'arctic', nightTheme: 'obsidian', zenMode: false, parkFriendAliases: {}, examTitle: 'کنکور', examDate: '', glassOpacity: 0.92, ambientVisuals: true, cardTemplate: 'emerald', podiumTemplate: 'gold', podiumRatio: '4x5', rivalName: '', competitiveAlerts: true, position: 'top-center', autoHide: false, connectionMode: 'embedded', focusGuardMode: 'strict', whitelistApps: [], dailyGoalMinutes: 240, breakReminderMinutes: 50, autoListenFollowUp: true, soundChimes: true, voicePrompts: true, verificationAlert: true, launchAtLogin: false, ambientSound: 'none', ambientVolume: 0.35 }, community: { enabled: true, classPolicyVersion: 1, displayName: '', deviceId: '', endpointUrl: '', lastSentAt: 0 } };
  let communityConfigured = false;
  let liveState = { connected: false, pageType: 'unknown', lessons: [], timerRunning: false, timerPaused: false, timerText: '00:00:00', activeLesson: '', needsVerification: false };
  let social = { userName: '', todayText: '', todaySeconds: 0, streakDays: 0, recordText: '', recordSeconds: 0, league: null, friends: [] };
  let stats = { totalSeconds: 0, byLesson: {}, sessions: 0, streak: 0, weekly: [], monthTotalSeconds: 0, badges: [] };
  let tasks = [];
  let quizState = {
    cards: {}, xp: 0, streak: 0, bestStreak: 0, totalAnswered: 0, totalRight: 0,
    dailyDate: '', dailyAnswered: 0, dailyBonusDrops: 0,
    seedGrowth: 0, starterDropClaimed: false, wateredDateKey: '', wateredStudyDropsUsed: 0, wateredBonusDropsUsed: 0,
  };
  let eventState = {
    eventId: 'wolfcut-kargar-24h',
    seconds: 0,
    wonHairId: 0,
    wonEventId: '',
    unlockedHairs: [],
    unlockedOutfits: [],
    unlockedAccessories: [],
  };
  let wolfEventBoard = [];
  let chkhEventBoard = [];
  let chkhEventState = { eventId: 'chkh-owl-5d', points: 0, activeMinutes: 0, todayPoints: 0, dailyCapPts: 150, wonPetId: 0, wonEventId: '' };
  let calendarState = { events: [], showOccasions: true, showReminders: true, dismissedReminderDate: '' };
  let studyHistory = {};
  let sharedClassEvents = [];
  let boardApiVersion = '';
  let calSelectedIso = '';
  let calViewJy = 1405;
  let calViewJm = 10;
  let calViewMode = 'month';
  let calFilter = 'all';
  let calSearch = '';
  let calActiveType = 'exam';
  let calEditingId = '';
  let calComposerOpen = false;
  let calToolsOpen = false;
  let voiceStatus = { ready: false, mode: 'needs_model', hasModel: false, hasCli: false, downloading: false };
  let updateStatus = { state: 'idle', message: '' };
  let extDir = '';
  let appVersion = '8.4.5';
  let isBetaBuild = false;
  let adminUnlocked = false;
  let updateBlocking = false;
  let updateStartPlayed = false;
  let updateReadyPlayed = false;
  let myProfilePhoto = '';
  const remotePhotos = new Map();
  let liveTimerAnchor = { sec: 0, atMs: 0, running: false, lesson: '', lastRawSec: -1, backStreak: 0 };

  let mode = 'idle';
  let activeTab = 'study';
  let askIntent = 'start';
  let listenPurpose = 'command';
  let lastTriggerVoice = false;
  let acadSlide = 0;
  let guardContext = null;
  let statusTimer = null;
  let statusActionCb = null;
  let stickyAlertKind = '';
  let lastVerifyVoiceAt = 0;

  // Audio capture state
  let audioCtx = null, micStream = null, scriptNode = null, analyser = null;
  let recChunks = [], recRate = 44100, isListening = false, waveRaf = null;
  let listenStartAt = 0, speechDetected = false, lastLoudAt = 0, maxInputRms = 0;
  let listenReqId = 0;
  let micTestCtx = null, micTestStream = null, micTestRaf = null, micTestActive = false;

  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const island = $('island');
  const views = {};
  document.querySelectorAll('[data-view]').forEach((el) => { views[el.dataset.view] = el; });

  const FA = '۰۱۲۳۴۵۶۷۸۹';
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const toFa = (v) => String(v).replace(/\d/g, (d) => FA[Number(d)]);
  const toEn = (v) => String(v || '').replace(/[۰-۹]/g, (d) => FA.indexOf(d)).replace(/[٠-٩]/g, (d) => AR.indexOf(d));
  const normalizeFa = (s) => toEn(s).replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/[\u200c\u200f\u200e\u064b-\u065f\u0670]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const tightFa = (s) => normalizeFa(s).replace(/\s+/g, '');

  function fmtHM(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return toFa(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  function fmtWords(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0 && m > 0) return `${toFa(h)} ساعت و ${toFa(m)} دقیقه`;
    if (h > 0) return `${toFa(h)} ساعت`;
    return `${toFa(m)} دقیقه`;
  }
  function parseClockSec(raw) {
    const s = toEn(raw || '').trim();
    const m3 = s.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
    if (m3) return Number(m3[1]) * 3600 + Number(m3[2]) * 60 + Number(m3[3]);
    const m2 = s.match(/^(\d{1,2}):(\d{2})$/);
    if (m2) return Number(m2[1]) * 60 + Number(m2[2]);
    return 0;
  }
  function formatClockLive(sec) {
    const t = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = t % 60;
    const p2 = (x) => String(x).padStart(2, '0');
    return h > 0 ? `${h}:${p2(m)}:${p2(s)}` : `${p2(m)}:${p2(s)}`;
  }
  function tickElapsedText(raw, syncedAt) {
    const base = parseClockSec(raw);
    if (!base) return String(raw || '').trim();
    const ts = Number(syncedAt) || 0;
    const delta = ts > 0 ? Math.max(0, Math.min(3600, Math.floor((Date.now() - ts) / 1000))) : 0;
    return formatClockLive(base + delta);
  }
  function formatHMS(sec) {
    const t = Math.max(0, Math.floor(Number(sec) || 0));
    const p2 = (x) => String(x).padStart(2, '0');
    return `${p2(Math.floor(t / 3600))}:${p2(Math.floor((t % 3600) / 60))}:${p2(t % 60)}`;
  }
  function syncLiveTimerAnchor(st) {
    const rawSec = parseClockSec(st?.timerText || '');
    const lesson = String(st?.activeLesson || '').trim();
    const now = Date.now();
    if (st?.timerRunning && !st?.timerPaused) {
      if (!liveTimerAnchor.running) {
        const seedSec = rawSec > 0 ? rawSec : 0;
        liveTimerAnchor = { sec: seedSec, atMs: now, running: true, lesson, lastRawSec: rawSec, backStreak: 0 };
        return;
      }
      const lessonSwitched = Boolean(lesson && liveTimerAnchor.lesson && normalizeFa(lesson) !== normalizeFa(liveTimerAnchor.lesson));
      if (lessonSwitched) {
        liveTimerAnchor = { sec: rawSec, atMs: now, running: true, lesson, lastRawSec: rawSec, backStreak: 0 };
        return;
      }
      if (lesson && !liveTimerAnchor.lesson) liveTimerAnchor.lesson = lesson;
      const est = liveTimerAnchor.sec + Math.floor((now - liveTimerAnchor.atMs) / 1000);
      // NEVER bounce back to 00:00:00 while Studyfa reports timerRunning (fixes 0 <-> 1 flicker on startup/unmatched DOM clock!)
      if (rawSec <= 0) {
        liveTimerAnchor.lastRawSec = rawSec;
        liveTimerAnchor.backStreak = 0;
        return;
      }
      if (rawSec > est) {
        // Real clock moved ahead — re-anchor smoothly upward!
        liveTimerAnchor = { sec: rawSec, atMs: now, running: true, lesson: lesson || liveTimerAnchor.lesson, lastRawSec: rawSec, backStreak: 0 };
        return;
      }
      if (est - rawSec > 3) {
        // Only accept a large backward jump after 2 consecutive positive advancing readings (real restart on Studyfa!)
        const advancing = liveTimerAnchor.lastRawSec > 0 && rawSec >= liveTimerAnchor.lastRawSec;
        const nextStreak = advancing ? (liveTimerAnchor.backStreak + 1) : 1;
        if (nextStreak >= 2) {
          liveTimerAnchor = { sec: rawSec, atMs: now, running: true, lesson: lesson || liveTimerAnchor.lesson, lastRawSec: rawSec, backStreak: 0 };
        } else {
          liveTimerAnchor.lastRawSec = rawSec;
          liveTimerAnchor.backStreak = nextStreak;
        }
        return;
      }
      // Small 0..3s poll jitter — keep ticking monotonically from our local anchor!
      liveTimerAnchor.lastRawSec = rawSec;
      liveTimerAnchor.backStreak = 0;
    } else if (st?.timerPaused) {
      const estRunning = liveTimerAnchor.running && liveTimerAnchor.atMs > 0
        ? liveTimerAnchor.sec + Math.max(0, Math.floor((now - liveTimerAnchor.atMs) / 1000))
        : liveTimerAnchor.sec;
      const keepSec = rawSec > 0 ? rawSec : estRunning;
      liveTimerAnchor = { sec: keepSec, atMs: now, running: false, lesson: lesson || liveTimerAnchor.lesson, lastRawSec: rawSec, backStreak: 0 };
    } else {
      liveTimerAnchor = { sec: 0, atMs: now, running: false, lesson: '', lastRawSec: rawSec, backStreak: 0 };
    }
  }
  function getDisplayTimerText() {
    if (!liveState.timerRunning && !liveState.timerPaused) return '00:00:00';
    if (liveTimerAnchor.running && liveTimerAnchor.atMs > 0) {
      const elapsed = Math.floor((Date.now() - liveTimerAnchor.atMs) / 1000);
      return formatHMS(liveTimerAnchor.sec + Math.max(0, elapsed));
    }
    const raw = liveState.timerText || '';
    if (raw && raw !== '00:00:00') return raw;
    return formatHMS(liveTimerAnchor.sec || 0);
  }

  const VOICE_GROUPS = {
    welcome: ['welcome', 'welcome_2'],
    start: ['start', 'start_2', 'start_3'],
    guard: ['guard_1', 'guard_2', 'guard_3', 'guard_4', 'guard_5'],
    pause: ['pause', 'pause_2'],
    resume: ['resume_1', 'resume_2'],
    switch: ['switch', 'switch_2'],
    finish: ['finish', 'finish_2', 'finish_3'],
    cheer: ['cheer', 'cheer_2'],
    cheer_cooldown: ['cheer_cooldown'],
    break: ['break', 'break_2'],
    verify: ['math_verify', 'verify', 'verify_2'],
    math_verify: ['math_verify'],
    summary: ['summary'],
    task_add: ['task_add'],
    task_done: ['task_done'],
    league_tab: ['league_tab'],
    rank_1: ['rank_1'],
    update_start: ['update_start', 'update_start_2'],
    update_ready: ['update_ready'],
    pdf_ready: ['pdf_ready'],
    ask_abadi: ['ask_abadi'],
    ask_student_name: ['ask_student_name'],
    group_tab: ['group_tab', 'group_tab_2'],
    group_lazy: ['group_lazy'],
    group_none: ['group_none'],
    park_abadi: ['park_abadi', 'park_abadi_2', 'park_abadi_3'],
    park_public: ['park_public'],
    park_empty: ['park_empty'],
    park_avatar: ['park_avatar'],
    park_seat: ['park_seat'],
    rival_beat: ['rival_beat'],
    rival_overtake: ['rival_overtake'],
    rival_close: ['rival_close'],
    tier_up: ['tier_up'],
    zen_on: ['zen_on'],
    broadcast: ['broadcast'],
    pomodoro_done: ['pomodoro_done', 'break'],
    voice_miss: ['voice_miss'],
    sound_rain: ['sound_rain'],
    error_generic: ['error_generic'],
  };
  let activeVoiceAudio = null;
  const lastVoiceByGroup = {};
  const WHIP_SFX_MAP = {
    crack: ['whip_crack_1', 'whip_crack_3'],
    crack_fast: ['whip_crack_2'],
    stomp: ['whip_stomp'],
  };
  let activeWhipAudio = null;
  let lastWhipVariant = '';
  let wasAbadiParkOpen = false;
  let isOpeningWhip = false;
  function stopWhipSfx() {
    if (activeWhipAudio) {
      try { activeWhipAudio.pause(); activeWhipAudio.currentTime = 0; } catch { /* ignore */ }
      activeWhipAudio = null;
    }
  }
  function playWhipSfx(kind = 'crack') {
    if (config.settings.soundChimes === false || isListening) return;
    if (mode !== 'hub' || activeTab !== 'park' || activeParkId !== 'abadi') return;
    const pool = WHIP_SFX_MAP[kind] || WHIP_SFX_MAP.crack;
    let key = pool[0];
    if (pool.length > 1) {
      const cands = pool.filter((k) => k !== lastWhipVariant);
      key = cands[Math.floor(Math.random() * cands.length)] || pool[0];
    }
    lastWhipVariant = key;
    const firstOpen = isOpeningWhip;
    isOpeningWhip = false;
    try {
      stopWhipSfx();
      const a = new Audio(`assets/sfx/${key}.mp3`);
      // Gentle opening crack so students aren't startled; softer balanced levels overall, ducked during voice prompts
      const baseVol = firstOpen
        ? 0.36
        : (key === 'whip_crack_1' ? 0.44 : (kind === 'stomp' ? 0.52 : (kind === 'crack_fast' ? 0.48 : 0.56)));
      a.volume = activeVoiceAudio ? Math.min(0.28, baseVol * 0.6) : baseVol;
      a.playbackRate = 0.96 + Math.random() * 0.08;
      activeWhipAudio = a;
      a.onended = () => { if (activeWhipAudio === a) activeWhipAudio = null; };
      a.onerror = () => { if (activeWhipAudio === a) activeWhipAudio = null; };
      a.play().catch(() => { /* ignore autoplay block */ });
    } catch { /* ignore */ }
  }

  let welcomePlayed = false;
  function stopVoiceLine() {
    if (activeVoiceAudio) {
      try { activeVoiceAudio.pause(); activeVoiceAudio.currentTime = 0; } catch { /* ignore */ }
      activeVoiceAudio = null;
    }
  }
  function playVoiceLine(name) {
    if (config.settings.voicePrompts === false || isListening) return;
    const pool = VOICE_GROUPS[name] || [name];
    let key = pool[0];
    if (pool.length > 1) {
      const prev = lastVoiceByGroup[name];
      const candidates = pool.filter((k) => k !== prev);
      key = candidates[Math.floor(Math.random() * candidates.length)];
    }
    lastVoiceByGroup[name] = key;
    try {
      stopVoiceLine();
      const a = new Audio(`assets/voice/${key}.mp3`);
      a.volume = 0.92;
      activeVoiceAudio = a;
      a.onended = () => { if (activeVoiceAudio === a) activeVoiceAudio = null; };
      a.onerror = () => { if (activeVoiceAudio === a) activeVoiceAudio = null; };
      a.play().catch(() => { /* ignore autoplay block */ });
    } catch { /* ignore */ }
  }

  let chimeCtx = null;
  function playChime(type) {
    if (!config.settings.soundChimes) return;
    try {
      if (!chimeCtx) chimeCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (chimeCtx.state === 'suspended') chimeCtx.resume();
      const now = chimeCtx.currentTime;
      const tone = (f, st, dur, vol = 0.032) => {
        const o = chimeCtx.createOscillator(), g = chimeCtx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f, now + st);
        g.gain.setValueAtTime(0.0001, now + st);
        g.gain.exponentialRampToValueAtTime(vol, now + st + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + st + dur);
        o.connect(g); g.connect(chimeCtx.destination);
        o.start(now + st); o.stop(now + st + dur + 0.02);
      };
      if (type === 'open') { tone(523.25, 0, 0.14); tone(659.25, 0.05, 0.17); }
      else if (type === 'ok') { tone(523.25, 0, 0.12); tone(659.25, 0.06, 0.14); tone(987.77, 0.12, 0.24); }
      else if (type === 'alert') { tone(784, 0, 0.16, 0.048); tone(659.25, 0.17, 0.16, 0.045); tone(784, 0.34, 0.22, 0.05); }
      else if (type === 'listen') { tone(698.46, 0, 0.13); tone(880, 0.06, 0.16); }
      else { tone(330, 0, 0.15); tone(261.63, 0.09, 0.2); }
    } catch { /* ignore */ }
  }

  const RING_CIRC = 2 * Math.PI * 97;
  const TAB_ORDER = ['study', 'league', 'group', 'park', 'calendar', 'plan', 'lessons'];
  const AVATAR_GRADS = [
    'linear-gradient(135deg,#10b981,#047857)',
    'linear-gradient(135deg,#6366f1,#4f46e5)',
    'linear-gradient(135deg,#ec4899,#be185d)',
    'linear-gradient(135deg,#0ea5e9,#0369a1)',
    'linear-gradient(135deg,#a855f7,#7e22ce)',
    'linear-gradient(135deg,#f59e0b,#b45309)',
    'linear-gradient(135deg,#14b8a6,#0f766e)',
  ];
  const BADGE_SVGS = {
    'first-hour': '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    'four-hours': '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    'streak-7': '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
    'streak-20': '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6M2 9h20"/></svg>',
    'rank-top3': '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
    'rank-1': '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M2 18h20v2H2v-2Zm1.5-2L2 6l6 4 4-6 4 6 6-4-1.5 10h-17Z"/></svg>',
  };
  const PAUSE_SVG = '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>';
  const PLAY_SVG = '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>';
  let lastConfettiAt = 0;

  function hashColor(name) {
    const s = String(name || '؟');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return AVATAR_GRADS[(h >>> 0) % AVATAR_GRADS.length];
  }
  function firstGlyph(name) {
    const clean = String(name || '؟').trim();
    return clean ? clean.charAt(0).toUpperCase() : '؟';
  }
  function isMyProfileName(name) {
    const n = normalizeFa(name || '');
    if (!n) return false;
    const cName = normalizeFa(config.community?.displayName || '');
    const sName = normalizeFa(social.userName || '');
    return Boolean((cName && n === cName) || (sName && n === sName));
  }
  function renderProfilePhotoUI() {
    const brandImg = $('hubBrandImg');
    if (brandImg) {
      brandImg.src = myProfilePhoto || 'assets/icons/app.png';
      brandImg.classList.toggle('is-photo', Boolean(myProfilePhoto));
    }
    const prev = $('profilePhotoPreview');
    if (prev) {
      prev.innerHTML = '';
      if (myProfilePhoto) {
        const im = document.createElement('img');
        im.src = myProfilePhoto;
        im.alt = '';
        prev.appendChild(im);
      } else {
        prev.textContent = firstGlyph((config.community?.isAbadiStudent && config.community?.displayName) || social.userName || 'شما');
      }
    }
    if ($('clearProfilePhotoBtn')) $('clearProfilePhotoBtn').hidden = !myProfilePhoto;
  }
  function isSafePhotoDataUrl(url) {
    const s = String(url || '').trim();
    return s.length > 32 && s.length <= 8000 && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(s);
  }
  function buildAvatar(name, isLive = false, small = false, isMeOverride = false) {
    const av = document.createElement('div');
    av.className = `avatar-circle${small ? ' sm' : ''}`;
    const isMe = isMeOverride || isMyProfileName(name);
    const photo = isMe ? myProfilePhoto : (remotePhotos.get(normalizeFa(name || '')) || '');
    if (photo && (isMe || isSafePhotoDataUrl(photo))) {
      const im = document.createElement('img');
      im.src = photo;
      im.alt = '';
      im.className = 'avatar-img';
      av.appendChild(im);
    } else {
      av.style.background = hashColor(name);
      av.textContent = firstGlyph(name);
    }
    if (isLive) {
      const ring = document.createElement('span');
      ring.className = 'live-ring';
      av.appendChild(ring);
    }
    return av;
  }

  function renderAmbientVisuals() {
    const layer = $('ambientLayer');
    if (!layer) return;
    const enabled = config.settings.ambientVisuals !== false;
    const kind = enabled ? (config.settings.ambientSound || 'none') : 'none';
    if (layer.dataset.kind === kind && layer.classList.contains('off') === !enabled) return;
    layer.dataset.kind = kind;
    layer.classList.toggle('off', !enabled);
    layer.innerHTML = '';
    if (!enabled || kind === 'none') return;
    if (kind === 'rain') {
      const drops = [
        [10, 32, 3.8, -0.4], [22, 42, 4.4, -1.7], [34, 28, 3.5, -2.1],
        [48, 38, 4.1, -0.9], [61, 34, 3.9, -2.8], [73, 44, 4.6, -1.2],
        [84, 30, 3.6, -0.2], [92, 36, 4.2, -3.1], [16, 26, 4.0, -2.5],
      ];
      for (const [left, h, dur, delay] of drops) {
        const d = document.createElement('div');
        d.className = 'amb-drop';
        d.style.cssText = `left:${left}%;height:${h}px;animation-duration:${dur}s;animation-delay:${delay}s;`;
        layer.appendChild(d);
      }
    } else if (kind === 'fireplace') {
      const h = document.createElement('div');
      h.className = 'amb-hearth';
      layer.appendChild(h);
    } else if (kind === 'wind' || kind === 'brown') {
      const w = document.createElement('div');
      w.className = 'amb-wave';
      layer.appendChild(w);
    }
  }

  function flashPillPulse() {
    island.classList.remove('pulse-flash');
    void island.offsetWidth;
    island.classList.add('pulse-flash');
    setTimeout(() => island.classList.remove('pulse-flash'), 900);
  }

  function fireConfetti(count = 18) {
    const layer = $('confettiLayer');
    if (!layer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const now = Date.now();
    if (now - lastConfettiAt < 900) return;
    lastConfettiAt = now;
    const palette = ['#34d399', '#fbbf24', '#a78bfa', '#f472b6', '#6ee7b7', '#60a5fa'];
    for (let i = 0; i < count; i++) {
      const el = document.createElement('i');
      el.className = 'cf-dot';
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = 62 + Math.random() * 110;
      const dx = `${Math.round(Math.cos(angle) * dist)}px`;
      const dy = `${Math.round(Math.sin(angle) * dist - 22)}px`;
      const rot = `${Math.round((Math.random() - 0.5) * 320)}deg`;
      el.style.cssText = `background:${palette[i % palette.length]};--dx:${dx};--dy:${dy};--rot:${rot};border-radius:${i % 3 === 0 ? '50%' : '2px'};animation-delay:${Math.round(Math.random() * 80)}ms;`;
      layer.appendChild(el);
      setTimeout(() => el.remove(), 1100);
    }
    flashPillPulse();
  }

  const THEME_LIST = ['christmas', 'obsidian', 'noir', 'tmnt', 'violet', 'ocean', 'amber', 'sage', 'cozy', 'rose', 'arctic'];
  let lastRotateSlot = -1;

  function renderChristmasSnow() {
    const host = $('xmasSnowField');
    if (!host) return;
    if (document.documentElement.dataset.theme !== 'christmas') {
      if (host.childElementCount) host.innerHTML = '';
      return;
    }
    if (host.childElementCount > 0) return;
    const flakes = [
      // 20 multi-depth frosted snow orbs (crisp icy-silver halo keeps them visible on white!)
      [3, 4.5, 11.2, -1.2, 26, 0.78], [8, 3.0, 14.0, -4.4, -18, 0.62], [13, 5.5, 9.6, -2.1, 32, 0.85],
      [18, 2.6, 15.2, -6.5, 16, 0.56], [23, 4.2, 11.8, -0.8, -24, 0.74], [29, 3.2, 13.4, -5.2, 22, 0.66],
      [34, 6.0, 9.0, -3.4, -20, 0.82], [40, 2.8, 14.8, -7.1, 18, 0.58], [46, 4.6, 10.6, -2.9, 28, 0.76],
      [51, 3.4, 12.6, -8.4, -16, 0.64], [57, 5.2, 9.8, -1.7, 24, 0.80], [63, 2.5, 15.6, -4.9, -14, 0.54],
      [68, 4.0, 11.4, -6.2, 20, 0.72], [74, 5.6, 9.4, -3.1, -26, 0.84], [79, 3.0, 13.8, -7.6, 16, 0.60],
      [84, 4.4, 10.8, -2.3, 22, 0.75], [89, 2.8, 14.4, -5.8, -18, 0.56], [93, 5.0, 10.2, -0.5, 28, 0.80],
      [97, 3.4, 12.2, -4.1, -22, 0.66], [37, 3.8, 11.6, -8.8, 14, 0.68],
    ];
    for (const [left, sz, dur, delay, dx, op] of flakes) {
      const f = document.createElement('i');
      f.className = 'xmas-flake';
      f.style.cssText = `left:${left}%;width:${sz}px;height:${sz}px;animation-duration:${dur}s;animation-delay:${delay}s;--sf-dx:${dx}px;--sf-op:${op};`;
      host.appendChild(f);
    }
    // 6 delicate six-point crystalline micro-snowflakes drifting across the entire app!
    const crystals = [
      [11, 12, 13.5, -2.6, 32, 0.62], [26, 10, 16.0, -7.4, -28, 0.55], [44, 13, 12.8, -4.2, 30, 0.64],
      [61, 11, 15.2, -9.1, -24, 0.54], [77, 13, 13.0, -1.8, 28, 0.62], [91, 10, 16.4, -5.9, -22, 0.52],
    ];
    for (const [left, fs, dur, delay, dx, op] of crystals) {
      const f = document.createElement('i');
      f.className = 'xmas-flake is-crystal';
      f.textContent = '❄';
      f.style.cssText = `left:${left}%;animation-duration:${dur}s;animation-delay:${delay}s;--sf-dx:${dx}px;--sf-op:${op};--sf-fs:${fs}px;`;
      host.appendChild(f);
    }
  }

  function getEffectiveTheme() {
    const rotMin = Math.max(0, Number(config.settings.themeRotateMinutes || 0));
    if (rotMin > 0) {
      const slot = Math.floor(Date.now() / (rotMin * 60 * 1000));
      return THEME_LIST[slot % THEME_LIST.length];
    }
    if (config.settings.autoTheme) {
      const hr = new Date().getHours();
      const isDay = hr >= 6 && hr < 19;
      return isDay ? (config.settings.dayTheme || 'arctic') : (config.settings.nightTheme || 'obsidian');
    }
    return config.settings.theme || 'christmas';
  }

  function applyThemeAndPlacement() {
    const t = getEffectiveTheme();
    const layout = config.settings.uiLayout === 'classic' ? 'classic' : 'bento';
    const op = Math.max(0.65, Math.min(1, Number(config.settings.glassOpacity ?? 0.92)));
    document.documentElement.dataset.theme = t;
    document.documentElement.dataset.layout = layout;
    document.documentElement.style.setProperty('--glass-opacity', String(op));
    stage.dataset.pos = config.settings.position || 'top-center';
    island.classList.toggle('auto-hide', Boolean(config.settings.autoHide));
    island.classList.toggle('zen-mode', Boolean(config.settings.zenMode));
    if ($('btnZen')) $('btnZen').classList.toggle('active', Boolean(config.settings.zenMode));
    document.querySelectorAll('[data-pick-theme]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pickTheme === t);
    });
    document.querySelectorAll('[data-pick-layout]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pickLayout === layout);
    });
    const wantWide = mode === 'hub' && (layout === 'bento' || activeTab === 'park' || activeTab === 'calendar' || activeTab === 'lessons');
    if (wantWide !== lastWideSent) {
      lastWideSent = wantWide;
      window.studyfaAPI?.setParkWide?.(wantWide);
    }
    const tpl = config.settings.cardTemplate || 'emerald';
    document.querySelectorAll('[data-card-tpl]').forEach((b) => {
      b.classList.toggle('active', b.dataset.cardTpl === tpl);
    });
    renderAmbientVisuals();
    renderChristmasSnow();
  }

  function computeExamCountdown() {
    const rawDate = String(config.settings.examDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return null;
    const [y, m, d] = rawDate.split('-').map(Number);
    const target = new Date(y, m - 1, d);
    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((target.getTime() - todayMid.getTime()) / 86400000);
    return { title: String(config.settings.examTitle || 'کنکور').trim() || 'کنکور', days };
  }

  function restingMode() {
    return liveState.timerRunning || liveState.timerPaused ? 'timer' : 'idle';
  }

  let broadcastPopTimer = null;
  let lastIgnoreMouseSent = null;
  function hasBlockingOverlayOpen() {
    if (broadcastModalOpen) return true;
    if ($('broadcastModal') && !$('broadcastModal').hidden) return true;
    if (cosmosModalOpen || ($('cosmosModal') && !$('cosmosModal').hidden)) return true;
    if ($('cmdPaletteOverlay') && !$('cmdPaletteOverlay').hidden) return true;
    if ($('lessonCtxMenu') && !$('lessonCtxMenu').hidden) return true;
    if (document.querySelector('dialog[open], .syl-cine-stage, .cos-warp-stage')) return true;
    return false;
  }
  function setIgnoreMouseSafe(ignore) {
    const next = Boolean(ignore) && (mode === 'idle' || mode === 'timer') && !hasBlockingOverlayOpen();
    if (next === lastIgnoreMouseSent) return;
    lastIgnoreMouseSent = next;
    window.studyfaAPI?.setIgnoreMouse?.(next);
  }
  function clearAllFullscreenOverlays() {
    clearTimeout(broadcastPopTimer);
    broadcastPopTimer = null;
    if ($('broadcastModal')) $('broadcastModal').hidden = true;
    broadcastModalOpen = false;
    if ($('cosmosModal')) $('cosmosModal').hidden = true;
    cosmosModalOpen = false;
    window.CosmosSeason?.stop?.();
    if ($('cmdPaletteOverlay')) $('cmdPaletteOverlay').hidden = true;
    if ($('lessonCtxMenu')) $('lessonCtxMenu').hidden = true;
    document.querySelectorAll('dialog[open]').forEach((d) => { try { d.close(); } catch { /* ignore */ } });
    window.SyllabusIslands?.abortCinematic?.();
  }

  function setMode(next, opts = {}) {
    if (updateBlocking && next !== 'update') return;
    clearTimeout(statusTimer);
    clearTimeout(broadcastPopTimer);
    broadcastPopTimer = null;
    if (next !== 'hub') clearAllFullscreenOverlays();
    else if ($('lessonCtxMenu')) $('lessonCtxMenu').hidden = true;
    if (next !== 'listening') {
      if (isListening) stopRecording(false);
      else listenReqId++;
    }
    if (next !== 'settings' && micTestActive) stopMicTest();
    if (next !== 'status') stickyAlertKind = '';
    mode = next;
    island.dataset.mode = next;
    if (opts.tone) island.dataset.tone = opts.tone;
    else if (next !== 'status') delete island.dataset.tone;

    for (const [k, el] of Object.entries(views)) el.hidden = k !== next;
    const expanded = next !== 'idle' && next !== 'timer';
    lastIgnoreMouseSent = !expanded;
    window.studyfaAPI.setExpanded(expanded, Boolean(opts.focus));
    const isBento = (config.settings.uiLayout || 'bento') !== 'classic';
    const wantWide = next === 'hub' && (isBento || activeTab === 'park' || activeTab === 'calendar' || activeTab === 'lessons');
    if (wantWide !== lastWideSent) {
      lastWideSent = wantWide;
      window.studyfaAPI.setParkWide?.(wantWide);
    }

    if (next === 'hub') {
      renderHub();
      if (opts.focus && activeTab === 'study') setTimeout(() => $('cmdInput').focus(), 60);
      // Auto-pop spotlight modal whenever there's an unacknowledged broadcast from Management / Mr. Abadi!
      const bNorm = normalizeFa(broadcastData?.text || '');
      if (bNorm && isBroadcastUnread() && broadcastSnoozedKey !== bNorm && !broadcastModalOpen && !config.settings.zenMode && !document.querySelector('dialog[open]')) {
        broadcastPopTimer = setTimeout(() => {
          broadcastPopTimer = null;
          if (mode === 'hub' && isBroadcastUnread() && broadcastSnoozedKey !== bNorm && !document.querySelector('dialog[open]')) openBroadcastModal(false);
        }, 320);
      }
    }
    else if (next === 'idle' || next === 'timer') { renderPills(); if (parkInstance) parkInstance.stop(); stopWhipSfx(); wasAbadiParkOpen = false; }
    else if (next === 'ask') { renderAsk(); if (opts.focus) setTimeout(() => $('askInput').focus(), 60); }
    else if (next === 'settings') renderSettings();
    else if (next === 'onboarding') { renderAcademy(); welcomePlayed = true; playVoiceLine('welcome'); }
    else if (next === 'counselor') {
      $('cnsChoiceRow').hidden = false;
      $('cnsNameForm').hidden = true;
      $('cnsNameInput').value = config.community?.isAbadiStudent ? (config.community?.displayName || '') : '';
      playVoiceLine('ask_abadi');
    }
    else if (next === 'summary') { drawSummaryCard(); playVoiceLine('summary'); }
    else if (next === 'podium') { renderPodiumPreview(); }
    else if (next === 'petprize') { renderPetPrizeModal(); startContestAnimations(); }
    else if (next === 'quiz') { renderQuizView(); }
    else if (next === 'bulletin') { renderBulletinBoard(); }
    if (next === 'hub') startContestAnimations();
    else if (next !== 'petprize') stopContestAnimations();
    if (next !== 'hub' || activeTab !== 'park') restoreManualAmbientSound();
  }

  function collapse() {
    if (updateBlocking) return;
    lastTriggerVoice = false;
    setMode(restingMode());
  }

  function showStatus(title, desc = '', tone = 'ok', ms = 3000, actionLabel = '', onAction = null, sticky = false, alertKind = '') {
    // NEVER kick the user out of an active full-screen modal/dialog for a non-sticky toast (like rival alerts)!
    if (!sticky && (cosmosModalOpen || broadcastModalOpen || Boolean(document.querySelector('dialog[open], .cos-warp-stage')))) {
      if (cosmosModalOpen && $('cosmosHost')) {
        let toast = $('cosInlineToast');
        if (!toast) {
          toast = document.createElement('div');
          toast.id = 'cosInlineToast';
          toast.className = 'cos-inline-toast';
          $('cosmosHost').appendChild(toast);
        }
        toast.textContent = desc ? `${title} — ${desc}` : title;
        toast.hidden = false;
        clearTimeout(showStatus._cosT);
        showStatus._cosT = setTimeout(() => { if (toast) toast.hidden = true; }, Math.max(2200, ms || 3000));
      }
      return;
    }
    stickyAlertKind = sticky ? alertKind : '';
    $('stTitle').textContent = title;
    $('stDesc').textContent = desc;
    $('stDesc').hidden = !desc;
    statusActionCb = onAction;
    $('stActBtn').hidden = !(actionLabel && onAction);
    if (actionLabel) $('stActBtn').textContent = actionLabel;
    $('stCloseBtn').hidden = !sticky;
    setMode('status', { tone });
    playChime(tone === 'ok' ? 'ok' : sticky ? 'alert' : 'err');
    if (!sticky && ms > 0) statusTimer = setTimeout(() => { if (mode === 'status') collapse(); }, ms);
  }

  // Rock-solid pointer hit-testing for transparent always-on-top Windows overlay (never locks mouse!)
  const syncPointerPassthrough = (e) => {
    if (mode !== 'idle' && mode !== 'timer') { setIgnoreMouseSafe(false); return; }
    if (hasBlockingOverlayOpen()) { setIgnoreMouseSafe(false); return; }
    const r = island.getBoundingClientRect();
    const hit = e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4;
    setIgnoreMouseSafe(!hit);
  };
  document.addEventListener('pointermove', syncPointerPassthrough, { passive: true });
  island.addEventListener('pointerenter', () => setIgnoreMouseSafe(false));
  island.addEventListener('pointerleave', () => { if ((mode === 'idle' || mode === 'timer') && !hasBlockingOverlayOpen()) setIgnoreMouseSafe(true); });
  window.addEventListener('blur', () => { if ((mode === 'idle' || mode === 'timer') && !hasBlockingOverlayOpen()) setIgnoreMouseSafe(true); });

  function updateClock() {
    const n = new Date();
    $('idleClock').textContent = toFa(`${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`);
  }
  updateClock();
  setInterval(updateClock, 15000);

  function getLessons() {
    const out = [], seen = new Set();
    const hidden = new Set((config.hiddenLessons || []).map((x) => normalizeFa(x)));
    // Prioritize local config.lessons so user pinning & renaming take effect immediately!
    for (const l of [...(config.lessons || []), ...(liveState.lessons || [])]) {
      const c = String(l || '').trim();
      const n = normalizeFa(c);
      if (!c || !n || !isCleanLessonUi(c) || hidden.has(n) || seen.has(n)) continue;
      seen.add(n);
      out.push(c);
    }
    return out.slice(0, 22);
  }

  function resolveStudyfaLessonName(rawLabel) {
    const label = String(rawLabel || '').trim();
    if (!label) return '';
    const n = normalizeFa(label);
    const aliases = config.lessonAliases && typeof config.lessonAliases === 'object' ? config.lessonAliases : {};
    const mapped = aliases[n];
    return mapped && String(mapped).trim() ? String(mapped).trim() : label;
  }

  function isSameActiveLesson(a, b) {
    const na = normalizeFa(a);
    const nb = normalizeFa(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    const ra = normalizeFa(resolveStudyfaLessonName(a));
    const rb = normalizeFa(resolveStudyfaLessonName(b));
    return Boolean(ra && rb && (ra === nb || na === rb || ra === rb));
  }

  function selectOrStartLesson(rawLabel) {
    const label = String(rawLabel || '').trim();
    if (!label) return;
    const targetName = resolveStudyfaLessonName(label);
    const hasActive = Boolean(liveState.activeLesson);
    const sameActive = hasActive && isSameActiveLesson(liveState.activeLesson, label);

    if (liveState.timerRunning && sameActive) {
      activeTab = 'study';
      if (mode !== 'hub') setMode('hub');
      showStatus(`همین الان در حال مطالعه «${liveState.activeLesson}» هستی`, '', 'ok', 1800);
      return;
    }
    if (liveState.timerPaused && !liveState.timerRunning && sameActive) {
      return perform('resume_timer');
    }
    if ((liveState.timerRunning || liveState.timerPaused) && hasActive && !sameActive) {
      return perform('switch_lesson', { lesson: targetName, finishPrevious: false });
    }
    return perform('start_timer', { lesson: targetName });
  }

  let ctxLessonName = '';
  function closeLessonCtx() {
    const m = $('lessonCtxMenu');
    if (m) m.hidden = true;
    if ($('lctxRenameForm')) $('lctxRenameForm').hidden = true;
    ctxLessonName = '';
  }
  function openLessonCtx(e, lessonName) {
    e.preventDefault();
    e.stopPropagation();
    const m = $('lessonCtxMenu');
    if (!m) return;
    ctxLessonName = lessonName;
    $('lctxTitle').textContent = lessonName;
    $('lctxStartLbl').textContent = (liveState.timerRunning || liveState.timerPaused) && liveState.activeLesson && !isSameActiveLesson(liveState.activeLesson, lessonName) ? 'تعویض به این درس' : (liveState.timerPaused && isSameActiveLesson(liveState.activeLesson, lessonName) ? 'ادامه مطالعه' : 'شروع مطالعه');
    $('lctxRenameForm').hidden = true;
    m.hidden = false;
    const ir = island.getBoundingClientRect();
    const mw = m.offsetWidth || 186;
    const mh = m.offsetHeight || 168;
    const left = Math.max(8, Math.min(ir.width - mw - 8, e.clientX - ir.left - mw / 2));
    const top = Math.max(8, Math.min(ir.height - mh - 8, e.clientY - ir.top - mh - 6));
    m.style.left = `${Math.round(left)}px`;
    m.style.top = `${Math.round(top)}px`;
  }
  async function addQuickLesson(raw) {
    const clean = String(raw || '').trim();
    if (clean.length < 2) return false;
    if (!isCleanLessonUi(clean)) { showStatus('این نام مجاز نیست', '', 'warn', 1800); return false; }
    const norm = normalizeFa(clean);
    config.hiddenLessons = (config.hiddenLessons || []).filter((x) => normalizeFa(x) !== norm);
    const list = Array.isArray(config.lessons) ? config.lessons.slice() : [];
    const existingIdx = list.findIndex((x) => normalizeFa(x) === norm);
    if (existingIdx >= 0) list.splice(existingIdx, 1);
    list.unshift(clean);
    config.lessons = list.slice(0, 28);
    await window.studyfaAPI.saveConfig(config);
    renderHub();
    if (mode === 'ask') renderAsk();
    if (typeof populateCalLessons === 'function') populateCalLessons();
    showStatus(`«${clean}» اضافه شد!`, 'از الان روی نوار سریع در دسترسه', 'ok', 2000);
    return true;
  }

  function getLeagueShortText() {
    const lg = social.league;
    if (!lg || !lg.myRank) return 'در حال خواندن…';
    if (lg.myRank === 1) {
      return lg.leadOverSecondSeconds > 0
        ? `نفر ۱! ${fmtWords(lg.leadOverSecondSeconds)} جلوتر`
        : 'صدرنشین لیگ!';
    }
    return lg.gapToFirstSeconds > 0
      ? `رتبه ${toFa(lg.myRank)} — ${fmtWords(lg.gapToFirstSeconds)} تا نفر اول`
      : `رتبه ${toFa(lg.myRank)} ${lg.leagueName || ''}`;
  }

  // -------------------------------------------------------------------------
  // Render Hub & Tabs
  // -------------------------------------------------------------------------
  let lastSyncedTab = '';
  let lastWideSent = null;
  function syncTabs() {
    const idx = Math.max(0, TAB_ORDER.indexOf(activeTab));
    const nav = document.querySelector('.seg-tabs');
    if (nav) nav.dataset.tabIdx = String(idx);
    document.querySelectorAll('.seg').forEach((b) => b.classList.toggle('active', b.dataset.tab === activeTab));
    document.querySelectorAll('.tab-pane').forEach((p) => { p.hidden = p.dataset.pane !== activeTab; });
    if (island) {
      island.classList.toggle('is-park-tab', activeTab === 'park');
      island.classList.toggle('is-cal-tab', activeTab === 'calendar');
      island.classList.toggle('is-lessons-tab', activeTab === 'lessons');
    }
    const isBento = (config.settings.uiLayout || 'bento') !== 'classic';
    const wantWide = mode === 'hub' && (isBento || activeTab === 'park' || activeTab === 'calendar' || activeTab === 'lessons');
    if (wantWide !== lastWideSent) {
      lastWideSent = wantWide;
      window.studyfaAPI.setParkWide?.(wantWide);
    }
    if (activeTab !== 'park' || mode !== 'hub') { stopWhipSfx(); wasAbadiParkOpen = false; restoreManualAmbientSound(); }
    // Transition-only mount/hide — prevents rebuilding #syllabusHost DOM every 1s on study ticks!
    const inLessons = activeTab === 'lessons' && mode === 'hub';
    const key = inLessons ? 'lessons' : '';
    if (key === 'lessons' && lastSyncedTab !== 'lessons') window.SyllabusIslands?.onOpenTab?.();
    else if (key !== 'lessons' && lastSyncedTab === 'lessons') window.SyllabusIslands?.onHide?.();
    lastSyncedTab = key;
  }

  function renderPills() {
    const playing = (config.settings.ambientSound || 'none') !== 'none';
    $('idleEq').hidden = !playing;
    $('timerEq').hidden = !playing;
    const rank = social.league?.myRank || 0;
    $('idleRank').hidden = !rank;
    $('timerRank').hidden = !rank;
    if (rank) {
      $('idleRank').textContent = `#${toFa(rank)}`;
      $('timerRank').textContent = `#${toFa(rank)}`;
    }
    const grpLiveCount = Array.isArray(social.group?.liveMembers) ? social.group.liveMembers.length : 0;
    const showGrp = grpLiveCount > 0;
    $('idleGrp').hidden = !showGrp;
    $('timerGrp').hidden = !showGrp;
    if (showGrp) {
      $('idleGrp').querySelector('span').textContent = `${toFa(grpLiveCount)} گروه`;
      $('timerGrp').querySelector('span').textContent = `${toFa(grpLiveCount)}`;
    }
    const goalSec = Math.max(60, (config.settings.dailyGoalMinutes || 240) * 60);
    const pct = Math.min(100, Math.round(((stats.totalSeconds || 0) / goalSec) * 100));
    if ($('idleMiniGoal')) $('idleMiniGoal').style.width = `${pct}%`;
    if ($('timerMiniGoal')) $('timerMiniGoal').style.width = `${pct}%`;

    $('timerDot').className = liveState.timerPaused && !liveState.timerRunning ? 'dot paused' : 'dot';
    $('timerLesson').textContent = isCleanLessonUi(liveState.activeLesson) ? liveState.activeLesson : 'مطالعه';
    $('timerDigits').textContent = getDisplayTimerText();
    const pIcon = $('pillPauseIcon');
    if (pIcon) pIcon.innerHTML = liveState.timerRunning ? PAUSE_SVG : PLAY_SVG;
  }

  function renderPodiumAndRows(container, items, opts = {}) {
    container.innerHTML = '';
    if (!items.length) return;
    if (!opts.listOnly) {
      // Top 3 elevated 3-column podium: RTL grid child order = #2 (right), #1 (center), #3 (left)
      const top = items.slice(0, 3);
      const order = top.length >= 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : [top[0]];
      const grid = document.createElement('div');
      grid.className = 'podium-grid';
      if (order.length < 3) grid.style.gridTemplateColumns = order.length === 2 ? '1fr 1.14fr' : '1fr';
      for (const item of order) {
        const rank = item.rank;
        const card = document.createElement('div');
        card.className = `pod-card${rank === 1 ? ' first' : rank === 3 ? ' r3' : ''}${item.isMe ? ' is-me' : ''}`;
        if (rank === 1) {
          const crown = document.createElement('div');
          crown.className = 'pod-crown';
          crown.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M2 18h20v2H2v-2Zm1.5-2L2 6l6 4 4-6 4 6 6-4-1.5 10h-17Z"/></svg>';
          card.appendChild(crown);
        } else {
          const badge = document.createElement('span');
          badge.className = `pod-rank r${rank}`;
          badge.textContent = toFa(rank);
          card.appendChild(badge);
        }
        card.appendChild(buildAvatar(item.name, Boolean(item.isLive), false, Boolean(item.isMe)));
        if (opts.onPinRival && !item.isMe) {
          const pb = document.createElement('button');
          pb.type = 'button';
          pb.className = `rival-pin-btn pod-pin${item.isRival ? ' active' : ''}`;
          pb.title = item.isRival ? 'لغو دوئل' : 'انتخاب به‌عنوان رقیب امروز';
          pb.innerHTML = SWORD_SVG;
          pb.addEventListener('click', (e) => { e.stopPropagation(); opts.onPinRival(item.name); });
          card.appendChild(pb);
        }
        const nm = document.createElement('strong');
        nm.textContent = item.isMe ? `${item.name} (شما)` : item.name;
        if (item.sub) nm.title = item.sub;
        const val = document.createElement('span');
        val.className = 'pod-val';
        val.textContent = item.valText;
        card.appendChild(nm);
        card.appendChild(val);
        grid.appendChild(card);
      }
      container.appendChild(grid);
    }

    // Ranks 4+ (or ALL rows when listOnly=true — avoids duplicating the hero podium!)
    for (const item of items.slice(opts.listOnly ? 0 : 3, opts.maxRows || 12)) {
      const row = document.createElement('div');
      row.className = `podium-row${item.isMe ? ' is-me' : ''}`;
      const rNum = document.createElement('span');
      rNum.className = 'row-rank';
      rNum.textContent = toFa(item.rank);
      row.appendChild(rNum);
      row.appendChild(buildAvatar(item.name, Boolean(item.isLive), true, Boolean(item.isMe)));
      const mid = document.createElement('div');
      mid.className = 'row-mid';
      const nm = document.createElement('strong');
      nm.textContent = item.isMe ? `${item.name} (شما)` : item.name;
      mid.appendChild(nm);
      if (item.sub) {
        const sub = document.createElement('span');
        sub.className = 'lesson-sub';
        sub.textContent = item.sub;
        mid.appendChild(sub);
      }
      const right = document.createElement('span');
      right.className = `row-right${item.rank <= 5 ? '' : ' muted'}`;
      right.textContent = item.valText;
      row.appendChild(mid);
      row.appendChild(right);
      if (opts.onPinRival && !item.isMe) {
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.className = `rival-pin-btn${item.isRival ? ' active' : ''}`;
        pb.title = item.isRival ? 'لغو دوئل' : 'انتخاب به‌عنوان رقیب امروز';
        pb.innerHTML = SWORD_SVG;
        pb.addEventListener('click', (e) => { e.stopPropagation(); opts.onPinRival(item.name); });
        row.appendChild(pb);
      }
      container.appendChild(row);
    }
  }

  function playGroupVoice(g) {
    if (!g || !g.name) {
      playVoiceLine('group_none');
      return;
    }
    const liveCount = Array.isArray(g.liveMembers) ? g.liveMembers.length : 0;
    const totalMembers = Math.max(Number(g.memberCount) || 0, liveCount + (Array.isArray(g.offlineMembers) ? g.offlineMembers.length : 0));
    const ratio = totalMembers > 0 ? liveCount / totalMembers : (liveCount > 0 ? 1 : 0);
    if (ratio < 0.3) playVoiceLine('group_lazy');
    else playVoiceLine('group_tab');
  }

  function buildOnlineSet() {
    const s = new Set();
    for (const m of (social.group?.liveMembers || [])) {
      if (m && m.isLive !== false) s.add(normalizeFa(m.name));
    }
    for (const f of (social.friends || [])) {
      if (f && f.isLive) s.add(normalizeFa(f.name));
    }
    return s;
  }

  let dailyBoard = [];
  let allBoard = [];
  let last7DaysBoard = [];
  let last7DaysSnap = null;
  let selectedPrizePetId = 1;
  let contestAnimTimer = null;
  let contestAnimFrame = 0;
  let autoPromptedContestId = '';
  const CONTEST_SEASON = {
    id: 'abadi-pet-s1',
    seasonLabel: 'فصل ۱',
    title: 'جام ۷ روزه پت آقای ابدی',
    startAtMs: Date.parse('2026-12-22T00:00:00+03:30'),
    endAtMs: Date.parse('2026-12-29T23:59:59+03:30'),
    // After the Pet Cup finishes, show a calm winner-only notice for 3 days, then auto-hide!
    noticeHideAfterMs: Date.parse('2026-12-29T23:59:59+03:30') + 3 * 86400 * 1000,
    // Day-1 fairness deduction (2026-12-22 / ۱ دی ۱۴۰۵): others weren't competing yet!
    // Applied strictly while 2026-12-22 is inside Code.gs's 7-day rolling window (<= 2026-12-28).
    day1Deductions: [
      { matchTight: 'عرشیاخانزائی', dateKey: '2026-12-22', maxApplyTodayKey: '2026-12-28', minutes: 525 },
    ],
  };
  const PET_PRIZE_META = {
    1: { id: 1, name: 'گربه نارنجی', sub: 'با دمِ تکون‌دهنده و چشمک!' },
    2: { id: 2, name: 'سگ وفادار', sub: 'همراه همیشگی میز مطالعه' },
    3: { id: 3, name: 'جغد شب‌خون', sub: 'رفیق تمرکزهای شبانه' },
    4: { id: 4, name: 'جوجه فنری', sub: 'پر انرژی با پرش بامزه' },
    5: { id: 5, name: 'ج.خ', sub: 'پت افسانه‌ای ۱/۱!' },
  };
  const FREE_PET_GRANTS = [
    { matchTight: 'lighta', petId: 2, note: 'هدیه ویژه' },
  ];
  function getFreePetGrant(...names) {
    for (const raw of names) {
      const k = tightFa(raw || '');
      if (!k) continue;
      const hit = FREE_PET_GRANTS.find((g) => tightFa(g.matchTight) === k);
      if (hit) return hit;
    }
    return null;
  }
  let activeParkId = 'abadi'; // 'abadi' | 'public'
  let parkOnlyOnline = false;
  let parkInstance = null;
  let parkSelectedUser = null;
  let parkDraftAvatar = null;
  let parkPreviewTimer = null;
  let dailyBoardLoading = false;
  let lastBoardSnap = null;
  let broadcastData = { text: '', updatedAt: '' };
  let lastSeenBroadcastKey = '';
  let broadcastSnoozedKey = '';
  let broadcastModalOpen = false;
  let lastTierId = '';
  const lastAlertByKey = {};
  const SWORD_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
  const JUNK_LESSON_SET = new Set([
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
  function isCleanLessonUi(raw) {
    const s = String(raw || '').trim();
    if (!s || s.length < 2 || s.length > 48) return false;
    const n = normalizeFa(s);
    if (!n || n.length < 2 || JUNK_LESSON_SET.has(n)) return false;
    if (/^(تاریخچه|گزارش|وضعیت|لیست|مجموع|میانگین|نتایج|برنامه|تنظیمات|پروفایل|جزئیات|اعلان)\s/.test(n)) return false;
    return !JUNK_LESSON_SUBS.some((sub) => n.includes(sub));
  }

  function shortDurFa(mins) {
    const n = Math.max(0, Math.round(Number(mins) || 0));
    const h = Math.floor(n / 60), r = n % 60;
    if (h > 0 && r > 0) return `${toFa(h)}س ${toFa(r)}د`;
    if (h > 0) return `${toFa(h)}س`;
    return `${toFa(r)}د`;
  }

  function parseLessonsLocal(raw) {
    const items = [];
    for (const part of String(raw || '').split(/[|،;\n]+/)) {
      const m = part.trim().match(/^(.+?)\s*[:：]\s*(.+)$/);
      if (!m) continue;
      const name = m[1].trim();
      if (!isCleanLessonUi(name)) continue;
      const dr = toEn(m[2]).replace('٫', '.');
      let mins = 0;
      const hM = dr.match(/(\d+(?:\.\d+)?)\s*(?:ساعت|س|h)/i);
      const mM = dr.match(/(\d+)\s*(?:دقیقه|د|m)/i);
      if (hM) mins += Math.round(parseFloat(hM[1]) * 60);
      if (mM) mins += parseInt(mM[1], 10);
      if (!hM && !mM) { const nM = dr.match(/(\d+)/); if (nM) mins = parseInt(nM[1], 10); }
      if (mins > 0) items.push({ name, mins });
    }
    return items.sort((a, b) => b.mins - a.mins);
  }

  function alertThrottled(key, fn, cooldownMs = 30 * 60 * 1000) {
    const now = Date.now();
    if (lastAlertByKey[key] && now - lastAlertByKey[key] < cooldownMs) return;
    lastAlertByKey[key] = now;
    fn();
  }

  function checkCompetitiveAlerts(prevBoard, nextBoard) {
    if (!prevBoard || !nextBoard.length || config.settings.competitiveAlerts === false || config.settings.zenMode) return;
    const myName = config.community?.isAbadiStudent ? normalizeFa(config.community?.displayName || '') : '';
    if (!myName) return;
    const prevMyIdx = prevBoard.findIndex((r) => normalizeFa(r.displayName) === myName);
    const nextMyIdx = nextBoard.findIndex((r) => normalizeFa(r.displayName) === myName);
    if (prevMyIdx < 0 || nextMyIdx < 0) return;
    const myMins = Number(nextBoard[nextMyIdx].todayMinutes || 0);

    // 1. Climbed to #1 in Mr. Abadi class!
    if (prevMyIdx > 0 && nextMyIdx === 0) {
      alertThrottled('rank1', () => {
        showStatus('قهرمان امروز کلاس شدی!', 'الان نفر اول لیگ کلاسی آقای ابدی هستی', 'ok', 4200);
        playVoiceLine('rank_1');
        fireConfetti(22);
      }, 15 * 60 * 1000);
      return;
    }

    // 2. Overtake pinned rival!
    const rivalKey = normalizeFa(config.settings.rivalName || '');
    if (rivalKey) {
      const prevR = prevBoard.find((x) => normalizeFa(x.displayName) === rivalKey);
      const nextR = nextBoard.find((x) => normalizeFa(x.displayName) === rivalKey);
      if (prevR && nextR) {
        const prevDiff = Number(prevBoard[prevMyIdx].todayMinutes || 0) - Number(prevR.todayMinutes || 0);
        const nextDiff = myMins - Number(nextR.todayMinutes || 0);
        if (prevDiff < 0 && nextDiff >= 0) {
          alertThrottled(`beat:${rivalKey}`, () => {
            showStatus(`از ${nextR.displayName} جلو زدی!`, `${shortDurFa(nextDiff)} جلو افتادی`, 'ok', 4200);
            playVoiceLine('rival_beat');
            fireConfetti(20);
          });
        }
      }
    }

    // 3. Someone overtook you OR crept within 15 minutes behind!
    if (nextMyIdx > prevMyIdx) {
      const overtaker = nextBoard[nextMyIdx - 1];
      if (overtaker) {
        alertThrottled(`overtake:${normalizeFa(overtaker.displayName)}`, () => {
          showStatus(`هشدار! ${overtaker.displayName} ازت جلو زد`, `فقط ${shortDurFa(Math.max(1, (overtaker.todayMinutes || 0) - myMins))} عقبی — جبرانش کن!`, 'warn', 4200);
          playVoiceLine('rival_overtake');
        });
      }
    } else if (nextMyIdx + 1 < nextBoard.length) {
      const chaser = nextBoard[nextMyIdx + 1];
      const gap = myMins - Number(chaser.todayMinutes || 0);
      if (gap > 0 && gap <= 15) {
        alertThrottled(`close:${normalizeFa(chaser.displayName)}`, () => {
          showStatus(`${chaser.displayName} نزدیکت شد!`, `فقط ${shortDurFa(gap)} باهات فاصله داره`, 'warn', 3800);
          playVoiceLine('rival_close');
        });
      }
    }
  }

  async function toggleRival(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    const isSame = normalizeFa(config.settings.rivalName || '') === normalizeFa(clean);
    config.settings.rivalName = isSame ? '' : clean;
    await window.studyfaAPI.saveConfig(config);
    renderRivalBar();
    renderDailyBoard();
    showStatus(isSame ? 'دوئل لغو شد' : `${clean} رقیب امروزت شد!`, isSame ? '' : 'نوار مقایسه زنده توی تب مطالعه اضافه شد', 'ok', 2200);
  }

  function renderRivalBar() {
    const bar = $('rivalBar');
    if (!bar) return;
    const rKey = normalizeFa(config.settings.rivalName || '');
    if (!rKey || !dailyBoard.length) { bar.hidden = true; return; }
    const rival = dailyBoard.find((x) => normalizeFa(x.displayName) === rKey);
    if (!rival) { bar.hidden = true; return; }
    const myName = config.community?.isAbadiStudent ? normalizeFa(config.community?.displayName || '') : '';
    const meRow = myName ? dailyBoard.find((x) => normalizeFa(x.displayName) === myName) : null;
    const myMin = Math.max(Math.round((stats.totalSeconds || 0) / 60), Number(meRow?.todayMinutes || 0));
    const rvMin = Number(rival.todayMinutes || 0);
    const diff = myMin - rvMin;
    bar.hidden = false;
    $('rivalNames').textContent = `تو ${shortDurFa(myMin)} ⇄ ${rival.displayName} ${shortDurFa(rvMin)}`;
    const gapEl = $('rivalGap');
    gapEl.className = `rival-gap${diff >= 0 ? ' ahead' : ''}`;
    gapEl.textContent = diff > 0 ? `${shortDurFa(diff)} جلویی!` : diff < 0 ? `${shortDurFa(Math.abs(diff))} عقبی` : 'برابر!';
    const pct = myMin + rvMin > 0 ? Math.max(8, Math.min(92, Math.round((myMin / (myMin + rvMin)) * 100))) : 50;
    $('rivalFill').style.width = `${pct}%`;
  }

  function broadcastTitleForUser() {
    const isAbadi = Boolean(config.community?.isAbadiStudent);
    return isAbadi ? 'پیام مهم مدیریت / آقای ابدی' : 'اطلاعیه مهم مدیریت';
  }
  function isBroadcastUnread() {
    const bNorm = normalizeFa(broadcastData?.text || '');
    if (!bNorm) return false;
    return bNorm !== (config.settings.lastAckBroadcastText || '');
  }
  function openBroadcastModal(fromUserClick = false) {
    const modal = $('broadcastModal');
    const txt = String(broadcastData?.text || '').trim();
    if (!modal || !txt) return;
    if (!fromUserClick && (updateBlocking || document.querySelector('dialog[open], .syl-cine-stage'))) return;
    if (mode !== 'hub') setMode('hub', { focus: true });
    if ($('bcModalTitle')) $('bcModalTitle').textContent = broadcastTitleForUser();
    if ($('bcModalText')) $('bcModalText').textContent = txt;
    if ($('bcModalDate')) {
      const d = String(broadcastData?.updatedAt || '').trim();
      $('bcModalDate').textContent = d ? `زمان ارسال: ${d}` : 'اعلان ویژه برای همه کاربران';
    }
    if ($('bcModalKicker')) $('bcModalKicker').textContent = isBroadcastUnread() ? '🔥 اطلاعیه مهم جدید' : '📣 پیام مدیریت';
    modal.hidden = false;
    broadcastModalOpen = true;
    setIgnoreMouseSafe(false);
    if (fromUserClick) playChime('open');
  }
  function closeBroadcastModal(acknowledge = false) {
    const modal = $('broadcastModal');
    if (modal) modal.hidden = true;
    broadcastModalOpen = false;
    const bNorm = normalizeFa(broadcastData?.text || '');
    if (bNorm) {
      broadcastSnoozedKey = bNorm;
      if (acknowledge) {
        config.settings.lastAckBroadcastText = bNorm;
        config.settings.lastSeenBroadcastText = bNorm;
        window.studyfaAPI.saveConfig(config).catch(() => {});
      }
    }
    renderBroadcast();
  }
  function renderBroadcast() {
    const txt = String(broadcastData?.text || '').trim();
    const unread = isBroadcastUnread();
    // Hide duplicate inside smartTickerDock carousel so it shines in the prominent top card!
    const box = $('broadcastBanner');
    if (box) box.hidden = true;
    const pin = $('broadcastPinCard');
    if (pin) {
      pin.hidden = !txt;
      pin.classList.toggle('is-unread', unread);
      if (!pin.hidden) {
        if ($('bcPinTitle')) $('bcPinTitle').textContent = broadcastTitleForUser();
        if ($('bcPinText')) $('bcPinText').textContent = txt;
        if ($('bcPinNew')) $('bcPinNew').hidden = !unread;
      }
    }
    if (typeof syncSmartDock === 'function') syncSmartDock();
  }

  function getContestPhase() {
    const now = Date.now();
    if (now < CONTEST_SEASON.startAtMs) return 'upcoming';
    if (now >= CONTEST_SEASON.endAtMs) return 'ended';
    return 'active';
  }
  function isContestNoticeVisible() {
    return Date.now() < CONTEST_SEASON.noticeHideAfterMs;
  }

  function formatContestCountdown(targetMs) {
    const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
    if (diff <= 0) return 'پایان یافته';
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    const p2 = (x) => String(x).padStart(2, '0');
    if (d > 0) return `${toFa(d)} روز و ${toFa(p2(h))}:${toFa(p2(m))}:${toFa(p2(s))}`;
    return `${toFa(p2(h))}:${toFa(p2(m))}:${toFa(p2(s))}`;
  }

  function formatContestClockCompact() {
    const phase = getContestPhase();
    if (phase === 'ended') return 'پایان یافته';
    const target = phase === 'upcoming' ? CONTEST_SEASON.startAtMs : CONTEST_SEASON.endAtMs;
    const diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    const p2 = (x) => String(x).padStart(2, '0');
    if (d > 0) return `${toFa(d)} روز ${toFa(p2(h))}:${toFa(p2(m))}`;
    return `${toFa(p2(h))}:${toFa(p2(m))}:${toFa(p2(s))}`;
  }

  function getVerifiedPetWinnerTight() {
    if (getContestPhase() !== 'ended') return '';
    if (!last7DaysBoard.length) return '';
    const top = last7DaysBoard[0];
    if (!top || (Number(top.todayMinutes) || 0) <= 0) return '';
    return tightFa(top.displayName || '');
  }

  function isMyVerifiedWin() {
    if (!config.community?.isAbadiStudent) return false;
    const w = getVerifiedPetWinnerTight();
    if (!w) return false;
    return tightFa(config.community?.displayName || '') === w;
  }

  // 5-Day 3D Islands Event — 1-of-1 Limited Legendary Defense-Teacher Owl «چ.خ» (OPEN TO ALL!)
  const CHKH_EVENT = {
    id: 'chkh-owl-5d',
    startMs: Date.parse('2026-12-28T14:50:00+03:30'),
    endMs: Date.parse('2027-01-02T23:59:59+03:30'),
    noticeHideAfterMs: Date.parse('2027-01-02T23:59:59+03:30') + 3 * 86400 * 1000,
    petId: 5,
  };
  function getChkhEventPhase() {
    const now = Date.now();
    if (now < CHKH_EVENT.startMs) return 'upcoming';
    if (now < CHKH_EVENT.endMs) return 'active';
    return 'ended';
  }
  function isChkhNoticeVisible() {
    return Date.now() < CHKH_EVENT.noticeHideAfterMs;
  }
  function getVerifiedChkhWinnerTight() {
    if (getChkhEventPhase() !== 'ended') return '';
    if (!chkhEventBoard.length) return '';
    const top = chkhEventBoard[0];
    if (!top || (Number(top.points) || 0) <= 0) return '';
    return tightFa(top.displayName || '');
  }
  function isMyChkhWin() {
    const w = getVerifiedChkhWinnerTight();
    if (!w) return false;
    return tightFa(config.community?.displayName || social.userName || '') === w;
  }
  function openChkhArena() {
    activeTab = 'league';
    renderHub();
    loadDailyBoard(true);
    setTimeout(() => { $('chkhEventCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
  }
  function drawChkhCanvases() {
    const PP = window.PixelPark;
    if (!PP?.renderPetPreview) return;
    if ($('chkhBannerCv') && mode === 'hub' && activeTab === 'study' && !$('chkhEventBanner')?.hidden) {
      PP.renderPetPreview($('chkhBannerCv'), CHKH_EVENT.petId, contestAnimFrame);
    }
    if ($('chkhHeroCv') && mode === 'hub' && activeTab === 'league' && !$('chkhEventCard')?.hidden) {
      PP.renderPetPreview($('chkhHeroCv'), CHKH_EVENT.petId, contestAnimFrame);
    }
  }
  function updateChkhClocks() {
    if (!isChkhNoticeVisible()) {
      if ($('chkhEventBanner')) $('chkhEventBanner').hidden = true;
      if ($('chkhEventCard')) $('chkhEventCard').hidden = true;
      return;
    }
    const phase = getChkhEventPhase();
    const leader = chkhEventBoard[0] || null;
    const pts = Math.max(0, Math.floor(Number(chkhEventState?.points) || 0));
    if (phase === 'ended') {
      if ($('chkhBannerClock')) $('chkhBannerClock').textContent = 'پایان یافت';
      if ($('chkhBannerMeta')) $('chkhBannerMeta').textContent = leader ? `پایان یافت — رسید به ${leader.displayName}` : 'پایان یافت';
      if ($('chkhBannerCta')) $('chkhBannerCta').textContent = 'نتیجه';
      if ($('chkhClockLbl')) $('chkhClockLbl').textContent = 'وضعیت';
      if ($('chkhClock')) $('chkhClock').textContent = 'پایان یافت';
      if ($('chkhClockBox')) { $('chkhClockBox').classList.remove('live'); $('chkhClockBox').classList.add('ended'); }
      return;
    }
    const target = phase === 'upcoming' ? CHKH_EVENT.startMs : CHKH_EVENT.endMs;
    const full = formatContestCountdown(target);
    const diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
    const d = Math.floor(diff / 86400), h = Math.floor((diff % 86400) / 3600), m = Math.floor((diff % 3600) / 60);
    const p2 = (x) => String(x).padStart(2, '0');
    const compact = d > 0 ? `${toFa(d)} روز ${toFa(p2(h))}:${toFa(p2(m))}` : `${toFa(p2(h))}:${toFa(p2(m))}`;
    if ($('chkhBannerClock')) $('chkhBannerClock').textContent = compact;
    if ($('chkhBannerMeta')) {
      $('chkhBannerMeta').textContent = leader && leader.points > 0
        ? `امتیاز تو: ${toFa(pts)} | پیشتاز: ${leader.displayName} — ${toFa(leader.points)} امتیاز`
        : `امتیاز تو: ${toFa(pts)} — بیشترین استفاده واقعی از جزیره‌های ۳بعدی`;
    }
    if ($('chkhBannerCta')) $('chkhBannerCta').textContent = 'جزیره‌ها ←';
    if ($('chkhClockLbl')) $('chkhClockLbl').textContent = phase === 'upcoming' ? 'تا شروع' : 'زمان باقی‌مانده';
    if ($('chkhClock')) $('chkhClock').textContent = full;
    if ($('chkhClockBox')) { $('chkhClockBox').classList.add('live'); $('chkhClockBox').classList.remove('ended'); }
  }
  function renderChkhEvent() {
    const show = isChkhNoticeVisible();
    const phase = getChkhEventPhase();
    const leader = chkhEventBoard[0] || null;
    if ($('chkhEventBanner')) {
      $('chkhEventBanner').hidden = !show;
      $('chkhEventBanner').classList.toggle('is-ended', phase === 'ended');
    }
    if ($('chkhEventCard')) {
      $('chkhEventCard').hidden = !show;
      $('chkhEventCard').classList.toggle('is-ended', phase === 'ended');
    }
    if (!show) return;
    updateChkhClocks();
    drawChkhCanvases();
    const pts = Math.max(0, Math.floor(Number(chkhEventState?.points) || 0));
    const mins = Math.max(0, Math.floor(Number(chkhEventState?.activeMinutes) || 0));
    if ($('chkhMyPts')) $('chkhMyPts').textContent = `${toFa(pts)} امتیاز`;
    if ($('chkhMyMin')) $('chkhMyMin').textContent = `${toFa(mins)}د`;
    if ($('chkhGoLessonsBtn')) $('chkhGoLessonsBtn').hidden = phase === 'ended';
    if ($('chkhRulesBox')) $('chkhRulesBox').hidden = phase === 'ended';
    if ($('chkhCardSub')) {
      $('chkhCardSub').innerHTML = phase === 'ended'
        ? (leader ? `پایان یافت — پت افسانه‌ای ۱/۱ «ج.خ» رسید به <strong></strong>. (۳ روز بعد حذف خودکار)` : 'پایان یافت. (۳ روز بعد حذف خودکار)')
        : 'هرکی تا پایان ۵ روز بیشترین استفاده واقعی رو از تب «درس‌ها» (جزیره‌های ۳بعدی) داشته باشه، تنها صاحب جغد افسانه‌ای <strong>ج.خ</strong> میشه!';
      if (phase === 'ended' && leader && $('chkhCardSub').querySelector('strong')) {
        $('chkhCardSub').querySelector('strong').textContent = leader.displayName;
      }
    }
    const boardEl = $('chkhEventBoard');
    const hint = $('chkhApiHint');
    if (boardEl) {
      if (phase === 'ended') {
        boardEl.innerHTML = ''; boardEl.hidden = true;
        if (hint) hint.hidden = true;
      } else {
        boardEl.hidden = false;
        boardEl.innerHTML = '';
        if (!chkhEventBoard.length) {
          boardEl.innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">هنوز امتیازی ثبت نشده — همین الان برو تب «درس‌ها» تا نفر اول بشی!</div>`;
        } else {
          const myTight = tightFa(config.community?.displayName || social.userName || '');
          chkhEventBoard.slice(0, 10).forEach((row, idx) => {
            const isMe = myTight && tightFa(row.displayName) === myTight;
            const el = document.createElement('div');
            el.className = `contest-row${idx === 0 ? ' is-leader' : ''}${isMe ? ' is-me' : ''}`;
            el.innerHTML = `<div class="contest-row-left"><span class="contest-rank-num">${toFa(idx + 1)}</span><div class="contest-row-copy"><strong></strong><span></span></div></div><div class="contest-row-right"><span class="contest-row-time">${toFa(row.points)} امتیاز</span><span class="contest-badge ${idx === 0 ? 'owner' : ''}">${idx === 0 ? 'صاحب فعلی ج.خ' : `${toFa(row.minutes)}د`}</span></div>`;
            el.querySelector('strong').textContent = isMe ? `${row.displayName} (شما)` : row.displayName;
            el.querySelector('.contest-row-copy span').textContent = `${toFa(row.minutes)} دقیقه فعالیت واقعی`;
            boardEl.appendChild(el);
          });
        }
        if (hint) {
          const oldApi = boardApiVersion && boardApiVersion < '8.6.0';
          hint.hidden = !oldApi;
          if (oldApi) hint.textContent = 'توجه: امتیاز خودت ذخیره میشه؛ برای جدول زنده همه روی سرور باید نسخه جدید Code.gs (8.6.0) روی گوگل‌شیت Deploy بشه.';
        }
      }
    }
    const claimBtn = $('chkhClaimBtn');
    if (claimBtn) {
      const wonAlready = Number(chkhEventState?.wonPetId) === CHKH_EVENT.petId || Number(config.settings?.wonPetId) === CHKH_EVENT.petId;
      claimBtn.hidden = !(phase === 'ended' && isMyChkhWin() && !wonAlready);
    }
  }

  function getMyAllowedPetId() {
    if (Number(chkhEventState?.wonPetId) === CHKH_EVENT.petId || (Number(config.settings?.wonPetId) === CHKH_EVENT.petId && config.settings?.wonPetSeason === CHKH_EVENT.id)) {
      if (getChkhEventPhase() === 'ended' && chkhEventBoard.length > 0 && !isMyChkhWin()) return 0;
      return CHKH_EVENT.petId;
    }
    const gift = getFreePetGrant(config.community?.displayName, social.userName);
    if (gift) return gift.petId;
    const id = Math.max(0, Math.min(5, Number(config.settings?.wonPetId) || 0));
    if (!id || config.settings?.wonPetSeason !== CONTEST_SEASON.id) return 0;
    if (getContestPhase() === 'ended' && last7DaysBoard.length > 0 && !isMyVerifiedWin()) return 0;
    return id;
  }

  // 24-Hour «ولف کات کارگر» Event — COMPLETED! Winner: محمد هادی کارگر (auto-hides after 3 days!)
  const WOLF_EVENT = {
    id: 'wolfcut-kargar-24h',
    startMs: Date.parse('2026-12-27T00:00:00+03:30'),
    endMs: Date.parse('2026-12-28T00:00:00+03:30'),
    noticeHideAfterMs: Date.parse('2026-12-31T14:19:00+03:30'), // exact 3-day auto-removal!
    winnerDisplayName: 'محمد هادی کارگر',
    hairId: 10,
  };
  function isWolfNoticeVisible() {
    return Date.now() < WOLF_EVENT.noticeHideAfterMs;
  }

  let cosmosSeasonData = null;
  let cosmosModalOpen = false;

  function getCosmosMyNames() {
    return [tightFa(config.community?.displayName), tightFa(social.userName)].filter(Boolean);
  }
  function getCosmosMyRecord() {
    const names = getCosmosMyNames();
    const list = Array.isArray(cosmosSeasonData?.members) ? cosmosSeasonData.members : [];
    if (!names.length || !list.length) return null;
    return list.find((m) => names.includes(tightFa(m?.displayName))) || null;
  }
  function getCosmosLead() {
    if (!config.community?.isAbadiStudent || !window.CosmosSeason?.isVisible?.()) return '';
    const sp = Number(cosmosSeasonData?.solarPower) || 0;
    const lp = Number(cosmosSeasonData?.lunarPower) || 0;
    if (sp === lp || (sp === 0 && lp === 0)) return '';
    return sp > lp ? 'solar' : 'lunar';
  }
  function getUnlockedCosmosThemes() {
    const out = new Set();
    if (!config.community?.isAbadiStudent) return out;
    const rec = getCosmosMyRecord();
    const day = Number(rec?.orbitDay) || 1;
    if (day >= 4) out.add('cosmos-winter');
    if (day >= 7) out.add('cosmos-nebula');
    const saved = Array.isArray(config.settings?.unlockedCosmosThemes) ? config.settings.unlockedCosmosThemes : [];
    for (const t of saved) out.add(t);
    return out;
  }
  function getCosmosUnlockedCosmetics() {
    const outfits = [], accessories = [], pets = [];
    if (!config.community?.isAbadiStudent || !window.CosmosSeason) return { outfits, accessories, pets };
    if (Date.now() < window.CosmosSeason.END_MS) return { outfits, accessories, pets };
    const rec = getCosmosMyRecord();
    if (!rec) return { outfits, accessories, pets };
    const sp = Number(cosmosSeasonData?.solarPower) || 0;
    const lp = Number(cosmosSeasonData?.lunarPower) || 0;
    const winFac = sp === lp ? '' : (sp > lp ? 'solar' : 'lunar');
    const myFac = rec.faction || config.settings?.cosmosFaction || '';
    const myName = tightFa(rec.displayName);
    const orb = Array.isArray(cosmosSeasonData?.orbitBoard) ? cosmosSeasonData.orbitBoard : [];
    const orbIdx = orb.findIndex((r) => tightFa(r?.name) === myName);
    const sBoard = Array.isArray(cosmosSeasonData?.solarBoard) ? cosmosSeasonData.solarBoard : [];
    const lBoard = Array.isArray(cosmosSeasonData?.lunarBoard) ? cosmosSeasonData.lunarBoard : [];
    if ((Number(rec.orbitDay) || 0) >= 7) { outfits.push(6); pets.push(8); }
    if (orbIdx === 0) accessories.push(11);
    else if (orbIdx === 1) accessories.push(13);
    else if (orbIdx === 2) accessories.push(12);
    if (myFac && winFac && myFac === winFac && !accessories.includes(13)) accessories.push(13);
    if (sBoard[0] && tightFa(sBoard[0].name) === myName && sBoard[0].pts > 0) pets.push(6);
    if (lBoard[0] && tightFa(lBoard[0].name) === myName && lBoard[0].pts > 0) pets.push(7);
    return { outfits, accessories, pets };
  }
  function buildCosmosOptions() {
    const rec = getCosmosMyRecord();
    const myFac = rec?.faction || config.settings?.cosmosFaction || '';
    const minToday = Math.floor((Number(stats?.totalSeconds) || 0) / 60);
    return {
      seasonId: window.CosmosSeason?.SEASON_ID || 'cosmos-dey-1405',
      faction: myFac === 'solar' || myFac === 'lunar' ? myFac : '',
      solarPower: Number(cosmosSeasonData?.solarPower) || 0,
      lunarPower: Number(cosmosSeasonData?.lunarPower) || 0,
      myFactionPts: Number(rec?.factionPts) || 0,
      myOrbitDay: Math.max(1, Math.min(7, Number(rec?.orbitDay) || 1)),
      myOrbitScore: Number(rec?.orbitScore) || 0,
      shieldUsed: Boolean(rec?.shieldUsed),
      todayDone: minToday >= 60,
      solarBoard: Array.isArray(cosmosSeasonData?.solarBoard) ? cosmosSeasonData.solarBoard : [],
      lunarBoard: Array.isArray(cosmosSeasonData?.lunarBoard) ? cosmosSeasonData.lunarBoard : [],
      orbitBoard: Array.isArray(cosmosSeasonData?.orbitBoard) ? cosmosSeasonData.orbitBoard : [],
      soundOn: config.settings?.soundChimes !== false,
      onPickFaction: async (fac) => {
        if (fac !== 'solar' && fac !== 'lunar') return;
        if (!config.community?.isAbadiStudent) return;
        if (config.settings.cosmosFaction === 'solar' || config.settings.cosmosFaction === 'lunar') return;
        config.settings.cosmosFaction = fac;
        await window.studyfaAPI.saveConfig(config);
        renderCosmosBanner();
        try { await window.studyfaAPI.communitySyncNow(true); } catch { /* ignore */ }
        await loadDailyBoard(true);
      },
      onClose: closeCosmosModal,
    };
  }
  function syncCosmosThemeButtons() {
    const unlocked = getUnlockedCosmosThemes();
    document.querySelectorAll('[data-cosmos-theme]').forEach((btn) => {
      const tid = btn.dataset.cosmosTheme;
      const open = unlocked.has(tid);
      btn.classList.toggle('is-locked', !open);
      const label = tid === 'cosmos-winter' ? 'کیهان زمستانی' : 'سحابی کیهانی';
      const sw = btn.querySelector('.sw');
      const swHtml = sw ? sw.outerHTML : '';
      btn.innerHTML = `${swHtml}${open ? label : `🔒 ${label}`}`;
      btn.title = open ? 'باز شده — برای اعمال کلیک کن!' : (tid === 'cosmos-winter' ? 'با رسیدن به مدار ۴ باز می‌شود' : 'با رسیدن به مدار ۷ باز می‌شود');
    });
  }
  function renderCosmosBanner() {
    syncCosmosThemeButtons();
    const banner = $('cosmosEventBanner');
    if (!banner) return;
    const isAbadi = Boolean(config.community?.isAbadiStudent);
    const vis = Boolean(isAbadi && window.CosmosSeason?.isVisible?.());
    banner.hidden = !vis;
    if (!vis) return;
    const sp = Number(cosmosSeasonData?.solarPower) || 0;
    const lp = Number(cosmosSeasonData?.lunarPower) || 0;
    const rec = getCosmosMyRecord();
    const myFac = rec?.faction || config.settings?.cosmosFaction || '';
    const active = Boolean(window.CosmosSeason?.isActive?.());
    const remMs = Math.max(0, (window.CosmosSeason?.END_MS || 0) - Date.now());
    const remDays = Math.floor(remMs / 86400000);
    const remHrs = Math.floor((remMs % 86400000) / 3600000);
    banner.classList.toggle('is-solar', myFac === 'solar');
    banner.classList.toggle('is-lunar', myFac === 'lunar');
    banner.classList.toggle('is-ended', !active);
    if ($('cosBannerClock')) {
      $('cosBannerClock').textContent = active ? `${toFa(remDays)}روز ${toFa(remHrs)}س` : 'پایان یافت';
    }
    if ($('cosBannerMeta')) {
      const leadTxt = sp === lp ? 'نبرد برابر!' : (sp > lp ? `خورشیدی پیشتاز (${toFa(sp)})` : `مهتاب پیشتاز (${toFa(lp)})`);
      $('cosBannerMeta').textContent = myFac
        ? `مدار ${toFa(rec?.orbitDay || 1)}/۷ • ${leadTxt}`
        : `جناحتو انتخاب کن • ${leadTxt}`;
    }
    if ($('cosBannerCta')) $('cosBannerCta').textContent = active ? (myFac ? 'آرنا ←' : 'انتخاب جناح') : 'نتایج';
  }
  function openCosmosModal(tab = 'war') {
    if (!config.community?.isAbadiStudent || !window.CosmosSeason) return;
    const modal = $('cosmosModal'), host = $('cosmosHost');
    if (!modal || !host) return;
    clearAllFullscreenOverlays();
    cosmosModalOpen = true;
    modal.hidden = false;
    setIgnoreMouseSafe(false);
    window.studyfaAPI?.setParkWide?.(true);
    window.CosmosSeason.mount(host, buildCosmosOptions());
    window.CosmosSeason.setTab(tab);
    loadDailyBoard(true);
  }
  function closeCosmosModal() {
    cosmosModalOpen = false;
    if ($('cosmosModal')) $('cosmosModal').hidden = true;
    window.CosmosSeason?.stop?.();
    const isBento = (config.settings.uiLayout || 'bento') !== 'classic';
    const wantWide = mode === 'hub' && (isBento || activeTab === 'park' || activeTab === 'calendar' || activeTab === 'lessons');
    lastWideSent = wantWide;
    window.studyfaAPI?.setParkWide?.(wantWide);
  }

  function getMyAvatarUnlocks() {
    const hairs = Array.isArray(eventState?.unlockedHairs) ? eventState.unlockedHairs.slice() : [];
    if (Number(eventState?.wonHairId) === WOLF_EVENT.hairId && !hairs.includes(WOLF_EVENT.hairId)) hairs.push(WOLF_EVENT.hairId);
    const cos = getCosmosUnlockedCosmetics();
    const outfits = Array.from(new Set([...(Array.isArray(eventState?.unlockedOutfits) ? eventState.unlockedOutfits : []), ...cos.outfits]));
    const accessories = Array.from(new Set([...(Array.isArray(eventState?.unlockedAccessories) ? eventState.unlockedAccessories : []), ...cos.accessories]));
    const pets = Array.from(new Set([...(Array.isArray(eventState?.unlockedPets) ? eventState.unlockedPets : []), ...cos.pets]));
    return { hairs, outfits, accessories, pets };
  }

  function getWolfEventPhase() {
    const now = Date.now();
    if (now < WOLF_EVENT.startMs) return 'upcoming';
    if (now < WOLF_EVENT.endMs) return 'active';
    return 'ended';
  }

  function fmtEventClockHms(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  function fmtWolfCountdown(targetMs) {
    const remSec = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
    return fmtEventClockHms(remSec);
  }

  function isMyWolfEventWin() {
    if (getWolfEventPhase() !== 'ended') return false;
    const myName = config.community?.displayName || social.userName || '';
    if (window.PixelPark?.isKargarName?.(myName)) return true;
    const myTight = tightFa(myName);
    if (!myTight) return false;
    return myTight === tightFa(WOLF_EVENT.winnerDisplayName);
  }

  function buildWolfPreviewAvatar() {
    const base = getMyAvatar(getMyAllowedPetId());
    return { ...base, hairStyle: WOLF_EVENT.hairId, accessory: 0 };
  }

  function drawWolfCanvases() {
    const PP = window.PixelPark;
    if (!PP?.renderAvatarPreview) return;
    const av = buildWolfPreviewAvatar();
    const u = { hairs: [WOLF_EVENT.hairId] };
    const f = Math.floor(Date.now() / 190);
    if ($('wolfBannerCv') && mode === 'hub' && activeTab === 'study' && !$('wolfEventBanner')?.hidden) {
      PP.renderAvatarPreview($('wolfBannerCv'), av, 0, { mode: 'desk', unlocks: u, frame: f });
    }
    if ($('wolfHeroCv') && mode === 'hub' && activeTab === 'league' && !$('wolfEventCard')?.hidden) {
      PP.renderAvatarPreview($('wolfHeroCv'), av, 0, { mode: 'stand', unlocks: u, frame: f });
    }
    if ($('parkWolfCv') && mode === 'hub' && activeTab === 'park' && !$('parkWolfStrip')?.hidden) {
      PP.renderAvatarPreview($('parkWolfCv'), av, 0, { mode: 'desk', unlocks: u, frame: f });
    }
    if ($('edWolfCv') && mode === 'hub' && activeTab === 'park' && !$('parkEditor')?.hidden) {
      PP.renderAvatarPreview($('edWolfCv'), av, 0, { mode: 'stand', unlocks: u, frame: f });
    }
  }

  let lastWolfPhase = '';

  function updateWolfClocks() {
    const phase = getWolfEventPhase();
    if (lastWolfPhase && lastWolfPhase !== phase) {
      lastWolfPhase = phase;
      renderWolfEvent();
      return;
    }
    lastWolfPhase = phase;
    if (!isWolfNoticeVisible()) {
      if ($('wolfEventBanner')) $('wolfEventBanner').hidden = true;
      if ($('wolfEventCard')) $('wolfEventCard').hidden = true;
      if ($('parkWolfStrip')) $('parkWolfStrip').hidden = true;
      return;
    }
    if (phase === 'ended') {
      if ($('wolfBannerTitle')) $('wolfBannerTitle').textContent = 'ولف کات کارگر';
      if ($('wolfBannerClock')) $('wolfBannerClock').textContent = 'پایان یافت';
      if ($('wolfBannerMeta')) $('wolfBannerMeta').textContent = `رسید به ${WOLF_EVENT.winnerDisplayName}`;
      if ($('wolfBannerCta')) $('wolfBannerCta').textContent = 'نتیجه';
      if ($('wolfClockLbl')) $('wolfClockLbl').textContent = 'وضعیت';
      if ($('wolfClock')) $('wolfClock').textContent = 'پایان یافت';
      if ($('wolfClockBox')) {
        $('wolfClockBox').classList.remove('live');
        $('wolfClockBox').classList.add('ended');
      }
      if ($('parkWolfText')) $('parkWolfText').textContent = `ولف کات کارگر • رسید به ${WOLF_EVENT.winnerDisplayName}`;
      if ($('parkWolfTime')) $('parkWolfTime').textContent = 'پایان';
      return;
    }
    const targetMs = phase === 'upcoming' ? WOLF_EVENT.startMs : WOLF_EVENT.endMs;
    const clock = fmtWolfCountdown(targetMs);
    const label = phase === 'upcoming' ? 'تا شروع ۱۲ امشب' : 'تا ۱۲ شب فردا';
    const isMeKargar = Boolean(window.PixelPark?.isKargarName && (window.PixelPark.isKargarName(config.community?.displayName || '') || window.PixelPark.isKargarName(social.userName || '')));
    const inAppSec = Math.floor(Math.max(Number(stats?.wolfEventSeconds) || 0, Number(eventState?.seconds) || 0));
    const sec = inAppSec;
    const minTxt = `${toFa(Math.floor(sec / 60))}د`;
    if ($('wolfBannerClock')) $('wolfBannerClock').textContent = phase === 'upcoming' ? `شروع: ${clock}` : `زنده: ${clock}`;
    if ($('wolfBannerMeta')) {
      $('wolfBannerMeta').textContent = phase === 'upcoming'
        ? 'از ۱۲ امشب تا ۱۲ شب فردا'
        : `تایمر ثبت‌شده تو: ${minTxt}`;
    }
    if ($('wolfClockLbl')) $('wolfClockLbl').textContent = label;
    if ($('wolfClock')) $('wolfClock').textContent = clock;
    if ($('wolfClockBox')) {
      $('wolfClockBox').classList.toggle('live', phase === 'active');
      $('wolfClockBox').classList.remove('ended');
    }
    if ($('wolfMyTimer')) $('wolfMyTimer').textContent = fmtEventClockHms(sec);
    if ($('parkWolfTime')) $('parkWolfTime').textContent = phase === 'upcoming' ? `شروع ${clock}` : clock;
  }

  function renderWolfEvent() {
    const isAbadi = Boolean(config.community?.isAbadiStudent);
    const phase = getWolfEventPhase();
    const show = isAbadi && isWolfNoticeVisible();
    // Keep Wolf Cut off Tab 1 (Study) banner ONLY; Tab 2 League card & Tab 4 Park strip stay untouched!
    if ($('wolfEventBanner')) $('wolfEventBanner').hidden = true;
    if ($('wolfEventCard')) {
      $('wolfEventCard').hidden = !show;
      $('wolfEventCard').classList.toggle('is-ended', phase === 'ended');
    }
    if ($('parkWolfStrip')) $('parkWolfStrip').hidden = !show;
    if (!show) return;

    updateWolfClocks();
    updateChkhClocks();
    drawWolfCanvases();

    // Ended state: clean, zero-hype winner notice for محمد هادی کارگر only!
    const listEl = $('wolfEventBoard');
    if (phase === 'ended') {
      if (listEl) { listEl.innerHTML = ''; listEl.hidden = true; }
      if ($('wolfEventApiHint')) $('wolfEventApiHint').hidden = true;
      const hasWon = getMyAvatarUnlocks().hairs.includes(WOLF_EVENT.hairId);
      if ($('wolfEventClaimBtn')) $('wolfEventClaimBtn').hidden = !(isMyWolfEventWin() && !hasWon);
      return;
    }
    if (listEl) {
      listEl.hidden = false;
      listEl.innerHTML = '';
      if (!wolfEventBoard.length) {
        const empty = document.createElement('div');
        empty.className = 'card-sub';
        empty.style.cssText = 'text-align:center;padding:8px;border:1px dashed var(--border);border-radius:11px;';
        empty.textContent = phase === 'upcoming'
          ? 'مسابقه به‌زودی شروع می‌شود.'
          : 'در حال بارگذاری رتبه‌بندی…';
        listEl.appendChild(empty);
      } else {
        const myTight = tightFa(config.community?.displayName || '');
        wolfEventBoard.slice(0, 6).forEach((row, idx) => {
          const r = document.createElement('div');
          r.className = `contest-row${idx === 0 ? ' is-leader' : ''}${tightFa(row.displayName) === myTight ? ' is-me' : ''}`;
          r.innerHTML = `<div class="contest-row-left"><span class="contest-rank-num">${toFa(idx + 1)}</span><div class="contest-row-copy"><strong></strong><span></span></div></div><div class="contest-row-right"><span class="contest-row-time">${shortDurFa(row.minutes)}</span><span class="contest-badge ${idx === 0 ? 'owner' : 'chaser'}">${idx === 0 ? 'پیشتاز' : 'در تعقیب'}</span></div>`;
          r.querySelector('strong').textContent = row.displayName;
          r.querySelector('.contest-row-copy span').textContent = row.source === 'studyfa_exception' ? 'از استادیفا' : 'تایمر داخل برنامه';
          listEl.appendChild(r);
        });
      }
    }
    if ($('wolfEventApiHint')) $('wolfEventApiHint').hidden = true;
    if ($('wolfEventClaimBtn')) $('wolfEventClaimBtn').hidden = true;
  }

  function openWolfEventArena() {
    activeTab = 'league';
    renderHub();
    loadDailyBoard(true);
    setTimeout(() => $('wolfEventCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }

  function buildWolfAnnouncementText() {
    const phase = getWolfEventPhase();
    return [
      '🐺🔥 جام ۲۴ ساعته و انحصاری «ولف کات کارگر»! 🔥🐺',
      '',
      '⏰ زمان: از ۱۲ امشب (۶ دی) تا ۱۲ شب فردا (۷ دی) — فقط ۲۴ ساعت!',
      '🎁 جایزه افسانه‌ای: مدل موی فوق‌خفن و قفل‌شده «ولف کات کارگر» که دقیقاً ساعت ۱۲ شب فردا به نفر اول تحویل داده می‌شه!',
      '',
      '⚠️ قانون طلایی: توی این ایونت **فقط آنلاین بودن با تایمر فعال داخل برنامه Studyfa Island** شمرده می‌شه — ساعت مطالعه مستقیم از سایت استادیفا حساب نمی‌شه!',
      '⚖️ استثنای ویژه و یک‌باره: فقط محمد هادی کارگر به‌خاطر باگ برنامه از ساعت استادیفاش حساب می‌شه.',
      phase === 'active'
        ? `⏳ زمان باقی‌مانده: ${fmtWolfCountdown(WOLF_EVENT.endMs)}`
        : (phase === 'upcoming' ? `⏳ تا شروع: ${fmtWolfCountdown(WOLF_EVENT.startMs)}` : '🏁 مسابقه به پایان رسیده!'),
      '',
      'بپرید با پا تو درس! 🚀📚',
    ].join('\n');
  }

  function updateContestClocks() {
    const phase = getContestPhase();
    const full = phase === 'ended' ? 'پایان یافته' : formatContestCountdown(phase === 'upcoming' ? CONTEST_SEASON.startAtMs : CONTEST_SEASON.endAtMs);
    const compact = formatContestClockCompact();
    updateWolfClocks();
    updateChkhClocks();
    if ($('cbCountdown')) $('cbCountdown').textContent = compact;
    if ($('contestClock')) $('contestClock').textContent = full;
    if ($('contestClockLbl')) $('contestClockLbl').textContent = phase === 'ended' ? 'وضعیت مسابقه' : (phase === 'upcoming' ? 'تا شروع' : 'زمان باقی‌مانده');
    if ($('contestClockBox')) $('contestClockBox').classList.toggle('ended', phase === 'ended');
    if ($('parkContestTime')) $('parkContestTime').textContent = compact;
    if ($('adminContestClock')) $('adminContestClock').textContent = full;
  }

  function drawContestPetCanvases() {
    const PP = window.PixelPark;
    if (!PP || typeof PP.renderPetPreview !== 'function') return;
    contestAnimFrame++;
    drawChkhCanvases();
    const cbCv = $('cbPetCv');
    if (cbCv && mode === 'hub' && activeTab === 'study' && !$('contestBanner')?.hidden) {
      const cyclePet = (Math.floor(contestAnimFrame / 14) % 4) + 1;
      PP.renderPetPreview(cbCv, cyclePet, contestAnimFrame);
    }
    const pcsCv = $('pcsPetCv');
    if (pcsCv && mode === 'hub' && activeTab === 'park' && !$('parkContestStrip')?.hidden) {
      const cyclePet = (Math.floor(contestAnimFrame / 14) % 4) + 1;
      PP.renderPetPreview(pcsCv, cyclePet, contestAnimFrame);
    }
    if (mode === 'hub' && activeTab === 'park' && !$('parkEditor')?.hidden) {
      document.querySelectorAll('#edPetShowcase canvas[data-pet-id]').forEach((cv) => {
        PP.renderPetPreview(cv, Number(cv.dataset.petId) || 1, contestAnimFrame);
      });
    }
    if (mode === 'hub' && activeTab === 'league') {
      document.querySelectorAll('#contestPetsRow canvas[data-pet-id]').forEach((cv) => {
        PP.renderPetPreview(cv, Number(cv.dataset.petId) || 1, contestAnimFrame);
      });
    }
    if (mode === 'bulletin') {
      document.querySelectorAll('#boardPetsStrip canvas[data-pet-id]').forEach((cv) => {
        PP.renderPetPreview(cv, Number(cv.dataset.petId) || 1, contestAnimFrame);
      });
    }
    if (mode === 'petprize') {
      document.querySelectorAll('#petPrizeGrid canvas[data-pet-id]').forEach((cv) => {
        PP.renderPetPreview(cv, Number(cv.dataset.petId) || 1, contestAnimFrame);
      });
    }
    drawWolfCanvases();
  }

  function startContestAnimations() {
    if (contestAnimTimer) return;
    drawContestPetCanvases();
    contestAnimTimer = setInterval(() => {
      if (mode !== 'hub' && mode !== 'petprize' && mode !== 'bulletin') { stopContestAnimations(); return; }
      drawContestPetCanvases();
    }, 170);
  }

  function stopContestAnimations() {
    if (contestAnimTimer) { clearInterval(contestAnimTimer); contestAnimTimer = null; }
  }

  function openContestArena() {
    activeTab = 'league';
    renderHub();
    loadDailyBoard(true);
    setTimeout(() => {
      const el = $('contestCard');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  function checkContestAlerts(prev7, next7) {
    if (!config.community?.isAbadiStudent || config.settings.zenMode || updateBlocking) return;
    const phase = getContestPhase();
    // 1. One-time hype announcement when the season starts!
    if (phase === 'active' && config.settings.lastSeenContestId !== CONTEST_SEASON.id && mode === 'hub') {
      config.settings.lastSeenContestId = CONTEST_SEASON.id;
      window.studyfaAPI.saveConfig(config).catch(() => {});
      showStatus(
        'جام ۷ روزه پت آقای ابدی شروع شد! 🏆',
        'هر کی تا ۷ روز بعدی بیشترین درس رو بخونه، یکی از ۴ پت رو به انتخاب خودش جایزه می‌گیره!',
        'ok',
        6500,
        'مشاهده مسابقه',
        () => openContestArena()
      );
      fireConfetti(22);
      return;
    }
    // 2. 7-day #1 overtake / climb alerts
    if (!prev7 || !prev7.length || !next7 || !next7.length || config.settings.competitiveAlerts === false) return;
    const myTight = tightFa(config.community?.displayName || '');
    if (!myTight) return;
    const prevIdx = prev7.findIndex((r) => tightFa(r.displayName) === myTight);
    const nextIdx = next7.findIndex((r) => tightFa(r.displayName) === myTight);
    if (prevIdx > 0 && nextIdx === 0 && (Number(next7[0].todayMinutes) || 0) > 0) {
      alertThrottled('contest-lead-1', () => {
        showStatus('الان صاحب فعلی پت جایزه هستی! 👑', 'نفر اول جام ۷ روزه آقای ابدی شدی — رتبه‌ت رو حفظ کن!', 'ok', 4800);
        playVoiceLine('rank_1');
        fireConfetti(24);
      }, 20 * 60 * 1000);
    } else if (prevIdx === 0 && nextIdx > 0) {
      const overtaker = next7[0];
      const gap = Math.max(1, (Number(overtaker?.todayMinutes) || 0) - (Number(next7[nextIdx]?.todayMinutes) || 0));
      alertThrottled('contest-lost-1', () => {
        showStatus(`پت جایزه رفت دست ${overtaker?.displayName || 'رقیبت'}!`, `فقط ${shortDurFa(gap)} عقبی — بزن و پسش بگیر!`, 'warn', 4800);
        playVoiceLine('rival_overtake');
      }, 20 * 60 * 1000);
    }
  }

  function renderContestPetsShowcase() {
    const row = $('contestPetsRow');
    if (!row || row.childElementCount === 4) return;
    const themes = window.PixelPark?.PET_THEMES || {};
    row.innerHTML = '';
    for (let id = 1; id <= 4; id++) {
      const meta = PET_PRIZE_META[id];
      const th = themes[id] || { ring: '#fbbf24', soft: 'rgba(251,191,36,0.18)', title: 'ویژه' };
      const tile = document.createElement('div');
      tile.className = 'contest-pet-tile';
      tile.style.setProperty('--pet-ring', th.ring);
      tile.style.setProperty('--pet-soft', th.soft);
      tile.innerHTML = `<span class="contest-pet-rarity"></span><canvas width="84" height="84" data-pet-id="${id}"></canvas><strong></strong><span></span>`;
      tile.querySelector('.contest-pet-rarity').textContent = `${th.title} ✨`;
      tile.querySelector('strong').textContent = meta.name;
      tile.querySelector('span:last-child').textContent = meta.sub;
      row.appendChild(tile);
      if (window.PixelPark?.renderPetPreview) {
        window.PixelPark.renderPetPreview(tile.querySelector('canvas'), id, contestAnimFrame);
      }
    }
  }

  function renderBoardPetsShowcase() {
    const host = $('boardPetsStrip');
    if (!host) return;
    const themes = window.PixelPark?.PET_THEMES || {};
    if (host.childElementCount !== 4) {
      host.innerHTML = '';
      for (let id = 1; id <= 4; id++) {
        const meta = PET_PRIZE_META[id];
        const th = themes[id] || { ring: '#fbbf24', soft: 'rgba(251,191,36,0.18)' };
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'board-pet-pill';
        b.style.setProperty('--pet-ring', th.ring);
        b.style.setProperty('--pet-soft', th.soft);
        b.innerHTML = `<canvas width="56" height="56" data-pet-id="${id}"></canvas><span></span>`;
        b.querySelector('span').textContent = meta.name;
        b.addEventListener('click', () => openContestArena());
        host.appendChild(b);
      }
    }
    host.querySelectorAll('canvas[data-pet-id]').forEach((cv) => {
      window.PixelPark?.renderPetPreview?.(cv, Number(cv.dataset.petId) || 1, contestAnimFrame);
    });
    startContestAnimations();
  }

  function renderAdminContest() {
    const sumEl = $('adminContestSummary');
    if (!sumEl) return;
    updateContestClocks();
    if (!last7DaysBoard.length) {
      sumEl.textContent = 'هنوز داده ۷ روزه کلاس آقای ابدی ثبت نشده است.';
      return;
    }
    const top = last7DaysBoard[0];
    sumEl.textContent = `شرکت‌کنندگان: ${toFa(last7DaysBoard.length)} نفر • پیشتاز فعلی: ${top.displayName} (${shortDurFa(top.todayMinutes || 0)})`;
  }

  function buildContestAnnouncementText() {
    const phase = getContestPhase();
    const lines = [
      `🏆 ${CONTEST_SEASON.title} (${CONTEST_SEASON.seasonLabel})!`,
      '🎁 جایزه ویژه آقای ابدی: نفر اول با بیشترین مطالعه در ۷ روز، یکی از ۴ پت پیکسلی (گربه نارنجی، سگ وفادار، جغد شب‌خون یا جوجه فنری) را به انتخاب خودش برای همیشه جایزه می‌گیرد!',
      phase === 'ended'
        ? '⏰ وضعیت: مسابقه پایان یافته و نتیجه نهایی مشخص شده!'
        : `⏰ زمان باقی‌مانده: ${formatContestCountdown(CONTEST_SEASON.endAtMs)}`,
    ];
    if (last7DaysBoard.length) {
      lines.push('', '📊 رده‌بندی زنده ۳ نفر برتر:');
      const medals = ['🥇', '🥈', '🥉'];
      last7DaysBoard.slice(0, 3).forEach((r, i) => {
        lines.push(`${medals[i]} ${r.displayName} — ${fmtWords((Number(r.todayMinutes) || 0) * 60)}`);
      });
    }
    lines.push('', '🔥 الان وقت جنگیدنه! تو هم از Studyfa Island درس بخون و پت جایزه‌تو بگیر!');
    return lines.join('\n');
  }

  function renderContestUI() {
    const isAbadi = Boolean(config.community?.isAbadiStudent);
    const phase = getContestPhase();
    const myTight = isAbadi ? tightFa(config.community?.displayName || '') : '';
    const myIdx = myTight ? last7DaysBoard.findIndex((r) => tightFa(r.displayName) === myTight) : -1;
    const leader = last7DaysBoard[0] || null;
    const leaderMins = Number(leader?.todayMinutes) || 0;
    const myMins = myIdx >= 0 ? (Number(last7DaysBoard[myIdx]?.todayMinutes) || 0) : 0;
    const secondMins = Number(last7DaysBoard[1]?.todayMinutes) || 0;
    const myWin = isMyVerifiedWin();
    const claimedPet = getMyAllowedPetId();
    const liveSet = buildOnlineSet();

    // 1. Keep Pet Cup off Tab 1 (Study) banner ONLY; Tab 2 League card & Tab 4 Park strip stay untouched!
    const showContest = isAbadi && isContestNoticeVisible();
    const banner = $('contestBanner');
    if (banner) {
      banner.hidden = true;
      if (typeof syncSmartDock === 'function') syncSmartDock();
    }

    // 2. Tab 2 Arena Card (also auto-hides 3 days after Pet Cup ends!)
    const card = $('contestCard');
    if (card) {
      card.hidden = !showContest;
      card.classList.toggle('is-ended', phase === 'ended');
      renderContestPetsShowcase();
      if ($('contestSeasonTag')) $('contestSeasonTag').textContent = phase === 'ended' ? 'نتیجه نهایی' : CONTEST_SEASON.seasonLabel;
      if ($('contestTitle')) $('contestTitle').textContent = CONTEST_SEASON.title;
      if ($('contestSub')) {
        $('contestSub').textContent = phase === 'ended'
          ? (leader ? `پایان یافت — رسید به ${leader.displayName}. (۳ روز بعد حذف خودکار)` : 'پایان یافت. (۳ روز بعد حذف خودکار)')
          : 'هر کی تا پایان ۷ روز بیشترین مطالعه رو داشته باشه، یکی از ۴ پت رو دائمی می‌گیره!';
      }

      const raceBox = $('contestRaceBox');
      if (raceBox) {
        raceBox.hidden = phase === 'ended' || !isAbadi || !last7DaysBoard.length;
        if (!raceBox.hidden) {
          const remainingDays = Math.max(1, Math.ceil(Math.max(0, CONTEST_SEASON.endAtMs - Date.now()) / 86400000));
          const gapToFirst = Math.max(0, leaderMins - myMins);
          const pct = leaderMins > 0 ? Math.max(6, Math.min(100, Math.round((myMins / leaderMins) * 100))) : 6;
          if ($('contestRaceFill')) $('contestRaceFill').style.width = `${myIdx === 0 && leaderMins > 0 ? 100 : pct}%`;
          if (myIdx === 0 && leaderMins > 0) {
            const lead = Math.max(0, leaderMins - secondMins);
            if ($('contestMyRank')) $('contestMyRank').textContent = phase === 'ended' ? '🏆 قهرمان فصل ۱!' : '👑 الان نفر اول هستی!';
            if ($('contestPace')) $('contestPace').textContent = fmtWords(myMins * 60);
            if ($('contestRaceSub')) {
              $('contestRaceSub').textContent = claimedPet
                ? `پت قهرمانیت (${PET_PRIZE_META[claimedPet]?.name || 'پت'}) باز شد و روی میزت توی پارک می‌شینه!`
                : (phase === 'ended'
                  ? 'تبریک! دکمه طلایی پایین رو بزن و پت جایزه‌تو انتخاب کن!'
                  : (lead > 0 ? `${shortDurFa(lead)} جلوتر از نفر دوم — همین ریتم رو حفظ کن!` : 'رقبای پشت سرت نزدیکن، شل نکن!'));
            }
          } else if (myIdx > 0) {
            const dailyNeed = Math.ceil(gapToFirst / remainingDays);
            if ($('contestMyRank')) $('contestMyRank').textContent = `رتبه ${toFa(myIdx + 1)} از ${toFa(last7DaysBoard.length)} (${fmtWords(myMins * 60)})`;
            if ($('contestPace')) $('contestPace').textContent = `${shortDurFa(gapToFirst)} تا نفر اول`;
            if ($('contestRaceSub')) {
              $('contestRaceSub').textContent = phase === 'ended'
                ? 'فصل بعدی فرصت جدیدی برای گرفتن پت جایزه داری!'
                : `برای گرفتن پت باید روزانه حداقل ${shortDurFa(dailyNeed)} بیشتر از پیشتاز (${leader.displayName}) بخونی!`;
            }
          } else {
            if ($('contestMyRank')) $('contestMyRank').textContent = 'هنوز توی جدول ۷ روزه ثبت نشدی';
            if ($('contestPace')) $('contestPace').textContent = leaderMins > 0 ? `پیشتاز: ${shortDurFa(leaderMins)}` : 'شروع کن!';
            if ($('contestRaceSub')) $('contestRaceSub').textContent = 'تایمر استادیفا رو روشن کن تا اولین مطالعه ۷ روزه‌ت ثبت بشه!';
          }
        }
      }

      const boardEl = $('contestBoard');
      if (boardEl) {
        if (phase === 'ended') {
          boardEl.innerHTML = '';
          boardEl.hidden = true;
        } else {
          boardEl.hidden = false;
          boardEl.innerHTML = '';
          if (!last7DaysBoard.length) {
            boardEl.innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">هنوز رتبه‌بندی ۷ روزه کلاس آقای ابدی لود نشده — کمی صبر کن یا روی تازه‌سازی بزن.</div>`;
          } else {
            last7DaysBoard.slice(0, 10).forEach((r, idx) => {
              const nm = String(r.displayName || 'دانش‌آموز');
              const mins = Number(r.todayMinutes) || 0;
              const isMe = myIdx === idx;
              const isLeader = idx === 0 && mins > 0;
              const isChaser = !isLeader && phase === 'active' && leaderMins > 0 && (leaderMins - mins) <= 60;
              const isLive = liveSet.has(normalizeFa(nm)) || (isMe && liveState.timerRunning);
              const row = document.createElement('div');
              row.className = `contest-row${isLeader ? ' is-leader' : ''}${isMe ? ' is-me' : ''}`;
              const badgeText = isLeader ? 'صاحب فعلی پت'
                : isChaser ? 'تعقیب‌کننده'
                : isLive ? 'در حال جنگ 🔥'
                : mins > 0 ? 'فعال' : 'شروع نشده';
              const badgeCls = isLeader ? 'owner' : isChaser ? 'chaser' : isLive ? 'hot' : '';
              const gapTxt = isLeader
                ? (r.updatedAt ? String(r.updatedAt) : 'پیشتاز کلاس')
                : `فاصله: ${shortDurFa(Math.max(0, leaderMins - mins))}`;
              row.innerHTML = `
                <div class="contest-row-left">
                  <span class="contest-rank-num">${toFa(idx + 1)}</span>
                  <div class="contest-row-copy">
                    <strong></strong>
                    <span></span>
                  </div>
                </div>
                <div class="contest-row-right">
                  <span class="contest-row-time">${fmtWords(mins * 60)}</span>
                  <span class="contest-badge ${badgeCls}">${badgeText}</span>
                </div>
              `;
              row.querySelector('strong').textContent = isMe ? `${nm} (شما)` : nm;
              row.querySelector('.contest-row-copy span').textContent = gapTxt;
              boardEl.appendChild(row);
            });
          }
        }
      }

      const claimBtn = $('contestClaimBtn');
      if (claimBtn) {
        claimBtn.hidden = !(myWin && !claimedPet);
      }
    }

    // 3. Tab 4 Park Strip (auto-hides 3 days after Pet Cup ends!)
    const strip = $('parkContestStrip');
    if (strip) {
      strip.hidden = activeParkId !== 'abadi' || !isContestNoticeVisible();
      if (!strip.hidden) {
        let txt = '🏆 جایزه نفر اول ۷ روزه آقای ابدی: انتخاب ۱ پت!';
        if (phase === 'ended' && leader) txt = `پت ۷ روزه • رسید به ${leader.displayName}`;
        else if (phase === 'ended') txt = 'پت ۷ روزه • پایان یافت';
        else if (leader && leaderMins > 0) txt = `🏆 جایزه پت ۷ روزه • پیشتاز: ${leader.displayName} (${shortDurFa(leaderMins)})`;
        if ($('parkContestText')) $('parkContestText').textContent = txt;
      }
    }

    // 4. Admin box & Live Clocks
    renderAdminContest();
    updateContestClocks();
    drawContestPetCanvases();
  }

  function renderPetPrizeModal() {
    const grid = $('petPrizeGrid');
    if (!grid) return;
    const myRow = last7DaysBoard[0];
    if ($('petPrizeSummary')) {
      $('petPrizeSummary').textContent = myRow
        ? `نفر اول ${CONTEST_SEASON.seasonLabel} با ${fmtWords((Number(myRow.todayMinutes) || 0) * 60)} مطالعه در ۷ روز!`
        : `نفر اول ${CONTEST_SEASON.seasonLabel} با بیشترین مطالعه ۷ روزه!`;
    }
    grid.innerHTML = '';
    const themes = window.PixelPark?.PET_THEMES || {};
    for (let id = 1; id <= 4; id++) {
      const meta = PET_PRIZE_META[id];
      const th = themes[id] || { ring: '#fbbf24', soft: 'rgba(251,191,36,0.18)', title: 'ویژه' };
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `pet-prize-card${selectedPrizePetId === id ? ' active' : ''}`;
      card.style.setProperty('--pet-ring', th.ring);
      card.style.setProperty('--pet-soft', th.soft);
      card.innerHTML = `<span class="contest-pet-rarity"></span><canvas width="112" height="112" data-pet-id="${id}"></canvas><strong></strong><span></span>`;
      card.querySelector('.contest-pet-rarity').textContent = `${th.title} ✨`;
      card.querySelector('strong').textContent = meta.name;
      card.querySelector('span:last-child').textContent = meta.sub;
      card.addEventListener('click', () => {
        selectedPrizePetId = id;
        renderPetPrizeModal();
        playChime('open');
      });
      grid.appendChild(card);
      if (window.PixelPark?.renderPetPreview) {
        window.PixelPark.renderPetPreview(card.querySelector('canvas'), id, contestAnimFrame);
      }
    }
  }

  function openPetPrizeModal() {
    if (!isMyVerifiedWin() || getMyAllowedPetId()) return;
    selectedPrizePetId = Math.max(1, Math.min(4, selectedPrizePetId || 1));
    setMode('petprize', { focus: true });
    playVoiceLine('rank_1');
    fireConfetti(28);
  }

  function isSelfStudyfaName(rawName) {
    const key = tightFa(rawName || '');
    if (!key) return false;
    const myStudyfa = tightFa(social.userName || '');
    const myDisplay = tightFa(config.community?.displayName || '');
    return Boolean((myStudyfa && key === myStudyfa) || (myDisplay && key === myDisplay));
  }

  function applyContestDeductions(rows, boardResp) {
    const deds = Array.isArray(CONTEST_SEASON.day1Deductions) ? CONTEST_SEASON.day1Deductions : [];
    if (!deds.length) return rows;
    const todayKey = String(boardResp?.todayKey || '').trim() || new Date(Date.now() + 3.5 * 3600 * 1000).toISOString().slice(0, 10);
    const yKey = String(boardResp?.yesterdayKey || '').trim();
    const yRows = Array.isArray(boardResp?.yesterday) ? boardResp.yesterday : [];
    return rows.map((row) => {
      const rKey = tightFa(row.displayName || '');
      let mins = Math.max(0, Number(row.todayMinutes) || 0);
      let deducted = false;
      for (const d of deds) {
        if (!d || rKey !== tightFa(d.matchTight)) continue;
        if (d.maxApplyTodayKey && todayKey > d.maxApplyTodayKey) continue;
        let deductMins = Math.max(0, Number(d.minutes) || 0);
        if (yKey && yKey === d.dateKey) {
          const yHit = yRows.find((yr) => tightFa(yr.displayName || '') === rKey);
          if (yHit) deductMins = Math.max(0, Number(yHit.todayMinutes) || 0);
        }
        if (deductMins > 0) {
          mins = Math.max(0, mins - deductMins);
          deducted = true;
        }
      }
      if (!deducted) return row;
      return {
        ...row,
        todayMinutes: mins,
        updatedAt: row.updatedAt ? `${row.updatedAt} • روز ۱ کسر شد` : 'روز ۱ کسر شد',
        day1Deducted: true,
      };
    }).sort((a, b) => (Number(b.todayMinutes) || 0) - (Number(a.todayMinutes) || 0));
  }

  async function loadDailyBoard(silent = true) {
    if (dailyBoardLoading) return;
    dailyBoardLoading = true;
    if (!silent) $('dailyRankHeadline').textContent = 'در حال به‌روزرسانی رتبه امروز…';
    try {
      const r = await window.studyfaAPI.communityGetBoard();
      if (r?.ok && Array.isArray(r.board)) {
        if (r.apiVersion) boardApiVersion = String(r.apiVersion);
        if (Array.isArray(r.wolfEventBoard)) {
          wolfEventBoard = r.wolfEventBoard;
          renderWolfEvent();
          renderChkhEvent();
        }
        if (Array.isArray(r.chkhEventBoard)) {
          chkhEventBoard = r.chkhEventBoard;
          renderChkhEvent();
        }
        if (r.cosmosSeason && typeof r.cosmosSeason === 'object') {
          cosmosSeasonData = r.cosmosSeason;
          renderCosmosBanner();
          if (cosmosModalOpen && window.CosmosSeason) {
            window.CosmosSeason.update(buildCosmosOptions());
          }
        }
        if (Array.isArray(r.classEvents)) {
          sharedClassEvents = r.classEvents
            .filter((ev) => ev && /^\d{4}-\d{2}-\d{2}$/.test(String(ev.date || '')) && String(ev.title || '').trim())
            .slice(0, 60);
          renderCalReminderBanner();
          if (activeTab === 'calendar' && mode === 'hub') renderCalendarTab();
          if (adminUnlocked && mode === 'admin') renderAdminClassEvents();
        }
        if (r.broadcast && typeof r.broadcast === 'object') {
          broadcastData = r.broadcast;
          const bNorm = normalizeFa(broadcastData.text || '');
          const ackNorm = config.settings.lastAckBroadcastText || '';
          const isBrandNew = Boolean(bNorm && bNorm !== ackNorm && bNorm !== lastSeenBroadcastKey);
          renderBroadcast();
          renderCalReminderBanner();
          renderWolfEvent();
          if (isBrandNew) {
            lastSeenBroadcastKey = bNorm;
            if (!config.settings.zenMode) playVoiceLine('broadcast');
            // Unmissable alert for ALL users regardless of whether Hub is open or collapsed!
            if (mode === 'hub' && broadcastSnoozedKey !== bNorm) {
              openBroadcastModal(false);
            } else if ((mode === 'idle' || mode === 'timer') && !updateBlocking) {
              showStatus(
                `📣 ${broadcastTitleForUser()}`,
                String(broadcastData.text || '').trim().slice(0, 140),
                'warn',
                0,
                'مشاهده کامل',
                () => openBroadcastModal(true),
                true,
                'broadcast'
              );
            }
          }
        }
        remotePhotos.clear();
        for (const row of r.board) {
          if (row?.displayName && isSafePhotoDataUrl(row.photoUrl)) {
            remotePhotos.set(normalizeFa(row.displayName), String(row.photoUrl).trim());
          }
        }
        const boardTodayKey = String(r.todayKey || '').trim() || new Date(Date.now() + 3.5 * 3600 * 1000).toISOString().slice(0, 10);
        const normalizedBoard = r.board.map((row) => {
          const rDate = String(row?.rowDate || '').trim().slice(0, 10);
          const rowIsToday = typeof row?.isToday === 'boolean'
            ? row.isToday
            : (!rDate || rDate === boardTodayKey);
          if (rowIsToday) return { ...row, isToday: true };
          // Stale row from yesterday (before user synced today): NEVER show yesterday's totals as today!
          return {
            ...row,
            isToday: false,
            todayMinutes: 0,
            lessonsText: '',
            isStudying: false,
            activeLesson: '',
          };
        });
        allBoard = normalizedBoard.sort((a, b) => (Number(b.todayMinutes) || 0) - (Number(a.todayMinutes) || 0) || (Number(b.streakDays) || 0) - (Number(a.streakDays) || 0));
        const nextBoard = allBoard
          .filter((x) => Boolean(x.isAbadi || String(x.counselor || '').includes('ابدی')));
        checkCompetitiveAlerts(lastBoardSnap, nextBoard);
        lastBoardSnap = nextBoard;
        dailyBoard = nextBoard;
        if (Array.isArray(r.last7Days)) {
          const raw7 = r.last7Days
            .filter((x) => x && Boolean(x.isAbadi || String(x.counselor || '').includes('ابدی')) && String(x.displayName || '').trim())
            .slice();
          const next7 = applyContestDeductions(raw7, r);
          checkContestAlerts(last7DaysSnap, next7);
          last7DaysSnap = next7;
          last7DaysBoard = next7;
        }
      }
    } catch { /* ignore */ }
    dailyBoardLoading = false;
    renderDailyBoard();
    renderRivalBar();
    renderContestUI();
    if (mode === 'hub' && activeTab === 'park') renderParkTab();
    if (isMyVerifiedWin() && !getMyAllowedPetId() && autoPromptedContestId !== CONTEST_SEASON.id && !updateBlocking && mode !== 'onboarding' && mode !== 'counselor') {
      autoPromptedContestId = CONTEST_SEASON.id;
      openPetPrizeModal();
    }
  }

  function formatLessonsTextFa(raw) {
    const items = parseLessonsLocal(raw);
    if (!items.length) return String(raw || '');
    return items.map((x) => `${x.name}: ${shortDurFa(x.mins)}`).join(' • ');
  }

  function renderSubjectKings() {
    const box = $('subjectKingsBox');
    const list = $('subjectKingsList');
    if (!box || !list) return;
    const leaders = new Map();
    for (const r of dailyBoard) {
      const nm = String(r.displayName || '').trim() || 'کاربر';
      for (const it of parseLessonsLocal(r.lessonsText)) {
        const prev = leaders.get(it.name);
        if (!prev || it.mins > prev.mins) leaders.set(it.name, { lesson: it.name, name: nm, mins: it.mins });
      }
    }
    const kings = Array.from(leaders.values()).sort((a, b) => b.mins - a.mins).slice(0, 6);
    box.hidden = kings.length === 0;
    list.innerHTML = '';
    for (const k of kings) {
      const pill = document.createElement('span');
      pill.className = 'king-pill';
      pill.innerHTML = `<b></b><span></span><em></em>`;
      pill.querySelector('b').textContent = k.lesson;
      pill.querySelector('span').textContent = k.name;
      pill.querySelector('em').textContent = shortDurFa(k.mins);
      list.appendChild(pill);
    }
  }

  function renderDailyBoard() {
    const list = $('dailyBoardList');
    if (!list) return;
    list.innerHTML = '';
    if (!dailyBoard.length) {
      $('dailyRankHeadline').textContent = 'هنوز دانش‌آموزی از آقای ابدی ثبت نشده';
      list.innerHTML = `<div class="card-sub" style="text-align:center;padding:6px;">دانش‌آموزانی که «آقای ابدی» را انتخاب کنند اینجا نمایش داده می‌شوند</div>`;
      return;
    }
    const myName = config.community?.isAbadiStudent ? normalizeFa(config.community?.displayName || '') : '';
    const myIdx = myName ? dailyBoard.findIndex((r) => normalizeFa(r.displayName) === myName) : -1;
    $('dailyRankHeadline').textContent = myIdx >= 0
      ? `رتبه ${toFa(myIdx + 1)} در لیگ کلاسی بین ${toFa(dailyBoard.length)} نفر (${fmtWords((dailyBoard[myIdx].todayMinutes || 0) * 60)})`
      : `برترین‌های کلاس آقای ابدی (${toFa(dailyBoard.length)} نفر)`;
    const liveSet = buildOnlineSet();
    const rivalKey = normalizeFa(config.settings.rivalName || '');
    const boardItems = dailyBoard.slice(0, 12).map((r, i) => {
      const nm = r.displayName || 'کاربر';
      return {
        rank: i + 1,
        name: nm,
        isMe: myIdx === i,
        isRival: Boolean(rivalKey && normalizeFa(nm) === rivalKey),
        isLive: liveSet.has(normalizeFa(nm)) || (myIdx === i && liveState.timerRunning),
        valText: `${fmtWords((r.todayMinutes || 0) * 60)}`,
        sub: r.isToday === false
          ? 'هنوز امروز همگام نشده'
          : (r.lessonsText ? formatLessonsTextFa(r.lessonsText) : (r.streakDays ? `${toFa(r.streakDays)} روز استریک` : '')),
      };
    });
    renderPodiumAndRows(list, boardItems, { maxRows: 12, listOnly: true, onPinRival: toggleRival });
    renderLeaguePodiumStage();
    renderSubjectKings();
    renderRivalBar();
  }

  function renderGroupTab() {
    const g = social.group;
    if (!g || !g.name) {
      $('grpName').textContent = 'گروهی ثبت نشده';
      $('grpMeta').textContent = 'گروه مطالعه در استادیفا';
      $('grpSub').textContent = 'اگر عضو گروهی هستی روی به‌روزرسانی بزن تا گروه خودت لود بشه';
      $('grpCopyCodeBtn').hidden = true;
      $('grpWeek').textContent = '—'; $('grpMonth').textContent = '—'; $('grpAvg').textContent = '—';
      $('grpLiveCount').textContent = '۰ آنلاین';
      if ($('grpLiveBadge')) $('grpLiveBadge').classList.remove('online');
      $('grpLiveList').innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">هنوز عضو گروهی در استادیفا نیستی یا هنوز همگام نشده — هر کس گروه خودش را می‌بیند</div>`;
      $('grpOfflineList').innerHTML = '';
      return;
    }
    $('grpName').textContent = g.name;
    $('grpMeta').textContent = [g.levelText, g.membersText ? `${g.membersText} عضو` : ''].filter(Boolean).join('  |  ') || 'گروه مطالعه';
    const live = g.liveMembers || [];
    const offline = g.offlineMembers || [];
    const totalMem = Math.max(Number(g.memberCount) || 0, live.length + offline.length);
    const pct = totalMem > 0 ? Math.round((live.length / totalMem) * 100) : 0;
    $('grpSub').textContent = [
      g.inviteCode ? `کد دعوت: \u2066${g.inviteCode}\u2069` : '',
      live.length > 0 ? `${toFa(live.length)} از ${toFa(totalMem)} (${toFa(pct)}٪) در حال مطالعه` : 'همه الان آفلاین‌اند',
    ].filter(Boolean).join('  |  ');
    $('grpCopyCodeBtn').hidden = !g.inviteCode;
    $('grpWeek').textContent = g.weekText || '—';
    $('grpMonth').textContent = g.monthText || '—';
    $('grpAvg').textContent = g.avgWeekText || '—';
    $('grpLiveCount').textContent = `${toFa(live.length)} آنلاین`;
    if ($('grpLiveBadge')) $('grpLiveBadge').classList.toggle('online', live.length > 0);
    const liveEl = $('grpLiveList');
    liveEl.innerHTML = '';
    if (!live.length) {
      liveEl.innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">الان کسی توی اتاق مطالعه نیست</div>`;
    } else {
      for (const m of live) {
        const row = document.createElement('div');
        row.className = 'friend-row';
        const left = document.createElement('div');
        left.className = 'f-left';
        left.appendChild(buildAvatar(m.name, true, true));
        const info = document.createElement('div');
        info.className = 'friend-info';
        info.innerHTML = `<strong></strong><span><span class="grp-clock"></span><i style="font-style:normal;"></i></span>`;
        info.querySelector('strong').textContent = m.name;
        const clkEl = info.querySelector('.grp-clock');
        const gSyncAt = Number(social.groupSyncedAt || social.group?.updatedAt || social.lastSocialSyncAt || 0);
        if (m.elapsed) {
          clkEl.dataset.liveBase = m.elapsed;
          clkEl.dataset.liveAt = String(gSyncAt);
          clkEl.textContent = tickElapsedText(m.elapsed, gSyncAt);
        }
        info.querySelector('i').textContent = m.lesson || 'در حال مطالعه';
        left.appendChild(info);
        row.appendChild(left);
        const isSelfGrp = Boolean(m.isSelf || isSelfStudyfaName(m.name));
        if (!isSelfGrp && Array.isArray(m.cheers) && m.cheers.length > 0) {
          const cRow = document.createElement('div');
          cRow.className = 'cheer-row';
          for (const ch of m.cheers.slice(0, 5)) {
            const cb = document.createElement('button');
            cb.type = 'button'; cb.className = 'cheer-btn';
            cb.textContent = ch.emoji; cb.title = ch.title;
            cb.addEventListener('click', async () => {
              cb.disabled = true;
              const res = await window.studyfaAPI.cheerFriend({ name: m.name, cheer: ch.title || 'آفرین' });
              cb.disabled = false;
              showStatus(res?.ok ? 'تشویق فرستاده شد!' : 'ارسال نشد', res?.message || '', res?.ok ? 'ok' : 'warn', 2000);
              if (res?.ok) { playVoiceLine('cheer'); fireConfetti(14); }
              else if (res?.status === 'cooldown') playVoiceLine('cheer_cooldown');
              else playVoiceLine('error_generic');
            });
            cRow.appendChild(cb);
          }
          row.appendChild(cRow);
        } else {
          const meTag = document.createElement('span');
          meTag.className = 'card-sub';
          meTag.style.fontSize = '10px';
          meTag.textContent = isSelfGrp ? 'شما' : '';
          row.appendChild(meTag);
        }
        liveEl.appendChild(row);
      }
    }
    const offEl = $('grpOfflineList');
    offEl.innerHTML = '';
    for (const o of offline.slice(0, 12)) {
      const r = document.createElement('div');
      r.className = 'podium-row';
      r.appendChild(buildAvatar(o.name, false, true));
      const mid = document.createElement('div');
      mid.className = 'row-mid';
      const nm = document.createElement('strong');
      nm.textContent = o.name;
      const sub = document.createElement('span');
      sub.className = 'lesson-sub';
      sub.textContent = o.todayText || 'آفلاین';
      mid.appendChild(nm); mid.appendChild(sub);
      const stTag = document.createElement('span');
      stTag.className = `status-tag${o.isPaused ? '' : ' offline'}`;
      if (o.isPaused) {
        stTag.style.cssText = 'color:var(--gold);background:color-mix(in srgb,var(--gold) 14%,transparent);border:1px solid color-mix(in srgb,var(--gold) 35%,transparent);';
        stTag.textContent = 'مکث';
      } else {
        stTag.textContent = 'آفلاین';
      }
      r.appendChild(mid);
      r.appendChild(stTag);
      offEl.appendChild(r);
    }
  }

  let lastLessonsChipKey = '';
  let lastDockSig = '';
  function renderHub(opts = {}) {
    const isLightTick = Boolean(opts.lightTick);
    syncTabs();
    renderPills();

    $('hubGreeting').textContent = social.userName ? `سلام، ${social.userName}` : 'استادیفا آیلند';
    $('hubMeta').textContent = social.streakDays > 0
      ? `${toFa(social.streakDays)} روز پیاپی • by Arshnous`
      : 'by Arshnous';

    const chip = $('connChip');
    if (liveState.connected && liveState.pageType !== 'login') {
      chip.className = 'conn-chip online';
      $('connText').textContent = config.settings.connectionMode === 'chrome' ? 'کروم متصل' : 'متصل';
    } else if (liveState.pageType === 'server_error') {
      chip.className = 'conn-chip';
      $('connText').textContent = 'خطای ۵۰۲ سایت';
    } else if (liveState.pageType === 'login') {
      chip.className = 'conn-chip';
      $('connText').textContent = 'وارد شو';
    } else {
      chip.className = 'conn-chip';
      $('connText').textContent = 'آماده‌سازی';
    }

    // Tab 1: Study Focus Ring
    const active = liveState.timerRunning || liveState.timerPaused;
    $('hubIdleActions').hidden = active;
    $('hubActiveActions').hidden = !active;
    const ringStage = $('ringStage');
    if (ringStage) ringStage.dataset.state = liveState.timerRunning ? 'running' : liveState.timerPaused ? 'paused' : 'idle';
    $('hubStateLabel').textContent = liveState.timerRunning
      ? `${isCleanLessonUi(liveState.activeLesson) ? liveState.activeLesson : 'مطالعه'} • در حال مطالعه`
      : liveState.timerPaused
      ? `${isCleanLessonUi(liveState.activeLesson) ? liveState.activeLesson : 'مطالعه'} • متوقف شده`
      : 'آماده شروع مطالعه';
    $('hubBigDigits').textContent = active ? getDisplayTimerText() : '00:00:00';
    renderProfilePhotoUI();
    if ($('hubPauseLabel')) $('hubPauseLabel').textContent = liveState.timerRunning ? 'مکث' : 'ادامه';
    if ($('hubPauseIcon')) $('hubPauseIcon').innerHTML = liveState.timerRunning ? PAUSE_SVG : PLAY_SVG;

    const goalSec = Math.max(60, (config.settings.dailyGoalMinutes || 240) * 60);
    const pct = Math.min(100, Math.round(((stats.totalSeconds || 0) / goalSec) * 100));
    $('hubGoalFill').style.width = `${pct}%`;
    const ringArc = $('hubRingArc');
    if (ringArc) ringArc.setAttribute('stroke-dashoffset', String(Math.max(0, RING_CIRC * (1 - pct / 100))));
    $('hubGoalText').textContent = `هدف روزانه: ${toFa(pct)}٪ تکمیل شده`;

    $('hubLeagueLabel').textContent = social.league?.leagueName || 'لیگ هفتگی';
    $('hubLeagueVal').textContent = getLeagueShortText();
    renderRivalBar();

    // Voice banner & Smart Unified Carousel Dock
    renderVoiceUI();
    renderBroadcast();
    renderCalReminderBanner();
    renderCosmosBanner();
    renderWolfEvent();
    window.SyllabusIslands?.onLiveState?.(liveState);
    window.SyllabusIslands?.renderHomeWidgets?.();
    if (typeof syncSmartDock === 'function') syncSmartDock();
    if (typeof syncAmbientMiniBar === 'function') syncAmbientMiniBar();
    if (typeof renderStudyBentoKpis === 'function') renderStudyBentoKpis();

    const strip = $('hubLessons');
    const visibleLessons = getLessons().slice(0, 9);
    const chipKey = `${active ? normalizeFa(liveState.activeLesson || '') : ''}|${visibleLessons.join('\x1f')}`;
    if (chipKey !== lastLessonsChipKey || !strip.children.length) {
      lastLessonsChipKey = chipKey;
      strip.innerHTML = '';
      for (const l of visibleLessons) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `l-chip${active && isSameActiveLesson(liveState.activeLesson, l) ? ' active' : ''}`;
        b.textContent = l;
        b.title = 'کلیک: شروع/تعویض • راست‌کلیک: پین/تغییر نام/حذف';
        b.addEventListener('click', () => selectOrStartLesson(l));
        b.addEventListener('contextmenu', (e) => openLessonCtx(e, l));
        strip.appendChild(b);
      }
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'l-chip add-chip';
      addBtn.title = 'افزودن درس جدید';
      addBtn.innerHTML = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
      addBtn.addEventListener('click', () => {
        const f = $('quickLessonForm');
        f.hidden = !f.hidden;
        if (!f.hidden) { $('quickLessonInput').value = ''; setTimeout(() => $('quickLessonInput').focus(), 40); }
      });
      strip.appendChild(addBtn);
    }

    // Tab 3: Live Group Room & Tab 4: Pixel-Art Study Park (skip heavy DOM rebuilds on 1s timer ticks!)
    if (!isLightTick || activeTab === 'league') {
      renderDailyBoard();
      renderContestUI();
    }
    if (!isLightTick || activeTab === 'group') {
      renderGroupTab();
    }
    if (activeTab === 'park') {
      if (!isLightTick) renderParkTab();
    } else if (parkInstance) {
      parkInstance.stop();
    }
    if (getContestPhase() === 'active' && config.community?.isAbadiStudent && config.settings.lastSeenContestId !== CONTEST_SEASON.id && !config.settings.zenMode && !updateBlocking) {
      checkContestAlerts(last7DaysSnap, last7DaysBoard);
    }
    const lg = social.league;
    if (lg && lg.myRank) {
      $('lgTier').textContent = `${lg.leagueName || 'لیگ هفتگی'}${lg.timeLeft ? ` | ${lg.timeLeft} تا پایان` : ''}`;
      $('lgHeadline').textContent = lg.myRank === 1
        ? `نفر اول لیگ! (${lg.myWeeklyText || ''})`
        : `رتبه ${toFa(lg.myRank)} — ${fmtWords(lg.gapToFirstSeconds)} تا نفر اول`;
      $('lgSub').textContent = lg.statusMessage || (lg.rewardCoins ? `جایزه این رده: ${toFa(lg.rewardCoins)} سکه` : '');
      const barPct = lg.myRank === 1 ? 100 : (lg.firstPlace?.seconds > 0 ? Math.min(98, Math.round((lg.myWeeklySeconds / lg.firstPlace.seconds) * 100)) : 50);
      $('lgGapBar').style.width = `${barPct}%`;
      const pod = $('lgPodium');
      const liveSet = buildOnlineSet();
      const lgItems = (lg.podium || []).map((p, idx) => ({
        rank: p.rank || idx + 1,
        name: p.name,
        isMe: normalizeFa(p.name) === normalizeFa(social.userName || ''),
        isLive: liveSet.has(normalizeFa(p.name)),
        valText: p.timeText || '',
      }));
      renderPodiumAndRows(pod, lgItems, { maxRows: 5 });
    } else {
      $('lgHeadline').textContent = 'روی به‌روزرسانی بزن تا لیگ همگام شه';
      $('lgGapBar').style.width = '10%';
      $('lgPodium').innerHTML = '';
    }

    const fl = $('friendsList');
    fl.innerHTML = '';
    if (!social.friends || social.friends.length === 0) {
      fl.innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">دوستی الان در حال مطالعه نیست یا هنوز همگام نشده.</div>`;
    } else {
      const sortedFriends = social.friends.slice().sort((a, b) => Number(Boolean(b.isLive)) - Number(Boolean(a.isLive)));
      for (const f of sortedFriends) {
        const isStudying = Boolean(f.isLive);
        const row = document.createElement('div');
        row.className = `friend-row${isStudying ? '' : ' is-offline'}`;
        const left = document.createElement('div');
        left.className = 'f-left';
        left.appendChild(buildAvatar(f.name, isStudying, true));
        const info = document.createElement('div');
        info.className = 'friend-info';
        info.innerHTML = `<strong></strong><span></span>`;
        info.querySelector('strong').textContent = f.name;
        const subEl = info.querySelector('span');
        if (isStudying) {
          const fSyncAt = Number(social.friendsSyncedAt || social.lastSocialSyncAt || 0);
          if (f.lesson) {
            const lsEl = document.createElement('i');
            lsEl.style.fontStyle = 'normal';
            lsEl.textContent = `${f.lesson} • `;
            subEl.appendChild(lsEl);
          }
          if (f.elapsed) {
            const clkEl = document.createElement('span');
            clkEl.className = 'grp-clock friend-clock';
            clkEl.dataset.liveBase = f.elapsed;
            clkEl.dataset.liveAt = String(fSyncAt);
            clkEl.textContent = tickElapsedText(f.elapsed, fSyncAt);
            subEl.appendChild(clkEl);
          } else if (!f.lesson) {
            subEl.textContent = 'آنلاین • در حال مطالعه';
          }
        } else {
          subEl.textContent = f.todayText || 'در حال مطالعه نیست';
        }
        left.appendChild(info);
        row.appendChild(left);
        const isSelfFriend = Boolean(f.isSelf || isSelfStudyfaName(f.name));
        if (!isSelfFriend && isStudying && Array.isArray(f.cheers) && f.cheers.length > 0) {
          const cRow = document.createElement('div');
          cRow.className = 'cheer-row';
          for (const ch of f.cheers.slice(0, 5)) {
            const cb = document.createElement('button');
            cb.type = 'button';
            cb.className = 'cheer-btn';
            cb.textContent = ch.emoji;
            cb.title = ch.title;
            cb.addEventListener('click', async () => {
              cb.disabled = true;
              const res = await window.studyfaAPI.cheerFriend({ name: f.name, cheer: ch.title || 'آفرین' });
              cb.disabled = false;
              showStatus(res?.ok ? 'تشویق فرستاده شد!' : 'ارسال نشد', res?.message || '', res?.ok ? 'ok' : 'warn', 2200);
              if (res?.ok) { playVoiceLine('cheer'); fireConfetti(14); }
              else if (res?.status === 'cooldown') playVoiceLine('cheer_cooldown');
              else playVoiceLine('error_generic');
            });
            cRow.appendChild(cb);
          }
          row.appendChild(cRow);
        } else if (isSelfFriend) {
          const meTag = document.createElement('span');
          meTag.className = 'card-sub';
          meTag.style.fontSize = '10px';
          meTag.textContent = 'شما';
          row.appendChild(meTag);
        } else {
          const offTag = document.createElement('span');
          offTag.className = 'status-tag offline';
          offTag.textContent = 'آفلاین';
          row.appendChild(offTag);
        }
        fl.appendChild(row);
      }
    }

    // Tab 3: Tasks, Stats, Badges, Sounds
    renderTasks();
    $('kpiToday').textContent = fmtHM(stats.totalSeconds);
    $('kpiStreak').textContent = `${toFa(stats.streak || 0)} روز`;
    $('kpiRecord').textContent = stats.recordSeconds > 0 ? fmtHM(stats.recordSeconds) : '—';
    if ($('kpiFocus')) {
      const fs = stats.focusScore;
      $('kpiFocus').textContent = fs != null ? `${toFa(fs)}٪` : '—';
      $('kpiFocus').title = `حواس‌پرتی امروز: ${toFa(stats.distractions || 0)} • طولانی‌ترین تمرکز: ${fmtWords(stats.longestBlockSec || 0)}`;
    }
    if (stats.tier && $('tierName')) {
      if (lastTierId && lastTierId !== stats.tier.id) {
        const order = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'legend'];
        if (order.indexOf(stats.tier.id) > order.indexOf(lastTierId) && !config.settings.zenMode) {
          playVoiceLine('tier_up');
          fireConfetti(22);
        }
      }
      lastTierId = stats.tier.id;
      $('tierName').textContent = stats.tier.name;
      $('tierName').style.color = stats.tier.color || 'var(--accent)';
      $('tierNext').textContent = stats.tier.nextName
        ? `${toFa(stats.tier.hoursToNext)} ساعت تا ${stats.tier.nextName}`
        : `بالاترین رده (${toFa(stats.tier.monthHours)} ساعت ماه)`;
      $('tierFill').style.width = `${stats.tier.pct || 0}%`;
      $('tierFill').style.background = `linear-gradient(90deg, ${stats.tier.color || 'var(--accent)'}, var(--accent-bright))`;
    }
    const ex = computeExamCountdown();
    if ($('examCountdownRow')) {
      $('examCountdownRow').hidden = !ex;
      if (ex) {
        $('examTitleLbl').textContent = ex.title;
        $('examDaysLbl').textContent = ex.days > 0 ? `${toFa(ex.days)} روز مانده` : ex.days === 0 ? 'امروز!' : `${toFa(Math.abs(ex.days))} روز گذشته`;
      }
    }
    $('monthTotalTag').textContent = `۳۰ روز اخیر: ${fmtWords(stats.monthTotalSeconds || 0)}`;

    const wc = $('weekChart');
    wc.innerHTML = '';
    const days = stats.weekly || [];
    const maxSec = Math.max(...days.map((d) => d.seconds), 3600);
    days.forEach((d, idx) => {
      const col = document.createElement('div');
      col.className = `wc-col${idx === days.length - 1 ? ' today' : ''}`;
      const bar = document.createElement('div');
      bar.className = 'wc-bar';
      bar.style.height = `${Math.max(6, Math.round((d.seconds / maxSec) * 52))}px`;
      bar.title = fmtWords(d.seconds);
      const lbl = document.createElement('span');
      lbl.textContent = idx === days.length - 1 ? 'امروز' : toFa(d.key.slice(-2));
      col.appendChild(bar); col.appendChild(lbl);
      wc.appendChild(col);
    });

    const bg = $('badgesGrid');
    bg.innerHTML = '';
    for (const b of stats.badges || []) {
      const tile = document.createElement('div');
      tile.className = `badge-tile${b.unlocked ? ' on' : ''}`;
      tile.title = b.desc;
      tile.innerHTML = `${BADGE_SVGS[b.id] || BADGE_SVGS['first-hour']}<strong></strong>`;
      tile.querySelector('strong').textContent = b.title;
      bg.appendChild(tile);
    }

    document.querySelectorAll('.snd-btn').forEach((b) => b.classList.toggle('active', b.dataset.sound === (config.settings.ambientSound || 'none')));
    $('ambVol').value = String(Math.round((config.settings.ambientVolume ?? 0.35) * 100));
  }

  function renderTasks() {
    const box = $('taskList');
    box.innerHTML = '';
    const done = tasks.filter((t) => t.done).length;
    $('taskCountTag').textContent = `${toFa(done)} از ${toFa(tasks.length)}`;
    tasks.forEach((t, idx) => {
      const row = document.createElement('div');
      row.className = `task-item${t.done ? ' done' : ''}`;
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = Boolean(t.done);
      cb.addEventListener('change', async () => { t.done = cb.checked; await window.studyfaAPI.saveTasks(tasks); if (t.done) { playVoiceLine('task_done'); fireConfetti(14); } renderTasks(); });
      const sp = document.createElement('span'); sp.textContent = t.text;
      const del = document.createElement('button'); del.type = 'button'; del.textContent = '×';
      del.addEventListener('click', async () => { tasks.splice(idx, 1); await window.studyfaAPI.saveTasks(tasks); renderTasks(); });
      row.appendChild(cb); row.appendChild(sp); row.appendChild(del);
      box.appendChild(row);
    });
  }

  function renderAsk() {
    const isSw = askIntent === 'switch';
    $('askTitle').textContent = isSw ? 'به کدوم درس عوضش کنم؟' : 'کدوم درس رو شروع کنم؟';
    $('askSub').textContent = isSw ? 'درس جدید رو انتخاب کن یا اسمش رو بگو' : 'انتخاب کن، تایپ کن یا بگو';
    $('askFinishPrevRow').hidden = !isSw;
    const box = $('askChips');
    box.innerHTML = '';
    for (const l of getLessons()) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'l-chip'; b.textContent = l;
      b.title = 'کلیک: انتخاب • راست‌کلیک: مدیریت';
      b.addEventListener('click', () => submitAsk(l));
      b.addEventListener('contextmenu', (e) => openLessonCtx(e, l));
      box.appendChild(b);
    }
  }

  function renderAcademy() {
    document.querySelectorAll('.acad-slide').forEach((s) => { s.hidden = Number(s.dataset.slide) !== acadSlide; });
    document.querySelectorAll('#acadDots i').forEach((d, i) => d.classList.toggle('active', i === acadSlide));
    $('acadPrevBtn').hidden = acadSlide === 0;
    $('acadNextBtn').textContent = acadSlide === 3 ? 'شروع کنیم و ورود به استادیفا' : 'بعدی';
    $('acadCommEnabled').checked = Boolean(config.community?.enabled);
  }

  function fmtEta(sec) {
    if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
    if (sec < 60) return `حدود ${toFa(Math.max(1, Math.round(sec)))} ثانیه`;
    return `حدود ${toFa(Math.ceil(sec / 60))} دقیقه`;
  }

  function renderVoiceUI(prog = null) {
    const ready = Boolean(voiceStatus?.ready);
    const downloading = Boolean(voiceStatus?.downloading || (prog && prog.pct < 100));
    const variant = prog?.variant || voiceStatus?.downloadVariant || 'base';
    const baseMb = voiceStatus?.baseModelSizeMb || 57;
    const smallMb = voiceStatus?.smallModelSizeMb || 181;
    const pct = prog ? prog.pct : (voiceStatus?.downloadProgress || 0);
    const gotMb = prog ? prog.gotMb : (voiceStatus?.downloadGotMb || voiceStatus?.partialMb || 0);
    const totalMb = prog ? prog.totalMb : (voiceStatus?.downloadTotalMb || (variant === 'small' ? smallMb : baseMb));
    const speedMbps = Number(prog?.speedMbps ?? voiceStatus?.downloadSpeedMbps ?? 0);
    const etaText = fmtEta(prog?.etaSec ?? voiceStatus?.downloadEtaSec);
    const retryNote = String(prog?.retryNote ?? voiceStatus?.downloadRetryNote ?? '').trim();
    const errText = !downloading ? String(voiceStatus?.downloadError || '').trim() : '';
    const hasPartial = Boolean(voiceStatus?.hasPartial && (voiceStatus?.partialMb || 0) > 0.1 && !ready);
    const partialVar = voiceStatus?.partialVariant || variant;
    const partialMb = Math.round(Number(voiceStatus?.partialMb || 0));
    const partialTotal = voiceStatus?.partialTotalMb || (partialVar === 'small' ? smallMb : baseMb);
    const modelVar = voiceStatus?.modelVariant || 'base';
    const missingCli = voiceStatus?.mode === 'missing_cli';
    const speedBits = [
      `${toFa(gotMb)} از ${toFa(totalMb)} مگابایت`,
      speedMbps > 0.01 ? `${toFa(speedMbps.toFixed(1))} مگ/ثانیه` : '',
      etaText,
      retryNote,
    ].filter(Boolean).join(' • ');

    const btnLabel = downloading
      ? `${toFa(pct)}٪`
      : hasPartial
      ? `ادامه (${toFa(partialMb)}/${toFa(partialTotal)}MB)`
      : `دانلود سریع (${toFa(baseMb)}MB)`;

    // 1. Hub Banner (hidden automatically when ready!)
    $('voiceBanner').hidden = ready;
    if (!ready) {
      $('vbTitle').textContent = missingCli
        ? 'موتور صدا در این نصب ناقص است'
        : downloading
        ? `در حال دانلود صدای فارسی… ${toFa(pct)}٪`
        : hasPartial
        ? 'ادامه دانلود بسته صدای فارسی'
        : `بسته صدای فارسی آفلاین (فقط ${toFa(baseMb)}MB)`;
      $('vbSub').textContent = missingCli
        ? 'لطفاً آخرین نسخه نصبی Studyfa Island را یک‌بار روی این ویندوز نصب کن.'
        : downloading
        ? speedBits
        : 'یک‌بار دانلود می‌شه، هماهنگ با VPN ویندوزه و با آپدیت‌ها پاک نمی‌شه';
      $('vbBtn').textContent = btnLabel;
      $('vbBtn').disabled = downloading || missingCli;
      $('vbBtn').hidden = missingCli;
      if ($('vbCancelBtn')) $('vbCancelBtn').hidden = !downloading;
      if ($('vbFoot')) $('vbFoot').hidden = downloading || missingCli;
      if ($('vbProgWrap')) $('vbProgWrap').hidden = !downloading && !hasPartial;
      if ($('vbProgFill')) $('vbProgFill').style.width = `${hasPartial && !downloading ? Math.round((partialMb / Math.max(1, partialTotal)) * 100) : pct}%`;
      if ($('vbErr')) {
        $('vbErr').hidden = !errText;
        $('vbErr').textContent = errText;
      }
    }

    // 2. Academy Slide 3 controls
    $('acadDlVoiceBtn').hidden = ready || missingCli;
    $('acadDlVoiceBtn').disabled = downloading;
    $('acadDlVoiceBtn').textContent = downloading
      ? `در حال دانلود… ${toFa(pct)}٪`
      : hasPartial
      ? `ادامه دانلود (${toFa(partialMb)}/${toFa(partialTotal)}MB)`
      : `دانلود سریع ویس (${toFa(baseMb)}MB)`;
    if ($('acadCancelVoiceBtn')) $('acadCancelVoiceBtn').hidden = !downloading;
    if ($('acadImportVoiceBtn')) $('acadImportVoiceBtn').hidden = ready || downloading;
    $('acadProgWrap').hidden = ready || (!downloading && !hasPartial);
    $('acadProgFill').style.width = `${hasPartial && !downloading ? Math.round((partialMb / Math.max(1, partialTotal)) * 100) : pct}%`;
    if ($('acadVoiceErr')) {
      $('acadVoiceErr').hidden = !errText;
      $('acadVoiceErr').textContent = errText;
    }

    // 3. Settings Voice Card
    if (ready && !downloading) {
      $('vBadge').className = 'conn-chip online';
      $('vBadgeText').textContent = voiceStatus.mode === 'external_bridge'
        ? 'صدای محلی فعال'
        : modelVar === 'small'
        ? `آماده • دقیق (${toFa(smallMb)}MB)`
        : `آماده • سریع (${toFa(baseMb)}MB)`;
      $('vDownloadBtn').hidden = true;
      if ($('vDownloadSmallBtn')) $('vDownloadSmallBtn').hidden = modelVar === 'small' || voiceStatus.mode === 'external_bridge';
      if ($('vCancelBtn')) $('vCancelBtn').hidden = true;
      if ($('vCopyLinkBtn')) $('vCopyLinkBtn').hidden = modelVar === 'small';
      $('vProgWrap').hidden = true;
      $('vDesc').textContent = modelVar === 'small'
        ? 'نسخه دقیق صدای فارسی آماده است — با Alt+V یا آیکون میکروفون دستور بده!'
        : `نسخه سریع (${toFa(baseMb)}MB) آماده است! اگه خواستی می‌تونی نسخه دقیق‌تر (${toFa(smallMb)}MB) رو هم بگیری.`;
      if ($('vErr')) { $('vErr').hidden = !errText; $('vErr').textContent = errText; }
    } else {
      $('vBadge').className = 'conn-chip';
      $('vBadgeText').textContent = missingCli ? 'نقص نصب' : downloading ? `${toFa(pct)}٪` : hasPartial ? 'ناتمام' : 'دانلود نشده';
      $('vDownloadBtn').hidden = missingCli;
      $('vDownloadBtn').disabled = downloading;
      $('vDownloadBtn').textContent = downloading
        ? `در حال دانلود… ${toFa(pct)}٪`
        : hasPartial
        ? `ادامه دانلود (${toFa(partialMb)} از ${toFa(partialTotal)}MB)`
        : `دانلود سریع (${toFa(baseMb)}MB)`;
      if ($('vDownloadSmallBtn')) {
        $('vDownloadSmallBtn').hidden = downloading || missingCli;
        $('vDownloadSmallBtn').disabled = downloading;
      }
      if ($('vCancelBtn')) $('vCancelBtn').hidden = !downloading;
      if ($('vCopyLinkBtn')) $('vCopyLinkBtn').hidden = downloading || missingCli;
      $('vProgWrap').hidden = !downloading && !hasPartial;
      $('vProgFill').style.width = `${hasPartial && !downloading ? Math.round((partialMb / Math.max(1, partialTotal)) * 100) : pct}%`;
      $('vDesc').textContent = missingCli
        ? 'فایل whisper-cli.exe در پوشه نصب پیدا نشد — آخرین نسخه Studyfa Island را نصب کن.'
        : downloading
        ? `${speedBits} — همزمان می‌تونی از بقیه امکانات استفاده کنی.`
        : `بسته سریع (${toFa(baseMb)}MB) خیلی زود دانلود می‌شه و با آپدیت‌ها پاک نمی‌شه. از پروکسی/VPN ویندوز هم خودکار استفاده می‌کنه!`;
      if ($('vErr')) { $('vErr').hidden = !errText; $('vErr').textContent = errText; }
    }
  }

  async function triggerVoiceDownload(variant) {
    if (voiceStatus?.downloading) return;
    const chosen = variant === 'small' ? 'small' : (variant === 'base' ? 'base' : (voiceStatus?.hasPartial ? (voiceStatus.partialVariant || 'base') : 'base'));
    voiceStatus = { ...voiceStatus, downloading: true, downloadVariant: chosen, downloadError: null };
    renderVoiceUI();
    try {
      const r = await window.studyfaAPI.voiceDownloadPack(chosen);
      voiceStatus = r?.status || await window.studyfaAPI.voiceStatus();
      renderVoiceUI();
      if (r?.ok) {
        showStatus('بسته صدای فارسی آماده شد!', 'از الان فرمان صوتی آفلاین فعاله', 'ok', 3200);
      } else if (r?.cancelled) {
        showStatus('دانلود متوقف شد', 'هر وقت خواستی از همین‌جا ادامه پیدا می‌کنه', 'ok', 2600);
      } else {
        showStatus('دانلود ناتمام ماند', r?.error || 'روی ادامه دانلود بزن تا از همین‌جا ادامه پیدا کنه', 'warn', 4600, 'ادامه دانلود', () => triggerVoiceDownload(chosen));
      }
    } catch (err) {
      voiceStatus = { ...(await window.studyfaAPI.voiceStatus().catch(() => voiceStatus)), downloading: false, downloadError: err?.message || 'خطا در دانلود' };
      renderVoiceUI();
      showStatus('دانلود ناموفق بود', err?.message || 'دوباره امتحان کن', 'error', 4200);
    }
  }

  async function cancelVoiceDownload() {
    await window.studyfaAPI.voiceDownloadCancel().catch(() => {});
  }

  async function importVoiceModelFile() {
    const r = await window.studyfaAPI.voiceImportModel();
    voiceStatus = r?.status || await window.studyfaAPI.voiceStatus();
    renderVoiceUI();
    if (r?.ok) {
      showStatus('مدل صوتی با موفقیت اضافه شد!', 'میکروفون الان آماده کاره', 'ok', 3200);
    } else if (!r?.cancelled) {
      showStatus('فایل مدل معتبر نبود', r?.error || 'باید فایل ggml-base-q5_1.bin یا ggml-small-q5_1.bin باشد', 'warn', 4600);
    }
  }

  async function refreshMicDeviceList() {
    const sel = $('optMicDevice');
    if (!sel || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const mics = list.filter((d) => d.kind === 'audioinput');
      const saved = String(config.settings.micDeviceId || '');
      sel.innerHTML = '';
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = mics.length ? 'پیش‌فرض ویندوز' : 'میکروفونی پیدا نشد!';
      sel.appendChild(defOpt);
      mics.forEach((m, i) => {
        const opt = document.createElement('option');
        opt.value = m.deviceId;
        opt.textContent = m.label || `میکروفون ${toFa(i + 1)}`;
        sel.appendChild(opt);
      });
      if (saved && [...sel.options].some((o) => o.value === saved)) sel.value = saved;
      else sel.value = '';
    } catch {
      /* ignore */
    }
  }

  function mapMicError(err) {
    const name = String(err?.name || '');
    const msg = String(err?.message || '');
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /denied|permission/i.test(msg)) {
      return {
        title: 'اجازه دسترسی به میکروفون بسته است',
        desc: 'توی تنظیمات حریم خصوصی ویندوز، دسترسی میکروفون را روشن کن.',
        actionLabel: 'تنظیمات میکروفون',
        action: () => window.studyfaAPI.openMicSettings('privacy'),
      };
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || /not found/i.test(msg)) {
      return {
        title: 'میکروفونی پیدا نشد',
        desc: 'هدست یا میکروفون را وصل کن و در تنظیمات صدا بررسی کن.',
        actionLabel: 'تنظیمات صدا',
        action: () => window.studyfaAPI.openMicSettings('sound'),
      };
    }
    if (name === 'NotReadableError' || name === 'TrackStartError' || /in use|could not start/i.test(msg)) {
      return {
        title: 'میکروفون الان در دست برنامه دیگری است',
        desc: 'برنامه‌ای مثل دیسکورد/میت رو ببند یا ورودی صدا را بررسی کن.',
        actionLabel: 'تنظیمات صدا',
        action: () => window.studyfaAPI.openMicSettings('sound'),
      };
    }
    return {
      title: 'میکروفون در دسترس نیست',
      desc: msg || 'تنظیمات میکروفون ویندوز را بررسی کن.',
      actionLabel: 'تنظیمات میکروفون',
      action: () => window.studyfaAPI.openMicSettings('privacy'),
    };
  }

  async function openMicStream() {
    const preferred = String(config.settings.micDeviceId || '').trim();
    const tries = [];
    if (preferred) {
      tries.push({ audio: { deviceId: { exact: preferred }, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      tries.push({ audio: { deviceId: { ideal: preferred } } });
    }
    tries.push({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    tries.push({ audio: true });
    let lastErr = null;
    for (const c of tries) {
      try {
        return await navigator.mediaDevices.getUserMedia(c);
      } catch (err) {
        lastErr = err;
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') throw err;
      }
    }
    throw lastErr || new Error('Microphone unavailable');
  }

  function stopMicTest() {
    micTestActive = false;
    if (micTestRaf) { cancelAnimationFrame(micTestRaf); micTestRaf = null; }
    try { micTestStream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    try { micTestCtx?.close(); } catch { /* ignore */ }
    micTestStream = null; micTestCtx = null;
    if ($('micTestBtn')) $('micTestBtn').textContent = 'تست میکروفون';
    if ($('micTestFill')) $('micTestFill').style.width = '0%';
  }

  async function toggleMicTest() {
    if (micTestActive) {
      stopMicTest();
      if ($('micTestHint')) $('micTestHint').textContent = 'تست میکروفون متوقف شد.';
      return;
    }
    if (isListening) stopRecording(false);
    try {
      const stream = await openMicStream();
      refreshMicDeviceList(); // labels unlock right after permission grant
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') await ctx.resume();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      src.connect(an);
      micTestStream = stream; micTestCtx = ctx; micTestActive = true;
      if ($('micTestBtn')) $('micTestBtn').textContent = 'توقف تست';
      if ($('micTestHint')) $('micTestHint').textContent = 'الان یه کلمه بگو — نوار سبز باید حرکت کنه!';
      const buf = new Float32Array(an.fftSize);
      let peakSeen = 0;
      const startedAt = Date.now();
      const tick = () => {
        if (!micTestActive) return;
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        if (rms > peakSeen) peakSeen = rms;
        const pct = Math.min(100, Math.round(rms * 650));
        if ($('micTestFill')) $('micTestFill').style.width = `${pct}%`;
        if ($('micTestHint')) {
          if (peakSeen > 0.015) $('micTestHint').textContent = 'عالیه! صدای میکروفون واضح دریافت می‌شه.';
          else if (Date.now() - startedAt > 2500 && peakSeen < 0.002) $('micTestHint').textContent = 'هیچ صدایی نمی‌رسه! دکمه میوت هدست یا میکروفون انتخابی رو چک کن.';
        }
        micTestRaf = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      const info = mapMicError(err);
      if ($('micTestHint')) $('micTestHint').textContent = `${info.title} — ${info.desc}`;
      stopMicTest();
    }
  }

  async function renderSettings() {
    applyThemeAndPlacement();
    renderProfilePhotoUI();
    if ($('optAutoTheme')) $('optAutoTheme').checked = Boolean(config.settings.autoTheme);
    if ($('autoThemePickers')) $('autoThemePickers').hidden = !config.settings.autoTheme;
    if ($('optThemeRotate')) $('optThemeRotate').value = String(Number(config.settings.themeRotateMinutes || 0));
    if ($('optDayTheme')) $('optDayTheme').value = config.settings.dayTheme || 'arctic';
    if ($('optNightTheme')) $('optNightTheme').value = config.settings.nightTheme || 'obsidian';
    if ($('optExamTitle')) $('optExamTitle').value = config.settings.examTitle || 'کنکور';
    if ($('optExamDate')) $('optExamDate').value = config.settings.examDate || '';
    const opPct = Math.round(Math.max(0.65, Math.min(1, Number(config.settings.glassOpacity ?? 0.92))) * 100);
    if ($('optOpacity')) $('optOpacity').value = String(opPct);
    if ($('optOpacityVal')) $('optOpacityVal').textContent = `${toFa(opPct)}٪`;
    if ($('optAmbientVisuals')) $('optAmbientVisuals').checked = config.settings.ambientVisuals !== false;
    if ($('optParkWeatherAudio')) $('optParkWeatherAudio').checked = Boolean(config.settings.parkWeatherAudio);
    $('optPosition').value = config.settings.position || 'top-center';
    $('optAutoHide').checked = Boolean(config.settings.autoHide);
    $('optGuardMode').value = config.settings.focusGuardMode || 'strict';
    $('optGoal').value = String(config.settings.dailyGoalMinutes || 240);
    $('optBreak').value = String(config.settings.breakReminderMinutes ?? 50);
    $('optConn').value = config.settings.connectionMode || 'embedded';
    $('extRow').hidden = config.settings.connectionMode !== 'chrome';
    $('optVerify').checked = Boolean(config.settings.verificationAlert);
    if ($('optCompAlerts')) $('optCompAlerts').checked = config.settings.competitiveAlerts !== false;
    $('optAutoListen').checked = Boolean(config.settings.autoListenFollowUp);
    $('optVoicePrompts').checked = config.settings.voicePrompts !== false;
    $('optChimes').checked = Boolean(config.settings.soundChimes);
    $('optLogin').checked = Boolean(config.settings.launchAtLogin);
    $('verTag').textContent = `v${appVersion}`;

    // Whitelist chips
    const wlBox = $('wlChips');
    wlBox.innerHTML = '';
    for (const appName of config.settings.whitelistApps || []) {
      const chip = document.createElement('span');
      chip.className = 'l-chip';
      chip.textContent = appName;
      const d = document.createElement('button');
      d.type = 'button'; d.className = 'del'; d.textContent = '×';
      d.style.cssText = 'border:0;background:transparent;cursor:pointer;';
      d.addEventListener('click', async () => {
        config.settings.whitelistApps = config.settings.whitelistApps.filter((x) => x !== appName);
        await window.studyfaAPI.saveConfig(config);
        renderSettings();
      });
      chip.appendChild(d);
      wlBox.appendChild(chip);
    }

    // Voice status & microphone selector
    voiceStatus = await window.studyfaAPI.voiceStatus();
    renderVoiceUI();
    refreshMicDeviceList();

    // Community Opt-In Sync
    if (!config.community) config.community = { enabled: false, displayName: '', deviceId: '', endpointUrl: '', lastSentAt: 0 };
    if ($('optCommEnabled')) $('optCommEnabled').checked = Boolean(config.community.enabled);
    if ($('optShareFocusReport')) $('optShareFocusReport').checked = Boolean(config.settings.shareFocusReport);
    $('optCommName').value = config.community.displayName || social.userName || '';
    const commOn = Boolean(config.community.enabled);
    $('commBadge').className = commOn && (communityConfigured || config.community.endpointUrl) ? 'conn-chip online' : 'conn-chip';
    $('commBadgeText').textContent = !commOn ? 'خاموش' : (communityConfigured || config.community.endpointUrl) ? 'فعال' : 'منتظر لینک';
    $('commStatusText').textContent = !commOn
      ? 'خاموش است — هیچ آماری ارسال نمی‌شود.'
      : !(communityConfigured || config.community.endpointUrl)
      ? 'لینک شیت آمار هنوز روی نسخه پیش‌فرض تنظیم نشده.'
      : config.community.lastSentAt
      ? `آخرین ارسال: ${new Date(config.community.lastSentAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })}`
      : 'آماده ارسال خودکار آمار مطالعه امروز!';

    // Updater
    const feed = await window.studyfaAPI.updateGetFeed();
    if (feed?.owner && feed?.repo) $('updRepoInput').value = `${feed.owner}/${feed.repo}`;
    $('updStatus').textContent = updateStatus.message || (feed ? 'متصل' : 'فعلاً بدون مخزن');
    $('updInstallBtn').hidden = updateStatus.state !== 'ready';
  }

  // -------------------------------------------------------------------------
  // Nightly Shareable Summary Card v2 (3 Templates + Lesson Donut Chart)
  // -------------------------------------------------------------------------
  function drawSummaryCard() {
    const canvas = $('summaryCanvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const tpl = config.settings.cardTemplate || 'emerald';
    const themes = {
      obsidian: {
        bg: ['#111318', '#0a0c10', '#060709'],
        border: 'rgba(255,255,255,0.18)',
        kicker: '#a1a1aa',
        digits: '#fafafa',
        text: '#fafafa',
        foot: '#6ee7b7',
        donut: ['#34d399', '#60a5fa', '#fbbf24', '#a78bfa'],
        gold: '#fbbf24',
      },
      emerald: {
        bg: ['#07231a', '#0b3b2c', '#061310'],
        border: 'rgba(52,211,153,0.46)',
        kicker: '#6ee7b7',
        digits: '#34d399',
        text: '#ecfdf5',
        foot: '#6ee7b7',
        donut: ['#34d399', '#a7f3d0', '#fcd34d', '#60a5fa'],
        gold: '#fcd34d',
      },
      gold: {
        bg: ['#241908', '#141008', '#0a0907'],
        border: 'rgba(251,191,36,0.52)',
        kicker: '#fbbf24',
        digits: '#fcd34d',
        text: '#fef3c7',
        foot: '#fcd34d',
        donut: ['#fbbf24', '#f59e0b', '#fef08a', '#fb923c'],
        gold: '#fde047',
      },
    };
    const th = themes[tpl] || themes.emerald;

    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, th.bg[0]);
    grad.addColorStop(0.5, th.bg[1]);
    grad.addColorStop(1, th.bg[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle border frame
    ctx.strokeStyle = th.border;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(34, 34, W - 68, H - 68, 44);
    ctx.stroke();

    // Compute Abadi class rank if available
    const myNameNorm = config.community?.isAbadiStudent ? normalizeFa(config.community?.displayName || '') : '';
    const abadiIdx = myNameNorm ? dailyBoard.findIndex((r) => normalizeFa(r.displayName) === myNameNorm) : -1;
    const isChamp = abadiIdx === 0 || tpl === 'gold';

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = th.kicker;
    ctx.font = '700 24px Vazirmatn';
    ctx.fillText(isChamp ? 'قهرمان امروز کلاس' : 'گزارش مطالعه امروز', W / 2, 118);

    ctx.fillStyle = th.text;
    ctx.font = '900 40px Vazirmatn';
    const cardName = (config.community?.isAbadiStudent && config.community?.displayName) || social.userName || 'مطالعه‌کننده پرقدرت';
    ctx.fillText(cardName, W / 2, 178);

    ctx.fillStyle = th.digits;
    ctx.font = '900 94px Vazirmatn';
    ctx.direction = 'ltr';
    ctx.fillText(fmtHM(stats.totalSeconds).replace(/[۰-۹]/g, (d) => String(FA.indexOf(d))), W / 2, 312);
    ctx.direction = 'rtl';

    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = '500 22px Vazirmatn';
    ctx.fillText('ساعت مطالعه ثبت‌شده امروز', W / 2, 356);

    // Lesson Breakdown Donut Chart
    const entries = Object.entries(stats.byLesson || {})
      .filter(([k, v]) => k && Number(v) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]));
    const totalLessonSec = entries.reduce((s, [, v]) => s + Number(v), 0);
    let slices = [];
    if (totalLessonSec > 0) {
      const top3 = entries.slice(0, 3);
      const rest = entries.slice(3).reduce((s, [, v]) => s + Number(v), 0);
      slices = top3.map(([k, v]) => ({ label: k, sec: Number(v) }));
      if (rest > 0) slices.push({ label: 'سایر', sec: rest });
    } else {
      slices = [{ label: 'مطالعه امروز', sec: Math.max(1, stats.totalSeconds || 1) }];
    }
    const denom = slices.reduce((s, x) => s + x.sec, 0) || 1;
    const cx = 232, cy = 492, rad = 84;
    let startA = -Math.PI / 2;
    slices.forEach((sl, idx) => {
      const sweep = (sl.sec / denom) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, startA, startA + sweep);
      ctx.strokeStyle = th.donut[idx % th.donut.length];
      ctx.lineWidth = 26;
      ctx.stroke();
      startA += sweep;
    });

    // Donut Legend on right side (RTL)
    ctx.textAlign = 'right';
    const startLY = 492 - ((slices.length - 1) * 44) / 2;
    slices.forEach((sl, idx) => {
      const ly = startLY + idx * 44;
      const pct = Math.round((sl.sec / denom) * 100);
      ctx.fillStyle = th.donut[idx % th.donut.length];
      ctx.beginPath(); ctx.roundRect(566, ly - 15, 16, 16, 5); ctx.fill();
      ctx.fillStyle = th.text;
      ctx.font = '700 22px Vazirmatn';
      const shortName = sl.label.length > 13 ? sl.label.slice(0, 12) + '…' : sl.label;
      ctx.fillText(`${shortName}  ${toFa(pct)}٪`, 554, ly);
    });

    // 3 Stat Chips
    const goalPct = Math.min(100, Math.round(((stats.totalSeconds || 0) / Math.max(60, (config.settings.dailyGoalMinutes || 240) * 60)) * 100));
    const pills = [
      { label: 'هدف', val: `${toFa(goalPct)}٪` },
      { label: abadiIdx >= 0 ? 'لیگ ابدی' : 'رتبه لیگ', val: abadiIdx >= 0 ? `#${toFa(abadiIdx + 1)}` : (social.league?.myRank ? `#${toFa(social.league.myRank)}` : '—') },
      { label: 'استریک', val: `${toFa(stats.streak || 0)} روز` },
    ];
    ctx.textAlign = 'center';
    pills.forEach((p, i) => {
      const px = 80 + i * 194;
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath(); ctx.roundRect(px, 636, 174, 120, 24); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.68)'; ctx.font = '600 19px Vazirmatn';
      ctx.fillText(p.label, px + 87, 680);
      ctx.fillStyle = th.text; ctx.font = '900 30px Vazirmatn';
      ctx.fillText(p.val, px + 87, 728);
    });

    // Footer Signature (+ optional exam countdown!)
    const exCard = computeExamCountdown();
    if (exCard && exCard.days >= 0) {
      ctx.fillStyle = th.kicker;
      ctx.font = '700 20px Vazirmatn';
      ctx.fillText(exCard.days > 0 ? `${exCard.title}: ${toFa(exCard.days)} روز مانده` : `${exCard.title}: امروز!`, W / 2, 788);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(140, 810, W - 280, 1.5);
    ctx.fillStyle = th.foot;
    ctx.font = '800 24px Vazirmatn';
    ctx.direction = 'ltr';
    ctx.fillText('Studyfa Island  •  @Arshnous', W / 2, 858);
    ctx.direction = 'rtl';
  }

  // -------------------------------------------------------------------------
  // Actions & Persian Voice Router
  // -------------------------------------------------------------------------
  async function perform(action, payload = {}) {
    $('thinkText').textContent = payload.lesson ? `در حال انجام (${payload.lesson})…` : 'در حال انجام…';
    setMode('thinking');
    let res = null;
    try {
      res = await Promise.race([
        window.studyfaAPI.studyfaAction({ action, ...payload }),
        new Promise((resolve) => setTimeout(() => resolve({ ok: false, status: 'timeout', message: 'استادیفا دیر جواب داد — دوباره امتحان کن یا صفحه استادیفا رو باز کن' }), 13000)),
      ]);
    } catch (err) {
      res = { ok: false, message: err?.message || 'خطا در برقراری ارتباط با استادیفا' };
    }
    if (res?.status === 'needs_login') {
      showStatus('اول وارد حساب استادیفا شو', '', 'warn', 0, 'ورود', () => window.studyfaAPI.showStudyfa(), true);
    } else if (res?.status === 'needs_user_verification') {
      showStatus('سؤال ریاضی تأیید حضور استادیفا!', 'تا ۳ دقیقه وقت داری خودت حساب کنی و بزنی', 'warn', 0, 'بریم استادیفا جواب بدیم!', () => window.studyfaAPI.showStudyfa(), true, 'verification');
      if (Date.now() - lastVerifyVoiceAt > 20000) {
        lastVerifyVoiceAt = Date.now();
        playVoiceLine('math_verify');
      }
    } else if (res?.status === 'missing_lesson') {
      openAsk('start');
    } else if (res?.status === 'needs_finish_previous' || res?.status === 'paused_other_lesson') {
      const pendingTarget = payload.lesson || '';
      showStatus('نیاز به پایان جلسه فعلی', res.message || '', 'warn', 5800, 'تعویض درس', () => {
        $('askFinishPrev').checked = true;
        openAsk('switch', pendingTarget);
      });
    } else if (res?.ok) {
      showStatus(res.message || 'انجام شد', '', 'ok', 2500);
      if (action === 'start_timer' && res.status === 'started') playVoiceLine('start');
      else if ((action === 'resume_timer') || (action === 'start_timer' && res.status === 'resumed')) playVoiceLine('resume');
      else if (action === 'pause_timer' && res.status === 'paused') playVoiceLine('pause');
      else if (action === 'switch_lesson' && res.status === 'switched_and_started') playVoiceLine('switch');
      else if (action === 'finish_session') { playVoiceLine('finish'); fireConfetti(22); }
    } else {
      showStatus('انجام نشد', res?.message || '', 'warn', 4200, 'نمایش استادیفا', () => window.studyfaAPI.showStudyfa());
      playVoiceLine('error_generic');
    }
  }

  function openAsk(intent = 'start', prefillLesson = '') {
    askIntent = intent;
    $('askInput').value = String(prefillLesson || '').trim();
    setMode('ask', { focus: !(lastTriggerVoice && config.settings.autoListenFollowUp) });
    if (lastTriggerVoice && config.settings.autoListenFollowUp && voiceStatus.ready && !prefillLesson) {
      setTimeout(() => { if (mode === 'ask') startListening('lesson'); }, 260);
    }
  }

  function submitAsk(lesson) {
    const clean = String(lesson || '').trim();
    if (!clean) return;
    const target = resolveStudyfaLessonName(clean);
    if (askIntent === 'switch') perform('switch_lesson', { lesson: target, finishPrevious: $('askFinishPrev').checked });
    else selectOrStartLesson(clean);
  }

  const faPhonetic = (s) =>
    normalizeFa(s)
      .replace(/[آأإ]/g, 'ا')
      .replace(/[ذضظ]/g, 'ز')
      .replace(/[صث]/g, 'س')
      .replace(/ط/g, 'ت')
      .replace(/ق/g, 'غ')
      .replace(/ح/g, 'ه')
      .replace(/[ئؤ]/g, 'ی');

  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[m][n];
  }

  const UI_LESSON_SYNONYMS = [
    ['دینی', 'دین و زندگی', 'معارف'],
    ['زبان', 'زبان انگلیسی', 'انگلیسی'],
    ['فارسی', 'ادبیات', 'ادبیات فارسی'],
    ['زیست', 'زیست شناسی'],
  ];

  function extractNumsKey(s) {
    return (String(s || '').match(/\d+/g) || []).join(',');
  }

  function findLesson(norm) {
    const cleanQ = norm.replace(/\s+/g, '');
    const pNorm = faPhonetic(norm);
    const pTight = pNorm.replace(/\s+/g, '');
    const pTokens = pNorm.split(' ').filter(Boolean);
    const ngrams = [...pTokens];
    for (let i = 0; i + 1 < pTokens.length; i++) ngrams.push(pTokens[i] + pTokens[i + 1]);
    const qNums = extractNumsKey(norm);

    let best = '', max = 0;
    for (const l of getLessons()) {
      const nl = normalizeFa(l);
      const nlTight = nl.replace(/\s+/g, '');
      const pl = faPhonetic(nl);
      const plTight = pl.replace(/\s+/g, '');
      const lNums = extractNumsKey(nl);
      if (qNums && lNums && qNums !== lNums) continue;
      let s = 0;
      if (norm === nl || cleanQ === nlTight) s = 100;
      else if (pNorm === pl || pTight === plTight) s = 96;
      else if (UI_LESSON_SYNONYMS.some((g) => {
        const gn = g.map(normalizeFa);
        return gn.some((x) => norm === x || pTokens.includes(faPhonetic(x))) && gn.some((x) => nl === x || nl.startsWith(x));
      })) s = 90;
      else if (norm.includes(nl) || cleanQ.includes(nlTight) || pNorm.includes(pl) || pTight.includes(plTight)) s = 88 + Math.min(10, nl.length) - (lNums && !qNums ? 6 : 0);
      else if ((nl.includes(norm) || pl.includes(pNorm)) && norm.length >= 3 && !qNums) s = 76;
      else if (plTight.length >= 3 && !(qNums && !lNums)) {
        // Phonetic / Whisper typo tolerance on BOTH full text and individual tokens/bigrams!
        for (const cand of [pTight, ...ngrams]) {
          if (cand.length < 3) continue;
          const dist = levenshtein(cand, plTight);
          const ratio = 1 - dist / Math.max(cand.length, plTight.length);
          const candScore = ratio >= 0.65 ? Math.round(ratio * 84) : 0;
          if (candScore > s) s = candScore;
        }
      }
      if (s > max) { max = s; best = l; }
    }
    return max >= 58 ? best : '';
  }

  function fuzzyHas(norm, words) {
    const tokens = norm.split(' ').filter(Boolean);
    const pTokens = faPhonetic(norm).split(' ').filter(Boolean);
    for (const w of words) {
      const pw = faPhonetic(w);
      if (norm.includes(w) || (w.length >= 4 && faPhonetic(norm).includes(pw))) return true;
      for (let i = 0; i < tokens.length; i++) {
        if (tokens[i] === w || pTokens[i] === pw) return true;
        // Only apply edit-distance on 4+ char keywords to prevent 3-char false positives
        if (w.length >= 4 && tokens[i].length >= 4 && levenshtein(pTokens[i], pw) <= 1) return true;
      }
    }
    return false;
  }

  function routeText(raw, fromVoice = false) {
    const norm = normalizeFa(raw);
    if (!norm) {
      showStatus('صدایی متوجه نشدم', 'لطفاً نزدیک‌تر و واضح‌تر بگو یا تایپ کن', 'warn', 2600);
      return;
    }
    lastTriggerVoice = fromVoice;
    // Check explicit exact/strong single-lesson match FIRST so a lesson like "آمار" never opens a tab!
    const exactLesson = getLessons().find((l) => {
      const nl = normalizeFa(l);
      return nl === norm || faPhonetic(nl) === faPhonetic(norm);
    });
    if (exactLesson) return selectOrStartLesson(exactLesson);
    if (fuzzyHas(norm, ['تموم', 'تمام', 'پایان', 'ثبت', 'ببند', 'تمم'])) return perform('finish_session');
    if (fuzzyHas(norm, ['عوض', 'تعویض', 'تغییر', 'ببر'])) {
      const m = findLesson(norm);
      return m ? selectOrStartLesson(m) : openAsk('switch');
    }
    if (fuzzyHas(norm, ['مکث', 'توقف', 'استاپ', 'استپ', 'بایست', 'مکس'])) return perform('pause_timer');
    const explicitStartLesson = findLesson(norm);
    const hasStudyVerb = fuzzyHas(norm, ['استادیفا', 'استدیفا', 'شروع', 'تایمر', 'درس', 'مطالعه', 'متالعه', 'بخون', 'بخوان']);
    if (explicitStartLesson && hasStudyVerb) return selectOrStartLesson(explicitStartLesson);
    if (fuzzyHas(norm, ['ادامه', 'رزوم'])) {
      if (explicitStartLesson && liveState.activeLesson && !isSameActiveLesson(liveState.activeLesson, explicitStartLesson)) {
        return selectOrStartLesson(explicitStartLesson);
      }
      return perform('resume_timer');
    }
    if (fuzzyHas(norm, ['لیگ', 'رتبه', 'دوست', 'تشویق'])) { activeTab = 'league'; setMode('hub'); return; }
    if (fuzzyHas(norm, ['آمار', 'برنامه', 'هدف']) && !explicitStartLesson) { activeTab = 'plan'; setMode('hub'); return; }
    if (fuzzyHas(norm, ['باران', 'بارون'])) { setAmbient('rain'); return showStatus('صدای باران روشن شد', '', 'ok', 1600); }
    if (fuzzyHas(norm, ['خاموش', 'ساکت'])) { setAmbient('none'); return showStatus('صدای پس‌زمینه خاموش شد', '', 'ok', 1600); }
    if (explicitStartLesson) return selectOrStartLesson(explicitStartLesson);
    if (fuzzyHas(norm, ['استادیفا', 'استدیفا', 'شروع', 'تایمر', 'درس', 'مطالعه', 'متالعه'])) {
      if (liveState.timerPaused && !liveState.timerRunning) return perform('resume_timer');
      return openAsk('start');
    }
    showStatus('متوجه نشدم', `شنیدم: «${raw}»`, 'warn', 3200, 'انتخاب درس', () => openAsk('start'));
    if (fromVoice) playVoiceLine('voice_miss');
  }

  async function setAmbient(kind) {
    config.settings.ambientSound = kind;
    soundscapes.setVolume(config.settings.ambientVolume ?? 0.35);
    soundscapes.play(kind);
    renderAmbientVisuals();
    if (kind === 'rain') playVoiceLine('sound_rain');
    await window.studyfaAPI.saveConfig(config);
    renderPills();
    document.querySelectorAll('.snd-btn').forEach((b) => b.classList.toggle('active', b.dataset.sound === kind));
    if (typeof syncAmbientMiniBar === 'function') syncAmbientMiniBar();
  }

  // -------------------------------------------------------------------------
  // Voice Recording (PCM16 16kHz WAV)
  // -------------------------------------------------------------------------
  function encodeWav(chunks, inRate, outRate = 16000) {
    let total = 0; chunks.forEach((c) => { total += c.length; });
    const merged = new Float32Array(total);
    let off = 0; chunks.forEach((c) => { merged.set(c, off); off += c.length; });
    // Remove DC offset (common on Realtek/USB Windows mics)
    let mean = 0;
    for (let i = 0; i < merged.length; i++) mean += merged[i];
    if (merged.length > 0) mean /= merged.length;
    if (Math.abs(mean) > 0.0001) {
      for (let i = 0; i < merged.length; i++) merged[i] -= mean;
    }
    // Anti-aliased box-filter decimation (much cleaner for Persian speech than nearest-neighbor!)
    const ratio = inRate / outRate;
    const rawOutLen = Math.max(1, Math.floor(merged.length / ratio));
    const filtered = new Float32Array(rawOutLen);
    let peak = 0;
    for (let i = 0; i < rawOutLen; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(merged.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let j = start; j < end; j++) sum += merged[j];
      const val = sum / (end - start);
      filtered[i] = val;
      const a = Math.abs(val);
      if (a > peak) peak = a;
    }
    // Gentle peak normalization so quiet laptop/headset mics sound crisp to Whisper
    const gain = peak > 0.0025 && peak < 0.8 ? Math.min(16, 0.82 / peak) : 1;
    // Soft 80ms silence pad on each end prevents Whisper from chopping first/last Persian consonant
    const padLen = Math.round(outRate * 0.08);
    const outLen = rawOutLen + padLen * 2;
    const pcm = new Int16Array(outLen);
    for (let i = 0; i < rawOutLen; i++) {
      const s = Math.max(-1, Math.min(1, filtered[i] * gain));
      pcm[padLen + i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    const buf = new ArrayBuffer(44 + pcm.byteLength);
    const v = new DataView(buf);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); v.setUint32(4, 36 + pcm.byteLength, true); ws(8, 'WAVE');
    ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, outRate, true); v.setUint32(28, outRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    ws(36, 'data'); v.setUint32(40, pcm.byteLength, true);
    new Int16Array(buf, 44).set(pcm);
    return new Uint8Array(buf);
  }

  async function startListening(purpose = 'command') {
    if (isListening) return;
    if (micTestActive) stopMicTest();
    voiceStatus = await window.studyfaAPI.voiceStatus();
    if (!voiceStatus.ready) {
      if (voiceStatus.mode === 'missing_cli') {
        return showStatus('موتور صدا در نصب ناقص است', 'لطفاً آخرین نسخه Studyfa Island را دوباره نصب کن', 'error', 5000);
      }
      const mb = voiceStatus.baseModelSizeMb || 57;
      return showStatus('بسته صدای فارسی هنوز دانلود نشده', `فقط یک‌بار (${toFa(mb)}MB، سریع و قابل ادامه) دانلود کن تا همیشه آفلاین کار کنه`, 'warn', 5200, `دانلود سریع (${toFa(mb)}MB)`, () => triggerVoiceDownload('base'));
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      return showStatus('میکروفون پشتیبانی نمی‌شه', 'تنظیمات صدای ویندوز را بررسی کن', 'error', 3600, 'تنظیمات میکروفون', () => window.studyfaAPI.openMicSettings('privacy'));
    }
    stopVoiceLine();
    listenPurpose = purpose;
    const myReqId = ++listenReqId;
    let stream = null;
    let ctx = null;
    try {
      stream = await openMicStream();
      if (myReqId !== listenReqId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') {
        await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 600))]);
      }
      if (myReqId !== listenReqId) {
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
        return;
      }
      micStream = stream;
      audioCtx = ctx;
      recRate = ctx.sampleRate || 48000;
      const src = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser(); analyser.fftSize = 128; src.connect(analyser);
      scriptNode = ctx.createScriptProcessor(2048, 1, 1);
      recChunks = []; isListening = true; listenStartAt = Date.now(); speechDetected = false; lastLoudAt = Date.now(); maxInputRms = 0;

      $('listenTitle').textContent = purpose === 'lesson' ? 'کدوم درس؟' : 'گوش می‌دهم…';
      $('listenSub').textContent = 'بگو مثلاً «ریاضی»، «مکث» یا «تموم»';
      setMode('listening');
      // Refresh mic device labels silently once permission is active
      refreshMicDeviceList();

      // Handle headset unplugged / driver reset mid-recording
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.onended = () => {
          if (isListening && myReqId === listenReqId) stopRecording(recChunks.length > 4);
        };
      }

      let noiseSamples = [];
      let noiseFloor = 0.0025;
      let hintedQuiet = false;
      scriptNode.onaudioprocess = (e) => {
        if (!isListening || myReqId !== listenReqId) return;
        const inp = e.inputBuffer.getChannelData(0);
        recChunks.push(new Float32Array(inp));
        let s = 0; for (let i = 0; i < inp.length; i++) s += inp[i] * inp[i];
        const rms = Math.sqrt(s / inp.length);
        if (rms > maxInputRms) maxInputRms = rms;
        const now = Date.now();
        const el = now - listenStartAt;
        // Skip first 160ms hardware warm-up / click pop
        if (el >= 160 && el < 420) {
          noiseSamples.push(rms);
          noiseFloor = noiseSamples.reduce((a, b) => a + b, 0) / noiseSamples.length;
        }
        const speechThreshold = Math.max(0.006, Math.min(0.025, noiseFloor * 2.6));
        if (el >= 200 && rms > speechThreshold) { speechDetected = true; lastLoudAt = now; }
        if (!speechDetected && !hintedQuiet && el > 2200) {
          hintedQuiet = true;
          $('listenSub').textContent = maxInputRms < 0.0005
            ? 'صدایی از میکروفون نمی‌رسه — میوت یا ورودی صدا رو چک کن'
            : 'نزدیک‌تر و واضح‌تر بگو…';
        }
        if ((speechDetected && now - lastLoudAt > 1150 && el > 1050) || (!speechDetected && el > 5800) || el > 10500) stopRecording(true);
      };
      const sink = ctx.createGain(); sink.gain.value = 0;
      src.connect(scriptNode); scriptNode.connect(sink); sink.connect(ctx.destination);
      const bars = Array.from(document.querySelectorAll('#eqBars i'));
      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        if (!isListening || !analyser || myReqId !== listenReqId) return;
        analyser.getByteFrequencyData(data);
        bars.forEach((b, i) => { b.style.height = `${5 + Math.round(((data[(i * 2) % data.length] || 0) / 255) * 19)}px`; });
        waveRaf = requestAnimationFrame(draw);
      };
      draw();
    } catch (err) {
      if (stream) try { stream.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
      if (ctx) try { ctx.close().catch(() => {}); } catch { /* ignore */ }
      isListening = false; micStream = null; audioCtx = null; scriptNode = null; analyser = null;
      if (myReqId !== listenReqId) return;
      const info = mapMicError(err);
      showStatus(info.title, info.desc, 'error', 5200, info.actionLabel, info.action);
    }
  }

  async function stopRecording(transcribe = true) {
    if (!isListening) return;
    isListening = false;
    listenReqId++;
    if (waveRaf) cancelAnimationFrame(waveRaf);
    waveRaf = null;
    const chunks = recChunks.slice(), sr = recRate, peakRms = maxInputRms; recChunks = [];
    const oldNode = scriptNode, oldStream = micStream, oldCtx = audioCtx;
    scriptNode = null; micStream = null; audioCtx = null; analyser = null;
    try { oldNode?.disconnect(); } catch { /* ignore */ }
    try { oldStream?.getTracks().forEach((t) => t.stop()); } catch { /* ignore */ }
    try {
      if (oldCtx) {
        await Promise.race([oldCtx.close(), new Promise((r) => setTimeout(r, 500))]);
      }
    } catch { /* ignore */ }
    if (!transcribe) return setMode(listenPurpose === 'lesson' ? 'ask' : 'hub', { focus: true });
    if (chunks.length < 2 || peakRms < 0.00025) {
      return showStatus(
        'صدایی از میکروفون نرسید',
        'ممکنه میکروفون میوت باشه یا ورودی اشتباه انتخاب شده باشه.',
        'warn',
        4800,
        'تنظیمات میکروفون',
        () => setMode('settings')
      );
    }
    $('thinkText').textContent = 'در حال تشخیص صدا…';
    setMode('thinking');

    // Failsafe timer so UI can NEVER hang on 'thinking' under any circumstance!
    let finished = false;
    const failsafe = setTimeout(() => {
      if (!finished && mode === 'thinking') {
        showStatus('تشخیص صدا طول کشید', 'لطفاً دوباره امتحان کن یا تایپ کن', 'warn', 3600);
      }
    }, 38000);

    try {
      const wav = encodeWav(chunks, sr, 16000);
      const res = await window.studyfaAPI.voiceTranscribe(wav, getLessons().join('، '));
      finished = true;
      clearTimeout(failsafe);
      if (!res?.ok) return showStatus('تشخیص صدا انجام نشد', res?.error || '', 'warn', 4600);
      const txt = String(res.text || '').trim();
      if (!txt) { playVoiceLine('voice_miss'); return showStatus('صدایی نشنیدم', 'نزدیک‌تر و واضح‌تر بگو یا تایپ کن', 'warn', 2800); }
      if (listenPurpose === 'lesson') {
        const matched = findLesson(normalizeFa(txt));
        if (matched) submitAsk(matched);
        else showStatus('درس پیدا نشد', `شنیدم: «${txt}»`, 'warn', 3000, 'انتخاب درس', () => openAsk('start'));
      } else {
        routeText(txt, true);
      }
    } catch (err) {
      finished = true;
      clearTimeout(failsafe);
      showStatus('خطا در تشخیص صدا', err?.message || 'دوباره امتحان کن', 'error', 3800);
    }
  }

  // -------------------------------------------------------------------------
  // Event Bindings
  // -------------------------------------------------------------------------
  $('idlePillBtn').addEventListener('click', () => { setMode('hub', { focus: true }); playChime('open'); if (!welcomePlayed) { welcomePlayed = true; playVoiceLine('welcome'); } });
  $('timerOpenBtn').addEventListener('click', () => { setMode('hub', { focus: true }); playChime('open'); });
  $('pillPauseBtn').addEventListener('click', () => perform(liveState.timerRunning ? 'pause_timer' : 'resume_timer'));
  $('pillSwitchBtn').addEventListener('click', () => openAsk('switch'));
  $('pillFinishBtn').addEventListener('click', () => perform('finish_session'));

  if ($('btnZen')) $('btnZen').addEventListener('click', async () => {
    config.settings.zenMode = !config.settings.zenMode;
    applyThemeAndPlacement();
    await window.studyfaAPI.saveConfig(config);
    if (config.settings.zenMode) playVoiceLine('zen_on');
  });
  $('btnSettings').addEventListener('click', () => setMode('settings'));
  $('btnCollapse').addEventListener('click', collapse);
  $('connChip').addEventListener('click', () => { if (liveState.pageType === 'login' || liveState.pageType === 'server_error') window.studyfaAPI.showStudyfa(); else setMode('settings'); });

  document.querySelectorAll('.seg').forEach((b) => {
    b.addEventListener('click', () => {
      activeTab = b.dataset.tab;
      renderHub();
      if (activeTab === 'league') {
        window.studyfaAPI.syncSocial(['leaderboard', 'friends']);
        loadDailyBoard(true);
        playVoiceLine(social.league?.myRank === 1 ? 'rank_1' : 'league_tab');
        if (social.league?.myRank === 1) fireConfetti(16);
      } else if (activeTab === 'park') {
        refreshParkLiveSources(true);
        if (activeParkId === 'public') playVoiceLine(social.park?.inPark ? 'park_public' : 'park_empty');
        else playVoiceLine('park_abadi');
        // Prompt rebuild whenever avatar is unset OR saved with legacy v1 design!
        const reqAvVer = Number(window.PixelPark?.AVATAR_VERSION || 2);
        const needsRebuild = !config.settings.parkAvatarDone || Number(config.settings.parkAvatarVersion || 0) < reqAvVer;
        if (needsRebuild && $('parkEditor')) {
          openParkEditor(config.settings.parkAvatarDone ? 'upgrade' : true);
        }
        renderParkTab();
      } else if (activeTab === 'calendar') {
        window.studyfaAPI.getStudyHistory?.().then((h) => {
          if (h && typeof h === 'object') { studyHistory = h; if (activeTab === 'calendar') renderCalendarTab(); }
        }).catch(() => {});
        renderCalendarTab();
      } else if (activeTab === 'group') {
        const freshGroup = social.group?.updatedAt && (Date.now() - social.group.updatedAt < 120000);
        if (freshGroup) {
          playGroupVoice(social.group);
          window.studyfaAPI.syncGroup().then((g) => { if (g && typeof g === 'object' && g.name) { social.group = g; social.groupSyncedAt = Number(g.updatedAt || social.groupSyncedAt || 0); } renderGroupTab(); }).catch(() => {});
        } else {
          window.studyfaAPI.syncGroup().then((g) => {
            if (g && typeof g === 'object' && g.name) { social.group = g; social.groupSyncedAt = Number(g.updatedAt || social.groupSyncedAt || 0); }
            renderGroupTab();
            if (activeTab === 'group') playGroupVoice(social.group);
          }).catch(() => {
            if (activeTab === 'group') playGroupVoice(social.group);
          });
        }
      }
    });
  });

  $('hubStartBtn').addEventListener('click', () => openAsk('start'));
  $('hubShowStudyfaBtn').addEventListener('click', () => window.studyfaAPI.showStudyfa());
  $('hubPauseBtn').addEventListener('click', () => perform(liveState.timerRunning ? 'pause_timer' : 'resume_timer'));
  $('hubSwitchBtn').addEventListener('click', () => openAsk('switch'));
  $('hubFinishBtn').addEventListener('click', () => perform('finish_session'));
  $('hubLeagueStrip').addEventListener('click', () => { activeTab = 'league'; renderHub(); window.studyfaAPI.syncSocial(['leaderboard', 'friends']); loadDailyBoard(true); });

  $('cmdForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('cmdInput').value.trim(); if (!v) return; $('cmdInput').value = ''; routeText(v, false); });
  $('cmdMicBtn').addEventListener('click', () => startListening('command'));

  // -------------------------------------------------------------------------
  // Pixel-Art Study Park (Mr. Abadi's Park + Public/Studyfa Park + Builder)
  // -------------------------------------------------------------------------
  function getMyAvatar(overrideAllowPetId = null) {
    if (!window.PixelPark) return { skin: 0, hairStyle: 0, hairColor: 0, outfit: 0, accessory: 0, pet: 0 };
    const name = (config.community?.isAbadiStudent && config.community?.displayName) || social.userName || 'شما';
    const allowPet = overrideAllowPetId != null ? (Number(overrideAllowPetId) || 0) : getMyAllowedPetId();
    return config.settings.parkAvatarCode
      ? window.PixelPark.parseAvatar(config.settings.parkAvatarCode, name, allowPet, getMyAvatarUnlocks())
      : window.PixelPark.defaultAvatarFor(name);
  }

  const LIVE_SOURCE_FRESH_MS = 6 * 60 * 1000;
  let parkSocialRefreshBusy = false;
  let lastParkFriendsRefreshAt = 0;

  function parseRowTimestampMs(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    const s = String(raw || '').trim();
    if (!s) return 0;
    const isoLike = /^\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}/.test(s) ? `${s.replace(' ', 'T')}:00+03:30` : s;
    const ms = Date.parse(isoLike);
    return Number.isNaN(ms) ? 0 : ms;
  }

  function parsePersianMinsLocal(raw) {
    const s = toEn(String(raw || ''));
    let total = 0;
    const h = s.match(/(\d+)\s*ساعت/);
    const m = s.match(/(\d+)\s*دقیقه/);
    if (h) total += parseInt(h[1], 10) * 60;
    if (m) total += parseInt(m[1], 10);
    return total;
  }

  function formatAgoFa(raw) {
    const ts = parseRowTimestampMs(raw);
    if (!ts) return '';
    const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (diffSec < 45) return 'لحظاتی پیش';
    const agoMin = Math.round(diffSec / 60);
    if (agoMin < 60) return `${toFa(agoMin)} دقیقه پیش`;
    return `${toFa(Math.round(agoMin / 60))} ساعت پیش`;
  }

  function getParkAliasesMap() {
    const m = config.settings?.parkFriendAliases;
    return (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
  }

  function getParkAliasFor(displayName) {
    const map = getParkAliasesMap();
    const k1 = normalizeFa(displayName || '');
    const k2 = tightFa(displayName || '');
    return String(map[k1] || map[k2] || '').trim();
  }

  function buildLiveStudyfaIndex() {
    const index = new Map();
    const putCand = (rawName, cand) => {
      const displayHandle = String(rawName || '').trim();
      const key = tightFa(displayHandle);
      if (!key) return;
      const prev = index.get(key);
      if (!prev) {
        index.set(key, {
          key,
          handle: displayHandle,
          isLive: Boolean(cand.isLive),
          isPaused: Boolean(cand.isPaused && !cand.isLive),
          elapsed: String(cand.elapsed || ''),
          elapsedAt: cand.elapsed ? cand.syncedAt : 0,
          lesson: String(cand.lesson || ''),
          lessonAt: cand.lesson ? cand.syncedAt : 0,
          todayMinutes: Math.max(0, Number(cand.todayMinutes) || 0),
          statusAt: cand.syncedAt || 0,
          sourceLabel: cand.sourceLabel || 'استادیفا',
          cheers: Array.isArray(cand.cheers) ? cand.cheers : [],
          cheersAt: Array.isArray(cand.cheers) && cand.cheers.length > 0 ? (cand.syncedAt || 0) : 0,
          cheerName: Array.isArray(cand.cheers) && cand.cheers.length > 0 ? displayHandle : '',
          parkSeat: typeof cand.parkSeat === 'number' && cand.parkSeat >= 0 ? cand.parkSeat : -1,
          sources: new Set([cand.sourceLabel]),
        });
        return;
      }
      prev.sources.add(cand.sourceLabel);
      if (cand.syncedAt > prev.statusAt || (cand.syncedAt === prev.statusAt && (cand.isLive || cand.isPaused) && !prev.isLive && !prev.isPaused)) {
        prev.isLive = Boolean(cand.isLive);
        prev.isPaused = Boolean(cand.isPaused && !cand.isLive);
        prev.statusAt = cand.syncedAt;
        prev.sourceLabel = cand.sourceLabel;
        if (cand.elapsed) { prev.elapsed = String(cand.elapsed); prev.elapsedAt = cand.syncedAt; }
        else if (!cand.isLive && !cand.isPaused) { prev.elapsed = ''; prev.elapsedAt = 0; }
        if (cand.lesson) { prev.lesson = String(cand.lesson); prev.lessonAt = cand.syncedAt; }
      } else {
        if (!prev.elapsed && cand.elapsed && (prev.isLive || prev.isPaused) && Math.abs(prev.statusAt - cand.syncedAt) <= LIVE_SOURCE_FRESH_MS) {
          prev.elapsed = String(cand.elapsed); prev.elapsedAt = cand.syncedAt;
        }
        if (!prev.lesson && cand.lesson && (prev.isLive || prev.isPaused) && cand.syncedAt >= prev.lessonAt) {
          prev.lesson = String(cand.lesson); prev.lessonAt = cand.syncedAt;
        }
      }
      prev.todayMinutes = Math.max(prev.todayMinutes || 0, Number(cand.todayMinutes) || 0);
      if (Array.isArray(cand.cheers) && cand.cheers.length > 0 && (!prev.cheers.length || cand.syncedAt >= prev.cheersAt)) {
        prev.cheers = cand.cheers;
        prev.cheersAt = cand.syncedAt;
        prev.cheerName = displayHandle;
      }
      if (prev.parkSeat < 0 && typeof cand.parkSeat === 'number' && cand.parkSeat >= 0) prev.parkSeat = cand.parkSeat;
    };

    const friendsAt = Number(social.friendsSyncedAt || social.lastSocialSyncAt || 0);
    for (const f of (social.friends || [])) {
      if (!f?.name) continue;
      const isPaused = Boolean(f.isPaused || (!f.isLive && /مکث|متوقف/.test(String(f.status || ''))));
      const tMins = Number(f.todayMinutes) || parsePersianMinsLocal(f.todayText);
      putCand(f.name, {
        isLive: Boolean(f.isLive && !isPaused),
        isPaused,
        elapsed: f.elapsed || '',
        lesson: f.lesson || '',
        todayMinutes: tMins,
        cheers: f.cheers || [],
        syncedAt: friendsAt,
        sourceLabel: 'دوستان',
      });
    }

    const groupAt = Number(social.groupSyncedAt || social.group?.updatedAt || social.lastSocialSyncAt || 0);
    for (const m of (social.group?.liveMembers || [])) {
      if (!m?.name) continue;
      putCand(m.name, {
        isLive: m.isLive !== false,
        isPaused: Boolean(m.isPaused),
        elapsed: m.elapsed || '',
        lesson: m.lesson || '',
        todayMinutes: 0,
        cheers: m.cheers || [],
        syncedAt: groupAt,
        sourceLabel: 'گروه',
      });
    }
    for (const o of (social.group?.offlineMembers || [])) {
      if (!o?.name) continue;
      const isPaused = Boolean(o.isPaused || /مکث|متوقف/.test(String(o.status || o.todayText || '')));
      const tMins = Number(o.todayMinutes) || parsePersianMinsLocal(o.todayText);
      putCand(o.name, {
        isLive: false,
        isPaused,
        elapsed: o.elapsed || '',
        lesson: o.lesson || '',
        todayMinutes: tMins,
        cheers: [],
        syncedAt: groupAt,
        sourceLabel: 'گروه',
      });
    }

    const parkAt = Number(social.parkSyncedAt || social.park?.updatedAt || social.lastSocialSyncAt || 0);
    if (social.park?.inPark) {
      for (const m of (social.park?.members || [])) {
        if (!m?.name) continue;
        putCand(m.name, {
          isLive: Boolean(m.isLive && !m.isPaused),
          isPaused: Boolean(m.isPaused && !m.isLive),
          elapsed: m.elapsed || '',
          lesson: m.lesson || '',
          todayMinutes: Number(m.todayMinutes) || 0,
          cheers: m.cheers || [],
          parkSeat: typeof m.parkSeat === 'number' ? m.parkSeat : -1,
          syncedAt: parkAt,
          sourceLabel: 'پارک',
        });
      }
    }
    return index;
  }

  function matchLiveStudyfaEntry(displayName, liveIndex, explicitHandle = '') {
    if (!liveIndex || !liveIndex.size) return null;
    const alias = explicitHandle || getParkAliasFor(displayName);
    if (alias) {
      const hit = liveIndex.get(tightFa(alias));
      if (hit) return { entry: hit, byAlias: true };
    }
    const autoHit = liveIndex.get(tightFa(displayName));
    return autoHit ? { entry: autoHit, byAlias: false } : null;
  }

  function getLiveStudyfaCandidates() {
    const idx = buildLiveStudyfaIndex();
    return Array.from(idx.values()).sort((a, b) => (Number(b.isLive) - Number(a.isLive)) || (Number(b.isPaused) - Number(a.isPaused)) || a.handle.localeCompare(b.handle));
  }

  async function refreshParkLiveSources(onOpen = false) {
    loadDailyBoard(true);
    if (parkSocialRefreshBusy) return;
    const now = Date.now();
    const friendsAge = now - Number(social.friendsSyncedAt || 0);
    const groupAge = now - Number(social.groupSyncedAt || 0);
    const parkAge = now - Number(social.parkSyncedAt || 0);
    const shouldRefreshAll = onOpen || now - lastParkFriendsRefreshAt >= 45000;
    parkSocialRefreshBusy = true;
    try {
      if (activeParkId === 'public' || parkAge > 45000) {
        const p = await window.studyfaAPI.syncPark();
        if (p && typeof p === 'object' && typeof p.inPark === 'boolean') {
          social.park = p;
          social.parkSyncedAt = Number(p.updatedAt || social.parkSyncedAt || 0);
        }
      }
      if (shouldRefreshAll) {
        lastParkFriendsRefreshAt = Date.now();
        if (friendsAge > 35000) await window.studyfaAPI.syncSocial(['friends']);
        if (groupAge > 35000) {
          const g = await window.studyfaAPI.syncGroup();
          if (g && typeof g === 'object' && g.name) {
            social.group = g;
            social.groupSyncedAt = Number(g.updatedAt || social.groupSyncedAt || 0);
          }
        }
      }
    } catch { /* ignore */ }
    finally {
      parkSocialRefreshBusy = false;
      if (mode === 'hub' && activeTab === 'park') {
        renderParkTab();
        if (parkSelectedUser && !parkSelectedUser.isNpc) {
          const next = buildParkUsers(activeParkId).find((x) => tightFa(x.name) === tightFa(parkSelectedUser.name));
          if (next) {
            if (typeof parkSelectedUser.assignedSeat === 'number') next.assignedSeat = parkSelectedUser.assignedSeat;
            renderParkInspector(next);
          }
        }
      }
    }
  }

  function buildParkUsers(parkId) {
    const PP = window.PixelPark;
    if (!PP) return [];
    const nowMs = Date.now();
    const liveIndex = buildLiveStudyfaIndex();
    const myDisplay = (config.community?.isAbadiStudent && config.community?.displayName) || social.userName || 'شما';
    const myNorm = normalizeFa(myDisplay);
    const myTight = tightFa(myDisplay);
    const myStudyfaTight = tightFa(social.userName || '');
    const rivalKey = tightFa(config.settings.rivalName || '');
    const localConnected = Boolean(liveState.connected && liveState.pageType !== 'login');
    const localRunning = Boolean(liveState.timerRunning && !liveState.timerPaused);
    const localPaused = Boolean(liveState.timerPaused && !liveState.timerRunning);
    // NEVER let stale group/park/friends caches mark you ONLINE when your own local Studyfa timer is explicitly paused/stopped!
    const myLiveEntry = (!localRunning && !localPaused && !localConnected)
      ? ((myStudyfaTight && liveIndex.get(myStudyfaTight)) || liveIndex.get(myTight) || null)
      : null;
    const remoteSelf = (myLiveEntry && myLiveEntry.isLive && (nowMs - myLiveEntry.statusAt <= LIVE_SOURCE_FRESH_MS)) ? myLiveEntry : null;
    const myStudying = Boolean(localRunning || remoteSelf);
    const myPaused = Boolean(!myStudying && localPaused);
    const myLocalElapsed = (localRunning || localPaused) ? getDisplayTimerText() : '';
    const myMinutes = Math.round((stats.totalSeconds || 0) / 60);
    const isMeKargar = Boolean(window.PixelPark?.isKargarName && (window.PixelPark.isKargarName(myDisplay) || window.PixelPark.isKargarName(social.userName)));
    const isMeMatin = Boolean(window.PixelPark?.isMatinName && (window.PixelPark.isMatinName(myDisplay) || window.PixelPark.isMatinName(social.userName)));
    const lockedSeat = window.PixelPark?.KARGAR_LOCKED_SEAT ?? 3;
    const matinLockedSeat = window.PixelPark?.MATIN_LOCKED_SEAT ?? 0;
    const rawMySeat = (config.settings.parkSeatChosen || (typeof config.settings.parkSeat === 'number' && config.settings.parkSeat >= 0 && config.settings.parkSeat !== 6)) && typeof config.settings.parkSeat === 'number' && config.settings.parkSeat >= 0 ? config.settings.parkSeat : -1;
    const mySeatNum = (parkId === 'abadi' && isMeKargar)
      ? lockedSeat
      : (parkId === 'abadi' && isMeMatin)
      ? matinLockedSeat
      : rawMySeat;
    const myAllowedPet = getMyAllowedPetId();
    const myGiftPet = getFreePetGrant(config.community?.displayName, social.userName);
    const myAvatar = getMyAvatar(myAllowedPet);
    if (myGiftPet && !myAvatar.pet) myAvatar.pet = myGiftPet.petId;
    const me = {
      name: myDisplay,
      isMe: true,
      isStudying: myStudying,
      isPaused: myPaused,
      activeLesson: (myStudying || myPaused) ? ((isCleanLessonUi(liveState.activeLesson) ? liveState.activeLesson : '') || (isCleanLessonUi(remoteSelf?.lesson) ? remoteSelf.lesson : '') || 'مطالعه') : '',
      elapsed: myLocalElapsed || (remoteSelf?.elapsed ? tickElapsedText(remoteSelf.elapsed, remoteSelf.elapsedAt) : ''),
      todayMinutes: myMinutes,
      lessonsText: Object.entries(stats.byLesson || {}).filter(([k]) => isCleanLessonUi(k)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, s]) => `${k}: ${Math.round(s / 60)}د`).join(' | '),
      streakDays: stats.streak || 0,
      parkSeat: mySeatNum,
      parkSeatChosen: mySeatNum >= 0,
      updatedAt: new Date().toISOString(),
      statusSource: remoteSelf ? `استادیفا (${remoteSelf.sourceLabel})` : 'دستگاه خودت',
      statusUpdatedAt: remoteSelf ? remoteSelf.statusAt : nowMs,
      avatar: myAvatar,
      allowedPetId: myAllowedPet,
      avatarUnlocks: getMyAvatarUnlocks(),
      source: 'local',
      canCheer: false,
      rank: 0,
      isRival: false,
    };

    const byName = new Map();
    const put = (u) => {
      const k = tightFa(u.name);
      if (!k) return;
      const prev = byName.get(k);
      if (!prev) { byName.set(k, u); return; }
      const mergedStudying = Boolean(prev.isStudying || u.isStudying);
      const mergedPaused = Boolean(!mergedStudying && (prev.isPaused || u.isPaused));
      byName.set(k, {
        ...prev,
        ...u,
        isMe: prev.isMe || u.isMe,
        isStudying: mergedStudying,
        isPaused: mergedPaused,
        activeLesson: mergedStudying
          ? ((u.isStudying && u.activeLesson) || (prev.isStudying && prev.activeLesson) || u.activeLesson || prev.activeLesson || '')
          : mergedPaused
          ? ((u.isPaused && u.activeLesson) || (prev.isPaused && prev.activeLesson) || u.activeLesson || prev.activeLesson || '')
          : '',
        elapsed: (mergedStudying || mergedPaused) ? (u.elapsed || prev.elapsed || '') : '',
        todayMinutes: Math.max(prev.todayMinutes || 0, u.todayMinutes || 0),
        lessonsText: u.lessonsText || prev.lessonsText || '',
        streakDays: Math.max(prev.streakDays || 0, u.streakDays || 0),
        updatedAt: u.updatedAt || prev.updatedAt || '',
        statusSource: u.statusSource || prev.statusSource || '',
        statusUpdatedAt: u.statusUpdatedAt || prev.statusUpdatedAt || 0,
        avatar: prev.isMe ? prev.avatar : (u.customAvatar ? u.avatar : prev.avatar),
        allowedPetId: prev.isMe ? (prev.allowedPetId || 0) : Math.max(prev.allowedPetId || 0, u.allowedPetId || 0),
        canCheer: Boolean(prev.canCheer || u.canCheer),
        cheerName: u.cheerName || prev.cheerName || '',
      });
    };

    if (parkId === 'abadi') {
      // ONLY Mr. Abadi's students sit in Mr. Abadi's Park! Non-Abadi users can watch as spectators (never leak into his class!).
      if (config.community?.isAbadiStudent) {
        put(me);
      }
      for (const r of dailyBoard) {
        const isAbRow = Boolean(r.isAbadi || String(r.counselor || '').includes('ابدی'));
        if (!isAbRow) continue;
        const nm = String(r.displayName || '').trim();
        if (!nm) continue;
        const rowIsToday = r.isToday !== false;
        const rMins = rowIsToday ? (Number(r.todayMinutes) || 0) : 0;
        const rLessons = rowIsToday ? (r.lessonsText || '') : '';
        const rStudying = Boolean(rowIsToday && r.isStudying);
        const sheetTs = parseRowTimestampMs(r.updatedAt);
        const sheetFresh = Boolean(rowIsToday && sheetTs > 0 && (nowMs - sheetTs <= 8 * 60 * 1000));
        if (config.community?.isAbadiStudent && myTight && tightFa(nm) === myTight) {
          put({ ...me, todayMinutes: Math.max(me.todayMinutes, rMins), lessonsText: me.lessonsText || rLessons });
          continue;
        }
        const sfMatch = matchLiveStudyfaEntry(nm, liveIndex);
        const sf = sfMatch?.entry || null;
        const sfFresh = Boolean(sf && sf.statusAt > 0 && (nowMs - sf.statusAt <= LIVE_SOURCE_FRESH_MS));
        // Real fresh Studyfa state (/friends, /groups, /park) beats stale Sheet (>8m) or older Sheet snapshots!
        const useSfStatus = Boolean(sfFresh && (!sheetFresh || sf.statusAt >= sheetTs - 45000));
        const finalStudying = useSfStatus ? Boolean(sf.isLive) : rStudying;
        const finalPaused = useSfStatus ? Boolean(!sf.isLive && sf.isPaused) : false;
        const sfLesson = isCleanLessonUi(sf?.lesson) ? sf.lesson : '';
        const rLesson = isCleanLessonUi(r.activeLesson) ? String(r.activeLesson) : '';
        const finalLesson = finalStudying || finalPaused
          ? (useSfStatus ? (sfLesson || (rStudying ? rLesson : '')) : (rLesson || sfLesson || ''))
          : '';
        const finalElapsed = (finalStudying || finalPaused) && sf?.elapsed && (useSfStatus || Math.abs(nowMs - sf.elapsedAt) <= LIVE_SOURCE_FRESH_MS)
          ? (finalStudying ? tickElapsedText(sf.elapsed, sf.elapsedAt) : String(sf.elapsed))
          : '';
        const finalMins = Math.max(rMins, sf?.todayMinutes || 0);
        const hasCustom = Boolean(r.avatar && /^s\d+-h\d+-c\d+-o\d+(-u\d+-e\d+)?-a\d+(-p\d+)?$/.test(r.avatar));
        const verifiedWinnerTight = getVerifiedPetWinnerTight();
        const petCodeMatch = String(r.avatar || '').match(/-p([1-4])$/);
        const rowGift = getFreePetGrant(nm, sf?.handle, getParkAliasFor(nm));
        const rowAllowedPet = rowGift
          ? rowGift.petId
          : ((verifiedWinnerTight && tightFa(nm) === verifiedWinnerTight && petCodeMatch) ? Number(petCodeMatch[1]) : 0);
        const isWolfChamp = getWolfEventPhase() === 'ended' && wolfEventBoard.length > 0 && (Number(wolfEventBoard[0].minutes) || 0) > 0 && tightFa(wolfEventBoard[0].displayName) === tightFa(nm);
        const rowUnlocks = isWolfChamp ? { hairs: [WOLF_EVENT.hairId] } : null;
        const rowAvatar = hasCustom ? PP.parseAvatar(r.avatar, nm, rowAllowedPet, rowUnlocks) : PP.defaultAvatarFor(nm);
        if (rowGift) rowAvatar.pet = rowGift.petId;
        const rSeat = typeof r.parkSeat === 'number' && r.parkSeat >= 0 ? r.parkSeat : -1;
        put({
          avatarUnlocks: rowUnlocks,
          name: nm, isMe: false, isStudying: finalStudying, isPaused: finalPaused,
          activeLesson: finalLesson,
          elapsed: finalElapsed,
          todayMinutes: finalMins, lessonsText: rLessons,
          streakDays: Number(r.streakDays) || 0,
          updatedAt: r.updatedAt || '',
          statusSource: useSfStatus ? `استادیفا (${sf.sourceLabel})` : 'شیت کلاس',
          statusUpdatedAt: useSfStatus ? sf.statusAt : sheetTs,
          aliasHandle: getParkAliasFor(nm),
          matchedHandle: sf?.handle || '',
          isAliasMatched: Boolean(sfMatch?.byAlias),
          parkSeat: rSeat,
          parkSeatChosen: rSeat >= 0,
          avatar: rowAvatar,
          allowedPetId: rowAllowedPet,
          customAvatar: hasCustom, source: useSfStatus ? 'studyfa_live' : 'sheet',
          canCheer: Boolean(finalStudying && !isSelfStudyfaName(nm) && sf && !isSelfStudyfaName(sf.cheerName || sf.handle || '') && Array.isArray(sf.cheers) && sf.cheers.length > 0),
          cheerName: sf?.cheerName || '',
          isRival: Boolean(config.community?.isAbadiStudent && rivalKey && tightFa(nm) === rivalKey),
        });
      }
    } else {
      // STRICTLY members inside YOUR real Studyfa Focus Park (/park)! Cross-ref with /friends & /groups by handle for fresher clock/lesson/cheers!
      if (!social.park?.inPark) return [];
      const pSyncAt = Number(social.parkSyncedAt || social.park?.updatedAt || social.lastSocialSyncAt || 0);
      for (const m of (social.park.members || [])) {
        if (!m?.name) continue;
        const isSelfMember = Boolean(m.isSelf || (myTight && tightFa(m.name) === myTight) || (myStudyfaTight && tightFa(m.name) === myStudyfaTight));
        const sf = liveIndex.get(tightFa(m.name)) || null;
        const sfFresh = Boolean(sf && sf.statusAt > 0 && (nowMs - sf.statusAt <= LIVE_SOURCE_FRESH_MS));
        const useSf = Boolean(!isSelfMember && sfFresh && sf.statusAt >= pSyncAt - 15000);
        const isLive = isSelfMember && localConnected
          ? localRunning
          : (useSf ? Boolean(sf.isLive) : Boolean(m.isLive && !m.isPaused));
        const isPaused = isSelfMember && localConnected
          ? localPaused
          : (useSf ? Boolean(!sf.isLive && sf.isPaused) : Boolean(m.isPaused && !m.isLive));
        const elapsedBase = isSelfMember && localConnected
          ? ((localRunning || localPaused) ? getDisplayTimerText() : '')
          : (useSf && sf.elapsed ? sf.elapsed : (m.elapsed || sf?.elapsed || ''));
        const elapsedAt = isSelfMember && localConnected
          ? 0
          : (useSf && sf.elapsed ? sf.elapsedAt : (m.elapsed ? pSyncAt : (sf?.elapsedAt || 0)));
        const cheersArr = Array.isArray(m.cheers) && m.cheers.length > 0 ? m.cheers : (sf?.cheers || []);
        const pubGift = !isSelfMember ? getFreePetGrant(m.name) : null;
        const pubAvatar = isSelfMember ? myAvatar : PP.defaultAvatarFor(m.name);
        if (pubGift) pubAvatar.pet = pubGift.petId;
        put({
          name: m.name,
          isMe: isSelfMember,
          isStudying: isLive,
          isPaused,
          activeLesson: isSelfMember && (localRunning || localPaused)
            ? ((isCleanLessonUi(liveState.activeLesson) ? liveState.activeLesson : '') || (isCleanLessonUi(m.lesson) ? String(m.lesson) : ''))
            : ((isLive || isPaused) ? String((useSf && sf.lesson) || m.lesson || sf?.lesson || '') : ''),
          elapsed: (isLive || isPaused) && elapsedBase
            ? (elapsedAt > 0 && isLive ? tickElapsedText(elapsedBase, elapsedAt) : String(elapsedBase))
            : '',
          todayMinutes: isSelfMember ? Math.max(myMinutes, Number(m.todayMinutes || 0)) : Math.max(Number(m.todayMinutes || 0), sf?.todayMinutes || 0),
          streakDays: 0,
          parkSeat: typeof m.parkSeat === 'number' && m.parkSeat >= 0 ? m.parkSeat : -1,
          parkSeatChosen: typeof m.parkSeat === 'number' && m.parkSeat >= 0,
          updatedAt: useSf ? sf.statusAt : pSyncAt,
          statusSource: isSelfMember && localConnected ? 'دستگاه خودت' : (useSf ? `استادیفا (${sf.sourceLabel})` : 'استادیفا (پارک)'),
          statusUpdatedAt: isSelfMember && localConnected ? nowMs : (useSf ? sf.statusAt : pSyncAt),
          avatar: pubAvatar,
          allowedPetId: isSelfMember ? myAllowedPet : (pubGift ? pubGift.petId : 0),
          source: 'studyfa_park',
          canCheer: Boolean(!isSelfMember && isLive && cheersArr.length > 0),
          cheerName: sf?.cheerName || m.name,
          isRival: false,
        });
      }
    }

    const list = Array.from(byName.values());
    list.sort((a, b) => (b.todayMinutes || 0) - (a.todayMinutes || 0));
    list.forEach((u, idx) => { u.rank = (u.todayMinutes || 0) > 0 ? idx + 1 : 0; });
    return list;
  }

  function renderParkInspector(u) {
    const box = $('parkInspector');
    if (!box) return;
    parkSelectedUser = u || null;
    if (!u) { box.hidden = true; return; }
    box.hidden = false;
    if (window.PixelPark) window.PixelPark.renderAvatarPreview($('parkInspAvatar'), u.avatar || getMyAvatar(), Number(u.allowedPetId) || 0, { unlocks: u.avatarUnlocks || null });
    $('parkInspName').textContent = u.isMe ? `${u.name} (شما)` : u.name;
    $('parkInspStatus').textContent = u.isStudying
      ? `آنلاین • ${[u.activeLesson || 'در حال مطالعه', u.elapsed].filter(Boolean).join(' • ')}`
      : u.isPaused
      ? `مکث • ${[u.activeLesson, u.elapsed].filter(Boolean).join(' • ')}`
      : 'آفلاین • در حال مطالعه نیست';
    const meta = [];
    if (typeof u.assignedSeat === 'number' && u.assignedSeat >= 0) meta.push(`میز ${toFa(u.assignedSeat + 1)}`);
    if (u.todayMinutes > 0) meta.push(`امروز: ${fmtWords(u.todayMinutes * 60)}`);
    if (u.lessonsText) meta.push(formatLessonsTextFa(u.lessonsText));
    if (u.streakDays > 0) meta.push(`استریک ${toFa(u.streakDays)} روز`);
    if (u.statusSource && !u.isNpc) meta.push(`منبع: ${u.statusSource}`);
    if ((u.statusUpdatedAt || u.updatedAt) && !u.isMe && !u.isNpc) {
      const ago = formatAgoFa(u.statusUpdatedAt || u.updatedAt);
      if (ago) meta.push(`آپدیت: ${ago}`);
    }
    $('parkInspMeta').textContent = meta.join(' | ') || 'بدون داده اضافه امروز';
    const rBtn = $('parkInspRivalBtn');
    const cBtn = $('parkInspCheerBtn');
    const actBtn = $('parkInspActionBtn');
    const watBtn = $('parkInspWaterBtn');
    const qzBtn = $('parkInspQuizBtn');
    const isNpcLike = Boolean(u.isNpc || u.isMatinHero);
    const npcId = u.npcId || (u.isMatinHero ? 'matin' : '');
    if (rBtn) {
      rBtn.hidden = Boolean(u.isMe || isNpcLike || activeParkId !== 'abadi');
      rBtn.textContent = u.isRival ? 'لغو دوئل' : 'دوئل';
    }
    if (cBtn) {
      cBtn.hidden = Boolean(u.isMe || isNpcLike || !u.canCheer || isSelfStudyfaName(u.name) || isSelfStudyfaName(u.cheerName || ''));
    }
    if (actBtn) {
      actBtn.hidden = !npcId;
      actBtn.textContent = npcId === 'hosseinkhani' ? 'شلاق! ⚡' : npcId === 'farhangian' ? 'نوازش 💚' : npcId === 'mobin' ? 'انگیزه! 🔥' : 'حرکت دیگه';
    }
    if (watBtn) {
      const drops = getWaterDropsInfo().total;
      watBtn.hidden = npcId !== 'mobin';
      watBtn.textContent = drops > 0 ? `آبیاری (${toFa(drops)}) 💧` : 'آبیاری 💧';
    }
    if (qzBtn) {
      qzBtn.hidden = !npcId;
      qzBtn.textContent = npcId === 'abadi' || npcId === 'matin' ? 'کوییز پودمان ۳' : npcId === 'farhangian' || npcId === 'hosseinkhani' ? 'کوییز دینی ۳' : 'کوییز ⚡';
    }
    const aliasRow = $('parkInspAliasRow');
    const aliasSel = $('parkInspAliasSelect');
    if (aliasRow && aliasSel) {
      const canLink = Boolean(activeParkId === 'abadi' && !u.isMe && !u.isNpc);
      aliasRow.hidden = !canLink;
      if (canLink) {
        const curAlias = getParkAliasFor(u.name);
        const cands = getLiveStudyfaCandidates();
        aliasSel.innerHTML = '';
        const autoOpt = document.createElement('option');
        autoOpt.value = '';
        autoOpt.textContent = cands.length ? 'اتصال خودکار (بدون لینک دستی)' : 'هنوز دوستی/گروهی لود نشده';
        aliasSel.appendChild(autoOpt);
        const myStudyfaTight = tightFa(social.userName || '');
        for (const c of cands) {
          if (myStudyfaTight && tightFa(c.handle) === myStudyfaTight) continue;
          const opt = document.createElement('option');
          opt.value = c.handle;
          const dot = c.isLive ? '●' : (c.isPaused ? '⏸' : '○');
          const srcs = Array.from(c.sources).join('/');
          opt.textContent = `${dot} ${c.handle} (${srcs})`;
          aliasSel.appendChild(opt);
        }
        if (curAlias && !Array.from(aliasSel.options).some((o) => tightFa(o.value) === tightFa(curAlias))) {
          const oldOpt = document.createElement('option');
          oldOpt.value = curAlias;
          oldOpt.textContent = `${curAlias} (ذخیره‌شده)`;
          aliasSel.appendChild(oldOpt);
        }
        aliasSel.value = curAlias ? (Array.from(aliasSel.options).find((o) => tightFa(o.value) === tightFa(curAlias))?.value || curAlias) : '';
      }
    }
  }

  function renderParkEditorOptions() {
    const PP = window.PixelPark;
    const host = $('parkEditorOpts');
    if (!PP || !host || !parkDraftAvatar) return;
    host.innerHTML = '';

    const myAllowedPet = getMyAllowedPetId();
    const myUnlocks = getMyAvatarUnlocks();
    const addSwatchRow = (label, key, colors, labels) => {
      const row = document.createElement('div');
      row.className = 'pk-row';
      row.innerHTML = `<span class="pk-lbl"></span><div class="pk-chips"></div>`;
      row.querySelector('.pk-lbl').textContent = label;
      const chips = row.querySelector('.pk-chips');
      colors.forEach((col, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `pk-swatch${parkDraftAvatar[key] === idx ? ' active' : ''}`;
        b.style.background = col;
        b.title = labels[idx] || '';
        b.addEventListener('click', () => {
          parkDraftAvatar[key] = idx;
          drawParkEditorPreview();
          renderParkEditorOptions();
        });
        chips.appendChild(b);
      });
      host.appendChild(row);
    };

    const addPillRow = (label, key, labels, lockedList = []) => {
      const row = document.createElement('div');
      row.className = 'pk-row';
      row.innerHTML = `<span class="pk-lbl"></span><div class="pk-chips"></div>`;
      row.querySelector('.pk-lbl').textContent = label;
      const chips = row.querySelector('.pk-chips');
      const unlockSet = key === 'hairStyle' ? myUnlocks.hairs
        : (key === 'outfitStyle' ? myUnlocks.outfits : (key === 'accessory' ? myUnlocks.accessories : []));
      labels.forEach((lbl, idx) => {
        const isLocked = Array.isArray(lockedList) && lockedList.includes(idx) && !unlockSet.includes(idx);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `pk-pill${isLocked ? ' locked' : (parkDraftAvatar[key] === idx ? ' active' : '')}`;
        b.textContent = isLocked ? `🔒 ${lbl}` : lbl;
        b.disabled = isLocked;
        b.title = isLocked
          ? (key === 'hairStyle' && idx === WOLF_EVENT.hairId
            ? 'جایزه انحصاری جام ۲۴ ساعته «ولف کات کارگر» (فقط تایمر داخل برنامه!)'
            : 'آیتم ویژه قفل‌شده — در ایونت‌ها و جوایز آینده باز می‌شود!')
          : '';
        if (!isLocked) {
          b.addEventListener('click', () => {
            parkDraftAvatar[key] = idx;
            drawParkEditorPreview();
            renderParkEditorOptions();
          });
        }
        chips.appendChild(b);
      });
      if (key === 'hairStyle' && !myUnlocks.hairs.includes(WOLF_EVENT.hairId)) {
        const wc = document.createElement('button');
        wc.type = 'button';
        wc.className = 'ed-wolf-card';
        wc.innerHTML = `<canvas id="edWolfCv" width="48" height="44"></canvas><div><strong>🐺 جایزه ۲۴ ساعته: ولف کات کارگر</strong><span>از ۱۲ امشب تا ۱۲ شب فردا • فقط تایمر داخل برنامه — مشاهده ایونت ←</span></div>`;
        wc.addEventListener('click', () => { $('parkEditor').hidden = true; openWolfEventArena(); });
        chips.appendChild(wc);
      }
      host.appendChild(row);
    };

    addSwatchRow('پوست', 'skin', PP.SKINS, PP.SKIN_LABELS);
    addPillRow('مدل مو', 'hairStyle', PP.HAIR_STYLES, PP.LOCKED_HAIR_STYLES || []);
    addSwatchRow('رنگ مو', 'hairColor', PP.HAIR_COLORS, PP.HAIR_COLOR_LABELS);
    addPillRow('مدل لباس', 'outfitStyle', PP.OUTFIT_STYLES, PP.LOCKED_OUTFIT_STYLES || []);
    addSwatchRow('رنگ لباس', 'outfit', PP.OUTFITS, PP.OUTFIT_LABELS);
    addPillRow('صورت', 'eyes', PP.EYE_STYLES);
    addPillRow('اکسسوری', 'accessory', PP.ACCESSORIES, PP.LOCKED_ACCESSORIES || []);
    // Pets row (locked globally; ONLY verified 7-day contest winner unlocks their 1 chosen pet!)
    const petRow = document.createElement('div');
    petRow.className = 'pk-row';
    petRow.innerHTML = `<span class="pk-lbl">حیوان میز</span><div class="pk-chips"></div>`;
    const petChips = petRow.querySelector('.pk-chips');
    PP.PETS.forEach((lbl, idx) => {
      const locked = Boolean(PP.PETS_LOCKED && idx > 0 && idx !== myAllowedPet && !(myUnlocks.pets || []).includes(idx));
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `pk-pill${locked ? ' locked' : (parkDraftAvatar.pet === idx ? ' active' : '')}`;
      b.textContent = locked ? `🔒 ${lbl}` : lbl;
      b.disabled = locked;
      b.title = locked
        ? (myAllowedPet > 0 ? 'فقط پتی که در مسابقه برنده شدی باز است' : 'نفر اول مسابقه ۷ روزه آقای ابدی یکی از این ۴ پت را جایزه می‌گیرد!')
        : '';
      if (!locked) {
        b.addEventListener('click', () => {
          parkDraftAvatar.pet = idx;
          drawParkEditorPreview();
          renderParkEditorOptions();
        });
      }
      petChips.appendChild(b);
    });
    if (PP.PETS_LOCKED) {
      const myGift = getFreePetGrant(config.community?.displayName, social.userName);
      const note = document.createElement('span');
      note.className = 'card-sub';
      note.style.fontSize = '9.4px';
      note.textContent = myGift
        ? `🎁 پت هدیه اختصاصی تو (${PET_PRIZE_META[myAllowedPet]?.name || ''}) باز است!`
        : (myAllowedPet > 0
          ? `🏆 پت جایزه قهرمانیت (${PET_PRIZE_META[myAllowedPet]?.name || ''}) باز است!`
          : 'پت‌ها قفل‌اند — نفر اول مسابقه ۷ روزه آقای ابدی یکی را جایزه می‌گیرد!');
      petChips.appendChild(note);
      // Show live animated showcase of the 4 AAA Mr. Abadi prize pets right inside Avatar Builder!
      const sc = document.createElement('div');
      sc.id = 'edPetShowcase';
      sc.className = 'ed-pet-showcase';
      const themes = PP.PET_THEMES || {};
      for (let pid = 1; pid <= 5; pid++) {
        const th = themes[pid] || { ring: '#fbbf24', soft: 'rgba(251,191,36,0.16)' };
        const mini = document.createElement('div');
        mini.className = `ed-pet-mini${pid === 5 ? ' is-legendary' : ''}`;
        mini.style.setProperty('--pet-ring', th.ring);
        mini.style.setProperty('--pet-soft', th.soft);
        mini.innerHTML = `<canvas width="56" height="56" data-pet-id="${pid}"></canvas><span></span>`;
        mini.querySelector('span').textContent = pid === 5 ? '👑 ج.خ (۱/۱)' : (PET_PRIZE_META[pid]?.name || '');
        sc.appendChild(mini);
        PP.renderPetPreview?.(mini.querySelector('canvas'), pid, contestAnimFrame);
      }
      petChips.appendChild(sc);
      startContestAnimations();
    }
    host.appendChild(petRow);
  }

  let parkEdPreviewMode = 'stand';

  function drawParkEditorPreview() {
    if (!parkDraftAvatar || !window.PixelPark) return;
    window.PixelPark.renderAvatarPreview($('parkAvatarPreview'), parkDraftAvatar, getMyAllowedPetId(), { mode: parkEdPreviewMode, unlocks: getMyAvatarUnlocks() });
  }

  function openParkEditor(isFirstTime = false) {
    const ed = $('parkEditor');
    if (!ed || !window.PixelPark) return;
    ed.hidden = false;
    if ($('parkEditorTitle')) {
      $('parkEditorTitle').textContent = isFirstTime === 'upgrade'
        ? '✨ کاراکترهای AAA جدید! دوباره کاراکتر خودت رو بساز'
        : isFirstTime
        ? 'خوش اومدی! اول کاراکتر پیکسلی AAA خودت رو بساز'
        : 'ساخت کاراکتر پیکسلی تو';
    }
    const myAllowedPet = getMyAllowedPetId();
    parkDraftAvatar = { ...getMyAvatar(myAllowedPet) };
    document.querySelectorAll('#parkEdModeSwitch .park-sw').forEach((b) => b.classList.toggle('active', b.dataset.edmode === parkEdPreviewMode));
    drawParkEditorPreview();
    renderParkEditorOptions();
    clearInterval(parkPreviewTimer);
    parkPreviewTimer = setInterval(() => {
      if ($('parkEditor')?.hidden) { clearInterval(parkPreviewTimer); return; }
      drawParkEditorPreview();
    }, 200);
  }

  let parkHintTimer = null;
  function flashParkHint(msg) {
    const el = $('parkHintText');
    if (!el) return;
    el.textContent = msg;
    el.style.color = 'var(--accent)';
    clearTimeout(parkHintTimer);
    parkHintTimer = setTimeout(() => {
      el.style.color = '';
      el.textContent = activeParkId === 'public' && !social.park?.inPark
        ? 'فقط هم‌گروهی‌های پارک استادیفای خودت نمایش داده می‌شن'
        : activeParkId === 'abadi' && !config.community?.isAbadiStudent
        ? 'در حال تماشای پارک آقای ابدی (حالت تماشاگر — فقط دانش‌آموزان آقای ابدی)'
        : 'روی میز خالی بزن تا بشینی • روی هر نفر بزن تا جزئیاتش بیاد';
    }, 2600);
  }

  // -------------------------------------------------------------------------
  // Hidden Gold: Leitner Quiz Studio, Mobin's Apple Tree, Bulletin Board & Park Weather Audio
  // -------------------------------------------------------------------------
  const LEITNER_INTERVALS_MS = [0, 10 * 60 * 1000, 24 * 3600 * 1000, 3 * 24 * 3600 * 1000, 7 * 24 * 3600 * 1000, 21 * 24 * 3600 * 1000];
  let quizCatalogCache = null;
  let quizDeck = 'all';
  let quizChapter = 'all';
  let quizDueOnly = false;
  let quizQueue = [];
  let quizPos = 0;
  let quizFlipped = false;
  let quizRoundRight = 0;
  let quizRoundAnswered = 0;
  let quizRoundXp = 0;
  let quizRoundBonusDrop = false;
  let quizDone = false;
  let parkWeatherSoundActive = false;
  let parkWeatherSoundKind = '';

  function getTehranDateKey() {
    return new Date(Date.now() + 3.5 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function ensureQuizDailyFresh() {
    const tk = getTehranDateKey();
    let changed = false;
    if (quizState.dailyDate !== tk) {
      quizState.dailyDate = tk;
      quizState.dailyAnswered = 0;
      quizState.dailyBonusDrops = 0;
      changed = true;
    }
    if (quizState.wateredDateKey !== tk) {
      quizState.wateredDateKey = tk;
      quizState.wateredStudyDropsUsed = 0;
      quizState.wateredBonusDropsUsed = 0;
      changed = true;
    }
    if (changed) window.studyfaAPI.saveQuizState?.(quizState).catch(() => {});
  }

  function getWaterDropsInfo() {
    ensureQuizDailyFresh();
    const studyEarned = Math.floor((Number(stats?.totalSeconds) || 0) / 1500); // 1 drop per 25m real study
    const starterAvail = quizState.starterDropClaimed ? 0 : 1;
    const studyAvail = Math.max(0, studyEarned - (Number(quizState.wateredStudyDropsUsed) || 0));
    const bonusAvail = Math.max(0, (Number(quizState.dailyBonusDrops) || 0) - (Number(quizState.wateredBonusDropsUsed) || 0));
    const total = starterAvail + studyAvail + bonusAvail;
    const remSec = 1500 - ((Number(stats?.totalSeconds) || 0) % 1500);
    return { starterAvail, studyAvail, bonusAvail, total, nextDropMin: Math.ceil(remSec / 60) };
  }

  function getSeedInfo() {
    const g = Math.max(0, Number(quizState?.seedGrowth) || 0);
    if (window.PixelPark?.getSeedStage) return window.PixelPark.getSeedStage(g);
    return { stage: 0, growth: g, next: 2, pct: 0, label: 'بذر طلایی' };
  }

  function renderParkSeedPill() {
    const btn = $('parkSeedBadge');
    if (!btn) return;
    const d = getWaterDropsInfo();
    const s = getSeedInfo();
    btn.textContent = d.total > 0
      ? `💧 ${toFa(d.total)} قطره • ${s.label}`
      : `🌱 ${s.label} (${toFa(s.stage)}/۴)`;
    btn.title = d.total > 0
      ? `کلیک کن تا به ${s.label} آب بدی! (${toFa(s.growth)} آبیاری)`
      : `هر ۲۵ دقیقه مطالعه = ۱ قطره آب (${toFa(d.nextDropMin)} دقیقه تا قطره بعدی)`;
  }

  async function waterSeedAction() {
    ensureQuizDailyFresh();
    const drops = getWaterDropsInfo();
    if (drops.total <= 0) {
      const msg = `قطره آب نداری! ${toFa(drops.nextDropMin)} دقیقه دیگه مطالعه کن یا یه راند کوییز بزن 💧`;
      flashParkHint(msg);
      if (mode === 'bulletin') showStatus('قطره آب نداری', msg, 'warn', 2800);
      return;
    }
    const prevStage = getSeedInfo().stage;
    if (drops.starterAvail > 0) quizState.starterDropClaimed = true;
    else if (drops.studyAvail > 0) quizState.wateredStudyDropsUsed = (Number(quizState.wateredStudyDropsUsed) || 0) + 1;
    else quizState.wateredBonusDropsUsed = (Number(quizState.wateredBonusDropsUsed) || 0) + 1;
    quizState.seedGrowth = (Number(quizState.seedGrowth) || 0) + 1;
    const nextInfo = getSeedInfo();
    const leveledUp = nextInfo.stage > prevStage;
    await window.studyfaAPI.saveQuizState?.(quizState).catch(() => {});
    if (parkInstance) {
      parkInstance.setState({ seedGrowth: quizState.seedGrowth, waterDrops: getWaterDropsInfo().total });
      parkInstance.waterSeedPlot(quizState.seedGrowth, leveledUp);
    }
    renderParkSeedPill();
    if ($('parkInspWaterBtn') && !$('parkInspWaterBtn').hidden) {
      const left = getWaterDropsInfo().total;
      $('parkInspWaterBtn').textContent = left > 0 ? `آبیاری (${toFa(left)}) 💧` : 'آبیاری 💧';
    }
    if (mode === 'bulletin') renderBulletinBoard();
    if (leveledUp) {
      playChime('ok');
      fireConfetti(26);
      flashParkHint(`🎉 تبریک! بذر مبین رشد کرد و شد «${nextInfo.label}»!`);
    } else {
      playChime('open');
      flashParkHint(`💧 آبیاری شد! پیشرفت ${nextInfo.label}: ${toFa(nextInfo.pct)}٪`);
    }
  }

  function buildQuizCatalog() {
    if (quizCatalogCache) return quizCatalogCache;
    const cards = [];
    const enList = Array.isArray(window.ABADI_MATIN_DIALOGUES) ? window.ABADI_MATIN_DIALOGUES : [];
    enList.forEach((d, idx) => {
      if (!d || !d.q || !d.a) return;
      cards.push({ id: `en-${idx}`, deck: 'english', deckLabel: 'پودمان ۳', ch: d.ch || 'پودمان ۳', q: d.q, a: d.a, isExam: Boolean(d.e), isFun: Boolean(d.fun) });
    });
    const diList = Array.isArray(window.PixelPark?.FARHANGIAN_DIALOGUES) ? window.PixelPark.FARHANGIAN_DIALOGUES : [];
    diList.forEach((d, idx) => {
      if (!d || !d.f || !d.k) return;
      cards.push({ id: `di-${idx}`, deck: 'dini', deckLabel: 'دینی ۳', ch: d.ch || 'دینی ۳', q: d.f, a: d.k, isExam: false, isFun: false });
    });
    quizCatalogCache = cards;
    return cards;
  }

  function fmtQuizRichHtml(raw) {
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const s = String(raw || '').trim();
    const pureEn = s.match(/^`([^`]+)`([؟?!]?)$/);
    if (pureEn) {
      const en = pureEn[1];
      const punc = pureEn[2] === '؟' ? '?' : pureEn[2];
      return `<span dir="ltr" class="pk-en pk-en-full">${esc(en.replace(/\.$/, '') + (punc || (en.endsWith('.') ? '.' : '')))}</span>`;
    }
    return s.replace(/\.`([؟?!])/g, '`$1').split(/(`[^`]+`)/g).map((seg) => {
      if (seg.length >= 2 && seg.startsWith('`') && seg.endsWith('`')) {
        return `<bdi dir="ltr" class="pk-en">${esc(seg.slice(1, -1))}</bdi>`;
      }
      return esc(seg);
    }).join('');
  }

  function getDueCards(pool) {
    const now = Date.now();
    return pool.filter((c) => {
      const st = quizState.cards?.[c.id];
      return !st || (Number(st.dueAt) || 0) <= now;
    });
  }

  function populateQuizChapters() {
    const sel = $('quizChapterSel');
    if (!sel) return;
    const all = buildQuizCatalog();
    const subset = quizDeck === 'all' ? all : all.filter((c) => c.deck === quizDeck);
    const chs = Array.from(new Set(subset.map((c) => c.ch)));
    sel.innerHTML = '';
    const optAll = document.createElement('option');
    optAll.value = 'all';
    optAll.textContent = `همه فصل‌ها (${toFa(subset.length)})`;
    sel.appendChild(optAll);
    for (const ch of chs) {
      const cnt = subset.filter((c) => c.ch === ch).length;
      const o = document.createElement('option');
      o.value = ch;
      o.textContent = `${ch} (${toFa(cnt)})`;
      sel.appendChild(o);
    }
    sel.value = chs.includes(quizChapter) ? quizChapter : 'all';
    quizChapter = sel.value;
  }

  function startQuizRound(deck = quizDeck, chapter = 'all', dueOnly = quizDueOnly) {
    ensureQuizDailyFresh();
    quizDeck = deck === 'english' || deck === 'dini' ? deck : 'all';
    quizChapter = chapter || 'all';
    quizDueOnly = Boolean(dueOnly);
    populateQuizChapters();

    const all = buildQuizCatalog();
    let pool = quizDeck === 'all' ? all : all.filter((c) => c.deck === quizDeck);
    if (quizChapter !== 'all') pool = pool.filter((c) => c.ch === quizChapter);
    const due = getDueCards(pool);
    const source = quizDueOnly && due.length > 0 ? due : pool;
    const shuffle = (arr) => {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };
    const now = Date.now();
    const dueIds = shuffle(source.filter((c) => {
      const st = quizState.cards?.[c.id];
      return st && (Number(st.dueAt) || 0) <= now;
    }));
    const unseen = shuffle(source.filter((c) => !quizState.cards?.[c.id]));
    const rest = shuffle(source.filter((c) => {
      const st = quizState.cards?.[c.id];
      return st && (Number(st.dueAt) || 0) > now;
    }));
    quizQueue = [...dueIds, ...unseen, ...rest].slice(0, Math.min(10, source.length));
    quizPos = 0;
    quizFlipped = false;
    quizRoundRight = 0;
    quizRoundAnswered = 0;
    quizRoundXp = 0;
    quizRoundBonusDrop = false;
    quizDone = quizQueue.length === 0;
    setMode('quiz', { focus: true });
  }

  function renderQuizView() {
    document.querySelectorAll('[data-qdeck]').forEach((b) => b.classList.toggle('active', b.dataset.qdeck === quizDeck));
    if ($('quizDueBtn')) $('quizDueBtn').classList.toggle('active', quizDueOnly);
    populateQuizChapters();
    const all = buildQuizCatalog();
    const deckPool = (quizDeck === 'all' ? all : all.filter((c) => c.deck === quizDeck))
      .filter((c) => quizChapter === 'all' || c.ch === quizChapter);
    const dueCount = getDueCards(deckPool).length;
    if ($('quizDueCountTag')) $('quizDueCountTag').textContent = `مرور: ${toFa(dueCount)}`;
    if ($('quizComboTag')) $('quizComboTag').textContent = `🔥 کامبو ${toFa(quizState.streak || 0)}`;
    if ($('quizXpTag')) $('quizXpTag').textContent = `✨ ${toFa(quizState.xp || 0)} XP`;

    const stageEl = $('quizCardStage');
    const doneEl = $('quizDoneCard');
    const flipActs = $('quizFlipActions');
    const gradeActs = $('quizGradeActions');

    if (quizDone || !quizQueue.length || quizPos >= quizQueue.length) {
      stageEl.hidden = true;
      flipActs.hidden = true;
      gradeActs.hidden = true;
      doneEl.hidden = false;
      const acc = quizRoundAnswered > 0 ? Math.round((quizRoundRight / quizRoundAnswered) * 100) : 0;
      $('quizRoundTag').textContent = `${toFa(quizQueue.length)} از ${toFa(quizQueue.length)}`;
      $('quizProgFill').style.width = '100%';
      $('quizDoneTitle').textContent = quizQueue.length ? 'راند تمام شد! ایول!' : 'همه کارت‌های این بخش مرور شدن!';
      $('quizDoneSub').textContent = quizQueue.length
        ? `از ${toFa(quizRoundAnswered)} کارت، ${toFa(quizRoundRight)} تا رو درست زدی! بهترین کامبوت: ${toFa(quizState.bestStreak || 0)}`
        : 'فیلتر «فقط سررسید» رو بردار تا آزاد تمرین کنی!';
      $('quizDoneXp').textContent = `+${toFa(quizRoundXp)} XP`;
      $('quizDoneAcc').textContent = `دقت ${toFa(acc)}٪`;
      $('quizDoneDrop').hidden = !quizRoundBonusDrop;
      return;
    }

    const card = quizQueue[quizPos];
    const cs = quizState.cards?.[card.id] || { box: 1 };
    stageEl.hidden = false;
    doneEl.hidden = true;
    flipActs.hidden = quizFlipped;
    gradeActs.hidden = !quizFlipped;
    $('quizRoundTag').textContent = `${toFa(quizPos + 1)} از ${toFa(quizQueue.length)}`;
    $('quizProgFill').style.width = `${Math.max(8, Math.round((quizPos / quizQueue.length) * 100))}%`;
    $('quizCardTag').textContent = `${card.deckLabel} • ${card.ch}${card.isExam ? ' • امتحانی' : ''}${card.isFun ? ' 😄' : ''}`;
    $('quizBoxBadge').textContent = `جعبه ${toFa(cs.box || 1)}/۵`;
    $('quizFaceLbl').textContent = quizFlipped ? 'پاسخ' : 'سؤال';
    $('quizCardText').innerHTML = fmtQuizRichHtml(quizFlipped ? card.a : card.q);
    $('quizFlipHint').textContent = quizFlipped ? 'خودتو صادقانه ارزیابی کن: دوباره (۱) یا بلد بودم (۲)' : 'کلیک یا Space برای دیدن پاسخ';
    $('quizCard').classList.toggle('is-answer', quizFlipped);
  }

  function flipQuizCard() {
    if (quizDone || !quizQueue.length) return;
    quizFlipped = !quizFlipped;
    const cardEl = $('quizCard');
    if (cardEl) {
      cardEl.classList.add('is-flipping');
      setTimeout(() => cardEl.classList.remove('is-flipping'), 130);
    }
    renderQuizView();
  }

  async function gradeQuizCard(knew) {
    if (quizDone || !quizQueue[quizPos]) return;
    ensureQuizDailyFresh();
    const card = quizQueue[quizPos];
    const prev = quizState.cards?.[card.id] || { box: 1, dueAt: 0, seen: 0, right: 0, wrong: 0 };
    const nextBox = knew ? Math.min(5, (prev.box || 1) + 1) : 1;
    const nextDue = Date.now() + LEITNER_INTERVALS_MS[nextBox];
    if (!quizState.cards) quizState.cards = {};
    quizState.cards[card.id] = {
      box: nextBox,
      dueAt: nextDue,
      seen: (prev.seen || 0) + 1,
      right: (prev.right || 0) + (knew ? 1 : 0),
      wrong: (prev.wrong || 0) + (knew ? 0 : 1),
    };
    quizRoundAnswered++;
    quizState.totalAnswered = (Number(quizState.totalAnswered) || 0) + 1;
    quizState.dailyAnswered = (Number(quizState.dailyAnswered) || 0) + 1;
    if (knew) {
      quizRoundRight++;
      quizState.totalRight = (Number(quizState.totalRight) || 0) + 1;
      quizState.streak = (Number(quizState.streak) || 0) + 1;
      if (quizState.streak > (Number(quizState.bestStreak) || 0)) quizState.bestStreak = quizState.streak;
      const gain = 10 + Math.min(10, quizState.streak * 2);
      quizState.xp = (Number(quizState.xp) || 0) + gain;
      quizRoundXp += gain;
      playChime('open');
    } else {
      quizState.streak = 0;
      quizState.xp = (Number(quizState.xp) || 0) + 2;
      quizRoundXp += 2;
    }

    quizPos++;
    quizFlipped = false;
    if (quizPos >= quizQueue.length) {
      quizDone = true;
      if (quizRoundRight >= 6 && (Number(quizState.dailyBonusDrops) || 0) < 3) {
        quizState.dailyBonusDrops = (Number(quizState.dailyBonusDrops) || 0) + 1;
        quizRoundBonusDrop = true;
      }
      playChime('ok');
      fireConfetti(24);
    }
    await window.studyfaAPI.saveQuizState?.(quizState).catch(() => {});
    renderParkSeedPill();
    renderQuizView();
  }

  function skipQuizCard() {
    if (quizDone || !quizQueue.length) return;
    quizPos++;
    quizFlipped = false;
    if (quizPos >= quizQueue.length) quizDone = true;
    renderQuizView();
  }

  function renderBulletinBoard() {
    ensureQuizDailyFresh();
    const bTxt = String(broadcastData?.text || '').trim();
    if ($('boardBroadcastText')) $('boardBroadcastText').textContent = bTxt || 'فعلاً پیام جدیدی از آقای ابدی ثبت نشده — با تمرکز ادامه بده!';
    if ($('boardBroadcastDate')) $('boardBroadcastDate').textContent = broadcastData?.updatedAt ? formatAgoFa(broadcastData.updatedAt) || broadcastData.updatedAt.slice(0, 16) : 'به‌روز';

    const seed = getSeedInfo();
    const drops = getWaterDropsInfo();
    if ($('boardDropsBadge')) $('boardDropsBadge').textContent = `💧 ${toFa(drops.total)} قطره`;
    if ($('boardTreeMeta')) {
      $('boardTreeMeta').textContent = seed.next
        ? `${seed.label} (مرحله ${toFa(seed.stage)}/۴) • ${toFa(seed.growth)} از ${toFa(seed.next)} آبیاری تا مرحله بعدی`
        : `🏆 ${seed.label} کامل شد! (${toFa(seed.growth)} آبیاری)`;
    }
    if ($('boardTreeFill')) {
      $('boardTreeFill').style.width = `${seed.pct}%`;
      $('boardTreeFill').classList.toggle('gold', !seed.next);
    }
    if ($('boardWaterBtn')) {
      $('boardWaterBtn').disabled = drops.total <= 0;
      $('boardWaterBtn').textContent = drops.total > 0 ? `آبیاری بذر (${toFa(drops.total)}) 💧` : `قطره بعدی: ${toFa(drops.nextDropMin)}د`;
    }
    if ($('boardTreeHint')) {
      $('boardTreeHint').textContent = drops.total > 0 ? 'کنار مبین پیری رشد می‌کنه!' : 'هر ۲۵ دقیقه مطالعه یا ۱ راند کوییز = ۱ قطره!';
    }

    const topEl = $('boardTopList');
    if (topEl) {
      topEl.innerHTML = '';
      const rows = (dailyBoard || []).slice(0, 3);
      if (!rows.length) {
        topEl.innerHTML = `<div class="card-sub" style="text-align:center;padding:4px;">هنوز کسی امروز همگام نشده</div>`;
      } else {
        const medals = ['🥇', '🥈', '🥉'];
        rows.forEach((r, idx) => {
          const row = document.createElement('div');
          row.className = 'board-top-row';
          row.innerHTML = `<strong><span>${medals[idx]}</span><i></i></strong><em></em>`;
          row.querySelector('i').style.fontStyle = 'normal';
          row.querySelector('i').textContent = r.displayName || 'دانش‌آموز';
          row.querySelector('em').style.fontStyle = 'normal';
          row.querySelector('em').textContent = fmtWords((Number(r.todayMinutes) || 0) * 60);
          topEl.appendChild(row);
        });
      }
    }

    const all = buildQuizCatalog();
    const dueCnt = getDueCards(all).length;
    if ($('boardQuizStats')) {
      $('boardQuizStats').textContent = `امروز: ${toFa(quizState.dailyAnswered || 0)} کارت • ${toFa(quizState.xp || 0)} XP • بهترین کامبو: ${toFa(quizState.bestStreak || 0)}`;
    }
    if ($('boardQuizDue')) $('boardQuizDue').textContent = `مرور: ${toFa(dueCnt)}`;
    renderBoardPetsShowcase();
  }

  function restoreManualAmbientSound() {
    if (!parkWeatherSoundActive) return;
    parkWeatherSoundActive = false;
    parkWeatherSoundKind = '';
    const manual = config.settings.ambientSound || 'none';
    soundscapes.setVolume(config.settings.ambientVolume ?? 0.35);
    soundscapes.play(manual);
  }

  function syncParkWeatherAudio(env) {
    const enabled = Boolean(config.settings.parkWeatherAudio);
    if (!enabled || mode !== 'hub' || activeTab !== 'park') {
      restoreManualAmbientSound();
      return;
    }
    const w = env?.weather || 'clear';
    const isNightAbadi = env?.tod === 'night' && env?.parkId === 'abadi';
    let targetSound = 'none';
    if (w === 'rain') targetSound = 'rain';
    else if (w === 'wind') targetSound = 'wind';
    else if (w === 'fireplace' || (w === 'clear' && isNightAbadi)) targetSound = 'fireplace';
    else if (w === 'snow' || w === 'fog') targetSound = 'brown';
    if (parkWeatherSoundActive && parkWeatherSoundKind === targetSound) return;
    parkWeatherSoundActive = true;
    parkWeatherSoundKind = targetSound;
    soundscapes.setVolume(Math.max(0.08, (config.settings.ambientVolume ?? 0.35) * 0.65));
    soundscapes.play(targetSound);
  }

  function ensureParkInstance() {
    if (parkInstance || !window.PixelPark || !$('parkCanvas')) return parkInstance;
    parkInstance = new window.PixelPark.PixelPark($('parkCanvas'), {
      overlay: $('parkOverlay'),
      onSelectUser: (u) => renderParkInspector(u),
      onWhipSfx: (kind) => playWhipSfx(kind),
      onWaterSeed: () => waterSeedAction(),
      onOpenBoard: () => { playChime('open'); setMode('bulletin'); },
      onOpenContest: () => { playChime('open'); openContestArena(); },
      onWeatherChange: (env) => syncParkWeatherAudio(env),
      onClickNpc: (npcId) => {
        if (npcId === 'abadi' || npcId === 'farhangian' || npcId === 'mobin' || npcId === 'matin') playChime('open');
      },
      onSelectSeat: async (seatId) => {
        if (activeParkId === 'public') {
          flashParkHint('صندلی پارک استادیفا مستقیماً از سایت استادیفا خوانده می‌شود (برای تغییر میز به استادیفا برو)');
          return;
        }
        if (activeParkId === 'abadi' && !config.community?.isAbadiStudent) {
          flashParkHint('حالت تماشاگر: نشستن روی میزها مخصوص دانش‌آموزان آقای ابدی هست');
          return;
        }
        const lockedSeat = window.PixelPark?.KARGAR_LOCKED_SEAT ?? 3;
        const matinLockedSeat = window.PixelPark?.MATIN_LOCKED_SEAT ?? 0;
        const myIsKargar = Boolean(window.PixelPark?.isKargarName && (window.PixelPark.isKargarName(config.community?.displayName) || window.PixelPark.isKargarName(social.userName)));
        const myIsMatin = Boolean(window.PixelPark?.isMatinName && (window.PixelPark.isMatinName(config.community?.displayName) || window.PixelPark.isMatinName(social.userName)));
        if (activeParkId === 'abadi' && myIsKargar) {
          flashParkHint('جای تو پیش استاد فرهنگیان قفل شده (میز ۴) — دیگه اجازه نداری عوضش کنی! 😅');
          return;
        }
        if (activeParkId === 'abadi' && myIsMatin) {
          flashParkHint('جای تو پیش آقای ابدی قفل شده (میز ۱) — دیگه اجازه نداری عوضش کنی! 😅');
          return;
        }
        if (activeParkId === 'abadi' && seatId === lockedSeat) {
          flashParkHint('میز ۴ برای محمد هادی کارگر و استاد فرهنگیان رزرو و قفل شده!');
          return;
        }
        if (activeParkId === 'abadi' && seatId === matinLockedSeat) {
          flashParkHint('میز ۱ برای محمد متین امیربیکی و آقای ابدی رزرو و قفل شده!');
          return;
        }
        config.settings.parkSeat = seatId;
        config.settings.parkSeatChosen = true;
        await window.studyfaAPI.saveConfig(config);
        renderParkTab();
        playVoiceLine('park_seat');
        if (isBetaBuild) {
          flashParkHint(`نشستی روی میز ${toFa(seatId + 1)}! (ذخیره محلی در بتا)`);
          return;
        }
        flashParkHint(`در حال ثبت میز ${toFa(seatId + 1)} برای همه…`);
        try {
          const syncRes = await window.studyfaAPI.communitySyncNow(true);
          if (syncRes?.ok) {
            await loadDailyBoard(true);
            flashParkHint(`نشستی روی میز ${toFa(seatId + 1)} — همه الان می‌بینن!`);
          } else {
            flashParkHint(`نشستی روی میز ${toFa(seatId + 1)} (همگام‌سازی بعدی اعمال می‌شه)`);
          }
        } catch {
          flashParkHint(`نشستی روی میز ${toFa(seatId + 1)} (آفلاین — بعداً ارسال می‌شه)`);
        }
      },
    });
    return parkInstance;
  }

  function renderParkTab() {
    if (!window.PixelPark) return;
    const inst = ensureParkInstance();
    if (!inst) return;

    document.querySelectorAll('[data-park-id]').forEach((b) => {
      b.classList.toggle('active', b.dataset.parkId === activeParkId);
    });
    const users = buildParkUsers(activeParkId);
    const inStudyfaPark = Boolean(social.park?.inPark);
    const showEmpty = activeParkId === 'public' && !inStudyfaPark;
    if ($('parkCanvasWrap')) $('parkCanvasWrap').hidden = showEmpty;
    if ($('parkPublicEmpty')) $('parkPublicEmpty').hidden = !showEmpty;
    if ($('parkHintText')) {
      $('parkHintText').textContent = showEmpty
        ? 'فقط هم‌گروهی‌های پارک استادیفای خودت نمایش داده می‌شن'
        : activeParkId === 'abadi' && !config.community?.isAbadiStudent
        ? 'در حال تماشای پارک آقای ابدی (حالت تماشاگر — فقط دانش‌آموزان آقای ابدی)'
        : 'روی میز خالی بزن تا بشینی • روی هر نفر بزن تا جزئیاتش بیاد';
    }
    const onlineCount = users.filter((u) => u.isStudying).length;
    const goalSec = Math.max(60, (config.settings.dailyGoalMinutes || 240) * 60);
    const goalPct = Math.min(100, Math.round(((stats.totalSeconds || 0) / goalSec) * 100));

    if ($('parkOnlineCount')) $('parkOnlineCount').textContent = `${toFa(onlineCount)} آنلاین`;
    if ($('parkOnlineBadge')) $('parkOnlineBadge').classList.toggle('online', onlineCount > 0);
    if ($('parkFilterBtn')) $('parkFilterBtn').classList.toggle('active', parkOnlyOnline);
    if ($('parkPlantTag')) $('parkPlantTag').textContent = `گیاه تمرکز: ${toFa(goalPct)}٪`;

    const myIsKargarNow = Boolean(window.PixelPark?.isKargarName && (window.PixelPark.isKargarName(config.community?.displayName) || window.PixelPark.isKargarName(social.userName)));
    const myIsMatinNow = Boolean(window.PixelPark?.isMatinName && (window.PixelPark.isMatinName(config.community?.displayName) || window.PixelPark.isMatinName(social.userName)));
    const lockedSeatNow = window.PixelPark?.KARGAR_LOCKED_SEAT ?? 3;
    const matinLockedSeatNow = window.PixelPark?.MATIN_LOCKED_SEAT ?? 0;
    const rawEffectiveSeat = (config.settings.parkSeatChosen || (typeof config.settings.parkSeat === 'number' && config.settings.parkSeat >= 0 && config.settings.parkSeat !== 6)) && typeof config.settings.parkSeat === 'number' && config.settings.parkSeat >= 0 ? config.settings.parkSeat : -1;
    const myEffectiveSeat = (activeParkId === 'abadi' && myIsKargarNow)
      ? lockedSeatNow
      : (activeParkId === 'abadi' && myIsMatinNow)
      ? matinLockedSeatNow
      : rawEffectiveSeat;
    inst.setState({
      parkId: activeParkId,
      timeOverride: null,
      weather: config.settings.ambientSound || 'none',
      onlyOnline: parkOnlyOnline,
      users,
      mySeat: myEffectiveSeat,
      goalPct,
      seedGrowth: Number(quizState?.seedGrowth) || 0,
      waterDrops: getWaterDropsInfo().total,
      hasBroadcast: Boolean(String(broadcastData?.text || '').trim()),
      cosmosLead: getCosmosLead(),
    });
    renderParkSeedPill();
    if ($('parkAudioSyncBtn')) $('parkAudioSyncBtn').classList.toggle('active', Boolean(config.settings.parkWeatherAudio));
    if ($('parkLiveEnv') && typeof inst.getEnvInfo === 'function') {
      const env = inst.getEnvInfo();
      $('parkLiveEnv').textContent = `${env.todLabel} • ${env.weatherLabel}`;
      syncParkWeatherAudio({ ...env, parkId: activeParkId });
    }
    const isAbadiOpenNow = mode === 'hub' && activeTab === 'park' && activeParkId === 'abadi' && !showEmpty;
    if (isAbadiOpenNow && !wasAbadiParkOpen) {
      isOpeningWhip = true;
      inst.kickoffWhip?.();
    } else if (!isAbadiOpenNow && wasAbadiParkOpen) {
      isOpeningWhip = false;
      stopWhipSfx();
    }
    wasAbadiParkOpen = isAbadiOpenNow;
    if (mode === 'hub' && activeTab === 'park' && !showEmpty) inst.start();
    else inst.stop();

    // Roster list
    const rosterTitle = $('parkRosterTitle');
    const rosterSub = $('parkRosterSub');
    const roster = $('parkRoster');
    if (rosterTitle) rosterTitle.textContent = activeParkId === 'abadi' ? 'افراد پارک آقای ابدی (با حضور خود آقای ابدی!)' : (social.park?.parkName || 'افراد پارک استادیفا');
    if (rosterSub) rosterSub.textContent = `${toFa(onlineCount)} آنلاین از ${toFa(users.length)} نفر`;
    if (roster) {
      roster.innerHTML = '';
      const displayList = (parkOnlyOnline ? users.filter((u) => u.isStudying) : users)
        .slice()
        .sort((a, b) => Number(b.isStudying) - Number(a.isStudying) || (b.todayMinutes || 0) - (a.todayMinutes || 0));
      if (!displayList.length) {
        roster.innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">${showEmpty ? 'فعلاً توی پارک تمرکز استادیفا عضو نیستی.' : 'الان کسی آنلاین نیست — فیلتر رو بردار تا همه بیان!'}</div>`;
      } else {
        for (const u of displayList.slice(0, 14)) {
          const row = document.createElement('div');
          row.className = `podium-row${u.isMe ? ' is-me' : ''}`;
          row.style.cursor = 'pointer';
          if (!u.isStudying) row.style.opacity = '0.72';
          const avCv = document.createElement('canvas');
          avCv.width = 28; avCv.height = 30;
          avCv.className = 'park-px-mini';
          window.PixelPark.renderAvatarPreview(avCv, u.avatar || getMyAvatar(), Number(u.allowedPetId) || 0, { unlocks: u.avatarUnlocks || null });
          row.appendChild(avCv);
          const mid = document.createElement('div');
          mid.className = 'row-mid';
          const nm = document.createElement('strong');
          nm.textContent = u.isMe ? `${u.name} (شما)` : u.name;
          const sub = document.createElement('span');
          sub.className = 'lesson-sub';
          if (u.statusSource) sub.title = `منبع: ${u.statusSource}`;
          sub.textContent = u.isStudying
            ? ([u.activeLesson || 'در حال مطالعه', u.elapsed, u.todayMinutes > 0 ? shortDurFa(u.todayMinutes) : ''].filter(Boolean).join(' • '))
            : u.isPaused
            ? (['در مکث', u.activeLesson, u.elapsed || (u.todayMinutes > 0 ? shortDurFa(u.todayMinutes) : '')].filter(Boolean).join(' • '))
            : (u.todayMinutes > 0 ? `امروز ${shortDurFa(u.todayMinutes)}` : 'در حال مطالعه نیست');
          mid.appendChild(nm); mid.appendChild(sub);
          row.appendChild(mid);
          const tag = document.createElement('span');
          tag.className = `status-tag${u.isStudying ? '' : ' offline'}`;
          if (u.isStudying) {
            tag.style.cssText = 'color:var(--accent);background:var(--accent-bg);border:1px solid transparent;';
            tag.textContent = 'آنلاین';
          } else if (u.isPaused) {
            tag.style.cssText = 'color:var(--gold);background:color-mix(in srgb,var(--gold) 14%,transparent);border:1px solid color-mix(in srgb,var(--gold) 35%,transparent);';
            tag.textContent = 'مکث';
          } else {
            tag.textContent = 'آفلاین';
          }
          row.appendChild(tag);
          row.addEventListener('click', () => {
            inst.setState({ selectedName: u.name });
            renderParkInspector(u);
          });
          roster.appendChild(row);
        }
      }
    }
  }

  document.querySelectorAll('[data-park-id]').forEach((b) => {
    b.addEventListener('click', () => {
      const nextId = b.dataset.parkId;
      const changed = nextId !== activeParkId;
      activeParkId = nextId;
      renderParkInspector(null);
      renderParkTab();
      if (changed) {
        if (activeParkId === 'public') playVoiceLine(social.park?.inPark ? 'park_public' : 'park_empty');
        else playVoiceLine('park_abadi');
      }
    });
  });
  if ($('parkFilterBtn')) $('parkFilterBtn').addEventListener('click', () => {
    parkOnlyOnline = !parkOnlyOnline;
    renderParkTab();
  });
  if ($('parkAudioSyncBtn')) $('parkAudioSyncBtn').addEventListener('click', async () => {
    config.settings.parkWeatherAudio = !config.settings.parkWeatherAudio;
    await window.studyfaAPI.saveConfig(config);
    $('parkAudioSyncBtn').classList.toggle('active', Boolean(config.settings.parkWeatherAudio));
    if (parkInstance && typeof parkInstance.getEnvInfo === 'function') {
      syncParkWeatherAudio({ ...parkInstance.getEnvInfo(), parkId: activeParkId });
    }
    flashParkHint(config.settings.parkWeatherAudio ? '🎧 صدای محیطی با آب‌وهوای پارک هماهنگ شد!' : 'صدای خودکار آب‌وهوای پارک خاموش شد');
  });
  if ($('parkQuizBtn')) $('parkQuizBtn').addEventListener('click', () => startQuizRound('all', 'all', false));
  if ($('parkSeedBadge')) $('parkSeedBadge').addEventListener('click', () => waterSeedAction());
  if ($('parkInspActionBtn')) $('parkInspActionBtn').addEventListener('click', () => {
    const npcId = parkSelectedUser?.npcId || (parkSelectedUser?.isMatinHero ? 'matin' : '');
    if (npcId && parkInstance) parkInstance.triggerNpc(npcId);
  });
  if ($('parkInspWaterBtn')) $('parkInspWaterBtn').addEventListener('click', () => waterSeedAction());
  if ($('parkInspQuizBtn')) $('parkInspQuizBtn').addEventListener('click', () => {
    const deck = parkSelectedUser?.quizDeck || (parkSelectedUser?.isMatinHero ? 'english' : 'all');
    startQuizRound(deck, 'all', false);
  });
  // Quiz Studio & Bulletin Board event bindings
  if ($('quizBackBtn')) $('quizBackBtn').addEventListener('click', () => { activeTab = 'park'; setMode('hub'); });
  if ($('quizDoneBackBtn')) $('quizDoneBackBtn').addEventListener('click', () => { activeTab = 'park'; setMode('hub'); });
  if ($('quizNextRoundBtn')) $('quizNextRoundBtn').addEventListener('click', () => startQuizRound(quizDeck, quizChapter, quizDueOnly));
  if ($('quizCard')) $('quizCard').addEventListener('click', flipQuizCard);
  if ($('quizRevealBtn')) $('quizRevealBtn').addEventListener('click', flipQuizCard);
  if ($('quizAgainBtn')) $('quizAgainBtn').addEventListener('click', () => gradeQuizCard(false));
  if ($('quizKnewBtn')) $('quizKnewBtn').addEventListener('click', () => gradeQuizCard(true));
  if ($('quizSkipBtn')) $('quizSkipBtn').addEventListener('click', skipQuizCard);
  if ($('quizSkipBtn2')) $('quizSkipBtn2').addEventListener('click', skipQuizCard);
  if ($('quizDueBtn')) $('quizDueBtn').addEventListener('click', () => startQuizRound(quizDeck, quizChapter, !quizDueOnly));
  if ($('quizChapterSel')) $('quizChapterSel').addEventListener('change', (e) => startQuizRound(quizDeck, e.target.value, quizDueOnly));
  document.querySelectorAll('[data-qdeck]').forEach((b) => {
    b.addEventListener('click', () => startQuizRound(b.dataset.qdeck, 'all', quizDueOnly));
  });
  if ($('boardBackBtn')) $('boardBackBtn').addEventListener('click', () => { activeTab = 'park'; setMode('hub'); });
  if ($('boardContestBtn')) $('boardContestBtn').addEventListener('click', () => openContestArena());
  if ($('boardWaterBtn')) $('boardWaterBtn').addEventListener('click', () => waterSeedAction());
  if ($('boardQuizEnBtn')) $('boardQuizEnBtn').addEventListener('click', () => startQuizRound('english', 'all', false));
  if ($('boardQuizDiniBtn')) $('boardQuizDiniBtn').addEventListener('click', () => startQuizRound('dini', 'all', false));
  if ($('boardQuizAllBtn')) $('boardQuizAllBtn').addEventListener('click', () => startQuizRound('all', 'all', false));
  if ($('parkEditBtn')) $('parkEditBtn').addEventListener('click', () => {
    const ed = $('parkEditor');
    if (!ed) return;
    if (ed.hidden) openParkEditor(false);
    else { ed.hidden = true; clearInterval(parkPreviewTimer); }
  });
  if ($('parkOpenStudyfaBtn')) $('parkOpenStudyfaBtn').addEventListener('click', () => window.studyfaAPI.showStudyfa('https://studyfa.ir/park'));
  if ($('parkSyncStudyfaBtn')) $('parkSyncStudyfaBtn').addEventListener('click', async () => {
    const p = await window.studyfaAPI.syncPark();
    if (p && typeof p === 'object' && typeof p.inPark === 'boolean') { social.park = p; social.parkSyncedAt = Number(p.updatedAt || social.parkSyncedAt || 0); }
    renderParkTab();
    flashParkHint(p?.inPark ? `پارک استادیفا همگام شد (${p.parkName || 'زنده'})!` : 'هنوز داخل پارکی نیستی — اول توی استادیفا وارد یک پارک شو');
  });
  if ($('parkEditorCloseBtn')) $('parkEditorCloseBtn').addEventListener('click', () => {
    $('parkEditor').hidden = true;
    clearInterval(parkPreviewTimer);
  });
  if ($('parkRandBtn')) $('parkRandBtn').addEventListener('click', () => {
    const PP = window.PixelPark;
    if (!PP) return;
    const myAllowedPet = getMyAllowedPetId();
    const u = getMyAvatarUnlocks();
    const openHairs = PP.HAIR_STYLES.map((_, i) => i).filter((i) => !(PP.LOCKED_HAIR_STYLES || []).includes(i) || u.hairs.includes(i));
    const openOutfits = PP.OUTFIT_STYLES.map((_, i) => i).filter((i) => !(PP.LOCKED_OUTFIT_STYLES || []).includes(i) || u.outfits.includes(i));
    const openAccs = PP.ACCESSORIES.map((_, i) => i).filter((i) => !(PP.LOCKED_ACCESSORIES || []).includes(i) || u.accessories.includes(i));
    parkDraftAvatar = {
      skin: Math.floor(Math.random() * PP.SKINS.length),
      hairStyle: openHairs[Math.floor(Math.random() * openHairs.length)] || 0,
      hairColor: Math.floor(Math.random() * PP.HAIR_COLORS.length),
      outfitStyle: openOutfits[Math.floor(Math.random() * openOutfits.length)] || 0,
      outfit: Math.floor(Math.random() * PP.OUTFITS.length),
      eyes: Math.floor(Math.random() * PP.EYE_STYLES.length),
      accessory: openAccs[Math.floor(Math.random() * openAccs.length)] || 0,
      pet: myAllowedPet > 0 ? (parkDraftAvatar?.pet === myAllowedPet ? myAllowedPet : 0) : (PP.PETS_LOCKED ? 0 : Math.floor(Math.random() * PP.PETS.length)),
    };
    drawParkEditorPreview();
    renderParkEditorOptions();
  });
  document.querySelectorAll('#parkEdModeSwitch .park-sw').forEach((b) => {
    b.addEventListener('click', () => {
      parkEdPreviewMode = b.dataset.edmode === 'desk' ? 'desk' : 'stand';
      document.querySelectorAll('#parkEdModeSwitch .park-sw').forEach((x) => x.classList.toggle('active', x === b));
      drawParkEditorPreview();
    });
  });
  if ($('parkSaveAvatarBtn')) $('parkSaveAvatarBtn').addEventListener('click', async () => {
    const PP = window.PixelPark;
    if (!PP || !parkDraftAvatar) return;
    const myAllowedPet = getMyAllowedPetId();
    config.settings.parkAvatarCode = PP.serializeAvatar(parkDraftAvatar, myAllowedPet, getMyAvatarUnlocks());
    config.settings.parkAvatarDone = true;
    config.settings.parkAvatarVersion = Number(PP.AVATAR_VERSION || 2);
    await window.studyfaAPI.saveConfig(config);
    $('parkEditor').hidden = true;
    clearInterval(parkPreviewTimer);
    renderParkTab();
    if (parkSelectedUser?.isMe) renderParkInspector({ ...parkSelectedUser, avatar: parkDraftAvatar, allowedPetId: myAllowedPet });
    flashParkHint(isBetaBuild ? 'کاراکترت ذخیره شد! (محلی در بتا)' : 'کاراکترت ذخیره و توی پارک به‌روز شد!');
    playVoiceLine('park_avatar');
    fireConfetti(14);
    if (!isBetaBuild) window.studyfaAPI.communitySyncNow(true).catch(() => {});
  });
  if ($('cosmosEventBanner')) $('cosmosEventBanner').addEventListener('click', () => openCosmosModal('war'));
  if ($('cosmosModal')) {
    $('cosmosModal').addEventListener('click', (e) => {
      if (e.target === $('cosmosModal')) closeCosmosModal();
    });
  }
  if ($('contestBanner')) $('contestBanner').addEventListener('click', () => openContestArena());
  if ($('parkContestStrip')) $('parkContestStrip').addEventListener('click', () => openContestArena());
  if ($('broadcastPinCard')) $('broadcastPinCard').addEventListener('click', () => openBroadcastModal(true));
  if ($('bcModalAckBtn')) $('bcModalAckBtn').addEventListener('click', () => closeBroadcastModal(true));
  if ($('bcModalLaterBtn')) $('bcModalLaterBtn').addEventListener('click', () => closeBroadcastModal(false));
  if ($('broadcastModal')) $('broadcastModal').addEventListener('click', (e) => { if (e.target === $('broadcastModal')) closeBroadcastModal(false); });
  if ($('chkhEventBanner')) $('chkhEventBanner').addEventListener('click', () => {
    if (getChkhEventPhase() === 'ended') openChkhArena();
    else { activeTab = 'lessons'; renderHub(); }
  });
  if ($('chkhGoLessonsBtn')) $('chkhGoLessonsBtn').addEventListener('click', () => { activeTab = 'lessons'; renderHub(); });
  if ($('chkhClaimBtn')) $('chkhClaimBtn').addEventListener('click', async () => {
    if (!isMyChkhWin()) return;
    const r = await window.studyfaAPI.saveChkhEventWinner(CHKH_EVENT.petId);
    if (r?.summary) chkhEventState = r.summary;
    config.settings.wonPetId = CHKH_EVENT.petId;
    config.settings.wonPetSeason = CHKH_EVENT.id;
    const av = { ...getMyAvatar(CHKH_EVENT.petId), pet: CHKH_EVENT.petId };
    config.settings.parkAvatarCode = window.PixelPark.serializeAvatar(av, CHKH_EVENT.petId, getMyAvatarUnlocks());
    config.settings.parkAvatarDone = true;
    await window.studyfaAPI.saveConfig(config);
    renderChkhEvent();
    renderParkTab();
    showStatus('👑 پت افسانه‌ای ۱/۱ «ج.خ» مال تو شد!', 'جغد افسانه‌ای همین الان روی میزت توی پارک نشست!', 'ok', 5800);
    playVoiceLine('rank_1');
    fireConfetti(42);
  });
  if ($('wolfEventBanner')) $('wolfEventBanner').addEventListener('click', () => openWolfEventArena());
  if ($('parkWolfStrip')) $('parkWolfStrip').addEventListener('click', () => openWolfEventArena());
  if ($('wolfEventClaimBtn')) $('wolfEventClaimBtn').addEventListener('click', async () => {
    if (!isMyWolfEventWin()) return;
    const nextHairs = Array.from(new Set([...(eventState.unlockedHairs || []), WOLF_EVENT.hairId]));
    const r = await window.studyfaAPI.saveEventState({ wonHairId: WOLF_EVENT.hairId, wonEventId: WOLF_EVENT.id, unlockedHairs: nextHairs });
    if (r?.eventState) eventState = { ...eventState, ...r.eventState };
    const av = { ...getMyAvatar(getMyAllowedPetId()), hairStyle: WOLF_EVENT.hairId };
    config.settings.parkAvatarCode = window.PixelPark.serializeAvatar(av, getMyAllowedPetId(), getMyAvatarUnlocks());
    config.settings.parkAvatarDone = true;
    config.settings.parkAvatarVersion = Number(window.PixelPark.AVATAR_VERSION || 2);
    await window.studyfaAPI.saveConfig(config);
    renderWolfEvent();
    renderParkTab();
    showStatus('مدل موی افسانه‌ای «ولف کات کارگر» مال تو شد! 🐺', 'همین الان روی کاراکترت توی پارک نشست!', 'ok', 4800);
    playVoiceLine('rank_1');
    fireConfetti(36);
  });
  if ($('contestClaimBtn')) $('contestClaimBtn').addEventListener('click', () => openPetPrizeModal());
  if ($('petPrizeLaterBtn')) $('petPrizeLaterBtn').addEventListener('click', () => setMode('hub'));
  if ($('petPrizeCloseBtn')) $('petPrizeCloseBtn').addEventListener('click', () => setMode('hub'));
  if ($('petPrizeClaimBtn')) $('petPrizeClaimBtn').addEventListener('click', async () => {
    const PP = window.PixelPark;
    if (!PP) return;
    if (!isMyVerifiedWin() || getMyAllowedPetId()) { setMode('hub'); return; }
    const chosenPet = Math.max(1, Math.min(4, Number(selectedPrizePetId) || 1));
    config.settings.wonPetId = chosenPet;
    config.settings.wonPetSeason = CONTEST_SEASON.id;
    const curAvatar = getMyAvatar(chosenPet);
    curAvatar.pet = chosenPet;
    config.settings.parkAvatarCode = PP.serializeAvatar(curAvatar, chosenPet, getMyAvatarUnlocks());
    config.settings.parkAvatarDone = true;
    await window.studyfaAPI.saveConfig(config);
    if (!isBetaBuild) window.studyfaAPI.communitySyncNow(true).catch(() => {});
    const meta = PET_PRIZE_META[chosenPet];
    showStatus(
      `تبریک! «${meta.name}» مال تو شد! 🎉`,
      isBetaBuild ? 'ذخیره محلی در بتا انجام شد و توی پارک کنار میزت نشست!' : 'پت قهرمانیت روی میز پارک نشست و برای همه نمایش داده میشه!',
      'ok',
      4500
    );
    playVoiceLine('rank_1');
    fireConfetti(32);
    renderContestUI();
  });
  if ($('parkInspCloseBtn')) $('parkInspCloseBtn').addEventListener('click', () => {
    if (parkInstance) parkInstance.setState({ selectedName: '' });
    renderParkInspector(null);
  });
  if ($('parkInspRivalBtn')) $('parkInspRivalBtn').addEventListener('click', () => {
    if (parkSelectedUser?.name) toggleRival(parkSelectedUser.name);
    renderParkTab();
  });
  if ($('parkInspAliasSelect')) $('parkInspAliasSelect').addEventListener('change', async (e) => {
    if (!parkSelectedUser || parkSelectedUser.isMe || parkSelectedUser.isNpc || activeParkId !== 'abadi') return;
    const handle = String(e.target.value || '').trim();
    const key = normalizeFa(parkSelectedUser.name);
    if (!key) return;
    const nextMap = { ...getParkAliasesMap() };
    delete nextMap[tightFa(parkSelectedUser.name)];
    if (handle) nextMap[key] = handle;
    else delete nextMap[key];
    config.settings.parkFriendAliases = nextMap;
    await window.studyfaAPI.saveConfig(config);
    renderParkTab();
    const refreshed = buildParkUsers(activeParkId).find((x) => tightFa(x.name) === tightFa(parkSelectedUser.name));
    if (refreshed) {
      if (typeof parkSelectedUser.assignedSeat === 'number') refreshed.assignedSeat = parkSelectedUser.assignedSeat;
      renderParkInspector(refreshed);
    }
    flashParkHint(handle ? `وضعیت ${parkSelectedUser.name} به «${handle}» متصل شد (فقط محلی!)` : 'اتصال دستی پاک شد — تطابق خودکار فعال است');
  });
  if ($('parkInspCheerBtn')) $('parkInspCheerBtn').addEventListener('click', async () => {
    if (!parkSelectedUser?.cheerName) return;
    const res = await window.studyfaAPI.cheerFriend({ name: parkSelectedUser.cheerName, cheer: 'آفرین' });
    showStatus(res?.ok ? 'تشویق فرستاده شد!' : 'ارسال نشد', res?.message || '', res?.ok ? 'ok' : 'warn', 2000);
    if (res?.ok) { playVoiceLine('cheer'); fireConfetti(14); }
    else if (res?.status === 'cooldown') playVoiceLine('cheer_cooldown');
  });

  $('lgRefreshBtn').addEventListener('click', async () => {
    showStatus('در حال به‌روزرسانی لیگ و دوستان…', '', 'ok', 1800);
    await Promise.all([window.studyfaAPI.syncSocial(['app', 'statistics', 'leaderboard', 'friends']), loadDailyBoard(false)]);
    activeTab = 'league'; setMode('hub');
  });
  $('dailyRefreshBtn').addEventListener('click', () => loadDailyBoard(false));
  $('grpRefreshBtn').addEventListener('click', async () => {
    $('grpSub').textContent = 'در حال به‌روزرسانی اتاق مطالعه…';
    const g = await window.studyfaAPI.syncGroup();
    if (g && typeof g === 'object' && g.name) { social.group = g; social.groupSyncedAt = Number(g.updatedAt || social.groupSyncedAt || 0); }
    renderGroupTab();
  });
  $('grpCopyCodeBtn').addEventListener('click', async () => {
    const code = social.group?.inviteCode;
    if (!code) return;
    await window.studyfaAPI.copyText(code);
    showStatus('کد دعوت کپی شد!', code, 'ok', 1800);
  });
  $('grpOpenRoomBtn').addEventListener('click', () => window.studyfaAPI.showStudyfa(social.group?.url || 'https://studyfa.ir/groups'));
  $('openFriendsBtn').addEventListener('click', () => window.studyfaAPI.showStudyfa('https://studyfa.ir/friends'));

  $('taskForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('taskInput').value.trim(); if (!v) return;
    tasks.push({ text: v, done: false });
    $('taskInput').value = '';
    await window.studyfaAPI.saveTasks(tasks);
    playVoiceLine('task_add');
    renderTasks();
  });
  let podiumRenderSeq = 0;
  function syncPodiumButtons() {
    const tpl = config.settings.podiumTemplate || 'gold';
    const ratio = config.settings.podiumRatio || '4x5';
    document.querySelectorAll('[data-pod-tpl]').forEach((b) => b.classList.toggle('active', b.dataset.podTpl === tpl));
    document.querySelectorAll('[data-pod-ratio]').forEach((b) => b.classList.toggle('active', b.dataset.podRatio === ratio));
  }
  async function renderPodiumPreview() {
    syncPodiumButtons();
    const imgEl = $('podPreviewImg');
    const loadEl = $('podLoading');
    if (!imgEl || !loadEl) return;
    const seq = ++podiumRenderSeq;
    loadEl.hidden = false;
    loadEl.innerHTML = '<span class="spinner"></span><span>در حال ساخت پیش‌نمایش…</span>';
    imgEl.hidden = true;
    const r = await window.studyfaAPI.renderLeaguePodium({
      template: config.settings.podiumTemplate || 'gold',
      ratio: config.settings.podiumRatio || '4x5',
      action: 'preview',
      rows: dailyBoard,
    });
    if (seq !== podiumRenderSeq) return;
    if (r?.ok && r.dataUrl) {
      imgEl.src = r.dataUrl;
      imgEl.hidden = false;
      loadEl.hidden = true;
    } else {
      loadEl.textContent = r?.message || 'خطا در ساخت پیش‌نمایش';
    }
  }
  if ($('openPodiumBtn')) $('openPodiumBtn').addEventListener('click', () => setMode('podium'));
  if ($('podBackBtn')) $('podBackBtn').addEventListener('click', () => setMode('hub'));
  document.querySelectorAll('[data-pod-tpl]').forEach((b) => {
    b.addEventListener('click', async () => {
      config.settings.podiumTemplate = b.dataset.podTpl;
      await window.studyfaAPI.saveConfig(config);
      renderPodiumPreview();
    });
  });
  document.querySelectorAll('[data-pod-ratio]').forEach((b) => {
    b.addEventListener('click', async () => {
      config.settings.podiumRatio = b.dataset.podRatio;
      await window.studyfaAPI.saveConfig(config);
      renderPodiumPreview();
    });
  });
  if ($('podSaveBtn')) $('podSaveBtn').addEventListener('click', async () => {
    $('podSaveBtn').disabled = true;
    const r = await window.studyfaAPI.renderLeaguePodium({
      template: config.settings.podiumTemplate || 'gold',
      ratio: config.settings.podiumRatio || '4x5',
      action: 'save',
      rows: dailyBoard,
    });
    $('podSaveBtn').disabled = false;
    if (r?.ok) { playVoiceLine('pdf_ready'); showStatus('تصویر ۳ نفر برتر ذخیره شد!', `${toFa(r.width)}×${toFa(r.height)}`, 'ok', 2400); }
    else showStatus('ذخیره ناموفق بود', r?.message || '', 'warn', 3200);
  });
  if ($('podCopyBtn')) $('podCopyBtn').addEventListener('click', async () => {
    $('podCopyBtn').disabled = true;
    const r = await window.studyfaAPI.renderLeaguePodium({
      template: config.settings.podiumTemplate || 'gold',
      ratio: config.settings.podiumRatio || '4x5',
      action: 'copy',
      rows: dailyBoard,
    });
    $('podCopyBtn').disabled = false;
    if (r?.ok) showStatus('تصویر ۳ نفر برتر کپی شد!', 'آماده ارسال یا استوری', 'ok', 2200);
    else showStatus('کپی ناموفق بود', r?.message || '', 'warn', 3200);
  });

  $('shareCardBtn').addEventListener('click', () => setMode('summary'));
  $('sumBackBtn').addEventListener('click', () => setMode('hub'));
  $('sumSaveBtn').addEventListener('click', async () => {
    const r = await window.studyfaAPI.saveSummaryImage($('summaryCanvas').toDataURL('image/png'));
    if (r?.ok) showStatus('تصویر گزارش ذخیره شد!', '', 'ok', 2200);
  });
  $('sumCopyBtn').addEventListener('click', async () => {
    await window.studyfaAPI.copyImageDataUrl($('summaryCanvas').toDataURL('image/png'));
    showStatus('تصویر گزارش کپی شد!', 'آماده ارسال یا استوری', 'ok', 2200);
  });

  document.querySelectorAll('.snd-btn').forEach((b) => b.addEventListener('click', () => setAmbient(b.dataset.sound)));
  $('ambVol').addEventListener('input', async (e) => {
    config.settings.ambientVolume = Number(e.target.value) / 100;
    soundscapes.setVolume(config.settings.ambientVolume);
    await window.studyfaAPI.saveConfig(config);
  });

  $('askCloseBtn').addEventListener('click', () => setMode('hub'));
  $('askForm').addEventListener('submit', (e) => { e.preventDefault(); submitAsk($('askInput').value); });
  $('askMicBtn').addEventListener('click', () => { lastTriggerVoice = true; startListening('lesson'); });

  $('guardStayBtn').addEventListener('click', () => { window.studyfaAPI.showStudyfa(); collapse(); });
  $('guardSnoozeBtn').addEventListener('click', async () => {
    if (guardContext?.procName) await window.studyfaAPI.focusGuardSnooze({ procName: guardContext.procName, minutes: 10 });
    collapse();
  });
  $('guardPauseBtn').addEventListener('click', () => perform('pause_timer'));

  $('listenStopBtn').addEventListener('click', () => stopRecording(true));
  $('listenCancelBtn').addEventListener('click', () => stopRecording(false));
  $('stActBtn').addEventListener('click', () => { if (statusActionCb) { const fn = statusActionCb; statusActionCb = null; fn(); } collapse(); });
  $('stCloseBtn').addEventListener('click', collapse);

  // Onboarding
  document.querySelectorAll('[data-pick-theme]').forEach((b) => {
    b.addEventListener('click', async () => {
      const tid = b.dataset.pickTheme;
      if (b.dataset.cosmosTheme && !getUnlockedCosmosThemes().has(tid)) {
        const msg = tid === 'cosmos-winter' ? 'این تم با رسیدن به مدار ۴ باز می‌شود!' : 'این تم با رسیدن به مدار ۷ باز می‌شود!';
        showStatus('🔒 تم ویژه کیهانی', msg, 'warn', 3200);
        return;
      }
      config.settings.theme = tid;
      config.settings.themeRotateMinutes = 0;
      if ($('optThemeRotate')) $('optThemeRotate').value = '0';
      applyThemeAndPlacement();
      await window.studyfaAPI.saveConfig(config);
    });
  });
  $('acadPrevBtn').addEventListener('click', () => { acadSlide = Math.max(0, acadSlide - 1); renderAcademy(); });
  $('acadNextBtn').addEventListener('click', async () => {
    if (acadSlide < 3) { acadSlide++; renderAcademy(); return; }
    config.onboardingDone = true;
    config.onboardingVersion = 3;
    await window.studyfaAPI.saveConfig(config);
    window.studyfaAPI.showStudyfa();
    setMode('hub', { focus: true });
    playChime('ok');
  });

  document.querySelectorAll('[data-card-tpl]').forEach((b) => {
    b.addEventListener('click', async () => {
      config.settings.cardTemplate = b.dataset.cardTpl;
      applyThemeAndPlacement();
      drawSummaryCard();
      await window.studyfaAPI.saveConfig(config);
    });
  });

  if ($('optAutoTheme')) $('optAutoTheme').addEventListener('change', async (e) => {
    config.settings.autoTheme = e.target.checked;
    if ($('autoThemePickers')) $('autoThemePickers').hidden = !e.target.checked;
    applyThemeAndPlacement();
    await window.studyfaAPI.saveConfig(config);
  });
  if ($('optThemeRotate')) $('optThemeRotate').addEventListener('change', async (e) => {
    config.settings.themeRotateMinutes = Number(e.target.value) || 0;
    lastRotateSlot = -1;
    applyThemeAndPlacement();
    await window.studyfaAPI.saveConfig(config);
  });
  if ($('optDayTheme')) $('optDayTheme').addEventListener('change', async (e) => { config.settings.dayTheme = e.target.value; applyThemeAndPlacement(); await window.studyfaAPI.saveConfig(config); });
  if ($('optNightTheme')) $('optNightTheme').addEventListener('change', async (e) => { config.settings.nightTheme = e.target.value; applyThemeAndPlacement(); await window.studyfaAPI.saveConfig(config); });
  if ($('optExamTitle')) $('optExamTitle').addEventListener('change', async (e) => { config.settings.examTitle = e.target.value.trim() || 'کنکور'; await window.studyfaAPI.saveConfig(config); });
  if ($('optExamDate')) $('optExamDate').addEventListener('change', async (e) => { config.settings.examDate = e.target.value; await window.studyfaAPI.saveConfig(config); });
  if ($('backupNowBtn')) $('backupNowBtn').addEventListener('click', async () => {
    const r = await window.studyfaAPI.backupNow();
    showStatus(r?.ok ? 'بکاپ ذخیره شد!' : 'بکاپ ناموفق بود', r?.ok ? `مجموع ${toFa(r.count || 1)} فایل پشتیبان` : (r?.message || ''), r?.ok ? 'ok' : 'warn', 2400);
  });
  if ($('backupRestoreBtn')) $('backupRestoreBtn').addEventListener('click', async () => {
    const r = await window.studyfaAPI.backupRestore();
    if (r?.canceled) return;
    showStatus(r?.ok ? 'بازیابی کامل شد!' : 'بازیابی ناموفق بود', r?.message || '', r?.ok ? 'ok' : 'warn', 2600);
    if (r?.ok) { const b = await window.studyfaAPI.getBootstrap(); config = b.config; stats = b.stats; tasks = b.tasks || []; applyThemeAndPlacement(); renderSettings(); }
  });
  if ($('backupOpenBtn')) $('backupOpenBtn').addEventListener('click', () => window.studyfaAPI.backupOpenFolder());

  // Settings
  $('setBackBtn').addEventListener('click', () => setMode('hub'));
  if ($('pickProfilePhotoBtn')) $('pickProfilePhotoBtn').addEventListener('click', async () => {
    const r = await window.studyfaAPI.pickProfilePhoto();
    if (r?.canceled) return;
    if (r?.ok && r.dataUrl) {
      myProfilePhoto = r.dataUrl;
      renderProfilePhotoUI();
      showStatus('عکس پروفایل ذخیره شد!', '', 'ok', 2000);
    } else {
      showStatus('بارگذاری عکس ناموفق بود', r?.message || '', 'warn', 2600);
    }
  });
  if ($('clearProfilePhotoBtn')) $('clearProfilePhotoBtn').addEventListener('click', async () => {
    await window.studyfaAPI.clearProfilePhoto();
    myProfilePhoto = '';
    renderProfilePhotoUI();
    showStatus('عکس پروفایل حذف شد', '', 'ok', 1800);
  });
  if ($('optOpacity')) {
    $('optOpacity').addEventListener('input', (e) => {
      const pct = Math.max(65, Math.min(100, Number(e.target.value) || 92));
      config.settings.glassOpacity = pct / 100;
      $('optOpacityVal').textContent = `${toFa(pct)}٪`;
      document.documentElement.style.setProperty('--glass-opacity', String(config.settings.glassOpacity));
    });
    $('optOpacity').addEventListener('change', async () => { await window.studyfaAPI.saveConfig(config); });
  }
  if ($('optAmbientVisuals')) {
    $('optAmbientVisuals').addEventListener('change', async (e) => {
      config.settings.ambientVisuals = e.target.checked;
      renderAmbientVisuals();
      await window.studyfaAPI.saveConfig(config);
    });
  }
  if ($('optParkWeatherAudio')) {
    $('optParkWeatherAudio').addEventListener('change', async (e) => {
      config.settings.parkWeatherAudio = e.target.checked;
      await window.studyfaAPI.saveConfig(config);
      if (parkInstance && typeof parkInstance.getEnvInfo === 'function') {
        syncParkWeatherAudio({ ...parkInstance.getEnvInfo(), parkId: activeParkId });
      }
    });
  }
  $('optPosition').addEventListener('change', async (e) => { config.settings.position = e.target.value; applyThemeAndPlacement(); await window.studyfaAPI.saveConfig(config); });
  $('optAutoHide').addEventListener('change', async (e) => { config.settings.autoHide = e.target.checked; applyThemeAndPlacement(); await window.studyfaAPI.saveConfig(config); });
  $('optGuardMode').addEventListener('change', async (e) => { config.settings.focusGuardMode = e.target.value; await window.studyfaAPI.saveConfig(config); });
  $('optGoal').addEventListener('change', async (e) => { config.settings.dailyGoalMinutes = Number(e.target.value); await window.studyfaAPI.saveConfig(config); });
  $('optBreak').addEventListener('change', async (e) => { config.settings.breakReminderMinutes = Number(e.target.value); await window.studyfaAPI.saveConfig(config); });
  $('optConn').addEventListener('change', async (e) => { config.settings.connectionMode = e.target.value; $('extRow').hidden = e.target.value !== 'chrome'; await window.studyfaAPI.saveConfig(config); });
  for (const [id, k] of [['optVerify', 'verificationAlert'], ['optCompAlerts', 'competitiveAlerts'], ['optAutoListen', 'autoListenFollowUp'], ['optVoicePrompts', 'voicePrompts'], ['optChimes', 'soundChimes'], ['optLogin', 'launchAtLogin']]) {
    if ($(id)) $(id).addEventListener('change', async (e) => { config.settings[k] = e.target.checked; await window.studyfaAPI.saveConfig(config); });
  }
  if ($('rivalClearBtn')) $('rivalClearBtn').addEventListener('click', () => toggleRival(config.settings.rivalName));

  // Quick Add Lesson + Right-Click Context Menu
  $('quickLessonForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = await addQuickLesson($('quickLessonInput').value);
    if (ok) { $('quickLessonInput').value = ''; $('quickLessonForm').hidden = true; }
  });
  $('quickLessonCancel').addEventListener('click', () => { $('quickLessonForm').hidden = true; });
  $('lctxStart').addEventListener('click', () => {
    const l = ctxLessonName; closeLessonCtx();
    if (!l) return;
    selectOrStartLesson(l);
  });
  $('lctxPin').addEventListener('click', async () => {
    const l = ctxLessonName; closeLessonCtx();
    if (!l) return;
    const norm = normalizeFa(l);
    config.lessons = [l, ...(config.lessons || []).filter((x) => normalizeFa(x) !== norm)].slice(0, 28);
    await window.studyfaAPI.saveConfig(config);
    renderHub(); if (mode === 'ask') renderAsk();
    showStatus(`«${l}» پین شد`, '', 'ok', 1600);
  });
  $('lctxRename').addEventListener('click', () => {
    $('lctxRenameForm').hidden = false;
    $('lctxRenameInput').value = ctxLessonName;
    setTimeout(() => $('lctxRenameInput').focus(), 30);
  });
  $('lctxRenameForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const oldName = ctxLessonName;
    const nextName = $('lctxRenameInput').value.trim();
    closeLessonCtx();
    if (!oldName || nextName.length < 2) return;
    if (!isCleanLessonUi(nextName)) { showStatus('این نام مجاز نیست', '', 'warn', 1800); return; }
    const oldNorm = normalizeFa(oldName);
    const nextNorm = normalizeFa(nextName);
    if (!config.lessonAliases || typeof config.lessonAliases !== 'object') config.lessonAliases = {};
    const origStudyfaName = resolveStudyfaLessonName(oldName);
    if (oldNorm !== nextNorm) {
      delete config.lessonAliases[oldNorm];
      config.lessonAliases[nextNorm] = origStudyfaName;
    }
    const list = (config.lessons || []).map((x) => (normalizeFa(x) === oldNorm ? nextName : x));
    if (!list.some((x) => normalizeFa(x) === nextNorm)) list.unshift(nextName);
    config.lessons = list.slice(0, 28);
    config.hiddenLessons = [...(config.hiddenLessons || []).filter((x) => normalizeFa(x) !== nextNorm), ...(oldNorm !== nextNorm ? [oldName] : [])];
    await window.studyfaAPI.saveConfig(config);
    renderHub(); if (mode === 'ask') renderAsk();
    if (typeof populateCalLessons === 'function') populateCalLessons();
    showStatus('نام درس تغییر کرد', `${oldName} ← ${nextName}`, 'ok', 1800);
  });
  $('lctxHide').addEventListener('click', async () => {
    const l = ctxLessonName; closeLessonCtx();
    if (!l) return;
    const norm = normalizeFa(l);
    config.lessons = (config.lessons || []).filter((x) => normalizeFa(x) !== norm);
    config.hiddenLessons = [...new Set([...(config.hiddenLessons || []), l])];
    await window.studyfaAPI.saveConfig(config);
    renderHub(); if (mode === 'ask') renderAsk();
    showStatus(`«${l}» از لیست حذف شد`, '', 'ok', 1600);
  });
  document.addEventListener('click', (e) => {
    const m = $('lessonCtxMenu');
    if (m && !m.hidden && !m.contains(e.target)) closeLessonCtx();
  });
  $('wlForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('wlInput').value.trim().toLowerCase(); if (!v) return;
    if (!config.settings.whitelistApps.includes(v)) config.settings.whitelistApps.push(v);
    $('wlInput').value = '';
    await window.studyfaAPI.saveConfig(config);
    renderSettings();
  });
  $('vbBtn').addEventListener('click', () => triggerVoiceDownload());
  if ($('vbSmallBtn')) $('vbSmallBtn').addEventListener('click', () => triggerVoiceDownload('small'));
  if ($('vbCancelBtn')) $('vbCancelBtn').addEventListener('click', cancelVoiceDownload);
  if ($('vbImportBtn')) $('vbImportBtn').addEventListener('click', importVoiceModelFile);
  $('acadDlVoiceBtn').addEventListener('click', () => triggerVoiceDownload());
  if ($('acadCancelVoiceBtn')) $('acadCancelVoiceBtn').addEventListener('click', cancelVoiceDownload);
  if ($('acadImportVoiceBtn')) $('acadImportVoiceBtn').addEventListener('click', importVoiceModelFile);
  $('vDownloadBtn').addEventListener('click', () => triggerVoiceDownload());
  if ($('vDownloadSmallBtn')) $('vDownloadSmallBtn').addEventListener('click', () => triggerVoiceDownload('small'));
  if ($('vCancelBtn')) $('vCancelBtn').addEventListener('click', cancelVoiceDownload);
  if ($('vImportBtn')) $('vImportBtn').addEventListener('click', importVoiceModelFile);
  if ($('vCopyLinkBtn')) $('vCopyLinkBtn').addEventListener('click', async () => {
    const url = voiceStatus?.downloadUrl || 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin';
    await window.studyfaAPI.copyText(url);
    showStatus('لینک مستقیم دانلود کپی شد', 'می‌تونی با مرورگر یا IDM دانلود کنی و «انتخاب فایل دستی» بزنی', 'ok', 3200);
  });
  if ($('optMicDevice')) $('optMicDevice').addEventListener('change', async (e) => {
    config.settings.micDeviceId = e.target.value || '';
    await window.studyfaAPI.saveConfig(config);
    if (micTestActive) { stopMicTest(); toggleMicTest(); }
  });
  if ($('micTestBtn')) $('micTestBtn').addEventListener('click', toggleMicTest);
  if ($('openWinMicBtn')) $('openWinMicBtn').addEventListener('click', () => window.studyfaAPI.openMicSettings('privacy'));
  if ($('openWinSoundBtn')) $('openWinSoundBtn').addEventListener('click', () => window.studyfaAPI.openMicSettings('sound'));
  $('acadCommEnabled').addEventListener('change', async (e) => {
    config.community = { ...(config.community || {}), enabled: e.target.checked, displayName: config.community?.displayName || social.userName || '' };
    await window.studyfaAPI.saveConfig(config);
  });
  if ($('optShareFocusReport')) $('optShareFocusReport').addEventListener('change', async (e) => {
    config.settings.shareFocusReport = e.target.checked;
    await window.studyfaAPI.saveConfig(config);
    showStatus(
      e.target.checked ? 'رضایت گزارش تمرکز فعال شد' : 'رضایت گزارش تمرکز خاموش شد',
      e.target.checked ? 'فقط اعداد تمرکز و دسته‌بندی آموزشی با مشاور به اشتراک گذاشته می‌شه' : 'گزارش تمرکز شما خصوصی می‌مونه و پاک می‌شه',
      'ok', 2800
    );
    if (!isBetaBuild && config.community?.enabled) window.studyfaAPI.communitySyncNow(true).catch(() => {});
  });
  $('optCommEnabled').addEventListener('change', async (e) => {
    config.community = { ...(config.community || {}), enabled: e.target.checked, displayName: $('optCommName').value.trim() || social.userName || '' };
    await window.studyfaAPI.saveConfig(config);
    renderSettings();
    if (e.target.checked && (communityConfigured || config.community.endpointUrl)) {
      const r = await window.studyfaAPI.communitySyncNow(true);
      $('commStatusText').textContent = r?.message || '';
    }
  });
  $('commForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    config.community = { ...(config.community || {}), displayName: $('optCommName').value.trim() };
    await window.studyfaAPI.saveConfig(config);
    showStatus('نام نمایشی ذخیره شد', config.community.displayName || 'کاربر بدون نام', 'ok', 1800);
    renderSettings();
  });
  $('commSyncBtn').addEventListener('click', async () => {
    if (!config.community?.enabled) {
      showStatus('اول گزینه رضایت را روشن کن', 'تا آمار با اجازه خودت فرستاده شه', 'warn', 2400);
      return;
    }
    const r = await window.studyfaAPI.communitySyncNow(true);
    $('commStatusText').textContent = r?.message || '';
    showStatus(r?.ok ? 'آمار ارسال شد!' : 'ارسال نشد', r?.message || '', r?.ok ? 'ok' : 'warn', 2600);
    if (r?.ok && r.lastSentAt) { config.community.lastSentAt = r.lastSentAt; renderSettings(); }
  });
  function renderAdminUsers() {
    const list = $('adminUsersList');
    const cntEl = $('adminUsersCount');
    if (!list) return;
    list.innerHTML = '';
    const rows = Array.isArray(allBoard) ? allBoard : [];
    const abCount = rows.filter((r) => Boolean(r.isAbadi || String(r.counselor || '').includes('ابدی'))).length;
    if (cntEl) cntEl.textContent = `(${toFa(rows.length)} نفر • ${toFa(abCount)} ابدی)`;
    if (!rows.length) {
      list.innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">هنوز کاربری لود نشده — روی «تازه‌سازی» بزن</div>`;
      return;
    }
    for (const r of rows) {
      const isAb = Boolean(r.isAbadi || String(r.counselor || '').includes('ابدی'));
      const row = document.createElement('div');
      row.className = 'admin-user-row';
      const left = document.createElement('div');
      left.className = 'admin-user-left';
      left.appendChild(buildAvatar(r.displayName || 'کاربر', Boolean(r.isStudying), true));
      const copy = document.createElement('div');
      copy.className = 'admin-user-copy';
      const nm = document.createElement('strong');
      nm.textContent = r.displayName || 'کاربر';
      const sub = document.createElement('span');
      const upd = r.updatedAt ? String(r.updatedAt).slice(0, 21) : '—';
      sub.textContent = [
        `امروز ${shortDurFa(r.todayMinutes || 0)}`,
        r.streakDays ? `استریک ${toFa(r.streakDays)}` : '',
        r.leagueName || '',
        upd,
      ].filter(Boolean).join(' • ');
      copy.appendChild(nm); copy.appendChild(sub);
      left.appendChild(copy);
      const badges = document.createElement('div');
      badges.className = 'admin-user-badges';
      const role = document.createElement('span');
      role.className = `admin-role-tag${isAb ? '' : ' other'}`;
      role.textContent = isAb ? 'آقای ابدی' : 'سایر';
      badges.appendChild(role);
      const st = document.createElement('span');
      st.className = `status-tag${r.isStudying ? '' : ' offline'}`;
      if (r.isStudying) {
        st.style.cssText = 'color:var(--accent);background:var(--accent-bg);border:1px solid transparent;';
        st.textContent = 'آنلاین';
      } else {
        st.textContent = 'آفلاین';
      }
      badges.appendChild(st);
      row.appendChild(left); row.appendChild(badges);
      list.appendChild(row);
    }
  }
  if ($('adminRefreshUsersBtn')) $('adminRefreshUsersBtn').addEventListener('click', async () => {
    await loadDailyBoard(true);
    renderAdminUsers();
  });
  $('openAdminBtn').addEventListener('click', () => {
    $('adminPwInput').value = '';
    $('adminLoginForm').hidden = adminUnlocked;
    $('adminTools').hidden = !adminUnlocked;
    $('adminMsg').textContent = adminUnlocked ? 'مدیریت باز است (مخصوص Arshnous)' : 'خروجی PDF گزارش‌ها فقط مخصوص Arshnous است.';
    if (adminUnlocked) { renderAdminUsers(); renderAdminContest(); renderAdminClassEvents(); loadDailyBoard(true).then(() => { renderAdminUsers(); renderAdminContest(); renderAdminClassEvents(); }); }
    setMode('admin', { focus: !adminUnlocked });
  });
  $('adminBackBtn').addEventListener('click', () => setMode('settings'));
  $('adminLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await window.studyfaAPI.adminUnlock($('adminPwInput').value);
    $('adminPwInput').value = '';
    if (r?.ok) {
      adminUnlocked = true;
      $('adminLoginForm').hidden = true;
      $('adminTools').hidden = false;
      $('adminMsg').textContent = 'خوش اومدی Arshnous! ابزارهای مدیریت فعال شدند.';
      renderAdminUsers();
      renderAdminContest();
      renderAdminClassEvents();
      loadDailyBoard(true).then(() => { renderAdminUsers(); renderAdminContest(); });
      playChime('ok');
    } else {
      $('adminMsg').textContent = r?.message || 'رمز اشتباه است';
      playVoiceLine('error_generic');
    }
  });
  $('adminLockBtn').addEventListener('click', async () => {
    await window.studyfaAPI.adminLock();
    adminUnlocked = false;
    $('adminLoginForm').hidden = false;
    $('adminTools').hidden = true;
    $('adminMsg').textContent = 'پنل مدیریت قفل شد.';
  });
  async function runPdfExport(period, btnEl) {
    if (btnEl) btnEl.disabled = true;
    const r = await window.studyfaAPI.communityExportPdf(period);
    if (btnEl) btnEl.disabled = false;
    if (r?.ok) { playVoiceLine('pdf_ready'); showStatus('۲ گزارش PDF ساخته شد!', r.message || '', 'ok', 3000); }
    else { playVoiceLine('error_generic'); showStatus('ساخت PDF ناموفق بود', r?.message || '', 'warn', 4000); }
  }
  $('adminPdfBtn').addEventListener('click', () => runPdfExport('today', $('adminPdfBtn')));
  if ($('adminPdfYesterdayBtn')) $('adminPdfYesterdayBtn').addEventListener('click', () => runPdfExport('yesterday', $('adminPdfYesterdayBtn')));
  if ($('adminPdfWeekBtn')) $('adminPdfWeekBtn').addEventListener('click', () => runPdfExport('week', $('adminPdfWeekBtn')));
  if ($('adminPdfFocusBtn')) $('adminPdfFocusBtn').addEventListener('click', () => runPdfExport('focus', $('adminPdfFocusBtn')));
  if ($('adminBroadcastForm')) $('adminBroadcastForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const txt = $('adminBroadcastInput').value.trim();
    const r = await window.studyfaAPI.adminSetBroadcast(txt);
    if (r?.ok) {
      broadcastData = r.broadcast || { text: txt, updatedAt: '' };
      const bNorm = normalizeFa(broadcastData.text || txt);
      lastSeenBroadcastKey = bNorm;
      config.settings.lastSeenBroadcastText = bNorm;
      await window.studyfaAPI.saveConfig(config);
      renderBroadcast();
    renderCalReminderBanner();
    renderCosmosBanner();
    renderWolfEvent();
      showStatus(txt ? 'پیام برای همه دانش‌آموزان ارسال شد!' : 'پیام پاک شد', '', 'ok', 2400);
    } else showStatus('ارسال پیام انجام نشد', r?.message || '', 'warn', 3600);
  });
  if ($('adminBroadcastClearBtn')) $('adminBroadcastClearBtn').addEventListener('click', async () => {
    $('adminBroadcastInput').value = '';
    const r = await window.studyfaAPI.adminSetBroadcast('');
    if (r?.ok) {
      broadcastData = { text: '', updatedAt: '' };
      lastSeenBroadcastKey = '';
      config.settings.lastSeenBroadcastText = '';
      await window.studyfaAPI.saveConfig(config);
      renderBroadcast();
    renderCalReminderBanner();
    renderCosmosBanner();
    renderWolfEvent();
      showStatus('پیام روزانه پاک شد', '', 'ok', 1800);
    }
    else showStatus('پاک کردن انجام نشد', r?.message || '', 'warn', 3200);
  });
  if ($('adminCopyContestBtn')) $('adminCopyContestBtn').addEventListener('click', async () => {
    const txt = buildContestAnnouncementText();
    await window.studyfaAPI.copyText(txt);
    showStatus('متن اعلان مسابقه کپی شد!', 'می‌تونی مستقیم توی گروه تلگرام یا واتساپ بفرستی', 'ok', 2800);
  });
  if ($('adminCopyWolfBtn')) $('adminCopyWolfBtn').addEventListener('click', async () => {
    await window.studyfaAPI.copyText(buildWolfAnnouncementText());
    showStatus('متن انفجاری «ولف کات کارگر» کپی شد! 🐺', 'بفرستش تو گروه کلاس آقای ابدی!', 'ok', 2800);
  });
  $('adminCleanBtn').addEventListener('click', async () => {
    $('adminCleanBtn').disabled = true;
    const r = await window.studyfaAPI.adminCleanupTest();
    $('adminCleanBtn').disabled = false;
    if (r?.ok) {
      loadDailyBoard(false);
      showStatus('ردیف‌های تست پاک شدند', `${r.removedUsers || 0} ردیف از Users`, 'ok', 2800);
    } else {
      showStatus('پاک‌سازی انجام نشد', r?.message || '', 'warn', 3400);
    }
  });
  $('commCounselorBtn').addEventListener('click', () => setMode('counselor', { focus: true }));
  $('cnsNoBtn').addEventListener('click', async () => {
    config.community = { ...(config.community || {}), counselorCheckDone: true, counselorPolicyVersion: 1, isAbadiStudent: false, enabled: !isBetaBuild };
    await window.studyfaAPI.saveConfig(config);
    if (!isBetaBuild) window.studyfaAPI.communitySyncNow(true);
    if (!config.onboardingDone || Number(config.onboardingVersion || 0) < 3) { acadSlide = 0; setMode('onboarding', { focus: true }); }
    else setMode('hub', { focus: true });
  });
  $('cnsYesBtn').addEventListener('click', () => {
    $('cnsChoiceRow').hidden = true;
    $('cnsNameForm').hidden = false;
    setTimeout(() => $('cnsNameInput').focus(), 40);
    playVoiceLine('ask_student_name');
  });
  $('cnsNameForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nm = $('cnsNameInput').value.trim();
    if (nm.length < 2) { $('cnsNameInput').focus(); return; }
    config.community = { ...(config.community || {}), counselorCheckDone: true, counselorPolicyVersion: 1, isAbadiStudent: true, displayName: nm, enabled: !isBetaBuild };
    await window.studyfaAPI.saveConfig(config);
    // Instant non-blocking UI transition (sync runs smoothly in background — skipped safely in BETA!)
    if (!config.onboardingDone || Number(config.onboardingVersion || 0) < 3) { acadSlide = 0; setMode('onboarding', { focus: true }); }
    else showStatus('ثبت شد!', isBetaBuild ? `${nm} (فقط لوکال در بتا — شیت واقعی تغییر نکرد)` : `${nm} به لیگ کلاسی آقای ابدی اضافه شد`, 'ok', 2400);
    if (!isBetaBuild) window.studyfaAPI.communitySyncNow(true).then(() => loadDailyBoard(true)).catch(() => {});
  });
  $('updForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = $('updRepoInput').value.trim();
    if (!val.includes('/')) return;
    const [owner, repo] = val.split('/');
    await window.studyfaAPI.updateSaveFeed({ provider: 'github', owner: owner.trim(), repo: repo.trim() });
    showStatus('مخزن آپدیت ذخیره شد', `${owner}/${repo}`, 'ok', 2200);
  });
  $('updCheckBtn').addEventListener('click', async () => {
    updateStatus = await window.studyfaAPI.updateCheck();
    renderSettings();
  });
  $('updInstallBtn').addEventListener('click', () => window.studyfaAPI.updateInstall());
  $('copyExtBtn').addEventListener('click', async () => { await window.studyfaAPI.copyText(extDir); showStatus('مسیر افزونه کپی شد', '', 'ok', 2000); });
  $('openExtBtn').addEventListener('click', () => window.studyfaAPI.openExtFolder());
  $('copyCreatorBtn').addEventListener('click', async () => { await window.studyfaAPI.copyText('@Arshnous'); showStatus('@Arshnous کپی شد', '', 'ok', 1800); });
  $('replayAcadBtn').addEventListener('click', () => { acadSlide = 0; setMode('onboarding'); });
  $('inspectBtn').addEventListener('click', async () => {
    const r = await window.studyfaAPI.studyfaAction({ action: 'inspect' });
    await window.studyfaAPI.copyText(JSON.stringify(r, null, 2));
    showStatus('گزارش فنی کپی شد', '', 'ok', 2200);
  });
  $('quitBtn').addEventListener('click', () => window.studyfaAPI.quitApp());

  $('updModalInstallBtn').addEventListener('click', () => window.studyfaAPI.updateInstall());
  $('updModalRetryBtn').addEventListener('click', async () => {
    $('updModalRetryBtn').hidden = true;
    $('updModalDesc').textContent = 'در حال بررسی مجدد سرور آپدیت…';
    await window.studyfaAPI.updateCheck();
  });

  function applyMandatoryUpdate(s) {
    if (!s) return;
    if (s.state === 'downloading' || s.state === 'ready' || (updateBlocking && s.state === 'error')) {
      updateBlocking = true;
      const ver = s.availableVersion ? `v${s.availableVersion}` : 'جدید';
      $('updModalTitle').textContent = s.state === 'ready'
        ? `نسخه ${ver} آماده نصب است!`
        : s.state === 'error'
        ? 'خطا در دریافت آپدیت اجباری'
        : `در حال دریافت آپدیت اجباری (${ver})…`;
      const pct = Math.max(4, Math.min(100, Number(s.progress || 0)));
      $('updModalFill').style.width = `${s.state === 'ready' ? 100 : pct}%`;
      $('updModalDesc').textContent = s.state === 'ready'
        ? 'روی دکمه زیر بزن — بی‌سروصدا در ۲ ثانیه نصب و ریستارت می‌شه.'
        : s.state === 'error'
        ? (s.message || 'اتصال اینترنت را بررسی کن و دوباره تلاش کن.')
        : `${toFa(pct)}٪ دریافت شده — برای ادامه استفاده لطفاً منتظر بمون.`;
      $('updModalInstallBtn').hidden = s.state !== 'ready';
      $('updModalRetryBtn').hidden = s.state !== 'error';
      setMode('update', { focus: true });
      if (s.state === 'downloading' && !updateStartPlayed) {
        updateStartPlayed = true;
        playVoiceLine('update_start');
      }
      if (s.state === 'ready' && !updateReadyPlayed) {
        updateReadyPlayed = true;
        playVoiceLine('update_ready');
      }
    }
  }

  document.addEventListener('keydown', (e) => {
    if (updateBlocking) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if ($('cmdPaletteOverlay')?.hidden) openCmdPalette();
      else closeCmdPalette();
      return;
    }
    if (!$('cmdPaletteOverlay')?.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); closeCmdPalette(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); moveCmdPalSelection(1); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); moveCmdPalSelection(-1); return; }
      if (e.key === 'Enter') { e.preventDefault(); runSelectedCmdPalItem(); return; }
      return;
    }
    if (mode === 'quiz' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flipQuizCard(); return; }
      if (e.key === '1' && quizFlipped) { e.preventDefault(); gradeQuizCard(false); return; }
      if (e.key === '2' && quizFlipped) { e.preventDefault(); gradeQuizCard(true); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); skipQuizCard(); return; }
    }
    if (e.key === 'Escape') {
      if (updateBlocking) return;
      if (document.querySelector('.cos-warp-stage')) { window.CosmosSeason?.abortWarp?.(); return; }
      if (cosmosModalOpen || ($('cosmosModal') && !$('cosmosModal').hidden)) { closeCosmosModal(); return; }
      if (broadcastModalOpen || ($('broadcastModal') && !$('broadcastModal').hidden)) { closeBroadcastModal(false); return; }
      if (document.querySelector('dialog[open]')) { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); return; }
      if (document.querySelector('.syl-cine-stage')) { window.SyllabusIslands?.abortCinematic?.(); return; }
      if ($('lessonCtxMenu') && !$('lessonCtxMenu').hidden) { closeLessonCtx(); return; }
      if (isListening) stopRecording(false);
      else if (['settings', 'ask', 'summary', 'podium', 'admin', 'petprize', 'quiz', 'bulletin'].includes(mode)) {
        if (mode === 'quiz' || mode === 'bulletin') activeTab = 'park';
        setMode('hub');
      }
      else if (mode !== 'onboarding') collapse();
    }
  });

  // IPC Subscriptions
  window.studyfaAPI.onStudyfaState(({ state, social: soc, stats: st }) => {
    if (state) {
      liveState = state;
      syncLiveTimerAnchor(liveState);
    }
    if (soc) social = soc;
    if (st) stats = st;
    renderPills();
    if (mode === 'idle' && (liveState.timerRunning || liveState.timerPaused)) setMode('timer');
    else if (mode === 'timer' && !liveState.timerRunning && !liveState.timerPaused) setMode('idle');
    else if (mode === 'hub') renderHub({ lightTick: true });
  });
  window.studyfaAPI.onFocusGuardAlert((ctx) => {
    guardContext = ctx;
    $('guardTitle').textContent = `الان داری «${ctx.lesson}» می‌خونیا!`;
    $('guardDesc').textContent = `مطمئنی می‌خوای تایمر رو استپ کنی و بری سراغ ${ctx.procName}؟`;
    setMode('guard');
    playChime('alert');
    playVoiceLine('guard');
  });
  window.studyfaAPI.onIslandAlert((a) => {
    if (a.type === 'verification') {
      showStatus(a.title, a.desc, 'warn', 0, 'بریم استادیفا جواب بدیم!', () => window.studyfaAPI.showStudyfa(), true, 'verification');
      if (Date.now() - lastVerifyVoiceAt > 20000) {
        lastVerifyVoiceAt = Date.now();
        playVoiceLine('math_verify');
      }
    } else if (a.type === 'verification_clear') {
      if (mode === 'status' && stickyAlertKind === 'verification') collapse();
    } else if (a.type === 'break') {
      showStatus(a.title, a.desc, 'ok', 0, 'مکث و استراحت', () => perform('pause_timer'), true, 'break');
      playVoiceLine('pomodoro_done');
    }
  });
  window.studyfaAPI.onIslandCommand((c) => {
    if (!c || updateBlocking) return;
    if (c.type === 'toggle') (mode === 'idle' || mode === 'timer') ? (setMode('hub', { focus: true }), playChime('open'), (!welcomePlayed && (welcomePlayed = true, playVoiceLine('welcome')))) : collapse();
    else if (c.type === 'open') { setMode('hub', { focus: true }); playChime('open'); if (!welcomePlayed) { welcomePlayed = true; playVoiceLine('welcome'); } }
    else if (c.type === 'voice') startListening('command');
    else if (c.type === 'settings') setMode('settings');
    else if (c.type === 'collapse') collapse();
  });
  window.studyfaAPI.onConfigUpdated((c) => { config = c; if (mode === 'hub') renderHub(); });
  window.studyfaAPI.onVoiceDownloadProgress((p) => {
    const prog = typeof p === 'number'
      ? { pct: p, gotMb: Math.round((p / 100) * 57), totalMb: 57, variant: 'base' }
      : p;
    voiceStatus = {
      ...voiceStatus,
      downloading: true,
      downloadVariant: prog.variant || voiceStatus?.downloadVariant || 'base',
      downloadProgress: prog.pct,
      downloadGotMb: prog.gotMb,
      downloadTotalMb: prog.totalMb,
      downloadSpeedMbps: prog.speedMbps ?? 0,
      downloadEtaSec: prog.etaSec ?? null,
      downloadRetryNote: prog.retryNote || '',
      downloadError: null,
    };
    renderVoiceUI(prog);
  });
  window.studyfaAPI.onUpdateStatus((s) => {
    updateStatus = s;
    if (mode === 'settings' && !updateBlocking) renderSettings();
    applyMandatoryUpdate(s);
  });

  // -------------------------------------------------------------------------
  // Iranian Jalali Calendar Tab (Two-Column Split + Study Heatmap + Shared Class Events)
  // -------------------------------------------------------------------------
  function calObj() { return window.IranCalendar || null; }

  function calFmtDur(sec) {
    const m = Math.max(0, Math.round((Number(sec) || 0) / 60));
    if (m <= 0) return '۰ دقیقه';
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (h > 0 && r > 0) return `${toFa(h)} ساعت و ${toFa(r)} دقیقه`;
    if (h > 0) return `${toFa(h)} ساعت`;
    return `${toFa(r)} دقیقه`;
  }

  function calRelDaysLabel(diff) {
    if (diff === 0) return 'امروز';
    if (diff === 1) return 'فردا';
    if (diff === -1) return 'دیروز';
    if (diff > 1) return `${toFa(diff)} روز دیگه`;
    return `${toFa(Math.abs(diff))} روز پیش`;
  }

  function ensureCalInit() {
    const IC = calObj();
    if (!IC) return false;
    if (!calSelectedIso || !/^\d{4}-\d{2}-\d{2}$/.test(calSelectedIso)) {
      calSelectedIso = IC.getTehranTodayIso();
      const j = IC.isoToJalali(calSelectedIso);
      if (j) { calViewJy = j.jy; calViewJm = j.jm; }
    }
    return true;
  }

  function getMergedCalendarEvents() {
    const list = [];
    // Personal offline events
    for (const ev of (calendarState.events || [])) {
      list.push({ ...ev, source: 'personal' });
    }
    // Mr. Abadi pinned class events (only for students / admin preview)
    if (config.community?.isAbadiStudent || adminUnlocked) {
      for (const ev of (sharedClassEvents || [])) {
        list.push({
          id: ev.id || `cls-${ev.date}-${ev.title}`,
          date: ev.date,
          title: ev.title,
          type: ev.type || 'exam',
          lesson: '',
          time: ev.time || '',
          note: ev.note || '',
          done: false,
          source: 'shared',
        });
      }
    }
    // Auto-linked Konkoor / Main exam date from Settings (no duplicate entry needed!)
    const exDate = String(config.settings?.examDate || '').trim().slice(0, 10);
    const exTitle = String(config.settings?.examTitle || 'کنکور').trim() || 'کنکور';
    if (/^\d{4}-\d{2}-\d{2}$/.test(exDate)) {
      const already = list.some((e) => e.date === exDate && e.title === exTitle);
      if (!already) {
        list.push({
          id: '__konkoor_auto__',
          date: exDate,
          title: exTitle,
          type: 'mock',
          lesson: '',
          time: '',
          note: 'متصل به تنظیمات آزمون اصلی',
          done: false,
          source: 'auto',
        });
      }
    }
    return list;
  }

  function calMatchesFilterAndSearch(ev) {
    if (calFilter === 'exam' && ev.type !== 'exam' && ev.type !== 'mock') return false;
    if (calFilter === 'study' && ev.type !== 'study') return false;
    if (calFilter === 'deadline' && ev.type !== 'deadline') return false;
    const q = normalizeFa(calSearch || '');
    if (q) {
      const hay = normalizeFa([ev.title, ev.lesson, ev.note].join(' '));
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function populateCalLessons(keepVal = '') {
    const sel = $('calLessonSel');
    if (!sel) return;
    const cur = keepVal || sel.value || '';
    const list = Array.from(new Set((config.lessons || []).map((x) => String(x || '').trim()).filter(Boolean)));
    sel.innerHTML = '';
    const def = document.createElement('option');
    def.value = '';
    def.textContent = 'درس (اختیاری)';
    sel.appendChild(def);
    for (const l of list) {
      const o = document.createElement('option');
      o.value = l;
      o.textContent = l;
      sel.appendChild(o);
    }
    if (cur && !list.includes(cur)) {
      const extra = document.createElement('option');
      extra.value = cur;
      extra.textContent = cur;
      sel.appendChild(extra);
    }
    sel.value = cur;
  }

  async function persistCalendarState() {
    const res = await window.studyfaAPI.saveCalendarState?.(calendarState);
    if (res?.calendarState) calendarState = { ...calendarState, ...res.calendarState };
  }

  function renderCalReminderBanner() {
    const box = $('calReminderBanner');
    const IC = calObj();
    if (!box || !IC) return;
    if (calendarState.showReminders === false) { box.hidden = true; return; }
    const today = IC.getTehranTodayIso();
    if (calendarState.dismissedReminderDate === today) { box.hidden = true; return; }
    const tomorrow = IC.addDaysIso(today, 1);
    const items = getMergedCalendarEvents()
      .filter((ev) => (ev.date === today || ev.date === tomorrow) && !ev.done && (ev.type === 'exam' || ev.type === 'mock' || ev.type === 'deadline' || ev.source === 'shared'))
      .sort((a, b) => (a.date === b.date ? (a.source === 'shared' ? -1 : 1) : a.date.localeCompare(b.date)));
    if (!items.length) { box.hidden = true; return; }
    const top = items[0];
    const tInfo = IC.EVENT_TYPES[top.type] || IC.EVENT_TYPES.exam;
    const whenTxt = top.date === today ? 'امروز' : 'فردا';
    $('calReminderTitle').textContent = `${tInfo.icon} ${whenTxt}: ${top.title}${top.source === 'shared' ? ' (آقای ابدی)' : ''}`;
    const extra = items.length > 1 ? ` • و ${toFa(items.length - 1)} مورد نزدیک دیگر` : '';
    $('calReminderSub').textContent = [top.time ? `ساعت ${toFa(top.time)}` : '', top.note || IC.formatJalaliShort(top.date)].filter(Boolean).join(' • ') + extra;
    box.dataset.jumpIso = top.date;
    box.hidden = false;
    if (typeof syncSmartDock === 'function') syncSmartDock();
  }

  function calSelectDay(iso, syncMonth = false) {
    const IC = calObj();
    if (!IC || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    calSelectedIso = iso;
    if (syncMonth) {
      const j = IC.isoToJalali(iso);
      if (j) { calViewJy = j.jy; calViewJm = j.jm; }
    }
    renderCalendarTab();
  }

  function setCalComposerOpen(open) {
    calComposerOpen = Boolean(open);
    const extras = $('calAddExtras');
    const form = $('calAddForm');
    if (extras) extras.hidden = !calComposerOpen;
    if (form) form.classList.toggle('is-open', calComposerOpen);
    if ($('calEditCancelBtn')) $('calEditCancelBtn').hidden = !calComposerOpen && !calEditingId;
  }

  function calResetForm() {
    calEditingId = '';
    if ($('calTitleInput')) $('calTitleInput').value = '';
    if ($('calTimeInput')) $('calTimeInput').value = '';
    if ($('calNoteInput')) $('calNoteInput').value = '';
    if ($('calRepeatSel')) { $('calRepeatSel').value = 'none'; $('calRepeatSel').disabled = false; }
    if ($('calAddSubmitBtn')) $('calAddSubmitBtn').textContent = '+ افزودن';
    setCalComposerOpen(false);
  }

  function buildCalEventRow(ev, opts = {}) {
    const IC = calObj();
    const meta = IC.EVENT_TYPES[ev.type] || IC.EVENT_TYPES.note;
    const evColor = ev.source === 'shared' ? '#b48a34' : (ev.type === 'exam' ? '#c84b5c' : meta.color);
    const row = document.createElement('div');
    row.className = `cal-ev-row${ev.source === 'shared' ? ' is-shared' : ''}${ev.done ? ' is-done' : ''}${opts.compact ? ' is-compact' : ''}`;
    row.style.setProperty('--ev-col', evColor);

    if (!opts.compact) {
      const ico = document.createElement('div');
      ico.className = 'cal-eico';
      ico.textContent = ev.source === 'shared' ? '📌' : meta.icon;
      row.appendChild(ico);
    }

    if (ev.source === 'personal' && (ev.type === 'deadline' || ev.type === 'study' || ev.type === 'exam')) {
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'cal-ev-chk';
      chk.checked = Boolean(ev.done);
      chk.title = ev.done ? 'علامت‌زدن به‌عنوان انجام‌نشده' : 'انجام شد';
      chk.addEventListener('click', (e) => e.stopPropagation());
      chk.addEventListener('change', async () => {
        const tgt = calendarState.events.find((x) => x.id === ev.id);
        if (tgt) tgt.done = chk.checked;
        await persistCalendarState();
        renderCalReminderBanner();
        renderCalendarTab();
      });
      row.appendChild(chk);
    }

    const body = document.createElement('div');
    body.className = 'cal-ev-body';
    const titleRow = document.createElement('div');
    titleRow.className = 'cal-ev-title-row';
    const ttl = document.createElement('span');
    ttl.className = 'cal-ev-title';
    ttl.textContent = opts.compact ? `${ev.source === 'shared' ? '📌' : meta.icon} ${ev.title}` : ev.title;
    titleRow.appendChild(ttl);
    if (ev.source === 'shared') {
      const st = document.createElement('span');
      st.className = 'cal-ev-shared-tag';
      st.textContent = 'آقای ابدی';
      titleRow.appendChild(st);
    } else if (ev.source === 'auto') {
      const st = document.createElement('span');
      st.className = 'cal-ev-shared-tag';
      st.textContent = 'اصلی';
      titleRow.appendChild(st);
    }
    body.appendChild(titleRow);

    const metaBits = [];
    if (ev.source === 'shared') metaBits.push('اضافه‌شده توسط آقای ابدی برای کل کلاس');
    else metaBits.push(meta.label);
    if (ev.lesson) metaBits.push(ev.lesson);
    if (ev.time) metaBits.push(`ساعت ${toFa(ev.time)}`);
    if (opts.showDate) metaBits.push(IC.formatJalaliShort(ev.date));
    if (ev.note && !opts.compact) metaBits.push(ev.note);
    const metaEl = document.createElement('div');
    metaEl.className = 'cal-ev-meta';
    metaEl.textContent = metaBits.join(' • ');
    body.appendChild(metaEl);

    if (ev.note && opts.compact) {
      const noteEl = document.createElement('div');
      noteEl.className = 'cal-ev-note';
      noteEl.textContent = ev.note;
      body.appendChild(noteEl);
    }
    row.appendChild(body);

    const acts = document.createElement('div');
    acts.className = 'cal-ev-acts';

    const quizDeckKey = IC.detectQuizDeckForText(`${ev.title} ${ev.lesson}`);
    if (quizDeckKey) {
      const qb = document.createElement('button');
      qb.type = 'button';
      qb.className = 'cal-act-pill quiz';
      qb.textContent = 'مرور سریع ⚡';
      qb.title = 'باز کردن فلش‌کارت این درس';
      qb.addEventListener('click', (e) => {
        e.stopPropagation();
        startQuizRound(quizDeckKey, 'all', false);
      });
      acts.appendChild(qb);
    }

    const todayIso = IC.getTehranTodayIso();
    if (ev.type === 'study' && ev.lesson && ev.date === todayIso && !ev.done) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'cal-act-pill start';
      sb.textContent = 'شروع تایمر ▶';
      sb.title = `شروع تایمر ${ev.lesson}`;
      sb.addEventListener('click', (e) => {
        e.stopPropagation();
        selectOrStartLesson(ev.lesson);
      });
      acts.appendChild(sb);
    }

    if (ev.source === 'personal' && !opts.compact) {
      const tools = document.createElement('div');
      tools.className = 'cal-ev-tools';
      const eb = document.createElement('button');
      eb.type = 'button';
      eb.className = 'cal-ico-x';
      eb.textContent = '✎';
      eb.title = 'ویرایش';
      eb.addEventListener('click', (e) => {
        e.stopPropagation();
        calEditingId = ev.id;
        calActiveType = ev.type || 'exam';
        document.querySelectorAll('#calTypeRow .cal-type-btn').forEach((b) => b.classList.toggle('active', b.dataset.ctype === calActiveType));
        if ($('calTitleInput')) $('calTitleInput').value = ev.title || '';
        populateCalLessons(ev.lesson || '');
        if ($('calTimeInput')) $('calTimeInput').value = ev.time || '';
        if ($('calNoteInput')) $('calNoteInput').value = ev.note || '';
        if ($('calRepeatSel')) { $('calRepeatSel').value = 'none'; $('calRepeatSel').disabled = true; }
        if ($('calAddSubmitBtn')) $('calAddSubmitBtn').textContent = 'ذخیره';
        setCalComposerOpen(true);
        $('calTitleInput')?.focus();
      });
      tools.appendChild(eb);

      const db = document.createElement('button');
      db.type = 'button';
      db.className = 'cal-ico-x del';
      db.textContent = '🗑';
      db.title = 'حذف';
      db.addEventListener('click', async (e) => {
        e.stopPropagation();
        calendarState.events = calendarState.events.filter((x) => x.id !== ev.id);
        if (calEditingId === ev.id) calResetForm();
        await persistCalendarState();
        renderCalReminderBanner();
        renderCalendarTab();
      });
      tools.appendChild(db);
      acts.appendChild(tools);
    }

    if (acts.children.length) row.appendChild(acts);
    return row;
  }

  function renderCalWeekRibbon(IC, todayIso, byDate) {
    const rib = $('calWeekRibbon');
    if (!rib) return;
    rib.innerHTML = '';
    const selWd = IC.getIsoWeekday(calSelectedIso); // Sat=0 .. Fri=6
    const weekStartIso = IC.addDaysIso(calSelectedIso, -selWd);
    for (let i = 0; i < 7; i++) {
      const iso = IC.addDaysIso(weekStartIso, i);
      const j = IC.isoToJalali(iso);
      if (!j) continue;
      const info = IC.getDayInfo(j.jy, j.jm, j.jd);
      const evs = (byDate.get(iso) || []).slice().sort((a, b) => (a.source === 'shared' ? -1 : 1));
      const showOcc = calendarState.showOccasions !== false;
      const isHol = info.isFriday || (showOcc && info.isHoliday);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cal-wday${iso === calSelectedIso ? ' is-active' : ''}${iso === todayIso ? ' is-today' : ''}${isHol ? ' is-holiday' : ''}`;
      btn.title = IC.formatJalaliFull(iso);

      const wk = document.createElement('small');
      wk.textContent = IC.WEEKDAYS_FULL[i];
      const num = document.createElement('b');
      num.textContent = toFa(j.jd);
      const dots = document.createElement('div');
      dots.className = 'cal-wd-dots';
      evs.slice(0, 3).forEach((ev) => {
        const d = document.createElement('i');
        d.style.background = ev.source === 'shared' ? '#b48a34' : (ev.type === 'exam' ? '#c84b5c' : (IC.EVENT_TYPES[ev.type]?.color || '#4f8f76'));
        dots.appendChild(d);
      });
      btn.appendChild(wk);
      btn.appendChild(num);
      btn.appendChild(dots);
      btn.addEventListener('click', () => calSelectDay(iso, true));
      rib.appendChild(btn);
    }
  }

  function renderCalRadar(IC, todayIso, allEvents) {
    const listEl = $('calRadarList');
    const badgeEl = $('calRadarBadge');
    if (!listEl) return;

    const konkurEv = allEvents.find((ev) => !ev.done && ev.date >= todayIso && /کنکور/.test(ev.title));
    const upcoming = allEvents
      .filter((ev) => !ev.done && ev.date >= todayIso && !/کنکور/.test(ev.title) && (ev.type === 'exam' || ev.type === 'mock' || ev.type === 'deadline' || ev.source === 'shared'))
      .sort((a, b) => a.date.localeCompare(b.date) || (a.source === 'shared' ? -1 : 1))
      .slice(0, 4);

    if (badgeEl) {
      if (konkurEv) {
        badgeEl.textContent = `کنکور ${toFa(IC.diffDaysIso(todayIso, konkurEv.date))} روز`;
      } else {
        badgeEl.textContent = upcoming.length ? `${toFa(upcoming.length)} نزدیک` : 'آزاد';
      }
    }

    listEl.innerHTML = '';
    if (!upcoming.length) {
      const em = document.createElement('div');
      em.className = 'cal-radar-empty';
      em.textContent = 'امتحان یا رویداد نزدیکی ثبت نشده ✨';
      listEl.appendChild(em);
      return;
    }

    for (const ev of upcoming) {
      const diff = IC.diffDaysIso(todayIso, ev.date);
      const meta = IC.EVENT_TYPES[ev.type] || IC.EVENT_TYPES.exam;
      const col = ev.source === 'shared' ? '#b48a34' : (ev.type === 'exam' ? '#c84b5c' : meta.color);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cal-rad-row${ev.date === calSelectedIso ? ' is-selected' : ''}`;
      btn.style.setProperty('--ev-col', col);

      const dot = document.createElement('i');
      const copy = document.createElement('div');
      const st = document.createElement('strong');
      st.textContent = ev.title;
      const sub = document.createElement('small');
      sub.textContent = [IC.formatJalaliShort(ev.date), ev.time ? toFa(ev.time) : (ev.source === 'shared' ? 'آقای ابدی' : meta.label)].filter(Boolean).join(' • ');
      copy.appendChild(st);
      copy.appendChild(sub);

      const tag = document.createElement('span');
      tag.className = 'cal-rad-tag';
      tag.textContent = diff === 0 ? 'امروز' : diff === 1 ? 'فردا' : `${toFa(diff)} روز`;

      btn.appendChild(dot);
      btn.appendChild(copy);
      btn.appendChild(tag);
      btn.addEventListener('click', () => calSelectDay(ev.date, true));
      listEl.appendChild(btn);
    }
  }

  function renderCalendarTab() {
    const IC = calObj();
    if (!IC || !ensureCalInit()) return;
    const todayIso = IC.getTehranTodayIso();
    const allEvents = getMergedCalendarEvents();
    const filteredEvents = allEvents.filter(calMatchesFilterAndSearch);

    // 1. Legacy strip hidden inside Chronos (kept populated for safety/accessibility)
    const upEl = $('calUpcomingStrip');
    if (upEl) upEl.hidden = true;

    // 2. Toolbar states
    document.querySelectorAll('#calViewSwitch .park-sw').forEach((b) => b.classList.toggle('active', b.dataset.calview === calViewMode));
    document.querySelectorAll('#calFilterChips .cal-chip').forEach((b) => b.classList.toggle('active', b.dataset.cfilter === calFilter));
    if ($('calOccasionsBtn')) $('calOccasionsBtn').classList.toggle('active', calendarState.showOccasions !== false);
    if ($('calViewBadgeLbl')) {
      const fMap = { all: '', exam: ' • امتحان', study: ' • مطالعه', deadline: ' • تکلیف' };
      $('calViewBadgeLbl').textContent = `نمایش: ${calViewMode === 'agenda' ? '۷ روز' : 'نوار هفته'}${fMap[calFilter] || ''}`;
    }
    if ($('calToolsBar')) $('calToolsBar').hidden = !calToolsOpen;
    if ($('calFilterToggleBtn')) $('calFilterToggleBtn').classList.toggle('active', calToolsOpen || calFilter !== 'all' || Boolean(calSearch));

    // Toggle main stage between Selected-Day Agenda and 7-Day Overview
    if ($('calMonthWrap')) $('calMonthWrap').hidden = false; // Mini-month ALWAYS visible in Chronos!
    if ($('calAgendaWrap')) $('calAgendaWrap').hidden = calViewMode !== 'agenda';
    if ($('calEventsList')) $('calEventsList').hidden = calViewMode === 'agenda';
    if ($('calStudyCard')) $('calStudyCard').hidden = calViewMode === 'agenda';

    // Index filtered events by ISO date
    const byDate = new Map();
    for (const ev of filteredEvents) {
      if (!byDate.has(ev.date)) byDate.set(ev.date, []);
      byDate.get(ev.date).push(ev);
    }

    // 3. Borderless Mini-Month (always visible on the right rail!)
    if ($('calMonthTitle')) $('calMonthTitle').textContent = `${IC.MONTH_NAMES[calViewJm - 1]} ${toFa(calViewJy)}`;
    if ($('calMonthGreg')) $('calMonthGreg').textContent = IC.getMonthGregRange(calViewJy, calViewJm);

    const wdEl = $('calWeekdays');
    if (wdEl && !wdEl.children.length) {
      IC.WEEKDAYS_SHORT.forEach((lbl, idx) => {
        const sp = document.createElement('div');
        sp.className = `cal-wd${idx === 6 ? ' fri' : ''}`;
        sp.textContent = lbl;
        wdEl.appendChild(sp);
      });
    }

    const grid = $('calGrid');
    if (grid) {
      grid.innerHTML = '';
      const firstWd = IC.getJalaliWeekday(calViewJy, calViewJm, 1);
      const daysInMonth = IC.jalaliMonthLength(calViewJy, calViewJm);
      const prevJm = calViewJm === 1 ? 12 : calViewJm - 1;
      const prevJy = calViewJm === 1 ? calViewJy - 1 : calViewJy;
      const prevLen = IC.jalaliMonthLength(prevJy, prevJm);
      const nextJm = calViewJm === 12 ? 1 : calViewJm + 1;
      const nextJy = calViewJm === 12 ? calViewJy + 1 : calViewJy;
      const totalCells = firstWd + daysInMonth > 35 ? 42 : 35;

      for (let i = 0; i < totalCells; i++) {
        let jy = calViewJy, jm = calViewJm, jd = 1, isOut = false;
        if (i < firstWd) {
          jy = prevJy; jm = prevJm; jd = prevLen - firstWd + i + 1; isOut = true;
        } else if (i >= firstWd + daysInMonth) {
          jy = nextJy; jm = nextJm; jd = i - (firstWd + daysInMonth) + 1; isOut = true;
        } else {
          jd = i - firstWd + 1;
        }
        const info = IC.getDayInfo(jy, jm, jd);
        const cellEvs = byDate.get(info.iso) || [];
        const hSec = info.iso === todayIso
          ? Math.max(Number(studyHistory[info.iso]?.seconds) || 0, Number(stats?.totalSeconds) || 0)
          : (Number(studyHistory[info.iso]?.seconds) || 0);
        const hMin = Math.floor(hSec / 60);
        const heatCls = hMin >= 240 ? ' is-heat-3' : hMin >= 90 ? ' is-heat-2' : hMin >= 20 ? ' is-heat-1' : '';
        const showOcc = calendarState.showOccasions !== false;
        const isHol = info.isFriday || (showOcc && info.isHoliday);
        const dimmed = Boolean((calSearch || calFilter !== 'all') && !cellEvs.length && !isOut);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cal-cell${isOut ? ' is-out' : ''}${heatCls}${isHol ? ' is-holiday' : ''}${info.iso === todayIso ? ' is-today' : ''}${info.iso === calSelectedIso ? ' is-selected' : ''}${dimmed ? ' is-dimmed' : ''}`;
        const tipParts = [IC.formatJalaliFull(info.iso)];
        if (showOcc && info.labels.length) tipParts.push(info.labels.map((l) => l.text).join(' • '));
        if (hMin > 0) tipParts.push(`مطالعه: ${calFmtDur(hSec)}`);
        btn.title = tipParts.join(' — ');

        const num = document.createElement('span');
        num.className = 'cal-day-num';
        num.textContent = toFa(jd);
        btn.appendChild(num);

        if (cellEvs.length) {
          const sorted = cellEvs.slice().sort((a, b) => (a.source === 'shared' ? -1 : b.source === 'shared' ? 1 : 0));
          const topEv = sorted[0];
          const dot = document.createElement('i');
          dot.className = topEv.source === 'shared' ? 'cal-dot pin' : 'cal-dot';
          dot.style.background = topEv.source === 'shared' ? '#b48a34' : (topEv.type === 'exam' ? '#c84b5c' : (IC.EVENT_TYPES[topEv.type] || IC.EVENT_TYPES.note).color);
          btn.appendChild(dot);
        } else if (showOcc && info.labels.length) {
          const od = document.createElement('i');
          od.className = info.labels.some((x) => x.kind === 'holiday') ? 'cal-dot is-hol-dot' : 'cal-dot is-occ-dot';
          btn.appendChild(od);
        }
        btn.addEventListener('click', () => calSelectDay(info.iso, isOut));
        grid.appendChild(btn);
      }
    }

    // 4. Right Rail Exam Radar + Main Stage 7-Day Week Ribbon
    renderCalRadar(IC, todayIso, allEvents);
    renderCalWeekRibbon(IC, todayIso, byDate);

    // 5. 7-Day Agenda Mode (when switched inside tools menu)
    if (calViewMode === 'agenda') {
      const agEl = $('calAgendaList');
      if (agEl) {
        agEl.innerHTML = '';
        let totalItems = 0;
        for (let d = 0; d < 7; d++) {
          const iso = IC.addDaysIso(todayIso, d);
          const j = IC.isoToJalali(iso);
          const info = j ? IC.getDayInfo(j.jy, j.jm, j.jd) : null;
          const evs = (byDate.get(iso) || []).slice().sort((a, b) => (a.source === 'shared' ? -1 : 1));
          totalItems += evs.length;
          const card = document.createElement('div');
          card.className = `cal-ag-day${d === 0 ? ' is-today' : ''}`;
          const hd = document.createElement('div');
          hd.className = 'cal-ag-head';
          const st = document.createElement('strong');
          st.textContent = `${IC.formatJalaliFull(iso)}${d === 0 ? ' (امروز)' : d === 1 ? ' (فردا)' : ''}`;
          const sp = document.createElement('span');
          sp.textContent = info && calendarState.showOccasions !== false && info.labels[0]
            ? info.labels[0].text
            : (evs.length ? `${toFa(evs.length)} مورد` : 'آزاد');
          hd.appendChild(st);
          hd.appendChild(sp);
          card.appendChild(hd);
          if (!evs.length) {
            const em = document.createElement('span');
            em.className = 'cal-ag-empty';
            em.textContent = 'بدون برنامه ثبت‌شده — کلیک کن تا اضافه کنی';
            card.appendChild(em);
          } else {
            evs.forEach((ev) => card.appendChild(buildCalEventRow(ev, { compact: true })));
          }
          card.addEventListener('click', () => { calViewMode = 'month'; calSelectDay(iso, true); });
          agEl.appendChild(card);
        }
        if ($('calAgendaMeta')) $('calAgendaMeta').textContent = `${toFa(totalItems)} برنامه در هفته پیش‌رو`;
      }
    }

    // 6. Selected Day Header & Labels
    const sj = IC.isoToJalali(calSelectedIso);
    const sInfo = sj ? IC.getDayInfo(sj.jy, sj.jm, sj.jd) : null;
    if ($('calDayTitle')) $('calDayTitle').textContent = IC.formatJalaliFull(calSelectedIso);
    if ($('calDayGreg')) $('calDayGreg').textContent = IC.formatGregorianHint(calSelectedIso);
    if ($('calDayRel')) $('calDayRel').textContent = calRelDaysLabel(IC.diffDaysIso(todayIso, calSelectedIso));

    const lblBox = $('calDayLabels');
    if (lblBox) {
      lblBox.innerHTML = '';
      const showOcc = calendarState.showOccasions !== false;
      const lbls = showOcc && sInfo ? sInfo.labels : [];
      if (lbls.length) {
        lblBox.hidden = false;
        for (const l of lbls) {
          const pill = document.createElement('span');
          pill.className = `cal-occ-pill${l.kind === 'holiday' ? ' holiday' : ''}`;
          pill.textContent = `${l.kind === 'holiday' ? '🔴 ' : '• '}${l.text}`;
          lblBox.appendChild(pill);
        }
      } else {
        lblBox.hidden = true;
      }
    }

    // Horizontal Study Mini-Bars
    const dayHist = calSelectedIso === todayIso
      ? {
        seconds: Math.max(Number(studyHistory[calSelectedIso]?.seconds) || 0, Number(stats?.totalSeconds) || 0),
        byLesson: (stats?.byLesson && Object.keys(stats.byLesson).length) ? stats.byLesson : (studyHistory[calSelectedIso]?.byLesson || {}),
      }
      : (studyHistory[calSelectedIso] || { seconds: 0, byLesson: {} });
    if ($('calStudyTotal')) $('calStudyTotal').textContent = calFmtDur(dayHist.seconds);
    const slEl = $('calStudyLessons');
    if (slEl) {
      slEl.innerHTML = '';
      const entries = Object.entries(dayHist.byLesson || {})
        .filter(([, sec]) => Number(sec) >= 60)
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .slice(0, 3);
      if (entries.length) {
        const barColors = ['#2c82a8', '#c84b5c', '#4f8f76'];
        const maxSec = Math.max(Number(entries[0][1]) || 60, 1800);
        entries.forEach(([les, sec], idx) => {
          const item = document.createElement('div');
          item.className = 'cal-sb-it';
          item.style.setProperty('--ev-col', barColors[idx % barColors.length]);
          const lbl = document.createElement('div');
          lbl.className = 'cal-sb-lbl';
          const b = document.createElement('b');
          b.textContent = les;
          const em = document.createElement('em');
          em.textContent = `${toFa(Math.round(Number(sec) / 60))} دقیقه`;
          lbl.appendChild(b);
          lbl.appendChild(em);
          const tr = document.createElement('div');
          tr.className = 'cal-sb-track';
          const fill = document.createElement('i');
          fill.style.width = `${Math.max(8, Math.min(100, Math.round((Number(sec) / maxSec) * 100)))}%`;
          tr.appendChild(fill);
          item.appendChild(lbl);
          item.appendChild(tr);
          slEl.appendChild(item);
        });
      } else {
        const em = document.createElement('span');
        em.className = 'cal-sb-empty';
        em.textContent = calSelectedIso > todayIso
          ? 'هنوز نرسیده — برنامه‌ات رو برای این روز بچین!'
          : 'هنوز مطالعه‌ای در این روز ثبت نشده';
        slEl.appendChild(em);
      }
    }

    // Events List for Selected Day (+ preview of next upcoming shared class event if room)
    const dayEvs = (byDate.get(calSelectedIso) || [])
      .slice()
      .sort((a, b) => {
        if (a.source === 'shared' && b.source !== 'shared') return -1;
        if (b.source === 'shared' && a.source !== 'shared') return 1;
        if (Boolean(a.done) !== Boolean(b.done)) return a.done ? 1 : -1;
        return String(a.time || '99:99').localeCompare(String(b.time || '99:99'));
      });
    if ($('calDayCount')) {
      $('calDayCount').textContent = dayEvs.length ? `${toFa(dayEvs.length)} برنامه` : 'آزاد';
    }
    const evList = $('calEventsList');
    if (evList) {
      evList.innerHTML = '';
      if (!dayEvs.length) {
        const empty = document.createElement('div');
        empty.className = 'cal-ev-empty';
        empty.textContent = (calSearch || calFilter !== 'all')
          ? 'موردی با این فیلتر برای این روز پیدا نشد.'
          : 'امروز آزاده! از نوار پایین امتحان، آزمون یا برنامه مطالعه اضافه کن.';
        evList.appendChild(empty);
      } else {
        dayEvs.forEach((ev) => evList.appendChild(buildCalEventRow(ev)));
      }
      // Subtle "Tomorrow / Next shared class event" teaser card when day has <=2 cards
      if (dayEvs.length <= 2 && calFilter === 'all' && !calSearch) {
        const nextShared = allEvents.find((ev) => ev.source === 'shared' && !ev.done && ev.date > calSelectedIso);
        if (nextShared) {
          const teaser = document.createElement('div');
          teaser.className = 'cal-ev-row is-shared is-teaser';
          teaser.style.setProperty('--ev-col', '#b48a34');
          const ico = document.createElement('div');
          ico.className = 'cal-eico';
          ico.textContent = '📌';
          const b = document.createElement('div');
          b.className = 'cal-ev-body';
          const st = document.createElement('span');
          st.className = 'cal-ev-title';
          const diff = IC.diffDaysIso(calSelectedIso, nextShared.date);
          st.textContent = `${diff === 1 ? 'فردا' : IC.formatJalaliShort(nextShared.date)}: ${nextShared.title}`;
          const m = document.createElement('div');
          m.className = 'cal-ev-meta';
          m.textContent = 'اضافه‌شده توسط آقای ابدی برای کل کلاس';
          b.appendChild(st);
          b.appendChild(m);
          const go = document.createElement('button');
          go.type = 'button';
          go.className = 'cal-act-pill';
          go.textContent = `مشاهده ${IC.formatJalaliShort(nextShared.date)}`;
          go.addEventListener('click', () => calSelectDay(nextShared.date, true));
          teaser.appendChild(ico);
          teaser.appendChild(b);
          teaser.appendChild(go);
          evList.appendChild(teaser);
        }
      }
    }

    if ($('calTitleInput')) {
      $('calTitleInput').placeholder = `+ افزودن امتحان، آزمون، برنامه مطالعه یا یادداشت برای ${IC.formatJalaliShort(calSelectedIso)}…`;
    }

    populateCalLessons();
  }

  // Admin Panel: Mr. Abadi Shared Class Calendar Events
  function updateAdminCalDatePreview() {
    const IC = calObj();
    const inp = $('adminCalDate');
    const out = $('adminCalDateFa');
    if (!IC || !inp || !out) return;
    out.textContent = /^\d{4}-\d{2}-\d{2}$/.test(inp.value) ? IC.formatJalaliShort(inp.value) : '—';
  }

  function renderAdminClassEvents() {
    const IC = calObj();
    const listEl = $('adminCalList');
    const hintEl = $('adminCalApiHint');
    if ($('adminCalDate') && !$('adminCalDate').value && IC) {
      $('adminCalDate').value = IC.getTehranTodayIso();
    }
    updateAdminCalDatePreview();
    if (hintEl) {
      const apiVer = parseFloat(String(boardApiVersion || '0')) || 0;
      hintEl.textContent = apiVer >= 8.5
        ? 'متصل (v8.5)'
        : apiVer > 0
        ? `نیاز به دیپلوی v8.5 (فعلی: ${boardApiVersion})`
        : 'آماده';
    }
    if (!listEl || !IC) return;
    listEl.innerHTML = '';
    const sorted = (sharedClassEvents || []).slice().sort((a, b) => a.date.localeCompare(b.date));
    if (!sorted.length) {
      const em = document.createElement('span');
      em.className = 'card-sub';
      em.style.fontSize = '9.4px';
      em.textContent = 'هنوز رویداد مشترکی برای کلاس پین نشده.';
      listEl.appendChild(em);
      return;
    }
    for (const ev of sorted) {
      const row = document.createElement('div');
      row.className = 'admin-cal-item';
      const meta = IC.EVENT_TYPES[ev.type] || IC.EVENT_TYPES.exam;
      const copy = document.createElement('div');
      copy.style.cssText = 'display:flex;flex-direction:column;min-width:0;';
      const st = document.createElement('strong');
      st.textContent = `${meta.icon} ${ev.title}`;
      const sub = document.createElement('span');
      sub.textContent = [IC.formatJalaliFull(ev.date), ev.time ? `ساعت ${toFa(ev.time)}` : '', ev.note].filter(Boolean).join(' • ');
      copy.appendChild(st);
      copy.appendChild(sub);
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn-soft sm';
      del.textContent = 'حذف';
      del.addEventListener('click', async () => {
        const next = sharedClassEvents.filter((x) => x.id !== ev.id);
        const r = await window.studyfaAPI.adminSetClassEvents(next);
        if (r?.ok) {
          sharedClassEvents = Array.isArray(r.classEvents) ? r.classEvents : next;
          renderAdminClassEvents();
          renderCalReminderBanner();
          if (activeTab === 'calendar') renderCalendarTab();
          showStatus('رویداد مشترک حذف شد', '', 'ok', 2000);
        } else {
          showStatus('حذف انجام نشد', r?.message || '', 'warn', 3400);
        }
      });
      row.appendChild(copy);
      row.appendChild(del);
      listEl.appendChild(row);
    }
  }

  // Calendar Event Listeners
  if ($('calReminderOpenBtn')) $('calReminderOpenBtn').addEventListener('click', () => {
    const iso = $('calReminderBanner')?.dataset?.jumpIso;
    activeTab = 'calendar';
    renderHub();
    if (iso) calSelectDay(iso, true);
    else renderCalendarTab();
  });
  if ($('calReminderDismissBtn')) $('calReminderDismissBtn').addEventListener('click', async () => {
    const IC = calObj();
    if (!IC) return;
    calendarState.dismissedReminderDate = IC.getTehranTodayIso();
    await persistCalendarState();
    renderCalReminderBanner();
  });
  document.querySelectorAll('#calViewSwitch .park-sw').forEach((b) => {
    b.addEventListener('click', () => {
      calViewMode = b.dataset.calview === 'agenda' ? 'agenda' : 'month';
      renderCalendarTab();
    });
  });
  document.querySelectorAll('#calFilterChips .cal-chip').forEach((b) => {
    b.addEventListener('click', () => {
      calFilter = b.dataset.cfilter || 'all';
      renderCalendarTab();
    });
  });
  if ($('calSearchInput')) $('calSearchInput').addEventListener('input', (e) => {
    calSearch = String(e.target.value || '').trim();
    renderCalendarTab();
  });
  if ($('calOccasionsBtn')) $('calOccasionsBtn').addEventListener('click', async () => {
    calendarState.showOccasions = calendarState.showOccasions === false;
    await persistCalendarState();
    renderCalendarTab();
  });
  if ($('calPrevBtn')) $('calPrevBtn').addEventListener('click', () => {
    calViewJm -= 1;
    if (calViewJm < 1) { calViewJm = 12; calViewJy -= 1; }
    renderCalendarTab();
  });
  if ($('calNextBtn')) $('calNextBtn').addEventListener('click', () => {
    calViewJm += 1;
    if (calViewJm > 12) { calViewJm = 1; calViewJy += 1; }
    renderCalendarTab();
  });
  if ($('calTodayBtn')) $('calTodayBtn').addEventListener('click', () => {
    const IC = calObj();
    if (!IC) return;
    calSelectDay(IC.getTehranTodayIso(), true);
  });
  document.querySelectorAll('#calTypeRow .cal-type-btn').forEach((b) => {
    b.addEventListener('click', () => {
      calActiveType = b.dataset.ctype || 'exam';
      document.querySelectorAll('#calTypeRow .cal-type-btn').forEach((x) => x.classList.toggle('active', x === b));
    });
  });
  if ($('calFilterToggleBtn')) $('calFilterToggleBtn').addEventListener('click', () => {
    calToolsOpen = !calToolsOpen;
    renderCalendarTab();
  });
  if ($('calTitleInput')) {
    $('calTitleInput').addEventListener('focus', () => setCalComposerOpen(true));
    $('calTitleInput').addEventListener('click', () => setCalComposerOpen(true));
  }
  if ($('calEditCancelBtn')) $('calEditCancelBtn').addEventListener('click', calResetForm);
  if ($('calAddForm')) $('calAddForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const IC = calObj();
    if (!IC || !ensureCalInit()) return;
    const title = String($('calTitleInput')?.value || '').trim().slice(0, 90);
    if (!title) { $('calTitleInput')?.focus(); return; }
    const lesson = String($('calLessonSel')?.value || '').trim();
    const time = String($('calTimeInput')?.value || '').trim();
    const note = String($('calNoteInput')?.value || '').trim().slice(0, 180);
    const repeat = String($('calRepeatSel')?.value || 'none');

    if (calEditingId) {
      const tgt = calendarState.events.find((x) => x.id === calEditingId);
      if (tgt) {
        tgt.title = title;
        tgt.type = calActiveType;
        tgt.lesson = lesson;
        tgt.time = time;
        tgt.note = note;
      }
      calResetForm();
    } else {
      const copies = repeat === 'daily' ? 7 : repeat === 'weekly' ? 8 : 1;
      const step = repeat === 'weekly' ? 7 : 1;
      const stamp = Date.now();
      for (let i = 0; i < copies; i++) {
        calendarState.events.push({
          id: `ev-${stamp}-${i}`,
          date: IC.addDaysIso(calSelectedIso, i * step),
          title,
          type: calActiveType,
          lesson,
          time,
          note,
          done: false,
          goalMin: 0,
        });
      }
      calResetForm();
    }
    await persistCalendarState();
    renderCalReminderBanner();
    renderCalendarTab();
  });
  if ($('adminCalDate')) $('adminCalDate').addEventListener('change', updateAdminCalDatePreview);
  if ($('adminCalForm')) $('adminCalForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const date = String($('adminCalDate')?.value || '').trim();
    const title = String($('adminCalTitle')?.value || '').trim().slice(0, 90);
    const type = String($('adminCalType')?.value || 'exam');
    const time = String($('adminCalTime')?.value || '').trim();
    const note = String($('adminCalNote')?.value || '').trim().slice(0, 160);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) return;
    const next = [...sharedClassEvents, { id: `cls-${Date.now()}`, date, title, type, time, note }];
    const r = await window.studyfaAPI.adminSetClassEvents(next);
    if (r?.ok) {
      sharedClassEvents = Array.isArray(r.classEvents) ? r.classEvents : next;
      if ($('adminCalTitle')) $('adminCalTitle').value = '';
      if ($('adminCalTime')) $('adminCalTime').value = '';
      if ($('adminCalNote')) $('adminCalNote').value = '';
      renderAdminClassEvents();
      renderCalReminderBanner();
      if (activeTab === 'calendar') renderCalendarTab();
      showStatus('رویداد مشترک روی تقویم کلاس پین شد!', '', 'ok', 2600);
    } else {
      showStatus('ثبت رویداد کلاس انجام نشد', r?.message || 'ممکن است نیاز به دیپلوی Code.gs v8.5 باشد', 'warn', 3800);
    }
  });

  // Boot
  (async () => {
    const boot = await window.studyfaAPI.getBootstrap();
    config = boot.config; liveState = boot.state; social = boot.social; stats = boot.stats;
    tasks = boot.tasks || []; voiceStatus = boot.voice; updateStatus = boot.update;
    if (boot.quizState && typeof boot.quizState === 'object') quizState = { ...quizState, ...boot.quizState };
    ensureQuizDailyFresh();
    if (boot.calendarState && typeof boot.calendarState === 'object') calendarState = { ...calendarState, ...boot.calendarState };
    if (boot.eventState && typeof boot.eventState === 'object') eventState = { ...eventState, ...boot.eventState };
    if (boot.studyHistory && typeof boot.studyHistory === 'object') studyHistory = boot.studyHistory;
    ensureCalInit();
    myProfilePhoto = boot.profilePhoto || '';
    syncLiveTimerAnchor(liveState);
    extDir = boot.extDir; appVersion = boot.version || '8.4.5';
    isBetaBuild = Boolean(boot.isBeta);
    if (isBetaBuild) {
      island.classList.add('is-beta');
      document.title = 'Studyfa Island BETA (لوکال)';
      if ($('betaBadge')) $('betaBadge').hidden = false;
      if ($('idleBeta')) $('idleBeta').hidden = false;
      if ($('timerBeta')) $('timerBeta').hidden = false;
      if ($('footHint')) $('footHint').innerHTML = '<kbd>Ctrl+Alt+Space</kbd> بتا • <kbd>Ctrl+Alt+S</kbd> استادیفا • <kbd>Ctrl+Alt+V</kbd> صدا';
    }
    setTimeout(() => {
      loadDailyBoard(true);
      window.studyfaAPI.syncGroup().then((g) => { if (g && typeof g === 'object' && g.name) { social.group = g; social.groupSyncedAt = Number(g.updatedAt || social.groupSyncedAt || 0); } }).catch(() => {});
      window.studyfaAPI.syncPark().then((p) => { if (p && typeof p === 'object' && typeof p.inPark === 'boolean') { social.park = p; social.parkSyncedAt = Number(p.updatedAt || social.parkSyncedAt || 0); if (activeTab === 'park') renderParkTab(); } }).catch(() => {});
    }, 2500);
    setInterval(() => loadDailyBoard(true), 150000);
    // Fast 25-second live refresh while actively viewing EITHER Park (Board + Studyfa /friends, /groups, /park!)
    setInterval(() => {
      if (mode !== 'hub' || activeTab !== 'park') return;
      refreshParkLiveSources(false);
    }, 25000);
    // Live monotonic 1-second study timer ticker (250ms precision check — only writes DOM when the second actually flips!)
    let lastDrawnTimerTxt = '';
    setInterval(() => {
      if (!liveTimerAnchor.running) { lastDrawnTimerTxt = ''; return; }
      const txt = getDisplayTimerText();
      if (txt === lastDrawnTimerTxt) return;
      lastDrawnTimerTxt = txt;
      if ($('timerDigits')) $('timerDigits').textContent = txt;
      if ($('hubBigDigits') && mode === 'hub' && activeTab === 'study') $('hubBigDigits').textContent = txt;
    }, 250);
    // Live 1-second ticker for friends, group room, contest countdown, and park elapsed clocks (zero DOM thrashing!)
    setInterval(() => {
      if (mode !== 'hub' && mode !== 'admin') return;
      updateContestClocks();
      if (mode !== 'hub') return;
      if (activeTab === 'league' || activeTab === 'group') {
        document.querySelectorAll('[data-live-base]').forEach((el) => {
          const base = el.dataset.liveBase;
          const ts = Number(el.dataset.liveAt) || 0;
          if (base) el.textContent = tickElapsedText(base, ts);
        });
      } else if (activeTab === 'park' && parkInstance) {
        if ($('parkLiveEnv') && typeof parkInstance.getEnvInfo === 'function') {
          const env = parkInstance.getEnvInfo();
          $('parkLiveEnv').textContent = `${env.todLabel} • ${env.weatherLabel}`;
        }
        const prevSeats = new Map((parkInstance.users || []).map((x) => [tightFa(x.name), x.assignedSeat]));
        const users = buildParkUsers(activeParkId);
        if (users.length > 0) {
          for (const u of users) {
            const ps = prevSeats.get(tightFa(u.name));
            if (typeof ps === 'number' && ps >= 0) u.assignedSeat = ps;
          }
          parkInstance.users = users;
          if (parkSelectedUser && !parkSelectedUser.isNpc) {
            const refreshed = users.find((u) => tightFa(u.name) === tightFa(parkSelectedUser.name));
            if (refreshed) {
              parkSelectedUser = refreshed;
              $('parkInspStatus').textContent = refreshed.isStudying
                ? `آنلاین • ${[refreshed.activeLesson || 'در حال مطالعه', refreshed.elapsed].filter(Boolean).join(' • ')}`
                : refreshed.isPaused
                ? `مکث • ${[refreshed.activeLesson, refreshed.elapsed].filter(Boolean).join(' • ')}`
                : 'آفلاین • در حال مطالعه نیست';
            }
          }
        }
      }
    }, 1000);
    setInterval(() => {
      const rotMin = Math.max(0, Number(config.settings.themeRotateMinutes || 0));
      if (rotMin > 0) {
        const slot = Math.floor(Date.now() / (rotMin * 60 * 1000));
        if (slot !== lastRotateSlot) {
          lastRotateSlot = slot;
          applyThemeAndPlacement();
        }
      } else if (config.settings.autoTheme) {
        applyThemeAndPlacement();
      }
    }, 30 * 1000);
    communityConfigured = Boolean(boot.communityConfigured);
    applyThemeAndPlacement();
    renderProfilePhotoUI();
    renderPills();
    initFlagshipUiV2();
    // Initialize 5-day «چ.خ» Legendary Owl event summary
    try {
      const chkhSum = await window.studyfaAPI.getChkhEventState?.();
      if (chkhSum && typeof chkhSum === 'object') chkhEventState = { ...chkhEventState, ...chkhSum };
    } catch { /* ignore */ }
    renderChkhEvent();
    // Initialize 3D Floating Study Islands («درس‌ها») — 100% local & offline!
    if (window.SyllabusIslands?.init) {
      await window.SyllabusIslands.init({
        onAddTask: async (text) => {
          const v = String(text || '').trim();
          if (!v) return;
          tasks.push({ text: v, done: false });
          await window.studyfaAPI.saveTasks(tasks);
          if (typeof renderTasks === 'function') renderTasks();
        },
        onStartStudy: (lessonName) => {
          activeTab = 'study';
          renderHub();
          selectOrStartLesson(lessonName);
        },
        onOpenTab: () => {
          activeTab = 'lessons';
          renderHub();
        },
        onOpenChkh: () => openChkhArena(),
        onChkhAction: async (payload) => {
          try {
            const res = await window.studyfaAPI.recordChkhAction?.(payload);
            if (res?.summary) {
              chkhEventState = { ...chkhEventState, ...res.summary };
              updateChkhClocks();
              if (activeTab === 'league') renderChkhEvent();
            }
            return res;
          } catch { return null; }
        },
        onToast: (msg, tone) => window.SyllabusIslands?.showToast?.(msg, tone || 'info'),
        onConfetti: (n) => fireConfetti(n || 18),
        getLessons: () => getLessons(),
        getHistory: () => studyHistory || {},
        getLiveState: () => liveState,
      });
      window.SyllabusIslands.updateChkhPill?.(chkhEventState);
    }
    soundscapes.setVolume(config.settings.ambientVolume ?? 0.35);
    if (config.settings.ambientSound && config.settings.ambientSound !== 'none') soundscapes.play(config.settings.ambientSound);
    // Honor mandatory update immediately if already downloading/ready before UI finished mounting!
    if (updateStatus && (updateStatus.state === 'downloading' || updateStatus.state === 'ready')) {
      applyMandatoryUpdate(updateStatus);
    } else if (!config.community?.counselorCheckDone) { setMode('counselor', { focus: true }); }
    else if (!config.onboardingDone || Number(config.onboardingVersion || 0) < 3) { acadSlide = 0; setMode('onboarding', { focus: true }); }
    else setMode(restingMode());
  })();

  // =========================================================================
  // FLAGSHIP UI v2 — Smart Dock, Ambient Mini-Player, Ctrl+K Palette,
  // Liquid Glass Specular Sheen & Live AAA 3-Place League Podium
  // =========================================================================
  const DOCK_DOT_COLORS = { broadcast: '#34d399', calendar: '#fb7185', pet: '#fbbf24', wolf: '#38bdf8' };
  const AMBIENT_LABELS = { none: 'صدا: خاموش', rain: 'باران ملایم', brown: 'نویز قهوه‌ای', wind: 'نسیم آرام', fireplace: 'شومینه دنج' };
  const THEME_LABELS = {
    christmas: 'زمستان سفید 🎄', obsidian: 'Obsidian تیره', noir: 'Noir مشکی', tmnt: 'TMNT نئون',
    violet: 'Violet بنفش', ocean: 'Ocean آبی', amber: 'Amber کهربایی', sage: 'Sage سبز روشن',
    cozy: 'Cozy گرم', rose: 'Sakura صورتی', arctic: 'Arctic روشن',
  };
  let dockActiveKey = '';
  let dockHovered = false;
  let dockTimer = null;
  let cmdPalItems = [];
  let cmdPalIdx = 0;

  function syncSmartDock() {
    const dock = $('smartTickerDock');
    const tabsHost = $('smartDockTabs');
    if (!dock || !tabsHost) return;
    const nodes = Array.from(dock.querySelectorAll('.smart-dock-stage > [data-dock-key]'));
    const visible = nodes.filter((el) => !el.hidden);
    if (visible.length === 0) {
      dock.hidden = true;
      const dockSig = `${dockActiveKey}|${visible.map((el) => el.dataset.dockKey).join(',')}`;
    if (dockSig === lastDockSig) return;
    lastDockSig = dockSig;
    tabsHost.innerHTML = '';
      return;
    }
    dock.hidden = false;
    if (!visible.some((el) => el.dataset.dockKey === dockActiveKey)) {
      dockActiveKey = visible[0].dataset.dockKey;
    }
    for (const el of nodes) {
      el.classList.toggle('is-dock-active', !el.hidden && el.dataset.dockKey === dockActiveKey);
    }
    const dockSig = `${dockActiveKey}|${visible.map((el) => el.dataset.dockKey).join(',')}`;
    if (dockSig === lastDockSig) return;
    lastDockSig = dockSig;
    tabsHost.innerHTML = '';
    tabsHost.hidden = visible.length <= 1;
    for (const el of visible) {
      const k = el.dataset.dockKey;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `smart-dock-tab${k === dockActiveKey ? ' active' : ''}`;
      b.dataset.pickDock = k;
      const dot = document.createElement('i');
      dot.style.setProperty('--dot-c', DOCK_DOT_COLORS[k] || 'var(--accent)');
      b.appendChild(dot);
      b.appendChild(document.createTextNode(el.dataset.dockLabel || k));
      b.addEventListener('click', () => {
        dockActiveKey = k;
        syncSmartDock();
        drawContestPetCanvases();
        drawWolfCanvases();
      });
      tabsHost.appendChild(b);
    }
  }

  function syncAmbientMiniBar() {
    const kind = config.settings.ambientSound || 'none';
    const vol = Math.round((config.settings.ambientVolume ?? 0.35) * 100);
    document.querySelectorAll('.amb-mini-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.minisound === kind);
    });
    if ($('ambMiniLabel')) $('ambMiniLabel').textContent = AMBIENT_LABELS[kind] || 'صدا: خاموش';
    if ($('ambMiniVol')) $('ambMiniVol').value = String(vol);
  }

  function renderStudyBentoKpis() {
    if ($('bentoTodayVal')) $('bentoTodayVal').textContent = shortDurFa(Math.round((stats.totalSeconds || 0) / 60));
    const goalSec = Math.max(60, (config.settings.dailyGoalMinutes || 240) * 60);
    const pct = Math.min(100, Math.round(((stats.totalSeconds || 0) / goalSec) * 100));
    if ($('bentoGoalFill')) $('bentoGoalFill').style.width = `${pct}%`;
    if ($('bentoTodayGoal')) $('bentoTodayGoal').textContent = `${toFa(pct)}٪ هدف`;
    const streak = Math.max(Number(stats.streak) || 0, Number(social.streakDays) || 0);
    if ($('bentoStreakVal')) $('bentoStreakVal').textContent = `🔥 ${toFa(streak)} روز`;
    if ($('bentoTierPill')) $('bentoTierPill').textContent = stats.tier?.name ? `سطح ${stats.tier.name}` : 'شروع کن!';
    const topHost = $('bentoTop3Row');
    const classSub = $('bentoClassSub');
    if (topHost) {
      topHost.innerHTML = '';
      const top3 = (dailyBoard || []).slice(0, 3);
      if (classSub) classSub.hidden = top3.length === 0;
      const myTight = tightFa(config.community?.displayName || '');
      const liveSet = buildOnlineSet();
      top3.forEach((row, idx) => {
        const nm = String(row.displayName || 'کاربر').trim();
        const isMe = Boolean(myTight && tightFa(nm) === myTight);
        const isLive = liveSet.has(normalizeFa(nm)) || (isMe && liveState.timerRunning) || Boolean(row.isStudying);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bento-top3-chip is-r${idx + 1}`;
        btn.title = `رتبه ${toFa(idx + 1)} کلاس امروز: ${nm}`;
        btn.addEventListener('click', () => { activeTab = 'league'; renderHub(); });
        btn.appendChild(buildAvatar(nm, isLive, true, isMe));
        const copy = document.createElement('div');
        copy.className = 'bento-top3-copy';
        const st = document.createElement('strong');
        st.textContent = nm; // Full name — never truncate "محمد هادی کارگر" to "محمد"!
        const meta = document.createElement('div');
        meta.className = 'bt3-meta';
        const rk = document.createElement('span');
        rk.className = 'bt3-rank';
        rk.textContent = toFa(idx + 1);
        const tm = document.createElement('span');
        tm.className = 'bt3-time';
        tm.textContent = shortDurFa(row.todayMinutes || 0);
        meta.appendChild(rk);
        meta.appendChild(tm);
        copy.appendChild(st);
        copy.appendChild(meta);
        btn.appendChild(copy);
        topHost.appendChild(btn);
      });
    }
  }

  function renderLeaguePodiumStage() {
    renderStudyBentoKpis();
    const stageCard = $('leaguePodiumStage');
    const host = $('leaguePodiumSteps');
    if (!stageCard || !host) return;
    if (!dailyBoard || dailyBoard.length < 1) {
      stageCard.hidden = true;
      return;
    }
    stageCard.hidden = false;
    host.innerHTML = '';
    const top = dailyBoard.slice(0, 3);
    const gapPill = $('podiumGapPill');
    if (gapPill) {
      if (top.length >= 2) {
        const diff = Math.max(0, (top[0].todayMinutes || 0) - (top[1].todayMinutes || 0));
        gapPill.textContent = diff > 0 ? `اختلاف صدر: ${shortDurFa(diff)}` : 'شانه به شانه!';
      } else {
        gapPill.textContent = 'صدرنشین فعلی';
      }
    }
    const myTight = tightFa(config.community?.displayName || '');
    const rivalTight = tightFa(config.settings.rivalName || '');
    const liveSet = buildOnlineSet();
    top.forEach((row, idx) => {
      const rank = idx + 1;
      const nm = row.displayName || 'کاربر';
      const isMe = Boolean(myTight && tightFa(nm) === myTight);
      const isLive = liveSet.has(normalizeFa(nm)) || (isMe && liveState.timerRunning) || Boolean(row.isStudying);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pod-col is-rank-${rank}${isMe ? ' is-me' : ''}${rivalTight && tightFa(nm) === rivalTight ? ' is-rival' : ''}`;
      btn.title = isMe ? 'شما' : 'کلیک برای دوئل ۱ به ۱ با ' + nm;
      if (!isMe) btn.addEventListener('click', () => toggleRival(nm));
      if (rank === 1) {
        const crown = document.createElement('span');
        crown.className = 'pod-crown';
        crown.innerHTML = '<svg viewBox="0 0 24 16" width="22" height="15" fill="#fde047" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"><path d="M2 13L1 3l5.5 4.5L12 1l5.5 6.5L23 3l-1 10H2z"/></svg>';
        btn.appendChild(crown);
      }
      // REAL circular profile photo (from Sheet photoUrl / myProfilePhoto) with clean monogram fallback!
      const photoWrap = document.createElement('div');
      photoWrap.className = 'pod-photo-wrap';
      photoWrap.appendChild(buildAvatar(nm, isLive, false, isMe));
      btn.appendChild(photoWrap);

      const nmEl = document.createElement('span');
      nmEl.className = 'pod-name';
      nmEl.textContent = isMe ? `${nm} (شما)` : nm;
      btn.appendChild(nmEl);
      const tEl = document.createElement('span');
      tEl.className = 'pod-time';
      tEl.textContent = shortDurFa(row.todayMinutes || 0);
      btn.appendChild(tEl);
      const plinth = document.createElement('div');
      plinth.className = 'pod-plinth';
      plinth.textContent = toFa(rank);
      btn.appendChild(plinth);
      host.appendChild(btn);
    });
  }

  function buildCmdPalCatalog() {
    const items = [];
    const goTab = (tab, title, icon, cat) => items.push({
      title, icon, cat, keywords: `${title} ${tab} ${cat}`,
      run: () => { if (mode !== 'hub') setMode('hub'); activeTab = tab; renderHub(); },
    });
    goTab('study', 'رفتن به تب مطالعه', '⏱️', 'تب‌ها');
    goTab('league', 'رفتن به تب لیگ و سکوهای قهرمانی', '🏆', 'تب‌ها');
    goTab('group', 'رفتن به تب گروه', '👥', 'تب‌ها');
    goTab('park', 'رفتن به تب پارک تمرکز', '🌲', 'تب‌ها');
    goTab('calendar', 'رفتن به تب تقویم ایرانی', '📅', 'تب‌ها');
    goTab('plan', 'رفتن به تب آمار و برنامه', '📊', 'تب‌ها');
    items.push({
      title: config.settings.zenMode ? 'خروج از حالت تمرکز مطلق (Zen)' : 'فعال کردن حالت تمرکز مطلق (Zen)',
      icon: '🌙', cat: 'تمرکز', keywords: 'zen focus تمرکز مطلق',
      run: () => { $('btnZen')?.click(); },
    });
    items.push({
      title: 'باز کردن کوییز سریع (لایتنر ۹۳۶ سؤال)',
      icon: '⚡', cat: 'ابزار', keywords: 'quiz کوییز دینی انگلیسی مرور',
      run: () => { activeTab = 'park'; if (mode !== 'hub') setMode('hub'); startQuizRound('all', 'all', false); },
    });
    items.push({
      title: 'نمایش پنجره استادیفا',
      icon: '🪟', cat: 'ابزار', keywords: 'studyfa استادیفا',
      run: () => { window.studyfaAPI.showStudyfa(); },
    });
    items.push({
      title: 'تنظیمات برنامه',
      icon: '⚙️', cat: 'ابزار', keywords: 'settings تنظیمات',
      run: () => { setMode('settings', { focus: true }); },
    });
    items.push({
      title: 'باز کردن جزیره‌های ۳بعدی درس‌ها 🏝',
      icon: '🏝', cat: 'درس‌ها', keywords: 'درس جزیره 3d سه بعدی پودمان فصل syllabus lessons',
      run: () => { activeTab = 'lessons'; setMode('hub', { focus: true }); },
    });
    for (const l of getLessons().slice(0, 12)) {
      items.push({
        title: `شروع مطالعه: ${l}`, icon: '▶️', cat: 'درس‌ها', keywords: `${l} شروع درس`,
        run: () => selectOrStartLesson(l),
      });
    }
    for (const [k, label] of Object.entries(AMBIENT_LABELS)) {
      items.push({
        title: k === 'none' ? 'قطع صدای محیطی' : `پخش صدای ${label}`,
        icon: k === 'none' ? '🔇' : k === 'rain' ? '🌧️' : k === 'brown' ? '🌊' : k === 'wind' ? '🍃' : '🔥',
        cat: 'صدا', keywords: `${label} ${k} صدا`,
        run: () => setAmbient(k),
      });
    }
    items.push({
      title: config.settings.uiLayout === 'classic' ? 'تغییر چیدمان به استودیوی جدید ✨' : 'بازگشت به چیدمان کلاسیک قبلی',
      icon: '🪟', cat: 'ظاهر', keywords: 'layout چیدمان کلاسیک استودیو bento classic',
      run: async () => {
        config.settings.uiLayout = config.settings.uiLayout === 'classic' ? 'bento' : 'classic';
        applyThemeAndPlacement();
        syncTabs();
        await window.studyfaAPI.saveConfig(config);
      },
    });
    for (const tid of THEME_LIST) {
      items.push({
        title: `تغییر تم به ${THEME_LABELS[tid] || tid}`,
        icon: tid === 'christmas' ? '🎄' : '🎨', cat: 'تم‌ها', keywords: `${tid} ${THEME_LABELS[tid] || ''} تم ظاهر theme`,
        run: async () => {
          config.settings.autoTheme = false;
          config.settings.themeRotateMinutes = 0;
          config.settings.theme = tid;
          applyThemeAndPlacement();
          await window.studyfaAPI.saveConfig(config);
        },
      });
    }
    return items;
  }

  function renderCmdPalList() {
    const host = $('cmdPaletteList');
    if (!host) return;
    const q = normalizeFa($('cmdPaletteInput')?.value || '');
    const all = buildCmdPalCatalog();
    cmdPalItems = q ? all.filter((it) => normalizeFa(`${it.title} ${it.cat} ${it.keywords}`).includes(q)) : all.slice(0, 12);
    if (cmdPalIdx >= cmdPalItems.length) cmdPalIdx = 0;
    host.innerHTML = '';
    if (!cmdPalItems.length) {
      host.innerHTML = '<div class="cmd-pal-empty">چیزی پیدا نشد — یه اسم درس، تم یا تب دیگه بزن</div>';
      return;
    }
    cmdPalItems.forEach((it, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cmd-pal-item${idx === cmdPalIdx ? ' active' : ''}`;
      b.innerHTML = `<div class="cmd-pal-left"><span class="cmd-pal-ico"></span><strong></strong></div><span class="cmd-pal-cat"></span>`;
      b.querySelector('.cmd-pal-ico').textContent = it.icon;
      b.querySelector('strong').textContent = it.title;
      b.querySelector('.cmd-pal-cat').textContent = it.cat;
      b.addEventListener('mouseenter', () => { cmdPalIdx = idx; host.querySelectorAll('.cmd-pal-item').forEach((n, j) => n.classList.toggle('active', j === idx)); });
      b.addEventListener('click', () => { closeCmdPalette(); it.run(); });
      host.appendChild(b);
    });
  }

  function openCmdPalette() {
    const ov = $('cmdPaletteOverlay');
    if (!ov) return;
    ov.hidden = false;
    cmdPalIdx = 0;
    if ($('cmdPaletteInput')) $('cmdPaletteInput').value = '';
    renderCmdPalList();
    setTimeout(() => $('cmdPaletteInput')?.focus(), 20);
  }
  function closeCmdPalette() {
    if ($('cmdPaletteOverlay')) $('cmdPaletteOverlay').hidden = true;
  }
  function moveCmdPalSelection(delta) {
    if (!cmdPalItems.length) return;
    cmdPalIdx = (cmdPalIdx + delta + cmdPalItems.length) % cmdPalItems.length;
    const host = $('cmdPaletteList');
    host?.querySelectorAll('.cmd-pal-item').forEach((n, j) => {
      n.classList.toggle('active', j === cmdPalIdx);
      if (j === cmdPalIdx) n.scrollIntoView({ block: 'nearest' });
    });
  }
  function runSelectedCmdPalItem() {
    const it = cmdPalItems[cmdPalIdx];
    if (!it) return;
    closeCmdPalette();
    it.run();
  }

  function initFlagshipUiV2() {
    // Cursor-reactive Liquid Glass specular rim
    island.addEventListener('pointermove', (e) => {
      const r = island.getBoundingClientRect();
      if (!r.width || !r.height) return;
      island.style.setProperty('--mx', `${Math.round(((e.clientX - r.left) / r.width) * 100)}%`);
      island.style.setProperty('--my', `${Math.round(((e.clientY - r.top) / r.height) * 100)}%`);
    });
    // Smart Dock hover pause & auto-rotation
    const dock = $('smartTickerDock');
    if (dock) {
      dock.addEventListener('mouseenter', () => { dockHovered = true; });
      dock.addEventListener('mouseleave', () => { dockHovered = false; });
    }
    if (!dockTimer) {
      dockTimer = setInterval(() => {
        if (dockHovered || mode !== 'hub' || activeTab !== 'study' || config.settings.zenMode) return;
        const nodes = Array.from(document.querySelectorAll('#smartTickerDock .smart-dock-stage > [data-dock-key]')).filter((el) => !el.hidden);
        if (nodes.length <= 1) return;
        const curIdx = nodes.findIndex((el) => el.dataset.dockKey === dockActiveKey);
        dockActiveKey = nodes[(curIdx + 1) % nodes.length].dataset.dockKey;
        syncSmartDock();
        drawContestPetCanvases();
        drawWolfCanvases();
      }, 5800);
    }
    // Ambient Mini-Player wiring
    document.querySelectorAll('.amb-mini-btn').forEach((btn) => {
      btn.addEventListener('click', () => setAmbient(btn.dataset.minisound || 'none'));
    });
    if ($('ambMiniVol')) {
      $('ambMiniVol').addEventListener('input', (e) => {
        const v = Number(e.target.value) / 100;
        config.settings.ambientVolume = v;
        soundscapes.setVolume(v);
        if ($('ambVol')) $('ambVol').value = String(e.target.value);
      });
      $('ambMiniVol').addEventListener('change', () => window.studyfaAPI.saveConfig(config));
    }
    // Command Palette wiring
    if ($('btnCmdPalette')) $('btnCmdPalette').addEventListener('click', openCmdPalette);
    if ($('cmdPaletteOverlay')) {
      $('cmdPaletteOverlay').addEventListener('click', (e) => {
        if (e.target === $('cmdPaletteOverlay')) closeCmdPalette();
      });
    }
    if ($('cmdPaletteInput')) $('cmdPaletteInput').addEventListener('input', () => { cmdPalIdx = 0; renderCmdPalList(); });
    // Layout Switcher wiring (Bento Studio default <-> Classic previous layout!)
    document.querySelectorAll('[data-pick-layout]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextLayout = btn.dataset.pickLayout === 'classic' ? 'classic' : 'bento';
        config.settings.uiLayout = nextLayout;
        applyThemeAndPlacement();
        syncTabs();
        await window.studyfaAPI.saveConfig(config);
      });
    });
    syncSmartDock();
    syncAmbientMiniBar();
    renderLeaguePodiumStage();
  }
})();
