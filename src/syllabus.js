/* ===========================================================================
   Studyfa Island — 3D Floating Study Islands («درس‌ها»)
   7 real Blender 5.2 Cycles OPTIX worlds • 35 stage WebPs • 13x 360° turntables
   100% local & offline (userData/syllabus.json) • Zero server sync required!
   =========================================================================== */
(() => {
  'use strict';

  const toFa = (v) => String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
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

  // Neutral 3D visual themes ONLY — zero hardcoded fake/example courses!
  const BIOME_META = {
    tech:    { name: 'استودیو فنی', sub: 'تم کامپیوتر و تخصصی' },
    physics: { name: 'رصدخانه فیزیک', sub: 'تم رصدخانه و آزمایش' },
    math:    { name: 'معبد ریاضی', sub: 'تم ریاضی و هندسه' },
    chem:    { name: 'آزمایشگاه شیمی', sub: 'تم شیمی و علوم' },
    lang:    { name: 'درس‌های عمومی', sub: 'تم کتابخانه و زبان' },
    biz:     { name: 'غیر فنی', sub: 'تم مدرن و مهارتی' },
    scholar: { name: 'سایر درس‌ها', sub: 'جزیره همگانی برای هر درس' },
  };
  const LEGACY_SEED_IDS = new Set(['c_tech', 'c_phys', 'c_math', 'c_chem', 'c_gen', 'c_biz', 'c_bio', 'c_chm', 'c_phy', 'c_mth', 'c_gnr', 'c_cal', 'c_phr', 'c_dis', 'c_chr', 'c_gn2', 'c_lit', 'c_eco', 'c_mte', 'c_his']);

  function biomeForLessonName(raw) {
    const n = normFa(raw);
    if (/ریاضی|حسابان|گسسته|هندسه|آمار|math|calc/.test(n)) return 'math';
    if (/فیزیک|مکانیک|الکتری|phys/.test(n)) return 'physics';
    if (/شیمی|آزمایش|زیست|chem|bio/.test(n)) return 'chem';
    if (/فنی|شبکه|رایانه|کامپیوتر|برنامه|طراحی|وب|پایتون|سخت|نرم|برق|مدار|تاسیسات|معماری|حسابداری|اتوکد|code|prog|it\b/.test(n)) return 'tech';
    if (/ادبیات|فارسی|نگارش|دینی|دین|قرآن|عربی|زبان|انگلیسی|هویت|سلامت|تاریخ|جغرافیا|فلسفه|منطق|جامعه|اقتصاد|eng|arab/.test(n)) return 'lang';
    if (/محیط کار|غیر فنی|کسب|تجارت|مدیریت|بازار|فروش|کارآفرینی|بازاریابی|biz/.test(n)) return 'biz';
    return 'scholar';
  }

  function nearestSpinStage(biome, st) {
    const set = SPIN_AVAILABLE[biome];
    if (!set || !set.size) return null;
    if (set.has(st)) return st;
    const arr = Array.from(set).sort((a, b) => Math.abs(a - st) - Math.abs(b - st));
    return arr[0];
  }

  function uSeed(id, title, pct) {
    return { id, title, pct, note: '', tags: { study: pct >= 100 ? 'done' : 'off', practice: 'off', test: 'off', review: 'off' }, custom: [] };
  }

  let data = {
    version: 1,
    track: 'fanni',
    viewMode: 'grid',
    skyMode: 'auto',
    soundOn: true,
    hypeSeen: false,
    hypeBannerDismissed: false,
    seeded: false,
    dismissedLessons: [],
    courses: [],
  };
  let callbacks = {
    onAddTask: null,
    onStartStudy: null,
    onOpenTab: null,
    onOpenChkh: null,
    onChkhAction: null,
    onToast: null,
    onConfetti: null,
    getLessons: () => [],
    getHistory: () => ({}),
    getLiveState: () => ({}),
  };

  let mounted = false;
  let activeCourseId = null;
  let expandedUnitId = null;
  let activeFocusCourseId = '';
  let activeFocusUnitId = '';
  let wasTimerRunningOnCourse = false;
  let lastTimerLesson = '';
  let saveTimer = null;

  // Preload 360° turntable sheets lazily once mounted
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
        g.gain.setValueAtTime(0.04, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.085);
      } else if (biome === 'tech') {
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'square'; o.frequency.setValueAtTime(520 + t * 380, now);
        f.type = 'lowpass'; f.frequency.setValueAtTime(1600, now);
        g.gain.setValueAtTime(0.022, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
        o.connect(f); f.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.045);
      } else if (biome === 'math') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(260 + t * 140, now); o.frequency.exponentialRampToValueAtTime(140, now + 0.036);
        g.gain.setValueAtTime(0.05, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.05);
      } else if (biome === 'physics') {
        const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o2.type = 'sine';
        o.frequency.setValueAtTime(660 + t * 440, now); o2.frequency.setValueAtTime((660 + t * 440) * 2, now);
        g.gain.setValueAtTime(0.028, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        o.connect(g); o2.connect(g); g.connect(ctx.destination); o.start(now); o2.start(now); o.stop(now + 0.15); o2.stop(now + 0.15);
      } else if (biome === 'lang') {
        const len = Math.floor(ctx.sampleRate * 0.055);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const arr = buf.getChannelData(0);
        for (let i = 0; i < len; i++) arr[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource(); src.buffer = buf;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(1200 + t * 900, now); f.Q.value = 1.6;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.06, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        src.connect(f); f.connect(g); g.connect(ctx.destination); src.start(now);
      } else if (biome === 'scholar') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(520 + t * 280, now);
        g.gain.setValueAtTime(0.032, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.12);
      } else {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(420 + t * 180, now);
        g.gain.setValueAtTime(0.034, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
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
      g.gain.setValueAtTime(0.04, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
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
        g.gain.linearRampToValueAtTime(0.055, now + i * 0.065 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.62);
        o.connect(g); g.connect(ctx.destination); o.start(now + i * 0.065); o.stop(now + i * 0.065 + 0.65);
      });
    } catch { /* ignore */ }
  }

  // ===== Calculations & Helpers =====
  const normFa = (s) => String(s || '').replace(/[\u200c\s]+/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLowerCase();
  const avgPct = (c) => c?.units?.length ? Math.round(c.units.reduce((s, u) => s + (Number(u.pct) || 0), 0) / c.units.length) : 0;
  const countTodoInUnit = (u) => Object.values(u.tags || {}).filter((v) => v === 'todo').length + (u.custom || []).filter((x) => x.state === 'todo').length;
  const countTodoInCourse = (c) => (c.units || []).reduce((s, u) => s + countTodoInUnit(u), 0);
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

  function persist(immediate = false) {
    clearTimeout(saveTimer);
    const run = () => window.studyfaAPI?.saveSyllabusState?.(data).catch(() => {});
    if (immediate) run();
    else saveTimer = setTimeout(run, 220);
  }

  function getNextMove() {
    const picks = [];
    for (const c of data.courses) {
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
    const allUnits = data.courses.flatMap((c) => c.units || []);
    const gPct = allUnits.length ? Math.round(allUnits.reduce((s, u) => s + (Number(u.pct) || 0), 0) / allUnits.length) : 0;
    return { courses: data.courses.length, units: allUnits.length, pct: gPct, next: getNextMove() };
  }

  // ===== Living Sky & Per-Island Particle Engine (scoped to lessons pane!) =====
  let skyRaf = 0;
  let lastAtmoTs = 0;
  let skyStars = [], skyClouds = [], skyBirds = [], shootingStars = [];
  let shootCooldown = 3.2;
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
    for (let i = 0; i < 65; i++) {
      skyStars.push({ x: Math.random(), y: Math.random() * 0.9, r: 0.7 + Math.random() * 1.7, ph: Math.random() * 6.28, sp: 0.9 + Math.random() * 2.0, tint: i % 5 === 0 ? '#fde68a' : i % 7 === 0 ? '#bae6fd' : '#ffffff' });
    }
    for (let i = 0; i < 6; i++) {
      skyClouds.push({ x: Math.random() * 1.25 - 0.12, y: 0.08 + (i % 4) * 0.20, sc: 0.65 + Math.random() * 0.65, vx: 0.005 + Math.random() * 0.006, op: 0.4 + Math.random() * 0.3 });
    }
    for (let i = 0; i < 4; i++) {
      skyBirds.push({ x: Math.random() * 1.2, y: 0.12 + Math.random() * 0.35, vx: 0.018 + Math.random() * 0.012, ph: Math.random() * 6, sc: 0.65 + Math.random() * 0.45 });
    }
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

    if (!activeCourseId) {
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

  // ===== DOM Mount & Rendering =====
  function mountDom() {
    if (mounted) return;
    const host = document.getElementById('syllabusHost');
    if (!host) return;
    mounted = true;
    host.innerHTML = `
      <div class="syl-root" id="sylRoot" data-sky="${resolveSky()}">
        <canvas class="syl-sky-cv" id="sylSkyCanvas" aria-hidden="true"></canvas>
        <div class="syl-body">
          <!-- Top compact control strip -->
          <div class="syl-topbar">
            <div class="syl-top-right">
              <div class="syl-sky-pills" role="group" aria-label="چرخه آسمان">
                <button type="button" class="syl-sky-btn" data-sky="auto">🕒</button>
                <button type="button" class="syl-sky-btn" data-sky="day">☀️</button>
                <button type="button" class="syl-sky-btn" data-sky="sunset">🌅</button>
                <button type="button" class="syl-sky-btn" data-sky="night">🌙</button>
              </div>
              <button type="button" class="syl-ico-pill" id="sylMuteBtn" title="قطع/وصل صدای لمسی دنیاها">🔊</button>
              <button type="button" class="syl-chkh-pill" id="sylChkhPill" title="مشاهده رویداد ۵ روزه پت افسانه‌ای چ.خ" hidden>🦉 <span id="sylChkhPts">۰</span> امتیاز</button>
            </div>
            <div class="syl-track-pills" id="sylTrackPills" role="group" aria-label="انتخاب رشته"></div>
          </div>

          <!-- VIEW 1: GALLERY / SKY ARCHIPELAGO -->
          <div class="syl-view" id="sylViewGallery">
            <div class="syl-hero-row">
              <div class="syl-next-card" id="sylNextCard">
                <img id="sylNmImg" src="assets/islands/tech_s0.webp" alt="" />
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
                  <button type="button" class="syl-add-btn" id="sylOpenAddBtn">+ جزیره جدید</button>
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

          <!-- VIEW 2: 360° DETAIL STUDIO -->
          <div class="syl-view" id="sylViewDetail" hidden>
            <div class="syl-det-top">
              <button type="button" class="syl-back-btn" id="sylBackBtn">→ بازگشت به جزیره‌ها</button>
              <div class="syl-det-actions">
                <span class="syl-wk-pill" id="sylWkPill">—</span>
                <button type="button" class="syl-del-course-btn" id="sylDelCourseBtn" title="حذف این جزیره">🗑</button>
              </div>
            </div>
            <div class="syl-studio-grid">
              <aside class="syl-pedestal" id="sylPedestal">
                <div class="syl-ped-head">
                  <h3 id="sylDetName" title="برای تغییر نام دابل‌کلیک کن">—</h3>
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
                  <button type="button" class="syl-snd-btn" id="sylSndBtn" title="تست صدای اختصاصی این دنیا">🔊</button>
                </div>
                <div class="syl-det-cap" id="sylDetCap">—</div>
                <div class="syl-stage-dots" id="sylStageDots"></div>
              </aside>
              <div class="syl-deck">
                <div class="syl-deck-head">
                  <span id="sylDeckSub">—</span>
                  <span style="font-size:9.3px;opacity:0.75;">دابل‌کلیک روی نام = ویرایش • ۴ مهره = تگ دلخواه</span>
                </div>
                <div class="syl-units" id="sylUnits"></div>
                <button type="button" class="syl-add-unit" id="sylAddUnitBtn">+ افزودن بخش جدید</button>
              </div>
            </div>
          </div>
        </div>
        <div class="syl-drag-bubble" id="sylDragBubble">۴۰٪</div>
      </div>

      <!-- Create / Add Island Modal -->
      <dialog class="syl-dlg" id="sylAddDlg">
        <form method="dialog" id="sylAddForm">
          <div class="syl-dlg-head">
            <h3>ساخت جزیره جدید 🏝</h3>
            <button type="button" class="syl-dlg-x" id="sylDlgClose">✕</button>
          </div>
          <div class="syl-fld">
            <label for="sylNewName">نام درس</label>
            <input id="sylNewName" class="syl-inp" type="text" placeholder="مثلاً: نصب و راه‌اندازی، شیمی، زیست…" required />
          </div>
          <div class="syl-fld">
            <label>انتخاب دنیای ۳بعدی (Blender 5.2)</label>
            <div class="syl-biome-grid" id="sylBiomeGrid"></div>
          </div>
          <div class="syl-fld">
            <label>ساختار درس</label>
            <div class="syl-mode-row" id="sylModeRow">
              <button type="button" class="syl-mode-btn active" data-mode="module">پودمان‌به‌پودمان</button>
              <button type="button" class="syl-mode-btn" data-mode="chapter">فصل‌به‌فصل</button>
              <button type="button" class="syl-mode-btn" data-mode="single">کلی (تک‌نواری)</button>
            </div>
          </div>
          <div class="syl-fld-row" id="sylCountRow">
            <div class="syl-fld" style="flex:1;">
              <label for="sylNewCount" id="sylCountLbl">تعداد پودمان (۱ تا ۱۲)</label>
              <input id="sylNewCount" class="syl-inp" type="number" min="1" max="12" value="5" dir="ltr" style="text-align:right;" />
            </div>
            <div class="syl-fld" style="flex:1.2;">
              <label for="sylMatchSel">اتصال به ساعت مطالعه استادیفا</label>
              <select id="sylMatchSel" class="syl-inp"></select>
            </div>
          </div>
          <div class="syl-dlg-foot">
            <button type="button" class="syl-btn-ghost" id="sylDlgCancel">انصراف</button>
            <button type="submit" class="syl-cta">ساخت جزیره ✨</button>
          </div>
        </form>
      </dialog>

      <!-- Post-Study Percentage Check-In Dialog -->
      <dialog class="syl-dlg" id="sylPostDlg">
        <form method="dialog" id="sylPostForm">
          <div class="syl-dlg-head">
            <h3>آفرین! جلسه مطالعه تموم شد 🎉</h3>
            <button type="button" class="syl-dlg-x" id="sylPostClose">✕</button>
          </div>
          <div class="syl-post-card">
            <img id="sylPostImg" src="assets/islands/tech_s2.webp" alt="" />
            <div><strong id="sylPostTitle">—</strong><span id="sylPostSub">درصد پیشرفت این بخش رو الان آپدیت کن!</span></div>
          </div>
          <div class="syl-fld">
            <label style="display:flex;justify-content:space-between;"><span>درصد جدید:</span><strong id="sylPostPct" style="color:var(--accent-bright);">۰٪</strong></label>
            <input type="range" class="syl-slider" id="sylPostSlider" min="0" max="100" step="5" value="0" style="--v:0;" />
          </div>
          <div class="syl-dlg-foot">
            <button type="button" class="syl-btn-ghost" id="sylPostCancel">بعداً</button>
            <button type="submit" class="syl-cta">ذخیره پیشرفت ✨</button>
          </div>
        </form>
      </dialog>
    `;

    // Bind Sky pills
    host.querySelectorAll('.syl-sky-btn').forEach((b) => b.addEventListener('click', () => {
      data.skyMode = b.dataset.sky;
      syncTopControls();
      persist();
      playPop(540);
    }));
    document.getElementById('sylMuteBtn').addEventListener('click', () => {
      data.soundOn = !data.soundOn;
      syncTopControls();
      persist();
    });
    // View mode switch
    host.querySelectorAll('.syl-sw-btn').forEach((b) => b.addEventListener('click', () => {
      data.viewMode = b.dataset.vmode;
      persist();
      playPop(data.viewMode === 'sky' ? 620 : 480);
      renderGallery();
    }));
    // Replace fake track preset switcher with real Studyfa auto-sync button!
    const tp = document.getElementById('sylTrackPills');
    tp.innerHTML = '';
    const syncBtn = document.createElement('button');
    syncBtn.type = 'button';
    syncBtn.className = 'syl-sync-btn';
    syncBtn.id = 'sylSyncStudyfaBtn';
    syncBtn.textContent = '↻ همگام‌سازی درس‌های استادیفا';
    syncBtn.addEventListener('click', () => {
      const added = syncFromStudyfa(true);
      playPop(added ? 640 : 480);
      callbacks.onToast?.(
        added ? `${toFa(added)} درس از استادیفا اضافه شد! 🏝` : 'همه درس‌های فعلی استادیفا قبلاً اضافه شدن ✅',
        added ? 'ok' : 'info'
      );
      render();
      renderHomeWidgets();
    });
    tp.appendChild(syncBtn);

    // Back / Delete / Add Unit / Sound Test
    document.getElementById('sylBackBtn').addEventListener('click', () => {
      activeCourseId = null; spinAuto = false; spinVel = 0;
      playPop(420); render();
    });
    document.getElementById('sylDelCourseBtn').addEventListener('click', () => {
      const c = data.courses.find((x) => x.id === activeCourseId);
      if (!c) return;
      if (!window.confirm(`جزیره «${c.name}» و همه‌ی بخش‌هاش حذف بشن؟`)) return;
      data.courses = data.courses.filter((x) => x.id !== c.id);
      const delKey = normFa(c.matchLesson || c.name);
      if (delKey) {
        if (!Array.isArray(data.dismissedLessons)) data.dismissedLessons = [];
        if (!data.dismissedLessons.includes(delKey)) data.dismissedLessons.push(delKey);
      }
      activeCourseId = null;
      persist(true);
      render();
      callbacks.onToast?.(`«${c.name}» حذف شد`, 'info');
    });
    document.getElementById('sylDetName').addEventListener('dblclick', () => {
      const c = data.courses.find((x) => x.id === activeCourseId); if (!c) return;
      const nn = window.prompt('نام جدید درس:', c.name);
      if (nn && nn.trim()) { c.name = nn.trim().slice(0, 64); persist(true); render(); }
    });
    document.getElementById('sylAddUnitBtn').addEventListener('click', () => {
      const c = data.courses.find((x) => x.id === activeCourseId); if (!c) return;
      const n = c.units.length + 1;
      c.units.push(uSeed(`u_${Date.now()}`, c.mode === 'module' ? `پودمان ${toFa(n)}` : `فصل ${toFa(n)}`, 0));
      persist(true); reportChkh('create'); playPop(560); renderDetail();
    });
    const chkhBtn = document.getElementById('sylChkhPill');
    if (chkhBtn) chkhBtn.addEventListener('click', () => callbacks.onOpenChkh?.());
    document.getElementById('sylSndBtn').addEventListener('click', () => {
      const c = data.courses.find((x) => x.id === activeCourseId);
      const b = c ? c.biome : 'scholar';
      lastTickVal = -1;
      playBiomeTick(b, 65);
      callbacks.onToast?.(`🔊 صدای دنیا: ${BIOME_SOUND_NAMES[b] || 'لمسی'}`, 'info');
    });

    // 360° Drag-to-spin physics
    const heroWrap = document.getElementById('sylHeroWrap');
    const spinAutoBtn = document.getElementById('sylSpinAuto');
    heroWrap.addEventListener('pointerdown', (e) => {
      if (!activeSheetKey) return;
      spinDragging = true; spinAuto = false;
      spinAutoBtn.classList.remove('active'); spinAutoBtn.textContent = '▶ چرخش';
      spinVel = 0; spinLastX = e.clientX;
      heroWrap.classList.add('is-spinning');
      heroWrap.setPointerCapture(e.pointerId);
    });
    heroWrap.addEventListener('pointermove', (e) => {
      if (!spinDragging || !activeSheetKey) return;
      const dx = e.clientX - spinLastX; spinLastX = e.clientX;
      const prevIdx = Math.round(((spinAngle % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES) % TURN_FRAMES;
      spinAngle -= dx * 0.055; spinVel = -dx * 0.055;
      const nextIdx = Math.round(((spinAngle % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES) % TURN_FRAMES;
      if (nextIdx !== prevIdx) {
        const c = data.courses.find((x) => x.id === activeCourseId);
        playBiomeTick(c ? c.biome : 'scholar', 30 + nextIdx * 4);
      }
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

    // Add Island Dialog
    const dlg = document.getElementById('sylAddDlg');
    let pickBiome = 'tech', pickMode = 'module';
    const openDlg = () => {
      syncBiomePicker();
      const sel = document.getElementById('sylMatchSel');
      const ls = callbacks.getLessons?.() || [];
      sel.innerHTML = `<option value="">اتصال خودکار بر اساس نام</option>` + ls.map((l) => `<option value="${l}">${l}</option>`).join('');
      dlg.showModal();
    };
    document.getElementById('sylOpenAddBtn').addEventListener('click', openDlg);
    document.getElementById('sylDlgClose').addEventListener('click', () => dlg.close());
    document.getElementById('sylDlgCancel').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    host.querySelectorAll('.syl-mode-btn').forEach((b) => b.addEventListener('click', () => {
      pickMode = b.dataset.mode;
      host.querySelectorAll('.syl-mode-btn').forEach((x) => x.classList.toggle('active', x === b));
      document.getElementById('sylCountRow').querySelector('.syl-fld').hidden = pickMode === 'single';
      document.getElementById('sylCountLbl').textContent = pickMode === 'module' ? 'تعداد پودمان (۱ تا ۱۲)' : 'تعداد فصل (۱ تا ۱۲)';
    }));
    const syncBiomePicker = () => {
      const grid = document.getElementById('sylBiomeGrid');
      const meta = BIOME_META;
      grid.innerHTML = '';
      BIOME_ORDER.forEach((b) => {
        const m = meta[b];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `syl-biome-pick${pickBiome === b ? ' active' : ''}`;
        btn.dataset.biome = b;
        btn.innerHTML = `<img src="assets/islands/${b}_s4.webp" alt=""><strong>${m.name}</strong><small>${m.sub}</small>`;
        btn.addEventListener('click', () => {
          pickBiome = b;
          grid.querySelectorAll('.syl-biome-pick').forEach((x) => x.classList.toggle('active', x === btn));
        });
        grid.appendChild(btn);
      });
    };
    document.getElementById('sylAddForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('sylNewName').value.trim();
      if (!name) return;
      const cnt = pickMode === 'single' ? 1 : Math.max(1, Math.min(12, Number(document.getElementById('sylNewCount').value) || 4));
      const matchLesson = document.getElementById('sylMatchSel').value || name;
      const id = `c_${Date.now()}`;
      const units = Array.from({ length: cnt }, (_, i) => uSeed(`u_${Date.now()}_${i}`, pickMode === 'single' ? 'کل درس' : (pickMode === 'module' ? `پودمان ${toFa(i + 1)}` : `فصل ${toFa(i + 1)}`), 0));
      data.courses.unshift({ id, name: name.slice(0, 64), biome: pickBiome, mode: pickMode, pinned: true, matchLesson, updatedAt: Date.now(), units });
      document.getElementById('sylNewName').value = '';
      dlg.close();
      persist(true);
      playGoldenChime();
      reportChkh('create');
      render();
      callbacks.onToast?.(`جزیره «${name}» ساخته شد! 🏝`, 'ok');
    });

    // Post-study dialog
    const pd = document.getElementById('sylPostDlg');
    const ps = document.getElementById('sylPostSlider');
    ps.addEventListener('input', (e) => {
      const v = Number(e.target.value);
      ps.style.setProperty('--v', v);
      ps.style.setProperty('--sc', pctColor(v));
      document.getElementById('sylPostPct').textContent = `${toFa(v)}٪`;
      const c = data.courses.find((x) => x.id === activeFocusCourseId);
      if (c) playBiomeTick(c.biome, v);
    });
    const closePd = () => pd.close();
    document.getElementById('sylPostClose').addEventListener('click', closePd);
    document.getElementById('sylPostCancel').addEventListener('click', closePd);
    document.getElementById('sylPostForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const c = data.courses.find((x) => x.id === activeFocusCourseId);
      const u = c?.units.find((x) => x.id === activeFocusUnitId);
      if (c && u) {
        const prevU = u.pct;
        const prevS = stageOf(avgPct(c));
        u.pct = Number(ps.value);
        c.updatedAt = Date.now();
        persist(true);
        const newS = stageOf(avgPct(c));
        if (Math.abs(u.pct - prevU) >= 10) reportChkh('progress', u.id, Math.abs(u.pct - prevU));
        if (prevU < 100 && u.pct >= 100) reportChkh('complete', u.id);
        if (newS > prevS || u.pct >= 100) { playGoldenChime(); callbacks.onConfetti?.(28); }
        callbacks.onToast?.(`پیشرفت «${c.name} — ${u.title}» روی ${toFa(u.pct)}٪ ذخیره شد!`, 'ok');
        render();
        renderHomeWidgets();
      }
      pd.close();
    });

    window.addEventListener('resize', () => {
      if (!activeCourseId && data.viewMode === 'sky') renderSkyArchipelago();
    });
  }

  function syncTopControls() {
    const root = document.getElementById('sylRoot');
    if (root) root.dataset.sky = resolveSky();
    document.querySelectorAll('.syl-sky-btn').forEach((b) => b.classList.toggle('active', b.dataset.sky === (data.skyMode || 'auto')));
    document.querySelectorAll('.syl-sw-btn').forEach((b) => b.classList.toggle('active', b.dataset.vmode === (data.viewMode || 'grid')));
    document.querySelectorAll('.syl-track-btn').forEach((b) => b.classList.toggle('active', b.dataset.track === data.track));
    const mb = document.getElementById('sylMuteBtn');
    if (mb) mb.textContent = data.soundOn ? '🔊' : '🔇';
  }

  function renderGallery() {
    if (!mounted) mountDom();
    const grid = document.getElementById('sylGrid');
    if (!grid) return;
    const skyMap = document.getElementById('sylSkyMap');
    const sum = getSummary();

    const ring = document.getElementById('sylGlobalRing');
    if (ring) { ring.value = sum.pct; ring.style.setProperty('--value', sum.pct); ring.style.setProperty('--fill-color', pctColor(sum.pct)); }
    const gp = document.getElementById('sylGlobalPct'); if (gp) gp.textContent = `${toFa(sum.pct)}٪`;
    const gm = document.getElementById('sylGlobalMeta'); if (gm) gm.textContent = `${toFa(sum.courses)} جزیره • ${toFa(sum.units)} بخش`;

    const nmGo = document.getElementById('sylNmGoBtn');
    if (!data.courses.length) {
      document.getElementById('sylNmImg').src = 'assets/islands/scholar_s0.webp';
      document.getElementById('sylNmTitle').textContent = 'منتظر دریافت درس‌های استادیفا…';
      document.getElementById('sylNmSub').textContent = 'با اتصال استادیفا، درس‌هات خودکار جزیره میشن یا دستی بساز';
      if (nmGo) nmGo.hidden = true;
    } else if (sum.next) {
      const { c, u } = sum.next;
      const todo = countTodoInUnit(u);
      document.getElementById('sylNmImg').src = `assets/islands/${c.biome}_s${stageOf(u.pct)}.webp`;
      document.getElementById('sylNmTitle').textContent = `${c.name}${c.mode !== 'single' ? ` — ${u.title}` : ''}`;
      document.getElementById('sylNmSub').textContent = `${toFa(u.pct)}٪ پیشرفت${todo ? ` • ${toFa(todo)} اقدام مونده` : ' • بکش تا جزیره رشد کنه'}`;
      if (nmGo) {
        nmGo.hidden = false;
        nmGo.onclick = () => {
          const cardEl = document.querySelector(`.syl-card[data-cid="${c.id}"], .syl-sky-node[data-cid="${c.id}"]`);
          if (cardEl) playIslandCinematic(cardEl, c, () => openCourse(c.id, u.id));
          else openCourse(c.id, u.id);
        };
      }
    } else {
      document.getElementById('sylNmImg').src = 'assets/islands/scholar_s4.webp';
      document.getElementById('sylNmTitle').textContent = 'همه جزیره‌ها ۱۰۰٪ طلایی شدن! 🏆';
      document.getElementById('sylNmSub').textContent = 'یه جزیره جدید اضافه کن یا مرور بزن';
      if (nmGo) nmGo.hidden = true;
    }

    const isSky = data.viewMode === 'sky';
    if (!data.courses.length) {
      grid.hidden = false; grid.style.display = ''; skyMap.hidden = true;
      grid.innerHTML = `
        <div class="syl-empty-sky">
          <img src="assets/islands/scholar_s4.webp" alt="" />
          <strong>هنوز درسی اضافه نشده!</strong>
          <p>هیچ درس فرضی یا آماده‌ای قرار داده نشده تا دقیقاً درس‌های خودت نمایش داده بشن. به محض اتصال استادیفا، درس‌هات خودکار اینجا ساخته میشن؛ یا همین الان دستی اضافه کن!</p>
          <div class="syl-empty-acts">
            <button type="button" class="syl-cta" id="sylEmptySyncBtn">↻ دریافت خودکار از استادیفا</button>
            <button type="button" class="syl-add-btn" id="sylEmptyAddBtn">+ ساخت جزیره دلخواه</button>
          </div>
        </div>
      `;
      document.getElementById('sylEmptySyncBtn')?.addEventListener('click', () => {
        const added = syncFromStudyfa(true);
        callbacks.onToast?.(added ? `${toFa(added)} درس از استادیفا وارد شد! 🏝` : 'فعلاً درسی از استادیفا دریافت نشده — می‌تونی دستی بسازی!', added ? 'ok' : 'info');
        render(); renderHomeWidgets();
      });
      document.getElementById('sylEmptyAddBtn')?.addEventListener('click', () => document.getElementById('sylOpenAddBtn')?.click());
      return;
    }
    grid.hidden = isSky;
    grid.style.display = isSky ? 'none' : '';
    skyMap.hidden = !isSky;
    if (isSky) { renderSkyArchipelago(sum.pct); return; }

    grid.innerHTML = '';
    const sorted = data.courses.slice().sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (avgPct(a) - avgPct(b)));
    sorted.forEach((c, idx) => {
      const pct = avgPct(c), st = stageOf(pct), todo = countTodoInCourse(c), live = isCourseCurrentlyLive(c);
      const card = document.createElement('article');
      card.dataset.cid = c.id;
      card.className = `syl-card${pct >= 100 ? ' is-complete' : ''}${live ? ' is-focusing' : ''}`;
      card.style.setProperty('--i-accent', BIOME_ACCENT[c.biome] || '#38bdf8');
      card.style.setProperty('--p-col', pctColor(pct));
      card.style.setProperty('--bob-dur', `${4.2 + (idx % 3) * 0.65}s`);
      card.style.setProperty('--bob-delay', `-${idx * 0.85}s`);
      const segs = (c.units || []).map((u) => `<span class="syl-seg"><i style="width:${u.pct}%;--seg-col:${pctColor(u.pct)}"></i></span>`).join('');
      card.innerHTML = `
        ${live ? '<span class="syl-live-badge">در حال مطالعه</span><div class="syl-focus-beam"></div>' : ''}
        <div class="syl-aura"></div>
        <div class="syl-card-top">
          <span class="syl-stage-pill">${STAGE_LABELS[st]}</span>
          <button type="button" class="syl-pin${c.pinned ? ' active' : ''}" title="سنجاق">📌</button>
        </div>
        <div class="syl-stage">
          <div class="syl-shadow"></div>
          <img class="syl-img" src="assets/islands/${c.biome}_s${st}.webp" alt="${c.name}" />
          <canvas class="syl-fx-cv" data-biome="${c.biome}" data-pct="${pct}"></canvas>
        </div>
        <div class="syl-card-foot">
          <div class="syl-name-row"><strong>${c.name}</strong><span class="syl-pct">${toFa(pct)}٪</span></div>
          <div class="syl-ribbon">${segs}</div>
          <div class="syl-sub-row">
            <span>${c.mode === 'module' ? `${toFa(c.units.length)} پودمان` : c.mode === 'chapter' ? `${toFa(c.units.length)} فصل` : 'کلی'}</span>
            ${todo ? `<span class="syl-todo-dot">${toFa(todo)} اقدام مونده</span>` : '<span class="syl-ok-dot">✨ مرتب</span>'}
          </div>
        </div>
      `;
      card.querySelector('.syl-pin').addEventListener('click', (e) => {
        e.stopPropagation();
        c.pinned = !c.pinned;
        playPop(c.pinned ? 620 : 420);
        persist();
        renderGallery();
        renderHomeWidgets();
      });
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(900px) rotateY(${nx * 7}deg) rotateX(${-ny * 6}deg) translateY(-3px)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
      card.addEventListener('click', () => playIslandCinematic(card, c, () => openCourse(c.id)));
      grid.appendChild(card);
    });
  }

  function renderSkyArchipelago(gPct) {
    const map = document.getElementById('sylSkyMap');
    const host = document.getElementById('sylSkyNodes');
    const svg = document.getElementById('sylLinksSvg');
    document.getElementById('sylCorePct').textContent = `${toFa(gPct)}٪`;
    document.getElementById('sylCore').classList.toggle('is-gold', gPct >= 100);
    const W = Math.max(580, map.clientWidth || 760), H = 370, cx = W / 2, cy = H / 2;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = ''; host.innerHTML = '';
    const n = Math.max(1, data.courses.length);
    const rx = Math.min(285, W * 0.37), ry = 128;
    data.courses.forEach((c, i) => {
      const ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
      const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
      const pct = avgPct(c), st = stageOf(pct), live = isCourseCurrentlyLive(c);
      const mx = (cx + x) / 2 + Math.sin(ang) * 20, my = (cy + y) / 2 - Math.cos(ang) * 14;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${x.toFixed(1)} ${y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)}`);
      path.setAttribute('class', live ? 'syl-link-focus' : (pct >= 100 ? 'syl-link-gold' : 'syl-link-dashed'));
      svg.appendChild(path);
      const node = document.createElement('div');
      node.dataset.cid = c.id;
      node.className = `syl-sky-node${pct >= 100 ? ' is-complete' : ''}${live ? ' is-focusing' : ''}`;
      node.style.left = `${(x / W) * 100}%`; node.style.top = `${(y / H) * 100}%`;
      node.style.setProperty('--i-accent', BIOME_ACCENT[c.biome] || '#38bdf8');
      node.style.setProperty('--p-col', pctColor(pct));
      node.style.setProperty('--bob-dur', `${4.1 + (i % 3) * 0.6}s`);
      node.style.setProperty('--bob-delay', `-${i * 0.7}s`);
      node.innerHTML = `
        ${live ? '<span class="syl-live-badge">در حال مطالعه</span><div class="syl-focus-beam"></div>' : ''}
        <div class="syl-node-stage">
          <div class="syl-node-halo"></div>
          <img class="syl-node-img" src="assets/islands/${c.biome}_s${st}.webp" alt="${c.name}" />
          <canvas class="syl-fx-cv" data-biome="${c.biome}" data-pct="${pct}"></canvas>
        </div>
        <div class="syl-node-lbl"><span>${c.name}</span><b>${toFa(pct)}٪</b></div>
      `;
      node.addEventListener('click', () => playIslandCinematic(node, c, () => openCourse(c.id)));
      host.appendChild(node);
    });
  }

  function syncPedestal(c, animate = false) {
    const pct = avgPct(c), st = stageOf(pct);
    const ped = document.getElementById('sylPedestal');
    ped.style.setProperty('--d-accent', BIOME_ACCENT[c.biome] || '#38bdf8');
    ped.style.setProperty('--d-pcol', pctColor(pct));
    ped.classList.toggle('is-complete', pct >= 100);
    document.getElementById('sylDetName').textContent = c.name;
    const pctEl = document.getElementById('sylDetPct'); pctEl.textContent = `${toFa(pct)}٪`;
    document.getElementById('sylWkPill').textContent = fmtMinsShort(getWeekMinutesForCourse(c));
    const hfx = document.getElementById('sylHeroFx');
    if (hfx) { hfx.dataset.biome = c.biome; hfx.dataset.pct = String(pct); }
    const { changed } = showHeroVisual(c.biome, st, animate);
    if (changed && animate) {
      if (st === 4) { playGoldenChime(); callbacks.onConfetti?.(36); callbacks.onToast?.(`🏆 جزیره «${c.name}» ۱۰۰٪ طلایی شد!`, 'ok'); }
      else { playPop(560 + st * 90); callbacks.onConfetti?.(16); callbacks.onToast?.(`✨ سطح جدید: ${STAGE_LABELS[st]}!`, 'ok'); }
    }
    document.getElementById('sylDetCap').textContent = pct >= 100
      ? 'تاج طلایی باز شد! کل درس در اوج تسلطه ✨'
      : `مرحله فعلی: ${STAGE_LABELS[st]} — ${toFa(STAGE_THRESH[Math.min(4, st + 1)] - pct)} درصد تا ارتقای بعدی`;

    const dots = document.getElementById('sylStageDots'); dots.innerHTML = '';
    STAGE_THRESH.forEach((th, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `syl-st-dot${i < st ? ' reached' : ''}${i === st ? ' current' : ''}`;
      b.textContent = `${toFa(th)}٪`;
      b.addEventListener('click', () => {
        showHeroVisual(c.biome, i, true);
        playPop(460 + i * 70);
        dots.querySelectorAll('.syl-st-dot').forEach((x, xi) => x.classList.toggle('current', xi === i));
      });
      dots.appendChild(b);
    });
  }

  function renderDetail() {
    const c = data.courses.find((x) => x.id === activeCourseId);
    if (!c) { activeCourseId = null; render(); return; }
    syncPedestal(c, false);
    document.getElementById('sylDeckSub').textContent = c.mode === 'module'
      ? `پودمان‌های ${c.name} (${toFa(c.units.length)})`
      : c.mode === 'chapter' ? `فصل‌های ${c.name} (${toFa(c.units.length)})` : `پیشرفت کلی ${c.name}`;
    document.getElementById('sylAddUnitBtn').hidden = c.mode === 'single';
    document.getElementById('sylAddUnitBtn').textContent = c.mode === 'module' ? '+ افزودن پودمان جدید' : '+ افزودن فصل جدید';

    const list = document.getElementById('sylUnits'); list.innerHTML = '';
    c.units.forEach((u, idx) => {
      const expanded = expandedUnitId === u.id;
      const tile = document.createElement('div');
      tile.className = `syl-unit${u.pct >= 100 ? ' is-done' : ''}${expanded ? ' is-expanded' : ''}`;
      tile.style.setProperty('--u-col', pctColor(u.pct));
      const beads = BASE_TAGS.map((bt) => `<i class="syl-bead ${u.tags?.[bt.id] || 'off'}" title="${bt.label}"></i>`).join('');
      const cCnt = (u.custom || []).length;
      tile.innerHTML = `
        <div class="syl-ut-main">
          <span class="syl-ut-num">${u.pct >= 100 ? '★' : toFa(String(idx + 1).padStart(2, '0'))}</span>
          <span class="syl-ut-title" title="دابل‌کلیک برای تغییر نام">${u.title}</span>
          <div class="syl-sl-box">
            <div class="syl-ticks"><i></i><i></i><i></i><i></i><i></i></div>
            <input type="range" class="syl-slider" min="0" max="100" step="5" value="${u.pct}" style="--v:${u.pct};--sc:${pctColor(u.pct)};" aria-label="درصد ${u.title}" />
          </div>
          <span class="syl-ut-pct">${toFa(u.pct)}٪</span>
          <button type="button" class="syl-beads-btn" title="باز کردن تگ‌ها، تگ دلخواه و یادداشت">${beads}${cCnt ? `<span class="syl-more" dir="ltr">+${toFa(cCnt)}</span>` : ''}</button>
        </div>
        <div class="syl-drawer">
          <div class="syl-drawer-in">
            <div class="syl-chips"></div>
            <div class="syl-dr-foot">
              <input type="text" class="syl-note" placeholder="یادداشت کوتاه…" value="${(u.note || '').replace(/"/g, '&quot;')}" />
              <button type="button" class="syl-focus-btn" title="شروع مطالعه واقعی روی این بخش">▶ مطالعه</button>
              <button type="button" class="syl-task-btn" title="ارسال به چک‌لیست امروز">+ چک‌لیست</button>
              ${c.units.length > 1 ? '<button type="button" class="syl-del-u-btn" title="حذف این بخش">×</button>' : ''}
            </div>
          </div>
        </div>
      `;
      tile.querySelector('.syl-ut-title').addEventListener('dblclick', () => {
        const nn = window.prompt('نام جدید بخش:', u.title);
        if (nn && nn.trim()) { u.title = nn.trim().slice(0, 64); persist(true); renderDetail(); }
      });
      tile.querySelector('.syl-beads-btn').addEventListener('click', () => {
        expandedUnitId = expanded ? null : u.id;
        playPop(expanded ? 400 : 540);
        renderDetail();
      });

      const slider = tile.querySelector('.syl-slider');
      const pctEl = tile.querySelector('.syl-ut-pct');
      const numEl = tile.querySelector('.syl-ut-num');
      const bubble = document.getElementById('sylDragBubble');
      const showBubble = (v) => {
        const r = slider.getBoundingClientRect();
        bubble.style.left = `${r.right - (v / 100) * r.width}px`;
        bubble.style.top = `${r.top}px`;
        bubble.textContent = `${toFa(v)}٪`;
        bubble.classList.add('show');
      };
      slider.addEventListener('pointerdown', (e) => { slider.step = e.shiftKey ? '1' : '5'; lastTickVal = Number(slider.value); slider._startPct = Number(u.pct); showBubble(Number(slider.value)); });
      slider.addEventListener('input', (e) => {
        let v = Number(e.target.value);
        if (!e.shiftKey) for (const m of [0, 25, 50, 75, 100]) { if (Math.abs(v - m) <= 2) v = m; }
        const prevU = u.pct, prevS = stageOf(avgPct(c));
        u.pct = v; c.updatedAt = Date.now();
        slider.style.setProperty('--v', v); slider.style.setProperty('--sc', pctColor(v));
        tile.style.setProperty('--u-col', pctColor(v));
        pctEl.textContent = `${toFa(v)}٪`;
        tile.classList.toggle('is-done', v >= 100);
        numEl.textContent = v >= 100 ? '★' : toFa(String(idx + 1).padStart(2, '0'));
        showBubble(v); playBiomeTick(c.biome, v);
        const newS = stageOf(avgPct(c));
        syncPedestal(c, newS !== prevS);
        persist();
        renderHomeWidgets();
        if (prevU < 100 && v >= 100 && newS !== 4) { playGoldenChime(); callbacks.onConfetti?.(20); callbacks.onToast?.(`«${u.title}» ۱۰۰٪ کامل شد! ★`, 'ok'); }
      });
      const commitChkhPct = () => {
        const startPct = Number(slider._startPct ?? u.pct);
        const delta = Math.abs(u.pct - startPct);
        slider._startPct = u.pct;
        if (delta >= 10) reportChkh('progress', u.id, delta);
        if (startPct < 100 && u.pct >= 100) reportChkh('complete', u.id);
      };
      const hideB = () => { bubble.classList.remove('show'); commitChkhPct(); };
      slider.addEventListener('change', commitChkhPct);
      slider.addEventListener('pointerup', hideB); slider.addEventListener('pointercancel', hideB); slider.addEventListener('blur', hideB);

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
        ch.innerHTML = `<span>${st === 'done' ? '✅' : bt.icon}</span><span>${bt.label}</span>`;
        ch.addEventListener('click', () => {
          const ns = nextState(u.tags[bt.id] || 'off');
          u.tags[bt.id] = ns; ch.dataset.state = ns;
          ch.innerHTML = `<span>${ns === 'done' ? '✅' : bt.icon}</span><span>${bt.label}</span>`;
          playPop(ns === 'done' ? 680 : ns === 'todo' ? 500 : 380);
          refreshBeads(); persist(); renderHomeWidgets();
        });
        chips.appendChild(ch);
      });
      (u.custom || []).forEach((ct) => {
        const ch = document.createElement('button');
        ch.type = 'button'; ch.className = 'syl-chip'; ch.dataset.state = ct.state;
        ch.innerHTML = `<span>${ct.state === 'done' ? '✅' : '🏷'}</span><span>${ct.label}</span><span class="syl-x" title="حذف">×</span>`;
        ch.addEventListener('click', (e) => {
          if (e.target.classList.contains('syl-x')) { u.custom = u.custom.filter((x) => x.id !== ct.id); persist(); renderDetail(); return; }
          ct.state = nextState(ct.state); ch.dataset.state = ct.state;
          ch.querySelector('span').textContent = ct.state === 'done' ? '✅' : '🏷';
          playPop(560); refreshBeads(); persist(); renderHomeWidgets();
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
          const val = inp.value.trim().slice(0, 20);
          if (val) { u.custom = u.custom || []; u.custom.push({ id: `ct_${Date.now()}`, label: val, state: 'todo' }); persist(); }
          renderDetail();
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') renderDetail(); });
        inp.addEventListener('blur', commit);
      });
      chips.appendChild(addT);

      tile.querySelector('.syl-note').addEventListener('change', (e) => { u.note = e.target.value.trim(); persist(); });
      tile.querySelector('.syl-task-btn').addEventListener('click', async () => {
        const txt = `${c.name}${c.mode !== 'single' ? ` — ${u.title}` : ''}`;
        await callbacks.onAddTask?.(txt);
        playPop(660);
        reportChkh('task');
        callbacks.onToast?.(`«${txt}» به چک‌لیست امروز اضافه شد ✅`, 'ok');
      });
      tile.querySelector('.syl-focus-btn').addEventListener('click', () => {
        activeFocusCourseId = c.id; activeFocusUnitId = u.id;
        playPop(620);
        callbacks.onStartStudy?.(c.matchLesson || c.name, `${c.name} • ${u.title}`);
        reportChkh('study_launch');
        callbacks.onToast?.(`● تایمر زنده برای «${c.name}» باز شد — جزیره‌ت در حال درخششه!`, 'ok');
      });
      const delU = tile.querySelector('.syl-del-u-btn');
      if (delU) delU.addEventListener('click', () => {
        c.units = c.units.filter((x) => x.id !== u.id);
        expandedUnitId = null; persist(true); renderDetail();
      });
      list.appendChild(tile);
    });
  }

  function render() {
    mountDom();
    preloadAssets();
    syncTopControls();
    const gView = document.getElementById('sylViewGallery');
    const dView = document.getElementById('sylViewDetail');
    const inDet = Boolean(activeCourseId && data.courses.some((x) => x.id === activeCourseId));
    if (gView) gView.hidden = inDet;
    if (dView) dView.hidden = !inDet;
    if (inDet) renderDetail();
    else renderGallery();
    startAtmo();
  }

  function openCourse(id, expandUnitId = null) {
    activeCourseId = id;
    expandedUnitId = expandUnitId;
    spinAngle = 0; spinVel = 0; spinAuto = false;
    const ab = document.getElementById('sylSpinAuto');
    if (ab) { ab.classList.remove('active'); ab.textContent = '▶ چرخش'; }
    playPop(540);
    callbacks.onOpenTab?.();
    render();
  }

  // ===== Tab 1 «مطالعه» Hype Card & Live Compact Reminder Strip =====
  function renderHomeWidgets() {
    const hype = document.getElementById('syllabusHypeBanner');
    if (hype) hype.hidden = Boolean(data.hypeBannerDismissed);

    const rem = document.getElementById('syllabusMiniReminder');
    if (!rem) return;
    const sum = getSummary();
    const anyProgress = data.courses.some((c) => c.units.some((u) => u.pct > 0 || countTodoInUnit(u) > 0));
    if (!anyProgress || !sum.next) {
      rem.hidden = true;
      return;
    }
    rem.hidden = false;
    const { c, u } = sum.next;
    const todo = countTodoInUnit(u);
    const img = document.getElementById('sylRemImg'); if (img) img.src = `assets/islands/${c.biome}_s${stageOf(u.pct)}.webp`;
    const ti = document.getElementById('sylRemTitle'); if (ti) ti.textContent = `ادامه: ${c.name}${c.mode !== 'single' ? ` • ${u.title}` : ''}`;
    const su = document.getElementById('sylRemSub'); if (su) su.textContent = `${toFa(u.pct)}٪ پیشرفت${todo ? ` • ${toFa(todo)} اقدام مونده` : ''} • تسلط کل ${toFa(sum.pct)}٪`;
    const btn = document.getElementById('sylRemBtn');
    if (btn) btn.onclick = () => openCourse(c.id, u.id);
  }

  // ===== Auto-Import Real Studyfa Lessons (ZERO hardcoded fake examples!) =====
  function collectStudyfaLessonNames(extraLs = null) {
    const out = new Set();
    const push = (raw) => {
      const s = String(raw || '').trim();
      if (!s || s.length < 2 || s.length > 64) return;
      out.add(s);
    };
    (callbacks.getLessons?.() || []).forEach(push);
    const ls = extraLs || callbacks.getLiveState?.() || {};
    if (Array.isArray(ls.lessons)) ls.lessons.forEach(push);
    const hist = callbacks.getHistory?.() || {};
    for (const day of Object.values(hist)) {
      if (day && day.byLesson && typeof day.byLesson === 'object') {
        Object.keys(day.byLesson).forEach(push);
      }
    }
    return Array.from(out);
  }

  function syncFromStudyfa(forceIncludeDismissed = false, extraLs = null) {
    if (!Array.isArray(data.courses)) data.courses = [];
    if (!Array.isArray(data.dismissedLessons)) data.dismissedLessons = [];
    if (forceIncludeDismissed) data.dismissedLessons = [];
    const dismissed = new Set(data.dismissedLessons.map(normFa));
    const existing = new Set(data.courses.map((c) => normFa(c.matchLesson || c.name)));
    data.courses.forEach((c) => existing.add(normFa(c.name)));
    const names = collectStudyfaLessonNames(extraLs);
    let added = 0;
    for (const nm of names) {
      const key = normFa(nm);
      if (!key || existing.has(key) || dismissed.has(key)) continue;
      if (data.courses.length >= 30) break;
      const biome = biomeForLessonName(nm);
      data.courses.push({
        id: `sf_${Date.now()}_${added}`,
        name: nm,
        biome,
        mode: 'chapter',
        pinned: false,
        matchLesson: nm,
        updatedAt: Date.now(),
        units: [uSeed(`u_${Date.now()}_${added}`, 'کل درس', 0)],
      });
      existing.add(key);
      added++;
    }
    if (added > 0) persist(true);
    return added;
  }

  // ===== Cinematic 360° Island Lift-Off -> Center Scale -> Full Orbit Spin -> Return to Slot =====
  let cineActive = false;
  let cineRaf = 0;
  let cineStageEl = null;

  function drawSheetFrame(ctx, img, idxFloat, W, H) {
    if (!img || !img.complete || !img.naturalWidth) return false;
    const f0 = ((Math.floor(idxFloat) % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES;
    const tw = img.naturalWidth / 4, th = img.naturalHeight / 4;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, (f0 % 4) * tw, Math.floor(f0 / 4) * th, tw, th, 0, 0, W, H);
    return true;
  }

  function playIslandCinematic(cardEl, course, onDone) {
    if (cineActive) return;
    const visualEl = cardEl?.querySelector('.syl-img, .syl-node-img') || cardEl;
    if (!visualEl) { onDone?.(); return; }
    const orig = visualEl.getBoundingClientRect();
    if (orig.width < 8 || orig.height < 8) { onDone?.(); return; }

    cineActive = true;
    const pct = avgPct(course), st = stageOf(pct);
    const accent = BIOME_ACCENT[course.biome] || '#38bdf8';
    const spStage = nearestSpinStage(course.biome, st);
    const sheetKey = spStage != null ? `${course.biome}_s${spStage}` : null;
    const sheetImg = sheetKey ? (spinCache.get(sheetKey) || (() => {
      const i = new Image(); i.src = `assets/islands/spin/${sheetKey}.webp`; spinCache.set(sheetKey, i); return i;
    })()) : null;
    const fallbackImg = new Image();
    fallbackImg.src = `assets/islands/${course.biome}_s${st}.webp`;

    cardEl.classList.add('is-launched');
    lastTickVal = -1;
    playBiomeTick(course.biome, 55);

    const stage = document.createElement('div');
    stage.className = 'syl-cine-stage';
    stage.style.setProperty('--cine-accent', accent);
    stage.innerHTML = `
      <div class="syl-cine-aura"></div>
      <div class="syl-cine-ring"></div>
      <canvas class="syl-cine-flyer" width="448" height="448"></canvas>
      <div class="syl-cine-cap"><span>${course.name}</span><b>${toFa(pct)}٪</b><small>${STAGE_LABELS[st]}</small></div>
    `;
    document.body.appendChild(stage);
    cineStageEl = stage;
    const cv = stage.querySelector('canvas');
    const ctx = cv.getContext('2d');
    const auraEl = stage.querySelector('.syl-cine-aura');
    const ringEl = stage.querySelector('.syl-cine-ring');
    const capEl = stage.querySelector('.syl-cine-cap');

    const drawFrame = (degIdx) => {
      if (sheetImg && drawSheetFrame(ctx, sheetImg, degIdx, 448, 448)) return;
      if (fallbackImg.complete && fallbackImg.naturalWidth) {
        ctx.clearRect(0, 0, 448, 448);
        ctx.drawImage(fallbackImg, 0, 0, 448, 448);
      }
    };

    const setRect = (cx, cy, size, extraScale = 1) => {
      const w = size * extraScale, h = size * extraScale;
      cv.style.left = `${(cx - w / 2).toFixed(1)}px`;
      cv.style.top = `${(cy - h / 2).toFixed(1)}px`;
      cv.style.width = `${w.toFixed(1)}px`;
      cv.style.height = `${h.toFixed(1)}px`;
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

    setRect(ox, oy, os, 1);
    setStageFx(0.12, 0);
    drawFrame(0);

    const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
    const easeInOutCubic = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    const TOTAL = 2150;
    const T_DIP = 170, T_FLY = 670, T_SPIN = 1660;
    const startTs = performance.now();
    let finished = false;
    let lastSoundIdx = -1;

    const cleanup = (callNext = true) => {
      if (finished) return;
      finished = true;
      if (cineRaf) { cancelAnimationFrame(cineRaf); cineRaf = 0; }
      cardEl.classList.remove('is-launched');
      cardEl.classList.add('is-landed');
      setTimeout(() => cardEl.classList.remove('is-landed'), 550);
      stage.remove();
      if (cineStageEl === stage) cineStageEl = null;
      cineActive = false;
      if (callNext) setTimeout(() => onDone?.(), 90);
    };

    stage.addEventListener('click', () => cleanup(true));

    const tick = (now) => {
      if (finished) return;
      const el = now - startTs;
      if (el < T_DIP) {
        const p = el / T_DIP;
        setRect(ox, oy + Math.sin(p * Math.PI) * 7, os, 1 - Math.sin(p * Math.PI) * 0.06);
        setStageFx(0.12 + p * 0.25, 0);
        drawFrame(0);
      } else if (el < T_FLY) {
        const p = easeOutCubic((el - T_DIP) / (T_FLY - T_DIP));
        const arcY = -Math.sin(p * Math.PI) * 42;
        setRect(ox + (tx - ox) * p, oy + (ty - oy) * p + arcY, os + (ts - os) * p, 1);
        setStageFx(0.37 + p * 0.63, p);
        drawFrame(p * 1.2);
      } else if (el < T_SPIN) {
        const p = easeInOutCubic((el - T_FLY) / (T_SPIN - T_FLY));
        const hoverY = Math.sin(p * Math.PI * 2) * 5;
        setRect(tx, ty + hoverY, ts, 1 + Math.sin(p * Math.PI) * 0.05);
        setStageFx(1, 1);
        drawFrame(p * TURN_FRAMES);
        const qSound = Math.floor(p * 4);
        if (qSound !== lastSoundIdx && qSound < 4) { lastSoundIdx = qSound; playBiomeTick(course.biome, 40 + qSound * 15); }
      } else if (el < TOTAL) {
        const p = easeInOutCubic((el - T_SPIN) / (TOTAL - T_SPIN));
        const arcY = -Math.sin(p * Math.PI) * 26;
        setRect(tx + (ox - tx) * p, ty + (oy - ty) * p + arcY, ts + (os - ts) * p, 1);
        setStageFx(1 - p, Math.max(0, 1 - p * 2.2));
        drawFrame(0);
      } else {
        playPop(540);
        cleanup(true);
        return;
      }
      cineRaf = requestAnimationFrame(tick);
    };
    cineRaf = requestAnimationFrame(tick);
  }

  function onLiveState(ls) {
    // Auto-import newly discovered real Studyfa lessons cleanly!
    const newlyAdded = syncFromStudyfa(false, ls);
    if (newlyAdded > 0) renderHomeWidgets();

    const running = Boolean(ls?.timerRunning);
    const curLesson = String(ls?.activeLesson || '');
    // Track if user studied a course island so when timer stops we prompt post-study check-in!
    if (running && curLesson) {
      const hit = data.courses.find((c) => {
        const key = normFa(c.matchLesson || c.name);
        const nl = normFa(curLesson);
        return key && (nl === key || nl.includes(key) || key.includes(nl));
      });
      if (hit) {
        activeFocusCourseId = hit.id;
        if (!activeFocusUnitId || !hit.units.some((u) => u.id === activeFocusUnitId)) {
          const incomplete = hit.units.find((u) => u.pct < 100) || hit.units[0];
          activeFocusUnitId = incomplete?.id || '';
        }
        wasTimerRunningOnCourse = true;
        lastTimerLesson = curLesson;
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
          pd.showModal();
          playGoldenChime();
        }
      }
    }
    const pane = document.querySelector('.tab-pane[data-pane="lessons"]');
    if (pane && !pane.hidden && !activeCourseId && mounted && !cineActive) renderGallery();
  }

  async function init(cbs = {}) {
    callbacks = { ...callbacks, ...cbs };
    try {
      const loaded = await window.studyfaAPI?.getSyllabusState?.();
      if (loaded && typeof loaded === 'object') data = { ...data, ...loaded };
    } catch { /* use defaults */ }
    // Cleanly strip untouched legacy fake preset seeds if present (never deletes edited real data!)
    if (Array.isArray(data.courses) && data.courses.length > 0) {
      const allUntouchedFake = data.courses.every((c) => LEGACY_SEED_IDS.has(c.id) && avgPct(c) === 0 && (c.units || []).every((u) => !u.note && !(u.custom || []).length));
      if (allUntouchedFake) {
        data.courses = [];
        persist(true);
      }
    }
    data.seeded = true;
    syncFromStudyfa(false);
    persist(true);

    // Bind Tab 1 Hype card controls
    const hypeBtn = document.getElementById('sylHypeGoBtn');
    const hypeX = document.getElementById('sylHypeCloseBtn');
    if (hypeBtn) hypeBtn.addEventListener('click', () => {
      data.hypeSeen = true;
      persist();
      callbacks.onOpenTab?.();
    });
    if (hypeX) hypeX.addEventListener('click', (e) => {
      e.stopPropagation();
      data.hypeBannerDismissed = true;
      data.hypeSeen = true;
      persist();
      renderHomeWidgets();
    });
    renderHomeWidgets();
  }

  // ===== Fair-Play 5-Day «چ.خ» Active Usage Tracker (anti-AFK, rate-limited in main.js) =====
  let chkhHeartbeatTimer = null;
  let lastInteractMs = Date.now();
  let lastChkhPoints = 0;

  function showChkhXpPop(pts) {
    const root = document.getElementById('sylRoot');
    if (!root || pts <= 0) return;
    const pop = document.createElement('div');
    pop.className = 'syl-xp-pop';
    pop.textContent = `+${toFa(pts)} امتیاز چ.خ! 🦉`;
    root.appendChild(pop);
    const pill = document.getElementById('sylChkhPill');
    if (pill) { pill.classList.remove('pulse'); void pill.offsetWidth; pill.classList.add('pulse'); }
    setTimeout(() => pop.remove(), 1700);
  }

  function updateChkhPill(summary) {
    if (summary && typeof summary.points === 'number') lastChkhPoints = summary.points;
    const pill = document.getElementById('sylChkhPill');
    const num = document.getElementById('sylChkhPts');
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
      if (Date.now() - lastInteractMs > 90 * 1000) return; // Anti-AFK!
      reportChkh('heartbeat', '', 10);
    }, 10 * 1000);
  }

  function stopChkhHeartbeat() {
    if (chkhHeartbeatTimer) { clearInterval(chkhHeartbeatTimer); chkhHeartbeatTimer = null; }
  }

  window.SyllabusIslands = {
    init,
    render,
    onHide: () => { stopAtmo(); stopChkhHeartbeat(); spinAuto = false; },
    onOpenTab: () => {
      const dot = document.getElementById('lessonsNewDot');
      if (dot) dot.hidden = true;
      if (!data.hypeSeen) { data.hypeSeen = true; persist(); }
      syncFromStudyfa(false);
      render();
      updateChkhPill();
      startChkhHeartbeat();
    },
    onLiveState,
    openCourse,
    getSummary,
    getNextMove,
    renderHomeWidgets,
    updateChkhPill,
    isHypeUnseen: () => !data.hypeSeen,
    playIslandCinematic,
    syncFromStudyfa,
  };
})();
