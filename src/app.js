(() => {
  const soundscapes = new window.FocusSoundscapes();

  let config = { onboardingDone: true, lessons: [], settings: { theme: 'obsidian', position: 'top-center', autoHide: false, connectionMode: 'embedded', focusGuardMode: 'strict', whitelistApps: [], dailyGoalMinutes: 240, breakReminderMinutes: 50, autoListenFollowUp: true, soundChimes: true, voicePrompts: true, verificationAlert: true, launchAtLogin: false, ambientSound: 'none', ambientVolume: 0.35 }, community: { enabled: true, classPolicyVersion: 1, displayName: '', deviceId: '', endpointUrl: '', lastSentAt: 0 } };
  let communityConfigured = false;
  let liveState = { connected: false, pageType: 'unknown', lessons: [], timerRunning: false, timerPaused: false, timerText: '00:00:00', activeLesson: '', needsVerification: false };
  let social = { userName: '', todayText: '', todaySeconds: 0, streakDays: 0, recordText: '', recordSeconds: 0, league: null, friends: [] };
  let stats = { totalSeconds: 0, byLesson: {}, sessions: 0, streak: 0, weekly: [], monthTotalSeconds: 0, badges: [] };
  let tasks = [];
  let voiceStatus = { ready: false, mode: 'needs_model', hasModel: false, hasCli: false, downloading: false };
  let updateStatus = { state: 'idle', message: '' };
  let extDir = '';
  let appVersion = '6.0.0';
  let adminUnlocked = false;
  let updateBlocking = false;
  let updateStartPlayed = false;
  let updateReadyPlayed = false;

  let mode = 'idle';
  let activeTab = 'study';
  let askIntent = 'start';
  let listenPurpose = 'command';
  let lastTriggerVoice = false;
  let acadSlide = 0;
  let guardContext = null;
  let statusTimer = null;
  let statusActionCb = null;

  // Audio capture state
  let audioCtx = null, micStream = null, scriptNode = null, analyser = null;
  let recChunks = [], recRate = 44100, isListening = false, waveRaf = null;
  let listenStartAt = 0, speechDetected = false, lastLoudAt = 0;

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
    voice_miss: ['voice_miss'],
    sound_rain: ['sound_rain'],
    error_generic: ['error_generic'],
  };
  let activeVoiceAudio = null;
  const lastVoiceByGroup = {};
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

  function applyThemeAndPlacement() {
    const t = config.settings.theme || 'obsidian';
    document.documentElement.dataset.theme = t;
    stage.dataset.pos = config.settings.position || 'top-center';
    island.classList.toggle('auto-hide', Boolean(config.settings.autoHide));
    document.querySelectorAll('[data-pick-theme]').forEach((b) => {
      b.classList.toggle('active', b.dataset.pickTheme === t);
    });
  }

  function restingMode() {
    return liveState.timerRunning || liveState.timerPaused ? 'timer' : 'idle';
  }

  function setMode(next, opts = {}) {
    if (updateBlocking && next !== 'update') return;
    clearTimeout(statusTimer);
    if (next !== 'listening' && isListening) stopRecording(false);
    mode = next;
    island.dataset.mode = next;
    if (opts.tone) island.dataset.tone = opts.tone;
    else if (next !== 'status') delete island.dataset.tone;

    for (const [k, el] of Object.entries(views)) el.hidden = k !== next;
    const expanded = next !== 'idle' && next !== 'timer';
    window.studyfaAPI.setExpanded(expanded, Boolean(opts.focus));

    if (next === 'hub') { renderHub(); if (opts.focus && activeTab === 'study') setTimeout(() => $('cmdInput').focus(), 60); }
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
  }

  function collapse() {
    if (updateBlocking) return;
    lastTriggerVoice = false;
    setMode(restingMode());
  }

  function showStatus(title, desc = '', tone = 'ok', ms = 3000, actionLabel = '', onAction = null, sticky = false) {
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

  island.addEventListener('mouseenter', () => window.studyfaAPI.setIgnoreMouse(false));
  island.addEventListener('mouseleave', () => { if (mode === 'idle' || mode === 'timer') window.studyfaAPI.setIgnoreMouse(true); });

  function updateClock() {
    const n = new Date();
    $('idleClock').textContent = toFa(`${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`);
  }
  updateClock();
  setInterval(updateClock, 15000);

  function getLessons() {
    const out = [], seen = new Set();
    for (const l of [...(liveState.lessons || []), ...(config.lessons || [])]) {
      const c = String(l || '').trim();
      const n = normalizeFa(c);
      if (!c || !n || seen.has(n)) continue;
      seen.add(n);
      out.push(c);
    }
    return out.slice(0, 18);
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
      ? `رتبه ${toFa(lg.myRank)} • ${fmtWords(lg.gapToFirstSeconds)} تا نفر اول`
      : `رتبه ${toFa(lg.myRank)} ${lg.leagueName || ''}`;
  }

  // -------------------------------------------------------------------------
  // Render Hub & Tabs
  // -------------------------------------------------------------------------
  function syncTabs() {
    document.querySelectorAll('.seg').forEach((b) => b.classList.toggle('active', b.dataset.tab === activeTab));
    document.querySelectorAll('.tab-pane').forEach((p) => { p.hidden = p.dataset.pane !== activeTab; });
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
    $('timerDot').className = liveState.timerPaused && !liveState.timerRunning ? 'dot paused' : 'dot';
    $('timerLesson').textContent = liveState.activeLesson || 'مطالعه';
    $('timerDigits').textContent = liveState.timerText || '00:00:00';
    $('pillPauseBtn').textContent = liveState.timerRunning ? '⏸' : '▶';
  }

  let dailyBoard = [];
  let dailyBoardLoading = false;
  async function loadDailyBoard(silent = true) {
    if (dailyBoardLoading) return;
    dailyBoardLoading = true;
    if (!silent) $('dailyRankHeadline').textContent = 'در حال به‌روزرسانی رتبه امروز…';
    try {
      const r = await window.studyfaAPI.communityGetBoard();
      if (r?.ok && Array.isArray(r.board)) {
        // Strictly show ONLY Mr. Abadi students in the class leaderboard!
        dailyBoard = r.board
          .filter((x) => Boolean(x.isAbadi || String(x.counselor || '').includes('ابدی')))
          .sort((a, b) => (Number(b.todayMinutes) || 0) - (Number(a.todayMinutes) || 0));
      }
    } catch { /* ignore */ }
    dailyBoardLoading = false;
    renderDailyBoard();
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
    dailyBoard.slice(0, 12).forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'podium-row';
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      const top = document.createElement('div');
      top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;';
      const badge = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : toFa(i + 1);
      const isMe = myIdx === i;
      const left = document.createElement('span');
      left.style.cssText = 'display:flex;align-items:center;gap:6px;';
      left.innerHTML = `<span>${badge}</span><strong></strong>`;
      left.querySelector('strong').textContent = `${r.displayName || 'کاربر'}${isMe ? ' (شما)' : ''}`;
      const right = document.createElement('span');
      right.textContent = `${fmtWords((r.todayMinutes || 0) * 60)}${r.streakDays ? ` • ${toFa(r.streakDays)} روز` : ''}`;
      top.appendChild(left); top.appendChild(right);
      row.appendChild(top);
      if (r.lessonsText) {
        const ls = document.createElement('span');
        ls.className = 'lesson-sub';
        ls.textContent = `درس‌ها: ${r.lessonsText}`;
        row.appendChild(ls);
      }
      list.appendChild(row);
    });
  }

  function renderGroupTab() {
    const g = social.group;
    if (!g || !g.name) {
      $('grpName').textContent = 'در حال دریافت گروه…';
      $('grpMeta').textContent = 'گروه مطالعه در استادیفا';
      $('grpSub').textContent = 'روی ↻ بزن تا اعضای زنده اتاق مطالعه لود بشن';
      $('grpCopyCodeBtn').hidden = true;
      $('grpWeek').textContent = '—'; $('grpMonth').textContent = '—'; $('grpAvg').textContent = '—';
      $('grpLiveCount').textContent = '۰ نفر';
      $('grpLiveList').innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">هنوز گروهی لود نشده — اگر عضو گروهی هستی روی ↻ بزن</div>`;
      $('grpOfflineList').innerHTML = '';
      return;
    }
    $('grpName').textContent = g.name;
    $('grpMeta').textContent = [g.levelText, g.membersText ? `${g.membersText} عضو` : ''].filter(Boolean).join(' • ') || 'گروه مطالعه';
    $('grpSub').textContent = g.inviteCode ? `کد دعوت: ${g.inviteCode}` : `${g.liveCountText || 'آنلاین'}`;
    $('grpCopyCodeBtn').hidden = !g.inviteCode;
    $('grpWeek').textContent = g.weekText || '—';
    $('grpMonth').textContent = g.monthText || '—';
    $('grpAvg').textContent = g.avgWeekText || '—';
    const live = g.liveMembers || [];
    $('grpLiveCount').textContent = `${toFa(live.length)} نفر زنده`;
    const liveEl = $('grpLiveList');
    liveEl.innerHTML = '';
    if (!live.length) {
      liveEl.innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">الان کسی توی اتاق مطالعه نیست</div>`;
    } else {
      for (const m of live) {
        const row = document.createElement('div');
        row.className = 'friend-row';
        const info = document.createElement('div');
        info.className = 'friend-info';
        info.innerHTML = `<strong></strong><span><span class="grp-clock"></span><i style="font-style:normal;"></i></span>`;
        info.querySelector('strong').textContent = m.name;
        info.querySelector('.grp-clock').textContent = m.elapsed || '';
        info.querySelector('i').textContent = m.lesson || 'در حال مطالعه';
        row.appendChild(info);
        if (Array.isArray(m.cheers) && m.cheers.length > 0) {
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
              if (res?.ok) playVoiceLine('cheer');
              else if (res?.status === 'cooldown') playVoiceLine('cheer_cooldown');
              else playVoiceLine('error_generic');
            });
            cRow.appendChild(cb);
          }
          row.appendChild(cRow);
        }
        liveEl.appendChild(row);
      }
    }
    const offEl = $('grpOfflineList');
    offEl.innerHTML = '';
    for (const o of (g.offlineMembers || []).slice(0, 12)) {
      const r = document.createElement('div');
      r.className = 'podium-row';
      r.innerHTML = `<strong></strong><span></span>`;
      r.querySelector('strong').textContent = o.name;
      r.querySelector('span').textContent = o.todayText || '';
      offEl.appendChild(r);
    }
  }

  function renderHub() {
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
    } else if (liveState.pageType === 'login') {
      chip.className = 'conn-chip';
      $('connText').textContent = 'وارد شو';
    } else {
      chip.className = 'conn-chip';
      $('connText').textContent = 'آماده‌سازی';
    }

    // Tab 1: Study
    const active = liveState.timerRunning || liveState.timerPaused;
    $('hubIdleActions').hidden = active;
    $('hubActiveActions').hidden = !active;
    $('hubStateLabel').textContent = liveState.timerRunning
      ? `${liveState.activeLesson || 'مطالعه'} • در حال مطالعه`
      : liveState.timerPaused
      ? `${liveState.activeLesson || 'مطالعه'} • متوقف شده`
      : 'آماده شروع مطالعه';
    $('hubBigDigits').textContent = active ? (liveState.timerText || '00:00:00') : fmtHM(stats.totalSeconds) + ':00';
    if (!active) $('hubBigDigits').textContent = '00:00:00';
    $('hubPauseBtn').textContent = liveState.timerRunning ? 'مکث' : 'ادامه';

    const goalSec = Math.max(60, (config.settings.dailyGoalMinutes || 240) * 60);
    const pct = Math.min(100, Math.round(((stats.totalSeconds || 0) / goalSec) * 100));
    $('hubGoalFill').style.width = `${pct}%`;
    $('hubGoalText').textContent = `${fmtHM(stats.totalSeconds)} از ${fmtHM(goalSec)} (${toFa(pct)}٪)`;

    $('hubLeagueLabel').textContent = social.league?.leagueName || 'لیگ هفتگی';
    $('hubLeagueVal').textContent = getLeagueShortText();

    // Voice banner
    renderVoiceUI();

    const strip = $('hubLessons');
    strip.innerHTML = '';
    for (const l of getLessons().slice(0, 9)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `l-chip${active && liveState.activeLesson === l ? ' active' : ''}`;
      b.textContent = l;
      b.addEventListener('click', () => {
        if (liveState.timerRunning && liveState.activeLesson && liveState.activeLesson !== l) {
          perform('switch_lesson', { lesson: l, finishPrevious: false });
        } else {
          perform('start_timer', { lesson: l });
        }
      });
      strip.appendChild(b);
    }

    // Tab 2: League, Daily Class Rank & Friends
    renderDailyBoard();
    renderGroupTab();
    const lg = social.league;
    if (lg && lg.myRank) {
      $('lgTier').textContent = `${lg.leagueName || 'لیگ هفتگی'}${lg.timeLeft ? ` • ${lg.timeLeft} تا پایان` : ''}`;
      $('lgHeadline').textContent = lg.myRank === 1
        ? `نفر اول لیگ! (${lg.myWeeklyText || ''})`
        : `رتبه ${toFa(lg.myRank)} — ${fmtWords(lg.gapToFirstSeconds)} تا نفر اول`;
      $('lgSub').textContent = lg.statusMessage || (lg.rewardCoins ? `جایزه این رده: ${toFa(lg.rewardCoins)} سکه` : '');
      const barPct = lg.myRank === 1 ? 100 : (lg.firstPlace?.seconds > 0 ? Math.min(98, Math.round((lg.myWeeklySeconds / lg.firstPlace.seconds) * 100)) : 50);
      $('lgGapBar').style.width = `${barPct}%`;
      const pod = $('lgPodium');
      pod.innerHTML = '';
      for (const p of lg.podium || []) {
        const row = document.createElement('div');
        row.className = 'podium-row';
        const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : '🥉';
        row.innerHTML = `<span>${medal}</span><strong></strong><span></span>`;
        row.querySelector('strong').textContent = p.name;
        row.querySelectorAll('span')[1].textContent = p.timeText;
        pod.appendChild(row);
      }
    } else {
      $('lgHeadline').textContent = 'روی ↻ بزن تا لیگ همگام شه';
      $('lgGapBar').style.width = '10%';
      $('lgPodium').innerHTML = '';
    }

    const fl = $('friendsList');
    fl.innerHTML = '';
    if (!social.friends || social.friends.length === 0) {
      fl.innerHTML = `<div class="card-sub" style="text-align:center;padding:8px;">دوستی الان در حال مطالعه نیست یا هنوز همگام نشده.</div>`;
    } else {
      for (const f of social.friends) {
        const row = document.createElement('div');
        row.className = 'friend-row';
        const info = document.createElement('div');
        info.className = 'friend-info';
        info.innerHTML = `<strong></strong><span></span>`;
        info.querySelector('strong').textContent = f.name;
        info.querySelector('span').textContent = [f.lesson, f.elapsed].filter(Boolean).join(' • ') || (f.isLive ? 'در حال مطالعه' : 'آنلاین');
        const cRow = document.createElement('div');
        cRow.className = 'cheer-row';
        for (const ch of (f.cheers || []).slice(0, 5)) {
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
            if (res?.ok) playVoiceLine('cheer');
            else if (res?.status === 'cooldown') playVoiceLine('cheer_cooldown');
            else playVoiceLine('error_generic');
          });
          cRow.appendChild(cb);
        }
        row.appendChild(info);
        row.appendChild(cRow);
        fl.appendChild(row);
      }
    }

    // Tab 3: Tasks, Stats, Badges, Sounds
    renderTasks();
    $('kpiToday').textContent = fmtHM(stats.totalSeconds);
    $('kpiStreak').textContent = `${toFa(stats.streak || 0)} روز`;
    $('kpiRecord').textContent = stats.recordSeconds > 0 ? fmtHM(stats.recordSeconds) : '—';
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
      tile.innerHTML = `<i>${b.icon}</i><strong>${b.title}</strong>`;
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
      cb.addEventListener('change', async () => { t.done = cb.checked; await window.studyfaAPI.saveTasks(tasks); if (t.done) playVoiceLine('task_done'); renderTasks(); });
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
      b.addEventListener('click', () => submitAsk(l));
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

  function renderVoiceUI(prog = null) {
    const ready = Boolean(voiceStatus?.ready);
    const downloading = Boolean(voiceStatus?.downloading || (prog && prog.pct < 100));
    const pct = prog ? prog.pct : (voiceStatus?.downloadProgress || 0);
    const gotMb = prog ? prog.gotMb : (voiceStatus?.downloadGotMb || voiceStatus?.partialMb || 0);
    const totalMb = prog ? prog.totalMb : (voiceStatus?.downloadTotalMb || voiceStatus?.modelSizeMb || 181);
    const hasPartial = Boolean(voiceStatus?.hasPartial && gotMb > 0.1 && !ready);
    const btnLabel = downloading
      ? `${toFa(pct)}٪`
      : hasPartial
      ? `ادامه (${toFa(Math.round(gotMb))}MB)`
      : 'دانلود یک‌بار';

    // 1. Hub Banner
    $('voiceBanner').hidden = ready;
    if (!ready) {
      $('vbTitle').textContent = downloading
        ? `در حال دانلود صدای فارسی… ${toFa(pct)}٪`
        : hasPartial
        ? 'ادامه دانلود بسته صدای فارسی'
        : `بسته صدای فارسی آفلاین (${toFa(totalMb)}MB)`;
      $('vbSub').textContent = downloading
        ? `${toFa(gotMb)} از ${toFa(totalMb)} مگابایت — قابل ادامه در صورت قطع اینترنت`
        : 'یک‌بار دانلود می‌شه و با آپدیت‌ها پاک نمی‌شه';
      $('vbBtn').textContent = btnLabel;
      $('vbBtn').disabled = downloading;
      $('vbProgWrap').hidden = !downloading && !hasPartial;
      $('vbProgFill').style.width = `${pct}%`;
    }

    // 2. Academy Slide 3 button
    $('acadDlVoiceBtn').hidden = ready;
    $('acadDlVoiceBtn').disabled = downloading;
    $('acadDlVoiceBtn').textContent = downloading
      ? `در حال دانلود… ${toFa(pct)}٪ (${toFa(gotMb)}/${toFa(totalMb)}MB)`
      : hasPartial
      ? `ادامه دانلود بسته ویس (${toFa(Math.round(gotMb))}/${toFa(totalMb)}MB)`
      : `دانلود بسته ویس فارسی (${toFa(totalMb)}MB)`;
    $('acadProgWrap').hidden = ready || (!downloading && !hasPartial);
    $('acadProgFill').style.width = `${pct}%`;

    // 3. Settings Voice Card
    if (ready) {
      $('vBadge').className = 'conn-chip online';
      $('vBadgeText').textContent = voiceStatus.mode === 'external_bridge' ? 'صدای محلی فعال' : 'آفلاین آماده';
      $('vDownloadBtn').hidden = true;
      $('vProgWrap').hidden = true;
      $('vDesc').textContent = 'تشخیص صدای فارسی آماده است — با Alt+V یا آیکون میکروفون دستور بده!';
    } else {
      $('vBadge').className = 'conn-chip';
      $('vBadgeText').textContent = downloading ? `${toFa(pct)}٪` : hasPartial ? 'ناتمام' : 'دانلود نشده';
      $('vDownloadBtn').hidden = false;
      $('vDownloadBtn').disabled = downloading;
      $('vDownloadBtn').textContent = downloading ? `در حال دانلود… ${toFa(pct)}٪` : hasPartial ? `ادامه دانلود (${toFa(Math.round(gotMb))} از ${toFa(totalMb)}MB)` : `دانلود بسته ویس (${toFa(totalMb)}MB)`;
      $('vProgWrap').hidden = !downloading && !hasPartial;
      $('vProgFill').style.width = `${pct}%`;
      $('vDesc').textContent = downloading
        ? `${toFa(gotMb)} از ${toFa(totalMb)} مگابایت دریافت شده — می‌تونی در همین حین از بقیه امکانات استفاده کنی.`
        : `بسته صدای فارسی (Whisper small، ${toFa(totalMb)}MB) فقط یک‌بار دانلود می‌شه و با آپدیت‌های بعدی پاک نمی‌شه!`;
    }
  }

  async function triggerVoiceDownload() {
    if (voiceStatus?.downloading) return;
    voiceStatus = { ...voiceStatus, downloading: true };
    renderVoiceUI();
    const r = await window.studyfaAPI.voiceDownloadPack();
    voiceStatus = r?.status || await window.studyfaAPI.voiceStatus();
    renderVoiceUI();
    if (r?.ok) {
      showStatus('بسته صدای فارسی آماده شد!', 'از الان فرمان صوتی آفلاین فعاله', 'ok', 3200);
    } else {
      showStatus('دانلود ناتمام ماند', r?.error || 'روی ادامه دانلود بزن تا از همین‌جا ادامه پیدا کنه', 'warn', 4200, 'ادامه دانلود', () => triggerVoiceDownload());
    }
  }

  async function renderSettings() {
    applyThemeAndPlacement();
    $('optPosition').value = config.settings.position || 'top-center';
    $('optAutoHide').checked = Boolean(config.settings.autoHide);
    $('optGuardMode').value = config.settings.focusGuardMode || 'strict';
    $('optGoal').value = String(config.settings.dailyGoalMinutes || 240);
    $('optBreak').value = String(config.settings.breakReminderMinutes ?? 50);
    $('optConn').value = config.settings.connectionMode || 'embedded';
    $('extRow').hidden = config.settings.connectionMode !== 'chrome';
    $('optVerify').checked = Boolean(config.settings.verificationAlert);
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

    // Voice status
    voiceStatus = await window.studyfaAPI.voiceStatus();
    renderVoiceUI();

    // Community Opt-In Sync
    if (!config.community) config.community = { enabled: false, displayName: '', deviceId: '', endpointUrl: '', lastSentAt: 0 };
    $('optCommEnabled').checked = Boolean(config.community.enabled);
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
  // Nightly Shareable Summary Card Canvas (@Arshnous)
  // -------------------------------------------------------------------------
  function drawSummaryCard() {
    const canvas = $('summaryCanvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#090d0e');
    grad.addColorStop(0.55, '#0f231d');
    grad.addColorStop(1, '#090a0c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle border frame
    ctx.strokeStyle = 'rgba(52,211,153,0.32)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(36, 36, W - 72, H - 72, 42);
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#34d399';
    ctx.font = '700 24px Vazirmatn';
    ctx.fillText('گزارش مطالعه امروز', W / 2, 128);

    ctx.fillStyle = '#fafafa';
    ctx.font = '900 38px Vazirmatn';
    ctx.fillText(social.userName || 'مطالعه‌کننده پرقدرت', W / 2, 186);

    ctx.fillStyle = '#34d399';
    ctx.font = '900 88px Vazirmatn';
    ctx.fillText(fmtHM(stats.totalSeconds), W / 2, 340);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '500 24px Vazirmatn';
    ctx.fillText('ساعت مطالعه ثبت‌شده', W / 2, 392);

    // Stat pills
    const pills = [
      { label: 'استریک', val: `${toFa(stats.streak || 0)} روز` },
      { label: 'رتبه لیگ', val: social.league?.myRank ? `#${toFa(social.league.myRank)}` : '—' },
      { label: 'هدف روزانه', val: `${toFa(Math.min(100, Math.round((stats.totalSeconds / Math.max(60, (config.settings.dailyGoalMinutes || 240) * 60)) * 100)))}٪` },
    ];
    pills.forEach((p, i) => {
      const px = 82 + i * 194;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath(); ctx.roundRect(px, 468, 174, 128, 24); ctx.fill();
      ctx.fillStyle = '#a1a1aa'; ctx.font = '600 20px Vazirmatn';
      ctx.fillText(p.label, px + 87, 514);
      ctx.fillStyle = '#fafafa'; ctx.font = '900 30px Vazirmatn';
      ctx.fillText(p.val, px + 87, 562);
    });

    // League message
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 24px Vazirmatn';
    ctx.fillText(getLeagueShortText(), W / 2, 682);

    // Arshnous Signature
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(140, 748, W - 280, 1.5);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '800 24px Vazirmatn';
    ctx.fillText('Studyfa Island  •  by @Arshnous', W / 2, 804);
  }

  // -------------------------------------------------------------------------
  // Actions & Persian Voice Router
  // -------------------------------------------------------------------------
  async function perform(action, payload = {}) {
    $('thinkText').textContent = payload.lesson ? `در حال انجام (${payload.lesson})…` : 'در حال انجام…';
    setMode('thinking');
    const res = await window.studyfaAPI.studyfaAction({ action, ...payload });
    if (res?.status === 'needs_login') {
      showStatus('اول وارد حساب استادیفا شو', '', 'warn', 0, 'ورود', () => window.studyfaAPI.showStudyfa(), true);
    } else if (res?.status === 'needs_user_verification') {
      showStatus('سؤال ریاضی تأیید حضور استادیفا!', 'تا ۳ دقیقه وقت داری خودت حساب کنی و بزنی', 'warn', 0, 'بریم استادیفا جواب بدیم!', () => window.studyfaAPI.showStudyfa(), true);
      playVoiceLine('math_verify');
    } else if (res?.status === 'missing_lesson') {
      openAsk('start');
    } else if (res?.status === 'needs_finish_previous' || res?.status === 'paused_other_lesson') {
      showStatus('نیاز به پایان جلسه فعلی', res.message || '', 'warn', 5200, 'تعویض درس', () => {
        $('askFinishPrev').checked = true;
        openAsk('switch');
      });
    } else if (res?.ok) {
      showStatus(res.message || 'انجام شد', '', 'ok', 2500);
      if (action === 'start_timer' && res.status === 'started') playVoiceLine('start');
      else if ((action === 'resume_timer') || (action === 'start_timer' && res.status === 'resumed')) playVoiceLine('resume');
      else if (action === 'pause_timer' && res.status === 'paused') playVoiceLine('pause');
      else if (action === 'switch_lesson' && res.status === 'switched_and_started') playVoiceLine('switch');
      else if (action === 'finish_session') playVoiceLine('finish');
    } else {
      showStatus('انجام نشد', res?.message || '', 'warn', 4200, 'نمایش استادیفا', () => window.studyfaAPI.showStudyfa());
      playVoiceLine('error_generic');
    }
  }

  function openAsk(intent = 'start') {
    askIntent = intent;
    $('askInput').value = '';
    setMode('ask', { focus: !(lastTriggerVoice && config.settings.autoListenFollowUp) });
    if (lastTriggerVoice && config.settings.autoListenFollowUp && voiceStatus.ready) {
      setTimeout(() => { if (mode === 'ask') startListening('lesson'); }, 260);
    }
  }

  function submitAsk(lesson) {
    const clean = String(lesson || '').trim();
    if (!clean) return;
    if (askIntent === 'switch') perform('switch_lesson', { lesson: clean, finishPrevious: $('askFinishPrev').checked });
    else perform('start_timer', { lesson: clean });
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

  function findLesson(norm) {
    const cleanQ = norm.replace(/\s+/g, '');
    const pNorm = faPhonetic(norm);
    const pTight = pNorm.replace(/\s+/g, '');
    const pTokens = pNorm.split(' ').filter(Boolean);
    const ngrams = [...pTokens];
    for (let i = 0; i + 1 < pTokens.length; i++) ngrams.push(pTokens[i] + pTokens[i + 1]);

    let best = '', max = 0;
    for (const l of getLessons()) {
      const nl = normalizeFa(l);
      const nlTight = nl.replace(/\s+/g, '');
      const pl = faPhonetic(nl);
      const plTight = pl.replace(/\s+/g, '');
      let s = 0;
      if (norm === nl || cleanQ === nlTight) s = 100;
      else if (pNorm === pl || pTight === plTight) s = 96;
      else if (norm.includes(nl) || cleanQ.includes(nlTight) || pNorm.includes(pl) || pTight.includes(plTight)) s = 88 + Math.min(10, nl.length);
      else if ((nl.includes(norm) || pl.includes(pNorm)) && norm.length >= 3) s = 76;
      else if (plTight.length >= 3) {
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
    return max >= 55 ? best : '';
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
    if (exactLesson) {
      return liveState.timerRunning && liveState.activeLesson && liveState.activeLesson !== exactLesson
        ? perform('switch_lesson', { lesson: exactLesson })
        : perform('start_timer', { lesson: exactLesson });
    }
    if (fuzzyHas(norm, ['تموم', 'تمام', 'پایان', 'ثبت', 'ببند', 'تمم'])) return perform('finish_session');
    if (fuzzyHas(norm, ['عوض', 'تعویض', 'تغییر', 'ببر'])) {
      const m = findLesson(norm);
      return m ? perform('switch_lesson', { lesson: m }) : openAsk('switch');
    }
    if (fuzzyHas(norm, ['مکث', 'توقف', 'استاپ', 'استپ', 'بایست', 'مکس'])) return perform('pause_timer');
    if (fuzzyHas(norm, ['ادامه', 'رزوم'])) return perform('resume_timer');
    if (fuzzyHas(norm, ['لیگ', 'رتبه', 'دوست', 'تشویق'])) { activeTab = 'league'; setMode('hub'); return; }
    if (fuzzyHas(norm, ['آمار', 'برنامه', 'هدف'])) { activeTab = 'plan'; setMode('hub'); return; }
    if (fuzzyHas(norm, ['باران', 'بارون'])) { setAmbient('rain'); return showStatus('صدای باران روشن شد', '', 'ok', 1600); }
    if (fuzzyHas(norm, ['خاموش', 'ساکت'])) { setAmbient('none'); return showStatus('صدای پس‌زمینه خاموش شد', '', 'ok', 1600); }
    const l = findLesson(norm);
    if (l) return liveState.timerRunning && liveState.activeLesson && liveState.activeLesson !== l ? perform('switch_lesson', { lesson: l }) : perform('start_timer', { lesson: l });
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
    if (kind === 'rain') playVoiceLine('sound_rain');
    await window.studyfaAPI.saveConfig(config);
    renderPills();
    document.querySelectorAll('.snd-btn').forEach((b) => b.classList.toggle('active', b.dataset.sound === kind));
  }

  // -------------------------------------------------------------------------
  // Voice Recording (PCM16 16kHz WAV)
  // -------------------------------------------------------------------------
  function encodeWav(chunks, inRate, outRate = 16000) {
    let total = 0; chunks.forEach((c) => { total += c.length; });
    const merged = new Float32Array(total);
    let off = 0; chunks.forEach((c) => { merged.set(c, off); off += c.length; });
    // Anti-aliased box-filter decimation (much cleaner for Persian speech than nearest-neighbor!)
    const ratio = inRate / outRate;
    const outLen = Math.max(1, Math.floor(merged.length / ratio));
    const filtered = new Float32Array(outLen);
    let peak = 0;
    for (let i = 0; i < outLen; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(merged.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let j = start; j < end; j++) sum += merged[j];
      const val = sum / (end - start);
      filtered[i] = val;
      const a = Math.abs(val);
      if (a > peak) peak = a;
    }
    // Gentle peak normalization so quiet microphones sound crisp to Whisper
    const gain = peak > 0.01 && peak < 0.8 ? Math.min(8, 0.82 / peak) : 1;
    const pcm = new Int16Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const s = Math.max(-1, Math.min(1, filtered[i] * gain));
      pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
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
    voiceStatus = await window.studyfaAPI.voiceStatus();
    if (!voiceStatus.ready) {
      return showStatus('مدل صوتی هنوز دانلود نشده', 'فقط یک‌بار (۱۸۱MB، قابل ادامه) دانلود کن تا همیشه آفلاین کار کنه', 'warn', 5000, 'دانلود الان', () => triggerVoiceDownload());
    }
    if (isListening) return;
    stopVoiceLine();
    listenPurpose = purpose;
    $('listenTitle').textContent = purpose === 'lesson' ? 'کدوم درس؟' : 'گوش می‌دهم…';
    setMode('listening');
    playChime('listen');
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      recRate = audioCtx.sampleRate;
      const src = audioCtx.createMediaStreamSource(micStream);
      analyser = audioCtx.createAnalyser(); analyser.fftSize = 128; src.connect(analyser);
      scriptNode = audioCtx.createScriptProcessor(4096, 1, 1);
      recChunks = []; isListening = true; listenStartAt = Date.now(); speechDetected = false; lastLoudAt = Date.now();
      let noiseSamples = [];
      let noiseFloor = 0.004;
      scriptNode.onaudioprocess = (e) => {
        if (!isListening) return;
        const inp = e.inputBuffer.getChannelData(0);
        recChunks.push(new Float32Array(inp));
        let s = 0; for (let i = 0; i < inp.length; i++) s += inp[i] * inp[i];
        const rms = Math.sqrt(s / inp.length);
        const now = Date.now();
        const el = now - listenStartAt;
        if (el < 220) {
          noiseSamples.push(rms);
          noiseFloor = noiseSamples.reduce((a, b) => a + b, 0) / noiseSamples.length;
        }
        const speechThreshold = Math.max(0.012, Math.min(0.032, noiseFloor * 2.5));
        if (rms > speechThreshold) { speechDetected = true; lastLoudAt = now; }
        if ((speechDetected && now - lastLoudAt > 1050 && el > 950) || (!speechDetected && el > 5500) || el > 9500) stopRecording(true);
      };
      const sink = audioCtx.createGain(); sink.gain.value = 0;
      src.connect(scriptNode); scriptNode.connect(sink); sink.connect(audioCtx.destination);
      const bars = Array.from(document.querySelectorAll('#eqBars i'));
      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        if (!isListening || !analyser) return;
        analyser.getByteFrequencyData(data);
        bars.forEach((b, i) => { b.style.height = `${5 + Math.round(((data[(i * 2) % data.length] || 0) / 255) * 19)}px`; });
        waveRaf = requestAnimationFrame(draw);
      };
      draw();
    } catch (err) {
      showStatus('میکروفون در دسترس نیست', err?.message || '', 'error', 3400);
    }
  }

  async function stopRecording(transcribe = true) {
    if (!isListening) return;
    isListening = false;
    if (waveRaf) cancelAnimationFrame(waveRaf);
    waveRaf = null;
    const chunks = recChunks.slice(), sr = recRate; recChunks = [];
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
    $('thinkText').textContent = 'در حال تشخیص صدا…';
    setMode('thinking');

    // Failsafe timer so UI can NEVER hang on 'thinking' under any circumstance!
    let finished = false;
    const failsafe = setTimeout(() => {
      if (!finished && mode === 'thinking') {
        showStatus('تشخیص صدا طول کشید', 'لطفاً دوباره امتحان کن یا تایپ کن', 'warn', 3200);
      }
    }, 16000);

    try {
      const wav = encodeWav(chunks, sr, 16000);
      const res = await window.studyfaAPI.voiceTranscribe(wav, getLessons().join('، '));
      finished = true;
      clearTimeout(failsafe);
      if (!res?.ok) return showStatus('تشخیص صدا انجام نشد', res?.error || '', 'warn', 3600);
      const txt = String(res.text || '').trim();
      if (!txt) { playVoiceLine('voice_miss'); return showStatus('صدایی نشنیدم', 'می‌تونی دوباره بگی یا تایپ کنی', 'warn', 2400); }
      if (listenPurpose === 'lesson') {
        const matched = findLesson(normalizeFa(txt));
        if (matched) submitAsk(matched);
        else showStatus('درس پیدا نشد', `شنیدم: «${txt}»`, 'warn', 2800, 'انتخاب درس', () => openAsk('start'));
      } else {
        routeText(txt, true);
      }
    } catch (err) {
      finished = true;
      clearTimeout(failsafe);
      showStatus('خطا در تشخیص صدا', err?.message || 'دوباره امتحان کن', 'error', 3600);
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

  $('btnSettings').addEventListener('click', () => setMode('settings'));
  $('btnCollapse').addEventListener('click', collapse);
  $('connChip').addEventListener('click', () => { if (liveState.pageType === 'login') window.studyfaAPI.showStudyfa(); else setMode('settings'); });

  document.querySelectorAll('.seg').forEach((b) => {
    b.addEventListener('click', () => {
      activeTab = b.dataset.tab;
      renderHub();
      if (activeTab === 'league') {
        window.studyfaAPI.syncSocial(['leaderboard', 'friends']);
        loadDailyBoard(true);
        playVoiceLine(social.league?.myRank === 1 ? 'rank_1' : 'league_tab');
      } else if (activeTab === 'group') {
        window.studyfaAPI.syncGroup();
        playVoiceLine('group_tab');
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

  $('lgRefreshBtn').addEventListener('click', async () => {
    showStatus('در حال به‌روزرسانی لیگ و دوستان…', '', 'ok', 1800);
    await Promise.all([window.studyfaAPI.syncSocial(['app', 'leaderboard', 'friends']), loadDailyBoard(false)]);
    activeTab = 'league'; setMode('hub');
  });
  $('dailyRefreshBtn').addEventListener('click', () => loadDailyBoard(false));
  $('grpRefreshBtn').addEventListener('click', async () => {
    $('grpSub').textContent = 'در حال به‌روزرسانی اتاق مطالعه…';
    const g = await window.studyfaAPI.syncGroup();
    if (g) social.group = g;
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
      config.settings.theme = b.dataset.pickTheme;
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

  // Settings
  $('setBackBtn').addEventListener('click', () => setMode('hub'));
  $('optPosition').addEventListener('change', async (e) => { config.settings.position = e.target.value; applyThemeAndPlacement(); await window.studyfaAPI.saveConfig(config); });
  $('optAutoHide').addEventListener('change', async (e) => { config.settings.autoHide = e.target.checked; applyThemeAndPlacement(); await window.studyfaAPI.saveConfig(config); });
  $('optGuardMode').addEventListener('change', async (e) => { config.settings.focusGuardMode = e.target.value; await window.studyfaAPI.saveConfig(config); });
  $('optGoal').addEventListener('change', async (e) => { config.settings.dailyGoalMinutes = Number(e.target.value); await window.studyfaAPI.saveConfig(config); });
  $('optBreak').addEventListener('change', async (e) => { config.settings.breakReminderMinutes = Number(e.target.value); await window.studyfaAPI.saveConfig(config); });
  $('optConn').addEventListener('change', async (e) => { config.settings.connectionMode = e.target.value; $('extRow').hidden = e.target.value !== 'chrome'; await window.studyfaAPI.saveConfig(config); });
  for (const [id, k] of [['optVerify', 'verificationAlert'], ['optAutoListen', 'autoListenFollowUp'], ['optVoicePrompts', 'voicePrompts'], ['optChimes', 'soundChimes'], ['optLogin', 'launchAtLogin']]) {
    $(id).addEventListener('change', async (e) => { config.settings[k] = e.target.checked; await window.studyfaAPI.saveConfig(config); });
  }
  $('wlForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('wlInput').value.trim().toLowerCase(); if (!v) return;
    if (!config.settings.whitelistApps.includes(v)) config.settings.whitelistApps.push(v);
    $('wlInput').value = '';
    await window.studyfaAPI.saveConfig(config);
    renderSettings();
  });
  $('vbBtn').addEventListener('click', triggerVoiceDownload);
  $('acadDlVoiceBtn').addEventListener('click', triggerVoiceDownload);
  $('vDownloadBtn').addEventListener('click', triggerVoiceDownload);
  $('acadCommEnabled').addEventListener('change', async (e) => {
    config.community = { ...(config.community || {}), enabled: e.target.checked, displayName: config.community?.displayName || social.userName || '' };
    await window.studyfaAPI.saveConfig(config);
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
  $('openAdminBtn').addEventListener('click', () => {
    $('adminPwInput').value = '';
    $('adminLoginForm').hidden = adminUnlocked;
    $('adminTools').hidden = !adminUnlocked;
    $('adminMsg').textContent = adminUnlocked ? 'مدیریت باز است (مخصوص Arshnous)' : 'خروجی PDF گزارش‌ها فقط مخصوص Arshnous است.';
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
  $('adminPdfBtn').addEventListener('click', async () => {
    $('adminPdfBtn').disabled = true;
    const r = await window.studyfaAPI.communityExportPdf();
    $('adminPdfBtn').disabled = false;
    if (r?.ok) { playVoiceLine('pdf_ready'); showStatus('۲ گزارش PDF ساخته شد!', r.message || '', 'ok', 3000); }
    else { playVoiceLine('error_generic'); showStatus('ساخت PDF ناموفق بود', r?.message || '', 'warn', 3200); }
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
    config.community = { ...(config.community || {}), counselorCheckDone: true, counselorPolicyVersion: 1, isAbadiStudent: false, enabled: true };
    await window.studyfaAPI.saveConfig(config);
    window.studyfaAPI.communitySyncNow(true);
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
    config.community = { ...(config.community || {}), counselorCheckDone: true, counselorPolicyVersion: 1, isAbadiStudent: true, displayName: nm, enabled: true };
    await window.studyfaAPI.saveConfig(config);
    // Instant non-blocking UI transition (sync runs smoothly in background!)
    if (!config.onboardingDone || Number(config.onboardingVersion || 0) < 3) { acadSlide = 0; setMode('onboarding', { focus: true }); }
    else showStatus('ثبت شد!', `${nm} به لیگ کلاسی آقای ابدی اضافه شد`, 'ok', 2400);
    window.studyfaAPI.communitySyncNow(true).then(() => loadDailyBoard(true)).catch(() => {});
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
    if (e.key === 'Escape') {
      if (updateBlocking) return;
      if (isListening) stopRecording(false);
      else if (['settings', 'ask', 'summary', 'admin'].includes(mode)) setMode('hub');
      else if (mode !== 'onboarding') collapse();
    }
  });

  // IPC Subscriptions
  window.studyfaAPI.onStudyfaState(({ state, social: soc, stats: st }) => {
    if (state) liveState = state;
    if (soc) social = soc;
    if (st) stats = st;
    renderPills();
    if (mode === 'idle' && (liveState.timerRunning || liveState.timerPaused)) setMode('timer');
    else if (mode === 'timer' && !liveState.timerRunning && !liveState.timerPaused) setMode('idle');
    else if (mode === 'hub') renderHub();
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
    if (a.type === 'verification') { showStatus(a.title, a.desc, 'warn', 0, 'بریم استادیفا جواب بدیم!', () => window.studyfaAPI.showStudyfa(), true); playVoiceLine('math_verify'); }
    else if (a.type === 'break') { showStatus(a.title, a.desc, 'ok', 0, 'مکث و استراحت', () => perform('pause_timer'), true); playVoiceLine('break'); }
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
      ? { pct: p, gotMb: Math.round((p / 100) * 181), totalMb: 181 }
      : p;
    voiceStatus = { ...voiceStatus, downloading: true, downloadProgress: prog.pct, downloadGotMb: prog.gotMb, downloadTotalMb: prog.totalMb };
    renderVoiceUI(prog);
  });
  window.studyfaAPI.onUpdateStatus((s) => {
    updateStatus = s;
    if (mode === 'settings' && !updateBlocking) renderSettings();
    applyMandatoryUpdate(s);
  });

  // Boot
  (async () => {
    const boot = await window.studyfaAPI.getBootstrap();
    config = boot.config; liveState = boot.state; social = boot.social; stats = boot.stats;
    tasks = boot.tasks || []; voiceStatus = boot.voice; updateStatus = boot.update;
    extDir = boot.extDir; appVersion = boot.version || '6.0.0';
    setTimeout(() => { loadDailyBoard(true); window.studyfaAPI.syncGroup(); }, 2500);
    communityConfigured = Boolean(boot.communityConfigured);
    applyThemeAndPlacement();
    soundscapes.setVolume(config.settings.ambientVolume ?? 0.35);
    if (config.settings.ambientSound && config.settings.ambientSound !== 'none') soundscapes.play(config.settings.ambientSound);
    if (!config.community?.counselorCheckDone || Number(config.community?.counselorPolicyVersion || 0) < 1) { setMode('counselor', { focus: true }); }
    else if (!config.onboardingDone || Number(config.onboardingVersion || 0) < 3) { acadSlide = 0; setMode('onboarding', { focus: true }); }
    else setMode(restingMode());
  })();
})();
