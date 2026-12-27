/*
 * Studyfa Island v8.2 — Real-DOM Verified Studyfa Driver (by Arshnous)
 * Built directly from verified Studyfa routes: /app, /timer, /leaderboard, /friends, /park, /groups
 *
 * FAIR-PLAY GUARANTEE:
 *   - Only acts on explicit user commands.
 *   - Never reads, solves, clicks, or bypasses Studyfa math/presence verification checks.
 *   - Only detects verification dialogs to alert the user gently.
 */
(() => {
  if (window.__studyfaIslandDriverVersion === '8.5.3') return;
  window.__studyfaIslandDriverVersion = '8.5.3';

  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

  let lastTimerText = '';
  let lastTimerChangedAt = 0;

  const toEn = (s) =>
    String(s || '')
      .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  const normalizeFa = (s) =>
    toEn(s)
      .replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه')
      .replace(/[\u200c\u200f\u200e\u064b-\u065f\u0670]/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim().toLowerCase();

  const isVisible = (el) => {
    if (!el || !(el instanceof Element)) return false;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4;
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function parsePersianDurationSeconds(text) {
    const s = toEn(String(text || '')).replace(/٫/g, '.');
    let total = 0;
    const h = s.match(/(\d+(?:\.\d+)?)\s*ساعت/);
    const m = s.match(/(\d+(?:\.\d+)?)\s*دقیقه/);
    const sec = s.match(/(\d+)\s*ثانیه/);
    if (h) total += Math.round(parseFloat(h[1]) * 3600);
    if (m) total += Math.round(parseFloat(m[1]) * 60);
    if (sec) total += parseInt(sec[1], 10);
    if (total > 0) return total;
    const colon = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (colon) {
      if (colon[3] !== undefined) return parseInt(colon[1], 10) * 3600 + parseInt(colon[2], 10) * 60 + parseInt(colon[3], 10);
      return parseInt(colon[1], 10) * 60 + parseInt(colon[2], 10);
    }
    return 0;
  }

  function formatTimerReadout(raw) {
    const s = toEn(clean(raw));
    const m = s.match(/(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?/);
    if (!m) return '';
    if (m[3] !== undefined) {
      return `${String(m[1]).padStart(2, '0')}:${m[2]}:${m[3]}`;
    }
    return `00:${String(m[1]).padStart(2, '0')}:${m[2]}`;
  }

  function parseFirstInt(text) {
    const m = toEn(String(text || '')).replace(/[,٬]/g, '').match(/\d+/);
    return m ? parseInt(m[0], 10) : 0;
  }

  function isLoginWall() {
    const p = location.pathname.toLowerCase();
    if (p.includes('/login') || p.includes('/auth') || p.includes('/register')) return true;
    const hasPw = Boolean(document.querySelector('input[type="password"]'));
    if (hasPw) {
      const txt = normalizeFa(document.body?.innerText || '');
      if (txt.includes('ورود به حساب') || txt.includes('خوش برگشتی') || txt.includes('با کد پیامکی') || txt.includes('رمز عبور را فراموش')) {
        return true;
      }
    }
    return false;
  }

  function isServerErrorPage() {
    const sample = `${document.title || ''}\n${String(document.body?.innerText || '').slice(0, 600)}`;
    if (sample.length > 900) return false;
    return /(?:^|\b)(502\s*bad\s*gateway|503\s*service\s*(?:temporarily\s*)?unavailable|504\s*gateway\s*time-?out|error\s*code\s*50[234])(?:\b|$)/i.test(sample);
  }

  function detectPageType() {
    if (isServerErrorPage()) return 'server_error';
    if (isLoginWall()) return 'login';
    const p = location.pathname.toLowerCase();
    if (p.includes('/timer')) return 'timer';
    if (p.includes('/leaderboard')) return 'leaderboard';
    if (p.includes('/friends')) return 'friends';
    if (p.includes('/park')) return 'park';
    if (p.includes('/groups')) return 'groups';
    if (p.includes('/planner')) return 'planner';
    if (p.includes('/statistics')) return 'statistics';
    if (p.includes('/app')) return 'app';
    return 'other';
  }

  // Known Studyfa UI/theme/section strings that must NEVER be mistaken for lesson names!
  const NON_LESSON_EXACT = new Set([
    'روشن کلاسیک', 'جنگل', 'تمرکز تیره', 'مطالعه شبانه', 'ساده', 'پوسته',
    'حالت روشن', 'حالت تیره', 'حالت تمرکز', 'اعلان ها', 'بستن', 'بعدا', 'فعلا نشان نده',
    'شروع', 'شروع مطالعه', 'شروع تایمر', 'مکث', 'توقف', 'ادامه', 'ادامه مطالعه',
    'پایان', 'پایان جلسه', 'پایان مطالعه', 'اتمام', 'اتمام مطالعه', 'ثبت', 'ثبت جلسه', 'ثبت مطالعه',
    'لغو', 'انصراف', 'ذخیره', 'بازگشت', 'بیشتر', 'کمتر', 'مشاهده همه', 'دیدن همه',
    'خانه', 'پلنر', 'آمار', 'هدف ها', 'فلش کارت', 'تاریخچه', 'تاریخچه مطالعه', 'تاریخچه امروز',
    'گروه ها', 'گروه های من', 'گروه های دیگر', 'گروه های برتر', 'دوستان', 'دوستان آنلاین',
    'پارک تمرکز', 'مشاوره من', 'دیدن طرح ها', 'خرید اشتراک ویژه', 'دریافت از مایکت',
    'انتخاب موضوع', 'موضوع مطالعه', 'انتخاب درس', 'موضوع', 'بدون موضوع', 'بدون عنوان',
    'لیگ', 'همه', 'گروه', 'برنزی', 'نقره ای', 'طلایی',
    'یاقوتی', 'زمردی', 'الماسی', 'کپی لینک', 'برنامه ریزی امروز', 'برنامه امروز', 'ترک پارک', 'خالی',
    'قبلی', 'بعدی', 'ساختن گروه', 'درخواست عضویت', 'عضو شدن', 'نتایج ماه های گذشته',
    'دوستان ۴', 'دنبال شده ها', 'دنبال کننده ها', 'ویژه', 'تنظیمات', 'پروفایل',
    'مدیریت', 'افزودن', 'ویرایش', 'حذف', 'حالت ضبط',
    'در حال مطالعه', 'در مکث', 'مکث شده', 'متوقف', 'آنلاین', 'آفلاین', 'تو', 'شما', 'کاربر',
    'امروز', 'دیروز', 'این هفته', 'این ماه', 'مجموع مطالعه', 'مطالعه امروز', 'مطالعه فعال',
    'جلسه فعلی', 'جلسه مطالعه', 'وضعیت', 'وضعیت مطالعه', 'وضعیت امروز', 'گزارش امروز',
    'گزارش مطالعه', 'فعالیت امروز', 'فعالیت ها', 'جزئیات مطالعه', 'آمار امروز', 'آمار مطالعه',
    'اتاق مطالعه', 'بیرون از اتاق', 'تایمر', 'تایمر مطالعه', 'زمان سنج', 'مطالعه آزاد',
    'سایر', 'نام کاربری', 'پیاپی', 'رکورد', 'هدف امروز', 'هدف روزانه', 'جایگاه شما',
    'سهم موضوع', 'سهم موضوعات', 'مطالعه این هفته', 'بیشترین مطالعه', 'میانگین مطالعه',
  ]);

  const NON_LESSON_SUBSTRINGS = [
    'استادیفا', 'studyfa', 'تخفیف', 'سکه', 'دوستان', 'دنبال',
    'ساعت', 'دقیقه', 'ثانیه', 'مایکت', 'پیاپی', 'رتبه', 'لیگ',
    'اشتراك', 'اشتراک', 'تومان', 'یلدا', 'مشاوره', 'هوش مصنوعی',
    'تاریخچه', 'در حال مطالعه', 'در مکث', 'مجموع مطالعه', 'سهم موضوع',
    'بیرون از اتاق', 'اتاق مطالعه', 'گروه های', 'پارک تمرکز', 'ترک پارک',
    'کپی لینک', 'وضعیت مطالعه', 'جلسه فعلی', 'انتخاب موضوع', 'موضوع مطالعه',
    'مطالعه امروز', 'گزارش امروز', 'فعالیت امروز', 'برنامه امروز', 'هدف روزانه',
    'پایان مطالعه', 'پایان جلسه', 'شروع مطالعه', 'ادامه مطالعه', 'ثبت جلسه',
    'هنوز اینجایی', 'هنوز هستی', 'تایید حضور', 'ورود به حساب', 'خوش برگشتی',
  ];

  function collectVisiblePeopleNormSet() {
    const out = new Set();
    const sels = [
      '.person-row strong bdi', '.person-row strong',
      '.fp-stage .fp-label .fp-name', '.fp-seat-picker .fp-bench button bdi',
    ];
    for (const el of document.querySelectorAll(sels.join(','))) {
      const n = normalizeFa(el.textContent || '');
      if (n && n.length >= 2 && n !== 'تو' && n !== 'شما' && n !== 'خالی') out.add(n);
    }
    for (const btn of document.querySelectorAll('button[aria-label*="برای"]')) {
      const m = (btn.getAttribute('aria-label') || '').match(/برای\s+(.+)$/);
      const n = m ? normalizeFa(m[1]) : '';
      if (n && n.length >= 2) out.add(n);
    }
    return out;
  }

  function isLikelyLesson(raw, peopleSet = null) {
    const label = clean(raw);
    if (!label || label.length < 2 || label.length > 48) return false;
    const norm = normalizeFa(label);
    if (!norm || norm.length < 2) return false;
    if (NON_LESSON_EXACT.has(norm)) return false;
    if (peopleSet && peopleSet.has(norm)) return false;
    if (/^\d[\d:\s/·-]*$/.test(norm)) return false;
    if (/^(تاریخچه|گزارش|وضعیت|لیست|مجموع|میانگین|نتایج|برنامه|تنظیمات|پروفایل|جزئیات|اعلان)\s/.test(norm)) return false;
    for (const sub of NON_LESSON_SUBSTRINGS) {
      if (norm.includes(sub)) return false;
    }
    return true;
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
    if (!m) return n;
    if (!n) return m;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return dp[m][n];
  }

  const LESSON_SYNONYMS = [
    ['دینی', 'دین و زندگی', 'معارف'],
    ['زبان', 'زبان انگلیسی', 'انگلیسی'],
    ['فارسی', 'ادبیات', 'ادبیات فارسی'],
    ['زیست', 'زیست شناسی'],
  ];

  function extractNumbersKey(norm) {
    return (String(norm || '').match(/\d+/g) || []).join(',');
  }

  function simScore(queryRaw, candRaw) {
    const q = normalizeFa(queryRaw);
    const c = normalizeFa(candRaw);
    if (!q || !c) return 0;
    if (q === c) return 100;
    const pq = faPhonetic(q);
    const pc = faPhonetic(c);
    if (pq && pq === pc) return 96;

    // Never match "ریاضی ۲" onto "ریاضی ۱" (or any differing grade/part numbers)!
    const qNums = extractNumbersKey(q);
    const cNums = extractNumbersKey(c);
    if (qNums && cNums && qNums !== cNums) return 0;

    // Safe synonym equivalence (e.g. "دینی" <-> "دین و زندگی", "زبان" <-> "زبان انگلیسی")
    for (const group of LESSON_SYNONYMS) {
      const gn = group.map(normalizeFa);
      if (gn.includes(q) && gn.includes(c)) return 92;
      if (gn.some((g) => q === g) && gn.some((g) => c.startsWith(g) || c === g)) return 86;
      if (gn.some((g) => c === g) && gn.some((g) => q.startsWith(g) || q === g)) return 84;
    }

    if (qNums && !cNums) return 0; // Asking for "فیزیک ۲" must not silently start generic "فیزیک"
    if (c.startsWith(q) || q.startsWith(c) || pc.startsWith(pq) || pq.startsWith(pc)) {
      return 88 - (cNums && !qNums ? 6 : 0);
    }
    if (c.includes(q) || q.includes(c) || pc.includes(pq) || pq.includes(pc)) {
      return 78 - (cNums && !qNums ? 6 : 0);
    }
    const qt = pq.split(' ').filter(Boolean);
    const ct = pc.split(' ').filter(Boolean);
    let hits = 0;
    for (const w of qt) {
      if (ct.some((cw) => cw === w || cw.includes(w) || w.includes(cw) || (w.length >= 3 && cw.length >= 3 && levenshtein(w, cw) <= 1))) hits++;
    }
    if (hits > 0) return 48 + Math.round((hits / Math.max(qt.length, ct.length)) * 30);
    const dist = levenshtein(pq.replace(/\s+/g, ''), pc.replace(/\s+/g, ''));
    const ratio = 1 - dist / Math.max(pq.length, pc.length);
    return ratio >= 0.65 ? Math.round(ratio * 78) : 0;
  }

  const getBtnLabel = (btn) =>
    clean(`${btn.innerText || btn.textContent || ''} ${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''}`);

  function findButton(scoreFn, skipPromoAndAlerts = true) {
    let best = null;
    let bestScore = 0;
    for (const btn of document.querySelectorAll('button, [role="button"]')) {
      if (!isVisible(btn) || btn.disabled) continue;
      if (skipPromoAndAlerts && btn.closest('[role="alertdialog"]')) continue;
      const lbl = normalizeFa(getBtnLabel(btn));
      const sc = scoreFn(lbl, btn);
      if (sc > bestScore) { bestScore = sc; best = btn; }
    }
    return best;
  }

  // Strictly detect ONLY Studyfa active presence/math verification modal (`form.presence-card` / `#presence-title`)
  // 100% FAIR-PLAY: NEVER reads the question text, solves, fills, clicks, or bypasses it!
  function detectVerificationPrompt() {
    // 1. Exact real Studyfa active presence modal (verified from live Studyfa frontend!)
    const activeTitle = document.getElementById('presence-title');
    if (activeTitle && isVisible(activeTitle)) return true;

    const presenceForm = document.querySelector('form.presence-card');
    if (presenceForm && isVisible(presenceForm)) return true;

    // 2. Fallback guard for alternate/future wording (strictly ignore promo/Yalda & already-missed dialogs!)
    for (const dlg of document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"], .presence-card, .modal, .dialog')) {
      if (!isVisible(dlg)) continue;
      if (dlg.querySelector('#presence-missed-title')) continue;
      const txt = normalizeFa(dlg.innerText || dlg.textContent || '');
      if (txt.includes('تخفیف') || txt.includes('اشتراک') || txt.includes('بسته سکه') || txt.includes('یلدا')) {
        continue;
      }
      if (
        txt.includes('هنوز اینجایی') ||
        txt.includes('هنوز هستی') ||
        txt.includes('ادامه شمارش') ||
        txt.includes('تایید حضور') ||
        txt.includes('پشت تایمر') ||
        txt.includes('سوال ریاضی') ||
        txt.includes('سوال تصادفی') ||
        txt.includes('بیدار') ||
        (txt.includes('حاصل') && (txt.includes('جواب') || txt.includes('چند') || txt.includes('عدد') || txt.includes('تایمر')))
      ) {
        return true;
      }
    }
    return false;
  }

  // -------------------------------------------------------------------------
  // Real Global Timer Parser (works on /app, /timer, /leaderboard, /friends, /park, /groups!)
  // -------------------------------------------------------------------------
  function parseActiveTimerState() {
    const pageType = detectPageType();
    const peopleSet = collectVisiblePeopleNormSet();
    let timerText = '';
    let activeLesson = '';
    let timerRunning = false;
    let timerPaused = false;

    // 1. Global floating timer bar present on /leaderboard, /friends, /park, /groups, /statistics, /planner (and sometimes /app)!
    // Real HTML: <a class="active-timer-indicator" aria-label="در مکث (ریاضی)؛ بازگشت..."><span>در مکث</span><strong>00:04</strong></a>
    const indicator = document.querySelector('a.active-timer-indicator');
    const wrap = document.querySelector('.active-timer-wrap');
    if ((indicator && isVisible(indicator)) || (wrap && isVisible(wrap))) {
      const aria = indicator?.getAttribute('aria-label') || '';
      const lessonMatches = Array.from(aria.matchAll(/\(([^()]+)\)/g));
      for (const m of lessonMatches) {
        const cand = clean(m[1]);
        if (isLikelyLesson(cand, peopleSet)) { activeLesson = cand; break; }
      }
      const strong = (indicator || wrap).querySelector('strong');
      const rawTxt = clean((strong?.textContent || '') + ' ' + (wrap?.innerText || indicator?.innerText || ''));
      const formatted = formatTimerReadout(rawTxt);
      if (formatted) timerText = formatted;
      const norm = normalizeFa(`${aria} ${rawTxt}`);
      if (norm.includes('در مکث') || norm.includes('مکث شده') || norm.includes('متوقف')) {
        timerRunning = false;
        timerPaused = true;
      } else if (norm.includes('در حال مطالعه')) {
        timerRunning = true;
        timerPaused = false;
      }
    }

    // 2. Authoritative button-based override on /app and /timer ONLY (never mistake friends/group buttons!)
    const isTimerCapablePage = pageType === 'app' || pageType === 'timer';
    const pauseBtn = isTimerCapablePage ? findButton((l) => (l === 'مکث' || l === 'pause' ? 100 : 0)) : null;
    const resumeBtn = isTimerCapablePage ? findButton((l) => (l === 'ادامه' || l === 'ادامه مطالعه' || l === 'resume' ? 100 : 0)) : null;
    if (pauseBtn && !resumeBtn) { timerRunning = true; timerPaused = false; }
    else if (resumeBtn && !pauseBtn) { timerRunning = false; timerPaused = true; }
    const activeBtn = (pauseBtn && !resumeBtn) ? pauseBtn : (resumeBtn && !pauseBtn) ? resumeBtn : null;

    // 3. Strictly scoped active timer card parsing ONLY on /app and /timer!
    // NEVER scan full main.innerText on /friends, /leaderboard, /park, /groups, /statistics, /planner!
    // (Otherwise a friend's card "FriendName / در حال مطالعه / 01:23:45" or "تاریخچهٔ مطالعه" hijacks activeLesson!)
    const main = document.querySelector('main') || document.body;
    const isUnsafeContainer = (el) => {
      if (!el || el === document.body) return true;
      if (el.querySelector('.person-row, .fp-stage, .fp-park, .fp-directory, .room-clock, ul.distribution-list')) return true;
      const hTxt = normalizeFa(Array.from(el.querySelectorAll('h1,h2,h3')).map((h) => h.innerText || '').join(' '));
      if (hTxt.includes('تاریخچه') || hTxt.includes('دوستان') || hTxt.includes('گروه های') || hTxt.includes('پارک تمرکز')) return true;
      return false;
    };
    let scopedEl = null;
    if (isTimerCapablePage && activeBtn) {
      let cur = activeBtn.parentElement;
      for (let step = 0; step < 5 && cur && cur !== main && cur !== document.body; step++) {
        if (isUnsafeContainer(cur)) break;
        const txt = normalizeFa(cur.innerText || '');
        const linesCount = (cur.innerText || '').split('\n').map(clean).filter(Boolean).length;
        if (linesCount > 14) break;
        if (txt.includes('در حال مطالعه') || txt.includes('در مکث') || /\d{1,2}\s*:\s*\d{2}/.test(toEn(cur.innerText || ''))) {
          scopedEl = cur;
          if (linesCount >= 3) break;
        }
        cur = cur.parentElement;
      }
      if (!scopedEl && activeBtn.parentElement && !isUnsafeContainer(activeBtn.parentElement)) {
        scopedEl = activeBtn.parentElement;
      }
    }

    const extractFromLines = (lines) => {
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i];
        const norm = normalizeFa(ln);
        const isRunningLine =
          norm === 'در حال مطالعه' ||
          (/^در حال مطالعه(\s|$)/.test(norm) && !/نفر|دوست|اعضا|افراد|کاربر|آنلاین/.test(norm));
        const isPausedLine = norm === 'در مکث' || norm === 'متوقف' || norm === 'مکث شده';
        if (isRunningLine || isPausedLine) {
          if (!activeLesson) {
            for (const candIdx of [i - 1, i - 2]) {
              if (candIdx >= 0 && isLikelyLesson(lines[candIdx], peopleSet)) {
                activeLesson = lines[candIdx];
                break;
              }
            }
          }
          for (const offset of [1, 2, -1]) {
            const idx = i + offset;
            if (idx < 0 || idx >= lines.length) continue;
            const ft = formatTimerReadout(lines[idx]);
            if (ft && (ft !== '00:00:00' || !timerText)) {
              timerText = ft;
              if (ft !== '00:00:00') break;
            }
          }
          if (!pauseBtn && !resumeBtn) {
            if (isRunningLine) { timerRunning = true; timerPaused = false; }
            else { timerRunning = false; timerPaused = true; }
          }
          break;
        }
      }
    };

    if (scopedEl && (!timerText || timerText === '00:00:00' || !activeLesson || (!timerRunning && !timerPaused))) {
      const cardLines = (scopedEl.innerText || '').split('\n').map(clean).filter(Boolean);
      extractFromLines(cardLines);
      if (!activeLesson) {
        // Prefer an explicit heading/badge inside the timer card itself
        for (const el of scopedEl.querySelectorAll('h1, h2, h3, strong, [class*="subject"], [class*="topic"], [class*="lesson"]')) {
          if (!isVisible(el) || el.closest('button, a')) continue;
          const cand = clean(el.innerText || el.textContent || '');
          if (isLikelyLesson(cand, peopleSet)) { activeLesson = cand; break; }
        }
      }
    } else if (isTimerCapablePage && !activeBtn && (!timerText || timerText === '00:00:00' || !activeLesson)) {
      // Fallback ONLY for direct non-history timer blocks on /app or /timer (strictly excludes friend rows & history!)
      const safeSections = Array.from(main.querySelectorAll('section, article, [class*="timer"], [class*="session"]'))
        .filter((el) => isVisible(el) && !el.closest('nav, header, footer, aside, [role="dialog"], [role="alertdialog"], .presence-card, .person-row, .fp-park, .fp-stage, .fp-directory') && !isUnsafeContainer(el));
      for (const sec of safeSections) {
        const secLines = (sec.innerText || '').split('\n').map(clean).filter(Boolean);
        if (secLines.length === 0 || secLines.length > 16) continue;
        const secNorm = normalizeFa(secLines.join(' '));
        if (!secNorm.includes('در حال مطالعه') && !secNorm.includes('در مکث')) continue;
        if (secNorm.includes('تاریخچه') || secNorm.includes('دوستان')) continue;
        extractFromLines(secLines);
        if (activeLesson || (timerText && timerText !== '00:00:00')) break;
      }
    }

    // 3B. On /timer, if still missing activeLesson while running/paused, check the selected <option> in the subject dropdown!
    if ((timerRunning || timerPaused) && !activeLesson && pageType === 'timer') {
      const sel = findSubjectSelect();
      const optLbl = sel && sel.selectedIndex >= 0 ? clean(sel.options[sel.selectedIndex]?.textContent || '') : '';
      if (isLikelyLesson(optLbl, peopleSet)) activeLesson = optLbl;
    }

    // 3C. Fallback DOM timer clock scan strictly inside scopedEl or safe /app|/timer clocks (never .person-row or .presence-card!)
    if ((timerRunning || timerPaused) && (!timerText || timerText === '00:00:00') && isTimerCapablePage) {
      const clockRoot = scopedEl || main;
      const clockEls = clockRoot.querySelectorAll('[role="timer"], time, [class*="timer"], [class*="clock"], [class*="elapsed"]');
      for (const el of clockEls) {
        if (!isVisible(el) || el.closest('.presence-card, .presence-backdrop, .person-row, .fp-stage, .fp-park, [class*="history"]')) continue;
        const rawEl = clean(el.textContent || '');
        if (!rawEl || rawEl.length > 24) continue;
        const ft = formatTimerReadout(rawEl);
        if (ft && ft !== '00:00:00') { timerText = ft; break; }
      }
      if (!timerText || timerText === '00:00:00') {
        const searchLines = scopedEl ? (scopedEl.innerText || '').split('\n').map(clean).filter(Boolean) : [];
        for (const ln of searchLines) {
          if (/^[0-9۰-۹٠-٩]{1,2}\s*:\s*[0-9۰-۹٠-٩]{2}(?:\s*:\s*[0-9۰-۹٠-٩]{2})?$/.test(ln)) {
            const ft = formatTimerReadout(ln);
            if (ft && ft !== '00:00:00') { timerText = ft; break; }
          }
        }
      }
    }

    // Final safety scrub: never return a junk label or visible friend name!
    if (activeLesson && !isLikelyLesson(activeLesson, peopleSet)) {
      activeLesson = '';
    }

    if (timerText && timerText !== lastTimerText) {
      lastTimerText = timerText;
      lastTimerChangedAt = Date.now();
    }
    if (!timerRunning && !timerPaused && timerText && timerText !== '00:00:00' && Date.now() - lastTimerChangedAt < 3200) {
      timerRunning = true;
    }

    return { pageType, timerText: timerText || '00:00:00', activeLesson, timerRunning, timerPaused };
  }

  async function waitForState(predicate, timeoutMs = 4200) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const st = parseActiveTimerState();
      if (predicate(st)) return st;
      await sleep(220);
    }
    return parseActiveTimerState();
  }

  // -------------------------------------------------------------------------
  // Real /app Home Stats Parser
  // -------------------------------------------------------------------------
  function parseAppStats() {
    if (detectPageType() === 'login') return null;
    const main = document.querySelector('main') || document.body;
    const lines = (main.innerText || '').split('\n').map(clean).filter(Boolean);
    let userName = '';
    let todayText = '';
    let todaySeconds = 0;
    let streakDays = 0;
    let recordText = '';
    let recordSeconds = 0;

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (!userName && (ln.startsWith('سلام،') || ln.startsWith('سلام,'))) {
        userName = clean(ln.replace(/^سلام[،,]\s*/, ''));
      }
      if (!todayText && normalizeFa(ln) === 'امروز' && i + 1 < lines.length) {
        const val = lines[i + 1];
        const sec = parsePersianDurationSeconds(val);
        if (sec > 0) { todayText = val; todaySeconds = sec; }
      }
      if (!streakDays && normalizeFa(ln) === 'پیاپی' && i > 0 && lines[i - 1].includes('روز')) {
        streakDays = parseFirstInt(lines[i - 1]);
      }
      if (!recordText && normalizeFa(ln) === 'رکورد' && i + 1 < lines.length) {
        const val = lines[i + 1];
        const sec = parsePersianDurationSeconds(val);
        if (sec > 0) { recordText = val; recordSeconds = sec; }
      }
      // Also capture history subjects on /app (e.g. "ریاضی۳۰/۰۹/۱۴۰۵ · ۱۶:۴۰")
    }

    // Recent lesson names from /app history cards
    const recentLessons = [];
    for (const ln of lines) {
      const m = ln.match(/^([^\d·]{2,22}?)(?:\d|[۰-۹]){2}\/(?:\d|[۰-۹]){2}\//);
      if (m && isLikelyLesson(m[1])) {
        const cleanName = clean(m[1]);
        if (!recentLessons.includes(cleanName)) recentLessons.push(cleanName);
      }
    }

    return { userName, todayText, todaySeconds, streakDays, recordText, recordSeconds, recentLessons };
  }

  // -------------------------------------------------------------------------
  // Real /leaderboard League Parser
  // -------------------------------------------------------------------------
  function parseLeaderboard() {
    if (detectPageType() === 'login') return null;
    const main = document.querySelector('main') || document.body;
    const lines = (main.innerText || '').split('\n').map(clean).filter(Boolean);

    let leagueName = '';
    let timeLeft = '';
    let totalMembers = 0;
    let myRank = 0;
    let myWeeklyText = '';
    let myWeeklySeconds = 0;
    let statusMessage = '';
    let rewardCoins = 0;
    const podium = [];

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (!leagueName && ln.startsWith('لیگ ') && !ln.includes('هفتگی')) {
        leagueName = ln;
      }
      if (!timeLeft && ln.includes('تا پایان هفته')) {
        timeLeft = ln.replace(/\s*تا پایان هفته\s*/, '').trim();
      }
      if (!totalMembers && ln.includes('نفر این هفته مطالعه')) {
        totalMembers = parseFirstInt(ln);
      }
      if (normalizeFa(ln) === 'جایگاه شما') {
        if (i + 1 < lines.length) myRank = parseFirstInt(lines[i + 1]);
        for (let j = i + 2; j < Math.min(lines.length, i + 8); j++) {
          const jl = lines[j];
          if (!myWeeklySeconds && jl.includes('مطالعه این هفته')) {
            myWeeklyText = jl.replace(/\s*مطالعه این هفته\s*/, '').trim();
            myWeeklySeconds = parsePersianDurationSeconds(jl);
          } else if (!statusMessage && (jl.includes('صدرنشینی') || jl.includes('فاصله') || jl.includes('صعود') || jl.includes('ادامه بده'))) {
            statusMessage = jl;
          } else if (!rewardCoins && jl.includes('سکه')) {
            rewardCoins = parseFirstInt(jl);
          }
        }
      }
      // Podium entries look like: ["۱", "Arshnous", "۲۹ ساعت و ۵۳ دقیقه", ("شما"), "150 سکه", "رتبهٔ ۱"]
      if (ln.startsWith('رتبهٔ') || ln.startsWith('رتبه ')) {
        const rank = parseFirstInt(ln);
        if (rank >= 1 && rank <= 3 && i >= 3) {
          let timeStr = '';
          let nameStr = '';
          for (let k = i - 1; k >= Math.max(0, i - 5); k--) {
            const kl = lines[k];
            if (!timeStr && (kl.includes('ساعت') || kl.includes('دقیقه')) && !kl.includes('سکه')) {
              timeStr = kl;
            } else if (timeStr && !nameStr && kl !== 'شما' && !/^\d+$/.test(toEn(kl)) && !kl.includes('سکه') && !kl.includes('محدوده')) {
              nameStr = kl;
              break;
            }
          }
          if (nameStr && timeStr && !podium.some((p) => p.rank === rank)) {
            podium.push({ rank, name: nameStr, timeText: timeStr, seconds: parsePersianDurationSeconds(timeStr) });
          }
        }
      }
    }

    podium.sort((a, b) => a.rank - b.rank);
    const first = podium.find((p) => p.rank === 1) || null;
    const second = podium.find((p) => p.rank === 2) || null;
    const gapToFirstSeconds = first && myRank > 1 && myWeeklySeconds > 0
      ? Math.max(0, first.seconds - myWeeklySeconds)
      : 0;
    const leadOverSecondSeconds = myRank === 1 && second && myWeeklySeconds > 0
      ? Math.max(0, myWeeklySeconds - second.seconds)
      : 0;

    return {
      leagueName,
      timeLeft,
      totalMembers,
      myRank,
      myWeeklyText,
      myWeeklySeconds,
      statusMessage,
      rewardCoins,
      firstPlace: first,
      secondPlace: second,
      gapToFirstSeconds,
      leadOverSecondSeconds,
      podium,
      updatedAt: Date.now(),
    };
  }

  // -------------------------------------------------------------------------
  // Real /friends Online Studying Friends + Cheer Buttons Parser
  // -------------------------------------------------------------------------
  function parseFriends() {
    if (detectPageType() === 'login') return [];
    const friends = [];
    const rows = document.querySelectorAll('.person-row.is-live, [class*="person-row"]');
    for (const row of rows) {
      if (!isVisible(row)) continue;
      const cheerBtns = Array.from(row.querySelectorAll('button[aria-label*="برای"]'));
      const firstLabel = cheerBtns[0]?.getAttribute('aria-label') || '';
      const nameMatch = firstLabel.match(/برای\s+(.+)$/);
      const fallbackName = clean(row.querySelector('strong bdi, strong')?.textContent || '');
      const name = (nameMatch ? clean(nameMatch[1]) : '') || fallbackName;
      if (!name || friends.some((f) => f.name === name)) continue;

      const rawTxt = row.innerText || '';
      const txt = clean(rawTxt);
      const normTxt = normalizeFa(txt);
      const isPaused = normTxt.includes('در مکث') || normTxt.includes('مکث شده') || normTxt.includes('متوقف');
      const isOffline = normTxt.includes('آفلاین') || normTxt.includes('در حال مطالعه نیست');
      const isLive = !isPaused && !isOffline && (row.classList.contains('is-live') || (normTxt.includes('در حال مطالعه') && !normTxt.includes('نیست')));
      const ltrClock = (isLive || isPaused) ? clean(row.querySelector('span[dir="ltr"]')?.textContent || '') : '';
      const timeMatch = (isLive || isPaused) ? toEn(ltrClock || txt).match(/(\d{1,2}:\d{2}(?::\d{2})?)/) : null;
      const stripEmojis = (s) => clean(String(s || '').replace(/[👏🔥💪⭐💚]/g, ''));
      const nameNorm = normalizeFa(name);
      let lesson = '';
      if (isLive || isPaused) {
        const tokens = rawTxt.split(/[·•\n]+/).map(stripEmojis).filter(Boolean);
        for (const tok of tokens) {
          const tn = normalizeFa(tok);
          if (!tn || tn === nameNorm || /^\d{1,2}:\d{2}(?::\d{2})?$/.test(toEn(tok))) continue;
          if (tn.includes('در حال مطالعه') || tn.includes('در مکث') || tn === 'مکث' || tn === 'متوقف' || tn === 'آنلاین' || tn === 'آفلاین' || tn.includes('امروز') || tn.includes('آفرین')) continue;
          if (isLikelyLesson(tok)) { lesson = tok; break; }
        }
      }
      const mutedEl = row.querySelector('.muted');
      const lineToday = rawTxt.split('\n').map(clean).find((ln) => ln.includes('امروز') && (ln.includes('ساعت') || ln.includes('دقیقه') || ln.includes('هنوز'))) || '';
      const todayText = !isLive ? (mutedEl ? clean(mutedEl.innerText || mutedEl.textContent || '') : lineToday) : '';
      const todayMinutes = todayText && (todayText.includes('ساعت') || todayText.includes('دقیقه'))
        ? Math.round(parsePersianDurationSeconds(todayText) / 60)
        : 0;

      const isSelfRow = Boolean(row.classList?.contains('is-self')) || /\(\s*(تو|شما)\s*\)/.test(row.innerText || '');
      friends.push({
        name,
        isSelf: isSelfRow,
        isLive,
        isPaused,
        status: isLive ? 'آنلاین' : (isPaused ? 'مکث' : 'آفلاین'),
        elapsed: timeMatch ? timeMatch[1] : '',
        lesson,
        todayText,
        todayMinutes,
        cheers: isSelfRow ? [] : cheerBtns.map((b) => ({
          emoji: clean(b.textContent),
          title: b.getAttribute('title') || '',
          ariaLabel: b.getAttribute('aria-label') || '',
        })),
      });
    }
    friends.sort((a, b) => (Number(b.isLive) - Number(a.isLive)) || (Number(b.isPaused) - Number(a.isPaused)) || ((b.todayMinutes || 0) - (a.todayMinutes || 0)));
    return friends.slice(0, 16);
  }

  async function cheerFriend(friendName, cheerTitle = 'آفرین') {
    // Wait up to 7.5s for Studyfa /friends buttons to finish rendering from API
    const waitEnd = Date.now() + 7500;
    let btns = [];
    while (Date.now() < waitEnd) {
      btns = Array.from(document.querySelectorAll('button[aria-label*="برای"]'));
      if (btns.length > 0) break;
      await sleep(250);
    }
    const targetName = normalizeFa(friendName);
    const targetTitle = normalizeFa(cheerTitle);
    const btn = btns.find((b) => {
      const al = normalizeFa(b.getAttribute('aria-label') || '');
      return al.includes(targetName) && (!targetTitle || al.includes(targetTitle));
    }) || btns.find((b) => normalizeFa(b.getAttribute('aria-label') || '').includes(targetName));

    if (!btn) {
      return { ok: false, status: 'friend_not_found', message: `دوست «${friendName}» پیدا نشد` };
    }
    const ownerRow = btn.closest('.person-row, .fp-label, li, article');
    if (ownerRow && (ownerRow.classList?.contains('is-self') || /\(\s*(تو|شما)\s*\)/.test(ownerRow.innerText || ''))) {
      return { ok: false, status: 'self_blocked', message: 'نمی‌تونی به خودت ری‌اکشن بدی!' };
    }
    if (btn.disabled) {
      return { ok: false, status: 'cooldown', message: `همین چند دقیقه پیش ${friendName} رو تشویق کردی` };
    }
    btn.scrollIntoView({ behavior: 'instant', block: 'center' });
    await sleep(80);
    btn.click();
    await sleep(950);
    const pageText = normalizeFa(document.body.innerText || '');
    if (pageText.includes('چند دقیقه پیش') || pageText.includes('کمی بعد دوباره')) {
      showToast(`همین چند دقیقه پیش ${friendName} رو تشویق کردی`, 'warn');
      return { ok: false, status: 'cooldown', message: `همین چند دقیقه پیش ${friendName} رو تشویق کردی؛ کمی بعد دوباره بزن` };
    }
    return { ok: true, status: 'clicked', message: `درخواست «${cheerTitle}» برای ${friendName} ارسال شد` };
  }

  // -------------------------------------------------------------------------
  // Real /timer Subject <select> (STRICTLY excludes Theme/Mode/Sound <select>!)
  // -------------------------------------------------------------------------
  function getSelectLabelOnly(sel) {
    let labelOnly = '';
    const wrapLabel = sel.closest('label');
    if (wrapLabel) {
      const clone = wrapLabel.cloneNode(true);
      clone.querySelectorAll('select, option').forEach((n) => n.remove());
      labelOnly += ' ' + (clone.textContent || '');
    }
    if (sel.id) {
      const forLbl = document.querySelector(`label[for="${CSS.escape(sel.id)}"]`);
      if (forLbl) labelOnly += ' ' + (forLbl.textContent || '');
    }
    labelOnly += ` ${sel.getAttribute('aria-label') || ''} ${sel.getAttribute('name') || ''} ${sel.id || ''}`;
    return normalizeFa(labelOnly);
  }

  function findSubjectSelect() {
    let fallback = null;
    for (const sel of document.querySelectorAll('select')) {
      if (!isVisible(sel)) continue;
      if (sel.closest('header, nav, footer, [role="alertdialog"], .presence-card')) continue;
      const optTexts = Array.from(sel.options).map((o) => normalizeFa(o.textContent));
      const lblText = getSelectLabelOnly(sel);
      // Skip theme/mode/pomodoro/sound/sort selects cleanly (never match subject option text like "زبان انگلیسی"!)
      if (
        optTexts.includes('روشن کلاسیک') || optTexts.includes('تمرکز تیره') || optTexts.includes('مطالعه شبانه') ||
        optTexts.includes('پومودورو') || optTexts.includes('کرنومتر') || optTexts.includes('شمارش معکوس') ||
        /(^|\s)(پوسته|حالت تایمر|حالت|theme|mode|sort|مرتب سازی|صدا|sound|language|زبان برنامه)(\s|$)/.test(lblText)
      ) {
        continue;
      }
      // Pass 1: authoritative subject/topic selector
      if (
        lblText.includes('موضوع مطالعه') || lblText.includes('موضوع') || lblText.includes('درس') ||
        /subject|topic|lesson/.test(lblText) ||
        optTexts.some((t) => t === 'انتخاب موضوع' || t === 'انتخاب درس' || t.includes('موضوع را انتخاب'))
      ) {
        return sel;
      }
      // Pass 2: fallback only if it looks like an input select with real subject options
      if (!fallback && sel.classList.contains('input') && optTexts.some((t) => isLikelyLesson(t))) {
        fallback = sel;
      }
    }
    return fallback;
  }

  function getRealSubjectOptions() {
    const sel = findSubjectSelect();
    if (!sel) return [];
    return Array.from(sel.options)
      .map((opt) => ({ value: opt.value, label: clean(opt.textContent) }))
      .filter((o) => o.value && isLikelyLesson(o.label));
  }

  function setNativeSelectValue(sel, value) {
    const prevValue = sel.value;
    const targetVal = String(value);
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
    if (setter) setter.call(sel, targetVal);
    else sel.value = targetVal;
    // Reset React 16/18/19 internal _valueTracker so controlled onChange ALWAYS fires!
    if (sel._valueTracker && typeof sel._valueTracker.setValue === 'function') {
      sel._valueTracker.setValue(prevValue === targetVal ? '' : prevValue);
    }
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    if (String(sel.value) !== targetVal) {
      const opt = Array.from(sel.options).find((o) => String(o.value) === targetVal);
      if (opt) {
        opt.selected = true;
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  function collectLessonButtons() {
    const items = [];
    const seen = new Set();
    // 1. Real Studyfa native <select> options FIRST (never reject a user's real Studyfa subject option!)
    const sel = findSubjectSelect();
    if (sel) {
      for (const opt of Array.from(sel.options)) {
        const lbl = clean(opt.textContent);
        const norm = normalizeFa(lbl);
        if (!opt.value || !lbl || !norm) continue;
        if (opt.disabled) continue;
        if (['انتخاب موضوع', 'انتخاب درس', 'بدون موضوع', 'بدون عنوان'].includes(norm)) continue;
        if (NON_LESSON_EXACT.has(norm) && !isLikelyLesson(lbl)) continue;
        if (seen.has(norm)) continue;
        seen.add(norm);
        items.push({ label: lbl, kind: 'select-option', select: sel, value: opt.value });
      }
      if (items.length > 0) return items;
    }
    // 2. Fallback: custom listbox/options
    const selectors = ['[role="option"]', '[role="radio"]', '[role="listbox"] button'];
    for (const el of document.querySelectorAll(selectors.join(','))) {
      if (!isVisible(el)) continue;
      if (el.closest('nav, header, footer, aside, [role="alertdialog"], .active-timer-wrap')) continue;
      const lbl = clean(el.innerText || el.textContent || '');
      if (!isLikelyLesson(lbl)) continue;
      const norm = normalizeFa(lbl);
      if (seen.has(norm)) continue;
      seen.add(norm);
      items.push({ label: lbl, kind: 'element', el });
    }
    return items;
  }

  function findSubjectDropdownTrigger() {
    const sel = findSubjectSelect();
    if (sel) return sel;
    for (const el of document.querySelectorAll('button, [role="combobox"], [role="button"]')) {
      if (!isVisible(el)) continue;
      const lbl = normalizeFa(el.innerText || el.textContent || '');
      if (lbl === 'انتخاب موضوع' || lbl === 'انتخاب درس' || lbl.includes('موضوع را انتخاب')) {
        return el;
      }
    }
    return null;
  }

  async function waitForSubjectsLoaded(timeoutMs = 8500, opts = {}) {
    const end = Date.now() + timeoutMs;
    const settleUntil = Date.now() + (opts.skipSettle ? 300 : 1400);
    while (Date.now() < end) {
      const st = parseActiveTimerState();
      if (!opts.ignoreActiveState && (st.timerRunning || st.timerPaused)) return { state: st, items: [] };
      const items = collectLessonButtons();
      if (items.length > 0 && Date.now() >= settleUntil) return { state: st, items };
      await sleep(220);
    }
    return { state: parseActiveTimerState(), items: collectLessonButtons() };
  }

  async function waitForEnabledStartButton(timeoutMs = 3000) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const b = findButton((l) => (l === 'ادامه مطالعه' || l === 'ادامه' || l === 'شروع مطالعه' || l === 'شروع تایمر' ? 100 : l === 'شروع' ? 92 : l.includes('شروع مطالعه') ? 85 : 0));
      if (b && !b.disabled) return b;
      await sleep(180);
    }
    return null;
  }

  async function selectSubject(lessonName, opts = {}) {
    let { items } = await waitForSubjectsLoaded(7500, opts);
    const pick = (list) => {
      let best = null; let max = 0;
      for (const it of list) {
        const s = simScore(lessonName, it.label);
        if (s > max) { max = s; best = it; }
      }
      return max >= 58 ? best : null;
    };

    let match = pick(items);
    if (!match) {
      const trigger = findSubjectDropdownTrigger();
      if (trigger && trigger.tagName !== 'SELECT') {
        trigger.click();
        await sleep(420);
        items = collectLessonButtons();
        match = pick(items);
      } else if (!items.length) {
        // Retry once after brief SPA re-mount delay
        await sleep(500);
        const retry = await waitForSubjectsLoaded(3500, { ignoreActiveState: true, skipSettle: true });
        items = retry.items;
        match = pick(items);
      }
    }
    if (match) {
      if (match.kind === 'select-option') {
        setNativeSelectValue(match.select, match.value);
        await sleep(420);
        if (String(match.select.value) !== String(match.value)) {
          setNativeSelectValue(match.select, match.value);
          await sleep(260);
        }
      } else {
        match.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(100);
        match.el.click();
        await sleep(420);
      }
      return { matched: match.label, lessons: items.map((i) => i.label).slice(0, 32) };
    }
    return { matched: '', lessons: items.map((i) => i.label).slice(0, 32) };
  }

  // -------------------------------------------------------------------------
  // Toast inside Studyfa
  // -------------------------------------------------------------------------
  let toastEl = null; let toastTimer = null;
  function showToast(msg, tone = 'ok') {
    requestAnimationFrame(() => {
      if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.setAttribute('dir', 'rtl');
        Object.assign(toastEl.style, {
          position: 'fixed', top: '16px', left: '50%',
          transform: 'translateX(-50%) translateY(-10px)', zIndex: '2147483647',
          padding: '10px 18px', borderRadius: '999px',
          fontFamily: 'Vazirmatn, system-ui, sans-serif', fontSize: '13px', fontWeight: '700',
          color: '#fafafa', background: 'rgba(15,16,19,0.94)',
          border: '1px solid rgba(52,211,153,0.45)', boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
          backdropFilter: 'blur(14px)', opacity: '0',
          transition: 'opacity 200ms ease, transform 200ms ease', pointerEvents: 'none',
        });
        document.documentElement.appendChild(toastEl);
      }
      toastEl.textContent = msg;
      toastEl.style.borderColor = tone === 'warn' ? 'rgba(251,191,36,0.6)' : tone === 'error' ? 'rgba(251,113,133,0.6)' : 'rgba(52,211,153,0.5)';
      toastEl.style.opacity = '1';
      toastEl.style.transform = 'translateX(-50%) translateY(0)';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (toastEl) { toastEl.style.opacity = '0'; toastEl.style.transform = 'translateX(-50%) translateY(-10px)'; }
      }, 2800);
    });
  }

  // -------------------------------------------------------------------------
  // Snapshot (read-only across ALL Studyfa pages!)
  // -------------------------------------------------------------------------
  function parseFocusPark() {
    if (detectPageType() === 'login') return { inPark: false, parkName: '', members: [], updatedAt: Date.now() };
    const main = document.querySelector('main') || document.body;
    // Strictly scope inside Studyfa's real logged-in user park card (`section.fp-main`) — NEVER scrape `.fp-directory`!
    const fpMain = main.querySelector('section.fp-main');
    if (!fpMain) return { inPark: false, parkName: '', members: [], updatedAt: Date.now() };
    const hasLeave = Array.from(fpMain.querySelectorAll('button')).some((b) => (b.innerText || '').includes('ترک پارک'));
    const hasPicker = Boolean(fpMain.querySelector('.fp-seat-picker'));
    const hasStage = Boolean(fpMain.querySelector('.fp-park .fp-stage'));
    if (!hasLeave && !hasPicker && !hasStage) {
      return { inPark: false, parkName: '', members: [], updatedAt: Date.now() };
    }

    const parkName = clean(fpMain.querySelector('#fp-mine-title, h2')?.innerText || '') || 'پارک تمرکز من';
    const inviteUrl = clean(fpMain.querySelector('.fp-invite input')?.value || '');
    const seatMetaEl = fpMain.querySelector('.section-line > span');
    const seatMeta = seatMetaEl ? clean(seatMetaEl.innerText || '') : '';

    // 1. Live / paused overlay labels inside `.fp-stage`
    const labelMap = new Map(); // normName -> { name, elapsed, isPaused, isLive, isSelf, lesson }
    let selfName = '';
    for (const lbl of fpMain.querySelectorAll('.fp-stage .fp-label')) {
      const mName = clean(lbl.querySelector('.fp-name')?.textContent || '');
      if (!mName) continue;
      const elapsed = clean(lbl.querySelector('.fp-time')?.textContent || '');
      const topic = clean(lbl.querySelector('.fp-topic')?.textContent || '');
      const isSelf = lbl.classList.contains('is-self');
      if (isSelf) selfName = mName;
      const tNorm = normalizeFa(topic);
      const isPaused = lbl.classList.contains('is-paused') || tNorm === 'مکث' || tNorm === 'در مکث';
      const isLive = !isPaused && Boolean(elapsed || topic);
      const lesson = (!isPaused && isLikelyLesson(topic) && tNorm !== 'در حال مطالعه') ? topic : '';
      labelMap.set(normalizeFa(mName), { name: mName, elapsed, isPaused, isLive, isSelf, lesson, todayMinutes: 0 });
    }

    // 2. Accessible member details (`ul.sr-only li`: e.g. "Arshnous (تو) — در مکث، ۱۱۵ دقیقه، ریاضی")
    for (const li of fpMain.querySelectorAll('ul.sr-only li')) {
      const raw = clean(li.textContent || '');
      if (!raw) continue;
      const [headPart, tailPart] = raw.split(/\s*[—–-]\s*/);
      const isSelf = /\(تو\)/.test(headPart || '');
      const mName = clean((headPart || '').replace(/\(تو\)/g, ''));
      if (!mName) continue;
      if (isSelf && !selfName) selfName = mName;
      const key = normalizeFa(mName);
      const cur = labelMap.get(key) || { name: mName, elapsed: '', isPaused: false, isLive: false, isSelf, lesson: '', todayMinutes: 0 };
      const tail = clean(tailPart || '');
      const tailNorm = normalizeFa(tail);
      if (tailNorm.includes('در مکث') || tailNorm.includes('مکث')) { cur.isPaused = true; cur.isLive = false; }
      else if (tailNorm.includes('در حال مطالعه')) { cur.isLive = true; cur.isPaused = false; }
      const minMatch = toEn(tail).match(/(\d+)\s*دقیقه/);
      if (minMatch) cur.todayMinutes = Math.max(cur.todayMinutes || 0, parseInt(minMatch[1], 10) || 0);
      const segs = tail.split(/[،,]/).map(clean).filter(Boolean);
      const lastSeg = segs.length >= 2 ? segs[segs.length - 1] : '';
      if (lastSeg && !/دقیقه|مکث|مطالعه/.test(lastSeg) && isLikelyLesson(lastSeg)) {
        cur.lesson = lastSeg;
      }
      labelMap.set(key, cur);
    }

    // 3. ALL seated park members from `.fp-seat-picker .fp-bench button` (indices 0..7 — includes offline friends like `lighta`!)
    const JUNK_SEATS = new Set(['خالی', 'انتخاب صندلی', 'ترک پارک', 'کپی لینک', '']);
    const members = [];
    const seen = new Set();
    const seatBtns = fpMain.querySelectorAll('.fp-seat-picker .fp-bench button');
    seatBtns.forEach((btn, idx) => {
      const bText = clean(btn.querySelector('bdi')?.textContent || btn.innerText || '');
      if (!bText || JUNK_SEATS.has(bText)) return;
      const isSelfBtn = bText === 'تو' || btn.getAttribute('aria-pressed') === 'true';
      const display = isSelfBtn ? (selfName || 'شما') : bText;
      const key = normalizeFa(display);
      if (!key || seen.has(key)) return;
      seen.add(key);
      const extra = labelMap.get(key) || null;
      const isPaused = Boolean(extra?.isPaused);
      const isLive = Boolean(extra?.isLive && !isPaused);
      members.push({
        name: display,
        isSelf: isSelfBtn || Boolean(extra?.isSelf),
        isLive,
        isPaused,
        status: isLive ? 'آنلاین' : (isPaused ? 'مکث' : 'آفلاین'),
        elapsed: extra?.elapsed || '',
        lesson: extra?.lesson || '',
        todayMinutes: Number(extra?.todayMinutes || 0),
        parkSeat: idx,
        cheers: [],
      });
    });

    // 4. Include any member present in `.fp-label` / `sr-only` even if seat picker button differed
    for (const [key, extra] of labelMap.entries()) {
      if (seen.has(key) || JUNK_SEATS.has(extra.name)) continue;
      seen.add(key);
      members.push({
        name: extra.name,
        isSelf: Boolean(extra.isSelf),
        isLive: Boolean(extra.isLive && !extra.isPaused),
        isPaused: Boolean(extra.isPaused),
        status: extra.isLive && !extra.isPaused ? 'آنلاین' : (extra.isPaused ? 'مکث' : 'آفلاین'),
        elapsed: extra.elapsed || '',
        lesson: extra.lesson || '',
        todayMinutes: Number(extra.todayMinutes || 0),
        parkSeat: -1,
        cheers: [],
      });
    }

    return {
      inPark: true,
      parkName,
      inviteUrl,
      seatMeta,
      members: members.slice(0, 12),
      updatedAt: Date.now(),
    };
  }

  function snapshot() {
    const t = parseActiveTimerState();
    const needsVerification = detectVerificationPrompt();
    // Only harvest lesson chip buttons on /timer so tabs like "دوستان ۴" are never mistaken for lessons!
    const lessons = t.pageType === 'timer'
      ? collectLessonButtons().map((i) => i.label).slice(0, 24)
      : [];

    const out = {
      url: location.href,
      pageType: t.pageType,
      timerRunning: t.timerRunning,
      timerPaused: t.timerPaused,
      timerText: t.timerText,
      activeLesson: t.activeLesson,
      needsVerification,
      lessons,
    };

    if (t.pageType === 'app') out.appStats = parseAppStats();
    if (t.pageType === 'leaderboard') out.league = parseLeaderboard();
    if (t.pageType === 'friends') out.friends = parseFriends();
    if (t.pageType === 'park') out.park = parseFocusPark();
    if (t.pageType === 'statistics') out.statsToday = parseStatisticsToday();
    if (t.pageType === 'groups') {
      if (/\/groups\/[0-9a-f-]{8,}/i.test(location.pathname)) out.group = parseGroupDetail();
      else out.myGroups = parseMyGroups();
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // Real /statistics "امروز" Per-Lesson Breakdown (all devices, server-verified!)
  // -------------------------------------------------------------------------
  function parseStatisticsToday() {
    if (detectPageType() === 'login') return { isToday: false, todaySeconds: 0, totalText: '', byLesson: {} };
    const bodyTxt = document.body.innerText || '';
    const isToday = /مجموع مطالعه\s*[·•\-–:|]?\s*امروز/.test(bodyTxt);
    let todaySeconds = 0;
    let totalText = '';
    const totalMatch = bodyTxt.match(/مجموع مطالعه\s*[·•\-–:|]?\s*امروز[\s\r\n]+([^\n]+)/);
    if (totalMatch) {
      totalText = clean(totalMatch[1]);
      todaySeconds = parsePersianDurationSeconds(totalText);
    }
    const byLesson = {};
    if (isToday) {
      const headings = Array.from(document.querySelectorAll('h1,h2,h3'));
      const shareH = headings.find((h) => (h.innerText || '').includes('سهم موضوع'));
      // STRICT: never fall back to scanning entire document (could double-count duplicate/hidden lists!)
      const sec = shareH ? (shareH.closest('section, article') || shareH.parentElement?.parentElement) : null;
      const ul = sec
        ? Array.from(sec.querySelectorAll('ul.distribution-list')).find((el) => isVisible(el)) || sec.querySelector('ul.distribution-list')
        : null;
      const lis = ul ? ul.querySelectorAll(':scope > li') : [];
      const seenNorm = new Map();
      for (const li of lis) {
        if (!isVisible(li)) continue;
        const nameEl = li.querySelector('.distribution-name');
        const name = clean(nameEl?.innerText || nameEl?.textContent || '');
        if (!name || !isLikelyLesson(name)) continue;
        const strongEl = li.querySelector('strong');
        let durText = '';
        if (strongEl) {
          const clone = strongEl.cloneNode(true);
          clone.querySelectorAll('small').forEach((s) => s.remove());
          durText = clean(clone.innerText || clone.textContent || '');
        }
        const secs = parsePersianDurationSeconds(durText);
        if (secs > 0) {
          const nk = normalizeFa(name).replace(/\s+/g, '');
          const prev = seenNorm.get(nk);
          // Deduplicate responsive/clone rows cleanly instead of doubling via +=!
          if (!prev || secs > prev.secs) seenNorm.set(nk, { name, secs });
        }
      }
      for (const { name, secs } of seenNorm.values()) byLesson[name] = secs;
    }
    const lessonSum = Object.values(byLesson).reduce((a, b) => a + b, 0);
    // Trust Studyfa's authoritative "مجموع مطالعه · امروز" totalText! Never let a glitched list inflate it!
    if (todaySeconds <= 0 && lessonSum > 0) {
      todaySeconds = lessonSum;
    } else if (todaySeconds > 0 && lessonSum > todaySeconds + 90) {
      const ratio = todaySeconds / lessonSum;
      for (const k of Object.keys(byLesson)) {
        byLesson[k] = Math.floor(byLesson[k] * ratio);
      }
    }
    return { isToday, todaySeconds, totalText, byLesson };
  }

  async function ensureStatisticsTodayTab() {
    const btn = Array.from(document.querySelectorAll('button, [role="tab"]')).find((el) =>
      isVisible(el) && clean(el.innerText || '') === 'امروز'
    );
    if (btn) {
      btn.click();
      const until = Date.now() + 4500;
      while (Date.now() < until) {
        await sleep(250);
        if (/مجموع مطالعه\s*[·•]\s*امروز/.test(document.body.innerText || '')) {
          await sleep(300);
          return true;
        }
      }
    }
    return /مجموع مطالعه\s*[·•]\s*امروز/.test(document.body.innerText || '');
  }

  // -------------------------------------------------------------------------
  // Real /groups Discovery & Study Room Parser (STRICTLY user's own groups!)
  // -------------------------------------------------------------------------
  function parseMyGroups() {
    if (detectPageType() === 'login') return [];
    const main = document.querySelector('main') || document.body;
    // Strictly locate ONLY the "گروه‌های من" section (NEVER "گروه‌های دیگر" or "گروه‌های برتر"!)
    const headings = Array.from(main.querySelectorAll('h2, h3'));
    const myHeading = headings.find((h) => {
      const t = normalizeFa(h.innerText || '');
      return (t.includes('گروه های من') || t.includes('گروه‌های من') || t === 'من') && !t.includes('دیگر') && !t.includes('برتر');
    });
    if (!myHeading) return [];
    const mySec = myHeading.closest('section') || myHeading.parentElement;
    if (!mySec) return [];

    const out = [];
    for (const a of mySec.querySelectorAll('a.group-card[href*="/groups/"], a[href*="/groups/"]')) {
      const href = a.getAttribute('href') || '';
      if (!/\/groups\/[0-9a-f-]{8,}/i.test(href)) continue;
      // Double-check nearest section heading is STILL "گروه‌های من"
      const sec = a.closest('section');
      const secH2 = normalizeFa(sec?.querySelector('h2, h3')?.innerText || '');
      if (secH2 && (secH2.includes('دیگر') || secH2.includes('برتر') || secH2.includes('پیشنهاد'))) continue;
      const titleEl = a.querySelector('h3, h4, strong, [class*="name"], [class*="title"]');
      const lines = (a.innerText || '').split('\n').map(clean).filter(Boolean);
      const name = clean(titleEl?.innerText || '') || lines[0] || '';
      if (!name || out.some((g) => g.href === href)) continue;
      out.push({
        href,
        url: href.startsWith('http') ? href : `https://studyfa.ir${href}`,
        name,
        meta: lines.slice(1).join(' · ').slice(0, 100),
        isMine: true,
      });
    }
    return out.slice(0, 8);
  }

  async function ensureGroupRoomTab() {
    const tabBtn = Array.from(document.querySelectorAll('main button, main [role="tab"]')).find((b) =>
      isVisible(b) && (b.innerText || '').includes('اتاق مطالعه')
    );
    if (tabBtn) {
      tabBtn.click();
      await sleep(1600);
      return true;
    }
    return false;
  }

  function parseGroupDetail() {
    if (detectPageType() === 'login') return null;
    const main = document.querySelector('main') || document.body;
    const name = clean(main.querySelector('h1')?.innerText || '');
    if (!name || name === 'خوش برگشتی' || name.includes('ورود به حساب')) return null;
    const lines = (main.innerText || '').split('\n').map(clean).filter(Boolean);

    let levelText = '', membersText = '', memberCount = 0, liveCountText = '', weekText = '', monthText = '', inviteCode = '';
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (!levelText && /^لول\s+[\d۰-۹]+/.test(ln)) levelText = ln;
      if (!membersText && ln === 'اعضا' && i + 1 < lines.length) {
        membersText = lines[i + 1];
        memberCount = parseFirstInt(membersText);
      }
      if (!liveCountText && ln.includes('الان در حال مطالعه') && i + 1 < lines.length) liveCountText = lines[i + 1];
      if (!weekText && ln === 'این هفته' && i + 1 < lines.length) weekText = lines[i + 1];
      if (!monthText && ln === 'این ماه' && i + 1 < lines.length) monthText = lines[i + 1];
      if (!inviteCode && ln === 'کد دعوت' && i + 1 < lines.length && /^[A-Z0-9]{5,12}$/i.test(lines[i + 1])) inviteCode = lines[i + 1];
    }

    // Live members inside study room (<span class="room-clock">39:18</span>)
    const liveMembers = [];
    const pausedRoomMembers = [];
    for (const clk of main.querySelectorAll('span.room-clock, [class*="room-clock"]')) {
      const elapsed = clean(clk.textContent || '');
      let card = clk.parentElement;
      for (let step = 0; step < 3 && card && card !== main; step++) {
        const toks = (card.innerText || '').split('\n').map(clean).filter((s) => s && !['👏', '🔥', '💪', '⭐', '💚'].includes(s));
        if (toks.length >= 2) break;
        card = card.parentElement;
      }
      if (card?.parentElement?.querySelector('button[aria-label*="برای"]') && !card.querySelector('button[aria-label*="برای"]')) {
        const upToks = (card.parentElement.innerText || '').split('\n').map(clean).filter((s) => s && !['👏', '🔥', '💪', '⭐', '💚'].includes(s));
        if (upToks.length <= 6) card = card.parentElement;
      }
      const cardRaw = clean(card?.innerText || '');
      const cardNorm = normalizeFa(cardRaw);
      const isPausedCard = cardNorm.includes('در مکث') || cardNorm.includes('مکث شده') || cardNorm.includes('متوقف');
      const cardLines = (card?.innerText || '').split(/[\n·•]+/).map((s) => clean(s.replace(/[👏🔥💪⭐💚]/g, ''))).filter(Boolean);
      const memberName = cardLines.find((s) => s !== elapsed && !/^\d{1,2}:\d{2}/.test(toEn(s)) && !/^(در حال مطالعه|در مکث|مکث|متوقف|آنلاین|آفلاین|شما)$/.test(normalizeFa(s))) || '';
      const mNorm = normalizeFa(memberName);
      const lesson = cardLines.find((s) => {
        const sn = normalizeFa(s);
        if (!sn || sn === mNorm || s === elapsed || /^\d{1,2}:\d{2}/.test(toEn(s))) return false;
        if (sn.includes('در حال مطالعه') || sn.includes('در مکث') || sn === 'مکث' || sn === 'متوقف' || sn === 'آنلاین' || sn === 'آفلاین' || sn === 'شما') return false;
        return isLikelyLesson(s);
      }) || '';
      const cheerBtns = Array.from(card?.querySelectorAll('button[aria-label*="برای"]') || []).map((b) => ({
        emoji: clean(b.textContent),
        title: b.getAttribute('title') || '',
        ariaLabel: b.getAttribute('aria-label') || '',
      }));
      const isSelfCard = Boolean(card?.classList?.contains('is-self')) || cardLines.some((s) => /^(شما|تو)$/.test(normalizeFa(s))) || /\(\s*(تو|شما)\s*\)/.test(cardRaw);
      if (memberName) {
        if (isPausedCard) {
          if (!pausedRoomMembers.some((m) => m.name === memberName)) {
            pausedRoomMembers.push({ name: memberName, isSelf: isSelfCard, todayText: lesson ? `در مکث • ${lesson}` : 'در مکث', isLive: false, isPaused: true, status: 'مکث', elapsed, lesson, todayMinutes: 0 });
          }
        } else if (!liveMembers.some((m) => m.name === memberName)) {
          liveMembers.push({ name: memberName, isSelf: isSelfCard, elapsed, lesson, isLive: true, isPaused: false, status: 'آنلاین', cheers: isSelfCard ? [] : cheerBtns });
        }
      }
    }

    // Offline members ("بیرون از اتاق")
    const offlineMembers = [...pausedRoomMembers];
    const offIdx = lines.findIndex((ln) => ln.includes('بیرون از اتاق'));
    if (offIdx >= 0) {
      for (let i = offIdx + 1; i + 1 < lines.length; i += 2) {
        const mName = lines[i];
        const mTime = lines[i + 1];
        if (!mName || mName.includes('گروه‌های دیگر') || mName.includes('ترک گروه') || mName.includes('همهٔ گروه‌ها')) break;
        if (mTime && (mTime.includes('امروز') || mTime.includes('ساعت') || mTime.includes('دقیقه') || mTime.includes('هنوز'))) {
          if (!offlineMembers.some((m) => m.name === mName) && !liveMembers.some((m) => m.name === mName)) {
            const tm = (mTime.includes('ساعت') || mTime.includes('دقیقه')) ? Math.round(parsePersianDurationSeconds(mTime) / 60) : 0;
            offlineMembers.push({ name: mName, todayText: mTime, todayMinutes: tm, isLive: false, isPaused: false, status: 'آفلاین' });
          }
        } else {
          i--;
        }
      }
    }

    // Compute approximate avg hours per member this week (Persian digits!)
    let avgWeekText = '';
    const wkHoursMatch = toEn(weekText).replace('٫', '.').match(/([\d.]+)/);
    if (wkHoursMatch && memberCount > 0) {
      const avg = (parseFloat(wkHoursMatch[1]) / memberCount).toFixed(1).replace('.', '٫').replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
      avgWeekText = `${avg} ساعت`;
    }

    const totalCount = Math.max(memberCount, liveMembers.length + offlineMembers.length);
    const liveRatio = totalCount > 0 ? liveMembers.length / totalCount : 0;

    return {
      url: location.href,
      name,
      levelText,
      membersText,
      memberCount: totalCount,
      liveCount: liveMembers.length,
      liveRatio,
      liveCountText: `${liveMembers.length} نفر`,
      weekText,
      monthText,
      avgWeekText,
      inviteCode,
      liveMembers,
      offlineMembers,
      updatedAt: Date.now(),
    };
  }

  async function maybeConfirmSimpleFinishDialog() {
    if (detectVerificationPrompt()) return false;
    for (const dlg of document.querySelectorAll('[role="dialog"], [aria-modal="true"], .modal, .dialog')) {
      if (!isVisible(dlg)) continue;
      const txt = normalizeFa(dlg.innerText || '');
      if (txt.includes('تخفیف') || txt.includes('اشتراک') || txt.includes('یلدا')) continue;
      if ((txt.includes('پایان') || txt.includes('ثبت') || txt.includes('اتمام')) && !txt.includes('حضور') && !txt.includes('ریاضی')) {
        for (const b of dlg.querySelectorAll('button, [role="button"]')) {
          const bl = normalizeFa(getBtnLabel(b));
          if (['بله', 'تایید', 'تأیید', 'پایان', 'پایان مطالعه', 'ثبت', 'اتمام'].includes(bl)) {
            b.click();
            await sleep(280);
            return true;
          }
        }
      }
    }
    return false;
  }

  async function runAction(cmd) {
    const id = cmd?.id || `cmd-${Date.now()}`;
    const action = cmd?.action || '';

    if (action === 'snapshot' || action === 'sync_lessons') {
      return { id, ok: true, status: 'synced', ...snapshot(), message: 'همگام‌سازی انجام شد' };
    }
    if (action === 'cheer_friend') {
      return { id, ...(await cheerFriend(cmd.friendName, cmd.cheerTitle || 'آفرین')) };
    }
    if (action === 'ensure_stats_today') {
      const ok = await ensureStatisticsTodayTab();
      return { id, ok, status: ok ? 'stats_today_ready' : 'stats_today_not_found', ...snapshot() };
    }
    if (action === 'read_group_room') {
      if (detectPageType() === 'login') return { id, ok: false, status: 'needs_login', pageType: 'login', group: null };
      await ensureGroupRoomTab();
      const grp = parseGroupDetail();
      return { id, ok: Boolean(grp?.name), status: grp?.name ? 'group_synced' : 'group_not_found', pageType: detectPageType(), group: grp };
    }
    if (action === 'read_focus_park') {
      if (detectPageType() === 'login') return { id, ok: false, status: 'needs_login', pageType: 'login', park: null };
      return { id, ok: true, status: 'park_synced', pageType: detectPageType(), park: parseFocusPark() };
    }
    if (action === 'list_my_groups') {
      if (detectPageType() === 'login') return { id, ok: false, status: 'needs_login', pageType: 'login', myGroups: [] };
      return { id, ok: true, status: 'groups_listed', pageType: detectPageType(), myGroups: parseMyGroups() };
    }
    if (action === 'focus_timer') {
      return { id, ok: true, status: 'focused', ...snapshot(), message: 'پنجره استادیفا نمایش داده شد' };
    }
    if (action === 'inspect') {
      const buttons = [...new Set(Array.from(document.querySelectorAll('button, [role="button"]')).filter(isVisible).map(getBtnLabel).filter(Boolean))].slice(0, 40);
      return { id, ok: true, status: 'inspected', url: location.href, state: snapshot(), visibleButtons: buttons };
    }

    if (detectPageType() === 'login') {
      showToast('اول وارد حساب استادیفا شو', 'warn');
      return { id, ok: false, status: 'needs_login', message: 'اول وارد حساب استادیفا شو' };
    }
    if (detectVerificationPrompt()) {
      showToast('سؤال تأیید حضور روی استادیفا!', 'warn');
      return { id, ok: false, status: 'needs_user_verification', needsVerification: true, message: 'اول سؤال تأیید حضور رو خودت جواب بده' };
    }

    if (action === 'pause_timer') {
      const b = findButton((l) => (l === 'مکث' || l === 'مکث تایمر' || l === 'توقف موقت' || l === 'pause' ? 100 : 0));
      if (!b) return { id, ok: false, status: 'not_running', ...snapshot(), message: 'تایمر فعالی برای مکث نیست' };
      b.click();
      await waitForState((s) => s.timerPaused && !s.timerRunning, 4000);
      showToast('تایمر متوقف (مکث) شد', 'warn');
      return { id, ok: true, status: 'paused', ...snapshot(), message: 'تایمر متوقف شد' };
    }

    if (action === 'resume_timer') {
      const b = findButton((l) => (l === 'ادامه' || l === 'ادامه مطالعه' || l === 'شروع مجدد' || l === 'resume' ? 100 : l === 'شروع مطالعه' ? 85 : 0));
      if (!b) return { id, ok: false, status: 'not_paused', ...snapshot(), message: 'دکمه ادامه پیدا نشد' };
      b.click();
      await waitForState((s) => s.timerRunning && !s.timerPaused, 4000);
      showToast('ادامه مطالعه', 'ok');
      return { id, ok: true, status: 'resumed', ...snapshot(), message: 'مطالعه ادامه پیدا کرد' };
    }

    if (action === 'finish_session') {
      const before = parseActiveTimerState();
      const b = findButton((l) => {
        if (l === 'پایان مطالعه' || l === 'پایان جلسه' || l === 'اتمام مطالعه') return 100;
        if (l === 'پایان' || l === 'اتمام' || l === 'ثبت جلسه' || l === 'ثبت مطالعه') return 95;
        if (l.includes('پایان مطالعه') || l.includes('پایان جلسه')) return 85;
        return 0;
      });
      if (!b) return { id, ok: false, status: 'finish_not_found', ...snapshot(), message: 'دکمه پایان مطالعه پیدا نشد' };
      b.click();
      await sleep(380);
      await maybeConfirmSimpleFinishDialog();
      await sleep(350);
      showToast('جلسه مطالعه پایان یافت و ثبت شد', 'ok');
      return { id, ok: true, status: 'finished', finishedLesson: before.activeLesson, ...snapshot(), message: 'جلسه مطالعه تموم و ثبت شد' };
    }

    if (action === 'start_timer') {
      // Wait for real /timer page API subjects/buttons to settle past transient mount!
      const loaded = await waitForSubjectsLoaded(8500);
      if (loaded.state.timerRunning) {
        return { id, ok: true, status: 'already_running', ...snapshot(), message: `تایمر «${loaded.state.activeLesson || 'مطالعه'}» همین الان در حال اجراست` };
      }
      if (loaded.state.timerPaused) {
        const sameLesson = !cmd.lesson || !loaded.state.activeLesson || simScore(cmd.lesson, loaded.state.activeLesson) >= 65;
        if (sameLesson) {
          const rb = await waitForEnabledStartButton(3000);
          if (rb) {
            rb.click();
            await waitForState((s) => s.timerRunning, 5000);
            const after = snapshot();
            if (!after.timerRunning) {
              return { id, ok: false, status: 'start_failed', ...after, message: 'دکمه ادامه زده شد ولی تایمر هنوز شروع نشده' };
            }
            return { id, ok: true, status: 'resumed', ...after, message: `ادامه مطالعه «${after.activeLesson || cmd.lesson || ''}» شروع شد`.trim() };
          }
        } else {
          return {
            id,
            ok: false,
            status: 'paused_other_lesson',
            ...snapshot(),
            message: `الان «${loaded.state.activeLesson}» در مکثه — برای شروع «${cmd.lesson}» اول جلسه قبلی رو پایان بده`,
          };
        }
      }
      let matched = '';
      if (cmd.lesson) {
        const sel = await selectSubject(cmd.lesson);
        matched = sel.matched;
        if (!matched) {
          return {
            id,
            ok: false,
            status: 'subject_not_found',
            lessons: sel.lessons,
            ...snapshot(),
            message: `درس «${cmd.lesson}» توی لیست موضوعات استادیفا پیدا نشد`,
          };
        }
      } else if (loaded.items.length > 0 && !loaded.state.timerPaused) {
        return { id, ok: false, status: 'missing_lesson', lessons: loaded.items.map((i) => i.label), ...snapshot(), message: 'کدوم درس رو شروع کنم؟' };
      }
      const b = await waitForEnabledStartButton(4000);
      if (!b) {
        return { id, ok: false, status: 'start_button_not_found', matchedLesson: matched, ...snapshot(), message: matched ? `درس «${matched}» انتخاب شد، ولی دکمه شروع هنوز فعال نشده` : 'دکمه شروع مطالعه توی استادیفا پیدا نشد' };
      }
      b.click();
      await waitForState((s) => s.timerRunning, 5500);
      const after = snapshot();
      if (!after.timerRunning) {
        return { id, ok: false, status: 'start_failed', matchedLesson: matched, ...after, message: `روی شروع «${matched || cmd.lesson}» کلیک شد ولی تایمر استادیفا روشن نشد` };
      }
      const lbl = matched || cmd.lesson || after.activeLesson || '';
      const msg = lbl ? `تایمر «${lbl}» شروع شد` : 'تایمر شروع شد';
      showToast(msg, 'ok');
      return { id, ok: true, status: 'started', matchedLesson: matched, ...after, message: msg };
    }

    if (action === 'switch_lesson') {
      const targetLesson = clean(cmd.lesson);
      if (!targetLesson) return { id, ok: false, status: 'missing_lesson', message: 'اسم درس جدید رو انتخاب کن' };
      const before = parseActiveTimerState();
      // Switching to the SAME active lesson: never kill the session!
      if (before.timerRunning && before.activeLesson && simScore(targetLesson, before.activeLesson) >= 84) {
        return { id, ok: true, status: 'already_running', matchedLesson: before.activeLesson, ...snapshot(), message: `همین الان در حال مطالعه «${before.activeLesson}» هستی` };
      }
      if (before.timerPaused && before.activeLesson && simScore(targetLesson, before.activeLesson) >= 84) {
        const rb = await waitForEnabledStartButton(3000);
        if (rb) {
          rb.click();
          await waitForState((s) => s.timerRunning, 4500);
          return { id, ok: true, status: 'resumed', matchedLesson: before.activeLesson, ...snapshot(), message: `ادامه مطالعه «${before.activeLesson}» شروع شد` };
        }
      }
      if (before.timerRunning || before.timerPaused) {
        if (!cmd.finishPrevious) {
          return {
            id,
            ok: false,
            status: 'needs_finish_previous',
            ...snapshot(),
            message: 'توی استادیفا برای تعویض درس باید اول جلسه فعلی پایان داده بشه — تیک «اول جلسه قبلی پایان و ثبت بشه» رو بزن',
          };
        }
        const stopBtn = findButton((l) => (l === 'پایان مطالعه' || l === 'پایان جلسه' || l === 'پایان' || l === 'اتمام مطالعه' ? 100 : 0));
        if (!stopBtn) {
          return { id, ok: false, status: 'finish_not_found', ...snapshot(), message: 'دکمه پایان جلسه قبلی پیدا نشد' };
        }
        stopBtn.click();
        await sleep(500);
        await maybeConfirmSimpleFinishDialog();
        await waitForState((s) => !s.timerRunning && !s.timerPaused, 5500);
        await sleep(300);
      }
      const sel = await selectSubject(targetLesson, { ignoreActiveState: true, skipSettle: true });
      if (!sel.matched) {
        return { id, ok: false, status: 'subject_not_found', lessons: sel.lessons, ...snapshot(), message: `درس «${targetLesson}» توی استادیفا پیدا نشد` };
      }
      const startBtn = await waitForEnabledStartButton(4000);
      if (!startBtn) {
        return { id, ok: false, status: 'start_button_not_found', matchedLesson: sel.matched, ...snapshot(), message: `درس «${sel.matched}» انتخاب شد ولی دکمه شروع فعال نشد` };
      }
      startBtn.click();
      await waitForState((s) => s.timerRunning, 5500);
      const after = snapshot();
      if (!after.timerRunning) {
        return { id, ok: false, status: 'start_failed', matchedLesson: sel.matched, ...snapshot(), message: `درس به «${sel.matched}» عوض شد ولی تایمر روشن نشد` };
      }
      const msg = `درس به «${sel.matched}» عوض شد و شروع شد`;
      showToast(msg, 'ok');
      return { id, ok: true, status: 'switched_and_started', matchedLesson: sel.matched, finishedLesson: before.activeLesson, ...after, message: msg };
    }

    return { id, ok: false, status: 'unknown_action', message: 'دستور ناشناخته' };
  }

  window.__studyfaIslandDriver = { version: '8.5.2', snapshot, runAction, showToast };
})();
