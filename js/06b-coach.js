/* ================= وضع المدرب (COACH MODE) ================= */
/* وضع مستقل تمامًا عن مسار المباراة العادي.
   مش بيلمس 07-game-end.js ولا 08-simulation.js ولا 10-network.js.
   بياخد منهم دوال موجودة بس (قراءة): simulate(), aiClubTeam(), formationSlots(),
   lineupBaseRating(), coachAdjustedPower(), getClubMatchSetup(), toast/esc/beep.
   حالته كلها في CG (مش S)، وشاشته واستايلاته هنا. */
(function () {
  const HALF_MS = 30000;          /* 30 ثانية لكل شوط */
  const HALF_MINUTES = 45;        /* 45 دقيقة مباراة لكل شوط */
  const TICK_MS = 100;
  const NEWS_MS = 2000;   /* الحدث بيظهر ثانيتين، وعداد المباراة واقف طول المدة دي */
  const MAX_SUBS = 4;             /* أقصى عدد تبديلات في المباراة */
  const SUB_WINDOW_MS = 10000;    /* 10 ثواني لاختيار التبديل والساعة واقفة */

  const CG = {
    live: false, phase: "idle", preMatchReady: false, level: null, opp: null,
    names: [], players: [], benchSlots: [], benchNames: [], slots: [], formation: null, ownedFormations: [], coach: null, seed: 0,
    half: 1, elapsed: 0, minute: 1, running: false, paused: false, halftime: false,
    scoreMe: 0, scoreOpp: 0, feed: [], future: [], mine: true,
    subsLeft: MAX_SUBS, subOpen: false, subIn: -1, subOut: -1, subTimer: null,
    timer: null, lastTs: 0, myName: "فريقي", oppName: "الخصم",
    tactics: null, tacticsBreakdown: null, split: null, oppSplit: null,
    used: [], sentOff: [], openCard: -1,
    penOpen: false, penTimer: null, penLeft: 0, penMine: true, penFoul: "",
    benchPick: -1, benchVisible: false, tacticsView: "lineup", suppressClick: false,
    finalRatings: null, finalOppRatings: null, finalMvp: null, pickFormation: null
  };

  const el = id => document.getElementById(id);

  /* ---------- استايلات الوضع (جوّه الملف عشان مفيش تعديل في app.css) ---------- */
  function injectStyles() {
    if (el("ggm-style")) return;
    const style = document.createElement("style");
    style.id = "ggm-style";
    style.textContent = `
.ggm-wrap{display:flex;flex-direction:column;gap:10px}
.ggm-bar{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ggm-badge{border:1px solid var(--line);background:var(--card);border-radius:999px;padding:6px 12px;font-size:12px;font-weight:900;color:var(--mu)}
.ggm-score{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 10px}
.ggm-side{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0}
.ggm-side small{font-size:11.5px;font-weight:800;color:var(--mu);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ggm-num{font-size:32px;font-weight:900;line-height:1.1}
.ggm-clock{font-size:13px;font-weight:900;color:var(--ac);min-width:44px;text-align:center}
.ggm-feed{display:flex;flex-direction:column;gap:6px;max-height:56vh;overflow:auto;scrollbar-width:none;-ms-overflow-style:none}
.ggm-feed::-webkit-scrollbar{width:0;height:0}
.ggm-ev .ac{width:9px;height:9px;border-radius:50%;display:inline-block;background:#2ee08a}
.ggm-ev .ac.keypass{background:#f6c453}
.ggm-ev .ac.save{background:#5aa9ff}
.ggm-ev .ac.error{background:#ff5d5d}
.ggm-ev .ac.combo{background:#9d7bff}
.ggm-pill{padding:0 6px;font-size:11px;min-height:38px;white-space:nowrap}
.ggm-lineup{--card-w:58px;padding:26px 4px 16px;gap:8px;margin:0;overflow:visible}
.ggm-lineup .pitch-row{overflow:visible;padding:4px 0}
.ggm-lineup .pitch-player{overflow:visible}
.ggm-lineup .pitch-row{justify-content:space-evenly;gap:2px}
.ggm-lineup .pitch-player{position:relative}
.ggm-rt-badge{position:absolute;top:-6px;left:50%;transform:translateX(-50%);z-index:3;font:900 10.5px Cairo,sans-serif;padding:1px 6px;border-radius:999px;background:#2ee08a;color:#04150d;box-shadow:0 2px 6px rgba(0,0,0,.45)}
.ggm-rt-badge.mid{background:#f6c453;color:#241a02}
.ggm-rt-badge.low{background:#ff5d5d;color:#2a0606}
.ggm-lineup-head{display:flex;align-items:center;justify-content:space-between;font:900 12px Cairo,sans-serif;color:var(--tx)}
.ggm-lineup-head small{color:var(--mu);font-weight:700}
.ggm-stats{display:flex;flex-direction:column;gap:8px}
.ggm-st-head{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:rgba(46,224,138,.07);border:1px solid rgba(46,224,138,.22);border-radius:14px;padding:10px 8px}
.ggm-st-team{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0}
.ggm-st-team small{font:800 11px Cairo,sans-serif;color:var(--tx);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ggm-st-score{display:flex;flex-direction:column;align-items:center;gap:2px}
.ggm-st-score b{font:900 24px Cairo,sans-serif;color:var(--tx)}
.ggm-st-sc{display:flex;gap:8px;align-items:center}.ggm-st-sc em,.ggm-st-sc i{font-style:normal}
.ggm-st-score span{font:800 11px Cairo,sans-serif;color:var(--mu)}
.ggm-stats-c{gap:0}
.ggm-st-row{display:grid;grid-template-columns:56px 1fr 56px;align-items:center;gap:6px;padding:7px 4px;border-bottom:1px solid rgba(255,255,255,.06)}
.ggm-st-row span{text-align:center;font:800 12px Cairo,sans-serif;color:var(--mu)}
.ggm-st-row b{text-align:center;font:900 13px Cairo,sans-serif;color:var(--tx)}
.ggm-st-row b.hi{color:var(--ac)}
.ggm-st-row b.hi.opp{color:#ff9a7f}
.ggm-stat-row{display:grid;grid-template-columns:42px 1fr 42px;align-items:center;gap:8px}
.ggm-stat-row b{font:900 12px Cairo,sans-serif;text-align:center}
.ggm-stat-mid{display:flex;flex-direction:column;gap:3px}
.ggm-stat-mid span{font:800 10.5px Cairo,sans-serif;color:var(--mu);text-align:center}
.ggm-stat-bar{display:flex;height:6px;border-radius:999px;overflow:hidden;background:rgba(255,255,255,.08)}
.ggm-stat-bar i{display:block;height:100%;background:#2ee08a}
.ggm-stat-bar i.opp{background:#ff7a59}
.ggm-rt{display:flex;flex-direction:column;gap:6px}
.ggm-rt-row{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.03);border:1px solid var(--line);border-radius:12px;padding:8px 10px}
.ggm-rt-row b{font-size:13px;font-weight:900;min-width:34px;text-align:center;border-radius:8px;padding:2px 4px;background:rgba(46,224,138,.14);color:#2ee08a}
.ggm-rt-row.mid b{background:rgba(246,196,83,.14);color:#f6c453}
.ggm-rt-row.low b{background:rgba(255,93,93,.14);color:#ff5d5d}
.ggm-rt-row span{flex:1;font-size:12px;font-weight:800}
.ggm-rt-row small{font-size:10.5px;color:var(--mu);font-weight:700}
.ggm-ev{display:flex;gap:8px;align-items:center;background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:11px;padding:7px 10px;font-size:12.5px;font-weight:700}
.ggm-ev b{color:var(--ac);font-weight:900}
.ggm-ev.opp b{color:var(--bad)}
.ggm-ev i.yc,.ggm-ev i.rc{display:inline-block;width:8px;height:11px;border-radius:1.5px;vertical-align:-1px}
.ggm-ev i.yc{background:#f5c451}
.ggm-ev i.rc{background:#ff5d5d}
.ggm-ev i{font-style:normal;color:var(--mu);font-weight:900;min-width:26px;font-size:11.5px}
.ggm-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ggm-empty{color:var(--mu);font-size:12px;font-weight:700;text-align:center;padding:10px}
.ggm-note{color:var(--mu);font-size:11px;font-weight:700;text-align:center;line-height:1.5}
.ggm-title{color:var(--mu);font-size:12px;font-weight:900;margin-top:2px}
.ggm-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px}
.ggm-card-title{font-size:12.5px;font-weight:900;color:var(--tx)}
.ggm-chips{display:flex;flex-wrap:wrap;gap:6px}
.ggm-chip{border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--tx);border-radius:999px;padding:8px 12px;font:800 12px Cairo,sans-serif;cursor:pointer}
.ggm-chip.on{border-color:var(--ac);background:rgba(46,224,138,.16);color:var(--ac)}
.ggm-range{width:100%;accent-color:var(--ac);height:26px}
.ggm-tactics-foot{position:static;display:flex;flex-direction:column;gap:8px;padding:8px 0 calc(env(safe-area-inset-bottom,0px) + 4px);background:linear-gradient(to top,var(--bg) 78%,rgba(7,19,13,0))}
.ggm-summary{display:flex;flex-direction:column;gap:4px;background:rgba(46,224,138,.06);border:1px solid rgba(46,224,138,.25);border-radius:13px;padding:10px 12px}
.ggm-summary-row{display:flex;align-items:center;justify-content:space-between;font-size:12.5px;font-weight:800}
.ggm-summary-row b{font-size:15px;color:var(--ac)}
.ggm-summary-note{color:var(--mu);font-size:11px;font-weight:700}
.ggm-summary.ggm-sticky{position:sticky;top:0;z-index:20;flex-direction:row;gap:10px;background:#0b1f15;box-shadow:0 6px 14px rgba(0,0,0,.45)}
.ggm-sum-col{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:12px;font-weight:800}
.ggm-sum-col b{font-size:20px;color:var(--ac);line-height:1}
.ggm-sum-col small{font-size:11px;color:var(--mu);font-weight:800}
.ggm-sum-bar{width:100%;height:6px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
.ggm-sum-bar i{display:block;height:100%;background:var(--ac);border-radius:99px;transition:width .15s}
.ggm-sec{border:1px solid var(--line);border-radius:14px;background:rgba(255,255,255,.02);overflow:hidden}
.ggm-sec-h{width:100%;display:flex;align-items:center;gap:8px;padding:12px 14px;background:none;border:0;color:var(--tx);font:900 14px Cairo,sans-serif;cursor:pointer;text-align:start}
.ggm-sec-h span{flex:1}
.ggm-sec-h em{font-style:normal;min-width:20px;height:20px;border-radius:99px;background:rgba(46,224,138,.18);color:var(--ac);font-size:11px;line-height:20px;text-align:center}
.ggm-sec-h em:empty{display:none}
.ggm-sec-h i{font-style:normal;transition:transform .15s;transform:rotate(90deg)}
.ggm-sec-h.open i{transform:rotate(-90deg)}
.ggm-sec-b{padding:0 12px 12px;display:flex;flex-direction:column;gap:10px}
.ggm-sec-b[hidden]{display:none}
.ggm-grp{display:flex;flex-direction:column;gap:4px}
.ggm-opt{display:flex;align-items:center;gap:8px}
.ggm-opt .ggm-chip{flex:0 0 104px;padding:6px 8px;text-align:center}
.ggm-opt .ggm-range{flex:1;min-width:0;opacity:.35}
.ggm-opt.on .ggm-range{opacity:1}
.ggm-opt b{flex:0 0 26px;text-align:center;font-size:12px;color:var(--mu)}
.ggm-opt.on b{color:var(--ac)}
.ggm-std{flex:1;color:var(--mu);font-size:11px;font-weight:700}
.ggm-lbl{flex:0 0 104px;font-size:12px;font-weight:800;padding:0 8px}
.ggm-sheet{position:fixed;inset:0;z-index:99998;background:rgba(3,10,7,.74);display:flex;align-items:flex-end;justify-content:center}
.ggm-sheet-in{width:100%;max-width:520px;background:var(--card);border:1px solid var(--line);border-radius:18px 18px 0 0;padding:14px 14px calc(env(safe-area-inset-bottom,0px) + 14px);display:flex;flex-direction:column;gap:10px;max-height:88vh;overflow:auto}
.ggm-sheet-title{font-size:14px;font-weight:900}
.ggm-sheet-note{font-size:11.5px;font-weight:700;color:var(--mu);line-height:1.5}
.ggm-timer{height:6px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden}
.ggm-timer i{display:block;height:100%;width:100%;background:var(--ac)}
.ggm-plist{display:flex;flex-direction:column;gap:6px}
.ggm-pf{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;column-gap:8px;row-gap:1px;align-items:center;border:1px solid var(--line);background:rgba(255,255,255,.03);border-radius:11px;padding:7px 10px}
.ggm-pf b{grid-column:1;grid-row:1 / span 2;min-width:36px;text-align:center;font:900 12.5px Cairo,sans-serif;border-radius:8px;padding:5px 6px;background:rgba(46,224,138,.14);color:#2ee08a}
.ggm-pf b.mid{background:rgba(246,196,83,.14);color:#f6c453}
.ggm-pf b.low{background:rgba(255,93,93,.14);color:#ff5d5d}
.ggm-pf span{grid-column:2;font:900 12.5px Cairo,sans-serif;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggm-pf small{grid-column:2;font:700 10.5px Cairo,sans-serif;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggm-p{display:flex;align-items:center;justify-content:space-between;gap:8px;border:1px solid var(--line);background:rgba(255,255,255,.03);border-radius:11px;padding:9px 11px;font-size:13px;font-weight:800;color:var(--tx);cursor:pointer;text-align:right}
.ggm-p.sel{border-color:var(--ac);background:rgba(46,224,138,.14)}
.ggm-p small{color:var(--mu);font-weight:800;font-size:11.5px}
.ggm-p.off{opacity:.4}
.ggm-half{position:fixed;inset:0;z-index:99997;display:flex;align-items:center;justify-content:center;background:rgba(3,10,7,.82);padding:20px}
.ggm-half-in{width:100%;max-width:340px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
.ggm-half-in small{color:var(--mu);font-weight:900;font-size:12px}
.ggm-half-in b{font-size:34px;font-weight:900}
.ggm-result{display:flex;flex-direction:column;align-items:center;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;text-align:center}
.ggm-result small{color:var(--mu);font-weight:900;font-size:12px}
.ggm-result b{font-size:26px;font-weight:900}
.ggm-result .ggm-final{font-size:40px;font-weight:900;letter-spacing:2px;display:flex;align-items:center;justify-content:center;gap:12px}
.ggm-result .ggm-final b{font-size:40px}
.ggm-result .ggm-final b.opp{color:#ff8f70}
.ggm-result .ggm-final i{font-size:26px;color:var(--mu);font-style:normal}
.ggm-mvp{border:1px solid rgba(245,196,81,.35);background:rgba(245,196,81,.07);border-radius:12px;padding:10px 12px;font-size:12.5px;font-weight:800}
.ggm-top{display:flex;flex-direction:column;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px 12px}
.ggm-comp{text-align:center;font-size:10.5px;font-weight:900;letter-spacing:.5px;color:var(--mu)}
.ggm-board{display:grid;grid-template-columns:1fr auto auto auto 1fr;align-items:center;gap:6px}
.ggm-crest{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#04160d;background:linear-gradient(140deg,#2ee08a,#0f8f56);margin:0 auto}
.ggm-crest.opp{background:linear-gradient(140deg,#8fa7ff,#3b5bd9);color:#f2f5ff}
.ggm-num{font-size:32px;font-weight:900;line-height:1}
.ggm-colon{font-size:20px;font-weight:900;color:var(--mu)}
.ggm-side small{font-size:10.5px;font-weight:800;color:var(--mu);display:block;text-align:center;margin-top:2px;max-width:92px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ggm-minpill{font:900 12px Cairo,sans-serif;color:#04150d;background:var(--ac);border-radius:999px;padding:3px 9px;min-width:34px;text-align:center;direction:ltr}
.ggm-poss{display:flex;align-items:center;gap:8px;font:900 10.5px Cairo,sans-serif;color:var(--mu)}
.ggm-poss i{flex:1;display:flex;height:7px;border-radius:999px;overflow:hidden;background:rgba(255,255,255,.08)}
.ggm-poss i b{display:block;height:100%;width:50%;background:var(--ac);transition:width .3s}
.ggm-poss i b.opp{background:#ff7a59}
.ggm-minwrap{display:flex;align-items:center;gap:8px}
.ggm-min{min-width:44px;text-align:center;font-size:12px;font-weight:900;color:var(--ac);background:rgba(46,224,138,.12);border:1px solid rgba(46,224,138,.35);border-radius:999px;padding:2px 8px}
.ggm-halfbar{flex:1;height:4px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;display:block}
.ggm-halfbar b{display:block;height:100%;width:0;background:var(--ac);transition:width .25s}
.ggm-bars{display:flex;flex-direction:column;gap:4px}
.ggm-barline{display:flex;align-items:center;gap:6px;font-size:10px;font-weight:900;color:var(--mu);direction:ltr}
.ggm-barline i{flex:1;height:5px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;display:block}
.ggm-barline i b{display:block;height:100%;width:50%;background:var(--ac);transition:width .3s}
.ggm-barline.opp i b{background:#6f8bff}
.ggm-mom{display:flex;align-items:center;gap:8px;font-size:10px;font-weight:900;color:var(--mu)}
.ggm-mom i{flex:1;height:6px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;display:block}
.ggm-mom i b{display:block;height:100%;width:50%;background:linear-gradient(90deg,#6f8bff,#2ee08a);transition:width .3s}
.ggm-pitch{position:relative;height:190px;border-radius:14px;overflow:hidden;border:1px solid rgba(46,224,138,.25);background:repeating-linear-gradient(to bottom,#0d2c1d 0 19px,#0b2417 19px 38px)}
.ggm-pitch .ln{position:absolute;background:rgba(255,255,255,.14)}
.ggm-pitch .mid{left:0;right:0;top:50%;height:1px}
.ggm-pitch .circle{left:50%;top:50%;width:56px;height:56px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:none;transform:translate(-50%,-50%)}
.ggm-pitch .box{left:50%;width:96px;height:30px;border:1px solid rgba(255,255,255,.14);transform:translateX(-50%);background:none}
.ggm-pitch .box.t{top:0;border-top:0}
.ggm-pitch .box.b{bottom:0;border-bottom:0}
.ggm-dot{position:absolute;width:13px;height:13px;border-radius:50%;transform:translate(-50%,-50%);transition:left .55s linear,top .55s linear;box-shadow:0 0 0 2px rgba(0,0,0,.35)}
.ggm-dot.me{background:#2ee08a}
.ggm-dot.opp{background:#6f8bff}
.ggm-dot.gk{width:12px;height:12px;opacity:.85}
.ggm-ball{position:absolute;width:9px;height:9px;border-radius:50%;background:#fff;transform:translate(-50%,-50%);transition:left .55s linear,top .55s linear;box-shadow:0 0 8px rgba(255,255,255,.7)}
.ggm-arrows{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.ggm-arrows path{fill:none;stroke:rgba(46,224,138,.22);stroke-width:1.5;stroke-dasharray:5 4;stroke-linecap:round;animation:ggmflow 1.1s linear infinite}
.ggm-arrows path.on{stroke:rgba(46,224,138,.85);stroke-width:2.2}
@keyframes ggmflow{to{stroke-dashoffset:-18}}
.ggm-midmark{position:absolute;left:50%;top:57%;transform:translate(-50%,-50%);font:900 8px Cairo,sans-serif;color:#04160d;background:rgba(46,224,138,.92);border-radius:999px;padding:1px 7px;opacity:0;transition:opacity .3s;pointer-events:none}
.ggm-midmark.on{opacity:1}
.ggm-live{display:flex;align-items:center;justify-content:space-between;font-size:10px;font-weight:900;color:var(--mu)}
.ggm-livewrap{min-height:calc(100dvh - 26px)}
.ggm-news{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;min-height:0;padding:10px 0 0}
.ggm-news-in{width:100%;display:flex;flex-direction:column;align-items:center;gap:5px;animation:overlay-in .22s ease both}
.ggm-news-top{display:flex;align-items:center;gap:8px;font:900 11px Cairo,sans-serif;color:var(--mu)}
.ggm-news-top b{color:var(--ac);font-size:12.5px}
.ggm-news-title{font:900 16px Cairo,sans-serif;color:var(--tx);text-align:center}
.ggm-news-sub{font:800 12px Cairo,sans-serif;color:var(--mu);text-align:center;line-height:1.5}
.ggm-news-card{width:92px;margin-top:6px}
.ggm-news-duo{display:flex;align-items:flex-start;justify-content:center;gap:16px;margin-top:8px}
.ggm-news-duo .ggm-news-card{width:84px;margin-top:0;display:flex;flex-direction:column;align-items:center;gap:2px}
.ggm-news-duo .ggm-news-card .fc{width:84px}
.ggm-news-duo .up{color:#2ee08a;font-size:12px;font-weight:900}
.ggm-news-duo .down{color:#ff5d5d;font-size:12px;font-weight:900}
.ggm-news-card .fc{width:92px;margin:0}
.ggm-livewrap .ggm-top{padding:8px 10px;gap:4px}
.ggm-livewrap .ggm-crest{width:26px;height:26px;font-size:11px}
.ggm-livewrap .ggm-num{font-size:26px}
.ggm-livewrap .ggm-minpill{font-size:11px;padding:2px 7px;min-width:30px}
.ggm-livewrap .ggm-comp{font-size:9.5px}
.ggm-livewrap .ggm-side small{font-size:9.5px}
.ggm-livewrap .ggm-poss{font-size:9.5px}
.ggm-livewrap .ggm-mom span{font-size:9px}
.ggm-livewrap .ggm-live{font-size:9.5px;padding:0 2px}
.ggm-scorers{display:flex;flex-direction:column;gap:3px;margin:2px 0 2px;width:100%}
.ggm-sc-row{display:grid;grid-template-columns:1fr 18px 1fr;align-items:center;gap:6px;font:800 11px Cairo,sans-serif;color:var(--tx)}
.ggm-sc-row span.mine{text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggm-sc-row span.opp{text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--mu)}
.ggm-sc-row i{font-style:normal;font-size:9px;text-align:center;opacity:.7}
.ggm-sc-row b{color:var(--mu);font-weight:900;font-size:11px}
.ggm-coaches{display:flex;justify-content:space-around;align-items:flex-start;gap:10px;padding:8px 2px 6px}
.ggm-coach-team{display:flex;flex:1;min-width:0;flex-direction:column;align-items:center;gap:5px;text-align:center}
.ggm-coach-team .ggm-ovr{margin:0}
.ggm-coach-card{width:clamp(74px,22vw,94px)}
.ggm-coach-card .fc{width:100%;margin:0}
.ggm-coach-caption{font-size:9px;font-weight:800;color:var(--mu);line-height:1.2}
.ggm-coach-performance{display:flex;align-items:center;gap:5px}
.ggm-coach-performance small{font-size:8.5px;font-weight:800;color:var(--mu)}
.ggm-coach-rating{font-size:11px;font-weight:900}
.ggm-ovr{display:inline-flex;align-items:center;gap:3px;margin-inline-start:6px;padding:0 6px;border:1px solid rgba(245,196,81,.45);border-radius:999px;background:rgba(245,196,81,.1);color:#f5c451}
.ggm-ovr small{font-size:8.5px;font-weight:900;letter-spacing:.04em;opacity:.85}
.ggm-ovr b{font-size:12px;font-weight:900;color:inherit}
.ggm-result-actions{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:2px}
.ggm-result-actions .btn{width:100%;font-size:11.5px;padding:0 4px;min-height:46px;line-height:1.25}
.ggm-live b{color:var(--ac);display:inline-flex;align-items:center;gap:5px}
.ggm-live b i{width:6px;height:6px;border-radius:50%;background:var(--ac);animation:pulse 1.1s infinite}
.ggm-dock{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:5px;padding:8px 0 calc(env(safe-area-inset-bottom,0px) + 4px);background:linear-gradient(to top,var(--bg) 72%,rgba(7,19,13,0));overflow:visible}
.ggm-round{width:38px;height:38px;flex:0 0 38px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--tx);font:900 13px Cairo,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer}
.ggm-pill{flex:1;min-height:44px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:900 12.5px Cairo,sans-serif;display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}
.ggm-pill b{color:var(--ac)}
.ggm-pop{position:fixed;left:0;right:0;bottom:66px;z-index:99996;display:flex;justify-content:center;padding:0 10px;pointer-events:none}
.ggm-pop-in{width:100%;max-width:400px;background:rgba(8,20,14,.97);border:1px solid var(--line);border-radius:18px;padding:12px;display:flex;flex-direction:column;align-items:center;gap:8px;box-shadow:0 14px 40px rgba(0,0,0,.6);animation:overlay-in .16s ease both}
.ggm-pop-ico i{width:12px;height:16px;border-radius:2px;display:block}
.ggm-pop-ico i.yc{background:#f5c451}
.ggm-pop-ico i.rc{background:#ff5d5d}
.ggm-pop-ico{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:15px;background:rgba(255,255,255,.08);border:1px solid var(--line)}
.ggm-pop-ico.goal{background:rgba(46,224,138,.18);border-color:rgba(46,224,138,.5)}
.ggm-pop-ico.yellow{background:rgba(245,196,81,.22);border-color:rgba(245,196,81,.55)}
.ggm-pop-ico.red{background:rgba(255,93,93,.2);border-color:rgba(255,93,93,.55)}
.ggm-pop-ico.sub{background:rgba(111,139,255,.18);border-color:rgba(111,139,255,.5)}
.ggm-pop-title{font-size:11px;font-weight:900;letter-spacing:1px;color:var(--mu)}
.ggm-pop-text{font-size:12.5px;font-weight:800;text-align:center;line-height:1.5}
.ggm-pop-cards{display:flex;gap:16px;align-items:flex-end;justify-content:center}
.ggm-pop-card{width:92px;display:flex;flex-direction:column;align-items:center;gap:2px}
.ggm-pop-card .fc{width:92px;margin:0}
.ggm-pop-arrow{font-size:13px;font-weight:900;line-height:1}
.ggm-pop-arrow.up{color:var(--ac)}
.ggm-pop-arrow.down{color:var(--bad)}
.ggt-top{display:flex;align-items:center;justify-content:space-between;margin:6px 0 8px}
.ggt-top b{font-size:15px;font-weight:900;color:var(--ac)}
.ggt-top span{font-size:11px;font-weight:900;color:var(--mu)}
.ggt-pitch{position:relative;height:424px;border-radius:16px;border:1px solid rgba(46,224,138,.22);overflow:hidden;background:repeating-linear-gradient(to bottom,#0d2c1d 0 26px,#0b2417 26px 52px);margin-bottom:10px}
.ggt-ln{position:absolute;background:rgba(255,255,255,.13)}
.ggt-ln.mid{left:0;right:0;top:50%;height:1px}
.ggt-ln.circle{left:50%;top:50%;width:64px;height:64px;border-radius:50%;border:1px solid rgba(255,255,255,.13);background:none;transform:translate(-50%,-50%)}
.ggt-ln.box{left:50%;width:120px;height:44px;border:1px solid rgba(255,255,255,.13);transform:translateX(-50%);background:none}
.ggt-ln.box.t{top:0;border-top:0}
.ggt-ln.box.b{bottom:0;border-bottom:0}
.ggt-card{position:absolute;transform:translate(-50%,-50%);width:78px;background:rgba(6,18,12,.88);border:1px solid var(--line);border-radius:10px;padding:5px 4px;text-align:center;cursor:pointer;color:var(--tx);font-family:Cairo,sans-serif}
.ggt-card b{display:block;font-size:10px;font-weight:900;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggt-card small{display:block;font-size:9px;font-weight:900;color:var(--ac);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggt-card em{display:block;font-size:8.5px;color:var(--mu);font-style:normal;margin-top:1px}
.ggt-card.on{border-color:var(--ac);box-shadow:0 0 0 2px rgba(46,224,138,.25)}
.ggt-slot{position:absolute;transform:translate(-50%,-50%);width:64px;height:90px;perspective:600px;cursor:pointer;touch-action:none}
.ggt-flip{position:relative;width:100%;height:100%;transform-style:preserve-3d;transition:transform .38s ease}
.ggt-slot.open .ggt-flip{transform:rotateY(180deg)}
.ggt-face,.ggt-back{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:9px;overflow:hidden}
.ggt-face{position:absolute}
.ggt-face .fc{width:64px!important;height:90px!important;margin:0!important}
/* مركز اللاعب في المكان اللي واقف فيه: بيتحسب من مركزه الأساسي ومراكزه البديلة،
   وبيظهر تحت الكارت عشان كروت الأيقونات مركزها مطبوع في الصورة نفسها ومش بيتغير. */
.ggt-headrow{display:flex;align-items:center;justify-content:flex-start;gap:6px;padding:2px 0 6px;flex-wrap:wrap}
.ggt-headrow .btn{min-height:32px;padding:0 10px;font-size:11.5px}
.ggt-bench-wrap{position:static!important;z-index:auto!important;left:auto!important;right:auto!important;bottom:auto!important;display:block!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;animation:none!important;backdrop-filter:none!important}
.ggt-bench-wrap .bench-grid{display:flex;gap:6px;margin:0;padding-bottom:2px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.ggt-bench-wrap .bench-grid::-webkit-scrollbar{display:none}
.ggt-bench-wrap .bench-slot{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px;flex:0 0 58px;min-width:58px;padding:0;border:0;background:none;cursor:pointer}
.ggt-bench-wrap .bench-slot small{font-size:8.5px;font-weight:900;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:58px}
.ggt-bench-wrap .bench-slot .fc{width:58px!important;height:auto!important;margin:0!important}
.ggt-bench-wrap .bench-slot .empty-slot-card{width:58px;border-radius:8px}
.ggt-bench-wrap .empty-slot-card .empty-slot-name,.ggt-bench-wrap .empty-slot-card .empty-slot-plus,.ggt-bench-wrap .empty-slot-card .empty-slot-diamond{display:none}
.ggt-bench-wrap .empty-slot-card .empty-slot-rating{font-size:11px;opacity:.5}
.ggt-bench-wrap .bench-slot:not(.owned-slot){min-height:84px;justify-content:center;text-align:center}
.ggt-forms{display:flex;gap:6px;overflow-x:auto;padding:4px 0 6px;scrollbar-width:none;-ms-overflow-style:none}
.ggt-forms::-webkit-scrollbar{display:none}
.ggt-form{flex:0 0 auto;min-height:30px;padding:0 10px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:900 11.5px Cairo,sans-serif;cursor:pointer}
.ggt-form.on{border-color:var(--ac);background:rgba(46,224,138,.14);color:var(--ac)}
.ggm-news-duo .tag{font:900 9.5px Cairo,sans-serif;color:var(--mu);white-space:nowrap}
.ggt-slot .match-role-tag{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:2px;pointer-events:none}
.ggt-back{transform:rotateY(180deg);background:linear-gradient(160deg,#0d2a1b,#08170f);border:1px solid var(--ac);padding:3px;display:flex;flex-direction:column;gap:2px;align-items:stretch;justify-content:center}
.ggt-back b{font-size:7px;font-weight:900;text-align:center;color:var(--tx);line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggt-back .lbl{font-size:6px;font-weight:900;color:var(--mu);text-align:center;margin-top:1px}
.ggt-opt{display:block;width:100%;font:900 6.8px Cairo,sans-serif;color:var(--tx);background:rgba(255,255,255,.07);border:1px solid transparent;border-radius:5px;padding:2px 1px;cursor:pointer;line-height:1.15}
.ggt-opt.on{background:rgba(46,224,138,.22);border-color:var(--ac);color:var(--ac)}
.ggt-bench-row{display:flex;gap:8px;overflow-x:auto;padding:6px 2px 2px;scrollbar-width:none}
.ggt-bench-row::-webkit-scrollbar{display:none}
.ggt-bench{flex:0 0 66px;width:66px;cursor:grab;touch-action:pan-x}
.ggt-bench .fc{width:66px!important;height:92px!important;margin:0!important}
.ggt-bench span{display:block;text-align:center;font-size:8.5px;font-weight:900;color:var(--mu);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggt-ghost{position:fixed;z-index:99999;pointer-events:none;opacity:.9;transform:translate(-50%,-50%) scale(1.05);filter:drop-shadow(0 8px 18px rgba(0,0,0,.6))}
.ggt-slot.dragging{opacity:.35}
.ggt-slot.drop-ok .ggt-face{outline:2px solid var(--ac);outline-offset:2px}
.ggt-slot.drop-no .ggt-face{outline:2px solid var(--bad);outline-offset:2px}
.ggt-hint{font-size:10px;font-weight:800;color:var(--mu);margin:2px 0 6px;text-align:center}
.ggm-p.used{opacity:.45}
.ggm-p.used small{color:var(--bad)}
`;
    document.head.appendChild(style);
  }

  /* ================= الهجوم والدفاع كل واحد لوحده ================= */
  /* المحاكي في 08-simulation بيشتغل برقم واحد (avg)، فمش ممكن التكتيك يفرّق
     بين هجومك ودفاعك من جوّه. الحل هنا: وضع المدرب بيحسب هجوم ودفاع مستقلين
     ويبني أحداث الأهداف بنفسه (بنفس الـseed) — والملف التاني ما اتلمسش.
     المحاكي لسه بيستخدم للأحداث التانية (إنذارات وطرد)، وأهدافه بتتشال. */
  const XG_SPREAD = 14;                 /* ميل الفريق (هجومي/دفاعي) بيفتح المباراة أو يقفلها */
  /* فرق المستوى بين الفريقين: كل LEVEL_SPREAD نقطة فرق = ×2.7 في الأهداف المتوقعة.
     9 نقاط بتخلي ٩٦ ضد ٩٢ يفوز في أغلب الماتشات بدل ما يتعادل، والفرق الكبير يحسم بوضوح. */
  const LEVEL_SPREAD = 8.5;
  const XG_MIN = 0.15, XG_MAX = 5;
  const RED_ATT = 4.5, RED_DEF = 5.5;   /* الطرد بيضرب الهجوم والدفاع، وبيقل تأثيره مع الوقت */

  /* رقم شبه عشوائي ثابت من (seed, دقيقة, ملح): نفس المباراة بيتكرر بنفس النتيجة */
  /* ---------- الركلة جزاء ----------
     خطأ في المنطقة: احتماله بيتحسب من مكان الخطأ ومن مين عمله (المدافعين أكتر)،
     وبعدها الضارب بيتختار في ١٠ ثواني (أو الأفضل أوتوماتيك)، والنتيجة مش مضمونة. */
  const PEN_CHANCE = 0.34;      /* احتمال إن الخطأ في المنطقة يبقى ركلة جزاء */
  const PEN_BASE = 0.76;        /* نسبة التسجيل الأساسية */

  function hashRoll(seed, minute, salt) {
    let h = (seed ^ Math.imul(minute + 1, 0x9E3779B1) ^ Math.imul(salt, 0x85EBCA6B)) | 0;
    h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D);
    h ^= h >>> 12;
    h = Math.imul(h, 0x297A2D39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  /* متوسط تقييم كل خط على الملعب (بتقييم اللاعب في مركزه، مش رقمه الخام) */
  function lineAverages(players, slots, roles) {
    const acc = { G: [], D: [], M: [], F: [] };
    (players || []).forEach((player, index) => {
      if (!player) return;
      const group = slots[index] || player.p || "M";
      const role = roles ? roles[index] : null;
      const value = typeof slotEffectiveRating === "function" ? slotEffectiveRating(player, role, group) : player.r;
      const rating = Number.isFinite(value) ? value : player.r;
      (acc[group] || (acc[group] = [])).push(rating);
    });
    const mean = list => list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null;
    const blended = weights => {
      let sum = 0, weight = 0;
      Object.keys(weights).forEach(group => {
        const value = mean(acc[group] || []);
        if (value === null) return;
        sum += value * weights[group];
        weight += weights[group];
      });
      return weight ? sum / weight : 0;
    };
    return { att: blended({ F: 1, M: 0.6, D: 0.12 }), def: blended({ G: 0.35, D: 1, M: 0.5 }) };
  }

  /* تكتيك المدرب بيتقسم على الهجوم والدفاع بدل ما يبقى رقم واحد.
     جزء من القسمة جاي من شكل التكتيك نفسه (اللي اخترته)، وجزء من مدى موافقته للاعيبتك. */
  /* شدة كل اختيار (٠-١٠٠، الافتراضي ٥٠). التحويل: تحت ٥٠ أخف، فوق ٥٠ أقوى (لحد ١.٨٥×) بس تمنه بيزيد أسرع من مكسبه */
  const intKey = (g, v) => g + ":" + v;
  const scOf = i => { i = Number.isFinite(i) ? i : 50; return i <= 50 ? i / 50 : 1 + (i - 50) / 50 * 0.85; };
  const intK = (t, g) => scOf(t && t.int && t.int[intKey(g, t[g])] !== undefined ? t.int[intKey(g, t[g])] : 50);
  function tacticSplit(breakdown, tactics) {
    const height = (tactics.line - 50) / 50;
    const kb = intK(tactics, "build"), kp = intK(tactics, "press");
    const gain = Math.pow(kb, 0.9), gp = Math.pow(kp, 0.9);
    const shapeAtt = (tactics.build === "direct" ? 0.8 * gain : tactics.build === "wings" ? 0.6 * gain : tactics.build === "short" ? -0.3 * gain : 0)
      + (tactics.press === "high" ? 1.0 * gp : tactics.press === "low" ? -0.9 * gp : 0)
      + 1.2 * height;
    const shapeDef = (tactics.build === "short" ? 0.3 * gain : tactics.build === "wings" ? -0.1 * gain : tactics.build === "direct" ? -0.2 * gain : 0)
      + (tactics.press === "low" ? 1.0 * gp : tactics.press === "high" ? -0.8 * Math.pow(kp, 1.25) : 0)
      - 1.0 * height;
    const fitAtt = 0.5 * (0.75 * breakdown.build + 0.45 * breakdown.press + 0.45 * breakdown.line);
    const fitDef = 0.5 * (0.30 * breakdown.press + 0.80 * breakdown.line);
    const att = shapeAtt + fitAtt + (breakdown.playersAtt || 0);
    const def = shapeDef + fitDef + (breakdown.playersDef || 0);
    return { att: clampNum(att, -3, 3), def: clampNum(def, -3, 3) };
  }

  /* أثر التكتيك على خط الوسط (للعرض وللسيطرة على الكرة والتمرير فقط) */
  function tacticMid(t) {
    const k = g => Math.pow(intK(t, g), 0.9);
    let m = 0;
    if (t.build === "short") m += 0.5 * k("build"); else if (t.build === "direct") m -= 0.5 * k("build");
    if (t.press === "high") m += 0.3 * k("press");
    if (t.cpress === "on") m += 0.4 * k("cpress");
    if (t.playmaker === "on") m += 0.8 * k("playmaker");
    if (t.target === "on") m -= 0.2 * k("target");
    if (t.compact === "compact") m += 0.4 * k("compact"); else if (t.compact === "spread") m -= 0.4 * k("compact");
    if (t.width === "narrow") m += 0.3 * k("width"); else if (t.width === "wide") m -= 0.3 * k("width");
    if (t.fbrole === "attack") m -= 0.3 * k("fbrole"); else if (t.fbrole === "defend") m += 0.2 * k("fbrole");
    return m;
  }

  /* ================= أثر التكتيك في المباراة نفسها =================
     كل اختيار هنا بيغيّر أرقام فعلية في المحاكاة، مش مجرد نقاط قوة:
     الهجوم والدفاع (اللي منهم بتتحسب الأهداف المتوقعة دقيقة بدقيقة)، عدد الهجمات،
     عدد التمريرات ودقتها، عدد التسديدات وجودتها، التدخلات، التسلل، والإرهاق في الشوط الثاني.
     ولكل اختيار ثمن: السريع بيتعب، العريض بيتكشف، المصيدة بتخسّرك لو الخط واطي.
     والخصم ليه تكتيكه (بيتحدد مع بداية المباراة)، فالنتيجة بتتأثر بتقابل التكتيكين. */
  const WIDE_CODES = { LB: 1, RB: 1, LM: 1, RM: 1, LW: 1, RW: 1 };
  const CENTRAL_CODES = { CM: 1, CAM: 1, CDM: 1, ST: 1 };
  const PRESS_LEVEL = { high: 1, mid: 0, low: -1 };
  const TEMPO_LEVEL = { fast: 1, mid: 0, slow: -1 };
  const WIDTH_LEVEL = { wide: 1, mid: 0, narrow: -1 };

  function sideProfile(players, slots, roles) {
    const all = [], wide = [], central = [], back = [], front = [], keeper = [], midl = [], pm = [], st = [];
    (players || []).forEach((player, index) => {
      if (!player) return;
      const group = (slots && slots[index]) || player.p || "M";
      const role = roles ? roles[index] : null;
      const value = typeof slotEffectiveRating === "function" ? slotEffectiveRating(player, role, group) : player.r;
      const rating = Number.isFinite(value) ? value : player.r;
      all.push(rating);
      if (WIDE_CODES[role]) wide.push(rating);
      if (CENTRAL_CODES[role]) central.push(rating);
      if (group === "D" || group === "G") back.push(rating);
      if (group === "F") front.push(rating);
      if (group === "G") keeper.push(rating);
      if (group === "M") midl.push(rating);
      if (role === "CM" || role === "CAM" || role === "CDM") pm.push(rating);
      if (role === "ST" || role === "CF" || group === "F") st.push(rating);
    });
    const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;
    const team = all.length ? mean(all) : 0;
    return {
      team: team,
      wide: wide.length ? mean(wide) : team,
      central: central.length ? mean(central) : team,
      back: back.length ? mean(back) : team,
      front: front.length ? mean(front) : team,
      gk: keeper.length ? mean(keeper) : team,
      mid: midl.length ? mean(midl) : team,
      playmaker: pm.length ? Math.max.apply(null, pm) : team,
      striker: st.length ? Math.max.apply(null, st) : team,
      wideShare: wide.length / Math.max(1, all.length - 1)
    };
  }

  /* تكتيك الخصم: بيتحدد من الـseed مرة واحدة مع بداية المباراة (مش بيتغيّر بعد كده) */
  function oppTacticsFor(seed) {
    const pick = (salt, list) => list[Math.floor(hashRoll(seed, 0, salt) * list.length)];
    const t = {
      build: pick(901, ["short", "direct", "wings"]),
      press: pick(902, ["high", "mid", "mid", "low"]),
      line: Math.round(35 + hashRoll(seed, 0, 903) * 35),
      tempo: pick(904, ["slow", "mid", "mid", "fast"]),
      width: pick(905, ["narrow", "mid", "mid", "wide"]),
      trap: hashRoll(seed, 0, 906) < 0.3 ? "on" : "off",
      counter: hashRoll(seed, 0, 907) < 0.25 ? "on" : "off",
      cpress: hashRoll(seed, 0, 908) < 0.3 ? "on" : "off",
      final: pick(909, ["cross", "mid", "mid", "through"]),
      shoot: pick(910, ["long", "mid", "mid", "patient"]),
      aggr: pick(911, ["soft", "mid", "mid", "hard"]),
      sweeper: hashRoll(seed, 0, 912) < 0.2 ? "on" : "off",
      setpiece: pick(913, ["att", "mid", "mid", "def"]),
      fbrole: pick(914, ["attack", "mid", "mid", "defend"]),
      playmaker: hashRoll(seed, 0, 915) < 0.3 ? "on" : "off",
      target: hashRoll(seed, 0, 916) < 0.25 ? "on" : "off",
      compact: pick(917, ["spread", "mid", "mid", "compact"])
    };
    const intn = {};
    TACTIC_GROUPS.forEach((g, n) => { if (t[g] !== NEUTRAL_FOR[g]) intn[intKey(g, t[g])] = Math.round(35 + hashRoll(seed, 0, 930 + n) * 50); });
    t.int = intn;
    return t;
  }

  const TACTIC_WEIGHT = 1.6;   /* قوة أثر التكتيك على الهجوم والدفاع (كلها اتظبطت بمحاكاة آلاف المباريات) */
  const fitQ = (a, b) => clampNum((a - b) / 3, -1, 1);

  /* t = تكتيك الفريق، o = تكتيك المنافس، P/Q = بروفايل الفريق والمنافس.
     الأرقام att/def بنقاط تقييم (نفس مقياس الهجوم والدفاع)، والباقي معاملات ضرب أو فروق نِسب. */
  function trapQuality(t, o, P, Q) {
    const L = (t.line - 50) / 50, oT = TEMPO_LEVEL[o.tempo] || 0;
    return clampNum(0.3 + 0.8 * L + 0.7 * clampNum((P.back - Q.front) / 4, -1, 1)
      - 0.35 * (o.build === "direct" ? 1 : 0) + 0.2 * (o.build === "short" ? 1 : 0) - 0.2 * Math.max(oT, 0), -1, 1);
  }

  function tacticFxRaw(t, o, P, Q) {
    const pr = PRESS_LEVEL[t.press] || 0, opr = PRESS_LEVEL[o.press] || 0;
    const T = TEMPO_LEVEL[t.tempo] || 0, oT = TEMPO_LEVEL[o.tempo] || 0;
    const W = WIDTH_LEVEL[t.width] || 0;
    const L = (t.line - 50) / 50, oL = (o.line - 50) / 50;
    const wideQ = fitQ(P.wide, P.team), cenQ = fitQ(P.central, P.team), fwdQ = fitQ(P.front, P.team), backQ = fitQ(P.back, P.team);
    const fx = { att: 0, def: 0, attackMul: 1, passMul: 1, acc: 0, shotMul: 1, ontarget: 0, tackleMul: 1, tackleWin: 0, offsideAdd: 0, oppAtt: 0, oppAcc: 0, trapQ: 0, crossMul: 1, interceptMul: 1 };
    /* أسلوب البناء: بيتقابل مع ضغط الخصم */
    if (t.build === "short") {
      fx.att += 0.55 * cenQ - 0.7 * opr; fx.def += 0.3;
      fx.attackMul *= 0.94; fx.passMul *= 1.3; fx.acc += 0.04; fx.ontarget += 0.03;
    } else if (t.build === "direct") {
      fx.att += 0.55 * fwdQ + 0.7 * opr - 1.0; fx.def -= 0.7;
      fx.attackMul *= 1.08; fx.passMul *= 0.6; fx.acc -= 0.06; fx.shotMul *= 1.12; fx.ontarget -= 0.03;
    } else if (t.build === "wings") {
      fx.att += 0.45 * wideQ + 0.35 * W - 0.4; fx.passMul *= 0.9; fx.acc -= 0.01;
    }
    /* الإيقاع: السريع بيفتح المباراة وبيزوّد الهجمات، ودقته أقل وبيتعب */
    fx.att += 0.9 * T; fx.def -= 0.7 * T;
    fx.attackMul *= 1 + 0.14 * T; fx.passMul *= 1 + 0.10 * T; fx.acc -= 0.03 * T; fx.shotMul *= 1 + 0.05 * T;
    /* العرض: العريض أحسن ضد خصم ضيّق، والضيّق أحسن ضد خصم كتير أطراف */
    const cover = clampNum((Q.wideShare - 0.4) * 4, -0.6, 0.6);
    if (W > 0) { fx.att += 0.7 + 0.8 * wideQ - 1.0 * cover; fx.def -= 0.8 - 0.3 * backQ; fx.shotMul *= 1.05; fx.ontarget -= 0.03; }
    else if (W < 0) { fx.att += 0.0 + 0.8 * cenQ + 1.0 * cover; fx.def += 0.3; fx.ontarget += 0.03; }
    /* الضغط: بيزوّد التدخلات وبيخرّب دقة تمرير الخصم، وبيتعب */
    fx.tackleMul *= 1 + 0.3 * pr;
    /* ضغط عالي بيسرق الكرة من اللي بيبني من الخلف، وبيتكشف قدام الكرات المباشرة */
    if (pr > 0) { fx.att += o.build === "short" ? 0.7 : 0; fx.def -= o.build === "direct" ? 0.6 : 0; }
    fx.oppAcc += -0.04 * Math.max(pr, 0) + 0.01 * Math.max(-pr, 0);
    /* الخط العالي مكشوف قدّام الكرات المباشرة والإيقاع السريع */
    fx.def -= 0.9 * L * (o.build === "direct" ? 1 : 0) + 0.4 * L * Math.max(oT, 0);
    /* مصيدة التسلل: بتنجح بخط عالي ومدافعين أقوى من مهاجمي الخصم، وبتفشل بخط واطي أو ضد الكرات المباشرة */
    if (t.trap === "on") {
      const q = trapQuality(t, o, P, Q);
      fx.trapQ = q; fx.def -= 0.5;
      fx.oppAtt += q >= 0 ? -1.3 * q : -1.7 * q;
    }
    /* ---------- الدفعة الثانية ---------- */
    const oL1 = Math.max(oL, 0), oLow = Math.max(-oL, 0), oprHi = Math.max(opr, 0), oprLo = Math.max(-opr, 0);
    const oTrapQ = o.trap === "on" ? trapQuality(o, t, Q, P) : 0;
    const oBackQ = clampNum((Q.back - P.front) / 4, -1, 1);
    const gkQ = fitQ(Q.gk, Q.team);
    /* هجمة مرتدة: بتنجح ضد فريق خطه عالي أو بيضغط، وبتفشل ضد دفاع منخفض */
    if (t.counter === "on") {
      fx.att += (1.4 * oL1 + 0.6 * oprHi) * (1 + 0.4 * fwdQ) - 0.9 * oLow - 0.4 * oprLo - 0.4 * Math.max(-T, 0) - 1.1;
      fx.def += 0.3; fx.attackMul *= 0.88; fx.passMul *= 0.85; fx.ontarget += 0.04; fx.shotMul *= 0.95;
    }
    /* المنافس بيعمل هجمة مرتدة: خطك العالي وضغطك بيتحاسبوا */
    if (o.counter === "on") {
      fx.def -= (0.9 * Math.max(L, 0) + 0.5 * Math.max(pr, 0) + 0.3 * Math.max(T, 0)) * (1 - 0.3 * backQ);
    }
    /* الضغط بعد فقدان الكرة: بيسترد الكرة بسرعة بس بيسيب فراغات وبيتعب */
    if (t.cpress === "on") {
      fx.att += 0.8 + (o.build === "short" ? 0.4 : 0); fx.tackleMul *= 1.15; fx.oppAcc -= 0.02;
      fx.def -= 0.4 + (o.counter === "on" ? 0.8 : 0);
    }
    /* الكرة الأخيرة: العرضيات بتتخطى المصيدة، والبينيات بتقع فيها */
    if (t.final === "cross") {
      fx.att += 0.5 * wideQ + 0.4 * Math.max(W, 0) - 0.5 * Math.max(-W, 0) - 0.7 * Math.max(oBackQ, 0) + 0.4 * Math.max(-oBackQ, 0) + 0.5 * Math.max(oTrapQ, 0);
      fx.shotMul *= 1.1; fx.ontarget -= 0.04; fx.offsideAdd -= 0.02;
    } else if (t.final === "through") {
      fx.att += -0.4 + 0.6 * fwdQ + 0.3 * cenQ + 0.4 * oL1 + 0.2 * Math.max(-W, 0) - 1.1 * Math.max(oTrapQ, 0) + 0.8 * Math.max(-oTrapQ, 0);
      fx.shotMul *= 0.92; fx.ontarget += 0.04; fx.passMul *= 1.05; fx.acc -= 0.02; fx.offsideAdd += 0.04;
    }
    /* سياسة التسديد: من بعيد بتنفع ضد دفاع منخفض وحارس ضعيف، والصبر بيحتاج مهاجمين أقوياء */
    if (t.shoot === "long") {
      fx.att += -0.4 - 0.7 * gkQ + 0.8 * oLow + 0.4 * oprLo;
      fx.shotMul *= 1.35; fx.ontarget -= 0.07;
    } else if (t.shoot === "patient") {
      fx.att += -0.4 + 0.4 * fwdQ - 0.7 * oLow + 0.3 * oL1;
      fx.shotMul *= 0.8; fx.ontarget += 0.05;
    }
    /* عنف المدافعين: أقوى في الدفاع وأكتر كروت، والأعنف بيدي الخصم ضربات حرة */
    const A = t.aggr === "hard" ? 1 : t.aggr === "soft" ? -1 : 0;
    if (A !== 0) {
      fx.tackleMul *= 1 + 0.25 * A; fx.tackleWin += 0.05 * A;
      fx.def += 0.5 * A; if (A < 0) fx.att += 0.25;
      fx.oppAtt += 0.4 * Math.max(A, 0);
      fx.oppAcc -= 0.02 * Math.max(A, 0) * (o.build === "short" ? 1 : 0);
    }
    /* العرضيات والاعتراضات: أرقام حقيقية بتتعد في المحاكاة */
    if (t.final === "cross") fx.crossMul *= 2.0; else if (t.final === "through") fx.crossMul *= 0.6;
    if (t.build === "wings") fx.crossMul *= 1.6; else if (t.build === "short") fx.crossMul *= 0.8; else if (t.build === "direct") fx.crossMul *= 0.85;
    if (t.width === "wide") fx.crossMul *= 1.35; else if (t.width === "narrow") fx.crossMul *= 0.7;
    if (t.fbrole === "attack") fx.crossMul *= 1.4; else if (t.fbrole === "defend") fx.crossMul *= 0.8;
    if (t.target === "on") fx.crossMul *= 1.2;
    if (t.press === "high") fx.interceptMul *= 1.25; else if (t.press === "low") fx.interceptMul *= 0.85;
    if (t.compact === "compact") fx.interceptMul *= 1.2; else if (t.compact === "spread") fx.interceptMul *= 0.85;
    if (t.sweeper === "on") fx.interceptMul *= 1.1;
    if (t.cpress === "on") fx.interceptMul *= 1.15;
    if (t.aggr === "hard") fx.interceptMul *= 1.1;
    /* ---------- الدفعة الثالثة ---------- */
    const strongBack = clampNum((Q.back - P.striker) / 4, -1, 1);
    const pmQ = clampNum((P.playmaker - P.team) / 4, -1, 1);
    if (t.sweeper === "on") {
      fx.def += 0.5 + 0.8 * fitQ(P.gk, P.team) + 0.5 * (o.build === "direct" ? 1 : 0) + 0.3 * (o.final === "through" ? 1 : 0) + 0.3 * Math.max(L, 0);
      fx.def -= 0.5 * (o.shoot === "long" ? 1 : 0);
      fx.att -= 0.15; fx.passMul *= 1.03;
    }
    if (t.setpiece === "att") { fx.att += 0.3 + 0.4 * fwdQ; fx.def -= 0.5; fx.shotMul *= 1.04; }
    else if (t.setpiece === "def") { fx.def += 0.4 + 0.3 * backQ; fx.att -= 0.4; }
    if (t.fbrole === "attack") {
      fx.att += 0.45 + 0.5 * wideQ + 0.3 * Math.max(W, 0);
      fx.def -= 0.6 + (o.counter === "on" ? 0.8 : 0) - 0.3 * backQ;
    } else if (t.fbrole === "defend") { fx.def += 0.45 + 0.2 * backQ; fx.att -= 0.4; }
    if (t.playmaker === "on") {
      fx.att += -0.05 + 0.7 * pmQ - 0.7 * oprHi + 0.3 * oprLo; fx.def -= 0.3; fx.passMul *= 1.1;
    }
    if (t.target === "on") {
      fx.att += -0.9 + 0.3 * (t.build === "direct" ? 1 : 0) + 0.3 * (t.final === "cross" ? 1 : 0) + 0.3 * fwdQ - 0.7 * Math.max(strongBack, 0) + 0.4 * Math.max(-strongBack, 0);
      fx.def -= 0.2; fx.shotMul *= 1.05; fx.ontarget += 0.02; fx.passMul *= 0.97;
    }
    if (t.compact === "compact") {
      fx.def += 0.6 + 0.6 * (o.final === "through" ? 1 : 0) + 0.4 * (o.width === "narrow" ? 1 : 0) - 0.7 * (o.width === "wide" ? 1 : 0) - 0.7 * (o.final === "cross" ? 1 : 0);
      fx.att -= 0.3;
    } else if (t.compact === "spread") {
      fx.def += -0.4 + 0.7 * (o.width === "wide" ? 1 : 0) + 0.7 * (o.final === "cross" ? 1 : 0) - 0.6 * (o.final === "through" ? 1 : 0);
      fx.att += 0.3; fx.tackleMul *= 1.05;
    }
    /* الإرهاق: بعد الدقيقة ٥٠ بيزيد الحمل (سريع/ضغط عالي/خط عالي) وبينقص الهجوم والدفاع.
       الفريق الأضعف بيتعب أسرع. الإيقاع البطيء والدفاع المنخفض بيحافظوا على الطاقة. */
    const load = Math.max(T, 0) + Math.max(pr, 0) + 0.5 * Math.max(L, 0) + (t.cpress === "on" ? 0.8 : 0);
    const fresh = -(Math.min(T, 0) + Math.min(pr, 0)) + (t.counter === "on" ? 0.4 : 0);
    const stamina = clampNum(1.25 - (P.team - 75) / 40, 0.7, 1.4);
    fx.fade = minute => {
      const r = clampNum((minute - 50) / 40, 0, 1);
      return { att: -2.6 * r * load * stamina + 0.4 * r * fresh, def: -2.2 * r * load * stamina + 0.3 * r * fresh };
    };
    return fx;
  }


  const TACTIC_GROUPS = ["build", "press", "tempo", "width", "trap", "counter", "cpress", "final", "shoot", "aggr", "sweeper", "setpiece", "fbrole", "playmaker", "target", "compact"];
  const NEUTRAL_FOR = { build: "none", press: "mid", tempo: "mid", width: "mid", trap: "off", counter: "off", cpress: "off", final: "mid", shoot: "mid", aggr: "mid", sweeper: "off", setpiece: "mid", fbrole: "mid", playmaker: "off", target: "off", compact: "mid" };
  const FX_ADD = ["att", "def", "acc", "ontarget", "tackleWin", "offsideAdd", "oppAtt", "oppAcc", "trapQ"];
  const FX_MUL = ["attackMul", "passMul", "shotMul", "tackleMul", "crossMul", "interceptMul"];
  /* الشدة: كل اختيار بنحسب مساهمته الفعلية (الفرق بين وجوده وغيابه) وبنكبّرها أو نصغّرها حسب الشدة.
     المكسب بيزيد بأس ٠.٩ والتمن بأس ١.٢٥، فالشدة العالية أقوى بس أغلى. */
  function tacticFx(t, o, P, Q) {
    const full = tacticFxRaw(t, o, P, Q);
    const res = Object.assign({}, full);
    const fades = [];
    const apply = (k, g, w, own) => {
      FX_ADD.forEach(key => {
        const d = full[key] - w[key];
        if (!d) return;
        let scale = k;
        if (own && (key === "att" || key === "def" || key === "oppAtt")) {
          const good = key === "oppAtt" ? d < 0 : d > 0;
          scale = Math.pow(k, good ? 0.9 : 1.25);
        }
        res[key] += (scale - 1) * d;
      });
      FX_MUL.forEach(key => {
        const ratio = full[key] / w[key];
        if (ratio > 0 && ratio !== 1) res[key] *= Math.pow(ratio, k - 1);
      });
      fades.push({ k: k, w: w.fade });
    };
    /* أثر تكتيكك أنت (بيتكبّر أو بيتصغّر بشدتك) */
    TACTIC_GROUPS.forEach(g => {
      const k = intK(t, g);
      if (Math.abs(k - 1) < 1e-6 || t[g] === NEUTRAL_FOR[g] || t[g] === undefined) return;
      apply(k, g, tacticFxRaw(Object.assign({}, t, { [g]: NEUTRAL_FOR[g] }), o, P, Q), true);
    });
    /* أثر تكتيك المنافس عليك (بيتكبّر أو بيتصغّر بشدة المنافس نفسه) */
    TACTIC_GROUPS.forEach(g => {
      const k = intK(o, g);
      if (Math.abs(k - 1) < 1e-6 || o[g] === NEUTRAL_FOR[g] || o[g] === undefined) return;
      apply(Math.min(k, 1.25), g, tacticFxRaw(t, Object.assign({}, o, { [g]: NEUTRAL_FOR[g] }), P, Q), false);
    });
    res.fade = minute => {
      const b = full.fade(minute), out = { att: b.att, def: b.def };
      fades.forEach(f => { const x = f.w(minute); out.att += (f.k - 1) * (b.att - x.att); out.def += (f.k - 1) * (b.def - x.def); });
      return out;
    };
    /* سيطرة الوسط: فرق تقييم الوسط (مع أثر التكتيك) بتأثر على عدد الهجمات والتمرير بس */
    const e = (P.mid + tacticMid(t)) - (Q.mid + tacticMid(o));
    res.attackMul *= clampNum(1 + 0.012 * e, 0.85, 1.15);
    res.passMul *= clampNum(1 + 0.02 * e, 0.8, 1.2);
    return res;
  }

  function mixFx(own, other) {
    const out = Object.assign({}, own);
    out.att = own.att + other.oppAtt;
    out.acc = own.acc + other.oppAcc;
    out.offsideRate = Math.max(0.02, 0.06 + 0.09 * Math.max(0, other.trapQ) + own.offsideAdd);
    out.shotMul = own.shotMul * (other.trapQ < 0 ? 1 - 0.25 * other.trapQ : 1);
    out.att = clampNum(out.att * TACTIC_WEIGHT, -5, 5);
    out.def = clampNum(out.def * TACTIC_WEIGHT, -5, 5);
    return out;
  }


  /* عنف المدافعين بيغيّر عدد الكروت: العنيف بيزوّد إنذارات (وطرد أحيانًا)، والناعم بيقلّلها.
     الكروت دي بتتحسب من نفس الـseed، والطرد بيأثر على الأهداف من الدقيقة اللي بعده. */
  function aggressionIncidents(incidents, result) {
    const seed = CG.seed;
    const letterOf = mine => (mine ? (result.mine ? "A" : "B") : (result.mine ? "B" : "A"));
    let out = incidents.slice();
    [true, false].forEach(mine => {
      const tactics = mine ? CG.tactics : CG.oppTactics;
      const level = tactics && tactics.aggr === "hard" ? 1 : tactics && tactics.aggr === "soft" ? -1 : 0;
      if (!level) return;
      const kA = intK(tactics, "aggr");
      const salt = mine ? 0 : 50;
      const letter = letterOf(mine);
      if (level < 0) {
        out = out.filter(event => !(event.type === "yellow" && event.s === letter && hashRoll(seed, event.m, 950 + salt) < Math.min(0.8, 0.4 * kA)));
        return;
      }
      const players = mine ? CG.players : ((CG.opp && CG.opp.names) || []).map(name => findPlayer(name));
      const slots = mine ? CG.slots : ((CG.opp && CG.opp.slots) || formationSlots(CG.opp && CG.opp.formation));
      const yellowed = new Set(out.filter(event => event.type === "yellow" && event.s === letter).map(event => event.who));
      const gone = new Set(out.filter(event => event.type === "red" && event.s === letter).map(event => event.who));
      const eligible = () => (players || []).map((player, index) => player ? { n: player.n, g: slots[index] || player.p || "M" } : null)
        .filter(entry => entry && entry.g !== "G" && !gone.has(entry.n));
      for (let minute = 10; minute <= 88; minute++) {
        const yellowRoll = hashRoll(seed, minute, 960 + salt), redRoll = hashRoll(seed, minute, 970 + salt);
        if (yellowRoll >= 0.0165 * kA && redRoll >= 0.0008 * kA * kA) continue;
        const list = eligible();
        if (!list.length) break;
        const weigh = entry => (entry.g === "D" ? 3 : entry.g === "M" ? 2 : 0.5);
        const pickWho = pool => {
          const total = pool.reduce((sum, entry) => sum + weigh(entry), 0);
          let roll = hashRoll(seed, minute, 980 + salt) * total;
          for (const entry of pool) { roll -= weigh(entry); if (roll <= 0) return entry.n; }
          return pool[pool.length - 1].n;
        };
        if (redRoll < 0.0008 * kA * kA) {
          const who = pickWho(list);
          out.push({ m: minute, s: letter, type: "red", who: who });
          gone.add(who);
          continue;
        }
        const carded = list.filter(entry => yellowed.has(entry.n));
        if (carded.length && hashRoll(seed, minute, 990 + salt) < 0.2) {
          const who = pickWho(carded);
          out.push({ m: minute, s: letter, type: "red", who: who, secondYellow: true });
          gone.add(who);
        } else {
          const fresh = list.filter(entry => !yellowed.has(entry.n));
          if (!fresh.length) continue;
          const who = pickWho(fresh);
          out.push({ m: minute, s: letter, type: "yellow", who: who });
          yellowed.add(who);
        }
      }
    });
    return out;
  }

  function matchFx() {
    const mineProfile = sideProfile(CG.players, CG.slots, formationRoleSlots(CG.formation));
    const hasOpp = !!(CG.opp && CG.opp.names && CG.opp.names.length && CG.oppTactics);
    const oppTactics = hasOpp ? CG.oppTactics : NEUTRAL_TACTICS;
    const oppProfile = hasOpp
      ? sideProfile(CG.opp.names.map(name => findPlayer(name)), CG.opp.slots || formationSlots(CG.opp.formation), formationRoleSlots(CG.opp.formation))
      : mineProfile;
    const mine = tacticFx(CG.tactics || NEUTRAL_TACTICS, oppTactics, mineProfile, oppProfile);
    const opp = tacticFx(oppTactics, CG.tactics || NEUTRAL_TACTICS, oppProfile, mineProfile);
    return { me: mixFx(mine, opp), opp: mixFx(opp, mine) };
  }

  function teamSplit() {
    const roles = formationRoleSlots(CG.formation);
    const lines = lineAverages(CG.players, CG.slots, roles);
    const baseRating = lineupBaseRating(CG.players, CG.formation);
    const base = baseRating === null ? Math.round(CG.players.reduce((sum, player) => sum + player.r, 0) / 11) : baseRating;
    const coachBonus = coachAdjustedPower(base, CG.coach) - base;
    const breakdown = tacticsBreakdown(CG.players, CG.slots, CG.tactics);
    const parts = tacticSplit(breakdown, CG.tactics);
    const avgSpot = CG.players.reduce((sum, player, index) => sum + (player ? spotOf(player, index).y : 45), 0) / Math.max(1, CG.players.length);
    const baseSpot = CG.players.reduce((sum, player, index) => sum + defaultSpot(index).y, 0) / Math.max(1, CG.players.length);
    const advance = clampNum(-2, 2, (baseSpot - avgSpot) * 0.25);
    const fx = matchFx().me;
    const midBase = sideProfile(CG.players, CG.slots, roles).mid;
    const midDelta = tacticMid(CG.tactics);
    return {
      att: lines.att + coachBonus + parts.att + advance + fx.att,
      def: lines.def + coachBonus + parts.def - advance + fx.def,
      fade: fx.fade,
      mid: midBase + coachBonus + midDelta, midDelta: midDelta, fxAtt: fx.att, fxDef: fx.def,
      advance: advance,
      lineAtt: lines.att, lineDef: lines.def, coachBonus: coachBonus,
      parts: parts, breakdown: breakdown
    };
  }

  function oppSplit() {
    const opp = CG.opp || {};
    const slots = opp.slots || formationSlots(opp.formation);
    const roles = formationRoleSlots(opp.formation);
    const players = (opp.names || []).map(name => findPlayer(name));
    const lines = lineAverages(players, slots, roles);
    const coachBonus = Number.isFinite(opp.avg) && Number.isFinite(opp.baseAvg) ? opp.avg - opp.baseAvg : 0;
    const fx = matchFx().opp;
    const shape = CG.oppTactics
      ? tacticSplit({ build: 0, press: 0, line: 0, playersAtt: 0, playersDef: 0 }, CG.oppTactics)
      : { att: 0, def: 0 };
    return { att: lines.att + coachBonus + shape.att + fx.att, def: lines.def + coachBonus + shape.def + fx.def, fade: fx.fade, lineAtt: lines.att, lineDef: lines.def };
  }

  /* أهداف متوقعة من رقمين لكل فريق بدل رقم واحد:
     - فرق المستوى (متوسط الهجوم والدفاع) بيزوّد أهدافك ويقلل أهدافه.
     - ميل الفريق (هجومي ولا دفاعي) بيفتح المباراة أو يقفله للفريقين.
     يعني تكتيك هجومي: بتسجل أكتر وبتستقبل أكتر. دفاعي: الاتنين بيقلّوا. */
  function expectedGoals(attMe, defMe, attOpp, defOpp) {
    const avgMe = (attMe + defMe) / 2, avgOpp = (attOpp + defOpp) / 2;
    const level = (avgMe - avgOpp) / LEVEL_SPREAD;
    const open = (((attMe - defMe) + (attOpp - defOpp)) / 2) / XG_SPREAD;
    const xgMe = clampNum(MATCH_BASE_EXPECTED_GOALS * Math.exp(open + level), XG_MIN, XG_MAX);
    const xgOpp = clampNum(MATCH_BASE_EXPECTED_GOALS * Math.exp(open - level), XG_MIN, XG_MAX);
    return { xgMe: xgMe, xgOpp: xgOpp, level: level, open: open };
  }

  function goalPool(mine, sentOff) {
    const players = mine ? CG.players : ((CG.opp && CG.opp.names) || []).map(name => findPlayer(name));
    const slots = mine ? CG.slots : ((CG.opp && CG.opp.slots) || formationSlots(CG.opp && CG.opp.formation));
    return (players || []).map((player, index) => {
      if (!player || sentOff.has(player.n)) return null;
      const group = slots[index] || player.p || "M";
      const weight = group === "F" ? 10 : group === "M" ? 3.2 : group === "D" ? 0.35 : 0;
      return weight > 0 ? { name: player.n, weight: weight * (player.r / 90) } : null;
    }).filter(Boolean);
  }

  function goalAt(minute, mine, seed, sentOff) {
    const pool = goalPool(mine, sentOff);
    if (!pool.length) return { m: minute, type: "goal", who: mine ? CG.myName : CG.oppName, me: mine };
    const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = hashRoll(seed, minute, mine ? 101 : 202) * total;
    let scorer = pool[pool.length - 1];
    for (let index = 0; index < pool.length; index++) {
      roll -= pool[index].weight;
      if (roll <= 0) { scorer = pool[index]; break; }
    }
    let assist = null;
    if (hashRoll(seed, minute, mine ? 303 : 404) < 0.66) {
      const others = pool.filter(entry => entry.name !== scorer.name);
      const rest = others.reduce((sum, entry) => sum + entry.weight, 0);
      if (rest > 0) {
        let roll2 = hashRoll(seed, minute, mine ? 505 : 606) * rest;
        for (let index = 0; index < others.length; index++) {
          roll2 -= others[index].weight;
          if (roll2 <= 0) { assist = others[index].name; break; }
        }
      }
    }
    return { m: minute, type: "goal", who: scorer.name, assist: assist, me: mine };
  }

  /* أحداث الأهداف كلها من هنا: دقيقة بدقيقة، والطرد بيأثر من الدقيقة اللي بعده */
  function goalEvents(splitMe, splitOpp, events, result) {
    const seed = CG.seed;
    const mineOf = event => (event.s === "A") === result.mine;
    const out = [];
    for (let minute = 1; minute <= 90; minute++) {
      const before = events.filter(event => event.type === "red" && event.m < minute);
      const redsMe = before.filter(mineOf).length;
      const redsOpp = before.filter(event => !mineOf(event)).length;
      const decay = (90 - minute) / 90;
      const fadeMe = splitMe.fade ? splitMe.fade(minute) : { att: 0, def: 0 };
      const fadeOpp = splitOpp.fade ? splitOpp.fade(minute) : { att: 0, def: 0 };
      const xg = expectedGoals(
        splitMe.att + fadeMe.att - RED_ATT * redsMe * decay, splitMe.def + fadeMe.def - RED_DEF * redsMe * decay,
        splitOpp.att + fadeOpp.att - RED_ATT * redsOpp * decay, splitOpp.def + fadeOpp.def - RED_DEF * redsOpp * decay
      );
      if (hashRoll(seed, minute, 11) < xg.xgMe / 90) {
        out.push(goalAt(minute, true, seed, new Set(before.filter(mineOf).map(event => event.who))));
      }
      if (hashRoll(seed, minute, 23) < xg.xgOpp / 90) {
        out.push(goalAt(minute, false, seed, new Set(before.filter(event => !mineOf(event)).map(event => event.who))));
      }
    }
    return out;
  }

  /* ---------- بناء بيانات الفريق اللي بتتحسب منها المباراة ---------- */
  function myPayload() {
    const baseRating = lineupBaseRating(CG.players, CG.formation);
    const base = baseRating === null ? Math.round(CG.players.reduce((a, p) => a + p.r, 0) / 11) : baseRating;
    const coachPower = coachAdjustedPower(base, CG.coach);
    CG.tacticsBreakdown = CG.tactics
      ? tacticsBreakdown(CG.players, CG.slots, CG.tactics)
      : { build: 0, press: 0, line: 0, players: 0, total: 0 };
    const power = Math.min(99, Math.max(1, Math.round(coachPower + CG.tacticsBreakdown.total)));
    return {
      avg: power,
      baseAvg: base,
      names: CG.names.slice(),
      /* مقاعد البدلاء مش بتروح للسيمولاتور: في وضع المدرب التبديل قرار المدرب،
         مش تبديل أوتوماتيك زي المباراة العادي. */
      benchNames: null,
      benchPlayers: null,
      players: CG.players.slice(),
      formation: CG.formation,
      slots: CG.slots,
      coach: CG.coach,
      seed: CG.seed
    };
  }

  /* إعادة حساب أحداث المباراة من نفس الـseed بعد أي تبديل.
     الأحداث اللي فاتت بتتثبت (النتيجة اللي اللاعب شافها مش بتتغير)،
     والجاي بس هو اللي بيتحسب من التشكيلة الجديدة. */
  function recompute(fromMinute) {
    const result = simulate(myPayload(), CG.opp);
    CG.mine = result.mine;
    CG.fx = matchFx();
    CG.split = teamSplit();
    CG.oppSplit = oppSplit();
    /* المحاكي بيستخدم للإنذارات والطرد بس؛ الأهداف بتيجي من موديل الهجوم/الدفاع فوق */
    const incidents = aggressionIncidents(result.ev.filter(event => event.type !== "goal"), result);
    const goals = goalEvents(CG.split, CG.oppSplit, incidents, result);
    buildActions(goals);
    CG.future = incidents.concat(goals, newsOnly(CG.commentary || []))
      .filter(event => event.m > fromMinute)
      .sort((a, b) => a.m - b.m)
      .map(event => {
        const out = Object.assign({}, event, {
          me: typeof event.me === "boolean" ? event.me : (event.s === "A") === result.mine
        });
        /* المحاكي بيحط الداخل في who والخارج في for — بنوحّدهم على اتفاق الملف (who = الخارج) */
        if (out.type === "sub") { const incoming = out.who, outgoing = out.for; out.who = outgoing; out.for = incoming; }
        return out;
      });
  }

  /* الأخبار المعروضة أقل من الأفعال المحسوبة: كل فعل بيتحسب في الإحصائيات،
     بس الشاشة بتعرض حاجة منه بس، وساعات تفضل ست دقايق من غير خبر. */
  function newsOnly(list) {
    return list.filter(event => hashRoll(CG.seed, event.m, "news" + (event.who || "") + (event.kind || "")) < 0.16);
  }

  /* ---------- الساعة ---------- */
  function minuteNow() {
    const perMinute = HALF_MS / HALF_MINUTES;
    const base = CG.half === 1 ? 0 : 45;
    return base + Math.max(1, Math.min(HALF_MINUTES, Math.floor(CG.elapsed / perMinute) + 1));
  }

  function loop() {
    if (!CG.live) { clearInterval(CG.timer); CG.timer = null; return; }
    if (!el("ggm-clock")) { teardown(); return; }
    const now = performance.now();
    const dt = now - CG.lastTs;
    CG.lastTs = now;
    if (!CG.running || CG.paused || CG.halftime || CG.subOpen || CG.penOpen) { paintClock(); return; }
    if (CG.holdUntil && now < CG.holdUntil) { paintClock(); return; }
    CG.elapsed += dt;
    if (CG.elapsed >= HALF_MS) {
      CG.elapsed = HALF_MS;
      advanceTo(CG.half === 1 ? 45 : 90, true);
      if (CG.half === 1) endHalf(); else finishMatch();
      return;
    }
    advanceTo(minuteNow());
    paintClock();
  }

  function advanceTo(minute, force) {
    CG.minute = minute;
    while (CG.future.length && CG.future[0].m <= minute) {
      if (!force && CG.holdUntil && performance.now() < CG.holdUntil) break;
      showEvent(CG.future.shift());
    }
  }

  /* هل الخطأ ده جوه المنطقة؟ المدافع اللي بيوقف هجمة من النص أكتر احتمال،
     وكمان لو هجوم الخصم أعلى من دفاعك. */
  function penaltyFromFoul(event, mine) {
    if (!(event.type === "yellow" || event.type === "red")) return false;
    const fouler = mine ? findPlayer(event.who) : null;
    const group = fouler && fouler.p ? fouler.p : "M";
    let chance = PEN_CHANCE;
    if (group === "D") chance += 0.1;
    else if (group === "M") chance += 0.03;
    else chance -= 0.12;
    if (!mine) {
      const myAtt = (CG.split && CG.split.att) || 90;
      const theirDef = (CG.oppSplit && CG.oppSplit.def) || 90;
      chance += (myAtt - theirDef) * 0.006;
    } else {
      const theirAtt = (CG.oppSplit && CG.oppSplit.att) || 90;
      const myDef = (CG.split && CG.split.def) || 90;
      chance += (theirAtt - myDef) * 0.006;
    }
    chance = clampNum(0.12, 0.6, chance);
    return hashRoll(CG.seed, event.m, "pencheck" + (event.who || "") + (mine ? "m" : "o")) < chance;
  }

  function penTakers(mine) {
    const players = mine ? CG.players.slice() : ((CG.opp && CG.opp.names) || []).map(name => findPlayer(name)).filter(Boolean);
    const slotGroups = mine ? CG.slots : (((CG.opp || {}).slots) || formationSlots((CG.opp || {}).formation));
    return players
      .map((player, index) => {
        const slot = slotGroups[index];
        const group = (typeof slot === "string" ? slot : (slot && slot.group)) || player.p || "M";
        const bonus = group === "F" ? 4 : group === "M" ? 1.5 : group === "G" ? -20 : 0;
        return { player: player, score: player.r + bonus };
      })
      .filter(item => !!item.player)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }

  function keeperRating(mine) {
    const names = mine ? CG.players.map(player => player.n) : ((CG.opp && CG.opp.names) || []);
    const gk = names.map(findPlayer).filter(player => player && player.p === "G");
    if (gk.length) return gk[0].r;
    return 88;
  }

  function penaltyGoalChance(taker, mine) {
    const keeper = keeperRating(!mine);
    const p = PEN_BASE + (taker.r - keeper) * 0.02;
    return clampNum(0.5, 0.93, p);
  }

  function startPenalty(mine, fouler) {
    if (CG.penOpen) return;
    CG.penMine = !!mine;
    CG.penFoul = fouler || "";
    if (!mine) { resolvePenalty(penTakers(false)[0].player, false); return; }
    CG.penOpen = true;
    CG.penLeft = 10;
    const takers = penTakers(true);
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.id = "ggm-pen-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-timer"><i id="ggm-penbar" style="width:100%"></i></div>
      <div class="ggm-sheet-title">ركلة جزاء · الوقت المتبقي: <span id="ggm-penleft">10</span> ثوانٍ</div>
      <div class="ggm-sheet-note">${esc(CG.penFoul || "")} ارتكب خطأً داخل منطقة الجزاء. اختر اللاعب الذي سيسدد الركلة، وإن لم تختر فسيُختار الأنسب تلقائيًا.</div>
      <div class="ggm-plist" id="ggm-pen-list">
        ${takers.map(item => `<div class="ggm-p${item.player.n === takers[0].player.n ? " sel" : ""}" data-pen="${esc(item.player.n)}">
          <span>${esc(item.player.n)}</span><small>${esc(item.player.role || "")} · ${item.player.r}</small>
        </div>`).join("")}
      </div>
      <button class="btn g" id="ggm-pen-cancel" type="button">اختيار تلقائي</button>
    </div>`;
    document.body.appendChild(sheet);
    sheet.querySelectorAll("[data-pen]").forEach(row => {
      row.onclick = () => {
        const player = findPlayer(row.dataset.pen);
        closePenaltySheet();
        if (player) resolvePenalty(player, true);
      };
    });
    sheet.querySelector("#ggm-pen-cancel").onclick = () => {
      closePenaltySheet();
      resolvePenalty(takers[0].player, true);
    };
    clearInterval(CG.penTimer);
    CG.penTimer = setInterval(() => {
      CG.penLeft = Math.max(0, CG.penLeft - 0.1);
      const bar = el("ggm-penbar"), left = el("ggm-penleft");
      if (bar) bar.style.width = (CG.penLeft * 10) + "%";
      if (left) left.textContent = Math.ceil(CG.penLeft);
      if (CG.penLeft <= 0) {
        closePenaltySheet();
        resolvePenalty(takers[0].player, true);
      }
    }, 100);
  }

  function closePenaltySheet() {
    clearInterval(CG.penTimer);
    CG.penTimer = null;
    CG.penOpen = false;
    const sheet = el("ggm-pen-sheet");
    if (sheet) sheet.remove();
  }

  function resolvePenalty(taker, mine) {
    if (!taker) return;
    const chance = penaltyGoalChance(taker, mine);
    const roll = hashRoll(CG.seed, CG.minute, "penkick" + taker.n + (mine ? "m" : "o"));
    if (roll < chance) {
      showEvent({ m: CG.minute, type: "goal", me: mine, who: taker.n, pen: true });
      toast(`ركلة جزاء · ${taker.n} سجّلها`);
    } else {
      showEvent({ m: CG.minute, type: "penmiss", me: mine, who: taker.n });
      toast(`ركلة جزاء · ${taker.n} أهدرها`);
    }
  }

  function showEvent(event) {
    const mine = !!event.me;
    if (event.type === "goal") { if (mine) CG.scoreMe++; else CG.scoreOpp++; }
    if (event.type === "red" && mine && event.who && CG.sentOff.indexOf(event.who) < 0) CG.sentOff.push(event.who);
    const penaltyMine = !mine;                       /* خطأ من فريقي = ركلة جزاء للخصم */
    const penaltyForMe = mine === false;             /* خطأ من الخصم = ركلة جزاء ليا */
    const foulPenalty = penaltyFromFoul(event, mine);
    const shown = Object.assign({}, event, { mine: mine, m: event.m });
    CG.feed.push(shown);
    paintScore();
    paintCoaches();
    renderFeed();
    renderPitchList();
    if (event.type === "goal") { sfxGoal(); buzz(35); }
    else if (event.type === "red") buzz(40);
    else if (event.type === "yellow") buzz(18);
    paintBars();
    showNews(shown);
    CG.holdUntil = performance.now() + NEWS_MS;
    if (foulPenalty) setTimeout(() => startPenalty(penaltyForMe, event.who), 900);
  }

  const iconOf = (type, kind) => type === "goal" ? "⚽"
    : type === "penmiss" ? "🎯"
    : type === "yellow" ? '<i class="yc"></i>'
    : type === "red" ? '<i class="rc"></i>'
    : type === "act" ? `<i class="ac ${kind}"></i>`
    : "⇄";
  function textOf(event) {
    if (event.type === "goal") return `${esc(event.who)}${event.pen ? " · ركلة جزاء" : ""}${event.assist ? " · تمريرة حاسمة " + esc(event.assist) : ""}`;
    if (event.type === "penmiss") return `إهدار ركلة جزاء · ${esc(event.who)}`;
    if (event.type === "sub") return `${esc(event.for)} ↑ · ${esc(event.who)} ↓`;
    if (event.type === "yellow") return `إنذار · ${esc(event.who)}`;
    if (event.type === "red") return `طرد · ${esc(event.who)}`;
    if (event.type === "act") {
      if (event.kind === "tackle") return `تدخل ناجح · ${esc(event.who)}`;
      if (event.kind === "keypass") return `تمريرة مفتاحية ضائعة · ${esc(event.who)}`;
      if (event.kind === "save") return `تصدٍّ · ${esc(event.who)}`;
      if (event.kind === "error") return `خطأ في التمرير · ${esc(event.who)}`;
      if (event.kind === "combo") return `${esc(event.who)} ➜ ${esc(event.to)} · تمريرة بين الخطوط`;
    }
    return esc(event.who || "");
  }

  let newsTimer = null;
  let fsTimer = null;
  function newsTitle(event) {
    if (event.type === "goal") return event.pen ? "هدف من ركلة جزاء" : "هدف";
    if (event.type === "penmiss") return "إهدار ركلة جزاء";
    if (event.type === "yellow") return "إنذار";
    if (event.type === "red") return "طرد";
    if (event.type === "sub") return "تبديل";
    if (event.type === "act") {
      if (event.kind === "tackle") return "تدخل ناجح";
      if (event.kind === "save") return "تصدٍّ";
      if (event.kind === "keypass") return "تمريرة مفتاحية";
      if (event.kind === "error") return "خطأ في التمرير";
      if (event.kind === "combo") return "تمريرة بين الخطوط";
    }
    return "حدث";
  }

  function clearNews() {
    clearTimeout(newsTimer);
    newsTimer = null;
    const box = el("ggm-news");
    if (box) box.innerHTML = "";
  }

  function newsSub(event) {
    if (event.type === "sub") return `${esc(event.for || "")} ↑ · ${esc(event.who || "")} ↓`;
    if (event.type === "act" && event.kind === "combo") return `${esc(event.who)} ➜ ${esc(event.to)}`;
    if (event.type === "act" && event.kind === "tackle" && event.with) return `${esc(event.who)} تدخّل على ${esc(event.with)}`;
    if (event.type === "act" && event.kind === "save" && event.by) return `تسديدة ${esc(event.by)} · تصدّى لها ${esc(event.who)}`;
    if (event.type === "act" && event.kind === "keypass" && event.with) return `${esc(event.who)} ➜ ${esc(event.with)}`;
    if (event.type === "goal") return `${esc(event.who)}${event.pen ? " · ركلة جزاء" : ""}${event.assist ? " · تمريرة حاسمة " + esc(event.assist) : ""}`;
    return esc(event.who || "");
  }

  /* كل حدث فيه لاعبين بيتعرض بكارتيه: الهدف والأسيست، التدخل واللي فقد الكرة،
     التمريرة والتسديدة، التسديدة والتصدي، والتمريرة بين الخطوط. */
  function newsPair(event) {
    if (event.type === "goal" && event.assist) return [event.who, event.assist, "هدف", "أسيست"];
    if (event.type === "act" && event.kind === "combo" && event.to) return [event.who, event.to, "تمريرة", "استلام"];
    if (event.type === "act" && event.kind === "tackle" && event.with) return [event.who, event.with, "تدخل", "فقد الكرة"];
    if (event.type === "act" && event.kind === "save" && event.by) return [event.by, event.who, "تسديدة", "تصدٍّ"];
    if (event.type === "act" && event.kind === "keypass" && event.with) return [event.who, event.with, "تمريرة مفتاحية", "تسديدة"];
    return null;
  }

  function showNews(event) {
    const box = el("ggm-news");
    if (!box) return;
    clearTimeout(newsTimer);
    if (event.type === "sub") {
      const incoming = findPlayer(event.for), outgoing = findPlayer(event.who);
      const teamName = event.mine ? CG.myName : CG.oppName;
      box.innerHTML = `<div class="ggm-news-in">
        <div class="ggm-news-top"><b>${event.m}'</b><span>${esc(teamName)}</span></div>
        <div class="ggm-news-title">تبديل</div>
        <div class="ggm-news-sub">${esc(incoming ? incoming.n : (event.for || ""))} دخل بدلًا من ${esc(outgoing ? outgoing.n : (event.who || ""))}</div>
        <div class="ggm-news-duo">
          ${incoming ? `<div class="ggm-news-card">${cardHTML(incoming, "pick")}<span class="up">▲</span></div>` : ""}
          ${outgoing ? `<div class="ggm-news-card">${cardHTML(outgoing, "pick")}<span class="down">▼</span></div>` : ""}
        </div>
      </div>`;
      newsTimer = setTimeout(() => { const node = el("ggm-news"); if (node) node.innerHTML = ""; }, NEWS_MS);
      return;
    }
    const pair = newsPair(event);
    if (pair) {
      const first = findPlayer(pair[0]), second = findPlayer(pair[1]);
      if (first && second) {
        box.innerHTML = `<div class="ggm-news-in">
          <div class="ggm-news-top"><b>${event.m}'</b><span>${esc(event.mine ? CG.myName : CG.oppName)}</span></div>
          <div class="ggm-news-title">${newsTitle(event)}</div>
          <div class="ggm-news-sub">${newsSub(event)}</div>
          <div class="ggm-news-duo">
            <div class="ggm-news-card">${cardHTML(first, "pick")}<span class="tag">${esc(pair[2] || "")}</span></div>
            <div class="ggm-news-card">${cardHTML(second, "pick")}<span class="tag">${esc(pair[3] || "")}</span></div>
          </div>
        </div>`;
        newsTimer = setTimeout(() => { const node = el("ggm-news"); if (node) node.innerHTML = ""; }, NEWS_MS);
        return;
      }
    }
    const name = event.who;
    const player = name ? findPlayer(name) : null;
    const teamName = event.mine ? CG.myName : CG.oppName;
    box.innerHTML = `<div class="ggm-news-in">
      <div class="ggm-news-top"><b>${event.m}'</b><span>${esc(teamName)}</span></div>
      <div class="ggm-news-title">${newsTitle(event)}</div>
      <div class="ggm-news-sub">${newsSub(event)}</div>
      ${player ? `<div class="ggm-news-card">${cardHTML(player, "pick")}</div>` : ""}
    </div>`;
    newsTimer = setTimeout(() => { const node = el("ggm-news"); if (node) node.innerHTML = ""; }, NEWS_MS);
  }

  function renderFeed() {
    const box = el("ggm-feed");
    if (!box) return;
    if (!CG.feed.length) { box.innerHTML = `<div class="ggm-empty">بدأت المباراة...</div>`; return; }
    box.innerHTML = CG.feed.slice().reverse().map(event => `
      <div class="ggm-ev${event.mine ? "" : " opp"}"><i>${event.m}'</i><span>${iconOf(event.type, event.kind)}</span><span><b>${event.mine ? "فريقك" : esc(CG.oppName)}</b> · ${textOf(event)}</span></div>`).join("");
  }

  function paintScore() {
    const mine = el("ggm-sm"), opp = el("ggm-so");
    if (mine) mine.textContent = CG.scoreMe;
    if (opp) opp.textContent = CG.scoreOpp;
  }

  function paintClock() {
    const clock = el("ggm-clock");
    if (!clock) return;
    const minute = CG.half === 1 ? Math.min(45, minuteNow()) : Math.min(90, minuteNow());
    clock.textContent = `${minute}'`;
    const badge = el("ggm-half");
    if (badge) badge.textContent = CG.half === 1 ? "الشوط الأول" : "الشوط الثاني";
    const bar = el("ggm-halfbar");
    if (bar) bar.style.width = Math.min(100, (CG.elapsed / HALF_MS) * 100) + "%";
    if (!CG.paused) animateField();
  }

  /* ---------- تقييم حي من الأحداث اللي حصلت فعلًا ---------- */
  function liveTable(names, mine) {
    const rows = new Map();
    names.forEach(name => {
      if (!name) return;
      const stat = CG.stats && CG.stats.get(sk(mine, name));
      rows.set(name, {
        name: name,
        group: stat ? stat.group : "M",
        stats: statsUpTo(stat, CG.minute),
        goals: 0, assists: 0, yellow: 0, red: 0
      });
    });
    CG.feed.forEach(event => {
      if (!!event.mine !== mine) return;
      const row = rows.get(event.who);
      if (!row) return;
      if (event.type === "goal") {
        row.goals++;
        row.stats.goals = (row.stats.goals || 0) + 1;
        if (event.assist && rows.has(event.assist)) {
          rows.get(event.assist).assists++;
          rows.get(event.assist).stats.assists = (rows.get(event.assist).stats.assists || 0) + 1;
        }
      }
      if (event.type === "yellow") row.yellow++;
      if (event.type === "red") row.red++;
    });
    return [...rows.values()].map(row => Object.assign(row, { rating: ratingOf(row) }))
      .sort((a, b) => b.rating - a.rating || b.goals - a.goals);
  }

  /* ---------- شاشة المباراة ---------- */
  function renderMatch() {
    injectStyles();
    const pct = possession();
    app.innerHTML = `
  <div class="ggm-wrap ggm-livewrap">
    <div class="ggm-top">
      <div class="ggm-comp">${esc(CG.compLabel)} · <span id="ggm-half">الشوط الأول</span></div>
      <div class="ggm-board">
        <div class="ggm-side"><div class="ggm-crest">${esc(initialOf(CG.myName))}</div><small>${esc(CG.myName)}</small></div>
        <b class="ggm-num" id="ggm-sm">0</b>
        <span class="ggm-minpill" id="ggm-clock">1'</span>
        <b class="ggm-num" id="ggm-so">0</b>
        <div class="ggm-side"><div class="ggm-crest opp">${esc(initialOf(CG.oppName))}</div><small>${esc(CG.oppName)}</small></div>
      </div>
      <div class="ggm-poss">
        <b id="ggm-poss-me-t">${pct}%</b>
        <i><b id="ggm-poss-me"></b><b class="opp" id="ggm-poss-opp"></b></i>
        <b id="ggm-poss-opp-t">${100 - pct}%</b>
      </div>
      <div class="ggm-mom"><span>إيقاع المباراة</span><i><b id="ggm-mom"></b></i></div>
    </div>
    <div class="ggm-live"><b><i></i> مباشر</b><span>وضع المدرب</span></div>
    <div class="ggm-news" id="ggm-news"><div class="ggm-empty">بدأت المباراة…</div></div>
    <div class="ggm-coaches">
      ${coachCardHTML(CG.coach, "me", "مدربك", teamPower().power)}
      ${coachCardHTML(CG.opp && CG.opp.coach, "opp", "مدرب الخصم", CG.opp ? CG.opp.avg : 0)}
    </div>
    <div class="ggm-dock">
      <button class="ggm-round" id="ggm-exit" type="button" aria-label="خروج">✕</button>
      <button class="ggm-pill" id="ggm-sub" type="button">تبديلات <b id="ggm-subs">${CG.subsLeft}</b></button>
      <button class="ggm-pill" id="ggm-rating" type="button">التشكيلة</button>
      <button class="ggm-pill" id="ggm-stats" type="button">إحصائيات</button>
      <button class="ggm-pill" id="ggm-tactic-pill" type="button">${esc(labelOf(PRESS_OPTIONS, CG.tactics.press))}</button>
      <button class="ggm-round" id="ggm-pause" type="button" aria-label="إيقاف">❚❚</button>
    </div>
  </div>`;
    el("ggm-exit").onclick = askExit;
    el("ggm-pause").onclick = openPause;
    el("ggm-sub").onclick = openSubSheet;
    el("ggm-rating").onclick = openLineup;
    el("ggm-stats").onclick = openStats;
    el("ggm-tactic-pill").onclick = openPause;
    renderFeed();
    paintScore();
    paintClock();
    paintBars();
    paintCoaches();
  }

  const initialOf = name => (String(name || "?").trim().charAt(0) || "?");

  /* كارت المدرب وتقييم قوة الفريق، مع إبقاء متوسط تقييم اللاعبين حيًا أثناء المباراة. */
  function coachCardHTML(name, side, label, teamRating) {
    const raw = name && typeof name === "object" ? (name.n || "") : (name || "");
    const coach = (typeof COACHES !== "undefined" && raw) ? COACHES.find(item => item.n === raw) : null;
    if (!coach || typeof window.coachCardHTML !== "function") {
      throw new Error("Coach card renderer or coach data is unavailable.");
    }
    return `<div class="ggm-coach-team ${side}">
      <span class="ggm-ovr" title="التقييم العام للفريق"><small>OVR</small><b id="ggm-team-${side}-ovr" dir="ltr">${Math.round(Number(teamRating) || 0)}</b></span>
      <div class="ggm-coach-card">${window.coachCardHTML(coach, side)}</div>
      <small class="ggm-coach-caption">${esc(label)}</small>
      <div class="ggm-coach-performance"><small>تقييم اللاعبين</small><span class="match-rating-badge ggm-coach-rating" id="ggm-coach-${side}-r">6.0</span></div>
    </div>`;
  }

  function paintCoaches() {
    const average = rows => (rows && rows.length) ? rows.reduce((sum, row) => sum + row.rating, 0) / rows.length : 6;
    const me = el("ggm-coach-me-r"), opp = el("ggm-coach-opp-r");
    const mineOvr = el("ggm-team-me-ovr"), oppOvr = el("ggm-team-opp-ovr");
    if (me) me.textContent = average(liveTable(CG.names, true)).toFixed(1);
    if (opp) opp.textContent = average(liveTable((CG.opp && CG.opp.names) || [], false)).toFixed(1);
    if (mineOvr) mineOvr.textContent = String(teamPower().power);
    if (oppOvr) oppOvr.textContent = String(Math.round(Number(CG.opp && CG.opp.avg) || 0));
  }

  /* ---------- أرقام الملعب: الاستحواذ والزخم ---------- */
  function possession() {
    const mine = CG.split, opp = CG.oppSplit;
    if (!mine || !opp) return 50;
    /* الاستحواذ من التمريرات اللي حصلت فعلًا لحد الدقيقة دي (مش رقم ثابت من التقييم) */
    const a = teamStats(true).passes, b = teamStats(false).passes;
    if (a + b >= 20) return Math.max(30, Math.min(70, Math.round(a / (a + b) * 100)));
    const gap = (mine.att + mine.def) - (opp.att + opp.def);
    return Math.max(28, Math.min(72, Math.round(50 + gap * 2.2)));
  }

  function momentum() {
    const mine = CG.split, opp = CG.oppSplit;
    let value = 50;
    if (mine && opp) value += ((mine.att + mine.def) - (opp.att + opp.def)) * 1.6;
    CG.feed.filter(event => event.m > CG.minute - 12).forEach(event => {
      if (event.type === "goal") value += event.mine ? 14 : -14;
      else if (event.type === "red") value += event.mine ? -10 : 10;
      else if (event.type === "yellow") value += event.mine ? -3 : 3;
    });
    return Math.max(4, Math.min(96, Math.round(value)));
  }

  function paintBars() {
    const mom = el("ggm-mom");
    if (mom) mom.style.width = momentum() + "%";
    const pct = possession();
    const me = el("ggm-poss-me"), them = el("ggm-poss-opp");
    const meT = el("ggm-poss-me-t"), themT = el("ggm-poss-opp-t");
    if (me) me.style.width = pct + "%";
    if (them) them.style.width = (100 - pct) + "%";
    if (meT) meT.textContent = pct + "%";
    if (themT) themT.textContent = (100 - pct) + "%";
  }

  /* ---------- الملعب الحي ---------- */
  const FIELD_LINES = { G: 92, D: 72, M: 50, F: 27 };
  function fieldRows() {
    const rows = { G: [], D: [], M: [], F: [] };
    CG.players.forEach((player, index) => {
      const slot = CG.slots[index];
      const group = (typeof slot === "string" ? slot : (slot && slot.group)) || "M";
      (rows[group] || rows.M).push(index);
    });
    return rows;
  }

  function buildField() {
    const field = el("ggm-field");
    if (!field) return;
    const rows = fieldRows();
    let html = "";
    Object.keys(FIELD_LINES).forEach(group => {
      const list = rows[group] || [];
      list.forEach((index, position) => {
        const spread = list.length === 1 ? 50 : 14 + (72 * position) / (list.length - 1);
        html += `<div class="ggm-dot me${group === "G" ? " gk" : ""}" data-side="me" data-i="${index}" style="left:${spread}%;top:${FIELD_LINES[group]}%"></div>`;
        html += `<div class="ggm-dot opp${group === "G" ? " gk" : ""}" data-side="opp" data-i="${index}" style="left:${100 - spread}%;top:${100 - FIELD_LINES[group]}%"></div>`;
      });
    });
    html += `<div class="ggm-ball" id="ggm-ball" style="left:50%;top:50%"></div>`;
    field.insertAdjacentHTML("beforeend", html);
    paintLanes();
    CG.fieldRows = rows;
  }

  function zoneText() {
    const mom = momentum();
    if (mom >= 62) return "الكرة في منتصف ملعبهم";
    if (mom <= 38) return "الكرة في منتصف ملعبك";
    return "الكرة في المنتصف";
  }

  function animateField() {
    const field = el("ggm-field");
    if (!field) return;
    const t = CG.elapsed / 1000;
    const mom = momentum();
    const push = (mom - 50) / 50;                 /* -1 دفاع · +1 هجوم */
    const rows = CG.fieldRows || fieldRows();
    field.querySelectorAll(".ggm-dot").forEach(dot => {
      const group = dot.classList.contains("gk") ? "G" : null;
      const index = Number(dot.dataset.i);
      const base = dot.dataset.base || dot.style.top;
      if (!dot.dataset.base) { dot.dataset.base = dot.style.top; dot.dataset.baseX = dot.style.left; }
      const seed = index * 1.7 + (dot.dataset.side === "me" ? 0 : 2.3);
      const drift = Math.sin(t * 0.8 + seed) * 2.2;
      const driftX = Math.cos(t * 0.6 + seed) * 3.4;
      const pushY = dot.dataset.side === "me" ? -push * 4 : push * 4;
      dot.style.top = `calc(${dot.dataset.base} + ${drift + pushY}%)`;
      dot.style.left = `calc(${dot.dataset.baseX} + ${driftX}%)`;
    });
    const ball = el("ggm-ball");
    if (ball) {
      const bx = 50 + Math.sin(t * 0.55) * 26;
      const by = 50 - push * 16 + Math.cos(t * 0.75) * 10;
      ball.style.left = Math.max(6, Math.min(94, bx)) + "%";
      ball.style.top = Math.max(8, Math.min(92, by)) + "%";
    }
    const zone = el("ggm-zone");
    if (zone) zone.textContent = zoneText();
    const mark = el("ggm-midmark");
    if (mark) mark.classList.toggle("on", Math.abs(mom - 50) <= 10);
  }

  /* أسهم اتجاه اللعب: الجناحين بيضوّا مع "على الأطراف"، العمق مع "مباشر"، والوسط مع "من الخلف" */
  function paintLanes() {
    const build = (CG.tactics && CG.tactics.build) || "short";
    const active = build === "wings" ? ["l", "r"] : build === "direct" ? ["c"] : ["c", "l", "r"];
    document.querySelectorAll(".ggm-arrows path").forEach(path => {
      path.classList.toggle("on", active.indexOf(path.dataset.lane) >= 0);
    });
  }

  /* ---------- كارت الحدث الطاير ---------- */
  let popTimer = null;
  function clearPopup() {
    clearTimeout(popTimer);
    popTimer = null;
    document.querySelectorAll(".ggm-pop").forEach(node => node.remove());
  }

  function popupInfo(event) {
    const playerOf = name => (name ? findPlayer(name) : null);
    const cardOf = (player, arrow) => {
      if (!player) return "";
      return `<div class="ggm-pop-card">${cardHTML(player, "pick")}${arrow ? `<span class="ggm-pop-arrow ${arrow}">${arrow === "up" ? "▲" : "▼"}</span>` : ""}</div>`;
    };
    if (event.type === "goal") {
      return {
        cls: "goal", ico: "⚽", title: "هدف",
        text: `${event.mine ? esc(CG.myName) : esc(CG.oppName)} · ${esc(event.who)}${event.assist ? " · تمريرة حاسمة " + esc(event.assist) : ""}`,
        cards: cardOf(playerOf(event.who))
      };
    }
    if (event.type === "penmiss") {
      return { cls: "red", ico: "🎯", title: "إهدار ركلة جزاء", text: `${esc(event.who)} أهدر ركلة الجزاء`, cards: cardOf(playerOf(event.who)) };
    }
    if (event.type === "yellow") {
      return { cls: "yellow", ico: '<i class="yc"></i>', title: "إنذار", text: `${esc(event.who)} حصل على إنذار`, cards: cardOf(playerOf(event.who)) };
    }
    if (event.type === "red") {
      return { cls: "red", ico: '<i class="rc"></i>', title: "طرد", text: `${esc(event.who)} حصل على بطاقة حمراء`, cards: cardOf(playerOf(event.who)) };
    }
    return {
      cls: "sub", ico: "⇄", title: "تبديل",
      text: `${esc(event.for || event.in || "لاعب")} دخل بدلًا من ${esc(event.who || event.out || "لاعب")}`,
      cards: cardOf(playerOf(event.for || event.in), "up") + cardOf(playerOf(event.who || event.out), "down")
    };
  }

  function showPopup(event) {
    clearPopup();
    const info = popupInfo(event);
    const node = document.createElement("div");
    node.className = "ggm-pop";
    node.innerHTML = `<div class="ggm-pop-in">
      <div class="ggm-pop-ico ${info.cls}">${info.ico}</div>
      <div class="ggm-pop-title">${info.title}</div>
      <div class="ggm-pop-text">${info.text}</div>
      <div class="ggm-pop-cards">${info.cards}</div>
    </div>`;
    document.body.appendChild(node);
    popTimer = setTimeout(clearPopup, NEWS_MS);
  }

  /* لاعيبة الملعب مع التقييم الحي (بيتحدث مع كل حدث وكل تبديل) */
  function renderPitchList() {
    const box = el("ggm-pitch");
    if (!box) return;
    const table = liveTable(CG.names, true);
    const order = new Map(table.map((row, index) => [row.name, row]));
    box.innerHTML = CG.players.map(player => {
      const row = order.get(player.n) || { rating: 6, goals: 0, assists: 0 };
      const extra = `${row.goals ? ` · ${row.goals} هدف` : ""}${row.assists ? ` · ${row.assists} تمريرة حاسمة` : ""}`;
      return `<div class="ggm-p"><span>${esc(player.n)}</span><small>${esc(player.role || "")} · ${row.rating.toFixed(1)}${extra}</small></div>`;
    }).join("");
  }

  function askExit() {
    if (!confirm("هل تريد ترك المباراة والعودة إلى الرئيسية؟")) return;
    teardown();
    screenHome();
  }

  /* ---------- نص الوقت ---------- */
  function endHalf() {
    CG.halftime = true;
    sfxWhistle();
    const overlay = document.createElement("div");
    overlay.className = "ggm-half";
    overlay.innerHTML = `<div class="ggm-half-in">
      <small>صافرة نهاية الشوط الأول</small>
      <b dir="ltr">${CG.scoreOpp} - ${CG.scoreMe}</b>
      <button class="btn w" id="ggm-second" type="button">ابدأ الشوط الثاني (<span id="ggm-cd">3</span>)</button>
    </div>`;
    document.body.appendChild(overlay);
    let left = 3;
    const go = () => {
      clearInterval(countdown);
      overlay.remove();
      startSecondHalf();
    };
    const countdown = setInterval(() => {
      left--;
      const label = overlay.querySelector("#ggm-cd");
      if (label) label.textContent = Math.max(0, left);
      if (left <= 0) go();
    }, 1000);
    overlay.querySelector("#ggm-second").onclick = go;
  }

  function startSecondHalf() {
    CG.half = 2;
    CG.elapsed = 0;
    CG.halftime = false;
    CG.paused = false;
    CG.running = true;
    CG.lastTs = performance.now();
    paintClock();
  }

  /* ---------- شيت الإيقاف ---------- */
  /* ---------- إحصائيات الفريق ----------
     كل رقم هنا متجمع من الأفعال اللي اتولدت في المباراة (باص، تسديد، تدخل، تصدي)
     ومن الأحداث اللي ظهرت في الشريط (أهداف، كروت)، مش أرقام عشوائية. */
  function teamStats(mine) {
    const names = mine ? CG.names : ((CG.opp && CG.opp.names) || []);
    const rows = (names || []).map(name => statsUpTo(CG.stats && CG.stats.get(sk(mine, name)), CG.minute));
    const sum = key => rows.reduce((total, row) => total + (row[key] || 0), 0);
    const rawTotals = (CG.teamTotals && (mine ? CG.teamTotals.mine : CG.teamTotals.opp)) || {};
    const totals = { attacks: 0, dangerous: 0, blocks: 0, offsides: 0, corners: 0 };
    const buckets = rawTotals.minutes || {};
    for (let minute = 1; minute <= Math.max(0, Math.min(90, CG.minute)); minute++) {
      const bucket = buckets[minute];
      if (!bucket) continue;
      totals.attacks += bucket.attacks || 0;
      totals.dangerous += bucket.dangerous || 0;
      totals.blocks += bucket.blocks || 0;
      totals.offsides += bucket.offsides || 0;
      totals.corners += bucket.corners || 0;
    }
    const mineEvents = CG.feed.filter(event => !!event.mine === mine);
    const goals = mineEvents.filter(event => event.type === "goal").length;
    const yellow = mineEvents.filter(event => event.type === "yellow").length;
    const red = mineEvents.filter(event => event.type === "red").length;
    const passes = Math.round(sum("passes"));
    const passesOk = Math.min(passes, Math.round(sum("passesOk")));
    const shots = Math.round(sum("shots"));
    const saves = Math.round(sum("saves"));                 /* تصديات حارسنا */
    /* على المرمى = التسديدات اللي اتصدت (حارس الخصم) + الأهداف، وكلها من نفس التسديدات */
    const onTarget = Math.min(shots, Math.round(sum("onTarget")) + goals);
    const blocks = Math.round(totals.blocks || 0);
    const corners = Math.round(totals.corners || 0);          /* ركنيات من تسديدات متبلوكة/متصدية وعرضيات وضغط */
    const tackles = Math.round(sum("tacklesWon"));
    const foulsOf = side => {
      const rs = ((side ? CG.names : ((CG.opp && CG.opp.names) || [])) || []).map(name => statsUpTo(CG.stats && CG.stats.get(sk(side, name)), CG.minute));
      const tk = Math.round(rs.reduce((t, row) => t + (row.tacklesWon || 0), 0));
      const cards = CG.feed.filter(event => !!event.mine === side && (event.type === "yellow" || event.type === "red")).length;
      return cards + Math.round(tk * 0.5);
    };
    return {
      crosses: Math.round(sum("crosses")), interceptions: Math.round(sum("interceptions")),
      freeKicks: foulsOf(!mine),
      passes: passes, passesOk: passesOk,
      accuracy: passes ? Math.round((passesOk / passes) * 100) : 0,
      shots: shots, onTarget: onTarget, goals: goals, saves: saves,
      blocks: blocks, keyPasses: Math.round(sum("keyPasses")),
      tackles: tackles, errors: Math.round(sum("errors")),
      attacks: Math.round(totals.attacks || 0),
      offsides: Math.round(totals.offsides || 0),
      dangerous: Math.round(totals.dangerous || 0),
      corners: corners, fouls: yellow + red + Math.round(tackles * 0.5),
      yellow: yellow, red: red
    };
  }

  /* ترتيب الصفوف زي شاشة نهاية المباراة المرجعية */
  const STAT_ROWS = [
    { key: "poss", label: "الاستحواذ", suffix: "%" },
    { key: "shots", label: "التسديدات" },
    { key: "onTarget", label: "التسديدات على المرمى" },
    { key: "fouls", label: "الأخطاء" },
    { key: "offsides", label: "التسلل" },
    { key: "corners", label: "الركنيات" },
    { key: "freeKicks", label: "الركلات الحرة" },
    { key: "passes", label: "التمريرات" },
    { key: "passesOk", label: "التمريرات الناجحة" },
    { key: "crosses", label: "العرضيات" },
    { key: "interceptions", label: "الاعتراضات" },
    { key: "tackles", label: "التدخلات" },
    { key: "saves", label: "التصديات" }
  ];

  function statsBodyHTML(label) {
    const mine = teamStats(true), opp = teamStats(false);
    const pm = possession();
    mine.poss = pm; opp.poss = 100 - pm;
    return `<div class="ggm-st-head">
        <div class="ggm-st-team"><div class="ggm-crest">${esc(initialOf(CG.myName))}</div><small>${esc(CG.myName)}</small></div>
        <div class="ggm-st-score"><b dir="rtl" class="ggm-st-sc"><em>${CG.scoreMe}</em><i>-</i><em>${CG.scoreOpp}</em></b><span>${label}</span></div>
        <div class="ggm-st-team"><div class="ggm-crest opp">${esc(initialOf(CG.oppName))}</div><small>${esc(CG.oppName)}</small></div>
      </div>
      <div class="ggm-stats ggm-stats-c">${STAT_ROWS.map(row => {
        const a = mine[row.key] || 0, b = opp[row.key] || 0, suffix = row.suffix || "";
        return `<div class="ggm-st-row"><b dir="ltr" class="${a > b ? "hi" : ""}">${a}${suffix}</b><span>${row.label}</span><b dir="ltr" class="${b > a ? "hi opp" : ""}">${b}${suffix}</b></div>`;
      }).join("")}</div>`;
  }

  function openStats() {
    if (!CG.live) return;
    closeSheet();
    const wasPaused = CG.paused;
    CG.paused = true;
    const mine = teamStats(true);
    const opp = teamStats(false);
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      ${statsBodyHTML(CG.minute + "'")}
      <button class="btn w" id="ggm-st-close" type="button">العودة إلى المباراة</button>
    </div>`;
    document.body.appendChild(sheet);
    const resume = () => { closeSheet(); CG.paused = wasPaused; CG.lastTs = performance.now(); };
    sheet.querySelector("#ggm-st-close").onclick = resume;
    sheet.onclick = event => { if (event.target === sheet) resume(); };
  }

  /* ---------- التشكيلة مع تقييم كل كارت ---------- */
  function lineupRowsHTML() {
    const formation = (typeof formationById === "function" ? formationById(CG.formation) : null) || { lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] };
    const slots = formationSlots(CG.formation);
    const roleSlots = (typeof formationRoleSlots === "function" ? formationRoleSlots(CG.formation) : []) || [];
    const table = new Map(liveTable(CG.names, true).map(row => [row.name, row]));
    const offsets = { G: 0, D: 1, M: 1 + slots.filter(position => position === "D").length, F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length };
    const used = { G: 0, D: 0, M: 0, F: 0 };
    return formation.lines.map(([position, count]) => {
      const cells = Array.from({ length: count }, () => {
        const index = offsets[position] + used[position]++;
        const player = CG.players[index];
        if (!player) return `<div class="pitch-player squad-slot empty"></div>`;
        const row = table.get(player.n);
        const frozen = CG.finalRatings ? CG.finalRatings.get(player.n) : null;
        const rating = frozen != null ? frozen : (row ? row.rating : 6);
        const cls = rating >= 7.2 ? "" : rating >= 6.2 ? "mid" : "low";
        const role = roleSlots[index] || slots[index] || "";
        const short = (typeof POS_SHORT !== "undefined" && POS_SHORT[role]) || role;
        return `<div class="pitch-player squad-slot has-player-card" data-role="${role}">
          <span class="ggm-rt-badge ${cls}" dir="ltr">${rating.toFixed(1)}</span>
          ${cardHTML(player, "squad-player-card", "", role)}
          <span class="match-role-tag" dir="ltr"><i>${short}</i><b>◆</b></span>
        </div>`;
      }).join("");
      return `<div class="pitch-row" data-line="${position}" data-count="${count}">${cells}</div>`;
    }).join("");
  }

  const PITCH_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18"/><circle cx="12" cy="12" r="3.2"/></svg>`;

  function ratingsObject(rows) {
    const map = {};
    (rows || []).forEach(row => { if (row && row.name) map[row.name] = row.rating; });
    return map;
  }

  function lineupPitchHTML(team, formation, ratings, mvpName) {
    const shape = (typeof formationById === "function" ? formationById(formation) : null) || { id: formation || "4-3-3", lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] };
    const rows = Math.max(1, shape.lines.length);
    const cols = Math.max.apply(null, shape.lines.map(line => line[1]));
    if (typeof matchFormationRows === "function" && team && team.length) {
      return `<div class="match-pitch single fut-pitch" style="--match-pitch-max:${rows * 150}px;--match-row-count:${rows};--cols:${cols}">${matchFormationRows(team, shape.id, ratings || {}, mvpName || null, false, true)}</div>`;
    }
    return `<div class="pitch squad-pitch fut-pitch ggm-lineup" style="--rows:${rows};--cols:${cols}">${lineupRowsHTML()}</div>`;
  }

  /* ملعبين صغيرين تحت على الشمال: واحد لتشكيلتك وواحد لتشكيلة الخصم */
  function ovrBadge(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "";
    return `<span class="ggm-ovr" title="التقييم العام للتشكيلة"><small>OVR</small><b dir="ltr">${Math.round(Number(value))}</b></span>`;
  }

  function lineupTabsHTML(mine, opp) {
    return `<div class="match-lineup" data-view="mine">
      <div class="match-lineup-view" data-lineup="mine">
        <div class="match-formation-label">${mine.label} · <b dir="ltr">${esc(mine.formation)}</b>${ovrBadge(mine.ovr)}</div>
        ${lineupPitchHTML(mine.team, mine.formation, mine.ratings, mine.mvp)}
      </div>
      <div class="match-lineup-view" data-lineup="opp" hidden>
        <div class="match-formation-label">${opp.label} · <b dir="ltr">${esc(opp.formation)}</b>${ovrBadge(opp.ovr)}</div>
        ${lineupPitchHTML(opp.team, opp.formation, opp.ratings, opp.mvp)}
      </div>
      <div class="match-pitch-tools" dir="ltr">
        <button type="button" class="match-view-btn active" data-match-view="mine" aria-pressed="true" aria-label="تشكيلتي" title="تشكيلتي">${PITCH_ICON}</button>
        <button type="button" class="match-view-btn" data-match-view="opp" aria-pressed="false" aria-label="تشكيلة الخصم" title="تشكيلة الخصم">${PITCH_ICON}</button>
      </div>
    </div>`;
  }

  function wireLineupTabs(root) {
    if (!root) return;
    root.querySelectorAll("[data-match-view]").forEach(button => {
      button.onclick = () => {
        const view = button.dataset.matchView;
        const lineup = root.querySelector(".match-lineup");
        if (!lineup) return;
        lineup.dataset.view = view;
        lineup.querySelectorAll("[data-lineup]").forEach(panel => { panel.hidden = panel.dataset.lineup !== view; });
        root.querySelectorAll("[data-match-view]").forEach(item => {
          const active = item.dataset.matchView === view;
          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });
      };
    });
  }

  function oppTeam() {
    return ((CG.opp && CG.opp.names) || []).map(findPlayer).filter(Boolean);
  }

  function openLineup() {
    if (!CG.live) return;
    closeSheet();
    const wasPaused = CG.paused;
    CG.paused = true;
    const table = liveTable(CG.names, true);
    const avg = table.length ? table.reduce((sum, row) => sum + row.rating, 0) / table.length : 6;
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-lineup-head"><span>التشكيلة والتقييمات · ${CG.minute}'</span><small>متوسط التقييم <b dir="ltr">${avg.toFixed(1)}</b></small></div>
      ${lineupTabsHTML(
        { label: "تشكيلتك", formation: CG.formation, team: CG.players, ratings: ratingsObject(table), mvp: null, ovr: teamOverall(CG.players, CG.formation) },
        { label: "تشكيلة الخصم", formation: (CG.opp && CG.opp.formation) || "4-3-3", team: oppTeam(), ratings: ratingsObject(liveTable((CG.opp && CG.opp.names) || [], false)), mvp: null, ovr: teamOverall(oppTeam(), (CG.opp && CG.opp.formation) || "4-3-3") }
      )}
      <button class="btn w" id="ggm-lu-close" type="button">العودة إلى المباراة</button>
    </div>`;
    document.body.appendChild(sheet);
    wireLineupTabs(sheet);
    const resume = () => { closeSheet(); CG.paused = wasPaused; CG.lastTs = performance.now(); };
    sheet.querySelector("#ggm-lu-close").onclick = resume;
    sheet.onclick = event => { if (event.target === sheet) resume(); };
  }

  /* ---------- شاشة التقييمات ----------
     التقييم مبني على الأفعال: باص ناجح، تدخل، تصدي، أخطاء، أهداف وتمريرة حاسمة.
     التبديل بيقفل الرقم اللي اتعمل على الملعب، واللي دخل بيبدأ من جديد. */
  function openRatings() {
    if (!CG.live) return;
    closeSheet();
    const wasPaused = CG.paused;
    CG.paused = true;
    const rows = liveTable(CG.names, true);
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-sheet-title">تقييمات فريقك · ${CG.minute}'</div>
      <div class="ggm-sheet-note">يُحسب التقييم من التمريرات والتدخلات والتصديات والأخطاء والأهداف والتمريرات الحاسمة.</div>
      <div class="ggm-rt">
        ${rows.map(row => `<div class="ggm-rt-row ${row.rating >= 7.2 ? "" : row.rating >= 6.2 ? "mid" : "low"}">
          <b dir="ltr">${row.rating.toFixed(1)}</b>
          <span>${esc(row.name)}${row.goals ? ` · ${row.goals} هدف` : ""}${row.assists ? ` · ${row.assists} تمريرة حاسمة` : ""}</span>
          <small>${esc(statLine(row))}</small>
        </div>`).join("")}
      </div>
      <button class="btn w" id="ggm-rt-close" type="button">العودة إلى المباراة</button>
    </div>`;
    document.body.appendChild(sheet);
    const resume = () => { closeSheet(); CG.paused = wasPaused; CG.lastTs = performance.now(); };
    sheet.querySelector("#ggm-rt-close").onclick = resume;
    sheet.onclick = event => { if (event.target === sheet) resume(); };
  }

  function closeSheet() {
    document.querySelectorAll(".ggm-sheet").forEach(node => node.remove());
  }

  function openPause() {
    if (!CG.live || CG.halftime) return;
    closeSheet();
    CG.paused = true;
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-sheet-title">المباراة متوقفة · ${CG.minute}'</div>
      <div class="ggm-sheet-note">التبديلات الباقية: ${CG.subsLeft} من ${MAX_SUBS}</div>
      <button class="btn w" id="ggm-resume" type="button">استئناف</button>
      <button class="btn g" id="ggm-pause-sub" type="button">تبديل لاعب</button>
      <button class="btn g" id="ggm-pause-exit" type="button">الانسحاب من المباراة</button>
    </div>`;
    document.body.appendChild(sheet);
    const resume = () => { closeSheet(); CG.paused = false; CG.lastTs = performance.now(); };
    sheet.querySelector("#ggm-resume").onclick = resume;
    sheet.querySelector("#ggm-pause-sub").onclick = () => { closeSheet(); CG.paused = false; openSubSheet(); };
    sheet.querySelector("#ggm-pause-exit").onclick = () => { closeSheet(); CG.paused = false; askExit(); };
    sheet.onclick = event => { if (event.target === sheet) resume(); };
  }

  /* ---------- التبديلات ---------- */
  /* ---------- قواعد التبديل ----------
     1) اللاعب اللي خرج من الملعب ما ينزلش تاني (بيتقفل اسمه في CG.used).
     2) اللاعب المطرود ما ينفعش يتبدل (هو خارج الملعب أصلًا).
     3) ٤ تبديلات كحد أقصى، والتبديل محتاج بديل متاح ومكان يناسبه.
     4) اللي دخل وخرج بعد كده برضه بيتقفل، فمفيش رجوع لأي حد. */
  const usedName = name => CG.used.indexOf(name) >= 0;
  const sentOff = name => CG.sentOff.indexOf(name) >= 0;

  function benchOptions() {
    return CG.benchSlots
      .map((player, index) => ({ player: player, index: index }))
      .filter(item => !!item.player && !usedName(item.player.n));
  }

  function slotGroup(index) {
    return CG.slots[index] || (CG.players[index] ? CG.players[index].p : "M");
  }

  function canDropAt(incoming, index) {
    if (!incoming) return false;
    const group = slotGroup(index);
    if (group === "G") return incoming.p === "G" || playsGroup(incoming, "G");
    if (incoming.p === "G") return false;
    return playsGroup(incoming, group);
  }

  function openSubSheet() {
    if (!CG.live || CG.halftime) return;
    if (CG.subsLeft <= 0) return toast("استنفدت التبديلات الأربعة");
    const bench = benchOptions();
    if (!bench.length) return toast("لا يوجد بدلاء على مقاعد البدلاء");
    closeSheet();
    CG.subOpen = true;
    CG.subIn = -1;
    CG.subOut = -1;
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-timer"><i id="ggm-subbar"></i></div>
      <div class="ggm-sheet-title">تبديل · الوقت المتبقي: <span id="ggm-subleft">10</span> ثوانٍ</div>
      <div class="ggm-sheet-note">اختر اللاعب الذي سيدخل من مقاعد البدلاء ثم اللاعب الذي سيخرج. الساعة متوقفة.</div>
      <div class="ggm-sheet-note">مقاعد البدلاء:</div>
      <div class="ggm-plist" id="ggm-bench-list"></div>
      <div class="ggm-sheet-note">الملعب:</div>
      <div class="ggm-plist" id="ggm-pitch-list"></div>
      <button class="btn w" id="ggm-sub-ok" type="button" disabled>أكد التبديل</button>
      <button class="btn g" id="ggm-sub-cancel" type="button">إلغاء</button>
    </div>`;
    document.body.appendChild(sheet);
    const okButton = sheet.querySelector("#ggm-sub-ok");

    const paint = () => {
      const incoming = CG.subIn >= 0 ? CG.benchSlots[CG.subIn] : null;
      sheet.querySelector("#ggm-bench-list").innerHTML = CG.benchSlots.map((player, index) => {
        if (!player) return "";
        const blocked = usedName(player.n);
        return `<div class="ggm-p${CG.subIn === index ? " sel" : ""}${blocked ? " used" : ""}" data-bench="${index}">
          <span>${esc(player.n)}</span><small>${blocked ? "خرج نهائيًا · لا يمكن إعادته" : `${esc(player.role || "")} · ${player.r}`}</small>
        </div>`;
      }).join("");
      sheet.querySelector("#ggm-pitch-list").innerHTML = CG.players.map((player, index) => {
        const allowed = !incoming || canDropAt(incoming, index);
        return `<div class="ggm-p${CG.subOut === index ? " sel" : ""}${allowed ? "" : " off"}" data-pitch="${index}">
          <span>${esc(player.n)}</span><small>${esc(player.role || "")} · ${player.r}</small>
        </div>`;
      }).join("");
      sheet.querySelectorAll("[data-bench]").forEach(node => {
        node.onclick = () => {
          const index = Number(node.dataset.bench);
          const player = CG.benchSlots[index];
          if (!player) return;
          if (usedName(player.n)) return toast("هذا اللاعب خرج نهائيًا ولا يمكن إعادته");
          CG.subIn = index; CG.subOut = -1; paint();
        };
      });
      sheet.querySelectorAll("[data-pitch]").forEach(node => {
        node.onclick = () => {
          const index = Number(node.dataset.pitch);
          const picked = CG.subIn >= 0 ? CG.benchSlots[CG.subIn] : null;
          if (!picked) return toast("اختر لاعبًا من مقاعد البدلاء أولًا");
          if (sentOff(CG.players[index].n)) return toast("لا يمكن تبديل اللاعب المطرود");
          if (usedName(CG.players[index].n)) return toast("هذا اللاعب خرج نهائيًا");
          if (!canDropAt(picked, index)) return toast("هذا اللاعب لا يجيد اللعب في هذا المركز");
          CG.subOut = index;
          paint();
        };
      });
      okButton.disabled = !(CG.subIn >= 0 && CG.subOut >= 0);
    };
    paint();

    const closeSub = () => {
      clearInterval(CG.subTimer);
      CG.subTimer = null;
      CG.subOpen = false;
      CG.subIn = -1;
      CG.subOut = -1;
      closeSheet();
      CG.lastTs = performance.now();
    };

    okButton.onclick = () => {
      if (CG.subIn < 0 || CG.subOut < 0) return;
      applySub(CG.subIn, CG.subOut);
      closeSub();
    };
    sheet.querySelector("#ggm-sub-cancel").onclick = () => { closeSub(); toast("أُلغي التبديل"); };

    const startedAt = performance.now();
    CG.subTimer = setInterval(() => {
      const left = Math.max(0, SUB_WINDOW_MS - (performance.now() - startedAt));
      const bar = el("ggm-subbar"), label = el("ggm-subleft");
      if (bar) bar.style.width = `${(left / SUB_WINDOW_MS) * 100}%`;
      if (label) label.textContent = Math.ceil(left / 1000);
      if (left <= 0) {
        closeSub();
        toast("انتهى الوقت — أُلغي التبديل");
      }
    }, 100);
  }

  function applySub(benchIndex, pitchIndex) {
    const incoming = CG.benchSlots[benchIndex];
    const outgoing = CG.players[pitchIndex];
    if (!incoming || !outgoing) return;
    if (usedName(incoming.n) || usedName(outgoing.n)) return toast("هذا اللاعب خرج نهائيًا ولا يمكن إعادته");
    if (sentOff(outgoing.n)) return toast("لا يمكن تبديل اللاعب المطرود");
    CG.used.push(outgoing.n);
    CG.players[pitchIndex] = incoming;
    CG.names[pitchIndex] = incoming.n;
    CG.benchSlots[benchIndex] = outgoing;
    CG.benchNames[benchIndex] = outgoing.n;
    CG.subsLeft--;
    const counter = el("ggm-subs");
    if (counter) counter.textContent = String(CG.subsLeft);
    CG.feed.push({ m: CG.minute, type: "sub", mine: true, who: outgoing.n, for: incoming.n });
    renderFeed();
    renderPitchList();
    buildField();
    showNews({ type: "sub", mine: true, who: outgoing.n, for: incoming.n, m: CG.minute });
    paintBars();
    recompute(CG.minute);
    paintCoaches();
    const line = el("ggm-tactic-line");
    if (line) line.textContent = tacticLineText();
    toast(`${incoming.n} دخل بدلًا من ${outgoing.n}`);
  }

  function finalStatsRowsHTML() {
    const mine = teamStats(true), opp = teamStats(false);
    const rows = [["تسديدات", mine.shots, opp.shots], ["على المرمى", mine.onTarget, opp.onTarget], ["تمريرات", mine.passes, opp.passes], ["دقة التمرير", mine.accuracy + "%", opp.accuracy + "%"], ["تصديات", mine.saves, opp.saves], ["تسلل", mine.offsides, opp.offsides]];
    return rows.map(([label, a, b]) => {
      const na = parseFloat(a) || 0, nb = parseFloat(b) || 0;
      const total = na + nb || 1;
      return `<div class="ggm-stat-row"><b dir="ltr">${a}</b><div class="ggm-stat-mid"><span>${label}</span><div class="ggm-stat-bar"><i style="width:${Math.round(na / total * 100)}%"></i><i class="opp" style="width:${Math.round(nb / total * 100)}%"></i></div></div><b dir="ltr">${b}</b></div>`;
    }).join("");
  }

  /* إحصائيات المباراة: بتظهر لوحدها أول ما المباراة تخلص، وتختفي بعد شوية،
     وترجع تفتحها من الزرار اللي في النص تحت. */
  function openFinalStats(auto) {
    closeSheet();
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      ${statsBodyHTML("نهاية المباراة")}
      <button class="btn w" id="ggm-fs-close" type="button">عرض التقييمات</button>
    </div>`;
    document.body.appendChild(sheet);
    const close = () => { clearTimeout(fsTimer); fsTimer = null; sheet.remove(); };
    sheet.querySelector("#ggm-fs-close").onclick = close;
    sheet.onclick = event => { if (event.target === sheet) close(); };
    clearTimeout(fsTimer);
    if (auto) fsTimer = setTimeout(close, 4800);
  }

  /* ---------- نهاية المباراة ---------- */
  function finalTable() {
    const mine = liveTable(CG.names, true);
    const opp = liveTable((CG.opp && CG.opp.names) || [], false);
    const win = CG.scoreMe > CG.scoreOpp, draw = CG.scoreMe === CG.scoreOpp;
    const bonus = win ? 0.3 : draw ? 0.1 : 0;
    return {
      mine: mine.map(row => Object.assign({}, row, { rating: Math.round(Math.min(10, row.rating + bonus) * 10) / 10, side: "mine" })),
      opp: opp.map(row => Object.assign({}, row, { rating: Math.round(Math.min(10, row.rating - bonus) * 10) / 10, side: "opp" }))
    };
  }

  function finishMatch() {
    clearPopup();
    clearNews();
    CG.running = false;
    CG.live = false;
    gameLive = false;
    sfxWhistle();
    const table = finalTable();
    const all = [...table.mine, ...table.opp].sort((a, b) => b.rating - a.rating || b.goals - a.goals);
    const mvp = all[0] || null;
    CG.finalRatings = new Map(table.mine.map(row => [row.name, row.rating]));
    CG.finalOppRatings = new Map(table.opp.map(row => [row.name, row.rating]));
    CG.finalMvp = mvp ? mvp.name : null;
    const result = CG.scoreMe > CG.scoreOpp ? "فوز" : CG.scoreMe === CG.scoreOpp ? "تعادل" : "خسارة";
    const scorers = CG.feed.filter(event => event.type === "goal" && event.mine).map(event => event.who);
    const goalsMine = CG.feed.filter(event => event.type === "goal" && event.mine).sort((a, b) => a.m - b.m);
    const goalsOpp = CG.feed.filter(event => event.type === "goal" && !event.mine).sort((a, b) => a.m - b.m);
    const scoreRows = Math.max(goalsMine.length, goalsOpp.length);
    const scorersHTML = scoreRows ? `<div class="ggm-scorers">${Array.from({ length: scoreRows }, (_, index) => {
      const mineGoal = goalsMine[index], oppGoal = goalsOpp[index];
      return `<div class="ggm-sc-row">
        <span class="mine" dir="auto">${mineGoal ? `${esc(mineGoal.who)} <b>${mineGoal.m}'</b>` : ""}</span>
        <i>⚽</i>
        <span class="opp" dir="auto">${oppGoal ? `<b>${oppGoal.m}'</b> ${esc(oppGoal.who)}` : ""}</span>
      </div>`;
    }).join("")}</div>` : "";
    const scorerText = (() => {
      const counts = {};
      scorers.forEach(name => { counts[name] = (counts[name] || 0) + 1; });
      return Object.keys(counts).map(name => esc(name) + (counts[name] > 1 ? ` <span dir="ltr">×${counts[name]}</span>` : "")).join(" · ");
    })();
    app.innerHTML = `
  <div class="ggm-wrap">
    <div class="ggm-result">
      <small>نهاية المباراة · وضع المدرب</small>
      <b>${result}</b>
      <span class="ggm-final"><b>${CG.scoreMe}</b><i>-</i><b class="opp">${CG.scoreOpp}</b></span>
      ${scorersHTML}
      <small>${esc(CG.myName)} × ${esc(CG.oppName)} · ${CG.level ? esc((COMPUTER_DIFFICULTIES.find(l => l.id === CG.level) || {}).name || "") : ""}</small>
    </div>
    <div class="ggm-lineup-head"><span>تقييمات اللاعبين</span></div>
    ${lineupTabsHTML(
      { label: "تشكيلتك", formation: CG.formation, team: CG.players, ratings: ratingsObject(table.mine), mvp: CG.finalMvp, ovr: teamOverall(CG.players, CG.formation) },
      { label: "تشكيلة الخصم", formation: (CG.opp && CG.opp.formation) || "4-3-3", team: oppTeam(), ratings: ratingsObject(table.opp), mvp: CG.finalMvp, ovr: teamOverall(oppTeam(), (CG.opp && CG.opp.formation) || "4-3-3") }
    )}
    <div class="ggm-result-actions">
      <button class="btn w" id="ggm-again" type="button">مباراة أخرى</button>
      <button class="btn g" id="ggm-showstats" type="button">إحصائيات المباراة</button>
      <button class="btn g" id="ggm-home" type="button">الرئيسية</button>
    </div>
  </div>`;
    wireLineupTabs(app);
    el("ggm-again").onclick = () => startMatch(CG.level);
    el("ggm-showstats").onclick = () => openFinalStats(false);
    el("ggm-home").onclick = () => { teardown(); screenHome(); };
    clearTimeout(fsTimer);
    fsTimer = setTimeout(() => { if (document.querySelector(".ggm-result")) openFinalStats(true); }, 450);
  }

  /* ---------- تقييمات اللاعبين من أفعال حقيقية ----------
     كل دقيقة بتتولد أفعال (باص، تدخل، تصدي، غلطة) من نفس الـ seed،
     فأي جهازين بيطلعوا نفس الأرقام بالظبط. الأرقام دي هي أساس التقييم،
     والتعليق بيتكلم على الأفعال المميزة بس عشان الشاشة تفضل نضيفة. */
  /* معدلات الأفعال: الأرقام اللي بتطلع في الإحصائيات هي نفسها اللي بتتحسب هنا،
     فمعدل الهجمات والتمريرات والتسديدات بيتظبط من الأرقام دي مش من الشاشة. */
  const ACTION_RATE = {
    passes:  { G: 0.10, D: 0.55, M: 0.80, F: 0.34 },
    tackles: { G: 0.00, D: 0.032, M: 0.025, F: 0.009 },
    key:     { G: 0.00, D: 0.020, M: 0.045, F: 0.050 },
    shots:   { G: 0.00, D: 0.005, M: 0.020, F: 0.045 }
  };

  /* هوامش واقعية لمباراة ٩٠ دقيقة: ~٤٠ هجمة، ~٤٥٠ تمريرة، ~١٠ تسديدات لكل فريق */
  const ATTACK_RATE = 0.45, SHOT_RATE = 0.30, PASS_BASE = 450;
  const VOL_BASE_XG = 1.3, VOL_EXP = 0.85, VOL_MIN = 0.3, VOL_MAX = 1.5;

  /* مفتاح إحصائيات اللاعب بيشمل الفريق: لو لاعب بنفس الاسم في الفريقين أرقامهم ما تتخلطش */
  const sk = (mine, name) => (mine ? "m:" : "o:") + name;

  function emptyStats() {
    return { mins: {}, passes: 0, passesOk: 0, tackles: 0, tacklesWon: 0, errors: 0, saves: 0, blocks: 0,
             shots: 0, onTarget: 0, keyPasses: 0, keyMissed: 0, goals: 0, assists: 0, crosses: 0, interceptions: 0 };
  }

  /* كل فعل بيتسجل في الدقيقة اللي حصل فيها، عشان الإحصائيات الحية تبقى
     اللي حصل لحد الدقيقة دي بالظبط، وفي آخر المباراة تبقى نفس الإجمالي. */
  function addStat(row, minute, key, amount) {
    if (!row) return;
    const bucket = row.mins[minute] || (row.mins[minute] = {});
    bucket[key] = (bucket[key] || 0) + (amount || 1);
    row[key] = (row[key] || 0) + (amount || 1);
  }

  function statsUpTo(row, upto) {
    const out = emptyStats();
    if (!row) return out;
    const limit = Math.max(0, Math.min(90, upto || 0));
    for (let minute = 1; minute <= limit; minute++) {
      const bucket = row.mins[minute];
      if (!bucket) continue;
      Object.keys(bucket).forEach(key => { out[key] = (out[key] || 0) + bucket[key]; });
    }
    return out;
  }

  function sidePlayers(mine) {
    if (mine) {
      return (CG.players || []).map((player, index) => player
        ? { name: player.n, group: CG.slots[index] || player.p || "M", r: player.r }
        : null);
    }
    const names = (CG.opp && CG.opp.names) || [];
    const slots = (CG.opp && CG.opp.slots) || [];
    return names.map((name, index) => {
      if (!name) return null;
      const player = findPlayer(name);
      return { name: name, group: slots[index] || "M", r: player ? player.r : 80 };
    });
  }

  /* الباص بيروح للاعب قريب في نفس الخط أو الخط اللي جنبه، مش لأي حد عشوائي */
  function passTarget(list, fromIndex, seed, minute, salt) {
    const from = list[fromIndex];
    if (!from) return null;
    const lineOf = group => (group === "G" ? 0 : group === "D" ? 1 : group === "M" ? 2 : 3);
    const base = lineOf(from.group);
    const options = list
      .map((player, index) => ({ player: player, index: index }))
      .filter(entry => entry.player && entry.index !== fromIndex)
      .map(entry => {
        const gap = Math.abs(lineOf(entry.player.group) - base);
        const weight = gap === 0 ? 4 : gap === 1 ? 2.2 : 0.35;
        return { name: entry.player.name, weight: weight };
      });
    const total = options.reduce((sum, entry) => sum + entry.weight, 0);
    if (!total) return null;
    let roll = hashRoll(seed, minute, salt) * total;
    for (let index = 0; index < options.length; index++) {
      roll -= options[index].weight;
      if (roll <= 0) return options[index].name;
    }
    return options[options.length - 1].name;
  }

  function buildActions(goals) {
    const seed = CG.seed;
    const stats = new Map();
    const commentary = [];
    const sides = [
      { mine: true, list: sidePlayers(true), salt: 0, fx: (CG.fx || matchFx()).me },
      { mine: false, list: sidePlayers(false), salt: 500, fx: (CG.fx || matchFx()).opp }
    ];
    const sideOf = {};
    sides.forEach(side => {
      sideOf[side.mine ? "mine" : "opp"] = side;
      side.list.forEach(player => {
        if (player) stats.set(sk(side.mine, player.name), Object.assign({ name: player.name, group: player.group }, emptyStats()));
      });
    });
    const keeperOf = side => {
      const keeper = side.list.find(player => player && player.group === "G");
      return keeper ? stats.get(sk(side.mine, keeper.name)) : null;
    };
    /* الأهداف اللي اتولدت فوق هي تسديدات اتحولت لهدف، مش رقم لوحده */
    const goalMinutes = { mine: {}, opp: {} };
    (goals || []).forEach(event => {
      const key = event.me ? "mine" : "opp";
      goalMinutes[key][event.m] = (goalMinutes[key][event.m] || 0) + 1;
    });

    const pickPlayer = (side, roll, weightOf) => {
      const entries = side.list
        .filter(player => player)
        .map(player => ({ name: player.name, weight: weightOf(player) }))
        .filter(entry => entry.weight > 0);
      const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
      if (!total) return null;
      let rest = roll * total;
      for (let index = 0; index < entries.length; index++) {
        rest -= entries[index].weight;
        if (rest <= 0) return entries[index].name;
      }
      return entries[entries.length - 1].name;
    };
    const passWeight = player => (player.group === "G" ? 0.6 : player.group === "D" ? 2.2 : player.group === "M" ? 3.2 : 1.4);
    const shotWeight = player => (player.group === "F" ? 4.5 : player.group === "M" ? 1.6 : player.group === "D" ? 0.35 : 0);
    const crossWeight = player => (player.group === "D" ? 1.2 : player.group === "F" ? 1.6 : player.group === "M" ? 1.0 : 0);
    const interceptWeight = player => (player.group === "D" ? 3 : player.group === "M" ? 2.5 : player.group === "F" ? 0.8 : 0.2);
    const skillOf = player => Math.max(0.55, Math.min(0.97, 0.62 + ((player.r || 80) - 70) * 0.012));
    const playerByName = (side, name) => side.list.find(player => player && player.name === name) || null;

    /* حجم الهجمات والتسديدات بيتبع قوة الفريق قصاد دفاع الخصم (نفس موديل الأهداف المتوقعة):
       فريق أقوى بفرق واضح بيهاجم ويسدد أكتر بكتير، والأضعف نادرًا يعدّي ١٠-١٢ تسديدة. */
    let volMine = 1, volOpp = 1;
    if (CG.split && CG.oppSplit) {
      const xgAll = expectedGoals(CG.split.att, CG.split.def, CG.oppSplit.att, CG.oppSplit.def);
      volMine = clampNum(Math.pow(xgAll.xgMe / VOL_BASE_XG, VOL_EXP), VOL_MIN, VOL_MAX);
      volOpp = clampNum(Math.pow(xgAll.xgOpp / VOL_BASE_XG, VOL_EXP), VOL_MIN, VOL_MAX);
    }
    sides.forEach(side => { side.vol = side.mine ? volMine : volOpp; });
    /* التمريرات: مجموع واقعي (~٣٠٠-٦٠٠ للفريق). الاستحواذ بيتحدد من تقسيمها، وبيتأثر بوسط الملعب (من تكتيك الأسلوب وفرق الوسط)
       وبفرق القوة بشكل محدود، فمفيش ٩٠٠ قصاد ١١٠. */
    if (CG.split && CG.oppSplit) {
      const gapAll = (CG.split.att + CG.split.def) - (CG.oppSplit.att + CG.oppSplit.def);
      const dom = clampNum(0.2 * gapAll, -12, 12) / 40;
      sides.forEach(side => {
        const tf = Math.pow(clampNum(side.fx.passMul, 0.7, 1.3), 0.6);
        side.passTarget = clampNum(PASS_BASE * (1 + (side.mine ? dom : -dom)) * tf, 250, 650);
      });
    } else sides.forEach(side => { side.passTarget = PASS_BASE; });
    CG.teamTotals = {};
    sides.forEach(side => {
      const key = side.mine ? "mine" : "opp";
      const rival = sideOf[side.mine ? "opp" : "mine"];
      const rivalKeeper = keeperOf(rival);
      const totals = { attacks: 0, dangerous: 0, blocks: 0, offsides: 0 };
      const attackers = side.list.filter(Boolean);
      const fx = side.fx;
      const defenders = side.list.filter(player => player && (player.group === "D" || player.group === "M"));

      /* التدخلات: فعل دفاعي محسوب دقيقة بدقيقة (ناجح أو فاشل) */
      side.list.forEach(player => {
        if (!player) return;
        const row = stats.get(sk(side.mine, player.name));
        const rate = ACTION_RATE.tackles[player.group] || 0;
        const skill = skillOf(player);
        const salt = side.salt + player.name.length * 3;
        const tackleRate = rate * side.fx.tackleMul;
        for (let minute = 1; minute <= 90; minute++) {
          if (hashRoll(seed, minute, 300 + salt) > tackleRate) continue;
          addStat(row, minute, "tackles", 1);
          if (hashRoll(seed, minute, 310 + salt) < skill - 0.05 + side.fx.tackleWin) addStat(row, minute, "tacklesWon", 1);
        }
      });

      let chainPasses = 0;
      const addCorner = minute => {
        totals.corners = (totals.corners || 0) + 1;
        totals.minutes = totals.minutes || {};
        { const c = (totals.minutes[minute] || (totals.minutes[minute] = {})); c.corners = (c.corners || 0) + 1; }
      };
      /* تمريرة واحدة: ناجحة أو لا، والفاشلة ممكن تبقى اعتراض من الخصم، والعرضية تمريرة من لاعب طرف */
      const makePass = (minute, idx) => {
        let passerName = pickPlayer(side, hashRoll(seed, minute, 120 + side.salt + idx * 13), passWeight);
        if (!passerName) return null;
        const isCross = hashRoll(seed, minute, 400 + side.salt + idx * 19) < 0.012 * fx.crossMul;
        if (isCross) passerName = pickPlayer(side, hashRoll(seed, minute, 410 + side.salt + idx * 23), crossWeight) || passerName;
        const row = stats.get(sk(side.mine, passerName));
        addStat(row, minute, "passes", 1);
        if (isCross) {
          addStat(row, minute, "crosses", 1);
          if (hashRoll(seed, minute, 440 + side.salt + idx * 5) < 0.22) addCorner(minute);
        }
        const ok = hashRoll(seed, minute, 130 + side.salt + idx * 17) < clampNum(skillOf(playerByName(side, passerName)) + fx.acc, 0.4, 0.98);
        if (ok) { addStat(row, minute, "passesOk", 1); return { name: passerName, ok: true }; }
        addStat(row, minute, "errors", 1);
        if (hashRoll(seed, minute, 420 + side.salt + idx * 29) < clampNum(0.15 * rival.fx.interceptMul, 0.06, 0.4)) {
          const picker = pickPlayer(rival, hashRoll(seed, minute, 430 + side.salt + idx * 31), interceptWeight);
          const irow = picker ? stats.get(sk(!side.mine, picker)) : null;
          if (irow) addStat(irow, minute, "interceptions", 1);
        }
        return { name: passerName, ok: false };
      };

      /* الهجمة: حيازة في دقيقة، جواها باصات بتتحسب واحدة واحدة، وممكن تنتهي بتسديدة */
      for (let minute = 1; minute <= 90; minute++) {
        if (hashRoll(seed, minute, 100 + side.salt) > ATTACK_RATE * Math.min(fx.attackMul, 1.3) * Math.sqrt(side.vol) && !goalMinutes[key][minute]) continue;
        totals.attacks++;
        totals.minutes = totals.minutes || {};
        { const a = (totals.minutes[minute] || (totals.minutes[minute] = {})); a.attacks = (a.attacks || 0) + 1; }
        let chainAlive = true;
        let lastPasser = null;
        const passCount = 4 + Math.floor(hashRoll(seed, minute, 110 + side.salt) * 6);
        for (let pass = 0; pass < passCount && chainAlive; pass++) {
          const res = makePass(minute, pass);
          if (!res) break;
          chainPasses++;
          lastPasser = res.ok ? res.name : null;     /* الفاشلة: الكرة اتدوّرت تاني والهجمة كمّلت */
        }
        if (hashRoll(seed, minute, 450 + side.salt) < 0.045) addCorner(minute);
        const goalsHere = goalMinutes[key][minute] || 0;
        /* التسلل: بيوقف الهجمة قبل التسديدة (إلا لو هي هدف محسوب) */
        if (goalsHere === 0 && hashRoll(seed, minute, 190 + side.salt) < fx.offsideRate) {
          totals.offsides++;
          totals.minutes = totals.minutes || {};
          { const o = (totals.minutes[minute] || (totals.minutes[minute] = {})); o.offsides = (o.offsides || 0) + 1; }
          continue;
        }
        const wantsShot = goalsHere > 0 || hashRoll(seed, minute, 140 + side.salt) < SHOT_RATE * Math.min(fx.shotMul, 1.4) * Math.sqrt(side.vol);
        if (!wantsShot) continue;
        const shooterName = pickPlayer(side, hashRoll(seed, minute, 150 + side.salt), shotWeight) || (attackers[0] && attackers[0].name);
        if (!shooterName) continue;
        const shooterRow = stats.get(sk(side.mine, shooterName));
        const shooter = playerByName(side, shooterName);
        totals.dangerous++;
        addStat(shooterRow, minute, "shots", 1);
        totals.minutes = totals.minutes || {};
        { const d = (totals.minutes[minute] || (totals.minutes[minute] = {})); d.dangerous = (d.dangerous || 0) + 1; }
        if (goalsHere > 0) {
          goalMinutes[key][minute] = goalsHere - 1;
          continue;                       /* التسديدة دي هي الهدف نفسه */
        }
        const outcome = hashRoll(seed, minute, 160 + side.salt);
        if (outcome < 0.30 + fx.ontarget) {
          if (hashRoll(seed, minute, 470 + side.salt) < 0.2) addCorner(minute);
          addStat(shooterRow, minute, "onTarget", 1);
          if (rivalKeeper) addStat(rivalKeeper, minute, "saves", 1);
          if (lastPasser && lastPasser !== shooterName) {
            const creator = stats.get(sk(side.mine, lastPasser));
            if (creator) addStat(creator, minute, "keyPasses", 1);
          }
          if (rivalKeeper && hashRoll(seed, minute, 165 + side.salt) < 0.22) commentary.push({ m: minute, type: "act", kind: "save", who: rivalKeeper.name, by: shooterName, me: !side.mine });
        } else if (outcome < 0.52 + fx.ontarget) {
          totals.blocks += 1;
          if (hashRoll(seed, minute, 480 + side.salt) < 0.45) addCorner(minute);
          { const b = (totals.minutes[minute] || (totals.minutes[minute] = {})); b.blocks = (b.blocks || 0) + 1; }
          const blockerName = pickPlayer(rival, hashRoll(seed, minute, 170 + side.salt), player => (player.group === "D" ? 3 : player.group === "M" ? 1.2 : 0.2));
          if (blockerName) {
            const blocker = stats.get(sk(!side.mine, blockerName));
            if (blocker) addStat(blocker, minute, "blocks", 1);
          }
          if (lastPasser && lastPasser !== shooterName) {
            const creator = stats.get(sk(side.mine, lastPasser));
            if (creator) addStat(creator, minute, "keyPasses", 1);
          }
        } else if (lastPasser && lastPasser !== shooterName && hashRoll(seed, minute, 175 + side.salt) < 0.5) {
          const creator = stats.get(sk(side.mine, lastPasser));
          if (creator) addStat(creator, minute, "keyMissed", 1);
          commentary.push({ m: minute, type: "act", kind: "keypass", who: lastPasser, with: shooterName, me: side.mine });
        }
      }

      /* تمريرات التدوير (بناء اللعب من غير هجمة): بتكمّل الإجمالي لحد هدف التمريرات */
      {
        const extra = Math.max(0, Math.round(side.passTarget - chainPasses));
        const basePerMin = Math.floor(extra / 90), frac = extra / 90 - basePerMin;
        for (let minute = 1; minute <= 90; minute++) {
          const n = basePerMin + (hashRoll(seed, minute, 460 + side.salt) < frac ? 1 : 0);
          for (let k = 0; k < n; k++) makePass(minute, 50 + k);
        }
      }

      /* التعليق: تدخلات وأخطاء وتمريرة بين الخطوط */
      for (let minute = 1; minute <= 90; minute++) {
        if (hashRoll(seed, minute, 810 + side.salt) > 0.13) continue;
        const kindRoll = hashRoll(seed, minute, 820 + side.salt);
        if (kindRoll < 0.34) {
          const tacklers = defenders.length ? defenders : attackers;
          const who = tacklers[Math.floor(hashRoll(seed, minute, 830 + side.salt) * tacklers.length)];
          /* التدخل لاعبين: اللي دخل واللي فقد الكرة */
          const lost = pickPlayer(rival, hashRoll(seed, minute, 860 + side.salt), passWeight);
          if (who) commentary.push({ m: minute, type: "act", kind: "tackle", who: who.name, with: lost, me: side.mine });
        } else if (kindRoll < 0.6) {
          const who = pickPlayer(side, hashRoll(seed, minute, 840 + side.salt), passWeight);
          if (who) commentary.push({ m: minute, type: "act", kind: "combo", who: who, to: passTarget(side.list, side.list.findIndex(player => player && player.name === who), seed, minute, 870 + side.salt), me: side.mine });
        } else {
          const who = pickPlayer(side, hashRoll(seed, minute, 850 + side.salt), passWeight);
          if (who) commentary.push({ m: minute, type: "act", kind: "error", who: who, me: side.mine });
        }
      }
      CG.teamTotals[key] = totals;
    });
    CG.stats = stats;
    CG.commentary = commentary.filter(event => event.who);
  }

  function statLine(row) {
    if (!row) return "";
    const s = row.stats || {};
    const passes = Math.round(s.passesOk || 0);
    const tackles = Math.round(s.tacklesWon || 0);
    const errors = Math.round(s.errors || 0);
    if (row.group === "G") return `تصدٍّ ${Math.round(s.saves || 0)} · تمريرات ${passes}`;
    return `تمريرات ${passes} · تدخلات ${tackles} · أخطاء ${errors}`;
  }

  function ratingOf(row) {
    if (!row) return 6;
    const s = row.stats || {};
    let raw = 6;
    raw += (s.goals || 0) * 1.15 + (s.assists || 0) * 0.7;
    raw += (s.passesOk || 0) * 0.006 + (s.keyPasses || 0) * 0.06;
    raw -= (s.errors || 0) * 0.12;
    raw += (s.tacklesWon || 0) * 0.24 - ((s.tackles || 0) - (s.tacklesWon || 0)) * 0.12;
    raw += (s.saves || 0) * 0.18 + (s.onTarget || 0) * 0.12 + (s.blocks || 0) * 0.10;
    raw -= (row.yellow || 0) * 0.25 + (row.red || 0) * 1.1;
    return Math.round(Math.max(4, Math.min(10, raw)) * 10) / 10;
  }

  /* ---------- تشغيل / تنظيف ---------- */
  function teardown() {
    clearInterval(CG.timer);
    clearInterval(CG.subTimer);
    CG.timer = null;
    CG.subTimer = null;
    CG.oppTactics = null;
    closeSheet();
    closePenaltySheet();
    clearPopup();
    document.querySelectorAll(".ggm-half").forEach(node => node.remove());
    CG.live = false;
    CG.running = false;
    CG.paused = false;
    CG.subOpen = false;
    CG.phase = "idle";
    CG.preMatchReady = false;
    CG.finalRatings = null;
    CG.finalOppRatings = null;
    CG.finalMvp = null;
    clearTimeout(fsTimer);
    gameLive = false;
  }

  function startMatch(levelId) {
    const setup = getClubMatchSetup();
    if (!setup) return;
    const preparedLineup = CG.preMatchReady ? {
      players: CG.players.slice(),
      bench: CG.benchSlots.slice(),
      formation: CG.formation
    } : null;
    if (preparedLineup && (preparedLineup.players.length !== 11 || preparedLineup.players.some(player => !player))) {
      return toast("كمّل الـ11 لاعب الأساسيين قبل بدء المباراة");
    }
    const level = COMPUTER_DIFFICULTIES.find(item => item.id === levelId) || COMPUTER_DIFFICULTIES[1];
    teardown();
    CG.level = level.id;
    CG.opp = aiClubTeam(level);
    CG.oppName = "الخصم";
    CG.compLabel = `ضد الخصم · ${level.name || ""}`;
    const pickedFormation = preparedLineup ? preparedLineup.formation : pickedFormationFor(setup);
    CG.players = preparedLineup ? preparedLineup.players : playersForFormation(setup, pickedFormation);
    CG.names = CG.players.map(player => player.n);
    CG.benchSlots = preparedLineup ? preparedLineup.bench : setup.bench.slice();
    CG.benchNames = CG.benchSlots.map(player => player ? player.n : null);
    CG.formation = pickedFormation;
    CG.slots = formationSlots(CG.formation);
    CG.coach = setup.coach;
    CG.ownedFormations = Array.isArray(setup.club.ownedFormations)
      ? setup.club.ownedFormations.slice()
      : [setup.club.formation];
    ensureTactics();
    CG.tacticsView = "lineup";
    CG.benchVisible = false;
    CG.seed = Math.floor(Math.random() * 0x100000000);
    CG.oppTactics = oppTacticsFor(CG.seed);
    CG.half = 1;
    CG.elapsed = 0;
    CG.minute = 1;
    CG.running = true;
    CG.paused = false;
    CG.halftime = false;
    CG.scoreMe = 0;
    CG.scoreOpp = 0;
    CG.feed = [];
    CG.subsLeft = MAX_SUBS;
    CG.subOpen = false;
    CG.used = [];
    CG.sentOff = [];
    CG.finalRatings = null;
    CG.finalOppRatings = null;
    CG.finalMvp = null;
    clearTimeout(fsTimer);
    clearNews();
    CG.openCard = -1;
    CG.penOpen = false;
    clearInterval(CG.penTimer);
    CG.penTimer = null;
    const identity = typeof loadTeamIdentity === "function" ? loadTeamIdentity() : null;
    CG.myName = identity && identity.name ? identity.name : "فريقي";
    recompute(0);
    CG.live = true;
    gameLive = true;
    renderMatch();
    CG.lastTs = performance.now();
    CG.timer = setInterval(loop, TICK_MS);
    sfxWhistle();
  }

  /* الخطة مقبولة بس لو الـ11 لاعب يقدروا يملاوا مراكزها */
  function formationFits(team, formationId) {
    if (typeof alignTeamToFormation !== "function") return false;
    try {
      const aligned = alignTeamToFormation(team.slice(), formationId);
      return Array.isArray(aligned) && aligned.length === team.length && aligned.every(Boolean);
    } catch (error) {
      return false;
    }
  }

  function pickedFormationFor(setup) {
    /* الخطة بتتغيّر من شاشة تشكيلتي (زرار الخطة فوق) — وضع المدرب بيمشي على نفس الخطة،
       مفيش اختيار خطة هنا قبل المباراة. */
    return setup.club.formation;
  }

  /* التقييم العام للتشكيلة — نفس حساب شاشة تشكيلتي بالظبط. */
  function teamOverall(team, formation) {
    const list = (team || []).filter(Boolean);
    if (list.length !== 11) return null;
    try {
      const base = (typeof lineupBaseRating === "function") ? lineupBaseRating(list, formation) : null;
      if (base === null || base === undefined) return null;
      return (typeof coachAdjustedPower === "function" && CG.coach) ? coachAdjustedPower(base, CG.coach) : base;
    } catch (error) {
      return null;
    }
  }

  function playersForFormation(setup, formationId) {
    if (formationId === setup.club.formation) return setup.team.slice();
    return formationFits(setup.team, formationId) ? alignTeamToFormation(setup.team.slice(), formationId) : setup.team.slice();
  }

  function screenCoachHome() {
    const setup = getClubMatchSetup();
    if (!setup) return;
    teardown();
    _origPush(screenCoachHome);
    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">وضع المدرب</span></div><button class="btn g sm" id="ggm-bk" type="button">رجوع</button></div>
  <div class="rows rows-text"><div class="row"><span class="n">مدة المباراة دقيقة واحدة: شوطان مدة كل منهما ٣٠ ثانية. لديك ٤ تبديلات و١٠ ثوانٍ لكل تبديل، وتتوقف الساعة أثناء الاختيار.</span></div></div>
  <div class="ggm-card-title">مستوى الخصم</div>
  <div class="formation-grid">
    ${COMPUTER_DIFFICULTIES.map(level => `<button class="formation-option" data-ggm-level="${level.id}" type="button"><b>${level.name}</b><small>ضد الخصم</small></button>`).join("")}
  </div>`;
    el("ggm-bk").onclick = screenHome;
    app.querySelectorAll("[data-ggm-level]").forEach(button => {
      button.onclick = () => screenCoachTactics(button.dataset.ggmLevel);
    });
  }

  /* ================= التكتيك ================= */
  /* التكتيك بيتظبط قبل كل مباراة ومش بيتحفظ مع التشكيلة.
     أثره في المحاكاة رقم واحد: زيادة/نقص في قوة الفريق (avg) اللي المحاكي بيستخدمها.
     الرقم بيتحسب من موافقة التكتيك للاعيبة اللي عندك فعلًا + دور كل لاعب وتركيزه. */
  const TACTIC_ROLES = {
    G: [["gk", "حارس مرمى"], ["sweeper", "حارس متقدم"]],
    D: [["cb", "قلب دفاع"], ["fb", "ظهير"], ["afb", "ظهير هجومي"]],
    M: [["cdm", "ارتكاز"], ["cm", "وسط"], ["cam", "صانع لعب"]],
    F: [["st", "مهاجم"], ["w", "جناح"], ["cf", "مهاجم متراجع"]]
  };
  const TACTIC_ROLE_MATCH = {
    gk: ["GK"], sweeper: ["GK"], cb: ["CB"], fb: ["LB", "RB"], afb: ["LB", "RB"],
    cdm: ["CDM"], cm: ["CM"], cam: ["CAM"], st: ["ST"], w: ["LW", "RW", "LM", "RM"], cf: ["ST", "CAM"]
  };
  const BUILD_OPTIONS = [["short", "من الخلف"], ["direct", "مباشر"], ["wings", "على الأطراف"]];
  const PRESS_OPTIONS = [["high", "ضغط عالي"], ["mid", "متوسط"], ["low", "دفاع منخفض"]];
  const FOCUS_OPTIONS = [["att", "هجوم"], ["bal", "توازن"], ["def", "دفاع"]];
  const TEMPO_OPTIONS = [["slow", "بطيء"], ["mid", "متوازن"], ["fast", "سريع"]];
  const WIDTH_OPTIONS = [["narrow", "ضيّق"], ["mid", "متوازن"], ["wide", "عريض"]];
  const TRAP_OPTIONS = [["off", "إيقاف"], ["on", "تشغيل"]];
  const FINAL_OPTIONS = [["cross", "عرضيات"], ["mid", "متوازن"], ["through", "كرات بينية"]];
  const SHOOT_OPTIONS = [["long", "من بعيد"], ["mid", "متوازن"], ["patient", "بصبر"]];
  const AGGR_OPTIONS = [["soft", "ناعم"], ["mid", "متوازن"], ["hard", "عنيف"]];
  const SETPIECE_OPTIONS = [["att", "هجومية"], ["mid", "متوازنة"], ["def", "دفاعية"]];
  const FBROLE_OPTIONS = [["attack", "متقدمون"], ["mid", "متوازن"], ["defend", "ثابتون"]];
  const COMPACT_OPTIONS = [["spread", "مفتوح"], ["mid", "متوازن"], ["compact", "متراص"]];
  /* تقسيم الشاشة: ٣ أقسام قابلة للطي، ولكل اختيار صف فيه شريط شدته */
  const TACTIC_SECTIONS = [
    { id: "s1", title: "البناء والهجوم", groups: ["build", "tempo", "width", "final", "shoot", "counter"] },
    { id: "s2", title: "الدفاع", groups: ["press", "line", "trap", "cpress", "aggr", "compact"] },
    { id: "s3", title: "اللاعبون والكرات الثابتة", groups: ["playmaker", "target", "fbrole", "sweeper", "setpiece"] }
  ];
  const GROUP_META = {
    build: { title: "أسلوب البناء", opts: BUILD_OPTIONS },
    tempo: { title: "إيقاع اللعب", opts: TEMPO_OPTIONS },
    width: { title: "عرض الهجوم", opts: WIDTH_OPTIONS },
    final: { title: "الكرة الأخيرة", opts: FINAL_OPTIONS },
    shoot: { title: "سياسة التسديد", opts: SHOOT_OPTIONS },
    counter: { title: "هجمة مرتدة", toggle: true },
    press: { title: "الأسلوب الدفاعي", opts: PRESS_OPTIONS },
    trap: { title: "مصيدة التسلل", toggle: true },
    cpress: { title: "الضغط بعد فقدان الكرة", toggle: true },
    aggr: { title: "عنف المدافعين", opts: AGGR_OPTIONS },
    compact: { title: "تراصّ الخطوط", opts: COMPACT_OPTIONS },
    playmaker: { title: "التركيز على صانع الألعاب", toggle: true },
    target: { title: "رأس حربة صريح", toggle: true },
    fbrole: { title: "دور الأظهرة", opts: FBROLE_OPTIONS },
    sweeper: { title: "حارس مرمى مكنّس", toggle: true },
    setpiece: { title: "الكرات الثابتة", opts: SETPIECE_OPTIONS }
  };
  const NEUTRAL_TACTICS = { build: "short", press: "mid", line: 50, tempo: "mid", width: "mid", trap: "off", counter: "off", cpress: "off", final: "mid", shoot: "mid", aggr: "mid", sweeper: "off", setpiece: "mid", fbrole: "mid", playmaker: "off", target: "off", compact: "mid", int: {} };
  const ROLE_LABEL = {};
  Object.keys(TACTIC_ROLES).forEach(group => TACTIC_ROLES[group].forEach(pair => { ROLE_LABEL[pair[0]] = pair[1]; }));
  const clampNum = (value, min, max) => Math.min(max, Math.max(min, value));
  const labelOf = (pairs, id) => (pairs.find(pair => pair[0] === id) || pairs[0])[1];

  function naturalRoleId(player, group) {
    const map = {
      GK: "gk", CB: "cb", LB: "fb", RB: "fb", CDM: "cdm", CM: "cm",
      CAM: "cam", LW: "w", RW: "w", LM: "w", RM: "w", ST: "st"
    };
    return map[player.role] || (group === "G" ? "gk" : group === "D" ? "cb" : group === "M" ? "cm" : "st");
  }

  /* التكتيك الافتراضي لكل مباراة: طبيعي ومتوازن، والمدرب هو اللي يغيّره. */
  function sanitizeInt(raw) {
    const out = {};
    if (raw && typeof raw === "object") {
      Object.keys(raw).forEach(key => {
        const v = Number(raw[key]);
        if (Number.isFinite(v) && key.indexOf(":") > 0) out[key] = clampNum(Math.round(v / 5) * 5, 0, 100);
      });
    }
    return out;
  }
  function ensureTactics() {
    const base = CG.tactics || { build: "short", press: "mid", line: 50, tempo: "mid", width: "mid", trap: "off", counter: "off", cpress: "off", final: "mid", shoot: "mid", aggr: "mid", sweeper: "off", setpiece: "mid", fbrole: "mid", playmaker: "off", target: "off", compact: "mid", int: {}, roles: {}, focus: {}, spots: {} };
    if (!base.spots) base.spots = {};
    const roles = {}, focus = {};
    CG.players.forEach((player, index) => {
      const group = slotGroup(index);
      const roleId = base.roles[player.n];
      roles[player.n] = ROLE_LABEL[roleId] ? roleId : naturalRoleId(player, group);
      focus[player.n] = ["att", "bal", "def"].includes(base.focus[player.n]) ? base.focus[player.n] : "bal";
    });
    CG.tactics = {
      build: BUILD_OPTIONS.some(pair => pair[0] === base.build) ? base.build : "short",
      press: PRESS_OPTIONS.some(pair => pair[0] === base.press) ? base.press : "mid",
      line: Number.isFinite(base.line) ? clampNum(Math.round(base.line), 0, 100) : 50,
      tempo: TEMPO_OPTIONS.some(pair => pair[0] === base.tempo) ? base.tempo : "mid",
      width: WIDTH_OPTIONS.some(pair => pair[0] === base.width) ? base.width : "mid",
      trap: TRAP_OPTIONS.some(pair => pair[0] === base.trap) ? base.trap : "off",
      counter: TRAP_OPTIONS.some(pair => pair[0] === base.counter) ? base.counter : "off",
      cpress: TRAP_OPTIONS.some(pair => pair[0] === base.cpress) ? base.cpress : "off",
      final: FINAL_OPTIONS.some(pair => pair[0] === base.final) ? base.final : "mid",
      shoot: SHOOT_OPTIONS.some(pair => pair[0] === base.shoot) ? base.shoot : "mid",
      aggr: AGGR_OPTIONS.some(pair => pair[0] === base.aggr) ? base.aggr : "mid",
      sweeper: TRAP_OPTIONS.some(pair => pair[0] === base.sweeper) ? base.sweeper : "off",
      setpiece: SETPIECE_OPTIONS.some(pair => pair[0] === base.setpiece) ? base.setpiece : "mid",
      fbrole: FBROLE_OPTIONS.some(pair => pair[0] === base.fbrole) ? base.fbrole : "mid",
      playmaker: TRAP_OPTIONS.some(pair => pair[0] === base.playmaker) ? base.playmaker : "off",
      target: TRAP_OPTIONS.some(pair => pair[0] === base.target) ? base.target : "off",
      compact: COMPACT_OPTIONS.some(pair => pair[0] === base.compact) ? base.compact : "mid",
      int: sanitizeInt(base.int),
      roles: roles,
      focus: focus,
      spots: base.spots || {}
    };
  }

  function groupAvg(players, slots, groups) {
    const list = players.filter((player, index) => groups.includes(slots[index] || player.p));
    return list.length ? list.reduce((sum, player) => sum + player.r, 0) / list.length : 0;
  }

  /* كل رقم هنا بنقاط تقييم، وبيتجمع في الآخر ويقصّ على ±3.
     المقارنة دايمًا مع متوسط فريقك نفسه، عشان التكتيك يبقى اختيار حقيقي
     (تلعب على أقوى خط عندك) مش مكافأة ثابتة لكل الفرق القوية. */
  function tacticsBreakdown(players, slots, tactics) {
    const teamAvg = players.length ? players.reduce((sum, player) => sum + player.r, 0) / players.length : 0;
    const defAvg = groupAvg(players, slots, ["D", "G"]);
    const midAvg = groupAvg(players, slots, ["M"]);
    const attAvg = groupAvg(players, slots, ["F"]);
    const fit = avg => clampNum((avg - teamAvg) / 3, -1, 1);
    const build = Math.pow(intK(tactics, "build"), 0.9) * (tactics.build === "short" ? 1.5 * fit(defAvg)
      : tactics.build === "direct" ? 1.5 * fit(attAvg)
        : tactics.build === "wings" ? 1.5 * fit(midAvg) : 0);
    const press = Math.pow(intK(tactics, "press"), 0.9) * (tactics.press === "high" ? 1.5 * fit(midAvg)
      : tactics.press === "low" ? 1.5 * fit(defAvg)
        : 0);
    /* الخط العالي محتاج مدافعين أقوى من متوسط فريقك: أمثل ارتفاع = 50 + الفرق × 8 */
    const optimal = clampNum(50 + (defAvg - teamAvg) * 8, 20, 80);
    const line = 0.9 - 1.4 * Math.abs(tactics.line - optimal) / 60;
    /* كل نقطة بتتكتب على الهجوم أو الدفاع (أو نصها هنا ونصها هنا) */
    let playersAtt = 0, playersDef = 0;
    players.forEach((player, index) => {
      const group = slots[index] || player.p;
      const roleId = tactics.roles[player.n] || naturalRoleId(player, group);
      const wanted = TACTIC_ROLE_MATCH[roleId] || [];
      const natural = wanted.includes(player.role) || (player.alt || []).some(role => wanted.includes(role));
      if (!natural) {
        if (group === "F") playersAtt -= 0.12;
        else if (group === "D" || group === "G") playersDef -= 0.12;
        else { playersAtt -= 0.06; playersDef -= 0.06; }
      }
      const focus = tactics.focus[player.n] || "bal";
      if (focus === "att" && (group === "F" || group === "M")) playersAtt += 0.06;
      else if (focus === "def" && (group === "D" || group === "M")) playersDef += 0.06;
    });
    const playersDelta = playersAtt + playersDef;
    const total = clampNum(build + press + line + playersDelta, -3, 3);
    return {
      build: build, press: press, line: line, players: playersDelta,
      playersAtt: playersAtt, playersDef: playersDef, total: total, optimal: optimal
    };
  }

  function teamPower() {
    const baseRating = lineupBaseRating(CG.players, CG.formation);
    const base = baseRating === null ? Math.round(CG.players.reduce((a, p) => a + p.r, 0) / 11) : baseRating;
    const coachPower = coachAdjustedPower(base, CG.coach);
    const breakdown = tacticsBreakdown(CG.players, CG.slots, CG.tactics);
    return { coachPower: coachPower, breakdown: breakdown, power: Math.min(99, Math.max(1, Math.round(coachPower + breakdown.total))) };
  }

  const signed = value => `${value >= 0 ? "+" : ""}${value.toFixed(1)}`;
  /* الرقم بإشارته لازم يتقفل LTR عشان علامة + و - ما تتقلبش في نص عربي */
  const iso = value => `<span dir="ltr">${signed(value)}</span>`;

  /* ---------- شاشة التكتيك قبل المباراة ---------- */
  function screenCoachTactics(levelId) {
    const setup = getClubMatchSetup();
    if (!setup) return;
    teardown();
    CG.level = levelId;
    const picked = pickedFormationFor(setup);
    CG.players = playersForFormation(setup, picked);
    CG.names = CG.players.map(player => player.n);
    CG.benchSlots = setup.bench.slice();
    CG.benchNames = CG.benchSlots.map(player => player ? player.n : null);
    const previousFormation = CG.formation;
    CG.formation = picked;
    CG.slots = formationSlots(CG.formation);
    CG.coach = setup.coach;
    CG.ownedFormations = Array.isArray(setup.club.ownedFormations)
      ? setup.club.ownedFormations.slice()
      : [setup.club.formation];
    CG.tacticsView = "lineup";
    CG.preMatchReady = true;
    CG.benchVisible = false;
    CG.benchPick = -1;
    ensureTactics();
    /* خطة جديدة = بقع جديدة: أي مكان اتسحب قبل كده بيتمسح عشان كل الكروت تروح
       لصفوف الخطة الجديدة بدل ما تفضل واقفة في مكانها القديم. */
    if (previousFormation && previousFormation !== picked) CG.tactics.spots = {};
    _origPush(screenCoachTactics);
    renderTactics();
  }

  function chipHTML(group, id, label, active) {
    return `<button type="button" class="ggm-chip${active ? " on" : ""}" data-tactic-group="${group}" data-tactic-value="${id}">${label}</button>`;
  }

  function coachFormationRowsHTML() {
    const formation = formationById(CG.formation);
    const slots = formationSlots(CG.formation);
    const roles = formationRoleSlots(CG.formation);
    const offsets = {
      G: 0,
      D: 1,
      M: 1 + slots.filter(position => position === "D").length,
      F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length
    };
    const used = { G: 0, D: 0, M: 0, F: 0 };
    return formation.lines.map(([position, count]) => {
      const players = Array.from({ length: count }, () => {
        const index = offsets[position] + used[position]++;
        const player = CG.players[index];
        if (!player) return `<div class="pitch-player squad-slot empty">${emptySlotCardHTML(roles[index] || position)}</div>`;
        const role = roles[index] || player.role;
        const roleState = slotRoleState(player, role);
        const effective = slotEffectiveRating(player, role, slots[index]);
        const showEffective = effective !== null && effective !== player.r;
        return `<button type="button" class="pitch-player squad-slot has-player-card" data-ggt-lineup-player="${index}" data-ggm-slot="starter" data-index="${index}" aria-label="تكتيكات ${esc(player.n)}">
          ${cardHTML(player, "squad-player-card", "", role)}
          ${matchRoleTag(role, roleState === "group" || roleState === "out", roleState === "alt")}
          ${showEffective ? `<span class="slot-eff-rating" dir="ltr" title="تقييم المركز ${effective} بدل ${player.r}">${effective}</span>` : ""}
        </button>`;
      }).join("");
      return `<div class="pitch-row" data-line="${position}" data-count="${count}">${players}</div>`;
    }).join("");
  }

  function renderTactics() {
    injectStyles();
    const level = COMPUTER_DIFFICULTIES.find(item => item.id === CG.level);
    const power = teamPower();
    const formation = formationById(CG.formation);
    const benchCount = CG.benchSlots.filter(Boolean).length;
    CG.tacticsView = "lineup";
    app.innerHTML = `
  <div class="squad-screen ggm-lineup-screen">
    <div class="pitch squad-pitch fut-pitch" style="--rows:${formation.lines.length};--cols:${Math.max(...formation.lines.map(line => line[1]))}">
      <div class="squad-topline">
        <button class="squad-back" id="ggm-t-bk" type="button" aria-label="رجوع" title="رجوع">‹</button>
        <div class="squad-overall" title="القوة بعد تأثير المدرب والتكتيكات"><b>${power.power}</b><span>OVR</span></div>
        <span aria-hidden="true"></span>
      </div>
      <div class="squad-substrip">
        <button class="btn g sm" id="ggt-tactics-btn" type="button">التكتيكات</button>
        <button class="btn g sm" id="ggt-formation-btn" type="button">الخطة · <span dir="ltr">${esc(CG.formation)}</span></button>
      </div>
      ${CG.benchVisible ? `<div class="squad-sheet ggm-bench-sheet"><div class="ggm-card-title">مقاعد البدلاء</div>${benchRowHTML()}</div>` : ""}
      ${coachFormationRowsHTML()}
      <div class="squad-pitch-actions">
        <button class="btn g sm" id="ggt-bench-toggle" type="button" aria-expanded="${CG.benchVisible}">${CG.benchVisible ? "إخفاء الاحتياطي" : `الاحتياطي · ${benchCount}`}</button>
        <button class="btn g sm" id="club-coach" type="button">${esc(coachName())}</button>
      </div>
    </div>
    <div class="setup-confirmation">
      <div class="setup-info"><b>ضد الخصم · ${esc(level ? level.name : "")}</b><span>تأثير التكتيك ${signed(power.breakdown.total)}</span></div>
      <button class="btn w" id="ggm-tactic-start" type="button">ابدأ المباراة</button>
    </div>
  </div>`;
    el("ggm-t-bk").onclick = screenCoachHome;
    el("ggt-tactics-btn").onclick = () => {
      _origPush(renderTacticsEditor);
      renderTacticsEditor();
    };
    el("ggt-formation-btn").onclick = openCoachFormationSheet;
    const openCoachPicker = () => {
      if (typeof screenClubCoaches === "function") screenClubCoaches();
      else toast("تغيير المدرب من شاشة تشكيلتي");
    };
    el("club-coach").onclick = openCoachPicker;
    el("ggt-bench-toggle").onclick = () => {
      CG.benchVisible = !CG.benchVisible;
      renderTactics();
    };
    app.querySelectorAll("[data-ggt-lineup-player]").forEach(button => {
      button.onclick = () => {
        const index = Number(button.dataset.ggtLineupPlayer);
        if (CG.benchPick >= 0) {
          if (!canPlace("bench", CG.benchPick, index)) return toast("هذا اللاعب لا يلعب في هذه المنطقة");
          applyPlacement("bench", CG.benchPick, index);
          renderTactics();
          return;
        }
        openTacticPlayerSheet(index);
      };
    });
    app.querySelectorAll(".ggm-bench-sheet [data-bench]").forEach(button => {
      button.onclick = () => {
        const index = Number(button.dataset.bench);
        if (!CG.benchSlots[index]) return;
        CG.benchPick = CG.benchPick === index ? -1 : index;
        renderTactics();
      };
    });
    attachCoachLineupDrag();
    el("ggm-tactic-start").onclick = () => startMatch(CG.level);
  }

  function tacticRowsHTML(group) {
    const meta = GROUP_META[group], tactics = CG.tactics;
    const row = (value, label, neutral) => {
      const on = tactics[group] === value;
      const iv = tactics.int[intKey(group, value)];
      const v = iv === undefined ? 50 : iv;
      return `<div class="ggm-opt${on ? " on" : ""}" data-opt-row="${group}:${value}">
        ${chipHTML(group, value, label, on)}
        ${neutral ? '<span class="ggm-std">قياسي</span>' : `<input type="range" min="0" max="100" step="5" value="${v}" class="ggm-range" data-int-group="${group}" data-int-value="${value}" aria-label="${esc(label)}"><b class="ggm-iv" data-iv="${group}:${value}">${v}</b>`}
      </div>`;
    };
    if (group === "line") {
      return `<div class="ggm-opt on"><span class="ggm-lbl">ارتفاع الخط</span><input type="range" min="0" max="100" step="5" value="${tactics.line}" id="ggm-line" class="ggm-range" aria-label="ارتفاع الخط"><b id="ggm-line-val">${tactics.line}</b></div>`;
    }
    if (meta.toggle) return `<div class="ggm-grp">${row("on", meta.title, false)}</div>`;
    return `<div class="ggm-grp"><div class="ggm-card-title">${meta.title}</div>${meta.opts.map(pair => row(pair[0], pair[1], pair[0] === NEUTRAL_FOR[group])).join("")}</div>`;
  }
  function tacticSectionHTML(sec) {
    if (!CG.tacticOpen) CG.tacticOpen = { s1: true, s2: false, s3: false };
    const open = !!CG.tacticOpen[sec.id];
    return `<div class="ggm-sec"><button type="button" class="ggm-sec-h${open ? " open" : ""}" data-sec="${sec.id}"><span>${sec.title}</span><em data-sec-count="${sec.id}"></em><i>›</i></button>
      <div class="ggm-sec-b" data-sec-body="${sec.id}"${open ? "" : " hidden"}>${sec.groups.map(tacticRowsHTML).join("")}</div></div>`;
  }
  function renderTacticsEditor() {
    injectStyles();
    CG.tacticsView = "editor";
    const tactics = CG.tactics;
    app.innerHTML = `
  <div class="ggm-wrap ggm-tactics-only">
    <div class="hdr"><div class="l"><span class="pos">التكتيكات</span></div><button class="btn g sm" id="ggm-t-bk" type="button">رجوع</button></div>
    <div class="ggm-summary ggm-sticky" id="ggm-tactic-summary"></div>
    ${TACTIC_SECTIONS.map(sec => tacticSectionHTML(sec)).join("")}
    <div class="ggm-tactics-foot">
      <button class="btn w" id="ggm-tactic-start" type="button">ابدأ المباراة</button>
    </div>
  </div>`;
    el("ggm-t-bk").onclick = renderTactics;
    app.querySelectorAll("[data-sec]").forEach(head => {
      head.onclick = () => {
        const id = head.dataset.sec;
        CG.tacticOpen[id] = !CG.tacticOpen[id];
        head.classList.toggle("open", !!CG.tacticOpen[id]);
        const body = app.querySelector('[data-sec-body="' + id + '"]');
        if (body) body.hidden = !CG.tacticOpen[id];
      };
    });
    app.querySelectorAll("[data-tactic-group]").forEach(chip => {
      chip.onclick = () => {
        const group = chip.dataset.tacticGroup, value = chip.dataset.tacticValue;
        if (!GROUP_META[group]) return;
        if (GROUP_META[group].toggle && CG.tactics[group] === value) CG.tactics[group] = "off";
        else CG.tactics[group] = value;
        paintTactics();
      };
    });
    app.querySelectorAll("[data-int-group]").forEach(range => {
      range.oninput = () => {
        const group = range.dataset.intGroup, value = range.dataset.intValue;
        CG.tactics[group] = value;
        CG.tactics.int[intKey(group, value)] = Number(range.value);
        paintTactics();
      };
    });
    const slider = el("ggm-line");
    slider.oninput = () => {
      CG.tactics.line = Number(slider.value);
      paintTactics();
    };
    el("ggm-tactic-start").onclick = () => startMatch(CG.level);
    paintTactics();
  }

  function refreshTacticsView() {
    if (CG.tacticsView === "lineup") renderTactics();
    else renderTacticsEditor();
  }

  /* تغيير الخطة من شاشة التكتيك نفسها: اللاعيبة بتترتب على الخطة الجديدة،
     البقع المسحوبة بتتمسح، والشاشة بتترسم من جديد. */
  function applyCoachFormation(formationId) {
    if (!formationId || formationId === CG.formation) return;
    const team = CG.players.slice();
    if (!formationFits(team, formationId)) return toast("التشكيلة الحالية مش بتغطي الخطة دي");
    const aligned = alignTeamToFormation(team, formationId);
    if (!aligned || aligned.length !== team.length || aligned.some(player => !player)) {
      return toast("التشكيلة الحالية مش بتغطي الخطة دي");
    }
    CG.formation = formationId;
    CG.slots = formationSlots(formationId);
    CG.players = aligned;
    CG.names = aligned.map(player => (player ? player.n : null));
    CG.tactics.spots = {};
    refreshTacticsView();
  }

  /* ---------- الملعب: كل لاعب في مكانه ودوره على الكارت ---------- */
  const PITCH_Y = { G: 91, D: 68, M: 45, F: 19 };
  /* مكان الكارت على الملعب بيتحدد من دوره الفعلي (أو الدور اللي اختاره) مش من ترتيب الأساسيين */
  const ROLE_CODE_LINE = { gk: "G", sweeper: "G", cb: "D", fb: "D", afb: "D", cdm: "M", cm: "M", cam: "M", st: "F", w: "F", cf: "F" };
  const ROLE_CODE_DEPTH = { gk: 93, sweeper: 90, cb: 71, fb: 68, afb: 63, cdm: 57, cm: 46, cam: 29, st: 13, w: 20, cf: 17 };
  const NATURAL_LINE = { GK: "G", CB: "D", LB: "D", RB: "D", CDM: "M", CM: "M", CAM: "M", LM: "M", RM: "M", LW: "F", RW: "F", ST: "F", CF: "F" };
  const SIDE_OF_ROLE = { LB: -1, LM: -1, LW: -1, RB: 1, RM: 1, RW: 1 };
  const allowedLines = player => {
    const roles = [player.role, ...(player.alt || [])];
    const lines = roles.map(role => NATURAL_LINE[role]).filter(Boolean);
    return Array.from(new Set(lines));
  };
  const shortName = name => {
    const parts = String(name || "").trim().split(/\s+/);
    return parts.length > 1 ? parts[parts.length - 1] : (parts[0] || "");
  };

  /* ---------- مكان حر على الملعب ----------
     كل لاعب ليه بقعة (x,y) على الملعب. الحركة مسموحة في شريط منطقته بس:
     الحراس تحت، الدفاع 58-80، الوسط 32-56، الهجوم 8-30. لو اللاعب ليه مركز بديل
     في خط تاني، شريطته بتتوسّع له. */
  const LINE_BAND = { G: [80, 96], D: [56, 80], M: [30, 56], F: [8, 30] };

  function bandFor(player) {
    const lines = allowedLines(player);
    const bands = lines.map(line => LINE_BAND[line]).filter(Boolean);
    if (!bands.length) return LINE_BAND.M;
    return { min: Math.min(...bands.map(band => band[0])), max: Math.max(...bands.map(band => band[1])) };
  }

  /* خريطة المناطق زي الصورة المرجعية: كل مربع مركز واحد، والمربع اللي اللاعب واقف فيه
     هو مركزه. لو المربع ده مش مركزه الأساسي بس من مراكزه البديلة، بيبقى مركزه الأساسي. */
  const ZONE_CELLS = [
    { code: "LW", x: 20, y: 12 }, { code: "ST", x: 50, y: 12 }, { code: "RW", x: 80, y: 12 },
    { code: "LM", x: 15, y: 31 }, { code: "CAM", x: 50, y: 30 }, { code: "RM", x: 85, y: 31 },
    { code: "CM", x: 50, y: 45 },
    { code: "CDM", x: 50, y: 57 },
    { code: "LB", x: 15, y: 70 }, { code: "CB", x: 50, y: 70 }, { code: "RB", x: 85, y: 70 },
    { code: "GK", x: 50, y: 88 }
  ];

  function zoneCodeAt(x, y) {
    let best = ZONE_CELLS[0], bestGap = Infinity;
    ZONE_CELLS.forEach(cell => {
      const gap = Math.pow((x - cell.x) * 0.85, 2) + Math.pow(y - cell.y, 2);
      if (gap < bestGap) { bestGap = gap; best = cell; }
    });
    return best.code;
  }

  function playerCodes(player) {
    return [player.role, ...(player.alt || [])].filter(Boolean);
  }

  function positionTag(player, x, y) {
    return zoneCodeAt(x, y);
  }

  function cardForSlot(item) {
    /* لازم نبعت اللاعب الأصلي زي ما هو: نسخة بمركز متغير بتخلي رسمة الكارت
       ما تتحدثش (الكود بيفتكر إن المركز مش متغير)، فبنبعت المركز لوحده. */
    return item.player;
  }

  function slotRoleFor(index, player, x, y, moved) {
    if (!moved) {
      const roles = formationRoleSlots(CG.formation);
      return roles[index] || player.role;
    }
    const zone = zoneCodeAt(x, y);
    return playerCodes(player).indexOf(zone) >= 0 ? zone : player.role;
  }

  function tagFor(index, player, x, y, moved) {
    if (!moved) {
      const roles = formationRoleSlots(CG.formation);
      const role = roles[index];
      if (role) return (typeof POS_SHORT !== "undefined" && POS_SHORT[role]) || role;
    }
    return positionTag(player, x, y);
  }

  function formationLabel() {
    const spots = (CG.tactics && CG.tactics.spots) || {};
    if (!Object.keys(spots).length) return CG.formation || "4-3-3";
    const count = { D: 0, M: 0, F: 0 };
    layoutPlayers().forEach(item => {
      if (item.y >= 80) return;
      if (item.y >= 56) count.D++;
      else if (item.y >= 30) count.M++;
      else count.F++;
    });
    return `${count.D}-${count.M}-${count.F}`;
  }

  /* نفس شكل التشكيلة بالظبط: صفوف الخطة زي شاشة التشكيلة (هجوم، وسط، دفاع، حارس) */
  function formationRows() {
    const formation = formationById(CG.formation);
    const lines = formation.lines || [["F", 3], ["M", 3], ["D", 4], ["G", 1]];
    const slots = formationSlots(CG.formation);
    const offsets = {
      G: 0,
      D: 1,
      M: 1 + slots.filter(position => position === "D").length,
      F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length
    };
    const used = { G: 0, D: 0, M: 0, F: 0 };
    const byIndex = {};
    lines.forEach(([position, count], row) => {
      for (let i = 0; i < count; i++) {
        const index = offsets[position] + used[position]++;
        byIndex[index] = { row: row, position: i, count: count, rows: lines.length };
      }
    });
    return byIndex;
  }

  /* مكان الكارت الافتراضي: من مركز الدور نفسه (نفس خريطة المناطق فوق)،
     مش من ترتيب صفوف الخطة. كده أي خطة — حتى اللي فيها أكتر من صف في نفس الخط
     زي ٣-١-٤-٢ — بتطلع بشكل سليم، ومفيش كروت فوق بعض ولا لاعب واقف بين الخطوط. */
  function defaultSpot(index) {
    const roles = formationRoleSlots(CG.formation);
    const code = roles[index] || "CM";
    const cell = ZONE_CELLS.find(item => item.code === code) || { x: 50, y: 45 };
    const same = roles.filter(role => role === code).length;
    const place = roles.slice(0, index).filter(role => role === code).length;
    const step = same <= 1 ? 0 : Math.min(24, 76 / same);
    const x = cell.x + (place - (same - 1) / 2) * step;
    return { x: Math.max(10, Math.min(90, x)), y: cell.y };
  }

  function spotOf(player, index) {
    /* البقعة ملك المركز (index) مش ملك اللاعب: لما اللاعيبة تتبدل، اللي جاي بياخد
       مكان اللي مشي. قبل كده كانت بالاسم، فاللاعب اللي اتسحب كان بيفضل واقف في
       مكانه القديم بعد أي تبديل أو تغيير خطة، وبعض الكروت ما كانتش بتتحرك. */
    const spots = (CG.tactics && CG.tactics.spots) || {};
    const saved = spots[index];
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return saved;
    return defaultSpot(index);
  }

  function displayRoleOf(player) {
    const tactics = CG.tactics;
    const stored = tactics.roles[player.n];
    const natural = naturalRoleId(player, NATURAL_LINE[player.role] || "M");
    if (!stored) return natural;
    const group = ROLE_CODE_LINE[stored] || "M";
    const options = TACTIC_ROLES[group] || TACTIC_ROLES.M;
    return options.some(pair => pair[0] === stored) ? stored : natural;
  }

  function layoutPlayers() {
    const placed = [];
    CG.players.forEach((player, index) => {
      if (!player) return;
      const spot = spotOf(player, index);
      const base = defaultSpot(index);
      const moved = Math.abs(spot.x - base.x) > 1.5 || Math.abs(spot.y - base.y) > 1.5;
      placed.push({ index: index, player: player, code: displayRoleOf(player), x: spot.x, y: spot.y, moved: moved });
    });
    return placed;
  }

  function pitchCardsHTML() {
    const tactics = CG.tactics;
    return layoutPlayers().map(item => {
      const player = item.player;
      const group = ROLE_CODE_LINE[item.code] || "M";
      const roleOptions = TACTIC_ROLES[group] || TACTIC_ROLES.M;
      const focusId = tactics.focus[player.n] || "bal";
      const slotRole = slotRoleFor(item.index, player, item.x, item.y, item.moved);
      const roleState = (typeof slotRoleState === "function" && slotRole) ? slotRoleState(player, slotRole) : "";
      const roleTag = (typeof matchRoleTag === "function" && slotRole)
        ? matchRoleTag(slotRole, roleState === "group" || roleState === "out", roleState === "alt")
        : "";
      return `<div class="ggt-slot${CG.openCard === item.index ? " open" : ""}" data-tactic-player="${item.index}" data-slot-role="${slotRole || ""}" style="left:${item.x}%;top:${item.y}%">
        ${roleTag}
        <div class="ggt-flip">
          <div class="ggt-face">${cardHTML(cardForSlot(item), "pick", "", slotRole)}</div>
          <div class="ggt-back">
            <b>${esc(shortName(player.n))}</b>
            <div class="lbl">الدور</div>
            ${roleOptions.map(pair => `<button type="button" class="ggt-opt${item.code === pair[0] ? " on" : ""}" data-role="${pair[0]}" data-index="${item.index}">${esc(pair[1])}</button>`).join("")}
            <div class="lbl">التركيز</div>
            <div style="display:flex;gap:2px">${FOCUS_OPTIONS.map(pair => `<button type="button" class="ggt-opt${focusId === pair[0] ? " on" : ""}" data-focus="${pair[0]}" data-index="${item.index}" style="flex:1">${esc(pair[1])}</button>`).join("")}</div>
          </div>
        </div>
      </div>`;
    }).join("");
  }

  /* مقاعد البدلاء بنفس شكل شاشة تشكيلتي بالظبط: نفس الكروت ونفس الخانات */
  function benchRowHTML() {
    const positions = (typeof BENCH_SLOT_POSITIONS !== "undefined" && BENCH_SLOT_POSITIONS.length)
      ? BENCH_SLOT_POSITIONS
      : CG.benchSlots.map(() => null);
    const total = Math.max(positions.length, CG.benchSlots.length);
    let html = "";
    for (let index = 0; index < total; index++) {
      const position = positions[index] || null;
      const player = CG.benchSlots[index];
      html += `<button class="bench-slot ${player ? "owned-slot" : ""} ${CG.benchPick === index ? "selected" : ""}" data-bench="${index}" data-ggm-slot="bench" data-index="${index}" data-position="${position || "ANY"}" type="button" aria-label="${esc(player ? player.n : "خانة فاضية")}">
        ${player ? `<small>${esc(position ? "بديل " + (POS_NAME[position] || "") : "احتياطي مرن")}</small>${cardHTML(player, "bench-player-card")}` : emptySlotCardHTML(position || "M")}
      </button>`;
    }
    return `<div class="bench-grid ggt-bench-grid">${html}</div>`;
  }

  function coachName() {
    const coach = CG.coach && typeof CG.coach === "object" ? CG.coach.n : CG.coach;
    return coach ? String(coach) : "＋ إضافة مدرب";
  }

  /* اختيار خطة مملوكة فقط: نفس قواعد شاشة تشكيلتي */
  function openCoachFormationSheet() {
    closeSheet();
    const owned = new Set(CG.ownedFormations);
    owned.add(CG.formation);
    const list = FORMATIONS.filter(item => owned.has(item.id));
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-lineup-head"><span>خططك المملوكة</span><small>${list.length} تشكيلات</small></div>
      <div class="formation-grid">
        ${list.map(item => `<button type="button" class="formation-option${item.id === CG.formation ? " active" : ""}" data-ggt-pick="${esc(item.id)}">
          ${typeof formationThumbHTML === "function" ? formationThumbHTML(formationById(item.id)) : ""}<b dir="ltr">${esc(item.id)}</b>
        </button>`).join("")}
      </div>
      <button class="btn w" id="ggt-pick-close" type="button">رجوع</button>
    </div>`;
    document.body.appendChild(sheet);
    sheet.querySelectorAll("[data-ggt-pick]").forEach(button => {
      button.onclick = () => { closeSheet(); applyCoachFormation(button.dataset.ggtPick); };
    });
    el("ggt-pick-close").onclick = () => { closeSheet(); paintTactics(); };
  }

  /* ---------- السحب والتبديل قبل المباراة ---------- */
  const lineOfSlot = index => {
    const slot = CG.slots[index];
    return (typeof slot === "string" ? slot : (slot && slot.group)) || "M";
  };

  function canPlace(kind, from, to) {
    const player = kind === "bench" ? CG.benchSlots[from] : CG.players[from];
    if (!player) return false;
    const spot = spotOf(CG.players[to] || { n: "__slot" + to }, to) || defaultSpot(to);
    if (!spot) return true;
    return playerCodes(player).indexOf(zoneCodeAt(spot.x, spot.y)) >= 0;
  }

  function applyPlacement(kind, from, to) {
    if (kind === "bench") {
      const benchPlayer = CG.benchSlots[from];
      const starter = CG.players[to];
      CG.benchSlots[from] = starter;
      CG.benchNames[from] = starter ? starter.n : null;
      CG.players[to] = benchPlayer;
      CG.names[to] = benchPlayer ? benchPlayer.n : null;
      CG.benchPick = -1;
    } else {
      const a = CG.players[from], b = CG.players[to];
      CG.players[from] = b; CG.players[to] = a;
      CG.names[from] = b ? b.n : null; CG.names[to] = a ? a.n : null;
    }
    CG.openCard = -1;
    refreshTacticsView();
  }

  function coachLineupSlot(element) {
    if (!element || !element.dataset) return null;
    const area = element.dataset.ggmSlot;
    const index = Number(element.dataset.index);
    if (!["starter", "bench"].includes(area) || !Number.isInteger(index)) return null;
    return { area, index };
  }

  function coachLineupPlayer(slot) {
    if (!slot) return null;
    return (slot.area === "starter" ? CG.players : CG.benchSlots)[slot.index] || null;
  }

  function coachPlayerFitsSlot(player, slot) {
    if (!player || !slot) return false;
    if (slot.area === "bench") {
      const position = BENCH_SLOT_POSITIONS[slot.index];
      return !position || playsGroup(player, position);
    }
    const role = formationRoleSlots(CG.formation)[slot.index];
    return role ? playsRole(player, role) : playsGroup(player, lineOfSlot(slot.index));
  }

  function coachLineupCanDrop(source, target) {
    if (!source || !target || (source.area === target.area && source.index === target.index)) return false;
    const player = coachLineupPlayer(source);
    const targetPlayer = coachLineupPlayer(target);
    if (!player || !coachPlayerFitsSlot(player, target)) return false;
    if (source.area === "starter" && target.area === "bench" && !targetPlayer) return false;
    return !targetPlayer || coachPlayerFitsSlot(targetPlayer, source);
  }

  function coachLineupDrop(source, target) {
    const sourcePlayers = source.area === "starter" ? CG.players : CG.benchSlots;
    const targetPlayers = target.area === "starter" ? CG.players : CG.benchSlots;
    const player = sourcePlayers[source.index];
    const targetPlayer = targetPlayers[target.index] || null;
    sourcePlayers[source.index] = targetPlayer;
    targetPlayers[target.index] = player;
    CG.names = CG.players.map(item => item ? item.n : null);
    CG.benchNames = CG.benchSlots.map(item => item ? item.n : null);
    CG.benchPick = -1;
    renderTactics();
  }

  function attachCoachLineupDrag() {
    const root = app.querySelector(".ggm-lineup-screen");
    if (!root || !window.ggDragSwap) return;
    window.ggDragSwap.attach({
      root,
      slotSelector: ".ggm-lineup-screen [data-ggm-slot]",
      isSource: element => !!coachLineupPlayer(coachLineupSlot(element)),
      parse: coachLineupSlot,
      canDrop: coachLineupCanDrop,
      onDrop: coachLineupDrop,
      onInvalid: () => toast("اللاعب مش مناسب للمكان ده")
    });
  }

  function beginDrag(event, kind, index, node) {
    if (event.target.closest("[data-role],[data-focus]")) return;
    const pitch = el("ggt-pitch");
    const rect = pitch ? pitch.getBoundingClientRect() : null;
    const startX = event.clientX, startY = event.clientY;
    let moved = false;
    const pct = (clientX, clientY) => {
      const x = Math.max(6, Math.min(94, ((clientX - rect.left) / rect.width) * 100));
      const y = Math.max(4, Math.min(96, ((clientY - rect.top) / rect.height) * 100));
      return { x: x, y: y };
    };
    const move = e => {
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (!moved && Math.sqrt(dx * dx + dy * dy) < 6) return;
      moved = true;
      node.classList.add("dragging");
      if (kind === "pitch" && rect) {
        const point = pct(e.clientX, e.clientY);
        node.style.left = point.x + "%";
        node.style.top = point.y + "%";
        node.style.zIndex = "30";
      } else {
        const under = document.elementFromPoint(e.clientX, e.clientY);
        const slot = under && under.closest ? under.closest(".ggt-slot") : null;
        document.querySelectorAll(".ggt-slot").forEach(other => other.classList.remove("drop-ok", "drop-no"));
        if (slot) slot.classList.add(canPlace("bench", index, Number(slot.dataset.tacticPlayer)) ? "drop-ok" : "drop-no");
      }
      if (e.cancelable) e.preventDefault();
    };
    const end = e => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
      node.classList.remove("dragging");
      node.style.zIndex = "";
      document.querySelectorAll(".ggt-slot").forEach(other => other.classList.remove("drop-ok", "drop-no"));
      if (!moved) return;
      CG.suppressClick = true;
      if (kind === "bench") {
        const under = document.elementFromPoint(e.clientX, e.clientY);
        const slot = under && under.closest ? under.closest(".ggt-slot") : null;
        if (!slot) return paintTactics();
        const to = Number(slot.dataset.tacticPlayer);
        if (!canPlace("bench", index, to)) return toast("هذا اللاعب لا يلعب في هذه المنطقة");
        return applyPlacement("bench", index, to);
      }
      const player = CG.players[index];
      if (!player || !rect) return;
      const point = pct(e.clientX, e.clientY);
      const zone = zoneCodeAt(point.x, point.y);
      if (playerCodes(player).indexOf(zone) < 0) {
        toast("هذا اللاعب لا يلعب في هذه المنطقة");
        return paintTactics();
      }
      const y = point.y;
      const base = defaultSpot(index);
      if (Math.abs(point.x - base.x) < 4 && Math.abs(y - base.y) < 4) {
        delete CG.tactics.spots[index];
      } else {
        CG.tactics.spots[index] = { x: point.x, y: y };
      }
      toast("تغيّر المركز");
      refreshTacticsView();
    };
    document.addEventListener("pointermove", move, { passive: false });
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  }

  function paintTactics() {
    const tactics = CG.tactics;
    const formationBox = el("ggt-formation");
    if (formationBox) formationBox.textContent = formationLabel();
    const formationBtn = el("ggt-formation-btn");
    if (formationBtn) formationBtn.innerHTML = `الخطة · <span dir="ltr">${esc(CG.formation)}</span>`;
    const coachBtn = el("ggt-coach-btn");
    if (coachBtn) coachBtn.textContent = coachName();
    app.querySelectorAll("[data-tactic-group]").forEach(chip => {
      const group = chip.dataset.tacticGroup;
      chip.classList.toggle("on", tactics[group] === chip.dataset.tacticValue);
    });
    const lineVal = el("ggm-line-val");
    if (lineVal) lineVal.textContent = tactics.line;
    app.querySelectorAll("[data-opt-row]").forEach(row => {
      const parts = row.dataset.optRow.split(":");
      row.classList.toggle("on", tactics[parts[0]] === parts[1]);
    });
    app.querySelectorAll("[data-iv]").forEach(node => {
      const v = tactics.int[node.dataset.iv];
      node.textContent = v === undefined ? 50 : v;
    });
    TACTIC_SECTIONS.forEach(sec => {
      const node = app.querySelector('[data-sec-count="' + sec.id + '"]');
      if (!node) return;
      const n = sec.groups.filter(g => g === "line" ? tactics.line !== 50 : g !== "build" && tactics[g] !== NEUTRAL_FOR[g]).length;
      node.textContent = n ? n : "";
    });
    const cards = el("ggt-cards");
    if (cards) {
      cards.innerHTML = pitchCardsHTML();
      cards.querySelectorAll("[data-tactic-player]").forEach(slot => {
        slot.onclick = event => {
          if (event.target.closest("[data-role],[data-focus]")) return;
          if (CG.suppressClick) { CG.suppressClick = false; return; }
          const index = Number(slot.dataset.tacticPlayer);
          if (CG.benchPick >= 0) {
            if (!canPlace("bench", CG.benchPick, index)) { toast("هذا اللاعب لا يلعب في هذه المنطقة"); return; }
            applyPlacement("bench", CG.benchPick, index);
            return;
          }
          CG.openCard = CG.openCard === index ? -1 : index;
          cards.querySelectorAll(".ggt-slot").forEach(other => {
            other.classList.toggle("open", Number(other.dataset.tacticPlayer) === CG.openCard);
          });
        };
      });
      cards.querySelectorAll("[data-role]").forEach(button => {
        button.onclick = event => {
          event.stopPropagation();
          const index = Number(button.dataset.index);
          const player = CG.players[index];
          if (!player) return;
          CG.tactics.roles[player.n] = button.dataset.role;
          CG.openCard = index;
          paintTactics();
        };
      });
      const benchRow = el("ggt-bench-row");
      if (benchRow) {
        benchRow.innerHTML = benchRowHTML();
        benchRow.querySelectorAll("[data-bench]").forEach(node => {
          const index = Number(node.dataset.bench);
          if (CG.benchPick === index) node.style.outline = "2px solid var(--ac)";
          node.onclick = () => {
            CG.benchPick = CG.benchPick === index ? -1 : index;
            paintTactics();
          };
          node.onpointerdown = event => beginDrag(event, "bench", index, node);
        });
      }
      cards.querySelectorAll("[data-tactic-player]").forEach(node => {
        node.onpointerdown = event => beginDrag(event, "pitch", Number(node.dataset.tacticPlayer), node);
      });
      cards.querySelectorAll("[data-focus]").forEach(button => {
        button.onclick = event => {
          event.stopPropagation();
          const index = Number(button.dataset.index);
          const player = CG.players[index];
          if (!player) return;
          CG.tactics.focus[player.n] = button.dataset.focus;
          CG.openCard = index;
          paintTactics();
        };
      });
    }
    const summary = el("ggm-tactic-summary");
    if (summary) {
      const split = teamSplit();
      const breakdown = split.breakdown;
      const col = (label, value, delta) => {
        const pct = clampNum((value - 40) / 60 * 100, 4, 100);
        return `<div class="ggm-sum-col"><span>${label}</span><b dir="ltr">${Math.round(value)}</b><div class="ggm-sum-bar"><i style="width:${pct.toFixed(0)}%"></i></div><small dir="ltr">${signed(delta)}</small></div>`;
      };
      summary.innerHTML = col("الهجوم", split.att, split.parts.att + split.fxAtt) + col("الوسط", split.mid, split.midDelta) + col("الدفاع", split.def, split.parts.def + split.fxDef);
    }
  }

  function openTacticPlayerSheet(index) {
    const player = CG.players[index];
    if (!player) return;
    const group = slotGroup(index);
    const roleOptions = TACTIC_ROLES[group] || TACTIC_ROLES.M;
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-sheet-title">${esc(player.n)} · ${player.r}</div>
      <div class="ggm-sheet-note">دور اللاعب:</div>
      <div class="ggm-chips">${roleOptions.map(pair => chipHTML("role", pair[0], pair[1], CG.tactics.roles[player.n] === pair[0])).join("")}</div>
      <div class="ggm-sheet-note">التركيز:</div>
      <div class="ggm-chips">${FOCUS_OPTIONS.map(pair => chipHTML("focus", pair[0], pair[1], (CG.tactics.focus[player.n] || "bal") === pair[0])).join("")}</div>
      <button class="btn g" id="ggm-tactic-close" type="button">تم</button>
    </div>`;
    document.body.appendChild(sheet);
    sheet.querySelectorAll('[data-tactic-group="role"]').forEach(chip => {
      chip.onclick = () => {
        CG.tactics.roles[player.n] = chip.dataset.tacticValue;
        sheet.querySelectorAll('[data-tactic-group="role"]').forEach(other => other.classList.toggle("on", other === chip));
        paintTactics();
      };
    });
    sheet.querySelectorAll('[data-tactic-group="focus"]').forEach(chip => {
      chip.onclick = () => {
        CG.tactics.focus[player.n] = chip.dataset.tacticValue;
        sheet.querySelectorAll('[data-tactic-group="focus"]').forEach(other => other.classList.toggle("on", other === chip));
        paintTactics();
      };
    });
    sheet.querySelector("#ggm-tactic-close").onclick = () => { sheet.remove(); refreshTacticsView(); };
    sheet.onclick = event => { if (event.target === sheet) { sheet.remove(); refreshTacticsView(); } };
  }

  function tacticLineText() {
    if (!CG.tactics) return "";
    const tactics = CG.tactics;
    const split = CG.split || teamSplit();
    return `${labelOf(BUILD_OPTIONS, tactics.build)} · ${labelOf(PRESS_OPTIONS, tactics.press)} · خط ${tactics.line} · هجوم ${Math.round(split.att)} · دفاع ${Math.round(split.def)}`;
  }

  /* ---------- ربط مع زرار الرجوع في الموبايل (من غير تعديل 11-navigation-boot) ---------- */
  const previousInProgress = window.gameInProgress;
  window.gameInProgress = function () {
    return CG.live || (typeof previousInProgress === "function" ? previousInProgress() : false);
  };
  const previousQuit = window.quitActiveGame;
  window.quitActiveGame = function () {
    if (CG.live) { teardown(); return; }
    if (typeof previousQuit === "function") previousQuit();
  };

  window.ggCoach = { open: screenCoachHome, start: startMatch, state: CG };
})();
