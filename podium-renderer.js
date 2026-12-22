/**
 * Studyfa Island — Top-3 Class League Podium Card Renderer (by Arshnous)
 * 4 ultra-stylish HTML/CSS templates rendered offline via hidden sandboxed BrowserWindow (javascript: false):
 *   - 'gold'      : Obsidian Gold Gala (luxury matte black + metallic gold spotlights)
 *   - 'enderman'  : Enderman Glass Bento (TMNT pitch-black + purple aurora glass)
 *   - 'editorial' : Editorial Daylight (warm cream Swiss/Apple magazine with comparison bars)
 *   - 'esport'    : Esport Poster (Champions League slanted emerald + hexagonal shields)
 * Supports BOTH 4:5 Feed (1080×1350) and 9:16 Story (1080×1920, safe-zone padded).
 */
const path = require('path');

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const toFa = (v) => String(v ?? '').replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
const escHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const VALID_TEMPLATES = new Set(['gold', 'enderman', 'editorial', 'esport']);
const VALID_RATIOS = new Set(['4x5', '9x16']);

const MONO_GRADS = [
  ['#f59e0b', '#b45309', '#1e1b4b'],
  ['#9333ea', '#3b0764', '#090d16'],
  ['#14b8a6', '#0f766e', '#0f172a'],
  ['#3b82f6', '#1d4ed8', '#0f172a'],
  ['#ec4899', '#9d174d', '#1e1b26'],
];

const CROWN_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 18h20v2H2v-2Zm1.5-2L2 6l6 4 4-6 4 6 6-4-1.5 10h-17Z"/></svg>`;

function isSafePhotoUrl(url, allowLargeLocal = false) {
  const s = String(url || '').trim();
  const maxLen = allowLargeLocal ? 700000 : 10000;
  return s.length > 32 && s.length <= maxLen && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(s);
}

function fmtHM(mins) {
  const n = Math.max(0, Math.round(Number(mins) || 0));
  const h = Math.floor(n / 60);
  const m = n % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function fmtWordsFa(mins) {
  const n = Math.max(0, Math.round(Number(mins) || 0));
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (h > 0 && m > 0) return `${toFa(h)} ساعت و ${toFa(m)}د`;
  if (h > 0) return `${toFa(h)} ساعت`;
  return `${toFa(m)} دقیقه`;
}

function fmtGapFa(mins) {
  const n = Math.max(0, Math.round(Number(mins) || 0));
  if (!n) return 'برابر!';
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (h > 0 && m > 0) return `${toFa(h)}س ${toFa(m)}د فاصله`;
  if (h > 0) return `${toFa(h)} ساعت فاصله`;
  return `${toFa(m)} دقیقه فاصله`;
}

function firstChar(name) {
  const s = String(name || '؟').trim();
  return s ? s.charAt(0).toUpperCase() : '؟';
}

function hashIdx(str) {
  const s = String(str || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % MONO_GRADS.length;
}

function avatarHtml(person, slotIdx) {
  if (person?.photoUrl && isSafePhotoUrl(person.photoUrl, Boolean(person.isLocalPhoto))) {
    return `<img src="${person.photoUrl}" alt="" />`;
  }
  const g = MONO_GRADS[(slotIdx >= 0 ? slotIdx : hashIdx(person?.name)) % MONO_GRADS.length];
  return `<div class="mono-av" style="background:linear-gradient(135deg,${g[0]} 0%,${g[1]} 55%,${g[2]} 100%)"><span>${escHtml(firstChar(person?.name))}</span></div>`;
}

function buildFontFaceCss(fontsDir) {
  const u = (f) => `file:///${path.join(fontsDir, f).replace(/\\/g, '/')}`;
  return `
    @font-face { font-family: 'Vazirmatn'; src: url('${u('Vazirmatn-Regular.ttf')}'); font-weight: 400; }
    @font-face { font-family: 'Vazirmatn'; src: url('${u('Vazirmatn-Medium.ttf')}'); font-weight: 500; }
    @font-face { font-family: 'Vazirmatn'; src: url('${u('Vazirmatn-Bold.ttf')}'); font-weight: 700; }
    @font-face { font-family: 'Vazirmatn'; src: url('${u('Vazirmatn-Black.ttf')}'); font-weight: 900; }
  `;
}

function normalizePlayer(raw, rank, topMins) {
  if (!raw) {
    return {
      empty: true,
      rank,
      name: 'جایگاه خالی',
      mins: 0,
      shortTime: '00:00',
      streak: '۰ روز',
      topLesson: '—',
      pct: 0,
      gapText: '—',
      photoUrl: '',
      isLocalPhoto: false,
    };
  }
  const mins = Math.max(0, Math.round(Number(raw.todayMinutes) || 0));
  const pct = topMins > 0 ? Math.max(mins > 0 ? 10 : 0, Math.min(100, Math.round((mins / topMins) * 100))) : 0;
  const streakNum = Math.max(0, Math.round(Number(raw.streakDays) || 0));
  const topLesson = String(raw.topLesson || '').trim() || 'مطالعه';
  return {
    empty: false,
    rank,
    name: String(raw.displayName || 'دانش‌آموز').trim().slice(0, 32),
    mins,
    shortTime: fmtHM(mins),
    streak: `${toFa(streakNum)} روز`,
    topLesson: topLesson.slice(0, 18),
    pct,
    gapText: rank === 1 ? 'رکورد امروز' : fmtGapFa(Math.max(0, topMins - mins)),
    photoUrl: String(raw.photoUrl || ''),
    isLocalPhoto: Boolean(raw.isLocalPhoto),
  };
}

function getRatioSize(ratio) {
  return ratio === '9x16' ? { width: 1080, height: 1920, isStory: true } : { width: 1080, height: 1350, isStory: false };
}

function buildGoldHtml({ p1, p2, p3, dateFa, classTotalText, logoUrl, isStory }) {
  const storyCss = isStory ? `
    body { padding: 158px 56px 150px; }
    .spotlight { height: 1120px; width: 760px; }
    h1 { font-size: 58px; margin-bottom: 18px; }
    .sub { font-size: 26px; }
    .podium { margin: 56px 0 38px; gap: 24px; }
    .col.c1 .ped { min-height: 600px; padding-top: 90px; }
    .col.c2 .ped { min-height: 465px; }
    .col.c3 .ped { min-height: 410px; }
    .col.c1 .av { width: 234px; height: 234px; }
    .av { width: 174px; height: 174px; }
  ` : '';
  return `
    <style>
      body {
        background: radial-gradient(ellipse 85% 52% at 50% 8%, rgba(251,191,36,0.22) 0%, rgba(120,53,15,0.12) 34%, transparent 68%),
                    linear-gradient(175deg, #0b0a09 0%, #050506 60%, #0d0b08 100%);
        color: #fdf8ee; position: relative; padding: 58px 56px 52px;
        display: flex; flex-direction: column; justify-content: space-between;
      }
      .spotlight {
        position: absolute; top: -80px; left: 50%; transform: translateX(-50%);
        width: 620px; height: 820px;
        background: conic-gradient(from 165deg at 50% 0%, transparent 0deg, rgba(251,191,36,0.11) 15deg, rgba(254,240,138,0.06) 24deg, transparent 42deg);
      }
      .frame { position: absolute; inset: 28px; border-radius: 38px; border: 1.5px solid rgba(251,191,36,0.26); box-shadow: inset 0 1px 0 rgba(254,240,138,0.26); }
      .spark { position: absolute; border-radius: 50%; background: #fde047; filter: blur(0.6px); opacity: 0.45; }
      .head { text-align: center; position: relative; z-index: 2; }
      .badge-top {
        display: inline-flex; align-items: center; gap: 10px;
        padding: 9px 24px; border-radius: 999px;
        background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.38);
        color: #fcd34d; font-size: 20px; font-weight: 700; margin-bottom: 22px;
      }
      h1 {
        font-size: 52px; font-weight: 900; line-height: 1.18;
        background: linear-gradient(180deg, #fffbeb 0%, #fde68a 58%, #d97706 100%);
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        margin-bottom: 12px;
      }
      .sub { font-size: 22px; color: #b8aa92; font-weight: 500; }
      .podium { position: relative; z-index: 2; display: grid; grid-template-columns: 1fr 1.18fr 1fr; gap: 22px; align-items: end; margin: 24px 0 18px; }
      .col { display: flex; flex-direction: column; align-items: center; min-width: 0; }
      .av-wrap { position: relative; margin-bottom: -44px; z-index: 3; }
      .crown { position: absolute; top: -46px; left: 50%; transform: translateX(-50%); width: 66px; height: 66px; color: #fbbf24; filter: drop-shadow(0 6px 18px rgba(251,191,36,0.65)); }
      .av {
        width: 158px; height: 158px; border-radius: 50%; overflow: hidden;
        border: 4px solid #cbd5e1; background: #1e293b;
        box-shadow: 0 18px 40px rgba(0,0,0,0.72), 0 0 0 6px rgba(203,213,225,0.12);
      }
      .col.c1 .av { width: 212px; height: 212px; border: 5px solid #fbbf24; box-shadow: 0 22px 54px rgba(0,0,0,0.8), 0 0 42px rgba(251,191,36,0.34), 0 0 0 8px rgba(251,191,36,0.14); }
      .col.c3 .av { border-color: #d97706; box-shadow: 0 18px 40px rgba(0,0,0,0.72), 0 0 0 6px rgba(217,119,6,0.14); }
      .rank-orb {
        position: absolute; bottom: -16px; left: 50%; transform: translateX(-50%);
        width: 44px; height: 44px; border-radius: 50%;
        display: flex; align-items: center; justify-content: center;
        font-size: 22px; font-weight: 900; border: 3px solid #090807;
      }
      .col.c1 .rank-orb { width: 52px; height: 52px; bottom: -18px; font-size: 25px; background: linear-gradient(135deg,#fef08a,#d97706); color: #271504; }
      .col.c2 .rank-orb { background: linear-gradient(135deg,#f8fafc,#94a3b8); color: #0f172a; }
      .col.c3 .rank-orb { background: linear-gradient(135deg,#fed7aa,#b45309); color: #291306; }
      .ped {
        width: 100%; border-radius: 30px 30px 22px 22px; padding: 68px 16px 30px; text-align: center;
        display: flex; flex-direction: column; gap: 10px; align-items: center;
        background: linear-gradient(180deg, rgba(255,255,255,0.065) 0%, rgba(16,15,13,0.92) 100%);
        border: 1px solid rgba(255,255,255,0.14); box-shadow: 0 26px 60px rgba(0,0,0,0.65);
      }
      .col.c2 .ped { min-height: 360px; border-color: rgba(203,213,225,0.28); }
      .col.c3 .ped { min-height: 318px; border-color: rgba(217,119,6,0.3); }
      .col.c1 .ped {
        min-height: 455px; padding-top: 76px;
        background: linear-gradient(180deg, rgba(251,191,36,0.19) 0%, rgba(30,22,10,0.94) 52%, rgba(12,10,8,0.98) 100%);
        border: 1.8px solid rgba(251,191,36,0.56);
        box-shadow: 0 32px 80px rgba(0,0,0,0.75), 0 0 60px -10px rgba(251,191,36,0.28);
      }
      .nm { font-size: 22px; font-weight: 900; line-height: 1.32; color: #fffdf7; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .col.c1 .nm { font-size: 27px; }
      .tm { font-size: 40px; font-weight: 900; direction: ltr; color: #e2e8f0; margin-top: 4px; }
      .col.c1 .tm { font-size: 54px; color: #fde047; }
      .col.c3 .tm { color: #fdba74; }
      .tm-lbl { font-size: 16px; color: #a89f91; margin-top: -6px; }
      .chip { margin-top: 10px; padding: 6px 13px; border-radius: 999px; font-size: 15px; font-weight: 700; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); color: #e7dfd1; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .col.c1 .chip { background: rgba(251,191,36,0.14); border-color: rgba(251,191,36,0.34); color: #fef08a; }
      .big-num { margin-top: auto; font-size: 72px; font-weight: 900; opacity: 0.08; line-height: 0.9; }
      .col.c1 .big-num { font-size: 98px; color: #fbbf24; opacity: 0.14; }
      .foot { position: relative; z-index: 2; border-top: 1px solid rgba(251,191,36,0.2); padding-top: 24px; display: flex; align-items: center; justify-content: space-between; }
      .foot-r { display: flex; align-items: center; gap: 14px; }
      .dot-logo { width: 48px; height: 48px; border-radius: 14px; overflow: hidden; border: 1.5px solid rgba(251,191,36,0.4); }
      .dot-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .foot-title { font-size: 20px; font-weight: 800; color: #fef3c7; }
      .foot-sub { font-size: 16px; color: #9c8f78; }
      .handle { font-size: 23px; font-weight: 900; color: #fbbf24; direction: ltr; }
      ${storyCss}
    </style>
    <div class="spotlight"></div>
    <div class="frame"></div>
    <div class="spark" style="top:14%;left:18%;width:5px;height:5px;"></div>
    <div class="spark" style="top:22%;right:14%;width:4px;height:4px;"></div>
    <div class="spark" style="top:46%;left:9%;width:6px;height:6px;opacity:0.3"></div>
    <div class="spark" style="top:34%;right:22%;width:5px;height:5px;opacity:0.35"></div>
    <div class="spark" style="bottom:20%;left:24%;width:4px;height:4px;"></div>
    <div class="spark" style="bottom:26%;right:16%;width:6px;height:6px;opacity:0.28"></div>
    <div class="head">
      <div class="badge-top"><bdi>🏆 لیگ کلاسی آقای ابدی</bdi><span>•</span><bdi>${escHtml(dateFa)}</bdi></div>
      <h1>سکوهای طلایی امروز کلاس</h1>
      <p class="sub">${escHtml(classTotalText)}</p>
    </div>
    <div class="podium">
      <div class="col c2">
        <div class="av-wrap"><div class="av">${avatarHtml(p2, 1)}</div><div class="rank-orb">۲</div></div>
        <div class="ped">
          <div class="nm">${escHtml(p2.name)}</div>
          <div class="tm">${escHtml(p2.shortTime)}</div>
          <div class="tm-lbl">ساعت مطالعه</div>
          <div class="chip">🔥 ${escHtml(p2.streak)} • ${escHtml(p2.topLesson)}</div>
          <div class="big-num">02</div>
        </div>
      </div>
      <div class="col c1">
        <div class="av-wrap"><div class="crown">${CROWN_SVG}</div><div class="av">${avatarHtml(p1, 0)}</div><div class="rank-orb">۱</div></div>
        <div class="ped">
          <div class="nm">${escHtml(p1.name)}</div>
          <div class="tm">${escHtml(p1.shortTime)}</div>
          <div class="tm-lbl">ساعت مطالعه امروز</div>
          <div class="chip">👑 قهرمان • ${escHtml(p1.topLesson)} • ${escHtml(p1.streak)}</div>
          <div class="big-num">01</div>
        </div>
      </div>
      <div class="col c3">
        <div class="av-wrap"><div class="av">${avatarHtml(p3, 2)}</div><div class="rank-orb">۳</div></div>
        <div class="ped">
          <div class="nm">${escHtml(p3.name)}</div>
          <div class="tm">${escHtml(p3.shortTime)}</div>
          <div class="tm-lbl">ساعت مطالعه</div>
          <div class="chip">🔥 ${escHtml(p3.streak)} • ${escHtml(p3.topLesson)}</div>
          <div class="big-num">03</div>
        </div>
      </div>
    </div>
    <div class="foot">
      <div class="foot-r">
        <div class="dot-logo"><img src="${logoUrl}" alt=""/></div>
        <div><div class="foot-title">Studyfa Island</div><div class="foot-sub">گزارش رسمی لیگ روزانه کلاس</div></div>
      </div>
      <div class="handle">@Arshnous</div>
    </div>
  `;
}

function buildEndermanHtml({ p1, p2, p3, dateFa, classTotalText, isStory }) {
  const storyCss = isStory ? `
    body { padding: 158px 56px 148px; gap: 38px; }
    .hero { padding: 54px 44px; }
    .hero .av { width: 244px; height: 244px; }
    .hero-name { font-size: 46px; }
    .hero-time { font-size: 86px; }
    .glass-card { padding: 48px 30px; }
    .glass-card .av { width: 196px; height: 196px; margin: 22px 0; }
    .gc-time { font-size: 62px; }
  ` : '';
  return `
    <style>
      body {
        background:
          radial-gradient(circle at 82% 16%, rgba(168,85,247,0.34) 0%, transparent 42%),
          radial-gradient(circle at 14% 78%, rgba(107,33,168,0.32) 0%, transparent 46%),
          radial-gradient(circle at 52% 48%, rgba(56,189,248,0.08) 0%, transparent 50%),
          #040407;
        color: #faf5ff; padding: 58px 56px 50px;
        display: flex; flex-direction: column; gap: 26px; position: relative;
      }
      .speck { position: absolute; border-radius: 3px; background: #a855f7; opacity: 0.48; box-shadow: 0 0 12px #9333ea; }
      .head { display: flex; align-items: flex-end; justify-content: space-between; position: relative; z-index: 2; }
      .kicker { font-size: 20px; font-weight: 800; color: #c084fc; margin-bottom: 8px; }
      h1 { font-size: 50px; font-weight: 900; line-height: 1.15; }
      .date-pill { padding: 12px 22px; border-radius: 18px; background: rgba(147,51,234,0.16); border: 1px solid rgba(192,132,252,0.34); font-size: 20px; font-weight: 800; color: #f3e8ff; text-align: center; }
      .date-pill small { display: block; font-size: 14px; color: #c4b5fd; font-weight: 500; margin-top: 2px; }
      .hero {
        position: relative; z-index: 2; border-radius: 38px; padding: 40px 42px;
        background: linear-gradient(145deg, rgba(147,51,234,0.22) 0%, rgba(15,10,28,0.78) 55%, rgba(6,5,10,0.9) 100%);
        border: 1.5px solid rgba(192,132,252,0.44);
        box-shadow: 0 28px 80px rgba(0,0,0,0.72), 0 0 56px -14px rgba(147,51,234,0.42), inset 0 1px 0 rgba(255,255,255,0.22);
        display: flex; align-items: center; gap: 34px;
      }
      .hero-av-wrap { position: relative; flex-shrink: 0; }
      .hero-av-wrap .crown { position: absolute; top: -36px; right: 50%; transform: translateX(50%); width: 56px; height: 56px; color: #fde047; filter: drop-shadow(0 0 16px rgba(253,224,71,0.7)); }
      .hero .av { width: 220px; height: 220px; border-radius: 52px; overflow: hidden; border: 4px solid #c084fc; box-shadow: 0 20px 50px rgba(0,0,0,0.75), 0 0 40px rgba(168,85,247,0.4); }
      .hero-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
      .mvp-tag { display: inline-flex; align-items: center; gap: 8px; align-self: flex-start; padding: 7px 18px; border-radius: 999px; background: linear-gradient(90deg, #9333ea, #c084fc); color: #fff; font-size: 18px; font-weight: 900; }
      .hero-name { font-size: 40px; font-weight: 900; line-height: 1.22; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .hero-time { font-size: 74px; font-weight: 900; direction: ltr; text-align: right; line-height: 1.0; color: #fff; text-shadow: 0 0 32px rgba(192,132,252,0.55); }
      .hero-bar { height: 10px; border-radius: 99px; background: rgba(255,255,255,0.09); overflow: hidden; margin-top: 4px; }
      .hero-bar i { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, #7e22ce, #c084fc, #fde047); }
      .meta-row { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; }
      .pill { padding: 8px 15px; border-radius: 14px; background: rgba(255,255,255,0.065); border: 1px solid rgba(255,255,255,0.12); font-size: 17px; font-weight: 700; color: #e9d5ff; }
      .duo { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; flex: 1; position: relative; z-index: 2; }
      .glass-card {
        border-radius: 34px; padding: 34px 28px;
        background: linear-gradient(165deg, rgba(255,255,255,0.065) 0%, rgba(12,10,20,0.78) 100%);
        border: 1px solid rgba(168,85,247,0.28);
        box-shadow: 0 22px 56px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.14);
        display: flex; flex-direction: column; align-items: center; text-align: center; justify-content: space-between; min-width: 0;
      }
      .rk-pill { padding: 6px 18px; border-radius: 999px; font-size: 18px; font-weight: 900; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.18); color: #e2e8f0; }
      .glass-card.c3 .rk-pill { color: #fdba74; border-color: rgba(251,146,60,0.36); background: rgba(251,146,60,0.1); }
      .glass-card .av { width: 158px; height: 158px; border-radius: 42px; overflow: hidden; border: 3px solid rgba(226,232,240,0.6); box-shadow: 0 16px 36px rgba(0,0,0,0.6); margin: 14px 0; }
      .glass-card.c3 .av { border-color: rgba(251,146,60,0.6); }
      .gc-name { font-size: 26px; font-weight: 900; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gc-time { font-size: 50px; font-weight: 900; direction: ltr; color: #f3e8ff; margin: 2px 0; }
      .gc-bar { width: 100%; height: 8px; border-radius: 99px; background: rgba(255,255,255,0.08); overflow: hidden; margin: 8px 0 12px; }
      .gc-bar i { display: block; height: 100%; background: linear-gradient(90deg, #9333ea, #c084fc); border-radius: 99px; }
      .stats-strip { position: relative; z-index: 2; border-radius: 26px; padding: 22px 30px; background: rgba(147,51,234,0.1); border: 1px solid rgba(168,85,247,0.26); display: flex; align-items: center; justify-content: space-between; }
      .st-left { font-size: 19px; color: #d8b4fe; font-weight: 700; }
      .st-left strong { color: #fff; font-weight: 900; }
      .handle { font-size: 24px; font-weight: 900; color: #c084fc; direction: ltr; }
      ${storyCss}
    </style>
    <div class="speck" style="top:8%;left:12%;width:10px;height:10px;"></div>
    <div class="speck" style="top:28%;right:5%;width:7px;height:7px;"></div>
    <div class="speck" style="top:58%;left:4%;width:8px;height:8px;"></div>
    <div class="speck" style="bottom:18%;right:9%;width:11px;height:11px;"></div>
    <div class="head">
      <div><div class="kicker">لیگ کلاسی آقای ابدی</div><h1>۳ نفر برتر امروز</h1></div>
      <div class="date-pill">${escHtml(dateFa)}<small>Studyfa Island</small></div>
    </div>
    <div class="hero">
      <div class="hero-av-wrap"><div class="crown">${CROWN_SVG}</div><div class="av">${avatarHtml(p1, 0)}</div></div>
      <div class="hero-info">
        <div class="mvp-tag">رتبه ۱ • قهرمان روز</div>
        <div class="hero-name">${escHtml(p1.name)}</div>
        <div class="hero-time">${escHtml(p1.shortTime)}</div>
        <div class="hero-bar"><i></i></div>
        <div class="meta-row">
          <span class="pill">📚 ${escHtml(p1.topLesson)}</span>
          <span class="pill">🔥 ${escHtml(p1.streak)}</span>
          <span class="pill">۱۰۰٪</span>
        </div>
      </div>
    </div>
    <div class="duo">
      <div class="glass-card c2">
        <div class="rk-pill">🥈 رتبه دوم</div>
        <div class="av">${avatarHtml(p2, 1)}</div>
        <div class="gc-name">${escHtml(p2.name)}</div>
        <div class="gc-time">${escHtml(p2.shortTime)}</div>
        <div class="gc-bar"><i style="width:${p2.pct}%"></i></div>
        <div class="meta-row" style="justify-content:center"><span class="pill">${escHtml(p2.topLesson)}</span><span class="pill">🔥 ${escHtml(p2.streak)}</span></div>
      </div>
      <div class="glass-card c3">
        <div class="rk-pill">🥉 رتبه سوم</div>
        <div class="av">${avatarHtml(p3, 2)}</div>
        <div class="gc-name">${escHtml(p3.name)}</div>
        <div class="gc-time">${escHtml(p3.shortTime)}</div>
        <div class="gc-bar"><i style="width:${p3.pct}%;background:linear-gradient(90deg,#ea580c,#fdba74)"></i></div>
        <div class="meta-row" style="justify-content:center"><span class="pill">${escHtml(p3.topLesson)}</span><span class="pill">🔥 ${escHtml(p3.streak)}</span></div>
      </div>
    </div>
    <div class="stats-strip">
      <div class="st-left">Studyfa Island • <strong>${escHtml(classTotalText)}</strong></div>
      <div class="handle">@Arshnous</div>
    </div>
  `;
}

function buildEditorialHtml({ p1, p2, p3, dateFa, top3TotalText, top3AvgText, topKingLesson, isStory }) {
  const storyCss = isStory ? `
    body { padding: 158px 62px 150px; }
    h1 { font-size: 64px; }
    .list { gap: 38px; margin: 34px 0; }
    .row { padding: 44px 36px; }
    .row.r1 { padding: 54px 40px; }
    .summary-box .sb { padding: 30px 24px; }
  ` : '';
  return `
    <style>
      body {
        background:
          radial-gradient(circle at 12% 10%, rgba(16,185,129,0.14) 0%, transparent 40%),
          radial-gradient(circle at 92% 88%, rgba(251,146,60,0.14) 0%, transparent 42%),
          #f6f4ef;
        color: #111827; padding: 64px 62px 54px;
        display: flex; flex-direction: column; justify-content: space-between; position: relative;
      }
      .grid-bg {
        position: absolute; inset: 0; opacity: 0.45;
        background-image: linear-gradient(to right, rgba(17,24,39,0.04) 1px, transparent 1px),
                          linear-gradient(to bottom, rgba(17,24,39,0.04) 1px, transparent 1px);
        background-size: 64px 64px;
      }
      .head { position: relative; z-index: 2; border-bottom: 2.5px solid #111827; padding-bottom: 28px; display: flex; justify-content: space-between; align-items: flex-end; }
      .issue { font-size: 19px; font-weight: 800; color: #059669; margin-bottom: 10px; }
      h1 { font-size: 58px; font-weight: 900; line-height: 1.08; color: #0b0f17; }
      .date-box { text-align: left; font-size: 21px; font-weight: 800; color: #374151; }
      .date-box span { display: block; font-size: 15px; font-weight: 600; color: #6b7280; margin-top: 4px; }
      .list { position: relative; z-index: 2; display: flex; flex-direction: column; gap: 26px; margin: 20px 0; }
      .row {
        background: #fff; border-radius: 34px; padding: 32px 34px;
        border: 1.5px solid rgba(17,24,39,0.08);
        box-shadow: 0 20px 50px -18px rgba(17,24,39,0.14);
        display: flex; align-items: center; gap: 26px;
      }
      .row.r1 { background: linear-gradient(125deg, #064e3b 0%, #0f172a 100%); color: #fff; border: 0; padding: 40px 36px; box-shadow: 0 28px 64px -18px rgba(6,78,59,0.45); }
      .num { font-size: 56px; font-weight: 900; width: 64px; text-align: center; color: #d1d5db; line-height: 1; flex-shrink: 0; }
      .row.r1 .num { color: #34d399; font-size: 66px; }
      .av { width: 132px; height: 132px; border-radius: 32px; overflow: hidden; flex-shrink: 0; box-shadow: 0 12px 26px rgba(0,0,0,0.16); }
      .row.r1 .av { width: 162px; height: 162px; border: 4px solid #34d399; border-radius: 40px; }
      .mid { flex: 1; min-width: 0; }
      .nm-line { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }
      .nm { font-size: 29px; font-weight: 900; }
      .row.r1 .nm { font-size: 34px; }
      .tag { padding: 4px 13px; border-radius: 999px; font-size: 15px; font-weight: 800; background: #ecfdf5; color: #047857; }
      .row.r1 .tag { background: #34d399; color: #052e16; }
      .sub-meta { font-size: 18px; color: #6b7280; font-weight: 600; margin-bottom: 14px; }
      .row.r1 .sub-meta { color: #a7f3d0; }
      .bar-bg { height: 12px; border-radius: 99px; background: #f3f4f6; overflow: hidden; }
      .row.r1 .bar-bg { background: rgba(255,255,255,0.14); }
      .bar-bg i { display: block; height: 100%; border-radius: 99px; background: #10b981; }
      .row.r1 .bar-bg i { background: linear-gradient(90deg, #34d399, #fde047); }
      .score { text-align: left; flex-shrink: 0; }
      .hrs { font-size: 46px; font-weight: 900; direction: ltr; line-height: 1; color: #0f172a; }
      .row.r1 .hrs { font-size: 56px; color: #fde047; }
      .gap { font-size: 16px; font-weight: 700; color: #6b7280; margin-top: 8px; }
      .row.r1 .gap { color: #d1fae5; }
      .summary-box { position: relative; z-index: 2; display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
      .sb { background: #fff; border-radius: 24px; padding: 20px 20px; border: 1.5px solid rgba(17,24,39,0.08); text-align: center; }
      .sb span { display: block; font-size: 16px; color: #6b7280; font-weight: 600; margin-bottom: 4px; }
      .sb strong { font-size: 24px; font-weight: 900; color: #0f172a; }
      .foot { position: relative; z-index: 2; display: flex; align-items: center; justify-content: space-between; border-top: 2px solid rgba(17,24,39,0.12); padding-top: 22px; }
      .foot-l { font-size: 20px; font-weight: 800; color: #374151; }
      .handle { font-size: 24px; font-weight: 900; color: #059669; direction: ltr; }
      ${storyCss}
    </style>
    <div class="grid-bg"></div>
    <div class="head">
      <div><div class="issue">لیگ کلاسی آقای ابدی</div><h1>جدول طلایی کلاس</h1></div>
      <div class="date-box">${escHtml(dateFa)}<span>Studyfa Island</span></div>
    </div>
    <div class="list">
      <div class="row r1">
        <div class="num">۰۱</div>
        <div class="av">${avatarHtml(p1, 0)}</div>
        <div class="mid">
          <div class="nm-line"><span class="nm">${escHtml(p1.name)}</span><span class="tag">صدرنشین</span></div>
          <div class="sub-meta">درس برتر: ${escHtml(p1.topLesson)} • استریک ${escHtml(p1.streak)}</div>
          <div class="bar-bg"><i style="width:${p1.pct}%"></i></div>
        </div>
        <div class="score"><div class="hrs">${escHtml(p1.shortTime)}</div><div class="gap">${escHtml(p1.gapText)}</div></div>
      </div>
      <div class="row">
        <div class="num">۰۲</div>
        <div class="av">${avatarHtml(p2, 1)}</div>
        <div class="mid">
          <div class="nm-line"><span class="nm">${escHtml(p2.name)}</span><span class="tag">${escHtml(p2.topLesson)}</span></div>
          <div class="sub-meta">استریک ${escHtml(p2.streak)} • ${toFa(p2.pct)}٪ صدرنشین</div>
          <div class="bar-bg"><i style="width:${p2.pct}%"></i></div>
        </div>
        <div class="score"><div class="hrs">${escHtml(p2.shortTime)}</div><div class="gap">${escHtml(p2.gapText)}</div></div>
      </div>
      <div class="row">
        <div class="num">۰۳</div>
        <div class="av">${avatarHtml(p3, 2)}</div>
        <div class="mid">
          <div class="nm-line"><span class="nm">${escHtml(p3.name)}</span><span class="tag">${escHtml(p3.topLesson)}</span></div>
          <div class="sub-meta">استریک ${escHtml(p3.streak)} • ${toFa(p3.pct)}٪ صدرنشین</div>
          <div class="bar-bg"><i style="width:${p3.pct}%"></i></div>
        </div>
        <div class="score"><div class="hrs">${escHtml(p3.shortTime)}</div><div class="gap">${escHtml(p3.gapText)}</div></div>
      </div>
    </div>
    <div class="summary-box">
      <div class="sb"><span>مجموع ۳ نفر برتر</span><strong>${escHtml(top3TotalText)}</strong></div>
      <div class="sb"><span>میانگین ۳ نفر</span><strong>${escHtml(top3AvgText)}</strong></div>
      <div class="sb"><span>پادشاه درس امروز</span><strong>${escHtml(topKingLesson)}</strong></div>
    </div>
    <div class="foot">
      <div class="foot-l">ساخته‌شده با Studyfa Island</div>
      <div class="handle">@Arshnous</div>
    </div>
  `;
}

function buildEsportHtml({ p1, p2, p3, dateFa, classTotalText, isStory }) {
  const storyCss = isStory ? `
    body { padding: 158px 52px 148px; }
    h1 { font-size: 76px; }
    .cards { margin: 42px 0; gap: 22px; }
    .sc { min-height: 600px; }
    .sc.s1 { min-height: 730px; }
    .sc.s3 { min-height: 555px; }
    .sc.s1 .av { width: 222px; height: 222px; }
    .av { width: 170px; height: 170px; }
  ` : '';
  // Outer clip-path shell acts as a crisp continuous glowing chevron border (no clipped bottom edge!)
  return `
    <style>
      body {
        background: linear-gradient(128deg, #042f2e 0%, #07131e 48%, #020617 100%);
        color: #f8fafc; position: relative; padding: 54px 52px 48px;
        display: flex; flex-direction: column; justify-content: space-between;
      }
      .stripe { position: absolute; top: -120px; right: 160px; width: 220px; height: 2200px; background: linear-gradient(180deg, rgba(16,185,129,0.22), rgba(6,182,212,0.06), transparent); transform: rotate(-16deg); }
      .stripe2 { position: absolute; top: -120px; right: 440px; width: 64px; height: 2200px; background: rgba(52,211,153,0.09); transform: rotate(-16deg); }
      .top-bar { position: relative; z-index: 2; display: flex; justify-content: space-between; align-items: center; }
      .league-tag { display: inline-flex; align-items: center; background: #10b981; color: #022c22; padding: 10px 24px; font-size: 20px; font-weight: 900; transform: skewX(-10deg); }
      .league-tag span { transform: skewX(10deg); display: inline-block; }
      .date-en { font-size: 21px; font-weight: 800; color: #67e8f9; }
      .headline { position: relative; z-index: 2; margin-top: 10px; }
      h1 { font-size: 68px; font-weight: 900; line-height: 1.05; color: #fff; text-shadow: 0 12px 32px rgba(0,0,0,0.45); }
      h1 em { font-style: normal; color: #34d399; }
      .h-sub { font-size: 22px; color: #cbd5e1; font-weight: 600; margin-top: 8px; }
      .cards { position: relative; z-index: 2; display: grid; grid-template-columns: 1fr 1.15fr 1fr; gap: 20px; align-items: end; margin: 14px 0; }
      .sc-shell {
        clip-path: polygon(0 0, 100% 0, 100% 94%, 50% 100%, 0 94%);
        padding: 2.5px;
        background: rgba(148,163,184,0.42);
      }
      .sc-shell.s1 { background: linear-gradient(160deg, #fde047 0%, #34d399 45%, #065f46 100%); filter: drop-shadow(0 0 28px rgba(16,185,129,0.4)); }
      .sc-shell.s3 { background: rgba(251,146,60,0.52); }
      .sc {
        position: relative; overflow: hidden; padding: 28px 16px 34px;
        background: linear-gradient(170deg, rgba(15,23,42,0.96), rgba(2,6,23,0.99));
        text-align: center; clip-path: polygon(0 0, 100% 0, 100% 94%, 50% 100%, 0 94%);
        min-height: 490px; display: flex; flex-direction: column; align-items: center;
      }
      .sc.s1 { min-height: 585px; background: linear-gradient(168deg, rgba(6,95,70,0.95) 0%, rgba(15,23,42,0.97) 58%, rgba(2,6,23,0.99) 100%); }
      .sc.s3 { min-height: 455px; }
      .bg-rk { position: absolute; top: -18px; left: 10px; font-size: 138px; font-weight: 900; color: rgba(255,255,255,0.05); line-height: 1; }
      .sc.s1 .bg-rk { font-size: 168px; color: rgba(52,211,153,0.12); }
      .mvp-ribbon { background: linear-gradient(90deg, #fbbf24, #f59e0b); color: #271504; font-size: 17px; font-weight: 900; padding: 6px 20px; border-radius: 999px; margin-bottom: 18px; position: relative; z-index: 2; }
      .rk-badge { font-size: 18px; font-weight: 900; padding: 5px 16px; border-radius: 999px; background: rgba(148,163,184,0.18); color: #e2e8f0; margin-bottom: 16px; position: relative; z-index: 2; direction: ltr; }
      .sc.s3 .rk-badge { background: rgba(251,146,60,0.18); color: #fdba74; }
      .av { width: 152px; height: 152px; position: relative; z-index: 2; clip-path: polygon(50% 0%, 96% 24%, 96% 76%, 50% 100%, 4% 76%, 4% 24%); background: #cbd5e1; padding: 4px; }
      .av-in { width: 100%; height: 100%; clip-path: polygon(50% 0%, 96% 24%, 96% 76%, 50% 100%, 4% 76%, 4% 24%); overflow: hidden; }
      .sc.s1 .av { width: 198px; height: 198px; background: linear-gradient(135deg,#fde047,#34d399); }
      .sc.s3 .av { background: #fb923c; }
      .hrs { font-size: 50px; font-weight: 900; direction: ltr; color: #fff; margin-top: 16px; line-height: 1; }
      .sc.s1 .hrs { font-size: 64px; color: #fde047; }
      .nm { font-size: 23px; font-weight: 900; margin-top: 10px; line-height: 1.3; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .sc.s1 .nm { font-size: 27px; }
      .mini-grid { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: auto; padding: 14px 4px 12px; }
      .mg { background: rgba(255,255,255,0.06); border-radius: 12px; padding: 8px 4px; min-width: 0; }
      .mg b { display: block; font-size: 15px; color: #6ee7b7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .mg span { font-size: 12.5px; color: #94a3b8; }
      .foot { position: relative; z-index: 2; display: flex; align-items: center; justify-content: space-between; background: rgba(2,6,23,0.72); border: 1px solid rgba(52,211,153,0.28); border-radius: 20px; padding: 18px 26px; }
      .foot-r { font-size: 20px; font-weight: 800; color: #e2e8f0; direction: ltr; }
      .handle { font-size: 25px; font-weight: 900; color: #34d399; direction: ltr; }
      ${storyCss}
    </style>
    <div class="stripe"></div><div class="stripe2"></div>
    <div class="top-bar">
      <div class="league-tag"><span>⚡ لیگ کلاسی آقای ابدی</span></div>
      <div class="date-en">${escHtml(dateFa)}</div>
    </div>
    <div class="headline">
      <h1>تیمِ <em>برتر</em> امروز</h1>
      <div class="h-sub">${escHtml(classTotalText)}</div>
    </div>
    <div class="cards">
      <div class="sc-shell s2">
        <div class="sc s2">
          <div class="bg-rk">2</div><div class="rk-badge">RANK #2</div>
          <div class="av"><div class="av-in">${avatarHtml(p2, 1)}</div></div>
          <div class="hrs">${escHtml(p2.shortTime)}</div><div class="nm">${escHtml(p2.name)}</div>
          <div class="mini-grid"><div class="mg"><b>${escHtml(p2.topLesson)}</b><span>درس برتر</span></div><div class="mg"><b>${escHtml(p2.streak)}</b><span>استریک</span></div></div>
        </div>
      </div>
      <div class="sc-shell s1">
        <div class="sc s1">
          <div class="bg-rk">1</div><div class="mvp-ribbon">★ MVP امروز</div>
          <div class="av"><div class="av-in">${avatarHtml(p1, 0)}</div></div>
          <div class="hrs">${escHtml(p1.shortTime)}</div><div class="nm">${escHtml(p1.name)}</div>
          <div class="mini-grid"><div class="mg"><b>${escHtml(p1.topLesson)}</b><span>درس برتر</span></div><div class="mg"><b>${escHtml(p1.streak)}</b><span>استریک</span></div></div>
        </div>
      </div>
      <div class="sc-shell s3">
        <div class="sc s3">
          <div class="bg-rk">3</div><div class="rk-badge">RANK #3</div>
          <div class="av"><div class="av-in">${avatarHtml(p3, 2)}</div></div>
          <div class="hrs">${escHtml(p3.shortTime)}</div><div class="nm">${escHtml(p3.name)}</div>
          <div class="mini-grid"><div class="mg"><b>${escHtml(p3.topLesson)}</b><span>درس برتر</span></div><div class="mg"><b>${escHtml(p3.streak)}</b><span>استریک</span></div></div>
        </div>
      </div>
    </div>
    <div class="foot">
      <div class="foot-r">STUDYFA ISLAND • OFFICIAL DAILY PODIUM</div>
      <div class="handle">@Arshnous</div>
    </div>
  `;
}

function buildPodiumHtml({ template = 'gold', ratio = '4x5', top3 = [], totalClassMinutes = 0, topKingLesson = '', dateFa = '', fontsDir, logoPath, logoDataUrl = '' }) {
  const tpl = VALID_TEMPLATES.has(template) ? template : 'gold';
  const r = VALID_RATIOS.has(ratio) ? ratio : '4x5';
  const { width, height, isStory } = getRatioSize(r);

  const safeTop3 = Array.isArray(top3) ? top3 : [];
  const topMins = Math.max(0, Number(safeTop3[0]?.todayMinutes) || 0);
  const p1 = normalizePlayer(safeTop3[0], 1, topMins);
  const p2 = normalizePlayer(safeTop3[1], 2, topMins);
  const p3 = normalizePlayer(safeTop3[2], 3, topMins);

  const activeCount = [p1, p2, p3].filter((p) => !p.empty).length || 1;
  const top3Sum = p1.mins + p2.mins + p3.mins;
  const classSum = Math.max(top3Sum, Math.round(Number(totalClassMinutes) || 0));
  const classTotalText = `مجموع مطالعه کلاس امروز: ${fmtWordsFa(classSum)}`;
  const top3TotalText = fmtWordsFa(top3Sum);
  const top3AvgText = fmtWordsFa(Math.round(top3Sum / activeCount));
  const king = String(topKingLesson || p1.topLesson || '—').trim().slice(0, 18);
  const logoUrl = (logoDataUrl && isSafePhotoUrl(logoDataUrl, true)) ? logoDataUrl : `file:///${logoPath.replace(/\\/g, '/')}`;

  let inner = '';
  if (tpl === 'enderman') inner = buildEndermanHtml({ p1, p2, p3, dateFa, classTotalText, isStory });
  else if (tpl === 'editorial') inner = buildEditorialHtml({ p1, p2, p3, dateFa, top3TotalText, top3AvgText, topKingLesson: king, isStory });
  else if (tpl === 'esport') inner = buildEsportHtml({ p1, p2, p3, dateFa, classTotalText, isStory });
  else inner = buildGoldHtml({ p1, p2, p3, dateFa, classTotalText, logoUrl, isStory });

  return {
    width,
    height,
    template: tpl,
    ratio: r,
    html: `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><style>
      ${buildFontFaceCss(fontsDir)}
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { width: ${width}px; height: ${height}px; overflow: hidden; font-family: 'Vazirmatn', Tahoma, sans-serif; -webkit-font-smoothing: antialiased; }
      .av img, .av-in img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .mono-av { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 900; font-size: 72px; text-shadow: 0 6px 18px rgba(0,0,0,0.45); }
    </style></head><body>${inner}</body></html>`,
  };
}

module.exports = { buildPodiumHtml, getRatioSize, VALID_TEMPLATES, VALID_RATIOS, isSafePhotoUrl };
