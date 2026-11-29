/* ================= SCREENS · 05c-market.js ================= */
    function buyMarketPlayer(player) {
      const club = guestProgress.club;
      const ownedPlayers = club ? [...club.starters, ...club.bench].filter(Boolean) : [];
      if (!Number.isSafeInteger(player.price) || player.price <= 0) return toast("سعر اللاعب محتاج تحديد");
      if (ownedPlayers.includes(player.n) || loadClubStore().includes(player.n)) return toast("اللاعب مملوك بالفعل");
      if (clubHasOtherVersion(club, player, marketContext.target && marketContext.target.replaceName)) return toast("نفس اللاعب موجود في تشكيلتك بنسخة تانية");
      const slot = findPlayerSlot(player, marketContext.target);
      const target = marketContext.target;
      /* التشكيلة كاملة: الشراء بيتحفظ في مخزن اللاعبين بدل ما يترفض */
      if (!slot && !target) {
        if (!club) return toast("اختار تشكيلتك الأول");
        const pendingCosts = club.confirmed ? 0 : clubSetupCostBreakdown(club).total;
        const available = club.confirmed ? guestProgress.coins : guestProgress.coins - pendingCosts;
        if (!Number.isSafeInteger(available) || available < player.price) return toast("رصيد الكوينز غير كافٍ لشراء اللاعب");
        const previous = snapshotClubProgress();
        const storeBefore = loadClubStore();
        guestProgress.coins = available - player.price;
        if (!saveGuestProgress()) { restoreClubProgress(previous); return; }
        if (!addToClubStore(player)) { restoreClubProgress(previous); saveClubStore(storeBefore); return; }
        toast(`اتحفظ ${player.n} في مخزن اللاعبين · ${formatCoins(player.price)} 🪙`);
        screenMarket();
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
      screenMyTeam();
    }

    function openCardSaleDialog(card, onConfirm) {
      const salePrice = cardSalePrice(card);
      if (salePrice === null || salePrice <= 0) {
        toast("سعر البيع غير متاح");
        return;
      }
      if (guestProgress.coins > Number.MAX_SAFE_INTEGER - salePrice) {
        toast("رصيدك وصل للحد الأقصى للكوينز");
        return;
      }
      const loss = card.price - salePrice;
      const returnFocus = document.activeElement;
      const overlay = document.createElement("div");
      overlay.className = "pick-overlay sale-overlay";
      overlay.innerHTML = `
        <div class="pick-dialog" role="dialog" aria-modal="true" aria-labelledby="sale-dialog-title">
          <div class="pick-dialog-title" id="sale-dialog-title">تأكيد بيع الكارت</div>
          <h3>${esc(card.n)}</h3>
          <div class="sale-breakdown">
            <span>السعر الحالي: <b>${formatCoins(card.price)} 🪙</b></span>
            <span class="loss">الخسارة: <b>${formatCoins(loss)} 🪙</b></span>
            <span>هتستلم: <b>${formatCoins(salePrice)} 🪙</b></span>
          </div>
          <div class="pick-actions">
            <button class="btn" type="button" data-confirm-sale>تأكيد البيع</button>
            <button class="btn g" type="button" data-cancel-sale>إلغاء</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);

      const close = () => {
        overlay.remove();
        document.removeEventListener("keydown", handleKeydown);
        if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus();
      };
      const handleKeydown = event => {
        if (event.key === "Escape") close();
      };
      overlay.addEventListener("click", event => {
        if (event.target === overlay) close();
      });
      overlay.querySelector("[data-cancel-sale]").onclick = close;
      overlay.querySelector("[data-confirm-sale]").onclick = () => {
        close();
        onConfirm(salePrice);
      };
      document.addEventListener("keydown", handleKeydown);
      overlay.querySelector("[data-confirm-sale]").focus();
    }

    function sellOwnedSquadPlayer(player) {
      const club = guestProgress.club;
      if (!club || !club.confirmed || !player) return toast("لا يمكن البيع قبل تأكيد التشكيلة");
      const starterIndex = club.starters.indexOf(player.n);
      const benchIndex = club.bench.indexOf(player.n);
      const slot = starterIndex >= 0
        ? { area: "starter", index: starterIndex }
        : benchIndex >= 0 ? { area: "bench", index: benchIndex } : null;
      if (!slot) return toast("اللاعب غير موجود في تشكيلتك");
      openCardSaleDialog(player, salePrice => {
        const currentClub = guestProgress.club;
        const key = slot.area === "starter" ? "starters" : "bench";
        if (!currentClub || !currentClub.confirmed || currentClub[key][slot.index] !== player.n) {
          return toast("اللاعب لم يعد في هذا المكان");
        }
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - salePrice) {
          return toast("رصيدك وصل للحد الأقصى للكوينز");
        }
        const previous = snapshotClubProgress();
        currentClub[key][slot.index] = null;
        delete currentClub.assetCosts.players[player.n];
        guestProgress.coins += salePrice;
        selectedSquadSlot = null;
        showBench = slot.area === "bench";
        if (!commitClubProgress(previous)) return screenMyTeam();
        toast(`تم بيع ${player.n} · +${formatCoins(salePrice)} 🪙`);
        screenMyTeam();
      });
    }

    function sellClubCoach(coachIndex) {
      const club = guestProgress.club;
      const coach = COACHES[coachIndex];
      if (!club || !coach || !club.coaches.includes(coach.n)) {
        return toast("المدرب غير موجود في مجموعتك");
      }
      openCardSaleDialog(coach, salePrice => {
        const currentClub = guestProgress.club;
        if (!currentClub || !currentClub.coaches.includes(coach.n)) {
          return toast("المدرب لم يعد في مجموعتك");
        }
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - salePrice) {
          return toast("رصيدك وصل للحد الأقصى للكوينز");
        }
        const previous = snapshotClubProgress();
        currentClub.coaches = currentClub.coaches.filter(name => name !== coach.n);
        delete currentClub.assetCosts.coaches[coach.n];
        if (currentClub.coach === coach.n) currentClub.coach = currentClub.coaches[0] || null;
        guestProgress.coins += salePrice;
        if (!commitClubProgress(previous)) return screenClubCoaches();
        toast(`تم بيع ${coach.n} · +${formatCoins(salePrice)} 🪙`);
        screenClubCoaches();
      });
    }

    function selectClubCoach(coach) {
      const club = guestProgress.club;
      if (!club || !club.coaches.includes(coach.n)) return toast("المدرب غير موجود في مجموعتك");
      if (club.coach === coach.n) return toast("المدرب الحالي بالفعل");
      club.coach = coach.n;
      saveGuestProgress();
      toast(`المدرب الحالي: ${coach.n}`);
      screenMyTeam();
    }

    function openClubCoachSwap() {
      const club = guestProgress.club;
      if (!club || !club.coach) return toast("اختار مدربك الأول");
      openMarket("COACH", { kind: "coach", replaceName: club.coach }, "coaches");
    }

    function removeDraftClubCoach(coachIndex) {
      const club = guestProgress.club;
      const coach = COACHES[coachIndex];
      if (!club || club.confirmed || !coach || !club.coaches.includes(coach.n)) {
        return toast("لا يمكن إزالة المدرب من هنا");
      }
      const previous = snapshotClubProgress();
      club.coaches = club.coaches.filter(name => name !== coach.n);
      delete club.assetCosts.coaches[coach.n];
      if (club.coach === coach.n) club.coach = club.coaches[0] || null;
      if (!commitClubProgress(previous)) return screenClubCoaches();
      toast(`تمت إزالة ${coach.n} قبل التأكيد`);
      screenClubCoaches();
    }

    function screenClubCoaches() {
      _origPush(screenClubCoaches);
      const club = guestProgress.club;
      if (!club) return screenMyTeam();
      const coaches = club.coaches
        .map(name => COACHES.find(coach => coach.n === name))
        .filter(Boolean);
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">مدربو تشكيلتي</span><span class="cnt">${coaches.length} مدرب</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  ${coaches.length ? `<div class="rows">${coaches.map(coach => {
        const salePrice = cardSalePrice(coach);
        const canSell = salePrice !== null && salePrice > 0;
        const action = !club.confirmed
          ? `<button class="btn g sm" data-remove-draft-coach="${COACHES.indexOf(coach)}">إزالة</button>`
          : club.coach === coach.n
            ? ""
            : `<button class="btn g sm sell" data-sell-coach="${COACHES.indexOf(coach)}" ${canSell ? "" : "disabled"}>بيع</button>`;
        return `<div class="row">
      <span class="n">${esc(coach.n)} · تقييم ${coach.r}</span>
      <div class="coach-collection-actions">
        <button class="btn g sm" data-select-coach="${COACHES.indexOf(coach)}" ${club.coach === coach.n ? "disabled" : ""}>
          ${club.coach === coach.n ? "الحالي" : "اختيار"}
        </button>
        ${action}
      </div>
    </div>`;
      }).join("")}</div>` : `<p class="note">لسه ماعندكش مدربين. أضف مدربًا من السوق.</p>`}
  <button class="btn g w mt" id="swap-club-coach" ${club.coach ? "" : "disabled"}>تبديل المدرب الحالي</button>
  <button class="btn w mt" id="add-club-coach">إضافة مدربين من السوق</button>`;
      $("bk").onclick = screenMyTeam;
      $("add-club-coach").onclick = () => openMarket("COACH", { kind: "coach" }, "coaches");
      $("swap-club-coach").onclick = openClubCoachSwap;
      app.querySelectorAll("[data-select-coach]").forEach(button => {
        button.onclick = () => selectClubCoach(COACHES[Number(button.dataset.selectCoach)]);
      });
      app.querySelectorAll("[data-sell-coach]").forEach(button => {
        button.onclick = () => sellClubCoach(Number(button.dataset.sellCoach));
      });
      app.querySelectorAll("[data-remove-draft-coach]").forEach(button => {
        button.onclick = () => removeDraftClubCoach(Number(button.dataset.removeDraftCoach));
      });
    }

    function screenMarket() {
      _origPush(screenMarket);
      const { target, returnTo } = marketContext;
      const position = target && target.kind === "coach" ? "COACH" : marketContext.position;
      const isCoachMarket = position === "COACH";
      const isFormationMarket = position === "FORMATION";
      /* تاب الحزم هو واجهة هدايا البداية وحزم الخانات لما مفيش مركز محدد؛ "لاعبون" بيوصل للسوق المباشر */
      const isPacksMarket = !target && position === "PACKS";
      const listPosition = position === "PLAYERS" ? "ALL" : position;
      const ownedPlayers = guestProgress.club
        ? [...guestProgress.club.starters, ...guestProgress.club.bench].filter(Boolean)
        : [];
      const pendingClubCost = guestProgress.club && !guestProgress.club.confirmed
        ? clubSetupCostBreakdown(guestProgress.club).total
        : 0;
      /* Managers are listed best first so the elite names lead the market. */
      const items = isPacksMarket ? [] : isCoachMarket
        ? COACHES.slice().sort((a, b) => b.r - a.r || a.price - b.price)
        : isFormationMarket ? FORMATIONS :
          P.filter(player => marketPositionMatches(player, listPosition, marketContext.roles, target))
            .sort((a, b) => b.r - a.r || a.n.localeCompare(b.n));
      const roleFilters = MARKET_ROLE_FILTERS;
      const filterCount = marketContext.roles.length +
        (marketContext.ratingMin || marketContext.ratingMax ? 1 : 0) + (marketContext.priceMin || marketContext.priceMax ? 1 : 0);
      const categoryOptions = [["PLAYERS", "لاعبون"], ["COACH", "مدربون"], ["FORMATION", "تشكيلات"], ["PACKS", "🎁 حزم"]];
      const pendingGifts = SlotPacks && typeof SlotPacks.pendingCount === "function" ? SlotPacks.pendingCount() : 0;
      if (!document.getElementById("gg-market-tabs-style")) {
        const tabStyle = document.createElement("style");
        tabStyle.id = "gg-market-tabs-style";
        tabStyle.textContent = `.market-main-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:10px 0 2px}
.market-main-tab{appearance:none;-webkit-appearance:none;position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:42px;padding:8px 6px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .12s ease}
.market-main-tab.gift-glow{border-color:rgba(245,197,66,.7);box-shadow:0 0 10px rgba(245,197,66,.5),0 0 22px rgba(245,197,66,.2);animation:gg-gift-glow 1.6s ease-in-out infinite}
.gift-count-badge{position:absolute;top:-7px;left:-7px;z-index:2;min-width:19px;height:19px;padding:0 5px;border-radius:999px;background:linear-gradient(135deg,#f5c542,#d89b00);color:#1a1200;font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35)}
@keyframes gg-gift-glow{0%,100%{box-shadow:0 0 8px rgba(245,197,66,.35)}50%{box-shadow:0 0 16px rgba(245,197,66,.7),0 0 26px rgba(245,197,66,.28)}}
.market-main-tab.is-main{grid-column:1/-1;min-height:46px;font-size:14px;background:var(--card2);border-color:rgba(46,224,138,.28)}
.market-main-tab:active{transform:scale(.98)}
.market-main-tab.active{background:var(--ac);color:#04150d;border-color:transparent;box-shadow:0 6px 16px rgba(46,224,138,.2)}`;
        document.head.appendChild(tabStyle);
      }
      const activeTab = position === "ALL" ? "PLAYERS" : position;
      /* زرار اللاعبين لوحده بالعرض في أول صف، والتلاتة التانيين تحته في شبكة 2×2.
         تاب الحزم بيتوهج وعليه عدد الهدايا المستلمة اللي لسه ماتفتحتش */
      const marketTabs = `<div class="market-main-tabs" role="tablist">${categoryOptions.map(([value,label]) => `<button type="button" role="tab" aria-selected="${activeTab === value}" class="market-main-tab ${value === "PLAYERS" ? "is-main" : ""} ${activeTab === value ? "active" : ""} ${value === "PACKS" && pendingGifts ? "gift-glow" : ""}" data-market-category="${value}">${label}${value === "PACKS" && pendingGifts ? `<span class="gift-count-badge">${pendingGifts}</span>` : ""}</button>`).join("")}</div>`;
      const marketFilterControls = `<div class="market-filter-wrap"><div class="market-actions">
        ${isPacksMarket ? "" : `<button type="button" class="market-filter-toggle" id="market-filter-toggle" aria-expanded="${marketContext.filtersOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16l-6.5 7.2V19l-3 1v-7.8L4 5z"/></svg><span>تصفية السوق</span>${filterCount ? `<span class="market-filter-count">${filterCount}</span>` : ""}</button>`}${isPacksMarket ? "" : `<button type="button" class="market-search-toggle" id="market-search-toggle" aria-label="بحث" title="بحث" aria-expanded="${marketContext.searchOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 5 5"></path></svg></button>`}</div>${marketTabs}<div class="market-search-box" ${marketContext.searchOpen ? "" : "hidden"}><input class="market-search" id="market-search" type="search" dir="auto" placeholder="ابحث بالاسم..." aria-label="بحث في السوق" autocomplete="off" value="${esc(marketContext.query)}"></div><div class="market-filter-panel" ${marketContext.filtersOpen ? "" : "hidden"}>
          <div class="market-filter-fields">
            ${isPacksMarket || isCoachMarket || isFormationMarket ? "" : `<label>أقل تقييم<input type="number" id="market-rating-min" min="1" max="99" inputmode="numeric" placeholder="من" value="${esc(marketContext.ratingMin)}"></label><label>أعلى تقييم<input type="number" id="market-rating-max" min="1" max="99" inputmode="numeric" placeholder="إلى" value="${esc(marketContext.ratingMax)}"></label><label>أقل سعر 🪙<input type="number" id="market-price-min" min="0" inputmode="numeric" placeholder="من" value="${esc(marketContext.priceMin)}"></label><label>أعلى سعر 🪙<input type="number" id="market-price-max" min="0" inputmode="numeric" placeholder="إلى" value="${esc(marketContext.priceMax)}"></label>`}
          </div>
          ${!isPacksMarket && !isCoachMarket && !isFormationMarket ? `<div class="market-position-choices" aria-label="اختيار المراكز">${roleFilters.map(([role,label,title]) => `<button type="button" class="market-position-choice ${marketContext.roles.includes(role) ? "active" : ""}" data-market-role="${role}" title="${title}" aria-pressed="${marketContext.roles.includes(role)}">${label}</button>`).join("")}</div>` : ""}
          ${filterCount ? `<button type="button" class="market-filter-clear" id="clear-market-filters">مسح التحديدات</button>` : ""}
        </div></div>`;      const marketItems = isPacksMarket ? SlotPacks.render() : isCoachMarket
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
            <button class="btn g sm market-price ${owned ? "owned" : ""}" data-buy-coach="${COACHES.indexOf(coach)}" ${owned || !guestProgress.club || !hasPrice || !canAfford ? "disabled" : ""}>${label}</button>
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
                ${active || owned || !guestProgress.club || !canAfford ? "disabled" : ""}>${label}</button>
            </div>`;
          }).join("")
          : items.map(player => {
            const owned = ownedPlayers.includes(player.n);
            const slot = owned ? null : findPlayerSlot(player, target);
            const otherVersion = !owned && guestProgress.club &&
              clubHasOtherVersion(guestProgress.club, player, target && target.replaceName);
            const hasPrice = Number.isSafeInteger(player.price) && player.price > 0;
            const replacing = target && target.kind === "player" && target.replaceName;
            const refund = replacing && guestProgress.club
              ? guestProgress.club.assetCosts.players[target.replaceName] || 0
              : 0;
            const available = guestProgress.club && guestProgress.club.confirmed
              ? guestProgress.coins + refund
              : guestProgress.coins - (pendingClubCost - refund);
            const canAfford = !guestProgress.club || Number.isSafeInteger(available) && available >= player.price;
            const difference = player.price - refund;
            const salePrice = cardSalePrice(player);

            const canSellOwned = owned && !target && guestProgress.club && guestProgress.club.confirmed &&
              salePrice !== null && salePrice > 0;
            /* The price already sits above the button, so the action label stays short
               enough for the narrow grid column. */
            const label = owned ? canSellOwned ? `بيع · ${formatCoins(salePrice)} 🪙` : "مملوك" :
              !guestProgress.club ? "اختار تشكيلتك" :
                !hasPrice ? "مقترح" : otherVersion ? "نسخة تانية معاك" : !slot ? "للمخزن" :
                  !canAfford ? "رصيد غير كافٍ" :
                    `${replacing ? "تبديل" : guestProgress.club.confirmed ? "شراء" : "اختيار"}`;
            const actionAttribute = canSellOwned
              ? `data-sell-market-player="${P.indexOf(player)}"`
              : `data-buy-player="${P.indexOf(player)}"`;
            const disabled = canSellOwned
              ? ""
              : owned || !hasPrice || !canAfford ? "disabled" : "";
            return `<div class="market-item player-market-card" data-market-search-item data-market-player data-market-rating="${player.r}" data-market-price="${hasPrice ? player.price : ""}">
            ${cardHTML(player, "market-player-card")}
            <small class="market-item-price">${hasPrice
                ? `السعر ${formatCoins(player.price)} 🪙${replacing ? ` · ${difference < 0 ? `استرداد ${formatCoins(-difference)}` : `الفرق ${formatCoins(difference)}`}` : ""}`
                : `السعر غير متاح · المقترح ${formatCoins(player.suggestedPrice)} 🪙`}</small>
            <button class="btn g sm market-price ${owned && !canSellOwned ? "owned" : ""}" ${actionAttribute} ${disabled}>${label}</button>
          </div>`;
          }).join("");
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">السوق</span><span class="cnt">${isPacksMarket ? "الحزم" : isCoachMarket ? "المدربين" : isFormationMarket ? "التشكيلات" : "اللاعبين"}</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="wallet-badge">🪙 <b>${formatCoins(guestProgress.coins)}</b></div>
  ${marketFilterControls}
  <div class="market-list ${!isPacksMarket && !isFormationMarket ? "player-grid" : ""}" id="market-list">
    ${marketItems
          ? marketItems
          : `<div class="rows" data-market-empty><div class="row"><span class="n">مفيش عناصر متاحة في القسم ده.</span></div></div>`}
    <div class="rows market-search-empty" id="market-search-empty" hidden><div class="row"><span class="n">مفيش نتائج مطابقة للبحث.</span></div></div>
  </div>`;
      $("bk").onclick = returnTo === "coaches" ? screenClubCoaches :
        returnTo === "team" ? screenMyTeam : screenHome;
      const marketSearch = $("market-search");
      const applyMarketSearch = () => {
        const ratingMinInput = $("market-rating-min"), ratingMaxInput = $("market-rating-max");
        const priceMinInput = $("market-price-min"), priceMaxInput = $("market-price-max");
        const readBound = input => input && input.value.trim() !== "" ? Number(input.value) : null;
        const ratingMin = readBound(ratingMinInput), ratingMax = readBound(ratingMaxInput);
        const priceMin = readBound(priceMinInput), priceMax = readBound(priceMaxInput);
        if (ratingMinInput) marketContext.ratingMin = ratingMinInput.value;
        if (ratingMaxInput) marketContext.ratingMax = ratingMaxInput.value;
        if (priceMinInput) marketContext.priceMin = priceMinInput.value;
        if (priceMaxInput) marketContext.priceMax = priceMaxInput.value;
        const query = marketSearch ? marketSearch.value.trim().toLocaleLowerCase() : "";
        if (marketSearch) marketContext.query = marketSearch.value;
        let hasMatch = false;
        app.querySelectorAll("[data-market-search-item]").forEach(item => {
          let matches = !query || item.textContent.toLocaleLowerCase().includes(query);
          if (matches && item.hasAttribute("data-market-player")) {
            const rating = Number(item.dataset.marketRating), price = item.dataset.marketPrice === "" ? null : Number(item.dataset.marketPrice);
            if (ratingMin !== null && rating < ratingMin || ratingMax !== null && rating > ratingMax || priceMin !== null && (price === null || price < priceMin) || priceMax !== null && (price === null || price > priceMax)) matches = false;
          }
          item.hidden = !matches; if (matches) hasMatch = true;
        });
        const emptyMarket = app.querySelector("[data-market-empty]");
        if (emptyMarket) emptyMarket.hidden = !!query || ratingMin !== null || ratingMax !== null || priceMin !== null || priceMax !== null;
        const emptySearch = $("market-search-empty"); if (emptySearch) emptySearch.hidden = !query && ratingMin === null && ratingMax === null && priceMin === null && priceMax === null || hasMatch;
      };
      if (marketSearch) marketSearch.oninput = applyMarketSearch;
      app.querySelectorAll(".market-filter-panel input").forEach(input => { input.oninput = applyMarketSearch });
      applyMarketSearch();
      const toggle = $("market-filter-toggle"); if (toggle) toggle.onclick = () => { marketContext.filtersOpen = !marketContext.filtersOpen; screenMarket(); };
      const searchToggle = $("market-search-toggle"); if (searchToggle) searchToggle.onclick = () => { marketContext.searchOpen = !marketContext.searchOpen; screenMarket(); if (marketContext.searchOpen) $("market-search").focus(); };
      app.querySelectorAll("[data-market-category]").forEach(button => button.onclick = () => { marketContext.position = button.dataset.marketCategory; marketContext.target = null; marketContext.roles = []; screenMarket(); });
      app.querySelectorAll("[data-market-role]").forEach(button => button.onclick = () => {
        const role = button.dataset.marketRole;
        marketContext.roles = marketContext.roles.includes(role) ? marketContext.roles.filter(value => value !== role) : [...marketContext.roles, role];
        screenMarket();
      });
      const clearFilters = $("clear-market-filters"); if (clearFilters) clearFilters.onclick = () => { Object.assign(marketContext,{roles:[],ratingMin:"",ratingMax:"",priceMin:"",priceMax:""}); screenMarket(); };
      app.querySelectorAll("[data-buy-player]").forEach(button => {
        button.onclick = () => buyMarketPlayer(P[Number(button.dataset.buyPlayer)]);
      });
      app.querySelectorAll("[data-sell-market-player]").forEach(button => {
        button.onclick = () => sellOwnedSquadPlayer(P[Number(button.dataset.sellMarketPlayer)]);
      });
      app.querySelectorAll("[data-buy-coach]").forEach(button => {
        button.onclick = () => buyMarketCoach(COACHES[Number(button.dataset.buyCoach)]);
      });
      app.querySelectorAll("[data-buy-formation]").forEach(button => {
        button.onclick = () => buyMarketFormation(FORMATIONS[Number(button.dataset.buyFormation)]);
      });
      if (isPacksMarket) SlotPacks.bind();
    }

    function screenHow() {
      _origPush(screenHow);
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">إزاي تلعب</span><span class="cnt">القواعد</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="rows rows-text">
    <div class="row"><span class="n">١. اختار كارت من 4</span></div>
    <div class="row"><span class="n">كل مركز فيه 4 كروت مقلوبة — اختار واحد واكشفه.</span></div>
    <div class="row"><span class="n">٢. عندك تغيير واحد</span></div>
    <div class="row"><span class="n">في كل مركز تقدر تغيّر الكارت مرة واحدة بس.</span></div>
    <div class="row"><span class="n">٣. الخصم بيختار</span></div>
    <div class="row"><span class="n">بعد اختيارك بيظهر اختيار الخصم — الأخضر اختاره والأحمر غيّره.</span></div>
    <div class="row"><span class="n">٤. اختار مدربك من ٤ كروت بعد ما تكمل فريقك.</span></div>
    <div class="row"><span class="n">تقييم المدرب يزود أو يقلل قوة فريقك بالنسبة الموضحة على كارت المدرب.</span></div>
    <div class="row"><span class="n">٥. النتيجة</span></div>
    <div class="row"><span class="n">تقييم فريقك بيحدد فرصك في الفوز، لكن النتيجة بتتحسم في الملعب: التعادل أو الخسارة واردين حتى لو فريقك الأقوى.</span></div>
  </div>
  <button class="btn w mt" id="go">يلا نبدأ</button>`;
      $("bk").onclick = screenHome;
      $("go").onclick = screenModes;
    }

    function screenModes() {
      gameLive = false;
      cancelGameTimers(); killNet();
      _origPush(screenModes);
      app.innerHTML = `
  <main class="play-menu">
    <header class="hdr"><div class="l"><span class="pos">اختار طريقة اللعب</span><span class="cnt">ابدأ مباراة بتشكيلتك أو كوّن فريق بالدريفت</span></div><button class="btn g sm" id="bk">رجوع</button></header>
    <button class="play-club-card" id="mClub"><span class="play-mode-icon">🏟️</span><span class="play-mode-copy"><b>مباريات تشكيلتي</b><small>العب بفريقك ومدربك والبدلاء</small></span><span class="play-mode-arrow">‹</span></button>
    <button class="play-club-card secondary" id="mDraft"><span class="play-mode-icon">🃏</span><span class="play-mode-copy"><b>دريفت الكروت</b><small>اكشف الكروت وكوّن فريقك جولة بجولة</small></span><span class="play-mode-arrow">‹</span></button>
    <button class="play-club-card secondary" id="mEvents"><span class="play-mode-icon">🏆</span><span class="play-mode-copy"><b>الأحداث والبطولات</b><small>نافس الكمبيوتر في بطولة إقصائية واربح فرصة حزمة</small></span><span class="play-mode-arrow">‹</span></button>
  </main>`;
      $("bk").onclick = screenHome;
      $("mClub").onclick = screenClubModes;
      $("mDraft").onclick = screenDraftModes;
      $("mEvents").onclick = screenEvents;
    }


/* ================= حزم المراكز (جديد) ================= */
    /* 1) هدايا البداية: 4 خانات (حراسة/دفاع/وسط/هجوم). كل خانة بتتكشف بحظ عشوائي لفئة (ضعيفة/متوسطة/عالية/أسطورية)،
          وبعدين تفتح الحزمة وتطلع لاعبين المركز ده بعدد خانات التشكيلة (4-3-3 = حارس + 4 دفاع + 3 وسط + 3 هجوم).
       2) حزمة خانة بفلوس: لاعب واحد لمركز، فئته بالحظ. تشتغل حتى لو التشكيلة كاملة (اللاعب بيروح احتياطي أو تستبدل/تبيع).
       قاعدة السحب: كل لاعب بيظهر مرة واحدة (اللي معاك بأي نسخة بيطلع من السحب). */
    const SlotPacks = (function () {
    /* --- الإعدادات: عدّل الأرقام من هنا بس --- */
    const SLOT_PACK_PRICE = 1200000;           /* سعر حزمة الخانة الواحدة */
    /* حدود الفئات بالتقييم: منخفضة 80-83 · متوسطة 84-86 · عالية 87-90 · أسطورية 91 وأكتر (الرقم الحدودي بيروح للفئة الأعلى) */
    const SP_TIERS = {
      low:    { name: "منخفضة", min: 0,  max: 84,  cls: "sp-low" },
      mid:    { name: "متوسطة", min: 84, max: 87,  cls: "sp-mid" },
      high:   { name: "عالية",  min: 87, max: 91,  cls: "sp-high" },
      legend: { name: "أسطورية", min: 91, max: 100, cls: "sp-legend" }
    };
    const SP_ORDER = ["low", "mid", "high", "legend"];
    /* نسب الحظ لفئة الحزمة */
    const STARTER_ODDS   = { low: 0.55, mid: 0.30, high: 0.12, legend: 0.03 };
    const SLOT_PACK_ODDS = { low: 0.40, mid: 0.40, high: 0.17, legend: 0.03 };
    const SP_GROUPS = {
      G: { name: "حراسة المرمى", icon: "🧤" },
      D: { name: "الدفاع", icon: "🛡️" },
      M: { name: "الوسط", icon: "🎯" },
      F: { name: "الهجوم", icon: "⚽" }
    };
    const SP_GROUP_ORDER = ["G", "D", "M", "F"];
    const STARTER_KEY = "gg_starter_gifts_v1";
    /* ----------------------------------------- */

    const tierOf = rating => SP_ORDER.find(id => rating < SP_TIERS[id].max) || "legend";
    const oddsText = odds => SP_ORDER.slice().reverse().map(id => `${SP_TIERS[id].name} ${Math.round(odds[id] * 100)}٪`).join(" · ");
    const rangeText = () => `منخفضة 80-83 · متوسطة 84-86 · عالية 87-90 · أسطورية 91+`;

    function rollTier(odds) {
      let roll = Math.random() * SP_ORDER.reduce((s, id) => s + odds[id], 0);
      for (const id of SP_ORDER) { roll -= odds[id]; if (roll <= 0) return id; }
      return "low";
    }

    /* حالة هدايا البداية: { G: {tier|null, opened}, ... } أو null */
    function loadGifts() {
      try {
        const saved = JSON.parse(localStorage.getItem(STARTER_KEY) || "null");
        if (saved && SP_GROUP_ORDER.every(g => saved[g] && typeof saved[g].opened === "boolean" &&
          (saved[g].tier === null || SP_TIERS[saved[g].tier]))) {
          /* ترقية الحفظ القديم: اللي كشف فئة أو فتح هدية قبل ميزة الاستلام يتحسب مستلمها */
          SP_GROUP_ORDER.forEach(g => { if (typeof saved[g].claimed !== "boolean") saved[g].claimed = saved[g].tier !== null || saved[g].opened; });
          return saved;
        }
      } catch (_) { }
      return null;
    }
    function saveGifts(state) {
      try {
        if (state) localStorage.setItem(STARTER_KEY, JSON.stringify(state)); else localStorage.removeItem(STARTER_KEY);
        return true;
      } catch (_) { toast("تعذر حفظ التقدم على هذا الجهاز"); return false; }
    }
    const clubIsEmpty = club => ![...club.starters, ...club.bench].some(Boolean);
    /* الخطة اللي بتتحسب عليها خانات الهدايا: خطة التشكيلة لو موجودة، وإلا 4-3-3 الافتراضية */
    const giftFormation = () => (guestProgress.club && guestProgress.club.formation) || DEFAULT_FORMATION;

    /* هدايا البداية بقت تظهر أول ما تفتح اللعبة، من غير أي شرط: مش لازم تختار تشكيلة
       ولا تكون التشكيلة فاضية. بتفضل محفوظة لحد ما تفتح الأربعة، ولو مسحت البيانات بترجع من الأول. */
    function giftState() {
      const club = guestProgress.club;
      const saved = loadGifts();
      const allOpened = !!saved && SP_GROUP_ORDER.every(g => saved[g].opened);
      if (saved && !(allOpened && !club)) return saved;
      const fresh = Object.fromEntries(SP_GROUP_ORDER.map(g => [g, { tier: null, opened: false, claimed: false }]));
      return saveGifts(fresh) ? fresh : null;
    }

    /* خانات الأساسي: كام فاضية وكام إجمالي لمركز (بتشتغل حتى قبل اختيار التشكيلة) */
    function slotCounts(group) {
      const club = guestProgress.club;
      const positions = formationSlots(giftFormation());
      const starters = (club && club.starters) || [];
      let total = 0, empty = 0;
      positions.forEach((pos, i) => { if (pos === group) { total++; if (!starters[i]) empty++; } });
      return { total, empty };
    }

    /* هدايا البداية دايمًا على قد 4-3-3: حارس + 4 دفاع + 3 وسط + 3 هجوم، والوسط لاعبين CM بس.
       لو تشكيلتك الحالية 4-3-3 بنحسب الخانات الفاضية بس، ولو تشكيلة تانية بنعطيك العدد الكامل (الزيادة تروح الاحتياطي أو المخزن). */
    const GIFT_FORMATION = "4-3-3";
    function giftSlotCounts(group) {
      const club = guestProgress.club;
      const positions = formationSlots(GIFT_FORMATION), roles = formationRoleSlots(GIFT_FORMATION);
      const starters = club && club.formation === GIFT_FORMATION ? (club.starters || []) : [];
      let total = 0, empty = 0;
      const emptyRoles = [];
      positions.forEach((pos, i) => { if (pos === group) { total++; if (!starters[i]) { empty++; emptyRoles.push(roles[i]); } } });
      return { total, empty, roles: emptyRoles };
    }

    const spOwned = player => clubHasOtherVersion(guestProgress.club, player, null);

    /* عدد الهدايا المستلمة اللي لسه ماتفتحتش (ده اللي بيوهّج زرار السوق وتاب الحزم).
       بيرجع 0 لو مفيش حفظ لسه، عشان التوهج مايظهرش إلا بعد الاستلام. */
    function pendingCount() {
      const state = loadGifts();
      return state ? SP_GROUP_ORDER.filter(g => state[g].claimed && !state[g].opened).length : 0;
    }

    /* الاستلام من الشاشة الرئيسية: بيحوّل الهدايا لحزم مستنية الفتح في السوق، من غير كشف ولا فتح */
    function claimAllGifts(after) {
      const state = giftState();
      if (!state) return;
      let changed = false;
      SP_GROUP_ORDER.forEach(g => { if (!state[g].claimed && !state[g].opened) { state[g].claimed = true; changed = true; } });
      if (changed && !saveGifts(state)) return;
      if (changed) toast("استلمت هداياك 🎁 · افتحها من السوق، تاب الحزم");
      (typeof after === "function" ? after : screenHome)();
    }

    /* سحب n لاعبين من فئة ومركز؛ لو الفئة خلصت ننزل/نطلع لأقرب فئة. كل لاعب مرة واحدة */
    function drawFromTier(group, tierId, count, roles) {
      const picked = [], used = new Set();
      const start = SP_ORDER.indexOf(tierId);
      const order = SP_ORDER.slice().sort((a, b) => Math.abs(SP_ORDER.indexOf(a) - start) - Math.abs(SP_ORDER.indexOf(b) - start) ||
        SP_ORDER.indexOf(a) - SP_ORDER.indexOf(b));
      for (let i = 0; i < count; i++) {
        const role = roles && roles[i];
        for (const id of order) {
          const list = P.filter(player => player.p === group && (!role || playsRole(player, role)) && tierOf(player.r) === id &&
            !used.has(player.pid) && !spOwned(player));
          if (!list.length) continue;
          const player = list[Math.floor(Math.random() * list.length)];
          used.add(player.pid); picked.push(player);
          break;
        }
      }
      return picked;
    }

    function ensureStyle() {
      if (document.getElementById("gg-sp-style")) return;
      const style = document.createElement("style");
      style.id = "gg-sp-style";
      style.textContent = `
.sp-tabs{display:flex;gap:8px;margin:4px 0 12px}
.sp-tab{flex:1;padding:10px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;font:inherit;font-weight:700;cursor:pointer}
.sp-tab.active{background:linear-gradient(135deg,#f5c542,#d89b00);color:#1a1200;border-color:transparent}
.sp-sec{margin:14px 0 6px}
.sp-note{font-size:12px;opacity:.75;margin:2px 0 8px;line-height:1.6}
.sp-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.sp-tile{display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;text-align:center;padding:14px 8px;min-height:104px;border-radius:14px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;font:inherit;cursor:pointer}
.sp-tile:disabled{opacity:.45;cursor:default}
.sp-tile .sp-ic{font-size:26px}
.sp-tile small{font-size:11px;opacity:.85;line-height:1.5}
.sp-tile .sp-price{font-weight:800;color:#f5c542}
.sp-low{border-color:#8d99a6!important}.sp-mid{border-color:#4aa3ff!important;background:rgba(74,163,255,.12)!important}
.sp-high{border-color:#b56bff!important;background:rgba(181,107,255,.16)!important}
.sp-legend{border-color:#ffc83d!important;background:linear-gradient(135deg,rgba(255,200,61,.28),rgba(255,120,30,.2))!important;box-shadow:0 0 14px rgba(255,200,61,.45)}
.sp-done{opacity:.5}
.sp-locked{opacity:.55}
.sp-overlay{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:14px;overflow:auto}
.sp-box{width:100%;max-width:420px;max-height:96vh;overflow:auto;background:#10161f;border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:16px;text-align:center}
.sp-title{font-weight:800;font-size:17px;margin-bottom:10px}
.sp-back{width:96px;height:132px;margin:8px auto;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:800;background:linear-gradient(135deg,#243247,#0d1522);border:2px solid #f5c542;animation:sp-flip .9s ease-in-out infinite alternate}
@keyframes sp-flip{from{transform:rotateY(0)}to{transform:rotateY(180deg)}}
.sp-cards{display:grid;gap:8px;justify-items:center;margin:8px 0}.sp-cards>*{width:100%;max-width:150px}.sp-cards.n1>*{max-width:200px}
.sp-tier-big{font-size:26px;font-weight:900;padding:18px;border-radius:14px;border:2px solid;margin:8px 0}
`;
      document.head.appendChild(style);
    }

    function overlay(inner) {
      ensureStyle();
      document.getElementById("sp-overlay")?.remove();
      const el = document.createElement("div");
      el.id = "sp-overlay"; el.className = "sp-overlay";
      el.innerHTML = `<div class="sp-box" role="dialog" aria-modal="true">${inner}</div>`;
      document.body.appendChild(el);
      return el;
    }

    /* كشف الفئة (هدية البداية): كارت بيتقلب ويظهر الفئة */
    function showTierReveal(group, tierId, done) {
      const tier = SP_TIERS[tierId];
      const el = overlay(`<div class="sp-title">${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}</div><div class="sp-back">؟</div>`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}</div>
          <div class="sp-tier-big ${tier.cls}">${tier.name}</div>
          <p class="sp-note">افتح الحزمة من الشاشة اللي بعدها لتشوف اللاعبين.</p>
          <button class="btn w" id="sp-ok">تمام</button>`;
        $("sp-ok").onclick = () => { el.remove(); done(); };
      }, 900);
    }

    /* كشف اللاعبين */
    function showPlayersReveal(title, tierId, players, note, done) {
      const tier = SP_TIERS[tierId];
      const el = overlay(`<div class="sp-title">${title}</div><div class="sp-back">؟</div>`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${title} · <span class="${tier.cls}" style="padding:2px 8px;border-radius:8px;border:1px solid">${tier.name}</span></div>
          <div class="sp-cards n${players.length}" style="grid-template-columns:repeat(${players.length === 1 ? 1 : players.length <= 4 ? 2 : 3},1fr)">${players.map(p => cardHTML(p, "pack-player-card")).join("")}</div>
          <p class="sp-note">${note}</p><button class="btn w" id="sp-ok">تم</button>`;
        $("sp-ok").onclick = () => { el.remove(); done(); };
      }, 900);
    }

    /* خانة أساسية فاضية في نفس مجموعة المركز: الدور الأساسي ← دور إضافي ← أي خانة في المجموعة */
    function groupStarterIndex(player, group) {
      const club = guestProgress.club;
      const positions = formationSlots(club.formation), roles = formationRoleSlots(club.formation);
      const free = positions.map((pos, i) => (pos === group && club.starters[i] === null) ? i : -1).filter(i => i !== -1);
      return free.find(i => roles[i] === player.role) ??
        free.find(i => playsRole(player, roles[i])) ?? (free.length ? free[0] : -1);
    }

    /* بيحط اللاعب في خانة مركزه بالظبط (عشان التشكيلة تكمل صح)؛ لو مفيش خانة فاضية: احتياطي، ولو مفيش: "full" */
    function addPlayersToClub(players, group) {
      const club = guestProgress.club;
      const statuses = [];
      for (const player of players) {
        if (clubHasOtherVersion(club, player, null)) { statuses.push("already-owned"); continue; }
        const index = groupStarterIndex(player, group);
        if (index !== -1) {
          club.starters[index] = player.n;
          club.assetCosts.players[player.n] = 0;
          statuses.push("added");
          continue;
        }
        const reserve = BENCH_SLOT_POSITIONS.findIndex((pos, i) =>
          club.bench[i] === null && (pos === null || playsGroup(player, pos)));
        if (reserve === -1) {
          /* التشكيلة كاملة: اللاعب بيتحفظ في مخزن اللاعبين بدل ما يضيع */
          statuses.push(addToClubStore(player) ? "storage" : "full");
          continue;
        }
        club.bench[reserve] = player.n;
        club.assetCosts.players[player.n] = 0;
        showBench = true;
        statuses.push("bench");
      }
      return statuses;
    }

    /* --- هدايا البداية --- */
    /* لو فتحت هدية قبل ما تختار تشكيلة، بنجهز تشكيلة 4-3-3 مجانية عشان اللاعبين ينزلوا في خاناتهم */
    function ensureGiftClub() {
      if (guestProgress.club) return true;
      const previous = snapshotClubProgress();
      const formation = DEFAULT_FORMATION;
      guestProgress.club = {
        formation,
        confirmed: false,
        ownedFormations: [formation],
        starters: Array(11).fill(null),
        bench: Array(12).fill(null),
        coaches: [],
        coach: null,
        assetCosts: { players: {}, coaches: {}, formations: { [formation]: 0 } }
      };
      try {
        if (typeof starKeeperPendingPlayers !== "undefined" && Array.isArray(starKeeperPendingPlayers) && starKeeperPendingPlayers.length) {
          starKeeperPendingPlayers.slice().forEach(name => {
            const player = findPlayer(name);
            const slot = player && findPlayerSlot(player, null);
            if (!slot) return;
            guestProgress.club[slot.key][slot.index] = name;
            guestProgress.club.assetCosts.players[name] = 0;
            starKeeperPendingPlayers = starKeeperPendingPlayers.filter(pending => pending !== name);
          });
          if (typeof saveStarKeeperPlayerClaims === "function") saveStarKeeperPlayerClaims();
        }
      } catch (_) { }
      if (!commitClubProgress(previous)) return false;
      toast(`جهزتلك تشكيلة ${formation} · تقدر تغيرها مجانًا من "تشكيلتي" قبل التأكيد`);
      return true;
    }

    function revealGift(group, after) {
      const done = typeof after === "function" ? after : screenMarket;
      const state = giftState();
      if (!state || !state[group].claimed || state[group].tier || state[group].opened) return;
      const tier = rollTier(STARTER_ODDS);
      state[group].tier = tier;
      if (!saveGifts(state)) { state[group].tier = null; return; }
      showTierReveal(group, tier, done);
    }

    function openGift(group, after) {
      const done = typeof after === "function" ? after : screenMarket;
      const state = giftState();
      if (!state || !state[group].claimed || !state[group].tier || state[group].opened) return;
      if (!guestProgress.club && !ensureGiftClub()) return;
      const { empty, roles: giftRoles } = giftSlotCounts(group);
      if (!empty) return toast("خانات المركز ده كلها ممتلئة");
      const tierId = state[group].tier;
      const players = drawFromTier(group, tierId, empty, giftRoles);
      if (!players.length) return toast("مفيش لاعبين متاحين في الحزمة دي");
      const previous = snapshotClubProgress();
      const statuses = addPlayersToClub(players, group);
      state[group].opened = true;
      const stateSaved = saveGifts(state);
      if (!stateSaved || !commitClubProgress(previous)) {
        state[group].opened = false; saveGifts(state);
        if (stateSaved) { /* commit فشل وارجع */ }
        return done();
      }
      const stored = statuses.filter(s => s === "storage").length;
      showPlayersReveal(`${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}`, tierId, players,
        stored ? `${stored} لاعب اتحفظوا في مخزن اللاعبين.`
          : statuses.every(s => s === "added") ? "كلهم اتضافوا لتشكيلتك مجانًا." : "اتضافوا لتشكيلتك مجانًا.", done);
    }

    /* --- حزمة خانة بفلوس --- */
    function buySlotPack(group) {
      const club = guestProgress.club;
      if (!club) return toast("اختار تشكيلتك الأول");
      if (guestProgress.coins < SLOT_PACK_PRICE) return toast("رصيد الكوينز غير كافٍ");
      const tierId = rollTier(SLOT_PACK_ODDS);
      const draw = drawFromTier(group, tierId, 1);
      if (!draw.length) return toast("خلاص جمعت كل لاعبي المركز ده");
      const player = draw[0];
      const previous = snapshotClubProgress();
      guestProgress.coins -= SLOT_PACK_PRICE;
      const status = addPlayersToClub([player], group)[0];
      if (!saveGuestProgress()) { restoreClubProgress(previous); return; }
      const actual = tierOf(player.r);
      showPlayersReveal(`${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}`, actual, [player],
        status === "added" ? `اتضاف لخانة في التشكيلة · سعره في السوق ${formatCoins(playerMarketValue(player))} 🪙`
          : status === "bench" ? "الأساسي ممتلئ في المركز ده، اتضاف للاحتياطي."
            : status === "storage" ? "تشكيلتك كاملة · اتحفظ في مخزن اللاعبين."
              : "تشكيلتك ممتلئة · اختار تستبدل لاعب أو تبيع الجديد.",
        () => status === "full" ? showPackFullChoice(player)
          : status === "storage" ? screenClubStore() : screenMarket());
    }

    /* التشكيلة ممتلئة والمخزن اتحفظ فيه اللاعب ميكانيكيًا فشل: استبدال لاعب (القديم يتباع بـ 70٪) أو بيع المكشوف */
    function showPackFullChoice(player) {
      document.getElementById("pack-full-choice")?.remove();
      const overlay = document.createElement("div");
      overlay.id = "pack-full-choice";
      overlay.className = "pick-overlay sale-overlay";
      const sellPrice = cardSalePrice(player);
      overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
        <div class="pick-dialog-title">كسبت ${esc(player.n)} · ${player.r}</div>
        <p class="note">تشكيلتك ممتلئة. استبدل لاعبًا (القديم يتباع بـ 70٪ من سعره) أو بِع اللاعب الجديد.</p>
        <button class="btn w" id="pack-replace-open">استبدال لاعب من التشكيلة</button>
        <button class="btn g w mt-s" id="pack-sell-won">بيع ${esc(player.n)} · ${formatCoins(sellPrice)} 🪙</button>
      </div>`;
      document.body.appendChild(overlay);
      $("pack-replace-open").onclick = () => showPackReplacementList(player, overlay);
      $("pack-sell-won").onclick = () => {
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - sellPrice) return toast("رصيدك وصل للحد الأقصى للكوينز");
        guestProgress.coins += sellPrice;
        if (!saveGuestProgress()) { guestProgress.coins -= sellPrice; return }
        overlay.remove();
        toast(`تم بيع ${player.n} · +${formatCoins(sellPrice)} 🪙`);
        screenMarket();
      };
    }

    function showPackReplacementList(player, overlay) {
      const club = guestProgress.club;
      const slots = [...club.starters.map((name, index) => ({ name, area: "starter", index })),
        ...club.bench.map((name, index) => ({ name, area: "bench", index }))]
        .filter(slot => slot.name).map(slot => ({ ...slot, player: findPlayer(slot.name) }))
        .filter(slot => slot.player && cardSalePrice(slot.player) > 0 && canPlayerUseSlot(player.n, slot));
      overlay.querySelector(".pick-dialog").innerHTML = `
        <div class="pick-dialog-title">اختار لاعبًا للاستبدال</div>
        <p class="note">اللاعب القديم هيتباع بـ 70٪ من سعره.</p>
        ${slots.length ? "" : `<p class="note">مفيش خانة مناسبة للاستبدال؛ بِع اللاعب الجديد.</p>`}
        <div class="rows">${slots.map(slot => `<button class="row" data-pack-area="${slot.area}" data-pack-index="${slot.index}"><span class="n">${esc(slot.player.n)} · ${slot.player.r}</span><span class="v">بيع ${formatCoins(cardSalePrice(slot.player))} 🪙</span></button>`).join("")}</div>
        <button class="btn g w mt" id="pack-replace-back">رجوع</button>`;
      $("pack-replace-back").onclick = () => { overlay.remove(); showPackFullChoice(player); };
      overlay.querySelectorAll("[data-pack-area]").forEach(button => button.onclick = () =>
        packReplacePlayer(player, button.dataset.packArea, Number(button.dataset.packIndex), overlay));
    }

    function packReplacePlayer(player, area, index, overlay) {
      const club = guestProgress.club;
      const key = area === "starter" ? "starters" : "bench";
      const oldName = club && club[key][index];
      const oldPlayer = oldName && findPlayer(oldName);
      if (!club || !oldPlayer || !canPlayerUseSlot(player.n, { area, index })) return toast("اختار مكانًا مناسبًا");
      const salePrice = cardSalePrice(oldPlayer);
      if (!salePrice) return toast("سعر بيع اللاعب المحدد غير متاح");
      if (guestProgress.coins > Number.MAX_SAFE_INTEGER - salePrice) return toast("رصيدك وصل للحد الأقصى للكوينز");
      const previous = snapshotClubProgress();
      guestProgress.coins += salePrice;
      delete club.assetCosts.players[oldName];
      club[key][index] = player.n;
      club.assetCosts.players[player.n] = 0;
      if (!commitClubProgress(previous)) return;
      overlay.remove();
      toast(`اتضاف ${player.n} واتباع ${oldName} · +${formatCoins(salePrice)} 🪙`);
      screenMarket();
    }

    /* --- الواجهة --- */
    function render() {
      ensureStyle();
      const club = guestProgress.club;
      const state = giftState();
      let html = "";
      if (state && !SP_GROUP_ORDER.every(g => state[g].opened)) {
        html += `<div class="sp-sec"><div class="sec-title">🎁 هدايا البداية · 4 حزم مجانية</div>
          <p class="sp-note">كل هدية بتتكشف بالحظ لفئة (منخفضة · متوسطة · عالية · أسطورية)، وبعدين تفتحها وتطلعلك لاعبين المركز على قد تشكيلة ${GIFT_FORMATION}: حارس · 4 دفاع · 3 وسط (CM) · RW-ST-LW.</p>
          <div class="sp-grid">${SP_GROUP_ORDER.map(g => {
            const s = state[g], cfg = SP_GROUPS[g], { empty } = giftSlotCounts(g);
            if (s.opened) return `<button class="sp-tile sp-done" disabled><span class="sp-ic">${cfg.icon}</span><b>${cfg.name}</b><small>اتفتحت ✓</small></button>`;
            if (!s.claimed) return `<button class="sp-tile sp-locked" disabled><span class="sp-ic">🎁</span><b>${cfg.name}</b><small>استلمها من الشاشة الرئيسية الأول</small></button>`;
            if (!s.tier) return `<button class="sp-tile" data-sp-reveal="${g}"><span class="sp-ic">🎁</span><b>${cfg.name}</b><small>اضغط لكشف الحزمة</small></button>`;
            return `<button class="sp-tile ${SP_TIERS[s.tier].cls}" data-sp-open="${g}" ${empty ? "" : "disabled"}><span class="sp-ic">${cfg.icon}</span><b>${cfg.name} · ${SP_TIERS[s.tier].name}</b><small>${empty ? `فتح الحزمة · ${empty} لاعب` : "الخانات ممتلئة"}</small></button>`;
          }).join("")}</div></div>`;
      }
      html += `<div class="sp-sec"><div class="sec-title">⚡ حزمة خانة · ${formatCoins(SLOT_PACK_PRICE)} 🪙</div>
        <p class="sp-note">لاعب واحد للمركز اللي تختاره، فئته بالحظ: ${oddsText(SLOT_PACK_ODDS)}.<br>${rangeText()}.<br>تقدر تفتحها حتى لو التشكيلة كاملة.</p>
        <div class="sp-grid">${SP_GROUP_ORDER.map(g => {
          const cfg = SP_GROUPS[g];
          const counts = club ? slotCounts(g) : null;
          const owned = club ? P.filter(p => p.p === g && !spOwned(p)).length : 0;
          const off = !club || guestProgress.coins < SLOT_PACK_PRICE || !owned;
          const note = !club ? "اختار تشكيلتك الأول" : !owned ? "جمعت كل لاعبي المركز" : guestProgress.coins < SLOT_PACK_PRICE ? "رصيد غير كافٍ" : `خانات فاضية ${counts.empty}/${counts.total}`;
          return `<button class="sp-tile" data-sp-buy="${g}" ${off ? "disabled" : ""}><span class="sp-ic">${cfg.icon}</span><b>${cfg.name}</b><span class="sp-price">${formatCoins(SLOT_PACK_PRICE)} 🪙</span><small>${note}</small></button>`;
        }).join("")}</div></div>`;
      return html;
    }

    function bind() {
      app.querySelectorAll("[data-sp-reveal]").forEach(b => b.onclick = () => revealGift(b.dataset.spReveal));
      app.querySelectorAll("[data-sp-open]").forEach(b => b.onclick = () => openGift(b.dataset.spOpen));
      app.querySelectorAll("[data-sp-buy]").forEach(b => b.onclick = () => buySlotPack(b.dataset.spBuy));
    }
    /* --- شريط هدايا البداية على الشاشة الرئيسية (أول ما تفتح اللعبة) ---
       شكل مضغوط زي شريط تحميل الصور: استلام فقط. بعد الاستلام الهدية بتبقى حزمة
       مستنية الفتح في السوق، وزرار السوق بيتوهج وعليه عدد الهدايا لحد ما تتفتح كلها. */
    function ensureHomeGiftStyle() {
      if (document.getElementById("gg-home-gifts-style")) return;
      const style = document.createElement("style");
      style.id = "gg-home-gifts-style";
      style.textContent = `
.gift-claim-bar{border-color:rgba(245,197,66,.4);background:linear-gradient(160deg,rgba(245,197,66,.1),var(--card))}
.start-shortcut.gift-glow{border-color:rgba(245,197,66,.7);box-shadow:0 0 10px rgba(245,197,66,.5),0 0 22px rgba(245,197,66,.2);animation:gg-gift-glow 1.6s ease-in-out infinite}
.gift-count-badge{position:absolute;top:-7px;left:-7px;z-index:2;min-width:19px;height:19px;padding:0 5px;border-radius:999px;background:linear-gradient(135deg,#f5c542,#d89b00);color:#1a1200;font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35)}
@keyframes gg-gift-glow{0%,100%{box-shadow:0 0 8px rgba(245,197,66,.35)}50%{box-shadow:0 0 16px rgba(245,197,66,.7),0 0 26px rgba(245,197,66,.28)}}
`;
      document.head.appendChild(style);
    }

    function homeGiftsBarHTML(unclaimed) {
      return `<div class="asset-card gift-claim-bar" data-home-gifts>
        <div class="asset-row">
          <span><b class="asset-title">🎁 هدايا البداية</b><span class="asset-meta">${unclaimed === 4 ? "4 هدايا مستنيةك" : `فاضل ${unclaimed} هدية`} · استلام بس، والفتح من السوق</span></span>
          <button class="btn g sm" id="gift-claim-btn" type="button">استلام</button>
        </div>
      </div>`;
    }

    /* توهج زرار السوق في الشاشة الرئيسية + شارة بعدد الهدايا المستلمة اللي لسه ماتفتحتش */
    function glowHomeMarketButton(pending) {
      const btn = document.getElementById("home-market");
      if (!btn) return;
      btn.classList.toggle("gift-glow", pending > 0);
      btn.querySelector(".gift-count-badge")?.remove();
      if (pending > 0) {
        btn.style.position = "relative";
        btn.insertAdjacentHTML("beforeend", `<span class="gift-count-badge">${pending}</span>`);
      }
    }

    function mountHomeGifts() {
      const home = app.querySelector(".start-screen");
      if (!home) return;
      ensureHomeGiftStyle();
      home.querySelector("[data-home-gifts]")?.closest("section")?.remove();
      const state = giftState();
      if (!state) return;
      const unclaimed = SP_GROUP_ORDER.filter(g => !state[g].claimed && !state[g].opened).length;
      const pending = SP_GROUP_ORDER.filter(g => state[g].claimed && !state[g].opened).length;
      if (unclaimed) {
        const wrap = document.createElement("section");
        wrap.innerHTML = homeGiftsBarHTML(unclaimed);
        const anchor = home.querySelector(".start-head");
        if (anchor) anchor.insertAdjacentElement("afterend", wrap); else home.prepend(wrap);
        const claimBtn = wrap.querySelector("#gift-claim-btn");
        if (claimBtn) claimBtn.onclick = () => claimAllGifts(screenHome);
      }
      glowHomeMarketButton(pending);
    }

    return { render, bind, mountHomeGifts, pendingCount, _t: { add: addPlayersToClub, drawFromTier, tierOf, rollTier, giftState, slotCounts, STARTER_ODDS, SLOT_PACK_ODDS } };
    })();

/* ================= مخزن اللاعبين · شاشة "اللاعبون" ================= */
    /* أي لاعب تكسبه والتشكيلة كاملة بيتحفظ هنا، والشاشة بتعرض الاحتياطي والمخزن
       بنفس شكل السوق وتصفية السوق (بحث + تقييم + مراكز). */
    const CLUB_STORE_KEY = "gg_club_store_v1";
    const storeFilter = { query: "", ratingMin: "", ratingMax: "", roles: [], filtersOpen: false, searchOpen: false };

    function loadClubStore() {
      try {
        const saved = JSON.parse(localStorage.getItem(CLUB_STORE_KEY) || "[]");
        if (!Array.isArray(saved)) return [];
        return [...new Set(saved.filter(name => typeof name === "string" && !!findPlayer(name)))];
      } catch (_) { return []; }
    }

    function saveClubStore(names) {
      try {
        localStorage.setItem(CLUB_STORE_KEY, JSON.stringify([...new Set(names)]));
        return true;
      } catch (_) { toast("تعذر حفظ مخزن اللاعبين على هذا الجهاز"); return false; }
    }

    function addToClubStore(player) {
      const names = loadClubStore();
      if (names.includes(player.n)) return true;
      return saveClubStore([...names, player.n]);
    }

    function removeFromClubStore(name) {
      return saveClubStore(loadClubStore().filter(item => item !== name));
    }

    /* اللاعبون اللي معاك ومش في الأساسي: احتياطي التشكيلة + المخزن */
    function clubStoreEntries() {
      const club = guestProgress.club;
      const starters = club ? club.starters.filter(Boolean) : [];
      const entries = [];
      if (club) {
        club.bench.forEach((name, index) => {
          if (!name || starters.includes(name)) return;
          const player = findPlayer(name);
          if (player) entries.push({ player, place: "bench", index });
        });
      }
      loadClubStore().forEach(name => {
        if (starters.includes(name) || (club && club.bench.includes(name))) return;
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
.store-actions{display:grid;grid-template-columns:minmax(0,1fr) 56px;gap:6px;width:100%}
.store-actions .btn{min-width:0;min-height:36px;padding:7px 4px;border-radius:10px;font-size:11.5px}
`;
      document.head.appendChild(style);
    }

    function storeCardHTML(entry, index) {
      const player = entry.player;
      const club = guestProgress.club;
      const starterIndex = club ? bestStarterIndex(player, club.formation, club.starters) : -1;
      const salePrice = cardSalePrice(player);
      const hasPrice = Number.isSafeInteger(player.price) && player.price > 0;
      const value = hasPrice ? player.price : player.suggestedPrice;
      const addLabel = starterIndex !== -1 ? "للأساسي" : "استبدال";
      const addAttr = starterIndex !== -1 ? `data-store-start="${index}"` : `data-store-swap="${index}"`;
      return `<div class="market-item player-market-card" data-store-item data-market-player data-market-rating="${player.r}" data-market-price="${hasPrice ? player.price : ""}">
        ${cardHTML(player, "market-player-card")}
        <small class="market-item-price">${entry.place === "bench" ? "احتياطي" : "مخزن"} · ${formatCoins(value)} 🪙</small>
        <div class="store-actions">
          <button class="btn g sm" ${addAttr} ${club ? "" : "disabled"}>${addLabel}</button>
          <button class="btn sell sm" data-store-sell="${index}" ${salePrice ? "" : "disabled"}>بيع</button>
        </div>
      </div>`;
    }

    function screenClubStore() {
      _origPush(screenClubStore);
      ensureStoreStyle();
      const entries = clubStoreEntries()
        .filter(entry => !storeFilter.roles.length || storeFilter.roles.some(role => playsRole(entry.player, role)));
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">اللاعبون</span><span class="cnt">مخزن النادي</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="wallet-badge">🪙 <b>${formatCoins(guestProgress.coins)}</b></div>
  <p class="note">كل اللاعبين اللي معاك ومش في الأساسي (${entries.length}). أي لاعب تكسبه والتشكيلة كاملة بيتحفظ هنا تلقائيًا.</p>
  <div class="market-filter-wrap">
    <div class="market-actions">
      <button type="button" class="market-filter-toggle" id="store-filter-toggle" aria-expanded="${storeFilter.filtersOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16l-6.5 7.2V19l-3 1v-7.8L4 5z"/></svg><span>تصفية المخزن</span></button>
      <button type="button" class="market-search-toggle" id="store-search-toggle" aria-label="بحث" title="بحث" aria-expanded="${storeFilter.searchOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 5 5"></path></svg></button>
    </div>
    <div class="market-search-box" ${storeFilter.searchOpen ? "" : "hidden"}><input class="market-search" id="store-search" type="search" dir="auto" placeholder="ابحث بالاسم..." aria-label="بحث في مخزن اللاعبين" autocomplete="off" value="${esc(storeFilter.query)}"></div>
    <div class="market-filter-panel" ${storeFilter.filtersOpen ? "" : "hidden"}>
      <div class="market-filter-fields">
        <label>أقل تقييم<input type="number" id="store-rating-min" min="1" max="99" inputmode="numeric" placeholder="من" value="${esc(storeFilter.ratingMin)}"></label>
        <label>أعلى تقييم<input type="number" id="store-rating-max" min="1" max="99" inputmode="numeric" placeholder="إلى" value="${esc(storeFilter.ratingMax)}"></label>
      </div>
      <div class="market-position-choices" aria-label="اختيار المراكز">${MARKET_ROLE_FILTERS.map(([role, label, title]) => `<button type="button" class="market-position-choice ${storeFilter.roles.includes(role) ? "active" : ""}" data-store-role="${role}" title="${title}" aria-pressed="${storeFilter.roles.includes(role)}">${label}</button>`).join("")}</div>
      ${storeFilter.roles.length || storeFilter.ratingMin || storeFilter.ratingMax ? `<button type="button" class="market-filter-clear" id="store-clear-filters">مسح التحديدات</button>` : ""}
    </div>
  </div>
  <div class="market-list player-grid" id="store-list">${entries.map(storeCardHTML).join("") || `<div class="rows" data-store-empty><div class="row"><span class="n">المخزن فاضي — أي لاعب تكسبه زيادة عن التشكيلة هيتحفظ هنا.</span></div></div>`}
    <div class="rows market-search-empty" id="store-search-empty" hidden><div class="row"><span class="n">مفيش نتائج مطابقة.</span></div></div>
  </div>`;
      $("bk").onclick = screenHome;
      const search = $("store-search");
      const applyStoreFilters = () => {
        const ratingMinInput = $("store-rating-min"), ratingMaxInput = $("store-rating-max");
        const readBound = input => input && input.value.trim() !== "" ? Number(input.value) : null;
        const ratingMin = readBound(ratingMinInput), ratingMax = readBound(ratingMaxInput);
        if (ratingMinInput) storeFilter.ratingMin = ratingMinInput.value;
        if (ratingMaxInput) storeFilter.ratingMax = ratingMaxInput.value;
        const query = search ? search.value.trim().toLocaleLowerCase() : "";
        if (search) storeFilter.query = search.value;
        let hasMatch = false;
        app.querySelectorAll("[data-store-item]").forEach(item => {
          let matches = !query || item.textContent.toLocaleLowerCase().includes(query);
          if (matches) {
            const rating = Number(item.dataset.marketRating);
            if (ratingMin !== null && rating < ratingMin || ratingMax !== null && rating > ratingMax) matches = false;
          }
          item.hidden = !matches;
          if (matches) hasMatch = true;
        });
        const emptySearch = $("store-search-empty");
        if (emptySearch) emptySearch.hidden = (!query && ratingMin === null && ratingMax === null) || hasMatch;
      };
      if (search) search.oninput = applyStoreFilters;
      app.querySelectorAll(".market-filter-panel input").forEach(input => { input.oninput = applyStoreFilters });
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
      const clearFilters = $("store-clear-filters");
      if (clearFilters) clearFilters.onclick = () => { Object.assign(storeFilter, { roles: [], ratingMin: "", ratingMax: "" }); screenClubStore(); };
      app.querySelectorAll("[data-store-start]").forEach(button => button.onclick = () => storeMoveToStarter(entries[Number(button.dataset.storeStart)]));
      app.querySelectorAll("[data-store-swap]").forEach(button => button.onclick = () => storeSwapDialog(entries[Number(button.dataset.storeSwap)]));
      app.querySelectorAll("[data-store-sell]").forEach(button => button.onclick = () => {
        const entry = entries[Number(button.dataset.storeSell)];
        if (!entry) return;
        openCardSaleDialog(entry.player, salePrice => storeSellPlayer(entry, salePrice));
      });
    }

    function storeMoveToStarter(entry) {
      const club = guestProgress.club;
      if (!club || !entry) return toast("اختار تشكيلتك الأول");
      const player = entry.player;
      const index = bestStarterIndex(player, club.formation, club.starters);
      if (index === -1) return toast("مفيش خانة مناسبة في الأساسي");
      if (clubHasOtherVersion(club, player, player.n)) return toast("نفس اللاعب موجود في تشكيلتك بنسخة تانية");
      const previous = snapshotClubProgress();
      if (entry.place === "bench") {
        const benchIndex = club.bench.indexOf(player.n);
        if (benchIndex !== -1) club.bench[benchIndex] = null;
        club.assetCosts.players[player.n] = club.assetCosts.players[player.n] || 0;
      } else {
        club.assetCosts.players[player.n] = 0;
      }
      club.starters[index] = player.n;
      if (!commitClubProgress(previous)) return;
      if (entry.place === "store") removeFromClubStore(player.n);
      toast(`تم إضافة ${player.n} للأساسي`);
      screenClubStore();
    }

    /* مفيش خانة فاضية مناسبة: استبدال بلاعب من التشكيلة (القديم يتباع بـ 70٪) */
    function storeSwapDialog(entry) {
      const club = guestProgress.club;
      if (!club || !entry) return toast("اختار تشكيلتك الأول");
      const player = entry.player;
      const slots = club.starters.map((name, index) => ({ name, index }))
        .filter(slot => slot.name)
        .map(slot => ({ ...slot, player: findPlayer(slot.name) }))
        .filter(slot => slot.player && canPlayerUseSlot(player.n, { area: "starter", index: slot.index }));
      const overlay = document.createElement("div");
      overlay.className = "pick-overlay sale-overlay";
      overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
        <div class="pick-dialog-title">إضافة ${esc(player.n)} للأساسي</div>
        <p class="note">مفيش خانة فاضية مناسبة. اختار لاعب من التشكيلة يستبدله — القديم يتباع بـ 70٪ من سعره، ولو ملوش سعر بيتحفظ في المخزن.</p>
        ${slots.length
          ? `<div class="rows">${slots.map(slot => `<button class="row" data-store-swap-index="${slot.index}"><span class="n">${esc(slot.player.n)} · ${slot.player.r}</span><span class="v">${cardSalePrice(slot.player) ? `بيع ${formatCoins(cardSalePrice(slot.player))} 🪙` : "للمخزن"}</span></button>`).join("")}</div>`
          : `<p class="note">مفيش لاعب في التشكيلة ينفع يستبدله في الخطة الحالية. جرّب تغيير الخطة من "تشكيلتي"، أو ابيع اللاعب.</p>`}
        <button class="btn g w mt" id="store-swap-back">رجوع</button>
      </div>`;
      document.body.appendChild(overlay);
      $("store-swap-back").onclick = () => overlay.remove();
      overlay.querySelectorAll("[data-store-swap-index]").forEach(button => button.onclick = () =>
        storeSwapPlayer(entry, Number(button.dataset.storeSwapIndex), overlay));
    }

    function storeSwapPlayer(entry, index, overlay) {
      const club = guestProgress.club;
      const player = entry.player;
      const oldName = club && club.starters[index];
      const oldPlayer = oldName && findPlayer(oldName);
      if (!club || !oldPlayer || !canPlayerUseSlot(player.n, { area: "starter", index })) return toast("اختار مكانًا مناسبًا");
      const salePrice = cardSalePrice(oldPlayer);
      if (salePrice && guestProgress.coins > Number.MAX_SAFE_INTEGER - salePrice) return toast("رصيدك وصل للحد الأقصى للكوينز");
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      if (salePrice) {
        guestProgress.coins += salePrice;
        delete club.assetCosts.players[oldName];
      } else {
        /* اللاعب القديم ملوش سعر بيع (مثلاً جاي من هدية) — بيتحفظ في المخزن بدل ما يضيع */
        delete club.assetCosts.players[oldName];
        saveClubStore([...previousStore, oldName]);
      }
      club.starters[index] = player.n;
      if (entry.place === "bench") {
        const benchIndex = club.bench.indexOf(player.n);
        if (benchIndex !== -1) club.bench[benchIndex] = null;
        club.assetCosts.players[player.n] = club.assetCosts.players[player.n] || 0;
      } else {
        club.assetCosts.players[player.n] = 0;
      }
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      if (entry.place === "store") removeFromClubStore(player.n);
      overlay.remove();
      toast(salePrice
        ? `اتضاف ${player.n} واتباع ${oldName} · +${formatCoins(salePrice)} 🪙`
        : `اتضاف ${player.n} و${oldName} اتحفظ في المخزن`);
      screenClubStore();
    }

    function storeSellPlayer(entry, salePrice) {
      if (!entry) return;
      const player = entry.player;
      const price = Number.isSafeInteger(salePrice) && salePrice > 0 ? salePrice : cardSalePrice(player);
      if (!price) return toast("سعر البيع غير متاح");
      if (guestProgress.coins > Number.MAX_SAFE_INTEGER - price) return toast("رصيدك وصل للحد الأقصى للكوينز");
      const club = guestProgress.club;
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      guestProgress.coins += price;
      if (entry.place === "bench" && club) {
        const benchIndex = club.bench.indexOf(player.n);
        if (benchIndex !== -1) club.bench[benchIndex] = null;
        delete club.assetCosts.players[player.n];
      } else {
        saveClubStore(previousStore.filter(name => name !== player.n));
      }
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      toast(`تم بيع ${player.n} · +${formatCoins(price)} 🪙`);
      screenClubStore();
    }

/* ================= الهدايا أول ما تفتح اللعبة ================= */
    /* بنلفّ شاشة البداية عشان شريط استلام الهدايا يتحط تحت الهيدر على طول والتوهج يتجدد على زرار السوق،
       وكمان بنقسّم زرار "تشكيلتي" لزرارين: اللاعبون (مخزن النادي) + التشكيلة. */
    (function () {
      const baseScreenHome = typeof screenHome === "function" ? screenHome : null;
      if (!baseScreenHome) return;

      function ensureHomeTeamStyle() {
        if (document.getElementById("gg-home-team-style")) return;
        const style = document.createElement("style");
        style.id = "gg-home-team-style";
        style.textContent = `
.start-team-row{display:grid;grid-template-columns:112px minmax(0,1fr);gap:8px;align-items:stretch}
.start-team-row .start-team-summary{width:100%;min-width:0}
.start-team-row .start-summary-arrow{display:none}
.start-team-row .start-summary-value{min-width:26px}
.start-team-row .start-summary-value b{font-size:13.5px}
.start-team-row .start-summary-title b{font-size:12px}
.start-club-store{display:flex;align-items:center;gap:6px;min-width:0;padding:9px 8px;border:1px solid rgba(46,224,138,.24);border-radius:14px;background:linear-gradient(140deg,rgba(18,58,38,.92),rgba(9,28,19,.96));color:var(--tx);font:inherit;text-align:right;cursor:pointer}
.start-club-store .ics{font-size:18px;line-height:1}
.start-club-store .txs{display:flex;flex-direction:column;gap:3px;min-width:0}
.start-club-store b{font-size:12px;font-weight:900}
.start-club-store small{font-size:9.5px;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.start-club-store:active{transform:scale(.98)}
`;
        document.head.appendChild(style);
      }

      function mountHomeTeamSplit() {
        const home = app.querySelector(".start-screen");
        const summary = home && home.querySelector("#home-team-summary");
        if (!summary || home.querySelector("#home-club-store")) return;
        ensureHomeTeamStyle();
        const count = typeof clubStoreEntries === "function" ? clubStoreEntries().length : 0;
        const row = document.createElement("div");
        row.className = "start-team-row";
        summary.insertAdjacentElement("beforebegin", row);
        const storeButton = document.createElement("button");
        storeButton.type = "button";
        storeButton.className = "start-club-store";
        storeButton.id = "home-club-store";
        storeButton.setAttribute("aria-label", "اللاعبون · مخزن النادي");
        storeButton.innerHTML = `<span class="ics" aria-hidden="true">👥</span><span class="txs"><b>اللاعبون</b><small>${count ? `${count} لاعب` : "مخزن النادي"}</small></span>`;
        row.appendChild(storeButton);
        row.appendChild(summary);
        storeButton.onclick = () => screenClubStore();
      }

      window.screenHome = function screenHome() {
        baseScreenHome();
        if (SlotPacks && typeof SlotPacks.mountHomeGifts === "function") {
          try { SlotPacks.mountHomeGifts(); } catch (error) { console.error("GG home gifts:", error); }
        }
        try { mountHomeTeamSplit(); } catch (error) { console.error("GG home team split:", error); }
      };
    })();
