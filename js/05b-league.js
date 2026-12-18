/* ================= الليج · js/05b-league.js ================= */
/* الليج بيحل مكان "مباريات تشكيلتي": ديفيجن 10 لـ 1 زي PES / eFootball.
   - أوفلاين: ضد الكمبيوتر، ومستواه بيتحدد أوتوماتيك من الديفيجن بتاعك (مفيش اختيار سهل/صعب).
   - أونلاين: قريبًا (محتاج سيرفر).
   المباراة نفسها بتتلعب بمحرك وضع المدرب (06b-coach.js) بتكتيك أوتوماتيك ومن غير شاشات التكتيك.
   الجزء الأول (GGLeagueCore) قواعد صافية من غير شاشة: الأرقام كلها في الجداول اللي فوق عشان تتعدل بسهولة،
   والسيرفر هيطبق نفس القواعد بالظبط. */
(function () {
  "use strict";

  /* ---------- القواعد (دوال صافية) ---------- */
  const CFG = {
    START_RATING: 1000,
    K: 24,
    ROUND_MATCHES: 10,
    PTS: { W: 3, D: 1, L: 0 },
    /* نقاط الترقية لكل ديفيجن من 10 لـ 4 */
    PROMOTE_AT: { 10: 18, 9: 18, 8: 18, 7: 18, 6: 20, 5: 20, 4: 20 },
    /* النزول بالنقاط في 4-9: أقل من REMAIN_AT بعد 10 مباريات (والأرضية 9 بتمنع 9→10) */
    REMAIN_AT: { 9: 10, 8: 10, 7: 10, 6: 10, 5: 10, 4: 10 },
    /* ديفيجن 3 لـ 1 بالريتينج */
    UP_RATING: { 3: 1300, 2: 1500 },
    DOWN_RATING: { 1: 1450, 2: 1250 },
    DIV3_ENTRY_FLOOR: 1100,
    PHASE_DROP: 3,
    /* أرضيات الأمان: مفيش نزول تحت 9 / 6 / 3 في نفس المرحلة.
       الفلور بتاعة القسم = أقل قسم مسموح تنزل له من القسم ده. */
    SAFE_FLOOR: { 1: 3, 2: 3, 3: 3, 4: 6, 5: 6, 6: 6, 7: 9, 8: 9, 9: 9, 10: 10 },
    /* حماية الأقسام 1-3 وسط المرحلة: مفيش هبوط منهم خالص (eFootball v5.5.0، وطارق 18 ديسمبر 2026) */
    PROTECT_TOP3: true,
    /* إعادة تعيين آخر الموسم من أعلى قسم وصله (eFootball، قاعدة 12/6/2025) */
    RESET_TO: { 1: 3, 2: 4, 3: 5, 4: 6, 5: 7, 6: 8, 7: 9, 8: 9, 9: 9, 10: 10 }
  };

  /* الهبوط مسموح بس لو مش بيعدّي أرضية الأمان */
  function canRelegate(div) {
    const floor = CFG.SAFE_FLOOR[div];
    if (floor === undefined) return true;
    return (div + 1) <= floor;
  }

  /* خط النجاة: كام نقطة محتاج عشان يفضل في نفس القسم (أقسام 4-6 بس) */
  function lifelineInfo(side) {
    const d = clamp(Math.round(Number(side && side.division)) || 0, 0, 10);
    const stay = side && side.stay_at !== undefined ? side.stay_at : CFG.REMAIN_AT[d];
    if (stay === undefined || stay === null) return null;
    const pts = Math.max(0, Math.round(Number(side.round_points) || 0));
    const need = side && side.need_points !== undefined && side.need_points !== null
      ? Math.max(0, Math.round(Number(side.need_points)))
      : Math.max(0, stay - pts);
    return { div: d, stay: stay, pts: pts, need: need };
  }
  function lifelineHTML(side) {
    const info = lifelineInfo(side);
    if (!info) return "";
    if (info.need === 0) return `<div class="lg-life ok">ضمنت البقاء في د${info.div}</div>`;
    const word = info.need === 1 ? "نقطة" : info.need === 2 ? "نقطتين" : "نقاط";
    return `<div class="lg-life">محتاج <b dir="ltr">${info.need}</b> ${word} تفضل في د${info.div}</div>`;
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function expectedScore(rating, oppRating) {
    return 1 / (1 + Math.pow(10, (oppRating - rating) / 400));
  }

  function ratingDelta(rating, oppRating, res, goalDiff) {
    const score = res === "W" ? 1 : res === "D" ? 0.5 : 0;
    let delta = CFG.K * (score - expectedScore(rating, oppRating));
    const gd = Math.abs(goalDiff || 0);
    if (res !== "D") delta *= gd >= 3 ? 1.3 : gd === 2 ? 1.15 : 1;
    return Math.round(delta);
  }

  function newSide() {
    return {
      rating: CFG.START_RATING, division: 10, round_matches: 0, round_points: 0, best_division: 10,
      played: 0, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, streak: 0, form: [], last: null
    };
  }

  /* بعد مباراة: بيرجع { side, change, delta } من غير ما يعدل على المدخل */
  function applyResult(prev, res, gf, ga, oppRating) {
    const s = Object.assign(newSide(), JSON.parse(JSON.stringify(prev || {})));
    const goalDiff = gf - ga;
    const delta = ratingDelta(s.rating, oppRating === undefined ? s.rating : oppRating, res, goalDiff);
    const before = { rating: s.rating, division: s.division };
    s.rating = Math.max(0, s.rating + delta);
    s.played += 1;
    if (res === "W") s.wins += 1; else if (res === "D") s.draws += 1; else s.losses += 1;
    s.gf += gf; s.ga += ga;
    s.streak = res === "W" ? (s.streak > 0 ? s.streak + 1 : 1) : res === "L" ? (s.streak < 0 ? s.streak - 1 : -1) : 0;
    s.form = (s.form || []).concat(res).slice(-5);

    let change = null;
    const div = s.division;
    if (div >= 4) {
      s.round_matches += 1;
      s.round_points += CFG.PTS[res];
      if (s.round_points >= CFG.PROMOTE_AT[div]) {
        s.division = div - 1; s.round_matches = 0; s.round_points = 0; change = "promoted";
        if (s.division === 3) s.rating = Math.max(s.rating, CFG.DIV3_ENTRY_FLOOR);
      } else if (s.round_matches >= CFG.ROUND_MATCHES) {
        if (CFG.REMAIN_AT[div] !== undefined && s.round_points < CFG.REMAIN_AT[div] && canRelegate(div)) { s.division = div + 1; change = "relegated"; }
        s.round_matches = 0; s.round_points = 0;
      }
    } else {
      s.round_matches = 0; s.round_points = 0;
      if (CFG.UP_RATING[div] !== undefined && s.rating >= CFG.UP_RATING[div]) { s.division = div - 1; change = "promoted"; }
      else if (!CFG.PROTECT_TOP3 && CFG.DOWN_RATING[div] !== undefined && s.rating < CFG.DOWN_RATING[div] && canRelegate(div)) { s.division = div + 1; change = "relegated"; }
    }
    s.best_division = Math.min(s.best_division, s.division);
    s.last = { res, gf, ga, delta, change, from: before.division };
    return { side: s, change, delta, before };
  }

  /* نهاية المرحلة (28 يوم): الموسم الجديد بيبدأ من أعلى قسم وصله اللاعب في المرحلة،
     والريتينج بيرجع نص المسافة لـ 1000 (eFootball، قاعدة 12/6/2025) */
  function phaseReset(prev) {
    const s = Object.assign(newSide(), JSON.parse(JSON.stringify(prev || {})));
    const best = clamp(Math.min(clamp(Math.round(s.best_division) || s.division, 1, 10), clamp(Math.round(s.division) || 10, 1, 10)), 1, 10);
    s.division = CFG.RESET_TO[best] || clamp(Math.round(s.division) || 10, 1, 10);
    s.round_matches = 0; s.round_points = 0;
    s.rating = Math.round(CFG.START_RATING + (s.rating - CFG.START_RATING) / 2);
    s.best_division = s.division;
    return s;
  }

  /* مستوى الكمبيوتر من الديفيجن: ديفيجن 10 أضعف فريق، ديفيجن 1 أقوى فريق */
  function computerLevel(division) {
    const t = clamp((10 - division) / 9, 0, 1);
    const target = Math.round(76 + 20 * t);
    return {
      id: "league", name: "ديفيجن " + division,
      min: target - 2, max: Math.min(99, target + 3), target: target,
      coachTarget: Math.round(68 + 26 * t)
    };
  }

  /* الشهر بتوقيت القاهرة: YYYY-MM */
  function phaseKey(date) {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit" }).formatToParts(date || new Date());
      const y = parts.find(p => p.type === "year").value, m = parts.find(p => p.type === "month").value;
      return y + "-" + m;
    } catch (e) {
      const d = date || new Date();
      return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
    }
  }

  const Core = { CFG, expectedScore, ratingDelta, newSide, applyResult, phaseReset, computerLevel, phaseKey, canRelegate, lifelineInfo };
  if (typeof window !== "undefined") window.GGLeagueCore = Core;
  if (typeof module !== "undefined" && module.exports) module.exports = Core;
  if (typeof document === "undefined" || typeof app === "undefined") return;

  /* ---------- الحفظ (gg_ بتتزامن مع السحابة لوحدها) ---------- */
  const KEY = "gg_league_v1";
  /* الماتش اللي شغال دلوقتي (أوفلاين أو أونلاين). ملف المدرب مش عارف حاجة عن الليج،
     فكل الربط بيحصل من هنا: نبدأ الماتش، نلقط شاشة النتيجة، ونحسب النتيجة. */
  let MATCH = null;      /* {mode:"off"|"on", matchId, oppRating, done, at} */
  let LEAVING = false;   /* أنا اللي سايب الماتش: مينفعش أحسب لنفسي فوز انسحاب */
  /* فريق الخصم اللي السيرفر بعته في div_play — هو نفسه اللي بيعيد بيه الماتش */
  let DIV_OPP = null;
  /* منطق الموسم والجدول في ملف الـengine (06d-league-season.js). لو الملف مش موجود
     اللعبة بتكمل بالديفيجن والريتينج بس، من غير ما الشاشة تتكسر. */
  const EN = window.GGLeagueSeason || null;

  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    const st = { v: 2, phase: phaseKey(), season: null, table: null, lastTable: null, tableSeq: 0, off: newSide(), pending: null, lastPhase: null, on: null, onReport: null, ai: { played: 0, wins: 0, draws: 0, losses: 0 } };
    if (raw && typeof raw === "object") {
      if (raw.off && typeof raw.off === "object") st.off = Object.assign(newSide(), raw.off);
      if (raw.pending && typeof raw.pending === "object") st.pending = raw.pending;
      if (raw.season && typeof raw.season === "object") st.season = raw.season;
      if (raw.table && typeof raw.table === "object") st.table = raw.table;
      if (raw.lastTable && typeof raw.lastTable === "object") st.lastTable = raw.lastTable;
      if (Number.isInteger(raw.tableSeq)) st.tableSeq = raw.tableSeq;
      if (typeof raw.phase === "string") st.phase = raw.phase;
      if (raw.lastPhase) st.lastPhase = raw.lastPhase;
      if (raw.on && typeof raw.on === "object") st.on = raw.on;
      if (raw.onReport && typeof raw.onReport === "object") st.onReport = raw.onReport;
      if (raw.ai && typeof raw.ai === "object") st.ai = Object.assign({ played: 0, wins: 0, draws: 0, losses: 0 }, raw.ai);
      if (raw.onLast && typeof raw.onLast === "object") st.onLast = raw.onLast;
    }
    st.off.division = clamp(Math.round(st.off.division) || 10, 1, 10);
    st.off.rating = Math.max(0, Math.round(st.off.rating) || 0);
    if (st.season) {
      st.season.bestDiv = clamp(Math.round(st.season.bestDiv) || st.off.division, 1, 10);
      st.season.played = Math.max(0, Math.round(st.season.played) || 0);
    }
    return st;
  }
  function save(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }

  /* ---------- الموسم وجدول الديفيجن ---------- */
  function freshTable(st) {
    if (!EN) return null;
    st.tableSeq = (st.tableSeq || 0) + 1;
    return EN.newTable(st.off.division, st.off.rating, ((st.season && st.season.index) || 1) + ":" + st.tableSeq);
  }
  /* بعد كل ماتش: الجدول بيتقدّم جولة، ولو خلص بنحفظ المركز النهائي للمكافأة */
  function advanceTable(st, gf, ga) {
    if (!EN || !st.table) return;
    st.table = EN.applyMatch(st.table, gf, ga, st.table.seed);
    if (st.table.done) {
      const me = EN.standings(st.table).find(row => row.isMe);
      st.lastTable = { division: st.table.division, position: me ? me.pos : 0, pts: me ? me.pts : 0, at: Date.now() };
    }
  }
  function seasonPlayed(st) { return Math.max(0, (st.season && st.season.played) || 0); }
  function tablePosition(st) {
    if (!EN) return 0;
    /* مركز حقيقي بس: جدول لسه فيه ماتشات للاعب، أو جدول خلص */
    const me = st.table && st.table.rows ? st.table.rows.me : null;
    if (st.table && !st.table.done && me && me.p > 0) return EN.myPosition(st.table);
    if (st.table && st.table.done) return EN.myPosition(st.table);
    if (st.lastTable) return st.lastTable.position;
    return 0;
  }
  function seasonReward(st) {
    if (!EN || !st.season) return 0;
    return EN.rewardFor(st.season.bestDiv, tablePosition(st), seasonPlayed(st));
  }
  /* الكوينز: نفس مسار اللعبة (guestProgress + الحفظ اللي بيبعت الفرق للسيرفر) */
  function grantCoins(amount) {
    const n = Math.max(0, Math.round(Number(amount) || 0));
    if (!n || typeof guestProgress === "undefined" || !guestProgress) return 0;
    ggCoinTag("earn", "league_season");
    guestProgress.coins = Math.min(Number.MAX_SAFE_INTEGER, (Number(guestProgress.coins) || 0) + n);
    if (typeof saveGuestProgress === "function") saveGuestProgress();
    return n;
  }

  /* كل حاجة بتتظبط من هنا: الموسم (30 يوم)، جدول الديفيجن، ومباراة اتسابت في النص */
  function sync() {
    const st = load();
    let changed = false, notes = [];
    if (EN && !st.season) { st.season = EN.newSeason(Date.now(), 1, st.off.best_division); changed = true; }
    if (EN && (!st.table || st.table.division !== st.off.division)) {
      const had = !!st.table;
      st.table = freshTable(st);
      changed = true;
      if (had && st.off.played > 0) notes.push("ديفيجن جديد: منافسين جداد");
    }
    const live = window.ggCoach && window.ggCoach.state && window.ggCoach.state.live && MATCH && !MATCH.done;
    if (st.pending && !live) {
      const r = applyResult(st.off, "L", 0, 1, st.pending.oppRating);
      st.off = r.side; st.pending = null; changed = true;
      advanceTable(st, 0, 1);
      if (st.season) st.season.played = seasonPlayed(st) + 1;
      notes.push("مباراة اتساب في النص: خسارة");
    }
    if (st.season && st.season.bestDiv > st.off.division) { st.season.bestDiv = st.off.division; changed = true; }
    if (changed) save(st);
    return { st, notes };
  }

  /* ---------- نهاية المباراة (بينادي عليها وضع المدرب) ---------- */
  function finish(info) {
    const st = load();
    const res = info.gf > info.ga ? "W" : info.gf === info.ga ? "D" : "L";
    const r = applyResult(st.off, res, info.gf, info.ga, info.oppRating);
    st.off = r.side; st.pending = null;
    advanceTable(st, info.gf, info.ga);
    /* اترقّى/اتنزل في الديفيجن: الجدول القديم بيفضل زي ما هو، والجدول الجديد بيبدأ من أول */
    if (EN && st.table && st.table.division !== st.off.division) st.table = freshTable(st);
    if (st.season) {
      st.season.played = seasonPlayed(st) + 1;
      if (st.season.bestDiv > st.off.division) st.season.bestDiv = st.off.division;
    }
    save(st);
    return { res, gf: info.gf, ga: info.ga, delta: r.delta, change: r.change, before: r.before, side: r.side };
  }

  /* تاب «AI عادي»: بيتسجل للعرض بس. مفيش ريتينج، مفيش ديفيجن، مفيش جدول، مفيش موسم،
     مفيش نقاط ولا w/d/l على حساب الديفيجن. الخصم البديل في البحث الأونلاين مش بيدخل هنا. */
  function finishAi(info) {
    const st = load();
    const res = info.gf > info.ga ? "W" : info.gf === info.ga ? "D" : "L";
    const ai = Object.assign({ played: 0, wins: 0, draws: 0, losses: 0 }, st.ai || {});
    ai.played += 1;
    if (res === "W") ai.wins += 1; else if (res === "D") ai.draws += 1; else ai.losses += 1;
    st.ai = ai;
    save(st);
    return { res, gf: info.gf, ga: info.ga, delta: 0, change: null, before: null, side: st.off, aiOnly: true };
  }

  function forfeit(info) {
    const st = load();
    const r = applyResult(st.off, "L", 0, 1, info && info.oppRating);
    st.off = r.side; st.pending = null;
    advanceTable(st, 0, 1);
    if (EN && st.table && st.table.division !== st.off.division) st.table = freshTable(st);
    if (st.season) {
      st.season.played = seasonPlayed(st) + 1;
      if (st.season.bestDiv > st.off.division) st.season.bestDiv = st.off.division;
    }
    save(st);
    return { res: "L", gf: 0, ga: 1, delta: r.delta, change: r.change, before: r.before, side: r.side, forfeit: true };
  }

  /* ---------- الاستايل ---------- */
  function injectStyle() {
    if (document.getElementById("lg-style")) return;
    const s = document.createElement("style");
    s.id = "lg-style";
    s.textContent = `
/* شاشات الليج: الصفحة نفسها ما بتطولش — الجدول بيلف جوه بوكسه وطول الصفحة يفضل مقاس الشاشة */
body:has(.lg-wrap){height:100dvh;overflow:hidden}
#app:has(.lg-wrap){height:100dvh;min-height:0;overflow:hidden}
.lg-wrap{display:flex;flex-direction:column;gap:10px;flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none}
.lg-wrap::-webkit-scrollbar{width:0;height:0}
.lg-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.lg-tabs button{padding:10px 8px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--muted,#9fb0a6);font:inherit;font-weight:800;cursor:pointer}
.lg-tabs button.on{border-color:rgba(46,224,138,.5);background:linear-gradient(150deg,#123a26,#0d2418);color:#fff}
.lg-card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}
.lg-card small{color:var(--muted,#9fb0a6)}
.lg-div{font-size:34px;font-weight:900;line-height:1.05;color:#2ee08a}
.lg-sub{font-weight:800}
.lg-rating{display:flex;align-items:baseline;gap:6px}
.lg-rating small{font-size:11.5px;font-weight:800}
.lg-rating b{font-size:18px;font-weight:900;direction:ltr}
.lg-line{font-size:12.5px;font-weight:800;color:var(--muted,#9fb0a6)}
.lg-line b{color:#fff;font-size:13px}
.lg-life{font-size:12.5px;font-weight:800;color:#f5c542;background:rgba(245,197,66,.1);border:1px solid rgba(245,197,66,.3);border-radius:10px;padding:5px 9px}
.lg-life b{color:#fff;font-size:13px}
.lg-life.ok{color:#2ee08a;background:rgba(46,224,138,.1);border-color:rgba(46,224,138,.3)}
.lg-bar{width:100%;height:10px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;direction:ltr}
.lg-bar i{display:block;height:100%;background:linear-gradient(90deg,#2ee08a,#9bf0c3);border-radius:99px}
.lg-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;width:100%}
.lg-stats div{background:rgba(255,255,255,.04);border-radius:10px;padding:6px 4px}
.lg-stats b{display:block;font-size:17px}
.lg-form{display:flex;gap:6px;justify-content:center;direction:ltr}
.lg-form i{width:24px;height:24px;border-radius:7px;display:grid;place-items:center;font-style:normal;font-weight:900;font-size:12px;color:#06140d}
.lg-form i.W{background:#2ee08a}.lg-form i.D{background:#f5c542}.lg-form i.L{background:#ff6b6b}
.lg-opp{width:100%;font-size:13px;color:var(--muted,#9fb0a6)}
.lg-note{background:rgba(245,197,66,.12);border:1px solid rgba(245,197,66,.35);border-radius:12px;padding:8px 10px;font-size:13px}
.lg-soon{align-items:center;padding:26px 14px}
.lg-soon b{font-size:20px}
.lg-chips{display:inline-flex;gap:6px;vertical-align:middle;margin-inline-start:10px}
.lg-chip{font-style:normal;font-weight:900;font-size:15px;line-height:1;padding:5px 10px;border-radius:99px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18)}
.lg-chip.p{background:rgba(46,224,138,.16);border-color:rgba(46,224,138,.55);color:#2ee08a}
.lg-chip.n{background:rgba(255,107,107,.14);border-color:rgba(255,107,107,.5);color:#ff6b6b}
.lg-chip.w{color:var(--muted,#9fb0a6)}
.lg-board{display:flex;flex-direction:column;gap:6px}
/* «الترتيب» جنب «العب»: كان بزرار شفاف من غير حدود واضحة فكان بيتقري كأنه معطّل.
   بقى زرار تانوي واضح بنفس ارتفاع «العب»: خلفية خضرا خفيفة وحدود وأيقونة. */
#lg-board{background:rgba(46,224,138,.10);border:1.5px solid rgba(46,224,138,.42);color:#c6f7dd;box-shadow:none;font-weight:800}
#lg-board:active{background:rgba(46,224,138,.2)}
.lg-row{display:grid;grid-template-columns:42px 1fr 34px 52px 62px;gap:6px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 10px;font-size:14px}
.lg-row.top{border-color:rgba(245,197,66,.45)}
.lg-row.me{background:linear-gradient(150deg,#123a26,#0d2418);border-color:rgba(46,224,138,.5)}
.lg-row .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800}
.lg-row small{color:var(--muted,#9fb0a6);direction:ltr;text-align:left}
.lg-season{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;font-weight:800;color:var(--muted,#9fb0a6);padding:0 4px}
.lg-season b{color:#fff;font-size:13px}
.lg-opp-card{display:flex;align-items:center;gap:10px;width:100%;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px 12px;cursor:pointer;font:inherit;color:inherit;text-align:right}
.dv-wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:20px 14px;min-height:68vh}
.dv-search{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
.dv-spin{width:44px;height:44px;border-radius:50%;border:3px solid rgba(255,255,255,.14);border-top-color:#4df2a3;animation:dvspin .9s linear infinite}
@keyframes dvspin{to{transform:rotate(360deg)}}
.dv-search b{font-size:16px;font-weight:900;color:#eafff5}
.dv-search small{font-size:12px;color:#8aa79a;font-weight:700}
.dv-vs{display:flex;align-items:stretch;justify-content:center;gap:8px;width:100%;max-width:420px}
.dv-side{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 8px}
.dv-side b{font-size:13px;font-weight:900;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dv-side small{font-size:10px;color:#8aa79a;font-weight:800}
.dv-side .dv-sub{font-size:9.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dv-side em{font-style:normal;font-size:20px;font-weight:900;color:#4df2a3;line-height:1}
.dv-crest{width:62px;height:62px;display:flex;align-items:center;justify-content:center}
.dv-mid{flex:0 0 32px;align-self:center;text-align:center;font-size:12px;font-weight:900;color:#8aa79a}
@media (max-width:360px){.dv-wrap{padding:14px 8px}.dv-crest{width:54px;height:54px}.dv-side b{font-size:12px}.dv-mid{flex-basis:26px}}
.lg-opp-card:active{transform:scale(.99);filter:brightness(1.06)}
.lg-opp-logo{width:34px;height:34px;display:grid;place-items:center;flex:0 0 auto}
.lg-opp-logo img{width:34px;height:34px;object-fit:contain}
.lg-opp-txt{flex:1;min-width:0}
.lg-opp-txt b{display:block;font-size:15px;font-weight:900;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lg-opp-txt small{display:block;font-size:11.5px;font-weight:800;color:var(--muted,#9fb0a6)}
.lg-opp-rate{text-align:center;flex:0 0 auto}
.lg-opp-rate small{display:block;font-size:10.5px;font-weight:800;color:var(--muted,#9fb0a6)}
.lg-opp-rate b{font-size:15px;font-weight:900;color:#2ee08a}
.lg-end{background:linear-gradient(150deg,#3a2f12,#1b1607);border-color:rgba(245,197,66,.45)}
.lg-end > b{font-size:17px}
.lg-reward{font-size:22px;font-weight:900;color:#f5c542;direction:ltr}
.lg-trow{display:grid;grid-template-columns:26px 1fr 46px 46px;gap:6px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:7px 9px}
.lg-trow.me{background:linear-gradient(150deg,#123a26,#0d2418);border-color:rgba(46,224,138,.5)}
.lg-tpos{font-weight:900;text-align:center;direction:ltr;color:var(--muted,#9fb0a6)}
.lg-trow.up .lg-tpos{color:#2ee08a}
.lg-trow.down .lg-tpos{color:#ff6b6b}
.lg-tteam{display:flex;align-items:center;gap:7px;min-width:0}
.lg-tteam img{width:22px;height:22px;object-fit:contain;flex:0 0 auto}
.lg-tteam b{font-size:13px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lg-tteam .lg-tnoname{color:var(--muted,#9fb0a6);font-size:12px;font-weight:800}
.lg-pin{position:sticky;bottom:0;z-index:3;padding-top:8px;background:linear-gradient(180deg,rgba(6,20,13,0),rgba(6,20,13,.94) 45%)}
.lg-pin .lg-trow{border-color:rgba(46,224,138,.85);background:linear-gradient(150deg,#1d4a33,#0f2a1b);box-shadow:0 10px 22px rgba(0,0,0,.5)}
.lg-pin .lg-tpos{color:#2ee08a}
.lg-tnum{text-align:center;direction:ltr;font-size:12.5px;font-weight:800;color:var(--muted,#9fb0a6);font-variant-numeric:tabular-nums}
.lg-tpts{text-align:center;font-weight:900;font-size:14px}
.lg-legend{font-size:11.5px;font-weight:800;color:var(--muted,#9fb0a6);text-align:center}
.lg-thead{display:grid;grid-template-columns:26px 1fr 46px 46px;gap:6px;align-items:center;padding:0 9px;font-size:10.5px;font-weight:900;color:var(--muted,#9fb0a6)}
.lg-thead span:nth-child(3),.lg-thead span:nth-child(4){text-align:center}
.lg-claim{display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--card);border:1px solid rgba(245,197,66,.45);border-radius:14px;padding:10px 12px}
.lg-claim b{display:block;font-size:13.5px;font-weight:900}
.lg-claim small{display:block;font-size:11.5px;font-weight:800;color:var(--muted,#9fb0a6)}
.lg-claim .btn{flex:0 0 auto;white-space:nowrap}
`;
    document.head.appendChild(s);
  }

  /* ---------- الشاشة ---------- */
  let tab = "off";
  const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
  /* باكات مكافأة آخر الموسم حسب أعلى قسم وصله اللاعب */
  const DIV_PACK_LABEL = { "div-90": "باك 90+", "div-92": "باك 92+", "div-95-icon": "باك نيمار 95+", "div-98-icon": "باك رونالدينيو 98+" };

  /* سطر واحد قصير: الجولة أو الريتينج، وشريط التقدم */
  function progressInfo(side) {
    /* القسم بقى من الريتينج: السيرفر بيبعت المسافة للقسم اللي فوق */
    if (side && side.next_at !== undefined) {
      if (side.next_at === null) return { pct: 100, line: "القمة · قسم 1" };
      const from = Number(side.band_from) || 0;
      const to = Number(side.next_at) || 0;
      const need = Math.max(0, Math.round(Number(side.rating_to_next) || 0));
      const span = Math.max(1, to - from);
      const pct = clamp(Math.round(100 * (span - need) / span), 0, 100);
      return { pct, line: `محتاج <b dir="ltr">${need}</b> ريتينج للقسم <b dir="ltr">${side.next_division}</b>` };
    }
    const d = side.division;
    if (d >= 4) {
      const need = CFG.PROMOTE_AT[d];
      return { pct: Math.round(100 * side.round_points / need), line: `مباريات <b dir="ltr">${side.round_matches}/${CFG.ROUND_MATCHES}</b> · نقاط <b dir="ltr">${side.round_points}/${need}</b>` };
    }
    const up = CFG.UP_RATING[d];
    if (up === undefined) return { pct: 100, line: "القمة" };
    const from = d === 3 ? CFG.DIV3_ENTRY_FLOOR : CFG.UP_RATING[3];
    return { pct: clamp(Math.round(100 * (side.rating - from) / (up - from)), 0, 100), line: `للصعود <b dir="ltr">${side.rating}/${up}</b>` };
  }

  /* ---- مدة المرحلة: من السيرفر (28 يوم)، مش من كود الجهاز (30) ---- */
  let PHASE = null;
  function phaseDaysLeft() {
    if (!PHASE || !PHASE.ends_at) return null;
    const ms = Date.parse(PHASE.ends_at) - Date.now();
    if (!isFinite(ms)) return null;
    return Math.max(0, Math.ceil(ms / 86400000));
  }
  function loadPhase(done) {
    const run = function () {
      const d = phaseDaysLeft();
      if (done && d !== null) done(d);
    };
    if (phaseDaysLeft() !== null) { run(); return; }
    if (!loggedIn()) return;
    RPC("gg_division_phase").then(function (r) {
      if (!r || r.status !== "ok" || !r.ends_at) return;
      PHASE = { ends_at: r.ends_at, days_total: r.days_total, at: Date.now() };
      run();
    }).catch(function () { });
  }
  function paintSeasonLine() {
    const el = document.getElementById("lg-season-line");
    if (!el) return;
    const d = phaseDaysLeft();
    if (d === null) return;
    el.textContent = d <= 0 ? "خلص" : d === 1 ? "آخر يوم" : "باقي " + d + " يوم";
  }

  /* شعار النادي/الفريق: نفس دالة الهوية (13-team-identity.js) عشان الشكل يبقى واحد */
  function crestHTML(identity, px) {
    try { if (typeof tiCrestSVG === "function") return tiCrestSVG(identity || {}, px || 22); } catch (e) { }
    return "";
  }
  function rivalCrest(rival, px) { return crestHTML({ name: (rival && rival.club) || "منافس", club: rival && rival.club }, px); }
  function myIdentity() {
    try { if (typeof loadTeamIdentity === "function") return loadTeamIdentity() || { name: "فريقي" }; } catch (e) { }
    return { name: "فريقي" };
  }

  function screenLeague(notes, which) {
    if (which === "on" || which === "off") tab = which;
    stopSearch();
    injectStyle();
    if (typeof gameLive !== "undefined") gameLive = false;
    const sync0 = sync();
    const st = sync0.st, side = st.off;
    notes = (notes || []).concat(sync0.notes);
    if (typeof _origPush === "function") _origPush(screenLeague);
    const pi = progressInfo(side);
    if (tab === "on") return screenOnlineTab(notes);
    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">الليج</span></div><button class="btn g sm" id="bk" type="button">رجوع</button></div>
  <div class="lg-wrap">
    ${notes.length ? `<div class="lg-note">${notes.map(esc2).join("<br>")}</div>` : ""}
    <div class="lg-tabs"><button type="button" data-lg-tab="off" class="${tab === "off" ? "on" : ""}">AI</button><button type="button" data-lg-tab="on" class="${tab === "on" ? "on" : ""}">أونلاين</button></div>
    ${offlineBody(st, side, pi)}
  </div>`;
    document.getElementById("bk").onclick = () => navBack(screenModes);
    app.querySelectorAll("[data-lg-tab]").forEach(b => { b.onclick = () => { tab = b.dataset.lgTab; screenLeague(); }; });
    const play = document.getElementById("lg-play");
    if (play) play.onclick = playOffline;
    const claim = document.getElementById("lg-claim");
    if (claim) claim.onclick = claimSeason;
    loadPhase(paintSeasonLine);
  }

  /* تاب الأوفلاين: الموسم، الديفيجن، الترتيب، وزرار اللعب */
  function offlineBody(st, side, pi) {
    const se = EN ? EN.seasonInfo(st.season, Date.now()) : null;
    const over = !!(se && se.over && st.season && !st.season.claimed);
    const opp = EN && st.table && !over ? EN.opponentOf(st.table) : null;
    const meRow = st.table && st.table.rows ? st.table.rows.me : null;
    const played = meRow ? meRow.p : 0;
    const seasonLine = se ? `<div class="lg-season"><b>موسم ${se.index}</b><span id="lg-season-line">${se.over ? "خلص" : se.daysLeft === 1 ? "آخر يوم" : "باقي " + se.daysLeft + " يوم"}</span></div>` : "";
    const endCard = over ? seasonEndHTML(st, se) : "";
    const doneCard = EN && st.table && st.table.done ? `<div class="lg-note">خلصت مباريات الجدول${st.lastTable ? " · مركزك #" + st.lastTable.position + " من " + (EN.CFG.TEAMS) : ""}. الجدول الجاي بيبدأ لما تلعب.</div>` : "";
    /* مصدر واحد للتاب ده كله: st.off. حالة الأونلاين (st.on) وعدّاد st.ai مابيدخلوش هنا. */
    const card = `<section class="lg-card">
    <div class="lg-div">ديفيجن ${side.division}</div>
    <div class="lg-rating"><small>ريتينج</small><b dir="ltr">${side.rating}</b></div>
    <div class="lg-bar"><i style="width:${pi.pct}%"></i></div>
    <div class="lg-line">${pi.line}</div>
    ${lifelineHTML(side)}
    <div class="lg-stats">
      <div><b>${side.wins}</b><small>فوز</small></div>
      <div><b>${side.draws}</b><small>تعادل</small></div>
      <div><b>${side.losses}</b><small>خسارة</small></div>
    </div>
    ${side.form.length ? `<div class="lg-form">${side.form.map(r => `<i class="${r}">${r === "W" ? "ف" : r === "D" ? "ت" : "خ"}</i>`).join("")}</div>` : ""}
  </section>`;
    return `${seasonLine}${endCard}${card}${doneCard}
  ${over ? "" : `<button class="btn w" id="lg-play" type="button">العب</button>`}
  `;
  }

  /* كارت نهاية الموسم: المكافأة والبداية الجديدة */
  function seasonEndHTML(st, se) {
    const pos = tablePosition(st);
    const reward = seasonReward(st);
    return `<section class="lg-card lg-end">
    <b>خلص موسم ${se.index}</b>
    <div class="lg-line">أحسن ديفيجن <b>${st.season.bestDiv}</b>${pos ? ` · ترتيبك <b dir="ltr">#${pos}</b>` : ""}</div>
    <div class="lg-reward">${reward ? "+" + formatCoins(reward) : "—"} 🪙</div>
    <button class="btn w" id="lg-claim" type="button">استلم وابدأ موسم جديد</button>
  </section>`;
  }

  function claimSeason() {
    const st = load();
    if (!EN || !st.season) return;
    const se = EN.seasonInfo(st.season, Date.now());
    if (!se.over || st.season.claimed) return;
    const pos = tablePosition(st);
    const reward = seasonReward(st);
    const bestDiv = st.season.bestDiv;
    st.off = phaseReset(st.off);
    st.season = EN.newSeason(Date.now(), se.index + 1, st.off.division);
    st.season.last = { index: se.index, division: bestDiv, position: pos, reward: reward };
    st.table = null; st.lastTable = null;
    save(st);
    if (reward > 0) grantCoins(reward);
    toast(reward > 0 ? "مكافأة الموسم: +" + formatCoins(reward) + " 🪙" : "موسم جديد بدأ");
    screenLeague(["موسم جديد: ديفيجن " + st.off.division]);
  }

  /* سطر مكافأة آخر الموسم: الباك حسب أعلى قسم + الكوينز + المركز */
  function claimRewardLine(rw) {
    const bits = [];
    if (rw && rw.pack) bits.push(DIV_PACK_LABEL[rw.pack] || "باك");
    const amount = Number(rw && rw.amount) || 0;
    if (amount > 0) bits.push("+" + formatCoins(amount) + " 🪙");
    const rank = Number(rw && rw.rank) || 0;
    if (rank) bits.push("المركز " + rank);
    return bits.length ? bits.join(" · ") : "مكافأة الموسم";
  }

  /* جدول الديفيجن: 11 فريق (أنت + 10)، الترتيب بالنقاط وفرق الأهداف */
  /* ترتيب الديفيجن: لاعبيين حقيقيين بس من السيرفر. فرق الـAI مش بتظهر في أي جدول. */
  function screenTable() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenTable);
    const st = sync().st;
    const se = EN ? EN.seasonInfo(st.season, Date.now()) : null;
    const mine = myIdentity();
    const meId = (function () {
      try { var s = JSON.parse(localStorage.getItem("ggcloud_session_v1") || "null"); return s && s.user_id ? s.user_id : null; } catch (e) { return null; }
    })();
    /* الترتيب العام: كل اللاعبين في جدول واحد، الأعلى ريتينج ديفيجن الأول.
       الاسم من حساب اللاعب على السيرفر (يوزرنيم البروفايل)، والديفيجن جنبه. */
    const paint = function (res, note, loading) {
      const rows = (res && res.rows) || [];
      const reward = res && res.reward;
      const rank = res && res.rank;
      const total = res && res.total;
      const list = rows.filter(Boolean).map(function (row, index) {
        const isMe = row.is_me !== undefined ? !!row.is_me : !!(meId && row.user_id === meId);
        const uname = row.name ? String(row.name) : "";
        const nameHTML = uname
          ? `<b dir="auto">${esc2(uname)}</b>`
          : `<b dir="auto" class="lg-tnoname">بدون اسم</b>`;
        const logo = isMe ? crestHTML(mine, 22) : rivalCrest({ club: uname || "لاعب" }, 22);
        const cls = "lg-trow" + (isMe ? " me" : "");
        const rating = (row.rating === null || row.rating === undefined) ? "—" : String(Number(row.rating));
        const division = (row.division === null || row.division === undefined) ? "—" : String(Number(row.division));
        return `<div class="${cls}">
        <span class="lg-tpos">${index + 1}</span>
        <span class="lg-tteam">${logo}${nameHTML}</span>
        <span class="lg-tnum">${rating}</span>
        <span class="lg-tnum">${division}</span>
      </div>`;
      }).join("");
      /* مكافأة موسم الديفيجن: بتتسجل على السيرفر، والصرف مرة واحدة بزرار */
      const claimBar = reward && !reward.claimed && (Number(reward.amount) > 0 || reward.pack)
        ? `<div class="lg-claim"><div><b>مكافأة موسم الديفيجن</b><small>${claimRewardLine(reward)}</small></div><button class="btn sm" id="dv-claim" type="button">استلم</button></div>`
        : "";
      const seasonLine = rank
        ? `<b>مركزك #${rank} من ${total || rows.length}</b>`
        : (se && !se.over ? `باقي ${se.daysLeft} يوم` : "خلص");
      const seasonLineID = "lg-season-line";
      const bandNote = res && res.band === "from_division_3" ? `<div class="lg-legend">الترتيب من قسم 3 وطالع</div>` : "";
      const body = loading
        ? `<div class="lg-row"><span class="nm">بيتحمّل…</span></div>`
        : (list || `<div class="lg-row"><span class="nm">لسه مفيش لاعبين في الترتيب</span></div>`);
      /* صفّي مثبّت بره الجدول وتحت خالص: بيظهر دايمًا (حتى لو أنا في الليستة فوق)،
         بترتيبي الحقيقي في اللعبة كلها، بنفس الأعمدة، ويفضل ظاهر وهو بيسكرول. */
      const meRow = (res && res.me) || null;
      const pinned = meRow ? `
    <div class="lg-pin">
      <div class="lg-trow me">
        <span class="lg-tpos">${rank || "—"}</span>
        <span class="lg-tteam">${crestHTML(mine, 22)}<b dir="auto">${meRow.name ? esc2(String(meRow.name)) : "بدون اسم"}</b></span>
        <span class="lg-tnum">${(meRow.rating === null || meRow.rating === undefined) ? "—" : String(Number(meRow.rating))}</span>
        <span class="lg-tnum">${(meRow.division === null || meRow.division === undefined) ? "—" : String(Number(meRow.division))}</span>
      </div>
    </div>` : "";
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">الترتيب العام</span></div><button class="btn g sm" id="bk" type="button">رجوع</button></div>
  <div class="lg-wrap">
    <div class="lg-season"><b>موسم ${se ? se.index : 1} · كل اللاعبين</b><span id="${seasonLineID}">${seasonLine}</span></div>
    ${note ? `<div class="lg-note">${esc2(note)}</div>` : ""}
    ${claimBar}
    ${bandNote}
    <div class="lg-thead"><span>#</span><span>اللاعب</span><span>الريت</span><span>الديفيجن</span></div>
    <div class="lg-board">${body}</div>
    ${pinned}
  </div>`;
      const back = document.getElementById("bk");
      if (back) back.onclick = () => navBack(() => screenLeague(null, "off"));
      loadPhase(paintSeasonLine);
      const claimBtn = document.getElementById("dv-claim");
      if (claimBtn) claimBtn.onclick = function () {
        claimBtn.disabled = true;
        claimBtn.textContent = "بنجيب…";
        window.ggDivisionServer.claim().then(function (r2) {
          const amount = Number(r2 && r2.amount) || 0;
          const pack = r2 && r2.pack ? (DIV_PACK_LABEL[r2.pack] || "باك") : "";
          const parts = [];
          if (pack) parts.push(pack);
          if (amount > 0) parts.push("+" + formatCoins(amount) + " 🪙");
          toast(parts.length ? "مكافأة الديفيجن: " + parts.join(" · ") : "مفيش مكافأة مستحقة");
          /* الباك بيتفتح على طول والكارت بيظهر، مش تذكرة سايبة */
          if (r2 && r2.pack && typeof window.ggPacksOpenDivision === "function") {
            window.ggPacksOpenDivision(r2.pack, null, { noRerender: true }).then(function () { screenTable(); });
          } else screenTable();
        }, function () { claimBtn.disabled = false; claimBtn.textContent = "استلم"; toast("المكافأة مش اتاستلمت — جرّب تاني"); });
      };
      /* الباك بييجي من جدول المكافآت (مش من رد الترتيب) — بنحدّث السطر لما يوصل */
      if (claimBtn && reward && !reward.claimed) {
        RPC("gg_division_reward_mine").then(function (rw) {
          const r0 = rw && rw.reward;
          const small = document.querySelector(".lg-claim small");
          if (r0 && small) small.textContent = claimRewardLine(r0);
        }).catch(function () { });
      }
    };
    /* الترتيب من قسم 3 وطالع (eFootball): الدالة بتاعة السيرفر، وبعدها الترتيب القديم كاحتياطي */
    if (loggedIn()) {
      paint(null, null, true);
      RPC("gg_division_leaderboard").then(function (r) {
        if (r && r.status === "ok") return paint(r, null);
        throw new Error("no_band");
      }).catch(function () {
        if (window.ggDivisionServer && window.ggDivisionServer.ready()) {
          window.ggDivisionServer.global().then(function (r) { paint(r, null); }, function () { paint(null, "السيرفر مش متاح دلوقتي"); });
        } else paint(null, "الترتيب بيظهر لما تكون داخل بحسابك");
      });
      return;
    }
    if (window.ggDivisionServer && window.ggDivisionServer.ready()) {
      paint(null, null, true);
      window.ggDivisionServer.global().then(function (r) { paint(r, null); }, function () { paint(null, "السيرفر مش متاح دلوقتي"); });
      return;
    }
    paint(null, "الترتيب بيظهر لما تكون داخل بحسابك");
  }

  /* مستوى الكمبيوتر بيتحط في ليستة مستويات المدرب نفسه، وبعدها بنادي ggCoach.start بنفس الـ id
     من غير أي تعديل في 06b-coach.js. اسم الخصم وريتينجه من جدول الديفيجن. */
  function pushLevel(lv) {
    if (typeof COMPUTER_DIFFICULTIES !== "undefined" && Array.isArray(COMPUTER_DIFFICULTIES)) {
      const i = COMPUTER_DIFFICULTIES.findIndex(x => x.id === lv.id);
      if (i >= 0) COMPUTER_DIFFICULTIES[i] = lv; else COMPUTER_DIFFICULTIES.push(lv);
    }
    return lv;
  }

  /* الديفيجن: الخصم هو نفسه اللي الجدول بيديه للاعب، بس بيتعرض في شاشة «ضد» مش قبلها.
     بحث قصير (٢.٢ ثانية) وبعده شاشة ضد، وفي نفس الوقت بنجيب البذرة من السيرفر لو متاح.
     لو السيرفر وقع: نفس المسار بالظبط بس من غير بذرة، والنتيجة بتتحسب على الجهاز. */
  const DIV_SEARCH_MS = 2200, DIV_VERSUS_MS = 1900;

  function playOffline() {
    if (typeof getClubMatchSetup === "function" && !getClubMatchSetup()) return;
    if (!window.ggCoach || typeof window.ggCoach.start !== "function") return toast("وضع المدرب مش جاهز");
    const st = sync().st;
    if (EN && st.season && EN.seasonInfo(st.season, Date.now()).over && !st.season.claimed) return toast("استلم مكافأة الموسم الأول");
    if (EN && (!st.table || st.table.done)) { st.table = freshTable(st); save(st); }
    let opp = EN && st.table ? EN.opponentOf(st.table) : null;
    const t0 = Date.now();
    let cancelled = false, ticket = null;
    /* جاي من البحث الأونلاين: مفيش شاشة بحث تانية، والخصم يظهر كلاعب */
    const human = OPP_AS_PLAYER; OPP_AS_PLAYER = false;
    if (!human) divisionSearchScreen(function () { cancelled = true; screenLeague(); });
    const showVersus = function () {
      if (cancelled) return;
      const left = human ? 0 : Math.max(0, DIV_SEARCH_MS - (Date.now() - t0));
      setTimeout(function () {
        if (cancelled) return;
        if (human) opp = asHumanOpponent(opp, st.off.rating);
        divisionVersusScreen(opp, function () {
          if (cancelled) return;
          if (ticket && ticket.seed) { window.__ggSeasonSeed = (ticket.seed >>> 0); window.__ggDivisionMatch = true; }
          playOfflineLocal(opp, human);
        });
      }, left);
    };
    /* تاب «AI عادي» ملوش دعوة بالسيرفر خالص. الخصم البديل في البحث الأونلاين (human)
       بيتحسب زي أي ماتش أونلاين: بياخد خصم من السيرفر ونتيجته بتتسجل. */
    if (human && window.ggDivisionServer && window.ggDivisionServer.ready()) {
      window.ggDivisionServer.play("ai").then(function (t) {
        ticket = t; DIV_OPP = (t && t.opp) || null;
        opp = divisionOpponent(t) || opp;
        showVersus();
      }, function () { showVersus(); });
    } else {
      showVersus();
    }
  }

  /* الخصم بالريتينج: السيرفر بيرجّع أقرب لاعب حقيقي في ديفيجنك (أو بوت بنفس الريتينج لو مفيش حد قريب).
     البوت مش بيدخل أي جدول — هو بس اللي بيلعب قصادك. */
  function divisionOpponent(t) {
    if (!t) return null;
    const rating = Number(t.oppRating) || null;
    if (t.oppId) {
      return { id: t.oppId, name: t.oppName ? String(t.oppName) : null, club: t.oppTeam || null, rating: rating, real: true };
    }
    /* بوت: مفيش هوية نادي حقيقي — شعار محايد باسم اللاعب، ومش بيدخل أي جدول */
    return { id: null, name: null, club: null, rating: rating, real: false };
  }

  /* الخصم البديل بيظهر كلاعب حقيقي: اسم لاعب عادي + نادي حقيقي + ريتينجه.
     الاسم بيتولّد مرة واحدة للماتش ويمشي معاه في شاشة «ضد» والنتيجة. */
  const HUMAN_FIRST = ["كريم", "أحمد", "محمود", "يوسف", "عمر", "زياد", "مصطفى", "مروان", "سيف", "حاتم", "شريف", "إسلام", "أدهم", "عمرو", "حسام", "نادر", "بلال", "خالد", "رامي", "وليد"];
  const HUMAN_LAST = ["مصطفى", "سامي", "عادل", "حسن", "فتحي", "شعبان", "الليثي", "منصور", "سليم", "الشريف", "نبيل", "عبدالله", "رمضان", "جابر", "زكي", "طلعت", "فؤاد", "سعيد"];
  function humanName() {
    const a = HUMAN_FIRST[Math.floor(Math.random() * HUMAN_FIRST.length)];
    const rest = HUMAN_LAST.filter(n => n !== a);
    return a + " " + rest[Math.floor(Math.random() * rest.length)];
  }
  function asHumanOpponent(opp, myRating) {
    if (!opp || opp.name) return opp;
    /* المطابقة بالريتينج: الخصم جوه نفس بوابة اللاعبين الحقيقيين (±150) */
    const base = Number(myRating) || 1000;
    let rating = Number(opp.rating) || base;
    if (Math.abs(rating - base) > 150) {
      const step = 40 + Math.floor(Math.random() * 105);
      rating = base + (rating > base ? step : -step);
    }
    const out = Object.assign({}, opp, { rating: rating, name: humanName(), human: true });
    /* فرقة الخصم بتتبني من الريتينج نفسه (opponentLevel → teamTarget) زي أي ماتش
       لييج، فبنشيل أي قوة فريق جاهزة جاية مع الخصم عشان ما تتحسبش مكانه */
    delete out.strength;
    return out;
  }

  /* اسم الخصم: اسم اللاعب من حسابه لو موجود، وإلا fallback واضح — من غير أي اسم مولّد */
  function opponentLabel(opp) {
    if (!opp) return "الخصم";
    if (opp.name) return opp.name;
    if (opp.real) return "لاعب بدون اسم";
    return opp.club || "خصم كمبيوتر";
  }
  /* السطر الصغير تحت الاسم: نادي اللاعب، أو إنه كمبيوتر */
  function opponentSub(opp) {
    if (!opp) return "";
    if (opp.human) return opp.club || "";
    if (!opp.real) return "خصم كمبيوتر";
    return opp.club || "";
  }

  function divisionSearchScreen(onCancel) {
    injectStyle();
    app.innerHTML = `
  <div class="dv-wrap">
    <div class="dv-search">
      <div class="dv-spin"></div>
      <b>بندور على خصم في ديفيجنك…</b>
      <small>ثانيتين</small>
    </div>
    <button class="btn g" id="dv-cancel" type="button">إلغاء</button>
  </div>`;
    const b = document.getElementById("dv-cancel");
    if (b) b.onclick = onCancel;
  }

  /* قوة الفريق: متوسط تقييم التشكيلة الأساسية — نفس الرقم اللي اللاعب شايفه في فريقي */
  function divisionPower() {
    try {
      const club = (typeof guestProgress !== "undefined" && guestProgress && guestProgress.club) || null;
      const names = club && Array.isArray(club.starters) ? club.starters.slice(0, 11) : [];
      const rs = names.map(function (n) { const p = typeof findPlayer === "function" ? findPlayer(n) : null; return p && p.r ? p.r : 0; }).filter(Boolean);
      return rs.length ? Math.round(rs.reduce(function (a, b) { return a + b; }, 0) / rs.length) : null;
    } catch (e) { return null; }
  }

  function divisionVersusScreen(opp, onGo) {
    injectStyle();
    const mine = myIdentity();
    const myClub = (mine && (mine.club || mine.name)) || "فريقي";
    const myPower = divisionPower();
    const oppName = opponentLabel(opp);
    const oppSub = opponentSub(opp);
    const oppPower = opp && opp.rating && EN && typeof EN.teamTarget === "function"
      ? EN.teamTarget(Number(opp.rating))
      : (opp && opp.strength ? Math.round(Number(opp.strength)) : null);
    app.innerHTML = `
  <div class="dv-wrap">
    <div class="dv-vs">
      <div class="dv-side">
        <div class="dv-crest">${crestHTML(mine, 62)}</div>
        <b>${esc2(myClub)}</b>
        <small>القوة</small><em dir="ltr">${myPower || "—"}</em>
      </div>
      <div class="dv-mid">ضد</div>
      <div class="dv-side">
        <div class="dv-crest">${rivalCrest(opp || {}, 62)}</div>
        <b>${esc2(oppName)}</b>
        ${oppSub ? `<small class="dv-sub">${esc2(oppSub)}</small>` : ""}
        <small>القوة</small><em dir="ltr">${oppPower || "—"}</em>
      </div>
    </div>
    <button class="btn w" id="dv-go" type="button">ابدأ الماتش</button>
  </div>`;
    let done = false;
    const go = function () { if (done) return; done = true; onGo(); };
    const b = document.getElementById("dv-go");
    if (b) b.onclick = go;
    setTimeout(go, DIV_VERSUS_MS);
  }

  function playOfflineLocal(chosen, countsAsOnline) {
    /* كل ماتش ديفيجن لازم يعدي على الاختيار وشاشة «ضد»؛ مفيش دخول مباشر من غير خصم مختار */
    if (!chosen) return screenLeague();
    if (typeof getClubMatchSetup === "function" && !getClubMatchSetup()) return;
    if (!window.ggCoach || typeof window.ggCoach.start !== "function") return toast("وضع المدرب مش جاهز");
    const st = sync().st;
    if (EN && st.season && EN.seasonInfo(st.season, Date.now()).over && !st.season.claimed) return toast("استلم مكافأة الموسم الأول");
    /* الجدول خلص (10 ماتشات): جدول جديد بنفس الديفيجن */
    if (EN && (!st.table || st.table.done)) { st.table = freshTable(st); save(st); }
    const opp = chosen;
    const lv = pushLevel(opp ? EN.opponentLevel(opp) : computerLevel(st.off.division));
    /* ماتش البحث الأونلاين (حتى لو طلع بوت) بيتحسب زي أي ماتش أونلاين: pending + خسارة لو خرج.
       تاب «AI عادي» مالوش pending ولا أي أثر. */
    if (countsAsOnline) { st.pending = { ts: Date.now(), oppRating: st.off.rating, mode: "off" }; save(st); }
    LEAVING = false;
    MATCH = { mode: "off", aiOnly: !countsAsOnline, asOnline: !!countsAsOnline, oppRating: st.off.rating, done: false, at: Date.now(), opp: opp ? (opp.name || opp.club || "") : "", tactics0: null };
    /* خصم السيرفر بالظبط: نفس اللاعيبة والخطة والمدرب اللي الإعادة هتلعب بيهم */
    const oppTeam = DIV_OPP && typeof window.ggOpponentFromPreview === "function"
      ? window.ggOpponentFromPreview(DIV_OPP, { level: lv })
      : null;
    const coachState = window.ggCoach && window.ggCoach.state;
    if (oppTeam && coachState) { coachState.preOpp = oppTeam; coachState.preOppLevel = lv.id; }
    DIV_OPP = null;
    guardExit();
    /* بنمرر نادي الخصم من جدول الليج عشان شعاره واسمه يبانوا في شاشة المباراة */
    window.ggCoach.start(lv.id, null, opp ? { name: opponentLabel(opp), club: opp.club || opponentLabel(opp) } : null);
  }

  /* صف السيرفر هو الحقيقة: بنعيد كتابة أرقام الديفيجن المحلية عليه بعد ما يرجع */
  function reconcileDivisionRow(row) {
    const st = load();
    if (!st || !st.off) return;
    st.off.rating = Number(row.rating) || st.off.rating;
    st.off.division = Number(row.division) || st.off.division;
    st.off.played = Number(row.played) || 0;
    st.off.wins = Number(row.w) || 0;
    st.off.draws = Number(row.d) || 0;
    st.off.losses = Number(row.l) || 0;
    st.off.gf = Number(row.gf) || 0;
    st.off.ga = Number(row.ga) || 0;
    save(st);
  }

  /* شاشة النتيجة بتاعت المدرب: بنلقطها ونحسب نتيجة الليج عليها */
  function applyLeagueResult() {
    if (!MATCH || MATCH.done) return false;
    const cg = CGS();
    if (!cg || cg.live) return false;
    const box = document.querySelector(".ggm-result");
    if (!box) return false;
    const gf = Number(cg.scoreMe || 0), ga = Number(cg.scoreOpp || 0);
    MATCH.done = true;
    const info = MATCH.mode === "on"
      ? finishOnline({ matchId: MATCH.matchId, my: gf, opp: ga, seed: cg.seed })
      : (MATCH.aiOnly ? finishAi({ gf: gf, ga: ga }) : finish({ gf: gf, ga: ga, oppRating: MATCH.oppRating }));
    /* ماتش البحث الأونلاين (حتى لو الخصم طلع بوت): بنسجل آخر نتيجة عشان تبان في تاب الأونلاين
       ومتضيعش على اللاعب في تاب تاني */
    if (!MATCH.aiOnly && MATCH.mode !== "on") rememberLastMatch({ res: info.res, gf: gf, ga: ga, delta: info.delta, change: info.change });
    /* الديفيجن على السيرفر: بنبعت النتيجة، والسيرفر هو اللي بيحسب الجدول والريتينج.
       لو النداء فشل، الحساب المحلي اللي فوق بيفضل زي ما هو ومفيش شاشة بتقف.
       تاب «AI عادي» مستثنى: مفيش أي إرسال ومفيش أي تغيير. */
    if (!MATCH.aiOnly && MATCH.mode !== "on" && window.ggDivisionServer && window.ggDivisionServer.ready()) {
      const club = (typeof guestProgress !== "undefined" && guestProgress && guestProgress.club) || null;
      /* التشكيلة اللي لعبت فعلاً هي الأصح (لو الماتش اتعمل بتشكيلة مؤقتة)؛ بعدها تشكيلة النادي */
      const played = cg && Array.isArray(cg.names) ? cg.names.filter(Boolean) : [];
      const xi = played.length === 11 ? played.slice(0, 11)
        : (club && Array.isArray(club.starters) ? club.starters.slice(0, 11) : []);
      /* لقطة بداية الماتش من المدرب (نفس الدالة المستخدمة في الموسم والكؤوس). لو ناقصة
         منبعتش setup خالص، والسيرفر يفضل على الإعادة القديمة. */
      const setup = typeof window.ggMatchSetup === "function" ? window.ggMatchSetup() : null;
      if (xi.length === 11) {
        window.ggDivisionServer.finish({ xi: xi, formation: (cg && cg.formation) || (club && club.formation) || "4-3-3", tactics: (MATCH && MATCH.tactics0) || null, setup: setup })
          .then(function (res) { if (res && res.row) reconcileDivisionRow(res.row); },
            function () { toast("النتيجة مش اتسجلت على السيرفر — الجولة محسوبة على الجهاز"); });
      }
    }
    decorate(document.getElementById("app") || document.body, info);
    const again = document.getElementById("ggm-again");
    if (again) {
      const mode = MATCH.mode;
      const backOnline = !!(MATCH && (MATCH.mode === "on" || MATCH.asOnline));
      again.textContent = "رجوع للّيج";
      again.onclick = () => {
        MATCH = null; LEAVING = true;
        const home = document.getElementById("ggm-home");
        if (home) home.click(); else if (window.screenHome) window.screenHome();
        setTimeout(() => { LEAVING = false; screenLeague(null, backOnline ? "on" : undefined); }, 30);
      };
    }
    return true;
  }

  /* الخروج من الماتش: المدرب بيسأل "تترك المباراة؟" — لو قال أيوه بنحسبها خسارة على طول */
  function guardExit() {
    if (!window.__lgClickGuard) {
      window.__lgClickGuard = true;
      document.addEventListener("click", function (e) {
        const t = e.target && e.target.closest ? e.target.closest("#ggm-exit, #ggm-pause-exit") : null;
        if (t) {
          if (MATCH && MATCH.mode === "on" && !MATCH.done) LEAVING = true;
          return;
        }
        /* التكتيك اللي الماتش بيبدأ بيه: السيرفر بيعيد بيه عشان النتيجة تطلع واحدة */
        const go = e.target && e.target.closest ? e.target.closest("#ggm-tactic-start") : null;
        if (go && MATCH && !MATCH.done) {
          const cg = CGS();
          MATCH.tactics0 = (cg && cg.tactics) ? cg.tactics : null;
        }
      }, true);
    }
    if (window.confirm && window.confirm.__lgGuard) return;
    const real = window.confirm;
    const wrapped = function (q) {
      if (MATCH && !MATCH.done && MATCH.mode === "off" && !MATCH.aiOnly && typeof q === "string" && /ترك المباراة/.test(q)) {
        const ok = real.call(window, "لو سبت المباراة هتتحسب خسارة. تكمل الانسحاب؟");
        if (ok) { MATCH.done = true; forfeit({ oppRating: MATCH.oppRating }); toast("المباراة اتحسبت خسارة"); }
        return ok;
      }
      return real.apply(window, arguments);
    };
    wrapped.__lgGuard = true;
    window.confirm = wrapped;
  }

  /* جاهز أوتوماتيك في ماتش الليج الأونلاين (شاشة التشكيلة بتظهر لثانية وبعدها بنكمّل) */
  function autoReady(tries) {
    tries = tries || 0;
    if (!MATCH || MATCH.mode !== "on" || MATCH.done || tries > 40) return;
    const btn = document.getElementById("ggm-tactic-start");
    if (btn) { btn.click(); return; }
    setTimeout(() => autoReady(tries + 1), 250);
  }

  /* كل الربط اللي الليج محتاجه من غير ما نلمس 06b-coach.js */
  function installHooks() {
    guardExit();
    const coach = window.ggCoach;
    if (!coach || coach.__lgHooked) return;
    coach.__lgHooked = true;
    if (typeof coach.onNetClosed === "function") {
      const origClosed = coach.onNetClosed;
      coach.onNetClosed = function () {
        /* لازم تكون ماتش اتقفل فعلًا (matchId) عشان مايتحسبش فوز انسحاب لبحة بحث
           ما بقتش ماتش. الانسحاب في نص الماتش لسه بيتحسب فوز. */
        if (!LEAVING && MATCH && MATCH.mode === "on" && !MATCH.done && MATCH.matchId) {
          const cg = CGS() || {};
          const snap = { matchId: MATCH.matchId, my: Number(cg.scoreMe || 0), opp: Number(cg.scoreOpp || 0), seed: cg.seed };
          MATCH.done = true;
          const out = origClosed.apply(this, arguments);
          forfeitWin(snap);
          toast("الخصم انسحب، المباراة اتحسبتلك فوز");
          screenLeague(null, "on");
          return out;
        }
        LEAVING = false;
        return origClosed.apply(this, arguments);
      };
    }
    if (typeof coach.onNet === "function") {
      const origNet = coach.onNet;
      coach.onNet = function (d) {
        if (d && d.t === "coach-link" && MATCH && MATCH.mode === "on" && !MATCH.done) {
          LEAVING = false;
          const out = origNet.apply(this, arguments);
          setTimeout(() => autoReady(0), 250);
          return out;
        }
        return origNet.apply(this, arguments);
      };
    }
    if (!window.__lgObserver && typeof MutationObserver === "function") {
      const app0 = document.getElementById("app");
      if (app0) {
        window.__lgObserver = new MutationObserver(() => { if (MATCH && !MATCH.done) applyLeagueResult(); });
        window.__lgObserver.observe(app0, { childList: true, subtree: true });
      }
    }
  }

  /* شاشة النتيجة بتاعت وضع المدرب: بنضيف عليها كارت الريتينج والديفيجن */
  /* شريحة صغيرة جنب كلمة فوز/تعادل/خسارة: +16 وسهم لو اتغير الديفيجن */
  function chipsHTML(delta, change, division) {
    delta = Number(delta || 0);
    return `<i class="lg-chip ${delta >= 0 ? "p" : "n"}" dir="ltr">${delta >= 0 ? "+" : ""}${delta}</i>` +
      (change ? `<i class="lg-chip ${change === "promoted" ? "p" : "n"}">${change === "promoted" ? "▲" : "▼"} ${division}</i>` : "");
  }
  function decorate(root, info) {
    injectStyle();
    const head = root.querySelector(".ggm-result small");
    if (head) head.textContent = "نهاية المباراة · " + (MATCH && MATCH.opp ? MATCH.opp : "الليج");
    const word = root.querySelector(".ggm-result > b");
    if (!word) return;
    const holder = document.createElement("span");
    holder.className = "lg-chips";
    if (info.online) { holder.id = "lg-online-card"; holder.innerHTML = `<i class="lg-chip w">…</i>`; }
    else holder.innerHTML = chipsHTML(info.delta, info.change, info.side.division);
    word.appendChild(holder);
  }


  /* ================= الأونلاين ================= */
  const RPC = (name, body) => (window.ggCloud && typeof window.ggCloud.rpc === "function")
    ? window.ggCloud.rpc(name, body || {})
    : Promise.reject(new Error("no_cloud"));
  const loggedIn = () => !!(window.ggCloud && typeof window.ggCloud.session === "function" && window.ggCloud.session());
  const myUsername = () => { try { const s = window.ggCloud.session(); return String((s && (s.username || (s.user && s.user.username))) || "").toLowerCase(); } catch (e) { return ""; } };
  const CGS = () => window.ggCoach && window.ggCoach.state;
  const SEARCH_MAX_MS = 60000, TICK_MS = 4000, CONNECT_MS = 25000;
  /* مفيش لاعب تاني متاح: بنستنى ده وبعدها بندخل ماتش عادي ضد خصم قريب من ريتينجك
     من غير ما اللاعب يعرف إن الخصم مش بشر */
  const SEARCH_FALLBACK_MS = 8000;
  let SEARCH = null;
  /* الماتش الجاي بيتلعب كأن الخصم لاعب حقيقي (بيتحدد من البحث الأونلاين) */
  let OPP_AS_PLAYER = false;

  function sideFromServer(r) {
    return { division: r.division, rating: r.my_rating !== undefined ? r.my_rating : r.rating, round_matches: r.round_matches, round_points: r.round_points, stay_at: r.stay_at, need_points: r.need_points,
      next_at: r.next_at, next_division: r.next_division, rating_to_next: r.rating_to_next, band_from: r.band_from };
  }
  function rememberOnline(r) {
    const st = load();
    st.on = { rating: r.my_rating !== undefined ? r.my_rating : r.rating, division: r.division, round_matches: r.round_matches, round_points: r.round_points, best_division: r.best_division, rank: r.rank, at: Date.now(),
      next_at: r.next_at, next_division: r.next_division, rating_to_next: r.rating_to_next, band_from: r.band_from };
    save(st);
  }
  /* آخر نتيجة ماتش أونلاين (أو بديله) عشان تتعرض في تاب الأونلاين */
  function rememberLastMatch(r) {
    if (!r) return;
    const st = load();
    st.onLast = { res: r.res, gf: r.gf, ga: r.ga, delta: Number(r.delta) || 0, change: r.change || null, at: Date.now() };
    save(st);
  }
  function lastMatchHTML() {
    const st = load();
    const m = st.onLast;
    if (!m) return "";
    const word = m.res === "W" ? "فوز" : m.res === "D" ? "تعادل" : "خسارة";
    const d = m.delta > 0 ? "+" + m.delta : String(m.delta);
    return `<div class="lg-note">آخر ماتش: ${word} <b dir="ltr">${m.gf}-${m.ga}</b> · ريتينج <b dir="ltr">${d}</b></div>`;
  }

  function errText(err) {
    const m = String((err && err.message) || err || "");
    if (m === "no_cloud" || m === "needs_relogin" || /no_auth|JWT|401/.test(m)) return "سجّل دخول تاني من حسابي الأول";
    if (/league_|function|schema cache|404/.test(m)) return "السيرفر لسه مش جاهز للّيج (شغّل ملف SQL)";
    return "مشكلة في الاتصال بالسيرفر";
  }

  function screenOnlineTab(notes) {
    const st = load();
    const cached = st.on;
    const paint = (r, msg) => {
      if (!document.getElementById("lg-online-slot")) return;
      const card = r ? (() => {
        const side = sideFromServer(r), pi = progressInfo(side);
        return `<section class="lg-card">
    <div class="lg-div">ديفيجن ${side.division}</div>
    <div class="lg-rating"><small>ريتينج</small><b dir="ltr">${side.rating}</b>${r.rank ? `<small>#${r.rank}</small>` : ""}</div>
    <div class="lg-bar"><i style="width:${pi.pct}%"></i></div>
    <div class="lg-line">${pi.line}</div>
    ${lifelineHTML(side)}
    <div class="lg-stats">
      <div><b>${r.wins || 0}</b><small>فوز</small></div>
      <div><b>${r.draws || 0}</b><small>تعادل</small></div>
      <div><b>${r.losses || 0}</b><small>خسارة</small></div>
    </div>
  </section>`; })() : `<section class="lg-card lg-soon"><b>${esc2(msg || "…")}</b></section>`;
      document.getElementById("lg-online-slot").innerHTML = card;
      const searchBtn = document.getElementById("lg-search");
      if (searchBtn) searchBtn.disabled = !r;
    };
    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">الليج</span></div><button class="btn g sm" id="bk" type="button">رجوع</button></div>
  <div class="lg-wrap">
    ${(notes || []).length ? `<div class="lg-note">${notes.map(esc2).join("<br>")}</div>` : ""}
    ${lastMatchHTML()}
    <div class="lg-tabs"><button type="button" data-lg-tab="off">AI</button><button type="button" data-lg-tab="on" class="on">أونلاين</button></div>
    <div id="lg-online-slot"></div>
    <button class="btn w" id="lg-search" type="button">العب</button>
    <button class="btn g" id="lg-board" type="button">الترتيب</button>
  </div>`;
    document.getElementById("bk").onclick = () => navBack(screenModes);
    app.querySelectorAll("[data-lg-tab]").forEach(b => { b.onclick = () => { tab = b.dataset.lgTab; screenLeague(); }; });
    document.getElementById("lg-search").onclick = searchOnline;
    document.getElementById("lg-board").onclick = screenTable;
    if (!loggedIn()) {
      paint(null, "سجّل دخول من حسابي");
      return;
    }
    /* مفيش رسم من الكاش: الكارت بيترسم من رد السيرفر بس عشان الأرقام متبقاش قديمة */
    paint(null, "…");
    retryReport();
    RPC("league_my_status").then(r => {
      if (!r || r.status !== "ok") return paint(null, "مشكلة في تحميل الليج");
      rememberOnline(r);
      paint(r);
    }).catch(err => { if (!cached) paint(null, errText(err)); else toast(errText(err)); });
  }

  function screenBoard() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenBoard, "league-board");
    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">ترتيب الموسم</span></div><button class="btn g sm" id="bk" type="button">رجوع</button></div>
  <div class="lg-wrap"><div id="lg-board-slot" class="lg-card lg-soon"><b>…</b></div></div>`;
    document.getElementById("bk").onclick = () => navBack(() => screenLeague(null, "on"));
    RPC("league_leaderboard", { p_limit: 50 }).then(rows => {
      const slot = document.getElementById("lg-board-slot");
      if (!slot) return;
      rows = Array.isArray(rows) ? rows : [];
      const me = myUsername();
      slot.className = "lg-board";
      slot.innerHTML = rows.length ? rows.map(r => `<div class="lg-row${r.rank <= 10 ? " top" : ""}${me && String(r.username || "").toLowerCase() === me ? " me" : ""}">
        <b>#${r.rank}</b><span class="nm" dir="auto">${esc2(r.username || "—")}</span><span>د${r.division}</span><span dir="ltr">${r.rating}</span><small>${r.wins}-${r.draws}-${r.losses}</small></div>`).join("")
        : `<b>فاضي</b>`;
    }).catch(err => {
      const slot = document.getElementById("lg-board-slot");
      if (slot) slot.innerHTML = `<b>${esc2(errText(err))}</b>`;
    });
  }

  function stopSearch() {
    if (!SEARCH) return;
    clearInterval(SEARCH.iv); clearInterval(SEARCH.ui); clearTimeout(SEARCH.connT); clearTimeout(SEARCH.fb);
    SEARCH.dead = true;
    SEARCH = null;
  }

  function searchUI(title, sub) {
    app.innerHTML = `<div class="center" id="lg-s-screen" style="padding-top:40px"><div class="spin"></div>
      <h2 style="font-size:20px;font-weight:900">${esc2(title)}</h2>
      ${sub ? `<p class="mu" style="font-size:13.5px;margin-top:8px" id="lg-s-sub">${esc2(sub)}</p>` : ""}</div>`;
  }

  /* البوابة بتتوسّع وهو مستني: 150، وكل 10 ثواني +50 لحد 500 */
  const ONLINE_WINDOW_START = 150, ONLINE_WINDOW_STEP = 50, ONLINE_WINDOW_MAX = 500, ONLINE_WINDOW_EVERY = 10000;
  function onlineWindow(me) {
    const waited = Math.max(0, Date.now() - me.t0);
    return Math.min(ONLINE_WINDOW_MAX, ONLINE_WINDOW_START + Math.floor(waited / ONLINE_WINDOW_EVERY) * ONLINE_WINDOW_STEP);
  }

  function cancelSearch(msg) {
    const had = !!SEARCH;
    stopSearch();
    try { RPC("league_leave_queue").catch(() => { }); } catch (e) { }
    try { killNet(); resetOpponent(); } catch (e) { }
    LEAVING = true;
    if (MATCH && !MATCH.done) MATCH = null;
    const cg = CGS(); if (cg) { cg.online = false; cg.guest = false; }
    if (msg) toast(msg);
    /* لو اللاعب ساب شاشة البحث من زرار الرجوع، مفيش داعي نرجّعه للّيج بالعافية */
    if (searchOnScreen() && !matchRunning()) screenLeague(null, "on");
    return had;
  }

  /* الشاشة الحالية هي شاشة البحث؟ */
  function searchOnScreen() {
    return !!(document.getElementById("lg-s-screen") || document.getElementById("lg-s-sub") || document.getElementById("lg-s-x"));
  }

  /* فيه ماتش شغال دلوقتي في أي مود؟ (البحث الأونلاين نفسه مش ماتش) */
  function matchRunning() {
    const cg = CGS();
    return !!(cg && cg.live);
  }

  /* تنظيف صامت: بنقفل البحث من غير ما نغيّر الشاشة اللي اللاعب واقف عليها */
  function abortSearch() {
    const had = !!SEARCH;
    stopSearch();
    try { RPC("league_leave_queue").catch(() => { }); } catch (e) { }
    try { killNet(); resetOpponent(); } catch (e) { }
    if (MATCH && MATCH.mode === "on" && !MATCH.done) MATCH = null;
    const cg = CGS(); if (cg) { cg.online = false; cg.guest = false; }
    LEAVING = false;
    return had;
  }

  /* مفيش لاعب تاني متاح: بنسيب الطابور بهدوء وندخل ماتش عادي ضد خصم
     قريب من ريتينجك. الخصم بيظهر كلاعب حقيقي، ومفيش أي كلام إنه كمبيوتر. */
  function silentMatch(me) {
    if (!me || SEARCH !== me || me.dead || me.matched) return;
    me.dead = true;
    abortSearch();
    OPP_AS_PLAYER = true;
    playOffline();
  }

  function searchOnline() {
    if (!loggedIn()) return toast("سجّل دخول من حسابي الأول");
    if (typeof getClubMatchSetup === "function" && !getClubMatchSetup()) return;
    if (typeof Peer === "undefined") return toast("مكتبة الاتصال لسه بتحمّل، جرّب تاني");
    stopSearch();
    const cg = CGS();
    const code = newRoomCode();
    const peerId = roomPeerId(code, "coach");
    const onl = { matchId: null, opp: null, at: Date.now() };
    LEAVING = false;
    MATCH = { mode: "on", matchId: null, done: false, at: Date.now() };
    cg.online = false; cg.guest = false;
    SEARCH = { code, peerId, t0: Date.now(), busy: false, matched: false, onl, fb: 0 };
    const me = SEARCH;
    searchUI("بندور على لاعب");
    /* انتظار قصير: لو مفيش لاعب تاني، بنكمّل ماتش عادي ضد خصم شبه ريتينجك */
    me.fb = setTimeout(() => silentMatch(me), SEARCH_FALLBACK_MS);
    resetOpponent(); killNet();
    activeRoomType = "coach";
    /* نفس إعدادات الاتصال بتاعة باقي المودات (STUN + TURN). قبل كده المضيف
       كان بيعتمد على إعداد PeerJS الافتراضي بس، من غير TURN بتاعنا. */
    peerOptions("league").then(options => {
      if (SEARCH !== me) return;
      try { peer = new Peer(peerId, options); } catch (e) { return cancelSearch("مشكلة في الاتصال"); }
      wireLeaguePeer(me);
    }).catch(() => { if (SEARCH === me) cancelSearch("مشكلة في الاتصال"); });
  }

  function wireLeaguePeer(me) {
    peer.on("connection", c => {
      if (me.dead || conn) { try { c.close(); } catch (e) { } return; }
      conn = c; link(true, "coach");
      lookupMatch(me);
    });
    peer.on("error", () => {
      if (me.dead || me.matched) return;
      if (matchRunning()) abortSearch(); else cancelSearch("مشكلة في الاتصال");
    });
    peer.on("open", () => {
      if (me.dead) return;
      tick(me);
      me.iv = setInterval(() => tick(me), TICK_MS);
    });
  }

  function lookupMatch(me) {
    if (me.onl.matchId) return;
    RPC("league_poll_queue").then(r => { if (r && r.status === "matched") adopt(me, r); }).catch(() => { });
  }

  function adopt(me, r) {
    me.onl.matchId = r.match_id; me.onl.opp = r.opponent_username || null;
    if (MATCH && MATCH.mode === "on" && !MATCH.done) MATCH.matchId = r.match_id;
  }

  function tick(me) {
    if (me.dead || me.busy) return;
    const cg = CGS();
    if (cg && cg.online) { clearInterval(me.iv); return; }
    /* اللاعب دخل ماتش تاني (ديفيجن/موسم/كأس): البحث القديم يتقفل فورًا */
    if (matchRunning()) { abortSearch(); return; }
    if (!me.matched && Date.now() - me.t0 > SEARCH_MAX_MS) return silentMatch(me);
    me.busy = true;
    RPC("league_join_queue", { p_peer_id: me.peerId, p_room_code: me.code, p_window: onlineWindow(me) }).then(r => {
      me.busy = false;
      if (me.dead || !r) return;
      if (r.status === "no_opponent") return;
      if (r.status !== "matched") return;
      adopt(me, r);
      if (me.matched) return;
      if (matchRunning()) { abortSearch(); return; }
      me.matched = true;
      clearInterval(me.iv);
      searchUI("لاقينا لاعب", r.opponent_username || "");
      me.connT = setTimeout(() => {
        if (me.dead) return;
        const c = CGS();
        if (c && c.online) { stopSearch(); return; }
        if (matchRunning()) { abortSearch(); return; }
        cancelSearch("الخصم مجاش، جرّب تاني");
      }, CONNECT_MS);
      if (r.role === "guest") joinRoom(r.room_code, "coach");
    }).catch(err => {
      me.busy = false;
      if (me.dead) return;
      cancelSearch(errText(err));
    });
  }

  /* ---------- نتيجة الأونلاين: الجهازين بيبعتوا نفس النتيجة، والسيرفر هو اللي يحسب ---------- */
  function paintReport(html) {
    const n = document.getElementById("lg-online-card");
    if (n) n.innerHTML = html;
  }

  let reportTimer = null;
  function sendReport(rep, tries) {
    clearTimeout(reportTimer);
    RPC("league_report_result", { p_match_id: rep.match_id, p_my_goals: rep.my, p_opp_goals: rep.opp, p_seed: rep.seed, p_forfeit: !!rep.forfeit }).then(r => {
      if (!r) throw new Error("empty");
      if (r.status === "waiting") {
        paintReport(`<i class="lg-chip w">…</i>`);
        if (tries < 40) reportTimer = setTimeout(() => sendReport(rep, tries + 1), 6000);
        return;
      }
      const st = load(); st.onReport = null; save(st);
      if (r.status === "final") {
        rememberOnline(r);
        if (!document.getElementById("lg-online-card")) toast((r.forfeit ? "الخصم انسحب · " : "") + (r.my_delta >= 0 ? "+" : "") + r.my_delta + " ريتينج");
        paintReport(chipsHTML(r.my_delta, r.change, r.division));
      } else if (r.status === "mismatch") {
        paintReport(`<i class="lg-chip n">—</i>`);
        toast("النتيجة اتلغت: الجهازين مختلفين");
      } else if (r.status === "report_locked") {
        paintReport(`<i class="lg-chip n">—</i>`);
        toast("تم تثبيت تقريرك الأول، ومش مسموح تغييره");
      } else if (r.status === "void") {
        paintReport(`<i class="lg-chip n">—</i>`);
        toast("المباراة اتلغت لعدم اكتمال تأكيد النتيجة");
      } else {
        paintReport(`<i class="lg-chip n">—</i>`);
        toast("المباراة مش مسجلة");
      }
    }).catch(err => {
      if (tries < 40 && !/bad_input|unknown/.test(String(err && err.message))) {
        paintReport(`<i class="lg-chip w">…</i>`);
        reportTimer = setTimeout(() => sendReport(rep, tries + 1), 8000);
      } else { paintReport(`<i class="lg-chip n">—</i>`); toast(errText(err)); }
    });
  }
  function startReport(info) {
    const onl = MATCH || {};
    const rep = { match_id: info.matchId || onl.matchId || null, my: info.my, opp: info.opp, seed: info.seed, forfeit: !!info.forfeit };
    const go = () => {
      if (!rep.match_id) { paintReport(`<i class="lg-chip n">—</i>`); toast("المباراة مش مسجلة"); return; }
      const st = load(); st.onReport = rep; save(st);
      sendReport(rep, 0);
    };
    if (rep.match_id) return go();
    /* ممكن الـ id يوصل متأخر */
    RPC("league_poll_queue").then(r => { if (r && r.status === "matched") rep.match_id = r.match_id; go(); }).catch(go);
  }
  function retryReport() {
    const st = load();
    if (st.onReport && st.onReport.match_id) sendReport(st.onReport, 20);
  }
  function finishOnline(info) {
    startReport(info);
    return { online: true, pending: true };
  }
  function forfeitWin(info) {
    startReport(Object.assign({}, info, { forfeit: true }));
  }

  window.ggLeague = { open: which => screenLeague(null, which === "on" ? "on" : "off"), abort: abortSearch,
    /* بينده من startMatch في 06b-coach.js: أي ماتش جديد بيقفل أي بحث أونلاين لسه شغال */
    abortIfSearching: () => { if (SEARCH && !SEARCH.matched) abortSearch(); }, finish, finishOnline, forfeitWin, forfeit, decorate, core: Core, season: EN, load, sync, play: playOffline, table: screenTable, hooks: installHooks };
  try { installHooks(); } catch (e) { }
})();
