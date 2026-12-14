/* ================= GG POINTS · js/05k-points.js ================= */
/* عملة النقاط: الحاجة الوحيدة اللي بتتشرى بفلوس.
   الشاشة محفظة وشحن بس: شحن (تحويل محفظة + تأكيد واتساب)، محفظة (الرصيد والحركة)،
   ومكان محجوز للتاب التالت لسه بيتحدد.
   الباكات اللي بتتشرى بالنقاط مكانها تاب الباكات في السوق (js/05c-market-gifts.js).
   الرصيد هنا محلي على الجهاز زي باقي الحاجات؛ لازم يتحول لجدول على السيرفر قبل أي فلوس حقيقية. */
(function () {
  /* ===== اسم العملة في مكان واحد بس =====
     طارق رفض "GG Points". المرشحين: جواهر GG / نجوم GG / كوينز GG.
     التغيير هنا في سطر واحد، وكل الشاشات بتقرأ منه: name = الاسم،
     unit = بعد الرقم الواحد (1 ...)، plural = بعد الأرقام (300 ...). */
  const CURRENCY = { name: "GG Points", unit: "GG Points", plural: "GG Points" };
  window.GG_CURRENCY = CURRENCY;
  const cur = () => window.GG_CURRENCY || CURRENCY;
  const curName = () => cur().name;
  const curUnit = () => cur().unit;
  const curPlural = () => cur().plural;

  const POINTS_KEY = "gg_points_v1";
  const REQUESTS_KEY = "gg_points_requests_v1";
  const PENDING_LIMIT = 3;                 /* أقصى عدد طلبات شحن معلقة (مفيش سقف شراء) */

  /* باقات شحن النقاط بالجنيه. الأرقام (100 · 300 · 500 · 1,200) مثبتة من طارق؛
     الأسعار لسه مقترحة ومحتاجة تأكيده. الباقة الكبيرة = 1,200 نقطة = تمن الباس
     بالظبط (75 ج.م، نفس SEASON_PRO_PRICE)، فالبلص بياخده بنفس السعر من الطريقين. */
  const TOPUP_PACKS = [
    { id: "p100", points: 100, price: "15 ج.م" },
    { id: "p300", points: 300, price: "40 ج.م", badge: "الأكثر طلبًا" },
    { id: "p500", points: 500, price: "60 ج.م" },
    { id: "p1200", points: 1200, price: "75 ج.م", badge: "أفضل قيمة" }
  ];

  /* الباكات اللي بتتشرى بالنقاط. أقل من 90 بيفضل باليورو في السوق.
     desc = وصف اختياري لباك معيّن. وهو فاضي، الباك بياخد الوصف المشترك
     PACK_DESC اللي في js/05c-market-gifts.js («كارت واحد من أي مركز… جرب حظك»). */
  const POINTS_PACKS = [
    { id: "g90", label: "90", min: 90, max: 92, cost: 100, desc: "" },
    { id: "g91", label: "91+", min: 91, max: 92, cost: 300, desc: "" },
    { id: "g93", label: "93+", min: 93, max: 99, cost: 400, desc: "" }
  ];
  /* نسبة باك 93+: 50% لاعب تحت 93 و50% فوق 93 (قرار طارق، 14 ديسمبر 2026). */
  const PACK93_SPLIT = { above: 50, below: 50, confirmed: true };

  const readJSON = (key, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v == null ? fallback : v; } catch (_) { return fallback; }
  };
  const writeJSON = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; }
  };

  const store = {
    state() {
      const s = readJSON(POINTS_KEY, null);
      if (!s || !Number.isSafeInteger(s.balance)) return { balance: 0, log: [] };
      return { balance: s.balance, log: Array.isArray(s.log) ? s.log : [] };
    },
    balance() { return this.state().balance; },
    log() { return this.state().log; },
    add(points, reason) {
      const s = this.state();
      const next = { balance: s.balance + points, log: [...s.log, { ts: Date.now(), delta: points, reason }].slice(-60) };
      writeJSON(POINTS_KEY, next);
      return next.balance;
    },
    spend(points, reason) {
      const s = this.state();
      if (s.balance < points) return false;
      const next = { balance: s.balance - points, log: [...s.log, { ts: Date.now(), delta: -points, reason }].slice(-60) };
      writeJSON(POINTS_KEY, next);
      return true;
    },
    pending() {
      const list = readJSON(REQUESTS_KEY, []);
      return Array.isArray(list) ? list : [];
    },
    addRequest(pack) {
      const list = this.pending();
      if (list.length >= PENDING_LIMIT) return false;
      list.push({ id: "req-" + Date.now(), pack: pack.id, points: pack.points, price: pack.price, ts: Date.now(), status: "pending" });
      writeJSON(REQUESTS_KEY, list);
      return true;
    }
  };
  window.GGPoints = store;
  /* الرئيسية بتقرا الرصيد من هنا (شريط العملة جنب اليورو) */
  window.GGGems = { balance: () => store.balance() };

  const fmt = n => Number(n || 0).toLocaleString("en-US");

  function ensureStyle() {
    if (document.getElementById("gg-points-style")) return;
    const style = document.createElement("style");
    style.id = "gg-points-style";
    style.textContent = `
.gp-hero{position:relative;display:flex;align-items:center;gap:12px;margin:6px 0 12px;padding:14px 16px;border-radius:20px;border:1px solid rgba(245,197,66,.45);background:linear-gradient(135deg,rgba(90,66,10,.85),rgba(40,30,8,.92));box-shadow:0 8px 22px rgba(245,197,66,.12);overflow:hidden}
.gp-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,rgba(255,235,170,.14) 45%,transparent 60%);animation:gg-shine 3.2s ease-in-out infinite;pointer-events:none}
.gp-hero-ic{width:44px;height:44px;flex:none;border-radius:50%;filter:drop-shadow(0 3px 8px rgba(0,0,0,.5))}
.gp-hero-tx{display:flex;flex-direction:column;gap:1px;min-width:0}
.gp-hero-tx small{font-size:11px;color:rgba(255,244,214,.75)}
.gp-hero-tx b{font-size:26px;font-weight:900;line-height:1.1;color:#ffe9a8;font-variant-numeric:tabular-nums}
.gp-hero-tx span{font-size:11px;color:rgba(255,244,214,.8)}
.gp-hero-rate{margin-inline-start:auto;flex:none;text-align:center;padding:7px 11px;border-radius:14px;background:rgba(0,0,0,.28);border:1px solid rgba(245,197,66,.28);font-size:11px;font-weight:800;color:#ffe9a8;line-height:1.5}
/* التابين بياخدوا عرض الشاشة كله: كل زرار نص العرض */
.gp-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:10px 0 6px}
.gp-tab{appearance:none;display:flex;align-items:center;justify-content:center;min-height:48px;padding:10px 8px;border-radius:14px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:inherit;font-size:14px;font-weight:900;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .12s ease}
.gp-tab:active{transform:scale(.98)}
.gp-tab.active{background:var(--ac);color:#04150d;border-color:transparent;box-shadow:0 6px 16px rgba(46,224,138,.2)}
.gp-tab.is-placeholder{border-style:dashed;color:var(--mu)}
.gp-tab.is-placeholder.active{background:var(--card2);color:var(--tx);border-color:rgba(245,197,66,.45);box-shadow:none}
.gp-note{display:flex;align-items:center;gap:7px;margin:4px 0 10px;padding:9px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid var(--line);font-size:11.5px;line-height:1.6;color:var(--mu)}
.gp-note b{color:var(--tx)}
.gp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:6px 0 12px}
.gp-pack{position:relative;display:flex;flex-direction:column;align-items:center;gap:5px;padding:16px 10px 12px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(160deg,var(--card2),var(--card));color:var(--tx);font:inherit;cursor:pointer;transition:transform .15s ease,border-color .2s ease,box-shadow .2s ease}
.gp-pack:active{transform:scale(.97)}
.gp-pack:hover{border-color:rgba(46,224,138,.45);box-shadow:0 8px 20px rgba(46,224,138,.12)}
.gp-pack-ic{width:26px;height:26px;border-radius:50%;filter:drop-shadow(0 2px 5px rgba(0,0,0,.45))}
.gp-pack b{font-size:20px;font-weight:900;font-variant-numeric:tabular-nums}
.gp-pack small{font-size:10.5px;color:var(--mu)}
.gp-pack-price{margin-top:2px;padding:3px 12px;border-radius:999px;background:rgba(46,224,138,.1);color:var(--ac);font-size:12px;font-weight:900}
.gp-badge{position:absolute;top:-8px;inset-inline-start:8px;padding:2px 8px;border-radius:999px;background:linear-gradient(135deg,#ffe08a,#f0b72e);color:#3a2a00;font-size:9.5px;font-weight:900}
.gp-spend{display:flex;flex-direction:column;gap:10px;margin:6px 0 12px}
.gp-card{position:relative;display:flex;align-items:center;gap:12px;padding:13px 14px;border-radius:18px;border:1px solid var(--line);background:linear-gradient(160deg,var(--card2),var(--card))}
.gp-card.hot{border-color:rgba(245,197,66,.42);box-shadow:0 8px 20px rgba(245,197,66,.1)}
.gp-card-art{flex:none;width:52px;height:70px;border-radius:10px;display:grid;place-items:center;border:2px solid #f5c542;background:linear-gradient(160deg,#2a3a54,#0d1522);font-size:16px;font-weight:900;color:#fff;text-shadow:0 0 10px rgba(245,197,66,.6)}
.gp-card-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.gp-card-tx b{font-size:14.5px;font-weight:900}
.gp-card-tx small{font-size:11px;line-height:1.6;color:var(--mu)}
.gp-split{display:flex;align-items:center;gap:6px;margin-top:2px;font-size:10.5px;color:#f0d48a}
.gp-split{flex-wrap:wrap}
.gp-split i{font-style:normal;padding:1px 7px;border-radius:999px;border:1px dashed rgba(245,197,66,.5);background:rgba(245,197,66,.08)}
.gp-split em{font-style:normal;font-size:10px;color:var(--mu)}
.gp-buy{flex:none;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:82px;padding:9px 10px;border:none;border-radius:14px;background:linear-gradient(135deg,#ffe08a,#f0b72e);color:#3a2a00;font:inherit;font-weight:900;cursor:pointer}
.gp-buy small{font-size:9.5px;font-weight:800;opacity:.75}
.gp-buy:disabled{background:var(--card2);color:var(--mu);cursor:default}
.gp-buy:not(:disabled):active{transform:scale(.96)}
.gp-empty{margin:10px 0;padding:16px 14px;border-radius:18px;border:1px dashed rgba(245,197,66,.45);background:rgba(245,197,66,.05)}
.gp-empty b{display:block;font-size:13.5px;margin-bottom:6px;color:#ffe9a8}
.gp-empty ul{margin:0;padding-inline-start:18px;font-size:11.5px;line-height:1.9;color:var(--mu)}
.gp-log-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 0;border-bottom:1px solid var(--line);font-size:12px}
.gp-log-row span{color:var(--mu)}
.gp-log-row b{font-variant-numeric:tabular-nums}
.gp-log-row b.plus{color:var(--ac)}
.gp-log-row b.minus{color:#ffb27a}
.gp-market-entry{display:flex;align-items:center;gap:10px;width:100%;margin:8px 0 2px;padding:11px 13px;border-radius:16px;border:1px solid rgba(245,197,66,.4);background:linear-gradient(135deg,rgba(90,66,10,.6),rgba(20,51,34,.85));color:var(--tx);font:inherit;text-align:start;cursor:pointer}
.gp-market-entry:active{transform:scale(.99)}
.gp-market-entry img{width:30px;height:30px;flex:none;border-radius:50%;filter:drop-shadow(0 2px 6px rgba(0,0,0,.45))}
.gp-market-entry div{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.gp-market-entry b{font-size:13.5px;font-weight:900;color:#ffe9a8}
.gp-market-entry small{font-size:10.5px;color:rgba(255,244,214,.75)}
.gp-market-entry i{flex:none;font-style:normal;font-size:16px;color:#ffe9a8}
.gp-pass-chip{display:flex;align-items:center;gap:8px;width:100%;margin:2px 0 10px;padding:9px 12px;border-radius:14px;border:1px solid rgba(245,197,66,.38);background:rgba(245,197,66,.08);color:var(--tx);font:inherit;cursor:pointer;text-align:start}
.gp-pass-chip img{width:22px;height:22px;border-radius:50%}
.gp-pass-chip b{font-size:13px;font-weight:900;font-variant-numeric:tabular-nums}
.gp-pass-chip bdi{display:flex;align-items:center;gap:6px}
.gp-pass-chip small{font-size:10.5px;color:var(--mu)}
.gp-pass-chip span{margin-inline-start:auto;padding:3px 10px;border-radius:999px;background:var(--ac);color:#04150d;font-size:11px;font-weight:900}
.gp-plus-note{margin:8px 0 2px;font-size:11px;line-height:1.7;color:var(--mu)}
.gp-tier-points{display:inline-flex;align-items:center;justify-content:center;margin-top:3px;padding:2px 9px;border-radius:999px;background:rgba(245,197,66,.14);border:1px solid rgba(245,197,66,.38);color:#ffe9a8;font-size:10.5px;font-weight:900}
.gp-offers{display:flex;flex-direction:column;gap:10px;margin:6px 0 12px}
.gp-offer{display:flex;align-items:center;gap:12px;padding:12px 13px;border-radius:18px;border:1px solid var(--line);background:linear-gradient(160deg,var(--card2),var(--card));position:relative;overflow:hidden}
.gp-offer-art{flex:none;width:46px;height:62px;border-radius:9px;object-fit:cover;border:1.5px solid rgba(245,197,66,.6);background:#0d1522}
.gp-offer-arts{flex:none;display:flex;gap:2px}
.gp-offer-arts .gp-offer-art{width:26px;height:36px;border-radius:6px;margin-inline-start:-8px;box-shadow:-2px 0 6px rgba(0,0,0,.5)}
.gp-offer-arts .gp-offer-art:first-child{margin-inline-start:0}
.gp-offer-ic{flex:none;width:46px;height:62px;border-radius:9px;display:grid;place-items:center;font-size:22px;border:1.5px dashed rgba(245,197,66,.5);background:rgba(245,197,66,.08)}
.gp-offer-bagart{flex:0 0 46px;width:46px;height:auto;border-radius:9px;border:1.5px solid rgba(245,197,66,.55)}
.gp-offer-bagart span{font-size:13.5px!important;line-height:1;letter-spacing:0!important}
.gp-offer-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.gp-offer-tx b{font-size:13.5px;font-weight:900}
.gp-offer-tx small{font-size:10.5px;line-height:1.5;color:var(--mu)}
.gp-offer-tx em{font-style:normal;font-size:10.5px;font-weight:900;color:#ffd479}
.gp-offer.bought,.gp-offer.used{opacity:.55}
.gp-offer.bought .gp-buy,.gp-offer.used .gp-buy{background:rgba(255,255,255,.12);color:var(--mu)}
.gp-offer.used .gp-offer-tx em{color:#9fb4a8}
`;
    document.head.appendChild(style);
  }

  const coinIcon = (size) => `<img class="gp-hero-ic" src="assets/home/gg-coin-96.png" alt="" aria-hidden="true" width="${size}" height="${size}">`;

  /* ---------- عروض الشراء مرة واحدة ---------- */
  /* أسعار العروض بالجواهر (قرار طارق، 14 ديسمبر 2026).
     العروض على باكات الجواهر بس — باكات اليورو (90+ / 92+ / 85+) مالهاش دعوة وبتفضل يورو زي ما هي.
     باك 91–92: الفتحة 300 جوهري · عرض الـ3 فتحات = 800 (خصم 11%).
     باك 90: الفتحة 100 جوهري · العرض اليومي = 50 (خصم 50%).
     الأرقام كلها كونستانتس هنا عشان تتغيّر من سطر واحد. */
  const PACK91_OPENING_POINTS = 300;
  const PACK90_OPENING_POINTS = 100;
  const OFFER_91X3_PRICE = 800;
  const OFFER_DAILY_PRICE = 50;
  const OFFER_CARD_PRICE = 800;
  const OFFERS = [
    { id: "cards_three", kind: "cards", players: ["Iniesta", "Xavi Hernández", "Sergio Busquets"], label: "مثلث برمودا", sub: "3 كروت مع بعض · شرا مرة واحدة", cost: OFFER_CARD_PRICE, once: true },
    { id: "pack_91x3", kind: "pack", packId: "g91", openings: 3, label: "3 باك 91+", sub: "3 فتحات · شرا مرة واحدة", cost: OFFER_91X3_PRICE, once: true },
    { id: "pack_90x1", kind: "pack", packId: "g90", openings: 1, label: "باك 90+", sub: "فتحة واحدة كل يوم · بتتجدد 12 بالليل", cost: OFFER_DAILY_PRICE, daily: true }
  ];

  const OFFERS_KEY = "gg_points_offers_v1";
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const offersState = () => {
    const raw = readJSON(OFFERS_KEY, null);
    return { bought: (raw && raw.bought) || {}, daily: (raw && raw.daily) || {} };
  };
  const saveOffers = state => writeJSON(OFFERS_KEY, state);
  /* متاح / اتشترى خلاص / لسه مش جاهز (اليومي بعد ما يستخدمه لحد 12 بالليل) */
  function offerState(offer) {
    const state = offersState();
    if (offer.once && state.bought[offer.id]) return "bought";
    if (offer.daily && state.daily[offer.id] === todayKey()) return "used";
    return "available";
  }
  function timeToMidnight() {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    const ms = Math.max(0, midnight - now);
    return `${Math.floor(ms / 3600000)} س ${Math.floor((ms % 3600000) / 60000)} د`;
  }
  /* نفس فيجوال الباك اللي في تاب الباقات: بنجيب اللابل من ليستة الباكات نفسها. */
  const packArtLabel = (id, override) => {
    if (override) return override;
    const src = window.GGPointsPacks;
    const pack = src && Array.isArray(src.list) ? src.list.find(p => p.id === id) : null;
    return pack ? pack.label : "";
  };
  const offerPlayer = name => (typeof P !== "undefined" && Array.isArray(P) ? P.find(p => p.n === name) : null);

  /* ---------- شاشة العملة: تابين، الشحن والعروض ---------- */
  function screenGGPoints(tab) {
    if (typeof _origPush === "function") _origPush(screenGGPoints, "points:" + (tab || "topup"));
    ensureStyle();
    const active = tab === "offers" ? "offers" : "topup";
    const balance = store.balance();
    const app = document.getElementById("app");

    const topupTab = `
      <div class="sec-title">باقات ${curName()}</div>
      <div class="gp-grid">${TOPUP_PACKS.map(p => `<button type="button" class="gp-pack" data-gp-topup="${p.id}">
        ${p.badge ? `<span class="gp-badge">${p.badge}</span>` : ""}
        <img class="gp-pack-ic" src="assets/home/gg-coin-96.png" alt="" aria-hidden="true">
        <b>${fmt(p.points)}</b><small>${curUnit()}</small>
        <span class="gp-pack-price">${p.price}</span>
      </button>`).join("")}</div>
      <div class="gp-note"><span>💬</span><div>الدفع بتحويل على المحفظة وتأكيد على واتساب، وبعدها ${curPlural()} بتتضاف بكود العملية.</div></div>
      <div class="gp-note"><span>🃏</span><div>باكات ${curName()} نفسها (90 · 91–92 · 93+) موجودة في تاب الباكات في السوق.</div></div>`;

    const offersTab = `<div class="gp-offers">${OFFERS.map(offer => {
      const state = offerState(offer);
      const players = offer.kind === "cards" ? offer.players.map(offerPlayer).filter(Boolean) : [];
      const art = players.length
        ? `<span class="gp-offer-arts">${players.map(pl => `<img class="gp-offer-art" src="${pl.art}" alt="" aria-hidden="true">`).join("")}</span>`
        : offer.kind === "pack"
          ? `<span class="fc back bag-art gp-offer-bagart" aria-hidden="true"><span dir="ltr">${packArtLabel(offer.packId, offer.art)}</span></span>`
          : `<span class="gp-offer-ic" aria-hidden="true">🎁</span>`;
      const can = state === "available" && balance >= offer.cost;
      const note = state === "bought" ? "شراء مرة واحدة"
        : state === "used" ? `بيتجدد بعد ${timeToMidnight()}`
          : balance < offer.cost ? "الرصيد مش كافي" : "";
      return `<div class="gp-offer ${state}">
        ${art}
        <div class="gp-offer-tx"><b>${offer.label}</b><small>${offer.sub}</small>${note ? `<em>${note}</em>` : ""}</div>
        <button type="button" class="gp-buy" data-gp-offer="${offer.id}" ${can ? "" : "disabled"}>${fmt(offer.cost)}<small>${curUnit()}</small></button>
      </div>`;
    }).join("")}</div>`;

    app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">${curName()}</span><span class="cnt">رصيدك <bdi dir="ltr">${fmt(balance)} ${curUnit()}</bdi></span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="gp-hero">
    ${coinIcon(44)}
    <div class="gp-hero-tx"><small>رصيدك</small><b>${fmt(balance)}</b><span>${curUnit()}</span></div>
  </div>
  <div class="gp-tabs" role="tablist">
    <button type="button" role="tab" aria-selected="${active === "topup"}" class="gp-tab ${active === "topup" ? "active" : ""}" data-gp-tab="topup">الشحن</button>
    <button type="button" role="tab" aria-selected="${active === "offers"}" class="gp-tab ${active === "offers" ? "active" : ""}" data-gp-tab="offers">العروض</button>
  </div>
  ${active === "topup" ? topupTab : offersTab}`;

    document.getElementById("bk").onclick = screenMarket;
    app.querySelectorAll("[data-gp-tab]").forEach(btn => btn.onclick = () => screenGGPoints(btn.dataset.gpTab));
    app.querySelectorAll("[data-gp-topup]").forEach(btn => btn.onclick = () => {
      const pack = TOPUP_PACKS.find(p => p.id === btn.dataset.gpTopup);
      if (pack) topupDialog(pack);
    });
    app.querySelectorAll("[data-gp-buy]").forEach(btn => btn.onclick = () => {
      const pack = POINTS_PACKS.find(p => p.id === btn.dataset.gpBuy);
      if (!pack) return;
      if (store.balance() < pack.cost) return toast("الرصيد مش كافي");
      if (typeof window.SlotPacks !== "object" || typeof window.SlotPacks.buyPointsPack !== "function") return toast("الباكات مش متاحة دلوقتي");
      window.SlotPacks.buyPointsPack(pack);
      screenGGPoints("topup");
    });
    app.querySelectorAll("[data-gp-offer]").forEach(btn => btn.onclick = () => {
      const offer = OFFERS.find(o => o.id === btn.dataset.gpOffer);
      if (!offer) return;
      if (offerState(offer) !== "available") return toast("العرض مش متاح دلوقتي");
      if (store.balance() < offer.cost) return toast("الرصيد مش كافي");
      const packs = window.SlotPacks;
      if (!packs || typeof packs.offerPlayerCards !== "function") return toast("العروض مش متاحة دلوقتي");
      if (!store.spend(offer.cost, "offer_" + offer.id)) return toast("الرصيد مش كافي");
      const gemPack = offer.kind === "pack" ? POINTS_PACKS.find(p => p.id === offer.packId) : null;
      const result = offer.kind === "cards"
        ? packs.offerPlayerCards(offer.players)
        : packs.offerPackOpenings(gemPack, offer.openings);
      if (!result || !result.ok) {
        store.add(offer.cost, "refund_" + offer.id);
        return toast((result && result.why) || "العرض متمّش");
      }
      const state = offersState();
      if (offer.once) state.bought[offer.id] = Date.now();
      else state.daily[offer.id] = todayKey();
      saveOffers(state);
      screenGGPoints("offers");
    });
  }
  window.screenGGPoints = screenGGPoints;

  /* ---------- نافذة الشحن: تحويل محفظة + طلب واتساب + كود ---------- */
  function topupDialog(pack) {
    ensureStyle();
    const overlay = document.createElement("div");
    overlay.id = "gp-topup-overlay";
    overlay.className = "pick-overlay sale-overlay";
    const code = typeof window.ggPlayerId === "function" ? window.ggPlayerId() : "";
    overlay.innerHTML = `<div class="pick-dialog gg-topup-dialog" role="dialog" aria-modal="true">
      <h2 class="gg-topup-title">شحن <bdi dir="ltr">${fmt(pack.points)} ${curUnit()}</bdi></h2>
      <div class="gg-topup-steps">
        <div class="gg-topup-step"><span>1</span><p>حوّل <b>${pack.price}</b> على رقم المحفظة اللي في شاشة الشحن.</p></div>
        <div class="gg-topup-step"><span>2</span><p>ابعت طلبك على واتساب مع صورة التحويل${code ? ` · كود حسابك <b dir="ltr">${code}</b>` : ""}.</p></div>
        <div class="gg-topup-step"><span>3</span><p>بعد تأكيد التحويل ${curPlural()} بتتضاف لحسابك بكود العملية.</p></div>
      </div>
      <div class="pick-actions">
        <button class="btn w" id="gp-topup-ok" type="button">بعتها، سجّل الطلب</button>
        <button class="btn g w" id="gp-topup-close" type="button">إغلاق</button>
      </div>
    </div>`;
    overlay.addEventListener("click", e => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
    overlay.querySelector("#gp-topup-close").onclick = () => overlay.remove();
    overlay.querySelector("#gp-topup-ok").onclick = () => {
      if (!store.addRequest(pack)) { toast("وصلت للحد الأقصى للطلبات المعلقة"); return; }
      overlay.remove();
      toast("الطلب اتسجل · هيتراجع ويتفعّل بكود");
      screenGGPoints("topup");
    };
  }

  /* الستايل بيتحقن مع تحميل الملف، مش أول ما الشاشة تفتح:
     زرار الدخول من السوق بيستخدم نفس الكلاسات. */
  ensureStyle();
  window.ggPointsEnsureStyle = ensureStyle;

  /* الرئيسية: شريط النقاط بيفتح الشاشة */
  /* الباكات اللي بتتشرى بالنقاط — بتتعرض في تاب الباكات في السوق، والشاشة دي محفظة وشحن بس. */
  window.GGPointsPacks = { list: POINTS_PACKS, split: PACK93_SPLIT };
  window.ggOpenPoints = tab => screenGGPoints(tab);
})();
