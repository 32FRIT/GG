/* ================= SCREENS · 05a-home.js ================= */
/* ================= SCREENS ================= */
    const HP_ICONS = {
      bell: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0112 0v6l1.5 2h-15z"/><path d="M10 21h4"/></svg>',
      gift: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="8" width="17" height="4"/><path d="M5 12v8h14v-8M12 8v12"/><path d="M12 8C9 8 7.5 6.5 8.2 5.2 9.2 3.6 12 5.2 12 8zM12 8c3 0 4.5-1.5 3.8-2.8C14.8 3.6 12 5.2 12 8z"/></svg>',
      crown: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/></svg>',
      history: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7L4 9"/><path d="M4 4v5h5M12 8v4l3 2"/></svg>',
      how: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2M12 17h.01"/></svg>',
      trash: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
      warn: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>',
      check: '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.6l5 5 10-11.2"/></svg>'
    };

    const HP_CSS = `#app .start-screen.hp4 { position: relative; z-index: 2; display: flex; flex-direction: column; gap: 10px; margin-top: calc(-14px - var(--sat, 0px)); padding: 0 12px; height: calc(100dvh - var(--sab, 0px) - 96px); margin-bottom: 0; min-height: 0; flex: 0 0 auto; overflow: hidden; background: none; --gold-a: #ffe9a8; --gold-b: #f5c451; --gold-c: #c98a14; --cream: #fff4d6; --hp4-satx: min(calc(var(--sat, 0px) / 4), 10px); --hp4-img-top: calc(var(--hp4-band, calc(var(--sat, 0px) + 8px + 46px + var(--hp4-satx, 0px))) + 14px - 31.8vw) }
body:not(.gg-bar-on) #app .start-screen.hp4 { height: calc(100dvh - var(--sab, 0px) - 18px) }
/* ===== الهيرو: صورة اللاعب زي التصميم — قسم لوحده، مش مفرودة ورا التايلز ===== */
#app .hp4-hero { position: relative; flex: 0 0 auto; height: clamp(190px, 30.6dvh, 290px); margin: 0 -12px; overflow: visible }
#app .hp4-hero > img { position: fixed; top: var(--hp4-img-top, 0px); left: 0; z-index: 0; display: block; width: 100%; height: calc(100% - var(--hp4-img-top, 0px)); object-fit: cover; object-position: 50% 0; pointer-events: none }
/* خلفية غامقة ناعمة ورا سطر الهيدر بس — الصورة نفسها واضحة */
#app .hp4-hero::after { content: ""; position: fixed; top: 0; left: 0; right: 0; z-index: 1; height: var(--hp4-band, calc(var(--sat, 0px) + 8px + var(--hp4-ic, 48px) + var(--hp4-satx, 0px))); pointer-events: none; background: linear-gradient(180deg, rgba(4,14,10,.84) 0%, rgba(4,14,10,.7) calc(100% - 7px), rgba(4,14,10,0) 100%); -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px) }
/* سطر واحد كامل بدون خلفية: لوجو + اسم + كوينز + GG points + هدية + جرس */
#app .hp4-top { position: absolute; inset: 0 0 auto 0; z-index: 3; display: flex; align-items: center; justify-content: space-between; gap: 5px; padding: calc(var(--sat, 0px) + 8px + var(--hp4-satx, 0px)) 12px 0; direction: ltr; background: none; --hp4-ic: 48px }
#app .hp4-user { display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto; padding: 0; border: 0; background: none; color: inherit; text-align: left; direction: ltr; -webkit-tap-highlight-color: transparent }
#app .hp4-user:active { transform: scale(.985) }
#app .hp4-ava { position: relative; flex: none; width: var(--hp4-ic); height: var(--hp4-ic); border-radius: 50%; padding: 2px; background: conic-gradient(from 200deg, #8a5a09, #ffe9a8 18%, #c98a14 42%, #ffe9a8 62%, #8a5a09 82%, #ffe9a8); box-shadow: 0 4px 14px rgba(0,0,0,.6), 0 0 14px rgba(245,196,81,.3) }
#app .hp4-ava img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; border: 1.5px solid #06180f }
#app .hp4-crown { position: absolute; top: -6px; left: 50%; transform: translateX(-50%); width: 13px; height: 13px; color: var(--gold-a); filter: drop-shadow(0 1px 2px rgba(0,0,0,.9)) }
#app .hp4-user-tx { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 auto; text-align: left }
#app .hp4-user-tx b { font: 900 13px/1.1 Cairo, sans-serif; color: #fff; text-shadow: 0 2px 6px rgba(0,0,0,.95); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; display: block; direction: rtl; text-align: left; unicode-bidi: plaintext }
#app .hp4-user-tx small { font: 700 9px/1.1 Cairo, sans-serif; color: #dcefe4; text-shadow: 0 1px 3px rgba(0,0,0,.95); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; display: block; direction: rtl; text-align: left; unicode-bidi: plaintext }
#app .hp4-user-tx b.hp4-name-load i { display: inline-block; width: 62px; height: 11px; border-radius: 6px; background: linear-gradient(90deg, rgba(255,255,255,.16) 0%, rgba(255,255,255,.4) 50%, rgba(255,255,255,.16) 100%); background-size: 220% 100%; animation: hp4-skel 1.1s linear infinite }
@keyframes hp4-skel { from { background-position: 130% 0 } to { background-position: -30% 0 } }
@media (prefers-reduced-motion: reduce) { #app .hp4-user-tx b.hp4-name-load i { animation: none } }
#app .hp4-user-tx b.hp4-name-unknown { color: #d5e8db; font-weight: 700 }
#app .hp4-user-tx small i { font-style: normal; color: var(--gold-a); font-weight: 900 }
#app .hp4-side { display: flex; align-items: center; gap: 6px; flex: none; padding-top: 0; direction: ltr }
#app .hp4-stack { display: flex; flex-direction: column; gap: 2px; align-items: stretch; flex: none }
#app .hp4-gem { display: flex; align-items: center; justify-content: flex-start; gap: 3px; width: 100%; padding: 1px 2px 1px 4px; border-radius: 999px; cursor: pointer; -webkit-tap-highlight-color: transparent; border: 1.5px solid transparent; background: linear-gradient(180deg, rgba(9,20,14,.96), rgba(4,10,8,.98)) padding-box, linear-gradient(180deg, #ffe9a8 0%, #f5c451 40%, #a9760d 76%, #ffe9a8 100%) border-box; box-shadow: 0 3px 12px rgba(0,0,0,.6), 0 0 8px rgba(245,196,81,.22), inset 0 1px 0 rgba(255,255,255,.1); direction: ltr }
#app .hp4-gem-ic { width: 18px; height: 18px; flex: none; display: block; border-radius: 50%; border: 1px solid rgba(255,226,150,.9); box-shadow: 0 0 5px rgba(245,196,81,.45), 0 1px 2px rgba(0,0,0,.55); filter: drop-shadow(0 1px 2px rgba(0,0,0,.5)) }
#app .hp4-gem .hp4-plus { flex: none; margin-inline-end: 1px }
#app .hp4-gem b { flex: 1; min-width: 0; font: 900 11px/1 Cairo, sans-serif; color: #eaf7ff; letter-spacing: .2px; text-align: center; font-variant-numeric: tabular-nums; text-shadow: 0 1px 3px rgba(0,0,0,.8) }
#app .hp4-cur { display: flex; align-items: center; justify-content: space-between; gap: 3px; flex: none; padding: 2px 2px 2px 4px; border-radius: 999px; border: 1.5px solid transparent; background: linear-gradient(180deg, rgba(10,16,8,.96), rgba(4,10,6,.98)) padding-box, linear-gradient(180deg, #fff3c4 0%, #f5c451 34%, #a9760d 70%, #ffe9a8 100%) border-box; box-shadow: 0 3px 12px rgba(0,0,0,.65), 0 0 10px rgba(245,196,81,.3), inset 0 1px 0 rgba(255,255,255,.1); direction: ltr }
#app .hp4-eu { width: 17px; height: 17px; flex: none; border-radius: 50%; display: grid; place-items: center; font: 900 10px/1 Cairo, sans-serif; color: #ffe9a8; background: radial-gradient(circle at 35% 30%, #14321f, #06120c); border: 1.5px solid #f5c451; box-shadow: 0 0 6px rgba(245,196,81,.55), inset 0 0 5px rgba(245,196,81,.4) }
#app .hp4-cur b { font: 900 12.5px/1 Cairo, sans-serif; color: #fff; letter-spacing: .2px; text-shadow: 0 1px 3px rgba(0,0,0,.8) }
/* عرض خانة الرصيد محجوز لـ 90,000,000 عشان الأرقام الكبيرة ما تلخبطش السطر */
#app .hp4-cur .hp4-cur-v { font-size: 13px; padding-inline-start: 0; letter-spacing: .2px; min-width: 67px; text-align: center; font-variant-numeric: tabular-nums }
#app .hp4-plus { width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid rgba(245,196,81,.8); padding: 0 0 1px; font: 900 12px/1 Cairo, sans-serif; color: #ffe9a8; background: rgba(6,14,9,.6); box-shadow: inset 0 0 6px rgba(245,196,81,.15) }
#app .hp4-ico { position: relative; width: 34px; height: var(--hp4-ic); padding: 0; border: 0; background: none; display: block; line-height: 0; color: #fff3d0; filter: drop-shadow(0 2px 4px rgba(0,0,0,.95)) drop-shadow(0 0 6px rgba(0,0,0,.7)); -webkit-tap-highlight-color: transparent }
#app .hp4-ico > svg { display: block; width: var(--hp4-ic); height: var(--hp4-ic); margin-inline: -6px }
#app .hp4-ico:active { transform: scale(.92) }
#app .hp4-ico .start-icon-badge { position: absolute; top: -6px; right: -7px; left: auto; min-width: 15px; height: 15px; padding: 0 3px; border-radius: 8px; background: linear-gradient(135deg, #ff5a4d, #d02318); color: #fff; font: 900 8.5px/15px Cairo, sans-serif; text-align: center; border: 1px solid #06180f; box-shadow: 0 0 6px rgba(255,90,77,.55) }
/* ===== تايلز الأوضاع ===== */
#app .hp4-grid { position: relative; z-index: 1; flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 2px }
#app .hp4-card { position: relative; display: block; width: 100%; height: 100%; min-height: 0; padding: 0; border: 0; background: none; border-radius: 14px; overflow: hidden; -webkit-tap-highlight-color: transparent; transition: transform .12s; filter: drop-shadow(0 3px 5px rgba(0,0,0,.5)) }
#app .hp4-card:active { transform: scale(.97) }
#app .hp4-card img { display: block; width: 100%; height: 100%; object-fit: fill; border-radius: 14px }
/* ===== صف تحت: الأصدقاء / المكافأة اليومية / التحديات ===== */
#app .hp4-row { position: relative; z-index: 1; flex: 0 0 auto; display: grid; grid-template-columns: 1fr 1.72fr 1fr; gap: 10px; height: clamp(84px, 11.6dvh, 102px); margin-bottom: 8px }
#app .hp4-sq { position: relative; display: block; width: 100%; height: 100%; padding: 0; border: 0; border-radius: 14px; overflow: hidden; background: none; -webkit-tap-highlight-color: transparent; transition: transform .12s; filter: drop-shadow(0 3px 5px rgba(0,0,0,.5)) }
#app .hp4-sq:active { transform: scale(.97) }
#app .hp4-sq img { display: block; width: 100%; height: 100%; object-fit: cover; border-radius: 14px }
#app .hp4-reward { display: flex; flex-direction: column; align-items: stretch; justify-content: space-between; gap: 4px; height: 100%; padding: 9px 10px 10px; border-radius: 14px; border: 1px solid rgba(245,196,81,.42); background: linear-gradient(160deg, rgba(12,34,31,.97), rgba(3,11,9,.99)); box-shadow: 0 3px 8px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.06); -webkit-tap-highlight-color: transparent }
#app .hp4-reward:active { transform: scale(.985) }
#app .hp4-rw-t { font: 800 10.5px/1.15 Cairo, sans-serif; color: #fff6dd; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
#app .hp4-rw-b { display: flex; align-items: center; gap: 8px; flex: 1; min-height: 0 }
#app .hp4-rw-col { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 6px }
#app .hp4-rw-l { display: flex; align-items: center; gap: 5px; font: 800 10px/1 Cairo, sans-serif; color: #fff6dd; white-space: nowrap; overflow: hidden }
#app .hp4-rw-ok { flex: none; width: 17px; height: 17px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: #fff; background: radial-gradient(circle at 35% 28%, #3ee06f, #0aab34 62%, #077a24); box-shadow: 0 1px 3px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.35) }
#app .hp4-rw-ok svg { width: 10px; height: 10px; display: block }
#app .hp4-rw-a { font: 700 9px/1 Cairo, sans-serif; color: #cfc094 }
#app .hp4-claim { display: block; width: 100%; text-align: center; padding: 7px 0 6px; border-radius: 999px; font: 800 10px/1 Cairo, sans-serif; color: #2a1a02; background: linear-gradient(180deg, #ffe9a8, #f5c451 55%, #c98a14); box-shadow: 0 2px 8px rgba(245,196,81,.35), inset 0 1px 0 rgba(255,255,255,.6) }
#app .hp4-claim.is-done { color: #dcdcdc; background: linear-gradient(180deg, #464649, #26262a); box-shadow: inset 0 0 0 1px rgba(255,255,255,.2) }
#app .hp4-gift { flex: none; width: 44px; height: 44px; object-fit: contain; filter: drop-shadow(0 3px 8px rgba(245,196,81,.3)); -webkit-mask-image: radial-gradient(closest-side, #000 66%, rgba(0,0,0,.45) 84%, transparent 100%); mask-image: radial-gradient(closest-side, #000 66%, rgba(0,0,0,.45) 84%, transparent 100%) }
#app .asset-slot { flex: 0 0 auto; margin: 0 }
@media (max-width: 400px) {
  #app .start-screen.hp4 { padding: 0 10px }
  #app .hp4-top { padding: calc(var(--sat, 0px) + 7px + var(--hp4-satx, 0px)) 10px 0; --hp4-ic: 46px; gap: 3px }
  #app .hp4-user-tx b { font-size: 12px }
  #app .hp4-user-tx small { font-size: 8.4px }
  #app .hp4-side { gap: 3px }
  #app .hp4-ico { width: 32px; height: var(--hp4-ic) }
  #app .hp4-ico > svg { margin-inline: -7px }
  #app .hp4-cur { padding: 2px 2px 2px 4px }
  #app .hp4-cur .hp4-cur-v { font-size: 11.5px; min-width: 60px }
  #app .hp4-eu { width: 15px; height: 15px; font-size: 9px }
  #app .hp4-gem { padding: 1px 2px 1px 3px }
  #app .hp4-gem b { font-size: 9.5px }
  #app .hp4-gem-ic { width: 16px; height: 16px }
  #app .hp4-plus { width: 14px; height: 14px; font-size: 10px; padding: 0 0 1px }
  #app .hp4-grid { gap: 8px }
  #app .hp4-row { gap: 8px }
  #app .hp4-rw-t { font-size: 9.6px }
}
@media (max-height: 745px) {
  #app .start-screen.hp4 { height: calc(100dvh - var(--sab, 0px) - 96px) }
  #app .hp4-hero { height: 180px }
  #app .hp4-row { height: 78px; margin-bottom: 4px }
  #app .hp4-grid { gap: 8px }
}
/* إعدادات اللعبة جوّه شاشة الحساب */
#app .hp-account-actions { margin-top: 16px; display: grid; gap: 8px }
#app .hp-account-actions .hp-aa-title { padding: 2px 4px; color: #9fb8ab; font-size: 12px; font-weight: 900 }
#app .hp-account-actions button { display: flex; align-items: center; gap: 10px; padding: 13px 14px; border-radius: 14px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.05); color: #eafff6; font: 900 13.5px/1.2 Cairo, sans-serif; text-align: right; cursor: pointer }
#app .hp-account-actions button .hp-aa-ic { width: 20px; height: 20px; flex: none; color: #7ef0b8 }
#app .hp-account-actions #hp-aa-reset { color: #fb7185; border-color: rgba(251,113,133,.3) }
#app .hp-account-actions #hp-aa-reset .hp-aa-ic { color: #fb7185 }
/* شاشة الحساب على شاشة قصيرة (ديسكتوب 720 أو موبايل بارتفاع صغير): المحتوى أطول من
   الشاشة، فآخر صفوف «مسح البيانات» ولينك «تواصل معنا» كانوا بيقعوا تحت شريط التنقل.
   بنضغط المسافات شوية (نفس الشكل، مسافات أقل) عشان الكل يظهر فوق الشريط. */
@media (max-height: 800px) {
  #app .hp-account-actions { margin-top: 10px; gap: 6px }
  #app .hp-account-actions .hp-aa-title { padding: 0 4px; font-size: 11.5px }
  #app .hp-account-actions button { padding: 10px 14px; border-radius: 13px }
  #app .hp-account-actions button .hp-aa-ic { width: 18px; height: 18px }
  #app .ggc-contact-link { margin: 7px 0 2px }
  #app .ggc-account-actions { gap: 8px; margin-top: 10px }
  #app .ggc-account-actions .btn { min-height: 44px; padding: 11px 18px }
}

@media (min-width: 420px) {
  #app .hp4-grid { gap: 12px }
  #app .hp4-row { gap: 12px }
}

/* ===== GG Football — premium game-mode landing (visual-only layer) =====
   Keep the existing DOM, IDs, click handlers, and the app navigation bar untouched. */
#app .start-screen.hp4 {
  gap: 8px;
  padding-inline: 12px;
  background:
    radial-gradient(ellipse at 50% 30%, rgba(20,105,91,.22), transparent 58%),
    linear-gradient(180deg, rgba(3,18,20,.16), rgba(2,12,16,.92));
}
#app .hp4-hero { height: clamp(82px, 12dvh, 108px); }
#app .hp4-hero > img {
  object-position: 50% 20%;
  filter: saturate(.9) brightness(.68);
}
#app .hp4-hero::before {
  content: "";
  position: absolute;
  z-index: 2;
  inset: auto 12px 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(255,224,143,.75), rgba(71,218,196,.55), transparent);
  box-shadow: 0 0 13px rgba(245,196,81,.24);
  pointer-events: none;
}
#app .hp4-grid {
  grid-template-columns: repeat(6, minmax(0, 1fr));
  grid-template-rows: 32px minmax(92px, 1.12fr) minmax(86px, 1fr) minmax(76px, .86fr);
  gap: 9px;
  margin-top: 0;
}
#app .hp4-grid::before {
  content: "اختار طريقة اللعب";
  grid-column: 1 / -1;
  grid-row: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffe8a2;
  font: 900 clamp(18px, 5.2vw, 23px)/1.1 Cairo, sans-serif;
  letter-spacing: .1px;
  text-shadow: 0 2px 5px rgba(0,0,0,.85), 0 0 16px rgba(245,196,81,.25);
  background-image: url("assets/icon-512.png");
  background-repeat: no-repeat;
  background-size: 29px 29px;
  background-position: left 8px center;
  filter: drop-shadow(0 2px 6px rgba(0,0,0,.35));
}
#app #hp-mode-online { grid-column: 1 / -1; grid-row: 2; }
#app #hp-mode-draft { grid-column: 1 / 4; grid-row: 3; }
#app #hp-mode-season { grid-column: 4 / 7; grid-row: 3; }
#app #hp-mode-events { grid-column: 1 / 3; grid-row: 4; }
#app #hp-mode-market { grid-column: 3 / 5; grid-row: 4; }
#app #hp-mode-clubs { grid-column: 5 / 7; grid-row: 4; }
#app .hp4-card {
  border: 1px solid rgba(255,224,151,.62);
  border-radius: 17px;
  background: linear-gradient(145deg, rgba(16,76,75,.9), rgba(4,22,29,.98));
  box-shadow:
    0 7px 18px rgba(0,0,0,.42),
    0 0 0 1px rgba(52,216,194,.16),
    inset 0 1px 0 rgba(255,255,255,.24);
  filter: none;
  isolation: isolate;
}
#app .hp4-card::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(135deg, rgba(255,255,255,.13), transparent 34%, transparent 70%, rgba(255,214,122,.11));
  box-shadow: inset 0 0 18px rgba(5,20,24,.18);
}
#app .hp4-card img {
  border-radius: 16px;
  object-fit: fill;
  transition: filter .18s ease, transform .18s ease;
}
#app .hp4-card:active img { filter: brightness(1.12); transform: scale(1.015); }
#app .hp4-card:focus-visible,
#app .hp4-sq:focus-visible,
#app .hp4-reward:focus-visible {
  outline: 2px solid #ffe9a8;
  outline-offset: 2px;
}
#app .hp4-row {
  height: clamp(72px, 10.5dvh, 88px);
  margin-bottom: 5px;
  gap: 9px;
}
#app .hp4-sq {
  border: 1px solid rgba(255,224,151,.52);
  border-radius: 15px;
  box-shadow: 0 6px 16px rgba(0,0,0,.4), 0 0 0 1px rgba(52,216,194,.12);
  filter: none;
}
#app .hp4-sq img { border-radius: 14px; }
#app .hp4-reward {
  border: 1px solid rgba(255,224,151,.68);
  border-radius: 15px;
  background:
    radial-gradient(ellipse at 80% 0%, rgba(245,196,81,.2), transparent 54%),
    linear-gradient(145deg, rgba(15,70,67,.98), rgba(3,20,26,.99));
  box-shadow: 0 6px 16px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.14);
}
@media (max-width: 400px) {
  #app .hp4-grid {
    gap: 7px;
    grid-template-rows: 29px minmax(86px, 1.08fr) minmax(80px, 1fr) minmax(70px, .84fr);
  }
  #app .hp4-grid::before { background-size: 25px 25px; background-position: left 5px center; }
  #app .hp4-card { border-radius: 14px; }
  #app .hp4-card img { border-radius: 13px; }
  #app .hp4-row { gap: 7px; height: clamp(68px, 9.8dvh, 80px); }
}
@media (max-height: 745px) {
  #app .hp4-hero { height: 76px; }
  #app .hp4-grid {
    grid-template-rows: 27px minmax(78px, 1.08fr) minmax(72px, 1fr) minmax(64px, .82fr);
    gap: 7px;
  }
  #app .hp4-row { height: 68px; margin-bottom: 3px; }
}
@media (prefers-reduced-motion: reduce) {
  #app .hp4-card img { transition: none; }
}`;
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

    /* رصيد جواهر GG: لسه مفيش عملة جواهر في اللعبة، فبيرجع 0 لحد ما يتربط بمصدر حقيقي */
    function ggGemsBalance() {
      try { if (window.GGGems && typeof window.GGGems.balance === "function") return Number(window.GGGems.balance()) || 0; } catch (_) { }
      return 0;
    }

    function hpDailyMarkup(info) {
      const claimed = !!info && !info.pending && info.canClaim === false;
      const reward = info?.reward ?? 20000;
      return `<span class="hp4-rw-l"><span>يوم ${info?.nextStreak || 1}</span><span class="hp4-rw-a">+${formatCoins(reward)}</span>${claimed ? `<i class="hp4-rw-ok">${HP_ICONS.check}</i>` : ""}</span>
        <span class="hp4-claim${claimed ? " is-done" : ""}">${claimed ? "تم الاستلام" : "استلم"}</span>`;
    }
    function hpRefreshDailyCard() {
      const card = document.querySelector("#hp-daily .hp4-rw-col");
      if (card) card.innerHTML = hpDailyMarkup(window.GGDaily?.info?.());
    }

    /* اسم اللاعب في الهيدر: الاسم الحقيقي من الحساب، أو «ضيف» لو مفيش حساب خالص.
       الاسم ممكن يكون لسه في السكة (الجلسة بترجع بعد رسم الشاشة)، فبنعرض شكل
       تحميل محايد بدل ما نكتب «ضيف» على حساب حقيقي. */
    function hpHeaderName() {
      let real = "";
      try { real = window.ggCloud && typeof window.ggCloud.name === "function" ? String(window.ggCloud.name() || "").trim() : ""; } catch (_) { real = ""; }
      if (real) return { text: real, loading: false };
      let signed = false;
      try { signed = !!(window.ggCloud && typeof window.ggCloud.signedIn === "function" && window.ggCloud.signedIn()); } catch (_) { signed = false; }
      return signed ? { text: "", loading: true } : { text: "ضيف", loading: false };
    }
    /* اسم اللاعب سطر واحد: لو الاسم طويل بنصغّر الخط بدل ما يتقطع في نص الكلمة */
    function hpFitName(el) {
      if (!el || !el.clientWidth) return;
      let hpFs = 14;
      el.style.fontSize = hpFs + "px";
      while (el.scrollWidth > el.clientWidth + 1 && hpFs > 8) {
        hpFs -= 0.5;
        el.style.fontSize = hpFs + "px";
      }
    }
    /* تحديث الاسم لوحده من غير إعادة رسم الشاشة (الصورة والكروت مايترجفوش) */
    let _hpNameWaitFrom = 0;
    let _hpNameTimer = 0;
    function hpPaintName() {
      const el = document.querySelector("#home-account .hp4-user-tx b");
      if (!el) return;
      const n = hpHeaderName();
      if (n.loading) {
        /* لسه مش عارفين الاسم: شكل تحميل، وبعد ٦ ثواني كلمة محايدة بدل ما يفضل ينبض للأبد */
        if (!_hpNameWaitFrom) _hpNameWaitFrom = Date.now();
        if (!_hpNameTimer) _hpNameTimer = setTimeout(function () { _hpNameTimer = 0; hpPaintName(); }, 6200);
        const late = Date.now() - _hpNameWaitFrom > 6000;
        el.classList.toggle("hp4-name-load", !late);
        el.classList.toggle("hp4-name-unknown", late);
        el.style.fontSize = "";
        if (late) { el.textContent = "حسابي"; hpFitName(el); }
        else if (!el.querySelector("i")) el.innerHTML = "<i></i>";
        return;
      }
      if (_hpNameTimer) { clearTimeout(_hpNameTimer); _hpNameTimer = 0; }
      _hpNameWaitFrom = 0;
      el.classList.remove("hp4-name-load", "hp4-name-unknown");
      if (el.textContent !== n.text) el.textContent = n.text;
      hpFitName(el);
    }
    let _hpNameBound = false;
    function hpBindName() {
      hpPaintName();
      if (_hpNameBound) return;
      _hpNameBound = true;
      try {
        if (window.ggCloud && typeof window.ggCloud.onName === "function") window.ggCloud.onName(hpPaintName);
      } catch (_) { }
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
      hpInjectStyle();
      /* اسم اللاعب في الهيدر = اسم الحساب الحقيقي (مش نص ثابت).
         الشاشة بترسم قبل ما الجلسة تترجع في بعض الأحيان، فبنكتب الاسم اللي
         عارفينه دلوقتي وبنحدّثه أول ما يوصل (hpBindName تحت). */
      const hpName = hpHeaderName();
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
      const hpBits = [];
      if (homeRating !== "—") hpBits.push(`التقييم <i>${homeRating}</i>`);
      if (hpDiv) hpBits.push(`ديفيجن <i>${hpDiv}</i>`);
      const hpRatingLine = hpBits.length ? hpBits.join(" · ") : "لسه من غير تشكيلة";
      app.innerHTML = `
  <main class="start-screen hp4" aria-label="شاشة بداية GG">
    <section class="hp4-hero" aria-label="ابدأ رحلتك الكروية">
      <img src="assets/home/hero-tall.webp" alt="" aria-hidden="true">
      <header class="hp4-top">
        <button class="hp4-user" id="home-account" type="button" aria-label="حسابي">
          <span class="hp4-ava"><img src="assets/icon-512.png" alt=""><span class="hp4-crown">${HP_ICONS.crown}</span></span>
          <span class="hp4-user-tx">
            <b${hpName.loading ? ' class="hp4-name-load"' : ""}>${hpName.loading ? "<i></i>" : esc(hpName.text)}</b>
            <small>${hpRatingLine}</small>
          </span>
        </button>
        <div class="hp4-side">
          <div class="hp4-stack">
            <div class="hp4-cur"><span class="hp4-eu" aria-hidden="true">${GG_MONEY.symbol}</span><b class="hp4-cur-v">${formatMoney(guestProgress.coins, { bare: true })}</b><button type="button" class="hp4-plus" id="home-topup" aria-label="زود الرصيد">+</button></div>
            <button type="button" class="hp4-gem" id="home-gems" aria-label="GG Coins — شحن الكوينز">
              <img class="hp4-gem-ic" src="assets/home/gg-coin-36.png" srcset="assets/home/gg-coin-18.png 1x, assets/home/gg-coin-36.png 2x, assets/home/gg-coin-54.png 3x" width="18" height="18" alt="" aria-hidden="true">
              <b>${formatCoins(ggGemsBalance())}</b>
              <span class="hp4-plus hp4-plus-coin" aria-hidden="true">+</span>
            </button>
          </div>
          <button type="button" class="hp4-ico" id="home-gifts" aria-label="الهدايا">${HP_ICONS.gift}<span class="start-icon-badge" hidden></span></button>
          <button type="button" class="hp4-ico" id="home-notifs" aria-label="الإشعارات">${HP_ICONS.bell}<span class="start-icon-badge" hidden></span></button>
        </div>
      </header>
    </section>
    <section class="hp4-grid" aria-label="أوضاع اللعب">
      <button class="hp4-card" id="hp-mode-draft" type="button" aria-label="دريفت">
        <img src="assets/home/tile-draft.webp" alt="دريفت">
      </button>
      <button class="hp4-card" id="hp-mode-online" type="button" aria-label="المباريات أونلاين">
        <img src="assets/home/tile-online.webp" alt="المباريات أونلاين">
      </button>
      <button class="hp4-card" id="hp-mode-season" type="button" aria-label="الموسم">
        <img src="assets/home/tile-season.webp" alt="الموسم">
      </button>
      <button class="hp4-card" id="hp-mode-events" type="button" aria-label="الفعاليات الخاصة">
        <img src="assets/home/tile-events.webp" alt="الفعاليات الخاصة">
      </button>
      <button class="hp4-card" id="hp-mode-market" type="button" aria-label="السوق">
        <img src="assets/home/tile-market.webp" alt="السوق">
      </button>
      <button class="hp4-card" id="hp-mode-clubs" type="button" aria-label="الأندية">
        <img src="assets/home/tile-clubs.webp" alt="الأندية">
      </button>
    </section>
    <div class="hp4-row">
      <button class="hp4-sq" id="hp-mode-challenges" type="button" aria-label="التحديات">
        <img src="assets/home/card-challenges.webp" alt="التحديات">
      </button>
      <button class="hp4-reward" id="hp-daily" type="button">
        <b class="hp4-rw-t">مكافأة الدخول اليومي</b>
        <span class="hp4-rw-b">
          <span class="hp4-rw-col">
            ${hpDailyMarkup(hpDaily)}
          </span>
          <img class="hp4-gift" src="assets/home/gift.webp" alt="">
        </span>
      </button>
      <button class="hp4-sq" id="hp-friends" type="button" aria-label="الأصدقاء">
        <img src="assets/home/card-friends.webp" alt="الأصدقاء">
      </button>
    </div>
    <div class="asset-slot" id="asset-slot"></div>
  </main>`;
      /* اسم اللاعب سطر واحد: لو الاسم طويل بنصغّر الخط بدل ما يتقطع في نص الكلمة،
         وبنربط سطر الهيدر بالاسم الحقيقي عشان يتحدّث أول ما يوصل من السحابة. */
      hpBindName();
      hp4FitBand();
      requestAnimationFrame(() => requestAnimationFrame(hp4FitBand));
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(hp4FitBand).catch(() => {});
      const hpOn = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
      hpOn("home-account", () => { if (window.ggCloud && typeof window.ggCloud.open === "function") window.ggCloud.open(); });
      hpOn("home-topup", (e) => { e.stopPropagation(); if (typeof window.screenTopup === "function") window.screenTopup(); });
      /* جواهر GG: لسه مفيش متجر جواهر — الشريحة نفسها بتفتح شحن الرصيد لحد ما يبقى ليها متجر */
      hpOn("home-gems", (e) => {
        e.stopPropagation();
        if (typeof window.screenCoinTopup === "function") window.screenCoinTopup();
        else if (typeof window.screenTopup === "function") window.screenTopup();
      });
      hpOn("home-notifs", () => { if (typeof window.ggOpenNotifications === "function") window.ggOpenNotifications(); });
      hpOn("home-gifts", () => { if (typeof window.ggOpenGifts === "function") window.ggOpenGifts(); });
      hpOn("hp-daily", () => {
        if (window.GGDaily && typeof window.GGDaily.claim === "function") window.GGDaily.claim();
        else if (typeof toast === "function") toast("الهدية اليومية مش جاهزة دلوقتي");
      });
      hpOn("hp-friends", () => { buzz(8); if (typeof window.screenFriends === "function") window.screenFriends(); else if (typeof toast === "function") toast("شاشة الأصدقاء مش متاحة"); });
      /* المباريات أونلاين = ديفيجن: مود اللعب أونلاين بالترتيب العالمي */
      /* «المباريات أونلاين» = الدوري الأونلاين نفسه (تاب أونلاين: بحث عن خصم حقيقي + الترتيب)، مش تاب الـAI */
      hpOn("hp-mode-online", () => { buzz(8); if (window.ggLeague && typeof window.ggLeague.open === "function") window.ggLeague.open("on"); else if (typeof screenModes === "function") screenModes(); });
      hpOn("hp-mode-draft", () => { buzz(8); if (typeof screenDraftModes === "function") screenDraftModes(); });
      hpOn("hp-mode-events", () => { buzz(8); if (typeof screenEvents === "function") screenEvents(); });
      /* الموسم = مود الموسم (دُر موسم كامل بنادي حقيقي) */
      hpOn("hp-mode-season", () => { buzz(8); if (window.ggSeason && typeof window.ggSeason.open === "function") window.ggSeason.open(); else if (typeof toast === "function") toast("مود الموسم مش متحمّل — اعمل تحديث للصفحة"); });
      hpOn("hp-mode-market", () => { buzz(8); openMarket("ALL", null, "home"); });
      /* «الأندية» = كتالوج أندية اللعبة (تشكيلة كل نادي وتقييمه)، مش شاشة «فريقي» */
      hpOn("hp-mode-clubs", () => { buzz(8); if (typeof window.screenClubs === "function") window.screenClubs(); else if (typeof toast === "function") toast("شاشة الأندية مش متاحة"); });
      hpOn("hp-mode-challenges", () => { buzz(8); if (window.GGGuess && typeof window.GGGuess.open === "function") window.GGGuess.open(); else if (typeof toast === "function") toast("شاشة التحديات مش متاحة"); });
      if (typeof window.renderAssetPanel === "function") window.renderAssetPanel();
      hpMountAccountActions();
      window.GGDaily?.refresh?.(hpRefreshDailyCard);
      showWelcomeGuide();
    }


    /* شريط الهيدر الغامق: ارتفاعه = آخر سطر الهيدر بالظبط (قياس حقيقي من المتصفح، مش رقم تخمين) */
    function hp4FitBand() {
      const scr = document.querySelector("#app .start-screen.hp4");
      if (!scr) return;
      const top = scr.querySelector(".hp4-top");
      if (!top) return;
      const h = Math.round(top.getBoundingClientRect().bottom);
      if (h > 0) scr.style.setProperty("--hp4-band", h + "px");
      /* أي تغيير في مقاس سطر الهيدر (خط، آيفون بلس، دوران) يعيد القياس */
      if (window.ResizeObserver && window.__hp4ROEl !== top) {
        if (window.__hp4RO) window.__hp4RO.disconnect();
        window.__hp4ROEl = top;
        window.__hp4RO = new ResizeObserver(() => {
          const b = Math.round(top.getBoundingClientRect().bottom);
          if (b > 0) scr.style.setProperty("--hp4-band", b + "px");
        });
        window.__hp4RO.observe(top, { box: "border-box" });
      }
    }
    if (!window.__hp4BandOn) {
      window.__hp4BandOn = true;
      addEventListener("resize", () => requestAnimationFrame(hp4FitBand), { passive: true });
      addEventListener("orientationchange", () => setTimeout(hp4FitBand, 150), { passive: true });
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
      $("bk").onclick = () => navBack(screenHome);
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
