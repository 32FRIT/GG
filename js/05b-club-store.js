/* ================= CLUB STORE | js/05b-club-store.js ================= */
/* ================= أضافي اللاعبين · شاشة "اللاعبون" ================= */
    /* أي لاعب تكسبه والتشكيلة كاملة بيتحفظ هنا، والشاشة بتعرض الاحتياطي وأضافي
       بنفس شكل السوق وتصفية السوق (بحث + تقييم + مراكز). */
    const CLUB_STORE_KEY = "gg_club_store_v1";
    const storeFilter = { query: "", ratingSort: "", roles: [], filtersOpen: false, searchOpen: false };

    /* أضافي اللاعبين بيتخزن بـid الكارت. الأسماء القديمة بتتحول هنا وقت القراءة،
       وأي كارت مش معروف بيتسجل في gg_cards_unknown_v1 بدل ما يختفي. */
    function loadClubStore() {
      try {
        const saved = JSON.parse(localStorage.getItem(CLUB_STORE_KEY) || "[]");
        if (!Array.isArray(saved)) return [];
        const refs = [], unknown = [];
        saved.forEach(ref => {
          if (typeof ref !== "string" || !ref) return;
          /* packRefOf الأول عشان كروت الحزم تفضل في أضافي (مش في كتالوج اللعبة) */
          const id = (typeof packRefOf === "function" ? packRefOf(ref) : "") || cardIdOfRef(ref);
          if (id) refs.push(id); else unknown.push(ref);
        });
        if (unknown.length && typeof noteUnknownCards === "function") noteUnknownCards(unknown);
        return refs;
      } catch (_) { return []; }
    }

    function saveClubStore(refs) {
      try {
        localStorage.setItem(CLUB_STORE_KEY, JSON.stringify(refs.filter(ref => typeof ref === "string" && !!findPlayer(ref))));
        /* الملكية بقت على السيرفر: أي تغيير في أضافي بيتبعت صورة جديدة للنادي */
        try { if (typeof tradeInvSync === "function") tradeInvSync(); } catch (_) { }
        return true;
      } catch (_) { toast("تعذر حفظ أضافي اللاعبين على هذا الجهاز"); return false; }
    }

    function removeOneClubStoreCopy(refs, ref) {
      const next = refs.slice();
      const index = next.indexOf(ref);
      if (index !== -1) next.splice(index, 1);
      return next;
    }

    function addToClubStore(player) {
      const refs = loadClubStore();
      const id = cardRef(player);
      return !!id && saveClubStore([...refs, id]);
    }

    /* كروت زيادة لنفس اللاعب شالتها التشكيلة (لاعب واحد بس في الأساسي+الاحتياطي)
       بتروح الأضافي بدل ما تضيع. */
    (function flushClubOverflow() {
      try {
        if (typeof takeClubOverflow !== "function") return;
        const overflow = takeClubOverflow();
        if (!overflow.length) return;
        saveClubStore([...loadClubStore(), ...overflow]);
      } catch (_) { }
    })();


    /* اللاعبون اللي معاك ومش في الأساسي: احتياطي التشكيلة + أضافي */
    function clubStoreEntries() {
      const entries = [];
      /* Every stored copy is a separate sellable card, even when another copy is active. */
      loadClubStore().forEach(name => {
        const player = findPlayer(name);
        if (player) entries.push({ player, place: "store" });
      });
      return entries.sort((a, b) => b.player.r - a.player.r || a.player.n.localeCompare(b.player.n));
    }

    function ensureStoreStyle() {
      if (document.getElementById("gg-store-style")) return;
      const style = document.createElement("style");
      style.id = "gg-store-style";
      style.textContent = `
.player-market-card[data-store-open]{cursor:pointer;transition:transform .12s ease}
.player-market-card[data-store-open]:active{transform:scale(.97)}
.player-market-card[data-store-open]:focus-visible{outline:2px solid var(--gold);outline-offset:2px;border-radius:12px}
.gg-card-overlay{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:14px;overflow:auto}
.gg-card-box{width:100%;max-width:420px;max-height:96vh;overflow:auto;background:#10161f;border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:16px;text-align:center}
.gg-card-title{font-weight:800;font-size:17px;margin-bottom:10px}
.gg-card-note{font-size:12px;opacity:.75;margin:2px 0 8px;line-height:1.6}
.gg-card-cards{display:grid;gap:8px;justify-items:center;margin:8px 0}
.gg-card-cards>*{width:100%;max-width:200px}
.card-dialog-actions{display:flex;flex-direction:column;gap:8px;margin-top:12px}
/* نافذة بتناسب شاشة الفون: الكارت مصغّر، الأزرار في عمودين، والنافذة مش بتسكرول —
   القايمة اللي جوه بس هي اللي بتسكرول. */
.gg-card-box.fit{display:flex;flex-direction:column;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow:hidden;padding:12px 12px 10px}
.gg-card-box.fit .gg-card-title{font-size:14.5px;margin-bottom:4px}
.gg-card-box.fit .gg-card-cards{margin:2px 0 4px}
.gg-card-box.fit .gg-card-cards>*{width:100%;max-width:128px}
@media (max-height:700px){.gg-card-box.fit .gg-card-cards>*{max-width:100px}}
.gg-card-box.fit .gg-card-note{font-size:11px;margin:2px 0 0;line-height:1.5}
.gg-card-box.fit .gg-dialog-swap{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin-top:6px}
.gg-card-box.fit .card-dialog-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:8px;flex:0 0 auto}
.gg-card-box.fit .card-dialog-actions .btn{min-height:34px;padding:6px 8px;font-size:12.5px;line-height:1.25;white-space:normal;border-radius:10px}
/* الإجراء الأساسي (النقل) بعرض الصف، والباقي اتنين في صف */
.gg-card-box.fit .card-dialog-actions .btn[data-dialog-act="move"]{grid-column:1/-1}
.gg-card-box.fit>.btn.mt-s{min-height:32px;padding:5px;font-size:12px;margin-top:6px;flex:0 0 auto}
.gg-dialog-swap{margin-top:12px;text-align:right}
.gg-dialog-swap-title{font-size:11.5px;font-weight:900;color:var(--mu);margin:0 0 6px}
.row.swap-opt-row.gg-bench-swap{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 6px;padding:7px 9px;box-sizing:border-box;text-align:right;justify-content:flex-start;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:12px}
.row.swap-opt-row.gg-bench-swap:active{transform:scale(.985)}
/* الأضافي فاضي: حالة فاضية حقيقية بدل سطر صغير */
.store-empty{grid-column:1/-1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;padding:40px 22px;margin:14px 0 0;border:1px dashed rgba(255,255,255,.16);border-radius:16px;background:rgba(255,255,255,.03);min-height:44vh}
.store-empty-ic{width:54px;height:54px;border-radius:16px;display:flex;align-items:center;justify-content:center;background:rgba(46,224,138,.12);color:var(--ac)}
.store-empty-ic svg{width:28px;height:28px}
.store-empty b{font-size:15.5px;font-weight:900;color:var(--tx)}
.store-empty p{margin:0;font-size:12.5px;line-height:1.85;color:var(--mu);max-width:262px}
`;
      document.head.appendChild(style);
    }

    function storeCardHTML(entry, index) {
      const player = entry.player;
      const hasPrice = Number.isSafeInteger(player.price) && player.price > 0;
      const value = hasPrice ? player.price : player.suggestedPrice;
      return `<div class="market-item player-market-card" data-store-item data-store-open="${index}" data-market-player data-search="${esc(window.GGSearch ? window.GGSearch.blob(player) : "")}" data-market-rating="${player.r}" data-market-price="${hasPrice ? player.price : ""}" role="button" tabindex="0" aria-label="${esc(player.n)} · اضغط لعرض الإجراءات">
        ${cardHTML(player, "market-player-card")}
        <small class="market-item-price">${entry.place === "bench" ? "احتياطي" : "أضافي"} · ${formatCoins(value)} 🪙</small>
      </div>`;
    }

    /* نافذة كارت في نص الشاشة (نفس شكل كشف الحزمة): الكارت وتحته أزرار الإجراءات.
       fit: نسخة بتناسب شاشة الفون — الكارت مصغّر والأزرار في عمودين، والنافذة نفسها
       مش بتسكرول؛ القايمة اللي جواها (المناسبين/الاحتياطي) هي اللي بتسكرول. */
    function openCenteredCardDialog({ title, cardMarkup, note, buttons, extraMarkup, bind, fit }) {
      ensureStoreStyle();
      document.getElementById("gg-card-dialog")?.remove();
      const overlay = document.createElement("div");
      overlay.id = "gg-card-dialog";
      overlay.className = "gg-card-overlay";
      overlay.innerHTML = `<div class="gg-card-box${fit ? " fit" : ""}" role="dialog" aria-modal="true">
        <div class="gg-card-title">${title}</div>
        <div class="gg-card-cards" style="grid-template-columns:1fr">${cardMarkup}</div>
        ${note ? `<p class="gg-card-note">${note}</p>` : ""}
        ${extraMarkup || ""}
        <div class="card-dialog-actions">${buttons.map(button => button.html).join("")}</div>
        <button class="btn g w mt-s" type="button" data-dialog-close>إغلاق</button>
      </div>`;
      document.body.appendChild(overlay);
      /* نافذة بتناسب الفون: الصفحة اللي وراها مبتسكرولش وهي مفتوحة */
      if (fit) document.body.style.overflow = "hidden";
      const close = () => {
        overlay.remove();
        document.removeEventListener("keydown", handleKeydown);
        if (fit) document.body.style.overflow = "";
      };
      const handleKeydown = event => { if (event.key === "Escape") close(); };
      overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
      overlay.querySelector("[data-dialog-close]").onclick = close;
      if (typeof bind === "function") bind(overlay, close);
      overlay.querySelectorAll("[data-dialog-act]").forEach(element => {
        const action = buttons.find(button => button.act === element.dataset.dialogAct);
        if (!action || typeof action.run !== "function") return;
        element.onclick = () => { close(); action.run(); };
      });
      document.addEventListener("keydown", handleKeydown);
      return close;
    }

    function storeSwapPreviewHTML(entry, slot) {
      const incoming = entry.player;
      const outgoing = slot.player;
      const incomingFrom = entry.place === "bench" ? "الاحتياطي" : "أضافي اللاعبين";
      const outgoingFrom = slot.area === "starter" ? "الأساسي" : "الاحتياطي";
      return `<div class="gg-store-swap-preview" role="group"
          aria-label="معاينة التبديل: الأحمر يشير للاعب الداخل من ${esc(incomingFrom)}، والأخضر للاعب الخارج من ${esc(outgoingFrom)}">
        <div class="gg-store-swap-side">
          <span class="gg-store-swap-source">داخل من ${esc(incomingFrom)}</span>
          ${swapThumbHTML(incoming)}
          <strong>${esc(incoming.n)} · ${incoming.r}</strong>
        </div>
        <div class="gg-store-swap-arrows" aria-hidden="true">
          <span class="gg-store-swap-arrow red" title="الداخل من ${esc(incomingFrom)}">←</span>
          <span class="gg-store-swap-arrow green" title="الخارج من ${esc(outgoingFrom)}">→</span>
        </div>
        <div class="gg-store-swap-side">
          <span class="gg-store-swap-source">خارج من ${esc(outgoingFrom)}</span>
          ${swapThumbHTML(outgoing)}
          <strong>${esc(outgoing.n)} · ${outgoing.r}</strong>
        </div>
      </div>`;
    }

    function showStoreSwapPreview(entry, slot, overlay, allowSale, onBack, closeDialog) {
      if (!entry || !slot || !overlay) return;
      ensureSwapCardStyle();
      const club = guestProgress.club;
      const key = slot.area === "starter" ? "starters" : "bench";
      const outgoing = slot.player || findPlayer(club && club[key][slot.index]);
      if (!outgoing) return toast("اللاعب المحدد للتبديل لم يعد في مكانه");
      const salePrice = cardSalePrice(outgoing);
      const previewSlot = { ...slot, player: outgoing };
      const incomingSource = entry.place === "bench" ? "الاحتياطي" : "الإضافي";
      const outgoingSource = slot.area === "starter" ? "الأساسي" : "الاحتياطي";
      const isCardDialog = overlay.id === "gg-card-dialog";
      const container = isCardDialog ? overlay.querySelector(".gg-card-box") : overlay;
      if (!container) return;
      container.innerHTML = `<div class="${isCardDialog ? "gg-card-title" : "pick-dialog-title"}">
          ${slot.area === "starter" ? "معاينة التبديل مع الأساسي" : "معاينة الإضافة للاحتياطي"}</div>
        ${storeSwapPreviewHTML(entry, previewSlot)}
        <p class="${isCardDialog ? "gg-card-note" : "note"}">الأحمر يشير للاعب الداخل من ${esc(incomingSource)}، والأخضر للاعب الخارج من ${esc(outgoingSource)}.</p>
        <div class="${isCardDialog ? "card-dialog-actions" : "pick-actions"}">
          ${allowSale && salePrice ? `<button class="btn" type="button" id="store-swap-sell">تخلي عن الخارج · +${formatCoins(salePrice)} 🪙</button>` : ""}
          <button class="btn g" type="button" id="store-swap-store">${allowSale && salePrice ? "نقل الخارج للأضافي" : "تأكيد التبديل"}</button>
        </div>
        <button class="btn g w mt" id="store-swap-preview-back">رجوع</button>`;
      const sellButton = overlay.querySelector("#store-swap-sell");
      if (sellButton) sellButton.onclick = () => storeSwapPlayer(entry, previewSlot, overlay, "sell", closeDialog);
      overlay.querySelector("#store-swap-store").onclick = () => storeSwapPlayer(entry, previewSlot, overlay, "store", closeDialog);
      overlay.querySelector("#store-swap-preview-back").onclick = onBack;
    }

    function activeVersionSlotFor(club, player) {
      if (!club || !player || !Array.isArray(club.starters) || !Array.isArray(club.bench)) return null;
      const person = personOf(player), own = cardRef(player);
      const slots = [
        ...club.starters.map((ref, index) => ({ ref, area: "starter", index })),
        ...club.bench.map((ref, index) => ({ ref, area: "bench", index }))
      ];
      const match = slots.find(slot => slot.ref && slot.ref !== own &&
        personOf(slot.ref) === person && canPlayerUseSlot(slot.ref, slot));
      return match ? { area: match.area, index: match.index, player: findPlayer(match.ref) } : null;
    }

    function openStoreVersionSwapPreview(entry, slot) {
      const overlay = document.createElement("div");
      overlay.className = "pick-overlay sale-overlay";
      document.body.appendChild(overlay);
      showStoreSwapPreview(entry, slot, overlay, false, () => {
        overlay.remove();
        storeActionsDialog(entry);
      });
    }

    function storeActionsDialog(entry) {
      if (!entry) return;
      const player = entry.player;
      const club = guestProgress.club;
      const activeCopy = club && clubHasOtherVersion(club, player, entry.place === "bench" ? cardRef(player) : null);
      const activeVersionSlot = entry.place === "store" && activeCopy
        ? activeVersionSlotFor(club, player)
        : null;
      const starterIndex = club && !activeCopy ? bestStarterIndex(player, club.formation, club.starters) : -1;
      /* أضافي بيتربط بالاحتياطي كمان: لو فيه خانة فاضية مناسبة في الاحتياطي نظهر زرارها */
      const benchTarget = club && !activeCopy && entry.place === "store" ? firstEmptySquadSlot("bench", cardRef(player)) : null;
      const salePrice = cardSalePrice(player);
      const hasPrice = Number.isSafeInteger(player.price) && player.price > 0;
      const value = hasPrice ? player.price : player.suggestedPrice;
      const buttons = [];
      if (activeVersionSlot) buttons.push({
        act: "replace-version",
        html: `<button class="btn w" type="button" data-dialog-act="replace-version">${activeVersionSlot.area === "bench" ? "إضافة النسخة للاحتياطي" : "استبدال النسخة في الأساسي"}</button>`,
        run: () => openStoreVersionSwapPreview(entry, activeVersionSlot)
      });
      if (starterIndex !== -1) buttons.push({
        act: "start",
        html: `<button class="btn w" type="button" data-dialog-act="start" ${club ? "" : "disabled"}>للأساسي</button>`,
        run: () => storeMoveToStarter(entry)
      });
      if (benchTarget) buttons.push({
        act: "bench",
        html: `<button class="btn w" type="button" data-dialog-act="bench">للاحتياطي</button>`,
        run: () => storeMoveToBench(entry)
      });
      if (!buttons.length && !activeCopy) buttons.push({
        act: "swap",
        html: `<button class="btn w" type="button" data-dialog-act="swap" ${club ? "" : "disabled"}>استبدال</button>`,
        run: () => storeSwapDialog(entry)
      });
      if (club && entry.place === "bench") buttons.push({
        act: "keep",
        html: `<button class="btn g w" type="button" data-dialog-act="keep">للأضافي</button>`,
        run: () => moveSquadSlotToStore({ area: "bench", index: entry.index }, screenClubStore)
      });
      buttons.push({
        act: "sell",
        html: `<button class="btn sell w" type="button" data-dialog-act="sell" ${salePrice ? "" : "disabled"}>تخلي${salePrice ? ` · ${formatCoins(salePrice)} 🪙` : ""}</button>`,
        run: () => openCardSaleDialog(player, price => storeSellPlayer(entry, price))
      });
      if (club) buttons.push({
        act: "trade",
        html: `<button class="btn g w" type="button" data-dialog-act="trade">اعرض في تريد</button>`,
        run: () => openTradeListDialog(player, price => applyTradeList(player, price, { kind: "store" }))
      });
      /* اعرض معاينة الكارتين قبل نقل اللاعب الخارج من الاحتياطي إلى أضافي اللاعبين */
      const benchRows = club && !activeCopy ? club.bench.map((name, index) => {
        if (!name || name === cardRef(player)) return null;
        const benchPlayer = findPlayer(name);
        if (!benchPlayer || !canPlayerUseSlot(cardRef(player), { area: "bench", index })) return null;
        if (pendingUnpaidSlot(club, name)) return null;
        return { index, player: benchPlayer };
      }).filter(Boolean) : [];
      let extraMarkup = "";
      if (benchRows.length) {
        ensureSwapCardStyle();
        extraMarkup = `<div class="gg-dialog-swap"><div class="gg-dialog-swap-title">بدّل مع الاحتياطي</div>` +
          benchRows.map((row, i) => `<button class="row swap-opt-row gg-bench-swap" type="button" data-bench-swap="${i}">${swapThumbHTML(row.player)}<span class="swap-info"><span class="nm">${esc(row.player.n)}</span><span class="mt">${row.player.r} · ${esc(playerPosLabel(row.player))}</span></span><span class="swap-place bench">احتياطي</span></button>`).join("") +
          `</div>`;
      }
      openCenteredCardDialog({
        title: `${esc(player.n)} · ${player.r}`,
        cardMarkup: cardHTML(player, "market-player-card"),
        note: `${entry.place === "bench" ? "احتياطي" : "أضافي"} · ${esc(playerPosLabel(player))} · القيمة ${formatCoins(value)} 🪙`,
        buttons,
        extraMarkup,
        fit: true,
        bind: (overlay, close) => {
          overlay.querySelectorAll("[data-bench-swap]").forEach(button => button.onclick = () => {
            const row = benchRows[Number(button.dataset.benchSwap)];
            if (row) showStoreSwapPreview(
              entry,
              { area: "bench", index: row.index, player: row.player },
              overlay,
              false,
              () => { close(); storeActionsDialog(entry); },
              close
            );
          });
        }
      });
    }

    /* دبل-تاب على لاعب في التشكيلة (أساسي أو احتياطي): نفس نافذة الكارت مع إجراءات المكان */
    function squadPlayerActionsDialog(slot) {
      const club = guestProgress.club;
      const name = club && squadSlotPlayer(slot);
      const player = name && findPlayer(name);
      if (!club || !player) return;
      const role = squadSlotRole(slot);
      const group = squadSlotPosition(slot) || player.p;
      const salePrice = club.confirmed ? cardSalePrice(player) : null;
      const hasPrice = Number.isSafeInteger(player.price) && player.price > 0;
      const value = hasPrice ? player.price : player.suggestedPrice;
      const moveTarget = firstEmptySquadSlot(slot.area === "starter" ? "bench" : "starter", name);
      const buttons = [];
      if (moveTarget) buttons.push({
        act: "move",
        html: `<button class="btn w" type="button" data-dialog-act="move">${slot.area === "starter" ? "نقل للاحتياطي" : "نقل للأساسي"}</button>`,
        run: () => { selectedSquadSlot = { ...slot }; moveSelectedSquadPlayer(moveTarget); }
      });
      buttons.push({
        act: "swap",
        html: `<button class="btn g w" type="button" data-dialog-act="swap">استبدال</button>`,
        run: () => { selectedSquadSlot = { ...slot }; openSquadPlayerSwap(); }
      });
      if (club.confirmed || !pendingUnpaidSlot(club, name)) buttons.push({
        act: "store",
        html: `<button class="btn g w" type="button" data-dialog-act="store">نقل للأضافي</button>`,
        run: () => moveSquadSlotToStore({ ...slot })
      });
      if (salePrice) buttons.push({
        act: "sell",
        html: `<button class="btn sell w" type="button" data-dialog-act="sell">تخلي · ${formatCoins(salePrice)} 🪙</button>`,
        run: () => sellOwnedSquadPlayer(player)
      });
      if (club.confirmed) buttons.push({
        act: "trade",
        html: `<button class="btn g w" type="button" data-dialog-act="trade">اعرض في تريد</button>`,
        run: () => openTradeListDialog(player, price => applyTradeList(player, price, { kind: "squad", area: slot.area, index: slot.index }))
      });
      if (!club.confirmed) buttons.push({
        act: "remove",
        html: `<button class="btn g w" type="button" data-dialog-act="remove">إزالة من التشكيلة</button>`,
        run: () => { selectedSquadSlot = { ...slot }; removeDraftSquadPlayer(); }
      });
      /* المناسبين للمكان تحت الكارت، الأقوى أول: ضغطة على واحد فيهم تبدّله مكان اللاعب ده */
      let suitableRows = [];
      let suitableMarkup = "";
      try {
        suitableRows = suitablePlayersForSlot(slot);
        if (suitableRows.length) {
          ensureSuitableStyle();
          ensureSwapCardStyle();
          suitableMarkup = `<div class="gg-dialog-suit"><div class="gg-dialog-suit-title">المناسبين للمكان · الأقوى أول</div><div class="sp-list">${suitableRows.map((item, i) => suitableCardHTML(item, i, "replace")).join("")}</div></div>`;
        }
      } catch (error) { console.error("GG suitable list:", error); }
      openCenteredCardDialog({
        title: `${esc(player.n)} · ${player.r}`,
        cardMarkup: cardHTML(player, "market-player-card", "", role),
        note: `${slot.area === "starter" ? "أساسي" : "احتياطي"} · ${POS_NAME[role] || esc(playerPosLabel(player))} · القيمة ${formatCoins(value)} 🪙`,
        buttons,
        extraMarkup: suitableMarkup,
        fit: true,
        bind: (overlay, close) => {
          overlay.querySelectorAll("[data-suit-pick]").forEach(button => button.onclick = () => {
            const item = suitableRows[Number(button.dataset.suitPick)];
            close();
            if (item) applySuitablePick({ area: slot.area, index: slot.index }, item);
          });
        }
      });
    }

    /* تاب واحدة على لاعب بتعلمه بس (من غير ما يفتح حاجة) عشان تبدله أو تحدد مكانه.
       البانل اللي كان بيطلع تحت اتلغى — الإجراءات كلها في نافذة الكارت (دبل-تاب). */
    function squadSelectionHTML() { return ""; }

    function screenClubStore() {
      _origPush(screenClubStore);
      ensureStoreStyle();
      const entries = clubStoreEntries()
        .filter(entry => !storeFilter.roles.length || storeFilter.roles.some(role => playsRole(entry.player, role)));
      if (storeFilter.ratingSort) entries.sort((a, b2) => storeFilter.ratingSort === "asc" ? a.player.r - b2.player.r : b2.player.r - a.player.r);
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">الأضافي</span><span class="cnt">${entries.length}</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="wallet-badge">🪙 <b>${formatCoins(guestProgress.coins)}</b></div>
  <div class="market-filter-wrap">
    <div class="market-actions">
      <button type="button" class="market-filter-toggle" id="store-filter-toggle" aria-expanded="${storeFilter.filtersOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16l-6.5 7.2V19l-3 1v-7.8L4 5z"/></svg><span>تصفية أضافي</span></button>
      <button type="button" class="market-search-toggle" id="store-search-toggle" aria-label="بحث" title="بحث" aria-expanded="${storeFilter.searchOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 5 5"></path></svg></button>
    </div>
    <div class="market-search-box" ${storeFilter.searchOpen ? "" : "hidden"}><input class="market-search" id="store-search" type="search" dir="auto" placeholder="ابحث بالاسم..." aria-label="بحث في أضافي اللاعبين" autocomplete="off" value="${esc(storeFilter.query)}"></div>
    <div class="market-filter-panel" ${storeFilter.filtersOpen ? "" : "hidden"}>
      <div class="market-filter-fields market-sort-fields" aria-label="ترتيب التقييم">
        <button type="button" class="market-position-choice ${storeFilter.ratingSort === "desc" ? "active" : ""}" data-store-sort="desc" aria-pressed="${storeFilter.ratingSort === "desc"}">الأعلى تقييمًا</button>
        <button type="button" class="market-position-choice ${storeFilter.ratingSort === "asc" ? "active" : ""}" data-store-sort="asc" aria-pressed="${storeFilter.ratingSort === "asc"}">الأقل تقييمًا</button>
      </div>
      <div class="market-position-choices" aria-label="اختيار المراكز">${MARKET_ROLE_FILTERS.map(([role, label, title]) => `<button type="button" class="market-position-choice ${storeFilter.roles.includes(role) ? "active" : ""}" data-store-role="${role}" title="${title}" aria-pressed="${storeFilter.roles.includes(role)}">${label}</button>`).join("")}</div>
      ${storeFilter.roles.length || storeFilter.ratingSort ? `<button type="button" class="market-filter-clear" id="store-clear-filters">مسح التحديدات</button>` : ""}
    </div>
  </div>
  <div class="market-list player-grid" id="store-list">${entries.map(storeCardHTML).join("") || `<div class="store-empty" data-store-empty><span class="store-empty-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 8l2-3h12l2 3"/><path d="M9.5 12.5h5"/></svg></span><b>الأضافي فاضي</b><p>أي لاعب تكسبه زيادة عن التشكيلة والاحتياطي بيتحفظ هنا، وتقدر تنقله للتشكيلة وقت ما تحب.</p></div>`}
    <div class="rows market-search-empty" id="store-search-empty" hidden><div class="row"><span class="n">مفيش نتائج مطابقة.</span></div></div>
  </div>`;
      $("bk").onclick = () => navBack(screenHome);
      const search = $("store-search");
      const applyStoreFilters = () => {
        const query = search ? search.value : "";
        if (search) storeFilter.query = search.value;
        const finder = window.GGSearch;
        let hasMatch = false;
        app.querySelectorAll("[data-store-item]").forEach(item => {
          const hay = item.getAttribute("data-search");
          const matches = !query.trim() || (finder
            ? finder.hit(hay || item.textContent, query)
            : item.textContent.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
          item.hidden = !matches;
          if (matches) hasMatch = true;
        });
        const emptySearch = $("store-search-empty");
        if (emptySearch) emptySearch.hidden = !query || hasMatch;
      };
      if (search) search.oninput = applyStoreFilters;
      applyStoreFilters();
      const filterToggle = $("store-filter-toggle");
      if (filterToggle) filterToggle.onclick = () => { storeFilter.filtersOpen = !storeFilter.filtersOpen; screenClubStore(); };
      const searchToggle = $("store-search-toggle");
      if (searchToggle) searchToggle.onclick = () => { storeFilter.searchOpen = !storeFilter.searchOpen; screenClubStore(); if (storeFilter.searchOpen) $("store-search").focus(); };
      app.querySelectorAll("[data-store-role]").forEach(button => button.onclick = () => {
        const role = button.dataset.storeRole;
        storeFilter.roles = storeFilter.roles.includes(role) ? storeFilter.roles.filter(value => value !== role) : [...storeFilter.roles, role];
        screenClubStore();
      });
      app.querySelectorAll("[data-store-sort]").forEach(button => button.onclick = () => {
        storeFilter.ratingSort = storeFilter.ratingSort === button.dataset.storeSort ? "" : button.dataset.storeSort;
        screenClubStore();
      });
      const clearFilters = $("store-clear-filters");
      if (clearFilters) clearFilters.onclick = () => { Object.assign(storeFilter, { roles: [], ratingSort: "" }); screenClubStore(); };
      app.querySelectorAll("[data-store-open]").forEach(item => {
        const open = () => storeActionsDialog(entries[Number(item.dataset.storeOpen)]);
        item.onclick = open;
        item.onkeydown = event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); } };
      });
    }

    function storeMoveToStarter(entry) {
      const club = guestProgress.club;
      if (!club || !entry) return toast("اختار تشكيلتك الأول");
      const player = entry.player;
      const id = cardRef(player);
      const index = bestStarterIndex(player, club.formation, club.starters);
      if (index === -1) return toast("مفيش خانة مناسبة في الأساسي");
      if (clubHasOtherVersion(club, player, entry.place === "bench" ? id : null)) {
        return toast("لازم تتخلى عن النسخة الإضافية قبل إضافة اللاعب للتشكيلة");
      }
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      if (entry.place === "store") {
        if (!previousStore.includes(id)) return toast("النسخة لم تعد موجودة في أضافي اللاعبين");
        if (!saveClubStore(removeOneClubStoreCopy(previousStore, id))) {
          restoreClubProgress(previous);
          return;
        }
      }
      if (entry.place === "bench") {
        const benchIndex = club.bench.indexOf(id);
        if (benchIndex !== -1) club.bench[benchIndex] = null;
        club.assetCosts.players[id] = club.assetCosts.players[id] || 0;
      } else {
        club.assetCosts.players[id] = 0;
      }
      club.starters[index] = id;
      if (!commitClubProgress(previous)) {
        if (entry.place === "store") saveClubStore(previousStore);
        return;
      }
      toast(`تم إضافة ${player.n} للأساسي`);
      screenClubStore();
    }

    /* نقل لاعب من أضافي لخانة فاضية محددة (أساسي أو احتياطي) */
    function storeMoveToSquadSlot(entry, target, back) {
      const club = guestProgress.club;
      const done = typeof back === "function" ? back : screenMyTeam;
      if (!club || !entry || !target) return toast("اختار تشكيلتك الأول");
      const player = entry.player;
      const key = target.area === "starter" ? "starters" : "bench";
      if (club[key][target.index] !== null) { toast("المكان لم يعد فارغًا"); return done(); }
      const id = cardRef(player);
      if (!canPlayerUseSlot(id, target)) return toast("اللاعب مش مناسب للمكان ده");
      if (clubHasOtherVersion(club, player, entry.place === "bench" ? id : null)) {
        return toast("اللاعب موجود بالفعل في التشكيلة النشطة");
      }
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      if (entry.place === "store" && !previousStore.includes(id)) {
        return toast("النسخة لم تعد موجودة في أضافي اللاعبين");
      }
      club[key][target.index] = id;
      club.assetCosts.players[id] = 0;
      if (entry.place === "store" && !saveClubStore(removeOneClubStoreCopy(previousStore, id))) {
        restoreClubProgress(previous);
        return;
      }
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      showBench = target.area === "bench";
      toast(target.area === "starter" ? `اتضاف ${player.n} للتشكيلة` : `اتضاف ${player.n} للاحتياطي`);
      done();
    }

    /* نقل لاعب من أضافي لأول خانة فاضية مناسبة في الاحتياطي */
    function storeMoveToBench(entry) {
      const club = guestProgress.club;
      if (!club || !entry) return toast("اختار تشكيلتك الأول");
      const target = firstEmptySquadSlot("bench", cardRef(entry.player));
      if (!target) return toast("مفيش خانة فاضية في الاحتياطي");
      storeMoveToSquadSlot(entry, target, screenClubStore);
    }

    /* مفيش خانة فاضية مناسبة: استبدال بلاعب من الأساسي أو الاحتياطي.
       اللاعب الخارج يتخلى عنه بـ 30٪ أو يتحفظ في أضافي — حسب اختيارك. */
    function storeSwapDialog(entry) {
      const club = guestProgress.club;
      if (!club || !entry) return toast("اختار تشكيلتك الأول");
      const player = entry.player;
      const candidates = [];
      club.starters.forEach((name, index) => {
        const slotPlayer = name && findPlayer(name);
        if (slotPlayer && canPlayerUseSlot(cardRef(player), { area: "starter", index })) {
          candidates.push({ area: "starter", index, player: slotPlayer });
        }
      });
      club.bench.forEach((name, index) => {
        if (!name || name === cardRef(player)) return;
        const slotPlayer = findPlayer(name);
        if (slotPlayer && canPlayerUseSlot(cardRef(player), { area: "bench", index })) {
          candidates.push({ area: "bench", index, player: slotPlayer });
        }
      });
      const overlay = document.createElement("div");
      overlay.className = "pick-overlay sale-overlay";
      const renderList = () => {
        ensureSwapCardStyle();
        overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
        <div class="pick-dialog-title">إضافة ${esc(player.n)} للتشكيلة</div>
        <div class="swap-card-head">${swapThumbHTML(player)}
          <span class="swap-info"><span class="nm">${esc(player.n)}</span><span class="mt">${player.r} · ${esc(playerPosLabel(player))} · جاي من ${entry.place === "bench" ? "الاحتياطي" : "أضافي"}</span></span>
        </div>
        <p class="note">مفيش خانة فاضية مناسبة. اختار لاعب يطلع.</p>
        ${candidates.length
          ? `<div class="rows">${candidates.map((slot, i) => `<button class="row swap-opt-row" data-store-swap-pick="${i}">${swapThumbHTML(slot.player)}<span class="swap-info"><span class="nm">${esc(slot.player.n)}</span><span class="mt">${slot.player.r} · ${esc(playerPosLabel(slot.player))}${cardSalePrice(slot.player) ? ` · بيع ${formatCoins(cardSalePrice(slot.player))} 🪙` : " · للأضافي"}</span></span><span class="swap-place ${slot.area}">${slot.area === "starter" ? "أساسي" : "احتياطي"}</span></button>`).join("")}</div>`
          : `<p class="note">مفيش لاعب في التشكيلة ينفع يستبدله في الخطة الحالية. جرّب تغيير الخطة من "تشكيلتي"، أو ابيع اللاعب.</p>`}
        <button class="btn g w mt" id="store-swap-back">رجوع</button>
      </div>`;
        overlay.querySelector("#store-swap-back").onclick = () => overlay.remove();
        overlay.querySelectorAll("[data-store-swap-pick]").forEach(button => button.onclick = () =>
          renderMode(candidates[Number(button.dataset.storeSwapPick)]));
      };
      const renderMode = slot => {
        if (!slot) return;
        showStoreSwapPreview(entry, slot, overlay, true, renderList);
      };
      document.body.appendChild(overlay);
      renderList();
    }

    function storeSwapPlayer(entry, slot, overlay, mode, closeDialog, paid) {
      const club = guestProgress.club;
      const player = entry && entry.player;
      if (!club || !player || !slot) return toast("اختار مكانًا مناسبًا");
      const key = slot.area === "starter" ? "starters" : "bench";
      const id = cardRef(player);
      const oldRef = club[key][slot.index];
      const oldPlayer = oldRef && findPlayer(oldRef);
      if (!oldPlayer || oldRef === id || !canPlayerUseSlot(id, slot)) return toast("اختار مكانًا مناسبًا");
      if (entry.place === "store" && clubHasOtherVersion(club, player, oldRef)) {
        return toast("اللاعب موجود بالفعل في التشكيلة النشطة");
      }
      const salePrice = cardSalePrice(oldPlayer);
      if (mode !== "sell" && mode !== "store") mode = salePrice ? "sell" : "store";
      if (mode === "sell" && !salePrice) mode = "store";
      if (mode === "sell" && guestProgress.coins > Number.MAX_SAFE_INTEGER - salePrice) return toast("رصيدك وصل للحد الأقصى للكوينز");
      /* البيع في الاستبدال: السيرفر بيدفع الأول. لو رفض، مفيش لاعب بيتحط ومفيش كارت بيتشال. */
      if (mode === "sell" && !paid) {
        return ggReleaseThen(oldRef, "club_store", salePrice, (price, local) =>
          storeSwapPlayer(entry, slot, overlay, "sell", closeDialog, { price, local }));
      }
      const salePriceFinal = paid && Number.isFinite(paid.price) && paid.price > 0 ? paid.price : salePrice;
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      if (entry.place === "store" && !previousStore.includes(id)) {
        return toast("النسخة لم تعد موجودة في أضافي اللاعبين");
      }
      let nextStore = entry.place === "store"
        ? removeOneClubStoreCopy(previousStore, id)
        : previousStore.slice();
      if (mode === "sell") {
        if (!paid || paid.local) { ggCoinTag("release", "club_store"); guestProgress.coins += salePriceFinal; }
        delete club.assetCosts.players[oldRef];
      } else {
        /* اللاعب الخارج بيتحفظ في أضافي بدل البيع */
        delete club.assetCosts.players[oldRef];
        nextStore = [...nextStore, oldRef];
      }
      if (entry.place === "bench") {
        const benchIndex = club.bench.indexOf(id);
        if (benchIndex !== -1) club.bench[benchIndex] = null;
        club.assetCosts.players[id] = club.assetCosts.players[id] || 0;
      } else {
        club.assetCosts.players[id] = 0;
      }
      club[key][slot.index] = id;
      if (!saveClubStore(nextStore)) { restoreClubProgress(previous); return; }
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      if (typeof closeDialog === "function") closeDialog();
      else overlay.remove();
      toast(mode === "sell"
        ? `اتضاف ${player.n} واتباع ${oldPlayer.n} · +${formatCoins(salePriceFinal)} 🪙`
        : `اتضاف ${player.n} و${oldPlayer.n} اتحفظ في أضافي`);
      screenClubStore();
    }

    function storeSellPlayer(entry, salePrice, paid) {
      if (!entry) return;
      const player = entry.player;
      const price0 = Number.isSafeInteger(salePrice) && salePrice > 0 ? salePrice : cardSalePrice(player);
      if (!price0) return toast("سعر التخلي غير متاح");
      if (guestProgress.coins > Number.MAX_SAFE_INTEGER - price0) return toast("رصيدك وصل للحد الأقصى للكوينز");
      const club = guestProgress.club;
      const previousStore = loadClubStore();
      const id = cardRef(player);
      if (entry.place !== "bench" && !previousStore.includes(id)) {
        return toast("النسخة لم تعد موجودة في أضافي اللاعبين");
      }
      /* السيرفر الأول: لو رفض إضافة الكوينز، الكارت بيفضل في أضافي زي ما هو. */
      if (!paid) {
        return ggReleaseThen(id, "club_store", price0, (price, local) => storeSellPlayer(entry, price, { price, local }));
      }
      const price = paid && Number.isFinite(paid.price) && paid.price > 0 ? paid.price : price0;
      const previous = snapshotClubProgress();
      if (!paid || paid.local) { ggCoinTag("release", "club_store"); guestProgress.coins += price; }
      if (entry.place === "bench" && club) {
        const benchIndex = club.bench.indexOf(id);
        if (benchIndex !== -1) club.bench[benchIndex] = null;
        delete club.assetCosts.players[id];
      } else {
        if (!saveClubStore(removeOneClubStoreCopy(previousStore, id))) {
          restoreClubProgress(previous);
          return;
        }
      }
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      /* نفس سبب sellOwnedSquadPlayer: البيع من أضافي لازم يثبت على السيرفر فورًا،
         وإلا الكارت يرجع تاني بعد reload من tradeInvMerge. */
      if (typeof tradeSoldMark === "function") { try { tradeSoldMark(id); } catch (_) { } }
      if (typeof tradeInvSync === "function") { try { tradeInvSync(true); } catch (_) { } }
      toast(`تم التخلي عن ${player.n} · +${formatCoins(price)} 🪙`);
      screenClubStore();
    }
