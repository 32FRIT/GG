/* ================= مين اللاعب؟ — الشاشات ================= */
/* ملف مستقل: كل شاشات المود (البداية، اللعب، الرد، التخمين، النتيجة، طريقة اللعب)
   + الأونلاين على نفس PeerJS اللي اللعبة بتستخدمه (نفس peerOptions والـ TURN).
   المنطق كله في js/06f-guess-engine.js — هنا عرض وتنقّل بس.
   الدخول: window.GGGuess.open() (زرار «مين اللاعب؟» في شاشة ابدأ اللعب). */
(function () {
  "use strict";
  if (window.GGGuess) return;

  const ART = `<svg viewBox="0 0 120 120" aria-hidden="true">
<defs>
<linearGradient id="ggqCard" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8dffc8"/><stop offset="45%" stop-color="#2f8f62"/><stop offset="100%" stop-color="#0a2a1c"/></linearGradient>
<filter id="ggqGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="4"/></filter>
</defs>
<ellipse cx="58" cy="60" rx="44" ry="40" fill="#2ee08a" opacity=".18" filter="url(#ggqGlow)"/>
<ellipse cx="58" cy="110" rx="32" ry="6" fill="#000" opacity=".4" filter="url(#ggqGlow)"/>
<g transform="rotate(-13 58 60)">
<rect x="28" y="16" width="56" height="82" rx="14" fill="url(#ggqCard)" stroke="#d9ffe9" stroke-width="2.4"/>
<path d="M53 43 c0-6.4 9.4-6.4 9.4 0 c0 5.2-4.8 6.2-4.8 10.4" fill="none" stroke="#06231a" stroke-width="5.4" stroke-linecap="round" opacity=".82"/>
<circle cx="57.6" cy="63" r="3.9" fill="#06231a" opacity=".82"/>
<rect x="40" y="80" width="32" height="4.6" rx="2.3" fill="#06231a" opacity=".25"/>
</g>
<g>
<circle cx="94" cy="32" r="17" fill="#2ee08a" opacity=".2" filter="url(#ggqGlow)"/>
<circle cx="94" cy="32" r="14" fill="#0b2419" stroke="#5cf0a8" stroke-width="2.2"/>
<path d="M94 24.5 v9 M94 38.5 v.6" stroke="#eafff5" stroke-width="3" stroke-linecap="round"/>
</g>
</svg>`;

  const ART_CPU = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="12" y="16" width="40" height="32" rx="11" fill="#0d2c1f" stroke="#9fe9c6" stroke-width="2"/><circle cx="25" cy="31" r="4.2" fill="#5dffb0"/><circle cx="39" cy="31" r="4.2" fill="#5dffb0"/><path d="M25 41 h14" stroke="#8dffc8" stroke-width="2.6" stroke-linecap="round"/><path d="M32 16 V9 M22 16 V12 M42 16 V12" stroke="#5cf0a8" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  const ART_ONLINE = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="24" cy="26" r="8" fill="none" stroke="#f2fff8" stroke-width="2.6"/><path d="M10 48 c1-8 7-12 14-12 s13 4 14 12" fill="none" stroke="#f2fff8" stroke-width="2.6" stroke-linecap="round"/><circle cx="45" cy="24" r="6.4" fill="none" stroke="#5dffb0" stroke-width="2.4"/><path d="M34 44 c.8-6 5.4-9 11-9 s10 3 11 9" fill="none" stroke="#5dffb0" stroke-width="2.4" stroke-linecap="round"/></svg>`;

  const CSS = `
.ggq{display:flex;flex-direction:column;gap:11px;direction:rtl;min-height:calc(100dvh - 44px)}
.ggq.spread{justify-content:space-around}
.ggq-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 2px}
.ggq-head h1{margin:0;font-size:21px;font-weight:900;letter-spacing:-.2px;text-shadow:0 2px 10px rgba(0,0,0,.6)}
.ggq-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;font-size:11px;font-weight:900;line-height:1;background:rgba(46,224,138,.14);color:#8dffc8;border:1px solid rgba(46,224,138,.3)}
.ggq-chip.gold{background:rgba(245,196,81,.14);color:#ffd98a;border-color:rgba(245,196,81,.34)}
.ggq-hero{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;padding:16px 12px;border-radius:26px;
  background:radial-gradient(80% 120% at 50% -20%,rgba(46,224,138,.20),transparent 72%),linear-gradient(165deg,#123024,#08160f 70%);
  border:1px solid rgba(150,255,205,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 18px 34px -24px #000}
.ggq-hero .h-side{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}
.ggq-hero .h-side>span{display:block;width:92px}
.ggq-hero .h-side .fc{width:92px;filter:drop-shadow(0 12px 18px rgba(0,0,0,.6))}
.ggq-hero .h-side small{font-size:10.5px;font-weight:900;color:#9dbdb0}
.ggq-hero .vs{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:900;color:#0b2a1c;
  background:linear-gradient(180deg,#f4fff9,#c6ecd9);box-shadow:0 8px 18px -8px rgba(0,0,0,.8)}
.ggq-board{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;padding:14px 10px 12px;border-radius:26px;
  background:radial-gradient(90% 130% at 50% -10%,rgba(46,224,138,.18),transparent 70%),linear-gradient(165deg,#123024,#08160f 70%);
  border:1px solid rgba(150,255,205,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 18px 34px -24px #000}
.ggq-side{display:flex;flex-direction:column;align-items:center;gap:7px}
.ggq-side .fc{width:88px;filter:drop-shadow(0 12px 18px rgba(0,0,0,.55))}
.ggq-side .lab{font-size:10.5px;font-weight:900;color:#9dbdb0}
.ggq-side .sc{font-size:20px;font-weight:900;line-height:1;color:#eafff5;font-variant-numeric:tabular-nums}
.ggq-side.turn .lab{color:#5dffb0}
.ggq-side.turn .fc{box-shadow:0 0 0 2px rgba(46,224,138,.5),0 0 26px rgba(46,224,138,.32)}
.ggq-timer{position:relative;width:86px;height:86px;border-radius:50%;display:grid;place-items:center;
  background:conic-gradient(#2ee08a 0 64%,rgba(255,255,255,.09) 64% 100%);box-shadow:0 0 26px rgba(46,224,138,.22)}
.ggq-timer::before{content:"";position:absolute;inset:6px;border-radius:50%;background:linear-gradient(180deg,#0d231a,#07130d);border:1px solid rgba(255,255,255,.07)}
.ggq-timer b{position:relative;font-size:22px;font-weight:900;font-variant-numeric:tabular-nums;line-height:1;direction:ltr}
.ggq-timer small{position:relative;display:block;font-size:9.5px;font-weight:900;color:#8aa79a;text-align:center;margin-top:3px}
.ggq-lab{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:900;color:#9dbdb0;padding:0 3px}
.ggq-list{display:flex;flex-direction:column;gap:8px}
.ggq.play{height:calc(100dvh - 44px);max-height:calc(100dvh - 44px);overflow:hidden}
.ggq.play .ggq-list{overflow-y:auto;overscroll-behavior:contain;min-height:0;flex:1 1 auto;padding-bottom:2px}
.ggq.play .ggq-spacer{display:none}
.ggq-soon{display:flex;align-items:center;gap:12px;padding:16px 14px;border-radius:20px;border:1px dashed rgba(255,255,255,.18);background:rgba(255,255,255,.02);color:#8fb8a4}
.ggq-soon .soon-ic{width:40px;height:40px;border-radius:14px;display:grid;place-items:center;font-size:20px;font-weight:900;background:rgba(255,255,255,.05);color:#9fe9c6;flex:0 0 auto}
.ggq-soon .col{display:flex;flex-direction:column;gap:2px}
.ggq-soon b{font-size:13.5px;font-weight:900;color:#d6efe2}
.ggq-soon small{font-size:11px;color:#7f9e8e}
.ggq-guessbox{display:flex;gap:8px;align-items:center;padding:8px;border-radius:16px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.1)}
.ggq-guessbox input{flex:1 1 auto;min-width:0;background:transparent;border:0;outline:none;color:#eaf6ef;font-family:inherit;font-size:12.5px;font-weight:800;text-align:right;padding:8px 6px}
.ggq-guessbox input::placeholder{color:#7f9e8e;font-weight:700}
.ggq-guessbox .btn{flex:0 0 auto;padding:9px 14px;font-size:12.5px}
.ggq-sizebox{display:flex;flex-direction:column;gap:7px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08)}
.ggq-set{display:flex;flex-direction:column;gap:6px}
/* شاشة البداية مضغوطة: أربع صفوف إعدادات + كروت المودات + الهيرو في شاشة واحدة */
.ggq-hero{padding:10px 12px!important;border-radius:22px!important}
.ggq-hero .h-side>span,.ggq-hero .h-side .fc{width:66px!important}
.ggq-hero .vs{width:36px!important;height:36px!important;font-size:11px!important}
main.ggq>.ggq-mode{min-height:0!important;padding:11px 13px!important;border-radius:20px!important;gap:9px!important}
main.ggq>.ggq-mode .art{width:56px!important;height:56px!important}
main.ggq>.ggq-mode .col{gap:7px!important}
main.ggq>.ggq-mode .txt b{font-size:15.5px!important}
main.ggq>.ggq-mode .txt small{font-size:10.5px!important;margin-top:2px!important}
main.ggq>.ggq-mode .ggq-mchoice{padding:6px 4px!important;font-size:11px!important;border-radius:11px!important}
.ggq-setrow{padding:4px 8px!important}
.ggq-setlab{font-size:10.5px!important}
.ggq-setrow .ggq-size{padding:4px 7px!important;font-size:10.5px!important;border-radius:9px!important}
.ggq-val{font-size:10.5px!important}
.ggq-goldline{padding:8px 12px!important;font-size:11px!important;border-radius:13px!important}
main.ggq>.btn.w{padding:11px 14px!important;font-size:14px!important}
.ggq-setrow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08)}
.ggq-setlab{font-size:11px;font-weight:900;color:#9fe9c6;white-space:nowrap}
.ggq-val{font-size:11.5px;font-weight:900;color:#eaf6ef}
.ggq-sizelab{font-size:11px;font-weight:900;color:#9fe9c6}
.ggq-sizes{display:flex;gap:6px;flex-wrap:wrap}
.ggq-size{flex:1 1 auto;text-align:center;padding:7px 9px;border-radius:11px;font-size:12px;font-weight:900;color:#cfe6da;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);cursor:pointer}
.ggq-size.on{background:linear-gradient(180deg,#2ee08a,#17b46c);color:#062015;border-color:transparent}
.ggq-q{display:flex;align-items:center;gap:10px;padding:14px 12px;border-radius:18px;font-size:13px;font-weight:800;text-align:right;width:100%;
  background:linear-gradient(180deg,#13291f,#0a1810);border:1px solid rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.06);color:var(--tx);font-family:inherit;cursor:pointer}
.ggq-q .ic{width:28px;height:28px;border-radius:10px;display:grid;place-items:center;background:rgba(46,224,138,.15);color:#5dffb0;flex:0 0 auto;font-size:14px;font-weight:900}
.ggq-q.next{border-color:rgba(46,224,138,.6);background:linear-gradient(180deg,rgba(46,224,138,.24),rgba(9,24,16,.96));
  box-shadow:0 0 0 1px rgba(46,224,138,.28),0 16px 30px -20px #000}
.ggq-q.next .ic{background:#2ee08a;color:#04150d}
.ggq-log{display:flex;gap:6px;flex-wrap:wrap}
.ggq-pill{font-size:10.5px;font-weight:900;padding:5px 9px;border-radius:999px;background:rgba(46,224,138,.12);color:#8dffc8;border:1px solid rgba(46,224,138,.24)}
.ggq-pill.no{background:rgba(255,93,93,.12);color:#ffb3b3;border-color:rgba(255,93,93,.3)}
.ggq-pill.opp{background:rgba(245,196,81,.12);color:#ffd98a;border-color:rgba(245,196,81,.3)}
.ggq-log2{display:flex;flex-direction:column;gap:7px}
.ggq-lg{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 13px;border-radius:15px;font-size:12.5px;font-weight:800;
  background:linear-gradient(180deg,#12271d,#0a1710);border:1px solid rgba(255,255,255,.07);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.ggq-lg b{flex:0 0 auto;font-size:11px;font-weight:900;padding:4px 10px;border-radius:999px;background:rgba(46,224,138,.14);color:#8dffc8;border:1px solid rgba(46,224,138,.26)}
.ggq-lg b.no{background:rgba(255,93,93,.12);color:#ffb3b3;border-color:rgba(255,93,93,.28)}
.ggq-actions{display:grid;grid-template-columns:1fr;gap:8px}
.ggq-actions.two{grid-template-columns:1.5fr 1fr}
.ggq-spacer{flex:1 1 auto;min-height:4px}
.ggq-dots{display:flex;gap:5px;align-items:center}
.ggq-dot{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.16)}
.ggq-dot.on{background:#f5c451;box-shadow:0 0 10px rgba(245,196,81,.55)}
.ggq-cands{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
.ggq-cand{position:relative;display:block;background:none;border:0;padding:0;cursor:pointer;font:inherit;color:inherit}
.ggq-cand .fc{width:100%;filter:drop-shadow(0 12px 20px rgba(0,0,0,.55))}
.ggq-cand .fc.custom-player-card{background:transparent!important;border:0!important;box-shadow:none!important}
.ggq-cand .fc-card-art{background:none!important;animation:none!important}
.ggq-cand.out{opacity:.3;filter:grayscale(.85)}
.ggq-cand .x{display:none}
.ggq-cand.out .x{display:grid;place-items:center;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;
  background:rgba(255,93,93,.92);color:#fff;font-size:16px;font-style:normal;font-weight:900;box-shadow:0 6px 16px rgba(0,0,0,.55)}
.ggq-result{display:flex;flex-direction:column;align-items:center;gap:12px;padding:2px 0}
.ggq-win{font-size:30px;font-weight:900;color:#5dffb0;text-shadow:0 6px 26px rgba(46,224,138,.4);line-height:1;text-align:center}
.ggq-win.lose{color:#ff9c9c;text-shadow:0 6px 26px rgba(255,93,93,.3)}
.ggq-reveal{position:relative;width:264px;filter:drop-shadow(0 26px 44px rgba(0,0,0,.72))}
.ggq-reveal::before{content:"";position:absolute;inset:-14% -22%;background:radial-gradient(50% 50% at 50% 50%,rgba(46,224,138,.28),transparent 70%);z-index:-1}
.ggq-reveal .fc.custom-player-card{background:transparent!important;border:0!important;box-shadow:none!important}
.ggq-reveal .fc-card-art{background:none!important;animation:none!important}
.ggq-pts{display:flex;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;background:rgba(245,196,81,.12);border:1px solid rgba(245,196,81,.32);color:#ffd98a;font-weight:900;font-size:15px}
.ggq-score{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;width:100%;padding:12px 14px;border-radius:20px;
  background:linear-gradient(165deg,#12271d,#0a1710);border:1px solid rgba(255,255,255,.09)}
.ggq-score .s{display:flex;flex-direction:column;align-items:center;gap:2px}
.ggq-score .s b{font-size:24px;font-weight:900;line-height:1;color:#eafff5}
.ggq-score .s small{font-size:10.5px;font-weight:900;color:#9dbdb0}
.ggq-steps{display:flex;flex-direction:column;gap:10px}
.ggq-step{display:flex;align-items:center;gap:12px;padding:19px 15px;border-radius:20px;background:linear-gradient(165deg,#12271d,#0a1710);border:1px solid rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.ggq-step i{flex:0 0 auto;width:32px;height:32px;border-radius:12px;display:grid;place-items:center;background:rgba(46,224,138,.16);color:#5dffb0;font-style:normal;font-weight:900;font-size:15px;border:1px solid rgba(46,224,138,.28)}
.ggq-step span{font-size:13.5px;font-weight:800;line-height:1.4}
.ggq-howart{display:grid;place-items:center;padding:2px 0 4px}
.ggq-howart svg{width:150px;height:150px;filter:drop-shadow(0 18px 28px rgba(0,0,0,.55))}
.ggq-answer{display:flex;flex-direction:column;align-items:center;gap:8px;padding:26px 16px 22px;border-radius:26px;
  background:radial-gradient(80% 120% at 50% 0%,rgba(46,224,138,.26),transparent 72%),linear-gradient(165deg,#143a29,#08170f);
  border:1px solid rgba(46,224,138,.42);box-shadow:0 22px 44px -28px #000,inset 0 1px 0 rgba(255,255,255,.14)}
.ggq-answer q{font-size:15px;font-weight:900;color:#d9f7e8;quotes:none;text-align:center}
.ggq-answer b{font-size:52px;font-weight:900;color:#5dffb0;line-height:1;text-shadow:0 8px 28px rgba(46,224,138,.45)}
.ggq-answer.no b{color:#ff9c9c;text-shadow:0 8px 28px rgba(255,93,93,.3)}
.ggq-answer small{font-size:11.5px;font-weight:800;color:#9dbdb0}
.ggq-mode{position:relative;display:flex;align-items:center;gap:12px;padding:16px 14px;border-radius:24px;text-align:right;overflow:hidden;width:100%;cursor:pointer;font:inherit;color:inherit;min-height:190px;
  background:radial-gradient(80% 130% at 88% 0%,rgba(46,224,138,.16),transparent 70%),linear-gradient(165deg,#172a21,#0b1712 60%,#060d09);
  border:1px solid rgba(255,255,255,.1);box-shadow:0 20px 36px -26px rgba(0,0,0,.95),inset 0 1px 0 rgba(255,255,255,.12)}
.ggq-mode .art{flex:0 0 auto;width:78px;height:78px;display:grid;place-items:center;filter:drop-shadow(0 12px 18px rgba(0,0,0,.55))}
.ggq-mode .art svg{width:100%;height:100%}
.ggq-mode .col{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px}
.ggq-mode .txt b{display:block;font-size:18px;font-weight:900}
.ggq-mode .txt small{display:block;margin-top:3px;font-size:11.5px;font-weight:800;color:#9dbdb0}
.ggq-modes{display:flex;gap:7px}
.ggq-mchoice{flex:1;padding:9px 6px;border-radius:13px;font-size:12px;font-weight:900;text-align:center;cursor:pointer;
  background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.10);color:#cfe9dc;font-family:inherit}
.ggq-mchoice.on{background:rgba(46,224,138,.18);border-color:rgba(46,224,138,.5);color:#5dffb0;box-shadow:0 0 16px rgba(46,224,138,.18)}
.ggq-freebox{display:flex;gap:8px;align-items:stretch}
.ggq-freebox input{flex:1;min-width:0;padding:11px 13px;border-radius:14px;background:var(--card);border:1px solid rgba(255,255,255,.1);
  color:var(--tx);font-family:inherit;font-size:13px;font-weight:800;outline:0}
.ggq-freebox input::placeholder{color:#7e9a8d;font-weight:700}
.ggq-freebox .btn{flex:0 0 auto;min-height:44px;padding:0 16px;border-radius:14px;font-size:13px}
.ggq-searchbox{display:flex;align-items:center;gap:8px;padding:0 13px;border-radius:16px;background:var(--card);border:1px solid rgba(255,255,255,.1)}
.ggq-searchbox input{flex:1;min-width:0;background:transparent;border:0;outline:0;color:var(--tx);font-family:inherit;font-size:14px;font-weight:800;padding:13px 0}
.ggq-searchbox input::placeholder{color:#7e9a8d;font-weight:700}
.ggq-searchbox svg{width:18px;height:18px;flex:0 0 auto;fill:none;stroke:#8aa79a;stroke-width:2;stroke-linecap:round}
.ggq-goldline{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 14px;border-radius:16px;background:rgba(245,196,81,.08);border:1px solid rgba(245,196,81,.24);font-size:12px;font-weight:900;color:#ffd98a}
.ggq-code{display:flex;align-items:center;justify-content:center;gap:10px;padding:18px;border-radius:20px;background:linear-gradient(165deg,#12271d,#0a1710);border:1px dashed rgba(46,224,138,.4)}
.ggq-code b{font-size:30px;font-weight:900;letter-spacing:6px;color:#5dffb0;direction:ltr}
/* اختيار المود: شريط أونلاين / AI */
.ggq-modepick{display:flex;gap:4px;padding:3px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}
.ggq-modepick .ggq-mchoice{background:transparent;border-color:transparent}
.ggq-modepick .ggq-mchoice.on{background:linear-gradient(180deg,#2ee08a,#17b46c);color:#062015;border-color:transparent;box-shadow:0 6px 14px -8px rgba(46,224,138,.9)}
/* كارتك: اختيار الكارت بالبحث */
.ggq-pickwrap{position:relative}
.ggq-pickclear{flex:0 0 auto;padding:7px 10px;border-radius:11px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#cfe6da;font-family:inherit;font-size:11px;font-weight:900;cursor:pointer}
.ggq-pickclear[hidden]{display:none}
.ggq-picklist{position:absolute;top:calc(100% + 6px);left:0;right:0;z-index:60;max-height:46vh;overflow-y:auto;overscroll-behavior:contain;padding:6px;border-radius:16px;
  background:#0b2016;border:1px solid rgba(46,224,138,.32);box-shadow:0 26px 46px -18px rgba(0,0,0,.92)}
.ggq-picklist[hidden]{display:none}
.ggq-pickscrim{position:fixed;inset:0;z-index:55;background:rgba(3,10,6,.62)}
.ggq-pickscrim[hidden]{display:none}
.ggq-pickrow{display:flex;align-items:center;gap:10px;width:100%;padding:6px 7px;border-radius:12px;background:transparent;border:0;font:inherit;color:inherit;text-align:right;cursor:pointer}
.ggq-pickrow:active,.ggq-pickrow.on{background:rgba(46,224,138,.14)}
.ggq-pickrow .thumb{flex:0 0 auto;width:34px}
.ggq-pickrow .col{min-width:0;display:flex;flex-direction:column;gap:2px}
.ggq-pickrow b{font-size:12.5px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ggq-pickrow small{font-size:10.5px;font-weight:800;color:#8fb8a4}
.ggq-pick-empty{padding:14px 10px;text-align:center;font-size:11.5px;font-weight:800;color:#8fb8a4}
.ggq-hero .h-side .fc.custom-player-card,.ggq-pickrow .fc.custom-player-card{width:100%!important;margin:0!important;background:transparent!important;border:0!important;box-shadow:none!important;filter:drop-shadow(0 6px 10px rgba(0,0,0,.5))}
.ggq-hero .h-side .fc-card-art,.ggq-pickrow .fc-card-art{background:none!important;animation:none!important}
/* كارتك في لوحة الماتش: نفس مقاس كارت الخصم */
.ggq-side .fc.custom-player-card{width:88px!important;margin:0!important;background:transparent!important;border:0!important;box-shadow:none!important;filter:drop-shadow(0 10px 16px rgba(0,0,0,.55))}
.ggq-side .fc-card-art{background:none!important;animation:none!important}
/* زرارين تحت في شاشة البداية: طريقة اللعب + ابدأ اللعب */
.ggq-cta{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:stretch;flex:0 0 auto}
.ggq-cta .btn{width:100%;min-height:clamp(44px,7dvh,56px);font-size:clamp(13px,1.9dvh,15px)!important}
.ggq-cta .ggq-help{width:clamp(52px,8.6dvh,60px)!important;min-width:0;padding:0!important;display:grid;place-items:center;border-radius:16px}
.ggq-cta .ggq-help svg{width:clamp(22px,3.5dvh,26px);height:auto;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linejoin:round;stroke-linecap:round}
/* طريقة اللعب بقت بوب فوق شاشة البداية */
.ggq-modal{position:fixed;inset:0;z-index:960;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(3,10,6,.74);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.ggq-modal[hidden]{display:none}
.ggq-modal-card{width:100%;max-width:430px;max-height:calc(100dvh - 28px);display:flex;flex-direction:column;gap:clamp(6px,1.1dvh,10px);padding:13px;border-radius:22px;overflow:hidden;
  background:linear-gradient(165deg,#12271d,#08160f);border:1px solid rgba(46,224,138,.34);box-shadow:0 30px 60px -24px #000,inset 0 1px 0 rgba(255,255,255,.08)}
.ggq-modal-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex:0 0 auto}
.ggq-modal-head b{font-size:clamp(14px,2.2dvh,17px);font-weight:900}
.ggq-modal .ggq-steps{flex:0 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;gap:clamp(4px,.9dvh,9px)}
.ggq-modal .ggq-step{padding:clamp(6px,1.3dvh,14px) 12px;border-radius:clamp(12px,2dvh,17px);gap:clamp(8px,1.3dvh,11px)}
.ggq-modal .ggq-step span{font-size:clamp(10.5px,1.55dvh,13px);line-height:1.32}
.ggq-modal .ggq-step i{width:clamp(22px,3.6dvh,30px);height:clamp(22px,3.6dvh,30px);font-size:clamp(10px,1.7dvh,14px);border-radius:clamp(8px,1.4dvh,11px)}
body.ggq-modal-open{overflow:hidden}
/* ===== ملاءمة شاشة البداية لارتفاع الشاشة: مفيش سكرول والزرارين ظاهرين ===== */
#app:has(.ggq.spread){height:100dvh;min-height:0;overflow:hidden}
.ggq.spread{height:100%;min-height:0!important;overflow:hidden;justify-content:space-around;gap:clamp(4px,.9dvh,11px)}
.ggq.spread>.ggq-hero{flex:0 1 auto;min-height:84px;max-height:150px;overflow:hidden;padding:clamp(6px,1.3dvh,12px) 12px!important}
.ggq.spread>.ggq-hero .h-side>span,.ggq.spread>.ggq-hero .h-side .fc{width:clamp(50px,9.2dvh,92px)!important}
.ggq.spread>.ggq-hero .vs{width:clamp(28px,4.6dvh,44px)!important;height:clamp(28px,4.6dvh,44px)!important;font-size:clamp(9px,1.4dvh,12px)!important}
.ggq.spread>.ggq-hero .h-side small{font-size:clamp(9px,1.25dvh,10.5px)}
.ggq.spread>.ggq-mode{flex:0 0 auto;padding:clamp(7px,1.5dvh,12px) 13px!important;border-radius:clamp(16px,2.4dvh,20px)!important;gap:clamp(6px,1.1dvh,9px)!important}
.ggq.spread>.ggq-mode .art{width:clamp(38px,6.8dvh,56px)!important;height:clamp(38px,6.8dvh,56px)!important}
.ggq.spread>.ggq-mode .col{gap:clamp(4px,.9dvh,7px)!important}
.ggq.spread>.ggq-mode .txt b{font-size:clamp(13px,1.9dvh,15.5px)!important}
.ggq.spread>.ggq-mode .txt small{font-size:clamp(9.5px,1.3dvh,10.5px)!important}
.ggq.spread>.ggq-mode .ggq-mchoice{padding:clamp(4px,.8dvh,6px) 4px!important;font-size:clamp(10px,1.35dvh,11px)!important}
.ggq.spread>.ggq-pickwrap .ggq-searchbox input{padding:clamp(7px,1.5dvh,13px) 0}
.ggq.spread>.ggq-set{flex:0 0 auto;gap:clamp(3px,.7dvh,6px)}
.ggq.spread>.ggq-set .ggq-setrow{padding:clamp(2px,.65dvh,5px) 8px!important}
.ggq.spread>.ggq-set .ggq-setrow .ggq-size{padding:clamp(2px,.6dvh,5px) 7px!important;font-size:clamp(9.5px,1.35dvh,10.5px)!important}
.ggq.spread>.ggq-set .ggq-setlab,.ggq.spread>.ggq-set .ggq-val{font-size:clamp(9.5px,1.35dvh,10.5px)!important}
@media (max-height:520px){
  #app:has(.ggq.spread){height:auto;overflow:visible}
  .ggq.spread{height:auto;min-height:calc(100dvh - 44px);overflow:visible;justify-content:flex-start}
  .ggq.spread>.ggq-set{overflow:visible}
}
/* زرار «ابدأ اللعب» مقفول لحد ما يختار كارته */
.ggq-cta .btn.ggq-off{opacity:.45;box-shadow:none;filter:grayscale(.4)}
.ggq-pickwrap.ggq-need .ggq-searchbox{border-color:rgba(245,196,81,.8);box-shadow:0 0 0 2px rgba(245,196,81,.3)}
/* انتظار لاعب عشوائي */
.ggq-wait{flex:0 0 auto;margin-block:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:26px 16px;border-radius:24px;text-align:center;
  background:radial-gradient(80% 120% at 50% 0%,rgba(46,224,138,.18),transparent 70%),linear-gradient(165deg,#12271d,#08160f);
  border:1px solid rgba(46,224,138,.28)}
.ggq-wait b{font-size:16px;font-weight:900}
.ggq-wait small{font-size:11.5px;font-weight:800;color:#9dbdb0;line-height:1.7}
/* كارت المود في شاشة ابدأ اللعب */
`;
  function injectCSS() {
    if (document.getElementById("gg-guess-style")) return;
    const st = document.createElement("style");
    st.id = "gg-guess-style";
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  const E = () => window.GGGuessEngine;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = id => document.getElementById(id);
  const cardHTML = (x, cls) => (typeof window.cardHTML === "function" ? window.cardHTML(x, cls || "") : "");
  const ansText = a => (a && (a.text || E().questionText(a.id))) || "";
  const backCard = () => (typeof window.backHTML === "function" ? window.backHTML(0, false) : "");

  const G = {
    poolSize: 16,
    mode: "cpu", playMode: "cpu", onlinePick: "random", level: "normal", myCard: null, pickOutside: false,
    pool: [], myTarget: null, oppTarget: null, rounds: 3, turnSecs: 20,
    myAnswers: [], myAsked: [], oppAnswers: [], turn: "me", myQ: 8, oppQ: 8, myG: 3, oppG: 3,
    scoreMe: 0, scoreOpp: 0, round: 1, timer: null, secs: 20, over: false,
    answerFlash: null, net: null, host: false, code: null
  };

  function stopTimer() { if (G.timer) { clearInterval(G.timer); G.timer = null; } }
  function go(fn) { injectCSS(); stopTimer(); if (typeof _origPush === "function") _origPush(fn); fn(); }
  function back() { stopTimer(); if (typeof screenModes === "function") screenModes(); }

  /* ================= «معلومات»: قايمة مودات المعلومات ================= */
  function screenInfo() {
    injectCSS();
    stopTimer();
    app.innerHTML = `
  <main class="ggq spread">
    <div class="ggq-head"><h1>تحديات</h1><button class="btn g sm" id="ggq-bk">رجوع</button></div>
    <button class="ggq-mode" type="button" id="ggq-info-guess">
      <span class="art">${ART}</span>
      <span class="col"><span class="txt"><b>مين اللاعب؟</b><small>خمّن كارت الخصم بأسئلة نعم/لا</small></span></span>
    </button>
    <div class="ggq-soon">
      <span class="soon-ic">+</span>
      <span class="col"><b>تحديات تانية</b><small>قريبًا</small></span>
    </div>
    <div class="ggq-spacer"></div>
  </main>`;
    $("ggq-bk").onclick = back;
    $("ggq-info-guess").onclick = () => go(screenHome);
  }

  /* ================= شاشة البداية ================= */
  function open() { injectCSS(); screenInfo(); }
  const info = () => { injectCSS(); screenInfo(); };
  const ROUNDS = [1, 3, 5, 7];
  const TIMERS = [15, 20, 30, 45, 0];

  /* اختيار المود: أونلاين على اليمين و AI على الشمال، في نفس مكان كارت الكمبيوتر */
  function subPicksHTML() {
    return G.playMode === "online"
      ? [["random", "لاعب عشوائي"], ["code", "كود صاحبك"]].map(x => `<span class="ggq-mchoice${(G.onlinePick || "random") === x[0] ? " on" : ""}" data-pick="${x[0]}">${x[1]}</span>`).join("")
      : [["easy", "سهل"], ["normal", "متوسط"], ["hard", "صعب"]].map(x => `<span class="ggq-mchoice${(G.level || "normal") === x[0] ? " on" : ""}" data-pick="${x[0]}">${x[1]}</span>`).join("");
  }
  function modeCardHTML() {
    const online = G.playMode === "online";
    return `
    <button class="ggq-mode ggq-modecard" type="button" data-mode="${online ? "online" : "cpu"}">
      <span class="art">${online ? ART_ONLINE : ART_CPU}</span>
      <span class="col">
        <span class="txt"><b id="ggq-mode-title">${online ? "أونلاين" : "الكمبيوتر"}</b><small id="ggq-mode-sub">${online ? "لاعب عشوائي ولا كود صاحبك" : "بيلعب معاك ويجاوب على أسئلتك"}</small></span>
        <span class="ggq-modes ggq-modepick"><span class="ggq-mchoice${online ? " on" : ""}" data-playmode="online">أونلاين</span><span class="ggq-mchoice${online ? "" : " on"}" data-playmode="cpu">AI</span></span>
        <span class="ggq-modes" id="ggq-subpicks">${subPicksHTML()}</span>
      </span>
    </button>`;
  }
  function bindSubPicks() {
    document.querySelectorAll("#ggq-subpicks [data-pick]").forEach(el => {
      el.onclick = ev => {
        ev.stopPropagation();
        const pick = el.getAttribute("data-pick");
        el.parentElement.querySelectorAll(".ggq-mchoice").forEach(x => x.classList.remove("on"));
        el.classList.add("on");
        if (pick === "easy" || pick === "normal" || pick === "hard") G.level = pick;
        else G.onlinePick = pick;
      };
    });
  }
  function setPlayMode(mode) {
    if (mode !== "online" && mode !== "cpu") return;
    G.playMode = mode;
    const card = document.querySelector(".ggq-modecard");
    if (!card) return;
    const online = mode === "online";
    card.setAttribute("data-mode", online ? "online" : "cpu");
    const art = card.querySelector(".art");
    if (art) art.innerHTML = online ? ART_ONLINE : ART_CPU;
    const t = $("ggq-mode-title"), sb = $("ggq-mode-sub"), sub = $("ggq-subpicks");
    if (t) t.textContent = online ? "أونلاين" : "الكمبيوتر";
    if (sb) sb.textContent = online ? "لاعب عشوائي ولا كود صاحبك" : "بيلعب معاك ويجاوب على أسئلتك";
    card.querySelectorAll("[data-playmode]").forEach(x => x.classList.toggle("on", x.getAttribute("data-playmode") === mode));
    if (sub) { sub.innerHTML = subPicksHTML(); bindSubPicks(); }
  }
  /* زرار «ابدأ اللعب» بيمشي على المود المختار: أونلاين يفتح غرفة، AI يبدأ ماتش */
  function startSelectedMode() {
    if (!G.myCard) { needCard(); return; }
    if (G.playMode === "online") {
      const pick = G.onlinePick || "random";
      go(() => (pick === "code" ? screenOnline(pick) : screenRandom()));
    } else startLocal(G.level);
  }
  /* مفيش كارت مختار = مفيش بداية، واللعبة مش بتختار عنه */
  function needCard() {
    toast("اختار كارتك الأول قبل ما تبدأ");
    const wrap = document.querySelector(".ggq-pickwrap");
    if (wrap) {
      wrap.classList.add("ggq-need");
      setTimeout(() => wrap.classList.remove("ggq-need"), 1800);
      try { wrap.scrollIntoView({ block: "center" }); } catch (e) { }
    }
    const inp = $("ggq-pick-in");
    if (inp) { try { inp.focus(); } catch (e) { } }
  }
  function bindModeCard() {
    const card = document.querySelector(".ggq-modecard");
    if (!card) return;
    card.onclick = startSelectedMode;
    card.querySelectorAll("[data-playmode]").forEach(el => {
      el.onclick = ev => { ev.stopPropagation(); setPlayMode(el.getAttribute("data-playmode")); };
    });
    bindSubPicks();
  }

  /* كارتك: بحث بالاسم واختيار الكارت اللي هتلعب بيه */
  function pickRows(query) {
    const finder = window.GGSearch;
    const q = finder ? finder.norm(query) : String(query || "").toLowerCase();
    const head = [], rest = [];
    E().players().forEach(p => {
      const hay = finder ? finder.blob(p) : String(p.n || "").toLowerCase();
      if (hay.indexOf(q) < 0) return;
      const name = finder ? finder.norm(p.n) : String(p.n || "").toLowerCase();
      (name.indexOf(q) === 0 ? head : rest).push(p);
    });
    return head.concat(rest).slice(0, 40).map(p => `
      <button class="ggq-pickrow${G.myCard === p.n ? " on" : ""}" type="button" data-pickname="${esc(p.n)}">
        <span class="thumb">${cardHTML(p, "ggq-pick-card")}</span>
        <span class="col"><b>${esc(p.n)}</b><small>${esc(p.club || "")}${p.r ? " · " + p.r : ""}</small></span>
      </button>`).join("");
  }
  function closePick() {
    const list = $("ggq-picklist"), scrim = $("ggq-pickscrim");
    if (list) { list.hidden = true; list.innerHTML = ""; }
    if (scrim) scrim.hidden = true;
  }
  function pickCard(name) {
    const p = E().player(name);
    if (!p) return;
    G.myCard = p.n;
    const slot = $("ggq-my-back");
    if (slot) slot.innerHTML = cardHTML(p, "ggq-hero-card");
    const inp = $("ggq-pick-in"), clr = $("ggq-pick-clear");
    if (inp) inp.value = "";
    if (clr) clr.hidden = false;
    const startBtn = $("ggq-start");
    if (startBtn) startBtn.classList.remove("ggq-off");
    closePick();
  }
  function clearPick() {
    G.myCard = null;
    const slot = $("ggq-my-back");
    if (slot) slot.innerHTML = backCard();
    const inp = $("ggq-pick-in"), clr = $("ggq-pick-clear");
    if (inp) inp.value = "";
    if (clr) clr.hidden = true;
    const startBtn = $("ggq-start");
    if (startBtn) startBtn.classList.add("ggq-off");
    closePick();
  }
  function bindPick() {
    const inp = $("ggq-pick-in"), list = $("ggq-picklist");
    if (!inp || !list) return;
    const openList = () => {
      const q = String(inp.value || "").trim();
      if (!q) { closePick(); return; }
      const rows = pickRows(q);
      list.innerHTML = rows || `<div class="ggq-pick-empty">مفيش كارت بالاسم ده</div>`;
      list.hidden = false;
      const scrim = $("ggq-pickscrim");
      if (scrim) scrim.hidden = false;
      list.querySelectorAll("[data-pickname]").forEach(el => {
        el.onclick = ev => { ev.stopPropagation(); pickCard(el.getAttribute("data-pickname")); };
      });
    };
    inp.oninput = openList;
    inp.onfocus = () => { if (String(inp.value || "").trim()) openList(); };
    inp.onkeydown = ev => { if (ev.key === "Escape") { closePick(); inp.blur(); } };
    const clr = $("ggq-pick-clear");
    if (clr) clr.onclick = ev => { ev.stopPropagation(); clearPick(); };
    const scrim = $("ggq-pickscrim");
    if (scrim) scrim.onclick = ev => { ev.stopPropagation(); closePick(); inp.blur(); };
    if (!G.pickOutside) {
      G.pickOutside = true;
      document.addEventListener("click", ev => {
        const l = $("ggq-picklist");
        if (!l || l.hidden) return;
        if (ev.target && ev.target.closest && ev.target.closest(".ggq-pickwrap")) return;
        closePick();
      });
    }
  }

  function screenHome() {
    stopTimer();
    G.over = false;
    if (typeof _origPush === "function") _origPush(screenHome);
    const chosen = G.myCard ? E().player(G.myCard) : null;
    app.innerHTML = `
  <main class="ggq spread">
    <div class="ggq-head"><h1>مين اللاعب؟</h1><button class="btn g sm" id="ggq-bk">رجوع</button></div>
    <div class="ggq-hero">
      <div class="h-side"><span id="ggq-my-back">${chosen ? cardHTML(chosen, "ggq-hero-card") : backCard()}</span><small>كارتك</small></div>
      <span class="vs">VS</span>
      <div class="h-side"><span id="ggq-op-back">${backCard()}</span><small>كارت الخصم</small></div>
    </div>
    <div class="ggq-pickwrap">
      <div class="ggq-searchbox">
        <svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 5 5"></path></svg>
        <input type="search" id="ggq-pick-in" placeholder="ابحث عن كارتك بالاسم" autocomplete="off">
        <button class="ggq-pickclear" id="ggq-pick-clear" type="button"${chosen ? "" : " hidden"}>مسح</button>
      </div>
      <div class="ggq-pickscrim" id="ggq-pickscrim" hidden></div>
      <div class="ggq-picklist" id="ggq-picklist" hidden></div>
    </div>
    ${modeCardHTML()}
    <div class="ggq-set">
      <div class="ggq-setrow"><span class="ggq-setlab">عدد اللاعبين</span><span class="ggq-sizes">${E().POOL_SIZES.map(v => `<span class="ggq-size${(G.poolSize === v) ? " on" : ""}" data-size="${v}">${v ? v : "كل اللاعبين"}</span>`).join("")}</span></div>
      <div class="ggq-setrow"><span class="ggq-setlab">عدد الأسئلة</span><span class="ggq-sizes"><span class="ggq-val" id="ggq-qlabel">${E().questionsFor(G.poolSize)} سؤال · 3 تخمينات</span></span></div>
      <div class="ggq-setrow"><span class="ggq-setlab">عدد الجولات</span><span class="ggq-sizes">${ROUNDS.map(v => `<span class="ggq-size${(G.rounds === v) ? " on" : ""}" data-rounds="${v}">${v}</span>`).join("")}</span></div>
      <div class="ggq-setrow"><span class="ggq-setlab">تايمر الدور</span><span class="ggq-sizes">${TIMERS.map(v => `<span class="ggq-size${(G.turnSecs === v) ? " on" : ""}" data-timer="${v}">${v ? v + " ث" : "من غير تايمر"}</span>`).join("")}</span></div>
    </div>
    <div class="ggq-cta"><button class="btn${G.myCard ? "" : " ggq-off"}" type="button" id="ggq-start">ابدأ اللعب</button><button class="btn g ggq-help" type="button" id="ggq-how" aria-label="طريقة اللعب" title="طريقة اللعب"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.7 9.3a2.5 2.5 0 1 1 3.5 2.4c-.8.35-1.2 1-1.2 1.9v.3"/><circle cx="12" cy="17.1" r="1" fill="currentColor" stroke="none"/></svg></button></div>
  </main>`;
    $("ggq-bk").onclick = () => go(screenInfo);
    bindModeCard();
    bindPick();
    $("ggq-how").onclick = openHow;
    $("ggq-start").onclick = startSelectedMode;
    document.querySelectorAll(".ggq-size").forEach(el => {
      el.onclick = ev => {
        ev.stopPropagation();
        G.poolSize = Number(el.getAttribute("data-size")) || 0;
        document.querySelectorAll(".ggq-size").forEach(x => x.classList.remove("on"));
        el.classList.add("on");
        const lab = document.getElementById("ggq-qlabel");
        if (lab) lab.textContent = E().questionsFor(G.poolSize) + " سؤال · 3 تخمينات";
      };
    });
    document.querySelectorAll("[data-rounds]").forEach(el => {
      el.onclick = ev => {
        ev.stopPropagation();
        G.rounds = Number(el.getAttribute("data-rounds")) || 1;
        document.querySelectorAll("[data-rounds]").forEach(x => x.classList.remove("on"));
        el.classList.add("on");
      };
    });
    document.querySelectorAll("[data-timer]").forEach(el => {
      el.onclick = ev => {
        ev.stopPropagation();
        G.turnSecs = Number(el.getAttribute("data-timer"));
        document.querySelectorAll("[data-timer]").forEach(x => x.classList.remove("on"));
        el.classList.add("on");
      };
    });
  }

  /* ================= طريقة اللعب (بوب فوق شاشة البداية) ================= */
  function openHow() {
    closeHow();
    const box = document.createElement("div");
    box.className = "ggq-modal";
    box.id = "ggq-how-modal";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "طريقة اللعب");
    box.innerHTML = `
  <div class="ggq-modal-card">
    <div class="ggq-modal-head"><b>طريقة اللعب</b><button class="btn g sm" type="button" id="ggq-how-close">تمام</button></div>
    <div class="ggq-steps">
      <div class="ggq-step"><i>1</i><span>كل واحد بياخد كارت مخفي، ومحدش يشوف كارت التاني.</span></div>
      <div class="ggq-step"><i>2</i><span>كل جولة بتسحب ${G.poolSize ? G.poolSize + " لاعب" : "كل اللاعبين"}، والكارت المخفي واحد منهم.</span></div>
      <div class="ggq-step"><i>3</i><span>اسأل من القايمة، والرد نعم أو لا من بيانات اللاعب. عندك لحد ${E().questionsFor(G.poolSize)} سؤال و3 تخمينات.</span></div>
      <div class="ggq-step"><i>4</i><span>أول واحد يخمّن صح ياخد النقطة، وأول 3 نقط يكسب.</span></div>
    </div>
  </div>`;
    document.body.appendChild(box);
    document.body.classList.add("ggq-modal-open");
    box.addEventListener("click", ev => { if (ev.target === box) closeHow(); });
    $("ggq-how-close").onclick = closeHow;
  }
  function closeHow() {
    const box = $("ggq-how-modal");
    if (box) box.remove();
    document.body.classList.remove("ggq-modal-open");
  }

  /* ================= بداية الجولة ================= */
  function newRound(myTarget, oppTarget) {
    const r = E().makeRound(G.poolSize, null, myTarget || G.myCard || null);
    G.pool = r.pool;
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    /* كارته هو أو مفيش بداية — ممنوع نختار عنه */
    G.myTarget = myTarget || G.myCard || r.target || null;
    let other = oppTarget;
    if (!other) {
      other = pick(G.pool);
      let guard = 0;
      while (other === G.myTarget && G.pool.length > 1 && guard++ < 20) other = pick(G.pool);
    }
    G.oppTarget = other;
    G.myAnswers = [];
    G.myAsked = [];
    G.oppAnswers = [];
    G.myQ = E().questionsFor(G.poolSize); G.oppQ = G.myQ; G.myG = 3; G.oppG = 3;
    G.myQTotal = G.myQ;
    G.turn = "me";
    G.over = false;
    G.answerFlash = null;
    G.oppQueue = 1;
    G.turnNo = 1;
  }

  function startLocal(level) {
    G.mode = "cpu";
    G.level = level || "normal";
    G.scoreMe = 0; G.scoreOpp = 0; G.round = 1;
    newRound();
    go(screenPlay);
  }

  /* ================= شاشة اللعب ================= */
  function poolLeft() { return E().remaining(G.pool, G.myAnswers); }
  /* كل سؤال سأله اللاعب بيتشال من قايمته — حتى لو كان محروق. أسئلة الكمبيوتر مالهاش علاقة. */
  function askedIds() { return (G.myAsked || []).slice(); }

  function startTimer() {
    stopTimer();
    const total = Number(G.turnSecs) || 0;
    G.secs = total;
    const secsEl = $("ggq-secs"), ring = $("ggq-ring");
    if (!total) {
      if (secsEl) secsEl.textContent = "—";
      if (ring) ring.style.background = "conic-gradient(rgba(255,255,255,.16) 0 100%)";
      return;
    }
    if (secsEl) secsEl.textContent = "0:" + String(total).padStart(2, "0");
    if (ring) ring.style.background = "conic-gradient(#2ee08a 0 100%)";
    G.timer = setInterval(() => {
      G.secs--;
      const el = $("ggq-secs");
      const pct = Math.max(0, Math.min(100, (G.secs / total) * 100));
      if (el) el.textContent = "0:" + String(Math.max(0, G.secs)).padStart(2, "0");
      const rg = $("ggq-ring");
      if (rg) rg.style.background = `conic-gradient(${G.secs <= 6 ? "#ff8f70" : "#2ee08a"} 0 ${pct}%,rgba(255,255,255,.09) ${pct}% 100%)`;
      if (G.secs <= 0) {
        stopTimer();
        if (G.turn === "me" && !G.over) {
          toast("الوقت خلص — الدور للخصم");
          G.turn = "opp";
          screenPlay();
          opponentTurn();
        }
      }
    }, 1000);
  }

  function questionRows(list) {
    return list.map(q => `<button class="ggq-q${q.next ? " next" : ""}" type="button" data-q="${q.id}"><span class="ic">؟</span>${esc(q.text)}</button>`).join("");
  }

  function screenPlay() {
    if (G.over) return;
    G.answerFlash = null;
    const remainingIds = E().questions().map(q => q.id).filter(id => !askedIds().includes(id));
    const best = E().bestQuestion(poolLeft(), askedIds());
    const shown = remainingIds.map(id => ({
      id, text: E().questionText(id), next: id === best
    }));
    const left = poolLeft().length;
    const log = G.myAnswers.slice(-6).map(a =>
      `<span class="ggq-pill${a.ok ? "" : " no"}">${esc(ansText(a))} ${a.ok ? "✓" : "✗"}</span>`).join("") +
      G.oppAnswers.slice(-2).map(a =>
        `<span class="ggq-pill opp">الخصم: ${esc(ansText(a))} ${a.ok ? "✓" : "✗"}</span>`).join("");
    app.innerHTML = `
  <main class="ggq play" style="height:calc(100dvh - 44px);max-height:calc(100dvh - 44px);overflow:hidden">
    <div class="ggq-head"><h1>مين اللاعب؟</h1><span style="display:flex;gap:6px;align-items:center"><span class="ggq-chip">دور ${G.turnNo || 1}</span><button class="btn g sm" id="ggq-exit" type="button">خروج</button></span></div>
    <div class="ggq-board">
      <div class="ggq-side${G.turn === "me" ? " turn" : ""}"><span class="lab">أنت</span><span id="ggq-my-card"></span><span class="sc">${G.scoreMe}</span></div>
      <div class="ggq-timer" id="ggq-ring"><b id="ggq-secs">${G.turn === "me" && G.turnSecs ? "0:" + String(G.turnSecs).padStart(2, "0") : "—"}</b><small>${G.turn === "me" ? "دورك · سؤال" : "دور الخصم"}</small></div>
      <div class="ggq-side${G.turn === "opp" ? " turn" : ""}"><span class="lab">الخصم</span><span id="ggq-op-card"></span><span class="sc">${G.scoreOpp}</span></div>
    </div>
    <div class="ggq-lab"><span>${G.turn === "me" ? "دورك — سؤال واحد" : "مستني الخصم"}</span><span>${G.myAnswers.some(a => a.id === "free") ? "" : left + " من " + (G.poolSize || G.pool.length) + " لاعب · "}${G.myQ} سؤال</span></div>
    ${log ? `<div class="ggq-log">${log}</div>` : ""}
    ${G.turn === "me" ? `<div class="ggq-list" style="overflow-y:auto;min-height:0;flex:1 1 auto">${questionRows(shown)}</div>
    ${G.mode === "online" ? `<div class="ggq-freebox">
      <input id="ggq-free-in" type="text" placeholder="اكتب سؤالك لخصمك..." maxlength="60" autocomplete="off">
      <button class="btn" id="ggq-free-go" type="button">اسأل</button>
    </div>` : ""}` : `<div class="ggq-list"><div class="ggq-q"><span class="ic">…</span>الخصم بيسأل دلوقتي</div></div>`}
    ${G.turn === "me" ? `<div class="ggq-guessbox">
      <input id="ggq-guess-in" type="text" placeholder="اكتب اسم كارت الخصم (عربي أو إنجليزي)" maxlength="40" autocomplete="off">
      <button class="btn g" id="ggq-guess-go" type="button">خمّن</button>
    </div>` : ""}
    <div class="ggq-spacer"></div>
    <div class="ggq-actions two">
      <button class="btn" type="button" id="ggq-guess" ${G.turn === "me" ? "" : "disabled"}>كل الكروت</button>
      <button class="btn g" type="button" id="ggq-rand" ${G.turn === "me" ? "" : "disabled"}>سؤال عشوائي</button>
    </div>
  </main>`;
    const myP = E().player(G.myTarget);
    $("ggq-my-card").innerHTML = myP ? cardHTML(myP, "ggq-board-card") : backCard();
    $("ggq-op-card").innerHTML = backCard();
    document.querySelectorAll("[data-q]").forEach(el => {
      el.onclick = () => askQuestion(el.getAttribute("data-q"));
    });
    $("ggq-exit").onclick = () => { closeNet(); back(); };
    $("ggq-guess").onclick = () => go(screenGuessList);
    if ($("ggq-free-go")) $("ggq-free-go").onclick = askFree;
    if ($("ggq-guess-go")) $("ggq-guess-go").onclick = () => submitGuessName($("ggq-guess-in").value);
    if ($("ggq-guess-in")) $("ggq-guess-in").onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); submitGuessName($("ggq-guess-in").value); } };
    if ($("ggq-free-in")) $("ggq-free-in").onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); askFree(); } };
    $("ggq-rand").onclick = () => {
      const ids = E().questions().map(q => q.id).filter(id => !askedIds().includes(id));
      if (!ids.length) return toast("مفيش أسئلة فاضلة");
      askQuestion(ids[Math.floor(Math.random() * ids.length)]);
    };
    if (G.turn === "me") startTimer();
    else stopTimer();
  }

  /* السؤال الحر: أونلاين بس — الخصم البشري هو اللي بيقرأ السؤال ويرد نعم/لا.
     ضد الكمبيوتر مفيش بوكس كتابة خالص. */
  function askFree() {
    if (G.turn !== "me" || G.over || G.mode !== "online") return;
    const inp = $("ggq-free-in");
    const text = ((inp && inp.value) || "").trim();
    if (!text) return;
    if (!(G.net && G.net.conn && G.net.conn.open)) return toast("مفيش اتصال بالخصم");
    stopTimer();
    send({ t: "gfq", text });
    G.waitingFree = text;
    screenFreeWait(text);
  }

  function applyFreeAnswer(text, ok) {
    stopTimer();
    G.myAsked.push("free");
    G.myAnswers.push({ id: "free", text, ok });
    G.myQ--;
    if (G.net) send({ t: "gq", id: "free", text, ok });
    screenAnswerFree(text, ok);
  }

  function screenFreeWait(text) {
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>مين اللاعب؟</h1><span class="ggq-chip">الجولة ${G.round}</span></div>
    <div class="ggq-answer"><q>${esc(text)}</q><b>…</b><small>مستني رد الخصم</small></div>
  </main>`;
  }

  function screenAnswerFree(text, ok) {
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>مين اللاعب؟</h1><span class="ggq-chip">الجولة ${G.round}</span></div>
    <div class="ggq-answer${ok ? "" : " no"}">
      <q>${esc(text)}</q>
      <b>${ok ? "نعم" : "لا"}</b>
      <small>رد الخصم على سؤالك</small>
    </div>
    <div class="ggq-lab"><span>سجل الأسئلة</span><span>${G.myAnswers.length} من ${G.myQTotal || E().questionsFor(G.poolSize)}</span></div>
    <div class="ggq-log2">
      ${G.myAnswers.slice(-4).reverse().map(a => `<div class="ggq-lg"><span>${esc(ansText(a))}</span><b class="${a.ok ? "" : "no"}">${a.ok ? "نعم" : "لا"}</b></div>`).join("")}
    </div>
    <div class="ggq-spacer"></div>
    <div class="ggq-actions two">
      <button class="btn" type="button" id="ggq-guess">خمّن اللاعب</button>
      <button class="btn g" type="button" id="ggq-next">سؤال تاني</button>
    </div>
  </main>`;
    $("ggq-guess").onclick = () => go(screenGuessList);
    $("ggq-next").onclick = () => { G.turn = "opp"; screenPlay(); opponentTurn(); };
    setTimeout(() => {
      if (!document.getElementById("ggq-next")) return;
      G.turn = "opp";
      screenPlay();
      opponentTurn();
    }, 1600);
  }

  /* الخصم البشري: بيشوف السؤال المكتوب ويرد بنفسه */
  function screenFreePrompt(text) {
    stopTimer();
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>سؤال من الخصم</h1><span class="ggq-chip gold">رد عليه</span></div>
    <div class="ggq-answer"><q>${esc(text)}</q><small>جاوب من كارتك اللي مخبّيه</small></div>
    <div class="ggq-spacer"></div>
    <div class="ggq-actions two">
      <button class="btn" type="button" id="ggq-yes">نعم</button>
      <button class="btn g" type="button" id="ggq-no">لا</button>
    </div>
  </main>`;
    const reply = ok => { send({ t: "gfa", ok }); G.turn = "me"; screenPlay(); };
    $("ggq-yes").onclick = () => reply(true);
    $("ggq-no").onclick = () => reply(false);
  }

  function askQuestion(id) {
    if (G.turn !== "me" || G.over) return;
    /* سؤال محروق: الخصم سأله قبلك — مبيتحسبش على اللاعب، والخصم بياخد دورين */
    if ((G.oppAnswers || []).some(a => a.id === id)) {
      stopTimer();
      if (!G.myAsked.includes(id)) G.myAsked.push(id);
      toast("السؤال ده الخصم سأله قبلك — مبيتحسبش، والخصم بياخد دورين");
      G.oppQueue = 2;
      G.turn = "opp";
      screenPlay();
      opponentTurn();
      return;
    }
    stopTimer();
    const ok = E().answerFor(id, G.oppTarget);
    G.myAsked.push(id);
    G.myAnswers.push({ id, ok });
    G.myQ--;
    G.turnNo = (G.turnNo || 1) + 1;
    if (G.net) send({ t: "gq", id, ok });
    screenAnswer(id, ok);
  }

  function screenAnswer(id, ok) {
    const left = poolLeft().length;
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>مين اللاعب؟</h1><span class="ggq-chip">الجولة ${G.round}</span></div>
    <div class="ggq-answer${ok ? "" : " no"}">
      <q>${esc(E().questionText(id))}</q>
      <b>${ok ? "نعم" : "لا"}</b>
      <small>باقي ${left} لاعب محتمل</small>
    </div>
    <div class="ggq-lab"><span>سجل الأسئلة</span><span>${G.myAnswers.length} من ${G.myQTotal || E().questionsFor(G.poolSize)}</span></div>
    <div class="ggq-log2">
      ${G.myAnswers.slice(-4).reverse().map(a => `<div class="ggq-lg"><span>${esc(ansText(a))}</span><b class="${a.ok ? "" : "no"}">${a.ok ? "نعم" : "لا"}</b></div>`).join("")}
    </div>
    <div class="ggq-spacer"></div>
    <div class="ggq-actions two">
      <button class="btn" type="button" id="ggq-guess">خمّن اللاعب</button>
      <button class="btn g" type="button" id="ggq-next">سؤال تاني</button>
    </div>
  </main>`;
    $("ggq-guess").onclick = () => go(screenGuessList);
    $("ggq-next").onclick = () => { G.turn = "opp"; screenPlay(); opponentTurn(); };
    setTimeout(() => {
      if (!document.getElementById("ggq-next")) return;
      G.turn = "opp";
      screenPlay();
      opponentTurn();
    }, 1400);
  }

  /* ================= دور الخصم ================= */
  function opponentTurn() {
    if (G.over) return;
    G.turn = "opp";
    if (G.mode === "online") { screenPlay(); return; }   /* الأونلاين بيستنى رسالة الخصم */
    setTimeout(() => {
      if (G.over || G.turn !== "opp") return;
      const pool = E().remaining(G.pool, G.oppAnswers);
      const askedOpp = G.oppAnswers.map(a => a.id);
      let move = G.oppQ > 0 ? E().cpuMove(pool, askedOpp, G.oppG) : { type: "guess", name: pool[0] || null };
      if (G.level === "easy" && move.type === "ask" && Math.random() < 0.45) {
        const ids = E().questions().map(q => q.id).filter(id => !askedOpp.includes(id));
        move = { type: "ask", id: ids[Math.floor(Math.random() * ids.length)] };
      }
      if (move.type === "ask" && move.id) {
        const ok = E().answerFor(move.id, G.myTarget);
        G.oppAnswers.push({ id: move.id, ok });
        G.oppQ--;
        G.turnNo = (G.turnNo || 1) + 1;
        toast(`الخصم سأل: ${E().questionText(move.id)} — ${ok ? "نعم" : "لا"}`);
        if ((G.oppQueue || 1) > 1) { G.oppQueue--; screenPlay(); opponentTurn(); return; }
        G.oppQueue = 1;
        G.turn = "me";
        screenPlay();
        return;
      }
      const name = move.name;
      if (name && name === G.myTarget) { endRound(false); return; }
      G.oppG--;
      if (G.oppG <= 0) { endRound(true); return; }
      toast(name ? `الخصم خمّن ${name} — غلط` : "الخصم خمّن غلط");
      if ((G.oppQueue || 1) > 1) { G.oppQueue--; screenPlay(); opponentTurn(); return; }
      G.oppQueue = 1;
      G.turn = "me";
      screenPlay();
    }, 1300);
  }

  /* ================= شاشة التخمين ================= */
  function screenGuessList() {
    stopTimer();
    const left = poolLeft();
    const render = query => {
      const finder = window.GGSearch;
      const q = (query || "").trim();
      const cards = G.pool.map(name => {
        const p = E().player(name);
        if (!p) return "";
        const out = !left.includes(name);
        const hit = !q || (finder ? finder.hit(finder.blob(p), q)
          : [p.n, p.club, p.league, p.nat].some(v => String(v || "").toLowerCase().includes(q.toLowerCase())));
        if (!hit) return "";
        return `<button class="ggq-cand${out ? " out" : ""}" type="button" data-name="${esc(p.n)}">${cardHTML(p, "")}<i class="x">✗</i></button>`;
      }).join("");
      $("ggq-cands").innerHTML = cards || `<div class="ggq-q" style="grid-column:1/-1">مفيش لاعب بالاسم ده في الجولة</div>`;
      document.querySelectorAll("[data-name]").forEach(el => {
        el.onclick = () => submitGuess(el.getAttribute("data-name"));
      });
    };
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>خمّن اللاعب</h1><button class="btn g sm" id="ggq-bk">رجوع</button></div>
    <div class="ggq-searchbox">
      <svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 5 5"></path></svg>
      <input type="search" id="ggq-search" placeholder="ابحث بالاسم..." autocomplete="off">
    </div>
    <div class="ggq-lab"><span>باقي ${left.length} لاعبين</span>
      <span class="ggq-dots">${[0, 1, 2].map(i => `<span class="ggq-dot${i < G.myG ? " on" : ""}"></span>`).join("")}</span>
    </div>
    <div class="ggq-cands" id="ggq-cands"></div>
    <div class="ggq-spacer"></div>
  </main>`;
    render("");
    $("ggq-bk").onclick = () => go(screenPlay);
    $("ggq-search").oninput = ev => render(ev.target.value);
  }

  function guessMatches(text, name) {
    const norm = v => window.GGSearch ? window.GGSearch.norm(v) : String(v == null ? "" : v).toLowerCase();
    const q = norm(text);
    if (!q) return false;
    const full = norm(name);
    const ar = window.GGSearch ? norm(window.GGSearch.ar(name)) : "";
    if (q === full || (ar && q === ar)) return true;
    const tokens = (full + " " + ar).split(" ").filter(Boolean);
    return tokens.includes(q);
  }

  /* بوكس التخمين: يكتب اسم كارت الخصم بالعربي أو الإنجليزي */
  function submitGuessName(text) {
    if (G.turn !== "me" || G.over) return;
    const typed = String(text || "").trim();
    if (!typed) return toast("اكتب اسم الكارت");
    if (guessMatches(typed, G.oppTarget)) {
      if (G.net) send({ t: "gg", name: G.oppTarget, ok: true });
      endRound(true);
      return;
    }
    G.myG--;
    if (G.net) send({ t: "gg", name: typed, ok: false });
    if (G.myG <= 0) { endRound(false); return; }
    toast(`غلط — باقي ${G.myG} محاولة، والخصم بياخد دورين`);
    G.oppQueue = 2;
    G.turn = "opp";
    screenPlay();
    opponentTurn();
  }

  function submitGuess(name) {
    if (G.over) return;
    if (name === G.oppTarget) {
      if (G.net) send({ t: "gg", name, ok: true });
      endRound(true);
      return;
    }
    G.myG--;
    if (G.net) send({ t: "gg", name, ok: false });
    if (G.myG <= 0) { endRound(false); return; }
    toast(`غلط — باقي ${G.myG} محاولة، والخصم بياخد دورين`);
    G.oppQueue = 2;
    G.turn = "opp";
    screenPlay();
    opponentTurn();
  }

  /* ================= النتيجة ================= */
  function endRound(iWon) {
    stopTimer();
    G.over = true;
    if (G.net) send({ t: "gend", who: iWon ? "me" : "opp" });
    if (iWon) G.scoreMe++; else G.scoreOpp++;
    screenResult(iWon);
  }

  function screenResult(iWon) {
    const matchOver = (G.round || 1) >= (G.rounds || 3);
    const iWinMatch = G.scoreMe > G.scoreOpp;
    const revealName = iWon ? G.oppTarget : G.myTarget;
    const reveal = E().player(revealName);
    app.innerHTML = `
  <main class="ggq spread">
    <div class="ggq-head"><h1>مين اللاعب؟</h1><span class="ggq-chip">الجولة ${G.round} من ${G.rounds || 3}</span></div>
    <div class="ggq-result">
      <span class="ggq-win${iWon ? "" : " lose"}">${matchOver ? (iWinMatch ? "كسبت الماتش" : "خسرت الماتش") : (iWon ? "كسبت الجولة" : "خسرت الجولة")}</span>
      ${iWon ? `<span class="ggq-pts">+150 نقطة</span>` : ""}
      <span class="ggq-reveal">${reveal ? cardHTML(reveal, "") : ""}</span>
    </div>
    <div class="ggq-score">
      <div class="s"><b>${G.scoreMe}</b><small>أنت</small></div>
      <span class="ggq-chip gold">النقط</span>
      <div class="s"><b>${G.scoreOpp}</b><small>الخصم</small></div>
    </div>
    <div class="ggq-spacer"></div>
    <div class="ggq-actions two">
      <button class="btn" type="button" id="ggq-again">${matchOver ? "العب تاني" : "الجولة الجاية"}</button>
      <button class="btn g" type="button" id="ggq-out">الأوضاع</button>
    </div>
  </main>`;
    /* كارت الكشف بيتحمّل على طول: لو التاب في الخلفية الصورة الـ lazy مكنتش بتوصل */
    const rvImg = document.querySelector(".ggq-reveal img");
    if (rvImg) {
      rvImg.loading = "eager";
      if (!rvImg.complete) { const src = rvImg.getAttribute("src"); rvImg.setAttribute("src", src); }
    }
    $("ggq-out").onclick = () => { closeNet(); back(); };
    $("ggq-again").onclick = () => {
      if (matchOver) { G.scoreMe = 0; G.scoreOpp = 0; G.round = 0; }
      G.round++;
      if (G.mode === "online") {
        send({ t: "gnext" });
        newRound();
        G.turn = G.host ? "me" : "opp";
        go(screenPlay);
        if (G.turn === "opp") screenPlay();
        return;
      }
      newRound();
      go(screenPlay);
    };
  }

  /* ================= أونلاين (نفس PeerJS بتاع اللعبة) ================= */
  function newCode() {
    if (typeof newRoomCode === "function") return newRoomCode();
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join("");
  }
  function closeNet() {
    try { if (G.net && G.net.conn) G.net.conn.close(); } catch (e) { }
    try { if (G.net && G.net.peer) G.net.peer.destroy(); } catch (e) { }
    G.net = null;
  }
  /* بول بحجم معين لازم يحتوي كارت الخصم (بيتبني عند الضيف في الأونلاين) */
  function poolOfSize(size, mustInclude) {
    const all = E().players().map(p => p.n);
    const want = Number(size) > 0 ? Math.min(Number(size), all.length) : all.length;
    if (want >= all.length) return all.slice();
    const rest = all.filter(n => n !== mustInclude);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
    const pool = rest.slice(0, Math.max(0, want - 1));
    if (mustInclude) pool.push(mustInclude);
    return pool;
  }

  /* بول بحجم معيّن بيشيل كل الكروت المطلوبة (كارتك وكارت الضيف) */
  function poolWith(size, must) {
    const need = (must || []).filter(Boolean).filter((n, i, a) => a.indexOf(n) === i);
    const all = E().players().map(p => p.n);
    const want = Number(size) > 0 ? Math.min(Number(size), all.length) : all.length;
    if (want >= all.length) return all.slice();
    if (need.length >= want) return need.slice(0, want);
    const rest = all.filter(n => need.indexOf(n) < 0);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = rest[i]; rest[i] = rest[j]; rest[j] = t; }
    return rest.slice(0, want - need.length).concat(need);
  }

  function send(msg) {
    try { if (G.net && G.net.conn && G.net.conn.open) G.net.conn.send(msg); } catch (e) { }
  }

  function screenOnline(pick) {
    stopTimer();
    const code = newCode();
    G.mode = "online";
    G.host = true;
    G.code = code;
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>أونلاين</h1><button class="btn g sm" id="ggq-bk">رجوع</button></div>
    <div class="ggq-code"><b id="ggq-code">${esc(String(code).toUpperCase())}</b></div>
    <div class="ggq-lab"><span>ابعت الكود لصاحبك</span><span id="ggq-state">بندور على لاعب…</span></div>
    <div class="ggq-spacer"></div>
    <div class="ggq-actions"><button class="btn g w" type="button" id="ggq-join">عندي كود — ادخل غرفة</button></div>
  </main>`;
    $("ggq-bk").onclick = () => { closeNet(); go(screenHome); };
    $("ggq-join").onclick = () => screenJoin();
    hostRoom(String(code).toLowerCase());
  }

  /* ===== أونلاين عشوائي: شظايا لوبي بمعرّفات ثابتة =====
     نفس طريقة الأحداث ووضع المدرب: أول واحد بيلقط المعرّف بيستضيف،
     وأي حد تاني بياخد unavailable-id بيدخل عليه كضيف. مفيش سيرفر. */
  const LOBBY_SHARDS = 8;
  const LOBBY_PREFIX = "ggq-lobby-";
  const LOBBY_WAIT_MS = 30000;
  let lobbyTimer = null;

  function screenRandom() {
    stopTimer();
    G.mode = "online"; G.host = false; G.code = null; G.guestCard = null; G.hostDealt = false;
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>أونلاين</h1><button class="btn g sm" id="ggq-bk">رجوع</button></div>
    <div class="ggq-wait"><div class="spin"></div><b id="ggq-lob">بندور على لاعب…</b><small id="ggq-lob-sub">هنتوصل بأول لاعب متاح</small></div>
    <div class="ggq-spacer"></div>
    <div class="ggq-actions"><button class="btn g w" type="button" id="ggq-cancel">إلغاء</button></div>
  </main>`;
    $("ggq-bk").onclick = cancelLobby;
    $("ggq-cancel").onclick = cancelLobby;
    lobbyTry(0);
  }
  function lobbyStatus(main, sub) {
    const a = $("ggq-lob"), b = $("ggq-lob-sub");
    if (a && main) a.textContent = main;
    if (b && sub) b.textContent = sub;
  }
  function cancelLobby() {
    if (lobbyTimer) { clearTimeout(lobbyTimer); lobbyTimer = null; }
    closeNet();
    go(screenHome);
  }
  function lobbyTry(i) {
    if (i >= LOBBY_SHARDS) return lobbyFail("كل اللاعبين مشغولين دلوقتي", "جرّب تاني بعد شوية، أو العب بكود مع صاحبك.");
    if (!peerSetup()) return lobbyFail("مكتبة الاتصال لسه بتحمّل", "جرّب تاني بعد لحظة.");
    const id = LOBBY_PREFIX + i;
    closeNet();
    const opts = typeof peerOptions === "function" ? peerOptions() : Promise.resolve({});
    Promise.resolve(opts).then(config => {
      let peer;
      try { peer = new Peer(id, config || {}); } catch (e) { return lobbyTry(i + 1); }
      G.net = { peer, conn: null };
      let settled = false;
      peer.on("open", () => {
        if (settled) return;
        settled = true;
        G.host = true; G.code = id;
        lobbyStatus("بندور على لاعب…", "هنتوصل بأول لاعب متاح");
        lobbyTimer = setTimeout(() => {
          if (G.net && G.net.conn) return;
          lobbyFail("مفيش لاعب جاهز دلوقتي", "مقدرناش نلاقي حد في الوقت ده. جرّب تاني، أو العب بكود مع صاحبك.");
        }, LOBBY_WAIT_MS);
        peer.on("connection", c => {
          if (lobbyTimer) { clearTimeout(lobbyTimer); lobbyTimer = null; }
          G.net.conn = c; G.guestCard = null; G.hostDealt = false;
          c.on("open", () => { lobbyStatus("اتوصلنا", "بنبدأ الماتش…"); setTimeout(hostDeal, 2500); });
          c.on("data", d => onNet(d));
          c.on("close", () => { if (!G.over) toast("الخصم خرج"); });
        });
      });
      peer.on("error", e => {
        if (settled) return;
        settled = true;
        try { peer.destroy(); } catch (err) { }
        if (e && e.type === "unavailable-id") { lobbyJoin(i); return; }
        lobbyTry(i + 1);
      });
    }).catch(() => lobbyTry(i + 1));
  }
  /* الشظية فيها حد مستني: بنحاول ندخل عليه كضيف، ولو مقدرناش نكمل للشظية اللي بعدها */
  function lobbyJoin(i) {
    const id = LOBBY_PREFIX + i;
    closeNet();
    const opts = typeof peerOptions === "function" ? peerOptions() : Promise.resolve({});
    Promise.resolve(opts).then(config => {
      let peer;
      try { peer = new Peer(undefined, config || {}); } catch (e) { return lobbyTry(i + 1); }
      G.net = { peer, conn: null };
      G.host = false; G.code = id;
      lobbyStatus("بنوصل بلاعب…", "لحظة واحدة");
      let opened = false;
      peer.on("open", () => {
        let c;
        try { c = peer.connect(id, { reliable: true }); } catch (e) { return lobbyTry(i + 1); }
        G.net.conn = c;
        try {
          c.on("open", () => {
            opened = true;
            try { c.send({ t: "g-card", card: G.myCard }) } catch (e) { }
          });
        } catch (e) { }
        c.on("data", d => onNet(d));
        c.on("close", () => { if (!opened && !G.over) lobbyTry(i + 1); });
        setTimeout(() => {
          if (opened) return;
          try { peer.destroy(); } catch (e) { }
          lobbyTry(i + 1);
        }, 4000);
      });
      peer.on("error", () => {
        try { peer.destroy(); } catch (e) { }
        if (!opened) lobbyTry(i + 1);
      });
    }).catch(() => lobbyTry(i + 1));
  }
  function lobbyFail(main, sub) {
    if (lobbyTimer) { clearTimeout(lobbyTimer); lobbyTimer = null; }
    closeNet();
    if (!document.querySelector("main.ggq")) return;
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>أونلاين</h1><button class="btn g sm" id="ggq-bk">رجوع</button></div>
    <div class="ggq-wait"><div style="font-size:32px;line-height:1">⚠️</div><b>${esc(main)}</b><small>${esc(sub)}</small></div>
    <div class="ggq-spacer"></div>
    <div class="ggq-actions"><button class="btn w" type="button" id="ggq-again">جرّب تاني</button><button class="btn g w" type="button" id="ggq-code">افتح غرفة بكود</button></div>
  </main>`;
    $("ggq-bk").onclick = () => { closeNet(); go(screenHome); };
    $("ggq-again").onclick = () => go(screenRandom);
    $("ggq-code").onclick = () => { closeNet(); go(() => screenOnline("code")); };
  }

  function screenJoin() {
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>ادخل غرفة</h1><button class="btn g sm" id="ggq-bk">رجوع</button></div>
    <div class="ggq-searchbox">
      <input type="text" id="ggq-code-in" placeholder="كود الغرفة" dir="ltr" autocomplete="off" maxlength="8" style="text-align:center;letter-spacing:4px;font-weight:900">
    </div>
    <div class="ggq-spacer"></div>
    <button class="btn w" type="button" id="ggq-go">دخول</button>
  </main>`;
    $("ggq-bk").onclick = () => { closeNet(); go(screenHome); };
    $("ggq-go").onclick = () => {
      const code = ($("ggq-code-in").value || "").trim().toLowerCase();
      if (code.length < 4) return toast("اكتب الكود صح");
      joinRoom(code);
    };
  }

  function peerSetup() {
    if (typeof Peer === "undefined") { toast("مكتبة الاتصال لسه بتحمّل، جرّب تاني"); return null; }
    return true;
  }
  /* المضيف بيوزع الجولة: البول بيشيل كارته وكارت الضيف، ومحدش بيستبدل كارته */
  function hostDeal() {
    if (G.hostDealt) return;
    if (!G.net || !G.net.conn) return;
    G.hostDealt = true;
    const guest = G.guestCard && G.guestCard !== G.myCard ? G.guestCard : null;
    const size = G.poolSize || 0;
    if (guest && size > 0 && Number(size) < 2) {
      send({ t: "g-fail", why: "pool" });
      toast("مش قادرين نبدأ — زوّد عدد اللاعبين");
      return;
    }
    const r = E().makeRound(size, null, G.myCard || null);
    G.pool = (guest && r.pool.indexOf(guest) < 0) ? poolWith(size, [G.myCard, guest]) : r.pool;
    G.myTarget = G.myCard || r.target || null;
    send({ t: "g-hello", size: size || G.pool.length, target: G.myTarget, rounds: G.rounds, turnSecs: G.turnSecs });
    const st = $("ggq-state");
    if (st) st.textContent = "اتوصلنا";
  }
  function hostRoom(code, onReady) {
    if (!peerSetup()) return;
    const opts = typeof peerOptions === "function" ? peerOptions() : Promise.resolve({});
    Promise.resolve(opts).then(config => {
      const peer = new Peer("ggq-" + code, config || {});
      G.net = { peer, conn: null };
      peer.on("open", () => {
        const st = $("ggq-state");
        if (st) st.textContent = "الغرفة جاهزة";
        if (typeof onReady === "function") { try { onReady() } catch (e) { } }
      });
      peer.on("connection", c => {
        G.net.conn = c; G.guestCard = null; G.hostDealt = false;
        c.on("open", () => {
          const st = $("ggq-state");
          if (st) st.textContent = "اتوصلنا";
          /* بنستنى كارت الضيف شوية عشان البول يشيل الكارتين */
          setTimeout(hostDeal, 2500);
        });
        c.on("data", d => onNet(d));
        c.on("close", () => toast("الخصم خرج"));
      });
      peer.on("error", () => {
        const st = $("ggq-state");
        if (st) st.textContent = "مش قادر أفتح الغرفة";
      });
    }).catch(() => toast("مش قادر أفتح الغرفة"));
  }
  function joinRoom(code, attempt) {
    if (!peerSetup()) return;
    attempt = attempt || 1;
    const opts = typeof peerOptions === "function" ? peerOptions() : Promise.resolve({});
    Promise.resolve(opts).then(config => {
      const peer = new Peer(undefined, config || {});
      G.net = { peer, conn: null };
      peer.on("open", () => {
        const c = peer.connect("ggq-" + code, { reliable: true });
        G.net.conn = c;
        c.on("open", () => {
          const st = $("ggq-state"); if (st) st.textContent = "اتوصلنا";
          try { c.send({ t: "g-card", card: G.myCard }) } catch (e) { }
        });
        c.on("data", d => onNet(d));
        c.on("close", () => toast("الخصم خرج"));
      });
      peer.on("error", () => {
        /* غرفة صاحبك لسه بتتجهز: نجرّب تاني بدل ما نطرده */
        if (attempt < 6 && !(G.net && G.net.conn && G.net.conn.open)) {
          try { peer.destroy(); } catch (e) { }
          const st = $("ggq-state");
          if (st) st.textContent = "بنجهز الغرفة...";
          setTimeout(() => joinRoom(code, attempt + 1), 2000);
          return;
        }
        toast("مش قادر أدخل الغرفة — اتأكد من الكود");
      });
    }).catch(() => toast("مش قادر أدخل الغرفة"));
  }

  /* ===== تحدي من قايمة الأصدقاء: نفس الغرفة، من غير كود على الشاشة ===== */
  function screenChallengeWait(joining) {
    app.innerHTML = `
  <main class="ggq">
    <div class="ggq-head"><h1>مين اللاعب؟</h1><button class="btn g sm" id="ggq-bk">رجوع</button></div>
    <div class="ggq-spacer"></div>
    <div class="ggq-lab"><span>${joining ? "بندخل على صاحبك" : "مستني صاحبك"}</span><span id="ggq-state">${joining ? "بنوصل..." : "بنجهز الغرفة..."}</span></div>
    <div class="ggq-spacer"></div>
  </main>`;
    $("ggq-bk").onclick = () => { closeNet(); back(); };
  }
  /* اللي بيقبل التحدي بيفتح الغرفة، وبيبعت "قبلت" لما الغرفة تبقى جاهزة */
  function hostChallenge(code, onReady) {
    injectCSS();
    stopTimer();
    G.mode = "online"; G.host = true; G.code = code; G.over = false;
    screenChallengeWait(false);
    hostRoom(String(code).toLowerCase(), onReady);
  }
  /* اللي بعت التحدي بيدخل غرفة صاحبه */
  function joinChallenge(code) {
    injectCSS();
    stopTimer();
    G.mode = "online"; G.host = false; G.code = code; G.over = false;
    screenChallengeWait(true);
    joinRoom(String(code).toLowerCase());
  }

  function onNet(d) {
    if (!d || typeof d !== "object" || !d.t) return;
    if (d.t === "g-card") {
      if (typeof d.card !== "string" || !d.card) return;
      G.guestCard = d.card;
      if (G.host) hostDeal();
      return;
    }
    if (d.t === "g-fail") {
      toast("مش قادرين نبدأ — زوّد عدد اللاعبين وجرّب تاني");
      closeNet();
      go(screenHome);
      return;
    }
    if (d.t === "g-hello") {
      /* الضيف: بياخد نفس البول ويختار كارته ويرد */
      G.oppTarget = typeof d.target === "string" ? d.target : null;
      if (!G.oppTarget) return;
      G.poolSize = Number(d.size) || 0;
      if (d.rounds) G.rounds = Number(d.rounds) || 3;
      if (typeof d.turnSecs === "number") G.turnSecs = d.turnSecs;
      /* البول بيشيل كارته وكارت الضيف، ومفيش استبدال */
      G.pool = poolWith(G.poolSize, [G.oppTarget, G.myCard]);
      E().setQuestions(E().buildQuestions(G.pool, G.poolSize));
      if (!G.pool.length) return;
      if (!G.myCard || G.pool.indexOf(G.myCard) < 0) {
        send({ t: "g-fail", why: "card" });
        toast("مش قادرين نبدأ بكارتك — جرّب عدد لاعبين أكبر");
        closeNet();
        go(screenHome);
        return;
      }
      G.myTarget = G.myCard;
      G.myAnswers = []; G.myAsked = []; G.oppAnswers = []; G.myQ = E().questionsFor(G.poolSize); G.oppQ = G.myQ; G.myG = 3; G.oppG = 3;
      G.myQTotal = G.myQ;
      G.scoreMe = 0; G.scoreOpp = 0; G.round = 1; G.over = false;
      send({ t: "g-ready", target: G.myTarget });
      G.turn = "opp";
      go(screenPlay);
      return;
    }
    if (d.t === "g-ready") {
      G.oppTarget = typeof d.target === "string" ? d.target : G.oppTarget;
      G.myAnswers = []; G.myAsked = []; G.oppAnswers = []; G.myQ = E().questionsFor(G.poolSize); G.oppQ = G.myQ; G.myG = 3; G.oppG = 3;
      G.myQTotal = G.myQ;
      G.scoreMe = 0; G.scoreOpp = 0; G.round = 1; G.over = false;
      G.turn = "me";
      go(screenPlay);
      return;
    }
    if (d.t === "gq") {
      if (typeof d.id !== "string" || typeof d.ok !== "boolean") return;
      const text = d.id === "free" && typeof d.text === "string" ? d.text.slice(0, 120) : E().questionText(d.id);
      G.oppAnswers.push({ id: d.id, text, ok: d.ok });
      G.oppQ--;
      toast(`الخصم سأل: ${text || E().questionText(d.id)} — ${d.ok ? "نعم" : "لا"}`);
      G.turn = "me";
      screenPlay();
      return;
    }
    if (d.t === "gfq") {
      if (typeof d.text !== "string") return;
      G.pendingFree = d.text.slice(0, 120);
      G.turn = "opp";
      screenFreePrompt(G.pendingFree);
      return;
    }
    if (d.t === "gfa") {
      if (typeof d.ok !== "boolean") return;
      G.myAnswers.push({ id: "free", text: G.waitingFree || "سؤالك", ok: d.ok });
      G.myQ--;
      G.waitingFree = null;
      G.turn = "opp";
      screenAnswerFree(G.myAnswers[G.myAnswers.length - 1].text, d.ok);
      return;
    }
    if (d.t === "gg") {
      if (typeof d.name !== "string" || typeof d.ok !== "boolean") return;
      if (d.ok) { G.over = true; G.scoreOpp++; screenResult(false); return; }
      G.oppG--;
      toast(`الخصم خمّن ${d.name} — غلط`);
      G.turn = "me";
      screenPlay();
      return;
    }
    if (d.t === "gend") {
      G.over = true;
      if (d.who === "me") G.scoreMe++; else G.scoreOpp++;
      screenResult(d.who === "opp");
      return;
    }
    if (d.t === "gnext") {
      G.round++;
      newRound(G.myTarget, G.oppTarget);
      G.turn = "me";
      screenPlay();
      return;
    }
  }

  window.GGGuess = { open, info, art: ART, home: () => { injectCSS(); screenHome(); }, onNet, hostChallenge, joinChallenge };
})();
