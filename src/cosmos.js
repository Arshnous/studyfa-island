/* ===========================================================================
   Studyfa Island — Cosmic Mega-Season Engine («نبرد کهکشانی & مدار ۱۴۰۵»)
   - Strictly Mr. Abadi class (`isAbadiStudent === true`)
   - Uses 11 custom Blender 5.2.2 LTS WebPs (`src/assets/cosmos/`, 0.55 MB total!)
   - Two-planet 360° spinning Tug-of-War Arena (live plasma beams & comets!)
   - Dramatic 1-click Manual Faction Picker (`solar` vs `lunar`)
   - 7-Planet Orbital Map + spinning 3D Rocket + safe Warp Launch cinematic
   - Zero mouse-lock guarantees: fail-safe timeouts, instant skip, abortWarp()
   - Stops all requestAnimationFrame loops immediately on hide/close!
   =========================================================================== */
(() => {
  'use strict';

  const toFa = (v) => String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const TURN_FRAMES = 16;

  // Event Window (Tehran +03:30) — starts right on release for 7 full days!
  const SEASON_ID = 'cosmos-dey-1405';
  const START_MS = Date.parse('2027-01-01T09:00:00+03:30');
  const END_MS = Date.parse('2027-01-08T23:59:59+03:30');
  const ECLIPSE_MS = END_MS - 2 * 3600 * 1000;
  const HIDE_AFTER_MS = END_MS + 3 * 86400 * 1000;

  const ORBIT_STAGES = [
    { day: 1, name: 'زمین برفی دی‌ماه', mission: '۶۰ دقیقه مطالعه واقعی امروز', img: 'assets/cosmos/planet_1.webp', col: '#38bdf8' },
    { day: 2, name: 'لایه شفق قطبی', mission: '۶۰ دقیقه + ۱ کار چک‌لیست', img: 'assets/cosmos/planet_2.webp', col: '#2dd4bf' },
    { day: 3, name: 'کمربند شهاب‌سنگ', mission: '۶۰ دقیقه + ثبت پیشرفت در درس‌ها', img: 'assets/cosmos/planet_3.webp', col: '#fb923c' },
    { day: 4, name: 'ماه یخی', mission: '۶۰ دقیقه + ۱ مرور لایتنر یا امتحان', img: 'assets/cosmos/planet_4.webp', col: '#7dd3fc' },
    { day: 5, name: 'حلقه‌های زحل', mission: '۶۰ دقیقه تمرکز پیوسته بالا', img: 'assets/cosmos/planet_5.webp', col: '#fbbf24' },
    { day: 6, name: 'سحابی الماس', mission: '۷۵ دقیقه مطالعه + تشویق هم‌کلاسی', img: 'assets/cosmos/planet_6.webp', col: '#e879f9' },
    { day: 7, name: 'تاج خورشیدی ۱۴۰۵', mission: '۶۰ دقیقه + فتح مدار هفتم!', img: 'assets/cosmos/planet_7.webp', col: '#fde047' },
  ];

  // State
  let mounted = false;
  let activeSub = 'war'; // 'war' | 'orbit'
  let rafId = 0;
  let lastTs = 0;
  let warpActive = false;
  let warpAbortFn = null;
  let warpGuardTimer = null;
  let selectedDay = 1;
  let solarSpin = 0;
  let lunarSpin = 4;
  let rocketSpin = 0;
  let dragTarget = null;
  let dragLastX = 0;
  let stars = [];
  let beams = [];
  let sparks = [];
  let audioCtx = null;

  let data = {
    seasonId: SEASON_ID,
    faction: '', // '' | 'solar' | 'lunar'
    solarPower: 0,
    lunarPower: 0,
    myFactionPts: 0,
    myOrbitDay: 1,       // 1..7 unlocked/reached
    myOrbitScore: 0,
    shieldUsed: false,
    todayDone: false,
    solarBoard: [],
    lunarBoard: [],
    orbitBoard: [],
    soundOn: true,
    onPickFaction: null,
    onClose: null,
    onClaimCosmetic: null,
  };

  // Asset cache for Blender 16-angle turntable sheets
  const sheetCache = {};
  function preloadSheets() {
    for (const [k, src] of [
      ['solara', 'assets/cosmos/solara_spin.webp'],
      ['lunaria', 'assets/cosmos/lunaria_spin.webp'],
      ['rocket', 'assets/cosmos/rocket_spin.webp'],
      ['eclipse', 'assets/cosmos/eclipse_core.webp'],
    ]) {
      if (!sheetCache[k]) {
        const img = new Image();
        img.src = src;
        sheetCache[k] = img;
      }
    }
  }

  function playCosmosTone(kind = 'solar') {
    if (!data.soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const chord = kind === 'solar'
        ? [261.63, 329.63, 392.0, 523.25]
        : kind === 'lunar'
        ? [220.0, 261.63, 329.63, 493.88]
        : [196.0, 293.66, 392.0, 587.33, 783.99];
      chord.forEach((f, i) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = kind === 'warp' ? 'sawtooth' : 'sine';
        if (kind === 'warp') {
          o.frequency.setValueAtTime(f * 0.65, now);
          o.frequency.exponentialRampToValueAtTime(f * 2.1, now + 0.85);
        } else {
          o.frequency.setValueAtTime(f, now + i * 0.05);
        }
        const filt = audioCtx.createBiquadFilter();
        filt.type = 'lowpass'; filt.frequency.value = kind === 'warp' ? 1400 : 2200;
        g.gain.setValueAtTime(0.0001, now + i * 0.04);
        g.gain.linearRampToValueAtTime(kind === 'warp' ? 0.022 : 0.036, now + i * 0.04 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'warp' ? 1.15 : 0.72));
        o.connect(filt); filt.connect(g); g.connect(audioCtx.destination);
        o.start(now + i * 0.04); o.stop(now + 1.25);
      });
    } catch { /* optional */ }
  }

  function getTehranHour() {
    const t = new Date(Date.now() + 3.5 * 3600 * 1000);
    return t.getUTCHours() + t.getUTCMinutes() / 60;
  }
  function getActiveWindowInfo() {
    const now = Date.now();
    if (now >= END_MS) return { id: 'ended', label: 'فصل پایان یافته', cls: 'ended' };
    if (now >= ECLIPSE_MS) return { id: 'eclipse', label: '🌑 کسوف بزرگ! ضریب ×۱.۵ برای هر دو تیم!', cls: 'eclipse' };
    const h = getTehranHour();
    if (h >= 5 && h < 12) return { id: 'solar', label: '☀️ ساعت طلایی سپیده‌دم: ×۱.۵ انرژی خورشیدی!', cls: 'solar' };
    if (h >= 19 || h < 0.5) return { id: 'lunar', label: '🌙 ساعت جادویی مهتاب: ×۱.۵ انرژی مهتابی!', cls: 'lunar' };
    return { id: 'neutral', label: '⚖️ ساعت خنثی: ×۱ انرژی برای هر دو سیاره', cls: 'neutral' };
  }
  function formatCountdown(targetMs) {
    const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
    if (diff <= 0) return 'پایان یافت';
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    return d > 0 ? `${toFa(d)} روز ${toFa(String(h).padStart(2, '0'))}:${toFa(String(m).padStart(2, '0'))}` : `${toFa(String(h).padStart(2, '0'))}:${toFa(String(m).padStart(2, '0'))}`;
  }

  function drawSheetCell(ctx, img, frameFloat, dx, dy, dw, dh) {
    if (!img || !img.complete || !img.naturalWidth) return false;
    const idx = ((Math.floor(frameFloat) % TURN_FRAMES) + TURN_FRAMES) % TURN_FRAMES;
    const tw = img.naturalWidth / 4, th = img.naturalHeight / 4;
    ctx.drawImage(img, (idx % 4) * tw, Math.floor(idx / 4) * th, tw, th, dx, dy, dw, dh);
    return true;
  }

  function initSeeds() {
    if (stars.length) return;
    for (let i = 0; i < 110; i++) {
      stars.push({
        x: Math.random(), y: Math.random(),
        r: 0.6 + Math.random() * 1.9,
        ph: Math.random() * 6.28, sp: 0.8 + Math.random() * 2.2,
        tint: i % 5 === 0 ? '#fde68a' : i % 7 === 0 ? '#7dd3fc' : i % 11 === 0 ? '#e879f9' : '#f8fafc',
      });
    }
    for (let i = 0; i < 16; i++) {
      beams.push({ side: i % 2 === 0 ? 'solar' : 'lunar', t: Math.random(), sp: 0.42 + Math.random() * 0.48, arc: (Math.random() - 0.5) * 60 });
    }
  }

  function spawnBurst(cx, cy, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 50 + Math.random() * 150;
      sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, col: color, r: 1.8 + Math.random() * 2.6 });
    }
  }

  function abortWarp() {
    if (warpGuardTimer) { clearTimeout(warpGuardTimer); warpGuardTimer = null; }
    if (typeof warpAbortFn === 'function') { const fn = warpAbortFn; warpAbortFn = null; fn(); }
    else {
      document.querySelectorAll('.cos-warp-stage').forEach((el) => el.remove());
      warpActive = false;
    }
  }

  function playWarpLaunch(toDay = 2) {
    if (warpActive) return;
    const host = document.getElementById('cosmosRoot');
    if (!host) return;
    warpActive = true;
    const st = ORBIT_STAGES[Math.max(0, Math.min(6, toDay - 1))];
    playCosmosTone('warp');

    const overlay = document.createElement('div');
    overlay.className = 'cos-warp-stage';
    overlay.innerHTML = `
      <canvas class="cos-warp-cv"></canvas>
      <div class="cos-warp-hud">
        <span class="cos-warp-kicker">پرش کوانتومی به مدار ${toFa(st.day)}</span>
        <strong style="color:${st.col}">${st.name}</strong>
        <small>برای رد کردن کلیک کن</small>
      </div>
    `;
    document.body.appendChild(overlay);
    const cv = overlay.querySelector('canvas');
    const ctx = cv.getContext('2d');
    const w = (cv.width = window.innerWidth), h = (cv.height = window.innerHeight);
    const cx = w / 2, cy = h / 2;
    const wStars = Array.from({ length: 120 }, () => ({
      a: Math.random() * Math.PI * 2,
      r: 8 + Math.random() * 140,
      sp: 260 + Math.random() * 520,
      col: Math.random() > 0.45 ? '#7dd3fc' : Math.random() > 0.5 ? '#fde047' : '#e879f9',
    }));
    const startTs = performance.now();
    const TOTAL = 2300;
    let raf = 0, done = false;

    const cleanup = () => {
      if (done) return;
      done = true;
      if (warpGuardTimer) { clearTimeout(warpGuardTimer); warpGuardTimer = null; }
      if (raf) cancelAnimationFrame(raf);
      if (warpAbortFn === cleanup) warpAbortFn = null;
      overlay.remove();
      warpActive = false;
    };
    warpAbortFn = cleanup;
    warpGuardTimer = setTimeout(cleanup, TOTAL + 500);
    overlay.addEventListener('click', cleanup);

    let prev = startTs;
    const tick = (now) => {
      if (done) return;
      const el = now - startTs;
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      const p = Math.min(1, el / TOTAL);
      ctx.fillStyle = p < 0.85 ? 'rgba(5, 8, 22, 0.32)' : `rgba(5, 8, 22, ${(1 - (p - 0.85) / 0.15) * 0.5})`;
      ctx.fillRect(0, 0, w, h);

      // Hyperspace radial star streaks
      const boost = 1 + Math.sin(p * Math.PI) * 3.4;
      for (const s of wStars) {
        const oldR = s.r;
        s.r += s.sp * boost * dt;
        if (s.r > Math.hypot(w, h) * 0.65) { s.r = 10 + Math.random() * 45; s.a = Math.random() * Math.PI * 2; }
        ctx.strokeStyle = s.col;
        ctx.lineWidth = Math.min(3.2, 0.8 + (s.r / 260) * 2.2);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(s.a) * oldR, cy + Math.sin(s.a) * oldR);
        ctx.lineTo(cx + Math.cos(s.a) * s.r, cy + Math.sin(s.a) * s.r);
        ctx.stroke();
      }

      // Shockwave rings
      for (let k = 0; k < 2; k++) {
        const rp = ((p * 2.2 + k * 0.45) % 1);
        ctx.save();
        ctx.strokeStyle = st.col;
        ctx.globalAlpha = (1 - rp) * 0.55;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 42 + rp * Math.min(w, h) * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Rocket zooming right through the center
      const rImg = sheetCache.rocket;
      const rSize = 150 + Math.sin(p * Math.PI) * 80;
      const ry = cy + (1 - p) * 140 - p * 120;
      drawSheetCell(ctx, rImg, el * 0.012, cx - rSize / 2, ry - rSize / 2, rSize, rSize);

      if (el >= TOTAL) { cleanup(); return; }
      raf = requestAnimationFrame(tick);
    };
    ctx.fillStyle = 'rgba(5, 8, 22, 0.92)';
    ctx.fillRect(0, 0, w, h);
    raf = requestAnimationFrame(tick);
  }

  function mountInto(containerEl) {
    if (!containerEl) return;
    preloadSheets();
    initSeeds();
    containerEl.innerHTML = `
      <div class="cos-root" id="cosmosRoot">
        <canvas class="cos-bg-cv" id="cosmosBgCv" aria-hidden="true"></canvas>
        <div class="cos-inner">
          <div class="cos-head">
            <div class="cos-brand">
              <span class="cos-kicker">✨ مگا-سیزن زمستانی کلاس آقای ابدی</span>
              <h2>نبرد کهکشانی و مدار امتحانات دی ۱۴۰۵</h2>
            </div>
            <div class="cos-head-right">
              <div class="cos-tabs" role="tablist">
                <button type="button" class="cos-tab active" data-ctab="war">⚔️ نبرد خورشید/ماه</button>
                <button type="button" class="cos-tab" data-ctab="orbit">🚀 مدار ۷ روزه دی</button>
              </div>
              <span class="cos-timer" id="cosCountdown">—</span>
              <button type="button" class="cos-close" id="cosCloseBtn" aria-label="بستن">×</button>
            </div>
          </div>

          <!-- FACTION PICKER (shown until user chooses Solar or Lunar!) -->
          <div class="cos-picker" id="cosPickerView" hidden>
            <div class="cos-pick-title">
              <strong>جناحت رو انتخاب کن — این انتخاب تا پایان فصل قفل میشه!</strong>
              <small>هر دقیقه‌ای که درس بخونی به سیاره تیمت انرژی میده و موشک امتحاناتت رو هم به جلو می‌بره</small>
            </div>
            <div class="cos-pick-grid">
              <button type="button" class="cos-faction-card is-solar" id="cosPickSolar">
                <canvas class="cos-pick-cv" id="cosPickSolarCv" width="240" height="240"></canvas>
                <span class="cos-fc-tag">☀️ ساعت طلایی: ۰۵:۰۰ تا ۱۲:۰۰ (×۱.۵)</span>
                <strong>سپیده‌دم خورشیدی</strong>
                <small>نفر اول تیم برنده: پِت افسانه‌ای «ققنوس خورشیدی» + تم سحابی کیهانی برای همه اعضای فعال!</small>
                <span class="cos-fc-btn">پیوستن به خورشیدی ←</span>
              </button>
              <button type="button" class="cos-faction-card is-lunar" id="cosPickLunar">
                <canvas class="cos-pick-cv" id="cosPickLunarCv" width="240" height="240"></canvas>
                <span class="cos-fc-tag">🌙 ساعت جادویی: ۱۹:۰۰ تا ۰۰:۳۰ (×۱.۵)</span>
                <strong>محافظان مهتاب</strong>
                <small>نفر اول تیم برنده: پِت افسانه‌ای «اژدهای سحابی» + تم سحابی کیهانی برای همه اعضای فعال!</small>
                <span class="cos-fc-btn">پیوستن به مهتابی ←</span>
              </button>
            </div>
          </div>

          <!-- VIEW 1: LIVE TUG-OF-WAR COSMIC ARENA -->
          <div class="cos-view" id="cosWarView" hidden>
            <div class="cos-win-banner" id="cosWinBanner">—</div>
            <div class="cos-arena" id="cosArena">
              <canvas class="cos-arena-cv" id="cosArenaCv"></canvas>
              <div class="cos-arena-labels">
                <div class="cos-side-lbl is-solar">
                  <strong>☀️ سپیده‌دم خورشیدی</strong>
                  <b id="cosSolarPct">۵۰٪</b>
                  <span id="cosSolarPts">۰ انرژی</span>
                </div>
                <div class="cos-core-lbl">
                  <small>هسته کسوف</small>
                  <b id="cosLeadTxt">مساوی!</b>
                </div>
                <div class="cos-side-lbl is-lunar">
                  <strong>🌙 محافظان مهتاب</strong>
                  <b id="cosLunarPct">۵۰٪</b>
                  <span id="cosLunarPts">۰ انرژی</span>
                </div>
              </div>
              <div class="cos-tug-track">
                <i class="cos-tug-solar" id="cosTugSolar" style="width:50%"></i>
                <i class="cos-tug-spark" id="cosTugSpark" style="right:50%"></i>
              </div>
            </div>
            <div class="cos-war-bottom">
              <div class="cos-mini-board">
                <div class="cos-mb-head"><span>☀️ برترین‌های خورشیدی</span><small>نفر ۱: ققنوس خورشیدی</small></div>
                <div class="cos-mb-list" id="cosSolarList"></div>
              </div>
              <div class="cos-rewards-strip">
                <span class="cos-rw-pill">🥇 ۱/۱ پِت کیهانی</span>
                <span class="cos-rw-pill">✨ هاله ستاره‌ای</span>
                <span class="cos-rw-pill">🎨 تم سحابی کیهانی</span>
                <span class="cos-rw-pill">🥈 تاج استقامت</span>
                <small id="cosMyFactionTxt">—</small>
              </div>
              <div class="cos-mini-board">
                <div class="cos-mb-head"><span>🌙 برترین‌های مهتابی</span><small>نفر ۱: اژدهای سحابی</small></div>
                <div class="cos-mb-list" id="cosLunarList"></div>
              </div>
            </div>
          </div>

          <!-- VIEW 2: 7-PLANET ORBITAL MAP («مدار ۱۴۰۵») -->
          <div class="cos-view" id="cosOrbitView" hidden>
            <div class="cos-orbit-map" id="cosOrbitMap">
              <svg class="cos-orbit-svg" id="cosOrbitSvg"></svg>
              <div id="cosPlanetNodes"></div>
              <canvas class="cos-rocket-cv" id="cosRocketCv" width="160" height="160"></canvas>
            </div>
            <div class="cos-orbit-foot">
              <div class="cos-stage-detail" id="cosStageDetail">
                <img id="cosStImg" src="assets/cosmos/planet_1.webp" alt="" />
                <div>
                  <strong id="cosStTitle">—</strong>
                  <span id="cosStMission">—</span>
                </div>
                <button type="button" class="cos-warp-btn" id="cosTestWarpBtn">پرتاب آزمایشی 🚀</button>
              </div>
              <div class="cos-shield-card">
                <span class="cos-sh-badge">🛡 سپر شبِ امتحان</span>
                <strong id="cosShieldTxt">۱/۱ آماده</strong>
                <small>۱ روز جبرانی خودکار</small>
              </div>
              <div class="cos-mini-board cos-orbit-board">
                <div class="cos-mb-head"><span>🚀 فرماندهان برتر</span><small>🥇 زحل + مینی‌فضانورد</small></div>
                <div class="cos-mb-list" id="cosOrbitList"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    mounted = true;

    containerEl.querySelectorAll('.cos-tab').forEach((b) => {
      b.addEventListener('click', () => { activeSub = b.dataset.ctab; syncView(); });
    });
    const closeBtn = document.getElementById('cosCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', () => data.onClose?.());

    const pickSolar = document.getElementById('cosPickSolar');
    const pickLunar = document.getElementById('cosPickLunar');
    const handlePick = (fac) => {
      data.faction = fac;
      playCosmosTone(fac);
      const root = document.getElementById('cosmosRoot');
      if (root) {
        const flash = document.createElement('div');
        flash.className = `cos-pick-flash ${fac}`;
        root.appendChild(flash);
        setTimeout(() => flash.remove(), 950);
      }
      data.onPickFaction?.(fac);
      syncView();
    };
    if (pickSolar) pickSolar.addEventListener('click', () => handlePick('solar'));
    if (pickLunar) pickLunar.addEventListener('click', () => handlePick('lunar'));

    const warpBtn = document.getElementById('cosTestWarpBtn');
    if (warpBtn) warpBtn.addEventListener('click', () => playWarpLaunch(Math.min(7, (selectedDay || 1) + 1)));

    // 360° drag-to-spin interaction on tug-of-war arena!
    const arena = document.getElementById('cosArena');
    if (arena) {
      arena.addEventListener('pointerdown', (e) => {
        const r = arena.getBoundingClientRect();
        dragTarget = (e.clientX - r.left) > r.width / 2 ? 'solar' : 'lunar';
        dragLastX = e.clientX;
      });
      arena.addEventListener('pointermove', (e) => {
        if (!dragTarget) return;
        const dx = e.clientX - dragLastX; dragLastX = e.clientX;
        if (dragTarget === 'solar') solarSpin -= dx * 0.06;
        else lunarSpin -= dx * 0.06;
      });
      const stopDrag = () => { dragTarget = null; };
      arena.addEventListener('pointerup', stopDrag);
      arena.addEventListener('pointercancel', stopDrag);
      arena.addEventListener('pointerleave', stopDrag);
    }

    syncView();
    startLoop();
  }

  function renderBoardList(elId, rows, accentCol) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.innerHTML = '';
    if (!rows || !rows.length) {
      el.innerHTML = '<div class="cos-mb-empty">هنوز امتیازی ثبت نشده</div>';
      return;
    }
    rows.slice(0, 3).forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'cos-mb-row';
      row.innerHTML = `<span class="rk" style="color:${i === 0 ? '#fde047' : accentCol}">${toFa(i + 1)}</span><strong></strong><b>${toFa(r.pts ?? r.points ?? 0)}</b>`;
      row.querySelector('strong').textContent = r.name || r.displayName || '—';
      el.appendChild(row);
    });
  }

  function renderOrbitNodes() {
    const map = document.getElementById('cosOrbitMap');
    const host = document.getElementById('cosPlanetNodes');
    const svg = document.getElementById('cosOrbitSvg');
    if (!map || !host || !svg) return;
    const W = Math.max(560, map.clientWidth || 760);
    const H = Math.max(220, map.clientHeight || 250);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = ''; host.innerHTML = '';

    const pts = ORBIT_STAGES.map((st, i) => {
      const t = i / 6;
      const x = W * (0.90 - t * 0.80); // RTL: Day 1 on right -> Day 7 on left!
      const y = H * (0.68 - Math.sin(t * Math.PI) * 0.34 + (i % 2 === 0 ? 0.04 : -0.05));
      return { x, y, st };
    });

    // Smooth glowing orbital spline path
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const mx = (pts[i - 1].x + pts[i].x) / 2;
      d += ` C ${mx.toFixed(1)} ${pts[i - 1].y.toFixed(1)}, ${mx.toFixed(1)} ${pts[i].y.toFixed(1)}, ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
    const base = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    base.setAttribute('d', d); base.setAttribute('class', 'cos-path-base');
    svg.appendChild(base);

    const reached = Math.max(1, Math.min(7, Number(data.myOrbitDay) || 1));
    if (reached > 1) {
      let dp = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < reached; i++) {
        const mx = (pts[i - 1].x + pts[i].x) / 2;
        dp += ` C ${mx.toFixed(1)} ${pts[i - 1].y.toFixed(1)}, ${mx.toFixed(1)} ${pts[i].y.toFixed(1)}, ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
      }
      const lit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      lit.setAttribute('d', dp); lit.setAttribute('class', 'cos-path-lit');
      svg.appendChild(lit);
    }

    pts.forEach(({ x, y, st }) => {
      const unlocked = st.day <= reached;
      const isCur = st.day === reached;
      const node = document.createElement('button');
      node.type = 'button';
      node.className = `cos-pnode${unlocked ? ' unlocked' : ''}${isCur ? ' current' : ''}${selectedDay === st.day ? ' selected' : ''}`;
      node.style.left = `${(x / W) * 100}%`;
      node.style.top = `${(y / H) * 100}%`;
      node.style.setProperty('--p-col', st.col);
      node.innerHTML = `<img src="${st.img}" alt="" /><span>${toFa(st.day)}</span>`;
      node.title = `${st.name} — ${st.mission}`;
      node.addEventListener('click', () => {
        selectedDay = st.day;
        renderOrbitNodes();
        syncStageDetail();
      });
      host.appendChild(node);
    });

    // Park 3D spinning rocket slightly above the user's current planet!
    const curPt = pts[reached - 1];
    const rCv = document.getElementById('cosRocketCv');
    if (rCv && curPt) {
      rCv.style.left = `${(curPt.x / W) * 100}%`;
      rCv.style.top = `${((curPt.y - 54) / H) * 100}%`;
    }
    syncStageDetail();
  }

  function syncStageDetail() {
    const st = ORBIT_STAGES[Math.max(0, Math.min(6, (selectedDay || 1) - 1))];
    const img = document.getElementById('cosStImg'); if (img) img.src = st.img;
    const ti = document.getElementById('cosStTitle'); if (ti) ti.textContent = `روز ${toFa(st.day)}: ${st.name}`;
    const mi = document.getElementById('cosStMission'); if (mi) mi.textContent = st.mission;
    const sh = document.getElementById('cosShieldTxt'); if (sh) sh.textContent = data.shieldUsed ? 'استفاده‌شده' : '۱/۱ آماده';
  }

  function syncView() {
    if (!mounted) return;
    const cd = document.getElementById('cosCountdown');
    if (cd) cd.textContent = Date.now() >= END_MS ? 'پایان یافت' : `⏳ ${formatCountdown(END_MS)}`;

    const needsPick = !data.faction;
    const picker = document.getElementById('cosPickerView');
    const war = document.getElementById('cosWarView');
    const orbit = document.getElementById('cosOrbitView');
    document.querySelectorAll('.cos-tab').forEach((b) => b.classList.toggle('active', b.dataset.ctab === activeSub));

    if (activeSub === 'war' && needsPick) {
      if (picker) picker.hidden = false;
      if (war) war.hidden = true;
      if (orbit) orbit.hidden = true;
    } else if (activeSub === 'war') {
      if (picker) picker.hidden = true;
      if (war) war.hidden = false;
      if (orbit) orbit.hidden = true;
      const winInfo = getActiveWindowInfo();
      const wb = document.getElementById('cosWinBanner');
      if (wb) { wb.textContent = winInfo.label; wb.className = `cos-win-banner ${winInfo.cls}`; }
      const sPow = Math.max(0, Number(data.solarPower) || 0);
      const lPow = Math.max(0, Number(data.lunarPower) || 0);
      const tot = sPow + lPow;
      const sPct = tot > 0 ? Math.round((sPow / tot) * 100) : 50;
      const lPct = 100 - sPct;
      if (document.getElementById('cosSolarPct')) document.getElementById('cosSolarPct').textContent = `${toFa(sPct)}٪`;
      if (document.getElementById('cosLunarPct')) document.getElementById('cosLunarPct').textContent = `${toFa(lPct)}٪`;
      if (document.getElementById('cosSolarPts')) document.getElementById('cosSolarPts').textContent = `${toFa(sPow)} انرژی`;
      if (document.getElementById('cosLunarPts')) document.getElementById('cosLunarPts').textContent = `${toFa(lPow)} انرژی`;
      if (document.getElementById('cosTugSolar')) document.getElementById('cosTugSolar').style.width = `${sPct}%`;
      if (document.getElementById('cosTugSpark')) document.getElementById('cosTugSpark').style.right = `${sPct}%`;
      const leadEl = document.getElementById('cosLeadTxt');
      if (leadEl) leadEl.textContent = sPow === lPow ? 'مساوی!' : sPow > lPow ? 'خورشیدی جلو!' : 'مهتابی جلو!';
      const myFacEl = document.getElementById('cosMyFactionTxt');
      if (myFacEl) myFacEl.textContent = data.faction === 'solar' ? `تیم تو: خورشیدی (${toFa(data.myFactionPts)} انرژی)` : `تیم تو: مهتابی (${toFa(data.myFactionPts)} انرژی)`;
      renderBoardList('cosSolarList', data.solarBoard, '#fbbf24');
      renderBoardList('cosLunarList', data.lunarBoard, '#38bdf8');
    } else {
      if (picker) picker.hidden = true;
      if (war) war.hidden = true;
      if (orbit) orbit.hidden = false;
      renderOrbitNodes();
      renderBoardList('cosOrbitList', data.orbitBoard, '#38bdf8');
    }
  }

  function frame(now) {
    const root = document.getElementById('cosmosRoot');
    if (!root || !root.isConnected) { rafId = 0; return; }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    const t = now / 1000;

    if (dragTarget !== 'solar') solarSpin += dt * 1.15;
    if (dragTarget !== 'lunar') lunarSpin += dt * 1.05;
    rocketSpin += dt * 2.1;

    // 1. Dynamic Nebula + Twinkling Stars Background Canvas
    const bgCv = document.getElementById('cosmosBgCv');
    if (bgCv) {
      const r = bgCv.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      if (bgCv.width !== w || bgCv.height !== h) { bgCv.width = w; bgCv.height = h; }
      const ctx = bgCv.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      // Slight nebula bias toward whichever faction leads!
      const sPow = Number(data.solarPower) || 0, lPow = Number(data.lunarPower) || 0;
      const tilt = (sPow + lPow) > 0 ? (sPow - lPow) / (sPow + lPow) : 0;
      const g1 = ctx.createRadialGradient(w * 0.84, h * 0.34, 10, w * 0.84, h * 0.34, w * 0.48);
      g1.addColorStop(0, `rgba(251, 146, 60, ${0.20 + Math.max(0, tilt) * 0.14})`);
      g1.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h);

      const g2 = ctx.createRadialGradient(w * 0.16, h * 0.62, 10, w * 0.16, h * 0.62, w * 0.50);
      g2.addColorStop(0, `rgba(56, 189, 248, ${0.20 + Math.max(0, -tilt) * 0.14})`);
      g2.addColorStop(0.5, 'rgba(139, 92, 246, 0.12)');
      g2.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);

      for (const s of stars) {
        const a = 0.24 + 0.76 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
        ctx.globalAlpha = a * 0.82; ctx.fillStyle = s.tint;
        ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 2. Faction Picker 360° spinning previews
    const pickSolarCv = document.getElementById('cosPickSolarCv');
    const pickLunarCv = document.getElementById('cosPickLunarCv');
    if (pickSolarCv && !document.getElementById('cosPickerView')?.hidden) {
      const ctx = pickSolarCv.getContext('2d');
      ctx.clearRect(0, 0, 240, 240);
      drawSheetCell(ctx, sheetCache.solara, solarSpin, 0, 0, 240, 240);
    }
    if (pickLunarCv && !document.getElementById('cosPickerView')?.hidden) {
      const ctx = pickLunarCv.getContext('2d');
      ctx.clearRect(0, 0, 240, 240);
      drawSheetCell(ctx, sheetCache.lunaria, lunarSpin, 0, 0, 240, 240);
    }

    // 3. Live Tug-of-War Arena Canvas (3D planets firing plasma beams into Eclipse Core!)
    const aCv = document.getElementById('cosArenaCv');
    if (aCv && !document.getElementById('cosWarView')?.hidden) {
      const r = aCv.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      if (aCv.width !== w || aCv.height !== h) { aCv.width = w; aCv.height = h; }
      const ctx = aCv.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      const sPow = Math.max(0, Number(data.solarPower) || 0);
      const lPow = Math.max(0, Number(data.lunarPower) || 0);
      const ratio = (sPow + lPow) > 0 ? sPow / (sPow + lPow) : 0.5;
      const sx = w * 0.80, sy = h * 0.46;
      const lx = w * 0.20, ly = h * 0.46;
      const cx = w * (0.36 + (1 - ratio) * 0.28), cy = h * 0.46;
      const pSz = Math.min(200, h * 0.78);
      const cSz = Math.min(138, h * 0.56);

      // Ambient glow halos
      const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, pSz * 0.76);
      sg.addColorStop(0, 'rgba(251, 191, 36, 0.48)'); sg.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, pSz * 0.76, 0, 6.283); ctx.fill();

      const lg = ctx.createRadialGradient(lx, ly, 8, lx, ly, pSz * 0.76);
      lg.addColorStop(0, 'rgba(56, 189, 248, 0.48)'); lg.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, ly, pSz * 0.76, 0, 6.283); ctx.fill();

      // Continuous animated plasma beams & comet arcs!
      for (const b of beams) {
        b.t += b.sp * dt;
        if (b.t >= 1) {
          b.t = 0;
          spawnBurst(cx, cy, b.side === 'solar' ? '#fde047' : '#38bdf8', 3);
        }
        const x0 = b.side === 'solar' ? sx - pSz * 0.26 : lx + pSz * 0.26;
        const y0 = b.side === 'solar' ? sy : ly;
        const mx = (x0 + cx) / 2, my = cy + b.arc;
        const u = b.t, iu = 1 - u;
        const bx = iu * iu * x0 + 2 * iu * u * mx + u * u * cx;
        const by = iu * iu * y0 + 2 * iu * u * my + u * u * cy;
        ctx.save();
        ctx.strokeStyle = b.side === 'solar' ? 'rgba(253, 224, 71, 0.22)' : 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, cx, cy); ctx.stroke();
        ctx.fillStyle = b.side === 'solar' ? '#fde047' : '#7dd3fc';
        ctx.shadowColor = b.side === 'solar' ? '#f59e0b' : '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(bx, by, 3.6, 0, 6.283); ctx.fill();
        ctx.restore();
      }

      // Collision spark bursts at the Eclipse Core
      sparks = sparks.filter((sp) => sp.life > 0.04);
      for (const sp of sparks) {
        sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt * 2.2;
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.col;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Render 3D Blender spinning Solara, Lunaria & gently pulsing Eclipse Core
      drawSheetCell(ctx, sheetCache.lunaria, lunarSpin, lx - pSz / 2, ly - pSz / 2 + Math.sin(t * 1.4) * 5, pSz, pSz);
      drawSheetCell(ctx, sheetCache.solara, solarSpin, sx - pSz / 2, sy - pSz / 2 + Math.cos(t * 1.3) * 5, pSz, pSz);
      const eclImg = sheetCache.eclipse;
      if (eclImg && eclImg.complete && eclImg.naturalWidth) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * 0.45);
        const pulse = 1 + Math.sin(t * 3.2) * 0.06;
        ctx.drawImage(eclImg, (-cSz * pulse) / 2, (-cSz * pulse) / 2, cSz * pulse, cSz * pulse);
        ctx.restore();
      }
    }

    // 4. Spinning 3D Rocket on Orbital Map
    const rCv = document.getElementById('cosRocketCv');
    if (rCv && !document.getElementById('cosOrbitView')?.hidden) {
      const ctx = rCv.getContext('2d');
      ctx.clearRect(0, 0, 160, 160);
      drawSheetCell(ctx, sheetCache.rocket, rocketSpin, 10, 10 + Math.sin(t * 3.2) * 5, 140, 140);
    }

    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (!rafId) { lastTs = performance.now(); rafId = requestAnimationFrame(frame); }
  }
  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    abortWarp();
  }

  window.CosmosSeason = {
    SEASON_ID, START_MS, END_MS, ECLIPSE_MS, HIDE_AFTER_MS, ORBIT_STAGES,
    isVisible: () => Date.now() < HIDE_AFTER_MS,
    isActive: () => Date.now() >= START_MS && Date.now() < END_MS,
    mount: (el, opts = {}) => { data = { ...data, ...opts }; mountInto(el); },
    update: (patch = {}) => { data = { ...data, ...patch }; syncView(); },
    setTab: (tab) => { activeSub = tab === 'orbit' ? 'orbit' : 'war'; syncView(); },
    playWarpLaunch,
    abortWarp,
    stop: stopLoop,
  };
})();
