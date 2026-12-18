/* ================= MARKET DESIGN LAB · 98-market-design.js =================
   محلي بس — مش مرفوع ولا بيتحمّل من غير ?mkd=1|2|3
   بياخد نفس شاشة السوق الحقيقية (نفس الداتا ونفس الكروت) وبيعيد ترتيب
   الهيدر والفلاتر بس، من غير أي لمسة على وش الكارت. */
(function () {
  "use strict";
  var variant = new URLSearchParams(location.search).get("mkd") || "4";
  document.documentElement.setAttribute("data-mkd", variant);

  var MAG = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238aa79a' stroke-width='2' stroke-linecap='round'><circle cx='11' cy='11' r='6.5'/><path d='m16 16 4.5 4.5'/></svg>\")";

  /* العملة الدهبي (يورو) بالكامل SVG مضمّن — مفيش ملف صورة */
  var EURO_SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><defs><radialGradient id='r' cx='32%' cy='24%' r='82%'><stop offset='0' stop-color='#fff6cf'/><stop offset='.42' stop-color='#f2cd6b'/><stop offset='.75' stop-color='#d9a53a'/><stop offset='1' stop-color='#96660f'/></radialGradient><radialGradient id='f' cx='38%' cy='28%' r='76%'><stop offset='0' stop-color='#ffeeb5'/><stop offset='.5' stop-color='#efc464'/><stop offset='1' stop-color='#c6932f'/></radialGradient><linearGradient id='e' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#8a5c12'/><stop offset='.55' stop-color='#6b4607'/><stop offset='1' stop-color='#4a2f03'/></linearGradient></defs><circle cx='20' cy='20' r='19.2' fill='url(#r)'/><circle cx='20' cy='20' r='15.3' fill='url(#f)'/><circle cx='20' cy='20' r='15.3' fill='none' stroke='#b07f26' stroke-opacity='.5' stroke-width='.7'/><g fill='none' stroke-linecap='round'><path d='M26.9 12.6a9.9 9.9 0 1 0 0 14.8' stroke='#fff3c4' stroke-opacity='.5' stroke-width='3.1' transform='translate(.5,.6)'/><path d='M26.9 12.6a9.9 9.9 0 1 0 0 14.8' stroke='url(#e)' stroke-width='2.7'/><path d='M10.4 17h9.4M10.4 21.7h9.4' stroke='#fff3c4' stroke-opacity='.45' stroke-width='2.7' transform='translate(.5,.6)'/><path d='M10.4 17h9.4M10.4 21.7h9.4' stroke='url(#e)' stroke-width='2.2'/></g></svg>";
  var EURO_URL = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(EURO_SVG) + '")';

  var CSS = {
    /* ============ 1 · FC — سوق كثيف بروفيشنال ============ */
    "1": `
html[data-mkd="1"] #app{padding-left:14px;padding-right:14px}
html[data-mkd="1"] .market-sticky{padding-top:calc(10px + var(--sat));margin:calc(-14px - var(--sat)) 0 0;padding-bottom:8px;
  background:linear-gradient(180deg,rgba(7,19,13,.99),rgba(7,19,13,.95));backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
  border-bottom:1px solid rgba(255,255,255,.07);box-shadow:0 10px 24px rgba(0,0,0,.4)}
html[data-mkd="1"] .market-hdr{grid-template-columns:auto minmax(0,1fr) auto auto;gap:8px;margin-bottom:9px}
html[data-mkd="1"] #bk{order:0;width:33px;height:33px;min-height:0;padding:0;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid var(--line);color:var(--tx);display:grid;place-items:center}
html[data-mkd="1"] #bk svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
html[data-mkd="1"] .market-hdr .l{order:1;justify-self:start}
html[data-mkd="1"] .market-hdr .pos{font-size:21px;font-weight:900;letter-spacing:-.2px;line-height:1}
html[data-mkd="1"] #market-points{order:2;display:inline-flex;flex-direction:row;align-items:center;gap:4px;min-height:0;padding:6px 9px;border-radius:10px;border:1px solid rgba(245,196,81,.3);background:rgba(245,196,81,.08);color:#ffe9a8;font-size:11px;font-weight:900}
html[data-mkd="1"] #market-points b{font-size:11px;line-height:1}
html[data-mkd="1"] #market-points small{font-size:10.5px;color:#f5c451;line-height:1}
html[data-mkd="1"] #market-wallet{order:3;font-size:14px;font-weight:900;gap:5px;padding:6px 11px;border-radius:10px;background:rgba(245,196,81,.09);border:1px solid rgba(245,196,81,.26);color:var(--gold)}
html[data-mkd="1"] #market-wallet b{font-variant-numeric:tabular-nums}
html[data-mkd="1"] .market-section-tabs{display:flex;gap:20px;margin:0 0 10px;padding:0 2px;border-bottom:1px solid rgba(255,255,255,.07)}
html[data-mkd="1"] .market-section-tabs .market-main-tab{flex:0 0 auto;min-height:0;padding:0 0 9px;border:0;border-radius:0;background:none;color:var(--mu);font-size:13px;font-weight:800;position:relative}
html[data-mkd="1"] .market-section-tabs .market-main-tab.active{color:#fff;background:none;box-shadow:none}
html[data-mkd="1"] .market-section-tabs .market-main-tab.active::after{content:"";position:absolute;inset-inline:0;bottom:-1px;height:2px;border-radius:2px;background:var(--ac)}
html[data-mkd="1"] .mkd-searchrow{display:flex;gap:8px;align-items:center;margin-bottom:9px}
html[data-mkd="1"] .mkd-searchrow .market-search-box{flex:1;min-width:0;margin:0;display:block}
html[data-mkd="1"] .market-search{height:40px;border-radius:11px;background:#0d2317;border:1px solid var(--line);font-size:13px;padding-inline:14px 38px;
  background-image:${MAG};background-repeat:no-repeat;background-size:17px 17px;background-position:right 13px center}
html[data-mkd="1"] .market-search:focus{border-color:rgba(46,224,138,.5)}
html[data-mkd="1"] #market-filter-toggle{flex:0 0 40px;width:40px;height:40px;min-height:0;padding:0;border-radius:11px;background:#0d2317}
html[data-mkd="1"] #market-filter-toggle span{display:none}
html[data-mkd="1"] .mkd-rail{display:flex;gap:7px;overflow-x:auto;margin-bottom:8px;padding-bottom:2px;scrollbar-width:none}
html[data-mkd="1"] .mkd-rail::-webkit-scrollbar{display:none}
html[data-mkd="1"] .mkd-rail .market-main-tab{flex:0 0 auto;min-height:32px;padding:0 13px;border-radius:999px;font-size:12px;font-weight:800;background:rgba(255,255,255,.04);border:1px solid var(--line);color:#cfe6da}
html[data-mkd="1"] .mkd-rail .market-main-tab.active{background:var(--ac);border-color:transparent;color:#04150d;box-shadow:0 4px 12px rgba(46,224,138,.22)}
html[data-mkd="1"] .mkd-rail .market-points-tab{flex-direction:row;align-items:center;gap:6px;background:rgba(245,196,81,.08);border-color:rgba(245,196,81,.35);color:#ffe9a8}
html[data-mkd="1"] .mkd-rail .market-points-tab b{font-size:11.5px}
html[data-mkd="1"] .mkd-rail .market-points-tab small{font-size:10.5px;color:#f5c451}
html[data-mkd="1"] .mkd-sort{margin-bottom:2px}
html[data-mkd="1"] .mkd-sort .market-position-choice{flex:0 0 auto;height:27px;padding:0 10px;border-radius:8px;font-size:11px;font-weight:800;background:transparent;border:1px solid rgba(255,255,255,.09);color:var(--mu)}
html[data-mkd="1"] .mkd-sort .market-position-choice.active{border-color:rgba(46,224,138,.45);background:rgba(46,224,138,.08);color:var(--ac)}
html[data-mkd="1"] .market-filter-wrap{margin:0}
html[data-mkd="1"] .market-filter-wrap>.market-actions,html[data-mkd="1"] .market-filter-wrap>.market-main-tabs{display:none}
html[data-mkd="1"] .market-list.player-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 8px;margin-top:11px}
html[data-mkd="1"] .player-market-card .market-item-price{padding:2px 0 3px;font-size:10.5px;letter-spacing:-.1px}
html[data-mkd="1"] .player-market-card .market-price{height:33px;min-height:33px;border-radius:9px;font-size:11px;font-weight:900;
  background:linear-gradient(180deg,#35ea96,#1bb573);border:0;color:#04150d;box-shadow:0 2px 0 #0a6a45}
html[data-mkd="1"] .player-market-card .market-price.owned{background:rgba(46,224,138,.12);color:var(--ac);box-shadow:none}
`,
    /* ============ 2 · Clash — رف دكان مبهج ============ */
    "2": `
html[data-mkd="2"] #app{padding-left:14px;padding-right:14px}
html[data-mkd="2"] .market-sticky{padding-top:calc(10px + var(--sat));margin:calc(-14px - var(--sat)) 0 0;padding-bottom:10px;
  background:radial-gradient(130% 90% at 50% -20%,rgba(245,196,81,.18),transparent 62%),linear-gradient(180deg,#0a1c13,#07130d 88%);
  border-bottom:1px solid rgba(245,196,81,.16);box-shadow:0 12px 28px rgba(0,0,0,.45)}
html[data-mkd="2"] .market-hdr{grid-template-columns:auto minmax(0,1fr) auto auto;align-items:center;gap:7px;margin-bottom:11px}
html[data-mkd="2"] #bk{order:0;width:36px;height:36px;min-height:0;padding:0;border-radius:50%;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);color:var(--tx);display:grid;place-items:center}
html[data-mkd="2"] #bk svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
html[data-mkd="2"] .market-hdr .l{order:1;justify-self:start}
html[data-mkd="2"] .market-hdr .pos{font-size:23px;font-weight:900;line-height:1;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.5),0 0 18px rgba(46,224,138,.25)}
html[data-mkd="2"] #market-points{order:2;display:inline-flex;flex-direction:row;align-items:center;gap:3px;min-height:0;padding:7px 8px;font-size:10px;border-radius:999px;border:1px solid rgba(245,196,81,.45);background:linear-gradient(180deg,#3a2a06,#1c1503);color:#ffe9a8;font-size:11px;font-weight:900}
html[data-mkd="2"] #market-points b{font-size:10px;line-height:1}
html[data-mkd="2"] #market-points small{font-size:10.5px;color:#f5c451;line-height:1}
html[data-mkd="2"] #market-wallet{order:3;font-size:14.5px;font-weight:900;gap:7px;padding:6px 7px 6px 13px;border-radius:999px;
  border:2px solid rgba(245,196,81,.55);background:linear-gradient(180deg,#4c3809,#241a05);color:#ffe9a8;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 3px 0 #140e02}
html[data-mkd="2"] #market-wallet b{font-variant-numeric:tabular-nums}
html[data-mkd="2"] .market-section-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;margin-bottom:12px;border-radius:999px;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.08)}
html[data-mkd="2"] .market-section-tabs .market-main-tab{min-height:34px;border:0;border-radius:999px;background:none;color:var(--mu);font-size:13px;font-weight:900}
html[data-mkd="2"] .market-section-tabs .market-main-tab.active{background:linear-gradient(180deg,#3bf09c,#16a866);color:#04150d;box-shadow:0 3px 0 #0a5c3a,0 6px 14px rgba(46,224,138,.28)}
html[data-mkd="2"] .mkd-tiles{display:flex;gap:8px;overflow-x:auto;margin-bottom:12px;padding:2px 0 5px;scrollbar-width:none}
html[data-mkd="2"] .mkd-tiles::-webkit-scrollbar{display:none}
html[data-mkd="2"] .mkd-tiles .market-main-tab{flex:0 0 76px;height:74px;min-height:74px;padding:6px 4px;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
  font-size:11.5px;font-weight:900;background:linear-gradient(180deg,#133122,#0a1f15);border:1px solid rgba(255,255,255,.11);
  box-shadow:0 3px 0 rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.08);color:#d8eee2}
html[data-mkd="2"] .mkd-tiles .market-main-tab::before{content:"";width:22px;height:22px;background-color:currentColor;
  -webkit-mask:var(--ico) center/contain no-repeat;mask:var(--ico) center/contain no-repeat}
html[data-mkd="2"] .mkd-tiles [data-market-category="PLAYERS"]{--ico:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'><circle cx='12' cy='8' r='3.6'/><path d='M4.6 20c1.3-3.7 4.1-5.5 7.4-5.5s6.1 1.8 7.4 5.5'/></svg>")}
html[data-mkd="2"] .mkd-tiles [data-market-category="COACH"]{--ico:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'><rect x='5' y='4.5' width='14' height='16.5' rx='2.5'/><path d='M9.5 4.5h5v3h-5z'/><path d='M9 11.5h6M9 15h4'/></svg>")}
html[data-mkd="2"] .mkd-tiles [data-market-category="FORMATION"]{--ico:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'><rect x='3' y='5' width='18' height='14' rx='2.5'/><path d='M12 5v14'/><circle cx='12' cy='12' r='2.6'/></svg>")}
html[data-mkd="2"] .mkd-tiles [data-market-category="BAGS"]{--ico:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'><rect x='3' y='7.5' width='11' height='13' rx='2.5'/><path d='M8 4.5h10a2.5 2.5 0 0 1 2.5 2.5v10'/></svg>")}
html[data-mkd="2"] .mkd-tiles .market-main-tab.active{background:linear-gradient(180deg,#33e894,#0e7a4c);color:#04150d;border-color:rgba(245,196,81,.65);box-shadow:0 3px 0 #073a24,0 8px 18px rgba(46,224,138,.3)}
html[data-mkd="2"] .mkd-tiles .market-points-tab{order:9;flex-direction:column;gap:2px;background:linear-gradient(180deg,#5a4209,#2a1f05);border-color:rgba(245,196,81,.5);color:#ffe9a8}
html[data-mkd="2"] .mkd-tiles .market-points-tab b{font-size:10.5px;font-weight:800;line-height:1.1}
html[data-mkd="2"] .mkd-tiles .market-points-tab small{font-size:11px;font-weight:900;color:#f5c451;line-height:1}
html[data-mkd="2"] .mkd-tiles .market-points-tab::before{content:"";width:22px;height:22px;background-color:currentColor;
  -webkit-mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'><path d='m12 3.6 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.8z'/></svg>") center/contain no-repeat;
  mask:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'><path d='m12 3.6 2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.8z'/></svg>") center/contain no-repeat}
html[data-mkd="2"] .mkd-tiles .market-points-tab b{font-size:11.5px}
html[data-mkd="2"] .mkd-tiles .market-points-tab small{font-size:11px;color:#f5c451;font-variant-numeric:tabular-nums}
html[data-mkd="2"] .mkd-searchrow{display:flex;gap:8px;align-items:center}
html[data-mkd="2"] .mkd-searchrow .market-search-box{flex:1;min-width:0;margin:0;display:block}
html[data-mkd="2"] .market-search{height:44px;border-radius:999px;background:rgba(0,0,0,.38);border:1px solid rgba(245,196,81,.22);font-size:13px;padding-inline:16px 42px;
  background-image:${MAG};background-repeat:no-repeat;background-size:18px 18px;background-position:right 15px center}
html[data-mkd="2"] #market-filter-toggle{flex:0 0 44px;width:44px;height:44px;min-height:0;padding:0;border-radius:50%;background:linear-gradient(180deg,#5a4209,#2a1f05);border:1px solid rgba(245,196,81,.5);color:#ffe9a8;box-shadow:0 3px 0 #140e02}
html[data-mkd="2"] #market-filter-toggle span{display:none}
html[data-mkd="2"] .market-filter-wrap{margin:0}
html[data-mkd="2"] .market-filter-wrap>.market-actions,html[data-mkd="2"] .market-filter-wrap>.market-main-tabs{display:none}
html[data-mkd="2"] .market-list.player-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 10px;margin-top:14px}
html[data-mkd="2"] .market-item.player-market-card{padding:10px 8px 8px;border-radius:16px;background:linear-gradient(180deg,#102a1c,#0a1b12 72%);
  border:1px solid rgba(255,255,255,.09);box-shadow:0 6px 0 rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.06);gap:7px}
html[data-mkd="2"] .player-market-card .market-item-price{padding:5px 8px;border-radius:999px;background:rgba(245,196,81,.1);border:1px solid rgba(245,196,81,.24);font-size:11px}
html[data-mkd="2"] .player-market-card .market-price{height:40px;min-height:40px;border-radius:12px;font-size:13px;font-weight:900;
  background:linear-gradient(180deg,#46f2a4,#18a868);border:0;color:#04150d;box-shadow:0 3px 0 #0a5c3a}
html[data-mkd="2"] .player-market-card .market-price.owned{background:rgba(46,224,138,.12);color:var(--ac);box-shadow:none}
`,
    /* ============ 3 · eFootball — قايمة سوق مدمجة ============ */
    "3": `
html[data-mkd="3"] #app{padding-left:14px;padding-right:14px}
html[data-mkd="3"] .market-sticky{padding-top:calc(8px + var(--sat));margin:calc(-14px - var(--sat)) 0 0;padding-bottom:6px;background:#07130d;border-bottom:1px solid rgba(255,255,255,.09)}
html[data-mkd="3"] .market-hdr{grid-template-columns:auto minmax(0,1fr) auto;gap:8px;margin-bottom:4px}
html[data-mkd="3"] #bk{order:0;width:30px;height:30px;min-height:0;padding:0;border:0;background:none;color:var(--tx);display:grid;place-items:center}
html[data-mkd="3"] #bk svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
html[data-mkd="3"] .market-hdr .l{order:1;justify-self:start}
html[data-mkd="3"] .market-hdr .pos{font-size:17px;font-weight:900;line-height:1}
html[data-mkd="3"] #market-wallet{order:2;font-size:13px;font-weight:800;gap:5px;padding:4px 9px;border-radius:8px;background:transparent;border:1px solid rgba(245,196,81,.25);color:var(--gold)}
html[data-mkd="3"] .market-section-tabs{display:flex;gap:16px;margin:0 0 4px;padding:0 1px}
html[data-mkd="3"] .market-section-tabs .market-main-tab{flex:0 0 auto;min-height:0;padding:0 0 6px;border:0;border-radius:0;background:none;color:var(--mu);font-size:12px;font-weight:800;position:relative}
html[data-mkd="3"] .market-section-tabs .market-main-tab.active{color:#fff;background:none;box-shadow:none}
html[data-mkd="3"] .market-section-tabs .market-main-tab.active::after{content:"";position:absolute;inset-inline:0;bottom:0;height:2px;border-radius:2px;background:var(--ac)}
html[data-mkd="3"] .mkd-seg{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:8px;border-bottom:1px solid rgba(255,255,255,.08)}
html[data-mkd="3"] .mkd-seg .market-main-tab{min-height:34px;padding:0 2px;border:0;border-radius:0;background:none;color:var(--mu);font-size:11.5px;font-weight:800;position:relative;white-space:nowrap}
html[data-mkd="3"] .mkd-seg .market-main-tab.active{color:var(--ac);background:none;box-shadow:none}
html[data-mkd="3"] .mkd-seg .market-main-tab.active::after{content:"";position:absolute;inset-inline:12%;bottom:-1px;height:2px;border-radius:2px;background:var(--ac)}
html[data-mkd="3"] .mkd-seg .market-points-tab{flex-direction:row;gap:4px;color:#f5c451}
html[data-mkd="3"] .mkd-seg .market-points-tab b{font-size:11px}
html[data-mkd="3"] .mkd-seg .market-points-tab small{font-size:10.5px}
html[data-mkd="3"] .mkd-searchrow{display:flex;gap:8px;align-items:center;margin-bottom:7px}
html[data-mkd="3"] .mkd-searchrow .market-search-box{flex:1;min-width:0;margin:0;display:block}
html[data-mkd="3"] .market-search{height:36px;border-radius:9px;background:#0d2317;border:1px solid var(--line);font-size:12.5px;padding-inline:12px 34px;
  background-image:${MAG};background-repeat:no-repeat;background-size:15px 15px;background-position:right 11px center}
html[data-mkd="3"] #market-filter-toggle{flex:0 0 36px;width:36px;height:36px;min-height:0;padding:0;border-radius:9px;background:#0d2317}
html[data-mkd="3"] #market-filter-toggle span{display:none}
html[data-mkd="3"] .mkd-sort{display:flex;gap:6px;overflow-x:auto;padding-bottom:3px;scrollbar-width:none}
html[data-mkd="3"] .mkd-sort::-webkit-scrollbar{display:none}
html[data-mkd="3"] .mkd-sort .market-position-choice{flex:0 0 auto;height:26px;padding:0 9px;border-radius:7px;font-size:10.5px;font-weight:800;background:transparent;border:1px solid rgba(255,255,255,.08);color:var(--mu)}
html[data-mkd="3"] .mkd-sort .market-position-choice.active{border-color:rgba(46,224,138,.4);background:rgba(46,224,138,.07);color:var(--ac)}
html[data-mkd="3"] .market-filter-wrap{margin:0}
html[data-mkd="3"] .market-filter-wrap>.market-actions,html[data-mkd="3"] .market-filter-wrap>.market-main-tabs{display:none}
html[data-mkd="3"] .market-list{display:block;margin-top:2px}
html[data-mkd="3"] .market-item.player-market-card{display:grid;grid-template-columns:60px minmax(0,1fr) 106px;grid-template-rows:auto auto;align-items:center;
  gap:1px 10px;padding:8px 0;border:0;border-bottom:1px solid rgba(255,255,255,.07);border-radius:0;background:transparent;
  content-visibility:visible;contain-intrinsic-size:auto}
html[data-mkd="3"] .mkd-thumb{grid-column:1;grid-row:1/3;position:relative;width:60px;height:82px;overflow:hidden;align-self:center}
html[data-mkd="3"] .mkd-thumb .fc{position:absolute;top:0;right:0;width:122px;flex:none;transform:scale(.492);transform-origin:top right;margin:0;box-shadow:none}
html[data-mkd="3"] .mkd-info{grid-column:2;grid-row:1/3;min-width:0;display:flex;flex-direction:column;gap:3px}
html[data-mkd="3"] .mkd-info .nm{font-size:13.5px;font-weight:800;color:#eef7f1;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:right}
html[data-mkd="3"] .mkd-info .meta{font-size:11px;font-weight:700;color:var(--mu);display:flex;gap:7px;align-items:center;direction:ltr;justify-content:flex-end}
html[data-mkd="3"] .mkd-info .meta b{color:#eef7f1;font-size:12px}
html[data-mkd="3"] .mkd-info .meta i{font-style:normal;color:var(--ac);font-weight:800}
html[data-mkd="3"] .player-market-card .market-item-price{grid-column:3;grid-row:1;text-align:end;padding:0;font-size:11px;color:var(--gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html[data-mkd="3"] .player-market-card .market-price{grid-column:3;grid-row:2;justify-self:end;width:100px;height:30px;min-height:30px;padding:0 6px;border-radius:8px;font-size:11px;font-weight:800;
  background:rgba(46,224,138,.1);border:1px solid rgba(46,224,138,.42);color:var(--ac);box-shadow:none}
html[data-mkd="3"] .player-market-card .market-price.owned{color:var(--ac);border-color:rgba(46,224,138,.3)}
`,
    /* ============ 4 · كيت طارق ============ */
    "4": `
html[data-mkd="4"] #app{padding-left:14px;padding-right:14px}
/* خلفية الاستاد: على body::before نفسه (position:fixed من app.css) وبس على شاشة السوق.
   مفيش background-attachment:fixed خالص — iOS Safari مش بيرسمه. */
html.mkd-market{background:#04101a}
/* body ليه خلفية معتمة في app.css، فلازم تتشال عشان طبقة ::before تبان */
html.mkd-market body{background:transparent}
html.mkd-market body::before{background:#04101a url(assets/market-kit/stadium.png) center top/cover no-repeat}
html[data-mkd="4"] .market-sticky{padding-top:calc(28px + var(--sat));margin:calc(-14px - var(--sat)) 0 0;padding-bottom:6px;
  background:linear-gradient(180deg,rgba(4,16,26,.97) 0%,rgba(4,16,26,.94) 72%,rgba(4,16,26,.88) 100%);
  -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-bottom:1px solid rgba(120,180,200,.14);z-index:15;
  margin-inline:-14px;padding-inline:14px}
html[data-mkd="4"] .kit-top{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
html[data-mkd="4"] .kit-title{display:flex;justify-content:flex-start}
html[data-mkd="4"] .kit-title .l{display:block;min-width:0}
html[data-mkd="4"] .kit-title .pos{font-size:29px;font-weight:900;color:#fff;line-height:1;letter-spacing:-.4px;text-shadow:0 3px 10px rgba(0,0,0,.65)}
html[data-mkd="4"] .kit-pills{display:flex;flex-direction:column;align-items:flex-end;gap:7px}
html[data-mkd="4"] .kit-pill{direction:rtl;display:inline-flex;align-items:center;justify-content:space-between;gap:6px;width:143px;height:33px;padding:0 4px 0 9px;border-radius:999px;
  background:linear-gradient(180deg,#2f4049,#16232d 62%,#0e1922);border:1.5px solid #c9a94e;color:#f0c463;
  font-size:14px;font-weight:900;line-height:1;box-shadow:0 0 11px rgba(201,169,78,.35),inset 0 1px 0 rgba(255,255,255,.16)}
html[data-mkd="4"] .kit-pill b{font-variant-numeric:tabular-nums}
html[data-mkd="4"] .kit-pill .kit-ggcoin{width:20px;height:20px;flex:none;background:url(assets/home/gg-coin-36.png) center/contain no-repeat;border-radius:50%;
  border:1px solid rgba(255,226,150,.9);box-shadow:0 0 5px rgba(245,196,81,.45),0 1px 2px rgba(0,0,0,.55)}
html[data-mkd="4"] .kit-pill .kit-eu,html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price .kit-eu,
html[data-mkd="4"] .trade-grid .market-item-price .kit-eu{display:block;flex:none;border-radius:50%;
  background:${EURO_URL} center/contain no-repeat;
  border:0;box-shadow:0 1px 3px rgba(0,0,0,.45)}
html[data-mkd="4"] .kit-pill .kit-eu{width:20px;height:20px}
html[data-mkd="4"] .kit-pill .kit-eu::before,html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price .kit-eu::before,
html[data-mkd="4"] .trade-grid .market-item-price .kit-eu::before{content:none}
html[data-mkd="4"] .kit-pill .plus{width:20px;height:20px;flex:none;margin-inline-start:1px;background:url(assets/market-kit/plus.png) center/contain no-repeat}
html[data-mkd="4"] .kit-switch{height:52px;margin:0 0 12px;padding:4px;border-radius:999px;
  background:linear-gradient(180deg,#16252f,#0a141c 70%);border:1.5px solid rgba(120,175,195,.5);
  box-shadow:inset 0 2px 6px rgba(0,0,0,.6),0 2px 0 rgba(0,0,0,.3)}
html[data-mkd="4"] .kit-switch .market-section-tabs{display:flex;height:100%;gap:0;margin:0}
html[data-mkd="4"] .kit-switch .market-main-tab{flex:1;min-height:0;border:0;border-radius:999px;background:transparent;color:#9fb6c2;font-size:14px;font-weight:900;box-shadow:none;padding:0}
html[data-mkd="4"] .kit-switch .market-main-tab.active{color:#04150d;background:linear-gradient(180deg,#4ff0a6,#16a866 78%);
  box-shadow:0 0 16px rgba(46,224,138,.6),inset 0 1px 0 rgba(255,255,255,.5)}
html[data-mkd="4"] .trade-subtabs{display:flex;gap:0;height:52px;margin:0 0 12px;padding:4px;border-radius:999px;
  background:linear-gradient(180deg,#16252f,#0a141c 70%);border:1.5px solid rgba(120,175,195,.5);
  box-shadow:inset 0 2px 6px rgba(0,0,0,.6),0 2px 0 rgba(0,0,0,.3)}
html[data-mkd="4"] .trade-subtabs .market-main-tab{flex:1;min-height:0;height:100%;border:0;border-radius:999px;background:transparent;
  color:#9fb6c2;font-size:14px;font-weight:900;box-shadow:none;padding:0;display:flex;align-items:center;justify-content:center;gap:5px}
html[data-mkd="4"] .trade-subtabs .market-main-tab.active{color:#04150d;background:linear-gradient(180deg,#4ff0a6,#16a866 78%);
  box-shadow:0 0 16px rgba(46,224,138,.6),inset 0 1px 0 rgba(255,255,255,.5)}
html[data-mkd="4"] .trade-subtabs .trade-count{background:rgba(4,21,13,.18);color:inherit;font-size:11px;line-height:16px}
html[data-mkd="4"] .kit-cats{display:flex;gap:7px;margin:0 0 13px}
html[data-mkd="4"] .kit-cats .market-main-tab{flex:1 1 0;min-width:0;height:90px;min-height:90px;padding:8px 2px 7px;border-radius:15px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;color:#e6f6ee;font-size:11.5px;font-weight:800;
  background:linear-gradient(180deg,#1a2b38,#0c1a24 70%);border:1.5px solid rgba(120,175,195,.55);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 -10px 16px rgba(0,0,0,.45),0 3px 0 rgba(0,0,0,.35)}
html[data-mkd="4"] .kit-cats .market-main-tab::before{content:"";width:26px;height:26px;background-repeat:no-repeat;background-size:contain;background-position:center;opacity:.95}
html[data-mkd="4"] .kit-cats .kit-cat-0::before{background-image:url(assets/market-kit/ic_players.png)}
html[data-mkd="4"] .kit-cats .kit-cat-1::before{background-image:url(assets/market-kit/ic_coach.png)}
html[data-mkd="4"] .kit-cats .kit-cat-2::before{background-image:url(assets/market-kit/ic_formation.png)}
html[data-mkd="4"] .kit-cats .kit-cat-3::before{background-image:url(assets/market-kit/ic_bags.png)}
html[data-mkd="4"] .kit-cats .market-main-tab.active{color:#eafff5;border-color:#35e08a;
  background:linear-gradient(180deg,#1d4433,#0d2a1e 72%);
  box-shadow:0 0 18px rgba(46,224,138,.75),inset 0 0 16px rgba(46,224,138,.28),inset 0 1px 0 rgba(255,255,255,.2),0 3px 0 rgba(0,0,0,.35)}
html[data-mkd="4"] .kit-search{display:flex;gap:8px;align-items:center;margin:0}
html[data-mkd="4"] .kit-search .market-search-box{flex:1;min-width:0;margin:0;display:block}
html[data-mkd="4"] .market-search{height:52px;border-radius:26px;font-size:13.5px;color:#d8eef4;padding:0 18px 0 46px;
  background-color:rgba(8,24,40,.9);border:1.5px solid rgba(70,190,185,.55);
  background-image:url(assets/market-kit/magnifier_clean.png);background-repeat:no-repeat;background-size:20px 20px;background-position:left 16px center;
  box-shadow:0 0 20px rgba(40,210,190,.16),inset 0 0 14px rgba(0,0,0,.55)}
html[data-mkd="4"] .market-search::placeholder{color:#9fb8c2}
html[data-mkd="4"] #market-filter-toggle{flex:0 0 52px;width:52px;height:52px;min-height:0;padding:0;border:0;border-radius:15px;
  background:url(assets/market-kit/filter_clean.png) center/100% 100% no-repeat}
html[data-mkd="4"] #market-filter-toggle span{display:none}
html[data-mkd="4"] .market-filter-wrap{margin:0}
html[data-mkd="4"] .market-filter-wrap>.market-actions,html[data-mkd="4"] .market-filter-wrap>.market-main-tabs{display:none}
html[data-mkd="4"] .market-list.player-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 8px;margin-top:12px;padding:0;border-radius:0;background:none;box-shadow:none}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price,
html[data-mkd="4"] .trade-grid .market-item-price{display:inline-flex;align-items:center;justify-content:flex-end;gap:7px;height:26px;min-height:26px;flex:0 0 auto;line-height:1;padding:0 11px 0 1.5px;
  border-radius:999px;background:linear-gradient(180deg,#2f4049,#16232d 62%,#0e1922);border:1.5px solid #c9a94e;color:#f0c463;font-size:12px;font-weight:900;
  box-shadow:0 0 10px rgba(201,169,78,.32),inset 0 1px 0 rgba(255,255,255,.16)}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price b,
html[data-mkd="4"] .trade-grid .market-item-price b{font-variant-numeric:tabular-nums}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price .kit-eu,
html[data-mkd="4"] .trade-grid .market-item-price .kit-eu{width:23px;height:23px;font-size:11.5px;border-width:1.5px}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price,
html[data-mkd="4"] .trade-grid .market-item-price{height:26px;min-height:26px;font-size:12.5px}
html[data-mkd="4"] .trade-grid .market-item{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
html[data-mkd="4"] .trade-grid .market-item .market-price{width:100%}
html[data-mkd="4"] .trade-grid .kit-timer{display:block;font-size:10px;font-weight:800;color:#9fb8c2;text-align:center;margin:0}
html[data-mkd="4"] .trade-grid .trade-market-price{font-size:9.5px;color:#9fb8c2;margin:0}
html[data-mkd="4"] .trade-grid .trade-stale{font-size:9.5px;margin:0}
/* === Tarik design 672px -> 390px (scale 0.5804) === */
html[data-mkd="4"] .kit-pills{gap:10px}
html[data-mkd="4"] .kit-pill{width:122px;height:23px;padding:0 3px 0 7px;gap:5px;font-size:11px}
html[data-mkd="4"] .kit-pill .kit-ggcoin{width:13px;height:13px;border-width:1px}
html[data-mkd="4"] .kit-pill .kit-eu{width:13px;height:13px;font-size:8px;border-width:1px}
html[data-mkd="4"] .kit-pill .plus{width:18px;height:18px}
html[data-mkd="4"] .kit-cats{gap:17px;margin:0 0 14px}
html[data-mkd="4"] .kit-cats .market-main-tab{height:77px;min-height:77px;border-radius:13px;font-size:10.5px;gap:4px}
html[data-mkd="4"] .kit-cats .market-main-tab::before{width:22px;height:22px}
html[data-mkd="4"] .market-search{height:56px;padding:0 48px 0 18px;
  background-position:right 16px center}
html[data-mkd="4"] #market-filter-toggle{flex:0 0 45px;width:45px;height:45px;border-radius:13px}
html[data-mkd="4"] .market-list.player-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:44px 32px;padding-inline:0;margin-inline:-10px}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price,
html[data-mkd="4"] .trade-grid .market-item-price{height:34px;min-height:34px;font-size:15px;font-weight:900;color:#2b1c02;
  padding:0 12px 0 4px;gap:8px;justify-content:flex-start;border:1.5px solid #c9a24a;text-shadow:none;
  background:linear-gradient(180deg,#f9e4aa,#e3c073 62%,#d9b163);box-shadow:0 2px 6px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.65)}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price .kit-eu,
html[data-mkd="4"] .trade-grid .market-item-price .kit-eu{width:18px;height:18px;font-size:9.5px;border-width:1px;color:#ffe9a8}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-price,
html[data-mkd="4"] .trade-grid .market-price{height:44px;min-height:44px;font-size:14px}

html[data-mkd="4"] #market-list.player-grid .player-market-card .market-price,
html[data-mkd="4"] .trade-grid .market-price{position:relative;height:46px;min-height:46px;padding:0;border:0;border-radius:10px;color:#fff;
  font-size:13.5px;font-weight:900;text-shadow:0 1px 3px rgba(0,0,0,.55);letter-spacing:.2px;
  background:url(assets/market-kit/buy_clean.png) center/100% 100% no-repeat;box-shadow:none}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-price::before,
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-price::after,
html[data-mkd="4"] .trade-grid .market-price::before,
html[data-mkd="4"] .trade-grid .market-price::after{content:none}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-price.owned,
html[data-mkd="4"] .trade-grid .market-price.owned{filter:grayscale(.4) brightness(.85)}

/* === زرار السعر الدهبي: هو نفسه زرار الشراء (كليك = شراء فوري) === */
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-price{display:none!important}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price{
  position:relative;display:flex;align-items:center;justify-content:center;
  width:100%;height:36px;min-height:36px;margin:0;padding:0 6px 0 25px;
  border:0;border-radius:0;box-shadow:none;text-shadow:none;
  background:url(assets/market-kit/price_gold.png) center/100% 100% no-repeat;
  color:#0c0c0c;font-size:14px;font-weight:900;line-height:1;letter-spacing:-.2px;
  -webkit-tap-highlight-color:transparent;cursor:pointer}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price b{color:#0c0c0c;font:inherit}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price .kit-goldcoin{
  position:absolute;left:5px;top:50%;width:20px;height:20px;margin-top:-10px;flex:none;
  background:${EURO_URL} center/contain no-repeat;border:0;box-shadow:0 1px 3px rgba(0,0,0,.45);border-radius:50%}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price:active{transform:scale(.97)}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price[data-kit-topup]{
  padding:0 4px;font-size:12.5px;letter-spacing:0}
html[data-mkd="4"] #market-list.player-grid .player-market-card .market-item-price[data-kit-inert]{cursor:default}
html[data-mkd="4"] #market-list .market-item:not(.player-market-card) .market-price{
  width:132px;height:36px;min-height:36px;border:0;border-radius:0;box-shadow:none;text-shadow:none;
  background:url(assets/market-kit/price_gold.png) center/100% 100% no-repeat;
  color:#0c0c0c;font-size:12.5px;font-weight:900;padding:0 6px}

/* === تريد: زرار السعر = نفس زرار السعر الدهبي بتاع السوق بالظبط === */
html[data-mkd="4"] .trade-grid .trade-price-btn{position:relative;display:flex;align-items:center;justify-content:center;
  width:100%;height:36px;min-height:36px;margin:0;padding:0 6px 0 25px;border:0;border-radius:0;
  box-shadow:none;text-shadow:none;-webkit-tap-highlight-color:transparent;
  background:url(assets/market-kit/price_gold.png) center/100% 100% no-repeat;
  color:#0c0c0c;font-size:14px;font-weight:900;line-height:1;letter-spacing:-.2px}
html[data-mkd="4"] .trade-grid .trade-price-btn b{color:#0c0c0c;font:inherit;font-variant-numeric:tabular-nums}
html[data-mkd="4"] .trade-grid .trade-price-btn .kit-eu{position:absolute;left:5px;top:50%;display:block;width:20px;height:20px;margin-top:-10px;flex:none;
  background:${EURO_URL} center/contain no-repeat;border-radius:50%;border:0;box-shadow:0 1px 3px rgba(0,0,0,.45)}
html[data-mkd="4"] .trade-grid .trade-price-btn .kit-eu::before{content:none}
html[data-mkd="4"] .trade-grid button.trade-price-btn:active{transform:scale(.97)}
html[data-mkd="4"] .trade-grid button.trade-price-btn[disabled]{filter:grayscale(.45) brightness(.9)}
html[data-mkd="4"] .trade-grid span.trade-price-btn{cursor:default}
`
  };

  function injectCSS() {
    if (document.getElementById("gg-mkd-style")) return;
    var style = document.createElement("style");
    style.id = "gg-mkd-style";
    style.textContent = CSS[variant] || "";
    document.head.appendChild(style);
  }

  function el(tag, cls, html) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html != null) node.innerHTML = html;
    return node;
  }

  var BACK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  /* زرار السعر الدهبي = زرار الشراء نفسه. الحالة بتيجي من data-buy-state
     اللي السوق بيحطها على الكارت (ok / poor / owned / noprice / noclub). */
  function applyKitPrices(scope) {
    var root = scope || document;
    root.querySelectorAll("#market-list .player-market-card").forEach(function (card) {
      var price = card.querySelector(".market-item-price");
      if (!price) return;
      var btn = card.querySelector(".market-price");
      var state = card.getAttribute("data-buy-state") || "ok";
      if (price.getAttribute("data-kit-price") === state) return;
      price.setAttribute("data-kit-price", state);
      var raw = price.textContent.replace(/السعر/g, "").replace(/🪙/g, "").replace(/\s+/g, " ").trim();
      price.classList.remove("kit-topup");
      price.removeAttribute("data-kit-topup");
      price.removeAttribute("data-kit-inert");
      ["data-buy-player", "data-buy-coach", "data-buy-formation"].forEach(function (a) { price.removeAttribute(a); });
      if (state === "poor") {
        price.innerHTML = "<b>اشحن رصيد</b>";
        price.classList.add("kit-topup");
        price.setAttribute("data-kit-topup", "1");
        price.setAttribute("role", "button");
        return;
      }
      if (state === "noprice") {
        var num = raw.match(/([\d,]+)\s*$/);
        if (num) raw = num[1];
      }
      price.innerHTML = '<i class="kit-goldcoin"></i><b>' + raw + "</b>";
      if (btn && (state === "ok" || state === "noclub")) {
        if (btn.dataset.buyPlayer !== undefined) price.setAttribute("data-buy-player", btn.dataset.buyPlayer);
        if (btn.dataset.buyCoach !== undefined) price.setAttribute("data-buy-coach", btn.dataset.buyCoach);
        if (btn.dataset.buyFormation !== undefined) price.setAttribute("data-buy-formation", btn.dataset.buyFormation);
        price.setAttribute("role", "button");
      } else {
        price.setAttribute("data-kit-inert", "1");
        price.removeAttribute("role");
      }
    });
    root.querySelectorAll(".trade-grid .market-item").forEach(function (card) {
      var price = card.querySelector(".market-item-price");
      if (!price || price.getAttribute("data-kit-price")) return;
      price.setAttribute("data-kit-price", "1");
      var raw = price.textContent.replace(/السعر/g, "").trim();
      var timer = "";
      var hit = raw.match(/⏱\s*\S+/);
      if (hit) { timer = hit[0]; raw = raw.replace(hit[0], ""); }
      var txt = raw.replace(/🪙/g, "").replace(/\s+/g, " ").trim();
      price.innerHTML = '<b>' + txt + '</b><i class="kit-eu"></i>';
      if (timer && !card.querySelector(".kit-timer")) {
        var chip = el("small", "kit-timer");
        chip.textContent = timer;
        price.parentNode.insertBefore(chip, price.nextSibling);
      }
    });
  }

  /* «اشحن رصيد» بينقل لشاشة شحن الرصيد على طول، من غير أي رسالة. */
  function bindTopup() {
    var list = document.getElementById("market-list");
    if (!list || list.getAttribute("data-kit-topup-bound")) return;
    list.setAttribute("data-kit-topup-bound", "1");
    list.addEventListener("click", function (event) {
      var target = event.target && event.target.closest ? event.target.closest("[data-kit-topup]") : null;
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      /* شحن رصيد الكوينز (اليورو) مش GG Coins */
      if (typeof window.screenTopup === "function") window.screenTopup();
      else if (typeof window.screenGGPoints === "function") window.screenGGPoints("topup");
    }, true);
    /* الكروت بتتضاف مع السكرول، فبنعيد التنسيق على اللي جديد. */
    if (window.MutationObserver) {
      new MutationObserver(function () { try { applyKitPrices(list); } catch (e) { } })
        .observe(list, { childList: true, subtree: true });
    }
  }

  function restructure() {
    var sticky = document.querySelector(".market-sticky");
    if (!sticky || sticky.getAttribute("data-mkd") === variant) return;
    sticky.setAttribute("data-mkd", variant);

    var hdr = sticky.querySelector(".market-hdr");
    if (!hdr) return;
    var logo = hdr.querySelector(".market-logo"); if (logo) logo.remove();
    var cnt = hdr.querySelector(".cnt"); if (cnt) cnt.remove();
    var bk = hdr.querySelector("#bk");
    if (bk) bk.innerHTML = BACK_SVG;
    bk && bk.setAttribute("aria-label", "رجوع");

    var sectionTabs = sticky.querySelector(".market-section-tabs");
    var wrap = sticky.querySelector(".market-filter-wrap");
    var actions = wrap && wrap.querySelector(".market-actions");
    var mainTabs = wrap && wrap.querySelector(".market-main-tabs");
    var searchBox = wrap && wrap.querySelector(".market-search-box");
    var panel = wrap && wrap.querySelector(".market-filter-panel");
    var filterBtn = wrap && wrap.querySelector("#market-filter-toggle");
    var searchToggle = wrap && wrap.querySelector("#market-search-toggle");
    if (searchToggle) searchToggle.remove();
    if (actions) actions.remove();

    if (wrap) sticky.querySelectorAll("[data-market-category]").forEach(function (b) {
      var label = (b.textContent || "").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").trim();
      if (label && label !== b.textContent.trim()) b.textContent = label;
    });

    if (variant === "4") {
      var kitTop = el("div", "kit-top");
      var titleRow = el("div", "kit-title");
      var titleL = hdr.querySelector(".l");
      if (titleL) titleRow.appendChild(titleL);
      kitTop.appendChild(titleRow);
      var pills = el("div", "kit-pills");
      var pointsBtn = mainTabs && mainTabs.querySelector("#market-points");
      var walletBtn = hdr.querySelector("#market-wallet");
      if (!pointsBtn && walletBtn) {
        /* وضع تريد مش بيرسم تاب الأقسام، فبنعمل بار GG بنفسه بالرصيد الحقيقي */
        var ggBal = (window.GGPoints && typeof window.GGPoints.balance === "function")
          ? formatCoins(window.GGPoints.balance()) : "0";
        pointsBtn = el("button", "kit-pill");
        pointsBtn.id = "market-points";
        pointsBtn.type = "button";
        pointsBtn.innerHTML = '<span class="plus"></span><b>' + ggBal + '</b><i class="kit-ggcoin"></i>';
        pointsBtn.onclick = function () { if (typeof window.screenGGPoints === "function") window.screenGGPoints("topup"); };
      }
      if (pointsBtn) {
        var balEl = pointsBtn.querySelector("small");
        var balTxt = balEl ? balEl.textContent.trim() : "0";
        pointsBtn.className = "kit-pill";
        pointsBtn.innerHTML = '<span class="plus"></span><b>' + balTxt + '</b><i class="kit-ggcoin"></i>';
      }
      if (pointsBtn) pills.appendChild(pointsBtn);
      if (walletBtn) {
        var coinsEl = walletBtn.querySelector("b");
        var coinsTxt = coinsEl ? coinsEl.textContent.trim() : "0";
        walletBtn.className = "kit-pill";
        walletBtn.innerHTML = '<span class="plus"></span><b>' + coinsTxt + '</b><i class="kit-eu"></i>';
        pills.appendChild(walletBtn);
      }
      kitTop.appendChild(pills);
      sticky.insertBefore(kitTop, hdr);
      var bk4 = hdr.querySelector("#bk"); if (bk4) bk4.remove();
      hdr.remove();
      if (sectionTabs) {
        var sw = el("div", "kit-switch");
        sticky.insertBefore(sw, wrap);
        sw.appendChild(sectionTabs);
      }
      if (wrap) {
        var cats = el("div", "kit-cats");
        sticky.insertBefore(cats, wrap);
        if (mainTabs) mainTabs.querySelectorAll("[data-market-category]").forEach(function (b, i) {
          cats.appendChild(b);
          b.classList.add("kit-cat", "kit-cat-" + i);
        });
        if (mainTabs) mainTabs.remove();
        var srow = el("div", "kit-search");
        if (searchBox) srow.appendChild(searchBox);
        if (filterBtn) srow.appendChild(filterBtn);
        sticky.insertBefore(srow, wrap);
      }
      applyKitPrices(document);
      bindTopup();
    }

    if (variant === "1") {
      var top = el("div", "mkd-top");
      sticky.insertBefore(top, hdr);
      top.appendChild(hdr);
      if (sectionTabs) top.appendChild(sectionTabs);
      var row = el("div", "mkd-searchrow");
      if (searchBox) row.appendChild(searchBox);
      if (filterBtn) row.appendChild(filterBtn);
      sticky.insertBefore(row, wrap);
      var rail = el("div", "mkd-rail");
      if (mainTabs) mainTabs.querySelectorAll("[data-market-category]").forEach(function (b) { rail.appendChild(b); });
      var pts1 = mainTabs && mainTabs.querySelector("#market-points");
      if (pts1) hdr.appendChild(pts1);
      sticky.insertBefore(rail, wrap);
      var sortRail = el("div", "mkd-rail mkd-sort");
      if (panel) panel.querySelectorAll("[data-market-sort-rating],[data-market-sort-price]").forEach(function (b) { sortRail.appendChild(b); });
      sticky.insertBefore(sortRail, wrap);
      if (mainTabs) mainTabs.remove();
    }

    if (variant === "2") {
      var hero = el("div", "mkd-hero");
      sticky.insertBefore(hero, hdr);
      hero.appendChild(hdr);
      if (sectionTabs) hero.appendChild(sectionTabs);
      var tiles = el("div", "mkd-tiles");
      if (mainTabs) mainTabs.querySelectorAll("[data-market-category]").forEach(function (b) { tiles.appendChild(b); });
      var pts2 = mainTabs && mainTabs.querySelector("#market-points");
      if (pts2) hdr.appendChild(pts2);
      sticky.insertBefore(tiles, wrap);
      if (mainTabs) mainTabs.remove();
      var row2 = el("div", "mkd-searchrow");
      if (searchBox) row2.appendChild(searchBox);
      if (filterBtn) row2.appendChild(filterBtn);
      sticky.insertBefore(row2, wrap);
    }

    if (variant === "3") {
      var slim = el("div", "mkd-slim");
      sticky.insertBefore(slim, hdr);
      slim.appendChild(hdr);
      if (sectionTabs) slim.appendChild(sectionTabs);
      var seg = el("div", "mkd-seg");
      if (mainTabs) mainTabs.querySelectorAll("[data-market-category]").forEach(function (b) { seg.appendChild(b); });
      var pts3 = mainTabs && mainTabs.querySelector("#market-points");
      if (pts3) seg.appendChild(pts3);
      sticky.insertBefore(seg, wrap);
      if (mainTabs) mainTabs.remove();
      var row3 = el("div", "mkd-searchrow");
      if (searchBox) row3.appendChild(searchBox);
      if (filterBtn) row3.appendChild(filterBtn);
      sticky.insertBefore(row3, wrap);
      var sortRail3 = el("div", "mkd-sort");
      if (panel) panel.querySelectorAll("[data-market-sort-rating],[data-market-sort-price]").forEach(function (b) { sortRail3.appendChild(b); });
      sticky.insertBefore(sortRail3, wrap);
      // rows: thumbnail + name/rating/pos text
      sticky.parentNode.querySelectorAll("#market-list.player-grid .player-market-card").forEach(function (card) {
        if (card.getAttribute("data-mkd-row")) return;
        card.setAttribute("data-mkd-row", "1");
        var fc = card.querySelector(".fc");
        if (fc) {
          var thumb = el("div", "mkd-thumb");
          card.insertBefore(thumb, fc);
          thumb.appendChild(fc);
        }
        var info = el("div", "mkd-info");
        var nameEl = fc && (fc.querySelector(".shf-name") || fc.querySelector(".fc-ph-name"));
        var ratingEl = fc && fc.querySelector(".shf-rating");
        var posEl = fc && fc.querySelector(".shf-pos");
        var name = (nameEl && nameEl.textContent.trim()) || (fc && fc.getAttribute("data-gg-card")) || "";
        var rating = ratingEl ? ratingEl.textContent.trim() : "";
        var pos = posEl ? posEl.textContent.trim() : "";
        info.innerHTML = '<span class="nm">' + name.replace(/[<>&]/g, "") + "</span>" +
          '<span class="meta">' + (rating ? "<b>" + rating + "</b>" : "") + (pos ? "<i>" + pos + "</i>" : "") + "</span>";
        var price = card.querySelector(".market-item-price");
        if (price) price.textContent = price.textContent.replace(/^\s*السعر\s*/, "");
        card.insertBefore(info, price || null);
      });
    }
  }

  /* كلاس على html بيتحط وإحنا في السوق وبينشال أول ما نخرج منه، عشان خلفية الاستاد
     متسيبش أثرها على شاشة زي «حسابي». */
  function syncMarketClass() {
    document.documentElement.classList.toggle("mkd-market", !!document.querySelector(".market-sticky"));
  }

  var original = window.screenMarket;
  if (typeof original !== "function") return;
  var searchInit = false;
  window.screenMarket = function () {
    try {
      injectCSS();
      if (!searchInit && typeof marketContext === "object") { marketContext.searchOpen = true; searchInit = true; }
    } catch (e) { }
    var out = original.apply(this, arguments);
    try { restructure(); } catch (e) { console.error("mkd:", e); }
    try { syncMarketClass(); } catch (e) { }
    return out;
  };
  /* أي شاشة تانية بترسم في #app بتشيل الكلاس على طول. بيتسجل على طول مش جوه
     DOMContentLoaded لأن السكريبت بيتحمّل بعد ما الحدث ده بيحصل أصلًا. */
  function watchScreens() {
    var appRoot = document.getElementById("app");
    if (!appRoot || appRoot.getAttribute("data-mkd-watch")) return;
    appRoot.setAttribute("data-mkd-watch", "1");
    if (window.MutationObserver) {
      new MutationObserver(function () { try { syncMarketClass(); } catch (e) { } })
        .observe(appRoot, { childList: true });
    }
    syncMarketClass();
  }
  watchScreens();
  document.addEventListener("DOMContentLoaded", function () {
    try { injectCSS(); restructure(); } catch (e) { }
    watchScreens();
  });
})();
