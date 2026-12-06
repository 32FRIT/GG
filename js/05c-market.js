/* ================= SCREENS · 05c-market.js ================= */
    /* تسجيل إشعار في جرز الشاشة الرئيسية: بيشتغل بعد ما وحدة الإشعارات (آخر الملف) تتحمل */
    const ggBell = text => { if (typeof window.ggNotify === "function") window.ggNotify(text); };

    /* ================= تريد · سوق اللاعبين بين المستخدمين ================= */
    /* العرض بيتسجل على السيرفر، والشراء بيتقفل عند السيرفر في خطوة واحدة عشان
       نفس العرض مايتشتراش مرتين. الكوينز والملكية لسه على الموبايل (ده قبل نقل
       الاقتصاد للسيرفر). مفيش أي نسبة مئوية في الواجهة: لو السعر بعيد عن قيمة
       الكارت الخانة بتحمر والعرض بيترفض. */
    const tradeState = { loading: false, error: "", open: [], mine: [], loadedAt: 0, busy: false, claimAt: 0,
      sub: "players", timer: null, polling: false, pollStarted: false };

    /* آخر حالة شفناها لكل عرض بتاعنا: عشان نعرف امتى العرض اتباع ونبعت إشعار. */
    const TRADE_SEEN_KEY = "gg_trade_seen_v1";
    function tradeSeenRead() {
      try {
        const value = JSON.parse(localStorage.getItem(TRADE_SEEN_KEY) || "null");
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
      } catch (_) { return {}; }
    }
    function tradeSeenWrite(map) {
      try {
        const keys = Object.keys(map);
        if (keys.length > 200) keys.slice(0, keys.length - 200).forEach(key => delete map[key]);
        localStorage.setItem(TRADE_SEEN_KEY, JSON.stringify(map));
      } catch (_) { }
    }

    /* مدة العرض بشكل قصير: ثواني/دقايق/ساعات/أيام. */
    function tradeElapsedText(from, to) {
      const start = Date.parse(from || "");
      if (!isFinite(start)) return "";
      const end = to ? Date.parse(to) : Date.now();
      const ms = Math.max(0, (isFinite(end) ? end : Date.now()) - start);
      const minutes = Math.floor(ms / 60000);
      if (minutes < 1) return "الآن";
      if (minutes < 60) return `${minutes}د`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `${hours}س`;
      return `${Math.floor(hours / 24)}ي`;
    }

    function tradeTimerHTML(row) {
      if (!row || !row.created_at) return "";
      return `<span class="trade-timer" data-trade-timer data-from="${esc(String(row.created_at))}" data-to="${esc(String(row.sold_at || ""))}">⏱ ${tradeElapsedText(row.created_at, row.sold_at)}</span>`;
    }

    /* التايمر بيتحدّث كل ثانية على النص بس، من غير ما الشاشة تترسم تاني. */
    function tradeTimersStart() {
      if (tradeState.timer) { clearInterval(tradeState.timer); tradeState.timer = null; }
      const tick = () => {
        document.querySelectorAll("[data-trade-timer]").forEach(element => {
          const text = tradeElapsedText(element.dataset.from, element.dataset.to);
          if (text) element.textContent = "⏱ " + text;
        });
      };
      tick();
      tradeState.timer = setInterval(tick, 1000);
    }

    /* لو عرض بتاعنا كان شغال واتباع، إشعار جوه اللعبة + توست. أول مرة بنشوف فيها العرض بنسجّل حالته بس. */
    function tradeNoteSales(rows) {
      const seen = tradeSeenRead();
      let changed = false;
      let notified = 0;
      rows.forEach(row => {
        if (!row || !row.id) return;
        const before = seen[row.id];
        if (before !== row.status) { seen[row.id] = row.status; changed = true; }
        if (before === "open" && row.status === "sold") {
          notified++;
          const price = Math.floor(Number(row.price)) || 0;
          ggBell(`اتبيع ${row.player} · ${formatCoins(price)} 🪙 في تريد`);
          toast(`اتبيع ${row.player} في تريد · +${formatCoins(Math.floor(price * (100 - TRADE_FEE_PERCENT) / 100))} 🪙`);
        }
      });
      if (changed) tradeSeenWrite(seen);
      return notified;
    }

    /* فحص صامت لعروضي: بيشتغل وإنت في أي شاشة، عشان إشعار البيع يوصل. */
    function tradePollMine() {
      if (!tradeSession() || tradeState.polling) return Promise.resolve();
      tradeState.polling = true;
      return tradeRpc("gg_trade_mine").then(rows => {
        const list = Array.isArray(rows) ? rows.filter(row => row && row.id && row.player) : [];
        tradeState.mine = list;
        tradeNoteSales(list);
        if (marketContext.section === "trade") screenMarket();
        return list;
      }, () => []).then(list => { tradeState.polling = false; return list; });
    }

    function tradeStartPolling() {
      if (tradeState.pollStarted) return;
      tradeState.pollStarted = true;
      setTimeout(() => { try { tradePollMine(); } catch (_) { } }, 6000);
      setInterval(() => { try { if (!document.hidden) tradePollMine(); } catch (_) { } }, 90000);
    }

    function tradeSession() {
      try {
        return window.ggCloud && typeof window.ggCloud.session === "function" ? window.ggCloud.session() : null;
      } catch (_) { return null; }
    }

    function tradeRpc(name, body) {
      if (!tradeSession()) return Promise.reject(new Error("no_session"));
      if (!window.ggCloud || typeof window.ggCloud.rpc !== "function") return Promise.reject(new Error("no_cloud"));
      return window.ggCloud.rpc(name, body || {});
    }

    function tradePlayerOf(name) {
      try { return findPlayer(name) || null; } catch (_) { return null; }
    }

    function tradeErrorText(error) {
      const message = String(error && error.message || "");
      if (/unavailable/.test(message)) return "العرض ده اتشترى خلاص";
      if (/already_listed/.test(message)) return "الكارت معروض بالفعل في تريد";
      if (/no_session|no-session/.test(message)) return "سجّل الدخول الأول عشان تستخدم تريد";
      if (/bad_price|bad_player/.test(message)) return "بيانات العرض غير صالحة";
      return "مش قادر أوصل للتريد دلوقتي، جرّب تاني";
    }

    function ensureTradeStyle() {
      if (document.getElementById("gg-trade-style")) return;
      const style = document.createElement("style");
      style.id = "gg-trade-style";
      style.textContent = `
.trade-title{font-size:12.5px;font-weight:800;opacity:.72;margin:12px 2px 6px}
.trade-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:4px}
.trade-panel{padding-bottom:104px}
.trade-subtabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:2px 0 10px}
.trade-count{display:inline-block;min-width:16px;padding:0 4px;border-radius:8px;background:rgba(4,21,13,.22);font-size:11px;font-weight:900;line-height:16px;text-align:center}
.trade-timer{font-size:10px;font-weight:800;opacity:.78;white-space:nowrap}
.trade-status{font-size:10px;font-weight:800;text-align:center;color:var(--mu);margin-top:-4px}
.trade-row{display:flex;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--card);margin-bottom:8px}
.trade-row .trade-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.trade-row .trade-main b{font-size:13.5px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.trade-row .trade-main small{font-size:11.5px;opacity:.7}
.trade-row .trade-price{font-size:12.5px;font-weight:800;white-space:nowrap;color:var(--gold)}
.trade-empty{padding:14px 12px;text-align:center;font-size:12.5px;opacity:.72;border:1px dashed var(--line);border-radius:12px;margin-bottom:8px}
.gg-trade-price{width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:inherit;font-size:16px;font-weight:800;text-align:center;margin:8px 0}
.gg-trade-price.is-bad{border-color:#e05252;color:#e05252;box-shadow:0 0 0 2px rgba(224,82,82,.16)}
.gg-trade-price::-webkit-outer-spin-button,.gg-trade-price::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.gg-trade-price{-moz-appearance:textfield;appearance:textfield}`;
      document.head.appendChild(style);
    }

    function tradeRefresh(force) {
      ensureTradeStyle();
      if (!tradeSession()) {
        tradeState.open = [];
        tradeState.mine = [];
        tradeState.error = "";
        tradeState.loading = false;
        return Promise.resolve();
      }
      if (tradeState.loading) return Promise.resolve();
      if (!force && tradeState.loadedAt && Date.now() - tradeState.loadedAt < 15000) return Promise.resolve();
      tradeState.loading = true;
      tradeState.error = "";
      const openTask = tradeRpc("gg_trade_open").then(rows => {
        tradeState.open = Array.isArray(rows) ? rows.filter(row => row && row.id && row.player) : [];
      }, error => {
        tradeState.error = tradeErrorText(error);
        tradeState.open = [];
      });
      const mineTask = tradeRpc("gg_trade_mine").then(rows => {
        tradeState.mine = Array.isArray(rows) ? rows.filter(row => row && row.id && row.player) : [];
        tradeNoteSales(tradeState.mine);
      }, () => { tradeState.mine = []; });
      return Promise.all([openTask, mineTask]).then(() => {
        tradeState.loading = false;
        tradeState.loadedAt = Date.now();
        if (marketContext.section === "trade") screenMarket();
        return tradeClaimPayouts();
      });
    }

    /* فلوس البائع: السيرفر بيرجّع إجمالي اللي اتباع ولسه ماتستلمش ويقفله،
       واللعبة بتضيفه للرصيد مرة واحدة. */
    function tradeClaimPayouts() {
      if (!tradeSession()) return Promise.resolve(0);
      if (tradeState.claimAt && Date.now() - tradeState.claimAt < 60000) return Promise.resolve(0);
      tradeState.claimAt = Date.now();
      return tradeRpc("gg_trade_claim").then(total => {
        const amount = Math.floor(Number(total) || 0);
        if (!(amount > 0)) return 0;
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - amount) return 0;
        guestProgress.coins += amount;
        if (!saveGuestProgress()) { guestProgress.coins -= amount; return 0; }
        toast(`وصل لك ${formatCoins(amount)} 🪙 من بيع في تريد`);
        ggBell(`تريد: ${formatCoins(amount)} 🪙 دخلت رصيدك`);
        if (marketContext.section === "trade") screenMarket();
        return amount;
      }).catch(() => 0);
    }

    /* كارت تريد بشكل كارت النادي نفسه: وش الكارت، وتحته السعر والزرار. */
    function tradeCardHTML(row, mine) {
      const player = tradePlayerOf(row.player);
      const price = Math.floor(Number(row.price)) || 0;
      const id = esc(String(row.id));
      if (!player) {
        return `<div class="trade-row">
        <span class="trade-main"><b>${esc(row.player)}</b><small>كارت مش في الداتا</small></span>
        <span class="trade-price">${formatCoins(price)} 🪙</span>
        ${mine ? "" : `<button class="btn g sm" type="button" data-trade-buy="${id}">اشتري</button>`}
      </div>`;
      }
      /* الحالة القصيرة بس، عشان سطر السعر مايلفش في خانة ضيقة */
      const status = mine && row.status !== "open"
        ? row.status === "sold" ? "اتباع" : "اتلغى"
        : "";
      const timer = tradeTimerHTML(row);
      const action = mine
        ? row.status === "open"
          ? `<button class="btn g sm market-price" type="button" data-trade-cancel="${id}">إلغاء</button>`
          : ""
        : `<button class="btn g sm market-price" type="button" data-trade-buy="${id}">اشتري</button>`;
      return `<div class="market-item player-market-card" data-market-search-item>
        ${cardHTML(player, "market-player-card")}
        <small class="market-item-price">${formatCoins(price)} 🪙${timer ? ` ${timer}` : ""}</small>
        ${status ? `<small class="trade-status">${status}</small>` : ""}
        ${action}
      </div>`;
    }

    function tradePanelHTML() {
      ensureTradeStyle();
      tradeStartPolling();
      if (!tradeSession()) {
        return `<div class="trade-empty">سجّل الدخول الأول عشان تشوف عروض تريد وتنزّل عرضك.</div>`;
      }
      if (tradeState.loading && !tradeState.open.length && !tradeState.mine.length) {
        return `<div class="trade-empty">بنحمّل عروض تريد…</div>`;
      }
      const sub = tradeState.sub === "mine" ? "mine" : "players";
      const mineOpen = tradeState.mine.filter(row => row.status === "open").length;
      const cards = sub === "mine"
        ? tradeState.mine.map(row => tradeCardHTML(row, true)).join("")
        : tradeState.open.map(row => tradeCardHTML(row, false)).join("");
      const empty = sub === "mine"
        ? "لسه ماعرضتش كارت. افتح كارت لاعب في تشكيلتك أو في أضافي اللاعبين واضغط «اعرض في تريد»."
        : "مفيش عروض من لاعبين تانيين دلوقتي.";
      const tabs = `<div class="trade-subtabs" role="tablist">
        <button type="button" role="tab" aria-selected="${sub === "mine"}" class="market-main-tab ${sub === "mine" ? "active" : ""}" data-trade-sub="mine">عروضي${mineOpen ? ` <span class="trade-count">${mineOpen}</span>` : ""}</button>
        <button type="button" role="tab" aria-selected="${sub === "players"}" class="market-main-tab ${sub === "players" ? "active" : ""}" data-trade-sub="players">عروض اللاعبين${tradeState.open.length ? ` <span class="trade-count">${tradeState.open.length}</span>` : ""}</button>
      </div>`;
      return `<div class="trade-panel">${tradeState.error ? `<div class="trade-empty">${esc(tradeState.error)}</div>` : ""}
      ${tabs}
      ${cards ? `<div class="trade-grid">${cards}</div>` : `<div class="trade-empty">${empty}</div>`}</div>`;
    }

    function openTradeListDialog(player, onConfirm) {
      ensureTradeStyle();
      if (!tradeSession()) return toast("سجّل الدخول الأول عشان تستخدم تريد");
      const band = tradeBand(player);
      if (!band) return toast("سعر الكارت غير متاح");
      document.getElementById("gg-trade-dialog")?.remove();
      const overlay = document.createElement("div");
      overlay.id = "gg-trade-dialog";
      overlay.className = "pick-overlay sale-overlay";
      overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true" aria-labelledby="gg-trade-list-title">
        <div class="pick-dialog-title" id="gg-trade-list-title">اعرض ${esc(player.n)} في تريد</div>
        <p class="note">اكتب السعر اللي عايزه بالكوينز. لو السعر بعيد عن قيمة الكارت، الخانة بتحمر والعرض بيترفض.</p>
        <input class="gg-trade-price" id="gg-trade-price" type="number" inputmode="numeric" min="1" step="1000" dir="ltr" placeholder="السعر" aria-label="سعر العرض">
        <div class="pick-actions">
          <button class="btn" type="button" id="gg-trade-list-ok" disabled>اعرض في تريد</button>
          <button class="btn g" type="button" id="gg-trade-list-cancel">إلغاء</button>
        </div>
      </div>`;
      document.body.appendChild(overlay);
      const input = overlay.querySelector("#gg-trade-price");
      const ok = overlay.querySelector("#gg-trade-list-ok");
      const close = () => overlay.remove();
      const sync = () => {
        const raw = input.value.trim();
        const value = Math.floor(Number(raw));
        const valid = raw !== "" && Number.isSafeInteger(value) && tradePriceAllowed(player, value);
        input.classList.toggle("is-bad", raw !== "" && !valid);
        ok.disabled = !valid;
      };
      input.oninput = sync;
      sync();
      ok.onclick = () => {
        const value = Math.floor(Number(input.value.trim()));
        if (!Number.isSafeInteger(value) || !tradePriceAllowed(player, value)) return;
        close();
        onConfirm(value);
      };
      overlay.querySelector("#gg-trade-list-cancel").onclick = close;
      overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
      input.focus();
    }

    /* الكارت بيخرج من التشكيلة/الأضافي وقت العرض، ولو السيرفر رفض العرض بيرجع زي ما كان. */
    function applyTradeList(player, price, source) {
      if (tradeState.busy) return;
      const previous = snapshotClubProgress();
      const storeBefore = loadClubStore();
      let removed = false;
      if (source.kind === "store") {
        if (!storeBefore.includes(player.n)) return toast("الكارت مش في أضافي اللاعبين");
        removed = saveClubStore(removeOneClubStoreCopy(storeBefore, player.n));
      } else {
        const club = guestProgress.club;
        const key = source.area === "starter" ? "starters" : "bench";
        if (!club || !club.confirmed) return toast("لا يمكن العرض قبل تأكيد التشكيلة");
        if (!club[key] || club[key][source.index] !== player.n) return toast("اللاعب لم يعد في هذا المكان");
        club[key][source.index] = null;
        delete club.assetCosts.players[player.n];
        selectedSquadSlot = null;
        removed = commitClubProgress(previous);
      }
      if (!removed) {
        saveClubStore(storeBefore);
        restoreClubProgress(previous);
        return toast("مش قادر أسجّل العرض");
      }
      tradeState.busy = true;
      tradeRpc("gg_trade_list", { p_player: player.n, p_price: price }).then(() => {
        tradeState.busy = false;
        toast(`الكارت معروض في تريد · ${formatCoins(price)} 🪙`);
        ggBell(`تريد: عرضت ${player.n} · ${formatCoins(price)} 🪙`);
        marketContext.section = "trade";
        marketContext.target = null;
        tradeState.sub = "mine";
        tradeState.loadedAt = 0;
        screenMarket();
      }).catch(error => {
        tradeState.busy = false;
        saveClubStore(storeBefore);
        restoreClubProgress(previous);
        toast(tradeErrorText(error));
      });
    }

    function tradeBuy(listing) {
      if (!listing || tradeState.busy) return;
      if (!guestProgress.club) return toast("اختار تشكيلتك الأول");
      const player = tradePlayerOf(listing.player);
      if (!player) return toast("الكارت ده مش موجود في اللعبة");
      const price = Math.floor(Number(listing.price));
      if (!(price > 0)) return toast("سعر العرض غير صالح");
      if (guestProgress.coins < price) return toast("رصيد الكوينز غير كافٍ");
      openCenteredCardDialog({
        title: `شراء ${esc(player.n)} من تريد`,
        cardMarkup: cardHTML(player, "market-player-card"),
        note: `السعر ${formatCoins(price)} 🪙 · الكارت بيتضاف لنادي`,
        buttons: [{
          act: "trade-buy",
          html: `<button class="btn w" type="button" data-dialog-act="trade-buy">اشتري · ${formatCoins(price)} 🪙</button>`,
          run: () => applyTradeBuy(listing, player, price)
        }]
      });
    }

    function applyTradeBuy(listing, player, price) {
      if (tradeState.busy) return;
      const previous = snapshotClubProgress();
      const storeBefore = loadClubStore();
      guestProgress.coins -= price;
      if (!addToClubStore(player) || !commitClubProgress(previous)) {
        saveClubStore(storeBefore);
        restoreClubProgress(previous);
        return toast("مش قادر أحفظ الكارت");
      }
      tradeState.busy = true;
      tradeRpc("gg_trade_buy", { p_id: listing.id }).then(() => {
        tradeState.busy = false;
        toast(`اشتريت ${player.n} من تريد · ${formatCoins(price)} 🪙`);
        ggBell(`تريد: اشتريت ${player.n} · ${formatCoins(price)} 🪙`);
        tradeState.loadedAt = 0;
        screenMarket();
        tradeRefresh(true);
      }).catch(error => {
        tradeState.busy = false;
        saveClubStore(storeBefore);
        restoreClubProgress(previous);
        toast(tradeErrorText(error));
        tradeState.loadedAt = 0;
        tradeRefresh(true);
      });
    }

    function tradeCancel(listing) {
      if (!listing || tradeState.busy) return;
      const player = tradePlayerOf(listing.player);
      tradeState.busy = true;
      tradeRpc("gg_trade_cancel", { p_id: listing.id }).then(result => {
        tradeState.busy = false;
        const cancelled = String(result || "").replace(/"/g, "") === "cancelled";
        if (!cancelled) {
          toast("العرض مش متاح للإلغاء");
        } else if (player && addToClubStore(player)) {
          toast(`رجّعت ${player.n} لأضافي اللاعبين`);
        } else {
          toast("تم إلغاء العرض");
        }
        tradeState.loadedAt = 0;
        screenMarket();
        tradeRefresh(true);
      }).catch(error => {
        tradeState.busy = false;
        toast(tradeErrorText(error));
      });
    }


    function buyMarketPlayer(player) {
      const club = guestProgress.club;
      if (!Number.isSafeInteger(player.price) || player.price <= 0) return toast("سعر اللاعب محتاج تحديد");
      const target = marketContext.target;
      const replaceName = target && target.kind === "player" && target.replaceName || null;
      const activeCopy = club && clubHasOtherVersion(club, player, replaceName);
      const sameCardTarget = !!replaceName && replaceName === player.n;
      const forceToStore = !!(activeCopy || sameCardTarget);
      const slot = forceToStore ? null : findPlayerSlot(player, target);
      /* التشكيلة كاملة: الشراء بيتحفظ في أضافي اللاعبين بدل ما يترفض */
      if (forceToStore || (!slot && !target)) {
        if (!club) return toast("اختار تشكيلتك الأول");
        const pendingCosts = club.confirmed ? 0 : clubSetupCostBreakdown(club).total;
        const available = club.confirmed ? guestProgress.coins : guestProgress.coins - pendingCosts;
        if (!Number.isSafeInteger(available) || available < player.price) return toast("رصيد الكوينز غير كافٍ لشراء اللاعب");
        const previous = snapshotClubProgress();
        const storeBefore = loadClubStore();
        guestProgress.coins = available - player.price;
        if (!addToClubStore(player)) { restoreClubProgress(previous); saveClubStore(storeBefore); return; }
        if (!commitClubProgress(previous)) { saveClubStore(storeBefore); return; }
        ggBell(`شراء من السوق: ${player.n} · ${formatCoins(player.price)} 🪙`);
        toast(`${forceToStore ? "اشتريت نسخة إضافية" : "اتحفظ"} ${player.n} في أضافي اللاعبين · ${formatCoins(player.price)} 🪙`);
        if (target) screenMyTeam();
        else screenMarket();
        return;
      }
      if (!slot) return toast("مفيش مكان متاح للاعب في تشكيلتك");
      const oldName = target && target.replaceName;
      const oldCost = oldName && club.assetCosts.players[oldName];
      if (oldName && (!Number.isSafeInteger(oldCost) || oldCost < 0 ||
        club[target.area === "starter" ? "starters" : "bench"][target.index] !== oldName)) {
        return toast("اللاعب المحدد للتبديل لم يعد في مكانه");
      }
      const pendingCosts = club.confirmed ? 0 : clubSetupCostBreakdown(club).total;
      const available = club.confirmed
        ? guestProgress.coins + (oldCost || 0)
        : guestProgress.coins - (pendingCosts - (oldCost || 0));
      if (!Number.isSafeInteger(available) || available < player.price) {
        return toast(oldName ? "رصيد الكوينز غير كافٍ لتبديل اللاعب" : "رصيد الكوينز غير كافٍ لشراء اللاعب");
      }
      const previous = snapshotClubProgress();
      let swapDifference = null;
      if (club.confirmed) {
        const nextCoins = available - player.price;
        if (!Number.isSafeInteger(nextCoins)) return toast("رصيد الكوينز غير صالح");
        guestProgress.coins = nextCoins;
      }
      if (oldName) swapDifference = player.price - oldCost;
      if (oldName) delete club.assetCosts.players[oldName];
      club[slot.key][slot.index] = player.n;
      club.assetCosts.players[player.n] = player.price;
      if (slot.key === "bench") showBench = true;
      if (!commitClubProgress(previous)) return screenMarket();
      toast(oldName
        ? !club.confirmed ? "تم تبديل اللاعب مجانًا قبل التأكيد"
          : swapDifference < 0
            ? `تم تبديل اللاعب · استرداد ${formatCoins(-swapDifference)} 🪙`
            : `تم تبديل اللاعب · خصم ${formatCoins(swapDifference)} 🪙`
        : club.confirmed
          ? `تم شراء ${player.n} · ${formatCoins(player.price)} 🪙`
          : `تمت إضافة ${player.n} · السعر عند التأكيد ${formatCoins(player.price)} 🪙`);
      ggBell(oldName ? `تبديل من السوق: ${player.n} بدل ${oldName}` : `شراء من السوق: ${player.n} · ${formatCoins(player.price)} 🪙`);
      screenMyTeam();
    }

    function buyMarketCoach(coach) {
      const club = guestProgress.club;
      const price = coachPrice(coach);
      if (!club) return toast("اختار تشكيلتك الأول");
      if (!Number.isSafeInteger(price) || price <= 0) return toast("سعر المدرب محتاج تحديد");
      const target = marketContext.target;
      const oldName = target && target.replaceName;
      const oldCost = oldName ? club.assetCosts.coaches[oldName] : 0;
      let swapDifference = null;
      if (oldName) {
        if (!club.coaches.includes(oldName) || !Number.isSafeInteger(oldCost) || oldCost < 0) {
          return toast("المدرب المحدد للتبديل لم يعد في تشكيلتك");
        }
        if (club.coaches.includes(coach.n)) return toast("المدرب موجود بالفعل في مجموعتك");
        swapDifference = price - oldCost;
        if (club.confirmed) {
          const available = guestProgress.coins + oldCost;
          if (!Number.isSafeInteger(available) || available < price) {
            return toast("رصيد الكوينز غير كافٍ لتبديل المدرب");
          }
        }
      } else {
        if (club.coaches.includes(coach.n)) return toast("المدرب مملوك بالفعل");
        if (club.confirmed && guestProgress.coins < price) return toast("رصيد الكوينز غير كافٍ");
      }
      const previous = snapshotClubProgress();
      if (club.confirmed) guestProgress.coins += oldCost - price;
      if (oldName) {
        club.coaches = club.coaches.filter(name => name !== oldName);
        delete club.assetCosts.coaches[oldName];
      }
      club.coaches.push(coach.n);
      club.assetCosts.coaches[coach.n] = price;
      if (oldName || !club.coach) club.coach = coach.n;
      if (!commitClubProgress(previous)) return screenMarket();
      toast(oldName
        ? !club.confirmed ? "تم تبديل المدرب مجانًا قبل التأكيد"
          : swapDifference < 0
            ? `تم تبديل المدرب · استرداد ${formatCoins(-swapDifference)} 🪙`
            : `تم تبديل المدرب · خصم ${formatCoins(swapDifference)} 🪙`
        : club.confirmed
          ? `تم شراء ${coach.n} · ${formatCoins(price)} 🪙`
          : `تمت إضافة ${coach.n} · السعر عند التأكيد ${formatCoins(price)} 🪙`);
      ggBell(oldName ? `تبديل مدرب: ${coach.n} بدل ${oldName}` : `شراء مدرب: ${coach.n} · ${formatCoins(price)} 🪙`);
      if (marketContext.returnTo === "coaches") screenClubCoaches();
      else screenMyTeam();
    }

    function buyMarketFormation(formation) {
      const club = guestProgress.club;
      if (!club) return toast("اختار تشكيلتك الأول");
      if (!FORMATIONS.some(item => item.id === formation.id)) return toast("التشكيلة غير متاحة");
      if (club.ownedFormations.includes(formation.id)) return toast("التشكيلة مملوكة بالفعل");
      if (club.confirmed) {
        if (guestProgress.coins < FORMATION_PRICE) return toast("رصيد الكوينز غير كافٍ");
      }
      const previous = snapshotClubProgress();
      if (club.confirmed) guestProgress.coins -= FORMATION_PRICE;
      club.ownedFormations.push(formation.id);
      club.assetCosts.formations[formation.id] = FORMATION_PRICE;
      if (!commitClubProgress(previous)) return screenMarket();
      toast(club.confirmed
        ? `تم شراء تشكيلة ${formation.id} · ${formatCoins(FORMATION_PRICE)} 🪙`
        : `تمت إضافة تشكيلة ${formation.id} · السعر عند التأكيد ${formatCoins(FORMATION_PRICE)} 🪙`);
      ggBell(`شراء تشكيلة ${formation.id} · ${formatCoins(FORMATION_PRICE)} 🪙`);
      screenMyTeam();
    }

    function screenMarket() {
      _origPush(screenMarket);
      const { target, returnTo } = marketContext;
      /* تريد بيظهر بس في دخول السوق من التاب بار، مش وقت اختيار لاعب لخانة. */
      const isTrade = !target && marketContext.section === "trade";
      const position = target && target.kind === "coach" ? "COACH" : marketContext.position;
      const isCoachMarket = position === "COACH";
      const isFormationMarket = position === "FORMATION";
      /* التبويبات الرئيسية تعرض اللاعبين والمدربين والتشكيلات وباكات التقييم */
      const isBagsMarket = !target && position === "BAGS";
      const isPacksMarket = !target && (position === "PACKS" || position === "BAGS");
      const listPosition = position === "PLAYERS" ? "ALL" : position;
      const pendingClubCost = guestProgress.club && !guestProgress.club.confirmed
        ? clubSetupCostBreakdown(guestProgress.club).total
        : 0;
      /* Managers are listed best first so the elite names lead the market. */
      const items = isPacksMarket ? [] : isCoachMarket
        ? COACHES.slice().sort((a, b) => b.r - a.r || a.price - b.price)
        : isFormationMarket ? FORMATIONS :
          P.filter(player => marketPositionMatches(player, listPosition, marketContext.roles, target))
            .sort((a, b) => {
              if (marketContext.priceSort) {
                const pa = Number.isSafeInteger(a.price) && a.price > 0 ? a.price : null;
                const pb = Number.isSafeInteger(b.price) && b.price > 0 ? b.price : null;
                if (pa === null && pb === null) return b.r - a.r || a.n.localeCompare(b.n);
                if (pa === null) return 1;
                if (pb === null) return -1;
                return (marketContext.priceSort === "asc" ? pa - pb : pb - pa) || b.r - a.r || a.n.localeCompare(b.n);
              }
              if (marketContext.ratingSort === "asc") return a.r - b.r || a.n.localeCompare(b.n);
              return b.r - a.r || a.n.localeCompare(b.n);
            });
      const roleFilters = MARKET_ROLE_FILTERS;
      const supportsPlayerFilters = !isPacksMarket && !isCoachMarket && !isFormationMarket;
      const filterCount = supportsPlayerFilters
        ? marketContext.roles.length + (marketContext.ratingSort || marketContext.priceSort ? 1 : 0)
        : 0;
      const categoryOptions = [["PLAYERS", "لاعبون"], ["COACH", "مدربون"], ["FORMATION", "تشكيلات"], ["BAGS", "🃏 باكات"]];
      if (!document.getElementById("gg-market-tabs-style")) {
        const tabStyle = document.createElement("style");
        tabStyle.id = "gg-market-tabs-style";
        tabStyle.textContent = `.market-main-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:10px 0 2px}
.market-main-tab{appearance:none;-webkit-appearance:none;position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:42px;padding:8px 6px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .12s ease}
.market-main-tab.is-main{grid-column:1/-1;min-height:46px;font-size:14px;background:var(--card2);border-color:rgba(46,224,138,.28)}
.market-main-tab:active{transform:scale(.98)}
.market-main-tab.active{background:var(--ac);color:#04150d;border-color:transparent;box-shadow:0 6px 16px rgba(46,224,138,.2)}`;
        document.head.appendChild(tabStyle);
      }
      /* الكوينز جنب كلمة السوق في نفس السطر: بادج صغير بدل الشريط العريض اللي كان تحت الهيدر */
      if (!document.getElementById("gg-market-hdr-style")) {
        const hdrStyle = document.createElement("style");
        hdrStyle.id = "gg-market-hdr-style";
        hdrStyle.textContent = `.market-section-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:10px 0 2px}
.hdr.market-hdr{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px}
.market-hdr .l{justify-self:start;min-width:0}
.market-hdr .market-hdr-back{justify-self:end}
.wallet-badge.market-head-wallet{justify-self:center;display:inline-flex;align-items:center;gap:6px;min-height:0;padding:6px 13px;border-radius:999px;border:1px solid rgba(245,196,81,.34);background:rgba(245,196,81,.12);color:var(--gold);font-size:15.5px;font-weight:900;line-height:1;white-space:nowrap}
.market-head-wallet .gg-wallet-plus{font-size:12px;font-weight:900;color:#04150d;background:var(--ac);border-radius:999px;padding:2px 6px;margin-inline-start:2px}`;
        document.head.appendChild(hdrStyle);
      }
      const activeTab = position === "ALL" ? "PLAYERS" : position;
      /* زرار اللاعبين بالعرض في أول صف، وباقي الأقسام في صف واحد */
      const marketTabs = `<div class="market-main-tabs" role="tablist">${categoryOptions.map(([value,label]) => `<button type="button" role="tab" aria-selected="${activeTab === value}" class="market-main-tab ${value === "PLAYERS" ? "is-main" : ""} ${activeTab === value ? "active" : ""}" data-market-category="${value}">${label}</button>`).join("")}</div>`;
      const marketFilterControls = isTrade ? "" : `<div class="market-filter-wrap"><div class="market-actions">
        ${isPacksMarket ? "" : `<button type="button" class="market-filter-toggle" id="market-filter-toggle" aria-expanded="${marketContext.filtersOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16l-6.5 7.2V19l-3 1v-7.8L4 5z"/></svg><span>تصفية السوق</span>${filterCount ? `<span class="market-filter-count">${filterCount}</span>` : ""}</button>`}${isPacksMarket ? "" : `<button type="button" class="market-search-toggle" id="market-search-toggle" aria-label="بحث" title="بحث" aria-expanded="${marketContext.searchOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 5 5"></path></svg></button>`}</div>${marketTabs}<div class="market-search-box" ${marketContext.searchOpen ? "" : "hidden"}><input class="market-search" id="market-search" type="search" dir="auto" placeholder="ابحث بالاسم..." aria-label="بحث في السوق" autocomplete="off" value="${esc(marketContext.query)}"></div><div class="market-filter-panel" ${marketContext.filtersOpen ? "" : "hidden"}>
          <div class="market-filter-fields">
            ${isPacksMarket || isCoachMarket || isFormationMarket ? "" : `<div class="market-sort-choices" aria-label="ترتيب اللاعبين"><button type="button" class="market-position-choice ${marketContext.ratingSort === "desc" ? "active" : ""}" data-market-sort-rating="desc" aria-pressed="${marketContext.ratingSort === "desc"}">الأعلى تقييمًا</button><button type="button" class="market-position-choice ${marketContext.ratingSort === "asc" ? "active" : ""}" data-market-sort-rating="asc" aria-pressed="${marketContext.ratingSort === "asc"}">الأقل تقييمًا</button><button type="button" class="market-position-choice ${marketContext.priceSort === "asc" ? "active" : ""}" data-market-sort-price="asc" aria-pressed="${marketContext.priceSort === "asc"}">الأرخص سعرًا</button><button type="button" class="market-position-choice ${marketContext.priceSort === "desc" ? "active" : ""}" data-market-sort-price="desc" aria-pressed="${marketContext.priceSort === "desc"}">الأغلى سعرًا</button></div>`}
          </div>
          ${!isPacksMarket && !isCoachMarket && !isFormationMarket ? `<div class="market-position-choices" aria-label="اختيار المراكز">${roleFilters.map(([role,label,title]) => `<button type="button" class="market-position-choice ${marketContext.roles.includes(role) ? "active" : ""}" data-market-role="${role}" title="${title}" aria-pressed="${marketContext.roles.includes(role)}">${label}</button>`).join("")}</div>` : ""}
          ${filterCount ? `<button type="button" class="market-filter-clear" id="clear-market-filters">مسح التحديدات</button>` : ""}
        </div></div>`;      const marketItems = isTrade ? tradePanelHTML() : isBagsMarket ? SlotPacks.renderBags() : isPacksMarket ? SlotPacks.render() : isCoachMarket
        ? items.map(coach => {
          const price = coachPrice(coach);
          const owned = guestProgress.club && guestProgress.club.coaches.includes(coach.n);
          const hasPrice = Number.isSafeInteger(price) && price > 0;
          const replacing = target && target.replaceName;
          const refund = replacing && guestProgress.club
            ? guestProgress.club.assetCosts.coaches[target.replaceName] || 0
            : 0;
          const available = guestProgress.coins + refund;
          const canAfford = !guestProgress.club || !guestProgress.club.confirmed ||
            Number.isSafeInteger(available) && available >= price;
          const label = owned ? "مملوك" : !guestProgress.club ? "اختار تشكيلتك" :
            !hasPrice ? "مقترح" : !canAfford ? "رصيد غير كافٍ" :
              replacing ? "تبديل" : guestProgress.club.confirmed ? "شراء" : "إضافة";
          const difference = price - refund;
          const priceText = hasPrice
            ? `السعر ${formatCoins(price)}${replacing ? ` · ${difference < 0 ? `استرداد ${formatCoins(-difference)}` : `فرق ${formatCoins(difference)}`}` : ""}`
            : `بدون سعر حاليًا · المقترح ${formatCoins(coach.suggestedPrice)}`;
          return `<div class="market-item player-market-card coach-market-card" data-market-search-item>
            ${coachCardHTML(coach, "market-coach-card")}
            <small class="market-item-price">${priceText}</small>
            <button class="btn g sm market-price ${owned ? "owned" : ""}" data-buy-coach="${COACHES.indexOf(coach)}" ${guestProgress.club && (owned || !hasPrice || !canAfford) ? "disabled" : ""}>${label}</button>
          </div>`;
        }).join("")
        : isFormationMarket
          ? items.map(formation => {
            const owned = guestProgress.club && guestProgress.club.ownedFormations.includes(formation.id);
            const active = guestProgress.club && guestProgress.club.formation === formation.id;
            const canAfford = !guestProgress.club || !guestProgress.club.confirmed ||
              guestProgress.coins >= FORMATION_PRICE;
            const label = active ? "الخطة الحالية" : owned ? "مملوكة" :
              !guestProgress.club ? "اختار تشكيلتك" : !canAfford ? "رصيد غير كافٍ" :
                `${guestProgress.club.confirmed ? "شراء" : "إضافة"} · ${formatCoins(FORMATION_PRICE)} 🪙`;
            return `<div class="market-item" data-market-search-item>
              <div class="market-item-info">${formationThumbHTML(formation)}<b dir="ltr">${formation.id}</b><small>السعر ${formatCoins(FORMATION_PRICE)} 🪙</small></div>
              <button class="btn g sm market-price ${owned ? "owned" : ""}" data-buy-formation="${FORMATIONS.indexOf(formation)}"
                ${guestProgress.club && (active || owned || !canAfford) ? "disabled" : ""}>${label}</button>
            </div>`;
          }).join("")
          : items.map(player => {
            const replacingPlayer = target && target.kind === "player" && target.replaceName;
            const sameCardTarget = !!replacingPlayer && target.replaceName === player.n;
            const activeCopy = !!guestProgress.club &&
              clubHasOtherVersion(guestProgress.club, player, replacingPlayer ? target.replaceName : null);
            const forceToStore = activeCopy || sameCardTarget;
            const slot = forceToStore ? null : findPlayerSlot(player, target);
            const hasPrice = Number.isSafeInteger(player.price) && player.price > 0;
            const replacing = replacingPlayer;
            const refund = replacing && guestProgress.club
              ? guestProgress.club.assetCosts.players[target.replaceName] || 0
              : 0;
            const available = guestProgress.club && guestProgress.club.confirmed
              ? guestProgress.coins + refund
              : guestProgress.coins - (pendingClubCost - refund);
            const canAfford = !guestProgress.club || Number.isSafeInteger(available) && available >= player.price;
            const difference = player.price - refund;
            /* The price already sits above the button, so the action label stays short
               enough for the narrow grid column. */
            const label = !guestProgress.club ? "اختار تشكيلتك" :
                !hasPrice ? "مقترح" :
                  !canAfford ? "رصيد غير كافٍ" :
                    forceToStore ? "شراء نسخة" : !slot ? "للأضافي" :
                      `${replacing ? "تبديل" : guestProgress.club.confirmed ? "شراء" : "اختيار"}`;
            const actionAttribute = `data-buy-player="${P.indexOf(player)}"`;
            const disabled = guestProgress.club && (!hasPrice || !canAfford) ? "disabled" : "";
            return `<div class="market-item player-market-card" data-market-search-item data-market-player data-market-rating="${player.r}" data-market-price="${hasPrice ? player.price : ""}">
            ${cardHTML(player, "market-player-card")}
            <small class="market-item-price">${hasPrice
                ? `السعر ${formatCoins(player.price)} 🪙${replacing ? ` · ${difference < 0 ? `استرداد ${formatCoins(-difference)}` : `الفرق ${formatCoins(difference)}`}` : ""}`
                : `السعر غير متاح · المقترح ${formatCoins(player.suggestedPrice)} 🪙`}</small>
            <button class="btn g sm market-price" ${actionAttribute} ${disabled}>${label}</button>
          </div>`;
          }).join("");
      app.innerHTML = `
  <div class="market-sticky">
  <div class="hdr market-hdr"><div class="l"><span class="pos">السوق</span><span class="cnt">${isTrade ? "تريد" : isBagsMarket ? "الباكات" : isPacksMarket ? "الحزم" : isCoachMarket ? "المدربين" : isFormationMarket ? "التشكيلات" : "اللاعبين"}</span></div>
  <button class="wallet-badge gg-wallet-topup market-head-wallet" id="market-wallet" type="button" aria-label="رصيدك ${formatCoins(guestProgress.coins)} كوينز · شحن الكوينز">🪙 <b>${formatCoins(guestProgress.coins)}</b><span class="gg-wallet-plus">+</span></button>
  <button class="btn g sm market-hdr-back" id="bk">رجوع</button></div>
  ${target ? "" : `<div class="market-section-tabs" role="tablist">
    <button type="button" role="tab" aria-selected="${!isTrade}" class="market-main-tab ${!isTrade ? "active" : ""}" data-market-section="shop">السوق</button>
    <button type="button" role="tab" aria-selected="${isTrade}" class="market-main-tab ${isTrade ? "active" : ""}" data-market-section="trade">تريد</button>
  </div>`}
  ${marketFilterControls}
  </div>
  ${!isTrade && !guestProgress.club && !isPacksMarket ? `<div class="market-club-prompt">
    <p>اختار خطتك الأول عشان تقدر تضيف لاعبين ومدربين وتشكيلات من السوق.</p>
    <button class="btn w" id="market-create-club" type="button">ابدأ باختيار تشكيلتك</button>
  </div>` : ""}
  <div class="market-list ${!isTrade && !isPacksMarket && !isFormationMarket ? "player-grid" : ""}" id="market-list">
    ${marketItems
          ? marketItems
          : `<div class="rows" data-market-empty><div class="row"><span class="n">مفيش عناصر متاحة في القسم ده.</span></div></div>`}
    <div class="rows market-search-empty" id="market-search-empty" hidden><div class="row"><span class="n">مفيش نتائج مطابقة للبحث.</span></div></div>
  </div>`;
      $("bk").onclick = returnTo === "coaches" ? screenClubCoaches :
        returnTo === "team" ? screenMyTeam : screenHome;
      const createClub = $("market-create-club");
      if (createClub) createClub.onclick = screenClubFormations;
      const marketWallet = $("market-wallet");
      if (marketWallet) marketWallet.onclick = () => { if (typeof window.screenTopup === "function") window.screenTopup(); };
      const marketSearch = $("market-search");
      const applyMarketSearch = () => {
        const query = marketSearch ? marketSearch.value.trim().toLocaleLowerCase() : "";
        if (marketSearch) marketContext.query = marketSearch.value;
        let hasMatch = false;
        app.querySelectorAll("[data-market-search-item]").forEach(item => {
          const matches = !query || item.textContent.toLocaleLowerCase().includes(query);
          item.hidden = !matches; if (matches) hasMatch = true;
        });
        const emptyMarket = app.querySelector("[data-market-empty]");
        if (emptyMarket) emptyMarket.hidden = !!query;
        const emptySearch = $("market-search-empty"); if (emptySearch) emptySearch.hidden = !query || hasMatch;
      };
      if (marketSearch) marketSearch.oninput = applyMarketSearch;
      applyMarketSearch();
      const toggle = $("market-filter-toggle"); if (toggle) toggle.onclick = () => { marketContext.filtersOpen = !marketContext.filtersOpen; screenMarket(); };
      const searchToggle = $("market-search-toggle"); if (searchToggle) searchToggle.onclick = () => { marketContext.searchOpen = !marketContext.searchOpen; screenMarket(); if (marketContext.searchOpen) $("market-search").focus(); };
      app.querySelectorAll("[data-market-category]").forEach(button => button.onclick = () => {
        marketContext.position = button.dataset.marketCategory;
        marketContext.target = null;
        marketContext.roles = [];
        marketContext.ratingSort = "";
        marketContext.priceSort = "";
        screenMarket();
      });
      app.querySelectorAll("[data-market-role]").forEach(button => button.onclick = () => {
        const role = button.dataset.marketRole;
        marketContext.roles = marketContext.roles.includes(role) ? marketContext.roles.filter(value => value !== role) : [...marketContext.roles, role];
        screenMarket();
      });
      app.querySelectorAll("[data-market-sort-rating]").forEach(button => button.onclick = () => {
        marketContext.ratingSort = marketContext.ratingSort === button.dataset.marketSortRating ? "" : button.dataset.marketSortRating;
        marketContext.priceSort = "";
        screenMarket();
      });
      app.querySelectorAll("[data-market-sort-price]").forEach(button => button.onclick = () => {
        marketContext.priceSort = marketContext.priceSort === button.dataset.marketSortPrice ? "" : button.dataset.marketSortPrice;
        marketContext.ratingSort = "";
        screenMarket();
      });
      const clearFilters = $("clear-market-filters"); if (clearFilters) clearFilters.onclick = () => { Object.assign(marketContext,{roles:[],ratingSort:"",priceSort:""}); screenMarket(); };
      app.querySelectorAll("[data-buy-player]").forEach(button => {
        button.onclick = () => guestProgress.club
          ? buyMarketPlayer(P[Number(button.dataset.buyPlayer)])
          : screenClubFormations();
      });
      app.querySelectorAll("[data-buy-coach]").forEach(button => {
        button.onclick = () => guestProgress.club
          ? buyMarketCoach(COACHES[Number(button.dataset.buyCoach)])
          : screenClubFormations();
      });
      app.querySelectorAll("[data-buy-formation]").forEach(button => {
        button.onclick = () => guestProgress.club
          ? buyMarketFormation(FORMATIONS[Number(button.dataset.buyFormation)])
          : screenClubFormations();
      });
      app.querySelectorAll("[data-market-section]").forEach(button => button.onclick = () => {
        const next = button.dataset.marketSection === "trade" ? "trade" : "shop";
        if ((marketContext.section === "trade" ? "trade" : "shop") === next) return;
        marketContext.section = next;
        if (next === "trade") tradeState.loadedAt = 0;
        screenMarket();
      });
      if (isTrade) {
        ensureTradeStyle();
        app.querySelectorAll("[data-trade-buy]").forEach(button => {
          button.onclick = () => tradeBuy(tradeState.open.find(row => String(row.id) === button.dataset.tradeBuy));
        });
        app.querySelectorAll("[data-trade-cancel]").forEach(button => {
          button.onclick = () => tradeCancel(tradeState.mine.find(row => String(row.id) === button.dataset.tradeCancel));
        });
        app.querySelectorAll("[data-trade-sub]").forEach(button => {
          button.onclick = () => {
            const next = button.dataset.tradeSub === "mine" ? "mine" : "players";
            if ((tradeState.sub === "mine" ? "mine" : "players") === next) return;
            tradeState.sub = next;
            screenMarket();
          };
        });
        tradeTimersStart();
        tradeRefresh();
      }
      if (isPacksMarket) SlotPacks.bind();
    }

    function screenHow() {
      _origPush(screenHow);
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">إزاي تلعب</span><span class="cnt">من أول ما تفتح لحد البطولة</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="rows rows-text">
    <div class="row"><span class="n">١. كوّن تشكيلتك أو العب دريفت</span></div>
    <div class="row"><span class="n">«تشكيلتي»: اختار خطة و11 لاعب أساسي و4 بدلاء ومدرب. أو «دريفت الكروت»: كل مركز فيه 4 كروت مقلوبة، تختار واحد وتقدر تغيّر مرة واحدة، والخصم بيختار كمان.</span></div>
    <div class="row"><span class="n">٢. العب</span></div>
    <div class="row"><span class="n">مباريات تشكيلتي بفريقك ومدربك، أو دريفت ضد الكمبيوتر، أو غرفة مع صاحبك، أو أونلاين.</span></div>
    <div class="row"><span class="n">٣. النتيجة</span></div>
    <div class="row"><span class="n">تقييم فريقك ومدربك بيحدد فرصك في الفوز، لكن المباراة بتتحسم على الملعب: التعادل أو الخسارة واردين حتى لو فريقك الأقوى.</span></div>
    <div class="row"><span class="n">٤. صندوق الهدايا 🎁</span></div>
    <div class="row"><span class="n">من علامة الهدية في الرئيسية: هدية اليوم، وأول فتحتين مجانيتين لحزم البطولات، وهدايا البداية (4 حزم). استلم الهدية واكشف فئتها من هنا الأول.</span></div>
    <div class="row"><span class="n">٥. افتح الحزم</span></div>
    <div class="row"><span class="n">بعد الاستلام، افتح الحزمة من زرار «حزم» في الرئيسية أو من تبويب الحزم في السوق. الحزمة بتطلعلك لاعبين في مركزها على قد تشكيلتك، وبيتضافوا لتشكيلتك أو لأضافي النادي.</span></div>
    <div class="row"><span class="n">٦. البطولات 🏆</span></div>
    <div class="row"><span class="n">«الأحداث والبطولات»: بطولة إقصائية من 3 جولات ضد الكمبيوتر. الفوز بالنهائي بيديك هدية حزمة في صندوق الهدايا.</span></div>
    <div class="row"><span class="n">٧. السوق</span></div>
    <div class="row"><span class="n">اشتري لاعبين ومدربين وتشكيلات بالكوينز، وتخلى عن أي كارت مش محتاجه. الكارت اللي تشتريه بيتحفظ في أضافي النادي لو التشكيلة كاملة.</span></div>
  </div>
  <button class="btn w mt" id="go">يلا نبدأ</button>`;
      $("bk").onclick = screenHome;
      $("go").onclick = screenModes;
    }

