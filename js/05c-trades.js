/* ================= TRADES · js/05c-trades.js ================= */
/* تريد · سوق اللاعبين بين المستخدمين: عرض اللاعب، الشراء، الإلغاء، والمطالبة بالأرباح.
   اتقسم من 05c-market.js بالحرف زي ما هو. بيتحمّل قبل 05c-market عشان الشاشة بتستخدم
   tradePanelHTML و tradeBuy و tradeCancel و tradeTimersStart و tradeRefresh. */
    /* ================= تريد · سوق اللاعبين بين المستخدمين ================= */
    /* العرض بيتسجل على السيرفر، والشراء بيتقفل عند السيرفر في خطوة واحدة عشان
       نفس العرض مايتشتراش مرتين. الكوينز والملكية لسه على الموبايل (ده قبل نقل
       الاقتصاد للسيرفر). مفيش أي نسبة مئوية في الواجهة: لو السعر بعيد عن قيمة
       الكارت الخانة بتحمر والعرض بيترفض. */
    const tradeState = { loading: false, error: "", open: [], mine: [], loadedAt: 0, busy: false, walletAt: 0,
      sub: "players", timer: null, polling: false, pollStarted: false };

    /* ================= ملكية الكروت على السيرفر ================= */
    /* gg_inventory هو المصدر النهائي لملكية وعدد الكروت.
       gg_inventory_sync بقى read-only: بيانات النادي اللي جاية من الجهاز لا
       تقدر تضيف كروت ولا تزود كمياتها ولا تمسح ملكية محفوظة على السيرفر. */
    const TRADE_MINE_KEY = "gg_trade_mine_refs_v1";
    const tradeInvState = { busy: false, dirty: false, at: 0 };

    /* ================= الكروت اللي اتباعت (tombstone) ================= */
    /* سجل محلي مساعد لتجربة الجهاز الحالي فقط. الملكية والبيع الفعليين
       بيتحسموا من gg_inventory وعمليات السيرفر، مش من العلامة المحلية دي. */
    const SOLD_REFS_KEY = "gg_sold_refs_v1";
    const SOLD_REFS_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
    function tradeSoldRead() {
      try {
        const parsed = JSON.parse(localStorage.getItem(SOLD_REFS_KEY) || "{}");
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch (_) { return {}; }
    }
    function tradeSoldWrite(map) {
      try { localStorage.setItem(SOLD_REFS_KEY, JSON.stringify(map)); } catch (_) { }
    }
    function tradeSoldMark(raw) {
      const ref = tradeCardId(raw);
      if (!ref) return;
      const map = tradeSoldRead();
      const now = Date.now();
      map[ref] = now;
      Object.keys(map).forEach(key => { if (!(map[key] > now - SOLD_REFS_MAX_AGE)) delete map[key]; });
      tradeSoldWrite(map);
    }
    /* الكارت رجع ملكنا (شراء من السوق أو باكدج أو جهاز تاني): العلامة بقت قديمة. */
    function tradeSoldPrune(counts) {
      if (!counts) return;
      const map = tradeSoldRead();
      let changed = false;
      Object.keys(map).forEach(key => { if (counts[key]) { delete map[key]; changed = true; } });
      if (changed) tradeSoldWrite(map);
    }
    function tradeSoldHas(raw) {
      const ref = tradeCardId(raw);
      if (!ref) return false;
      const at = tradeSoldRead()[ref];
      return !!(at && at > Date.now() - SOLD_REFS_MAX_AGE);
    }

    function tradeMineRefs() {
      try {
        const value = JSON.parse(localStorage.getItem(TRADE_MINE_KEY) || "[]");
        return Array.isArray(value) ? value.filter(ref => typeof ref === "string" && ref) : [];
      } catch (_) { return []; }
    }
    function tradeMineRefsWrite(refs) {
      try { localStorage.setItem(TRADE_MINE_KEY, JSON.stringify(refs)); } catch (_) { }
    }
    function tradeMineRefAdd(ref) {
      if (typeof ref !== "string" || !ref) return;
      const refs = tradeMineRefs();
      if (refs.indexOf(ref) === -1) { refs.push(ref); tradeMineRefsWrite(refs); }
    }
    function tradeMineRefDrop(ref) {
      const refs = tradeMineRefs();
      const index = refs.indexOf(ref);
      if (index === -1) return;
      refs.splice(index, 1);
      tradeMineRefsWrite(refs);
    }

    /* أي مدخل محفوظ (id كارت أو اسم من حفظة قديمة) → id كارت، بنفس ترتيب
       findPlayer: رستر الحزم الأول، بعدين الكتالوج. الحفظات القديمة عند بعض
       اللاعبين لسه أسماء، والسيرفر مايعرفش غير الـid. */
    function tradeCardId(raw) {
      if (typeof raw !== "string" || !raw) return "";
      try {
        if (typeof packRefOf === "function") {
          const packRef = packRefOf(raw);
          if (packRef) return packRef;
        }
      } catch (_) { }
      try { if (typeof cardIdOfRef === "function") return cardIdOfRef(raw) || ""; } catch (_) { }
      return "";
    }
    /* نسخة عامة: بدء الماتش بيبعت التشكيلة للسيرفر بنفس الـid */
    window.ggTradeCardId = tradeCardId;

    /* صورة النادي: التشكيلة + أضافي + اللي معروض في تريد. */
    function clubInventoryCounts() {
      const counts = Object.create(null);
      const add = raw => { const ref = tradeCardId(raw); if (ref) counts[ref] = (counts[ref] || 0) + 1; };
      try {
        const club = guestProgress.club;
        if (club) { (club.starters || []).forEach(add); (club.bench || []).forEach(add); }
      } catch (_) { }
      try { loadClubStore().forEach(add); } catch (_) { }
      tradeMineRefs().forEach(add);
      return counts;
    }

    /* رفع الصورة. لو فيه طلب شغال بنعلّم "متسخ" وبنعيد بعد ما يخلص. */
    /* إعادة محاولة الرفع اللي اتلغى (throttle أو فشل شبكة). من غيرها الصورة اللي
       اتلغت بتضيع خالص، والسيرفر يفضل شايف المخزون القديم: كارت اتباع بيرجع تاني
       بعد reload لأن tradeInvMerge بتاخد كلام السيرفر. */
    let tradeInvRetry = null;
    function scheduleTradeInvRetry(delay) {
      if (tradeInvRetry) return;
      tradeInvRetry = setTimeout(() => { tradeInvRetry = null; try { tradeInvSync(true); } catch (_) { } }, Math.max(200, delay || 1200));
    }

    function tradeInvSync(force) {
      if (!tradeSession()) return Promise.resolve(false);
      if (tradeInvState.busy) { tradeInvState.dirty = true; return Promise.resolve(false); }
      if (!force && tradeInvState.at && Date.now() - tradeInvState.at < 5000) {
        /* اتلغى بالthrottle: لازم يتجدول، مش يتساب */
        tradeInvState.dirty = true;
        scheduleTradeInvRetry(5200 - (Date.now() - tradeInvState.at));
        return Promise.resolve(false);
      }
      tradeInvState.busy = true;
      const items = clubInventoryCounts();
      tradeSoldPrune(items);
      return tradeRpc("gg_inventory_sync", { p_items: items }).then(res => {
        tradeInvState.busy = false;
        tradeInvState.at = Date.now();
        if (tradeInvState.dirty) { tradeInvState.dirty = false; scheduleTradeInvRetry(1200); }
        return res;
      }, () => { tradeInvState.busy = false; tradeInvState.dirty = true; scheduleTradeInvRetry(2500); return false; });
    }

    /* ================= مخزون المدربين على السيرفر ================= */
    /* gg_coach_sync بياخد object {اسم المدرب: العدد} وبيستبدل مخزون المدربين كله.
       من غير الرفع ده، gg_coach_sell بيرجع not_owned (مفيش صف للمدرب على السيرفر)،
       فالتخلي عن المدرب كان بيتم محليًا والكوينز ترجع بعد شوية. */
    const tradeCoachState = { busy: false, dirty: false, at: 0 };
    function coachInventoryCounts() {
      const counts = Object.create(null);
      let names = [];
      try { names = (guestProgress.club && Array.isArray(guestProgress.club.coaches)) ? guestProgress.club.coaches : []; } catch (_) { }
      names.forEach(name => {
        if (typeof name !== "string" || !name) return;
        counts[name] = (counts[name] || 0) + 1;
      });
      return counts;
    }
    function tradeCoachSync(force) {
      if (!tradeSession()) return Promise.resolve(false);
      if (tradeCoachState.busy) { tradeCoachState.dirty = true; return Promise.resolve(false); }
      if (!force && tradeCoachState.at && Date.now() - tradeCoachState.at < 5000) return Promise.resolve(false);
      tradeCoachState.busy = true;
      return tradeRpc("gg_coach_sync", { p_items: coachInventoryCounts() }).then(res => {
        tradeCoachState.busy = false;
        tradeCoachState.at = Date.now();
        if (tradeCoachState.dirty) {
          tradeCoachState.dirty = false;
          setTimeout(() => { try { tradeCoachSync(true); } catch (_) { } }, 1200);
        }
        return res;
      }, () => { tradeCoachState.busy = false; tradeCoachState.dirty = true; return false; });
    }
    window.tradeCoachSync = tradeCoachSync;

    /* العكس: بناخد من السيرفر أي كارت بقى معانا (شراء من جهاز تاني مثلًا) ونحطه في
       الأضافي. الكارت المعروض عندنا محسوب في العدّاد، فبنحسبه "معانا" هنا عشان
       مايتضافش تاني كنسخة زيادة. */
    function tradeInvMerge() {
      if (!tradeSession()) return Promise.resolve(0);
      return tradeRpc("gg_inventory_get", {}).then(rows => {
        if (!Array.isArray(rows)) return 0;
        const held = Object.create(null);
        const add = raw => { const ref = tradeCardId(raw); if (ref) held[ref] = (held[ref] || 0) + 1; };
        try {
          const club = guestProgress.club;
          if (club) { (club.starters || []).forEach(add); (club.bench || []).forEach(add); }
        } catch (_) { }
        const store = loadClubStore();
        store.forEach(add);
        tradeMineRefs().forEach(add);
        let added = 0;
        rows.forEach(row => {
          const ref = row && row.card_ref;
          const qty = Math.max(0, Math.floor(Number(row && row.qty) || 0));
          if (!ref || !qty) return;
          /* اتباع من الجهاز ده: السيرفر لسه شايله، فمش بنرجّعه لأضافي */
          if (tradeSoldHas(ref)) { held[ref] = (held[ref] || 0) + qty; return; }
          let missing = qty - (held[ref] || 0);
          while (missing > 0) {
            missing--;
            if (typeof findPlayer === "function" && !findPlayer(ref)) break;
            store.push(ref);
            held[ref] = (held[ref] || 0) + 1;
            added++;
          }
        });
        if (added && saveClubStore(store)) return added;
        return 0;
      }, () => 0);
    }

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
          /* السيرفر كتب صافي البيع في العرض نفسه ودفعه للبائع وقت الشراء */
          const net = Math.floor(Number(row.seller_net) || Math.floor(price * (100 - TRADE_FEE_PERCENT) / 100));
          ggBell(`اتباع ${row.player} · ${formatCoins(price)} 🪙 في تريد`);
          toast(`اتباع ${row.player} في تريد · +${formatCoins(net)} 🪙`);
          if (typeof ggWalletPull === "function") ggWalletPull();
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
      setTimeout(() => { try { tradeInvMerge(); } catch (_) { } }, 6500);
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

    /* العرض بيرجّع card (id الكارت) وplayer (الاسم). كارت الحزمة مش في كتالوج
       اللعبة باسمه، فبنحل بالـid الأول؛ ولو الجهاز ده ماشافهوش قبل كده بنسجّله
       من بيانات الحزمة نفسها عشان نقدر نعرضه ونستلمه في أضافي. */
    function tradePackCardOf(ref) {
      if (!ref || typeof ref !== "string") return null;
      try {
        if (typeof GG_PACKS === "undefined" || !GG_PACKS || typeof cardIdFor !== "function") return null;
        const packs = Object.keys(GG_PACKS);
        for (let p = 0; p < packs.length; p++) {
          const players = GG_PACKS[packs[p]] && GG_PACKS[packs[p]].players;
          if (!Array.isArray(players)) continue;
          for (let i = 0; i < players.length; i++) {
            if (cardIdFor(players[i]) !== ref) continue;
            if (typeof registerPackPlayer === "function") registerPackPlayer(players[i]);
            return findPlayer(ref);
          }
        }
      } catch (_) { }
      return null;
    }

    function tradePlayerOf(row) {
      try {
        const cardId = row && typeof row === "object" ? row.card : null;
        if (cardId) {
          const held = findPlayer(cardId);
          if (held) return held;
          const fromPack = tradePackCardOf(cardId);
          if (fromPack) return fromPack;
        }
        const name = row && typeof row === "object" ? row.player : row;
        if (typeof name !== "string" || !name) return null;
        const ref = typeof packRefOf === "function" ? packRefOf(name) : "";
        return (ref && findPlayer(ref)) || findPlayer(name) || null;
      } catch (_) { return null; }
    }

    function tradeErrorText(error) {
      const message = String(error && error.message || "");
      if (/unavailable/.test(message)) return "العرض ده اتشترى خلاص";
      if (/already_listed/.test(message)) return "الكارت معروض بالفعل في تريد";
      if (/no_session|no-session/.test(message)) return "سجّل الدخول الأول عشان تستخدم تريد";
      if (/bad_price|bad_player/.test(message)) return "بيانات العرض غير صالحة";
      if (/not_tradeable/.test(message)) return "الكارت ده مش بيتعرض في تريد";
      if (/not_owned/.test(message)) return "الكارت مش مسجل باسمك على السيرفر";
      if (/seller_missing_card/.test(message)) return "الكارت مش مع صاحب العرض دلوقتي";
      if (/insufficient/.test(message)) return "رصيد الكوينز غير كافٍ";
      if (/own_listing/.test(message)) return "العرض ده بتاعك";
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
.trade-market-price{display:block;font-size:9.5px;font-weight:800;text-align:center;color:var(--mu);margin-top:-2px}
.trade-stale{display:block;font-size:9.5px;font-weight:900;text-align:center;color:#e05252;margin-top:-2px}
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
        /* الرصيد بقى بيتصرف على السيرفر وقت البيع، فمش بنستلم حاجة هنا: بنسأل
           السيرفر عن رصيدنا كل دقيقة بس عشان الرقم اللي على الشاشة يفضل صح. */
        if (Date.now() - (tradeState.walletAt || 0) > 60000) {
          tradeState.walletAt = Date.now();
          if (typeof ggWalletPull === "function") ggWalletPull();
        }
        return 0;
      });
    }

    /* مفيش «مطالبة بالأرباح» خلاص: gg_trade_buy بيحوّل فلوس البائع في نفس اللحظة
       اللي الكارت بيتحوّل فيها، فمفيش حاجة تتستلم بعدين. */

    /* كارت تريد بشكل كارت النادي نفسه: وش الكارت، وتحته السعر والزرار. */
    function tradeCardHTML(row, mine) {
      const player = tradePlayerOf(row);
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
      /* سعر الكارت دلوقتي من نفس معادلة js/01-data.js. سعر العرض بيتكتب من البائع وقت
         العرض وبيتحفظ على السيرفر، فممكن يبقى مختلف عن سعر السوق (البائع بيقدر يزوّد
         لحد +50%). لو العرض بقى برّه المدى المسموح (عرض قديم اتعمل قبل تحديث الأسعار)
         بنعلّمه «سعر قديم» ومابنبيعش بيه. */
      const marketPrice = Number(player.price) || 0;
      const stale = !tradePriceAllowed(player, price);
      const priceNote = stale
        ? `<small class="trade-stale">سعر قديم · سعر السوق ${formatCoins(marketPrice)} 🪙</small>`
        : marketPrice && marketPrice !== price
          ? `<small class="trade-market-price">سعر السوق ${formatCoins(marketPrice)} 🪙</small>`
          : "";
      const action = mine
        ? row.status === "open"
          ? `<button class="btn g sm market-price" type="button" data-trade-cancel="${id}">إلغاء</button>`
          : ""
        : stale
          ? `<button class="btn g sm market-price" type="button" disabled>سعر قديم</button>`
          : `<button class="btn g sm market-price" type="button" data-trade-buy="${id}">اشتري</button>`;
      return `<div class="market-item player-market-card" data-market-search-item>
        ${cardHTML(player, "market-player-card")}
        <small class="market-item-price">${formatCoins(price)} 🪙${timer ? ` ${timer}` : ""}</small>
        ${priceNote}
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
      const ref = cardRef(player);
      if (source.kind === "store") {
        if (!storeBefore.includes(ref)) return toast("الكارت مش في أضافي اللاعبين");
        removed = saveClubStore(removeOneClubStoreCopy(storeBefore, ref));
      } else {
        const club = guestProgress.club;
        const key = source.area === "starter" ? "starters" : "bench";
        if (!club || !club.confirmed) return toast("لا يمكن العرض قبل تأكيد التشكيلة");
        const slotRef = club[key] ? club[key][source.index] : null;
        if (!slotRef || tradeCardId(slotRef) !== ref) return toast("اللاعب لم يعد في هذا المكان");
        delete club.assetCosts.players[slotRef];   /* تكلفة اللاعب مسجلة بمفتاحه القديم */
        club[key][source.index] = null;
        delete club.assetCosts.players[ref];
        selectedSquadSlot = null;
        removed = commitClubProgress(previous);
      }
      if (!removed) {
        saveClubStore(storeBefore);
        restoreClubProgress(previous);
        return toast("مش قادر أسجّل العرض");
      }
      tradeState.busy = true;
      tradeRpc("gg_trade_list", { p_card: ref, p_price: price }).then(() => {
        tradeState.busy = false;
        tradeMineRefAdd(ref);      /* الكارت لسه ملكنا على السيرفر، بس محجوز للعرض */
        tradeInvSync(true);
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
      const player = tradePlayerOf(listing);
      if (!player) return toast("الكارت ده مش موجود في اللعبة");
      const price = Math.floor(Number(listing.price));
      if (!(price > 0)) return toast("سعر العرض غير صالح");
      /* عرض قديم بسعر برّه مدى سعر الكارت الحالي: بنرفض بدل ما نخصم رقم مش من المعادلة */
      if (!tradePriceAllowed(player, price)) {
        return toast(`العرض ده بسعر قديم · سعر السوق ${formatCoins(Number(player.price) || 0)} 🪙`);
      }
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

    /* الشراء بيبدأ من السيرفر: هو اللي بيخصم الكوينز، ويدفع للبائع، وينقل الكارت،
       وكل ده في خطوة واحدة. الموبايل مابيخصمش ولا بيضيف حاجة قبل ما السيرفر يقول
       إن العمليه نجحت، عشان مايبقاش فيه رصيد أو كارت على الجهاز مش على السيرفر. */
    function applyTradeBuy(listing, player, price) {
      if (tradeState.busy) return;
      tradeState.busy = true;
      tradeRpc("gg_trade_buy", { p_id: listing.id }).then(result => {
        tradeState.busy = false;
        /* الرصيد اللي رجع هو رقم السيرفر بعد الخصم — بنعتمده زي ما هو */
        const coins = Number(result && result.coins);
        if (Number.isFinite(coins) && typeof ggWalletAdoptServer === "function") ggWalletAdoptServer(coins);
        ggMarkOwned(cardRef(player));
        const previous = snapshotClubProgress();
        if (!addToClubStore(player) || !commitClubProgress(previous)) {
          /* العمليه تمت على السيرفر: الكارت عندنا هناك، واللعبة هتجيبه في المزامنة الجاية */
          toast("الكارت اتشترى. افتح اللعبة تاني لو مش ظاهر");
        }
        tradeInvSync(true);
        toast(`اشتريت ${player.n} من تريد · ${formatCoins(price)} 🪙`);
        ggBell(`تريد: اشتريت ${player.n} · ${formatCoins(price)} 🪙`);
        tradeState.loadedAt = 0;
        screenMarket();
        tradeRefresh(true);
      }).catch(error => {
        tradeState.busy = false;
        toast(tradeErrorText(error));
        tradeState.loadedAt = 0;
        tradeRefresh(true);
      });
    }

    function tradeCancel(listing) {
      if (!listing || tradeState.busy) return;
      const player = tradePlayerOf(listing);
      tradeState.busy = true;
      tradeRpc("gg_trade_cancel", { p_id: listing.id }).then(result => {
        tradeState.busy = false;
        const cancelled = String(result || "").replace(/"/g, "") === "cancelled";
        if (!cancelled) {
          toast("العرض مش متاح للإلغاء");
        } else if (player && (tradeMineRefDrop(cardRef(player)), addToClubStore(player))) {
          tradeInvSync(true);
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

    /* أول ما اللعبة تفتح والسيرفر جاهز: بنجيب اللي السيرفر بيقوله إننا بنملكه،
       وبنرفع صورة النادي. لو اللاعب سجّل دخول بعد شوية، بنستنى شوية كمان. */
    (function tradeInvBoot() {
      let tries = 0;
      const tick = () => {
        tries++;
        if (!tradeSession()) { if (tries < 40) setTimeout(tick, 3000); return; }
        tradeInvMerge().then(() => tradeInvSync(true)).then(() => tradeCoachSync(true)).catch(() => { });
      };
      setTimeout(tick, 8000);
    })();

