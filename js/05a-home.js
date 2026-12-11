/* ================= SCREENS · 05a-home.js ================= */
/* ================= SCREENS ================= */
    const HP_ICONS = {
      ball: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8l3.5 2.5-1.3 4h-4.4l-1.3-4z"/><path d="M12 3v5M15.5 10.5L20 9M14.2 14.5l2.8 3.6M9.8 14.5L7 18.1M8.5 10.5L4 9"/></svg>',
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
      chev: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>'
    };

    const HP_CSS = `
#app .start-screen { gap: 12px; position: relative }
#app .start-screen .start-head { padding: 2px 0 }
#app .start-screen .start-head-icons { gap: 9px }
#app .start-screen .start-icon-btn { position: relative; width: 42px; height: 42px; padding: 9px; border-radius: 50%; color: #7ef0b8; border: 1px solid rgba(126,240,184,.22); background: linear-gradient(160deg, rgba(255,255,255,.09), rgba(255,255,255,.02)); box-shadow: 0 4px 14px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.08); backdrop-filter: blur(8px); font-size: 0; transition: transform .12s }
#app .start-screen .start-icon-btn:active { transform: scale(.92) }
#app .start-screen .start-icon-btn.is-gift { color: #ff8aa0 }
#app .start-screen .start-icon-btn .start-icon-badge { position: absolute; top: -3px; right: -3px; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 9px; background: linear-gradient(135deg,#2ee08a,#7ef0b8); color: #04150d; font-size: 10.5px; font-weight: 900; line-height: 18px; text-align: center; border: 1.5px solid #07130d }
#app .start-screen .wallet-badge.brand-wallet { display: flex; align-items: center; gap: 8px; padding: 5px 12px 5px 6px; border-radius: 999px; border: 1px solid rgba(245,196,81,.28); background: linear-gradient(160deg, rgba(245,196,81,.12), rgba(255,255,255,.02)); box-shadow: 0 4px 14px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.08); direction: ltr }
#app .start-screen .hp-coin { width: 28px; height: 28px; padding: 5px; border-radius: 50%; color: #4a2f05; background: radial-gradient(circle at 30% 25%, #ffe9a8, #f5c451 55%, #c98a14); border: 1px solid rgba(255,240,190,.7); box-shadow: 0 0 10px rgba(245,196,81,.35) }
#app .start-screen .wallet-badge b { color: #ffd97a; font-size: 14px; font-weight: 900; letter-spacing: .3px }
#app .start-screen .start-hero { min-height: 230px; border-radius: 22px; border: 1px solid rgba(126,240,184,.3); box-shadow: 0 14px 40px rgba(0,0,0,.5), inset 0 0 0 1px rgba(255,255,255,.05), inset 0 -60px 70px rgba(4,16,10,.75); justify-content: flex-end; padding: 20px 16px 26px; background-position: center 82%; background-size: 112% auto; background-repeat: no-repeat }
#app .start-screen .start-hero::before { content: ""; position: absolute; inset: 0; z-index: 0; background: radial-gradient(ellipse 60% 45% at 25% 0%, rgba(126,240,184,.20), transparent 70%), radial-gradient(ellipse 60% 45% at 75% 0%, rgba(94,234,212,.16), transparent 70%), linear-gradient(180deg, rgba(4,18,11,.34) 0%, rgba(4,18,11,.30) 30%, rgba(4,18,11,.72) 52%, rgba(4,18,11,.58) 70%, rgba(4,18,11,.86) 100%) }
#app .start-screen .start-pitch { border-color: rgba(126,240,184,.38); box-shadow: 0 0 18px rgba(46,224,138,.12) }
#app .start-screen .start-pitch::before, #app .start-screen .start-pitch::after, #app .start-screen .start-goal { border-color: rgba(126,240,184,.34) }
#app .start-screen .start-title { margin: 0; font-size: clamp(30px, 9.2vw, 38px); line-height: 1.25; font-weight: 900; letter-spacing: 0; background: linear-gradient(180deg, #fff 30%, #b8f5d6); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 3px 14px rgba(0,0,0,.7)) }
#app .start-screen .start-team-summary { position: relative; min-height: 0; padding: 12px; gap: 8px; border-radius: 20px; border: 1px solid rgba(126,240,184,.2); background: linear-gradient(160deg, rgba(20,60,40,.85), rgba(9,26,18,.92)); box-shadow: 0 8px 24px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.07) }
#app .start-screen .start-summary-title b { font-size: 16px }
#app .start-screen .start-summary-title b::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-left: 8px; border-radius: 50%; background: #2ee08a; box-shadow: 0 0 8px #2ee08a; vertical-align: middle }
#app .start-screen .start-summary-value { min-width: 58px; padding: 7px 6px; border-radius: 12px; background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.07) }
#app .start-screen .start-summary-value b { font-size: 16px }
#app .start-screen .start-summary-rating { background: rgba(245,196,81,.10); border-color: rgba(245,196,81,.3) }
#app .start-screen .start-summary-arrow { width: 16px; height: 16px; font-size: 0; color: #7ef0b8 }
#app .start-screen .start-team-row { grid-template-columns: 72px minmax(0,1fr); gap: 8px }
#app .start-screen .start-team-row .start-team-summary { padding: 10px; gap: 6px }
#app .start-screen .start-team-row .start-summary-title b { font-size: 14px }
#app .start-screen .start-team-row .start-summary-title b::before { display: none }
#app .start-screen .start-team-row .start-summary-value { min-width: 44px; padding: 6px 4px }
#app .start-screen .start-team-row .start-summary-value b { font-size: 14px }
#app .start-screen .start-club-store { border-radius: 20px; border: 1px solid rgba(126,240,184,.2); background: linear-gradient(160deg, rgba(20,60,40,.85), rgba(9,26,18,.92)); box-shadow: 0 8px 24px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.07) }
#app .start-screen .start-club-store .ics { width: 26px; height: 26px; color: #7ef0b8 }
#app .start-screen .start-club-store b { font-size: 11.5px }
#app .start-screen .start-actions { gap: 10px }
#app .start-screen .start-actions .start-play { position: relative; min-height: 64px; border-radius: 20px; font-size: 19px; border: 1px solid rgba(190,255,220,.55); background: linear-gradient(135deg,#34e896,#12a566); box-shadow: 0 10px 26px rgba(46,224,138,.28), inset 0 1px 0 rgba(255,255,255,.35); transition: transform .12s }
#app .start-screen .start-play .hp-play-ic { width: 28px; height: 28px; padding: 7px 8px 7px 6px; border-radius: 50%; background: rgba(4,21,13,.85); color: #7ef0b8; font-size: 0 }
#app .start-screen .start-pass { position: relative; min-height: 64px; border-radius: 20px; gap: 6px; color: #2a1a02; font-size: 16px; letter-spacing: 1px; border: 1px solid rgba(255,236,170,.7); background: linear-gradient(135deg,#ffd36a,#e79a1c); box-shadow: 0 10px 26px rgba(231,154,28,.25), inset 0 1px 0 rgba(255,255,255,.4); flex-direction: column }
#app .start-screen .start-pass .hp-crown { width: 16px; height: 16px; color: #5a3500 }
#app .start-screen .start-pass.ready { border-color: #fff3c4 }
#app .start-screen .start-shortcuts { gap: 10px }
#app .start-screen .start-shortcut { min-height: 54px; border-radius: 18px; gap: 10px; font-size: 15px; font-weight: 900; border: 1px solid rgba(255,255,255,.10); background: linear-gradient(160deg, rgba(255,255,255,.07), rgba(255,255,255,.02)); box-shadow: inset 0 1px 0 rgba(255,255,255,.06) }
#app .start-screen .start-shortcut:first-child { border-color: rgba(126,240,184,.25) }
#app .start-screen .start-shortcut:last-child { border-color: rgba(245,196,81,.28) }
#app .start-screen .hp-sc-ic { width: 32px; height: 32px; padding: 7px; border-radius: 11px; background: rgba(126,240,184,.12); color: #7ef0b8 }
#app .start-screen .start-shortcut:last-child .hp-sc-ic { background: rgba(245,196,81,.14); color: #f5c451 }
#app .start-screen .start-shortcut small { color: #f5c451; font-size: 15px; font-weight: 900 }
#app .start-screen .start-bottom { margin-top: auto; padding: 10px 0 2px; border-top: 1px solid rgba(255,255,255,.09); display: grid; grid-template-columns: repeat(3, 1fr); gap: 0 }
#app .start-screen .start-bottom button { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px 2px; font-size: 11px; font-weight: 800; color: #9fb8ab }
#app .start-screen .start-bottom button + button { border-right: 1px solid rgba(255,255,255,.09) }
#app .start-screen .start-bottom .hp-nav-ic { width: 20px; height: 20px }
#app .start-screen .start-bottom #reset-game-data { color: rgba(251,113,133,.9) }
.hp-modal { text-align: center; max-width: 300px; border-radius: 24px; border: 1px solid rgba(251,113,133,.35); background: linear-gradient(160deg, rgba(20,44,32,.97), rgba(8,22,15,.98)) }
.hp-modal-ic { width: 48px; height: 48px; padding: 11px; margin: 0 auto 10px; border-radius: 16px; color: #fb7185; background: rgba(251,113,133,.14); border: 1px solid rgba(251,113,133,.32) }
.hp-modal h2 { margin: 0 0 16px; font-size: 17px; font-weight: 900 }
.hp-modal-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 10px }
.hp-modal-btns button { min-height: 44px; border: 0; border-radius: 14px; font-size: 14px; font-weight: 900; color: #fff; cursor: pointer }
.hp-m-cancel { background: rgba(255,255,255,.10) }
.hp-m-ok { background: linear-gradient(135deg,#f43f5e,#be123c); box-shadow: 0 6px 18px rgba(244,63,94,.3) }

/* ===== شاشة البداية: تخطيط زي الموكاب ===== */
#app .start-screen .start-head { display: flex; align-items: center; justify-content: space-between; gap: 10px }
#app .start-screen .start-head-icons { display: flex; align-items: center; gap: 9px; flex-wrap: nowrap }
#app .start-screen .hp-stats { display: grid; grid-template-columns: 92px minmax(0,1fr); align-items: stretch; border-radius: 20px; border: 1px solid rgba(126,240,184,.2); background: linear-gradient(160deg, rgba(20,60,40,.85), rgba(9,26,18,.92)); box-shadow: 0 8px 24px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.07); overflow: hidden }
#app .start-screen .hp-stats .start-team-summary { border: 0; border-radius: 0; box-shadow: none; background: none; padding: 11px 10px; min-height: 0; gap: 5px }
#app .start-screen .hp-stats .start-summary-title { flex: 0 0 auto; min-width: 0; overflow: visible; white-space: nowrap; text-overflow: clip }
#app .start-screen .hp-stats .start-summary-value { min-width: 0; padding: 6px 5px }
#app .start-screen .hp-stats .start-summary-value b { font-size: 14.5px }
#app .start-screen .start-hero { flex: 0 0 auto; min-height: 0; height: clamp(190px, 33vh, 290px) }
#app .start-screen .hp-players { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border: 0; border-left: 1px solid rgba(255,255,255,.09); background: rgba(255,255,255,.035); color: #dff7ec; font-family: inherit; cursor: pointer }
#app .start-screen .hp-players .hp-pl-ic { width: 22px; height: 22px; color: #7ef0b8 }
#app .start-screen .hp-players b { font-size: 11.5px; font-weight: 900 }
#app .start-screen .hp-players small { font-size: 13px; font-weight: 900; color: #f5c451; line-height: 1 }
#app .start-screen { display: flex; flex-direction: column; height: 100dvh; max-height: 100dvh; overflow: hidden; box-sizing: border-box }
#app .start-screen > * { flex: 0 0 auto }
#app .start-screen .start-head { order: 0 }
#app .start-screen .hp-stats { order: 1 }
#app .start-screen .start-hero { order: 2 }
#app .start-screen .start-actions { order: 3 }
#app .start-screen .start-shortcuts { order: 4 }
#app .start-screen #asset-slot { order: 5 }
#app .start-screen #asset-slot { flex: 0 1 auto; min-height: 0 }
#app .start-screen .start-hero { flex: 1 1 auto; min-height: 96px; height: auto }
#app .start-screen .hp-stats { display: flex; align-items: center; gap: 0; width: 100%; padding: 0 10px 0 6px; border-radius: 18px; cursor: pointer;
  border: 1px solid rgba(255,255,255,.08); background: linear-gradient(165deg,#11271d,#0a1712); box-shadow: 0 14px 30px -18px rgba(0,0,0,.9), inset 0 1px 0 rgba(255,255,255,.06) }
#app .start-screen .hp-stats .hp-stat { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 11px 4px }
#app .start-screen .hp-stats .hp-stat + .hp-stat { border-right: 1px solid rgba(255,255,255,.07) }
#app .start-screen .hp-stats .hp-stat b { font: 900 15px/1 Cairo, sans-serif; color: #eafff6 }
#app .start-screen .hp-stats .hp-stat-r { font-size: 20px !important; color: #ffd97a !important }
#app .start-screen .hp-stats .hp-stat small { font: 700 9.5px/1 Cairo, sans-serif; color: #7f9b8d }
#app .start-screen .hp-stats .hp-players-chip { display: flex; align-items: center; gap: 5px; margin-right: 6px; padding: 7px 10px; border-radius: 12px; background: rgba(46,224,138,.1); border: 1px solid rgba(46,224,138,.22) }
#app .start-screen .hp-stats .hp-players-chip .hp-pl-ic { width: 17px; height: 17px; color: #7ef0b8 }
#app .start-screen .hp-stats .hp-players-chip b { font: 900 13px/1 Cairo, sans-serif; color: #9df7c6 }
#app .start-screen .hp-stats .hp-stat-go { width: 16px; height: 16px; flex: none; color: #7f9b8d }
/* الزراير بترجع لأحجامها وأبعادها الأصلية: الصورة هي اللي بتكبر بس */
#app .start-screen .start-actions .start-play, #app .start-screen .start-actions .start-pass { min-height: 64px; border-radius: 20px }
#app .start-screen .start-shortcut { min-height: 54px; border-radius: 18px }

#app .start-screen .hp-stats .start-team-row { display: flex !important; align-items: stretch !important; min-width: 0 !important; gap: 0 !important; grid-template-columns: none !important }
#app .start-screen .hp-stats .start-team-row .start-team-summary { flex: 1 1 auto !important; min-width: 0 !important }
#app .start-screen .hp-stats .start-club-store { display: none !important }
#app .start-screen .start-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px }
#app .start-screen .start-shortcuts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px }
#app .start-screen .start-actions .start-play, #app .start-screen .start-actions .start-pass { min-height: 58px; font-size: 16px }
#app .start-screen .start-shortcut { justify-content: center }
#app .start-screen .start-shortcut small { order: -1 }
/* إعدادات اللعبة جوّه شاشة الحساب */
#app .hp-account-actions { margin-top: 16px; display: grid; gap: 8px }
#app .hp-account-actions .hp-aa-title { padding: 2px 4px; color: #9fb8ab; font-size: 12px; font-weight: 900 }
#app .hp-account-actions button { display: flex; align-items: center; gap: 10px; padding: 13px 14px; border-radius: 14px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.05); color: #eafff6; font: 900 13.5px/1.2 Cairo, sans-serif; text-align: right; cursor: pointer }
#app .hp-account-actions button .hp-aa-ic { width: 20px; height: 20px; flex: none; color: #7ef0b8 }
#app .hp-account-actions #hp-aa-reset { color: #fb7185; border-color: rgba(251,113,133,.3) }
#app .hp-account-actions #hp-aa-reset .hp-aa-ic { color: #fb7185 }
/* الشريط السفلي بيغطي ابدأ اللعب والسوق والحساب: بيتخفوا هنا، وGG PASS مع الحزم في صف واحد */
#app .start-screen #go, #app .start-screen #home-market, #app .start-screen [data-ggc-btn], #app .start-screen .start-actions { display: none !important }
#app .start-screen .start-shortcuts { display: grid !important; grid-template-columns: 1fr 1fr; gap: 10px }
#app .start-screen .start-shortcuts #home-season.gg-pass-chip { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 56px; border-radius: 18px; font: 900 15px Cairo, sans-serif; color: #ffe9b0; background: linear-gradient(180deg,rgba(255,200,90,.22),rgba(150,100,20,.18)); border: 1px solid rgba(255,200,90,.5); cursor: pointer; padding: 0 12px }
#app .start-screen .start-shortcuts #home-season .hp-crown { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 12px; background: rgba(255,200,90,.16) }
#app .start-screen .start-shortcuts #home-season .hp-crown svg { width: 20px; height: 20px }
`;
    function hpInjectStyle() {
      let st = document.getElementById("gg-home-pro");
      if (!st) { st = document.createElement("style"); st.id = "gg-home-pro"; document.head.appendChild(st); }
      st.textContent = HP_CSS;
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
      app.innerHTML = `
  <main class="start-screen" aria-label="شاشة بداية GG">
    <header class="start-head">
      <div class="start-head-icons"><button type="button" class="start-icon-btn" id="home-notifs" aria-label="الإشعارات">${HP_ICONS.bell}<span class="start-icon-badge" hidden></span></button><button type="button" class="start-icon-btn is-gift" id="home-gifts" aria-label="الهدايا">${HP_ICONS.gift}<span class="start-icon-badge" hidden></span></button></div>
      <div class="wallet-badge brand-wallet" aria-label="رصيد الكوينز"><span class="hp-coin">${HP_ICONS.ball}</span><b>${formatCoins(guestProgress.coins)}</b></div>
    </header>
    <section class="start-hero" aria-label="ابدأ رحلتك الكروية">
      <div class="start-pitch" aria-hidden="true"><span class="start-goal top"></span><span class="start-goal bottom"></span></div>
      <h1 class="start-title">ابني فريق أحلامك</h1>
    </section>
    <button class="hp-stats" id="home-team-summary" type="button" aria-label="افتح تشكيلتي">
      <span class="hp-stat"><b class="hp-stat-r">${homeRating}</b><small>${homeCost ? `خارج المركز <span dir="ltr" style="color:#ffb4a8">-${homeCost}</span>` : "التقييم"}</small></span>
      <span class="hp-stat"><b dir="ltr">${homeClub ? esc(formationById(homeClub.formation).id) : "—"}</b><small>الخطة</small></span>
      <span class="hp-stat"><b>${homeStarters.length}/11</b><small>لاعب</small></span>
      <span class="hp-players-chip"><span class="hp-pl-ic">${HP_ICONS.users}</span><b>${ownedCount}</b></span>
      <span class="hp-stat-go" aria-hidden="true">${HP_ICONS.chev}</span>
    </button>
    <div class="start-actions">
      <button class="start-play" id="go"><span>ابدأ اللعب</span><span class="hp-play-ic" aria-hidden="true">${HP_ICONS.play}</span></button>
    </div>
    <nav class="start-shortcuts" aria-label="اختصارات اللعبة">
      <button class="gg-pass-chip" id="home-season" type="button" aria-label="GG PASS"><span class="hp-crown" aria-hidden="true">${HP_ICONS.crown}</span><span>GG PASS</span></button>
      <button class="start-shortcut" id="home-market"><span class="hp-sc-ic">${HP_ICONS.cart}</span><span>السوق</span></button>
      <button class="start-shortcut" id="home-packs"><span class="hp-sc-ic">${HP_ICONS.pack}</span><span>حزم</span><small>${freePackChances}</small></button>
    </nav>
    <div class="asset-slot" id="asset-slot"></div>
  </main>`;
      $("go").onclick = () => { buzz(8); screenModes() };
      $("home-team-summary").onclick = screenMyTeam;
      $("home-market").onclick = () => openMarket("ALL", null, "home");
      $("home-packs").onclick = () => screenPacks(false);
      const homeNotifsBtn = $("home-notifs");
      if (homeNotifsBtn) homeNotifsBtn.onclick = () => { if (typeof window.ggOpenNotifications === "function") window.ggOpenNotifications(); };
      const homeGiftsBtn = $("home-gifts");
      if (homeGiftsBtn) homeGiftsBtn.onclick = () => { if (typeof window.ggOpenGifts === "function") window.ggOpenGifts(); };
      if (typeof window.renderAssetPanel === "function") window.renderAssetPanel();
      hpMountAccountActions();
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
