/**
 * Studyfa Island — Offline Iranian (Jalali / Shamsi) Calendar Engine
 * Pure zero-dependency Gregorian <-> Jalali converter (exact 33-year/Borkowski leap rules),
 * Asia/Tehran date helpers, official Iranian solar holidays, cultural/student occasions,
 * and official Iranian lunar holidays for 1405–1406.
 */
(() => {
  const MONTH_NAMES = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
  ];
  const WEEKDAYS_FULL = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
  const WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
  const GREG_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const EVENT_TYPES = {
    exam:     { id: 'exam',     label: 'امتحان',  icon: '🎯', color: '#fb7185' },
    mock:     { id: 'mock',     label: 'آزمون',   icon: '🏆', color: '#c084fc' },
    study:    { id: 'study',    label: 'مطالعه',  icon: '📘', color: '#38bdf8' },
    deadline: { id: 'deadline', label: 'تکلیف',   icon: '📝', color: '#fb923c' },
    note:     { id: 'note',     label: 'یادداشت', icon: '🌿', color: '#34d399' },
  };

  // Fixed Iranian Solar Official Holidays (month-day)
  const SOLAR_HOLIDAYS = {
    '1-1':  'عید نوروز',
    '1-2':  'عید نوروز',
    '1-3':  'عید نوروز',
    '1-4':  'عید نوروز',
    '1-12': 'روز جمهوری اسلامی ایران',
    '1-13': 'روز طبیعت (سیزده‌به‌در)',
    '3-14': 'رحلت امام خمینی (ره)',
    '3-15': 'قیام ۱۵ خرداد',
    '11-22': 'پیروزی انقلاب اسلامی',
    '12-29': 'روز ملی شدن صنعت نفت',
  };

  // Iconic non-holiday cultural & student occasions
  const CULTURAL_OCCASIONS = {
    '1-7':   'روز هنرهای نمایشی',
    '1-18':  'روز سلامت',
    '1-25':  'بزرگداشت عطار نیشابوری',
    '2-1':   'بزرگداشت سعدی',
    '2-10':  'روز ملی خلیج فارس',
    '2-12':  'روز معلم',
    '2-25':  'بزرگداشت فردوسی و زبان فارسی',
    '2-28':  'بزرگداشت حکیم عمر خیام',
    '4-10':  'روز صنعت و معدن',
    '4-14':  'روز قلم',
    '5-14':  'روز حقوق بشر اسلامی',
    '6-1':   'بزرگداشت ابوعلی سینا (روز پزشک)',
    '6-5':   'بزرگداشت محمدبن زکریای رازی',
    '7-1':   'آغاز سال تحصیلی و مهر',
    '7-20':  'بزرگداشت حافظ شیرازی',
    '8-7':   'روز بزرگداشت کوروش کبیر',
    '8-13':  'روز دانش‌آموز',
    '8-24':  'روز کتاب و کتاب‌خوانی',
    '9-16':  'روز دانشجو',
    '9-30':  'شب یلدا',
    '10-1':  'آغاز زمستان',
    '11-10': 'جشن سده',
    '12-5':  'بزرگداشت خواجه نصیرالدین طوسی',
    '12-25': 'روز پایان سال تحصیلی / بزرگداشت پروین اعتصامی',
  };

  // Verified Iranian official lunar holidays for 1405 & 1406 (year-month-day)
  const LUNAR_HOLIDAYS = {
    // 1405 (2026-03-21 to 2027-03-20)
    '1405-1-1':  'عید نوروز و عید سعید فطر',
    '1405-1-2':  'عید نوروز و تعطیلات عید فطر',
    '1405-1-25': 'شهادت امام جعفر صادق (ع)',
    '1405-3-6':  'عید سعید قربان',
    '1405-3-14': 'رحلت امام خمینی (ره) و عید غدیر خم',
    '1405-4-3':  'تاسوعای حسینی',
    '1405-4-4':  'عاشورای حسینی',
    '1405-5-13': 'اربعین حسینی',
    '1405-5-21': 'رحلت پیامبر اکرم (ص) و شهادت امام حسن (ع)',
    '1405-5-22': 'شهادت امام رضا (ع)',
    '1405-5-30': 'شهادت امام حسن عسکری (ع)',
    '1405-6-8':  'ولادت پیامبر اکرم (ص) و امام صادق (ع)',
    '1405-8-22': 'شهادت حضرت فاطمه زهرا (س)',
    '1405-10-2': 'ولادت امام علی (ع) و روز پدر',
    '1405-10-16': 'مبعث حضرت رسول اکرم (ص)',
    '1405-11-4': 'نیمه شعبان — ولادت امام زمان (عج)',
    '1405-12-9': 'شهادت حضرت علی (ع)',
    '1405-12-19': 'عید سعید فطر',
    '1405-12-20': 'تعطیلی عید سعید فطر',
    // 1406 (2027-03-21 to 2028-03-19) — shifts -10/-11 days per lunar year
    '1406-1-14': 'شهادت امام جعفر صادق (ع)',
    '1406-2-27': 'عید سعید قربان',
    '1406-3-4':  'عید سعید غدیر خم',
    '1406-3-24': 'تاسوعای حسینی',
    '1406-3-25': 'عاشورای حسینی',
    '1406-5-2':  'اربعین حسینی',
    '1406-5-11': 'رحلت پیامبر اکرم (ص) و شهادت امام حسن (ع)',
    '1406-5-12': 'شهادت امام رضا (ع)',
    '1406-5-20': 'شهادت امام حسن عسکری (ع)',
    '1406-5-29': 'ولادت پیامبر اکرم (ص) و امام صادق (ع)',
    '1406-8-11': 'شهادت حضرت فاطمه زهرا (س)',
    '1406-9-21': 'ولادت امام علی (ع) و روز پدر',
    '1406-10-5': 'مبعث حضرت رسول اکرم (ص)',
    '1406-10-23': 'نیمه شعبان — ولادت امام زمان (عج)',
    '1406-11-28': 'شهادت حضرت علی (ع)',
    '1406-12-8': 'عید سعید فطر',
    '1406-12-9': 'تعطیلی عید سعید فطر',
  };

  // Standard Iranian Jalali conversion (jalaali-js algorithm, exact for 1..3177)
  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }

  const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];

  function jalCal(jy) {
    const bl = BREAKS.length;
    const gy = jy + 621;
    let leapJ = -14;
    let jp = BREAKS[0];
    let jm = 0, jump = 0;
    for (let i = 1; i < bl; i++) {
      jm = BREAKS[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    let n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    const march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    let leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap, gy, march };
  }

  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
      + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }

  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308;
    const gd = div(mod(i, 153), 5) + 1;
    const gm = mod(div(i, 153), 12) + 1;
    const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy, gm, gd };
  }

  function j2d(jy, jm, jd) {
    const r = jalCal(jy);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }

  function d2j(jdn) {
    const gy = d2g(jdn).gy;
    let jy = gy - 621;
    const r = jalCal(jy);
    const jdn1f = g2d(gy, 3, r.march);
    let k = jdn - jdn1f;
    let jm, jd;
    if (k >= 0) {
      if (k <= 185) {
        jm = 1 + div(k, 31);
        jd = mod(k, 31) + 1;
        return { jy, jm, jd };
      }
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (r.leap === 1) k += 1;
    }
    jm = 7 + div(k, 30);
    jd = mod(k, 30) + 1;
    return { jy, jm, jd };
  }

  function gregorianToJalali(gy, gm, gd) {
    return d2j(g2d(gy, gm, gd));
  }

  function jalaliToGregorian(jy, jm, jd) {
    return d2g(j2d(jy, jm, jd));
  }

  function isJalaliLeap(jy) {
    return jalCal(jy).leap === 0;
  }

  function jalaliMonthLength(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    return isJalaliLeap(jy) ? 30 : 29;
  }

  const pad2 = (n) => String(n).padStart(2, '0');
  const toFa = (x) => String(x ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

  function toIsoKey(gy, gm, gd) {
    return `${gy}-${pad2(gm)}-${pad2(gd)}`;
  }

  function parseIsoKey(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return { gy: Number(m[1]), gm: Number(m[2]), gd: Number(m[3]) };
  }

  function isoToJalali(iso) {
    const g = parseIsoKey(iso);
    if (!g) return null;
    return gregorianToJalali(g.gy, g.gm, g.gd);
  }

  function jalaliToIso(jy, jm, jd) {
    const g = jalaliToGregorian(jy, jm, jd);
    return toIsoKey(g.gy, g.gm, g.gd);
  }

  // Returns Saturday = 0, Sunday = 1, ... Friday = 6
  function getJalaliWeekday(jy, jm, jd) {
    const g = jalaliToGregorian(jy, jm, jd);
    const jsDay = new Date(Date.UTC(g.gy, g.gm - 1, g.gd)).getUTCDay(); // Sun=0..Sat=6
    return (jsDay + 1) % 7;
  }

  function getIsoWeekday(iso) {
    const g = parseIsoKey(iso);
    if (!g) return 0;
    const jsDay = new Date(Date.UTC(g.gy, g.gm - 1, g.gd)).getUTCDay();
    return (jsDay + 1) % 7;
  }

  function getTehranTodayIso(offsetDays = 0) {
    const d = new Date(Date.now() + 3.5 * 3600 * 1000 + offsetDays * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }

  function diffDaysIso(fromIso, toIso) {
    const a = parseIsoKey(fromIso);
    const b = parseIsoKey(toIso);
    if (!a || !b) return 0;
    return Math.round((Date.UTC(b.gy, b.gm - 1, b.gd) - Date.UTC(a.gy, a.gm - 1, a.gd)) / 86400000);
  }

  function addDaysIso(iso, delta) {
    const g = parseIsoKey(iso);
    if (!g) return iso;
    const d = new Date(Date.UTC(g.gy, g.gm - 1, g.gd + delta));
    return toIsoKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  function formatJalaliFull(iso) {
    const j = isoToJalali(iso);
    if (!j) return iso || '—';
    const wd = WEEKDAYS_FULL[getIsoWeekday(iso)];
    return `${wd} ${toFa(j.jd)} ${MONTH_NAMES[j.jm - 1]} ${toFa(j.jy)}`;
  }

  function formatJalaliShort(iso) {
    const j = isoToJalali(iso);
    if (!j) return iso || '—';
    return `${toFa(j.jd)} ${MONTH_NAMES[j.jm - 1]}`;
  }

  function formatGregorianHint(iso) {
    const g = parseIsoKey(iso);
    if (!g) return '';
    return `${g.gd} ${GREG_MONTHS_SHORT[g.gm - 1]} ${g.gy}`;
  }

  function getMonthGregRange(jy, jm) {
    const len = jalaliMonthLength(jy, jm);
    const g1 = jalaliToGregorian(jy, jm, 1);
    const g2 = jalaliToGregorian(jy, jm, len);
    if (g1.gy === g2.gy && g1.gm === g2.gm) return `${GREG_MONTHS_SHORT[g1.gm - 1]} ${g1.gy}`;
    if (g1.gy === g2.gy) return `${GREG_MONTHS_SHORT[g1.gm - 1]} – ${GREG_MONTHS_SHORT[g2.gm - 1]} ${g1.gy}`;
    return `${GREG_MONTHS_SHORT[g1.gm - 1]} ${g1.gy} – ${GREG_MONTHS_SHORT[g2.gm - 1]} ${g2.gy}`;
  }

  function getDayInfo(jy, jm, jd) {
    const wd = getJalaliWeekday(jy, jm, jd);
    const mdKey = `${jm}-${jd}`;
    const ymdKey = `${jy}-${jm}-${jd}`;
    const labels = [];
    let isHoliday = wd === 6; // Friday
    if (SOLAR_HOLIDAYS[mdKey]) {
      isHoliday = true;
      labels.push({ text: SOLAR_HOLIDAYS[mdKey], kind: 'holiday' });
    }
    if (LUNAR_HOLIDAYS[ymdKey]) {
      isHoliday = true;
      if (!labels.some((x) => x.text === LUNAR_HOLIDAYS[ymdKey])) {
        labels.push({ text: LUNAR_HOLIDAYS[ymdKey], kind: 'holiday' });
      }
    }
    if (CULTURAL_OCCASIONS[mdKey]) {
      labels.push({ text: CULTURAL_OCCASIONS[mdKey], kind: 'occasion' });
    }
    return {
      jy, jm, jd,
      iso: jalaliToIso(jy, jm, jd),
      weekday: wd,
      weekdayName: WEEKDAYS_FULL[wd],
      isFriday: wd === 6,
      isHoliday,
      labels,
    };
  }

  function detectQuizDeckForText(raw) {
    const s = String(raw || '').toLowerCase();
    if (/دینی|دین و زندگی|آیه|قرآن/.test(s)) return 'dini';
    if (/پودمان|انگلیسی|زبان|english|module/.test(s)) return 'english';
    return '';
  }

  window.IranCalendar = {
    MONTH_NAMES,
    WEEKDAYS_FULL,
    WEEKDAYS_SHORT,
    EVENT_TYPES,
    gregorianToJalali,
    jalaliToGregorian,
    isJalaliLeap,
    jalaliMonthLength,
    getJalaliWeekday,
    getIsoWeekday,
    toIsoKey,
    parseIsoKey,
    isoToJalali,
    jalaliToIso,
    getTehranTodayIso,
    diffDaysIso,
    addDaysIso,
    formatJalaliFull,
    formatJalaliShort,
    formatGregorianHint,
    getMonthGregRange,
    getDayInfo,
    detectQuizDeckForText,
  };
})();
