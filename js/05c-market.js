/* ================= SCREENS · 05c-market.js ================= */
    /* تسجيل إشعار في جرز الشاشة الرئيسية: بيشتغل بعد ما وحدة الإشعارات (آخر الملف) تتحمل */
    const ggBell = text => { if (typeof window.ggNotify === "function") window.ggNotify(text); };

    function buyMarketPlayer(player) {
      const club = guestProgress.club;
      const ownedPlayers = club ? [...club.starters, ...club.bench].filter(Boolean) : [];
      if (!Number.isSafeInteger(player.price) || player.price <= 0) return toast("سعر اللاعب محتاج تحديد");
      if (ownedPlayers.includes(player.n) || loadClubStore().includes(player.n)) return toast("اللاعب مملوك بالفعل");
      if (clubHasOtherVersion(club, player, marketContext.target && marketContext.target.replaceName)) return toast("نفس اللاعب موجود في تشكيلتك بنسخة تانية");
      const slot = findPlayerSlot(player, marketContext.target);
      const target = marketContext.target;
      /* التشكيلة كاملة: الشراء بيتحفظ في أضافي اللاعبين بدل ما يترفض */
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
        ggBell(`شراء من السوق: ${player.n} · ${formatCoins(player.price)} 🪙`);
        toast(`اتحفظ ${player.n} في أضافي اللاعبين · ${formatCoins(player.price)} 🪙`);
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
      const position = target && target.kind === "coach" ? "COACH" : marketContext.position;
      const isCoachMarket = position === "COACH";
      const isFormationMarket = position === "FORMATION";
      /* تاب الحزم هو واجهة هدايا البداية وحزم الخانات لما مفيش مركز محدد؛ "لاعبون" بيوصل للسوق المباشر */
      const isBagsMarket = !target && position === "BAGS";
      const isPacksMarket = !target && (position === "PACKS" || position === "BAGS");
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
      const filterCount = marketContext.roles.length +
        (marketContext.ratingSort || marketContext.priceSort ? 1 : 0);
      const categoryOptions = [["PLAYERS", "لاعبون"], ["COACH", "مدربون"], ["FORMATION", "تشكيلات"], ["PACKS", "🎁 حزم"], ["BAGS", "🃏 باكات"]];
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
            ${isPacksMarket || isCoachMarket || isFormationMarket ? "" : `<div class="market-sort-choices" aria-label="ترتيب اللاعبين"><button type="button" class="market-position-choice ${marketContext.ratingSort === "desc" ? "active" : ""}" data-market-sort-rating="desc" aria-pressed="${marketContext.ratingSort === "desc"}">الأعلى تقييمًا</button><button type="button" class="market-position-choice ${marketContext.ratingSort === "asc" ? "active" : ""}" data-market-sort-rating="asc" aria-pressed="${marketContext.ratingSort === "asc"}">الأقل تقييمًا</button><button type="button" class="market-position-choice ${marketContext.priceSort === "asc" ? "active" : ""}" data-market-sort-price="asc" aria-pressed="${marketContext.priceSort === "asc"}">الأرخص سعرًا</button><button type="button" class="market-position-choice ${marketContext.priceSort === "desc" ? "active" : ""}" data-market-sort-price="desc" aria-pressed="${marketContext.priceSort === "desc"}">الأغلى سعرًا</button></div>`}
          </div>
          ${!isPacksMarket && !isCoachMarket && !isFormationMarket ? `<div class="market-position-choices" aria-label="اختيار المراكز">${roleFilters.map(([role,label,title]) => `<button type="button" class="market-position-choice ${marketContext.roles.includes(role) ? "active" : ""}" data-market-role="${role}" title="${title}" aria-pressed="${marketContext.roles.includes(role)}">${label}</button>`).join("")}</div>` : ""}
          ${filterCount ? `<button type="button" class="market-filter-clear" id="clear-market-filters">مسح التحديدات</button>` : ""}
        </div></div>`;      const marketItems = isBagsMarket ? SlotPacks.renderBags() : isPacksMarket ? SlotPacks.render() : isCoachMarket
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
            /* اللاعبين المخزنين في أضافي يظهروا «مملوك» مش زرار «للأضافي» */
            const owned = ownedPlayers.includes(player.n) || loadClubStore().includes(player.n);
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

            const canSellOwned = ownedPlayers.includes(player.n) && !target && guestProgress.club && guestProgress.club.confirmed &&
              salePrice !== null && salePrice > 0;
            /* The price already sits above the button, so the action label stays short
               enough for the narrow grid column. */
            const label = owned ? canSellOwned ? `بيع · ${formatCoins(salePrice)} 🪙` : "مملوك" :
              !guestProgress.club ? "اختار تشكيلتك" :
                !hasPrice ? "مقترح" : otherVersion ? "نسخة تانية معاك" : !slot ? "للأضافي" :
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
  <div class="hdr"><div class="l"><span class="pos">السوق</span><span class="cnt">${isBagsMarket ? "الباكات" : isPacksMarket ? "الحزم" : isCoachMarket ? "المدربين" : isFormationMarket ? "التشكيلات" : "اللاعبين"}</span></div>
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
      app.querySelectorAll("[data-market-category]").forEach(button => button.onclick = () => { marketContext.position = button.dataset.marketCategory; marketContext.target = null; marketContext.roles = []; screenMarket(); });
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
    <div class="row"><span class="n">اشتري وبيع لاعبين ومدربين وتشكيلات بالكوينز. الكارت اللي تشتريه بيتحفظ في أضافي النادي لو التشكيلة كاملة.</span></div>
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
    /* حزم التقييم: كارت مقلوب عليه التقييم، بتطلع لاعب عشوائي (أي مركز) في المدى ده. عدّل الأسعار والمدى من هنا */
    const RATING_PACKS = [
      { id: "r80", label: "80+", min: 80, max: 82, price: 50000 },
      { id: "r82", label: "82+", min: 82, max: 85, price: 150000 },
      { id: "r85", label: "85+", min: 85, max: 88, price: 500000 },
      { id: "r90", label: "90+", min: 90, max: 91, price: 2000000 },
      { id: "r92", label: "92+", min: 92, max: 99, price: 3000000 }
    ];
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
       لو تشكيلتك الحالية 4-3-3 بنحسب الخانات الفاضية بس، ولو تشكيلة تانية بنعطيك العدد الكامل (الزيادة تروح الاحتياطي أو أضافي). */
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
      if (changed) ggBell("استلمت هدايا البداية 🎁 · افتحها من السوق، تاب الحزم");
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
.bag-list{display:flex;flex-direction:column;gap:22px;margin-top:6px}
.bag-card{position:relative;display:flex;flex-direction:row-reverse;align-items:center;gap:12px;min-height:122px;padding:14px 14px 34px;border-radius:18px;border:1px solid rgba(46,224,138,.4);background:linear-gradient(135deg,#6a2bff 0%,#1d0f4d 55%,#0a0716 100%)}
.bag-text{flex:1;min-width:0}
.bag-title{display:block;font-size:20px;font-weight:900;color:#fff;margin-bottom:4px}
.bag-desc{margin:0;font-size:12.5px;line-height:1.5;color:rgba(255,255,255,.7)}
.bag-note{display:block;margin-top:4px;font-size:11px;color:#f5c542}
.bag-art{flex:0 0 62px;width:62px;cursor:default}
.bag-art span{font-size:19px!important;line-height:1}
.bag-card .fc.back:active{transform:none;filter:none}
.bag-price{position:absolute;bottom:-16px;left:50%;transform:translateX(-50%);min-width:130px;padding:9px 18px;border-radius:999px;border:2px solid #2ee08a;background:linear-gradient(180deg,#14304a,#08121f);color:#fff;font:inherit;font-size:16px;font-weight:900;cursor:pointer;white-space:nowrap}
.bag-price:active{transform:translateX(-50%) scale(.97)}
.bag-price:disabled{opacity:.45;cursor:default}
.rp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.rp-tile{display:flex;flex-direction:column;gap:5px;align-items:center;justify-content:center;text-align:center;aspect-ratio:.72;padding:8px 4px;border-radius:12px;border:2px solid #f5c542;background:linear-gradient(160deg,#2a3a54,#0d1522);color:inherit;font:inherit;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.4)}
.rp-tile:disabled{opacity:.45;cursor:default}
.rp-tile .rp-label{font-size:30px;font-weight:900;color:#fff;text-shadow:0 0 12px rgba(245,197,66,.6)}
.rp-tile .sp-price{font-size:12px}
.rp-tile small{font-size:10px;opacity:.8}
.rp-r82{border-color:#4aa3ff}.rp-r85{border-color:#b56bff}
.rp-r90{border-color:#ffc83d;box-shadow:0 0 14px rgba(255,200,61,.45)}
.rp-r92{border-color:#ff7a1e;background:linear-gradient(160deg,#4a2a14,#150d08);box-shadow:0 0 18px rgba(255,120,30,.6)}
.sp-back{padding:0 4px;text-align:center}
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
    function showTierReveal(group, tierId, done, btnLabel) {
      const tier = SP_TIERS[tierId];
      const el = overlay(`<div class="sp-title">${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}</div><div class="sp-back">؟</div>`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}</div>
          <div class="sp-tier-big ${tier.cls}">${tier.name}</div>
          <p class="sp-note">افتحها من تبويب الحزم في السوق.</p>
          <button class="btn w" id="sp-ok">${btnLabel || "تمام"}</button>`;
        $("sp-ok").onclick = () => { el.remove(); done(); };
      }, 900);
    }

    /* كشف اللاعبين */
    function showPlayersReveal(title, tierId, players, note, done, backLabel) {
      const tier = SP_TIERS[tierId];
      const el = overlay(`<div class="sp-title">${title}</div><div class="sp-back" dir="ltr">${backLabel || "؟"}</div>`);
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
          /* التشكيلة كاملة: اللاعب بيتحفظ في أضافي اللاعبين بدل ما يضيع */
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

    function revealGift(group, after, btnLabel) {
      const done = typeof after === "function" ? after : screenMarket;
      const state = giftState();
      if (!state || !state[group].claimed || state[group].tier || state[group].opened) return;
      const tier = rollTier(STARTER_ODDS);
      state[group].tier = tier;
      if (!saveGifts(state)) { state[group].tier = null; return; }
      ggBell(`حزمة ${SP_GROUPS[group].name}: الفئة ${SP_TIERS[tier].name}`);
      showTierReveal(group, tier, done, btnLabel);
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
      ggBell(`اتفتحت حزمة ${SP_GROUPS[group].name} · ${players.length} لاعب انضموا${stored ? ` (${stored} في أضافي)` : ""}`);
      showPlayersReveal(`${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}`, tierId, players,
        stored ? `${stored} لاعب اتحفظوا في أضافي اللاعبين.`
          : statuses.every(s => s === "added") ? "كلهم اتضافوا لتشكيلتك مجانًا." : "اتضافوا لتشكيلتك مجانًا.", done);
    }

    /* --- نافذة الهدايا (علامة الهدية في هيدر الشاشة الرئيسية) --- */
    /* استلام هدية واحدة من النافذة: استلام + كشف فئتها على طول؛ الفتح يدويًا من تبويب الحزم في السوق */
    function claimAndReveal(group, after, btnLabel) {
      const done = typeof after === "function" ? after : screenHome;
      const state = giftState();
      if (!state || state[group].opened) return;
      if (!state[group].claimed) {
        state[group].claimed = true;
        if (!saveGifts(state)) return;
      }
      if (state[group].tier) return done();
      revealGift(group, done, btnLabel);
    }

    /* شاشة تسليم هدية واحدة: بتتعرض لوحدها، ووقت "استلام الكل" بتتعرض بالترتيب ورا بعضها */
    function showDelivery(opts, done) {
      const el = overlay(`<div class="sp-title">${opts.icon} ${opts.title}</div><div class="sp-back">؟</div>`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${opts.icon} ${opts.title}</div>
          <div class="sp-tier-big">${opts.big}</div>
          <p class="sp-note">${opts.note}</p>
          <button class="btn w" id="sp-ok">${opts.btn || "تمام"}</button>`;
        $("sp-ok").onclick = () => { el.remove(); if (typeof done === "function") done(); };
      }, 700);
    }

    /* --- حزم التقييم --- */
    function ratingPackPool(pack) {
      return P.filter(p => p.r >= pack.min && p.r <= pack.max && !spOwned(p));
    }
    function buyRatingPack(id) {
      const pack = RATING_PACKS.find(x => x.id === id);
      const club = guestProgress.club;
      if (!pack) return;
      if (!club) return toast("اختار تشكيلتك الأول");
      if (guestProgress.coins < pack.price) return toast("رصيد الكوينز غير كافٍ");
      const pool = ratingPackPool(pack);
      if (!pool.length) return toast("خلاص جمعت كل لاعبين الحزمة دي");
      const player = pool[Math.floor(Math.random() * pool.length)];
      const previous = snapshotClubProgress();
      guestProgress.coins -= pack.price;
      const status = addPlayersToClub([player], player.p)[0];
      if (!saveGuestProgress()) { restoreClubProgress(previous); return; }
      ggBell(`حزمة ${pack.label} · كسبت ${player.n} · تقييم ${player.r}`);
      showPlayersReveal(`🃏 حزمة <bdi dir="ltr">${pack.label}</bdi>`, tierOf(player.r), [player],
        status === "added" ? `اتضاف لخانة في التشكيلة · سعره في السوق ${formatCoins(playerMarketValue(player))} 🪙`
          : status === "bench" ? "الأساسي ممتلئ في المركز ده، اتضاف للاحتياطي."
            : status === "storage" ? "تشكيلتك كاملة · اتحفظ في أضافي اللاعبين."
              : "تشكيلتك ممتلئة · اختار تستبدل لاعب أو تبيع الجديد.",
        () => status === "full" ? showPackFullChoice(player)
          : status === "storage" ? screenClubStore() : screenMarket(), pack.label);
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
      ggBell(`حزمة ${SP_GROUPS[group].name}: كسبت ${player.n} · تقييم ${player.r}`);
      showPlayersReveal(`${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}`, actual, [player],
        status === "added" ? `اتضاف لخانة في التشكيلة · سعره في السوق ${formatCoins(playerMarketValue(player))} 🪙`
          : status === "bench" ? "الأساسي ممتلئ في المركز ده، اتضاف للاحتياطي."
            : status === "storage" ? "تشكيلتك كاملة · اتحفظ في أضافي اللاعبين."
              : "تشكيلتك ممتلئة · اختار تستبدل لاعب أو تبيع الجديد.",
        () => status === "full" ? showPackFullChoice(player)
          : status === "storage" ? screenClubStore() : screenMarket());
    }

    /* التشكيلة ممتلئة وأضافي اتحفظ فيه اللاعب ميكانيكيًا فشل: استبدال لاعب (القديم يتباع بـ 70٪) أو بيع المكشوف */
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
          <p class="sp-note">استلم الهدية واكشف فئتها من علامة 🎁 في الرئيسية، وارجع هنا افتحها: بتطلعلك لاعبين المركز على قد تشكيلة ${GIFT_FORMATION}: حارس · 4 دفاع · 3 وسط (CM) · RW-ST-LW.</p>
          <div class="sp-grid">${SP_GROUP_ORDER.map(g => {
            const s = state[g], cfg = SP_GROUPS[g], { empty } = giftSlotCounts(g);
            if (s.opened) return `<button class="sp-tile sp-done" disabled><span class="sp-ic">${cfg.icon}</span><b>${cfg.name}</b><small>اتفتحت ✓</small></button>`;
            if (!s.claimed) return `<button class="sp-tile sp-locked" disabled><span class="sp-ic">🎁</span><b>${cfg.name}</b><small>استلمها من علامة 🎁 في الرئيسية الأول</small></button>`;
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

    function renderBags() {
      ensureStyle();
      const club = guestProgress.club;
      return `<div class="sp-sec"><div class="sec-title">🃏 باكات التقييم</div>
        <p class="sp-note">كل باك بيطلعلك لاعب عشوائي من أي مركز في مدى التقييم المكتوب. اللي معاك مش بيطلع تاني.</p>
        <div class="bag-list">${RATING_PACKS.map(pk => {
          const n = ratingPackPool(pk).length;
          const off = !club || guestProgress.coins < pk.price || !n;
          const note = !club ? "اختار تشكيلتك الأول" : !n ? "جمعت الكل" : guestProgress.coins < pk.price ? "رصيد غير كافٍ" : "";
          return `<div class="bag-card bag-${pk.id}"><div class="bag-text"><b class="bag-title">باك <span style="display:inline-flex;flex-direction:row;direction:ltr;unicode-bidi:isolate">${pk.min === pk.max ? "" : ""}${pk.label.replace("+","")}<span>+</span></span></b><p class="bag-desc">لاعب واحد تقييمه من ${pk.min} لـ ${pk.max}، من أي مركز.</p>${note ? `<small class="bag-note">${note}</small>` : ""}</div><div class="fc back bag-art" aria-hidden="true"><span dir="ltr">${pk.label}</span></div><button type="button" class="bag-price" data-rp-buy="${pk.id}" ${off ? "disabled" : ""}>🪙 ${formatCoins(pk.price)}</button></div>`;
        }).join("")}</div></div>`;
    }

    function bind() {
      app.querySelectorAll("[data-sp-reveal]").forEach(b => b.onclick = () => revealGift(b.dataset.spReveal));
      app.querySelectorAll("[data-sp-open]").forEach(b => b.onclick = () => openGift(b.dataset.spOpen));
      app.querySelectorAll("[data-sp-buy]").forEach(b => b.onclick = () => buySlotPack(b.dataset.spBuy));
      app.querySelectorAll("[data-rp-buy]").forEach(b => b.onclick = () => buyRatingPack(b.dataset.rpBuy));
    }
    /* --- هدايا البداية على الشاشة الرئيسية ---
       الاستلام والكشف بقوا من علامة الهدية في الهيدر (وحدة الجرز والهدايا في آخر الملف).
       هنا بنحافظ بس على توهج زرار السوق وعدّاد الحزم المستلمة اللي لسه ماتفتحتش. */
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
      const state = giftState();
      if (!state) return;
      const pending = SP_GROUP_ORDER.filter(g => state[g].claimed && !state[g].opened).length;
      glowHomeMarketButton(pending);
    }

    return { render, renderBags, bind, mountHomeGifts, pendingCount, giftState, claimAndReveal, showDelivery, SP_GROUP_ORDER, SP_GROUPS, SP_TIERS, _t: { add: addPlayersToClub, drawFromTier, tierOf, rollTier, giftState, slotCounts, STARTER_ODDS, SLOT_PACK_ODDS } };
    })();

/* ================= هدية يومية + تحدي الأسبوع (محلي، من غير سيرفر) ================= */
    /* كله متخزن على الجهاز. التاريخ بيتاخد من ساعة الموبايل، فمش محمي من تغيير الساعة.
       الترتيب الحقيقي بين اللاعبين محتاج سيرفر. */
    (function () {
      const DAILY_KEY = "gg_daily_v1";
      const WEEKLY_KEY = "gg_weekly_v1";
      const DAILY_REWARDS = [20000, 30000, 40000, 50000, 60000, 80000, 250000];
      const WEEKLY_TIERS = [{ pts: 6, coins: 50000 }, { pts: 15, coins: 150000 }, { pts: 30, coins: 400000 }];

      const pad = n => String(n).padStart(2, "0");
      const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const today = () => dayKey(new Date());
      const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
      /* بداية الأسبوع: السبت */
      const weekKey = () => {
        const d = new Date();
        d.setDate(d.getDate() - ((d.getDay() + 1) % 7));
        return dayKey(d);
      };
      const readJSON = (key, fallback) => {
        try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v && typeof v === "object" ? v : fallback; }
        catch (_) { return fallback; }
      };
      const writeJSON = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } };

      function dailyState() {
        const s = readJSON(DAILY_KEY, { last: "", streak: 0 });
        return { last: typeof s.last === "string" ? s.last : "", streak: Number.isSafeInteger(s.streak) && s.streak >= 0 ? s.streak : 0 };
      }
      function dailyInfo() {
        const s = dailyState();
        const canClaim = s.last !== today();
        const nextStreak = canClaim ? (s.last === yesterday() ? (s.streak % 7) + 1 : 1) : s.streak;
        return { canClaim, nextStreak, reward: DAILY_REWARDS[nextStreak - 1], state: s };
      }
      function claimDaily(after) {
        const info = dailyInfo();
        if (!info.canClaim) return toast("استلمت هدية النهاردة، تعالى بكرة");
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - info.reward) return toast("رصيدك وصل للحد الأقصى للكوينز");
        const before = guestProgress.coins;
        guestProgress.coins += info.reward;
        if (!saveGuestProgress()) { guestProgress.coins = before; return; }
        writeJSON(DAILY_KEY, { last: today(), streak: info.nextStreak });
        toast(`هدية اليوم ${info.nextStreak}: +${formatCoins(info.reward)} 🪙`);
        ggBell(`هدية اليوم ${info.nextStreak}: +${formatCoins(info.reward)} 🪙`);
        (typeof after === "function" ? after : screenHome)();
      }

      function weeklyState() {
        const wk = weekKey();
        const s = readJSON(WEEKLY_KEY, null);
        if (!s || s.week !== wk) {
          return { week: wk, points: 0, played: 0, wins: 0, claimed: [], prevPoints: s && Number.isSafeInteger(s.points) ? s.points : 0 };
        }
        return {
          week: wk,
          points: Number.isSafeInteger(s.points) ? s.points : 0,
          played: Number.isSafeInteger(s.played) ? s.played : 0,
          wins: Number.isSafeInteger(s.wins) ? s.wins : 0,
          claimed: Array.isArray(s.claimed) ? s.claimed.filter(Number.isSafeInteger) : [],
          prevPoints: Number.isSafeInteger(s.prevPoints) ? s.prevPoints : 0
        };
      }
      function claimWeekly(index) {
        const s = weeklyState();
        const tier = WEEKLY_TIERS[index];
        if (!tier || s.points < tier.pts || s.claimed.includes(index)) return;
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - tier.coins) return toast("رصيدك وصل للحد الأقصى للكوينز");
        const before = guestProgress.coins;
        guestProgress.coins += tier.coins;
        if (!saveGuestProgress()) { guestProgress.coins = before; return; }
        s.claimed.push(index);
        writeJSON(WEEKLY_KEY, s);
        toast(`جائزة التحدي: +${formatCoins(tier.coins)} 🪙`);
        ggBell(`جائزة تحدي الأسبوع: +${formatCoins(tier.coins)} 🪙`);
        screenWeekly();
      }

      /* كل مباراة (عادية أو أونلاين) بتضيف نقط: فوز 3، تعادل 1، خسارة 0 */
      const baseRecord = typeof recordGuestMatch === "function" ? recordGuestMatch : null;
      if (baseRecord) {
        recordGuestMatch = function (match, goalsFor, goalsAgainst) {
          const result = baseRecord.apply(this, arguments);
          try {
            if (match && (match.mode === "ai" || match.mode === "online")) {
              const s = weeklyState();
              s.played += 1;
              if (goalsFor > goalsAgainst) { s.wins += 1; s.points += 3; }
              else if (goalsFor === goalsAgainst) s.points += 1;
              writeJSON(WEEKLY_KEY, s);
            }
          } catch (error) { console.error("GG weekly:", error); }
          return result;
        };
      }

      function ensureStyle() {
        if (document.getElementById("gg-daily-style")) return;
        const st = document.createElement("style");
        st.id = "gg-daily-style";
        st.textContent = `
.daily-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin:8px 0}
.daily-btn{display:flex;flex-direction:column;gap:3px;padding:9px 10px;border:1px solid rgba(255,200,60,.3);border-radius:14px;background:linear-gradient(140deg,rgba(60,48,12,.9),rgba(24,20,8,.95));color:var(--tx);font:inherit;text-align:right;cursor:pointer;min-width:0}
.daily-btn b{font-size:12.5px;font-weight:900}
.daily-btn small{font-size:10px;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.daily-btn.ready{box-shadow:0 0 0 1px rgba(255,200,60,.6),0 0 14px rgba(255,200,60,.25)}
.daily-btn:active{transform:scale(.98)}
.weekly-bar{height:10px;border-radius:6px;background:rgba(255,255,255,.1);overflow:hidden;margin:6px 0 10px}
.weekly-bar i{display:block;height:100%;background:var(--ac)}
`;
        document.head.appendChild(st);
      }

      function screenWeekly() {
        _origPush(screenWeekly);
        const s = weeklyState();
        const max = WEEKLY_TIERS[WEEKLY_TIERS.length - 1].pts;
        app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">تحدي الأسبوع</span><span class="cnt">بيتجدد كل سبت</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <p class="note">العب أي مباراة: فوز = 3 نقط، تعادل = 1، خسارة = 0. كل ما تجمع نقط تفتح جايزة.</p>
  <div class="wallet-badge"><b>${s.points}</b> نقطة · ${s.played} مباراة · ${s.wins} فوز</div>
  <div class="weekly-bar"><i style="width:${Math.min(100, Math.round(s.points / max * 100))}%"></i></div>
  <div class="rows">${WEEKLY_TIERS.map((t, i) => {
          const done = s.claimed.includes(i), ready = !done && s.points >= t.pts;
          return `<div class="row"><span class="n">${t.pts} نقطة · ${formatCoins(t.coins)} 🪙</span>
      <button class="btn ${ready ? "" : "g"} sm" data-weekly-claim="${i}" ${ready ? "" : "disabled"}>${done ? "اتستلمت" : ready ? "استلم" : "مقفول"}</button></div>`;
        }).join("")}</div>
  ${s.prevPoints ? `<p class="note">نقط الأسبوع اللي فات: ${s.prevPoints}</p>` : ""}
  <button class="btn w mt" id="weekly-play">العب مباراة</button>`;
        $("bk").onclick = screenHome;
        $("weekly-play").onclick = screenHome;
        app.querySelectorAll("[data-weekly-claim]").forEach(b => b.onclick = () => claimWeekly(Number(b.dataset.weeklyClaim)));
      }
      window.screenWeekly = screenWeekly;
      /* لنافذة الهدايا في الهيدر: الهدية اليومية بتتستلم من هناك */
      window.GGDaily = { info: dailyInfo, claim: claimDaily };

      const baseHome = typeof window.screenHome === "function" ? window.screenHome : null;
      if (baseHome) {
        window.screenHome = function screenHome() {
          baseHome();
          try {
            const home = app.querySelector(".start-screen");
            const anchor = home && (home.querySelector(".start-team-row") || home.querySelector("#home-team-summary"));
            if (!anchor || home.querySelector(".daily-row")) return;
            ensureStyle();
            const w = weeklyState();
            /* الهدية اليومية نقلت لنافذة الهدايا (علامة الهدية في الهيدر) */
            const row = document.createElement("div");
            row.className = "daily-row";
            row.style.gridTemplateColumns = "1fr";
            row.innerHTML = `<button type="button" class="daily-btn" id="home-weekly"><b>🏆 تحدي الأسبوع</b><small>${w.points} نقطة</small></button>`;
            anchor.insertAdjacentElement("beforebegin", row);
            $("home-weekly").onclick = screenWeekly;
          } catch (error) { console.error("GG daily:", error); }
        };
      }
    })();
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

      /* عداد الهدايا: اللي لسه ماتستلمتش (هدايا البداية + هدايا البطولات) + الهدية اليومية لو متاحة (المستلم بيتشال من النافذة) */
      function giftsCount() {
        let count = 0;
        try {
          if (typeof SlotPacks !== "undefined" && SlotPacks && typeof SlotPacks.giftState === "function") {
            const state = SlotPacks.giftState();
            if (state) count += SlotPacks.SP_GROUP_ORDER.filter(g => !state[g].opened && !state[g].tier && !state[g].claimed).length;
          }
        } catch (_) { }
        try { count += tourneyPendingCount(); } catch (_) { }
        try { if (window.GGDaily && typeof window.GGDaily.info === "function" && window.GGDaily.info().canClaim) count += 1; } catch (_) { }
        return count;
      }
      window.ggHeaderBadges = () => ({ notifications: unreadCount(), gifts: giftsCount() });

      function setBadge(btnId, count) {
        const badge = document.querySelector(`#${btnId} .start-icon-badge`);
        if (!badge) return;
        badge.hidden = count <= 0;
        badge.textContent = count > 99 ? "99+" : String(count);
      }
      function refreshHeaderBadges() {
        setBadge("home-notifs", unreadCount());
        setBadge("home-gifts", giftsCount());
        /* تحديث عداد فرص الحزم في زرار الرئيسية لو الشاشة الرئيسية مفتوحة */
        const packsBtn = $("home-packs");
        if (packsBtn) packsBtn.innerHTML = `🎁 <span>حزم· ${freePackChances}</span>`;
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

      const HUB_TIER_CLS = { low: "gg-tier-low", mid: "gg-tier-mid", high: "gg-tier-high", legend: "gg-tier-legend" };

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

      /* نافذة الإشعارات: القايمة + زرار تحت لتحديد الكل كمقروء + زرار لحذف كل الرسايل */
      function openNotifications() {
        const list = readNotifs();
        const fmtTime = ts => {
          const d = new Date(ts), pad = n => String(n).padStart(2, "0");
          return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        };
        const el = hubOverlay(`
          <div class="gg-hub-head"><span class="gg-hub-title">🔔 الإشعارات</span><button type="button" class="btn g sm" id="gg-hub-close">إغلاق</button></div>
          ${list.length ? `<div class="gg-hub-list">${list.map(n => `<div class="gg-hub-item ${n.read ? "" : "unread"}"><span class="gg-hub-dot ${n.read ? "read" : ""}" aria-hidden="true"></span><span class="gg-hub-text">${esc(n.t)}<span class="gg-hub-time">${fmtTime(n.ts)}</span></span></div>`).join("")}</div>
          <div class="gg-hub-actions"><button type="button" class="btn g sm" id="gg-notif-read">تحديد الكل كمقروء</button><button type="button" class="btn g sm" id="gg-notif-del">حذف كل الإشعارات</button></div>`
          : `<div class="gg-hub-empty">مفيش إشعارات لسه</div>`}
        `);
        el.querySelector("#gg-hub-close").onclick = () => el.remove();
        const readBtn = el.querySelector("#gg-notif-read");
        if (readBtn) readBtn.onclick = () => { writeNotifs(readNotifs().map(n => Object.assign({}, n, { read: true }))); refreshHeaderBadges(); el.remove(); openNotifications(); };
        const delBtn = el.querySelector("#gg-notif-del");
        if (delBtn) delBtn.onclick = () => { writeNotifs([]); refreshHeaderBadges(); el.remove(); openNotifications(); };
      }
      window.ggOpenNotifications = openNotifications;

      /* نافذة الهدايا: الهدية اليومية + هدايا البداية الأربعة + زرار استلام الكل تحت.
         الاستلام وكشف الفئة من هنا؛ الفتح يدويًا من تبويب الحزم في السوق، والمستلم بيتشال من النافذة. */
      function openGifts() {
        const state = typeof SlotPacks !== "undefined" && SlotPacks && typeof SlotPacks.giftState === "function" ? SlotPacks.giftState() : null;
        const daily = window.GGDaily && typeof window.GGDaily.info === "function" ? window.GGDaily.info() : null;
        const dailyReady = !!(daily && daily.canClaim);
        /* الهدية بتتشال من النافذة أول ما تتستلم؛ اللي اتكشفت فئتها بتتفتح لوحدها أول ما يدخل السوق */
        const pending = state ? SlotPacks.SP_GROUP_ORDER.filter(g => !state[g].opened && !state[g].tier && !state[g].claimed) : [];
        const giftTiles = pending.map(g => {
          const cfg = SlotPacks.SP_GROUPS[g];
          return `<button type="button" class="gg-gift-daily ready" data-gg-gift="${g}"><b>🎁 ${cfg.name}</b><small>استلام وكشف الفئة</small></button>`;
        }).join("");
        const tourneys = tourneyPending();
        const tourneyTiles = tourneys.map(d => `<button type="button" class="gg-gift-daily ready" data-gg-tourney="${d.event}"><b>${d.icon} ${d.name}${d.count > 1 ? ` ×${d.count}` : ""}</b><small>فرصة فتح مجانية · اضغط للاستلام</small></button>`).join("");
        const el = hubOverlay(`
          <div class="gg-hub-head"><span class="gg-hub-title">🎁 الهدايا</span><button type="button" class="btn g sm" id="gg-hub-close">إغلاق</button></div>
          ${dailyReady ? `<div class="sec-title">الهدية اليومية</div>
          <button type="button" class="gg-gift-daily ready" id="gg-gift-daily"><b>🎁 هدية اليوم</b><small>يوم ${daily.nextStreak} · +${formatCoins(daily.reward)} 🪙</small></button>` : ""}
          ${tourneys.length ? `<div class="sec-title" style="margin-top:12px">حزم البطولات · ${packOpeningLabel(tourneys.reduce((sum, d) => sum + d.count, 0))}</div>
          <p class="gg-hub-note">أول فتحتين مجانيتين مع بداية اللعبة بيوصلوا هنا هدايا، وكل بطولة تكسبها بتضيف هدية كمان. استلم الهدية الأول، وبعدين افتح الحزمة من زرار «حزم» في الرئيسية.</p>
          <div class="gg-gift-grid">${tourneyTiles}</div>` : ""}
          ${pending.length ? `<div class="sec-title" style="margin-top:12px">هدايا البداية · ${pending.length} حزم مجانية</div>
          <p class="gg-hub-note">استلم الهدية واكشف فئتها من هنا (منخفضة · متوسطة · عالية · أسطورية)، وبعدين روح تبويب الحزم في السوق وافتحها بنفسك.</p>
          <div class="gg-gift-grid">${giftTiles}</div>` : ""}
          ${dailyReady || pending.length || tourneys.length ? `<button type="button" class="btn w mt" id="gg-gift-claim-all">استلام الكل</button>` : ""}
          ${!dailyReady && !pending.length && !tourneys.length ? `<div class="gg-hub-empty">مفيش هدايا مستنيةك دلوقتي · تعالى بكرة 🎁</div>` : ""}
        `);
        el.querySelector("#gg-hub-close").onclick = () => el.remove();
        const dailyBtn = el.querySelector("#gg-gift-daily");
        if (dailyBtn && dailyReady) dailyBtn.onclick = () => window.GGDaily.claim(() => { refreshHeaderBadges(); el.remove(); openGifts(); });
        el.querySelectorAll("[data-gg-gift]").forEach(btn => btn.onclick = () => {
          const group = btn.dataset.ggGift;
          el.remove();
          SlotPacks.claimAndReveal(group, () => { refreshHeaderBadges(); openGifts(); });
        });
        el.querySelectorAll("[data-gg-tourney]").forEach(btn => btn.onclick = () => {
          const eventId = btn.dataset.ggTourney;
          el.remove();
          const def = claimTourneyGift(eventId);
          if (def) SlotPacks.showDelivery({
            icon: def.icon, title: def.name,
            big: "فرصة فتح مجانية ✓",
            note: "افتحها من شاشة الحزم في الرئيسية.", btn: "تمام"
          }, () => openGifts());
          else openGifts();
        });
        const allBtn = el.querySelector("#gg-gift-claim-all");
        if (allBtn) allBtn.onclick = () => { el.remove(); claimAllSequence(dailyReady ? daily : null, pending, tourneys.map(d => d.event)); };
      }
      window.ggOpenGifts = openGifts;

      /* استلام الكل: بيستلم كل هدايا الصندوق ويسلّمها واحدة واحدة بالترتيب —
         الأول شاشة الهدية اليومية، وبعدها فتحات حزم البطولات، وبعدهم كل حزمة من هدايا البداية. */
      function claimAllSequence(dailyInfo, groups, tourneyEvents) {
        const steps = [];
        if (dailyInfo) steps.push({ kind: "daily", info: dailyInfo });
        (tourneyEvents || []).forEach(ev => steps.push({ kind: "tourney", event: ev }));
        groups.forEach(g => steps.push({ kind: "gift", group: g }));
        const run = i => {
          if (i >= steps.length) { refreshHeaderBadges(); openGifts(); return; }
          const step = steps[i], last = i === steps.length - 1, btn = last ? "تمام" : "التالي";
          if (step.kind === "daily") {
            window.GGDaily.claim(() => SlotPacks.showDelivery({
              icon: "🎁", title: "هدية اليوم",
              big: `يوم ${step.info.nextStreak} · +${formatCoins(step.info.reward)} 🪙`,
              note: "اتضافت لرصيدك · تعالى بكرة لهدية جديدة.", btn
            }, () => run(i + 1)));
          } else if (step.kind === "tourney") {
            const def = claimTourneyGift(step.event);
            if (!def) return run(i + 1);
            SlotPacks.showDelivery({
              icon: def.icon, title: def.name,
              big: "فرصة فتح مجانية ✓",
              note: "افتحها من شاشة الحزم في الرئيسية.", btn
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
