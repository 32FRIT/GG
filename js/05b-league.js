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
    /* ديفيجن 6 لـ 4 بس فيها نزول: أقل من REMAIN_AT بعد 10 مباريات */
    REMAIN_AT: { 6: 10, 5: 10, 4: 10 },
    /* ديفيجن 3 لـ 1 بالريتينج */
    UP_RATING: { 3: 1300, 2: 1500 },
    DOWN_RATING: { 1: 1450, 2: 1250 },
    DIV3_ENTRY_FLOOR: 1100,
    PHASE_DROP: 3
  };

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
        if (CFG.REMAIN_AT[div] !== undefined && s.round_points < CFG.REMAIN_AT[div]) { s.division = div + 1; change = "relegated"; }
        s.round_matches = 0; s.round_points = 0;
      }
    } else {
      s.round_matches = 0; s.round_points = 0;
      if (CFG.UP_RATING[div] !== undefined && s.rating >= CFG.UP_RATING[div]) { s.division = div - 1; change = "promoted"; }
      else if (CFG.DOWN_RATING[div] !== undefined && s.rating < CFG.DOWN_RATING[div]) { s.division = div + 1; change = "relegated"; }
    }
    s.best_division = Math.min(s.best_division, s.division);
    s.last = { res, gf, ga, delta, change, from: before.division };
    return { side: s, change, delta, before };
  }

  /* نهاية الشهر (فيز جديدة): نزول 3 ديفيجنات، والريتينج بيرجع نص المسافة لـ 1000 */
  function phaseReset(prev) {
    const s = Object.assign(newSide(), JSON.parse(JSON.stringify(prev || {})));
    s.division = Math.min(10, s.division + CFG.PHASE_DROP);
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

  const Core = { CFG, expectedScore, ratingDelta, newSide, applyResult, phaseReset, computerLevel, phaseKey };
  if (typeof window !== "undefined") window.GGLeagueCore = Core;
  if (typeof module !== "undefined" && module.exports) module.exports = Core;
  if (typeof document === "undefined" || typeof app === "undefined") return;

  /* ---------- الحفظ (gg_ بتتزامن مع السحابة لوحدها) ---------- */
  const KEY = "gg_league_v1";
  /* الماتش اللي شغال دلوقتي (أوفلاين أو أونلاين). ملف المدرب مش عارف حاجة عن الليج،
     فكل الربط بيحصل من هنا: نبدأ الماتش، نلقط شاشة النتيجة، ونحسب النتيجة. */
  let MATCH = null;      /* {mode:"off"|"on", matchId, oppRating, done, at} */
  let LEAVING = false;   /* أنا اللي سايب الماتش: مينفعش أحسب لنفسي فوز انسحاب */
  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    const st = { v: 1, phase: phaseKey(), off: newSide(), pending: null, lastPhase: null, on: null, onReport: null };
    if (raw && typeof raw === "object") {
      if (raw.off && typeof raw.off === "object") st.off = Object.assign(newSide(), raw.off);
      if (raw.pending && typeof raw.pending === "object") st.pending = raw.pending;
      if (typeof raw.phase === "string") st.phase = raw.phase;
      if (raw.lastPhase) st.lastPhase = raw.lastPhase;
      if (raw.on && typeof raw.on === "object") st.on = raw.on;
      if (raw.onReport && typeof raw.onReport === "object") st.onReport = raw.onReport;
    }
    st.off.division = clamp(Math.round(st.off.division) || 10, 1, 10);
    st.off.rating = Math.max(0, Math.round(st.off.rating) || 0);
    return st;
  }
  function save(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }

  /* لو الشهر اتغير: فيز جديدة. ولو في مباراة اتساب في النص (قفل الصفحة): بتتحسب خسارة */
  function sync() {
    const st = load();
    let changed = false, notes = [];
    const live = window.ggCoach && window.ggCoach.state && window.ggCoach.state.live && MATCH && !MATCH.done;
    if (st.pending && !live) {
      const r = applyResult(st.off, "L", 0, 1, st.pending.oppRating);
      st.off = r.side; st.pending = null; changed = true;
      notes.push("مباراة اتساب في النص: خسارة");
    }
    const now = phaseKey();
    if (st.phase !== now) {
      st.lastPhase = { phase: st.phase, best_division: st.off.best_division, division: st.off.division, rating: st.off.rating };
      st.off = phaseReset(st.off); st.phase = now; changed = true;
      notes.push("فيز جديدة: نزلت 3 ديفيجنات");
    }
    if (changed) save(st);
    return { st, notes };
  }

  /* ---------- نهاية المباراة (بينادي عليها وضع المدرب) ---------- */
  function finish(info) {
    const st = load();
    const res = info.gf > info.ga ? "W" : info.gf === info.ga ? "D" : "L";
    const r = applyResult(st.off, res, info.gf, info.ga, info.oppRating);
    st.off = r.side; st.pending = null; save(st);
    return { res, gf: info.gf, ga: info.ga, delta: r.delta, change: r.change, before: r.before, side: r.side };
  }
  function forfeit(info) {
    const st = load();
    const r = applyResult(st.off, "L", 0, 1, info && info.oppRating);
    st.off = r.side; st.pending = null; save(st);
    return { res: "L", gf: 0, ga: 1, delta: r.delta, change: r.change, before: r.before, side: r.side, forfeit: true };
  }

  /* ---------- الاستايل ---------- */
  function injectStyle() {
    if (document.getElementById("lg-style")) return;
    const s = document.createElement("style");
    s.id = "lg-style";
    s.textContent = `
.lg-wrap{display:flex;flex-direction:column;gap:10px}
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
.lg-row{display:grid;grid-template-columns:42px 1fr 34px 52px 62px;gap:6px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 10px;font-size:14px}
.lg-row.top{border-color:rgba(245,197,66,.45)}
.lg-row.me{background:linear-gradient(150deg,#123a26,#0d2418);border-color:rgba(46,224,138,.5)}
.lg-row .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800}
.lg-row small{color:var(--muted,#9fb0a6);direction:ltr;text-align:left}
`;
    document.head.appendChild(s);
  }

  /* ---------- الشاشة ---------- */
  let tab = "off";
  const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));

  /* سطر واحد قصير: الجولة أو الريتينج، وشريط التقدم */
  function progressInfo(side) {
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
    const body = `
  <section class="lg-card">
    <div class="lg-div">ديفيجن ${side.division}</div>
    <div class="lg-rating"><small>ريتينج</small><b dir="ltr">${side.rating}</b></div>
    <div class="lg-bar"><i style="width:${pi.pct}%"></i></div>
    <div class="lg-line">${pi.line}</div>
    <div class="lg-stats">
      <div><b>${side.wins}</b><small>فوز</small></div>
      <div><b>${side.draws}</b><small>تعادل</small></div>
      <div><b>${side.losses}</b><small>خسارة</small></div>
    </div>
    ${side.form.length ? `<div class="lg-form">${side.form.map(r => `<i class="${r}">${r === "W" ? "ف" : r === "D" ? "ت" : "خ"}</i>`).join("")}</div>` : ""}
  </section>
  <button class="btn w" id="lg-play" type="button">العب</button>
  <button class="btn g" id="lg-friend" type="button">ودية مع صاحبك</button>`;
    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">الليج</span></div><button class="btn g sm" id="bk" type="button">رجوع</button></div>
  <div class="lg-wrap">
    ${notes.length ? `<div class="lg-note">${notes.map(esc2).join("<br>")}</div>` : ""}
    <div class="lg-tabs"><button type="button" data-lg-tab="off" class="${tab === "off" ? "on" : ""}">أوفلاين</button><button type="button" data-lg-tab="on" class="${tab === "on" ? "on" : ""}">أونلاين</button></div>
    ${body}
  </div>`;
    document.getElementById("bk").onclick = screenHome;
    app.querySelectorAll("[data-lg-tab]").forEach(b => { b.onclick = () => { tab = b.dataset.lgTab; screenLeague(); }; });
    const play = document.getElementById("lg-play");
    if (play) play.onclick = playOffline;
    const friend = document.getElementById("lg-friend");
    if (friend) friend.onclick = () => {
      if (typeof getClubMatchSetup === "function" && !getClubMatchSetup()) return;
      screenRoom("club");
    };
  }

  /* مستوى الكمبيوتر بتاع الديفيجن بيتحط في ليستة مستويات المدرب نفسه، وبعدها بنادي
     ggCoach.start بنفس الـ id — من غير أي تعديل في 06b-coach.js */
  function leagueLevel(division) {
    const lv = computerLevel(division);
    if (typeof COMPUTER_DIFFICULTIES !== "undefined" && Array.isArray(COMPUTER_DIFFICULTIES)) {
      const i = COMPUTER_DIFFICULTIES.findIndex(x => x.id === lv.id);
      if (i >= 0) COMPUTER_DIFFICULTIES[i] = lv; else COMPUTER_DIFFICULTIES.push(lv);
    }
    return lv;
  }

  function playOffline() {
    if (typeof getClubMatchSetup === "function" && !getClubMatchSetup()) return;
    if (!window.ggCoach || typeof window.ggCoach.start !== "function") return toast("وضع المدرب مش جاهز");
    const st = sync().st;
    const lv = leagueLevel(st.off.division);
    st.pending = { ts: Date.now(), oppRating: st.off.rating, mode: "off" };
    save(st);
    LEAVING = false;
    MATCH = { mode: "off", oppRating: st.off.rating, done: false, at: Date.now() };
    guardExit();
    window.ggCoach.start(lv.id);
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
      : finish({ gf: gf, ga: ga, oppRating: MATCH.oppRating });
    decorate(document.getElementById("app") || document.body, info);
    const again = document.getElementById("ggm-again");
    if (again) {
      const mode = MATCH.mode;
      again.textContent = "رجوع للّيج";
      again.onclick = () => {
        MATCH = null; LEAVING = true;
        const home = document.getElementById("ggm-home");
        if (home) home.click(); else if (window.screenHome) window.screenHome();
        setTimeout(() => { LEAVING = false; screenLeague(null, mode === "on" ? "on" : undefined); }, 30);
      };
    }
    return true;
  }

  /* الخروج من الماتش: المدرب بيسأل "تترك المباراة؟" — لو قال أيوه بنحسبها خسارة على طول */
  function guardExit() {
    if (window.__lgConfirmGuard) return;
    window.__lgConfirmGuard = true;
    const real = window.confirm;
    window.confirm = function (q) {
      if (MATCH && !MATCH.done && MATCH.mode === "off" && typeof q === "string" && /ترك المباراة/.test(q)) {
        const ok = real.call(window, "لو سبت المباراة هتتحسب خسارة. تكمل الانسحاب؟");
        if (ok) { MATCH.done = true; forfeit({ oppRating: MATCH.oppRating }); toast("المباراة اتحسبت خسارة"); }
        return ok;
      }
      return real.apply(window, arguments);
    };
    /* لو أنا اللي دوست خروج في ماتش أونلاين: مانحسبش لنفسي فوز انسحاب */
    document.addEventListener("click", function (e) {
      const t = e.target && e.target.closest ? e.target.closest("#ggm-exit, #ggm-pause-exit") : null;
      if (!t) return;
      if (MATCH && MATCH.mode === "on" && !MATCH.done) LEAVING = true;
    }, true);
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
        if (!LEAVING && MATCH && MATCH.mode === "on" && !MATCH.done) {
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
    if (head) head.textContent = "نهاية المباراة · الليج";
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
  let SEARCH = null;

  function sideFromServer(r) {
    return { division: r.division, rating: r.my_rating !== undefined ? r.my_rating : r.rating, round_matches: r.round_matches, round_points: r.round_points };
  }
  function rememberOnline(r) {
    const st = load();
    st.on = { rating: r.my_rating !== undefined ? r.my_rating : r.rating, division: r.division, round_matches: r.round_matches, round_points: r.round_points, best_division: r.best_division, rank: r.rank, at: Date.now() };
    save(st);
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
    <div class="lg-tabs"><button type="button" data-lg-tab="off">أوفلاين</button><button type="button" data-lg-tab="on" class="on">أونلاين</button></div>
    <div id="lg-online-slot"></div>
    <button class="btn w" id="lg-search" type="button">العب</button>
    <button class="btn g" id="lg-board" type="button">الترتيب</button>
  </div>`;
    document.getElementById("bk").onclick = screenHome;
    app.querySelectorAll("[data-lg-tab]").forEach(b => { b.onclick = () => { tab = b.dataset.lgTab; screenLeague(); }; });
    document.getElementById("lg-search").onclick = searchOnline;
    document.getElementById("lg-board").onclick = screenBoard;
    if (!loggedIn()) {
      paint(null, "سجّل دخول من حسابي");
      return;
    }
    if (cached) paint(Object.assign({ season: st.phase }, cached));
    else paint(null, "…");
    retryReport();
    RPC("league_my_status").then(r => {
      if (!r || r.status !== "ok") return paint(null, "مشكلة في تحميل الليج");
      rememberOnline(r);
      paint(r);
    }).catch(err => { if (!cached) paint(null, errText(err)); else toast(errText(err)); });
  }

  function screenBoard() {
    injectStyle();
    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">ترتيب الموسم</span></div><button class="btn g sm" id="bk" type="button">رجوع</button></div>
  <div class="lg-wrap"><div id="lg-board-slot" class="lg-card lg-soon"><b>…</b></div></div>`;
    document.getElementById("bk").onclick = () => screenLeague(null, "on");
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
    clearInterval(SEARCH.iv); clearInterval(SEARCH.ui); clearTimeout(SEARCH.connT);
    SEARCH.dead = true;
    SEARCH = null;
  }

  function searchUI(title, sub) {
    app.innerHTML = `<div class="center" style="padding-top:40px"><div class="spin"></div>
      <h2 style="font-size:20px;font-weight:900">${esc2(title)}</h2>
      <p class="mu" style="font-size:13.5px;margin-top:8px" id="lg-s-sub">${esc2(sub || "")}</p>
      <button class="btn g w" id="lg-s-x" type="button" style="margin-top:24px">إلغاء</button></div>`;
    document.getElementById("lg-s-x").onclick = () => cancelSearch();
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
    screenLeague(null, "on");
    return had;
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
    SEARCH = { code, peerId, t0: Date.now(), busy: false, matched: false, onl };
    const me = SEARCH;
    searchUI("بندور على لاعب", "");
    resetOpponent(); killNet();
    activeRoomType = "coach";
    try { peer = new Peer(peerId); } catch (e) { return cancelSearch("مشكلة في الاتصال"); }
    peer.on("connection", c => {
      if (me.dead || conn) { try { c.close(); } catch (e) { } return; }
      conn = c; link(true, "coach");
      lookupMatch(me);
    });
    peer.on("error", () => { if (!me.dead && !me.matched) cancelSearch("مشكلة في الاتصال"); });
    peer.on("open", () => {
      if (me.dead) return;
      tick(me);
      me.iv = setInterval(() => tick(me), TICK_MS);
      me.ui = setInterval(() => {
        const sub = document.getElementById("lg-s-sub");
        if (sub && !me.matched) sub.textContent = `${Math.round((Date.now() - me.t0) / 1000)} ث`;
      }, 1000);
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
    if (!me.matched && Date.now() - me.t0 > SEARCH_MAX_MS) return cancelSearch("مفيش لاعب متاح دلوقتي");
    me.busy = true;
    RPC("league_join_queue", { p_peer_id: me.peerId, p_room_code: me.code }).then(r => {
      me.busy = false;
      if (me.dead || !r) return;
      if (r.status !== "matched") return;
      adopt(me, r);
      if (me.matched) return;
      me.matched = true;
      clearInterval(me.iv);
      searchUI("لاقينا لاعب", r.opponent_username || "");
      me.connT = setTimeout(() => {
        if (me.dead) return;
        const c = CGS();
        if (c && c.online) { stopSearch(); return; }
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

  window.ggLeague = { open: which => screenLeague(null, which), finish, finishOnline, forfeitWin, forfeit, decorate, core: Core, load, sync, play: playOffline, hooks: installHooks };
  try { installHooks(); } catch (e) { }
})();
