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
  const EURO_CFG = {
    /* رقم المحفظة اللي اللاعب بيحوّل عليه */
    wallet: "01122841726",
    walletNote: "فودافون كاش · إنستاباي",
    /* ⚠️ الأسعار دي مؤقتة (placeholders) لحد ما طارق يبعت أرقام المعادلة.
       coins = السعر بكوينز GG · price = السعر بالجنيه المصري */
    pricePending: true,
    packs: [
      { id: "eu_100k", euro: 100000, pay: "coins", coins: 12000 },
      { id: "eu_250k", euro: 250000, pay: "coins", coins: 28000 },
      { id: "eu_500k", euro: 500000, pay: "coins", coins: 52000, badge: "أفضل قيمة" },
      { id: "eu_1m", euro: 1000000, pay: "money", price: 150 },
      { id: "eu_2m", euro: 2000000, pay: "money", price: 280, badge: "أفضل قيمة" }
    ],
    maxPending: 3,
    shot: { maxBytes: 6 * 1024 * 1024, maxSide: 1400, types: ["image/jpeg", "image/png", "image/webp"] }
  };
  window.EURO_CFG = EURO_CFG;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (n) => Number(n || 0).toLocaleString("en-US");
  const money = (n) => nf(n) + " €";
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
.eu-bal{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border-radius:18px;margin:0 0 10px;border:1px solid rgba(214,196,128,.34);background:linear-gradient(180deg,rgba(20,58,42,.9),rgba(6,28,20,.92))}
.eu-bal b{font-size:26px;font-weight:900;color:#fff3c9;font-variant-numeric:tabular-nums;direction:ltr}
.eu-bal span{font-size:11px;color:#9fc7b4}
.eu-grp{display:flex;align-items:center;gap:8px;margin:10px 0 7px;font-size:12.5px;font-weight:900;color:#cfe9db}
.eu-grp::before{content:"";width:3px;height:14px;border-radius:2px;background:linear-gradient(180deg,#ffe9a8,#d99a12)}
.eu-row{display:flex;align-items:center;gap:9px;width:100%;padding:11px 12px;margin:0 0 8px;border-radius:16px;border:1px solid rgba(214,196,128,.4);background:linear-gradient(160deg,rgba(24,66,48,.94),rgba(7,30,22,.96));color:var(--tx);font:inherit;text-align:right;position:relative}
.eu-row-amt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.eu-row-amt b{font-size:17px;font-weight:900;color:#fff3c9;direction:ltr;text-align:right;font-variant-numeric:tabular-nums}
.eu-row-amt small{font-size:10.5px;color:#9fc7b4}
.eu-row-go{flex:none;min-width:74px;padding:8px 12px;border-radius:999px;font-size:12px;font-weight:900;color:#04281a;background:linear-gradient(180deg,#8ef0b6,#2fa96c 60%,#127a4a);border:1px solid rgba(214,196,128,.6);box-shadow:0 2px 7px rgba(0,0,0,.4)}
.eu-row-go.low{color:#3a1f00;background:linear-gradient(180deg,#ffe08a,#e8a92a 60%,#c07d10)}
.eu-badge{position:absolute;top:-11px;left:50%;transform:translateX(-50%);padding:2px 9px;border-radius:999px;font-size:9.5px;font-weight:900;color:#3a2a00;background:linear-gradient(180deg,#fff2c6,#f0c14a 55%,#d89b00)}
.eu-note{margin:8px 0 0;font-size:10.5px;line-height:1.6;color:#8fb7a4;text-align:center}
.eu-grp em{font-style:normal;font-size:11px;color:#9fc7b4;font-weight:700;margin-inline-start:auto}
.eu-deck{position:relative;height:330px;margin:2px 0 0;touch-action:pan-y}
.eu-card{position:absolute;left:0;right:0;top:62px;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;border-radius:24px;border:1px solid rgba(214,196,128,.45);background:linear-gradient(165deg,rgba(26,74,54,.98),rgba(7,32,23,.99));box-shadow:0 18px 40px -18px rgba(0,0,0,.95),inset 0 1px 0 rgba(255,255,255,.08);transition:transform .28s cubic-bezier(.22,.9,.3,1),opacity .28s ease;will-change:transform;opacity:0;pointer-events:none}
.eu-card[data-off="0"]{opacity:1;pointer-events:auto;z-index:3;transform:none}
.eu-card:not([data-off="0"]) > *{opacity:0;pointer-events:none}
.eu-card:not([data-off="0"]){background:linear-gradient(165deg,rgba(22,64,46,.98),rgba(6,28,20,.99))}
.eu-card[data-off="-1"]{z-index:2;opacity:.92;transform:translateY(-20px) scale(.945)}
.eu-card[data-off="1"]{z-index:2;opacity:.88;transform:translateY(-40px) scale(.89)}
.eu-card[data-off="2"]{z-index:1;opacity:.75;transform:translateY(-58px) scale(.835)}
.eu-card-back{position:absolute;top:12px;inset-inline-start:12px;padding:6px 14px;border-radius:12px;border:1px solid rgba(214,196,128,.6);background:linear-gradient(180deg,rgba(28,60,44,.95),rgba(10,34,24,.95));color:#eafff3;font:inherit;font-size:12px;font-weight:800}
.eu-card-grp{position:absolute;top:14px;inset-inline-end:16px;font-size:11px;font-weight:800;color:#9fc7b4}
.eu-card-amt{font-size:31px;font-weight:900;color:#fff3c9;font-variant-numeric:tabular-nums;line-height:1.1;filter:drop-shadow(0 3px 8px rgba(0,0,0,.6))}
.eu-card-sub{font-size:13px;color:#bfe3d0;font-weight:800}
.eu-card-go{margin-top:8px;padding:11px 30px;border-radius:999px;font-size:15px;font-weight:900;color:#04281a;background:linear-gradient(180deg,#8ef0b6,#2fa96c 60%,#127a4a);border:1px solid rgba(214,196,128,.65);box-shadow:0 4px 14px rgba(0,0,0,.45)}
.eu-card-go.low{color:#3a1f00;background:linear-gradient(180deg,#ffe08a,#e8a92a 60%,#c07d10)}
.eu-art{position:relative;display:flex;align-items:center;justify-content:center;height:74px;width:100%;margin:2px 0 2px}
.eu-art.coins img{position:absolute;width:46px;height:46px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.6))}
.eu-art.coins img:nth-child(1){transform:translate(-22px,6px) scale(.86);opacity:.9}
.eu-art.coins img:nth-child(2){transform:translate(22px,6px) scale(.86);opacity:.9}
.eu-art.coins img:nth-child(3){transform:translate(0,-6px);z-index:2}
.eu-art.money{color:#ffe09a}
.eu-art.money svg{width:62px;height:62px;filter:drop-shadow(0 4px 10px rgba(0,0,0,.55))}
.eu-arrow{position:absolute;top:50%;transform:translateY(-50%);width:38px;height:38px;border-radius:50%;border:1px solid rgba(214,196,128,.55);background:rgba(6,28,20,.92);color:#ffe9a8;font-size:22px;font-weight:900;line-height:1;z-index:5;display:flex;align-items:center;justify-content:center;padding-bottom:3px}
.eu-arrow.l{inset-inline-start:-6px}
.eu-arrow.r{inset-inline-end:-6px}
.eu-arrow[disabled]{opacity:.3}
.eu-dots{display:flex;gap:6px;justify-content:center;margin:8px 0 2px}
.eu-dots i{width:7px;height:7px;border-radius:50%;background:rgba(214,196,128,.3)}
.eu-dots i.on{background:#f0c14a;box-shadow:0 0 8px rgba(240,193,74,.8)}
.eu-file{display:flex;align-items:center;gap:10px;width:100%;padding:11px 12px;border-radius:12px;border:1px dashed rgba(214,196,128,.55);background:rgba(4,20,14,.6);cursor:pointer}
.eu-file.picked{border-color:rgba(120,240,180,.7);background:rgba(10,44,30,.75)}
.eu-file-btn{flex:none;padding:7px 13px;border-radius:999px;font-size:12px;font-weight:900;color:#04281a;background:linear-gradient(180deg,#8ef0b6,#2fa96c 60%,#127a4a);border:1px solid rgba(214,196,128,.55)}
.eu-file-name{flex:1;min-width:0;font-size:11.5px;color:#9fc7b4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eu-file-name.has{color:#bff5d6;font-weight:800}
.eu-own[hidden]{display:none!important}
.eu-row.has-badge{margin-top:12px}
.eu-own{display:block;width:100%;margin:10px 0 0;padding:10px;border-radius:14px;border:1px dashed rgba(214,196,128,.5);background:rgba(10,34,24,.7);color:#ffe9a8;font:inherit;font-size:12px;font-weight:800}
`;
    document.head.appendChild(st);
  }

  /* أفضل باقة في كل مجموعة = أعلى يورو مقابل السعر (بتتحسب لوحدها لما الأسعار تتغيّر) */
  function bestValueId(pay) {
    let best = "", bestV = 0;
    EURO_CFG.packs.filter((p) => p.pay === pay).forEach((p) => {
      const cost = pay === "coins" ? p.coins : p.price;
      if (!cost || !p.euro) return;
      const v = p.euro / cost;
      if (v > bestV) { bestV = v; best = p.id; }
    });
    return best;
  }

  /* ---------- شاشة شحن اليورو: كروت متراكبة (سحب يمين/شمال زي إشعارات iMessage) ---------- */
  let euCard = 0;          /* الكارت المفتوح — بيفضل زي ما هو لما نرجع من الشيت */
  let euBusy = false;      /* بنحرك كارت دلوقتي */

  function screenEuroTopup() {
    if (typeof _origPush === "function") _origPush(screenEuroTopup);
    ensureStyle();
    const packs = EURO_CFG.packs;
    euCard = Math.max(0, Math.min(packs.length - 1, euCard));
    const card = (p, i) => {
      const low = p.pay === "coins" && (window.GGPoints ? window.GGPoints.balance() : 0) < p.coins;
      const go = p.pay === "coins" ? (low ? "اشحن كوينز" : "شحن") : "تحويل";
      const sub = p.pay === "coins" ? gg(p.coins) : (p.pricePending ? nf(p.price) + " ج.م · سعر مؤقت" : nf(p.price) + " ج.م");
      const off = i - euCard;
      const isBest = p.id === bestValueId(p.pay);
      const art = p.pay === "coins"
        ? `<span class="eu-art coins" aria-hidden="true"><img src="assets/home/gg-coin-512.png" alt=""><img src="assets/home/gg-coin-512.png" alt=""><img src="assets/home/gg-coin-512.png" alt=""></span>`
        : `<span class="eu-art money" aria-hidden="true"><svg viewBox="0 0 48 48"><rect x="5" y="12" width="38" height="25" rx="5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M5 19h38" stroke="currentColor" stroke-width="2.4"/><path d="M11 30h9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="34" cy="30" r="4" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></span>`;
      return `<div class="eu-card${off === 0 ? " on" : ""}" data-eu-card="${i}" data-off="${off}" data-eu-pack="${esc(p.id)}">
        <button type="button" class="eu-card-back" data-eu-back="1">رجوع</button>
        ${isBest ? `<span class="eu-badge">أفضل قيمة</span>` : ""}
        <span class="eu-card-grp">${p.pay === "coins" ? "GG Coins" : "تحويل بالفلوس"}</span>
        ${art}
        <b class="eu-card-amt" dir="ltr">${money(p.euro)}</b>
        <small class="eu-card-sub">${esc(sub)}</small>
        <span class="eu-card-go${low ? " low" : ""}" data-eu-go="1">${go}</span>
      </div>`;
    };
    const active = packs[euCard];
    app.innerHTML = `
  <div class="eu-bg" aria-hidden="true"></div>
  <div class="eu-head"><h1 class="eu-title">شحن اليورو</h1><button class="eu-back" id="eu-back" type="button">رجوع</button></div>
  <div class="eu-bal"><b dir="ltr">${nf(guestProgress.coins)} €</b><span>رصيدك الحالي</span></div>
  <div class="eu-grp"><span id="eu-grp-lb">${active.pay === "coins" ? "باقات بـ GG Coins" : "باقات بالفلوس (تحويل)"}</span><em id="eu-count">${euCard + 1} من ${packs.length}</em></div>
  <div class="eu-deck" id="eu-deck">
    ${packs.map(card).join("")}
    <button type="button" class="eu-arrow l" id="eu-prev" aria-label="السابق">‹</button>
    <button type="button" class="eu-arrow r" id="eu-next" aria-label="التالي">›</button>
  </div>
  <div class="eu-dots" id="eu-dots">${packs.map((_, i) => `<i class="${i === euCard ? "on" : ""}"></i>`).join("")}</div>
  <p class="eu-note">التحويل على محفظة ${esc(EURO_CFG.walletNote)} — بعد التحويل ابعت صورة التحويل وكود حسابك.</p>
  <button type="button" class="eu-own" id="eu-owner" hidden>طلبات شحن اليورو (مالك)</button>`;
    $("eu-back").onclick = () => (typeof navBack === "function" ? navBack(typeof screenHome === "function" ? screenHome : null) : history.back());
    const goTo = (i) => {
      const n = Math.max(0, Math.min(packs.length - 1, i));
      if (n === euCard) return;
      euCard = n;
      screenEuroTopup();
    };
    $("eu-prev").onclick = () => goTo(euCard - 1);
    $("eu-next").onclick = () => goTo(euCard + 1);
    app.querySelectorAll("[data-eu-back]").forEach((b) => { b.onclick = (e) => { e.stopPropagation(); $("eu-back").click(); }; });
    app.querySelectorAll("[data-eu-card]").forEach((el) => {
      const pack = packs.find((p) => p.id === el.dataset.euPack);
      if (!pack) return;
      el.querySelector("[data-eu-go]").onclick = (e) => {
        e.stopPropagation();
        if (el.dataset.off !== "0") { goTo(Number(el.dataset.euCard)); return; }
        if (pack.pay === "coins") buyWithCoins(pack); else openTransferSheet(pack);
      };
    });
    /* ---------- السحب ---------- */
    const deck = $("eu-deck");
    const activeEl = deck.querySelector('.eu-card[data-off="0"]');
    let sx = 0, sy = 0, dx = 0, dragging = false;
    const reset = () => { if (activeEl) activeEl.style.transform = ""; };
    deck.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".eu-arrow")) return;
      dragging = true; euBusy = false; sx = e.clientX; sy = e.clientY; dx = 0;
      if (activeEl) activeEl.style.transition = "none";
    });
    deck.addEventListener("pointermove", (e) => {
      if (!dragging || !activeEl) return;
      dx = e.clientX - sx;
      if (Math.abs(e.clientX - sx) < Math.abs(e.clientY - sy) && Math.abs(dx) < 8) return;
      activeEl.style.transform = `translateX(${dx}px) rotate(${(dx / 40).toFixed(2)}deg)`;
    });
    const finish = () => {
      if (!dragging) return;
      dragging = false;
      if (activeEl) { activeEl.style.transition = ""; activeEl.style.transform = ""; }
      if (Math.abs(dx) > 55) goTo(dx < 0 ? euCard + 1 : euCard - 1);
      dx = 0;
    };
    deck.addEventListener("pointerup", finish);
    deck.addEventListener("pointercancel", finish);
    deck.addEventListener("pointerleave", finish);
    /* زر المالك بيظهر بس لو السيرفر قال إن الحساب مالك */
    if (token()) {
      rpc("gg_is_owner", {}).then((ok) => {
        if (ok === true) {
          const b = $("eu-owner");
          if (b) { b.hidden = false; b.onclick = () => screenEuroRequests(); }
        }
      }).catch(() => { });
    }
  }
  window.screenEuroTopup = screenEuroTopup;

  /* ---------- الشراء بالكوينز GG ---------- */
  function buyWithCoins(pack) {
    const have = window.GGPoints ? window.GGPoints.balance() : 0;
    if (have < pack.coins) {
      toastSafe(`معندكش كوينز كفاية (محتاج ${gg(pack.coins)})`);
      if (typeof window.screenGGPoints === "function") window.screenGGPoints("topup");
      return;
    }
    const ok = window.confirm(`تأكيد: تخصم ${gg(pack.coins)} وتضيف ${money(pack.euro)} لرصيدك؟`);
    if (!ok) return;
    if (!window.GGPoints.spend(pack.coins, "euro:" + pack.id)) { toastSafe("الكوينز مش كفاية"); return; }
    const before = guestProgress.coins;
    if (typeof ggCoinTag === "function") ggCoinTag("earn", "euro_buy:" + pack.id);
    guestProgress.coins += pack.euro;
    if (typeof saveGuestProgress === "function" && !saveGuestProgress()) {
      guestProgress.coins = before;
      window.GGPoints.add(pack.coins, "euro_refund:" + pack.id);
      toastSafe("مش قادر أحفظ الرصيد، جرب تاني");
      return;
    }
    if (typeof ggRefreshCoinsUI === "function") ggRefreshCoinsUI();
    toastSafe(`تم: +${money(pack.euro)} · -${gg(pack.coins)}`);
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
  function openTransferSheet(pack) {
    ensureStyle();
    document.getElementById("gg-euro-sheet")?.remove();
    const signed = !!token();
    const code = (typeof playerId === "function" ? playerId() : "") || "";
    const overlay = document.createElement("div");
    overlay.id = "gg-euro-sheet";
    overlay.className = "pick-overlay sale-overlay";
    overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true" style="max-width:360px">
      <h2 class="gg-topup-title">تحويل لـ ${money(pack.euro)}</h2>
      <div class="gg-topup-steps" style="gap:10px">
        <div class="gg-topup-step"><span>1</span><p>حوّل <b>${nf(pack.price)} ج.م</b> على رقم المحفظة<br>
          <b dir="ltr" style="display:inline-block;margin-top:5px;font-size:15px">${esc(EURO_CFG.wallet)}</b>
          <button type="button" class="eu-back" id="eu-copy-wallet" style="margin-inline-start:8px;padding:4px 12px;font-size:11px">نسخ</button></p></div>
      </div>
      <label class="eu-grp" style="margin:10px 0 6px">كود حسابك</label>
      <input id="eu-code" class="form-control" dir="ltr" inputmode="text" autocomplete="off"
        style="width:100%;padding:11px 12px;border-radius:12px;border:1px solid rgba(214,196,128,.45);background:rgba(4,20,14,.85);color:#eafff3;font:inherit;font-weight:800" value="${esc(code)}">
      <label class="eu-grp" style="margin:12px 0 6px">صورة التحويل</label>
      <label class="eu-file" id="eu-file-box">
        <input id="eu-shot" type="file" accept="image/jpeg,image/png,image/webp" hidden>
        <span class="eu-file-btn">اختار صورة التحويل</span>
        <span class="eu-file-name" id="eu-file-name">مفيش صورة مختارة</span>
      </label>
      <div id="eu-shot-note" class="eu-note" style="margin-top:6px">JPG أو PNG · أقصى حجم 6 ميجا</div>
      <div class="pick-actions" style="margin-top:12px">
        <button class="btn w" id="eu-send" type="button"${signed ? "" : " disabled"}>إرسال الطلب</button>
        <button class="btn g w" id="eu-cancel" type="button">إلغاء</button>
      </div>
      ${signed ? "" : `<p class="eu-note" style="color:#ffcf8a">لازم تسجّل دخولك الأول عشان نقدر نربط الطلب بحسابك.</p>`}
    </div>`;
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
    $("eu-shot").addEventListener("change", () => {
      const f = ($("eu-shot").files || [])[0];
      const nameEl = $("eu-file-name");
      if (nameEl) { nameEl.textContent = f ? f.name : "مفيش صورة مختارة"; nameEl.classList.toggle("has", !!f); }
      $("eu-file-box").classList.toggle("picked", !!f);
    });
    $("eu-cancel").onclick = () => overlay.remove();
    $("eu-copy-wallet").onclick = () => {
      if (typeof copyText === "function") copyText(EURO_CFG.wallet, "رقم المحفظة اتنسخ ✓");
      else { navigator.clipboard?.writeText(EURO_CFG.wallet); toastSafe("رقم المحفظة اتنسخ ✓"); }
    };
    $("eu-send").onclick = async () => {
      const btn = $("eu-send");
      const codeVal = ($("eu-code").value || "").trim();
      const file = ($("eu-shot").files || [])[0];
      if (!signed) { toastSafe("سجّل دخولك الأول"); return; }
      if (!codeVal) { toastSafe("اكتب كود حسابك"); $("eu-code").focus(); return; }
      if (!file) { toastSafe("ارفع صورة التحويل"); return; }
      if (!EURO_CFG.shot.types.includes(file.type)) { toastSafe("الصورة لازم JPG أو PNG"); return; }
      if (file.size > EURO_CFG.shot.maxBytes) { toastSafe("الصورة كبيرة (أقصى 6 ميجا)"); return; }
      btn.disabled = true; btn.textContent = "بنرفع الصورة…";
      try {
        const path = await uploadShot(file);
        btn.textContent = "بنسجّل الطلب…";
        await rpc("gg_euro_request", {
          p_pack: pack.id, p_euro: pack.euro, p_method: "money",
          p_price: nf(pack.price) + " ج.م", p_code: codeVal, p_shot: path
        });
        overlay.remove();
        toastSafe("تم استلام طلبك ✓ هنراجعه ونضيف الرصيد");
        screenEuroTopup();
      } catch (err) {
        btn.disabled = false; btn.textContent = "إرسال الطلب";
        const msg = String((err && err.message) || "");
        toastSafe(msg.includes("too_many_pending") ? "عندك ٣ طلبات معلقة، استنى لحد ما نراجعهم" : "مش قادر أبعت الطلب، جرب تاني");
      }
    };
  }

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
        <span class="eu-row-amt"><b>${money(r.euro)}</b><small>${esc(r.username || "—")} · ${esc(r.player_id || "")} · ${esc(r.price_label || "")}</small></span>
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
        toastSafe(next === "approved" ? "اتضاف الرصيد ✓" : "اترفض");
        screenEuroRequests(st);
      } catch (_) { toastSafe("مش قادر أنفّذ القرار"); }
    };
    app.querySelectorAll("[data-eu-ok]").forEach((b) => { b.onclick = () => decide(b.dataset.euOk, "approved"); });
    app.querySelectorAll("[data-eu-no]").forEach((b) => { b.onclick = () => decide(b.dataset.euNo, "rejected"); });
  }
  window.screenEuroRequests = screenEuroRequests;

  /* ---------- مدخل الشاشة: زرار في شاشة شحن الكوينز ---------- */
  function injectEntry() {
    const grid = document.querySelector(".tp-grid");
    if (!grid || document.getElementById("eu-entry")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "eu-entry";
    btn.className = "eu-row";
    btn.style.marginTop = "10px";
    btn.innerHTML = `<span class="eu-row-amt"><b>شحن اليورو</b><small>بكوينز GG أو تحويل على المحفظة</small></span><span class="eu-row-go">افتح</span>`;
    btn.onclick = () => screenEuroTopup();
    const plus = document.getElementById("topup-pass");
    if (plus && plus.parentNode) plus.parentNode.insertBefore(btn, plus);
    else grid.parentNode.appendChild(btn);
  }
  const origTopup = window.screenTopup;
  if (typeof origTopup === "function") {
    window.screenTopup = function () {
      const r = origTopup.apply(this, arguments);
      try { injectEntry(); } catch (_) { }
      return r;
    };
  }
})();
