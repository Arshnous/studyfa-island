/* ===========================================================================
   Studyfa Island — 3D Floating Study Island Folders («درس‌ها») v9.2.1
   - Step 1: User chooses their study track (فنی‌وحرفه‌ای / تجربی / ریاضی‌فیزیک / انسانی)
   - Step 2: Shows that track's 3D Category Folder Islands (e.g. 6+1 for فنی‌وحرفه‌ای)
   - Step 3: User picks their OWN Studyfa lessons (or custom) into any folder with
             پودمان‌به‌پودمان / فصل‌به‌فصل / کلی (clean numbering starting from ۱!)
   - Cinematic lift-off -> center screen -> 360° Blender turntable spin -> return to slot
   - In-pane non-blocking toast (NEVER closes Hub!) & zero slider stage-up spam!
   - 100% local & offline (userData/syllabus.json)
   =========================================================================== */
(() => {
  'use strict';

  const toFa = (v) => String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const normFa = (s) => String(s || '').replace(/[\u200c\s]+/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLowerCase();
  const pctColor = (p) => p >= 100 ? 'var(--syl-gold)' : p >= 70 ? 'var(--syl-ok)' : p >= 30 ? 'var(--syl-amber)' : 'var(--syl-danger)';
  const stageOf = (p) => p >= 100 ? 4 : p >= 70 ? 3 : p >= 45 ? 2 : p >= 20 ? 1 : 0;
  const STAGE_LABELS = ['شروع سفر', 'جرقه‌های اول', 'ساخته شدن سازه', 'رشد و شکوفایی', '🏆 تکمیل طلایی'];
  const STAGE_THRESH = [0, 20, 45, 70, 100];
  const BIOME_ORDER = ['tech', 'physics', 'math', 'chem', 'lang', 'biz', 'scholar'];
  const BIOME_ACCENT = {
    tech: '#38bdf8',
    physics: '#a78bfa',
    math: '#e07a5f',
    chem: '#2dd4bf',
    lang: '#e879a0',
    biz: '#34a883',
    scholar: '#f5b935',
  };
  const BIOME_SOUND_NAMES = {
    tech: 'کلیک دیجیتال سیان',
    physics: 'پینگ کریستالی کوانتومی',
    math: 'مهره چوبی چرتکه',
    chem: 'حباب شیشه‌ای نرم',
    lang: 'ورق خوردن کتاب',
    biz: 'تیک چوبی مدرن',
    scholar: 'زنگ آرام مطالعه',
  };
  const SPIN_AVAILABLE = {
    tech: new Set([2, 4]),
    physics: new Set([3, 4]),
    math: new Set([4]),
    chem: new Set([2, 4]),
    lang: new Set([1, 4]),
    biz: new Set([2, 4]),
    scholar: new Set([2, 4]),
  };
  const BASE_TAGS = [
    { id: 'study', label: 'مطالعه', icon: '📖' },
    { id: 'practice', label: 'تمرین', icon: '✏️' },
    { id: 'test', label: 'تست', icon: '🧪' },
    { id: 'review', label: 'مرور', icon: '🔁' },
  ];

  // 4 Track Definitions — folders ONLY, ZERO fake/example lesson names!
  const TRACKS = {
    fanni: {
      label: 'فنی‌وحرفه‌ای',
      sub: '۶+۱ پوشه: فنی، فیزیک، ریاضی، شیمی، عمومی، غیر فنی، سایر',
      folders: ['tech', 'physics', 'math', 'chem', 'lang', 'biz', 'scholar'],
      meta: {
        tech:    { name: 'استودیو فنی', sub: 'درس‌های تخصصی و کارگاهی' },
        physics: { name: 'رصدخانه فیزیک', sub: 'پوشه درس‌های فیزیک' },
        math:    { name: 'معبد ریاضی', sub: 'پوشه درس‌های ریاضی' },
        chem:    { name: 'آزمایشگاه شیمی', sub: 'پوشه درس‌های شیمی' },
        lang:    { name: 'درس‌های عمومی', sub: 'دینی، عربی، فارسی، زبان…' },
        biz:     { name: 'غیر فنی', sub: 'پوشه درس‌های غیر فنی' },
        scholar: { name: 'سایر درس‌ها', sub: 'هر درس دیگر دلخواه' },
      },
    },
    tajrobi: {
      label: 'علوم تجربی',
      sub: 'شیمی، فیزیک، ریاضی، عمومی و سایر درس‌ها (مثل زیست)',
      folders: ['chem', 'physics', 'math', 'lang', 'scholar'],
      meta: {
        chem:    { name: 'آزمایشگاه شیمی', sub: 'پوشه شیمی' },
        physics: { name: 'رصدخانه فیزیک', sub: 'پوشه فیزیک' },
        math:    { name: 'معبد ریاضی', sub: 'پوشه ریاضی' },
        lang:    { name: 'درس‌های عمومی', sub: 'دینی، عربی، فارسی، زبان…' },
        scholar: { name: 'سایر درس‌ها', sub: 'زیست، زمین‌شناسی و هر درس دیگر' },
      },
    },
    riazi: {
      label: 'ریاضی‌فیزیک',
      sub: 'ریاضی، فیزیک، شیمی، عمومی و سایر درس‌ها (مثل گسسته)',
      folders: ['math', 'physics', 'chem', 'lang', 'scholar'],
      meta: {
        math:    { name: 'معبد ریاضی', sub: 'حسابان، هندسه، آمار و…' },
        physics: { name: 'رصدخانه فیزیک', sub: 'پوشه فیزیک' },
        chem:    { name: 'آزمایشگاه شیمی', sub: 'پوشه شیمی' },
        lang:    { name: 'درس‌های عمومی', sub: 'دینی، عربی، فارسی، زبان…' },
        scholar: { name: 'سایر درس‌ها', sub: 'گسسته و هر درس دیگر' },
      },
    },
    ensani: {
      label: 'علوم انسانی',
      sub: 'ادبیات و عمومی، ریاضی، غیر فنی و سایر درس‌ها',
      folders: ['lang', 'math', 'biz', 'scholar'],
      meta: {
        lang:    { name: 'درس‌های عمومی و ادبیات', sub: 'فارسی، عربی، دینی، زبان…' },
        math:    { name: 'معبد ریاضی', sub: 'پوشه ریاضی و آمار' },
        biz:     { name: 'غیر فنی', sub: 'اقتصاد و مهارت‌ها' },
        scholar: { name: 'سایر درس‌ها', sub: 'تاریخ، فلسفه، جامعه‌شناسی و…' },
      },
    },
  };
  const ALL_FOLDER_META = {
    tech:    { name: 'استودیو فنی', sub: 'تخصصی و فنی' },
    physics: { name: 'رصدخانه فیزیک', sub: 'فیزیک' },
    math:    { name: 'معبد ریاضی', sub: 'ریاضی' },
    chem:    { name: 'آزمایشگاه شیمی', sub: 'شیمی' },
    lang:    { name: 'درس‌های عمومی', sub: 'عمومی و زبان' },
    biz:     { name: 'غیر فنی', sub: 'غیر فنی و مهارت' },
    scholar: { name: 'سایر درس‌ها', sub: 'سایر درس‌ها' },
  };
  const LEGACY_SEED_IDS = new Set([
    'c_tech', 'c_phys', 'c_math', 'c_chem', 'c_gen', 'c_biz',
    'c_bio', 'c_chm', 'c_phy', 'c_mth', 'c_gnr', 'c_cal', 'c_phr',
    'c_dis', 'c_chr', 'c_gn2', 'c_lit', 'c_eco', 'c_mte', 'c_his',
  ]);

  const getTrackDef = () => TRACKS[data.track] || TRACKS.fanni;
  const folderMeta = (biome) => getTrackDef().meta[biome] || ALL_FOLDER_META[biome] || ALL_FOLDER_META.scholar;
  const folderCourses = (biome) => (data.courses || []).filter((c) => c.biome === biome);
  const modeLabel = (mode) => mode === 'module' ? 'پودمان' : (mode === 'chapter' ? 'فصل' : 'کل درس');
  const isSinglePlaceholderUnit = (u) => {
    const t = normFa(u?.title || '');
    return t === normFa('کل درس') || t === normFa('کل');
  };
  const uSeed = (id, title, pct = 0) => ({
    id, title, pct, note: '',
    tags: { study: pct >= 100 ? 'done' : 'off', practice: 'off', test: 'off', review: 'off' },
    custom: [],
  });
  function nextCleanUnitNumber(units, mode) {
    const prefix = mode === 'module' ? 'پودمان' : 'فصل';
    const used = new Set();
    const enDigit = (s) => String(s || '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
    for (const u of (units || [])) {
      const m = enDigit(u.title).match(new RegExp(`^\\s*${prefix}\\s*(\\d+)\\s*$`));
      if (m) used.add(Number(m[1]));
    }
    let n = 1;
    while (used.has(n)) n++;
    return n;
  }
  function makeInitialUnits(mode, count) {
    const safeCnt = mode === 'single' ? 1 : Math.max(1, Math.min(12, Number(count) || 4));
    const ts = Date.now();
    if (mode === 'single') return [uSeed(`u_${ts}_0`, 'کل درس', 0)];
    const prefix = mode === 'module' ? 'پودمان' : 'فصل';
    return Array.from({ length: safeCnt }, (_, i) => uSeed(`u_${ts}_${i}`, `${prefix} ${toFa(i + 1)}`, 0));
  }
  function nearestSpinStage(biome, st) {
    const set = SPIN_AVAILABLE[biome];
    if (!set || !set.size) return null;
    if (set.has(st)) return st;
    return Array.from(set).sort((a, b) => Math.abs(a - st) - Math.abs(b - st))[0];
  }

  let data = {
    version: 1,
    track: 'fanni',
    trackChosen: false,
    viewMode: 'grid',
    skyMode: 'auto',
    soundOn: true,
    hypeSeen: false,
    hypeBannerDismissed: false,
    seeded: true,
    dismissedLessons: [],
    courses: [],
  };
  let callbacks = {
    onAddTask: null,
    onStartStudy: null,
    onOpenTab: null,
    onOpenChkh: null,
    onChkhAction: null,
    onConfetti: null,
    getLessons: () => [],
    getHistory: () => ({}),
    getLiveState: () => ({}),
  };

  let mounted = false;
  let activeFolderBiome = null; // null = Track Picker or Folder Gallery; biome string = Folder Detail Studio
  let expandedUnitId = null;
  let activeFocusCourseId = '';
  let activeFocusUnitId = '';
  let wasTimerRunningOnCourse = false;
  let lastTimerLesson = '';
  let saveTimer = null;
  let toastTimer = null;

  // In-pane non-blocking toast — NEVER calls showStatus() or closes Hub!
  function showToast(msg, tone = 'info', ms = 2400) {
    const root = document.getElementById('sylRoot');
    if (!root || !msg) return;
    let el = document.getElementById('sylToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sylToast';
      el.className = 'syl-toast';
      root.appendChild(el);
    }
    el.textContent = msg;
    el.className = `syl-toast ${tone} show`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  // Lazy preload 360° turntable sheets
  const spinCache = new Map();
  let assetsPreloaded = false;
  function preloadAssets() {
    if (assetsPreloaded) return;
    assetsPreloaded = true;
    BIOME_ORDER.forEach((b) => {
      for (const s of (SPIN_AVAILABLE[b] || [])) {
        const img = new Image();
        img.src = `assets/islands/spin/${b}_s${s}.webp`;
        spinCache.set(`${b}_s${s}`, img);
      }
    });
  }

  // ===== 6+1 Biome Web Audio Foley =====
  let audioCtx = null;
  let lastTickVal = -1;
  let lastTickBiome = '';
  function ensureAudio() {
    if (!data.soundOn) return null;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch { return null; }
  }
  function playBiomeTick(biome, pct = 50) {
    if (pct === lastTickVal && biome === lastTickBiome) return;
    lastTickVal = pct; lastTickBiome = biome;
    const ctx = ensureAudio(); if (!ctx) return;
    const now = ctx.currentTime;
    const t = Math.max(0, Math.min(1, pct / 100));
    try {
      if (biome === 'chem') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(270 + t * 240, now); o.frequency.exponentialRampToValueAtTime(640 + t * 340, now + 0.065);
        g.gain.setValueAtTime(0.036, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.085);
      } else if (biome === 'tech') {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'square'; o.frequency.setValueAtTime(520 + t * 380, now);
        f.type = 'lowpass'; f.frequency.setValueAtTime(1600, now);
        g.gain.setValueAtTime(0.02, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
        o.connect(f); f.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.045);
      } else if (biome === 'math') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(260 + t * 140, now); o.frequency.exponentialRampToValueAtTime(140, now + 0.036);
        g.gain.setValueAtTime(0.045, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.05);
      } else if (biome === 'physics') {
        const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o2.type = 'sine';
        o.frequency.setValueAtTime(660 + t * 440, now); o2.frequency.setValueAtTime((660 + t * 440) * 2, now);
        g.gain.setValueAtTime(0.025, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        o.connect(g); o2.connect(g); g.connect(ctx.destination); o.start(now); o2.start(now); o.stop(now + 0.15); o2.stop(now + 0.15);
      } else if (biome === 'lang') {
        const len = Math.floor(ctx.sampleRate * 0.055);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const arr = buf.getChannelData(0);
        for (let i = 0; i < len; i++) arr[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource(); src.buffer = buf;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(1200 + t * 900, now); f.Q.value = 1.6;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.055, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        src.connect(f); f.connect(g); g.connect(ctx.destination); src.start(now);
      } else if (biome === 'scholar') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(520 + t * 280, now);
        g.gain.setValueAtTime(0.03, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.12);
      } else {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(420 + t * 180, now);
        g.gain.setValueAtTime(0.032, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.036);
      }
    } catch { /* audio optional */ }
  }
  function playPop(freq = 520) {
    const ctx = ensureAudio(); if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq, now); o.frequency.exponentialRampToValueAtTime(freq * 1.32, now + 0.09);
      g.gain.setValueAtTime(0.036, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.15);
    } catch { /* ignore */ }
  }
  function playGoldenChime() {
    const ctx = ensureAudio(); if (!ctx) return;
    try {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
      const now = ctx.currentTime;
      notes.forEach((n, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(n, now + i * 0.065);
        g.gain.setValueAtTime(0.001, now + i * 0.065);
        g.gain.linearRampToValueAtTime(0.05, now + i * 0.065 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.6);
        o.connect(g); g.connect(ctx.destination); o.start(now + i * 0.065); o.stop(now + i * 0.065 + 0.62);
      });
    } catch { /* ignore */ }
  }

  // ===== Calculations & Helpers =====
  const avgPct = (c) => c?.units?.length ? Math.round(c.units.reduce((s, u) => s + (Number(u.pct) || 0), 0) / c.units.length) : 0;
  function folderAvgPct(biome) {
    const list = folderCourses(biome);
    if (!list.length) return 0;
    const allUnits = list.flatMap((c) => c.units || []);
    return allUnits.length ? Math.round(allUnits.reduce((s, u) => s + (Number(u.pct) || 0), 0) / allUnits.length) : 0;
  }
  const countTodoInUnit = (u) => Object.values(u.tags || {}).filter((v) => v === 'todo').length + (u.custom || []).filter((x) => x.state === 'todo').length;
  const countTodoInFolder = (biome) => folderCourses(biome).reduce((s, c) => s + (c.units || []).reduce((su, u) => su + countTodoInUnit(u), 0), 0);
  const nextState = (st) => st === 'off' ? 'todo' : st === 'todo' ? 'done' : 'off';

  function getWeekMinutesForCourse(c) {
    const hist = callbacks.getHistory?.() || {};
    const target = normFa(c.matchLesson || c.name);
    if (!target) return 0;
    const keys = Object.keys(hist).sort().slice(-7);
    let sec = 0;
    for (const k of keys) {
      const byL = hist[k]?.byLesson;
      if (!byL || typeof byL !== 'object') continue;
      for (const [ln, sv] of Object.entries(byL)) {
        const nl = normFa(ln);
        if (nl && (nl === target || nl.includes(target) || target.includes(nl))) {
          sec += Math.max(0, Number(sv) || 0);
        }
      }
    }
    return Math.round(sec / 60);
  }
  function getWeekMinutesForFolder(biome) {
    return folderCourses(biome).reduce((s, c) => s + getWeekMinutesForCourse(c), 0);
  }
  function fmtMinsShort(m) {
    const mins = Math.max(0, Math.round(Number(m) || 0));
    if (!mins) return 'هنوز این هفته ثبت نشده';
    const h = Math.floor(mins / 60), r = mins % 60;
    return `این هفته: ${h ? toFa(h) + 'س ' : ''}${r ? toFa(r) + 'د' : ''}`;
  }
  function isCourseCurrentlyLive(c) {
    const ls = callbacks.getLiveState?.() || {};
    if (!ls.timerRunning) return false;
    const act = normFa(ls.activeLesson || '');
    if (!act) return false;
    const key = normFa(c.matchLesson || c.name);
    return Boolean(key && (act === key || act.includes(key) || key.includes(act)));
  }
  function isFolderCurrentlyLive(biome) {
    return folderCourses(biome).some(isCourseCurrentlyLive);
  }

  function collectUnassignedStudyfaLessons(extraLs = null) {
    const pool = new Map(); // norm -> raw
    const push = (raw) => {
      const s = String(raw || '').trim();
      if (!s || s.length < 2 || s.length > 64) return;
      const k = normFa(s);
      if (!k || k === normFa('چ.خ') || k === normFa('ج.خ')) return; // Never confuse event pet name as a lesson!
      if (!pool.has(k)) pool.set(k, s);
    };
    (callbacks.getLessons?.() || []).forEach(push);
    const ls = extraLs || callbacks.getLiveState?.() || {};
    if (Array.isArray(ls.lessons)) ls.lessons.forEach(push);
    const hist = callbacks.getHistory?.() || {};
    for (const day of Object.values(hist)) {
      if (day && day.byLesson && typeof day.byLesson === 'object') Object.keys(day.byLesson).forEach(push);
    }
    const assigned = new Set();
    for (const c of (data.courses || [])) {
      assigned.add(normFa(c.name));
      if (c.matchLesson) assigned.add(normFa(c.matchLesson));
    }
    const out = [];
    for (const [k, s] of pool.entries()) {
      if (!assigned.has(k)) out.push(s);
    }
    return out;
  }

  function persist(immediate = false) {
    clearTimeout(saveTimer);
    const run = () => window.studyfaAPI?.saveSyllabusState?.(data).catch(() => {});
    if (immediate) run();
    else saveTimer = setTimeout(run, 220);
  }

  function getNextMove() {
    const picks = [];
    for (const c of (data.courses || [])) {
      for (const u of (c.units || [])) {
        if ((Number(u.pct) || 0) < 100) {
          picks.push({ c, u, score: (c.pinned ? -100 : 0) + (Number(u.pct) || 0) - countTodoInUnit(u) * 8 });
        }
      }
    }
    picks.sort((a, b) => a.score - b.score);
    return picks[0] || null;
  }

  function getSummary() {
    const allUnits = (data.courses || []).flatMap((c) => c.units || []);
    const gPct = allUnits.length ? Math.round(allUnits.reduce((s, u) => s + (Number(u.pct) || 0), 0) / allUnits.length) : 0;
    return { courses: (data.courses || []).length, units: allUnits.length, pct: gPct, next: getNextMove() };
  }

  // ===== Living Sky & Per-Island Particle Engine =====
  let skyRaf = 0, lastAtmoTs = 0;
  let skyStars = [], skyClouds = [], skyBirds = [], shootingStars = [], shootCooldown = 3.2;
  const fxStateMap = new WeakMap();
  const REDUCE_MOTION = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function resolveSky() {
    if (data.skyMode && data.skyMode !== 'auto') return data.skyMode;
    const h = new Date().getHours();
    if (h >= 20 || h < 6) return 'night';
    if (h >= 17) return 'sunset';
    return 'day';
  }
  function initSkySeeds() {
    if (skyStars.length) return;
    for (let i = 0; i < 65; i++) skyStars.push({ x: Math.random(), y: Math.random() * 0.9, r: 0.7 + Math.random() * 1.7, ph: Math.random() * 6.28, sp: 0.9 + Math.random() * 2.0, tint: i % 5 === 0 ? '#fde68a' : i % 7 === 0 ? '#bae6fd' : '#ffffff' });
    for (let i = 0; i < 6; i++) skyClouds.push({ x: Math.random() * 1.25 - 0.12, y: 0.08 + (i % 4) * 0.20, sc: 0.65 + Math.random() * 0.65, vx: 0.005 + Math.random() * 0.006, op: 0.4 + Math.random() * 0.3 });
    for (let i = 0; i < 4; i++) skyBirds.push({ x: Math.random() * 1.2, y: 0.12 + Math.random() * 0.35, vx: 0.018 + Math.random() * 0.012, ph: Math.random() * 6, sc: 0.65 + Math.random() * 0.45 });
  }
  function makeParticle(p, biome, initT = 0, isHero = false) {
    p.biome = biome; p.ph = Math.random() * 6.28; p.ang = Math.random() * 6.28; p.spin = (Math.random() - 0.5) * 2.2;
    p.sz = (isHero ? 1.25 : 0.92) * (2.4 + Math.random() * 2.8);
    if (biome === 'chem') { p.x = 0.56 + (Math.random() - 0.5) * 0.34; p.y = 0.52 - initT * 0.48; p.vx = (Math.random() - 0.5) * 0.03; p.vy = -0.14 - Math.random() * 0.11; p.col = ['#34d399', '#22d3ee', '#f472b6'][Math.floor(Math.random() * 3)]; p.life = 0.6 + Math.random() * 0.4; }
    else if (biome === 'lang') { p.x = Math.random(); p.y = initT * 0.92; p.vx = 0.055 + Math.random() * 0.045; p.vy = 0.10 + Math.random() * 0.08; p.col = ['#fbcfe8', '#f9a8d4', '#fda4af'][Math.floor(Math.random() * 3)]; p.life = 0.72 + Math.random() * 0.28; }
    else if (biome === 'tech') { p.x = 0.22 + Math.random() * 0.56; p.y = 0.78 - initT * 0.68; p.vx = (Math.random() - 0.5) * 0.02; p.vy = -0.11 - Math.random() * 0.08; p.col = Math.random() > 0.35 ? '#38bdf8' : '#34d399'; p.life = 0.55 + Math.random() * 0.4; }
    else if (biome === 'physics') { p.rx = 0.24 + Math.random() * 0.18; p.ry = 0.12 + Math.random() * 0.13; p.tilt = (Math.random() - 0.5) * 0.9; p.sp = (Math.random() > 0.5 ? 1 : -1) * (0.7 + Math.random() * 0.8); p.ang = initT * 6.28; p.col = ['#c084fc', '#38bdf8', '#fde047'][Math.floor(Math.random() * 3)]; p.life = 0.75 + Math.random() * 0.25; }
    else if (biome === 'math') { p.x = 0.18 + Math.random() * 0.64; p.y = 0.75 - initT * 0.62; p.vx = Math.sin(p.ph) * 0.02; p.vy = -0.07 - Math.random() * 0.05; p.col = ['#fbbf24', '#2dd4bf', '#f59e0b'][Math.floor(Math.random() * 3)]; p.life = 0.65 + Math.random() * 0.35; }
    else if (biome === 'scholar') { p.x = 0.22 + Math.random() * 0.56; p.y = 0.72 - initT * 0.58; p.vx = Math.sin(p.ph) * 0.03; p.vy = -0.065 - Math.random() * 0.05; p.col = Math.random() > 0.3 ? '#fde68a' : '#5eead4'; p.life = 0.65 + Math.random() * 0.35; }
    else { p.x = 0.20 + Math.random() * 0.60; p.y = 0.78 - initT * 0.66; p.vx = (Math.random() - 0.5) * 0.02; p.vy = -0.10 - Math.random() * 0.08; p.col = Math.random() > 0.35 ? '#fcd34d' : '#6ee7b7'; p.life = 0.6 + Math.random() * 0.4; }
    return p;
  }
  function drawParticles(cv, dt, t, sky) {
    const r = cv.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    const biome = cv.dataset.biome || 'scholar';
    const pct = Number(cv.dataset.pct || 0);
    const isHero = cv.id === 'sylHeroFx';
    let st = fxStateMap.get(cv);
    const want = (isHero ? 15 : 8) + (pct >= 100 ? 5 : 0);
    if (!st || st.biome !== biome || st.parts.length !== want) {
      st = { biome, parts: Array.from({ length: want }, () => makeParticle({}, biome, Math.random(), isHero)) };
      fxStateMap.set(cv, st);
    }
    const boost = sky === 'night' ? 1.0 : sky === 'sunset' ? 0.92 : 0.78;
    for (const p of st.parts) {
      let x, y;
      if (biome === 'physics') {
        p.ang += p.sp * dt;
        const ca = Math.cos(p.ang) * p.rx, sa = Math.sin(p.ang) * p.ry;
        x = (0.5 + ca * Math.cos(p.tilt) - sa * Math.sin(p.tilt)) * r.width;
        y = (0.44 + ca * Math.sin(p.tilt) + sa * Math.cos(p.tilt)) * r.height;
      } else {
        p.x += (p.vx + (biome === 'lang' ? Math.sin(t * 1.8 + p.ph) * 0.045 : biome === 'chem' ? Math.sin(t * 2.6 + p.ph) * 0.03 : 0)) * dt;
        p.y += p.vy * dt; p.ang += p.spin * dt;
        if (p.y < -0.06 || p.y > 1.06 || p.x < -0.08 || p.x > 1.08) makeParticle(p, biome, 0, isHero);
        x = p.x * r.width; y = p.y * r.height;
      }
      const fade = biome === 'physics' ? 1 : Math.min(1, Math.min(p.y * 4, (1 - p.y) * 4));
      const a = Math.max(0.05, Math.min(1, p.life * fade * boost));
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.ang); ctx.globalAlpha = a;
      if (biome === 'chem') {
        ctx.beginPath(); ctx.arc(0, 0, p.sz, 0, 6.283); ctx.fillStyle = p.col; ctx.globalAlpha = a * 0.34; ctx.fill();
        ctx.globalAlpha = a * 0.92; ctx.strokeStyle = p.col; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-p.sz * 0.3, -p.sz * 0.3, p.sz * 0.28, 0, 6.283); ctx.fill();
      } else if (biome === 'lang') {
        ctx.fillStyle = p.col; ctx.beginPath(); ctx.ellipse(0, 0, p.sz * 1.1, p.sz * 0.6, 0, 0, 6.283); ctx.fill();
      } else if (biome === 'tech') {
        ctx.shadowColor = p.col; ctx.shadowBlur = sky === 'day' ? 3 : 8; ctx.fillStyle = p.col;
        ctx.fillRect(-p.sz * 0.5, -p.sz * 0.5, p.sz, p.sz);
      } else if (biome === 'math') {
        ctx.shadowColor = p.col; ctx.shadowBlur = sky === 'day' ? 3 : 8; ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.moveTo(0, -p.sz); ctx.lineTo(p.sz * 0.72, 0); ctx.lineTo(0, p.sz); ctx.lineTo(-p.sz * 0.72, 0); ctx.closePath(); ctx.fill();
      } else {
        ctx.shadowColor = p.col; ctx.shadowBlur = sky === 'day' ? 4 : 9; ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(0, 0, p.sz * 0.66, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }
  }
  function tickAtmo(now) {
    const pane = document.querySelector('.tab-pane[data-pane="lessons"]');
    if (!pane || pane.hidden || REDUCE_MOTION) { skyRaf = 0; return; }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastAtmoTs) / 1000));
    lastAtmoTs = now;
    const t = now / 1000;
    const sky = resolveSky();
    const wrap = document.getElementById('sylRoot');
    if (wrap && wrap.dataset.sky !== sky) wrap.dataset.sky = sky;
    const scv = document.getElementById('sylSkyCanvas');
    if (scv) {
      const sr = scv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const sw = Math.max(1, Math.round(sr.width * dpr)), sh = Math.max(1, Math.round(sr.height * dpr));
      if (scv.width !== sw || scv.height !== sh) { scv.width = sw; scv.height = sh; }
      const sctx = scv.getContext('2d');
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sctx.clearRect(0, 0, sr.width, sr.height);
      if (sky === 'night') {
        for (const s of skyStars) {
          const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
          sctx.save(); sctx.globalAlpha = tw * 0.72; sctx.fillStyle = s.tint;
          sctx.beginPath(); sctx.arc(s.x * sr.width, s.y * sr.height, s.r * 0.85, 0, 6.283); sctx.fill(); sctx.restore();
        }
        shootCooldown -= dt;
        if (shootCooldown <= 0) {
          shootingStars.push({ x: 0.45 + Math.random() * 0.52, y: 0.04 + Math.random() * 0.28, vx: -0.42 - Math.random() * 0.16, vy: 0.2 + Math.random() * 0.08, life: 1 });
          shootCooldown = 4.2 + Math.random() * 4.2;
        }
        shootingStars = shootingStars.filter((ss) => ss.life > 0.02);
        for (const ss of shootingStars) {
          ss.x += ss.vx * dt; ss.y += ss.vy * dt; ss.life -= dt * 0.9;
          const sx = ss.x * sr.width, sy = ss.y * sr.height, ex = sx - ss.vx * 130, ey = sy - ss.vy * 130;
          const g = sctx.createLinearGradient(sx, sy, ex, ey);
          g.addColorStop(0, `rgba(255,252,232,${ss.life * 0.85})`);
          g.addColorStop(0.4, `rgba(125,211,252,${ss.life * 0.55})`);
          g.addColorStop(1, 'rgba(125,211,252,0)');
          sctx.save(); sctx.strokeStyle = g; sctx.lineWidth = 2.2; sctx.lineCap = 'round';
          sctx.beginPath(); sctx.moveTo(sx, sy); sctx.lineTo(ex, ey); sctx.stroke(); sctx.restore();
        }
      } else {
        for (const c of skyClouds) {
          c.x += c.vx * dt; if (c.x > 1.18) c.x = -0.18;
          sctx.save(); sctx.translate(c.x * sr.width, c.y * sr.height); sctx.scale(c.sc * 0.78, c.sc * 0.78);
          sctx.globalAlpha = sky === 'sunset' ? 0.24 : 0.44;
          sctx.fillStyle = sky === 'sunset' ? '#ffd0a6' : '#ffffff';
          sctx.beginPath();
          sctx.ellipse(0, 6, 48, 16, 0, 0, 6.283);
          sctx.ellipse(-24, -2, 24, 18, 0, 0, 6.283);
          sctx.ellipse(4, -12, 28, 22, 0, 0, 6.283);
          sctx.ellipse(26, -2, 20, 15, 0, 0, 6.283);
          sctx.fill(); sctx.restore();
        }
        if (sky === 'day') {
          sctx.save(); sctx.strokeStyle = 'rgba(38,72,82,0.34)'; sctx.lineWidth = 1.4; sctx.lineCap = 'round';
          for (const b of skyBirds) {
            b.x += b.vx * dt; if (b.x > 1.12) b.x = -0.12;
            const bx = b.x * sr.width, by = (b.y + Math.sin(t * 1.4 + b.ph) * 0.015) * sr.height, fl = Math.sin(t * 5.2 + b.ph) * 3.5 * b.sc;
            sctx.beginPath(); sctx.moveTo(bx - 6 * b.sc, by + fl); sctx.quadraticCurveTo(bx - 3 * b.sc, by - 2.5 * b.sc, bx, by); sctx.quadraticCurveTo(bx + 3 * b.sc, by - 2.5 * b.sc, bx + 6 * b.sc, by + fl); sctx.stroke();
          }
          sctx.restore();
        }
      }
    }
    if (!activeFolderBiome) {
      document.querySelectorAll('#sylRoot .syl-fx-cv').forEach((cv) => drawParticles(cv, dt, t, sky));
    } else {
      const hc = document.getElementById('sylHeroFx');
      if (hc) drawParticles(hc, dt, t, sky);
    }
    skyRaf = requestAnimationFrame(tickAtmo);
  }
  function startAtmo() {
    initSkySeeds();
    if (!skyRaf && !REDUCE_MOTION) { lastAtmoTs = performance.now(); skyRaf = requestAnimationFrame(tickAtmo); }
  }
  function stopAtmo() {
    if (skyRaf) { cancelAnimationFrame(skyRaf); skyRaf = 0; }
  }

  // ===== 360° Turntable Controller =====
  const TURN_FRAMES = 16, CELL = 448;
  let spinAngle = 0, spinVel = 0, spinDragging = false, spinAuto = false, spinLastX = 0, spinRaf = 0, activeSheetKey = null;

  function drawSpinFrame() {
    if (!activeSheetKey) return;
    const cv = document.getElementById('sylHeroCv');
    const hint = document.getElementById('sylSpinHint');
    const img = spinCache.get(activeSheetKey);
    if (!cv || !img || !img.complete || !img.naturalWidth) return;
    const ctx = cv.getContext('2d');
    const norm = ((spinAngle % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES;
    const idx = Math.round(norm) % TURN_FRAMES;
    const col = idx % 4, row = Math.floor(idx / 4);
    ctx.clearRect(0, 0, CELL, CELL);
    ctx.drawImage(img, col * CELL, row * CELL, CELL, CELL, 0, 0, CELL, CELL);
    const deg = Math.round((idx / TURN_FRAMES) * 360) % 360;
    if (hint) hint.textContent = (spinDragging || spinAuto || Math.abs(spinVel) > 0.01) ? `🔄 زاویه ${toFa(deg)}°` : '🔄 بکش تا ۳۶۰° بچرخه';
  }
  function stepSpinLoop() {
    let keep = false;
    if (!spinDragging) {
      if (spinAuto) { spinAngle += 0.085; keep = true; }
      else if (Math.abs(spinVel) > 0.008) { spinAngle += spinVel; spinVel *= 0.91; keep = true; }
      else spinVel = 0;
      drawSpinFrame();
    }
    spinRaf = keep ? requestAnimationFrame(stepSpinLoop) : 0;
  }
  function showHeroVisual(biome, stage, animatePop = false) {
    const cv = document.getElementById('sylHeroCv');
    const imgFb = document.getElementById('sylHeroImg');
    const autoBtn = document.getElementById('sylSpinAuto');
    const hint = document.getElementById('sylSpinHint');
    if (!cv || !imgFb) return { el: null, changed: false };
    const key = `${biome}_s${stage}`;
    const has360 = Boolean(SPIN_AVAILABLE[biome]?.has(stage));
    if (has360) {
      const changed = activeSheetKey !== key;
      activeSheetKey = key;
      cv.hidden = false; imgFb.hidden = true;
      if (autoBtn) autoBtn.hidden = false;
      if (hint) hint.classList.add('has-360');
      const sh = spinCache.get(key);
      if (sh?.complete && sh.naturalWidth) drawSpinFrame();
      else if (sh) sh.addEventListener('load', () => { if (activeSheetKey === key) drawSpinFrame(); }, { once: true });
      if (changed && animatePop) { cv.classList.remove('upgrade-pop'); void cv.offsetWidth; cv.classList.add('upgrade-pop'); }
      return { el: cv, changed };
    }
    const nextSrc = `assets/islands/${biome}_s${stage}.webp`;
    const changed = activeSheetKey !== null || !String(imgFb.getAttribute('src') || '').endsWith(nextSrc);
    activeSheetKey = null;
    cv.hidden = true; imgFb.hidden = false;
    if (autoBtn) autoBtn.hidden = true;
    if (hint) { hint.classList.remove('has-360'); hint.textContent = '✨ نمای ۳بعدی (۳۶۰° در سطح پایه/۱۰۰٪)'; }
    imgFb.setAttribute('src', nextSrc);
    if (changed && animatePop) { imgFb.classList.remove('upgrade-pop'); void imgFb.offsetWidth; imgFb.classList.add('upgrade-pop'); }
    return { el: imgFb, changed };
  }

  // ===== Cinematic 360° Fly-To-Center Showcase =====
  let cineActive = false, cineRaf = 0, cineCleanupFn = null, cineGuardTimer = null;
  function abortCinematic() {
    if (cineGuardTimer) { clearTimeout(cineGuardTimer); cineGuardTimer = null; }
    if (typeof cineCleanupFn === 'function') {
      const fn = cineCleanupFn;
      cineCleanupFn = null;
      fn(false);
    } else {
      if (cineRaf) { cancelAnimationFrame(cineRaf); cineRaf = 0; }
      document.querySelectorAll('.syl-cine-stage').forEach((el) => el.remove());
      document.querySelectorAll('.is-launched').forEach((el) => el.classList.remove('is-launched'));
      cineActive = false;
    }
  }
  function drawSheetFrame(ctx, img, idxFloat, W, H) {
    if (!img || !img.complete || !img.naturalWidth) return false;
    const f0 = ((Math.floor(idxFloat) % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES;
    const tw = img.naturalWidth / 4, th = img.naturalHeight / 4;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, (f0 % 4) * tw, Math.floor(f0 / 4) * th, tw, th, 0, 0, W, H);
    return true;
  }
  function playIslandCinematic(cardEl, biome, onDone) {
    if (cineActive) return;
    const visualEl = cardEl?.querySelector('.syl-img, .syl-node-img') || cardEl;
    if (!visualEl) { onDone?.(); return; }
    const orig = visualEl.getBoundingClientRect();
    if (orig.width < 8 || orig.height < 8) { onDone?.(); return; }

    cineActive = true;
    const meta = folderMeta(biome);
    const pct = folderAvgPct(biome), st = stageOf(pct);
    const accent = BIOME_ACCENT[biome] || '#38bdf8';
    const spStage = nearestSpinStage(biome, st);
    const sheetKey = spStage != null ? `${biome}_s${spStage}` : null;
    const sheetImg = sheetKey ? (spinCache.get(sheetKey) || (() => {
      const i = new Image(); i.src = `assets/islands/spin/${sheetKey}.webp`; spinCache.set(sheetKey, i); return i;
    })()) : null;
    const fallbackImg = new Image(); fallbackImg.src = `assets/islands/${biome}_s${st}.webp`;

    cardEl.classList.add('is-launched');
    lastTickVal = -1;
    playBiomeTick(biome, 55);

    const stage = document.createElement('div');
    stage.className = 'syl-cine-stage';
    stage.style.setProperty('--cine-accent', accent);
    stage.innerHTML = `
      <div class="syl-cine-aura"></div>
      <div class="syl-cine-ring"></div>
      <canvas class="syl-cine-flyer" width="448" height="448"></canvas>
      <div class="syl-cine-cap"><span>${meta.name}</span><b>${toFa(pct)}٪</b><small>${STAGE_LABELS[st]}</small></div>
    `;
    document.body.appendChild(stage);
    const cv = stage.querySelector('canvas');
    const ctx = cv.getContext('2d');
    const auraEl = stage.querySelector('.syl-cine-aura');
    const ringEl = stage.querySelector('.syl-cine-ring');
    const capEl = stage.querySelector('.syl-cine-cap');

    const drawFrame = (degIdx) => {
      if (sheetImg && drawSheetFrame(ctx, sheetImg, degIdx, 448, 448)) return;
      if (fallbackImg.complete && fallbackImg.naturalWidth) {
        ctx.clearRect(0, 0, 448, 448); ctx.drawImage(fallbackImg, 0, 0, 448, 448);
      }
    };
    const setRect = (cx, cy, size, extraScale = 1) => {
      const w = size * extraScale, h = size * extraScale;
      cv.style.left = `${(cx - w / 2).toFixed(1)}px`; cv.style.top = `${(cy - h / 2).toFixed(1)}px`;
      cv.style.width = `${w.toFixed(1)}px`; cv.style.height = `${h.toFixed(1)}px`;
    };
    const setStageFx = (bgAlpha, heroAlpha) => {
      stage.style.opacity = bgAlpha.toFixed(3);
      if (auraEl) { auraEl.style.opacity = (heroAlpha * 0.94).toFixed(3); auraEl.style.transform = `translate(-50%, -50%) scale(${(0.55 + heroAlpha * 0.45).toFixed(3)})`; }
      if (ringEl) { ringEl.style.opacity = (heroAlpha * 0.62).toFixed(3); ringEl.style.transform = `translate(-50%, -2%) scale(${(0.45 + heroAlpha * 0.55).toFixed(3)})`; }
      if (capEl) { capEl.style.opacity = heroAlpha.toFixed(3); capEl.style.transform = `translate(-50%, ${(14 - heroAlpha * 14).toFixed(1)}px)`; }
    };

    const ox = orig.left + orig.width / 2, oy = orig.top + orig.height / 2;
    const os = Math.max(orig.width, orig.height);
    const tx = window.innerWidth / 2, ty = window.innerHeight / 2 - 14;
    const ts = Math.min(352, Math.min(window.innerWidth, window.innerHeight) * 0.56);

    setRect(ox, oy, os, 1); setStageFx(0.12, 0); drawFrame(0);
    const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
    const easeInOutCubic = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const TOTAL = 2050, T_DIP = 160, T_FLY = 620, T_SPIN = 1580;
    const startTs = performance.now();
    let finished = false, lastSoundIdx = -1;

    const cleanup = (callNext = true) => {
      if (finished) return;
      finished = true;
      if (cineGuardTimer) { clearTimeout(cineGuardTimer); cineGuardTimer = null; }
      if (cineCleanupFn === cleanup) cineCleanupFn = null;
      if (cineRaf) { cancelAnimationFrame(cineRaf); cineRaf = 0; }
      cardEl.classList.remove('is-launched');
      cardEl.classList.add('is-landed');
      setTimeout(() => cardEl.classList.remove('is-landed'), 520);
      stage.remove();
      cineActive = false;
      if (callNext) setTimeout(() => onDone?.(), 75);
    };
    cineCleanupFn = cleanup;
    // Hard fail-safe so the full-screen overlay can NEVER lock the user's mouse!
    cineGuardTimer = setTimeout(() => cleanup(true), TOTAL + 550);
    stage.addEventListener('click', () => cleanup(true));

    const tick = (now) => {
      if (finished) return;
      const el = now - startTs;
      if (el < T_DIP) {
        const p = el / T_DIP;
        setRect(ox, oy + Math.sin(p * Math.PI) * 7, os, 1 - Math.sin(p * Math.PI) * 0.06);
        setStageFx(0.12 + p * 0.25, 0); drawFrame(0);
      } else if (el < T_FLY) {
        const p = easeOutCubic((el - T_DIP) / (T_FLY - T_DIP));
        setRect(ox + (tx - ox) * p, oy + (ty - oy) * p - Math.sin(p * Math.PI) * 40, os + (ts - os) * p, 1);
        setStageFx(0.37 + p * 0.63, p); drawFrame(p * 1.2);
      } else if (el < T_SPIN) {
        const p = easeInOutCubic((el - T_FLY) / (T_SPIN - T_FLY));
        setRect(tx, ty + Math.sin(p * Math.PI * 2) * 5, ts, 1 + Math.sin(p * Math.PI) * 0.05);
        setStageFx(1, 1); drawFrame(p * TURN_FRAMES);
        const q = Math.floor(p * 4);
        if (q !== lastSoundIdx && q < 4) { lastSoundIdx = q; playBiomeTick(biome, 40 + q * 15); }
      } else if (el < TOTAL) {
        const p = easeInOutCubic((el - T_SPIN) / (TOTAL - T_SPIN));
        setRect(tx + (ox - tx) * p, ty + (oy - ty) * p - Math.sin(p * Math.PI) * 24, ts + (os - ts) * p, 1);
        setStageFx(1 - p, Math.max(0, 1 - p * 2.2)); drawFrame(0);
      } else {
        playPop(540); cleanup(true); return;
      }
      cineRaf = requestAnimationFrame(tick);
    };
    cineRaf = requestAnimationFrame(tick);
  }

  // ===== DOM Mount =====
  function mountDom() {
    if (mounted) return;
    const host = document.getElementById('syllabusHost');
    if (!host) return;
    mounted = true;
    host.innerHTML = `
      <div class="syl-root" id="sylRoot" data-sky="${resolveSky()}">
        <canvas class="syl-sky-cv" id="sylSkyCanvas" aria-hidden="true"></canvas>
        <div class="syl-body">
          <div class="syl-topbar">
            <div class="syl-top-right">
              <div class="syl-sky-pills" role="group" aria-label="چرخه آسمان">
                <button type="button" class="syl-sky-btn" data-sky="auto">🕒</button>
                <button type="button" class="syl-sky-btn" data-sky="day">☀️</button>
                <button type="button" class="syl-sky-btn" data-sky="sunset">🌅</button>
                <button type="button" class="syl-sky-btn" data-sky="night">🌙</button>
              </div>
              <button type="button" class="syl-ico-pill" id="sylMuteBtn" title="قطع/وصل صدای لمسی">🔊</button>
              <button type="button" class="syl-chkh-pill" id="sylChkhPill" title="رویداد ۵ روزه پت افسانه‌ای ج.خ" hidden>🦉 <span id="sylChkhPts">۰</span> امتیاز</button>
            </div>
            <div class="syl-track-pills" id="sylTopLeft">
              <button type="button" class="syl-org-btn" id="sylOrgBtn" hidden>✨ <span id="sylOrgCnt">۰</span> درس استادیفا آماده دسته‌بندی</button>
              <button type="button" class="syl-sync-btn" id="sylChangeTrackBtn">🎓 تغییر رشته</button>
            </div>
          </div>

          <!-- VIEW 0: FIRST-TIME TRACK PICKER -->
          <div class="syl-view" id="sylViewTrack" hidden>
            <div class="syl-tp-wrap">
              <h2>اول رشته‌ت رو انتخاب کن 🎓</h2>
              <p>پوشه‌های سه‌بعدی متناسب با رشته‌ت ساخته میشن؛ بعد هر درسی که خودت می‌خوای رو از استادیفا یا دستی می‌ذاری داخل پوشه خودش — پودمان‌به‌پودمان، فصل‌به‌فصل یا کلی!</p>
              <div class="syl-tp-grid" id="sylTrackGrid"></div>
            </div>
          </div>

          <!-- VIEW 1: CATEGORY FOLDER ISLANDS GALLERY / SKY ARCHIPELAGO -->
          <div class="syl-view" id="sylViewGallery" hidden>
            <div class="syl-hero-row">
              <div class="syl-next-card" id="sylNextCard">
                <img id="sylNmImg" src="assets/islands/scholar_s0.webp" alt="" />
                <div class="syl-nm-copy">
                  <span class="syl-nm-kicker">✨ قدم بعدی</span>
                  <strong id="sylNmTitle">—</strong>
                  <span id="sylNmSub">—</span>
                </div>
                <button type="button" class="syl-cta" id="sylNmGoBtn">ادامه ←</button>
              </div>
              <div class="syl-mastery-pod">
                <div class="syl-ring-wrap">
                  <progress class="syl-ring" id="sylGlobalRing" value="0" max="100"></progress>
                  <div class="syl-ring-lbl"><strong id="sylGlobalPct">۰٪</strong><small>تسلط کل</small></div>
                </div>
                <div class="syl-pod-meta">
                  <span id="sylGlobalMeta">—</span>
                  <button type="button" class="syl-add-btn" id="sylOpenAddBtn">+ افزودن درس</button>
                </div>
              </div>
            </div>

            <div class="syl-view-bar">
              <div class="syl-sw">
                <button type="button" class="syl-sw-btn" data-vmode="grid">⊞ گرید</button>
                <button type="button" class="syl-sw-btn" data-vmode="sky">✦ آسمانِ آزاد</button>
              </div>
              <span class="syl-offline-hint">🔒 ذخیره ۱۰۰٪ آفلاین روی سیستم + بکاپ روزانه</span>
            </div>

            <div class="syl-grid" id="sylGrid"></div>
            <div class="syl-sky-map" id="sylSkyMap" hidden>
              <svg class="syl-links-svg" id="sylLinksSvg"></svg>
              <div class="syl-core" id="sylCore"><strong id="sylCorePct">۰٪</strong><span>تسلط کل</span></div>
              <div id="sylSkyNodes"></div>
            </div>
          </div>

          <!-- VIEW 2: FOLDER DETAIL STUDIO (360° Turntable + User Lessons inside this folder) -->
          <div class="syl-view" id="sylViewDetail" hidden>
            <div class="syl-det-top">
              <button type="button" class="syl-back-btn" id="sylBackBtn">→ بازگشت به پوشه‌ها</button>
              <div class="syl-det-actions">
                <span class="syl-wk-pill" id="sylWkPill">—</span>
                <button type="button" class="syl-cta" id="sylFolderAddBtn">+ افزودن درس به این پوشه</button>
              </div>
            </div>
            <div class="syl-studio-grid">
              <aside class="syl-pedestal" id="sylPedestal">
                <div class="syl-ped-head">
                  <h3 id="sylDetName">—</h3>
                  <span class="syl-det-pct" id="sylDetPct">۰٪</span>
                </div>
                <div class="syl-hero-3d" id="sylHeroWrap" title="بگیر و بکش تا ۳۶۰° بچرخه!">
                  <div class="syl-hero-shadow"></div>
                  <canvas class="syl-hero-cv" id="sylHeroCv" width="448" height="448"></canvas>
                  <img class="syl-hero-img" id="sylHeroImg" src="assets/islands/tech_s0.webp" alt="" hidden />
                  <canvas class="syl-fx-cv syl-hero-fx" id="sylHeroFx"></canvas>
                </div>
                <div class="syl-spin-hud">
                  <span class="syl-spin-hint has-360" id="sylSpinHint">🔄 بکش تا ۳۶۰° بچرخه</span>
                  <button type="button" class="syl-spin-auto" id="sylSpinAuto">▶ چرخش</button>
                  <button type="button" class="syl-snd-btn" id="sylSndBtn" title="تست صدای این دنیا">🔊</button>
                </div>
                <div class="syl-det-cap" id="sylDetCap">—</div>
                <div class="syl-stage-dots" id="sylStageDots"></div>
              </aside>
              <div class="syl-deck">
                <div class="syl-deck-head">
                  <span id="sylDeckSub">—</span>
                  <span style="font-size:9px;opacity:0.78;">دابل‌کلیک روی نام درس = ویرایش</span>
                </div>
                <div class="syl-units" id="sylLessonsList"></div>
              </div>
            </div>
          </div>
        </div>
        <div class="syl-drag-bubble" id="sylDragBubble">۰٪</div>
      </div>

      <!-- Add Lesson into Folder Dialog -->
      <dialog class="syl-dlg syl-dlg-add" id="sylAddDlg">
        <div class="syl-dlg-head">
          <div class="syl-dlg-title">
            <span class="syl-dlg-ico"><img src="assets/islands/scholar_s4.webp" alt="" /></span>
            <div>
              <h3>افزودن درس جدید</h3>
              <small>از استادیفات بردار یا اسم دلخواه بنویس و بذارش داخل پوشه</small>
            </div>
          </div>
          <button type="button" class="syl-dlg-x" id="sylDlgClose" aria-label="بستن">×</button>
        </div>
        <form id="sylAddForm" class="syl-dlg-form" novalidate>
          <div class="syl-fld" id="sylPickWrap" hidden>
            <div class="syl-fld-top">
              <label>انتخاب سریع از درس‌های استادیفات</label>
              <input id="sylPickSearch" class="syl-search-inp" type="search" placeholder="جستجو…" hidden />
            </div>
            <div class="syl-pick-chips" id="sylStudyfaChips"></div>
          </div>

          <div class="syl-fld">
            <label for="sylNewName">نام درس</label>
            <div class="syl-inp-wrap">
              <input id="sylNewName" class="syl-inp" type="text" placeholder="مثلاً اسم درس رو بنویس یا از بالا بزن روش…" required maxlength="64" autocomplete="off" />
              <button type="button" class="syl-inp-clr" id="sylNameClear" hidden aria-label="پاک کردن">×</button>
            </div>
            <div class="syl-dup-warn" id="sylDupWarn" hidden></div>
          </div>

          <div class="syl-fld">
            <label>قرار بگیره در پوشه:</label>
            <div class="syl-folder-cards" id="sylFolderGrid" role="radiogroup" aria-label="انتخاب پوشه"></div>
            <input type="hidden" id="sylFolderPick" value="" />
          </div>

          <div class="syl-fld">
            <label>چجوری پیشرفتش رو دنبال کنی؟</label>
            <div class="syl-mode-cards" id="sylModeRow" role="radiogroup" aria-label="ساختار پیشرفت">
              <button type="button" class="syl-mode-card active" data-mode="module">
                <span class="syl-mc-ico">🧱</span>
                <strong>پودمان‌به‌پودمان</strong>
                <small>پودمان ۱، ۲، …</small>
              </button>
              <button type="button" class="syl-mode-card" data-mode="chapter">
                <span class="syl-mc-ico">📑</span>
                <strong>فصل‌به‌فصل</strong>
                <small>فصل ۱، ۲، …</small>
              </button>
              <button type="button" class="syl-mode-card" data-mode="single">
                <span class="syl-mc-ico">🎯</span>
                <strong>کلی (یک‌تکه)</strong>
                <small>یک نوار درصد ساده</small>
              </button>
            </div>
          </div>

          <div class="syl-count-panel" id="sylCountWrap">
            <div class="syl-count-top">
              <span id="sylCountLbl">تعداد پودمان</span>
              <div class="syl-stepper" dir="ltr" role="group" aria-label="تعداد بخش‌ها">
                <button type="button" class="syl-step-btn" id="sylCntDec" aria-label="کم کردن">−</button>
                <input id="sylNewCount" class="syl-step-val" type="number" min="1" max="12" value="5" aria-label="تعداد" />
                <button type="button" class="syl-step-btn" id="sylCntInc" aria-label="زیاد کردن">+</button>
              </div>
              <div class="syl-quick-cnts" id="sylQuickCnts">
                <button type="button" data-cnt="3">۳</button>
                <button type="button" data-cnt="4">۴</button>
                <button type="button" data-cnt="5">۵</button>
                <button type="button" data-cnt="6">۶</button>
                <button type="button" data-cnt="8">۸</button>
              </div>
            </div>
            <div class="syl-unit-preview" id="sylUnitPreview"></div>
          </div>

          <div class="syl-single-note" id="sylSingleNote" hidden>
            <span>✓</span>
            <div><strong>یک نوار درصد تمیز و جمع‌وجور برای کل درس ساخته می‌شه.</strong> هر وقت خواستی می‌تونی با یک کلیک تبدیلش کنی به پودمان یا فصل، بدون هیچ حذف یا دردسری!</div>
          </div>

          <div class="syl-dlg-foot">
            <button type="button" class="syl-btn-ghost" id="sylDlgCancel">انصراف</button>
            <button type="submit" class="syl-cta syl-cta-lg" id="sylAddSubmitBtn">افزودن به پوشه ←</button>
          </div>
        </form>
      </dialog>

      <!-- Quick Studyfa Organizer Dialog (visual cards, 1-click folder pills, bulk bar!) -->
      <dialog class="syl-dlg syl-dlg-org" id="sylOrgDlg">
        <div class="syl-dlg-head">
          <div class="syl-dlg-title">
            <span class="syl-dlg-ico"><img src="assets/islands/tech_s4.webp" alt="" /></span>
            <div>
              <h3>دسته‌بندی سریع درس‌های استادیفا</h3>
              <small>روی پوشه هر درس بزن تا همون لحظه انتخاب بشه — می‌تونی چندتا رو باهم هم تنظیم کنی</small>
            </div>
          </div>
          <button type="button" class="syl-dlg-x" id="sylOrgClose" aria-label="بستن">×</button>
        </div>

        <div class="syl-org-bar" id="sylOrgBar">
          <div class="syl-org-bar-row">
            <input id="sylOrgSearch" class="syl-search-inp syl-org-search" type="search" placeholder="🔍 جستجو در درس‌ها…" />
            <div class="syl-org-bulk-acts">
              <button type="button" class="syl-mini-pill" id="sylOrgSelAll">انتخاب همه</button>
              <button type="button" class="syl-mini-pill" id="sylOrgClearAll">پاک کردن</button>
            </div>
          </div>
          <div class="syl-org-bulk-row" id="sylOrgBulkRow" hidden>
            <span class="syl-org-bulk-lbl">اعمال سریع روی <b id="sylOrgBulkCnt">۰</b> درس انتخاب‌شده:</span>
            <div class="syl-org-bulk-folders" id="sylOrgBulkFolders"></div>
            <div class="syl-org-bulk-modes" id="sylOrgBulkModes">
              <button type="button" data-bm="module">پودمان</button>
              <button type="button" data-bm="chapter">فصل</button>
              <button type="button" data-bm="single">کلی</button>
            </div>
          </div>
        </div>

        <div class="syl-org-list" id="sylOrgList"></div>

        <div class="syl-dlg-foot syl-org-foot">
          <span class="syl-org-status" id="sylOrgStatus">هنوز درسی انتخاب نشده</span>
          <div class="syl-dlg-foot-btns">
            <button type="button" class="syl-btn-ghost" id="sylOrgCancel">بستن</button>
            <button type="button" class="syl-cta syl-cta-lg" id="sylOrgSaveBtn" disabled>ثبت درس‌های انتخاب‌شده</button>
          </div>
        </div>
      </dialog>

      <!-- Post-study Check-in Dialog -->
      <dialog class="syl-dlg syl-dlg-post" id="sylPostDlg">
        <div class="syl-dlg-head">
          <div class="syl-dlg-title">
            <span class="syl-dlg-ico"><img src="assets/islands/physics_s4.webp" alt="" /></span>
            <div>
              <h3>چقدر از این بخش جلو رفتی؟</h3>
              <small>درصد رو بکش تا جزیره فوراً آپدیت بشه</small>
            </div>
          </div>
          <button type="button" class="syl-dlg-x" id="sylPostClose" aria-label="بستن">×</button>
        </div>
        <form id="sylPostForm">
          <div class="syl-post-top">
            <img id="sylPostImg" src="assets/islands/scholar_s0.webp" alt="" />
            <div><strong id="sylPostTitle">—</strong><span id="sylPostSub">—</span></div>
          </div>
          <div class="syl-post-sl">
            <input type="range" class="syl-slider" id="sylPostSlider" min="0" max="100" step="5" value="0" />
            <b id="sylPostPct">۰٪</b>
          </div>
          <div class="syl-dlg-foot">
            <button type="button" class="syl-btn-ghost" id="sylPostCancel">بعداً</button>
            <button type="submit" class="syl-cta syl-cta-lg">ثبت درصد ✨</button>
          </div>
        </form>
      </dialog>
    `;

    // Sky & Mute controls
    host.querySelectorAll('.syl-sky-btn').forEach((b) => b.addEventListener('click', () => {
      data.skyMode = b.dataset.sky; syncTopControls(); persist(); playPop(540);
    }));
    document.getElementById('sylMuteBtn').addEventListener('click', () => {
      data.soundOn = !data.soundOn; syncTopControls(); persist();
    });
    document.getElementById('sylChkhPill')?.addEventListener('click', () => callbacks.onOpenChkh?.());
    document.getElementById('sylChangeTrackBtn').addEventListener('click', () => {
      activeFolderBiome = null;
      renderTrackPicker();
    });
    document.getElementById('sylOrgBtn').addEventListener('click', openOrganizerDialog);
    document.getElementById('sylOrgClose').addEventListener('click', () => document.getElementById('sylOrgDlg').close());
    document.getElementById('sylOrgCancel').addEventListener('click', () => document.getElementById('sylOrgDlg').close());
    document.getElementById('sylOrgSaveBtn').addEventListener('click', commitOrganizerDialog);

    host.querySelectorAll('.syl-sw-btn').forEach((b) => b.addEventListener('click', () => {
      data.viewMode = b.dataset.vmode; persist(); playPop(data.viewMode === 'sky' ? 620 : 480); renderGallery();
    }));

    document.getElementById('sylBackBtn').addEventListener('click', () => {
      activeFolderBiome = null; spinAuto = false; spinVel = 0; playPop(420); render();
    });
    document.getElementById('sylSndBtn').addEventListener('click', () => {
      const b = activeFolderBiome || 'scholar';
      lastTickVal = -1; playBiomeTick(b, 65);
      showToast(`🔊 صدای دنیا: ${BIOME_SOUND_NAMES[b] || 'لمسی'}`, 'info');
    });

    // 360° Drag-to-spin physics
    const heroWrap = document.getElementById('sylHeroWrap');
    const spinAutoBtn = document.getElementById('sylSpinAuto');
    heroWrap.addEventListener('pointerdown', (e) => {
      if (!activeSheetKey) return;
      spinDragging = true; spinAuto = false;
      spinAutoBtn.classList.remove('active'); spinAutoBtn.textContent = '▶ چرخش';
      spinVel = 0; spinLastX = e.clientX;
      heroWrap.classList.add('is-spinning'); heroWrap.setPointerCapture(e.pointerId);
    });
    heroWrap.addEventListener('pointermove', (e) => {
      if (!spinDragging || !activeSheetKey) return;
      const dx = e.clientX - spinLastX; spinLastX = e.clientX;
      const prevIdx = Math.round(((spinAngle % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES) % TURN_FRAMES;
      spinAngle -= dx * 0.055; spinVel = -dx * 0.055;
      const nextIdx = Math.round(((spinAngle % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES) % TURN_FRAMES;
      if (nextIdx !== prevIdx) playBiomeTick(activeFolderBiome || 'scholar', 30 + nextIdx * 4);
      drawSpinFrame();
    });
    const endSpin = () => {
      if (!spinDragging) return;
      spinDragging = false; heroWrap.classList.remove('is-spinning');
      if (!spinRaf) spinRaf = requestAnimationFrame(stepSpinLoop);
    };
    heroWrap.addEventListener('pointerup', endSpin);
    heroWrap.addEventListener('pointercancel', endSpin);
    spinAutoBtn.addEventListener('click', () => {
      if (!activeSheetKey) return;
      spinAuto = !spinAuto;
      spinAutoBtn.classList.toggle('active', spinAuto);
      spinAutoBtn.textContent = spinAuto ? '⏸ توقف' : '▶ چرخش';
      playPop(spinAuto ? 580 : 420);
      if (spinAuto && !spinRaf) spinRaf = requestAnimationFrame(stepSpinLoop);
    });

    // Add Lesson Dialog — Visual 3D Folder Cards + Stepper + Structure Preview + Duplicate Guard
    let pickMode = 'module';
    let pickBiome = '';
    const dlg = document.getElementById('sylAddDlg');
    const nameInp = document.getElementById('sylNewName');
    const nameClear = document.getElementById('sylNameClear');
    const dupWarn = document.getElementById('sylDupWarn');
    const cntInp = document.getElementById('sylNewCount');
    const pickSearch = document.getElementById('sylPickSearch');
    const submitBtn = document.getElementById('sylAddSubmitBtn');
    const folderGrid = document.getElementById('sylFolderGrid');
    const folderHidden = document.getElementById('sylFolderPick');
    const previewEl = document.getElementById('sylUnitPreview');

    const clampCnt = (v) => Math.max(1, Math.min(12, Math.round(Number(v) || 4)));
    const refreshDupWarn = () => {
      const val = nameInp.value.trim();
      if (nameClear) nameClear.hidden = !val;
      const nVal = normFa(val);
      if (!nVal) { dupWarn.hidden = true; return; }
      const hit = (data.courses || []).find((c) => normFa(c.name) === nVal);
      if (hit) {
        dupWarn.hidden = false;
        dupWarn.textContent = `توجه: «${hit.name}» الان داخل پوشه «${folderMeta(hit.biome).name}» وجود داره.`;
      } else { dupWarn.hidden = true; }
    };
    const renderUnitPreview = () => {
      const cnt = clampCnt(cntInp.value);
      const prefix = pickMode === 'module' ? 'پودمان' : 'فصل';
      const show = Math.min(cnt, 5);
      const pills = Array.from({ length: show }, (_, i) => `<span>${prefix} ${toFa(i + 1)}</span>`).join('');
      const more = cnt > show ? `<span>+ ${toFa(cnt - show)} تا دیگه</span>` : '';
      previewEl.innerHTML = pills + more;
      host.querySelectorAll('#sylQuickCnts button').forEach((b) => b.classList.toggle('active', Number(b.dataset.cnt) === cnt));
    };
    const syncSubmitLbl = () => {
      const fm = folderMeta(pickBiome || getTrackDef().folders[0]);
      submitBtn.textContent = `افزودن به ${fm.name} ←`;
    };
    const syncModeUi = () => {
      host.querySelectorAll('#sylModeRow .syl-mode-card').forEach((x) => {
        const on = x.dataset.mode === pickMode;
        x.classList.toggle('active', on);
        x.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      const isSingle = pickMode === 'single';
      document.getElementById('sylCountWrap').hidden = isSingle;
      document.getElementById('sylSingleNote').hidden = !isSingle;
      document.getElementById('sylCountLbl').textContent = pickMode === 'module' ? 'تعداد پودمان' : 'تعداد فصل';
      if (!isSingle) renderUnitPreview();
    };
    const renderFolderCards = () => {
      const tr = getTrackDef();
      folderGrid.innerHTML = '';
      tr.folders.forEach((b) => {
        const m = folderMeta(b);
        const cnt = folderCourses(b).length;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `syl-fcard${b === pickBiome ? ' active' : ''}`;
        btn.style.setProperty('--fc-accent', BIOME_ACCENT[b] || '#38bdf8');
        btn.setAttribute('aria-checked', b === pickBiome ? 'true' : 'false');
        btn.innerHTML = `<img src="assets/islands/${b}_s4.webp" alt="" /><strong>${m.name}</strong><small>${cnt ? `${toFa(cnt)} درس` : 'خالی'}</small>`;
        btn.addEventListener('click', () => {
          pickBiome = b; folderHidden.value = b;
          folderGrid.querySelectorAll('.syl-fcard').forEach((el) => {
            const on = el === btn;
            el.classList.toggle('active', on);
            el.setAttribute('aria-checked', on ? 'true' : 'false');
          });
          if (!nameInp.dataset.modeTouched) {
            pickMode = data.track === 'fanni' && (b === 'tech' || b === 'biz') ? 'module' : (b === 'lang' || b === 'math' || b === 'physics' || b === 'chem' ? 'chapter' : pickMode);
            syncModeUi();
          }
          syncSubmitLbl(); playPop(520);
        });
        folderGrid.appendChild(btn);
      });
    };

    host.querySelectorAll('#sylModeRow .syl-mode-card').forEach((b) => b.addEventListener('click', () => {
      pickMode = b.dataset.mode;
      nameInp.dataset.modeTouched = '1';
      syncModeUi(); playPop(pickMode === 'single' ? 460 : 560);
    }));
    document.getElementById('sylCntDec').addEventListener('click', () => { cntInp.value = String(clampCnt(Number(cntInp.value) - 1)); renderUnitPreview(); playPop(420); });
    document.getElementById('sylCntInc').addEventListener('click', () => { cntInp.value = String(clampCnt(Number(cntInp.value) + 1)); renderUnitPreview(); playPop(580); });
    cntInp.addEventListener('input', () => { renderUnitPreview(); });
    cntInp.addEventListener('blur', () => { cntInp.value = String(clampCnt(cntInp.value)); renderUnitPreview(); });
    host.querySelectorAll('#sylQuickCnts button').forEach((b) => b.addEventListener('click', () => {
      cntInp.value = b.dataset.cnt; renderUnitPreview(); playPop(520);
    }));
    nameInp.addEventListener('input', () => {
      refreshDupWarn();
      const nv = normFa(nameInp.value);
      host.querySelectorAll('#sylStudyfaChips .syl-pick-chip').forEach((x) => {
        x.classList.toggle('active', Boolean(nv) && normFa(x.dataset.lesson) === nv);
      });
    });
    nameClear.addEventListener('click', () => {
      nameInp.value = ''; refreshDupWarn();
      host.querySelectorAll('#sylStudyfaChips .syl-pick-chip').forEach((x) => x.classList.remove('active'));
      nameInp.focus();
    });

    const renderPickChips = (unassigned, q = '') => {
      const chips = document.getElementById('sylStudyfaChips');
      chips.innerHTML = '';
      const nq = normFa(q);
      const filtered = nq ? unassigned.filter((ln) => normFa(ln).includes(nq)) : unassigned;
      if (!filtered.length) {
        chips.innerHTML = '<span class="syl-pick-empty">درسی با این عبارت پیدا نشد</span>';
        return;
      }
      const curNorm = normFa(nameInp.value);
      filtered.forEach((ln) => {
        const ch = document.createElement('button');
        ch.type = 'button'; ch.className = `syl-pick-chip${curNorm && normFa(ln) === curNorm ? ' active' : ''}`;
        ch.dataset.lesson = ln;
        ch.innerHTML = `<i>✓</i><span></span>`;
        ch.querySelector('span').textContent = ln;
        ch.addEventListener('click', () => {
          const same = normFa(nameInp.value) === normFa(ln);
          nameInp.value = same ? '' : ln;
          chips.querySelectorAll('.syl-pick-chip').forEach((x) => x.classList.toggle('active', !same && x === ch));
          refreshDupWarn(); playPop(same ? 420 : 560);
        });
        chips.appendChild(ch);
      });
    };

    const openAddDialog = (defaultBiome = null) => {
      const tr = getTrackDef();
      pickBiome = (defaultBiome && tr.folders.includes(defaultBiome))
        ? defaultBiome
        : (activeFolderBiome && tr.folders.includes(activeFolderBiome) ? activeFolderBiome : tr.folders[0]);
      folderHidden.value = pickBiome;
      delete nameInp.dataset.modeTouched;
      nameInp.value = '';
      dupWarn.hidden = true;
      nameClear.hidden = true;

      const unassigned = collectUnassignedStudyfaLessons();
      const wrap = document.getElementById('sylPickWrap');
      if (unassigned.length) {
        wrap.hidden = false;
        pickSearch.value = '';
        pickSearch.hidden = unassigned.length < 6;
        pickSearch.oninput = () => renderPickChips(unassigned, pickSearch.value);
        renderPickChips(unassigned, '');
      } else { wrap.hidden = true; }

      pickMode = data.track === 'fanni' && (pickBiome === 'tech' || pickBiome === 'biz') ? 'module' : 'chapter';
      cntInp.value = pickMode === 'module' ? '5' : '4';
      renderFolderCards();
      syncModeUi();
      syncSubmitLbl();
      dlg.showModal();
      setTimeout(() => nameInp.focus(), 60);
    };
    document.getElementById('sylOpenAddBtn').addEventListener('click', () => openAddDialog(null));
    document.getElementById('sylFolderAddBtn').addEventListener('click', () => openAddDialog(activeFolderBiome));
    document.getElementById('sylDlgClose').addEventListener('click', () => dlg.close());
    document.getElementById('sylDlgCancel').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

    document.getElementById('sylAddForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = nameInp.value.trim();
      if (!name) {
        nameInp.classList.remove('syl-shake'); void nameInp.offsetWidth; nameInp.classList.add('syl-shake');
        nameInp.focus(); showToast('اول اسم درس رو بنویس یا از بالا انتخاب کن', 'warn'); return;
      }
      const biome = pickBiome || folderHidden.value || getTrackDef().folders[0];
      const cnt = clampCnt(cntInp.value);
      const units = makeInitialUnits(pickMode, cnt);
      data.courses.push({
        id: `c_${Date.now()}`,
        name: name.slice(0, 64),
        biome,
        mode: pickMode,
        pinned: false,
        matchLesson: name.slice(0, 64),
        updatedAt: Date.now(),
        units,
      });
      dlg.close();
      persist(true);
      reportChkh('create');
      playPop(620);
      showToast(`«${name}» به پوشه ${folderMeta(biome).name} اضافه شد ✅`, 'ok');
      render();
      renderHomeWidgets();
    });

    // Post-study dialog
    const pd = document.getElementById('sylPostDlg');
    const ps = document.getElementById('sylPostSlider');
    ps.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      ps.style.setProperty('--v', v); ps.style.setProperty('--sc', pctColor(v));
      document.getElementById('sylPostPct').textContent = `${toFa(v)}٪`;
    });
    const closePd = () => pd.close();
    document.getElementById('sylPostClose').addEventListener('click', closePd);
    document.getElementById('sylPostCancel').addEventListener('click', closePd);
    pd.addEventListener('click', (e) => { if (e.target === pd) closePd(); });
    const orgDlgEl = document.getElementById('sylOrgDlg');
    orgDlgEl.addEventListener('click', (e) => { if (e.target === orgDlgEl) orgDlgEl.close(); });
    document.getElementById('sylPostForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const c = data.courses.find((x) => x.id === activeFocusCourseId);
      const u = c?.units.find((x) => x.id === activeFocusUnitId);
      if (c && u) {
        const prevU = u.pct;
        u.pct = Number(ps.value); c.updatedAt = Date.now();
        persist(true);
        if (Math.abs(u.pct - prevU) >= 10) reportChkh('progress', u.id, Math.abs(u.pct - prevU));
        if (prevU < 100 && u.pct >= 100) { reportChkh('complete', u.id); playGoldenChime(); }
        showToast(`درصد «${c.name} — ${u.title}» ذخیره شد (${toFa(u.pct)}٪)`, 'ok');
        render(); renderHomeWidgets();
      }
      pd.close();
    });

    window.addEventListener('resize', () => {
      if (data.trackChosen && !activeFolderBiome && data.viewMode === 'sky') renderSkyArchipelago();
    });
  }

  // ===== Quick Studyfa Organizer Dialog (1-Click Folder Icons + Checkboxes + Bulk Bar!) =====
  let orgItems = []; // [{ lesson, checked, biome, mode, cnt }]
  function updateOrgFooter() {
    const selected = orgItems.filter((it) => it.checked && it.biome);
    const saveBtn = document.getElementById('sylOrgSaveBtn');
    const status = document.getElementById('sylOrgStatus');
    const bulkRow = document.getElementById('sylOrgBulkRow');
    const bulkCnt = document.getElementById('sylOrgBulkCnt');
    if (bulkCnt) bulkCnt.textContent = toFa(orgItems.filter((it) => it.checked).length);
    if (bulkRow) bulkRow.hidden = orgItems.filter((it) => it.checked).length === 0;
    if (saveBtn) {
      saveBtn.disabled = selected.length === 0;
      saveBtn.textContent = selected.length ? `ثبت ${toFa(selected.length)} درس انتخاب‌شده ←` : 'ثبت درس‌های انتخاب‌شده';
    }
    if (status) {
      const checkedNoFolder = orgItems.filter((it) => it.checked && !it.biome).length;
      if (checkedNoFolder > 0) status.textContent = `${toFa(selected.length)} آماده ثبت • برای ${toFa(checkedNoFolder)} درس پوشه بزن`;
      else if (selected.length > 0) status.textContent = `${toFa(selected.length)} درس آماده افزودن به پوشه‌ها`;
      else status.textContent = 'روی پوشه یا تیک هر درس بزن تا اضافه بشه';
    }
  }
  function renderOrgRows() {
    const list = document.getElementById('sylOrgList');
    const search = document.getElementById('sylOrgSearch');
    const tr = getTrackDef();
    const nq = normFa(search?.value || '');
    list.innerHTML = '';
    if (!orgItems.length) {
      list.innerHTML = '<div class="syl-folder-empty"><strong>همه درس‌های استادیفات مرتب شدن! ✅</strong><span>درس جدیدی برای دسته‌بندی نمونده.</span></div>';
      updateOrgFooter(); return;
    }
    const visible = nq ? orgItems.filter((it) => normFa(it.lesson).includes(nq)) : orgItems;
    if (!visible.length) {
      list.innerHTML = '<div class="syl-folder-empty"><span>درسی با این جستجو پیدا نشد.</span></div>';
      updateOrgFooter(); return;
    }
    visible.forEach((it) => {
      const row = document.createElement('div');
      row.className = `syl-org-card${it.checked ? ' is-checked' : ''}${it.checked && !it.biome ? ' needs-folder' : ''}`;
      if (it.biome) row.style.setProperty('--oc-accent', BIOME_ACCENT[it.biome] || '#38bdf8');

      const folderBtns = tr.folders.map((b) => {
        const m = folderMeta(b);
        return `<button type="button" class="syl-of-btn${it.biome === b ? ' active' : ''}" data-b="${b}" title="${m.name}" style="--fb-col:${BIOME_ACCENT[b] || '#38bdf8'}"><img src="assets/islands/${b}_s4.webp" alt="" /></button>`;
      }).join('');
      const pickedLabel = it.biome ? folderMeta(it.biome).name : 'انتخاب پوشه…';

      row.innerHTML = `
        <div class="syl-oc-top">
          <button type="button" class="syl-oc-chk" aria-label="انتخاب درس">${it.checked ? '✓' : ''}</button>
          <span class="syl-oc-name"></span>
          <span class="syl-oc-badge${it.biome ? ' has-b' : ''}">${pickedLabel}</span>
        </div>
        <div class="syl-oc-controls">
          <div class="syl-oc-folders" role="group" aria-label="پوشه">${folderBtns}</div>
          <div class="syl-oc-modes" role="group" aria-label="نوع">
            <button type="button" data-m="module"${it.mode === 'module' ? ' class="active"' : ''}>پودمان</button>
            <button type="button" data-m="chapter"${it.mode === 'chapter' ? ' class="active"' : ''}>فصل</button>
            <button type="button" data-m="single"${it.mode === 'single' ? ' class="active"' : ''}>کلی</button>
          </div>
          <div class="syl-oc-cnt-wrap">
            ${it.mode === 'single'
              ? '<span class="syl-oc-single-tag">یک‌تکه</span>'
              : `<div class="syl-stepper mini" dir="ltr"><button type="button" class="dec">−</button><span class="num">${toFa(it.cnt)}</span><button type="button" class="inc">+</button></div>`}
          </div>
        </div>
      `;
      const nameEl = row.querySelector('.syl-oc-name');
      nameEl.textContent = it.lesson;
      const toggleCheck = () => {
        it.checked = !it.checked;
        if (it.checked && !it.biome) { it.biome = tr.folders[0]; }
        playPop(it.checked ? 560 : 400);
        renderOrgRows();
      };
      row.querySelector('.syl-oc-chk').addEventListener('click', toggleCheck);
      nameEl.addEventListener('click', toggleCheck);

      row.querySelectorAll('.syl-of-btn').forEach((fb) => fb.addEventListener('click', () => {
        const nb = fb.dataset.b;
        if (it.biome === nb && it.checked) { it.biome = ''; it.checked = false; playPop(390); }
        else { it.biome = nb; it.checked = true; playPop(540); }
        renderOrgRows();
      }));
      row.querySelectorAll('.syl-oc-modes button').forEach((mb) => mb.addEventListener('click', () => {
        it.mode = mb.dataset.m;
        if (!it.checked) { it.checked = true; if (!it.biome) it.biome = tr.folders[0]; }
        playPop(it.mode === 'single' ? 460 : 560);
        renderOrgRows();
      }));
      const dec = row.querySelector('.dec'), inc = row.querySelector('.inc');
      if (dec) dec.addEventListener('click', () => { it.cnt = Math.max(1, it.cnt - 1); renderOrgRows(); });
      if (inc) inc.addEventListener('click', () => { it.cnt = Math.min(12, it.cnt + 1); renderOrgRows(); });
      list.appendChild(row);
    });
    updateOrgFooter();
  }
  function openOrganizerDialog() {
    const dlg = document.getElementById('sylOrgDlg');
    const unassigned = collectUnassignedStudyfaLessons();
    const tr = getTrackDef();
    orgItems = unassigned.map((ln) => ({ lesson: ln, checked: false, biome: '', mode: data.track === 'fanni' ? 'module' : 'chapter', cnt: data.track === 'fanni' ? 5 : 4 }));

    const bar = document.getElementById('sylOrgBar');
    if (bar) bar.hidden = unassigned.length === 0;
    const search = document.getElementById('sylOrgSearch');
    if (search) { search.value = ''; search.oninput = () => renderOrgRows(); }
    const selAll = document.getElementById('sylOrgSelAll');
    if (selAll) selAll.onclick = () => {
      orgItems.forEach((it) => { it.checked = true; if (!it.biome) it.biome = tr.folders[0]; });
      playPop(600); renderOrgRows();
    };
    const clrAll = document.getElementById('sylOrgClearAll');
    if (clrAll) clrAll.onclick = () => {
      orgItems.forEach((it) => { it.checked = false; it.biome = ''; });
      playPop(400); renderOrgRows();
    };
    const bulkF = document.getElementById('sylOrgBulkFolders');
    if (bulkF) {
      bulkF.innerHTML = tr.folders.map((b) => `<button type="button" class="syl-of-btn" data-bb="${b}" title="همه انتخاب‌شده‌ها ← ${folderMeta(b).name}"><img src="assets/islands/${b}_s4.webp" alt="" /></button>`).join('');
      bulkF.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', () => {
        orgItems.forEach((it) => { if (it.checked) it.biome = btn.dataset.bb; });
        playPop(580); renderOrgRows();
      }));
    }
    document.querySelectorAll('#sylOrgBulkModes button').forEach((btn) => {
      btn.onclick = () => {
        orgItems.forEach((it) => { if (it.checked) it.mode = btn.dataset.bm; });
        playPop(520); renderOrgRows();
      };
    });
    renderOrgRows();
    dlg.showModal();
  }
  function commitOrganizerDialog() {
    let added = 0;
    orgItems.forEach((it) => {
      if (!it.checked || !it.biome) return;
      data.courses.push({
        id: `c_${Date.now()}_${added}`,
        name: it.lesson.slice(0, 64),
        biome: it.biome,
        mode: it.mode,
        pinned: false,
        matchLesson: it.lesson.slice(0, 64),
        updatedAt: Date.now(),
        units: makeInitialUnits(it.mode, it.cnt),
      });
      added++;
    });
    document.getElementById('sylOrgDlg').close();
    if (added > 0) {
      persist(true); reportChkh('create'); playPop(640);
      showToast(`${toFa(added)} درس در پوشه‌های انتخابیت قرار گرفت ✅`, 'ok');
      render(); renderHomeWidgets();
    }
  }

  function syncTopControls() {
    const root = document.getElementById('sylRoot');
    if (root) root.dataset.sky = resolveSky();
    document.querySelectorAll('.syl-sky-btn').forEach((b) => b.classList.toggle('active', b.dataset.sky === (data.skyMode || 'auto')));
    document.querySelectorAll('.syl-sw-btn').forEach((b) => b.classList.toggle('active', b.dataset.vmode === (data.viewMode || 'grid')));
    const mb = document.getElementById('sylMuteBtn'); if (mb) mb.textContent = data.soundOn ? '🔊' : '🔇';
    const unassignedCnt = collectUnassignedStudyfaLessons().length;
    const orgBtn = document.getElementById('sylOrgBtn');
    const orgCnt = document.getElementById('sylOrgCnt');
    if (orgBtn) orgBtn.hidden = !data.trackChosen || unassignedCnt === 0 || Boolean(activeFolderBiome);
    if (orgCnt) orgCnt.textContent = toFa(unassignedCnt);
    const trBtn = document.getElementById('sylChangeTrackBtn');
    if (trBtn) trBtn.textContent = data.trackChosen ? `🎓 ${getTrackDef().label}` : '🎓 انتخاب رشته';
  }

  // ===== View 0: Track Picker =====
  function renderTrackPicker() {
    document.getElementById('sylViewTrack').hidden = false;
    document.getElementById('sylViewGallery').hidden = true;
    document.getElementById('sylViewDetail').hidden = true;
    const grid = document.getElementById('sylTrackGrid');
    grid.innerHTML = '';
    Object.entries(TRACKS).forEach(([tk, tv]) => {
      const card = document.createElement('button');
      card.type = 'button'; card.className = 'syl-tp-card';
      const thumbs = tv.folders.slice(0, 4).map((b) => `<img src="assets/islands/${b}_s4.webp" alt="" />`).join('');
      card.innerHTML = `<div class="syl-tp-icons">${thumbs}</div><strong>${tv.label}</strong><small>${tv.sub}</small>`;
      card.addEventListener('click', () => {
        data.track = tk;
        data.trackChosen = true;
        activeFolderBiome = null;
        persist(true);
        playGoldenChime();
        showToast(`رشته «${tv.label}» فعال شد! روی هر پوشه بزن تا درس‌هاتو اضافه کنی 🏝`, 'ok', 3000);
        render();
      });
      grid.appendChild(card);
    });
    syncTopControls();
    startAtmo();
  }

  // ===== View 1: Category Folder Islands Gallery =====
  function renderGallery() {
    if (!mounted) mountDom();
    const grid = document.getElementById('sylGrid');
    if (!grid) return;
    const skyMap = document.getElementById('sylSkyMap');
    const sum = getSummary();
    const tr = getTrackDef();

    const ring = document.getElementById('sylGlobalRing');
    if (ring) { ring.value = sum.pct; ring.style.setProperty('--value', sum.pct); ring.style.setProperty('--fill-color', pctColor(sum.pct)); }
    const gp = document.getElementById('sylGlobalPct'); if (gp) gp.textContent = `${toFa(sum.pct)}٪`;
    const gm = document.getElementById('sylGlobalMeta'); if (gm) gm.textContent = `${toFa(sum.courses)} درس در ${toFa(tr.folders.length)} پوشه`;

    const nmGo = document.getElementById('sylNmGoBtn');
    if (sum.next) {
      const { c, u } = sum.next;
      const todo = countTodoInUnit(u);
      document.getElementById('sylNmImg').src = `assets/islands/${c.biome}_s${stageOf(u.pct)}.webp`;
      document.getElementById('sylNmTitle').textContent = `${c.name}${c.mode !== 'single' ? ` — ${u.title}` : ''}`;
      document.getElementById('sylNmSub').textContent = `${folderMeta(c.biome).name} • ${toFa(u.pct)}٪${todo ? ` • ${toFa(todo)} اقدام مونده` : ''}`;
      if (nmGo) {
        nmGo.hidden = false;
        nmGo.onclick = () => {
          const cardEl = document.querySelector(`.syl-card[data-biome="${c.biome}"], .syl-sky-node[data-biome="${c.biome}"]`);
          if (cardEl) playIslandCinematic(cardEl, c.biome, () => openFolder(c.biome, u.id));
          else openFolder(c.biome, u.id);
        };
      }
    } else if (sum.courses > 0) {
      document.getElementById('sylNmImg').src = 'assets/islands/scholar_s4.webp';
      document.getElementById('sylNmTitle').textContent = 'همه درس‌ها ۱۰۰٪ طلایی شدن! 🏆';
      document.getElementById('sylNmSub').textContent = 'روی هر پوشه بزن تا مرور یا درس جدید اضافه کنی';
      if (nmGo) nmGo.hidden = true;
    } else {
      document.getElementById('sylNmImg').src = 'assets/islands/scholar_s0.webp';
      document.getElementById('sylNmTitle').textContent = 'روی یکی از پوشه‌ها بزن و درستو بذار توش!';
      document.getElementById('sylNmSub').textContent = 'همه درس‌ها کاملاً به انتخاب خودت و با ساختار پودمان/فصل/کلی';
      if (nmGo) nmGo.hidden = true;
    }

    const isSky = data.viewMode === 'sky';
    grid.hidden = isSky; grid.style.display = isSky ? 'none' : ''; skyMap.hidden = !isSky;
    if (isSky) { renderSkyArchipelago(sum.pct); return; }

    grid.innerHTML = '';
    tr.folders.forEach((biome, idx) => {
      const m = folderMeta(biome);
      const list = folderCourses(biome);
      const pct = folderAvgPct(biome), st = stageOf(pct), todo = countTodoInFolder(biome), live = isFolderCurrentlyLive(biome);
      const card = document.createElement('article');
      card.dataset.biome = biome;
      card.className = `syl-card${list.length && pct >= 100 ? ' is-complete' : ''}${live ? ' is-focusing' : ''}`;
      card.style.setProperty('--i-accent', BIOME_ACCENT[biome] || '#38bdf8');
      card.style.setProperty('--p-col', list.length ? pctColor(pct) : 'var(--syl-muted)');
      card.style.setProperty('--bob-dur', `${4.2 + (idx % 3) * 0.65}s`);
      card.style.setProperty('--bob-delay', `-${idx * 0.85}s`);
      const segs = list.length
        ? list.map((c) => `<span class="syl-seg"><i style="width:${avgPct(c)}%;--seg-col:${pctColor(avgPct(c))}"></i></span>`).join('')
        : `<span class="syl-seg"><i style="width:0%"></i></span>`;
      card.innerHTML = `
        ${live ? '<span class="syl-live-badge">در حال مطالعه</span><div class="syl-focus-beam"></div>' : ''}
        <div class="syl-aura"></div>
        <div class="syl-card-top">
          <span class="syl-stage-pill">${list.length ? STAGE_LABELS[st] : 'پوشه خالی'}</span>
          <span class="syl-stage-pill">${toFa(list.length)} درس</span>
        </div>
        <div class="syl-stage">
          <div class="syl-shadow"></div>
          <img class="syl-img" src="assets/islands/${biome}_s${st}.webp" alt="${m.name}" />
          <canvas class="syl-fx-cv" data-biome="${biome}" data-pct="${pct}"></canvas>
        </div>
        <div class="syl-card-foot">
          <div class="syl-name-row"><strong>${m.name}</strong><span class="syl-pct">${list.length ? `${toFa(pct)}٪` : '+'}</span></div>
          <div class="syl-ribbon">${segs}</div>
          <div class="syl-sub-row">
            <span>${list.length ? m.sub : 'کلیک کن و درستو بذار توش'}</span>
            ${todo ? `<span class="syl-todo-dot">${toFa(todo)} اقدام</span>` : (list.length ? '<span class="syl-ok-dot">✨ مرتب</span>' : '')}
          </div>
        </div>
      `;
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) rotateY(${nx * 7}deg) rotateX(${-ny * 6}deg) translateY(-3px)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
      card.addEventListener('click', () => playIslandCinematic(card, biome, () => openFolder(biome)));
      grid.appendChild(card);
    });
  }

  function renderSkyArchipelago(gPct) {
    const map = document.getElementById('sylSkyMap');
    const host = document.getElementById('sylSkyNodes');
    const svg = document.getElementById('sylLinksSvg');
    const folders = getTrackDef().folders;
    document.getElementById('sylCorePct').textContent = `${toFa(gPct)}٪`;
    document.getElementById('sylCore').classList.toggle('is-gold', folders.some((b) => folderCourses(b).length) && gPct >= 100);
    const W = Math.max(580, map.clientWidth || 760), H = 370, cx = W / 2, cy = H / 2;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = ''; host.innerHTML = '';
    const n = folders.length;
    const rx = Math.min(285, W * 0.37), ry = 128;
    folders.forEach((biome, i) => {
      const m = folderMeta(biome), list = folderCourses(biome);
      const ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
      const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
      const pct = folderAvgPct(biome), st = stageOf(pct), live = isFolderCurrentlyLive(biome);
      const mx = (cx + x) / 2 + Math.sin(ang) * 20, my = (cy + y) / 2 - Math.cos(ang) * 14;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${x.toFixed(1)} ${y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)}`);
      path.setAttribute('class', live ? 'syl-link-focus' : (list.length && pct >= 100 ? 'syl-link-gold' : 'syl-link-dashed'));
      svg.appendChild(path);
      const node = document.createElement('div');
      node.dataset.biome = biome;
      node.className = `syl-sky-node${list.length && pct >= 100 ? ' is-complete' : ''}${live ? ' is-focusing' : ''}`;
      node.style.left = `${(x / W) * 100}%`; node.style.top = `${(y / H) * 100}%`;
      node.style.setProperty('--i-accent', BIOME_ACCENT[biome] || '#38bdf8');
      node.style.setProperty('--p-col', list.length ? pctColor(pct) : 'var(--syl-muted)');
      node.style.setProperty('--bob-dur', `${4.1 + (i % 3) * 0.6}s`);
      node.style.setProperty('--bob-delay', `-${i * 0.7}s`);
      node.innerHTML = `
        ${live ? '<span class="syl-live-badge">در حال مطالعه</span><div class="syl-focus-beam"></div>' : ''}
        <div class="syl-node-stage">
          <div class="syl-node-halo"></div>
          <img class="syl-node-img" src="assets/islands/${biome}_s${st}.webp" alt="${m.name}" />
          <canvas class="syl-fx-cv" data-biome="${biome}" data-pct="${pct}"></canvas>
        </div>
        <div class="syl-node-lbl"><span>${m.name}</span><b>${list.length ? `${toFa(pct)}٪` : '+'}</b></div>
      `;
      node.addEventListener('click', () => playIslandCinematic(node, biome, () => openFolder(biome)));
      host.appendChild(node);
    });
  }

  // ===== View 2: Folder Detail Studio =====
  function syncPedestal(biome) {
    const m = folderMeta(biome);
    const list = folderCourses(biome);
    const pct = folderAvgPct(biome), st = stageOf(pct);
    const ped = document.getElementById('sylPedestal');
    ped.style.setProperty('--d-accent', BIOME_ACCENT[biome] || '#38bdf8');
    ped.style.setProperty('--d-pcol', list.length ? pctColor(pct) : 'var(--syl-muted)');
    ped.classList.toggle('is-complete', list.length > 0 && pct >= 100);
    document.getElementById('sylDetName').textContent = m.name;
    document.getElementById('sylDetPct').textContent = `${toFa(pct)}٪`;
    document.getElementById('sylWkPill').textContent = fmtMinsShort(getWeekMinutesForFolder(biome));
    const hfx = document.getElementById('sylHeroFx');
    if (hfx) { hfx.dataset.biome = biome; hfx.dataset.pct = String(pct); }
    showHeroVisual(biome, st, false);
    document.getElementById('sylDetCap').textContent = !list.length
      ? 'برای رشد این جزیره، درس‌هاتو از دکمه بالا به این پوشه اضافه کن!'
      : pct >= 100 ? 'تاج طلایی باز شد! کل درس‌های این پوشه ۱۰۰٪ هستن ✨'
      : `مرحله فعلی: ${STAGE_LABELS[st]} — ${toFa(STAGE_THRESH[Math.min(4, st + 1)] - pct)} درصد تا ارتقای بعدی`;
    const dots = document.getElementById('sylStageDots');
    dots.innerHTML = '';
    STAGE_THRESH.forEach((th, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `syl-st-dot${i <= st && list.length ? ' reached' : ''}${i === st ? ' current' : ''}`;
      b.textContent = `${toFa(th)}٪`;
      b.addEventListener('click', () => showHeroVisual(biome, i, true));
      dots.appendChild(b);
    });
  }

  const cloneUnits = (arr) => JSON.parse(JSON.stringify(arr || []));
  function convertCourseMode(c, nextMode) {
    if (c.mode === nextMode) return;
    const prevMode = c.mode || 'chapter';
    const prevAvg = avgPct(c);
    if (!c._savedUnits || typeof c._savedUnits !== 'object') c._savedUnits = {};
    // Preserve previous multi-unit list safely so toggling to/from «کلی» NEVER destroys user progress!
    if (prevMode !== 'single' && Array.isArray(c.units) && c.units.length) {
      c._savedUnits[prevMode] = cloneUnits(c.units);
    } else if (prevMode === 'single' && c.units?.[0]) {
      c._savedUnits.single = cloneUnits(c.units);
    }

    let restored = false;
    c.mode = nextMode;
    if (nextMode === 'single') {
      const prevSingle = c._savedUnits.single?.[0];
      c.units = [prevSingle
        ? { ...cloneUnits([prevSingle])[0], title: 'کل درس', pct: prevAvg }
        : uSeed(`u_${Date.now()}_0`, 'کل درس', prevAvg)];
      if (prevMode !== 'single') showToast('نمای کلی فعال شد — بخش‌های قبلیت محفوظ موندن و با یک کلیک برمی‌گردن ✓', 'info', 2800);
    } else {
      const prefix = nextMode === 'module' ? 'پودمان' : 'فصل';
      const saved = c._savedUnits[nextMode];
      if (Array.isArray(saved) && saved.length) {
        c.units = cloneUnits(saved);
        restored = true;
        showToast(`${prefix}‌های قبلیت با تمام درصدها و تگ‌ها برگشتن! ✨`, 'ok', 2600);
      } else if (prevMode !== 'single') {
        // Converting directly between پودمان ↔ فصل preserves every unit's progress/tags/notes!
        c.units.forEach((u, idx) => {
          if (isSinglePlaceholderUnit(u) || /^(پودمان|فصل)\s+[\d۰-۹]+$/.test(u.title)) {
            u.title = `${prefix} ${toFa(idx + 1)}`;
          }
        });
      } else {
        // Expanding from single → module/chapter for first time: keep single progress in unit ۱!
        const base = c.units?.[0];
        c.units = [base
          ? { ...cloneUnits([base])[0], title: `${prefix} ۱` }
          : uSeed(`u_${Date.now()}_1`, `${prefix} ۱`, prevAvg)];
      }
    }
    if (restored && c.units[0]) expandedUnitId = null;
    c.updatedAt = Date.now();
    persist(true);
    playPop(580);
    renderDetail();
    renderHomeWidgets();
  }

  // Inline text editor (replaces ugly native window.prompt!)
  function beginInlineEdit(el, initialVal, onCommit) {
    if (el.dataset.editing) return;
    el.dataset.editing = '1';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'syl-inline-inp';
    inp.value = initialVal;
    inp.maxLength = 64;
    const orig = el.textContent;
    el.textContent = '';
    el.appendChild(inp);
    inp.focus();
    inp.select();
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      delete el.dataset.editing;
      const val = inp.value.trim();
      if (save && val && val !== initialVal) onCommit(val.slice(0, 64));
      else el.textContent = orig;
    };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true));
  }

  function renderDetail() {
    const biome = activeFolderBiome;
    if (!biome) return;
    const m = folderMeta(biome);
    const list = folderCourses(biome);
    syncPedestal(biome);
    document.getElementById('sylDeckSub').textContent = `درس‌های داخل پوشه «${m.name}» (${toFa(list.length)})`;
    const host = document.getElementById('sylLessonsList');
    host.innerHTML = '';

    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'syl-folder-empty';
      empty.innerHTML = `
        <strong>این پوشه هنوز خالیه!</strong>
        <span>هر درسی که می‌خوای داخل «${m.name}» باشه (از استادیفا یا دلخواه) اضافه کن و انتخاب کن پودمان‌به‌پودمان، فصل‌به‌فصل یا کلی باشه.</span>
        <button type="button" class="syl-cta" id="sylEmptyFolderAdd">+ افزودن اولین درس به ${m.name}</button>
      `;
      empty.querySelector('#sylEmptyFolderAdd').addEventListener('click', () => document.getElementById('sylFolderAddBtn').click());
      host.appendChild(empty);
      return;
    }

    const bubble = document.getElementById('sylDragBubble');
    const trFolders = getTrackDef().folders;

    list.forEach((c) => {
      const isSingle = c.mode === 'single';
      const cPct = avgPct(c);
      const card = document.createElement('div');
      card.className = `syl-lesson-card${isSingle ? ' is-single' : ''}${isSingle && cPct >= 100 ? ' is-done' : ''}`;
      card.style.setProperty('--l-col', pctColor(cPct));

      const moveOpts = trFolders.map((fb) => `<option value="${fb}"${fb === c.biome ? ' selected' : ''}>${folderMeta(fb).name}</option>`).join('');
      card.innerHTML = `
        <div class="syl-lesson-head">
          <div class="syl-lesson-title-wrap">
            <span class="syl-lesson-name" title="کلیک یا دابل‌کلیک برای تغییر نام"></span>
            <button type="button" class="syl-edit-ico" title="تغییر نام" aria-label="تغییر نام">✎</button>
          </div>
          <span class="syl-lesson-pct">${toFa(cPct)}٪</span>
          <div class="syl-mode-seg" role="group" aria-label="ساختار">
            <button type="button" class="syl-mbtn${c.mode === 'module' ? ' active' : ''}" data-m="module">پودمان</button>
            <button type="button" class="syl-mbtn${c.mode === 'chapter' ? ' active' : ''}" data-m="chapter">فصل</button>
            <button type="button" class="syl-mbtn${isSingle ? ' active' : ''}" data-m="single">کلی</button>
          </div>
          <div class="syl-fsel-wrap">
            <select class="syl-folder-sel" title="انتقال به پوشه دیگر">${moveOpts}</select>
          </div>
          <button type="button" class="syl-lesson-del" title="حذف درس" aria-label="حذف درس">🗑</button>
        </div>
        <div class="syl-lesson-units"></div>
        ${!isSingle ? `<button type="button" class="syl-add-unit">${c.mode === 'module' ? '+ افزودن پودمان' : '+ افزودن فصل'}</button>` : ''}
      `;
      const nameEl = card.querySelector('.syl-lesson-name');
      nameEl.textContent = c.name;
      const startRenameCourse = () => beginInlineEdit(nameEl, c.name, (nn) => {
        c.name = nn; c.matchLesson = nn; persist(true); renderDetail(); renderHomeWidgets();
      });
      nameEl.addEventListener('dblclick', startRenameCourse);
      card.querySelector('.syl-edit-ico').addEventListener('click', startRenameCourse);

      card.querySelectorAll('.syl-mbtn').forEach((mb) => mb.addEventListener('click', () => convertCourseMode(c, mb.dataset.m)));
      card.querySelector('.syl-folder-sel').addEventListener('change', (e) => {
        const nb = e.target.value;
        if (nb && nb !== c.biome) {
          c.biome = nb; c.updatedAt = Date.now(); persist(true);
          showToast(`«${c.name}» منتقل شد به پوشه ${folderMeta(nb).name}`, 'ok');
          renderDetail(); renderHomeWidgets();
        }
      });
      // Two-click inline delete confirmation (NO ugly native window.confirm!)
      const delBtn = card.querySelector('.syl-lesson-del');
      let delArmTimer = null;
      delBtn.addEventListener('click', () => {
        if (!delBtn.classList.contains('armed')) {
          delBtn.classList.add('armed');
          delBtn.textContent = 'حذف؟';
          delBtn.title = 'دوباره کلیک کن تا حذف بشه';
          clearTimeout(delArmTimer);
          delArmTimer = setTimeout(() => { delBtn.classList.remove('armed'); delBtn.textContent = '🗑'; delBtn.title = 'حذف درس'; }, 3200);
          return;
        }
        clearTimeout(delArmTimer);
        data.courses = data.courses.filter((x) => x.id !== c.id);
        persist(true);
        showToast(`«${c.name}» حذف شد`, 'info');
        renderDetail(); renderHomeWidgets();
      });

      const addUnitBtn = card.querySelector('.syl-add-unit');
      if (addUnitBtn) addUnitBtn.addEventListener('click', () => {
        const prefix = c.mode === 'module' ? 'پودمان' : 'فصل';
        if (c.units.length === 1 && isSinglePlaceholderUnit(c.units[0])) {
          c.units[0].title = `${prefix} ۱`;
        } else {
          const n = nextCleanUnitNumber(c.units, c.mode);
          const u = uSeed(`u_${Date.now()}`, `${prefix} ${toFa(n)}`, 0);
          c.units.push(u); expandedUnitId = u.id;
        }
        c.updatedAt = Date.now(); persist(true); reportChkh('create'); playPop(580); renderDetail();
      });

      const unitsHost = card.querySelector('.syl-lesson-units');
      const lessonPctEl = card.querySelector('.syl-lesson-pct');
      c.units.forEach((u, idx) => {
        const tile = document.createElement('div');
        tile.className = `syl-unit${isSingle ? ' is-single-unit' : ''}${u.pct >= 100 ? ' is-done' : ''}${expandedUnitId === u.id ? ' is-expanded' : ''}`;
        tile.style.setProperty('--u-col', pctColor(u.pct));
        const customCnt = (u.custom || []).length;
        const beads = BASE_TAGS.map((bt) => `<i class="syl-bead ${u.tags?.[bt.id] || 'off'}" title="${bt.label}"></i>`).join('') + (customCnt ? `<span class="syl-more" dir="ltr">+${toFa(customCnt)}</span>` : '');
        // For «کلی» mode: clean full-width single slider — ZERO redundant «۰۱ | کل درس» or double percentage!
        tile.innerHTML = `
          <div class="syl-ut-main${isSingle ? ' is-single-main' : ''}">
            ${isSingle ? '' : `<span class="syl-ut-num">${u.pct >= 100 ? '★' : toFa(String(idx + 1).padStart(2, '0'))}</span><span class="syl-ut-title" title="دابل‌کلیک برای ویرایش"></span>`}
            <div class="syl-sl-box">
              <div class="syl-ticks"><i></i><i></i><i></i><i></i><i></i></div>
              <input type="range" class="syl-slider" min="0" max="100" step="5" value="${u.pct}" style="--v:${u.pct};--sc:${pctColor(u.pct)}" />
            </div>
            ${isSingle ? '' : `<span class="syl-ut-pct">${toFa(u.pct)}٪</span>`}
            <button type="button" class="syl-beads-btn" title="تگ‌ها و اقدامات">${beads}</button>
          </div>
          <div class="syl-drawer">
            <div class="syl-drawer-in">
              <div class="syl-chips"></div>
              <div class="syl-dr-foot">
                <input type="text" class="syl-note" placeholder="یادداشت کوتاه…" />
                <button type="button" class="syl-focus-btn">▶ مطالعه</button>
                <button type="button" class="syl-task-btn">+ چک‌لیست</button>
                ${!isSingle && c.units.length > 1 ? '<button type="button" class="syl-del-u-btn" title="حذف">×</button>' : ''}
              </div>
            </div>
          </div>
        `;
        if (!isSingle) {
          const titleEl = tile.querySelector('.syl-ut-title');
          titleEl.textContent = u.title;
          titleEl.addEventListener('dblclick', () => beginInlineEdit(titleEl, u.title, (nt) => {
            u.title = nt; persist(true); renderDetail();
          }));
        }
        tile.querySelector('.syl-note').value = u.note || '';
        tile.querySelector('.syl-beads-btn').addEventListener('click', () => {
          expandedUnitId = expandedUnitId === u.id ? null : u.id; playPop(460); renderDetail();
        });

        const slider = tile.querySelector('.syl-slider');
        const pctEl = tile.querySelector('.syl-ut-pct');
        const numEl = tile.querySelector('.syl-ut-num');
        const showBubble = (v) => {
          const r = slider.getBoundingClientRect();
          bubble.style.left = `${r.right - (v / 100) * r.width}px`;
          bubble.style.top = `${r.top}px`;
          bubble.textContent = `${toFa(v)}٪`;
          bubble.classList.add('show');
        };
        let dragStartPct = Number(u.pct);
        let dragStartFolderStage = stageOf(folderAvgPct(biome));
        let committedOnce = false;

        slider.addEventListener('pointerdown', (e) => {
          slider.step = e.shiftKey ? '1' : '5';
          dragStartPct = Number(u.pct);
          dragStartFolderStage = stageOf(folderAvgPct(biome));
          committedOnce = false;
          showBubble(dragStartPct);
        });
        slider.addEventListener('input', (e) => {
          let v = Number(e.target.value);
          if (!e.shiftKey) for (const m of [0, 25, 50, 75, 100]) { if (Math.abs(v - m) <= 2) v = m; }
          u.pct = v; c.updatedAt = Date.now();
          slider.style.setProperty('--v', v); slider.style.setProperty('--sc', pctColor(v));
          tile.style.setProperty('--u-col', pctColor(v));
          if (pctEl) pctEl.textContent = `${toFa(v)}٪`;
          tile.classList.toggle('is-done', v >= 100);
          if (isSingle) card.classList.toggle('is-done', v >= 100);
          if (numEl) numEl.textContent = v >= 100 ? '★' : toFa(String(idx + 1).padStart(2, '0'));
          const newCoursePct = avgPct(c);
          lessonPctEl.textContent = `${toFa(newCoursePct)}٪`;
          card.style.setProperty('--l-col', pctColor(newCoursePct));
          showBubble(v);
          playBiomeTick(biome, v);
          syncPedestal(biome);
          persist();
          renderHomeWidgets();
        });
        const commitDrag = () => {
          bubble.classList.remove('show');
          if (committedOnce) return;
          committedOnce = true;
          const delta = Math.abs(u.pct - dragStartPct);
          const endStage = stageOf(folderAvgPct(biome));
          if (delta >= 10) reportChkh('progress', u.id, delta);
          if (dragStartPct < 100 && u.pct >= 100) {
            reportChkh('complete', u.id);
            playGoldenChime();
            callbacks.onConfetti?.(18);
            showToast(`★ «${isSingle ? c.name : u.title}» ۱۰۰٪ کامل شد!`, 'ok');
          } else if (endStage > dragStartFolderStage) {
            playPop(620);
            showToast(`✨ پوشه ${folderMeta(biome).name} رسید به مرحله «${STAGE_LABELS[endStage]}»!`, 'ok');
          }
        };
        slider.addEventListener('pointerup', commitDrag);
        slider.addEventListener('pointercancel', commitDrag);
        slider.addEventListener('change', commitDrag);

        const chips = tile.querySelector('.syl-chips');
        const refreshBeads = () => {
          const b = tile.querySelector('.syl-beads-btn');
          const cnt = (u.custom || []).length;
          b.innerHTML = BASE_TAGS.map((bt) => `<i class="syl-bead ${u.tags?.[bt.id] || 'off'}" title="${bt.label}"></i>`).join('') + (cnt ? `<span class="syl-more" dir="ltr">+${toFa(cnt)}</span>` : '');
        };
        BASE_TAGS.forEach((bt) => {
          const st = u.tags?.[bt.id] || 'off';
          const ch = document.createElement('button');
          ch.type = 'button'; ch.className = 'syl-chip'; ch.dataset.state = st;
          ch.innerHTML = `${st === 'done' ? '✓ ' : st === 'todo' ? bt.icon + ' ' : ''}${bt.label}`;
          ch.addEventListener('click', () => {
            if (!u.tags) u.tags = {};
            u.tags[bt.id] = nextState(u.tags[bt.id] || 'off');
            ch.dataset.state = u.tags[bt.id];
            ch.innerHTML = `${u.tags[bt.id] === 'done' ? '✓ ' : u.tags[bt.id] === 'todo' ? bt.icon + ' ' : ''}${bt.label}`;
            refreshBeads(); persist(); renderHomeWidgets(); playPop(u.tags[bt.id] === 'done' ? 680 : 500);
          });
          chips.appendChild(ch);
        });
        (u.custom || []).forEach((ct) => {
          const ch = document.createElement('button');
          ch.type = 'button'; ch.className = 'syl-chip'; ch.dataset.state = ct.state;
          ch.innerHTML = `${ct.state === 'done' ? '✓ ' : ''}${ct.label} <span class="syl-x">×</span>`;
          ch.addEventListener('click', (e) => {
            if (e.target.classList.contains('syl-x')) { u.custom = u.custom.filter((x) => x.id !== ct.id); persist(); renderDetail(); return; }
            ct.state = ct.state === 'todo' ? 'done' : 'todo'; ch.dataset.state = ct.state;
            ch.innerHTML = `${ct.state === 'done' ? '✓ ' : ''}${ct.label} <span class="syl-x">×</span>`;
            refreshBeads(); persist();
          });
          chips.appendChild(ch);
        });
        const addT = document.createElement('button');
        addT.type = 'button'; addT.className = 'syl-chip-add'; addT.textContent = '+ تگ دلخواه';
        addT.addEventListener('click', () => {
          const inp = document.createElement('input');
          inp.type = 'text'; inp.className = 'syl-chip-inp'; inp.placeholder = 'مثلاً: خلاصه…';
          addT.replaceWith(inp); inp.focus();
          const commit = () => {
            const val = inp.value.trim();
            if (val) { if (!Array.isArray(u.custom)) u.custom = []; u.custom.push({ id: `ct_${Date.now()}`, label: val.slice(0, 22), state: 'todo' }); persist(); }
            renderDetail();
          };
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') renderDetail(); });
          inp.addEventListener('blur', commit);
        });
        chips.appendChild(addT);

        tile.querySelector('.syl-note').addEventListener('change', (e) => { u.note = e.target.value.trim(); persist(); });
        tile.querySelector('.syl-task-btn').addEventListener('click', async () => {
          const txt = `${c.name}${c.mode !== 'single' ? ` — ${u.title}` : ''}`;
          await callbacks.onAddTask?.(txt);
          playPop(660); reportChkh('task');
          showToast(`«${txt}» به چک‌لیست امروز اضافه شد ✅`, 'ok');
        });
        tile.querySelector('.syl-focus-btn').addEventListener('click', () => {
          activeFocusCourseId = c.id; activeFocusUnitId = u.id;
          playPop(620); reportChkh('study_launch');
          callbacks.onStartStudy?.(c.matchLesson || c.name, `${c.name} • ${u.title}`);
        });
        const delU = tile.querySelector('.syl-del-u-btn');
        if (delU) delU.addEventListener('click', () => {
          c.units = c.units.filter((x) => x.id !== u.id);
          expandedUnitId = null; persist(true); renderDetail();
        });
        unitsHost.appendChild(tile);
      });
      host.appendChild(card);
    });
  }

  function render() {
    if (!mounted) mountDom();
    preloadAssets();
    syncTopControls();
    if (!data.trackChosen) { renderTrackPicker(); return; }
    document.getElementById('sylViewTrack').hidden = true;
    const inDet = Boolean(activeFolderBiome);
    document.getElementById('sylViewGallery').hidden = inDet;
    document.getElementById('sylViewDetail').hidden = !inDet;
    if (inDet) renderDetail();
    else renderGallery();
    startAtmo();
  }

  function openFolder(biome, expandUnitId = null) {
    activeFolderBiome = biome;
    expandedUnitId = expandUnitId;
    spinAngle = 0; spinVel = 0; spinAuto = false;
    const ab = document.getElementById('sylSpinAuto');
    if (ab) { ab.classList.remove('active'); ab.textContent = '▶ چرخش'; }
    playPop(540);
    callbacks.onOpenTab?.();
    render();
  }

  // ===== Tab 1 «مطالعه» Hype Card & Reminder Strip =====
  function renderHomeWidgets() {
    const hype = document.getElementById('syllabusHypeBanner');
    if (hype) hype.hidden = Boolean(data.hypeBannerDismissed);
    const rem = document.getElementById('syllabusMiniReminder');
    if (!rem) return;
    const sum = getSummary();
    if (!sum.courses || !sum.next) { rem.hidden = true; return; }
    rem.hidden = false;
    const { c, u } = sum.next;
    const todo = countTodoInUnit(u);
    const img = document.getElementById('sylRemImg'); if (img) img.src = `assets/islands/${c.biome}_s${stageOf(u.pct)}.webp`;
    const ti = document.getElementById('sylRemTitle'); if (ti) ti.textContent = `ادامه: ${c.name}${c.mode !== 'single' ? ` • ${u.title}` : ''}`;
    const su = document.getElementById('sylRemSub'); if (su) su.textContent = `${folderMeta(c.biome).name} • ${toFa(u.pct)}٪${todo ? ` • ${toFa(todo)} اقدام مونده` : ''}`;
    rem.onclick = () => openFolder(c.biome, u.id);
  }

  function onLiveState(ls) {
    const running = Boolean(ls?.timerRunning);
    const curLesson = String(ls?.activeLesson || '');
    if (running && curLesson) {
      const hit = (data.courses || []).find((c) => {
        const key = normFa(c.matchLesson || c.name), nl = normFa(curLesson);
        return key && (nl === key || nl.includes(key) || key.includes(nl));
      });
      if (hit) {
        activeFocusCourseId = hit.id;
        if (!activeFocusUnitId || !hit.units.some((u) => u.id === activeFocusUnitId)) {
          activeFocusUnitId = (hit.units.find((u) => u.pct < 100) || hit.units[0])?.id || '';
        }
        wasTimerRunningOnCourse = true; lastTimerLesson = curLesson;
      }
    } else if (!running && !ls?.timerPaused && wasTimerRunningOnCourse) {
      wasTimerRunningOnCourse = false;
      const c = data.courses.find((x) => x.id === activeFocusCourseId);
      const u = c?.units.find((x) => x.id === activeFocusUnitId);
      if (c && u && mounted) {
        const pd = document.getElementById('sylPostDlg');
        if (pd && !pd.open) {
          document.getElementById('sylPostImg').src = `assets/islands/${c.biome}_s${stageOf(avgPct(c))}.webp`;
          document.getElementById('sylPostTitle').textContent = `${c.name} — ${u.title}`;
          document.getElementById('sylPostSub').textContent = `مطالعه «${lastTimerLesson || c.name}» تموم شد — درصد این بخش چقدره؟`;
          const ps = document.getElementById('sylPostSlider');
          ps.value = u.pct; ps.style.setProperty('--v', u.pct); ps.style.setProperty('--sc', pctColor(u.pct));
          document.getElementById('sylPostPct').textContent = `${toFa(u.pct)}٪`;
          pd.showModal(); playGoldenChime();
        }
      }
    }
    const pane = document.querySelector('.tab-pane[data-pane="lessons"]');
    if (pane && !pane.hidden && mounted && !cineActive) syncTopControls();
  }

  async function init(cbs = {}) {
    callbacks = { ...callbacks, ...cbs };
    try {
      const loaded = await window.studyfaAPI?.getSyllabusState?.();
      if (loaded && typeof loaded === 'object') data = { ...data, ...loaded };
    } catch { /* defaults */ }
    // Safe cleanup: drop ONLY untouched 0% auto-dumped sf_* placeholders or legacy fake seeds (never deletes user progress!)
    if (Array.isArray(data.courses) && data.courses.length) {
      const before = data.courses.length;
      data.courses = data.courses.filter((c) => {
        const untouched = avgPct(c) === 0 && (c.units || []).every((u) => !u.note && !(u.custom || []).length);
        if (untouched && LEGACY_SEED_IDS.has(c.id)) return false;
        if (untouched && String(c.id || '').startsWith('sf_') && (c.units || []).length === 1 && isSinglePlaceholderUnit(c.units[0])) return false;
        return true;
      });
      if (data.courses.length !== before) persist(true);
    }
    data.seeded = true;

    const hypeBtn = document.getElementById('sylHypeGoBtn');
    const hypeX = document.getElementById('sylHypeCloseBtn');
    if (hypeBtn) hypeBtn.addEventListener('click', () => { data.hypeSeen = true; persist(); callbacks.onOpenTab?.(); });
    if (hypeX) hypeX.addEventListener('click', (e) => { e.stopPropagation(); data.hypeBannerDismissed = true; data.hypeSeen = true; persist(); renderHomeWidgets(); });
    renderHomeWidgets();
  }

  // ===== Fair-Play 5-Day «چ.خ» Active Usage Tracker =====
  let chkhHeartbeatTimer = null, lastInteractMs = Date.now(), lastChkhPoints = 0;
  function showChkhXpPop(pts) {
    const root = document.getElementById('sylRoot');
    if (!root || pts <= 0) return;
    const pop = document.createElement('div');
    pop.className = 'syl-xp-pop'; pop.textContent = `+${toFa(pts)} امتیاز ج.خ! 🦉`;
    root.appendChild(pop);
    const pill = document.getElementById('sylChkhPill');
    if (pill) { pill.classList.remove('pulse'); void pill.offsetWidth; pill.classList.add('pulse'); }
    setTimeout(() => pop.remove(), 1700);
  }
  function updateChkhPill(summary) {
    if (summary && typeof summary.points === 'number') lastChkhPoints = summary.points;
    const pill = document.getElementById('sylChkhPill'), num = document.getElementById('sylChkhPts');
    const active = Date.now() < Date.parse('2027-01-02T23:59:59+03:30');
    if (pill) pill.hidden = !active;
    if (num) num.textContent = toFa(lastChkhPoints);
  }
  async function reportChkh(type, unitId = '', deltaPct = 0) {
    if (!callbacks.onChkhAction) return;
    try {
      const res = await callbacks.onChkhAction({ type, unitId, deltaPct });
      if (res?.summary) updateChkhPill(res.summary);
      if (res?.awarded > 0) showChkhXpPop(res.awarded);
    } catch { /* ignore */ }
  }
  function startChkhHeartbeat() {
    if (chkhHeartbeatTimer) return;
    lastInteractMs = Date.now();
    const bump = () => { lastInteractMs = Date.now(); };
    const root = document.getElementById('sylRoot');
    if (root && !root._chkhBound) {
      root._chkhBound = true;
      ['pointermove', 'pointerdown', 'keydown', 'wheel'].forEach((ev) => root.addEventListener(ev, bump, { passive: true }));
    }
    chkhHeartbeatTimer = setInterval(() => {
      const pane = document.querySelector('.tab-pane[data-pane="lessons"]');
      if (!pane || pane.hidden || document.visibilityState !== 'visible') return;
      if (Date.now() - lastInteractMs > 90 * 1000) return;
      reportChkh('heartbeat', '', 10);
    }, 10 * 1000);
  }
  function stopChkhHeartbeat() { if (chkhHeartbeatTimer) { clearInterval(chkhHeartbeatTimer); chkhHeartbeatTimer = null; } }

  window.SyllabusIslands = {
    init,
    render,
    showToast,
    abortCinematic,
    onHide: () => { abortCinematic(); stopAtmo(); stopChkhHeartbeat(); spinAuto = false; },
    onOpenTab: () => {
      const dot = document.getElementById('lessonsNewDot'); if (dot) dot.hidden = true;
      if (!data.hypeSeen) { data.hypeSeen = true; persist(); }
      render(); updateChkhPill(); startChkhHeartbeat();
    },
    onLiveState,
    openCourse: (idOrBiome, expandUnitId = null) => {
      const byCourse = (data.courses || []).find((x) => x.id === idOrBiome);
      if (byCourse) openFolder(byCourse.biome, expandUnitId);
      else openFolder(idOrBiome, expandUnitId);
    },
    openFolder,
    getSummary,
    getNextMove,
    renderHomeWidgets,
    updateChkhPill,
    isHypeUnseen: () => !data.hypeSeen,
  };
})();
