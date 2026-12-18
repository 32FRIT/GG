/* ================= شحن اليورو · js/05l-euro.js ================= */
/* شاشة شحن اليورو: باقات بـ GG Coins وباقات بالفلوس (تحويل محفظة + صورة).
   الأسعار كلها في EURO_CFG.packs تحت — مكان واحد بس.
   الطلبات بتتحفظ على السيرفر (gg_euro_requests) والصورة في مخزن gg-euro-shots،
   والمالك بيراجعها من شاشة «طلبات شحن اليورو» جوه اللعبة. */
(function () {
  "use strict";

  /* ---------- إعدادات المشروع (نفس 00-cloud.js — مش أسرار) ---------- */
  const CLOUD = { url: "https://mprpjjfqmhfxrpgrsqai.supabase.co", key: "sb_publishable_5p3wbH0gcfU8qXVwETOlDw_AHzqhegH", bucket: "gg-euro-shots" };

  /* ================= الأسعار: مكان واحد بس ================= */
  /* ⚠️ الأسعار دي مؤقتة (placeholders) لحد ما طارق يبعت أرقام المعادلة.
     سعر كل باقة كوينز = سطر واحد هنا. لو عايز تغيّر سعر باقة، غيّر الرقم ده وبس. */
  const COIN_PRICES = {
    eu_c2m: 200,
    eu_c5m: 500,
    eu_c10m: 1000
  };
  /* سعر كل باقة بالفلوس (جنيه مصري) — سطر واحد لكل باقة برضه. */
  const MONEY_PRICES = {
    eu_1m: 150,
    eu_2m: 280
  };

  const EURO_CFG = {
    /* رقم المحفظة اللي اللاعب بيحوّل عليه */
    wallet: "01122841726",
    walletNote: "فودافون كاش · إنستاباي",
    pricePending: true,
    /* الباقات: المبلغ باليورو وطريقة الدفع بس — السعر بييجي من COIN_PRICES / MONEY_PRICES فوق */
    packs: [
      { id: "eu_c2m", euro: 2000000, pay: "coins" },
      { id: "eu_c5m", euro: 5000000, pay: "coins" },
      { id: "eu_c10m", euro: 10000000, pay: "coins" },
      { id: "eu_1m", euro: 1000000, pay: "money" },
      { id: "eu_2m", euro: 2000000, pay: "money" }
    ],
    maxPending: 3,
    shot: { maxBytes: 6 * 1024 * 1024, maxSide: 1400, types: ["image/jpeg", "image/png", "image/webp"] }
  };
  const priceOf = (p) => (p.pay === "coins" ? COIN_PRICES[p.id] : MONEY_PRICES[p.id]);
  window.EURO_CFG = EURO_CFG;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (n) => Number(n || 0).toLocaleString("en-US");
  /* اليورو على الشمال: عزل LTR عشان الرمز يفضل قبل الرقم جوه نص عربي */
  const money = (n) => "\u2066€ " + nf(n) + "\u2069";
  const gg = (n) => nf(n) + " GG Coins";
  const toastSafe = (m) => { try { if (typeof toast === "function") toast(m); } catch (_) { } };
  const session = () => { try { return (window.ggCloud && window.ggCloud.session && window.ggCloud.session()) || null; } catch (_) { return null; } };
  const token = () => { const s = session(); return (s && s.access_token) || ""; };
  const uid = () => { const s = session(); return (s && s.user_id) || ""; };

  /* ---------- الستايل ---------- */
  function ensureStyle() {
    if ($("gg-euro-style")) return;
    const st = document.createElement("style");
    st.id = "gg-euro-style";
    st.textContent = `
.eu-bg{position:fixed;inset:0;z-index:-1;background:radial-gradient(120% 70% at 50% 0%,#0d3a2a 0%,#07231a 45%,#04120d 100%)}
.eu-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 0 10px}
.eu-title{font-size:23px;font-weight:900;margin:0;background:linear-gradient(180deg,#fff6d4,#f6c74c 52%,#c98f18);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))}
.eu-back{padding:8px 16px;border-radius:14px;border:1px solid rgba(214,196,128,.6);background:linear-gradient(180deg,rgba(28,60,44,.95),rgba(10,34,24,.95));color:#eafff3;font:inherit;font-weight:800;font-size:13px}
.eu-bk-ic{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.eu-bals{display:flex;gap:9px;margin:0 0 10px}
.eu-bals .eu-bal{font:inherit;color:inherit;text-align:right;-webkit-appearance:none;appearance:none;cursor:pointer;transition:transform .12s ease,filter .12s ease,box-shadow .12s ease}
.eu-bals .eu-bal:active{transform:scale(.965);filter:brightness(1.14);box-shadow:0 0 0 2px rgba(255,236,178,.6),0 0 26px rgba(240,193,74,.55),inset 0 2px 12px rgba(0,0,0,.55)}
.eu-bal{position:relative;flex:1 1 0;min-width:0;height:82px;display:flex;flex-direction:row;direction:rtl;align-items:center;gap:8px;padding:12px;border-radius:20px;overflow:hidden;border:2px solid transparent;background:linear-gradient(148deg,#12523a 0%,#0b3a29 40%,#062018 100%) padding-box,linear-gradient(180deg,#fff2c4 0%,#f3cd63 14%,#c9922a 34%,#8a5f12 56%,#e0b24a 76%,#fbe7a6 92%,#a9761a 100%) border-box;box-shadow:0 0 0 1px rgba(255,236,178,.18),0 12px 26px -16px rgba(0,0,0,.95),0 0 22px rgba(240,193,74,.2),inset 0 1px 0 rgba(255,255,255,.18)}
.eu-bal::after{content:"";position:absolute;inset:0;border-radius:18px;z-index:0;background:linear-gradient(114deg,transparent 12%,rgba(255,255,255,.14) 26%,rgba(222,255,240,.46) 40%,rgba(255,255,255,.24) 48%,rgba(180,240,215,.10) 56%,transparent 68%);pointer-events:none}
.eu-bal-col{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;flex:1 1 auto}
.eu-bal-col small{font-size:11px;font-weight:800;color:#9fc7b4;white-space:nowrap}
.eu-bal b{font-size:20px;font-weight:900;color:#fff3c9;font-variant-numeric:tabular-nums;direction:ltr;line-height:1.12;white-space:nowrap;max-width:100%}
.eu-coin{position:relative;z-index:1;flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:21px;font-weight:900;color:#6b4a06;background:radial-gradient(120% 120% at 32% 22%,#fff6cf,#f2cd63 42%,#d09a1c 72%,#a9760f);box-shadow:0 0 0 2px rgba(255,240,190,.35),0 0 16px rgba(240,193,74,.5),inset 0 -2px 4px rgba(120,80,0,.45)}
.eu-coin.gg{font-size:13px;letter-spacing:-.4px;text-shadow:0 1px 0 rgba(255,255,255,.35)}
.eu-grp{display:flex;align-items:center;gap:8px;margin:10px 0 7px;font-size:12.5px;font-weight:900;color:#cfe9db}
.eu-grp::before{content:"";width:3px;height:14px;border-radius:2px;background:linear-gradient(180deg,#ffe9a8,#d99a12)}
.eu-row{display:flex;align-items:center;gap:9px;width:100%;padding:11px 12px;margin:0 0 8px;border-radius:16px;border:1px solid rgba(214,196,128,.4);background:linear-gradient(160deg,rgba(24,66,48,.94),rgba(7,30,22,.96));color:var(--tx);font:inherit;text-align:right;position:relative}
.eu-row-amt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.eu-row-amt b{font-size:17px;font-weight:900;color:#fff3c9;direction:ltr;text-align:right;font-variant-numeric:tabular-nums}
.eu-row-amt small{font-size:10.5px;color:#9fc7b4}
.eu-row-go{flex:none;min-width:74px;padding:8px 12px;border-radius:999px;font-size:12px;font-weight:900;color:#04281a;background:linear-gradient(180deg,#8ef0b6,#2fa96c 60%,#127a4a);border:1px solid rgba(214,196,128,.6);box-shadow:0 2px 7px rgba(0,0,0,.4)}
.eu-row-go.low{color:#3a1f00;background:linear-gradient(180deg,#ffe08a,#e8a92a 60%,#c07d10)}
.eu-badge{position:absolute;top:-14px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:7px;padding:4px 18px;font-size:10.5px;font-weight:900;color:#3a2a00;white-space:nowrap;background:linear-gradient(180deg,#fff3c9,#f0c14a 55%,#d89b00);clip-path:polygon(7% 0,93% 0,100% 50%,93% 100%,7% 100%,0 50%);box-shadow:0 5px 14px rgba(0,0,0,.55)}
.eu-badge i{font-style:normal;font-size:9px;opacity:.85}
.eu-note{margin:12px 0 0;font-size:10.5px;line-height:1.6;color:#8fb7a4;text-align:center}
.eu-grp em{font-style:normal;font-size:11px;color:#9fc7b4;font-weight:700;margin-inline-start:auto}
.eu-deck{position:relative;height:402px;margin:14px -8px 0;perspective:1000px;overflow:hidden}
.eu-card{position:absolute;left:64px;right:64px;top:44px;height:322px;transform-origin:50% 100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:18px;border-radius:26px;border:3px solid transparent;background:linear-gradient(148deg,#12523a 0%,#0b3a29 40%,#062018 100%) padding-box,linear-gradient(180deg,#fff2c4 0%,#f3cd63 14%,#c9922a 34%,#8a5f12 56%,#e0b24a 76%,#fbe7a6 92%,#a9761a 100%) border-box;box-shadow:0 0 0 1px rgba(255,236,178,.2),0 30px 54px -26px rgba(0,0,0,.95),0 0 26px rgba(240,193,74,.24),inset 0 1px 0 rgba(255,255,255,.22);transform-origin:50% 100%;transition:transform .34s cubic-bezier(.22,.9,.3,1),opacity .3s ease;will-change:transform;opacity:0;pointer-events:none}
.eu-card::before{content:"";position:absolute;inset:0;border-radius:23px;background-image:radial-gradient(rgba(255,255,255,.6) 1px,transparent 1.4px),radial-gradient(rgba(255,236,178,.5) 1px,transparent 1.6px);background-size:15px 15px,29px 29px;background-position:0 0,7px 9px;opacity:.10;pointer-events:none}
.eu-card::after{content:"";position:absolute;inset:0;border-radius:23px;background:radial-gradient(72% 42% at 50% -6%,rgba(150,255,210,.22),transparent 72%),radial-gradient(60% 50% at 50% 108%,rgba(0,0,0,.45),transparent 70%);pointer-events:none}
.eu-card[data-off="0"]{z-index:9;opacity:1;pointer-events:auto;transform:none}
.eu-card[data-off="1"]{z-index:8;opacity:.97;filter:brightness(.95);transform:translate(0,0) rotate(4deg)}
.eu-card[data-off="2"]{z-index:7;opacity:.95;filter:brightness(.86);transform:translate(0,0) rotate(6deg)}
.eu-card[data-off="3"]{z-index:6;opacity:.93;filter:brightness(.76);transform:translate(0,0) rotate(6.8deg)}
.eu-card[data-off="4"]{z-index:5;opacity:0}
.eu-card[data-off="-1"]{z-index:8;opacity:.97;filter:brightness(.95);transform:translate(0,0) rotate(-4deg)}
.eu-card[data-off="-2"]{z-index:7;opacity:.95;filter:brightness(.86);transform:translate(0,0) rotate(-6deg)}
.eu-card[data-off="-3"]{z-index:6;opacity:.93;filter:brightness(.76);transform:translate(0,0) rotate(-6.8deg)}
.eu-card[data-off="-4"]{z-index:5;opacity:0}
.eu-card:not([data-off="0"]) > *{opacity:0;pointer-events:none}
.eu-card:not([data-off="0"]) > .eu-art{opacity:1}
.eu-card:not([data-off="0"]){overflow:hidden;background:linear-gradient(152deg,#f6e08c 0%,#e8c258 24%,#c99a2c 54%,#a3750f 78%,#7a560a 100%) padding-box,linear-gradient(180deg,#fffbdc 0%,#ffeaa4 18%,#d9a838 46%,#a97b16 72%,#ffeaa4 100%) border-box;box-shadow:inset 0 0 0 1.5px rgba(112,76,6,.5),0 0 0 1px rgba(255,246,200,.5),-12px 0 18px -8px rgba(34,20,0,.85),0 22px 40px -22px rgba(0,0,0,.95),0 0 26px rgba(240,193,74,.36)}
.eu-card:not([data-off="0"])::before{background-image:repeating-linear-gradient(45deg,rgba(88,58,4,.55) 0 1.1px,transparent 1.1px 6px),repeating-linear-gradient(-45deg,rgba(88,58,4,.55) 0 1.1px,transparent 1.1px 6px),repeating-linear-gradient(45deg,rgba(255,250,220,.22) 0 .8px,transparent .8px 12px);opacity:.7}
.eu-card:not([data-off="0"])::after{background:radial-gradient(72% 42% at 50% -6%,rgba(255,252,226,.5),transparent 72%),linear-gradient(160deg,rgba(255,246,200,.16),rgba(70,44,0,.26))}
.eu-card[data-off="1"],.eu-card[data-off="2"],.eu-card[data-off="3"]{box-shadow:inset 0 0 0 1.5px rgba(112,76,6,.5),0 0 0 1px rgba(255,246,200,.5),12px 0 18px -8px rgba(34,20,0,.85),0 22px 40px -22px rgba(0,0,0,.95),0 0 26px rgba(240,193,74,.36)}
.eu-card:not([data-off="0"]) > .eu-art{opacity:.92;color:#6d4a08;filter:brightness(.46) saturate(1.25) drop-shadow(0 1px 0 rgba(255,246,205,.35))}
.eu-card:not([data-off="0"]) > .eu-art{position:absolute;top:40px;left:14px;width:auto;height:auto}
.eu-card[data-off="1"] > .eu-art,.eu-card[data-off="2"] > .eu-art,.eu-card[data-off="3"] > .eu-art{left:auto;right:14px}
.eu-card:not([data-off="0"]) > .eu-art svg{width:96px;height:96px;filter:none}
.eu-card:not([data-off="0"]) > .eu-art.coins img{filter:drop-shadow(0 3px 6px rgba(90,60,4,.45)) brightness(.92) saturate(1.15)}
.eu-card-grp{position:absolute;top:12px;inset-inline-end:12px;padding:3px 11px;border-radius:999px;font-size:10.5px;font-weight:800;color:#d8f0e2;border:1px solid rgba(214,196,128,.45);background:rgba(5,28,20,.72);box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
.eu-card-amt{font-size:33px;font-weight:900;line-height:1.1;font-variant-numeric:tabular-nums;letter-spacing:.5px;background:linear-gradient(180deg,#fff8d8 0%,#f9d97a 38%,#e6b53c 62%,#c8922a 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 14px rgba(240,193,74,.55)) drop-shadow(0 3px 6px rgba(0,0,0,.55))}
.eu-card-sub{font-size:13px;color:#bfe3d0;font-weight:800}
.eu-card-go{position:relative;z-index:2;margin-top:12px;padding:9px 36px;border-radius:999px;display:flex;flex-direction:column;align-items:center;gap:1px;line-height:1.15;font-size:15.5px;font-weight:900;color:#ffe9a8;border:2.5px solid transparent;background:linear-gradient(180deg,#0f6f48,#084a30 62%,#05331f) padding-box,linear-gradient(180deg,#fff2c4 0%,#f3cd63 14%,#c9922a 34%,#8a5f12 56%,#e0b24a 76%,#fbe7a6 92%,#a9761a 100%) border-box;box-shadow:0 0 0 1px rgba(255,236,178,.18),0 10px 22px -10px rgba(0,0,0,.85),0 0 22px rgba(240,193,74,.32),inset 0 1px 0 rgba(255,255,255,.16);text-shadow:0 1px 3px rgba(0,0,0,.6)}
.eu-card-go b{font-size:15.5px;font-weight:900;color:#ffeeb6}
.eu-card-go small{font-size:11.5px;font-weight:800;opacity:.95;direction:ltr;color:#f7d98a}
.eu-card-go.low{color:#ffedb8;border:2.5px solid transparent;background:linear-gradient(180deg,#6a4a10,#3f2a06 62%,#2a1a03) padding-box,linear-gradient(180deg,#fff2c4 0%,#f3cd63 14%,#c9922a 34%,#8a5f12 56%,#e0b24a 76%,#fbe7a6 92%,#a9761a 100%) border-box;box-shadow:0 0 0 1px rgba(255,236,178,.2),0 10px 22px -10px rgba(0,0,0,.85),0 0 22px rgba(240,193,74,.3),inset 0 1px 0 rgba(255,255,255,.14)}
.eu-art{position:relative;flex:none;display:flex;align-items:center;justify-content:center;height:80px;width:100%;margin:2px 0}
.eu-art.coins img{position:absolute;width:46px;height:46px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.6))}
.eu-art.coins img:nth-child(1){transform:translate(-22px,6px) scale(.86);opacity:.9}
.eu-art.coins img:nth-child(2){transform:translate(22px,6px) scale(.86);opacity:.9}
.eu-art.coins img:nth-child(3){transform:translate(0,-6px);z-index:2}
.eu-art.money{color:#ffe09a}
.eu-art.money svg{width:84px;height:84px;filter:drop-shadow(0 6px 14px rgba(0,0,0,.6)) drop-shadow(0 0 16px rgba(240,193,74,.35))}
.eu-dots{display:flex;gap:6px;justify-content:center;margin:12px 0 2px}
.eu-dots i{width:7px;height:7px;border-radius:50%;background:rgba(214,196,128,.3)}
.eu-dots i.on{background:#f0c14a;box-shadow:0 0 8px rgba(240,193,74,.8)}
.eu-code-box{display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border-radius:12px;border:1px solid rgba(214,196,128,.45);background:rgba(4,20,14,.85);user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:default}
.eu-code-val{flex:1;min-width:0;font-size:15px;font-weight:800;color:#eafff3;letter-spacing:.4px;user-select:none;-webkit-user-select:none}
.eu-code-copy{flex:none;width:34px;height:34px;border-radius:10px;border:1px solid rgba(214,196,128,.45);background:rgba(20,52,38,.9);display:flex;align-items:center;justify-content:center;color:#cfe9db}
.eu-code-copy svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.eu-code-copy.done{color:#8ef0b6;border-color:rgba(120,240,180,.75);background:rgba(12,60,38,.95)}
.eu-code-copy .ic-check{display:none}
.eu-code-copy.done .ic-copy{display:none}
.eu-code-copy.done .ic-check{display:block}
.eu-file{display:flex;align-items:center;gap:10px;width:100%;padding:11px 12px;border-radius:12px;border:1px dashed rgba(214,196,128,.55);background:rgba(4,20,14,.6);cursor:pointer}
.eu-file.picked{border-color:rgba(120,240,180,.7);background:rgba(10,44,30,.75)}
.eu-file-btn{flex:none;padding:7px 13px;border-radius:999px;font-size:12px;font-weight:900;color:#04281a;background:linear-gradient(180deg,#8ef0b6,#2fa96c 60%,#127a4a);border:1px solid rgba(214,196,128,.55)}
.eu-file-name{flex:1;min-width:0;font-size:11.5px;color:#9fc7b4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eu-file-name.has{color:#bff5d6;font-weight:800}
.eu-own[hidden]{display:none!important}
.eu-row.has-badge{margin-top:12px}
.eu-own{display:block;width:100%;margin:10px 0 0;padding:10px;border-radius:14px;border:1px dashed rgba(214,196,128,.5);background:rgba(10,34,24,.7);color:#ffe9a8;font:inherit;font-size:12px;font-weight:800}
.eu-own-n{display:inline-block;margin-inline-start:6px;padding:2px 9px;border-radius:999px;background:linear-gradient(180deg,#ffd76a,#c8892a);color:#2a1a04;font-size:11px;font-weight:900;vertical-align:middle}
`;
    document.head.appendChild(st);
  }

  /* أفضل باقة في كل مجموعة = أعلى يورو مقابل السعر (بتتحسب لوحدها لما الأسعار تتغيّر) */
  function bestValueId(pay) {
    let best = "", bestV = 0;
    /* الكروت اللي بكوينز GG كلها بنفس السعر للوحدة، فمفيش «أفضل قيمة» فيها.
       البادج للفلوس بس، حيث 2,000,000 € فعلاً أرخص لليورو من 1,000,000 €. */
    if (pay !== "money") return "";
    EURO_CFG.packs.filter((p) => p.pay === pay).forEach((p) => {
      const cost = priceOf(p);
      if (!cost || !p.euro) return;
      const v = p.euro / cost;
      /* لو أكتر من باقة بنفس السعر للوحدة، الأكبر هي «أفضل قيمة» */
      if (v > bestV || (v === bestV && p.euro > (EURO_CFG.packs.find((q) => q.id === best) || {}).euro)) { bestV = v; best = p.id; }
    });
    return best;
  }

  /* ---------- شاشة شحن اليورو: كروت متراكبة (سحب يمين/شمال زي إشعارات iMessage) ---------- */
  /* ---------- باقات شحن الكوينز: نفس باقات صفحة الشحن القديمة (05f) — نفس الأرقام والأسعار، مفيش حاجة جديدة ---------- */
  /* معاينة: باكات الكروت اللي في شاشة الجواهر (العروض) — بتتضاف على الرصة للمراجعة بس */
  const CARD_PACKS = [
    { id: "cards_three", cards: true, chip: "كروت", label: "مثلث برمودا", sub: "3 كروت مع بعض · شرا مرة واحدة", cost: 800 },
    { id: "pack_91x3", cards: true, chip: "باك", label: "3 باك 91+", sub: "3 فتحات · شرا مرة واحدة", cost: 800 },
    { id: "pack_90x1", cards: true, chip: "باك", label: "باك 90+", sub: "فتحة واحدة كل يوم", cost: 50 }
  ];
  const coinPacks = () => {
    const list = Array.isArray(window.GG_TOPUP_PACKS) ? window.GG_TOPUP_PACKS.slice() : [];
    CARD_PACKS.forEach((c) => list.push(c));
    /* كارت GG plus+ اتشال من الرصة (قرار طارق، 18 ديسمبر 2026): البلص بيتباع من شاشة الباس
       بـ1,200 كوينز، ومكانه هنا بقى باك كوينز عادي 1,200 بـ75 ج.م جوه TOPUP_PACKS. */
    return list;
  };
  let coCard = 0;          /* كارت الكوينز المفتوح */
  let euCard = 0;          /* الكارت المفتوح — بيفضل زي ما هو لما نرجع من الشيت */
  let euBusy = false;      /* بنحرك كارت دلوقتي */

  /* شاشة الرصة — نفس الشكل لليورو والكوينز، اللي بيختلف الباقات والزرار بس */
  function deckScreen(mode) {
    const isCoin = mode === "coins";
    const screen = isCoin ? screenCoinTopup : screenEuroTopup;
    if (typeof _origPush === "function") _origPush(screen);
    ensureStyle();
    const packs = isCoin ? coinPacks() : EURO_CFG.packs;
    let idx = isCoin ? coCard : euCard;
    idx = Math.max(0, Math.min(packs.length - 1, idx));
    if (isCoin) coCard = idx; else euCard = idx;
    const card = (p, i) => {
      const isPlus = isCoin && !!p.plus;
      const isCards = isCoin && !!p.cards;
      const low = !isCoin && p.pay === "coins" && (window.GGPoints ? window.GGPoints.balance() : 0) < priceOf(p);
      const go = isCards ? "افتح" : isCoin ? "شحن" : p.pay === "coins" ? (low ? "اشحن كوينز" : "شحن") : "تحويل";
      const priceLb = isCards ? nf(p.cost) : isCoin ? String(p.price || "") : p.pay === "coins" ? gg(priceOf(p)) : nf(priceOf(p)) + " ج.م";
      const amt = isCoin ? (isPlus ? "" : nf(p.coins)) : money(p.euro);
      const off = i - idx;
      const isBest = isCoin ? !!p.badge : p.id === bestValueId(p.pay);
      const badgeTxt = isCoin ? String(p.badge || "") : "أفضل قيمة";
      const crown = `<span class="eu-art money" aria-hidden="true"><svg viewBox="0 0 24 24"><defs><linearGradient id="euCrownG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4cf"/><stop offset=".55" stop-color="#f0c14a"/><stop offset="1" stop-color="#a9761a"/></linearGradient></defs><path d="M3.2 8.4 7.6 11.6 12 4.6l4.4 7 4.4-3.2-1.5 9.1H4.7z" fill="url(#euCrownG)" stroke="rgba(90,60,10,.55)" stroke-width=".7" stroke-linejoin="round"/><circle cx="3.2" cy="7.4" r="1.5" fill="url(#euCrownG)"/><circle cx="12" cy="3.6" r="1.5" fill="url(#euCrownG)"/><circle cx="20.8" cy="7.4" r="1.5" fill="url(#euCrownG)"/><path d="M4.7 15.4h14.6v1.9H4.7z" fill="url(#euCrownG)"/></svg></span>`;
      const cardStack = `<span class="eu-art money" aria-hidden="true"><svg viewBox="0 0 48 48"><defs><linearGradient id="euCardsG" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#fffbe4"/><stop offset=".4" stop-color="#f3d072"/><stop offset="1" stop-color="#b07c11"/></linearGradient></defs><g stroke="#5f3f06" stroke-width="1.1" stroke-linejoin="round"><rect x="6" y="16" width="12.5" height="18" rx="2.2" fill="url(#euCardsG)" opacity=".72" transform="rotate(-18 12.2 25)"/><rect x="27.5" y="16" width="12.5" height="18" rx="2.2" fill="url(#euCardsG)" opacity=".72" transform="rotate(18 33.8 25)"/><rect x="16.8" y="13.5" width="14.4" height="21" rx="2.4" fill="url(#euCardsG)"/></g><rect x="20.6" y="17.4" width="6.8" height="4.4" rx="1" fill="#6d4a08" opacity=".5"/><path d="M20.8 26h6.4M20.8 28.8h4.4" stroke="#6d4a08" stroke-width="1.1" stroke-linecap="round" opacity=".6"/></svg></span>`;
      const art = isCards ? cardStack : isPlus ? crown : isCoin || p.pay === "coins"
        ? `<span class="eu-art coins" aria-hidden="true"><img src="assets/home/gg-coin-512.png" alt=""><img src="assets/home/gg-coin-512.png" alt=""><img src="assets/home/gg-coin-512.png" alt=""></span>`
        : `<span class="eu-art money" aria-hidden="true"><svg viewBox="0 0 48 48"><defs><linearGradient id="euGoldGrad" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#fffbe4"/><stop offset=".35" stop-color="#f6d878"/><stop offset=".72" stop-color="#dfae3c"/><stop offset="1" stop-color="#b07c11"/></linearGradient></defs><rect x="2.5" y="11" width="43" height="27" rx="5.5" fill="url(#euGoldGrad)"/><path d="M2.5 16.6h43v4.2h-43z" fill="#5f3f06" opacity=".9"/><rect x="7.5" y="23.4" width="7.4" height="5.6" rx="1.3" fill="none" stroke="#6d4a08" stroke-width="1.15" opacity=".75"/><path d="M11.2 23.4v5.6M7.5 26.2h7.4" stroke="#6d4a08" stroke-width=".9" opacity=".6"/><rect x="7.5" y="31.6" width="9.4" height="2.3" rx="1.15" fill="#6d4a08" opacity=".6"/><rect x="18.4" y="31.6" width="5.6" height="2.3" rx="1.15" fill="#6d4a08" opacity=".42"/><path d="M38.4 24.6a5.1 5.1 0 1 0 0 7.2" fill="none" stroke="#6d4a08" stroke-width="1.7" stroke-linecap="round"/><path d="M31.4 26.9h6.6M31.4 29.5h6.6" stroke="#6d4a08" stroke-width="1.5" stroke-linecap="round"/><path d="M2.5 16.6c0-3 2.4-5.6 5.6-5.6h31.8c1.9 0 3.4 1.5 3.4 3.4" fill="none" stroke="rgba(255,253,236,.85)" stroke-width="1.3" stroke-linecap="round"/><path d="M41.5 2.4l1.5 3.8 3.8 1.5-3.8 1.5-1.5 3.8-1.5-3.8-3.8-1.5 3.8-1.5z" fill="#fffbe4"/><path d="M4.2 36.4l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" fill="#fff8d8" opacity=".95"/></svg></span>`;
      return `<div class="eu-card${off === 0 ? " on" : ""}" data-eu-card="${i}" data-off="${off}" data-eu-pack="${esc(p.id)}">
        ${isBest ? `<span class="eu-badge"><i>★</i>${esc(badgeTxt)}<i>★</i></span>` : ""}
        <span class="eu-card-grp">${isPlus ? "\u2066GG plus+\u2069" : isCoin || p.pay === "coins" ? "GG Coins" : "تحويل"}</span>
        ${art}
        ${isCards ? `<b class="eu-card-amt" style="font-size:27px">${esc(p.label)}</b><span class="eu-card-sub" style="max-width:210px;text-align:center;line-height:1.5">${esc(p.sub)}</span>` : isPlus ? `<span class="eu-card-sub" style="max-width:210px;text-align:center;line-height:1.5">${esc(p.sub)}</span>` : `<b class="eu-card-amt" dir="ltr">${amt}</b>`}
        <span class="eu-card-go${low ? " low" : ""}" data-eu-go="1"${isCards ? ` style="flex-direction:row;align-items:center;gap:7px;padding:8px 20px"` : ""}>${isCards ? `<small style="font-size:15px;font-weight:900">${esc(priceLb)}</small><img src="assets/home/gg-coin-96.png" alt="" style="width:20px;height:20px;flex:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.55))">` : `<b>${go}</b><small>${esc(priceLb)}</small>`}</span>
      </div>`;
    };
    const ggBal = () => { try { return (window.GGPoints && window.GGPoints.balance()) || 0; } catch (_) { return 0; } };
    const active = packs[idx];
    app.innerHTML = `
  <div class="eu-bg" aria-hidden="true"></div>
  <div class="eu-head"><h1 class="eu-title">${isCoin ? "شحن الكوينز" : "شحن اليورو"}</h1><button class="btn g sm" id="eu-back" type="button">رجوع</button></div>
  <div class="eu-bals">
    <button type="button" class="eu-bal" data-eu-bal="coins" title="رصيدك GG Coins · افتح شحن الكوينز" aria-label="شحن الكوينز"><span class="eu-bal-col"><small>رصيدك الحالي</small><b dir="ltr">${nf(ggBal())}</b></span><span class="eu-coin gg" aria-hidden="true">GG</span></button>
    <button type="button" class="eu-bal" data-eu-bal="euro" title="رصيدك باليورو · افتح شحن اليورو" aria-label="شحن اليورو"><span class="eu-bal-col"><small>رصيدك الحالي</small><b dir="ltr">${nf(guestProgress.coins)}</b></span><span class="eu-coin" aria-hidden="true">€</span></button>
  </div>
  <div class="eu-grp"><span id="eu-grp-lb">باقة</span><em id="eu-count">${idx + 1} من ${packs.length}</em></div>
  <div class="eu-deck" id="eu-deck">${packs.map(card).join("")}</div>
  <div class="eu-dots" id="eu-dots" dir="ltr"${isCoin ? ` style="margin:8px 0 0"` : ""}>${packs.map((_, i) => `<i class="${i === idx ? "on" : ""}"></i>`).join("")}</div>
  <p class="eu-note">التحويل على محفظة ${esc(EURO_CFG.walletNote)} — بعد التحويل ابعت صورة التحويل وكود حسابك.</p>
  ${isCoin ? "" : `<button type="button" class="eu-own" id="eu-owner" hidden>طلبات شحن اليورو (مالك)</button>`}`;
    $("eu-back").onclick = () => (typeof navBack === "function" ? navBack(typeof screenHome === "function" ? screenHome : null) : history.back());
    /* كروت الرصيد زراير: كارت الكوينز يفتح شحن الكوينز، وكارت اليورو يفتح شحن اليورو */
    app.querySelectorAll("[data-eu-bal]").forEach((b) => {
      b.onclick = () => {
        if (b.dataset.euBal === "coins") { if (typeof screenCoinTopup === "function") screenCoinTopup(); }
        else if (typeof screenEuroTopup === "function") screenEuroTopup();
      };
    });
    const goTo = (i) => {
      const n = Math.max(0, Math.min(packs.length - 1, i));
      if (n === idx) return;
      if (isCoin) coCard = n; else euCard = n;
      deckScreen(mode);
    };
    app.querySelectorAll("[data-eu-card]").forEach((el) => {
      const pack = packs.find((p) => p.id === el.dataset.euPack);
      if (!pack) return;
      el.querySelector("[data-eu-go]").onclick = (e) => {
        e.stopPropagation();
        if (el.dataset.off !== "0") { goTo(Number(el.dataset.euCard)); return; }
        if (isCoin) {
          if (pack.cards) { if (typeof window.screenGGPoints === "function") window.screenGGPoints("offers"); return; }
          /* GG plus+ بيتفتح من شاشة الموسم (GG Pass) — الشحن القديم اتشال */
          if (pack.plus) { if (typeof window.screenSeason === "function") window.screenSeason(); return; }
          /* نفس مسار طلب شحن الكوينز الموجود بالحرف — نفس الباقة ونفس السعر */
          if (typeof window.openCoinRequest === "function") window.openCoinRequest(pack);
          return;
        }
        if (pack.pay === "coins") buyWithCoins(pack); else openTransferSheet({ id: pack.id, kind: "euro", euro: pack.euro, priceLabel: nf(priceOf(pack)) + " ج.م" });
      };
    });
    /* ---------- سحب بالصباع: كارت قدام والباقي بيبين من الجناب ---------- */
    const deck = $("eu-deck");
    const activeEl = deck.querySelector('.eu-card[data-off="0"]');
    let sx = 0, sy = 0, dx = 0, dragging = false;
    deck.addEventListener("pointerdown", (e) => {
      dragging = true; sx = e.clientX; sy = e.clientY; dx = 0;
      if (activeEl) activeEl.style.transition = "none";
    });
    deck.addEventListener("pointermove", (e) => {
      if (!dragging || !activeEl) return;
      dx = e.clientX - sx;
      if (Math.abs(dx) < Math.abs(e.clientY - sy) && Math.abs(dx) < 8) return;
      activeEl.style.transform = `translateX(${dx}px)`;
    });
    const finish = () => {
      if (!dragging) return;
      dragging = false;
      if (activeEl) { activeEl.style.transition = ""; activeEl.style.transform = ""; }
      const step = Math.abs(dx) > 55 ? (dx < 0 ? 1 : -1) : 0;
      const next = Math.max(0, Math.min(packs.length - 1, idx + step));
      dx = 0;
      if (next !== idx) { if (isCoin) coCard = next; else euCard = next; deckScreen(mode); }
    };
    deck.addEventListener("pointerup", finish);
    deck.addEventListener("pointercancel", finish);
    deck.addEventListener("pointerleave", finish);
    /* زر المالك بيظهر بس لو السيرفر قال إن الحساب مالك */
    if (!isCoin && token()) {
      rpc("gg_is_owner", {}).then((ok) => {
        if (ok === true) {
          const b = $("eu-owner");
          if (b) {
            b.hidden = false;
            b.onclick = () => screenEuroRequests();
            /* المالك مش بيوصله إشعار، فالعدّاد على الزرار هو الإشارة إن فيه طلبات مستنية */
            rpc("gg_euro_owner_list", { p_status: "pending" }).then((rows) => {
              const n = Array.isArray(rows) ? rows.length : 0;
              b.innerHTML = `طلبات شحن اليورو (مالك)${n ? ` <span class="eu-own-n">${n} مستنية</span>` : ""}`;
            }).catch(() => { });
          }
        }
      }).catch(() => { });
    }
  }
  function screenEuroTopup() { return deckScreen("euro"); }
  function screenCoinTopup() { return deckScreen("coins"); }
  window.screenEuroTopup = screenEuroTopup;
  window.screenCoinTopup = screenCoinTopup;

  /* ---------- الشراء بالكوينز GG ---------- */
  function buyWithCoins(pack) {
    const have = window.GGPoints ? window.GGPoints.balance() : 0;
    const cost = priceOf(pack);
    if (have < cost) {
      toastSafe(`معندكش كوينز كفاية (محتاج ${gg(cost)})`);
      if (typeof window.screenGGPoints === "function") window.screenGGPoints("topup");
      return;
    }
    const ok = window.confirm(`تأكيد: تخصم ${gg(cost)} وتضيف ${money(pack.euro)} لرصيدك؟`);
    if (!ok) return;
    if (!window.GGPoints.spend(cost, "euro:" + pack.id)) { toastSafe("الكوينز مش كفاية"); return; }
    const before = guestProgress.coins;
    if (typeof ggCoinTag === "function") ggCoinTag("earn", "euro_buy:" + pack.id);
    guestProgress.coins += pack.euro;
    if (typeof saveGuestProgress === "function" && !saveGuestProgress()) {
      guestProgress.coins = before;
      window.GGPoints.add(cost, "euro_refund:" + pack.id);
      toastSafe("مش قادر أحفظ الرصيد، جرب تاني");
      return;
    }
    if (typeof ggRefreshCoinsUI === "function") ggRefreshCoinsUI();
    toastSafe(`تم: +${money(pack.euro)} · -${gg(cost)}`);
    screenEuroTopup();
  }

  /* ---------- RPC ---------- */
  function rpc(name, body) {
    if (typeof window.ggCloud === "object" && window.ggCloud && typeof window.ggCloud.rpc === "function") {
      return window.ggCloud.rpc(name, body || {});
    }
    return fetch(CLOUD.url + "/rest/v1/rpc/" + encodeURIComponent(name), {
      method: "POST",
      headers: { apikey: CLOUD.key, Authorization: "Bearer " + (token() || CLOUD.key), "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then((r) => r.text().then((t) => {
      const j = t ? JSON.parse(t) : null;
      if (!r.ok) throw new Error((j && (j.message || j.error)) || ("HTTP " + r.status));
      return j;
    }));
  }

  /* ---------- ضغط صورة التحويل ---------- */
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read_failed"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("bad_image"));
        img.onload = () => {
          const side = Math.max(img.width, img.height);
          const k = side > EURO_CFG.shot.maxSide ? EURO_CFG.shot.maxSide / side : 1;
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob((b) => (b ? resolve(b) : reject(new Error("encode_failed"))), "image/jpeg", 0.82);
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadShot(file) {
    const blob = await compressImage(file);
    if (blob.size > 5 * 1024 * 1024) throw new Error("too_large");
    const path = `${uid()}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const res = await fetch(`${CLOUD.url}/storage/v1/object/${CLOUD.bucket}/${encodeURI(path)}`, {
      method: "POST",
      headers: { apikey: CLOUD.key, Authorization: "Bearer " + token(), "Content-Type": "image/jpeg", "x-upsert": "false" },
      body: blob
    });
    if (!res.ok) throw new Error("upload_" + res.status);
    return path;
  }

  async function signedShotUrl(path) {
    const res = await fetch(`${CLOUD.url}/storage/v1/object/sign/${CLOUD.bucket}/${encodeURI(path)}`, {
      method: "POST",
      headers: { apikey: CLOUD.key, Authorization: "Bearer " + token(), "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 3600 })
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || !j.signedURL) return "";
    return CLOUD.url + "/storage/v1" + j.signedURL;
  }

  /* ---------- شيت التحويل: رقم المحفظة + كود الحساب + صورة التحويل ---------- */
  /* شيت الطلب: بيخدم طلبات اليورو (بالفلوس) وطلبات شحن الكوينز.
     spec = { id, kind:'euro'|'coins', euro, coins, priceLabel, title } */
  function openTransferSheet(spec) {
    ensureStyle();
    document.getElementById("gg-euro-sheet")?.remove();
    const signed = !!token();
    const code = (typeof window.playerId === "function" ? window.playerId() : (() => { try { return localStorage.getItem("gg_player_id") || ""; } catch (_) { return ""; } })()) || "";
    const isCoins = spec.kind === "coins";
    const title = spec.title || (isCoins ? `شحن ${nf(spec.coins)} GG Coins` : `تحويل لـ ${money(spec.euro)}`);
    const overlay = document.createElement("div");
    overlay.id = "gg-euro-sheet";
    overlay.className = "pick-overlay sale-overlay";
    overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true" style="max-width:360px">
      <h2 class="gg-topup-title">${esc(title)}</h2>
      <div class="gg-topup-steps" style="gap:10px">
        <div class="gg-topup-step"><span>1</span><p>حوّل <b>${esc(spec.priceLabel)}</b> على رقم المحفظة<br>
          <b dir="ltr" style="display:inline-block;margin-top:5px;font-size:15px">${esc(EURO_CFG.wallet)}</b>
          <button type="button" class="eu-back" id="eu-copy-wallet" style="margin-inline-start:8px;padding:4px 12px;font-size:11px">نسخ</button></p></div>
      </div>
      <label class="eu-grp" style="margin:10px 0 6px">كود حسابك</label>
      <div class="eu-code-box" id="eu-code-box">
        <button type="button" class="eu-code-copy" id="eu-copy-code" aria-label="نسخ كود حسابك">
          <svg class="ic-copy" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H6.5A2.5 2.5 0 0 0 4 5.5v6A2.5 2.5 0 0 0 6.5 14"/></svg>
          <svg class="ic-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
        </button>
        <b class="eu-code-val" dir="ltr">${esc(code || "—")}</b>
      </div>
      <label class="eu-grp" style="margin:12px 0 6px">صورة التحويل</label>
      <label class="eu-file" id="eu-file-box">
        <input id="eu-shot" type="file" accept="image/jpeg,image/png,image/webp" hidden>
        <span class="eu-file-btn">اختار صورة التحويل</span>
        <span class="eu-file-name" id="eu-file-name">مفيش صورة مختارة</span>
      </label>
      <div id="eu-shot-note" class="eu-note" style="margin-top:6px">JPG أو PNG · أقصى حجم 6 ميجا</div>
      <div class="pick-actions" style="margin-top:12px">
        <button class="btn w" id="eu-send" type="button">إرسال الطلب</button>
        <button class="btn g w" id="eu-cancel" type="button">إلغاء</button>
      </div>
      ${signed ? "" : `<p class="eu-note" style="color:#ffcf8a">لسه مش مسجّل دخول — اضغط «إرسال الطلب» وهنفتحلك تسجيل الدخول، وبعدها نرجّعك للطلب على طول.</p>`}
    </div>`;
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
    $("eu-shot").addEventListener("change", () => {
      const f = ($("eu-shot").files || [])[0];
      const nameEl = $("eu-file-name");
      if (nameEl) { nameEl.textContent = f ? f.name : "مفيش صورة مختارة"; nameEl.classList.toggle("has", !!f); }
      $("eu-file-box").classList.toggle("picked", !!f);
    });
    const copyBtn = $("eu-copy-code");
    if (copyBtn) copyBtn.onclick = (e) => {
      e.stopPropagation();
      if (typeof copyText === "function") copyText(code, "كود حسابك اتنسخ ✓");
      else { try { navigator.clipboard.writeText(code); } catch (_) { } toastSafe("كود حسابك اتنسخ ✓"); }
      copyBtn.classList.add("done");
      setTimeout(() => copyBtn.classList.remove("done"), 1400);
    };
    $("eu-cancel").onclick = () => overlay.remove();
    $("eu-copy-wallet").onclick = () => {
      if (typeof copyText === "function") copyText(EURO_CFG.wallet, "رقم المحفظة اتنسخ ✓");
      else { navigator.clipboard?.writeText(EURO_CFG.wallet); toastSafe("رقم المحفظة اتنسخ ✓"); }
    };
    $("eu-send").onclick = async () => {
      const btn = $("eu-send");
      const codeVal = String(code || "").trim();
      const file = ($("eu-shot").files || [])[0];
      /* مش مسجّل دخول؟ الزرار بيفتح بوب تسجيل الدخول على طول، وبعد الدخول الشيت بيرجع زي ما هو */
      if (!token()) { overlay.remove(); loginThenReopenSheet(spec); return; }
      if (!codeVal) { toastSafe("مفيش كود حساب — سجّل دخولك الأول"); return; }
      if (!file) { toastSafe("ارفع صورة التحويل"); return; }
      if (!EURO_CFG.shot.types.includes(file.type)) { toastSafe("الصورة لازم JPG أو PNG"); return; }
      if (file.size > EURO_CFG.shot.maxBytes) { toastSafe("الصورة كبيرة (أقصى 6 ميجا)"); return; }
      btn.disabled = true; btn.textContent = "بنرفع الصورة…";
      try {
        const path = await uploadShot(file);
        btn.textContent = "بنسجّل الطلب…";
        await rpc("gg_euro_request", {
          p_pack: spec.id, p_euro: isCoins ? 0 : spec.euro, p_method: "money",
          p_price: spec.priceLabel, p_code: codeVal, p_shot: path,
          p_kind: isCoins ? "coins" : "euro", p_coins: isCoins ? spec.coins : 0
        });
        overlay.remove();
        toastSafe("تم استلام طلبك ✓ هنراجعه ونضيف الرصيد");
        if (isCoins && typeof screenTopup === "function") screenTopup(); else screenEuroTopup();
      } catch (err) {
        btn.disabled = false; btn.textContent = "إرسال الطلب";
        const msg = String((err && err.message) || "");
        toastSafe(msg.includes("too_many_pending") ? "عندك ٣ طلبات معلقة، استنى لحد ما نراجعهم" : "مش قادر أبعت الطلب، جرب تاني");
      }
    };
  }

  /* شيت الشحن واللاعب مش مسجّل: بوب تسجيل الدخول الأول، وأول ما الجلسة تيجي بنرجّع نفس الشيت.
     لو اللاعب قفل البوب من غير ما يدخل، بنبطّل المراقبة وبنسيبه في حاله. */
  function loginThenReopenSheet(spec) {
    const openLogin = window.ggCloud && typeof window.ggCloud.login === "function" ? window.ggCloud.login : null;
    if (!openLogin) { toastSafe("تسجيل الدخول مش متاح دلوقتي، جرّب تاني"); return; }
    openLogin();
    const t0 = Date.now();
    const timer = setInterval(() => {
      if (token()) {
        clearInterval(timer);
        if (!document.getElementById("gg-euro-sheet")) openTransferSheet(spec);
        return;
      }
      const popupOpen = !!document.querySelector("[data-ggc-login]");
      if (Date.now() - t0 > 180000 || !popupOpen) clearInterval(timer);
    }, 600);
  }

  /* باقات شحن الكوينز (من 05f) بتفتح نفس الشيت بنوع coins */
  window.openCoinRequest = function (pack) {
    if (!pack || !pack.coins) return;
    openTransferSheet({ id: pack.id, kind: "coins", coins: pack.coins, priceLabel: pack.price || "", title: `شحن ${nf(pack.coins)} GG Coins` });
  };

  const statusLabel = (st) => (st === "approved" ? "تمت" : st === "rejected" ? "مرفوض" : "مستني");

  /* ---------- شاشة المالك: طلبات شحن اليورو ---------- */
  async function screenEuroRequests(status) {
    if (typeof _origPush === "function") _origPush(screenEuroRequests);
    ensureStyle();
    const st = status || "pending";
    let rows = [];
    try { rows = await rpc("gg_euro_owner_list", { p_status: st }); }
    catch (err) { toastSafe("مش قادر أجيب الطلبات"); return; }
    const list = Array.isArray(rows) ? rows : [];
    app.innerHTML = `
  <div class="eu-bg" aria-hidden="true"></div>
  <div class="eu-head"><h1 class="eu-title">طلبات شحن اليورو</h1><button class="eu-back" id="eu-r-back" type="button">رجوع</button></div>
  <div class="eu-grp">${st === "pending" ? "مستنية المراجعة" : st === "approved" ? "تمت الموافقة" : st === "rejected" ? "مرفوضة" : "كل الطلبات"} · ${list.length}</div>
  ${list.length ? list.map((r) => `<div class="eu-row" style="flex-direction:column;align-items:stretch;gap:6px" data-eu-req="${esc(r.id)}">
      <div style="display:flex;align-items:center;gap:8px">
        <span class="eu-row-amt"><b>${r.kind === "coins" ? nf(r.coins) + " GG Coins" : money(r.euro)}</b><small><b style="color:#eafff3">${esc(r.username || "لاعب")}</b> · ${esc(r.player_id || "")}</small><small>${r.kind === "coins" ? "شحن كوينز" : "تحويل يورو"} · ${esc(r.price_label || "")}</small></span>
        <span class="eu-row-go" style="min-width:auto">${esc(statusLabel(r.status))}</span>
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${r.note ? `<span class="eu-badge" style="position:static">${esc(r.note)}</span>` : ""}
      </div>
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
        <button type="button" class="eu-back" data-eu-shot="${esc(r.shot_path || "")}" style="padding:6px 10px;font-size:11px">صورة التحويل</button>
        ${r.status === "pending" ? `<button type="button" class="eu-row-go" data-eu-ok="${esc(r.id)}">موافقة</button>
        <button type="button" class="eu-row-go low" data-eu-no="${esc(r.id)}">رفض</button>` : ""}
      </div>
    </div>`).join("") : `<p class="eu-note">مفيش طلبات هنا.</p>`}`;
    $("eu-r-back").onclick = () => screenEuroTopup();
    app.querySelectorAll("[data-eu-shot]").forEach((b) => {
      b.onclick = async () => {
        const p = b.dataset.euShot;
        if (!p) { toastSafe("مفيش صورة"); return; }
        const url = await signedShotUrl(p);
        if (url) window.open(url, "_blank"); else toastSafe("مش قادر أفتح الصورة");
      };
    });
    const decide = async (id, next) => {
      try {
        await rpc("gg_euro_owner_decide", { p_id: id, p_status: next, p_note: "" });
        /* الرصيد اللي اتزوّد لازم يبان على طول من غير reload: بنسحب المحفظتين
           (اليورو والكوينز) بعد أي موافقة. */
        try { if (typeof window.ggWalletOwnerGrant === "function") window.ggWalletOwnerGrant(0); } catch (_) { }
        try { if (window.ggPointsWallet && typeof window.ggPointsWallet.pull === "function") window.ggPointsWallet.pull(); } catch (_) { }
        toastSafe(next === "approved" ? "اتضاف الرصيد ✓" : "اترفض");
        screenEuroRequests(st);
      } catch (_) { toastSafe("مش قادر أنفّذ القرار"); }
    };
    app.querySelectorAll("[data-eu-ok]").forEach((b) => { b.onclick = () => decide(b.dataset.euOk, "approved"); });
    app.querySelectorAll("[data-eu-no]").forEach((b) => { b.onclick = () => decide(b.dataset.euNo, "rejected"); });
  }
  window.screenEuroRequests = screenEuroRequests;

  /* ---------- مدخل شحن الكوينز: الرصة الجديدة هي الصفحة الرسمية ---------- */
  /* الصفحة القديمة (screenTopup في 05f) اتشالت خلاص — كل الأزرار بتنده window.screenTopup */
  function screenTopup() { return screenCoinTopup(); }
  window.screenTopup = screenTopup;
})();
