/* ================= SCREENS · 05a-home.js ================= */
/* ================= SCREENS ================= */
    const HP_ICONS = {
      ball: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8l3.5 2.5-1.3 4h-4.4l-1.3-4z"/><path d="M12 3v5M15.5 10.5L20 9M14.2 14.5l2.8 3.6M9.8 14.5L7 18.1M8.5 10.5L4 9"/></svg>',
      news: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h12v14H4z"/><path d="M16 9h3.5v8.5A1.5 1.5 0 0 1 18 19H4"/><path d="M7 8.5h6M7 12h6M7 15.5h4"/></svg>',
      bell: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15z"/><path d="M10 21h4"/></svg>',
      gift: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="8" width="17" height="4"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8C9 8 7.5 6.5 8.2 5.2 9.2 3.6 12 5.2 12 8zM12 8c3 0 4.5-1.5 3.8-2.8C14.8 3.6 12 5.2 12 8z"/></svg>',
      play: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M15.5 5.5v13a1 1 0 01-1.6.8l-8-6.5a1 1 0 010-1.6l8-6.5a1 1 0 011.6.8z"/></svg>',
      crown: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg>',
      cart: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2.5l2 11h10l2-8H7"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/></svg>',
      pack: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4v10l-8 4-8-4V7z"/><path d="M4 7l8 4 8-4M12 11v10"/></svg>',
      history: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7L4 9"/><path d="M4 4v5h5M12 8v4l3 2"/></svg>',
      how: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2M12 17h.01"/></svg>',
      trash: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
      warn: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>',
      users: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M17 14c2.6 0 4 2 4 5"/></svg>',
      chev: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
      check: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.6l5 5 10-11.2"/></svg>'
    };

    const HP_CSS = `#app .start-screen.hp3 { display: flex; flex-direction: column; gap: 0; padding: 0 12px; margin-top: calc(-14px - var(--sat, 0px)); min-height: calc(100dvh - var(--sab, 0px) - 96px); max-height: calc(100dvh - var(--sab, 0px) - 96px); background: radial-gradient(130% 55% at 50% 0%, #0f3f28 0%, #082017 48%, #04110b 100%) }
body:not(.gg-bar-on) #app .start-screen.hp3 { min-height: calc(100dvh - var(--sab, 0px) - 12px); max-height: calc(100dvh - var(--sab, 0px) - 12px) }
#app .hp3 { --hp-ol: 48px; --gold-a: #ffe9a8; --gold-b: #f5c451; --gold-c: #c98a14; --gold-d: #8a5a09; --cream: #fff4d6 }
#app .hp3-hero { position: relative; flex: 0 0 auto; min-height: 0; height: auto; padding-top: calc(var(--sat, 0px) + 6px); margin-right: calc(-28px - var(--sar, 0px)); margin-left: calc(-28px - var(--sal, 0px)); background: transparent }
#app .hp3-top { position: relative; left: 0; right: 0; top: auto; z-index: 3; display: flex; align-items: center; gap: 6px; padding: 12px 12px 0 }
#app .hp3-user { display: flex; flex-direction: row-reverse; justify-content: flex-start; align-items: center; gap: 7px; min-width: 0; flex: 1 1 auto; padding: 0; border: 0; background: none; color: inherit; text-align: left; -webkit-tap-highlight-color: transparent }
#app .hp3-user:active { transform: scale(.985) }
#app .hp3-ava { position: relative; flex: none; width: 44px; height: 44px; border-radius: 50%; padding: 2px; background: conic-gradient(from 200deg, #8a5a09, #ffe9a8 18%, #c98a14 42%, #ffe9a8 62%, #8a5a09 82%, #ffe9a8); box-shadow: 0 4px 14px rgba(0,0,0,.6), 0 0 14px rgba(245,196,81,.3) }
#app .hp3-ava img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; border: 1.5px solid #06180f }
#app .hp3-crown { position: absolute; top: -6px; left: 50%; transform: translateX(-50%); width: 13px; height: 13px; color: var(--gold-a); filter: drop-shadow(0 1px 2px rgba(0,0,0,.9)) }
#app .hp3-user-tx { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; min-width: 0; max-width: 100%; flex: 0 1 auto }
#app .hp3-user-tx b { font: 900 13px/1.1 Cairo, sans-serif; color: #fff; text-shadow: 0 2px 6px rgba(0,0,0,.95); white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
#app .hp3-user-tx small { font: 700 9px/1 Cairo, sans-serif; color: #d8ecdf; text-shadow: 0 1px 3px rgba(0,0,0,.95); white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
#app .hp3-user-tx small i { font-style: normal; color: var(--gold-a); font-weight: 900 }
#app .hp3-bar { display: block; height: 4px; border-radius: 3px; background: rgba(2,14,9,.9); box-shadow: inset 0 0 0 1px rgba(245,196,81,.3); overflow: hidden }
#app .hp3-bar i { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #c98a14, #ffe9a8 55%, #f5c451); box-shadow: 0 0 8px rgba(245,196,81,.7) }
#app .hp3-cur { display: flex; align-items: center; gap: 6px; flex: none; padding: 3px 4px 3px 3px; border-radius: 999px; border: 1px solid rgba(214,182,74,.45); background: linear-gradient(180deg, rgba(10,16,8,.94), rgba(4,10,6,.96)); box-shadow: 0 3px 12px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.06); direction: ltr }
#app .hp3-coin { width: 21px; height: 21px; padding: 2px; border-radius: 50%; display: grid; place-items: center; color: #8a5a09; background: radial-gradient(circle at 32% 26%, #fff3c4, #f5c451 52%, #b8800f 100%); border: 1px solid #ffe9a8; box-shadow: 0 0 9px rgba(245,196,81,.5), inset 0 0 0 1.5px rgba(138,90,9,.35) }
#app .hp3-coin svg { width: 13px; height: 13px; display: block }
#app .hp3-cur b { font: 900 12.5px/1 Cairo, sans-serif; color: #fff; letter-spacing: .2px; text-shadow: 0 1px 3px rgba(0,0,0,.8) }
#app .hp3-plus { width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid rgba(245,196,81,.75); padding: 0 0 1px; font: 900 12px/1 Cairo, sans-serif; color: #ffe9a8; background: rgba(6,14,9,.6); box-shadow: inset 0 0 6px rgba(245,196,81,.15) }
#app .hp3-actions { display: flex; align-items: center; gap: 13px; flex: none }
#app .hp3-ico { position: relative; z-index: 2; width: 25px; height: 25px; padding: 0; border: 0; background: none; display: block; line-height: 0; color: #fff3d0; filter: drop-shadow(0 2px 4px rgba(0,0,0,.95)) drop-shadow(0 0 6px rgba(0,0,0,.7)); -webkit-tap-highlight-color: transparent }
#app .hp3-ico:active { transform: scale(.92) }
#app .hp3-ico .start-icon-badge { position: absolute; top: -5px; left: -6px; right: auto; min-width: 10px; height: 10px; padding: 0 2px; border-radius: 5px; background: linear-gradient(135deg, #ff5a4d, #d02318); color: #fff; font: 900 7px/10px Cairo, sans-serif; text-align: center; border: 1px solid #06180f; box-shadow: 0 0 6px rgba(255,90,77,.55) }
#app .hp3-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; margin-top: 12px; margin-bottom: 0; position: relative; z-index: 2 }
#app .hp3-card { position: relative; display: block; aspect-ratio: 1.45; padding: 0; border: 0; background: none; border-radius: 14px; -webkit-tap-highlight-color: transparent; transition: transform .12s; filter: drop-shadow(0 3px 4px rgba(0,0,0,.45)) }
#app .hp3-card:active { transform: scale(.97) }
#app .hp3-card img { display: block; width: 100%; height: 100%; object-fit: fill; border-radius: 14px }
#app .hp3-dcard { display: block; width: 100%; margin-top: 14px; padding: 0; border: 0; border-radius: 14px; background: none; -webkit-tap-highlight-color: transparent; transition: transform .12s; filter: drop-shadow(0 3px 4px rgba(0,0,0,.45)) }
#app .hp3-dcard:active { transform: scale(.985) }
#app .hp3-dcard img { display: block; width: 100%; height: auto; border-radius: 14px }
#app .hp3-drow { display: flex; gap: 10px; margin-top: 14px; margin-bottom: 4px }
#app .hp3-reward { flex: 1.7; display: flex; flex-direction: column; align-items: stretch; justify-content: space-between; gap: 4px; height: 88px; padding: 8px 9px 9px; border-radius: 14px; border: 1px solid rgba(245,196,81,.46); background: linear-gradient(160deg, rgba(11,33,30,.96), rgba(3,11,9,.98)); box-shadow: 0 3px 6px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.06); -webkit-tap-highlight-color: transparent }
#app .hp3-reward:active { transform: scale(.985) }
#app .hp3-gift { flex: none; width: 44px; height: 44px; object-fit: contain; filter: drop-shadow(0 3px 8px rgba(245,196,81,.3)); -webkit-mask-image: radial-gradient(closest-side, #000 72%, rgba(0,0,0,.35) 88%, transparent 100%); mask-image: radial-gradient(closest-side, #000 72%, rgba(0,0,0,.35) 88%, transparent 100%) }
#app .hp3-rw-t { font: 800 10px/1.1 Cairo, sans-serif; color: #fff6dd; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
#app .hp3-rw-b { display: flex; align-items: center; gap: 7px; flex: 1; min-height: 0 }
#app .hp3-rw-col { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 6px }
#app .hp3-rw-l { display: flex; align-items: center; gap: 5px; font: 800 9.4px/1 Cairo, sans-serif; color: #fff6dd; white-space: nowrap; overflow: hidden }
#app .hp3-rw-ok { flex: none; width: 17px; height: 17px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: #fff; background: radial-gradient(circle at 35% 28%, #3ee06f, #0aab34 62%, #077a24); box-shadow: 0 1px 3px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.35) }
#app .hp3-rw-ok svg { width: 10px; height: 10px; display: block }
#app .hp3-rw-a { font: 700 8.6px/1 Cairo, sans-serif; color: #cfc094 }
#app .hp3-claim { display: block; width: 100%; text-align: center; padding: 7px 0 6px; border-radius: 999px; font: 800 9.6px/1 Cairo, sans-serif; color: #2a1a02; background: linear-gradient(180deg, #ffe9a8, #f5c451 55%, #c98a14); box-shadow: 0 2px 8px rgba(245,196,81,.35), inset 0 1px 0 rgba(255,255,255,.6) }
#app .hp3-claim.is-done { color: #dcdcdc; background: linear-gradient(180deg, #464649, #26262a); box-shadow: inset 0 0 0 1px rgba(255,255,255,.2) }
#app .hp3-friends { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; height: 88px; padding: 0; border-radius: 14px; border: 1px solid rgba(245,196,81,.46); background: linear-gradient(150deg, rgba(24,52,36,.95), rgba(6,19,13,.97)); box-shadow: 0 3px 6px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.07); -webkit-tap-highlight-color: transparent }
#app .hp3-friends:active { transform: scale(.985) }
#app .hp3-friends-ic { width: 19px; height: 19px; color: var(--gold-a) }
#app .hp3-friends-t { font: 800 9px/1 Cairo, sans-serif; color: #fff6dd }
#app .hp3-chal { position: relative; overflow: hidden; background-image: url(assets/home/tile-challenges.webp); background-size: cover; background-position: 50% 46%; background-repeat: no-repeat }
#app .hp3-chal::after { content: ""; position: absolute; inset: auto 0 0 0; height: 74%; background: linear-gradient(180deg, rgba(2,9,6,0) 0%, rgba(2,9,6,.72) 42%, rgba(2,9,6,.97) 100%); pointer-events: none }
#app .hp3-chal-t { position: absolute; left: 6px; right: 6px; bottom: 18px; z-index: 2; text-align: center; font: 800 10px/1 Cairo, sans-serif; color: #fff6dd; text-shadow: 0 1px 4px rgba(0,0,0,.98), 0 0 12px rgba(0,0,0,.8) }
#app .hp3-fi-wrap { width: 24px; height: 24px; display: grid; place-items: center }
#app .hp3-fi { width: 24px; height: 24px; object-fit: contain; filter: drop-shadow(0 0 6px rgba(245,196,81,.45)) }
#app .asset-slot { margin-top: 10px }
@media (max-width: 384px) {
  #app .hp3 { --hp-ol: 48px }
  #app .hp3-grid { gap: 14px }
  #app .hp3-top { gap: 5px; padding: 10px 10px 0 }
  #app .hp3-user-tx b { font-size: 12px }
  #app .hp3-user-tx small { font-size: 8.2px }
  #app .hp3-ava { width: 40px; height: 40px }
  #app .hp3-ico { width: 27px; height: 27px; padding: 5.5px }
  #app .hp3-actions { gap: 3px }
  #app .hp3-cur { padding: 2px 3px 2px 2px; gap: 5px }
  #app .hp3-cur b { font-size: 11.5px }
  #app .hp3-coin { width: 19px; height: 19px }
  #app .hp3-plus { width: 16px; height: 16px; font-size: 11px }
}
@media (max-height: 745px) {
  #app .hp3 { --hp-ol: 40px }
  #app .hp3-grid { gap: 8px }
  #app .hp3-reward, #app .hp3-friends { height: 76px }
}
@media (min-width: 420px) {
  #app .hp3 { --hp-ol: 52px }
  #app .hp3-grid { gap: 13px }
  #app .hp3-reward, #app .hp3-friends { height: 94px }
}

/* إعدادات اللعبة جوّه شاشة الحساب */
#app .hp-account-actions { margin-top: 16px; display: grid; gap: 8px }
#app .hp-account-actions .hp-aa-title { padding: 2px 4px; color: #9fb8ab; font-size: 12px; font-weight: 900 }
#app .hp-account-actions button { display: flex; align-items: center; gap: 10px; padding: 13px 14px; border-radius: 14px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.05); color: #eafff6; font: 900 13.5px/1.2 Cairo, sans-serif; text-align: right; cursor: pointer }
#app .hp-account-actions button .hp-aa-ic { width: 20px; height: 20px; flex: none; color: #7ef0b8 }
#app .hp-account-actions #hp-aa-reset { color: #fb7185; border-color: rgba(251,113,133,.3) }
#app .hp-account-actions #hp-aa-reset .hp-aa-ic { color: #fb7185 }
`;
    function hpInjectStyle() {
      let st = document.getElementById("gg-home-pro");
      if (!st) { st = document.createElement("style"); st.id = "gg-home-pro"; document.head.appendChild(st); }
      st.textContent = HP_CSS;
    }


    /* ===== الرئيسية: بيانات كارت المكافأة اليومية ===== */
    function dailyClaimedToday() {
      try {
        const raw = localStorage.getItem("gg_daily_v1");
        if (!raw) return false;
        const d = JSON.parse(raw);
        const day = new Date().toDateString();
        return !!(d && (d.lastClaim === day || d.day === day || d.date === day));
      } catch (_) { return false; }
    }
    function dailyDayNumber() {
      try {
        const d = JSON.parse(localStorage.getItem("gg_daily_v1") || "{}");
        const n = Number(d && (d.streak || d.day || d.count));
        if (n > 0) return n;
      } catch (_) { }
      return 1;
    }

    function resetGameData() {
      if (document.querySelector("[data-reset-modal]")) return;
      const ov = document.createElement("div");
      ov.className = "pick-overlay sale-overlay";
      ov.setAttribute("data-reset-modal", "");
      ov.innerHTML = `<div class="pick-dialog hp-modal" role="dialog" aria-modal="true" aria-labelledby="hp-reset-t">
        <div class="hp-modal-ic">${HP_ICONS.warn}</div>
        <h2 id="hp-reset-t">مسح بيانات اللعبة من الجهاز؟</h2>
        <p class="note">هيمسح الرصيد والتشكيلة والتقدم والهدايا وسجل المباريات المحفوظين على الجهاز الحالي. المسح نهائي ومش هتقدر ترجع البيانات.</p>
        <div class="hp-modal-btns"><button type="button" class="hp-m-cancel">إلغاء</button><button type="button" class="hp-m-ok">امسح بيانات الجهاز</button></div>
      </div>`;
      document.body.appendChild(ov);
      ov.querySelector(".hp-m-cancel").onclick = () => ov.remove();
      ov.onclick = e => { if (e.target === ov) ov.remove(); };
      ov.querySelector(".hp-m-ok").onclick = () => { ov.remove(); doResetGameData(); };
    }

    function doResetGameData() {
      cancelGameTimers();
      killNet();
      resetOpponent();
      try {
        localStorage.removeItem(GUEST_PROGRESS_KEY);
        localStorage.removeItem(PACK_CHANCES_KEY);
        localStorage.removeItem(STAR_KEEPER_CUP_WON_KEY);
        localStorage.removeItem(STAR_KEEPER_CUP_OPENING_GRANTED_KEY);
        localStorage.removeItem(STAR_KEEPER_PACK_KEY);
        localStorage.removeItem(STAR_KEEPER_PACK_OPENED_KEY);
        localStorage.removeItem(STAR_KEEPER_PACK_WINNER_KEY);
        localStorage.removeItem(STAR_KEEPER_FREE_OPENING_KEY);
        localStorage.removeItem(STAR_KEEPER_WON_PLAYERS_KEY);
        localStorage.removeItem(STAR_KEEPER_PENDING_PLAYERS_KEY);
        localStorage.removeItem(STAR_KEEPER_TOURNAMENT_KEY);
        localStorage.removeItem(CENTER_BACKS_TOURNAMENT_KEY);
        localStorage.removeItem(CENTER_BACKS_CUP_WON_KEY);
        localStorage.removeItem(CENTER_BACKS_CUP_OPENING_GRANTED_KEY);
        localStorage.removeItem(CENTER_BACKS_FREE_OPENING_KEY);
        localStorage.removeItem(TOURNAMENT_GIFTS_KEY);
        localStorage.removeItem(PACK_START_GIFTS_KEY);
        localStorage.removeItem(PACK_ROSTER_KEY);
        localStorage.removeItem(PACK_CLAIMS_KEY);
        localStorage.removeItem(PACK_PENDING_KEY);
        localStorage.removeItem("gg_muted");
        /* امسح أي مفتاح تاني للعبة (الهدايا، اليومية، الإشعارات...) */
        Object.keys(localStorage).filter(k => k.indexOf("gg_") === 0).forEach(k => localStorage.removeItem(k));
        ["gg_daily_v1", "gg_weekly_v1", "gg_starter_gifts_v1", "gg_notifications_v1"].forEach(k => localStorage.removeItem(k));

      } catch (error) {
        console.error("Could not clear saved game data.", error);
        toast("تعذر مسح البيانات من هذا الجهاز");
        return;
      }
      guestProgress = emptyGuestProgress();
      freePackChances = 0;
      Object.keys(tournamentFlags).forEach(eventId => { tournamentFlags[eventId] = { won: false, granted: false } });
      Object.keys(savedTournamentStates).forEach(eventId => { delete savedTournamentStates[eventId] });
      starKeeperPack = null;
      starKeeperPackOpened = false;
      starKeeperPackWinner = null;
      starKeeperWonPlayers = [];
      starKeeperPendingPlayers = [];
      packRoster = {};
      packClaims = {};
      packPending = [];
      try {
        /* أول فتحتين مش بيتعلّموا هنا: بعد الريفريش بيدخلوا هديتين في صندوق الهدايا */
        localStorage.setItem(STAR_KEEPER_CUP_OPENING_GRANTED_KEY, "false");
        localStorage.setItem(CENTER_BACKS_CUP_OPENING_GRANTED_KEY, "false");
      } catch (_) { }
      savePackChances();
      activeTournament = tournamentTeam = tournamentResult = null;
      activeTournamentEvent = null;
      muted = true;
      selectedSquadSlot = null;
      showBench = false;
      selectedFormation = DEFAULT_FORMATION;
      opponentFormation = DEFAULT_FORMATION;
      if (!saveGuestProgress()) return;
      try { } catch (_) { }
      /* إعادة تحميل الصفحة عشان أي حالة محفوظة في الذاكرة (هدايا، يومية، إشعارات) تتصفّر */
      window.location.reload();
    }

    function hpDailyMarkup(info) {
      const claimed = !!info && !info.pending && info.canClaim === false;
      const reward = info?.reward ?? 20000;
      return `<span class="hp3-rw-l">${claimed ? `<i class="hp3-rw-ok">${HP_ICONS.check}</i>` : ""}<span>يوم ${info?.nextStreak || 1}</span><span class="hp3-rw-a">+${formatCoins(reward)}</span></span>
        <span class="hp3-claim${claimed ? " is-done" : ""}">${claimed ? "تم الاستلام" : "استلم"}</span>`;
    }
    function hpRefreshDailyCard() {
      const card = document.querySelector("#hp-daily .hp3-rw-col");
      if (card) card.innerHTML = hpDailyMarkup(window.GGDaily?.info?.());
    }

    function screenHome() {
      gameLive = false;
      cancelGameTimers(); killNet();
      selectedSquadSlot = null;
      _navStack = [screenHome];
      _navKeys = [screenHome];
      history.replaceState({}, "");
      const homeClub = guestProgress.club;
      const homeStarters = homeClub && Array.isArray(homeClub.starters)
        ? homeClub.starters.map(name => name && findPlayer(name)).filter(Boolean)
        : [];
      const homeCoach = homeClub && COACHES.find(coach => coach.n === homeClub.coach);
      const homeBaseRating = homeStarters.length === 11
        ? Math.round(homeStarters.reduce((sum, player) => sum + player.r, 0) / homeStarters.length)
        : null;
      /* نفس رقم شاشة التشكيلة: تقييم كل لاعب في مكانه بعد خصم خارج المركز، بدل المتوسط العادي */
      const homeExact = homeStarters.length === 11 && homeClub && window.ggLineupExact ? window.ggLineupExact(homeStarters, homeClub.formation, homeCoach) : null;
      const homeRating = homeBaseRating === null ? "—" : homeExact ? homeExact.raw.toFixed(1) : homeCoach ? coachAdjustedPower(homeBaseRating, homeCoach) : homeBaseRating;
      const homeCost = homeExact && homeExact.cost >= 0.05 ? homeExact.cost.toFixed(1) : "";
      let homeStoreCount = 0;
      try { const st = loadClubStore(); homeStoreCount = Array.isArray(st) ? st.length : 0; } catch (_) { homeStoreCount = 0; }
      const homeBenchCount = homeClub && Array.isArray(homeClub.bench) ? homeClub.bench.filter(Boolean).length : 0;
      const ownedCount = homeStarters.length + homeBenchCount + homeStoreCount;
      hpInjectStyle();
      const hpName = (guestProgress && guestProgress.name) || (homeClub && (homeClub.name || homeClub.club)) || "لاعب GG";
      const hpRating = homeRating === "—" ? 0 : Number(homeRating) || 0;
      const hpPct = Math.max(4, Math.min(100, Math.round(hpRating)));
      /* الديفيجن الحالي من نظام الليج (ديفيجن 10 → 1) */
      let hpDiv = 0;
      try {
        const lgState = window.ggLeague && typeof window.ggLeague.load === "function" ? window.ggLeague.load() : null;
        const lgOff = lgState && lgState.off;
        if (lgOff && Number.isFinite(Number(lgOff.division))) hpDiv = Number(lgOff.division);
      } catch (_) { hpDiv = 0; }
      /* مكافأة الدخول اليومي: نفس نظام الهدية اليومية (GGDaily) — 7 أيام وبتتستلم مرة في اليوم */
      let hpDaily = null;
      try { hpDaily = window.GGDaily && typeof window.GGDaily.info === "function" ? window.GGDaily.info() : null; } catch (_) { hpDaily = null; }
      app.innerHTML = `
  <main class="start-screen hp3" aria-label="شاشة بداية GG">
    <section class="hp3-hero" aria-label="ابدأ رحلتك الكروية">
      <header class="hp3-top">
        <div class="hp3-actions">
          <button type="button" class="hp3-ico" id="home-news" aria-label="الأخبار">${HP_ICONS.news}</button>
          <button type="button" class="hp3-ico" id="home-notifs" aria-label="الإشعارات">${HP_ICONS.bell}<span class="start-icon-badge" hidden></span></button>
          <button type="button" class="hp3-ico" id="home-gifts" aria-label="الهدايا">${HP_ICONS.gift}<span class="start-icon-badge" hidden></span></button>
        </div>
        <div class="hp3-cur"><span class="hp3-coin" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4.4l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.7l5-.7z"/></svg></span><b>${formatCoins(guestProgress.coins)}</b><button type="button" class="hp3-plus" id="home-topup" aria-label="زود كوينز">+</button></div>
        <button class="hp3-user" id="home-account" type="button" aria-label="حسابي">
          <span class="hp3-ava"><img src="assets/icon-512.png" alt=""><span class="hp3-crown">${HP_ICONS.crown}</span></span>
          <span class="hp3-user-tx">
            <b>${esc(hpName)}</b>
            <small>التقييم <i>${homeRating}</i>${hpDiv ? ` · ديفيجن ${hpDiv}` : ""}</small>
            <span class="hp3-bar"><i style="width:${hpPct}%"></i></span>
          </span>
        </button>
      </header>
    </section>
    <section class="hp3-grid" aria-label="أوضاع اللعب">
      <button class="hp3-card" id="hp-mode-draft" type="button" aria-label="دريفت">
        <img src="assets/home/card-draft.webp" alt="دريفت">
      </button>
      <button class="hp3-card" id="hp-mode-online" type="button" aria-label="المباريات أونلاين">
        <img src="assets/home/card-online.webp" alt="المباريات أونلاين">
      </button>
      <button class="hp3-card" id="hp-mode-season" type="button" aria-label="الموسم">
        <img src="assets/home/card-season.webp" alt="الموسم">
      </button>
      <button class="hp3-card" id="hp-mode-events" type="button" aria-label="الفعاليات الخاصة">
        <img src="assets/home/card-events.webp" alt="الفعاليات الخاصة">
      </button>
      <button class="hp3-card" id="hp-mode-market" type="button" aria-label="السوق">
        <img src="assets/home/card-market.webp" alt="السوق">
      </button>
      <button class="hp3-card" id="hp-mode-clubs" type="button" aria-label="الأندية">
        <img src="assets/home/card-clubs.webp" alt="الأندية">
      </button>
    </section>
    <div class="hp3-drow">
      <button class="hp3-friends hp3-chal" id="hp-mode-daily" type="button" aria-label="التحديات اليومية">
        <span class="hp3-chal-t">التحديات</span>
      </button>
      <button class="hp3-reward" id="hp-daily" type="button">
        <b class="hp3-rw-t">مكافأة الدخول اليومي</b>
        <span class="hp3-rw-b">
          <span class="hp3-rw-col">
            ${hpDailyMarkup(hpDaily)}
          </span>
          <img class="hp3-gift" src="assets/home/gift.webp" alt="">
        </span>
      </button>
      <button class="hp3-friends" id="hp-friends" type="button">
        <span class="hp3-friends-ic hp3-fi-wrap"><img class="hp3-fi" src="assets/home/icon-friends.webp" alt=""></span>
        <span class="hp3-friends-t">الأصدقاء</span>
      </button>
    </div>
    <div class="asset-slot" id="asset-slot"></div>
  </main>`;
      const hpOn = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
      hpOn("home-account", () => { if (window.ggCloud && typeof window.ggCloud.open === "function") window.ggCloud.open(); });
      hpOn("home-topup", (e) => { e.stopPropagation(); if (typeof window.screenTopup === "function") window.screenTopup(); });
      hpOn("home-news", () => { buzz(8); if (typeof window.screenNews === "function") window.screenNews(); else if (typeof toast === "function") toast("شاشة الأخبار مش متاحة"); });
      hpOn("home-notifs", () => { if (typeof window.ggOpenNotifications === "function") window.ggOpenNotifications(); });
      hpOn("home-gifts", () => { if (typeof window.ggOpenGifts === "function") window.ggOpenGifts(); });
      hpOn("hp-daily", () => {
        if (window.GGDaily && typeof window.GGDaily.claim === "function") window.GGDaily.claim();
        else if (typeof toast === "function") toast("الهدية اليومية مش جاهزة دلوقتي");
      });
      hpOn("hp-friends", () => { buzz(8); if (typeof window.screenFriends === "function") window.screenFriends(); else if (typeof toast === "function") toast("شاشة الأصدقاء مش متاحة"); });
      hpOn("hp-mode-draft", () => { buzz(8); if (typeof screenDraftModes === "function") screenDraftModes(); });
      hpOn("hp-mode-online", () => { buzz(8); if (typeof screenModes === "function") screenModes(); });
      hpOn("hp-mode-season", () => { buzz(8); if (window.ggLeague && typeof window.ggLeague.open === "function") window.ggLeague.open("off"); });
      hpOn("hp-mode-events", () => { buzz(8); if (typeof screenEvents === "function") screenEvents(); });
      hpOn("hp-mode-market", () => { buzz(8); openMarket("ALL", null, "home"); });
      hpOn("hp-mode-clubs", () => { buzz(8); if (typeof screenMyTeam === "function") screenMyTeam(); });
      /* التحديات اليومية: لسه مش موجودة في اللعبة — بنقول للاعب إنها جاية */
      hpOn("hp-mode-daily", () => { buzz(8); if (window.GGGuess && typeof window.GGGuess.open === "function") window.GGGuess.open(); else if (typeof toast === "function") toast("التحديات اليومية جاية قريبًا"); });
      if (typeof window.renderAssetPanel === "function") window.renderAssetPanel();
      hpMountAccountActions();
      window.GGDaily?.refresh?.(hpRefreshDailyCard);
      showWelcomeGuide();
    }


    /* ===== إعدادات اللعبة جوّه شاشة الحساب (أيقونة الشخص) ===== */
    function hpMountAccountActions() {
      const host = document.getElementById("app");
      if (!host) return;
      const mount = () => {
        if (!document.getElementById("ggc-back")) return;
        if (host.querySelector(".hp-account-actions")) return;
        const box = document.createElement("div");
        box.className = "hp-account-actions";
        box.innerHTML = `<div class="hp-aa-title">إعدادات اللعبة</div>
          <button type="button" id="hp-aa-record"><span class="hp-aa-ic">${HP_ICONS.history}</span>سجل المباريات</button>
          <button type="button" id="hp-aa-how"><span class="hp-aa-ic">${HP_ICONS.how}</span>طريقة اللعب</button>
          <button type="button" id="hp-aa-reset"><span class="hp-aa-ic">${HP_ICONS.trash}</span>مسح البيانات</button>`;
        host.appendChild(box);
        /* آخر حاجة في الشاشة: لينك التواصل، صغير على الشمال، شكل لينك مش عنوان */
        if (!host.querySelector(".ggc-contact-link")) {
          const link = document.createElement("button");
          link.type = "button";
          link.className = "ggc-contact-link";
          link.id = "ggc-contact";
          link.dir = "ltr";
          link.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"></rect><path d="M3.5 7.5 12 13l8.5-5.5"></path></svg><span>تواصل معنا</span>';
          link.onclick = () => { if (window.ggCloud && typeof window.ggCloud.contact === "function") window.ggCloud.contact(); };
          host.appendChild(link);
        }
        box.querySelector("#hp-aa-record").onclick = screenRecord;
        box.querySelector("#hp-aa-how").onclick = screenHow;
        box.querySelector("#hp-aa-reset").onclick = resetGameData;
      };
      if (!window.__hpAccountObserver) {
        const obs = new MutationObserver(mount);
        obs.observe(host, { childList: true });
        window.__hpAccountObserver = obs;
      }
      mount();
    }

    function showWelcomeGuide() {
      const key = "gg_welcome_seen";
      let seen = false;
      try { seen = localStorage.getItem(key) === "1"; } catch (_) {}
      if (seen) return;
      setTimeout(() => {
        if (document.querySelector("[data-welcome-guide]") || document.querySelector("[data-asset-prompt]")) return;
        const overlay = document.createElement("div");
        overlay.className = "pick-overlay sale-overlay";
        overlay.setAttribute("data-welcome-guide", "");
        overlay.innerHTML = `<div class="pick-dialog welcome-dialog" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
          <span class="welcome-kicker">أهلًا بك في GG FOOTBALL</span>
          <h2 id="welcome-title">ابدأ رحلتك في 3 خطوات</h2>
          <div class="welcome-steps">
            <div class="welcome-step"><span>1</span><b>كوّن تشكيلة من 11 لاعب</b></div>
            <div class="welcome-step"><span>2</span><b>اختار مباراة عادية أو دريفت كروت</b></div>
            <div class="welcome-step"><span>3</span><b>خلّي التقييم والنتيجة يحسموا المواجهة</b></div>
          </div>
          <div class="pick-actions"><button class="btn w" id="welcome-start" type="button">فهمت، يلا نبدأ</button></div>
        </div>`;
        document.body.appendChild(overlay);
        overlay.querySelector("#welcome-start").onclick = () => {
          try { localStorage.setItem(key, "1"); } catch (_) {}
          overlay.remove();
          if (document.getElementById("asset-slot") && typeof window.assetManager === "object") {
            window.assetManager.renderPanel();
          }
        };
      }, 650);
    }

    function screenRecord() {
      _origPush(screenRecord);
      const { record, lastTeam } = guestProgress;
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">سجل مبارياتي</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="rows">
    <div class="row"><span class="n">إجمالي المباريات</span><span class="v">${record.played}</span></div>
    <div class="row"><span class="n">فوز</span><span class="v">${record.wins}</span></div>
    <div class="row"><span class="n">تعادل</span><span class="v">${record.draws}</span></div>
    <div class="row"><span class="n">خسارة</span><span class="v">${record.losses}</span></div>
    <div class="row"><span class="n">أعلى تقييم فريق</span><span class="v">${record.bestRating || "—"}</span></div>
  </div>
  ${lastTeam ? `
  ${formationHTML(lastTeamRefs(lastTeam).map(ref => findPlayer(ref)).filter(Boolean), lastTeam.formation, "آخر فريق أونلاين")}
  <div class="rows">
    <div class="row"><span class="n">المدرب</span><span class="v">${esc(lastTeam.coach)}</span></div>
    <div class="row"><span class="n">التقييم</span><span class="v">${lastTeam.rating}</span></div>
  </div>` : `<div class="rows rows-text"><div class="row"><span class="n">لسه مفيش مباريات أونلاين محفوظة على الجهاز.</span></div></div>`}
  <button class="btn w mt" id="play">العب</button>`;
      $("bk").onclick = screenHome;
      $("play").onclick = screenModes;
    }

    let marketContext = { position: "ALL", roles: [], target: null, returnTo: "home", query: "", ratingMin: "", ratingMax: "", priceMin: "", priceMax: "", filtersOpen: false, searchOpen: false };
    const MARKET_ROLE_FILTERS = [
      ["LB", "LB", "ظهير أيسر"], ["RB", "RB", "ظهير أيمن"], ["GK", "GK", "حارس مرمى"],
      ["CB", "CB", "قلب دفاع"], ["CDM", "CDM", "وسط دفاعي"], ["CM", "CM", "وسط"],
      ["CAM", "CAM", "وسط هجومي"], ["RM", "RM", "وسط أيمن"], ["LM", "LM", "وسط أيسر"],
      ["RW", "RW", "جناح أيمن"], ["LW", "LW", "جناح أيسر"], ["ST", "ST", "مهاجم"]
    ];
    const marketPositionMatches = (player, position, roles, target) => {
      const targetRole = target && target.kind === "player" && POSITION_GROUP[target.position] ? target.position : null;
      const inBaseGroup = position === "ALL" || playsGroup(player, position);
      return inBaseGroup && (!targetRole || playsRole(player, targetRole)) &&
        (!roles.length || roles.some(role => playsRole(player, role)));
    };
    let showBench = false;
    let selectedSquadSlot = null;
    document.addEventListener("click", event => {
      if (!(event.target instanceof Element)) return;
      const target = event.target;
      const clickedPlayerArea = target.closest("[data-squad-slot], .squad-action-panel");
      const currentSquadScreen = !!app.querySelector(".pitch") && !!$("bench-toggle");
      const clickedSquadControl = target.closest(".pitch, .squad-action-panel, #bench-toggle, .setup-confirmation, .coach-management-row");
      let rerenderSquad = false;
      if (selectedSquadSlot && !clickedPlayerArea && (currentSquadScreen || clickedSquadControl)) {
        selectedSquadSlot = null;
        rerenderSquad = true;
      }
      if (showBench && !target.closest(".bench-grid") && !target.closest("#bench-toggle")) {
        showBench = false;
        rerenderSquad = true;
      }
      if (rerenderSquad && $("bench-toggle") && app.querySelector(".pitch")) screenMyTeam();
    });
