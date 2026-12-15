/* ================= SCREENS · 05c-market.js ================= */
    /* تسجيل إشعار في جرز الشاشة الرئيسية: بيشتغل بعد ما وحدة الإشعارات (آخر الملف) تتحمل */
    const ggBell = text => { if (typeof window.ggNotify === "function") window.ggNotify(text); };
    /* فهرس اللاعبين: بيستخدم بدل P.indexOf جوه رندر السوق (كان O(n²) على ١٧٩٦ كارت) */
    const PLAYER_INDEX = new Map(P.map((player, index) => [player, index]));
    /* نص البحث لكل عنصر في السوق: الاسم والنادي والدوري والجنسية */
    const marketSearchText = item => item
      ? [item.n, item.id, item.club, item.league, item.nat].filter(value => typeof value === "string" && value).join(" ")
      : "";



    /* الشراء من السوق: السيرفر هو اللي بيخصم ويسجّل الكارت في gg_inventory،
       والكارت بيتحفظ على الجهاز بس بعد ما السيرفر يوافق (نفس منطق التخلي). */
    function buyMarketPlayer(player) {
      if (!Number.isSafeInteger(player.price) || player.price <= 0) return toast("سعر اللاعب محتاج تحديد");
      /* بننده السيرفر بس لما الشراء فعلًا بيخصم كوينز دلوقتي: كارت بيروح
         لأضافي بيتخصم فورًا، وكارت بيروح للتشكيلة بيخصم عند التأكيد بس. */
      const club = guestProgress.club;
      const target = marketContext.target;
      const replaceName = target && target.kind === "player" && target.replaceName || null;
      const activeCopy = club && clubHasOtherVersion(club, player, replaceName);
      const sameCardTarget = !!replaceName && replaceName === cardRef(player);
      const forceToStore = !!(activeCopy || sameCardTarget);
      const slot = forceToStore ? null : findPlayerSlot(player, target);
      const chargesNow = forceToStore || (!slot && !target) || !!(club && club.confirmed);
      if (chargesNow && typeof ggBuyThen === "function") {
        return ggBuyThen(cardRef(player), player.price, (balance, isLocal) => {
          if (!isLocal && Number.isFinite(balance)) guestProgress.coins = balance;
          return buyMarketPlayerLocal(player, !isLocal);
        });
      }
      return buyMarketPlayerLocal(player, false);
    }

    function buyMarketPlayerLocal(player, serverPaid) {
      const club = guestProgress.club;
      if (!Number.isSafeInteger(player.price) || player.price <= 0) return toast("سعر اللاعب محتاج تحديد");
      const target = marketContext.target;
      const replaceName = target && target.kind === "player" && target.replaceName || null;
      const activeCopy = club && clubHasOtherVersion(club, player, replaceName);
      const sameCardTarget = !!replaceName && replaceName === cardRef(player);
      const forceToStore = !!(activeCopy || sameCardTarget);
      const slot = forceToStore ? null : findPlayerSlot(player, target);
      /* التشكيلة كاملة: الشراء بيتحفظ في أضافي اللاعبين بدل ما يترفض */
      if (forceToStore || (!slot && !target)) {
        if (!club) return toast("اختار تشكيلتك الأول");
        /* كارت بيروح لأضافي: بيتخصم سعره مرة واحدة دلوقتي، ومش داخل في إجمالي
           التجهيز اللي بيتخصم عند التأكيد (اللاعب اللي في التشكيلة بس هو اللي
           ليه سعر معلّق). قبل كده كان بيخصم الإجمالي المعلّق كمان، فالكوينز
           كانت بتنقص مرتين والفلوس ماترجعتش. */
        if (!serverPaid && (!Number.isSafeInteger(guestProgress.coins) || guestProgress.coins < player.price)) return toast("رصيد الكوينز غير كافٍ لشراء اللاعب");
        const previous = snapshotClubProgress();
        const storeBefore = loadClubStore();
        if (!serverPaid) {
          ggCoinTag("spend", "market_player");
          guestProgress.coins -= player.price;
        }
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
      if (!serverPaid && (!Number.isSafeInteger(available) || available < player.price)) {
        return toast(oldName ? "رصيد الكوينز غير كافٍ لتبديل اللاعب" : "رصيد الكوينز غير كافٍ لشراء اللاعب");
      }
      const previous = snapshotClubProgress();
      let swapDifference = null;
      if (club.confirmed) {
        const nextCoins = serverPaid ? available : available - player.price;
        if (!Number.isSafeInteger(nextCoins)) return toast("رصيد الكوينز غير صالح");
        if (!serverPaid) ggCoinTag(nextCoins >= guestProgress.coins ? "refund" : "spend", "market_player_swap");
        guestProgress.coins = nextCoins;
      }
      if (oldName) swapDifference = player.price - oldCost;
      if (oldName) delete club.assetCosts.players[oldName];
      const newRef = cardRef(player);
      club[slot.key][slot.index] = newRef;
      club.assetCosts.players[newRef] = player.price;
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
      /* الإشعار بيتكتب بنفس اللي حصل فعلًا: قبل التأكيد مفيش كوينز اتخصمت،
         فمينفعش يقول «شراء» (كان بيوصل قبل الخصم ويوهم إن الفلوس اتدفعت). */
      ggBell(oldName
        ? `تبديل من السوق: ${player.n} بدل ${oldName}`
        : club.confirmed
          ? `شراء من السوق: ${player.n} · ${formatCoins(player.price)} 🪙`
          : `إضافة للتجهيز: ${player.n} · ${formatCoins(player.price)} هيتخصم عند التأكيد`);
      screenMyTeam();
    }

    function buyMarketCoach(coach) {
      const club = guestProgress.club;
      const price = coachPrice(coach);
      if (!club) return toast("اختار تشكيلتك الأول");
      if (!Number.isSafeInteger(price) || price <= 0) return toast("سعر المدرب محتاج تحديد");
      /* قبل تأكيد التشكيلة مفيش كوينز بتتخصم، فالسيرفر بيتنده بعد التأكيد بس */
      if (club.confirmed && typeof ggBuyThen === "function") {
        return ggBuyThen(coach.n, price, (balance, isLocal) => {
          if (!isLocal && Number.isFinite(balance)) guestProgress.coins = balance;
          return buyMarketCoachLocal(coach, !isLocal);
        }, "coach");
      }
      return buyMarketCoachLocal(coach, false);
    }

    function buyMarketCoachLocal(coach, serverPaid) {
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
      if (club.confirmed && !serverPaid) { ggCoinTag(oldCost - price >= 0 ? "refund" : "spend", "market_coach"); guestProgress.coins += oldCost - price; }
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
      ggBell(oldName
        ? `تبديل مدرب: ${coach.n} بدل ${oldName}`
        : club.confirmed
          ? `شراء مدرب: ${coach.n} · ${formatCoins(price)} 🪙`
          : `إضافة مدرب للتجهيز: ${coach.n} · ${formatCoins(price)} هيتخصم عند التأكيد`);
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
      if (club.confirmed) { ggCoinTag("spend", "market_formation"); guestProgress.coins -= FORMATION_PRICE; }
      club.ownedFormations.push(formation.id);
      club.assetCosts.formations[formation.id] = FORMATION_PRICE;
      if (!commitClubProgress(previous)) return screenMarket();
      toast(club.confirmed
        ? `تم شراء تشكيلة ${formation.id} · ${formatCoins(FORMATION_PRICE)} 🪙`
        : `تمت إضافة تشكيلة ${formation.id} · السعر عند التأكيد ${formatCoins(FORMATION_PRICE)} 🪙`);
      ggBell(club.confirmed
        ? `شراء تشكيلة ${formation.id} · ${formatCoins(FORMATION_PRICE)} 🪙`
        : `إضافة تشكيلة ${formation.id} للتجهيز · ${formatCoins(FORMATION_PRICE)} هيتخصم عند التأكيد`);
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
          P.filter(player => !player.packOnly && marketPositionMatches(player, listPosition, marketContext.roles, target))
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
.market-main-tab.active{background:var(--ac);color:#04150d;border-color:transparent;box-shadow:0 6px 16px rgba(46,224,138,.2)}
.market-split-row{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:7px}
.market-split-row .market-main-tab{min-height:46px;font-size:14px}
.market-points-tab{flex-direction:column;gap:1px;border-color:rgba(245,197,66,.5);background:linear-gradient(135deg,rgba(90,66,10,.9),rgba(40,30,8,.95));color:#ffe9a8}
.market-points-tab b{font-size:13px;font-weight:900;line-height:1.2}
.market-points-tab small{font-size:10.5px;font-weight:800;color:rgba(255,244,214,.8);font-variant-numeric:tabular-nums}`;
        document.head.appendChild(tabStyle);
      }
      /* الكوينز جنب كلمة السوق في نفس السطر: بادج صغير بدل الشريط العريض اللي كان تحت الهيدر */
      if (!document.getElementById("gg-market-hdr-style")) {
        const hdrStyle = document.createElement("style");
        hdrStyle.id = "gg-market-hdr-style";
        hdrStyle.textContent = `.market-section-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:10px 0 2px}
.hdr.market-hdr{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px}
.market-hdr .l{justify-self:start;min-width:0;display:flex;align-items:center;gap:9px}
.market-hdr .l-tx{display:flex;flex-direction:column;min-width:0}
.market-logo{flex:none;width:31px;height:31px;border-radius:10px;object-fit:cover;border:1px solid rgba(245,196,81,.5);box-shadow:0 0 12px rgba(245,196,81,.22),inset 0 0 0 1px rgba(0,0,0,.4)}
.market-hdr .market-hdr-back{justify-self:end}
.wallet-badge.market-head-wallet{justify-self:center;display:inline-flex;align-items:center;gap:6px;min-height:0;padding:6px 13px;border-radius:999px;border:1px solid rgba(245,196,81,.34);background:rgba(245,196,81,.12);color:var(--gold);font-size:15.5px;font-weight:900;line-height:1;white-space:nowrap}
.market-head-wallet .gg-wallet-plus{font-size:12px;font-weight:900;color:#04150d;background:var(--ac);border-radius:999px;padding:2px 6px;margin-inline-start:2px}`;
        document.head.appendChild(hdrStyle);
      }
      const activeTab = position === "ALL" ? "PLAYERS" : position;
      /* أول صف بقى زرارين: اللاعبون على اليمين و GG Points على الشمال (RTL: الأول يمين).
         باقي الأقسام في صف تحته. */
      const currencyName = (window.GG_CURRENCY || {}).name || "GG Points";
      const pointsBalance = typeof window.GGPoints === "object" ? formatCoins(window.GGPoints.balance()) : "0";
      const marketTabs = `<div class="market-main-tabs" role="tablist">
        <div class="market-split-row" role="tablist">
          <button type="button" role="tab" aria-selected="${activeTab === "PLAYERS"}" class="market-main-tab ${activeTab === "PLAYERS" ? "active" : ""}" data-market-category="PLAYERS">لاعبون</button>
          <button type="button" class="market-main-tab market-points-tab" id="market-points"><b>${currencyName}</b><small>${pointsBalance}</small></button>
        </div>
        ${categoryOptions.filter(([value]) => value !== "PLAYERS").map(([value,label]) => `<button type="button" role="tab" aria-selected="${activeTab === value}" class="market-main-tab ${activeTab === value ? "active" : ""}" data-market-category="${value}">${label}</button>`).join("")}</div>`;
      const marketFilterControls = isTrade ? "" : `<div class="market-filter-wrap"><div class="market-actions">
        ${isPacksMarket || isCoachMarket || isFormationMarket ? "" : `<button type="button" class="market-filter-toggle" id="market-filter-toggle" aria-expanded="${marketContext.filtersOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 5h16l-6.5 7.2V19l-3 1v-7.8L4 5z"/></svg><span>تصفية السوق</span>${filterCount ? `<span class="market-filter-count">${filterCount}</span>` : ""}</button>`}${isPacksMarket ? "" : `<button type="button" class="market-search-toggle" id="market-search-toggle" aria-label="بحث" title="بحث" aria-expanded="${marketContext.searchOpen}"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 5 5"></path></svg></button>`}</div>${marketTabs}<div class="market-search-box" ${marketContext.searchOpen ? "" : "hidden"}><input class="market-search" id="market-search" type="search" dir="auto" placeholder="ابحث بالاسم..." aria-label="بحث في السوق" autocomplete="off" value="${esc(marketContext.query)}"></div><div class="market-filter-panel" ${marketContext.filtersOpen && supportsPlayerFilters ? "" : "hidden"}>
          <div class="market-filter-fields">
            ${isPacksMarket || isCoachMarket || isFormationMarket ? "" : `<div class="market-sort-choices" aria-label="ترتيب اللاعبين"><button type="button" class="market-position-choice ${marketContext.ratingSort === "desc" ? "active" : ""}" data-market-sort-rating="desc" aria-pressed="${marketContext.ratingSort === "desc"}">الأعلى تقييمًا</button><button type="button" class="market-position-choice ${marketContext.ratingSort === "asc" ? "active" : ""}" data-market-sort-rating="asc" aria-pressed="${marketContext.ratingSort === "asc"}">الأقل تقييمًا</button><button type="button" class="market-position-choice ${marketContext.priceSort === "asc" ? "active" : ""}" data-market-sort-price="asc" aria-pressed="${marketContext.priceSort === "asc"}">الأرخص سعرًا</button><button type="button" class="market-position-choice ${marketContext.priceSort === "desc" ? "active" : ""}" data-market-sort-price="desc" aria-pressed="${marketContext.priceSort === "desc"}">الأغلى سعرًا</button></div>`}
          </div>
          ${!isPacksMarket && !isCoachMarket && !isFormationMarket ? `<div class="market-position-choices" aria-label="اختيار المراكز">${roleFilters.map(([role,label,title]) => `<button type="button" class="market-position-choice ${marketContext.roles.includes(role) ? "active" : ""}" data-market-role="${role}" title="${title}" aria-pressed="${marketContext.roles.includes(role)}">${label}</button>`).join("")}</div>` : ""}
          ${filterCount ? `<button type="button" class="market-filter-clear" id="clear-market-filters">مسح التحديدات</button>` : ""}
        </div></div>`;      const coachItemHTML = coach => {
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
          return `<div class="market-item player-market-card coach-market-card" data-market-search-item data-vlist-item>
            ${coachCardHTML(coach, "market-coach-card")}
            <small class="market-item-price">${priceText}</small>
            <button class="btn g sm market-price ${owned ? "owned" : ""}" data-buy-coach="${COACHES.indexOf(coach)}" ${guestProgress.club && (owned || !hasPrice || !canAfford) ? "disabled" : ""}>${label}</button>
          </div>`;};
      const formationItemHTML = formation => {
            const owned = guestProgress.club && guestProgress.club.ownedFormations.includes(formation.id);
            const active = guestProgress.club && guestProgress.club.formation === formation.id;
            const canAfford = !guestProgress.club || !guestProgress.club.confirmed ||
              guestProgress.coins >= FORMATION_PRICE;
            const label = active ? "الخطة الحالية" : owned ? "مملوكة" :
              !guestProgress.club ? "اختار تشكيلتك" : !canAfford ? "رصيد غير كافٍ" :
                `${guestProgress.club.confirmed ? "شراء" : "إضافة"} · ${formatCoins(FORMATION_PRICE)} 🪙`;
            return `<div class="market-item" data-market-search-item data-vlist-item>
              <div class="market-item-info">${formationThumbHTML(formation)}<b dir="ltr">${formation.id}</b><small>السعر ${formatCoins(FORMATION_PRICE)} 🪙</small></div>
              <button class="btn g sm market-price ${owned ? "owned" : ""}" data-buy-formation="${FORMATIONS.indexOf(formation)}"
                ${guestProgress.club && (active || owned || !canAfford) ? "disabled" : ""}>${label}</button>
            </div>`;};
      const playerItemHTML = player => {
            const replacingPlayer = target && target.kind === "player" && target.replaceName;
            const sameCardTarget = !!replacingPlayer && target.replaceName === cardRef(player);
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
            const actionAttribute = `data-buy-player="${PLAYER_INDEX.get(player)}"`;
            const disabled = guestProgress.club && (!hasPrice || !canAfford) ? "disabled" : "";
            return `<div class="market-item player-market-card" data-market-search-item data-vlist-item data-market-player data-market-rating="${player.r}" data-market-price="${hasPrice ? player.price : ""}">
            ${cardHTML(player, "market-player-card")}
            <small class="market-item-price">${hasPrice
                ? `السعر ${formatCoins(player.price)} 🪙${replacing ? ` · ${difference < 0 ? `استرداد ${formatCoins(-difference)}` : `الفرق ${formatCoins(difference)}`}` : ""}`
                : `السعر غير متاح · المقترح ${formatCoins(player.suggestedPrice)} 🪙`}</small>
            <button class="btn g sm market-price" ${actionAttribute} ${disabled}>${label}</button>
          </div>`;};
      const listItemHTML = item => isCoachMarket ? coachItemHTML(item) : isFormationMarket ? formationItemHTML(item) : playerItemHTML(item);
      const isListMarket = !isTrade && !isBagsMarket && !isPacksMarket;
      const marketItems = isTrade ? tradePanelHTML() : isBagsMarket ? SlotPacks.renderBags() : isPacksMarket ? SlotPacks.render() : "";
      app.innerHTML = `
  <div class="market-sticky">
  <div class="hdr market-hdr"><div class="l"><img class="market-logo" src="assets/icon-512.png" alt="GG" aria-hidden="true"><div class="l-tx"><span class="pos">السوق</span><span class="cnt">${isTrade ? "تريد" : isBagsMarket ? "الباكات" : isPacksMarket ? "الحزم" : isCoachMarket ? "المدربين" : isFormationMarket ? "التشكيلات" : "اللاعبين"}</span></div></div>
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
    ${marketItems}
    ${isListMarket && !items.length ? `<div class="rows" data-market-empty><div class="row"><span class="n">مفيش عناصر متاحة في القسم ده.</span></div></div>` : ""}
    <div class="rows market-search-empty" id="market-search-empty" hidden><div class="row"><span class="n">مفيش نتائج مطابقة للبحث.</span></div></div>
  </div>`;
      $("bk").onclick = () => navBack(returnTo === "coaches" ? screenClubCoaches :
        returnTo === "team" ? screenMyTeam : screenHome);
      const createClub = $("market-create-club");
      if (createClub) createClub.onclick = screenClubFormations;
      const marketPoints = $("market-points");
      if (marketPoints) marketPoints.onclick = () => { if (typeof window.screenGGPoints === "function") window.screenGGPoints("topup"); };
      const marketWallet = $("market-wallet");
      if (marketWallet) marketWallet.onclick = () => { if (typeof window.screenTopup === "function") window.screenTopup(); };
      const marketSearch = $("market-search");
      let marketVirtual = null;
      /* البحث بيفلتر الداتا وبيعيد رسم أول صفحة بس — مش بيلف على ١٧٩٦ عنصر DOM كل حرف */
      const applyMarketSearch = () => {
        const query = marketSearch ? marketSearch.value : "";
        if (marketSearch) marketContext.query = marketSearch.value;
        if (!marketVirtual) return;
        const norm = window.GGSearch ? window.GGSearch.norm : (v => String(v == null ? "" : v).trim().toLowerCase());
        const q = norm(query);
        const matches = !q
          ? items
          : items.filter(item => {
              const ar = window.GGSearch ? window.GGSearch.ar(item.n) : "";
              /* المدربين ملهمش خريطة في الكتالوج: أسماؤهم العربية في data/coaches-ar.js،
                 وبنستخدم نفس التطبيع اللي بيستخدمه بحث اللاعبين. */
              const coachAr = (window.GG_COACH_AR || {})[item.n] || "";
              return norm(marketSearchText(item) + " " + ar + " " + coachAr).includes(q);
            });
        marketVirtual.setItems(matches);
        const emptySearch = $("market-search-empty");
        if (emptySearch) emptySearch.hidden = !query || matches.length > 0;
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
        /* لوحة التصفية ملهاش حقول في المدربين والتشكيلات: بنقفلها مع تغيير التاب
           عشان ماتفضلش مفتوحة فاضية */
        marketContext.filtersOpen = false;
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
      /* زراير الشراء بتتسمع مرة واحدة على القايمة (event delegation) عشان الكروت اللي بتتضاف
         وقت السكرول تشتغل من غير ما نربط كل زرار لوحده. */
      const marketListEl = $("market-list");
      if (marketListEl) marketListEl.onclick = event => {
        const button = event.target && event.target.closest
          ? event.target.closest("[data-buy-player],[data-buy-coach],[data-buy-formation]")
          : null;
        if (!button || button.disabled) return;
        if (button.dataset.buyPlayer !== undefined) {
          const player = P[Number(button.dataset.buyPlayer)];
          if (!player) return;
          return guestProgress.club ? buyMarketPlayer(player) : screenClubFormations();
        }
        if (button.dataset.buyCoach !== undefined) {
          const coach = COACHES[Number(button.dataset.buyCoach)];
          if (!coach) return;
          return guestProgress.club ? buyMarketCoach(coach) : screenClubFormations();
        }
        const formation = FORMATIONS[Number(button.dataset.buyFormation)];
        if (!formation) return;
        return guestProgress.club ? buyMarketFormation(formation) : screenClubFormations();
      };
      /* قايمة السوق الطويلة: بترسم صفحة صغيرة وتزوّد باقي الكروت مع السكرول (02e-virtual-list.js) */
      if (isListMarket && marketListEl) {
        marketVirtual = window.GGVirtualList.create({
          container: marketListEl,
          pageSize: 48,
          renderItem: listItemHTML
        });
        marketVirtual.setItems(items);
        if (marketSearch) applyMarketSearch();
      }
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
      $("bk").onclick = () => navBack(screenHome);
      $("go").onclick = screenModes;
    }

