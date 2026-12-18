/* ================= GIFT HUB | js/05c-gift-hub.js ================= */
/* ================= الجرز + نافذة الهدايا (هيدر الشاشة الرئيسية) ================= */
    /* مكان عنوان "GG FOOTBALL" في الهيدر: جرز أخضر بعدد الإشعارات غير المقروءة، وجنبه
       علامة هدية خضرا بعدد الهدايا اللي مستنية إجراء. الإشعارات محلية على الجهاز (آخر 100). */
    (function () {
      const NOTIF_KEY = "gg_notifications_v1";
      const NOTIF_LIMIT = 100;

      const readNotifs = () => {
        try {
          const v = JSON.parse(localStorage.getItem(NOTIF_KEY) || "null");
          return Array.isArray(v) ? v.filter(n => n && typeof n.t === "string" && Number.isSafeInteger(n.ts)) : [];
        } catch (_) { return []; }
      };
      const writeNotifs = list => { try { localStorage.setItem(NOTIF_KEY, JSON.stringify(list.slice(0, NOTIF_LIMIT))); return true; } catch (_) { return false; } };
      const unreadCount = () => readNotifs().reduce((sum, n) => sum + (n.read ? 0 : 1), 0);

      /* أي ملف يقدر يسجّل إشعار بـ window.ggNotify("النص") */
      function notify(text) {
        if (typeof text !== "string" || !text.trim()) return;
        const list = readNotifs();
        list.unshift({ t: text, ts: Date.now(), read: false });
        writeNotifs(list);
        refreshHeaderBadges();
      }
      window.ggNotify = notify;

      /* إشعار رد الإدارة على رسالة اللاعب. مرة واحدة لكل رد: بنعرف الإشعار بالـ id
         (رقم الرسالة + وقت الرد)، فلو اللعبة اتفتحت تاني مش بيتضاف تاني. */
      function notifySupport(payload) {
        if (!payload || !payload.id) return;
        const list = readNotifs();
        if (list.some(n => n && n.id === payload.id)) return;
        list.unshift({
          id: payload.id,
          kind: "support",
          t: "رد الإدارة على رسالتك",
          ts: payload.ts || Date.now(),
          read: false,
          reply: String(payload.reply || ""),
          msg: String(payload.message || "")
        });
        writeNotifs(list);
        refreshHeaderBadges();
      }
      window.ggNotifySupport = notifySupport;

      /* عداد الهدايا: اللي لسه ماتفتحتش (هدايا البداية + هدايا البطولات) + الهدية اليومية لو متاحة (المفتوح بيتشال من النافذة) */
      function giftsCount() {
        let count = 0;
        try {
          if (typeof SlotPacks !== "undefined" && SlotPacks && typeof SlotPacks.giftState === "function") {
            const state = SlotPacks.giftState();
            if (state) count += SlotPacks.SP_GROUP_ORDER.filter(g => !state[g].opened).length;
          }
        } catch (_) { }
        try { count += tourneyPendingCount(); } catch (_) { }
        try { if (window.GGDaily && typeof window.GGDaily.info === "function" && window.GGDaily.info().canClaim && !window.GGDaily.info().pending) count += 1; } catch (_) { }
        try { if (window.GGDaily && typeof window.GGDaily.premium === "function") count += Math.max(0, window.GGDaily.premium() || 0); } catch (_) { }
        try { if (window.GGOwnerGifts && typeof window.GGOwnerGifts.count === "function") count += window.GGOwnerGifts.count(); } catch (_) { }
        return count;
      }

      function setBadge(btnId, count) {
        const badge = document.querySelector(`#${btnId} .start-icon-badge`);
        if (!badge) return;
        badge.hidden = count <= 0;
        badge.textContent = count > 99 ? "99+" : String(count);
      }
      function refreshHeaderBadges() {
        /* بادچ واحد بس على الهيدر: الهدايا (لو فيه حاجة تستلمها) وإلا الإشعارات.
           الاتنين مع بعض كانوا بيطلعوا نفس الرقم مرتين على أيقونتين ورا بعض. */
        const nGifts = giftsCount();
        setBadge("home-gifts", nGifts);
        setBadge("home-notifs", nGifts > 0 ? 0 : unreadCount());
        if (typeof hpRefreshDailyCard === "function") hpRefreshDailyCard();
        /* تحديث عداد فرص الحزم في زرار الرئيسية لو الشاشة الرئيسية مفتوحة */
        const packsBtn = $("home-packs");
        if (packsBtn) packsBtn.innerHTML = typeof HP_ICONS !== "undefined" ? `<span class="hp-sc-ic">${HP_ICONS.pack}</span><span>حزم</span><small>${freePackChances}</small>` : `🎁 <span>حزم· ${freePackChances}</span>`;
      }
      window.ggRefreshHeaderBadges = refreshHeaderBadges;

      /* هدايا البطولات: الفوز ببطولة (حارس نجم / قلوب الدفاع) بيضيف هدية للصندوق.
         الاستلام بيضيف فرصة الفتح المجانية، وبعدها الحزمة تتفتح يدويًا من شاشة الحزم في الرئيسية. */
      const TOURNEY_GIFT_DEFS = [
        { event: "star-keeper", icon: "🏆", name: "حزمة حارس نجم" },
        { event: "center-backs", icon: "🛡️", name: "حزمة قلوب الدفاع" }
      ];
      const readTourneyGifts = () => {
        try {
          const v = JSON.parse(localStorage.getItem(TOURNAMENT_GIFTS_KEY) || "null");
          return v && typeof v === "object" ? v : {};
        } catch (_) { return {}; }
      };
      const writeTourneyGifts = map => { try { localStorage.setItem(TOURNAMENT_GIFTS_KEY, JSON.stringify(map)); return true; } catch (_) { return false; } };
      /* الهدية ممكن تبقى أكتر من واحدة لنفس الحزمة (أول فتحتين + الفوز ببطولة)، فالقيمة عدد مش true/false */
      const giftCount = value => value === true ? 1 : Math.max(0, Number(value) || 0);
      const tourneyPending = () => TOURNEY_GIFT_DEFS
        .map(def => Object.assign({}, def, { count: giftCount(readTourneyGifts()[def.event]) }))
        .filter(def => def.count > 0);
      const tourneyPendingCount = () => tourneyPending().reduce((sum, def) => sum + def.count, 0);

      window.ggGrantTournamentGift = eventId => {
        const def = TOURNEY_GIFT_DEFS.find(d => d.event === eventId);
        if (!def) return;
        const map = readTourneyGifts();
        map[eventId] = giftCount(map[eventId]) + 1;
        if (!writeTourneyGifts(map)) return;
        ggBell(`كسبت ${def.name} · استلمها من صندوق الهدايا`);
        refreshHeaderBadges();
      };

      function claimTourneyGift(eventId) {
        const def = TOURNEY_GIFT_DEFS.find(d => d.event === eventId);
        const map = readTourneyGifts();
        const left = giftCount(map[eventId]) - 1;
        if (!def || left < 0) return null;
        if (left > 0) map[eventId] = left; else delete map[eventId];
        if (!writeTourneyGifts(map)) return null;
        freePackChances++;
        savePackChances();
        ggBell(`استلمت ${def.name} · فرصة فتح مجانية اتضافت (${freePackChances})`);
        refreshHeaderBadges();
        return def;
      }


      /* عدد فتحات الحزم بالعربي: 1 فتحة · 2 فتحتين · أكتر من كده فتحات */
      const packOpeningLabel = count => count === 1 ? "فتحة مجانية" : count === 2 ? "فتحتين مجانيتين" : `${count} فتحات مجانية`;

      function ensureHubStyle() {
        if (document.getElementById("gg-hub-style")) return;
        const st = document.createElement("style");
        st.id = "gg-hub-style";
        st.textContent = `
.start-head-icons{display:flex;gap:10px;align-items:center}
.start-icon-btn{position:relative;width:46px;height:46px;flex:none;border-radius:50%;border:1px solid rgba(46,224,138,.45);background:linear-gradient(140deg,rgba(18,58,38,.92),rgba(9,28,19,.96));box-shadow:0 0 10px rgba(46,224,138,.18);font-size:20px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
.start-icon-btn:active{transform:scale(.94)}
.start-icon-badge{position:absolute;top:-5px;left:-5px;min-width:19px;height:19px;padding:0 5px;border-radius:999px;background:linear-gradient(135deg,#2ee08a,#14a35c);color:#04150d;font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35)}
.start-icon-badge[hidden]{display:none!important}
.gg-hub-overlay{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:14px;overflow:auto}
.gg-hub-box{width:100%;max-width:420px;max-height:96vh;overflow:auto;background:#10161f;border:1px solid rgba(46,224,138,.3);border-radius:16px;padding:16px}
.gg-hub-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
.gg-hub-title{font-weight:900;font-size:16px}
.gg-hub-list{display:flex;flex-direction:column;gap:6px;margin:8px 0;max-height:52vh;overflow:auto}
.gg-hub-item{display:flex;gap:8px;align-items:flex-start;padding:9px 10px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(255,255,255,.05);font-size:12.5px;line-height:1.7}
.gg-hub-item.unread{border-color:rgba(46,224,138,.45);background:rgba(46,224,138,.08)}
.gg-hub-dot{flex:none;width:8px;height:8px;border-radius:50%;background:#2ee08a;margin-top:6px}
.gg-hub-dot.read{visibility:hidden}
.gg-hub-text{flex:1;min-width:0}
.gg-hub-time{display:block;font-size:10px;color:var(--mu);margin-top:2px}
.gg-hub-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.gg-hub-empty{text-align:center;color:var(--mu);font-size:12.5px;padding:18px 0}
.gg-hub-item-btn{width:100%;text-align:right;cursor:pointer;font:inherit;color:inherit}
.gg-hub-item-btn:active{transform:scale(.99)}
.gg-notif-detail{border:1px solid rgba(46,224,138,.3);border-radius:12px;background:rgba(46,224,138,.07);padding:10px 12px;margin:8px 0}
.gg-notif-detail.msg{border-color:rgba(255,255,255,.14);background:rgba(255,255,255,.04)}
.gg-notif-label{font-size:11px;font-weight:900;color:#2ee08a;margin-bottom:4px}
.gg-notif-detail.msg .gg-notif-label{color:var(--mu)}
.gg-notif-text{font-size:13px;line-height:1.8;white-space:pre-wrap;word-break:break-word}
.gg-hub-note{font-size:11.5px;opacity:.75;margin:4px 0 8px;line-height:1.6}
.gg-gift-daily{display:flex;flex-direction:column;gap:3px;width:100%;padding:10px 12px;border:1px solid rgba(255,200,60,.3);border-radius:14px;background:linear-gradient(140deg,rgba(60,48,12,.9),rgba(24,20,8,.95));color:var(--tx);font:inherit;text-align:right;cursor:pointer;margin:6px 0}
.gg-gift-daily.ready{box-shadow:0 0 0 1px rgba(255,200,60,.6),0 0 14px rgba(255,200,60,.25)}
.gg-gift-daily:disabled{opacity:.6;cursor:default}
.gg-gift-daily b{font-size:12.5px;font-weight:900}
.gg-gift-daily small{font-size:10.5px;color:var(--mu)}
.gg-gift-grid{display:flex;flex-direction:column;gap:8px;margin:8px 0}
.gg-gift-grid .gg-gift-daily{margin:0}
.gg-tier-low{border-color:#8d99a6!important}
.gg-tier-mid{border-color:#4aa3ff!important;background:rgba(74,163,255,.12)!important}
.gg-tier-high{border-color:#b56bff!important;background:rgba(181,107,255,.16)!important}
.gg-tier-legend{border-color:#ffc83d!important;background:linear-gradient(135deg,rgba(255,200,61,.28),rgba(255,120,30,.2))!important}
`;
        document.head.appendChild(st);
      }

      function hubOverlay(inner) {
        ensureHubStyle();
        document.getElementById("gg-hub-overlay")?.remove();
        const el = document.createElement("div");
        el.id = "gg-hub-overlay";
        el.className = "gg-hub-overlay";
        el.innerHTML = `<div class="gg-hub-box" role="dialog" aria-modal="true">${inner}</div>`;
        el.addEventListener("click", event => { if (event.target === el) el.remove(); });
        document.body.appendChild(el);
        return el;
      }

      /* تفاصيل رد الإدارة: رسالة اللاعب وتحتها الرد، في نافذة فوق قايمة الإشعارات */
      function openSupportDetail(n) {
        ensureHubStyle();
        document.getElementById("gg-notif-detail-overlay")?.remove();
        const box = document.createElement("div");
        box.id = "gg-notif-detail-overlay";
        box.className = "gg-hub-overlay";
        box.style.zIndex = "10000";
        box.innerHTML = `<div class="gg-hub-box" role="dialog" aria-modal="true">
          <div class="gg-hub-head"><span class="gg-hub-title">🔔 رد الإدارة</span><button type="button" class="btn g sm" id="gg-notif-detail-close">إغلاق</button></div>
          ${n.msg ? `<div class="gg-notif-detail msg"><div class="gg-notif-label">رسالتك</div><div class="gg-notif-text">${esc(n.msg)}</div></div>` : ""}
          <div class="gg-notif-detail"><div class="gg-notif-label">رد الإدارة</div><div class="gg-notif-text">${esc(n.reply || "")}</div></div>
          <div class="gg-hub-actions" style="grid-template-columns:1fr"><button type="button" class="btn w sm" id="gg-notif-detail-ok">تمام</button></div>
        </div>`;
        box.addEventListener("click", event => { if (event.target === box) box.remove(); });
        document.body.appendChild(box);
        const close = () => box.remove();
        box.querySelector("#gg-notif-detail-close").onclick = close;
        box.querySelector("#gg-notif-detail-ok").onclick = close;
      }
      window.ggOpenSupportDetail = openSupportDetail;

      /* نافذة الإشعارات: القايمة + زرار تحت لتحديد الكل كمقروء + زرار لحذف كل الرسايل */
      /* نص الإشعار عربي وفيه أرقام وأسماء لاتينية («إضافة مدرب للتجهيز: 30,000 Ignazio Abate -
         هيتخصم عند التأكيد»): الـbidi بيقلب ترتيب المقاطع اللاتينية/الرقمية جوه الجملة العربية.
         بنعزل كل مقطع لاتيني/رقمي بـU+2068…U+2069 عشان يظهر في مكانه زي ما اتكتب. */
      function bidiText(text) {
        const latin = /[A-Za-z0-9\u20ac$][A-Za-z0-9\u20ac$.,:%+\-\/']*(?:[ \t]+[A-Za-z0-9\u20ac$][A-Za-z0-9\u20ac$.,:%+\-\/']*)*/g;
        return String(text == null ? "" : text).replace(latin, m => "\u2068" + m + "\u2069");
      }
      function openNotifications() {
        const list = readNotifs();
        const fmtTime = ts => {
          const d = new Date(ts), pad = n => String(n).padStart(2, "0");
          return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        };
        const el = hubOverlay(`
          <div class="gg-hub-head"><span class="gg-hub-title">🔔 الإشعارات</span><button type="button" class="btn g sm" id="gg-hub-close">إغلاق</button></div>
          ${list.length ? `<div class="gg-hub-list">${list.map(n => n.kind === "support"
            ? `<button type="button" class="gg-hub-item gg-hub-item-btn ${n.read ? "" : "unread"}" data-gg-notif="${esc(n.id)}"><span class="gg-hub-dot ${n.read ? "read" : ""}" aria-hidden="true"></span><span class="gg-hub-text">${esc(bidiText(n.t))}<span class="gg-hub-time">${fmtTime(n.ts)}</span></span></button>`
            : `<div class="gg-hub-item ${n.read ? "" : "unread"}"><span class="gg-hub-dot ${n.read ? "read" : ""}" aria-hidden="true"></span><span class="gg-hub-text">${esc(bidiText(n.t))}<span class="gg-hub-time">${fmtTime(n.ts)}</span></span></div>`).join("")}</div>
          <div class="gg-hub-actions"><button type="button" class="btn g sm" id="gg-notif-read">تحديد الكل كمقروء</button><button type="button" class="btn g sm" id="gg-notif-del">حذف كل الإشعارات</button></div>`
          : `<div class="gg-hub-empty">مفيش إشعارات لسه</div>`}
        `);
        el.querySelector("#gg-hub-close").onclick = () => el.remove();
        el.querySelectorAll("[data-gg-notif]").forEach(btn => {
          btn.onclick = () => {
            const id = btn.getAttribute("data-gg-notif");
            const item = readNotifs().find(n => n && n.id === id);
            if (!item) return;
            writeNotifs(readNotifs().map(n => (n && n.id === id ? Object.assign({}, n, { read: true }) : n)));
            btn.classList.remove("unread");
            const dot = btn.querySelector(".gg-hub-dot");
            if (dot) dot.classList.add("read");
            refreshHeaderBadges();
            openSupportDetail(item);
          };
        });
        const readBtn = el.querySelector("#gg-notif-read");
        if (readBtn) readBtn.onclick = () => { writeNotifs(readNotifs().map(n => Object.assign({}, n, { read: true }))); refreshHeaderBadges(); el.remove(); openNotifications(); };
        const delBtn = el.querySelector("#gg-notif-del");
        if (delBtn) delBtn.onclick = () => { writeNotifs([]); refreshHeaderBadges(); el.remove(); openNotifications(); };
      }
      window.ggOpenNotifications = openNotifications;

      /* نافذة الهدايا: الهدية اليومية + هدايا البداية الأربعة + زرار استلام الكل تحت.
         استلام هدية البداية يكشف فئتها ويفتحها مباشرة؛ بعد الفتح تتشال من السوق. */
      function openGifts() {
        const state = typeof SlotPacks !== "undefined" && SlotPacks && typeof SlotPacks.giftState === "function" ? SlotPacks.giftState() : null;
        const daily = window.GGDaily && typeof window.GGDaily.info === "function" ? window.GGDaily.info() : null;
        const dailyReady = !!(daily && !daily.pending && daily.canClaim);
        /* باكة الأسبوع المميزة: يوم 7 في الدخول اليومي */
        const premium = window.GGDaily && typeof window.GGDaily.premium === "function" ? Math.max(0, window.GGDaily.premium() || 0) : 0;
        const premiumLabel = typeof SlotPacks !== "undefined" && SlotPacks && SlotPacks.PREMIUM_PACK ? SlotPacks.PREMIUM_PACK.label : "87+";
        /* الهدية بتتشال من النافذة لما تتفتح فعلاً. اللي فئتها اتكشفت وخانات مركزها ممتلئة
           بتفضل هنا (بفئتها) لحد ما اللاعب يفضّي خانة. */
        const pending = state ? SlotPacks.SP_GROUP_ORDER.filter(g => !state[g].opened) : [];
        const giftTiles = pending.map(g => {
          const cfg = SlotPacks.SP_GROUPS[g];
          const tier = state[g].tier ? SlotPacks.SP_TIERS[state[g].tier] : null;
          /* كل حزمة بتقول عدد اللاعبين اللي جواها + إنها مجانية،
             عشان الصف مايبقاش اسم وإيموجي والمساحة فاضية */
          let slots = 0;
          try { slots = (SlotPacks._t && SlotPacks._t.slotCounts) ? SlotPacks._t.slotCounts(g).total : 0; } catch (_) { }
          const sub = tier ? `${tier.name} · جاهزة للفتح لما تفضّي خانة`
            : (slots > 0 ? `حزمة مجانية · ${slots} ${slots === 1 ? "لاعب" : "لاعبين"}` : "حزمة مجانية");
          return `<button type="button" class="gg-gift-daily ready" data-gg-gift="${g}"><b>🎁 ${cfg.name}</b><small>${sub}</small></button>`;
        }).join("");
        const tourneys = tourneyPending();
        const tourneyTiles = tourneys.map(d => `<button type="button" class="gg-gift-daily ready" data-gg-tourney="${d.event}"><b>${d.icon} ${d.name}${d.count > 1 ? ` ×${d.count}` : ""}</b></button>`).join("");
        /* هدايا الإدارة: بتيجي من لوحة التحكم وبتتحفظ على السيرفر، والاستلام بيضيفها للتقدم */
        const ownGiftsAll = window.GGOwnerGifts && typeof window.GGOwnerGifts.list === "function" ? window.GGOwnerGifts.list() : [];
        /* تفريق المصدر: هدايا المالك (من لوحة التحكم) مقابل الكسب (اليومية/البطولات/البداية/أي هدية origin=earned).
           أي هدية مالهاش origin بتتحسب مالك، لأن الكتاب الوحيد على الجدول هو لوحة المالك. */
        const originOf = g => (String(g && g.origin || "").toLowerCase() === "earned" ? "earned" : "owner");
        const ownGifts = ownGiftsAll.filter(g => originOf(g) === "owner");
        const earnedGifts = ownGiftsAll.filter(g => originOf(g) === "earned");
        if (window.GGOwnerGifts && typeof window.GGOwnerGifts.refresh === "function") {
          window.GGOwnerGifts.refresh().then(() => {
            if (window.GGOwnerGifts.count() !== ownGiftsAll.length && document.getElementById("gg-hub-overlay")) openGifts();
          }).catch(() => { });
        }
        const ownGiftSummary = g => {
          const bits = [];
          if (Number(g.coins) > 0) bits.push("+" + formatCoins(Number(g.coins)) + " 🪙");
          const cards = Array.isArray(g.cards) ? g.cards : [];
          cards.forEach(card => { if (card && card.n) bits.push("+" + card.n); });
          return bits.length ? bits.join(" · ") : "هدية";
        };
        const giftTile = g => `<button type="button" class="gg-gift-daily ready" data-own-gift="${esc(String(g.id))}"><b>🎁 ${esc(g.title || "هدية من الإدارة")}</b><small>${esc(ownGiftSummary(g))}${g.message ? " · " + esc(String(g.message)).slice(0, 80) : ""}</small></button>`;
        const ownTiles = ownGifts.map(giftTile).join("");
        const earnedGiftTiles = earnedGifts.map(giftTile).join("");
        /* «الكسب» = اليومية + البطولات + حزم البداية + أي هدية مصدرها كسب */
        const earnedTotal = (dailyReady ? 1 : 0) + premium + pending.length + tourneys.reduce((sum, d) => sum + d.count, 0) + earnedGifts.length;
        const el = hubOverlay(`
          <div class="gg-hub-head"><span class="gg-hub-title">🎁 الهدايا</span><button type="button" class="btn g sm" id="gg-hub-close">إغلاق</button></div>
          ${ownGifts.length ? `<div class="sec-title" style="margin-top:12px">هدايا المالك · ${ownGifts.length}</div><div class="gg-gift-grid">${ownTiles}</div>` : ""}
          ${earnedTotal ? `<div class="sec-title" style="margin-top:12px">الكسب · ${earnedTotal}</div>` : ""}
          ${earnedGifts.length ? `<div class="gg-gift-grid">${earnedGiftTiles}</div>` : ""}
          ${dailyReady ? `<div class="sec-title">الهدية اليومية</div>
          <button type="button" class="gg-gift-daily ready" id="gg-gift-daily"><b>🎁 هدية اليوم</b><small>يوم ${daily.nextStreak} · +${formatCoins(daily.reward)} 🪙</small></button>` : ""}
          ${premium ? `<div class="sec-title">باكة الأسبوع المميزة</div>
          <button type="button" class="gg-gift-daily ready" id="gg-gift-week"><b>🏅 باكة الأسبوع · <bdi dir="ltr">${premiumLabel}</bdi>${premium > 1 ? ` ×${premium}` : ""}</b><small>خلّصت 7 أيام · لاعب واحد من ${premiumLabel} مجانًا</small></button>` : ""}
          ${tourneys.length ? `<div class="sec-title" style="margin-top:12px">حزم البطولات · ${packOpeningLabel(tourneys.reduce((sum, d) => sum + d.count, 0))}</div>
          <div class="gg-gift-grid">${tourneyTiles}</div>` : ""}
          ${pending.length ? `<div class="sec-title" style="margin-top:12px">هدايا البداية · ${pending.length} حزم مجانية</div>
          <div class="gg-gift-grid">${giftTiles}</div>` : ""}
          ${dailyReady || premium || pending.length || tourneys.length || ownGiftsAll.length ? `<button type="button" class="btn w mt" id="gg-gift-claim-all">استلام الكل</button>` : ""}
          ${!dailyReady && !premium && !pending.length && !tourneys.length && !ownGiftsAll.length ? `<div class="gg-hub-empty">مفيش هدايا مستنيةك دلوقتي · تعالى بكرة 🎁</div>` : ""}
        `);
        el.querySelector("#gg-hub-close").onclick = () => el.remove();
        const dailyBtn = el.querySelector("#gg-gift-daily");
        if (dailyBtn && dailyReady) dailyBtn.onclick = () => window.GGDaily.claim(() => { refreshHeaderBadges(); el.remove(); openGifts(); });
        const weekBtn = el.querySelector("#gg-gift-week");
        if (weekBtn && premium) weekBtn.onclick = () => {
          el.remove();
          window.GGDaily.claimWeek(() => { refreshHeaderBadges(); openGifts(); });
        };
        el.querySelectorAll("[data-gg-gift]").forEach(btn => btn.onclick = () => {
          const group = btn.dataset.ggGift;
          el.remove();
          SlotPacks.claimAndReveal(group, () => { refreshHeaderBadges(); openGifts(); });
        });
        el.querySelectorAll("[data-own-gift]").forEach(btn => btn.onclick = () => {
          const id = btn.dataset.ownGift;
          el.remove();
          window.GGOwnerGifts.claim(id).then(() => { refreshHeaderBadges(); openGifts(); });
        });
        el.querySelectorAll("[data-gg-tourney]").forEach(btn => btn.onclick = () => {
          const eventId = btn.dataset.ggTourney;
          el.remove();
          const def = claimTourneyGift(eventId);
          if (def) SlotPacks.showDelivery({
            icon: def.icon, title: def.name,
            big: "فرصة فتح مجانية ✓",
            btn: "تمام"
          }, () => openGifts());
          else openGifts();
        });
        const allBtn = el.querySelector("#gg-gift-claim-all");
        if (allBtn) allBtn.onclick = () => {
          el.remove();
          claimAllSequence(dailyReady ? daily : null, pending, tourneys.map(d => d.event), premium, ownGiftsAll.map(g => String(g.id)));
        };
      }
      window.ggOpenGifts = openGifts;

      /* استلام الكل: بيستلم كل هدايا الصندوق ويسلّمها واحدة واحدة بالترتيب —
         الأول شاشة الهدية اليومية، وبعدها كل باكة أسبوع مستنية، وبعدها حزم البطولات،
         وبعدهم كل حزمة من هدايا البداية، وفي الآخر هدايا السيرفر (الإدارة/الكسب).
         أي خطوة تفشل أو تتأجل بتكمّل اللي بعدها بدل ما التسلسل يقف. */
      function claimAllSequence(dailyInfo, groups, tourneyEvents, premiumCount, serverGiftIds) {
        const steps = [];
        if (dailyInfo) steps.push({ kind: "daily", info: dailyInfo });
        /* كل باكة أسبوع مستنية = خطوة لوحدها */
        for (let i = 0; i < (premiumCount || 0); i++) steps.push({ kind: "week" });
        (tourneyEvents || []).forEach(ev => steps.push({ kind: "tourney", event: ev }));
        groups.forEach(g => steps.push({ kind: "gift", group: g }));
        (serverGiftIds || []).forEach(id => steps.push({ kind: "serverGift", id }));
        const run = i => {
          if (i >= steps.length) { refreshHeaderBadges(); openGifts(); return; }
          const step = steps[i], last = i === steps.length - 1, btn = last ? "تمام" : "التالي";
          const next = () => run(i + 1);
          if (step.kind === "daily") {
            window.GGDaily.claim(() => SlotPacks.showDelivery({
              icon: "🎁", title: "هدية اليوم",
              big: `يوم ${step.info.nextStreak} · +${formatCoins(step.info.reward)} 🪙`,
              btn
            }, next), next);
          } else if (step.kind === "serverGift") {
            if (!window.GGOwnerGifts || typeof window.GGOwnerGifts.claim !== "function") return next();
            Promise.resolve(window.GGOwnerGifts.claim(step.id)).then(next, next);
          } else if (step.kind === "week") {
            /* الباكت بتفتح لوحدها وتوري الكارت، وبعدها نكمل اللي بعده */
            window.GGDaily.claimWeek(() => run(i + 1));
          } else if (step.kind === "tourney") {
            const def = claimTourneyGift(step.event);
            if (!def) return run(i + 1);
            SlotPacks.showDelivery({
              icon: def.icon, title: def.name,
              big: "فرصة فتح مجانية ✓",
              btn
            }, () => run(i + 1));
          } else {
            SlotPacks.claimAndReveal(step.group, () => run(i + 1), btn);
          }
        };
        run(0);
      }

      /* تحديث شارات الهيدر كل ما الشاشة الرئيسية تترسم */
      const baseHome = typeof window.screenHome === "function" ? window.screenHome : null;
      if (baseHome) {
        window.screenHome = function screenHome() {
          baseHome();
          try { ensureHubStyle(); refreshHeaderBadges(); } catch (error) { console.error("GG header badges:", error); }
        };
      }
    })();
