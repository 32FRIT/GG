/* شاشة المباراة: سجل الأحداث الحي (ggm-feed) + بادج التقييم في مكانه — إصلاح ١٨ ديسمبر */
/* ================= وضع المدرب (COACH MODE) ================= */
/* وضع مستقل تمامًا عن مسار المباراة العادي.
   مش بيلمس 07-game-end.js ولا 08-simulation.js ولا 10-network.js.
   بياخد منهم دوال موجودة بس (قراءة): simulate(), aiClubTeam(), formationSlots(),
   lineupBaseRating(), coachAdjustedPower(), getClubMatchSetup(), toast/esc/beep.
   حالته كلها في CG (مش S)، وشاشته واستايلاته هنا. */
(function () {

  /* مدرب الخصم: الأصل في 06c-engines.js لكنه جوّا IIFE هناك مش متصدّر، فبنعرّفه هنا محليًا */
  function oppCoach() {
    return (CG.opp && CG.opp.coach) || (CG.preOpp && CG.preOpp.coach) || (CG.oppPre && CG.oppPre.coach) || null;
  }
            /* 30 ثانية لكل شوط */
          /* 45 دقيقة مباراة لكل شوط */
  const TICK_MS = 100;
  const NEWS_MS = 2000;   /* الحدث بيظهر ثانيتين، وعداد المباراة واقف طول المدة دي */
  const MAX_SUBS = 4;             /* أقصى عدد تبديلات في المباراة */
  const MAX_TAC = Infinity;       /* مفيش حد لتغييرات التكتيك في المباراة (كان 3) */
  const PAUSE_BUDGET_MS = 20000;  /* أونلاين: 20 ثانية إيقاف للاعب في المباراة كلها */
            /* أونلاين: التبديل/التكتيك بيتنفذ عند الجهازين بعد ٥ دقايق مباراة من لحظة الطلب */
  const SUB_WINDOW_MS = 10000;    /* 10 ثواني لاختيار التبديل والساعة واقفة */

  const CG = {
    live: false, phase: "idle", preMatchReady: false, level: null, opp: null,
    names: [], players: [], benchSlots: [], benchNames: [], slots: [], formation: null, ownedFormations: [], coach: null, seed: 0,
    half: 1, elapsed: 0, minute: 1, running: false, paused: false, halftime: false,
    scoreMe: 0, scoreOpp: 0, feed: [], future: [], mine: true,
    subsLeft: MAX_SUBS, tacLeft: MAX_TAC, subOpen: false, subIn: -1, subOut: -1, subTimer: null,
    timer: null, lastTs: 0, myName: "فريقي", oppName: "الخصم", myIdentity: null, oppIdentity: null,
    tactics: null, tacticsBreakdown: null, split: null, oppSplit: null,
    used: [], sentOff: [], off: {}, offAt: {}, openCard: -1,
    penOpen: false, penTimer: null, penLeft: 0, penMine: true, penFoul: "", penReason: "",
    benchPick: -1, benchVisible: false, tacticsView: "lineup", suppressClick: false, swapPick: -1,
    finalRatings: null, finalOppRatings: null, finalMvp: null, finalMvpSide: null, pickFormation: null,
    online: false, guest: false, pendingOpp: null, onlineReady: false, onlineStarted: false, onlineLeft: 0, onlineTimer: null, lobbyTimer: null
  };
  /* ---------- المحرك المشترك ----------
     كل حسابات اللعب في js/06c-engines.js. هنا بنستلم نسخة منه ونشتغل بيها،
     فملف الشاشات ده مافيهوش أي منطق لعب. */
  const SIG = { v: "" };                 /* آخر بصمة اتبعتت للخصم في الأونلاين */
  const ENG = (window.ggEngine && window.ggEngine.create)
    ? window.ggEngine.create({ CG: CG, sig: SIG, consts: { MAX_SUBS: MAX_SUBS, MAX_TAC: MAX_TAC } })
    : { __shared: {} };
  const {
    cm, oppPlayers, hashRoll, lineAverages, tacticSplit, tacticMid, sideProfile, oppTacticsFor, trapQuality, tacticFxRaw, tacticFx, mixFx, aggressionIncidents, shapeCounts, shapeAxes, shapeVec, shapeRaw, shapeBias, shapeFx, spScore, spRanked, spPick, spFx, spAdd, spBadgesHTML, matchFx, tireRate, tireEnter, tiredPct, playerFade, splitOf, teamSplit, oppSplit, expectedGoals, roleMul, focusMul, goalPool, goalAt, goalEvents, myPayload, recompute, newsOnly, minuteNow, cardReason, penaltyReason, penaltyFromFoul, penTakers, keeperName, ownGoalPool, keeperRating, penaltyGoalChance, textOf, newsTitle, newsSub, newsPair, liveTable, possession, momentum, fieldRows, zoneText, popupInfo, teamStats, statsBodyHTML, fitTight, lineupRowsHTML, ratingsObject, lineupPitchHTML, ovrBadge, lineupTabsHTML, wireLineupTabs, oppTeam, cardsOf, cardBadgeHTML, luBenchHTML, tireBarHTML, luPitchHTML, oppBenchCellsHTML, liveOppBenchHTML, benchOptions, slotGroup, canDropAt, oppRecalc, aiBenchFor, aiCoachTick, slotGroupOf, fitsSlotIn, canSwapPitch, halfEndMinute, queueChange, requestChange, onlineOnChange, finalStatsRowsHTML, finalTable, evPairs, emptyStats, addStat, statsUpTo, sidePlayers, throughBall, passTarget, buildActions, statLine, ratingOf, formationFits, pickedFormationFor, teamOverall, playersForFormation, onlineSend, onlineStopTimers, onlineBenchPayload, cleanOppBench, onlineSendPreview, onlineValidPreview, onlineTeamPayload, onlineValidTeam, naturalRoleId, sanitizeInt, normalizeTactics, ensureTactics, groupAvg, tacticsBreakdown, teamPower, chipHTML, coachFormationRowsHTML, tacticRowsHTML, tacticSectionHTML, bandFor, zoneCodeAt, playerCodes, positionTag, cardForSlot, slotRoleFor, tagFor, formationLabel, formationRows, defaultSpot, spotOf, displayRoleOf, layoutPlayers, pitchCardsHTML, benchRowHTML, coachName, canPlace, coachLineupSlot, coachLineupPlayer, coachPlayerSuitsSlot, coachLineupCanDrop, coachLineupTone, tacticLineText
  } = ENG;
  const {
    HALF_MS, CHANGE_LEAD, intKey, NEUTRAL_FOR, SP_KEYS, initialOf, matchCrestHTML, PITCH_ICON, usedName, isOff, inMatchOpts, TAC_LIVE, evMine, TACTIC_ROLES, PRESS_OPTIONS, FOCUS_OPTIONS, GROUP_META, clampNum, labelOf, shortName
  } = ENG.__shared;


  const el = id => document.getElementById(id);

  /* ---------- استايلات الوضع (جوّه الملف عشان مفيش تعديل في app.css) ---------- */
  function injectStyles() {
    if (el("ggm-style")) return;
    const style = document.createElement("style");
    style.id = "ggm-style";
    style.textContent = `
.ggm-wrap{display:flex;flex-direction:column;gap:10px}
.ggm-oop{font-size:11px;font-weight:700;color:#ffb4a8;line-height:1.25;text-align:center;white-space:nowrap;min-width:48px}
.ggm-bar{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ggm-badge{border:1px solid var(--line);background:var(--card);border-radius:999px;padding:6px 12px;font-size:12px;font-weight:900;color:var(--mu)}
.ggm-score{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 10px}
.ggm-side{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0}
.ggm-side small{font-size:11.5px;font-weight:800;color:var(--mu);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ggm-num{font-size:32px;font-weight:900;line-height:1.1}
.ggm-clock{font-size:13px;font-weight:900;color:var(--ac);min-width:44px;text-align:center}
.ggm-feed{display:flex;flex-direction:column;gap:6px;max-height:56vh;overflow:auto;scrollbar-width:none;-ms-overflow-style:none}
.ggm-feed::-webkit-scrollbar{width:0;height:0}
/* علامة التبديل تحت كارت اللاعب الأساسي في شيت نهاية المباراة */
.ggm-sub-tag{display:inline-flex;align-items:center;gap:3px;max-width:100%;margin-top:2px;padding:1px 4px;border:1px solid rgba(46,224,138,.5);border-radius:5px;background:rgba(6,18,12,.92);line-height:1.15;white-space:nowrap;overflow:hidden}
.ggm-sub-tag i{font-style:normal;font-size:7.5px;font-weight:900;color:#2ee08a}
.ggm-sub-tag u{text-decoration:none;font-size:6.5px;font-weight:700;color:#d6ece0;max-width:58px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ggm-ev .ac{width:9px;height:9px;border-radius:50%;display:inline-block;background:#2ee08a}
.ggm-ev .ac.keypass{background:#f6c453}
.ggm-ev .ac.save{background:#5aa9ff}
.ggm-ev .ac.error{background:#ff5d5d}
.ggm-ev .ac.combo{background:#9d7bff}
.ggm-pill{padding:0 6px;font-size:11px;min-height:38px;white-space:nowrap}
.ggm-lineup{--card-w:var(--luw,58px);padding:26px 4px 16px;gap:8px;margin:0;overflow:visible}
.match-lineup-view .match-pitch.single.fut-pitch{--card-w:var(--luw,58px);padding:26px 4px 16px;gap:8px;margin:0;height:auto;overflow:visible}
.match-lineup-view .match-pitch.single.fut-pitch .pitch-row{overflow:visible;padding:4px 0;justify-content:space-evenly;gap:2px}
.match-lineup-view .match-pitch.single.fut-pitch .pitch-player{overflow:visible;position:relative;flex:0 0 auto;max-width:none;padding:0}
.ggm-lineup .pitch-row{overflow:visible;padding:4px 0}
.ggm-lineup .pitch-player{overflow:visible}
.ggm-lineup .pitch-row{justify-content:space-evenly;gap:2px}
.ggm-lineup .pitch-player{position:relative}
.ggm-lu-actions{display:flex;gap:8px}
.ggm-lu-actions .btn{flex:1;min-width:0}
.lu-card{border:0;background:none;padding:0;border-radius:14px}
.ggm-sheet [data-ggm-slot]{touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.ggm-lu-bench{flex:0 0 auto;--luwb:58px;min-height:calc(var(--luwb) * 1.345 + 24px);touch-action:pan-x;display:flex;gap:8px;overflow-x:auto;padding:6px 4px 4px;scrollbar-width:none;--card-w:var(--luwb)}
.ggm-lu-bench::-webkit-scrollbar{display:none}
.ggm-bn{flex:0 0 var(--luwb,58px);width:var(--luwb,58px);display:flex;flex-direction:column;align-items:center;gap:3px;border:0;background:none;padding:0;border-radius:10px;position:relative}
.ggm-lu-bench .ggm-bn .fc{width:var(--luwb,58px);height:calc(var(--luwb,58px) * 1.345);min-height:0;flex:0 0 auto;margin:0;position:relative;overflow:visible}
.ggm-lu-bench .ggm-bn{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible}
.ggm-bn small{font-size:8.5px;font-weight:900;color:var(--mu);white-space:nowrap}
.ggm-bn.used{opacity:.35;filter:grayscale(1)}
.ggm-pre-sheet .match-rating-badge{display:none}
.ggm-bn.lu-sel{outline:2px solid var(--ac);outline-offset:3px}
.ggm-bench-note b{color:var(--ac)}
.lu-card.lu-sel{outline:2px solid var(--ac);outline-offset:3px}
.formation-option[disabled]{opacity:.35}
/* كارت الإنذار/الطرد جنب تقييم اللاعب في الملعب */
.ggm-cards{position:absolute;top:-6px;left:50%;transform:translateX(16px);z-index:4;display:flex;gap:2px;align-items:center}
.ggm-cards i{display:block;width:7px;height:10px;border-radius:1.5px;box-shadow:0 1px 3px rgba(0,0,0,.5)}
.ggm-cards i.yc{background:#f5c451}
.ggm-cards i.rc{background:#ff5d5d}
.match-cards-badge{display:inline-flex;gap:2px;align-items:center;margin-inline-start:5px;vertical-align:middle;z-index:6}
.match-cards-badge i{display:block;width:7px;height:10px;border-radius:1.5px;box-shadow:0 1px 3px rgba(0,0,0,.55)}
.match-cards-badge i.yc{background:#f5c451}
.match-cards-badge i.rc{background:#ff5d5d}
.match-player-art .match-cards-badge{position:absolute;top:2px;inset-inline-start:4px;margin:0}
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
.ggm-sp-b{position:absolute;left:3px;bottom:22%;z-index:5;display:flex;flex-direction:column;gap:2px;pointer-events:none}
.ggm-sp-b i{font:900 8px/1 Cairo,sans-serif;font-style:normal;color:#fff;background:rgba(6,22,36,.92);border:1px solid #35d8ff;border-radius:4px;padding:1px 3px}
.ggm-sp-b i.captain{background:#f2c14e;color:#241a00;border-color:#f2c14e;border-radius:50%;width:15px;height:15px;display:flex;align-items:center;justify-content:center;padding:0;font-size:9px}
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
.ggm-sheet-in.t1 .ggm-st-row{padding:3px 4px}.ggm-sheet-in.t1 .ggm-st-head{padding:6px 8px}.ggm-sheet-in.t1{gap:6px}
.ggm-sheet-in.t2 .ggm-st-row{padding:1px 4px}.ggm-sheet-in.t2 .ggm-st-row span{font-size:11px}.ggm-sheet-in.t2 .ggm-st-row b{font-size:12px}.ggm-sheet-in.t2 .ggm-st-head{padding:4px 8px}.ggm-sheet-in.t2 .ggm-crest{width:26px;height:26px;font-size:12px}.ggm-sheet-in.t2 .ggm-st-score b{font-size:20px}.ggm-sheet-in.t2{gap:4px;padding-top:8px}
.ggm-sheet-in.t3 .ggm-st-row{padding:0 4px}.ggm-sheet-in.t3 .ggm-st-row span,.ggm-sheet-in.t3 .ggm-st-row b{font-size:10.5px}.ggm-sheet-in.t3 .ggm-st-team small{display:none}.ggm-sheet-in.t3 .btn{min-height:38px;padding-top:6px;padding-bottom:6px}
.ggm-sheet-in.ggm-lu-sheet{max-height:calc(100dvh - 6px);max-height:calc(100vh - 6px);gap:6px;padding-top:10px}
/* على الشاشات الطويلة الشيت بيسيب فراغ فوق زي ما هو، والملعب بياخد المساحة الفاضية */
@media (min-height: 700px) { .ggm-sheet-in.ggm-lu-sheet{max-height:calc(100dvh - 22px);max-height:calc(100vh - 22px)} }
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
.ggm-crest.ggm-crest-img{background:none;border-radius:0}
.ggm-crest-img img,.ggm-crest-img svg{display:block;width:100%;height:100%;object-fit:contain}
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
.ggm-tire{position:absolute;left:10%;right:10%;bottom:-2px;height:4px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden;pointer-events:none;z-index:3}
.ggm-tire::after{content:"";position:absolute;left:0;top:0;bottom:0;width:calc(var(--t) * 1%);background:#2fe38a}
.ggm-tire.mid::after{background:#f5c451}
.ggm-tire.hi::after{background:#ff5a5a}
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
/* كارت الحدث الحالي بياخد مساحته بس، والمساحة اللي تحته بقت «سجل الأحداث» الحي
   (ggm-feed) — قبل كده كانت بتفضل فاضية لما مفيش حدث معروض. */
.ggm-livewrap .ggm-news{flex:1 1 auto;justify-content:center}
.ggm-livewrap .ggm-feed{flex:0 1 auto;min-height:0;max-height:44%;padding:0 2px;justify-content:flex-start;overflow:auto}
/* مفيش أحداث لسه: سطر هادي في نص المساحة بدل فراغ أسود */
.ggm-livewrap .ggm-feed:empty::after{content:"المباراة بتبدأ…";color:#9fb8ab;font:800 12.5px Cairo,sans-serif;text-align:center;padding:14px}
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
.ggm-coach-rating{font-size:11px;font-weight:900;position:static;top:auto;right:auto;display:inline-flex;align-items:center;padding:1px 7px}
.ggm-ovr{display:inline-flex;align-items:center;gap:3px;margin-inline-start:6px;padding:0 6px;border:1px solid rgba(245,196,81,.45);border-radius:999px;background:rgba(245,196,81,.1);color:#f5c451}
.ggm-ovr small{font-size:8.5px;font-weight:900;letter-spacing:.04em;opacity:.85}
.ggm-ovr b{font-size:12px;font-weight:900;color:inherit}
/* صف الأزرار في شاشة نهاية المباراة مثبّت أسفل الشاشة: المحتوى بينتهي فوقه (مش تحته) ومراعي الحافة الآمنة */
.ggm-result-actions{position:sticky;bottom:0;z-index:20;display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin:2px -2px 0;padding:10px 2px calc(env(safe-area-inset-bottom,0px) + 8px);background:linear-gradient(to top,var(--bg) 78%,rgba(7,19,13,0))}
.ggm-result-actions .btn{width:100%;font-size:11.5px;padding:0 4px;min-height:46px;line-height:1.25}
.ggm-live b{color:var(--ac);display:inline-flex;align-items:center;gap:5px}
.ggm-live b i{width:6px;height:6px;border-radius:50%;background:var(--ac);animation:pulse 1.1s infinite}
.ggm-dock{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:5px;padding:8px 0 calc(env(safe-area-inset-bottom,0px) + 4px);background:linear-gradient(to top,var(--bg) 72%,rgba(7,19,13,0));overflow:visible}
.ggm-round{width:38px;height:38px;flex:0 0 38px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--tx);font:900 13px Cairo,sans-serif;display:flex;align-items:center;justify-content:center;cursor:pointer}
.ggm-pill{flex:1;min-height:44px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:900 12.5px Cairo,sans-serif;display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}
.ggm-pill b{color:var(--ac)}
.ggm-round.off{opacity:.35}
.ggm-remote{position:fixed;top:10px;left:0;right:0;z-index:99997;display:flex;justify-content:center;pointer-events:none}
.ggm-remote span{background:rgba(8,20,14,.96);border:1px solid var(--line);border-radius:999px;padding:8px 16px;font:900 13px Cairo,sans-serif;color:var(--tx)}
.ggm-style{display:flex;flex-direction:column;gap:8px}
.ggm-tac-note{font:800 12px Cairo,sans-serif;color:var(--mu);text-align:center}
.ggm-tac-note b{color:var(--ac)}
.ggm-tac-list{display:flex;flex-direction:column;gap:8px;overflow:auto;max-height:62vh;padding-bottom:2px}
.ggm-tac-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ggm-tac-row>span{font:900 12.5px Cairo,sans-serif;flex:1 1 auto;min-width:0}
.ggm-tac-row>div{display:flex;gap:5px;flex:0 0 auto}
.ggm-tac-row .btn{min-height:36px;padding:0 10px;font-size:11.5px}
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
                   /* ميل الفريق (هجومي/دفاعي) بيفتح المباراة أو يقفلها */
  /* فرق المستوى بين الفريقين: كل LEVEL_SPREAD نقطة فرق = ×2.7 في الأهداف المتوقعة.
     9 نقاط بتخلي ٩٦ ضد ٩٢ يفوز في أغلب الماتشات بدل ما يتعادل، والفرق الكبير يحسم بوضوح. */
  
  
     /* الطرد بيضرب الهجوم والدفاع، وبيقل تأثيره مع الوقت */

  /* رقم شبه عشوائي ثابت من (seed, دقيقة, ملح): نفس المباراة بيتكرر بنفس النتيجة */
  /* ---------- الركلة جزاء ----------
     خطأ في المنطقة: احتماله بيتحسب من مكان الخطأ ومن مين عمله (المدافعين أكتر)،
     وبعدها الضارب بيتختار في ١٠ ثواني (أو الأفضل أوتوماتيك)، والنتيجة مش مضمونة. */
        /* احتمال إن الخطأ في المنطقة يبقى ركلة جزاء */
          /* نسبة التسجيل الأساسية */

  /* أونلاين: الضيف بيشغّل نفس المحاكاة بالاتجاه المعاكس، فكل مفتاح عشوائي بيتحدد بالجهة "القانونية" (المضيف = أنا) عشان النتيجة تطلع واحدة عند الطرفين */
  
  
  

  /* متوسط تقييم كل خط على الملعب (بتقييم اللاعب في مركزه، مش رقمه الخام) */
  

  /* تكتيك المدرب بيتقسم على الهجوم والدفاع بدل ما يبقى رقم واحد.
     جزء من القسمة جاي من شكل التكتيك نفسه (اللي اخترته)، وجزء من مدى موافقته للاعيبتك. */
  /* شدة كل اختيار (٠-١٠٠، الافتراضي ٥٠). التحويل: تحت ٥٠ أخف، فوق ٥٠ أقوى (لحد ١.٨٥×) بس تمنه بيزيد أسرع من مكسبه */
  
  
  
  

  /* أثر التكتيك على خط الوسط (للعرض وللسيطرة على الكرة والتمرير فقط) */
  

  /* ================= أثر التكتيك في المباراة نفسها =================
     كل اختيار هنا بيغيّر أرقام فعلية في المحاكاة، مش مجرد نقاط قوة:
     الهجوم والدفاع (اللي منهم بتتحسب الأهداف المتوقعة دقيقة بدقيقة)، عدد الهجمات،
     عدد التمريرات ودقتها، عدد التسديدات وجودتها، التدخلات، التسلل، والإرهاق في الشوط الثاني.
     ولكل اختيار ثمن: السريع بيتعب، العريض بيتكشف، المصيدة بتخسّرك لو الخط واطي.
     والخصم ليه تكتيكه (بيتحدد مع بداية المباراة)، فالنتيجة بتتأثر بتقابل التكتيكين. */
  
  
  
  
  

  

  /* تكتيك الخصم: بيتحدد من الـseed مرة واحدة مع بداية المباراة (مش بيتغيّر بعد كده) */
  

  /* جدول الموازنة: كل اختيار له تمن ثابت (a هجوم، d دفاع) ومعامل m بيكبّر أو بيصغّر أثره حسب الخصم.
     الأرقام اتظبطت بمحاكاة كل خطة ضد كل خطة عشان مفيش تكتيك يكسب الكل وكل تكتيك له ضد. */
  /*BAL-START*/
  
  
  
  /*BAL-END*/
  

     /* قوة أثر التكتيك على الهجوم والدفاع (كلها اتظبطت بمحاكاة آلاف المباريات) */
  

  /* t = تكتيك الفريق، o = تكتيك المنافس، P/Q = بروفايل الفريق والمنافس.
     الأرقام att/def بنقاط تقييم (نفس مقياس الهجوم والدفاع)، والباقي معاملات ضرب أو فروق نِسب. */
  

  


  
  
  
  
  /* الشدة: كل اختيار بنحسب مساهمته الفعلية (الفرق بين وجوده وغيابه) وبنكبّرها أو نصغّرها حسب الشدة.
     المكسب بيزيد بأس ٠.٩ والتمن بأس ١.٢٥، فالشدة العالية أقوى بس أغلى. */
  

  


  /* عنف المدافعين بيغيّر عدد الكروت: العنيف بيزوّد إنذارات (وطرد أحيانًا)، والناعم بيقلّلها.
     الكروت دي بتتحسب من نفس الـseed، والطرد بيأثر على الأهداف من الدقيقة اللي بعده. */
  

  /* ---------- شكل الخطة (مين بيكسب مين) ----------
     كل خطة ليها شكل: عدد قلوب الدفاع (cb) والأظهرة (wb) والوسط المركزي (cm) والأجنحة والمهاجمين.
     الأثر دايمًا في مواجهة خطة المنافس، مش لوحده:
     - الوسط: اللي عنده وسط مركزي أكتر بياخد الكرة التانية، هجومًا ودفاعًا.
     - الهجوم قدام الدفاع: مهاجمين وأجنحة أكتر من قلوب الدفاع والأظهرة اللي قدامهم = فرص أكتر. وخمسة خلفيين بيحتاجوا مهاجمين أقل.
     - الدفاع: قلوب وأظهرة أكتر من مهاجمين وأجنحة المنافس = دفاع أصلب.
     الأثر متوسطه صفر على كل الخطط (كل خطة بتكسب خطط وبتخسر خطط، مفيش خطة أحسن من التانية بالمطلق)،
     وأقصاه ±١.٥ نقطة على الهجوم والدفاع، يعني أصغر من أثر أي تكتيك واحد. */
  
  /* ثلاث محاور: العرض (W: أجنحة وأظهرة متقدمة)، الوسط (C: وسط مركزي)، العمق (D: خلفيين). متمركزين ومتوحدين على كل الخطط.
     دايرة: العرض بيكسب الوسط (العرضيات من الأطراف)، الوسط بيكسب العمق (بيسيطر على الكرة قدام دفاع واقف)،
     والعمق بيكسب العرض (بيغطي الأطراف ويضرب في المساحة). فمفيش خطة بتكسب الكل. */
  
  
  
  
  
  
  
  

  /* ---------- الكابتن والكرات الثابتة (ركلات الجزاء، الحرة، الركنيات) ----------
     كل واحد منهم بيتحدد تلقائيًا من التقييم والمركز، واللاعب يقدر يختار غيره. الفاضي = تلقائي.
     لو اللاعب المختار خرج من الملعب (تبديل) الاختيار بيتمسح والتلقائي بياخد مكانه.
     نفس الدالة للفريقين: الخصم (كمبيوتر أو أونلاين) بيتحسب بتشكيلته هو. */
  
  const SP_TITLE = { captain: "الكابتن", pen: "ركلات الجزاء", fk: "الركلات الحرة", corner: "الركنيات" };
  
  
  
  
  
  
  function openSetPieceSheet() {
    const live = !!CG.live;
    if (live) closeSheet();
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    const roles = formationRoleSlots(CG.formation);
    const paint = () => {
      sheet.innerHTML = `<div class="ggm-sheet-in"><div class="ggm-sheet-title">الكابتن والكرات الثابتة</div>
        ${SP_KEYS.map(key => {
          const cur = spPick(key, CG.tactics, CG.players, CG.slots, roles);
          const top = spRanked(key, CG.players, CG.slots, roles).slice(0, 6).map(item => item.player);
          if (cur && !cur.auto && !top.includes(cur.player)) top.push(cur.player);
          return `<div class="ggm-sheet-note">${SP_TITLE[key]} · <b>${cur ? esc(cur.player.n) : "-"}</b>${cur && cur.auto ? " (تلقائي)" : ""}</div>
          <div class="ggm-chips"><button type="button" class="ggm-chip${cur && cur.auto ? " on" : ""}" data-sp="${key}" data-spv="">تلقائي</button>${top.map(player => `<button type="button" class="ggm-chip${cur && !cur.auto && cur.player === player ? " on" : ""}" data-sp="${key}" data-spv="${esc(player.n)}">${esc(shortName(player.n))} · ${player.r}</button>`).join("")}</div>`;
        }).join("")}
        ${CG.online && live ? `<div class="ggm-sheet-note">التغيير بيتنفذ بعد ${CHANGE_LEAD} دقايق عند الجهازين.</div>` : ""}
        <button class="btn g" id="ggm-sp-close" type="button">تم</button></div>`;
      sheet.querySelectorAll("[data-sp]").forEach(button => {
        button.onclick = () => {
          const key = button.dataset.sp, value = button.dataset.spv;
          if (live) {
            if (CG.online) { requestChange({ k: "tac", g: key, v: value }); toast(`${SP_TITLE[key]}: ${value || "تلقائي"}`); paint(); return; }
            applyOwnTactic(key, value);
            recompute(CG.minute);
            paintCoaches();
          } else {
            CG.tactics = normalizeTactics(Object.assign({}, CG.tactics, { [key]: value }), CG.players, CG.slots);
          }
          paint();
        };
      });
      const done = () => { sheet.remove(); if (!live && CG.tacticsView === "lineup") renderTactics(); };
      sheet.querySelector("#ggm-sp-close").onclick = done;
      sheet.onclick = event => { if (event.target === sheet) done(); };
    };
    paint();
    document.body.appendChild(sheet);
  }

  


  /* ---------- الإرهاق لكل لاعب ----------
     كل لاعب عنده إرهاقه: بيبدأ بعد ٥٠ دقيقة من نزوله الملعب (اللاعب الأساسي من الدقيقة ٠،
     والبديل من دقيقة دخوله) ويوصل أقصاه بعد ٤٠ دقيقة تانية. معدّل التعب بيختلف بالمركز
     (الجناح والظهير والوسط أسرع، المدافع أبطأ، الحارس أبطأ بكتير) وبفرق ثابت صغير بين لاعب ولاعب.
     الفرق الثابت مأخوذ من hashRoll بمفتاح فريق + اسم، فالجهازين بيطلعوا بنفس الرقم.
     التبديل بيرجّع الإرهاق: البديل بيبدأ طازة. من غير تبديلات الناتج بيساوي بالظبط إرهاق الفريق القديم. */
  
  
  
  
  
  
  
  /* نسبة تعب لاعب دلوقتي (٠ إلى ١٠٠) للعرض */
  
  /* إرهاق الفريق = الإرهاق القديم × (إرهاق اللاعبين الحاليين ÷ إرهاقهم لو كانوا كلهم من الدقيقة ٠)، موزون بخط الهجوم أو الدفاع */
  

  /* حساب قوة الهجوم والدفاع لأي فريق (أنا أو الخصم الأونلاين) بنفس المعادلة بالظبط، عشان النتيجة تطلع واحدة عند الطرفين */
  

  

  

  /* أهداف متوقعة من رقمين لكل فريق بدل رقم واحد:
     - فرق المستوى (متوسط الهجوم والدفاع) بيزوّد أهدافك ويقلل أهدافه.
     - ميل الفريق (هجومي ولا دفاعي) بيفتح المباراة أو يقفله للفريقين.
     يعني تكتيك هجومي: بتسجل أكتر وبتستقبل أكتر. دفاعي: الاتنين بيقلّوا. */
  

  /* الدور والتركيز بيغيّروا مين بيسجّل ومين بيصنع ومين بيمرّر الكرة البينية.
     مجموع الأهداف بييجي من موديل الأهداف المتوقعة زي ما هو، ده بيوزّع بس. */
  
  
  
  
  
  
  

  

  /* أحداث الأهداف كلها من هنا: دقيقة بدقيقة، والطرد بيأثر من الدقيقة اللي بعده */
  

  /* ---------- بناء بيانات الفريق اللي بتتحسب منها المباراة ---------- */
  

  /* إعادة حساب أحداث المباراة من نفس الـseed بعد أي تبديل.
     الأحداث اللي فاتت بتتثبت (النتيجة اللي اللاعب شافها مش بتتغير)،
     والجاي بس هو اللي بيتحسب من التشكيلة الجديدة. */
  

  /* الأخبار المعروضة أقل من الأفعال المحسوبة: كل فعل بيتحسب في الإحصائيات،
     بس الشاشة بتعرض حاجة منه بس، وساعات تفضل ست دقايق من غير خبر. */
  

  /* ---------- الساعة ---------- */
  

  function loop() {
    if (!CG.live) { clearInterval(CG.timer); CG.timer = null; return; }
    if (!el("ggm-clock")) { teardown(); return; }
    const now = performance.now();
    const dt = now - CG.lastTs;
    CG.lastTs = now;
    if (!CG.running || CG.paused || CG.halftime || CG.subOpen || CG.penOpen || (CG.remote && (CG.remote.pause || CG.remote.sub))) { paintClock(); return; }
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

  function rawAdvance(minute, force) {
    CG.minute = minute;
    while (CG.future.length && CG.future[0].m <= minute) {
      if (!force && CG.holdUntil && performance.now() < CG.holdUntil) break;
      showEvent(CG.future.shift());
    }
  }

  /* أونلاين: التغييرات (تبديل/تكتيك) بتتنفذ عند الجهازين في نفس الدقيقة بنفس الترتيب،
     وبعد ما كل أحداث الدقيقة دي تتعرض، عشان النتيجة تفضل واحدة */
  function advanceTo(minute, force) {
    aiCoachTick(Math.floor(minute));
    for (;;) {
      const next = CG.pending && CG.pending[0];
      if (!next || next.E > minute) break;
      rawAdvance(next.E, force);
      if (CG.future.length && CG.future[0].m <= next.E) return;
      CG.pending.shift();
      applyChange(next);
    }
    rawAdvance(minute, force);
  }

  /* أسباب ركلة الجزاء: بتتسحب من نفس الحدث بنفس الـseed على الجهازين،
     فالسبب بيبقى واحد عند الاتنين مهما كان مين اللي بيسدد. */
  
  
  
  

  

  /* هل الخطأ ده جوه المنطقة؟ المدافع اللي بيوقف هجمة من النص أكتر احتمال،
     وكمان لو هجوم الخصم أعلى من دفاعك. */
  

  

  

  /* مين ممكن يسجل في مرماه: مدافعين ووسط، مش الحارس ومش المهاجمين */
  

  

  

  function startPenalty(mine, fouler, reason) {
    if (CG.penOpen) return;
    CG.penMine = !!mine;
    CG.penFoul = fouler || "";
    if (reason) CG.penReason = reason;
    /* لو اللاعب محدد له ركلات الجزاء (علامة P) وهو لسه في الملعب، بيسدد على طول من غير شيت اختيار.
       لو خرج (تبديل أو طرد) الاختيار بيرجع للتلقائي. اللاعب اللي خرج من الملعب مبيتسددش أبدًا. */
    const penPick = mine ? spPick("pen", CG.tactics, CG.players, CG.slots, formationRoleSlots(CG.formation)) : null;
    const penFixed = penPick && !penPick.auto && !isOff(penPick.player.n, true) ? penPick.player : null;
    const penAuto = () => { const list = penTakers(!!mine); const free = list.filter(item => !isOff(item.player.n, !!mine)); return (free[0] || list[0]).player; };
    if (!mine || CG.online || penFixed) {
      /* الوقت بيقف شوية عند الفريقين قبل الضربة، وبعدها اللي هيشوط بيتحدد تلقائيًا */
      const taker = penFixed || penAuto();
      CG.holdUntil = Math.max(CG.holdUntil || 0, performance.now() + PEN_HOLD_MS);
      setTimeout(() => resolvePenalty(taker, !!mine), PEN_HOLD_MS);
      return;
    }
    CG.penOpen = true;
    CG.penLeft = 10;
    const penAll = penTakers(true);
    const takers = penAll.filter(item => !isOff(item.player.n, true));
    if (!takers.length) takers.push(penAll[0]);
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.id = "ggm-pen-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-timer"><i id="ggm-penbar" style="width:100%"></i></div>
      <div class="ggm-sheet-title">ركلة جزاء · الوقت المتبقي: <span id="ggm-penleft">10</span> ثوانٍ</div>
      <div class="ggm-sheet-note">${esc(CG.penFoul || "")} · ${esc(CG.penReason || "")} داخل منطقة الجزاء. اختر اللاعب الذي سيسدد الركلة، وإن لم تختر فسيُختار الأنسب تلقائيًا.</div>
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

  /* ---------- الماتشات اللي السيرفر بيحسمها (ديفيجن/موسم/كؤوس) ----------
     نفس اللوج ونفس لقطة البداية للمودات التلاتة، عشان الإعادة على السيرفر تبدأ من نفس الحالة
     وتنفذ نفس اللي اللاعب عمله بالظبط. */
  function serverMatchMode() {
    if (CG.divisionMatch) return "division";
    if (CG.seasonMatch) return "season";
    if (CG.tournamentMatch) return "tournament";
    return "";
  }
  function serverLog(entry) {
    if (!entry || CG.online) return;
    const mode = serverMatchMode();
    const api = mode === "division" ? window.ggDivisionServer
      : mode === "season" ? window.ggSeasonServer
      : mode === "tournament" ? window.ggTournamentServer : null;
    if (api && typeof api.logChange === "function") api.logChange(entry);
  }
  /* لقطة بداية الماتش: التشكيلة بالـIDs + الدكة + الخطة + المدرب + التكتيك اللي بدأ بيه.
     لو أي جزء ناقص بترجع null، والسيرفر يفضل على الإعادة القديمة. */
  function matchSetup() {
    const start = CG.startPlayers;
    if (!Array.isArray(start) || start.length !== 11) return null;
    if (start.some(function (p) { return !p || !(p.id || p.n); })) return null;
    if (!CG.coach || !CG.formation) return null;
    return {
      version: 1,
      lineup: start.map(function (p) { return p.id || p.n; }),
      bench: (Array.isArray(CG.startBench) ? CG.startBench : []).slice(0, 9)
        .map(function (p) { return p ? (p.id || p.n) : null; }),
      formation: CG.formation,
      coach: CG.coach.n,
      tactics: CG.startTactics || null
    };
  }
  window.ggMatchSetup = matchSetup;

  function resolvePenalty(taker, mine) {
    if (!taker) return;
    /* الديفيجن بيتعاد على السيرفر: نسجل الدقيقة والمسدد والنتيجة والترتيب،
       والسيرفر يتحقق منهم بنفسه من غير تغيير الشيت أو احتساب الضربة مرتين. */
    const penLog = (outcome, keeper) => {
      if (!mine) return;
      const minute = CG.online ? CG.penMinute : CG.minute;
      const order = CG.feed.filter(event => event.m === minute).length;
      const entry = { m: minute, k: "pen", who: taker.n, outcome: outcome, order: order };
      if (keeper) entry.keeper = keeper;
      serverLog(entry);
    };
    const chance = penaltyGoalChance(taker, mine);
    const roll = hashRoll(CG.seed, CG.online ? CG.penMinute : CG.minute, "penkick" + taker.n + (cm(mine) ? "m" : "o"));
    if (roll < chance) {
      penLog("goal");
      showEvent({ m: CG.online ? CG.penMinute : CG.minute, type: "goal", me: mine, who: taker.n, pen: true, reason: CG.penReason });
      toast(`ركلة جزاء · ${taker.n} سجّلها`);
    } else {
      /* التصدي مش إهدار: الحارس هو اللي بياخد الحدث، واحتماله متأثر بتقييمه عبر penaltyGoalChance */
      const keeper = keeperName(!mine);
      if (keeper) {
        penLog("saved", keeper);
        showEvent({ m: CG.online ? CG.penMinute : CG.minute, type: "act", kind: "save", pen: true, me: !mine, who: keeper, by: taker.n, reason: CG.penReason });
        toast(`ركلة جزاء · ${keeper} صدّها`);
      } else {
        penLog("missed");
        showEvent({ m: CG.online ? CG.penMinute : CG.minute, type: "penmiss", me: mine, who: taker.n, reason: CG.penReason });
        toast(`ركلة جزاء · ${taker.n} أهدرها`);
      }
    }
  }

  function showEvent(event) {
    /* لاعب خرج من المباراة (طرد أو تبديل) ممنوع يظهر في أي حدث بعد خروجه */
    if (event.type !== "sub" && event.type !== "red" && evPairs(event).some(pair => isOff(pair[0], pair[1], event.m))) return;
    if (event.type === "red" && isOff(event.who, evMine(event))) return;   /* مفيش طرد تاني لنفس اللاعب */
    const mine = !!event.me;
    if (event.type === "goal") { if (mine) CG.scoreMe++; else CG.scoreOpp++; }
    const penaltyForMe = mine === false;             /* خطأ من الخصم = ركلة جزاء ليا */
    const foulPenalty = penaltyFromFoul(event, mine);
    /* سبب الجزاء بيتحسب هنا مرة واحدة، وبيتخزن عشان شيت التسديد والسجل يستخدموه */
    if (foulPenalty) CG.penReason = penaltyReason(event.m, event.who, event.type);
    const shown = Object.assign({}, event, { mine: mine, m: event.m });
    CG.feed.push(shown);
    if (event.type === "red" && event.who) markOff(event.who, mine, event.m, "red");
    if (foulPenalty) CG.feed.push({ m: event.m, type: "pen", mine: !mine, me: !mine, who: event.who, reason: CG.penReason });
    /* إنذارين = طرد: الإنذار التاني بيتحول لطرد واللاعب بيخرج */
    if (event.type === "yellow") {
      const yellows = CG.feed.filter(item => item.type === "yellow" && item.who === event.who && evMine(item) === mine).length;
      const alreadyOff = CG.feed.some(item => item.type === "red" && item.who === event.who && evMine(item) === mine);
      if (yellows >= 2 && !alreadyOff) {
        CG.feed.push({ m: event.m, type: "red", mine: mine, me: mine, who: event.who, second: true });
        markOff(event.who, mine, event.m, "red");
      }
    }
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
    if (foulPenalty) {
      CG.penMinute = event.m;
      /* الوقت بيقف عند الفريقين لحد ما يتحدد اللي هيشوط */
      CG.holdUntil = Math.max(CG.holdUntil || 0, performance.now() + PEN_HOLD_MS);
      setTimeout(() => startPenalty(penaltyForMe, event.who, CG.penReason), 900);
    }
  }

  const iconOf = (type, kind) => type === "goal" ? "⚽"
    : type === "pen" ? "🎯"
    : type === "penmiss" ? "🎯"
    : type === "yellow" ? '<i class="yc"></i>'
    : type === "red" ? '<i class="rc"></i>'
    : type === "act" ? `<i class="ac ${kind}"></i>`
    : "⇄";
  

  let newsTimer = null;
  let fsTimer = null;
  

  function clearNews() {
    clearTimeout(newsTimer);
    newsTimer = null;
    const box = el("ggm-news");
    if (box) box.innerHTML = "";
  }

  

  /* كل حدث فيه لاعبين بيتعرض بكارتيه: الهدف والأسيست، التدخل واللي فقد الكرة،
     التمريرة والتسديدة، التسديدة والتصدي، والتمريرة بين الخطوط. */
  

  function showNews(event) {
    const box = el("ggm-news");
    if (!box) return;
    renderFeed();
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
  

  /* ---------- شاشة المباراة ---------- */
  function renderMatch() {
    injectStyles();
    const pct = possession();
    app.innerHTML = `
  <div class="ggm-wrap ggm-livewrap">
    <div class="ggm-top">
      <div class="ggm-comp">${esc(CG.compLabel)} · <span id="ggm-half">الشوط الأول</span></div>
      <div class="ggm-board">
        <div class="ggm-side">${matchCrestHTML(CG.myIdentity, CG.myName, false)}<small>${esc(CG.myName)}</small></div>
        <b class="ggm-num" id="ggm-sm">0</b>
        <span class="ggm-minpill" id="ggm-clock">1'</span>
        <b class="ggm-num" id="ggm-so">0</b>
        <div class="ggm-side">${matchCrestHTML(CG.oppIdentity, CG.oppName, true)}<small>${esc(CG.oppName)}</small></div>
      </div>
      <div class="ggm-poss">
        <b id="ggm-poss-me-t">${pct}%</b>
        <i><b id="ggm-poss-me"></b><b class="opp" id="ggm-poss-opp"></b></i>
        <b id="ggm-poss-opp-t">${100 - pct}%</b>
      </div>
      <div class="ggm-mom"><span>إيقاع المباراة</span><i><b id="ggm-mom"></b></i></div>
    </div>
    <div class="ggm-live"><b><i></i> مباشر</b><span>وضع المدرب</span></div>
    <div class="ggm-news" id="ggm-news"></div>
    <div class="ggm-feed" id="ggm-feed"></div>
    <div class="ggm-coaches">
      ${coachCardHTML(CG.coach, "me", "مدربك", teamPower().power)}
      ${coachCardHTML(CG.opp && CG.opp.coach, "opp", "مدرب الخصم", CG.opp ? CG.opp.avg : 0)}
    </div>
    <div class="ggm-dock">
      <button class="ggm-round" id="ggm-exit" type="button" aria-label="خروج">✕</button>
      <button class="ggm-pill" id="ggm-rating" type="button">التشكيلة</button>
      <button class="ggm-pill" id="ggm-stats" type="button">إحصائيات</button>
      <button class="ggm-pill" id="ggm-tactic-pill" type="button">${esc(labelOf(PRESS_OPTIONS, CG.tactics.press))}</button>
      <button class="ggm-round" id="ggm-pause" type="button" aria-label="إيقاف">❚❚</button>
    </div>
  </div>`;
    el("ggm-exit").onclick = askExit;
    el("ggm-pause").onclick = CG.online ? onlinePause : openPause;
    if (CG.online && CG.pauseLeft <= 0) el("ggm-pause").classList.add("off");
    el("ggm-rating").onclick = openLineup;
    el("ggm-stats").onclick = openStats;
    el("ggm-tactic-pill").onclick = openStyleSheet;
    renderFeed();
    paintScore();
    paintClock();
    paintBars();
    paintCoaches();
  }

  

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

  


  /* لاعيبة الملعب مع التقييم الحي (بيتحدث مع كل حدث وكل تبديل) */
  function renderPitchList() {
    const box = el("ggm-pitch");
    if (!box) return;
    const table = liveTable(CG.names, true);
    const order = new Map(table.map((row, index) => [row.name, row]));
    box.innerHTML = CG.players.map(player => {
      const row = order.get(player.n) || { rating: 6, goals: 0, assists: 0 };
      const extra = `${row.goals ? ` · ${row.goals} هدف` : ""}${row.assists ? ` · ${row.assists} تمريرة حاسمة` : ""}`;
      return `<div class="ggm-p"><span>${esc(player.n)}${window.matchCardsBadgeHTML(player.n, true)}</span><small>${esc(player.role || "")} · ${row.rating.toFixed(1)}${extra}</small></div>`;
    }).join("");
  }

  function askExit() {
    if (!confirm("هل تريد ترك المباراة والعودة إلى الرئيسية؟")) return;
    if (CG.online) { onlineLeave(true); return; }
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
      <b dir="rtl">${CG.scoreMe} - ${CG.scoreOpp}</b>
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
  

  /* ترتيب الصفوف زي شاشة نهاية المباراة المرجعية */
  

  

  /* يضغط الشيت تدريجيًا لحد ما يدخل في الشاشة من غير سكرول */
  

  function openStats() {
    if (!CG.live) return;
    const wasPaused = CG.paused;
    closeSheet();
    const mine = teamStats(true);
    const opp = teamStats(false);
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      ${statsBodyHTML(CG.minute + "'")}
      <button class="btn w" id="ggm-st-close" type="button">العودة إلى المباراة</button>
    </div>`;
    document.body.appendChild(sheet);
    fitTight(sheet);
    const resume = () => { closeSheet(); CG.paused = wasPaused; CG.lastTs = performance.now(); };
    sheet.querySelector("#ggm-st-close").onclick = resume;
    sheet.onclick = event => { if (event.target === sheet) resume(); };
  }

  /* ---------- التشكيلة مع تقييم كل كارت ---------- */
  

  

  

  

  /* ملعبين صغيرين تحت على الشمال: واحد لتشكيلتك وواحد لتشكيلة الخصم */
  

  

  

  

  /* ---------- ملعب التشكيلة أثناء المباراة (اضغط لاعبين وبدّل مراكزهم) ---------- */
  /* كروت اللاعب بتتقرأ من سجل المباراة نفسه: إنذار، وإنذارين = طرد */
  
  
  /* كروت اللاعب متاحة لأي شاشة بتعرض تقييمه (شيت التبديل، شاشة نهاية المباراة) */
  window.matchCardsOf = function (name, mine) {
    try { return cardsOf(name, mine); } catch (err) { return { yellows: 0, red: false }; }
  };
  window.matchCardsBadgeHTML = function (name, mine) {
    try {
      const cards = window.matchCardsOf(name, mine);
      if (!cards || (!cards.yellows && !cards.red)) return "";
      const yellows = Math.min(2, cards.yellows || 0);
      return `<span class="match-cards-badge" aria-hidden="true">${Array.from({ length: yellows }, () => `<i class="yc"></i>`).join("")}${cards.red ? `<i class="rc"></i>` : ""}</span>`;
    } catch (err) { return ""; }
  };

  

  /* شريط تعب رفيع تحت كارت اللاعب في شاشة التشكيلة وقت المباراة (بيظهر من ١٠٪) */
  

  

  

  

  /* معاينة تشكيلة الخصم قبل المباراة (أوفلاين: فريق الكمبيوتر اللي هتلعب ضده، أونلاين: اللي الخصم بيجهزه دلوقتي). من غير تكتيكات */
  function openOppPreview() {
    closeSheet();
    const get = () => {
      if (CG.online) return CG.oppPre ? { formation: CG.oppPre.formation, team: CG.oppPre.players, bench: CG.oppPre.bench, ai: false } : null;
      const o = CG.preOpp;
      if (!o) return null;
      aiBenchFor(o);
      return { formation: o.formation, team: (o.names || []).map(name => findPlayer(name)), bench: o.shownBench || [], ai: false };
    };
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in ggm-lu-sheet ggm-pre-sheet"><div id="ggm-pre-body"></div>
      <button class="btn w" id="ggm-pre-close" type="button">رجوع</button></div>`;
    document.body.appendChild(sheet);
    const paint = () => {
      const data = get();
      const body = sheet.querySelector("#ggm-pre-body");
      if (!body) return;
      if (!data) { body.innerHTML = `<div class="ggm-sheet-note" style="padding:24px 8px;text-align:center">الخصم لسه بيجهّز تشكيلته</div>`; return; }
      const full = data.team.length === 11 && data.team.every(Boolean);
      body.innerHTML = `<div class="match-formation-label">تشكيلة الخصم · <b dir="ltr">${esc(data.formation)}</b>${full ? ovrBadge(teamOverall(data.team, data.formation, oppCoach())) : ""}</div>
        ${full ? lineupPitchHTML(data.team, data.formation, {}, null, false) : `<div class="ggm-sheet-note" style="padding:18px 8px;text-align:center">الخصم لسه بيكمّل الـ11 لاعب</div>`}
        ${data.ai ? `<div class="ggm-sheet-note ggm-bench-note">الكمبيوتر مبيستخدمش دكة بدلاء</div>` : `<div class="ggm-sheet-note ggm-bench-note">دكة الخصم</div>
        <div class="ggm-lu-bench">${oppBenchCellsHTML(data.bench, [])}</div>`}`;
      const box = sheet.querySelector(".ggm-lu-sheet");
      let w = 58;
      box.style.setProperty("--luw", w + "px");
      while (box.scrollHeight > box.clientHeight + 1 && w > 28) { w -= 2; box.style.setProperty("--luw", w + "px"); }
    };
    paint();
    const timer = setInterval(() => { if (!sheet.isConnected) { clearInterval(timer); return; } paint(); }, 1000);
    const close = () => { clearInterval(timer); closeSheet(); };
    sheet.querySelector("#ggm-pre-close").onclick = close;
    sheet.onclick = event => { if (event.target === sheet) close(); };
  }

  /* شكل التشكيلة في شيت المدرب = نفس شكل التشكيلة الأساسية:
     خانة الملعب تاخد data-role بتاعها، فقواعد الملعب في app.css تحرّكها بنفس النسب (CB أنزل من LB/RB، الجناح أنزل من المهاجم، CAM قدام) */
  const luSheetHTML = () => {
    const roles = (typeof formationRoleSlots === "function" && formationRoleSlots(CG.formation)) || [];
    return luPitchHTML().replace(/data-lu-index="(\d+)"/g, (m, i) => (roles[+i] ? `data-lu-index="${i}" data-role="${roles[+i]}"` : m));
  };

  function openLineup() {
    if (!CG.live) return;
    const wasPaused = CG.paused;
    closeSheet();
    CG.swapPick = -1;
    const table = liveTable(CG.names, true);
    const avg = table.length ? table.reduce((sum, row) => sum + row.rating, 0) / table.length : 6;
    const shape = (typeof formationById === "function" ? formationById(CG.formation) : null) || { lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] };
    const rows = Math.max(1, shape.lines.length);
    const cols = Math.max.apply(null, shape.lines.map(line => line[1]));
    const oppFormation = (CG.opp && CG.opp.formation) || "4-3-3";
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in ggm-lu-sheet">
      <div class="ggm-lineup-head"><span>التشكيلة والتقييمات · ${CG.minute}'</span><small>متوسط التقييم <b dir="ltr">${avg.toFixed(1)}</b></small></div>
      <div class="match-lineup" data-view="mine">
        <div class="match-lineup-view" data-lineup="mine">
          <div class="match-formation-label">تشكيلتك · <b dir="ltr">${esc(CG.formation)}</b>${ovrBadge(teamOverall(CG.players, CG.formation))}</div>
          <div class="pitch squad-pitch fut-pitch ggm-lineup" id="ggm-lu-pitch" style="--rows:${rows};--cols:${cols}">${luSheetHTML()}</div>
        </div>
        <div class="match-lineup-view" data-lineup="opp" hidden>
          <div class="match-formation-label">تشكيلة الخصم · <b dir="ltr">${esc(oppFormation)}</b>${ovrBadge(teamOverall(oppTeam(), oppFormation, oppCoach()))}</div>
          ${lineupPitchHTML(oppTeam(), oppFormation, ratingsObject(liveTable((CG.opp && CG.opp.names) || [], false)), null, false)}
        </div>
        <div class="match-pitch-tools" dir="ltr">
          <button type="button" class="match-view-btn active" data-match-view="mine" aria-pressed="true" aria-label="تشكيلتي" title="تشكيلتي">${PITCH_ICON}</button>
          <button type="button" class="match-view-btn" data-match-view="opp" aria-pressed="false" aria-label="تشكيلة الخصم" title="تشكيلة الخصم">${PITCH_ICON}</button>
        </div>
      </div>
      <div class="ggm-sheet-note ggm-bench-note">الدكة · التبديلات <b dir="ltr" id="ggm-lu-subs">${CG.subsLeft}/${MAX_SUBS}</b></div>
      <div class="ggm-lu-bench" id="ggm-lu-bench">${luBenchHTML(-1)}</div>
            <button class="btn w" id="ggm-lu-close" type="button">العودة إلى المباراة</button>
    </div>`;
    document.body.appendChild(sheet);
    wireLineupTabs(sheet);
    const resume = () => { closeSheet(); CG.swapPick = -1; CG.paused = wasPaused; CG.lastTs = performance.now(); };
    let bpick = -1;
    const paintLu = () => {
      const box = sheet.querySelector("#ggm-lu-pitch");
      if (box) box.innerHTML = luSheetHTML();
      const lineupEl = sheet.querySelector(".match-lineup");
      const oppView = !!lineupEl && lineupEl.dataset.view === "opp";
      const oppPanel = sheet.querySelector('[data-lineup="opp"]');
      if (oppPanel) {
        const of = (CG.opp && CG.opp.formation) || "4-3-3";
        oppPanel.innerHTML = `<div class="match-formation-label">تشكيلة الخصم · <b dir="ltr">${esc(of)}</b>${ovrBadge(teamOverall(oppTeam(), of, oppCoach()))}</div>
          ${lineupPitchHTML(oppTeam(), of, ratingsObject(liveTable((CG.opp && CG.opp.names) || [], false)), null, false)}`;
      }
      const bench = sheet.querySelector("#ggm-lu-bench");
      if (bench) bench.innerHTML = oppView ? liveOppBenchHTML() : luBenchHTML(bpick);
      const noteEl = sheet.querySelector(".ggm-bench-note");
      if (noteEl) noteEl.innerHTML = oppView ? "دكة الخصم" : `الدكة · التبديلات <b dir="ltr" id="ggm-lu-subs">${CG.subsLeft}/${MAX_SUBS}</b>`;
      const subs = sheet.querySelector("#ggm-lu-subs");
      if (subs) subs.textContent = `${CG.subsLeft}/${MAX_SUBS}`;
      wireCards();
      if (typeof fitSheet === "function") fitSheet();
    };
    const trySub = (bi, pi) => {
      const incoming = CG.benchSlots[bi], outgoing = CG.players[pi];
      bpick = -1; CG.swapPick = -1;
      if (!incoming || !outgoing) return;
      if (CG.halftime) return toast("التبديل مش متاح دلوقتي");
      if (CG.subsLeft <= 0) return toast("استنفدت التبديلات الأربعة");
      if (usedName(incoming.n) || isOff(incoming.n, true) || CG.pendIn.indexOf(incoming.n) >= 0) return toast("هذا اللاعب خرج نهائيًا ولا يمكن إعادته");
      if (isOff(outgoing.n, true)) return toast("لا يمكن تبديل اللاعب المطرود");
      if (usedName(outgoing.n)) return toast("هذا اللاعب خرج نهائيًا");
      if (!canDropAt(incoming, pi)) return toast("هذا اللاعب لا يجيد اللعب في هذا المركز");
      applySub(bi, pi);
    };
    function wireCards() {
      sheet.querySelectorAll("[data-lu-index]").forEach(node => {
        node.onclick = () => {
          if (CG.suppressClick) { CG.suppressClick = false; return; }
          const index = Number(node.dataset.luIndex);
          if (bpick >= 0) { trySub(bpick, index); paintLu(); return; }
          if (CG.swapPick < 0) { CG.swapPick = index; paintLu(); return; }
          if (CG.swapPick === index) { CG.swapPick = -1; paintLu(); return; }
          const first = CG.swapPick;
          CG.swapPick = -1;
          requestSwap(first, index);
          paintLu();
        };
      });
      sheet.querySelectorAll("[data-lu-bench]").forEach(node => {
        node.onclick = () => {
          const bi = Number(node.dataset.luBench);
          const player = CG.benchSlots[bi];
          if (!player) return;
          if (usedName(player.n) || isOff(player.n, true) || CG.pendIn.indexOf(player.n) >= 0) return toast("هذا اللاعب خرج نهائيًا ولا يمكن إعادته");
          if (CG.swapPick >= 0) { trySub(bi, CG.swapPick); paintLu(); return; }
          bpick = bpick === bi ? -1 : bi;
          paintLu();
        };
      });
    }
    wireCards();
    /* سحب اللاعب: نفس محرك التشكيلة الأساسية (ضغطة مطوّلة ثم سحب). ملعب↔ملعب = تبديل مراكز، دكة↔ملعب = تبديل لاعب */
    const slotInfo = element => {
      const area = element && element.dataset ? element.dataset.ggmSlot : null;
      const index = Number(element && element.dataset ? element.dataset.index : NaN);
      return (area === "starter" || area === "bench") && Number.isInteger(index) ? { area, index } : null;
    };
    const benchBlocked = player => !player || usedName(player.n) || isOff(player.n, true) || CG.pendIn.indexOf(player.n) >= 0;
    const dragOk = (src, dst) => {
      if (!src || !dst || (src.area === dst.area && src.index === dst.index)) return false;
      if (src.area === "starter" && dst.area === "starter") {
        const a = CG.players[src.index], b = CG.players[dst.index];
        if (!a || !b || usedName(a.n) || usedName(b.n) || isOff(a.n, true) || isOff(b.n, true)) return false;
        return canSwapPitch(src.index, dst.index);
      }
      if (src.area === "bench" && dst.area === "bench") return false;
      const bi = src.area === "bench" ? src.index : dst.index;
      const pi = src.area === "starter" ? src.index : dst.index;
      const incoming = CG.benchSlots[bi], outgoing = CG.players[pi];
      if (CG.halftime || CG.subsLeft <= 0 || benchBlocked(incoming) || !outgoing) return false;
      if (usedName(outgoing.n) || isOff(outgoing.n, true)) return false;
      return canDropAt(incoming, pi);
    };
    if (window.ggDragSwap) {
      window.ggDragSwap.attach({
        root: sheet,
        slotSelector: ".ggm-sheet [data-ggm-slot]",
        isSource: element => {
          const info = slotInfo(element);
          if (!info) return false;
          const player = info.area === "starter" ? CG.players[info.index] : CG.benchSlots[info.index];
          if (!player) return false;
          return info.area === "starter" ? !(usedName(player.n) || isOff(player.n, true)) : !benchBlocked(player);
        },
        parse: slotInfo,
        canDrop: dragOk,
        onDrop: (src, dst) => {
          bpick = -1; CG.swapPick = -1;
          if (src.area === "starter" && dst.area === "starter") requestSwap(src.index, dst.index);
          else trySub(src.area === "bench" ? src.index : dst.index, src.area === "starter" ? src.index : dst.index);
          paintLu();
        },
        onInvalid: () => toast("مش ينفع تبدّل هنا")
      });
    }
    /* الشيت يكبّر/يصغّر الكروت على قد الشاشة، من غير سكرول */
    const fitSheet = () => {
      const box = sheet.querySelector(".ggm-lu-sheet");
      if (!box || document.documentElement.classList.contains("gg-dragging")) return;
      /* لازم نقيس الملعب الظاهر: لما تشكيلة الخصم مفتوحة ملعبك مخفي (عرضه 0) فالكروت كانت بتصغر */
      const view = box.querySelector(".match-lineup-view:not([hidden])");
      const pitch = (view && (view.querySelector("#ggm-lu-pitch") || view.querySelector(".match-pitch, .pitch"))) || box.querySelector("#ggm-lu-pitch");
      const cols = Math.max(1, Number(pitch && pitch.style.getPropertyValue("--cols")) || 4);
      const inner = (pitch ? pitch.clientWidth : box.clientWidth) - 10;
      const cap = Math.max(30, Math.min(104, Math.floor(inner / cols) - 6));
      let lo = 26, hi = cap, best = 26;
      box.style.setProperty("--luw", hi + "px");
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        box.style.setProperty("--luw", mid + "px");
        if (box.scrollHeight <= box.clientHeight) { best = mid; lo = mid + 1; } else hi = mid - 1;
      }
      box.style.setProperty("--luw", best + "px");
    };
    fitSheet();
    window.addEventListener("resize", fitSheet);
    sheet.querySelectorAll("[data-match-view]").forEach(btn => btn.addEventListener("click", () => setTimeout(paintLu, 0)));
    /* المباراة شغالة وانت في التشكيلة: نحدّث الملعب والدكة كل ثانية ونص (إلا وقت السحب أو لمس الكارت) */
    let touching = false;
    sheet.addEventListener("pointerdown", () => { touching = true; }, true);
    ["pointerup", "pointercancel"].forEach(type => window.addEventListener(type, () => { touching = false; }, true));
    const refreshTimer = setInterval(() => {
      if (!sheet.isConnected) { clearInterval(refreshTimer); window.removeEventListener("resize", fitSheet); return; }
      if (touching || document.documentElement.classList.contains("gg-dragging")) return;
      const head = sheet.querySelector(".ggm-lineup-head span");
      if (head) head.textContent = `التشكيلة والتقييمات · ${CG.minute}'`;
      paintLu();
      fitSheet();
    }, 1500);
    sheet.querySelector("#ggm-lu-close").onclick = resume;
    sheet.onclick = event => { if (event.target === sheet) resume(); };
  }

  /* ---------- شاشة التقييمات ----------
     التقييم مبني على الأفعال: باص ناجح، تدخل، تصدي، أخطاء، أهداف وتمريرة حاسمة.
     التبديل بيقفل الرقم اللي اتعمل على الملعب، واللي دخل بيبدأ من جديد. */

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
    sheet.querySelector("#ggm-pause-sub").onclick = () => { closeSheet(); CG.paused = false; openLineup(); };
    sheet.querySelector("#ggm-pause-exit").onclick = () => { closeSheet(); CG.paused = false; askExit(); };
    sheet.onclick = event => { if (event.target === sheet) resume(); };
  }

  /* ---------- التبديلات ---------- */
  /* ---------- قواعد التبديل ----------
     1) اللاعب اللي خرج من الملعب ما ينزلش تاني (بيتقفل اسمه في CG.used).
     2) اللاعب المطرود ما ينفعش يتبدل (هو خارج الملعب أصلًا).
     3) ٤ تبديلات كحد أقصى، والتبديل محتاج بديل متاح ومكان يناسبه.
     4) اللي دخل وخرج بعد كده برضه بيتقفل، فمفيش رجوع لأي حد. */
  
  /* مفتاح اللاعب (فريقي/الخصم + الاسم) — كان في نفس الملف قبل تقسيم المحرك */
  const sk = (mine, name) => (mine ? "m:" : "o:") + name;
  const sentOff = name => CG.sentOff.indexOf(name) >= 0;
  /* اللي خرج من المباراة (طرد أو تبديل) بيتقفل نهائيًا: مفيش حدث بعد كده ولا رجوع */
  
  
  const markOff = (name, mine, minute, why) => {
    if (!name) return;
    const key = sk(mine !== false, name);
    const info = CG.off[key];
    if (!info || info.m > minute) CG.off[key] = { m: minute, why: why };
    CG.offAt[key] = Math.min(CG.offAt[key] === undefined ? minute : CG.offAt[key], minute);
    if (why === "red" && mine !== false && CG.sentOff.indexOf(name) < 0) CG.sentOff.push(name);
    /* أي حدث متحسب للاعب ده (هو بالذات، فريقه + اسمه) بعد خروجه بيتشال من الطابور */
    if (Array.isArray(CG.future)) {
      CG.future = CG.future.filter(event => {
        if (event.type === "sub") return true;
        if (event.type === "red" && event.who === name && evMine(event) === (mine !== false)) return event.m <= minute;
        return !evPairs(event).some(pair => pair[0] === name && pair[1] === (mine !== false) && event.m > minute);
      });
    }
  };

  

  

  /* أي لاعب ينزل مكان أي لاعب — المركز الغلط بيخصم من تقييمه بس */
  


  /* الطلب: بيتحقق، بيقفل اللاعبين فورًا (عشان ماينفعش يتبدلوا تاني)، وبعدين التنفيذ:
     أوفلاين فورًا، وأونلاين في دقيقة متفق عليها عند الجهازين. */
  function applySub(benchIndex, pitchIndex) {
    const incoming = CG.benchSlots[benchIndex];
    const outgoing = CG.players[pitchIndex];
    if (!incoming || !outgoing) return;
    if (usedName(incoming.n) || usedName(outgoing.n) || CG.pendIn.indexOf(incoming.n) >= 0) return toast("هذا اللاعب خرج نهائيًا ولا يمكن إعادته");
    if (isOff(outgoing.n, true)) return toast("لا يمكن تبديل اللاعب المطرود");
    if (CG.subsLeft <= 0) return toast("استنفدت التبديلات الأربعة");
    CG.used.push(outgoing.n);
    CG.subsLeft--;
    if (CG.online) {
      CG.pendIn.push(incoming.n);
      requestChange({ k: "sub", out: outgoing.n, inn: JSON.parse(JSON.stringify(Object.assign({}, incoming, { alt: Array.isArray(incoming.alt) ? incoming.alt.slice() : [] }))) });
      toast(`${incoming.n} بدلًا من ${outgoing.n}`);
      return;
    }
    swapOwn(outgoing.n, incoming.n);
    /* الديفيجن: تبديل اللاعب نفسه لازم يتبعت للسيرفر عشان الإعادة تنفذه في نفس الدقيقة.
       التبديلات اللي المحرك بيعملها (تعب) بتتسجل من applyChange، فمفيش تسجيل مزدوج. */
    serverLog({ m: CG.minute, k: "sub", out: outgoing.n, inn: incoming.n });
    toast(`${incoming.n} دخل بدلًا من ${outgoing.n}`);
  }

  function swapOwn(outName, inName) {
    const pitchIndex = CG.players.findIndex(player => player && player.n === outName);
    const benchIndex = CG.benchSlots.findIndex(player => player && player.n === inName);
    if (pitchIndex < 0 || benchIndex < 0) return;
    const incoming = CG.benchSlots[benchIndex];
    const outgoing = CG.players[pitchIndex];
    CG.players[pitchIndex] = incoming;
    CG.names[pitchIndex] = incoming.n;
    CG.benchSlots[benchIndex] = outgoing;
    CG.benchNames[benchIndex] = outgoing.n;
    CG.pendIn = CG.pendIn.filter(name => name !== incoming.n);
    ensureTactics();
    CG.feed.push({ m: CG.minute, type: "sub", mine: true, who: outgoing.n, for: incoming.n });
    markOff(outgoing.n, true, CG.minute, "sub");
    renderFeed();
    renderPitchList();
    buildField();
    showNews({ type: "sub", mine: true, who: outgoing.n, for: incoming.n, m: CG.minute });
    paintBars();
    recompute(CG.minute);
    paintCoaches();
    const line = el("ggm-tactic-line");
    if (line) line.textContent = tacticLineText();
  }

  /* تبديل الخصم (أونلاين): اللاعب الداخل جاي كامل من الشبكة */
  

  function swapOpp(outName, incoming) {
    const o = CG.opp;
    const index = o.names.indexOf(outName);
    if (index < 0) return;
    const old = oppPlayers()[index];
    if (Array.isArray(o.shownBench) && old) {
      o.shownBench = o.shownBench.map(player => player && player.n === incoming.n ? old : player);
      (o.usedBench = o.usedBench || []).push(old.n);
    }
    if (Array.isArray(o.players)) o.players[index] = incoming;
    o.names[index] = incoming.n;
    CG.oppTactics = normalizeTactics(Object.assign({}, CG.oppTactics), oppPlayers(), o.slots || formationSlots(o.formation));
    oppRecalc();
    CG.feed.push({ m: CG.minute, type: "sub", mine: false, who: outName, for: incoming.n });
    markOff(outName, false, CG.minute, "sub");
    renderFeed();
    showNews({ type: "sub", mine: false, who: outName, for: incoming.n, m: CG.minute });
    paintBars();
  }


  /* ---------- مدرب الكمبيوتر (أوفلاين) ----------
     الكمبيوتر بقى عنده دكة (٧ لاعبين قريبين من مستوى فريقه) وبيبدّل زي اللاعب: نفس حد الأربع تبديلات،
     ونفس قاعدة "اللي خرج مايرجعش". بيقرر بنفس معادلة التعب بتاعتنا (tiredPct)، مش بالعشوائي:
     - بيخرّج أتعب لاعب في الملعب لما تعبه يعدّي حدّ شخصي (٣٥-٥٥٪) ومرّ على آخر تبديل ٤ دقايق على الأقل.
     - لو خسران بعد ٦٠ بيدخّل بديل في نفس الخط بأعلى تقييم، ولو كسبان بعد ٧٠ بيدخّل الأقل تعبًا، وكل ده
       من نفس مجموعة المركز (حارس/دفاع/وسط/هجوم) فمفيش مدافع بيلعب حارس.
     - بيغيّر الضغط: خسران بعد ٦٠ = عالي، كسبان بفارق بعد ٧٥ = منخفض (والتغيير بيكلّف تعب زي أي ضغط).
     أي عشوائية = hashRoll(seed, الدقيقة, salt) فالقرار ثابت للمباراة، وأونلاين مابيشتغلش خالص (الخصم لاعب حقيقي). */
  
  
  

  /* ---------- تبديل المراكز وتغيير الخطة أثناء المباراة ----------
     التبديل بين لاعبين على الملعب مابيكلفش تبديل من الأربعة، وبيتحقق بنفس قاعدة
     الجهازين (كل لاعب لازم يلعب في مجموعة مركز اللاعب التاني) عشان مايحصلش افتراق. */
  

  /* أي لاعب ينفع في أي خانة (نفس قاعدة شاشة التشكيلة) */
  

  

  /* التبديل بيتنفذ بالاسم عشان يشتغل في نفس اللحظة عند الجهازين */
  function swapPitch(aName, bName) {
    const i = CG.names.indexOf(aName), j = CG.names.indexOf(bName);
    if (i < 0 || j < 0 || i === j) return false;
    const pa = CG.players[i], pb = CG.players[j];
    if (!pa || !pb) return false;
    if (!fitsSlotIn(CG.slots, pa, j) || !fitsSlotIn(CG.slots, pb, i)) return false;
    CG.players[i] = pb; CG.players[j] = pa;
    CG.names[i] = pb.n; CG.names[j] = pa.n;
    ensureTactics();
    CG.feed.push({ m: CG.minute, type: "swap", mine: true, who: pa.n, for: pb.n });
    serverLog({ m: CG.minute, k: "swap", a: pa.n, b: pb.n });
    renderFeed();
    renderPitchList();
    buildField();
    paintBars();
    recompute(CG.minute);
    paintCoaches();
    const line = el("ggm-tactic-line");
    if (line) line.textContent = tacticLineText();
    return true;
  }

  function swapOppPitch(aName, bName) {
    const o = CG.opp;
    if (!o || !Array.isArray(o.players)) return false;
    const i = o.names.indexOf(aName), j = o.names.indexOf(bName);
    if (i < 0 || j < 0 || i === j) return false;
    const pa = o.players[i], pb = o.players[j];
    if (!pa || !pb) return false;
    if (!fitsSlotIn(o.slots, pa, j) || !fitsSlotIn(o.slots, pb, i)) return false;
    o.players[i] = pb; o.players[j] = pa;
    o.names[i] = pb.n; o.names[j] = pa.n;
    CG.oppTactics = normalizeTactics(Object.assign({}, CG.oppTactics), o.players, o.slots);
    oppRecalc();
    CG.feed.push({ m: CG.minute, type: "swap", mine: false, who: pa.n, for: pb.n });
    renderFeed();
    paintBars();
    return true;
  }

  function requestSwap(a, b) {
    if (!CG.live || !canSwapPitch(a, b)) return toast("اللاعب مش مناسب لمركز اللاعب التاني");
    const pa = CG.players[a], pb = CG.players[b];
    if (CG.online) {
      requestChange({ k: "swap", a: pa.n, b: pb.n });
      toast(`تبديل المركزين بعد ${CHANGE_LEAD} دقايق`);
      return;
    }
    if (swapPitch(pa.n, pb.n)) toast(`${pa.n} ↔ ${pb.n}`);
  }

  /* ---------- تغييرات أونلاين المتزامنة ---------- */
  

  

  

  

  function applyChange(change) {
    /* in a season match the server replays the game, so it needs every change and its minute */
    /* الديفيجن (أوفلاين) بيتسجل فيه تصرفات اللاعب بس: تبديلاته وخططه والمسدد.
       تغييرات المحرك نفسه (تبديل التعب، وتغييرات الخصم) بتتولد من نفس البذرة في الإعادة،
       فلو اتسجلت كمان كانت هتتنفذ مرتين. */
    if (CG.divisionMatch && CG.online && change.own && window.ggDivisionServer && typeof window.ggDivisionServer.logChange === "function") {
      if (change.k === "tac") window.ggDivisionServer.logChange({ m: CG.minute, k: "tac", g: change.g || "press", v: change.v });
      else if (change.k === "sub" && change.inn) window.ggDivisionServer.logChange({ m: CG.minute, k: "sub", out: change.out, inn: change.inn.n || change.inn });
      else if (change.k === "swap" && change.a && change.b) window.ggDivisionServer.logChange({ m: CG.minute, k: "swap", a: change.a, b: change.b });
    }
    if (CG.tournamentMatch && CG.online && change.own && window.ggTournamentServer && typeof window.ggTournamentServer.logChange === "function") {
      if (change.k === "tac") window.ggTournamentServer.logChange({ m: CG.minute, k: "tac", g: change.g || "press", v: change.v });
      else if (change.k === "sub" && change.inn) window.ggTournamentServer.logChange({ m: CG.minute, k: "sub", out: change.out, inn: change.inn.n || change.inn });
      else if (change.k === "swap" && change.a && change.b) window.ggTournamentServer.logChange({ m: CG.minute, k: "swap", a: change.a, b: change.b });
    }
    if (CG.seasonMatch && CG.online && change.own && window.ggSeasonServer && typeof window.ggSeasonServer.logChange === "function") {
      if (change.k === "tac") window.ggSeasonServer.logChange({ m: CG.minute, k: "tac", g: change.g || "press", v: change.v });
      else if (change.k === "sub" && change.inn) window.ggSeasonServer.logChange({ m: CG.minute, k: "sub", out: change.out, inn: change.inn.n || change.inn });
      else if (change.k === "swap" && change.a && change.b) window.ggSeasonServer.logChange({ m: CG.minute, k: "swap", a: change.a, b: change.b });
    }
    if (change.k === "tac") {
      const g = change.g || "press";
      if (change.own) applyOwnTactic(g, change.v);
      else { CG.oppTactics = normalizeTactics(Object.assign({}, CG.oppTactics, { [g]: change.v }), oppPlayers(), (CG.opp && CG.opp.slots) || formationSlots(CG.opp.formation)); oppRecalc(); }
      const line = el("ggm-tactic-line");
      if (line) line.textContent = tacticLineText();
      recompute(CG.minute);
      paintCoaches();
      return;
    }
    if (change.k === "sub") {
      if (change.own) swapOwn(change.out, change.inn.n);
      else { swapOpp(change.out, change.inn); recompute(CG.minute); paintCoaches(); }
      return;
    }
    if (change.k === "swap") {
      if (change.own) swapPitch(change.a, change.b);
      else { swapOppPitch(change.a, change.b); recompute(CG.minute); paintCoaches(); }
      return;
    }
  }

  /* ---------- الأسلوب الدفاعي أثناء المباراة ---------- */
  /* أي خيار تكتيكي ينفع يتغيّر أثناء المباراة، من غير حد على عدد التغييرات.
     أونلاين بيتنفذ عند الجهازين بعد CHANGE_LEAD دقايق بنفس الترتيب. */
  
  
  function applyOwnTactic(g, value) {
    serverLog({ m: CG.minute, k: "tac", g: g, v: value });
    CG.tactics = normalizeTactics(Object.assign({}, CG.tactics, { [g]: value }), CG.players, CG.slots);
    const pill = el("ggm-tactic-pill");
    if (pill && g === "press") pill.textContent = labelOf(PRESS_OPTIONS, value);
  }
  function openStyleSheet() {
    if (!CG.live) return;
    closeSheet();
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    const rows = () => TAC_LIVE.filter(inMatchOpts).map(g => {
      const meta = GROUP_META[g], opts = inMatchOpts(g), cur = CG.tactics[g];
      return `<div class="ggm-tac-row"><span>${meta.title}</span><div>${opts.map(pair => `<button class="btn ${pair[0] === cur ? "w" : "g"}" data-tg="${g}" data-tv="${pair[0]}" type="button">${pair[1]}</button>`).join("")}</div></div>`;
    }).join("");
    const paint = () => {
      sheet.innerHTML = `<div class="ggm-sheet-in"><div class="ggm-style">
        ${CG.online ? `<div class="ggm-tac-note">التنفيذ بعد ${CHANGE_LEAD} دقايق</div>` : ""}
        <div class="ggm-tac-list">${rows()}</div>
        <button class="btn g" id="ggm-sp-open" type="button">الكابتن والكرات الثابتة</button>
      </div></div>`;
      sheet.querySelector("#ggm-sp-open").onclick = openSetPieceSheet;
      sheet.querySelectorAll("[data-tg]").forEach(button => {
        button.onclick = () => {
          const g = button.dataset.tg, value = button.dataset.tv;
          if (value === CG.tactics[g]) return;
          if (CG.online) { requestChange({ k: "tac", g: g, v: value }); closeSheet(); return toast(`${GROUP_META[g].title}: ${labelOf(inMatchOpts(g), value)}`); }
          applyOwnTactic(g, value);
          recompute(CG.minute);
          paintCoaches();
          const line = el("ggm-tactic-line");
          if (line) line.textContent = tacticLineText();
          toast(`${GROUP_META[g].title}: ${labelOf(inMatchOpts(g), value)}`);
          paint();
        };
      });
    };
    paint();
    document.body.appendChild(sheet);
    sheet.onclick = event => { if (event.target === sheet) closeSheet(); };
  }

  /* ---------- إيقاف أونلاين: 20 ثانية للاعب في المباراة كلها ---------- */
  function onlinePause() {
    if (!CG.live || CG.halftime || CG.paused) return;
    if (CG.pauseLeft <= 0) return toast("انتهى وقت الإيقاف");
    closeSheet();
    CG.paused = true;
    onlineSend({ t: "coach-hold", k: "pause", on: true, left: Math.round(CG.pauseLeft) });
    const sheet = document.createElement("div");
    sheet.className = "ggm-sheet";
    sheet.innerHTML = `<div class="ggm-sheet-in">
      <div class="ggm-timer"><i id="ggm-pbar"></i></div>
      <div class="ggm-sheet-title"><span id="ggm-pleft">${Math.ceil(CG.pauseLeft / 1000)}</span></div>
      <button class="btn w" id="ggm-presume" type="button">استئناف</button>
    </div>`;
    document.body.appendChild(sheet);
    let last = performance.now();
    const resume = () => {
      clearInterval(CG.pauseTimer);
      CG.pauseTimer = null;
      closeSheet();
      CG.paused = false;
      CG.lastTs = performance.now();
      onlineSend({ t: "coach-hold", k: "pause", on: false });
      if (CG.pauseLeft <= 0) { const button = el("ggm-pause"); if (button) button.classList.add("off"); }
    };
    sheet.querySelector("#ggm-presume").onclick = resume;
    CG.pauseTimer = setInterval(() => {
      const now = performance.now();
      CG.pauseLeft = Math.max(0, CG.pauseLeft - (now - last));
      last = now;
      const bar = el("ggm-pbar"), label = el("ggm-pleft");
      if (bar) bar.style.width = `${(CG.pauseLeft / PAUSE_BUDGET_MS) * 100}%`;
      if (label) label.textContent = Math.ceil(CG.pauseLeft / 1000);
      if (CG.pauseLeft <= 0) resume();
    }, 100);
  }

  /* الطرف التاني وقف/بدّل: ساعتنا بتقف معاه */
  function setRemoteHold(kind, on, left) {
    if (kind !== "pause" && kind !== "sub") return;
    CG.remote[kind] = !!on;
    clearTimeout(CG.remoteT[kind]);
    if (on) CG.remoteT[kind] = setTimeout(() => setRemoteHold(kind, false), kind === "pause" ? Math.min(Math.max(Number(left) || 0, 0), PAUSE_BUDGET_MS) + 2000 : 13000);
    CG.lastTs = performance.now();
    let node = el("ggm-remote");
    if (CG.remote.pause || CG.remote.sub) {
      if (!node) { node = document.createElement("div"); node.id = "ggm-remote"; node.className = "ggm-remote"; document.body.appendChild(node); }
      node.innerHTML = `<span>${CG.remote.pause ? "الخصم أوقف المباراة" : "الخصم بيبدّل"}</span>`;
    } else if (node) node.remove();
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
    fitTight(sheet);
    const close = () => { clearTimeout(fsTimer); fsTimer = null; sheet.remove(); };
    sheet.querySelector("#ggm-fs-close").onclick = close;
    sheet.onclick = event => { if (event.target === sheet) close(); };
    clearTimeout(fsTimer);
    if (auto) fsTimer = setTimeout(close, 4800);
  }

  /* ---------- نهاية المباراة ---------- */
  

  function finishMatch() {
    clearPopup();
    clearNews();
    CG.running = false;
    CG.live = false;
    gameLive = false;
    sfxWhistle();
    const table = finalTable();
    const all = (CG.guest ? [...table.opp, ...table.mine] : [...table.mine, ...table.opp]).sort((a, b) => b.rating - a.rating || b.goals - a.goals);
    const mvp = all[0] || null;
    CG.finalRatings = new Map(table.mine.map(row => [row.name, row.rating]));
    CG.finalOppRatings = new Map(table.opp.map(row => [row.name, row.rating]));
    CG.finalMvp = mvp ? mvp.name : null;
    /* نجم واحد بس في المباراة كلها: على صاحب أفضل تقييم، وفي فريقه هو بس.
       لو الفريقين نفس اللاعبين (زي تابين لنفس الكلوب) النجم مايتكررش عند الاتنين. */
    CG.finalMvpSide = mvp ? mvp.side : null;
    /* ملعب نهاية المباراة: الأساسيين في خاناتهم، وجنب كل واحد خرج علامة التبديل (مين دخل وفي أي دقيقة).
       تقييم كل لاعب بيتحسب من أفعاله هو، فالأساسي اللي خرج بياخد تقييمه هو والبديل تقييمه هو. */
    const startMine = (CG.startPlayers && CG.startPlayers.length ? CG.startPlayers : CG.players).slice();
    const startOpp = (CG.startOppPlayers && CG.startOppPlayers.length ? CG.startOppPlayers : oppTeam()).slice();
    const nowMineNames = (CG.names || []).slice();
    const nowOppNames = ((CG.opp && CG.opp.names) || []).slice();
    const tableAllMine = liveTable(nowMineNames.concat((CG.startNames || []).filter(name => name && nowMineNames.indexOf(name) < 0)), true);
    const tableAllOpp = liveTable(nowOppNames.concat((CG.startOppNames || []).filter(name => name && nowOppNames.indexOf(name) < 0)), false);
    const subTagsOf = side => {
      const map = {};
      (CG.feed || []).forEach(event => {
        if (event.type !== "sub" || !!event.mine !== side || !event.who) return;
        map[event.who] = { m: event.m, on: event.for || "" };
      });
      return map;
    };
    const result = CG.scoreMe > CG.scoreOpp ? "فوز" : CG.scoreMe === CG.scoreOpp ? "تعادل" : "خسارة";
    const scorers = CG.feed.filter(event => event.type === "goal" && event.mine).map(event => event.who);
    const goalsMine = CG.feed.filter(event => event.type === "goal" && event.mine).sort((a, b) => a.m - b.m);
    const goalsOpp = CG.feed.filter(event => event.type === "goal" && !event.mine).sort((a, b) => a.m - b.m);
    const scoreRows = Math.max(goalsMine.length, goalsOpp.length);
    /* الهدف العكسي بيتكتب جنبه (عكسي) عشان يبان إنه مش من لاعب الفريق اللي سجّل */
    const goalName = goal => esc(goal.who) + (goal.own ? " (عكسي)" : "");
    const scorersHTML = scoreRows ? `<div class="ggm-scorers">${Array.from({ length: scoreRows }, (_, index) => {
      const mineGoal = goalsMine[index], oppGoal = goalsOpp[index];
      return `<div class="ggm-sc-row">
        <span class="mine" dir="auto">${mineGoal ? `${goalName(mineGoal)} <b>${mineGoal.m}'</b>` : ""}</span>
        <i>⚽</i>
        <span class="opp" dir="auto">${oppGoal ? `<b>${oppGoal.m}'</b> ${goalName(oppGoal)}` : ""}</span>
      </div>`;
    }).join("")}</div>` : "";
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
      { label: "تشكيلتك", formation: CG.formation, team: startMine, ratings: ratingsObject(tableAllMine), mvp: CG.finalMvpSide === "mine" ? CG.finalMvp : null, ovr: teamOverall(CG.players, CG.formation), subs: subTagsOf(true) },
      { label: "تشكيلة الخصم", formation: (CG.opp && CG.opp.formation) || "4-3-3", team: startOpp, ratings: ratingsObject(tableAllOpp), mvp: CG.finalMvpSide === "opp" ? CG.finalMvp : null, ovr: teamOverall(oppTeam(), (CG.opp && CG.opp.formation) || "4-3-3", oppCoach()), subs: subTagsOf(false) }
    )}
    <div class="ggm-result-actions">
      <button class="btn w" id="ggm-again" type="button">مباراة أخرى</button>
      <button class="btn g" id="ggm-showstats" type="button">إحصائيات المباراة</button>
      <button class="btn g" id="ggm-home" type="button">الرئيسية</button>
    </div>
  </div>`;
    wireLineupTabs(app);
    el("ggm-again").onclick = () => { if (CG.online) onlineLeave(false); else screenCoachTactics(CG.level); };
    el("ggm-showstats").onclick = () => openFinalStats(false);
    el("ggm-home").onclick = () => { if (CG.online) { onlineLeave(false, true); return; } teardown(); screenHome(); };
    clearTimeout(fsTimer);
    fsTimer = setTimeout(() => { if (document.querySelector(".ggm-result")) openFinalStats(true); }, 450);
  }

  /* ---------- تقييمات اللاعبين من أفعال حقيقية ----------
     كل دقيقة بتتولد أفعال (باص، تدخل، تصدي، غلطة) من نفس الـ seed،
     فأي جهازين بيطلعوا نفس الأرقام بالظبط. الأرقام دي هي أساس التقييم،
     والتعليق بيتكلم على الأفعال المميزة بس عشان الشاشة تفضل نضيفة. */
  /* معدلات الأفعال: الأرقام اللي بتطلع في الإحصائيات هي نفسها اللي بتتحسب هنا،
     فمعدل الهجمات والتمريرات والتسديدات بيتظبط من الأرقام دي مش من الشاشة. */
  

  /* هوامش واقعية لمباراة ٩٠ دقيقة: ~٤٠ هجمة، ~٤٥٠ تمريرة، ~١٠ تسديدات لكل فريق */
  
  const PEN_HOLD_MS = 2200;      /* الوقت بيقف قبل ضربة الجزاء لحد ما يتحدد اللي هيشوط */
     /* هدف عكسي: نادر جدًا، وبيتأثر بتقييم الحارس */
  

  /* مفتاح إحصائيات اللاعب بيشمل الفريق: لو لاعب بنفس الاسم في الفريقين أرقامهم ما تتخلطش */
  
  /* كل لاعب بيتميز بالفريق + الاسم. نفس الاسم في الفريقين (نيمار عندي ونيمار عند الخصم)
     لاعبين مختلفين: الخروج والكروت والإحصائيات كلها مربوطة بالمفتاح ده مش بالاسم لوحده. */
  
  /* فريق كل اسم جوه الحدث: صاحب الحدث غالبًا من فريق الحدث، والاستثناءات: الهدف العكسي وخطأ الجزاء
     (اللاعب من الفريق التاني)، والتدخل والتسديدة المتصدى لها (الطرف التاني) */
  

  

  /* كل فعل بيتسجل في الدقيقة اللي حصل فيها، عشان الإحصائيات الحية تبقى
     اللي حصل لحد الدقيقة دي بالظبط، وفي آخر المباراة تبقى نفس الإجمالي. */
  

  

  /* كل لاعب ومعاه مكانه في الخطة (x يمين/شمال، y عمق) عشان التدخلات والاعتراضات
     تحصل بين لاعبين متقابلين فعلًا مش أي حد مع أي حد. */
  

  /* التمريرة بين الخطوط (طلب تارق): صاحبها غالبًا صانع لعب من الوسط، ونادر جدًا مدافع،
     ومفيش حارس خالص. المستقبل غالبًا مهاجم/جناح، والجناح بيمرر للجناح التاني أو لمهاجم أو لصانع لعب.
     الأجنحة هنا هي أطراف خط الوسط والهجوم في الخطة، فبتتحدد بالخطة نفسها. */
  
  
  

  /* الباص بيروح للاعب قريب في نفس الخط أو الخط اللي جنبه، مش لأي حد عشوائي */
  

  

  

  

  /* ---------- تشغيل / تنظيف ---------- */
  function teardown() {
    clearInterval(CG.timer);
    clearInterval(CG.subTimer);
    CG.timer = null;
    CG.subTimer = null;
    clearInterval(CG.pauseTimer);
    CG.pauseTimer = null;
    if (CG.remoteT) { clearTimeout(CG.remoteT.pause); clearTimeout(CG.remoteT.sub); }
    CG.remote = { pause: false, sub: false };
    CG.pending = [];
    const remoteNode = el("ggm-remote"); if (remoteNode) remoteNode.remove();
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
    CG.finalMvpSide = null;
    clearTimeout(fsTimer);
    gameLive = false;
  }

  /* تذكرة الماتش: السيرفر بيسجّل بداية الماتش والتشكيلة اللي بتلعب بيها،
     فمكافأة الماتش مابقتش تتحسب غير مرة واحدة وبتشكيلة معروفة عنده. */
  function requestMatchTicket(mode) {
    window.__ggMatchTicket = null;
    try {
      if (!window.ggCloud || typeof window.ggCloud.rpc !== "function" || !window.ggCloud.session || !window.ggCloud.session()) return;
      const refs = [];
      const add = raw => { try { const id = typeof window.ggTradeCardId === "function" ? window.ggTradeCardId(raw) : ""; if (id) refs.push(id); } catch (_) { } };
      let club = null;
      try { club = (typeof guestProgress !== "undefined" && guestProgress) ? guestProgress.club : null; } catch (_) { }
      if (club) (club.starters || []).forEach(add);
      window.ggCloud.rpc("gg_match_start", { p_mode: mode, p_lineup: refs.length ? refs : null }).then(r => {
        if (r && r.ok && r.ticket) window.__ggMatchTicket = { id: r.ticket, mode: mode };
      }).catch(() => { });
    } catch (_) { }
  }
  function startMatch(levelId, online, oppMeta) {
    /* أي بحث أونلاين لسه شغال في الخلفية يتقفل هنا قبل ما أي ماتش يبدأ —
       ده المكان اللي كل المودات (ديفيجن/موسم/كأس/سريع/دريفت) بتعدي منه. */
    try { if (window.ggLeague && typeof window.ggLeague.abortIfSearching === "function") window.ggLeague.abortIfSearching(); } catch (e) { }
    const setup = getClubMatchSetup();
    if (!setup) return;
    /* الأرض (أرضي/برّه) بتيجي من الموسم عن طريق setup.home أو oppMeta.home،
       وبتتنقل للمحرك زي ما هي — الحساب نفسه مش هنا. */
    const atHome = !!(setup && setup.home) || !!(oppMeta && oppMeta.home);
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
    CG.online = !!online;
    CG.home = atHome;
    /* الخصم بياخد +١ لما إحنا برّه: المحرك بيقرا الاتنين مع بعض، فلازم يبقوا متعاكسين. */
    CG.oppHome = !CG.home;
    CG.guest = !!(online && online.guest);
    if (online) {
      CG.level = "online";
      CG.opp = online.opp;
      CG.oppName = online.oppName || "الخصم";
      CG.oppIdentity = online.oppIdentity || null;
      CG.compLabel = "أونلاين";
    } else {
      CG.level = level.id;
      CG.opp = CG.preOpp && CG.preOppLevel === level.id ? CG.preOpp : aiClubTeam(level);
      CG.preOpp = null;
      CG.aiLastMin = 0;
      CG.opp.aiSubAt = 0; CG.opp.aiPressAt = 0;
      /* خصم الليج بييجي من جدول الليج نفسه (اسم النادي وشعاره)، عشان الشاشة
         والكارت اللي قبل المباراة يعرضوا نفس الفريق */
      if (oppMeta && oppMeta.club) {
        const metaName = normalizeTeamName(oppMeta.name || oppMeta.club) || oppMeta.club;
        CG.opp.identity = { v: 2, name: metaName, abbr: tiClubAbbr(metaName), club: oppMeta.club };
        CG.opp.name = metaName;
        CG.opp.club = oppMeta.club;
      }
      CG.oppIdentity = CG.opp.identity || null;
      CG.oppName = (CG.oppIdentity && CG.oppIdentity.name) || "الخصم";
      CG.compLabel = `ضد الخصم · ${level.name || ""}`;
    }
    requestMatchTicket(CG.online ? "online" : "ai");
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
    if (online) {
      CG.seed = online.seed;
      CG.oppTactics = online.oppTactics;
    } else {
      /* GG season on the server: the seed comes from the server, so the match played here is
         the same one the server replays. Without a seed nothing changes. */
      CG.seasonMatch = !!(window.__ggSeasonSeed >>> 0);
      CG.divisionMatch = !!window.__ggDivisionMatch;
      CG.tournamentMatch = !!window.__ggTournamentSeed;
      CG.seed = (window.__ggSeasonSeed >>> 0) || (window.__ggTournamentSeed >>> 0) || Math.floor(Math.random() * 0x100000000);
      window.__ggSeasonSeed = 0;
      window.__ggDivisionMatch = false;
      window.__ggTournamentSeed = 0;
      CG.oppTactics = oppTacticsFor(CG.seed);
    }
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
    CG.tacLeft = MAX_TAC; CG.oppTacReq = 0;
    CG.subOpen = false;
    CG.used = [];
    CG.sentOff = [];
    CG.off = {};
    CG.offAt = {};
    CG.swapPick = -1;
    CG.pending = []; CG.pendIn = []; CG.oppSubsReq = 0; CG.seq = 0;
    if (!CG.online && CG.opp) {
      const mineSet = new Set([].concat(CG.names || [], CG.benchNames || []).filter(Boolean));
      if (CG.opp.aiBench && (CG.opp.bench || []).some(player => player && mineSet.has(player.n))) CG.opp.aiBench = false;
      aiBenchFor(CG.opp);
    }
    CG.pauseLeft = PAUSE_BUDGET_MS;
    CG.remote = { pause: false, sub: false };
    CG.remoteT = {};
    clearInterval(CG.pauseTimer); CG.pauseTimer = null;
    const staleRemote = el("ggm-remote"); if (staleRemote) staleRemote.remove();
    CG.finalRatings = null;
    CG.finalOppRatings = null;
    CG.finalMvp = null;
    CG.finalMvpSide = null;
    clearTimeout(fsTimer);
    clearNews();
    CG.openCard = -1;
    CG.penOpen = false;
    clearInterval(CG.penTimer);
    CG.penTimer = null;
    const identity = typeof loadTeamIdentity === "function" ? loadTeamIdentity() : null;
    CG.myName = identity && identity.name ? identity.name : "فريقي";
    CG.myIdentity = identity || null;
    /* الـ11 اللي بدأوا المباراة (طلب تارق): شيت نهاية المباراة بيعرضهم هم مش اللي دخلوا بدلهم */
    CG.startPlayers = CG.players.slice();
    /* الدكة اللي بدأت الماتش — السيرفر بيبدأ منها عشان التبديلات تتنفذ في الإعادة */
    CG.startBench = CG.benchSlots.slice();
    /* التكتيك اللي الماتش بدأ بيه — السيرفر بيعيد بيه عشان النتيجة تطلع واحدة */
    CG.startTactics = CG.tactics ? JSON.parse(JSON.stringify(CG.tactics)) : null;
    CG.startNames = CG.names.slice();
    CG.startOppPlayers = oppPlayers().slice();
    CG.startOppNames = ((CG.opp && CG.opp.names) || []).slice();
    recompute(0);
    CG.live = true;
    gameLive = true;
    renderMatch();
    CG.lastTs = performance.now();
    CG.timer = setInterval(loop, TICK_MS);
    sfxWhistle();
  }

  /* الخطة مقبولة بس لو الـ11 لاعب يقدروا يملاوا مراكزها */
  

  

  /* التقييم العام للتشكيلة — نفس حساب شاشة تشكيلتي بالظبط. */
  

  


  /* ================= أونلاين (تجريبي، مباراة ودّية) =================
     الاتصال مباشر بين الجهازين (PeerJS) بنفس غرف وضع تشكيلتي. الاتنين بيختاروا الخطة والتكتيك
     في سرّية، ولما الاتنين يدوسوا "جاهز" المضيف بيبعت الـseed، والمباراة بتتحسب عند الجهازين
     بنفس الأرقام (المحاكاة مفتاحها العشوائي بالجهة القانونية: المضيف = أنا). مفيش تبديلات ولا
     إيقاف، وركلات الجزاء أوتوماتيك. */
  const ONLINE_PICK_SECONDS = 75;
  const ONLINE_LOBBY_MS = 20000;
  const ONLINE_WAIT_AFTER_MS = 30;

  

  

  function onlineQuick() {
    if (!getClubMatchSetup()) return;
    hostRoom("coach-lobby", true, "coach");
    clearTimeout(CG.lobbyTimer);
    CG.lobbyTimer = setTimeout(() => {
      if (conn && conn.open) return;
      killNet();
      toast("مفيش لاعب متاح دلوقتي");
      screenCoachHome();
    }, ONLINE_LOBBY_MS);
  }

  function onlineLeave(notify, toHome) {
    onlineStopTimers();
    if (notify) onlineSend({ t: CG.live ? "coach-quit" : "coach-bye" });
    else onlineSend({ t: "coach-bye" });
    killNet();
    resetOpponent();
    CG.online = false; CG.guest = false;
    teardown();
    if (toHome) screenHome(); else screenCoachHome();
  }

  function onlineOnClosed(message) {
    onlineStopTimers();
    if (CG.live) {
      teardown();
      CG.online = false; CG.guest = false;
      toast(message || "انقطع اتصال الخصم، انتهت المباراة");
      screenCoachHome();
    } else if (CG.online && !CG.onlineStarted) {
      teardown();
      CG.online = false; CG.guest = false;
      toast(message || "انقطع اتصال الخصم");
      screenCoachHome();
    }
  }

  function onlineLinked(isHost) {
    const setup = getClubMatchSetup();
    if (!setup) return;
    onlineStopTimers();
    screenCoachTactics("online");
    CG.online = true;
    CG.guest = !isHost;
    CG.pendingOpp = null;
    CG.oppPre = null;
    SIG.v = "";
    CG.onlineReady = false;
    CG.onlineStarted = false;
    CG.onlineLeft = ONLINE_PICK_SECONDS;
    renderTactics();
    onlineSendPreview(true);
    CG.onlineTimer = setInterval(() => {
      if (CG.onlineStarted) return;
      onlineSendPreview(CG.onlineLeft % 3 === 0);
      CG.onlineLeft--;
      const node = el("ggm-onl-timer");
      if (node) node.textContent = Math.max(0, CG.onlineLeft);
      if (CG.onlineLeft <= 0 && !CG.onlineReady) { closeSheet(); onlineMarkReady(); }
      if (CG.onlineLeft <= -ONLINE_WAIT_AFTER_MS && !CG.onlineStarted) {
        toast("الخصم لم يجهز");
        onlineLeave(true);
      }
    }, 1000);
  }

  

  /* الدكة اللي جاية من الخصم: للعرض بس (من غير تكتيكات) */
  

  /* معاينة تشكيلة الخصم قبل ما يدوس جاهز: خطة ولاعبين ودكة بس، بدون أي تكتيكات */
  
  

  

  

  function onlineMarkReady() {
    if (!CG.online || CG.onlineReady || CG.onlineStarted) return;
    if (CG.players.length !== 11 || CG.players.some(player => !player)) return toast("كمّل الـ11 لاعب الأساسيين");
    CG.onlineReady = true;
    onlineSend({ t: "coach-ready", team: onlineTeamPayload() });
    app.innerHTML = `<div class="center" style="padding-top:40px"><div class="spin"></div><h2 style="font-size:20px;font-weight:900">جاهز</h2><button class="btn g w" id="ggm-onl-x" type="button" style="margin-top:24px">إلغاء</button></div>`;
    el("ggm-onl-x").onclick = onlineUnready;
    onlineTryStart();
  }

  /* إلغاء "جاهز": بنفضل في نفس الاتصال ونرجع لشاشة التشكيلة، ونقدر نعدّل ونضغط جاهز تاني */
  function onlineUnready() {
    if (!CG.online || CG.onlineStarted) return;
    CG.onlineReady = false;
    CG.pendingOpp = null;
    onlineSend({ t: "coach-unready" });
    SIG.v = "";
    if (CG.onlineLeft < 20) CG.onlineLeft = 20;
    renderTactics();
  }

  /* بيانات الخصم جاية من الشبكة: بنتحقق من كل حاجة ونحسب القوة بنفسنا */
  

  function onlineBegin(seed) {
    if (CG.onlineStarted || !CG.pendingOpp) return;
    CG.onlineStarted = true;
    onlineStopTimers();
    const o = CG.pendingOpp;
    const opp = {
      avg: o.avg, baseAvg: o.baseAvg, names: o.names, players: o.players, benchNames: null, benchPlayers: null,
      formation: o.formation, slots: o.slots, coach: o.coach, seed: CG.guest ? seed : ((seed + 1) >>> 0),
      shownBench: (o.bench || []).slice(), usedBench: []
    };
    startMatch(null, { seed: seed, opp: opp, oppTactics: o.tactics, oppName: o.name, oppIdentity: o.identity || null, guest: CG.guest });
    CG.onlineStarted = true;
  }

  function onlineTryStart() {
    if (CG.guest || CG.onlineStarted || !CG.onlineReady || !CG.pendingOpp) return;
    const bytes = new Uint32Array(1);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes); else bytes[0] = Math.floor(Math.random() * 0x100000000);
    const seed = bytes[0];
    if (!onlineSend({ t: "coach-go", seed: seed })) return onlineOnClosed();
    onlineBegin(seed);
  }

  function onlineOnNet(d, isHost) {
    if (!d || typeof d.t !== "string") return;
    if (d.t === "coach-link") return onlineLinked(!!isHost);
    if (!CG.online) return;
    if (d.t === "coach-ready") {
      const team = onlineValidTeam(d.team);
      if (!team) { toast("بيانات الخصم غير صالحة"); return onlineLeave(true); }
      CG.pendingOpp = team;
      CG.oppPre = { formation: team.formation, players: team.players.slice(), bench: (team.bench || []).slice() };
      return onlineTryStart();
    }
    if (d.t === "coach-go") {
      if (!CG.guest || !CG.onlineReady || !CG.pendingOpp) return;
      if (!Number.isSafeInteger(d.seed) || d.seed < 0 || d.seed >= 0x100000000) return;
      return onlineBegin(d.seed);
    }
    if (d.t === "coach-view") {
      if (CG.live || CG.onlineStarted) return;
      const view = onlineValidPreview(d.v);
      if (view) CG.oppPre = view;
      return;
    }
    if (d.t === "coach-unready") {
      if (CG.live) return onlineOnClosed("الخصم انسحب من المباراة");
      if (!CG.onlineStarted) CG.pendingOpp = null;
      return;
    }
    if (d.t === "coach-hold") { if (CG.live) setRemoteHold(d.k, d.on === true, d.left); return; }
    if (d.t === "coach-chg") return onlineOnChange(d.c);
    if (d.t === "coach-quit") {
      if (CG.live) onlineOnClosed("الخصم انسحب من المباراة");
      else if (!CG.onlineStarted) onlineOnClosed("الخصم غادر");
    }
  }

  function screenCoachHome() {
    const setup = getClubMatchSetup();
    if (!setup) return;
    teardown();
    CG.online = false; CG.guest = false;
    _origPush(screenCoachHome);
    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">وضع المدرب</span></div><button class="btn g sm" id="ggm-bk" type="button">رجوع</button></div>
  <button class="mode primary" id="ggm-online" type="button">
    <div class="ic">🌐</div>
    <div class="tx"><b>أونلاين</b></div>
    <div class="arw">‹</div>
  </button>
  <button class="mode" id="ggm-friend" type="button">
    <div class="ic">👥</div>
    <div class="tx"><b>العب مع صاحبك</b></div>
    <div class="arw">‹</div>
  </button>
  <button class="mode" id="ggm-cpu" type="button">
    <div class="ic">🖥️</div>
    <div class="tx"><b>الكمبيوتر</b></div>
    <div class="arw">‹</div>
  </button>`;
    el("ggm-bk").onclick = () => navBack(screenModes);
    el("ggm-cpu").onclick = screenCoachLevels;
    el("ggm-online").onclick = onlineQuick;
    el("ggm-friend").onclick = () => screenRoom("coach");
  }

  function screenCoachLevels() {
    const setup = getClubMatchSetup();
    if (!setup) return;
    teardown();
    CG.online = false; CG.guest = false;
    _origPush(screenCoachLevels);
    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">الكمبيوتر</span></div><button class="btn g sm" id="ggm-bk" type="button">رجوع</button></div>
  <div class="formation-grid">
    ${COMPUTER_DIFFICULTIES.map(level => `<button class="formation-option" data-ggm-level="${level.id}" type="button"><b>${level.name}</b></button>`).join("")}
  </div>`;
    el("ggm-bk").onclick = () => navBack(screenCoachHome);
    app.querySelectorAll("[data-ggm-level]").forEach(button => {
      button.onclick = () => screenCoachTactics(button.dataset.ggmLevel);
    });
  }

  /* ================= التكتيك ================= */
  /* التكتيك بيتظبط قبل كل مباراة ومش بيتحفظ مع التشكيلة.
     أثره في المحاكاة رقم واحد: زيادة/نقص في قوة الفريق (avg) اللي المحاكي بيستخدمها.
     الرقم بيتحسب من موافقة التكتيك للاعيبة اللي عندك فعلًا + دور كل لاعب وتركيزه. */
  
  
  
  
  
  
  
  
  
  
  
  
  
  
  /* تقسيم الشاشة: ٣ أقسام قابلة للطي، ولكل اختيار صف فيه شريط شدته */
  const TACTIC_SECTIONS = [
    { id: "s1", title: "البناء والهجوم", groups: ["build", "tempo", "width", "final", "shoot", "counter"] },
    { id: "s2", title: "الدفاع", groups: ["press", "line", "trap", "cpress", "aggr", "compact"] },
    { id: "s3", title: "اللاعبون والكرات الثابتة", groups: ["playmaker", "target", "fbrole", "sweeper", "setpiece"] }
  ];
  
  
  
  
  
  

  

  /* التكتيك الافتراضي لكل مباراة: طبيعي ومتوازن، والمدرب هو اللي يغيّره. */
  
  

  

  

  /* كل رقم هنا بنقاط تقييم، وبيتجمع في الآخر ويقصّ على ±3.
     المقارنة دايمًا مع متوسط فريقك نفسه، عشان التكتيك يبقى اختيار حقيقي
     (تلعب على أقوى خط عندك) مش مكافأة ثابتة لكل الفرق القوية. */
  

  

  const signed = value => `${value >= 0 ? "+" : ""}${value.toFixed(1)}`;
  /* الرقم بإشارته لازم يتقفل LTR عشان علامة + و - ما تتقلبش في نص عربي */
  const iso = value => `<span dir="ltr">${signed(value)}</span>`;

  /* ---------- شاشة التكتيك قبل المباراة ---------- */
  function screenCoachTactics(levelId) {
    const setup = getClubMatchSetup();
    if (!setup) return;
    teardown();
    /* دخول جديد (مباراة جديدة) = تكتيكات من الصفر. الرجوع من محرر التكتيكات بيستدعي الشاشة من غير مستوى، فبنحافظ على اللي اتختار. */
    if (levelId !== undefined) {
      CG.tactics = null;
      CG.oppPre = null;
      CG.preOpp = null;
      if (levelId !== "online") {
        const lv = COMPUTER_DIFFICULTIES.find(item => item.id === levelId) || COMPUTER_DIFFICULTIES[1];
        try { CG.preOpp = aiClubTeam(lv); CG.preOppLevel = lv.id; } catch (error) { CG.preOpp = null; }
      }
    }
    CG.level = levelId !== undefined ? levelId : CG.level;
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
        <div class="squad-overall" title="القوة بعد تأثير المدرب والتكتيكات ومراكز اللاعيبة"><b>${power.raw.toFixed(1)}</b><span>OVR</span></div>
        ${power.oopCost >= 0.05 ? `<small class="ggm-oop" dir="rtl">خارج المركز<br><span dir="ltr">-${power.oopCost.toFixed(1)}</span></small>` : `<span aria-hidden="true"></span>`}
      </div>
      <div class="squad-substrip">
        <button class="btn g sm" id="ggt-tactics-btn" type="button">التكتيكات</button>
        <button class="btn g sm" id="ggt-formation-btn" type="button">الخطة · <span dir="ltr">${esc(CG.formation)}</span></button>
        <button class="btn g sm" id="ggt-opp-btn" type="button">الخصم</button>
      </div>
      ${CG.benchVisible ? `<div class="squad-sheet ggm-bench-sheet"><div class="ggm-card-title">مقاعد البدلاء</div>${benchRowHTML()}</div>` : ""}
      ${coachFormationRowsHTML()}
      <div class="squad-pitch-actions">
        <button class="btn g sm" id="ggt-sp-btn" type="button">الكابتن</button>
        <button class="btn g sm" id="ggt-bench-toggle" type="button" aria-expanded="${CG.benchVisible}">${CG.benchVisible ? "إخفاء الاحتياطي" : `الاحتياطي · ${benchCount}`}</button>
        <button class="btn g sm" id="club-coach" type="button">${esc(coachName())}</button>
      </div>
    </div>
    <div class="setup-confirmation">
      <div class="setup-info">${CG.online ? `<b id="ggm-onl-timer" dir="ltr">${Math.max(0, CG.onlineLeft)}</b>` : `<b>ضد الخصم · ${esc(level ? level.name : "")}</b>`}<span>تأثير التكتيك ${signed(power.breakdown.total)}</span></div>
      <button class="btn w" id="ggm-tactic-start" type="button">${CG.online ? "جاهز" : "ابدأ المباراة"}</button>
    </div>
  </div>`;
    el("ggm-t-bk").onclick = () => { if (CG.online) onlineLeave(true); else navBack(screenCoachHome); };
    el("ggt-tactics-btn").onclick = () => {
      _origPush(renderTacticsEditor);
      renderTacticsEditor();
    };
    el("ggt-formation-btn").onclick = openCoachFormationSheet;
    el("ggt-opp-btn").onclick = openOppPreview;
    el("ggt-sp-btn").onclick = openSetPieceSheet;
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
    el("ggm-tactic-start").onclick = () => { if (CG.online) onlineMarkReady(); else startMatch(CG.level); };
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
      <button class="btn w" id="ggm-tactic-start" type="button">${CG.online ? "جاهز" : "ابدأ المباراة"}</button>
    </div>
  </div>`;
    el("ggm-t-bk").onclick = () => navBack(renderTactics);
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
    el("ggm-tactic-start").onclick = () => { if (CG.online) onlineMarkReady(); else startMatch(CG.level); };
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
    /* الخطة بتتطبّق دايمًا: اللي يعرف يلعب المركز بياخده، والباقي بيتحط في أقرب خط.
       اللي مش في مركزه بيظهر بعلامته (slotRoleState)، والتنبيه بيقول المراكز الناقصة. */
    let aligned = null;
    try { aligned = alignTeamToFormation(team.slice(), formationId); } catch (error) { aligned = null; }
    if (!Array.isArray(aligned) || aligned.length !== team.length) aligned = team.map(() => null);
    const roles = formationRoleSlots(formationId), groups = formationSlots(formationId);
    const used = new Set(aligned.filter(Boolean).map(player => player.n));
    const rest = team.filter(player => player && !used.has(player.n));
    const LINE_IDX = { G: 0, D: 1, M: 2, F: 3 };
    const gap = (player, group) => {
      const own = playerGroups(player).map(g => LINE_IDX[g]).filter(v => v !== undefined);
      const want = LINE_IDX[group];
      let d = own.length ? Math.min(...own.map(v => Math.abs(v - want))) : 2;
      if (own.length === 1 && own[0] === 0 && want !== 0) d += 10;   /* الحارس مش بيلعب في الملعب إلا لو مفيش غيره */
      if (want === 0 && !own.includes(0)) d += 10;                    /* وماحدش غير الحارس يقف في المرمى إلا لو مفيش */
      return d;
    };
    const missing = [];
    aligned = aligned.map((player, index) => {
      if (player) return player;
      let best = -1, bestKey = Infinity;
      rest.forEach((cand, i) => {
        const key = gap(cand, groups[index]) * 1000 - cand.r;
        if (key < bestKey) { bestKey = key; best = i; }
      });
      if (best < 0) return null;
      const picked = rest.splice(best, 1)[0];
      missing.push(roles[index]);
      return picked;
    });
    if (aligned.some(player => !player)) return toast("مش قادر أرتّب التشكيلة على الخطة دي");
    /* الاحتياطي بيكمّل الناقص: لو مركز في الخطة الجديدة اللاعب فيه مش مركزه، بنجيب أحسن بديل
       بيلعب المركز ده من الدكة، واللاعب اللي خرج بيقعد مكانه في الدكة. */
    const bench = CG.benchSlots.slice();
    const swapped = [];
    const rank = state => (state === "out" ? 0 : state === "group" ? 1 : 2);
    aligned.map((player, index) => index).sort((x, y) => rank(slotRoleState(aligned[x], roles[x])) - rank(slotRoleState(aligned[y], roles[y]))).forEach(index => {
      const cur = aligned[index];
      const curState = slotRoleState(cur, roles[index]);
      if (curState === "main" || curState === "alt") return;
      let best = -1, bestScore = slotEffectiveRating(cur, roles[index], groups[index]);
      bench.forEach((cand, i) => {
        if (!cand) return;
        const st = slotRoleState(cand, roles[index]);
        if (st === "out") return;
        const score = slotEffectiveRating(cand, roles[index], groups[index]);
        if (st === "main" || st === "alt" || curState === "out") { if (score > bestScore) { bestScore = score; best = i; } }
      });
      if (best < 0) return;
      const incoming = bench[best];
      bench[best] = cur;
      aligned[index] = incoming;
      swapped.push({ inn: incoming.n, out: cur.n });
      const mi = missing.indexOf(roles[index]);
      if (slotRoleState(incoming, roles[index]) !== "group" && mi >= 0) missing.splice(mi, 1);
    });
    CG.benchSlots = bench;
    CG.benchNames = bench.map(player => (player ? player.n : null));
    CG.formation = formationId;
    CG.slots = formationSlots(formationId);
    CG.players = aligned;
    CG.names = aligned.map(player => (player ? player.n : null));
    CG.tactics.spots = {};
    refreshTacticsView();
    if (swapped.length && !missing.length) toast("الخطة اتطبّقت، وجبت من الدكة: " + swapped.map(item => item.inn).join("، "));
    else if (missing.length) toast((swapped.length ? "جبت من الدكة " + swapped.length + " و" : "") + "الخطة اتطبّقت. ناقص لاعبين في: " + Array.from(new Set(missing)).map(role => POS_NAME[role] || role).join("، "));
  }

  /* ---------- الملعب: كل لاعب في مكانه ودوره على الكارت ---------- */
  const PITCH_Y = { G: 91, D: 68, M: 45, F: 19 };
  /* مكان الكارت على الملعب بيتحدد من دوره الفعلي (أو الدور اللي اختاره) مش من ترتيب الأساسيين */
  
  const ROLE_CODE_DEPTH = { gk: 93, sweeper: 90, cb: 71, fb: 68, afb: 63, cdm: 57, cm: 46, cam: 29, st: 13, w: 20, cf: 17 };
  
  const SIDE_OF_ROLE = { LB: -1, LM: -1, LW: -1, RB: 1, RM: 1, RW: 1 };
  
  

  /* ---------- مكان حر على الملعب ----------
     كل لاعب ليه بقعة (x,y) على الملعب. الحركة مسموحة في شريط منطقته بس:
     الحراس تحت، الدفاع 58-80، الوسط 32-56، الهجوم 8-30. لو اللاعب ليه مركز بديل
     في خط تاني، شريطته بتتوسّع له. */
  

  

  /* خريطة المناطق زي الصورة المرجعية: كل مربع مركز واحد، والمربع اللي اللاعب واقف فيه
     هو مركزه. لو المربع ده مش مركزه الأساسي بس من مراكزه البديلة، بيبقى مركزه الأساسي. */
  

  

  

  

  

  

  

  

  /* نفس شكل التشكيلة بالظبط: صفوف الخطة زي شاشة التشكيلة (هجوم، وسط، دفاع، حارس) */
  

  /* مكان الكارت الافتراضي: من مركز الدور نفسه (نفس خريطة المناطق فوق)،
     مش من ترتيب صفوف الخطة. كده أي خطة — حتى اللي فيها أكتر من صف في نفس الخط
     زي ٣-١-٤-٢ — بتطلع بشكل سليم، ومفيش كروت فوق بعض ولا لاعب واقف بين الخطوط. */
  

  

  

  

  

  /* مقاعد البدلاء بنفس شكل شاشة تشكيلتي بالظبط: نفس الكروت ونفس الخانات */
  

  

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

  

  

  /* أي لاعب في أي خانة — نفس قاعدة شاشة التشكيلة. دي بقت للتنبيه بس (الحلقة الخضرا) */
  

  

  /* لون الخانة وقت السحب: أخضر لو مركز اللاعب الأساسي أو البديل، أحمر لو هيتخصم منه */
  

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
      highlight: (source, target) => {
        const player = coachLineupPlayer(source);
        return !!player && coachPlayerSuitsSlot(player, target);
      },
      tone: coachLineupTone,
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
      /* الكارت بيتحط في أي مكان على الملعب، من غير حدود خط (خصم المركز بيتحسب من خانة التشكيلة زي ما هو) */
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
    if (formationBox) { formationBox.dir = "ltr"; formationBox.textContent = formationLabel(); }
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

  window.ggCoach = { open: screenCoachHome, home: screenCoachHome, start: startMatch, state: CG, onNet: onlineOnNet, onNetClosed: onlineOnClosed, lobby: onlineQuick, linked: onlineLinked };
})();

