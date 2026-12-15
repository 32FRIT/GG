/* ================= الدوري الخاص بي · الشاشات (js/15b-myleague.js) =================
   شاشات المود: اختيار الدوري، الرئيسية، الترتيب، الجولات، اللاعبين، وتعديل الفريق.
   المنطق كله في 15a-myleague-engine.js. الماتش نفسه بيتم في وضع المدرب زي ما هو،
   والنتيجة بتتقرأ من أحداث الماتش (أهداف/أسيست/كروت) عشان الإحصائيات تطلع منها. */
(function () {
  "use strict";
  if (typeof document === "undefined" || typeof app === "undefined") return;

  const EN = window.GGMyLeagueEngine;
  if (!EN) return;
  const KEY = "gg_myleague_v1";
  /* عملة الدوري (مش الكوينز): كل الأرقام في مكان واحد */
  const LEAGUE_START_CURRENCY = 6000;    // كفاية 15 برونز (3,750) والباقي يرقّي بيه
  const LEAGUE_CHAMPION_BONUS = 15000;   // بطل الموسم
  const LEAGUE_REWARD_WIN = 300;         // فوز
  const LEAGUE_REWARD_DRAW = 150;        // تعادل
  const LEAGUE_REWARD_LOSS = 75;         // خسارة
  const LEAGUE_REWARD_PER_GOAL = 100;    // لكل هدف تسجله
  const LEAGUE_REWARD_PER_DIFF = 50;     // لكل درجة صعوبة للخصم
  const LEAGUE_SELL_RATE = 0.6;          // البيع بيرجّع 60% من سعر الشراء

  /* سعر اللاعب بعملة الدوري حسب تقييمه */
  function leaguePrice(rating) {
    const r = Number(rating) || 0;
    if (r >= 88) return 5000;
    if (r >= 85) return 1800;
    if (r >= 80) return 600;
    return 250;
  }

  /* سعر البيع: 60% من سعر الشراء، بالتقريب لأقرب 5 */
  function sellPrice(rating) {
    return Math.max(5, Math.round((leaguePrice(rating) * LEAGUE_SELL_RATE) / 5) * 5);
  }

  /* صعوبة الخصم من 1 لـ 5 من تقييم نادي الخصم */
  function oppDifficulty(rating) {
    return clamp(Math.round(((Number(rating) || 70) - 60) / 7), 1, 5);
  }

  /* مكافأة الماتش: صعوبة الخصم × النتيجة + مبلغ لكل هدف */
  function matchReward(difficulty, gf, ga) {
    const base = gf > ga ? LEAGUE_REWARD_WIN : gf === ga ? LEAGUE_REWARD_DRAW : LEAGUE_REWARD_LOSS;
    return Math.round(base + LEAGUE_REWARD_PER_GOAL * Math.max(0, gf || 0) + LEAGUE_REWARD_PER_DIFF * clamp(difficulty, 1, 5));
  }
  let MATCH = null;      /* الماتش الشغال: { leagueId, round, opp } */
  let OBSERVER = null;

  const esc2 = function (v) { return String(v == null ? "" : v).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); };
  const clamp = EN.clamp;
  const $id = function (id) { return document.getElementById(id); };

  function myIdentity() {
    try { if (typeof loadTeamIdentity === "function") return loadTeamIdentity() || {}; } catch (e) { }
    return {};
  }
  function myName() { const id = myIdentity(); return (id && id.name) || "فريقي"; }
  function myClub() { const id = myIdentity(); return (id && id.club) || ""; }
  function myRating() {
    try {
      if (typeof guestProgress !== "undefined" && guestProgress && guestProgress.club && typeof squadOverallInfo === "function") {
        const info = squadOverallInfo(guestProgress.club);
        if (info && Number.isFinite(Number(info.raw))) return Math.round(Number(info.raw));
      }
    } catch (e) { }
    return 80;
  }
  function crest(name, px) {
    try { if (typeof tiCrestSVG === "function") return tiCrestSVG({ name: name, club: name }, px || 22); } catch (e) { }
    return "";
  }
  function leagueLogo(league, px) {
    return '<img class="ml-lglogo" src="./assets/leagues/' + league.logo + '.webp" width="' + (px || 26) + '" height="' + (px || 26) + '" alt="' + esc2(league.name) + '" decoding="async">';
  }

  /* ---------- الحفظ ---------- */
  function load() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    const st = { v: 1, current: null, seasons: {} };
    if (raw && typeof raw === "object") {
      if (raw.current) st.current = raw.current;
      if (raw.seasons && typeof raw.seasons === "object") st.seasons = raw.seasons;
    }
    return st;
  }
  function save(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }
  function seasonOf(st) { return st.current ? (st.seasons[st.current] || null) : null; }

  /* أول ما الموسم يبدأ: لاعيبة تشكيلتك الرئيسية اللي من نفس الدوري بتتنقل لفريق الدوري ببلاش،
     واللي من بره الدوري مش بيدخل. التشكيلة الرئيسية نفسها مش بتتغير. */
  function seedFromMainClub(season) {
    const league = EN.leagueById(season.leagueId);
    if (!league) return 0;
    const my = myOf(season);
    const refs = [];
    try {
      const club = (typeof guestProgress !== "undefined" && guestProgress) ? guestProgress.club : null;
      if (club) {
        (club.starters || []).forEach(function (r) { if (r) refs.push(r); });
        (club.bench || []).forEach(function (r) { if (r) refs.push(r); });
      }
      if (typeof loadClubStore === "function") {
        const store = loadClubStore();
        (Array.isArray(store) ? store : []).forEach(function (r) { if (r) refs.push(r); });
      }
    } catch (e) { }
    let moved = 0;
    refs.forEach(function (ref) {
      let p = null;
      try { p = findPlayer(ref); } catch (e) { }
      if (!p || !p.n) return;
      if (String(p.league || "") !== String(league.src || "")) return;
      if (my.store.indexOf(p.n) >= 0) return;
      my.store.push(p.n);
      moved++;
    });
    if (moved) saveSeason(season);
    return moved;
  }

  function startSeason(leagueId) {
    const st = load();
    const league = EN.leagueById(leagueId);
    if (!league) return null;
    const season = EN.newSeason(leagueId, { myClub: myClub() });
    if (!season) return null;
    season.myRating = myRating();
    st.seasons[leagueId] = season;
    st.current = leagueId;
    save(st);
    const moved = seedFromMainClub(season);
    if (moved) toast("انتقلوا " + moved + " لاعب من تشكيلتك لفريق الدوري");
    return season;
  }

  /* ---------- الاستايل ---------- */
  function injectStyle() {
    if (document.getElementById("ml-style")) return;
    const s = document.createElement("style");
    s.id = "ml-style";
    s.textContent = `
.ml-screen{display:flex;flex-direction:column;flex:1;min-height:0;gap:9px}
.ml-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ml-head h1{margin:0;font-size:17px;font-weight:900}
.ml-back{border:1px solid var(--line);background:rgba(255,255,255,.05);color:#cfe6d9;border-radius:12px;padding:7px 13px;font:800 12px Cairo,sans-serif;cursor:pointer}
.ml-card{border-radius:18px;border:1px solid var(--line);background:linear-gradient(180deg,#12291c,#0d1f16);padding:12px}
.ml-lgh{display:flex;align-items:center;gap:10px;border-radius:18px;border:1px solid rgba(46,224,138,.28);padding:10px 12px;
  background:radial-gradient(90% 130% at 90% -30%,rgba(46,224,138,.2),transparent 60%),linear-gradient(160deg,#14372a,#0a1a12 74%)}
.ml-lgbox{width:38px;height:38px;flex:0 0 38px;border-radius:12px;display:grid;place-items:center;background:linear-gradient(180deg,#f7fbf9,#e2ece6);border:1px solid rgba(255,255,255,.5)}
.ml-lgbox img{width:26px;height:26px;object-fit:contain}
.ml-lgnm{font-size:14px;font-weight:900;direction:ltr;text-align:right;letter-spacing:.2px}
.ml-lgsub{font-size:9.5px;color:#8aa79a;font-weight:700;margin-top:2px}
.ml-pill{margin-inline-start:auto;font-size:10.5px;font-weight:900;color:#22160a;padding:5px 9px;border-radius:999px;background:linear-gradient(180deg,#ffdd86,#eeb03a);white-space:nowrap}
.ml-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
.ml-seg button{border:1px solid var(--line);background:rgba(255,255,255,.05);color:#8aa79a;border-radius:12px;padding:9px 6px;font:800 11.5px Cairo,sans-serif;cursor:pointer}
.ml-seg button.on{color:#04140c;background:linear-gradient(180deg,#4df2a3,#16b972);border-color:transparent;box-shadow:0 8px 18px rgba(46,224,138,.28)}
.ml-scroll{overflow-y:auto;min-height:0;flex:1;scrollbar-width:none;-ms-overflow-style:none}
.ml-scroll::-webkit-scrollbar{width:0;height:0}
.ml-box{display:flex;flex-direction:column;min-height:0;flex:0 0 auto;border-radius:18px;overflow:hidden;border:1px solid var(--line);background:linear-gradient(180deg,#12291c,#0d1f16)}
.ml-grow{flex:1 1 0}
.ml-box-h{display:flex;align-items:center;gap:8px;padding:9px 11px 8px;border-bottom:1px solid rgba(255,255,255,.07);flex:0 0 auto}
.ml-box-h b{font-size:12px;font-weight:900}
.ml-box-h small{font-size:9px;color:#8aa79a;font-weight:700}
.ml-box-h span{margin-inline-start:auto;font-size:10px;color:#8aa79a;font-weight:800}
.ml-box-b{padding:7px 8px}
.ml-thead{display:flex;align-items:center;gap:7px;padding:4px 8px 3px;margin-bottom:2px}
.ml-thead span{font-size:8.5px;font-weight:800;color:#7e9a8c;white-space:nowrap;letter-spacing:.2px}
.ml-trow{display:flex;align-items:center;gap:7px;padding:7px 8px;border-radius:11px;margin-bottom:4px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05)}
.ml-trow.me{background:linear-gradient(180deg,rgba(46,224,138,.22),rgba(46,224,138,.08));border-color:rgba(46,224,138,.45)}
.ml-tpos{width:18px;flex:0 0 18px;text-align:center;font-size:10.5px;font-weight:900;color:#8aa79a}
.ml-trow.me .ml-tpos{color:#2ee08a}
.ml-tteam{flex:1;min-width:0;display:flex;align-items:center;gap:6px}
.ml-tteam b{font-size:11.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:ltr}
.ml-tnum{width:30px;flex:0 0 30px;text-align:center;font-size:10px;color:#8aa79a;direction:ltr;white-space:nowrap}
.ml-tpts{width:28px;flex:0 0 28px;text-align:center;font-size:11.5px;font-weight:900;white-space:nowrap}
.ml-fx{display:flex;align-items:center;gap:7px;padding:8px 9px;border-radius:12px;margin-bottom:5px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05)}
.ml-fx.mine{border-color:rgba(46,224,138,.65);background:linear-gradient(180deg,rgba(46,224,138,.16),#0d1f16 74%)}
.ml-fx .sd{flex:1;min-width:0;display:flex;align-items:center;gap:6px}
.ml-fx .sd.aw{justify-content:flex-end}
.ml-fx .sd b{font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:ltr}
.ml-fx .mid{flex:0 0 52px;text-align:center;font-size:11px;font-weight:900;color:#8aa79a;direction:rtl}
.ml-fx .mid.play{color:#2ee08a;font-size:10px}
.ml-pl{display:flex;align-items:center;gap:7px;padding:7px 9px;border-radius:11px;margin-bottom:4px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05)}
.ml-pl .rk{width:20px;flex:0 0 20px;text-align:center;font-size:10.5px;font-weight:900;color:#8aa79a}
.ml-pl .nm{flex:1;min-width:0;font-size:11.5px;font-weight:800;direction:ltr;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-inline-end:4px}

.ml-pl .n{width:26px;text-align:center;font-size:12.5px;font-weight:900;color:#2ee08a}
.ml-stat{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:16px;border:1px solid rgba(46,224,138,.5);background:linear-gradient(180deg,rgba(46,224,138,.18),#0d1f16 78%)}
.ml-stat .rk{width:28px;height:28px;flex:0 0 28px;border-radius:9px;display:grid;place-items:center;font-size:12.5px;font-weight:900;color:#04140c;background:linear-gradient(180deg,#4df2a3,#16b972)}
.ml-stat b{font-size:13px;display:block}
.ml-stat small{font-size:10px;color:#a9c8b7;display:block;margin-top:2px;font-weight:700}
.ml-stat .pt{margin-inline-start:auto;text-align:center}
.ml-stat .pt b{font-size:18px;color:#2ee08a;line-height:1}
.ml-stat .pt small{font-size:8.5px;color:#8aa79a}
.ml-pick{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.ml-ptile{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 8px;border-radius:16px;border:1px solid var(--line);background:linear-gradient(180deg,#12291c,#0d1f16);cursor:pointer;font:inherit;color:inherit}
.ml-ptile .pl{width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(180deg,#f7fbf9,#e2ece6);border:1px solid rgba(255,255,255,.5)}
.ml-ptile .pl img{width:32px;height:32px;object-fit:contain}
.ml-ptile b{font-size:11px;font-weight:800;direction:ltr}
.ml-ptile small{font-size:9px;color:#8aa79a;font-weight:700}
.ml-ptile.now{border-color:rgba(46,224,138,.55);background:linear-gradient(180deg,rgba(46,224,138,.16),#0d1f16 72%)}
.ml-ptile.now small{color:#7ef0b8}
.ml-note{font-size:10px;color:#8aa79a;font-weight:700;text-align:center;margin:2px 0}
.ml-rescard{margin:0 0 10px;padding:10px 12px;border-radius:16px;border:1px solid rgba(46,224,138,.5);background:linear-gradient(180deg,rgba(46,224,138,.18),#0d1f16 80%);font:800 12px Cairo,sans-serif;color:#dff7ea}
.ml-rescard b{color:#2ee08a}
.ml-ptile.off{opacity:.5;filter:grayscale(1);cursor:not-allowed;position:relative}
.ml-ptile .soon{position:absolute;top:8px;left:8px;font-size:8.5px;font-weight:900;color:#04140c;background:linear-gradient(180deg,#ffdd86,#eeb03a);padding:3px 7px;border-radius:999px}
.ml-formrow{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ml-form,.ml-buy{border:1px solid var(--line);background:rgba(255,255,255,.05);color:#cfe6d9;border-radius:13px;padding:9px 8px;font:800 11.5px Cairo,sans-serif;cursor:pointer}
.ml-buy{color:#04140c;background:linear-gradient(180deg,#4df2a3,#16b972);border-color:transparent}
.ml-pitch{flex:1;min-height:0;border-radius:18px;border:1px solid rgba(46,224,138,.25);padding:10px 8px;display:flex;flex-direction:column;justify-content:space-between;gap:6px;
  background:radial-gradient(120% 90% at 50% 0%,rgba(46,224,138,.14),transparent 60%),repeating-linear-gradient(180deg,#0f2418 0 26px,#0d2015 26px 52px)}
.ml-line{display:flex;justify-content:center;gap:6px;flex-wrap:nowrap}
.ml-slot{flex:0 1 62px;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 4px;border-radius:12px;border:1px dashed rgba(255,255,255,.18);background:rgba(0,0,0,.18);color:#9fb8ab;font:inherit;cursor:pointer}
.ml-slot.full{border:1px solid rgba(46,224,138,.55);background:linear-gradient(180deg,rgba(46,224,138,.24),rgba(46,224,138,.06));color:#eafff3}
.ml-slot b{font-size:9.5px;font-weight:900;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr}
.ml-slot small{font-size:8.5px;color:#8aa79a;font-weight:800}
.ml-slot.full small{color:#7ef0b8}
.ml-slot .plus{font-size:15px;line-height:1;color:#5c7a6b;font-weight:900}
.ml-benchrow{flex:0 0 auto}
.ml-benchrow>small{display:block;font-size:9px;color:#8aa79a;font-weight:800;margin-bottom:4px;text-align:center}
.ml-slot.bench{flex:1 1 0}
.ml-sheet{position:fixed;inset:0;z-index:9999;background:rgba(3,10,6,.72);display:flex;align-items:flex-end;justify-content:center;padding:12px}
.ml-sheet-in{width:100%;max-width:420px;max-height:74vh;display:flex;flex-direction:column;gap:8px;border-radius:20px;border:1px solid var(--line);background:linear-gradient(180deg,#12291c,#0b1a12);padding:12px}
.ml-sheet-h{display:flex;align-items:center;justify-content:space-between}
.ml-sheet-h b{font-size:13px;font-weight:900}
.ml-x{border:1px solid var(--line);background:rgba(255,255,255,.06);color:#cfe6d9;border-radius:10px;width:28px;height:28px;font:900 15px Cairo,sans-serif;cursor:pointer}
.ml-clear{border:1px solid rgba(255,120,120,.4);background:rgba(255,90,90,.12);color:#ffc9c9;border-radius:11px;padding:8px;font:800 11px Cairo,sans-serif;cursor:pointer}
.ml-sheet-list{overflow-y:auto;min-height:0;display:flex;flex-direction:column;gap:5px;scrollbar-width:none}
.ml-sheet-list::-webkit-scrollbar{width:0}
.ml-pickrow{display:flex;align-items:center;gap:8px;padding:9px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.04);color:#e9f6ef;font:inherit;cursor:pointer;text-align:right}
.ml-pickrow b{font-size:11.5px;font-weight:800;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:right}
.ml-pickrow small{font-size:9px;color:#8aa79a;font-weight:700;direction:ltr}
.ml-pickrow .rt{font-size:12px;font-weight:900;color:#2ee08a;width:24px;text-align:center}
.ml-fgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.ml-fgrid button{padding:9px 4px;border-radius:11px;border:1px solid var(--line);background:rgba(255,255,255,.05);color:#cfe6d9;font:800 11px Cairo,sans-serif;cursor:pointer;direction:ltr}
.ml-fgrid button.on{color:#04140c;background:linear-gradient(180deg,#4df2a3,#16b972);border-color:transparent}
.ml-mrow{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:12px;margin-bottom:4px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05)}
.ml-mrow .who{flex:1;min-width:0;display:flex;flex-direction:column}
.ml-mrow .who b{font-size:11.5px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:right}
.ml-mrow .who small{font-size:9px;color:#8aa79a;font-weight:700;direction:ltr;text-align:right}
.ml-mrow .rt{width:26px;text-align:center;font-size:12px;font-weight:900;color:#2ee08a}
.ml-buybtn{border:1px solid rgba(46,224,138,.5);background:linear-gradient(180deg,#4df2a3,#16b972);color:#04140c;border-radius:10px;padding:7px 9px;font:900 10.5px Cairo,sans-serif;cursor:pointer;white-space:nowrap;direction:ltr}
.ml-buybtn.no{background:rgba(255,255,255,.06);color:#8aa79a;border-color:var(--line)}
.ml-mrow.mine{background:rgba(46,224,138,.07);border-color:rgba(46,224,138,.26)}
.ml-sellbtn{border:1px solid rgba(255,221,134,.45);background:rgba(255,221,134,.13);color:#ffdd86;border-radius:10px;padding:7px 9px;font:900 10.5px Cairo,sans-serif;cursor:pointer;white-space:nowrap;direction:ltr}
.ml-sellrow{display:flex;align-items:center;gap:9px;padding:9px 10px;border-radius:12px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.04)}
.ml-sellrow .who{flex:1;min-width:0;display:flex;flex-direction:column}
.ml-sellrow .who b{font-size:12px;font-weight:800;direction:ltr;text-align:right}
.ml-sellrow .who small{font-size:9.5px;color:#8aa79a;font-weight:700;direction:ltr;text-align:right}
.ml-sellrow .rt{font-size:13px;font-weight:900;color:#2ee08a}
.ml-sellsum{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:13px;border:1px solid rgba(255,221,134,.35);background:rgba(255,221,134,.1)}
.ml-sellsum span{font-size:11px;font-weight:800;color:#cfd9d3}
.ml-sellsum b{font-size:14px;font-weight:900;color:#ffdd86}
.ml-endchamp{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border-radius:22px;
  border:1px solid rgba(255,221,134,.45);padding:14px 12px;text-align:center;
  background:radial-gradient(70% 60% at 50% 10%,rgba(255,221,134,.3),transparent 62%),radial-gradient(60% 50% at 50% 100%,rgba(46,224,138,.16),transparent 60%),linear-gradient(180deg,#1b2a17,#0b1a12 78%)}
.ml-crestwrap{position:relative;display:grid;place-items:center;margin:2px 0 4px}
.ml-crestglow{position:absolute;width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,rgba(255,214,102,.34),transparent 64%);filter:blur(3px)}
.ml-crestbox{position:relative;width:108px;height:108px;border-radius:28px;display:grid;place-items:center;
  background:linear-gradient(180deg,#ffffff,#e6efe9);border:2px solid rgba(255,221,134,.9);
  box-shadow:0 16px 34px rgba(0,0,0,.5),0 0 0 7px rgba(255,221,134,.13)}
.ml-crestbox img,.ml-crestbox svg{width:84px;height:84px;object-fit:contain;display:block}
.ml-crestcup{position:absolute;right:-8px;bottom:-10px;width:48px;height:48px;border-radius:50%;display:grid;place-items:center;
  background:linear-gradient(180deg,#22351f,#0a170f);border:1.5px solid rgba(255,221,134,.75);box-shadow:0 10px 20px rgba(0,0,0,.55)}
.ml-cupsvg{filter:drop-shadow(0 4px 10px rgba(255,196,64,.4))}
.ml-endtag{font-size:16px;font-weight:900;color:#ffdd86}
.ml-endclub{font-size:15px;font-weight:900;color:#fff;direction:ltr;margin-top:1px}
.ml-endlg{font-size:11px;font-weight:800;color:#a9c8b7;direction:ltr;margin-top:-2px}
.ml-endpt{display:flex;align-items:baseline;gap:5px;margin-top:2px}
.ml-endpt b{font-size:36px;font-weight:900;color:#fff;line-height:1}
.ml-endpt small{font-size:10px;font-weight:800;color:#a9c8b7}
.ml-endbon{margin-top:5px;font-size:10.5px;font-weight:900;color:#22160a;padding:5px 11px;border-radius:999px;background:linear-gradient(180deg,#ffdd86,#eeb03a)}
.ml-endchamp.plain{border-color:rgba(46,224,138,.3);
  background:radial-gradient(70% 55% at 50% 8%,rgba(46,224,138,.18),transparent 62%),linear-gradient(180deg,#14372a,#0b1a12 80%)}
.ml-endbig{font-size:58px;font-weight:900;color:#eafff3;line-height:1;letter-spacing:-1px}
.ml-endlbl{font-size:11px;font-weight:900;color:#8aa79a}
.ml-endmid{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}
.ml-endwin2{width:100%;padding:10px 11px;border-radius:14px;border:1px solid rgba(255,255,255,.09);background:rgba(0,0,0,.24)}
.ml-endwin-h{font-size:9.5px;font-weight:900;color:#8aa79a;margin-bottom:8px}
.ml-endwin-r{display:flex;align-items:center;gap:9px}
.ml-endwin-r .who{flex:1;min-width:0;display:flex;flex-direction:column}
.ml-endwin-r .who b{font-size:12px;font-weight:800;direction:ltr;text-align:right}
.ml-endwin-r .who small{font-size:9px;color:#8aa79a;font-weight:700}
.ml-endwin-r .rt{font-size:13px;font-weight:900;color:#2ee08a}
`;
    document.head.appendChild(s);
  }

  /* ---------- شاشة اختيار الدوري ---------- */
  function screenMyLeaguePick() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenMyLeaguePick);
    const st = load();
    const cards = EN.catalog().map(function (lg) {
      const season = st.seasons[lg.id];
      const rounds = 2 * Math.min(lg.size - 1, lg.clubs.length);
      const label = season ? ("الجولة " + Math.min(season.round + 1, rounds) + " من " + rounds) : (rounds + " جولة");
      if (!lg.playable) {
        return '<button class="ml-ptile off" type="button" disabled>' +
          '<span class="pl">' + leagueLogo(lg, 30) + '</span><b>' + esc2(lg.name) + '</b>' +
          '<small>' + (lg.pool ? lg.pool.length : 0) + ' لاعب في الكتالوج</small>' +
          '<span class="soon">قريبًا</span></button>';
      }
      return '<button class="ml-ptile ' + (st.current === lg.id ? "now" : "") + '" data-lg="' + lg.id + '" type="button">' +
        '<span class="pl">' + leagueLogo(lg, 30) + '</span><b>' + esc2(lg.name) + '</b><small>' + label + '</small></button>';
    }).join("");
    app.innerHTML = '<div class="ml-screen">' +
      '<div class="ml-head"><h1>الدوري الخاص بي</h1><button class="ml-back" id="ml-back" type="button">رجوع</button></div>' +
      '<div class="ml-scroll"><div class="ml-pick">' + cards + '</div>' +
      '<div class="ml-note">كل دوري بعدد جولاته الحقيقي · الخصوم أندية الدوري نفسها · أوفلاين</div></div></div>';
    $id("ml-back").onclick = function () { return navBack(screenModes); };
    app.querySelectorAll("[data-lg]").forEach(function (btn) {
      btn.onclick = function () {
        const id = btn.getAttribute("data-lg");
        if (!load().seasons[id]) startSeason(id);
        screenMyLeague();
      };
    });
  }

  /* ---------- الرئيسية ---------- */
  function screenMyLeague() {
    injectStyle();
    detachLeagueSetup();
    if (typeof _origPush === "function") _origPush(screenMyLeague);
    const st = load();
    if (!st.current || !st.seasons[st.current]) return navRedirect(screenMyLeaguePick);
    const league = EN.leagueById(st.current);
    const season = st.seasons[st.current];
    const rounds = (season.fixtures || []).length;
    const rows = EN.standings(season);
    const me = rows.find(function (r) { return r.isMe; });
    const opp = season.done ? null : EN.opponentOf(season);
    const roundNo = Math.min(season.round + 1, rounds);

    const oppCard = opp ? '<div class="ml-card" style="display:flex;align-items:center;gap:10px">' +
      crest(opp.club, 34) +
      '<div><b style="font-size:13px;direction:ltr;display:block">' + esc2(opp.club) + '</b>' +
      '<small style="font-size:10px;color:#8aa79a;font-weight:700">الخصم الجاي · ' + (opp.home ? "على أرضك" : "برّه") + ' · ريتينج ' + opp.rating + '</small></div>' +
      '</div>' : '<div class="ml-note">خلصت جولات الدوري. تقدر تبدأ موسم جديد.</div>';

    const ready = (season.my && season.my.starters || []).filter(Boolean).length;
    app.innerHTML = '<div class="ml-screen">' +
      '<div class="ml-head"><h1>الدوري الخاص بي</h1><button class="ml-back" id="ml-back" type="button">رجوع</button></div>' +
      '<div class="ml-lgh"><div class="ml-lgbox">' + leagueLogo(league, 26) + '</div>' +
      '<div><div class="ml-lgnm">' + esc2(league.name) + '</div><div class="ml-lgsub">' + rows.length + ' فريق · ' + rounds + ' جولة</div></div>' +
      '<div class="ml-pill">' + (season.done ? "خلص" : "الجولة " + roundNo) + '</div></div>' +
      '<div class="ml-seg"><button type="button" class="on" data-tab="home">الدوري</button><button type="button" data-tab="table">الترتيب</button><button type="button" data-tab="players">لاعبين</button></div>' +
      '<div class="ml-stat"><span class="rk">' + (me ? me.pos : "-") + '</span>' +
      '<span><b>' + esc2(myName()) + '</b><small>' + (me ? me.w + ' فوز · ' + me.d + ' تعادل · ' + me.l + ' خسارة · ' + (me.gd >= 0 ? "+" : "") + me.gd : "") + '</small></span>' +
      '<span class="pt"><b>' + (me ? me.pts : 0) + '</b><small>نقطة</small></span></div>' +
      oppCard +
      '<button class="btn w" id="ml-play" type="button">' + (season.done ? "نهاية الموسم" : "العب الجولة " + roundNo) + '</button>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
      '<button class="btn g" id="ml-rounds" type="button">الجولات</button>' +
      '<button class="btn g" id="ml-team" type="button">فريقي</button></div>' +
      '<div class="ml-note">' + (ready === 11 ? "فريقك جاهز للجولة · تشكيلة الدوري منفصلة عن تشكيلتك الرئيسية" : "لسه ناقصك " + (11 - ready) + " لاعب في تشكيلة الدوري") + '</div>' +
      '</div>';

    $id("ml-back").onclick = function () { return navBack(screenModes); };
    $id("ml-play").onclick = function () { season.done ? screenMyLeagueEnd() : playRound(); };
    $id("ml-rounds").onclick = screenMyLeagueRounds;
    $id("ml-team").onclick = screenMyLeagueSquad;
    app.querySelectorAll("[data-tab]").forEach(function (btn) {
      btn.onclick = function () {
        const tab = btn.dataset.tab;
        if (tab === "table") return screenMyLeagueTable();
        if (tab === "players") return screenMyLeaguePlayers();
        if (tab === "rounds") return screenMyLeagueRounds();
        screenMyLeague();
      };
    });
  }

  function restartSeason() {
    const st = load();
    if (!st.current) return;
    const season = startSeason(st.current);
    if (!season) return toast("مش قادر أبدأ موسم جديد");
    toast("موسم جديد بدأ");
    screenMyLeague();
  }

  /* ---------- الترتيب ---------- */
  function screenMyLeagueTable() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenMyLeagueTable);
    const st = load();
    const season = seasonOf(st);
    if (!season) return navRedirect(screenMyLeaguePick);
    const league = EN.leagueById(st.current);
    const rows = EN.standings(season);
    const list = rows.map(function (row) {
      const name = row.isMe ? myName() : row.club;
      const logo = row.isMe ? crest(myClub() || name, 16) : crest(row.club, 16);
      return '<div class="ml-trow' + (row.isMe ? " me" : "") + '">' +
        '<span class="ml-tpos">' + row.pos + '</span>' +
        '<span class="ml-tteam">' + logo + '<b>' + esc2(name) + '</b></span>' +
        '<span class="ml-tnum">' + row.p + '</span>' +
        '<span class="ml-tnum">' + row.w + '-' + row.d + '-' + row.l + '</span>' +
        '<span class="ml-tpts">' + row.pts + '</span></div>';
    }).join("");
    app.innerHTML = '<div class="ml-screen">' +
      '<div class="ml-head"><h1>الترتيب</h1><button class="ml-back" id="ml-back" type="button">رجوع</button></div>' +
      '<div class="ml-lgh"><div class="ml-lgbox">' + leagueLogo(league, 26) + '</div>' +
      '<div><div class="ml-lgnm">' + esc2(league.name) + '</div><div class="ml-lgsub">' + rows.length + ' فريق · ' + (season.fixtures || []).length + ' جولة</div></div>' +
      '<div class="ml-pill">الجولة ' + Math.min(season.round + 1, (season.fixtures || []).length) + '</div></div>' +
      '<div class="ml-seg"><button type="button" data-tab="home">الدوري</button><button type="button" class="on" data-tab="table">الترتيب</button><button type="button" data-tab="players">لاعبين</button></div>' +
      '<div class="ml-box" style="flex:1"><div class="ml-box-b ml-scroll" style="padding:0">' +
      '<div class="ml-thead"><span class="ml-tpos"></span><span class="ml-tteam">الفريق</span><span class="ml-tnum">لعب</span><span class="ml-tnum">ف ت خ</span><span class="ml-tpts">نقاط</span></div>' +
      list + '</div></div></div>';
    $id("ml-back").onclick = () => navBack(screenMyLeague);
    app.querySelectorAll("[data-tab]").forEach(function (btn) {
      btn.onclick = function () {
        const tab = btn.dataset.tab;
        if (tab === "players") return screenMyLeaguePlayers();
        screenMyLeague();
      };
    });
  }

  /* ---------- الجولات ---------- */
  let viewRound = null;
  function screenMyLeagueRounds() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenMyLeagueRounds);
    const st = load();
    const season = seasonOf(st);
    if (!season) return navRedirect(screenMyLeaguePick);
    const league = EN.leagueById(st.current);
    const total = (season.fixtures || []).length;
    const round = clamp(viewRound == null ? Math.min(season.round, total - 1) : viewRound, 0, total - 1);
    const pairs = (season.fixtures || [])[round] || [];
    const history = (season.history || []).find(function (h) { return h.round === round; });
    const scoreOf = function (homeId, awayId) {
      if (!history) return null;
      if (history.others) {
        const hit = history.others.find(function (o) { return o.a === homeId && o.b === awayId; });
        if (hit) return hit.ga + " - " + hit.gb;
      }
      return null;
    };
    const fx = pairs.map(function (pair) {
      const homeId = pair[0], awayId = pair[1];
      const mine = homeId === "me" || awayId === "me";
      const score = scoreOf(homeId, awayId);
      const mid = mine && !score && round === season.round ? '<span class="mid play">العب</span>'
        : '<span class="mid">' + (score || "—") + '</span>';
      const nameOf = function (id) { return id === "me" ? myName() : id; };
      const logoOf = function (id) { return id === "me" ? crest(myClub() || myName(), 18) : crest(id, 18); };
      return '<div class="ml-fx' + (mine ? " mine" : "") + '">' +
        '<div class="sd">' + logoOf(homeId) + '<b>' + esc2(nameOf(homeId)) + '</b></div>' + mid +
        '<div class="sd aw"><b>' + esc2(nameOf(awayId)) + '</b>' + logoOf(awayId) + '</div></div>';
    }).join("");
    app.innerHTML = '<div class="ml-screen">' +
      '<div class="ml-head"><h1>الجولة ' + (round + 1) + '</h1><button class="ml-back" id="ml-back" type="button">رجوع</button></div>' +
      '<div class="ml-lgh"><div class="ml-lgbox">' + leagueLogo(league, 26) + '</div>' +
      '<div><div class="ml-lgnm">' + esc2(league.name) + '</div><div class="ml-lgsub">الجولة ' + (round + 1) + ' من ' + total + '</div></div>' +
      '<div class="ml-pill">' + pairs.length + ' ماتشات</div></div>' +
      '<div class="ml-seg"><button type="button" data-tab="home">الدوري</button><button type="button" data-tab="table">الترتيب</button><button type="button" data-tab="players">لاعبين</button></div>' +
      '<div class="ml-box" style="flex:1"><div class="ml-box-h"><b>ماتشات الجولة</b><small>' + (history ? "النتايج خلصت" : "قادمة") + '</small>' +
      '<span><button class="ml-back" id="ml-prev" type="button" style="padding:3px 8px">‹</button> <button class="ml-back" id="ml-next" type="button" style="padding:3px 8px">›</button></span></div>' +
      '<div class="ml-box-b ml-scroll">' + fx + '</div></div></div>';
    $id("ml-back").onclick = () => navBack(screenMyLeague);
    $id("ml-prev").onclick = function () { viewRound = Math.max(0, round - 1); screenMyLeagueRounds(); };
    $id("ml-next").onclick = function () { viewRound = Math.min(total - 1, round + 1); screenMyLeagueRounds(); };
    app.querySelectorAll("[data-tab]").forEach(function (btn) {
      btn.onclick = function () {
        const tab = btn.dataset.tab;
        if (tab === "table") return screenMyLeagueTable();
        if (tab === "players") return screenMyLeaguePlayers();
        screenMyLeague();
      };
    });
  }

  /* ---------- اللاعبين: هدافين + أكثر صناعة ---------- */
  function screenMyLeaguePlayers() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenMyLeaguePlayers);
    const st = load();
    const season = seasonOf(st);
    if (!season) return navRedirect(screenMyLeaguePick);
    const league = EN.leagueById(st.current);
    const goals = EN.leaders(season, "g", 30);
    const assists = EN.leaders(season, "a", 30);
    const rowsHTML = function (list) {
      if (!list.length) return '<div class="ml-note">لسه مفيش أرقام. العب جولة وهتظهر هنا.</div>';
      return list.map(function (row, i) {
        return '<div class="ml-pl"><span class="rk">' + (i + 1) + '</span>' +
          '<span class="nm">' + esc2(row.n) + '</span>' + crest(row.club, 18) +
          '<span class="n">' + row.value + '</span></div>';
      }).join("");
    };
    app.innerHTML = '<div class="ml-screen">' +
      '<div class="ml-head"><h1>لاعبين</h1><button class="ml-back" id="ml-back" type="button">رجوع</button></div>' +
      '<div class="ml-lgh"><div class="ml-lgbox">' + leagueLogo(league, 26) + '</div>' +
      '<div><div class="ml-lgnm">' + esc2(league.name) + '</div><div class="ml-lgsub">' + EN.standings(season).length + ' فريق · ' + (season.fixtures || []).length + ' جولة</div></div>' +
      '<div class="ml-pill">الجولة ' + Math.min(season.round + 1, (season.fixtures || []).length) + '</div></div>' +
      '<div class="ml-seg"><button type="button" data-tab="home">الدوري</button><button type="button" data-tab="table">الترتيب</button><button type="button" class="on" data-tab="players">لاعبين</button></div>' +
      '<div class="ml-box' + (goals.length ? " ml-grow" : "") + '"><div class="ml-box-h"><b>الهدافين</b><small>أهداف</small><span>TOP 20</span></div>' +
      '<div class="ml-box-b' + (goals.length ? " ml-scroll" : "") + '">' + rowsHTML(goals) + '</div></div>' +
      '<div class="ml-box' + (assists.length ? " ml-grow" : "") + '"><div class="ml-box-h"><b>الأكثر صناعة</b><small>أسيست</small><span>TOP 20</span></div>' +
      '<div class="ml-box-b' + (assists.length ? " ml-scroll" : "") + '">' + rowsHTML(assists) + '</div></div></div>';
    $id("ml-back").onclick = () => navBack(screenMyLeague);
    app.querySelectorAll("[data-tab]").forEach(function (btn) {
      btn.onclick = function () {
        const tab = btn.dataset.tab;
        if (tab === "table") return screenMyLeagueTable();
        screenMyLeague();
      };
    });
  }

  /* ---------- تعديل الفريق: نفس شاشة التشكيلة الرئيسية ---------- */
  /* ---------- فريق الدوري: تشكيلة خاصة بالمود ---------- */
  function myOf(season) {
    if (!season.my) season.my = { formation: "4-3-3", starters: new Array(11).fill(null), bench: new Array(4).fill(null), store: [] };
    if (!Array.isArray(season.my.starters) || season.my.starters.length !== 11) {
      const old = Array.isArray(season.my.starters) ? season.my.starters : [];
      season.my.starters = new Array(11).fill(null).map(function (_, i) { return old[i] || null; });
    }
    if (!Array.isArray(season.my.bench) || season.my.bench.length !== 4) {
      const old = Array.isArray(season.my.bench) ? season.my.bench : [];
      season.my.bench = new Array(4).fill(null).map(function (_, i) { return old[i] || null; });
    }
    if (!Array.isArray(season.my.store)) season.my.store = [];
    if (!Number.isFinite(season.my.currency)) season.my.currency = LEAGUE_START_CURRENCY;
    if (!season.my.formation) season.my.formation = "4-3-3";
    return season.my;
  }

  function saveSeason(season) {
    const st = load();
    st.seasons[season.leagueId] = season;
    save(st);
  }

  function squadRating(my) {
    const names = (my.starters || []).filter(Boolean);
    if (!names.length) return 0;
    const rs = names.map(function (n) { const p = findPlayer(n); return p ? Number(p.r) || 0 : 0; });
    return Math.round(rs.reduce(function (a, b) { return a + b; }, 0) / rs.length);
  }

  function poolEntry(name) {
    const st = load();
    const lg = EN.leagueById(st.current);
    const pool = (lg && lg.pool) || [];
    return pool.find(function (p) { return p.n === name; }) || null;
  }

  function slotLabel(role) { return role || "لاعب"; }

  function screenMyLeagueSquad() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenMyLeagueSquad);
    const st = load();
    const season = seasonOf(st);
    if (!season) return navRedirect(screenMyLeaguePick);
    const league = EN.leagueById(st.current);
    const my = myOf(season);
    const roles = (typeof formationRoleSlots === "function") ? formationRoleSlots(my.formation) : new Array(11).fill("");
    const groups = (typeof formationSlots === "function") ? formationSlots(my.formation) : new Array(11).fill("");
    const used = {};
    my.starters.forEach(function (n) { if (n) used[n] = true; });
    my.bench.forEach(function (n) { if (n) used[n] = true; });

    const slotHTML = function (name, index, role, grp) {
      const p = name ? findPlayer(name) : null;
      const rating = p ? Number(p.r) || 0 : 0;
      return '<button class="ml-slot' + (name ? " full" : "") + '" data-slot="' + index + '" type="button">' +
        (name
          ? '<b>' + esc2(shortName(name)) + '</b><small>' + rating + '</small>'
          : '<span class="plus">+</span><small>' + esc2(slotLabel(role)) + '</small>') +
        '</button>';
    };

    /* الملعب: الهجوم فوق والدفاع تحت زي شاشة التشكيلة */
    const lines = [[], [], [], []];
    groups.forEach(function (grp, i) {
      const bucket = grp === "F" ? 0 : grp === "M" ? 1 : grp === "D" ? 2 : 3;
      lines[bucket].push(slotHTML(my.starters[i], i, roles[i], grp));
    });
    const pitch = lines.map(function (line) {
      return line.length ? '<div class="ml-line">' + line.join("") + '</div>' : "";
    }).join("");

    const bench = my.bench.map(function (name, i) {
      return '<button class="ml-slot bench' + (name ? " full" : "") + '" data-bench="' + i + '" type="button">' +
        (name ? '<b>' + esc2(shortName(name)) + '</b><small>' + ((findPlayer(name) || {}).r || "") + '</small>'
          : '<span class="plus">+</span><small>بديل</small>') + '</button>';
    }).join("");

    const ready = my.starters.filter(Boolean).length;
    app.innerHTML = '<div class="ml-screen">' +
      '<div class="ml-head"><h1>فريقي</h1><button class="ml-back" id="ml-back" type="button">رجوع</button></div>' +
      '<div class="ml-lgh"><div class="ml-lgbox">' + leagueLogo(league, 26) + '</div>' +
      '<div><div class="ml-lgnm">' + esc2(league.name) + '</div><div class="ml-lgsub">' + my.store.length + ' لاعب في مخزنك · ' + ready + '/11 أساسي</div></div>' +
      '<div class="ml-pill">' + (squadRating(my) || "-") + ' OVR</div></div>' +
      '<div class="ml-formrow"><button class="ml-form" id="ml-form" type="button">الخطة · <bdi dir="ltr">' + esc2(my.formation) + '</bdi></button>' +
      '<button class="ml-form" id="ml-auto" type="button">رتّب تلقائي</button></div>' +
      '<div class="ml-formrow"><button class="ml-buy" id="ml-market" type="button">سوق الدوري · ' + fmtCoins(my.currency) + ' عملة</button></div>' +
      '<div class="ml-pitch">' + pitch + '</div>' +
      '<div class="ml-benchrow"><small>البدلاء</small><div class="ml-line">' + bench + '</div></div>' +
      '<div class="ml-note">' + (ready === 11 ? "التشكيلة كاملة · دي تشكيلة الدوري بس ومش بتأثر على تشكيلتك الرئيسية" : "دوس على أي مكان فاضي واختار لاعب من مخزنك") + '</div>' +
      '</div>';

    $id("ml-back").onclick = () => navBack(screenMyLeague);
    $id("ml-market").onclick = screenMyLeagueMarket;
    $id("ml-auto").onclick = function () {
      autoFill(my);
      season.myRating = squadRating(my);
      saveSeason(season);
      screenMyLeagueSquad();
    };
    $id("ml-form").onclick = function () { pickFormation(season); };
    app.querySelectorAll("[data-slot]").forEach(function (btn) {
      btn.onclick = function () { openSlotPicker(season, "starters", Number(btn.getAttribute("data-slot"))); };
    });
    app.querySelectorAll("[data-bench]").forEach(function (btn) {
      btn.onclick = function () { openSlotPicker(season, "bench", Number(btn.getAttribute("data-bench"))); };
    });
  }

  /* رتّب تلقائي: بيملا الأماكن الفاضية من مخزنك بأحسن لاعب يناسب المركز */
  function autoFill(my) {
    const roles = (typeof formationRoleSlots === "function") ? formationRoleSlots(my.formation) : [];
    const groups = (typeof formationSlots === "function") ? formationSlots(my.formation) : [];
    const used = {};
    my.starters.forEach(function (n) { if (n) used[n] = true; });
    my.bench.forEach(function (n) { if (n) used[n] = true; });
    const best = function (role, grp) {
      let pick = null;
      my.store.forEach(function (name) {
        if (used[name]) return;
        const p = findPlayer(name);
        if (!p) return;
        const fitsRole = typeof playsRole === "function" && role ? playsRole(p, role) : false;
        const fitsGroup = typeof playsGroup === "function" && grp ? playsGroup(p, grp) : true;
        if (!fitsRole && !fitsGroup) return;
        if (!pick || (Number(p.r) || 0) > pick.r) pick = { name: name, r: Number(p.r) || 0 };
      });
      return pick ? pick.name : null;
    };
    my.starters.forEach(function (n, i) {
      if (n) return;
      const got = best(roles[i], groups[i]);
      if (got) { my.starters[i] = got; used[got] = true; }
    });
    my.bench.forEach(function (n, i) {
      if (n) return;
      const got = best("", "");
      if (got) { my.bench[i] = got; used[got] = true; }
    });
    return my;
  }

  function shortName(name) {
    const parts = String(name || "").trim().split(" ");
    if (parts.length < 2) return name;
    return parts[parts.length - 1];
  }

  function pickFormation(season) {
    const list = (typeof FORMATIONS === "function" || typeof FORMATIONS === "object") && Array.isArray(FORMATIONS) ? FORMATIONS : [];
    const my = myOf(season);
    const sheet = document.createElement("div");
    sheet.className = "ml-sheet";
    sheet.innerHTML = '<div class="ml-sheet-in"><b>اختار الخطة</b><div class="ml-fgrid">' +
      list.map(function (f) {
        return '<button type="button" class="' + (f.id === my.formation ? "on" : "") + '" data-f="' + f.id + '">' + esc2(f.id) + '</button>';
      }).join("") + '</div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelectorAll("[data-f]").forEach(function (btn) {
      btn.onclick = function () {
        const id = btn.getAttribute("data-f");
        my.formation = id;
        my.starters = new Array(11).fill(null);
        my.bench = new Array(4).fill(null);
        season.myRating = 0;
        saveSeason(season);
        sheet.remove();
        screenMyLeagueSquad();
      };
    });
  }

  function openSlotPicker(season, area, index) {
    const my = myOf(season);
    const roles = (typeof formationRoleSlots === "function") ? formationRoleSlots(my.formation) : [];
    const groups = (typeof formationSlots === "function") ? formationSlots(my.formation) : [];
    const role = area === "starters" ? roles[index] : "";
    const grp = area === "starters" ? groups[index] : "";
    const used = {};
    my.starters.forEach(function (n, i) { if (n && !(area === "starters" && i === index)) used[n] = true; });
    my.bench.forEach(function (n, i) { if (n && !(area === "bench" && i === index)) used[n] = true; });

    const list = my.store.filter(function (name) {
      if (used[name]) return false;
      const p = findPlayer(name);
      if (!p) return false;
      if (!role) return true;
      if (typeof playsRole === "function" && playsRole(p, role)) return true;
      if (typeof playsGroup === "function" && grp) return playsGroup(p, grp);
      return false;
    }).sort(function (a, b) {
      const pa = findPlayer(a) || {}, pb = findPlayer(b) || {};
      return (Number(pb.r) || 0) - (Number(pa.r) || 0);
    });

    const sheet = document.createElement("div");
    sheet.className = "ml-sheet";
    const current = my[area][index];
    sheet.innerHTML = '<div class="ml-sheet-in">' +
      '<div class="ml-sheet-h"><b>' + (area === "starters" ? esc2(slotLabel(role)) : "بديل") + '</b>' +
      '<button type="button" class="ml-x" data-close="1">×</button></div>' +
      (current ? '<button type="button" class="ml-clear" data-clear="1">شيل ' + esc2(shortName(current)) + ' من المكان</button>' : "") +
      '<div class="ml-sheet-list">' +
      (list.length ? list.map(function (name) {
        const p = findPlayer(name) || {};
        const club = (poolEntry(name) || {}).club || p.club || "";
        return '<button type="button" class="ml-pickrow" data-pick="' + esc2(name) + '">' +
          '<b>' + esc2(name) + '</b><small>' + esc2(club) + '</small>' +
          '<span class="rt">' + (p.r || "") + '</span></button>';
      }).join("") : '<div class="ml-note">مفيش لاعيبة في مخزنك ينفعوا للمكان ده. اشتري من سوق الدوري.</div>') +
      '</div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector('[data-close]').onclick = function () { sheet.remove(); };
    const clearBtn = sheet.querySelector("[data-clear]");
    if (clearBtn) clearBtn.onclick = function () {
      my[area][index] = null;
      season.myRating = squadRating(my);
      saveSeason(season);
      sheet.remove();
      screenMyLeagueSquad();
    };
    sheet.querySelectorAll("[data-pick]").forEach(function (btn) {
      btn.onclick = function () {
        my[area][index] = btn.getAttribute("data-pick");
        season.myRating = squadRating(my);
        saveSeason(season);
        sheet.remove();
        screenMyLeagueSquad();
      };
    });
  }

  /* ---------- سوق الدوري ---------- */
  function screenMyLeagueMarket() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenMyLeagueMarket);
    const st = load();
    const season = seasonOf(st);
    if (!season) return navRedirect(screenMyLeaguePick);
    const league = EN.leagueById(st.current);
    const my = myOf(season);
    const pool = EN.leaguePool(st.current);
    const coins = Number(my.currency) || 0;
    const owned = {};
    my.store.forEach(function (n) { owned[n] = true; });

    const rows = pool.map(function (p) {
      const have = !!owned[p.n];
      const price = leaguePrice(p.r);
      const can = coins >= price;
      const action = have
        ? '<button type="button" class="ml-sellbtn" data-sell="' + esc2(p.n) + '">بيع · ' + fmtCoins(sellPrice(p.r)) + '</button>'
        : '<button type="button" class="ml-buybtn' + (can ? "" : " no") + '" data-buy="' + esc2(p.n) + '">' + fmtCoins(price) + ' عملة</button>';
      return '<div class="ml-mrow' + (have ? " mine" : "") + '">' + crest(p.club, 18) +
        '<span class="who"><b>' + esc2(p.n) + '</b><small>' + esc2(p.club) + '</small></span>' +
        '<span class="rt">' + p.r + '</span>' + action + '</div>';
    }).join("");

    app.innerHTML = '<div class="ml-screen">' +
      '<div class="ml-head"><h1>سوق الدوري</h1><button class="ml-back" id="ml-back" type="button">رجوع</button></div>' +
      '<div class="ml-lgh"><div class="ml-lgbox">' + leagueLogo(league, 26) + '</div>' +
      '<div><div class="ml-lgnm">' + esc2(league.name) + '</div><div class="ml-lgsub">' + pool.length + ' لاعب متاح · لاعيبة الدوري ده بس</div></div>' +
      '<div class="ml-pill">' + fmtCoins(coins) + ' عملة</div></div>' +
      '<div class="ml-box ml-grow"><div class="ml-box-h"><b>لاعيبة الدوري</b><small>الأعلى تقييم الأول</small><span>' + my.store.length + ' في مخزنك</span></div>' +
      '<div class="ml-box-b ml-scroll">' + rows + '</div></div></div>';

    $id("ml-back").onclick = () => navBack(screenMyLeagueSquad);
    app.querySelectorAll("[data-buy]").forEach(function (btn) {
      btn.onclick = function () { buyLeaguePlayer(btn.getAttribute("data-buy")); };
    });
    app.querySelectorAll("[data-sell]").forEach(function (btn) {
      btn.onclick = function () { confirmSell(btn.getAttribute("data-sell")); };
    });
  }

  function fmtCoins(n) {
    if (typeof formatCoins === "function") return formatCoins(n);
    return Number(n || 0).toLocaleString("en-US");
  }

  function buyLeaguePlayer(name) {
    const st = load();
    const season = seasonOf(st);
    if (!season) return;
    const my = myOf(season);
    const entry = EN.leaguePool(st.current).find(function (p) { return p.n === name; });
    if (!entry) return toast("اللاعب ده مش من لاعيبة الدوري");
    if (my.store.indexOf(name) >= 0) return toast("اللاعب ده عندك");
    const price = leaguePrice(entry.r);
    if (!Number.isSafeInteger(price) || price <= 0) return toast("سعر اللاعب مش متاح");
    if ((Number(my.currency) || 0) < price) return toast("رصيد عملة الدوري مش كافي");
    my.currency = (Number(my.currency) || 0) - price;
    my.store.push(name);
    saveSeason(season);
    toast("اشتريت " + name + " · " + fmtCoins(price) + " عملة");
    screenMyLeagueMarket();
  }

  /* بيع لاعب من مخزنك: تأكيد الأول، وبعدها 60% من سعر الشراء بعملة الدوري */
  function confirmSell(name) {
    const st = load();
    const season = seasonOf(st);
    if (!season) return;
    const my = myOf(season);
    if (my.store.indexOf(name) < 0) return toast("اللاعب ده مش في مخزنك");
    const p = findPlayer(name) || {};
    const entry = EN.leaguePool(st.current).find(function (x) { return x.n === name; }) || {};
    const back = sellPrice(entry.r || p.r);
    const inXI = my.starters.indexOf(name) >= 0 || my.bench.indexOf(name) >= 0;
    const sheet = document.createElement("div");
    sheet.className = "ml-sheet";
    sheet.innerHTML = '<div class="ml-sheet-in">' +
      '<div class="ml-sheet-h"><b>بيع اللاعب</b><button type="button" class="ml-x" data-close="1">×</button></div>' +
      '<div class="ml-sellrow">' + crest(entry.club || p.club, 22) +
      '<span class="who"><b>' + esc2(name) + '</b><small>' + esc2(entry.club || p.club || "") + '</small></span>' +
      '<span class="rt">' + (entry.r || p.r || "") + '</span></div>' +
      '<div class="ml-sellsum"><span>هترجع من البيع</span><b>+' + fmtCoins(back) + ' عملة</b></div>' +
      (inXI ? '<div class="ml-note">اللاعب ده في تشكيلتك، فهيتشال منها والمكان يفضل فاضي.</div>' : "") +
      '<div class="ml-formrow"><button type="button" class="ml-form" data-close="1">إلغاء</button>' +
      '<button type="button" class="ml-buy" data-ok="1">تأكيد البيع</button></div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelectorAll("[data-close]").forEach(function (b) { b.onclick = function () { sheet.remove(); }; });
    sheet.querySelector("[data-ok]").onclick = function () { sheet.remove(); sellLeaguePlayer(name); };
  }

  function sellLeaguePlayer(name) {
    const st = load();
    const season = seasonOf(st);
    if (!season) return;
    const my = myOf(season);
    const i = my.store.indexOf(name);
    if (i < 0) return toast("اللاعب ده مش في مخزنك");
    const entry = EN.leaguePool(st.current).find(function (p) { return p.n === name; }) || findPlayer(name) || {};
    const back = sellPrice(entry.r);
    my.store.splice(i, 1);
    my.starters = my.starters.map(function (n) { return n === name ? null : n; });
    my.bench = my.bench.map(function (n) { return n === name ? null : n; });
    my.currency = (Number(my.currency) || 0) + back;
    season.myRating = squadRating(my);
    saveSeason(season);
    toast("بعت " + name + " · +" + fmtCoins(back) + " عملة");
    screenMyLeagueMarket();
  }

  function playRound() {
    const st = load();
    const season = seasonOf(st);
    if (!season) return navRedirect(screenMyLeaguePick);
    if (season.done) return restartSeason();
    if (!window.ggCoach || typeof window.ggCoach.start !== "function") return toast("وضع المدرب مش جاهز");
    const my = myOf(season);
    const names = my.starters.filter(Boolean);
    if (names.length !== 11) {
      toast("كمّل 11 لاعب في تشكيلة الدوري الأول");
      return screenMyLeagueSquad();
    }
    const team = names.map(function (n) { return findPlayer(n); });
    if (team.some(function (p) { return !p; })) {
      toast("راجع لاعيبة تشكيلة الدوري");
      return screenMyLeagueSquad();
    }
    const opp = EN.opponentOf(season);
    if (!opp) return toast("مفيش ماتش في الجولة دي");
    const level = pushLevelLocal({
      id: "ml-" + season.leagueId,
      name: opp.club,
      min: clamp(opp.rating - 3, 55, 95),
      max: clamp(opp.rating + 3, 58, 97),
      target: clamp(opp.rating, 58, 95),
      coachTarget: clamp(opp.rating - 10, 55, 92)
    });
    /* الماتش بيلعب بتشكيلة الدوري: بنبدّل بوابة الفريق مؤقتًا وقت الماتش بس */
    attachLeagueSetup(team, my, leagueCoach(level, team));
    MATCH = { leagueId: season.leagueId, round: season.round, opp: opp.club, done: false };
    watchResult();
    window.ggCoach.start(level.id);
  }

  /* مستوى الكمبيوتر بيتحط في ليستة مستويات المدرب، وبعدها بنادي ggCoach.start بنفس الـ id */
  function pushLevelLocal(lv) {
    if (typeof COMPUTER_DIFFICULTIES !== "undefined" && Array.isArray(COMPUTER_DIFFICULTIES)) {
      const i = COMPUTER_DIFFICULTIES.findIndex(function (x) { return x.id === lv.id; });
      if (i >= 0) COMPUTER_DIFFICULTIES[i] = lv; else COMPUTER_DIFFICULTIES.push(lv);
    }
    return lv;
  }

  let LEAGUE_SETUP_BACK = null;

  /* مدرب حقيقي بكارت (المحرك بيرسم كارت المدرب، فمينفعش مدرب وهمي) */
  function leagueCoach(level, team) {
    try {
      const avg = team.length ? Math.round(team.reduce(function (a, p) { return a + (Number(p.r) || 0); }, 0) / team.length) : 75;
      const list = (typeof COACHES !== "undefined" && Array.isArray(COACHES)) ? COACHES : [];
      const near = list.filter(function (c) { return Math.abs((Number(c.r) || 0) - avg) <= 6; });
      if (near.length) return near[0];
      if (list.length) return list.slice().sort(function (a, b) { return Math.abs((a.r || 0) - avg) - Math.abs((b.r || 0) - avg); })[0];
    } catch (e) { }
    try { if (typeof aiClubTeam === "function") return aiClubTeam(level).coach; } catch (e) { }
    return null;
  }

  function attachLeagueSetup(team, my, coach) {
    if (typeof window.getClubMatchSetup !== "function" || LEAGUE_SETUP_BACK) return;
    const original = window.getClubMatchSetup;
    LEAGUE_SETUP_BACK = original;
    window.getClubMatchSetup = function () {
      return {
        club: { starters: my.starters.slice(), bench: my.bench.slice(), formation: my.formation, confirmed: true },
        team: team.slice(),
        bench: my.bench.map(function (n) { return n ? findPlayer(n) : null; }),
        coach: coach || { n: "مدرب", r: 70 }
      };
    };
  }

  function detachLeagueSetup() {
    if (!LEAGUE_SETUP_BACK) return;
    window.getClubMatchSetup = LEAGUE_SETUP_BACK;
    LEAGUE_SETUP_BACK = null;
  }

  function watchResult() {
    if (OBSERVER) return;
    if (typeof MutationObserver !== "function") return;
    const root = document.getElementById("app");
    if (!root) return;
    OBSERVER = new MutationObserver(function () {
      if (!MATCH || MATCH.done) return;
      const box = document.querySelector(".ggm-result");
      if (!box) return;
      recordResult(box);
    });
    OBSERVER.observe(root, { childList: true, subtree: true });
  }

  function recordResult(box) {
    const cg = window.ggCoach && window.ggCoach.state;
    if (!cg || cg.live) return;
    const st = load();
    const season = seasonOf(st);
    if (!season) return;
    MATCH.done = true;
    detachLeagueSetup();
    const oppClub = MATCH.opp;
    const feed = Array.isArray(cg.feed) ? cg.feed : [];
    const mineGoals = feed.filter(function (e) { return e.type === "goal" && e.mine; })
      .map(function (e) { return { n: e.who || "", a: e.assist || "", m: e.m || 0, pen: !!e.pen }; });
    const mineCards = feed.filter(function (e) { return (e.type === "yellow" || e.type === "red") && e.mine; })
      .map(function (e) { return { n: e.who || "", t: e.type === "red" ? "r" : "y" }; });
    const oppCards = feed.filter(function (e) { return (e.type === "yellow" || e.type === "red") && !e.mine; })
      .map(function (e) { return { n: e.who || "", t: e.type === "red" ? "r" : "y" }; });
    const gf = Math.max(0, Number(cg.scoreMe) || 0);
    const ga = Math.max(0, Number(cg.scoreOpp) || 0);
    const oppGoals = EN.oppGoalsFor(season, oppClub, ga, "r" + season.round);
    const next = EN.applyRound(season, { gf: gf, ga: ga, goals: mineGoals, cards: mineCards, oppGoals: oppGoals, oppCards: oppCards });
    /* مكافأة الماتش بعملة الدوري */
    const myNext = myOf(next);
    const diff = oppDifficulty((season.clubs || []).reduce(function (found, c) { return found || (c.club === oppClub ? c.rating : 0); }, 0));
    const reward = matchReward(diff, gf, ga);
    myNext.currency = (Number(myNext.currency) || 0) + reward;
    /* مكافأة البطل مرة واحدة، وبتتحسب بس لو الموسم خلص وهو الأول */
    const finalRows = EN.standings(next);
    const finalMe = finalRows.find(function (r) { return r.isMe; });
    let champion = 0;
    if (next.done && !myNext.championBonus) {
      myNext.championBonus = true;
      if (finalMe && finalMe.pos === 1) { champion = LEAGUE_CHAMPION_BONUS; myNext.currency += champion; }
    }
    next.myRating = myRating();
    st.seasons[st.current] = next;
    save(st);
    const rows = EN.standings(next);
    const me = rows.find(function (r) { return r.isMe; });
    const res = gf > ga ? "فوز" : gf === ga ? "تعادل" : "خسارة";
    if (box && box.parentNode) {
      const card = document.createElement("div");
      card.className = "ml-rescard";
      card.innerHTML = 'الجولة ' + (next.round) + ' · <b>' + res + '</b> · المركز <b>' + (me ? me.pos : "-") + '</b> · ' + (me ? me.pts : 0) + ' نقطة' +
        '<br><span style="color:#ffdd86">+' + fmtCoins(reward) + ' عملة</span>' +
        (champion ? ' <span style="color:#ffdd86">· بطل الموسم +' + fmtCoins(champion) + '</span>' : '');
      box.parentNode.insertBefore(card, box);
    }
    const again = document.getElementById("ggm-again");
    if (again) {
      again.textContent = next.done ? "نهاية الموسم" : "رجوع للدوري";
      again.onclick = function () { MATCH = null; next.done ? screenMyLeagueEnd() : screenMyLeague(); };
    }
  }

  /* ---------- نهاية الموسم ---------- */
  /* كأس ذهبي مرسوم (مش إيموجي) عشان يطلع ذهبي على كل الأجهزة */
  function cupSVG(px) {
    const size = px || 82;
    return '<svg class="ml-cupsvg" viewBox="0 0 64 64" width="' + size + '" height="' + size + '" aria-hidden="true">' +
      '<defs><linearGradient id="ml-gold" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fff6d0"/><stop offset=".42" stop-color="#ffdd86"/><stop offset="1" stop-color="#c68a1c"/>' +
      '</linearGradient></defs>' +
      '<path d="M17 7h30v11a15 15 0 0 1-30 0V7z" fill="url(#ml-gold)"/>' +
      '<path d="M17 11H9.5v4.5A10.5 10.5 0 0 0 20 26" fill="none" stroke="url(#ml-gold)" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M47 11h7.5v4.5A10.5 10.5 0 0 1 44 26" fill="none" stroke="url(#ml-gold)" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M28.5 32h7v8.5h-7z" fill="url(#ml-gold)"/>' +
      '<path d="M21 40.5h22l-2.5 7h-17z" fill="url(#ml-gold)"/>' +
      '<rect x="17" y="47.5" width="30" height="7.5" rx="2.4" fill="url(#ml-gold)"/>' +
      '<circle cx="23.5" cy="13.5" r="2.4" fill="#fffbe8" opacity=".8"/>' +
      '<circle cx="53" cy="8" r="1.7" fill="#fff6d0" opacity=".9"/>' +
      '<circle cx="11" cy="16" r="1.2" fill="#fff6d0" opacity=".75"/>' +
      '</svg>';
  }

  function screenMyLeagueEnd() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenMyLeagueEnd);
    const st = load();
    const season = seasonOf(st);
    if (!season) return navRedirect(screenMyLeaguePick);
    if (!season.done) return navRedirect(screenMyLeague);
    const league = EN.leagueById(st.current);
    const rows = EN.standings(season);
    const me = rows.find(function (r) { return r.isMe; }) || { pos: 0, pts: 0, w: 0, d: 0, l: 0 };
    const top = rows[0] || {};
    const my = myOf(season);
    const isChamp = me.pos === 1;
    const record = me.w + " فوز · " + me.d + " تعادل · " + me.l + " خسارة";

    const hero = isChamp
      ? '<div class="ml-endchamp">' +
          '<div class="ml-crestwrap">' +
            '<span class="ml-crestglow"></span>' +
            '<div class="ml-crestbox">' + crest(myClub() || myName(), 84) + '</div>' +
            '<div class="ml-crestcup">' + cupSVG(30) + '</div>' +
          '</div>' +
          '<div class="ml-endtag">بطل الدوري</div>' +
          '<div class="ml-endclub">' + esc2(myClub() || myName()) + '</div>' +
          '<div class="ml-endlg">' + esc2(league.name) + '</div>' +
          '<div class="ml-endpt"><b>' + me.pts + '</b><small>نقطة</small></div>' +
          (my.championBonus ? '<div class="ml-endbon">+' + fmtCoins(LEAGUE_CHAMPION_BONUS) + ' عملة مكافأة البطل</div>' : "") +
          '<div class="ml-note">' + record + '</div>' +
        '</div>'
      : '<div class="ml-endchamp plain">' +
          '<div class="ml-endmid">' +
            '<div class="ml-endbig">' + (me.pos || "-") + '</div>' +
            '<div class="ml-endlbl">المركز النهائي</div>' +
            '<div class="ml-endpt"><b>' + me.pts + '</b><small>نقطة</small></div>' +
            '<div class="ml-note">' + record + '</div>' +
          '</div>' +
          '<div class="ml-endwin2">' +
            '<div class="ml-endwin-h">بطل الدوري</div>' +
            '<div class="ml-endwin-r">' + crest(top.club, 24) +
              '<span class="who"><b>' + esc2(top.club || "-") + '</b><small>المركز الأول</small></span>' +
              '<span class="rt">' + (top.pts || 0) + '</span></div>' +
          '</div>' +
        '</div>';

    app.innerHTML = '<div class="ml-screen">' +
      '<div class="ml-head"><h1>نهاية الموسم</h1><button class="ml-back" id="ml-back" type="button">رجوع</button></div>' +
      hero +
      '<button class="btn w" id="ml-new" type="button">موسم جديد</button>' +
      '<button class="btn g" id="ml-final" type="button">الترتيب النهائي</button>' +
      '</div>';

    $id("ml-back").onclick = () => navBack(screenMyLeague);
    $id("ml-new").onclick = restartSeason;
    $id("ml-final").onclick = screenMyLeagueTable;
  }

  /* ---------- الـ API ---------- */
  window.ggMyLeague = {
    open: function () {
      const st = load();
      if (st.current && st.seasons[st.current]) return screenMyLeague();
      return screenMyLeaguePick();
    },
    home: screenMyLeague,
    pick: screenMyLeaguePick,
    table: screenMyLeagueTable,
    rounds: screenMyLeagueRounds,
    players: screenMyLeaguePlayers,
    team: screenMyLeagueSquad,
    market: screenMyLeagueMarket,
    play: playRound,
    start: startSeason,
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) { } }
  };
})();
