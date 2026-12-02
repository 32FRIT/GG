/* ================= SCREENS · 05b-club.js ================= */
    function openMarket(position, target, returnTo) {
      selectedSquadSlot = null;
      marketContext = { position: position === "ANY" ? "ALL" : position, roles: [], target, returnTo, query: "", ratingSort: "", priceSort: "", filtersOpen: false, searchOpen: false };
      screenMarket();
    }

    function screenClubFormations() {
      _origPush(screenClubFormations);
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">اختار تشكيلتك</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="wallet-badge">🪙 <b>${formatCoins(guestProgress.coins)}</b></div>
  <div class="formation-grid mt">
    ${FORMATIONS.map(formation => `<button class="formation-option" data-club-formation="${formation.id}">
      ${formationThumbHTML(formation)}<b>${formation.id}</b>
    </button>`).join("")}
  </div>`;
      $("bk").onclick = screenHome;
      app.querySelectorAll("[data-club-formation]").forEach(button => {
        button.onclick = () => {
          if (guestProgress.club) return screenMyTeam();
          const previous = snapshotClubProgress();
          selectedSquadSlot = null;
          guestProgress.club = {
            formation: button.dataset.clubFormation,
            confirmed: false,
            ownedFormations: [button.dataset.clubFormation],
            starters: Array(11).fill(null),
            bench: Array(12).fill(null),
            coaches: [],
            coach: null,
            assetCosts: {
              players: {},
              coaches: {},
              formations: { [button.dataset.clubFormation]: 0 }
            }
          };
          const pendingBeforeSetup = starKeeperPendingPlayers.slice();
          let addedStarKeepers = 0;
          starKeeperPendingPlayers.slice().forEach(name => {
            const player = findPlayer(name);
            const slot = player && findPlayerSlot(player, null);
            if (!slot) return;
            guestProgress.club[slot.key][slot.index] = name;
            guestProgress.club.assetCosts.players[name] = 0;
            starKeeperPendingPlayers = starKeeperPendingPlayers.filter(pendingName => pendingName !== name);
            addedStarKeepers++;
          });
          if (addedStarKeepers) saveStarKeeperPlayerClaims();
          if (!commitClubProgress(previous)) {
            starKeeperPendingPlayers = pendingBeforeSetup;
            saveStarKeeperPlayerClaims();
            return screenClubFormations();
          }
          screenMyTeam();
          if (addedStarKeepers) toast(`تمت إضافة ${addedStarKeepers} حارس فزت به للتشكيلة مجانًا`);
        };
      });
    }

    function arrangeClubForFormation(club, formationId) {
      const inventory = [...club.starters, ...club.bench]
        .filter(Boolean)
        .map(name => findPlayer(name))
        .filter(Boolean);
      const remaining = new Set(inventory.map(player => player.n));
      const takePlayer = position => {
        const player = inventory.find(item => remaining.has(item.n) && item.p === position)
          || inventory.find(item => remaining.has(item.n) && playsGroup(item, position));
        if (!player) return null;
        remaining.delete(player.n);
        return player.n;
      };
      const starterRoles = formationRoleSlots(formationId);
      const starterGroups = formationSlots(formationId);
      const starters = starterGroups.map(() => null);
      /* 1) main role  2) extra role  3) same group */
      [(item, role) => item.role === role, (item, role) => playsRole(item, role)].forEach(match => {
        starterRoles.forEach((role, i) => {
          if (starters[i] !== null) return;
          const found = inventory.find(item => remaining.has(item.n) && match(item, role));
          if (found) { remaining.delete(found.n); starters[i] = found.n; }
        });
      });
      /* مفيش تعبئة بالخط: اللاعب مايتحطش غير في مركزه أو مركز بديل ليه */
      const bench = Array(BENCH_SLOT_POSITIONS.length).fill(null);

      BENCH_SLOT_POSITIONS.forEach((position, index) => {
        if (position) bench[index] = takePlayer(position);
      });
      BENCH_SLOT_POSITIONS.forEach((position, index) => {
        if (position === null) bench[index] = takeAnyPlayer();
      });

      function takeAnyPlayer() {
        const player = inventory.find(item => remaining.has(item.n));
        if (!player) return null;
        remaining.delete(player.n);
        return player.n;
      }

      return { starters, bench };
    }

    function switchClubFormation(formationId) {
      const club = guestProgress.club;
      if (!club || !club.ownedFormations.includes(formationId)) {
        return toast("التشكيلة دي مش مملوكة");
      }
      if (club.formation === formationId) return screenMyTeam();

      const previous = snapshotClubProgress();
      const lineup = arrangeClubForFormation(club, formationId);
      const ownedCount = [...club.starters, ...club.bench].filter(Boolean).length;
      const placedCount = [...lineup.starters, ...lineup.bench].filter(Boolean).length;
      if (placedCount < ownedCount) {
        const placedNames = new Set([...lineup.starters, ...lineup.bench].filter(Boolean));
        const left = [...club.starters, ...club.bench].filter(name => name && !placedNames.has(name)).map(name => findPlayer(name)).filter(Boolean);
        const need = left.map(player => `${player.n} (${POS_SHORT[player.role] || player.role})`).join("، ");
        return toast(`التشكيلة دي مش مناسبة للاعبينك: ${need} ملهمش مركز فيها. اللاعب بيلعب بس في مركزه أو مراكزه البديلة`);
      }
      club.formation = formationId;
      club.starters = lineup.starters;
      club.bench = lineup.bench;
      selectedSquadSlot = null;
      showBench = false;
      if (!commitClubProgress(previous)) return screenMyTeam();
      toast(`تم تغيير التشكيلة إلى ${formationId}`);
      screenMyTeam();
    }

    function selectDraftFreeFormation(formationId) {
      const club = guestProgress.club;
      if (!club || club.confirmed) return toast("اختيار الخطة المجاني متاح قبل التأكيد فقط");
      if (club.ownedFormations.includes(formationId)) return switchClubFormation(formationId);
      const freeIndex = club.ownedFormations.findIndex(id => club.assetCosts.formations[id] === 0);
      if (freeIndex === -1) return toast("الخطة المجانية غير موجودة");

      const previous = snapshotClubProgress();
      const oldFreeFormation = club.ownedFormations[freeIndex];
      club.ownedFormations[freeIndex] = formationId;
      delete club.assetCosts.formations[oldFreeFormation];
      club.assetCosts.formations[formationId] = 0;
      const lineup = arrangeClubForFormation(club, formationId);
      const ownedCount = [...club.starters, ...club.bench].filter(Boolean).length;
      const placedCount = [...lineup.starters, ...lineup.bench].filter(Boolean).length;
      if (placedCount < ownedCount) {
        const placedNames = new Set([...lineup.starters, ...lineup.bench].filter(Boolean));
        const left = [...club.starters, ...club.bench].filter(name => name && !placedNames.has(name)).map(name => findPlayer(name)).filter(Boolean);
        const need = left.map(player => `${player.n} (${POS_SHORT[player.role] || player.role})`).join("، ");
        return toast(`التشكيلة دي مش مناسبة للاعبينك: ${need} ملهمش مركز فيها. اللاعب بيلعب بس في مركزه أو مراكزه البديلة`);
      }
      club.formation = formationId;
      club.starters = lineup.starters;
      club.bench = lineup.bench;
      selectedSquadSlot = null;
      showBench = false;
      if (!commitClubProgress(previous)) return screenOwnedClubFormations();
      toast(`تم تغيير الخطة مجانًا قبل التأكيد إلى ${formationId}`);
      screenMyTeam();
    }

    function screenOwnedClubFormations() {
      _origPush(screenOwnedClubFormations);
      const club = guestProgress.club;
      if (!club) return screenClubFormations();
      const draft = !club.confirmed;
      const freeFormationId = draft
        ? club.ownedFormations.find(id => club.assetCosts.formations[id] === 0)
        : null;
      const visibleFormations = draft ? FORMATIONS.map(formation => formation.id) : club.ownedFormations;
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">تغيير التشكيلة</span><span class="cnt">${club.ownedFormations.length} تشكيلات</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="formation-grid mt">
    ${visibleFormations.map(id => {
            const formation = formationById(id);
            const owned = club.ownedFormations.includes(id);
            const active = owned && id === club.formation;
            if (!owned && draft && freeFormationId) {
              return `<button class="formation-option" data-select-free-formation="${id}">
            ${formationThumbHTML(formation)}<b dir="ltr">${formation.id}</b>
          </button>`;
            }
            if (!owned) return "";
            return `<button class="formation-option ${active ? "active" : ""}" data-switch-club-formation="${id}">
            ${formationThumbHTML(formation)}<b dir="ltr">${formation.id}</b><small>${active ? "الحالية" : "تبديل"}</small>
          </button>`;
          }).join("")}
  </div>
  <button class="btn w" id="buy-formation">شراء تشكيلة من السوق · ${formatCoins(FORMATION_PRICE)} 🪙</button>`;
      $("bk").onclick = screenMyTeam;
      $("buy-formation").onclick = () => openMarket("FORMATION", null, "team");
      app.querySelectorAll("[data-switch-club-formation]").forEach(button => {
        button.onclick = () => switchClubFormation(button.dataset.switchClubFormation);
      });
      app.querySelectorAll("[data-select-free-formation]").forEach(button => {
        button.onclick = () => selectDraftFreeFormation(button.dataset.selectFreeFormation);
      });
    }

    function squadOverallInfo(club) {
      const clubPlayers = club.starters.map(name => name && findPlayer(name)).filter(Boolean);
      const coach = COACHES.find(item => item.n === club.coach);
      const baseRating = clubPlayers.length === 11
        ? lineupBaseRating(clubPlayers, club.formation)
        : null;
      const overall = baseRating === null
        ? null
        : coach ? coachAdjustedPower(baseRating, coach) : baseRating;
      return {
        overall,
        details: `${clubPlayers.length}/11 لاعبين · ${coach ? `مدرب ${coach.n}` : "بدون مدرب"}`
      };
    }

    function squadPitchHTML(club, overlayHTML) {
      const formation = formationById(club.formation);
      const slots = formationSlots(formation.id);
      const roles = formationRoleSlots(formation.id);
      const offsets = {
        G: 0,
        D: 1,
        M: 1 + slots.filter(position => position === "D").length,
        F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length
      };
      const used = { G: 0, D: 0, M: 0, F: 0 };
      const rows = formation.lines.map(([position, count]) => {
        const players = Array.from({ length: count }, () => {
          const index = offsets[position] + used[position]++;
          const name = club.starters[index];
          const player = name && findPlayer(name);
          const selected = selectedSquadSlot && selectedSquadSlot.area === "starter" && selectedSquadSlot.index === index;
          const role = roles[index];
          const roleState = player && role ? slotRoleState(player, role) : "";
          const warn = roleState === "group" || roleState === "out";
          const effective = player && role ? slotEffectiveRating(player, role, slots[index]) : null;
          const showEffective = effective !== null && effective !== player.r;
          return `<button class="pitch-player squad-slot ${player ? "has-player-card" : "empty"} ${selected ? "selected" : ""}"
            data-squad-slot="starter" data-index="${index}" data-position="${position}" data-role="${role || ""}" aria-pressed="${!!selected}"
            aria-label="${player ? `اختيار ${esc(player.n)}` : `إضافة ${POS_NAME[role]}`}">
            ${player ? cardHTML(player, "squad-player-card", "", role) : emptySlotCardHTML(role)}
            ${player && role ? `<span class="match-role-tag${warn ? " warn" : ""}${roleState === "alt" ? " alt" : ""}" dir="ltr" aria-hidden="true"${showEffective ? ` title="مركز بديل · تقييمه ${effective} بدل ${player.r}"` : ""}><i>${POS_SHORT[role] || role}</i><b>${warn ? "!" : "◆"}</b>${showEffective ? `<em>${effective}</em>` : ""}</span>` : ""}
          </button>`;
        }).join("");
        return `<div class="pitch-row" data-line="${position}" data-count="${count}">${players}</div>`;
      }).join("");
      return `<div class="pitch squad-pitch fut-pitch" style="--rows:${formation.lines.length};--cols:${Math.max(...formation.lines.map(line => line[1]))}">${overlayHTML || ""}${rows}</div>`;
    }

    function squadSlotPlayer(slot) {
      return guestProgress.club[slot.area === "starter" ? "starters" : "bench"][slot.index];
    }

    function squadSlotPosition(slot) {
      return slot.area === "starter"
        ? formationSlots(guestProgress.club.formation)[slot.index]
        : BENCH_SLOT_POSITIONS[slot.index];
    }

    function squadSlotRole(slot) {
      return slot.area === "starter"
        ? formationRoleSlots(guestProgress.club.formation)[slot.index]
        : null;
    }

    function canPlayerUseSlot(playerName, slot) {
      const requiredPosition = squadSlotPosition(slot);
      const requiredRole = squadSlotRole(slot);
      const player = findPlayer(playerName);
      return !!player && (requiredRole ? playsRole(player, requiredRole) : !requiredPosition || playsGroup(player, requiredPosition));
    }

    function firstEmptySquadSlot(area, playerName) {
      const slots = area === "starter"
        ? formationSlots(guestProgress.club.formation)
        : BENCH_SLOT_POSITIONS;
      const occupied = guestProgress.club[area === "starter" ? "starters" : "bench"];
      const player = findPlayer(playerName);
      if (!player) return null;
      let index = area === "starter"
        ? bestStarterIndex(player, guestProgress.club.formation, occupied)
        : emptyGroupIndex(player, slots, occupied);
      if (index === -1 && area === "bench") {
        index = slots.findIndex((position, i) => position === null && occupied[i] === null);
      }
      return index === -1 ? null : { area, index };
    }

    function moveSelectedSquadPlayer(target) {
      if (!selectedSquadSlot || !target) return;
      const source = selectedSquadSlot;
      if (source.area === target.area && source.index === target.index) {
        selectedSquadSlot = null;
        return screenMyTeam();
      }
      const sourceName = squadSlotPlayer(source);
      const targetName = squadSlotPlayer(target);
      if (!sourceName || !canPlayerUseSlot(sourceName, target)) {
        const targetRole = squadSlotRole(target) || squadSlotPosition(target);
        toast(`${sourceName || "اللاعب"} مش ينفع يلعب في مركز ${POS_NAME[targetRole] || "ده"}`);
        return;
      }
      if (targetName && !canPlayerUseSlot(targetName, source)) {
        const sourceRole = squadSlotRole(source) || squadSlotPosition(source);
        toast(`${targetName} مش ينفع يلعب في مركز ${POS_NAME[sourceRole] || "ده"} — انقله للاحتياطي الأول`);
        return;
      }

      const sourceKey = source.area === "starter" ? "starters" : "bench";
      const targetKey = target.area === "starter" ? "starters" : "bench";
      guestProgress.club[targetKey][target.index] = sourceName;
      guestProgress.club[sourceKey][source.index] = targetName || null;
      selectedSquadSlot = null;
      showBench = source.area === "bench" || target.area === "bench";
      saveGuestProgress();
      toast(targetName ? "تم تبديل اللاعبين" : "تم نقل اللاعب");
      screenMyTeam();
    }

    function moveSelectedPlayerBetweenSquadAreas() {
      if (!selectedSquadSlot) return;
      const destination = selectedSquadSlot.area === "starter" ? "bench" : "starter";
      const playerName = squadSlotPlayer(selectedSquadSlot);
      const target = firstEmptySquadSlot(destination, playerName);
      if (!target) return toast("مفيش مكان مناسب وفاضي");
      moveSelectedSquadPlayer(target);
    }

    function removeDraftSquadPlayer() {
      const club = guestProgress.club;
      if (!club || club.confirmed || !selectedSquadSlot) return toast("لا يمكن إزالة اللاعب بعد التأكيد");
      const slot = { ...selectedSquadSlot };
      const key = slot.area === "starter" ? "starters" : "bench";
      const playerName = club[key][slot.index];
      if (!playerName) return toast("اللاعب لم يعد في هذا المكان");
      club[key][slot.index] = null;
      delete club.assetCosts.players[playerName];
      selectedSquadSlot = null;
      showBench = slot.area === "bench";
      saveGuestProgress();
      toast("تمت إزالة اللاعب بدون خصم");
      screenMyTeam();
    }

    function screenMyTeam() {
      if (!guestProgress.club) return screenClubFormations();
      processPendingStarKeeperPlayers();
      processPendingPackPlayers();
      if (selectedSquadSlot && selectedSquadSlot.area === "bench") showBench = true;
      _origPush(screenMyTeam);
      const club = guestProgress.club;
      const setupCost = club.confirmed ? null : clubSetupCostBreakdown(club);
      const { overall, details: ratingDetails } = squadOverallInfo(club);
      const selectionHTML = squadSelectionHTML();
      const benchHTML = showBench ? `<div class="bench-grid">
    ${BENCH_SLOT_POSITIONS.map((position, index) => {
        const name = club.bench[index];
        const player = name && findPlayer(name);
        const label = position ? `بديل ${POS_NAME[position]}` : "احتياطي مرن";
        const selected = selectedSquadSlot && selectedSquadSlot.area === "bench" && selectedSquadSlot.index === index;
        return `<button class="bench-slot ${player ? "owned-slot" : ""} ${selected ? "selected" : ""}"
          data-squad-slot="bench" data-index="${index}" data-position="${position || "ANY"}" aria-pressed="${!!selected}">
        ${player ? `<small>${label}</small>${cardHTML(player, "bench-player-card")}` : `${emptySlotCardHTML(position || "M")}`}
        </button>`;
      }).join("")}
  </div>` : "";
      const pitchOverlay = `<div class="squad-topline">
      <button class="squad-back" id="bk" type="button" aria-label="رجوع" title="رجوع">‹</button>
      <div class="squad-overall" title="${esc(ratingDetails)}" aria-label="التقييم الكلي OVR: ${overall === null ? "غير متاح" : overall}">
        <b>${overall === null ? "—" : overall}</b><span>OVR</span>
      </div>
      <span aria-hidden="true"></span>
    </div>
    <div class="squad-substrip">
      <button class="btn g sm" id="team-market"><svg class="sq-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="M2.5 4h3l2.2 11h10.3l2-8H6.6"/><circle cx="9.5" cy="19.2" r="1.5"/><circle cx="17" cy="19.2" r="1.5"/></svg><span>السوق</span></button>
      <button class="btn g sm" id="change-club-formation">الخطة · <span dir="ltr">${formationById(club.formation).id}</span></button>
    </div>
    <div class="squad-pitch-actions">
      <button class="btn g sm" id="bench-toggle" aria-expanded="${showBench}"><svg class="sq-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M8.5 4L3 7l2 4.5 2.5-1V20h9V10.5l2.5 1L21 7l-5.5-3c-.6 1.3-1.8 2-3.5 2s-2.9-.7-3.5-2z"/></svg><span>${showBench ? "إخفاء الاحتياطي" : "الاحتياطي · 12"}</span></button>
      <button class="btn g sm" id="club-coach" type="button">${club.coach ? esc(club.coach) : "＋ إضافة مدرب"}</button>
    </div>
    ${(() => {
      const coachObj = club.coach && COACHES.find(c => c.n === club.coach);
      return coachObj ? `<button class="squad-coach-card" id="squad-coach-card" type="button" aria-label="${esc(coachObj.n)}">${coachCardHTML(coachObj, "squad-coach")}</button>` : "";
    })()}
    ${selectionHTML || benchHTML ? `<div class="squad-sheet">${selectionHTML}${benchHTML}</div>` : ""}`;
      app.innerHTML = `<div class="squad-screen">
  ${rematchContext ? `<button class="btn w" id="start-rematch-edit">${rematchContext.online ? "جاهز بعد التعديل · ابدأ مع صاحبك" : "ابدأ المباراة بالتشكيلة دي"}</button>` : ""}
  ${squadPitchHTML(club, pitchOverlay)}
  ${setupCost ? `<div class="setup-confirmation">
    <div class="setup-info">
      <b>تجهيز مجاني قبل التأكيد</b>
      <span>الإجمالي <strong>${formatCoins(setupCost.total)} 🪙</strong></span>
      ${guestProgress.coins < setupCost.total ? `<small>رصيدك ${formatCoins(guestProgress.coins)}؛ عدّل اختياراتك</small>` : ""}
    </div>
    <button class="btn w" id="confirm-club-setup">مراجعة وتأكيد</button>
  </div>` : ""}
  </div>
  `;
      $("bk").onclick = screenHome;
      if ($("start-rematch-edit")) $("start-rematch-edit").onclick = () => {
        if (rematchContext.online) {
          rematchPending = "ready";
          try { conn.send({ t: "rematch-choice", action: "ready" }) } catch (e) { return netFail("الاتصال بالخصم غير جاهز", screenMyTeam) }
          toast("مستني صاحبك يخلص التعديل");
          checkRematchAgreement();
        } else {
          const context = rematchContext; rematchContext = null;
          startClubMatch("ai", context.difficulty);
        }
      };
      $("bench-toggle").onclick = () => { showBench = !showBench; screenMyTeam() };
      const selectedBenchSlot = app.querySelector(".squad-sheet .bench-slot.selected");
      if (selectedBenchSlot) selectedBenchSlot.scrollIntoView({ inline: "center", block: "nearest" });
      if ($("cancel-squad-selection")) {
        $("cancel-squad-selection").onclick = () => { selectedSquadSlot = null; screenMyTeam() };
        $("auto-squad-move").onclick = moveSelectedPlayerBetweenSquadAreas;
        $("swap-selected-player").onclick = openSquadPlayerSwap;
        if ($("sell-selected-player")) {
          const selectedPlayer = findPlayer(squadSlotPlayer(selectedSquadSlot));
          $("sell-selected-player").onclick = () => sellOwnedSquadPlayer(selectedPlayer);
        }
        if ($("remove-draft-player")) $("remove-draft-player").onclick = removeDraftSquadPlayer;
      }
      $("club-coach").onclick = screenClubCoaches;
      if ($("squad-coach-card")) $("squad-coach-card").onclick = screenClubCoaches;
      if ($("change-club-formation")) $("change-club-formation").onclick = screenOwnedClubFormations;
      if ($("confirm-club-setup")) $("confirm-club-setup").onclick = openClubSetupConfirmation;
      $("team-market").onclick = () => openMarket("ALL", null, "team");
      app.querySelectorAll("[data-squad-slot]").forEach(button => {
        button.onclick = () => handleSquadSlotTap(
          button.dataset.squadSlot,
          Number(button.dataset.index),
          button.dataset.position === "ANY" ? null : button.dataset.position
        );
      });
      /* تاب على لاعب موجود بيفتح الاحتياطي، وميخلّيش المستمع العام يقفله في نفس التاب */
      const squadPitchEl = app.querySelector(".squad-pitch");
      if (squadPitchEl) squadPitchEl.addEventListener("click", event => {
        if (event.target instanceof Element && event.target.closest(".pitch-player.has-player-card")) event.stopPropagation();
      });
      attachSquadDrag();
    }

    function openClubSetupConfirmation() {
      const club = guestProgress.club;
      if (!club || club.confirmed) return screenMyTeam();
      if (!getClubMatchSetup(true)) return;

      const costs = clubSetupCostBreakdown(club);
      if (!Number.isSafeInteger(costs.total) || guestProgress.coins < costs.total) {
        return toast(`الرصيد غير كافٍ · تحتاج ${formatCoins(costs.total)} 🪙`);
      }

      const overlay = document.createElement("div");
      overlay.className = "pick-overlay sale-overlay";
      overlay.innerHTML = `
        <div class="pick-dialog" role="dialog" aria-modal="true" aria-labelledby="setup-confirm-title">
          <div class="pick-dialog-title" id="setup-confirm-title">تأكيد التشكيلة</div>
          <div class="sale-breakdown">
            <span>اللاعبون: <b>${formatCoins(costs.players)} 🪙</b></span>
            <span>المدربون: <b>${formatCoins(costs.coaches)} 🪙</b></span>
            <span>الخطط الإضافية: <b>${formatCoins(costs.formations)} 🪙</b></span>
            <span>الإجمالي: <b>${formatCoins(costs.total)} 🪙</b></span>
            <span>الرصيد بعد التأكيد: <b>${formatCoins(guestProgress.coins - costs.total)} 🪙</b></span>
          </div>
          <p>بعد التأكيد هتتطبق قواعد التشكيلة والمشتريات.</p>
          <div class="pick-actions">
            <button class="btn" type="button" data-confirm-setup>تأكيد وخصم المبلغ</button>
            <button class="btn g" type="button" data-cancel-setup>رجوع للتعديل</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);

      const close = () => overlay.remove();
      overlay.addEventListener("click", event => {
        if (event.target === overlay) close();
      });
      overlay.querySelector("[data-cancel-setup]").onclick = close;
      overlay.querySelector("[data-confirm-setup]").onclick = () => {
        if (guestProgress.club !== club || club.confirmed) {
          close();
          return screenMyTeam();
        }
        const currentCosts = clubSetupCostBreakdown(club);
        if (!Number.isSafeInteger(currentCosts.total) || guestProgress.coins < currentCosts.total) {
          close();
          return toast("رصيد الكوينز لم يعد كافيًا");
        }
        const previous = snapshotClubProgress();
        guestProgress.coins -= currentCosts.total;
        club.confirmed = true;
        if (!commitClubProgress(previous)) {
          close();
          return screenMyTeam();
        }
        close();
        toast("تم تأكيد التشكيلة وخصم أسعار الاختيارات");
        screenMyTeam();
      };
    }

    /* أول خانة فاضية لمجموعة اللاعب: الأساسية الأول وبعدين الإضافية */
    function emptyGroupIndex(player, positions, occupied) {
      let index = positions.findIndex((position, i) => position === player.p && occupied[i] === null);
      if (index === -1) index = positions.findIndex((position, i) => position && playsGroup(player, position) && occupied[i] === null);
      return index;
    }

    /* أحسن خانة أساسية: المركز الأساسي ← مركز إضافي ← نفس المجموعة */
    function bestStarterIndex(player, formationId, occupied) {
      const roles = formationRoleSlots(formationId);
      let index = roles.findIndex((role, i) => role === player.role && occupied[i] === null);
      if (index === -1) index = roles.findIndex((role, i) => playsRole(player, role) && occupied[i] === null);
      return index;
    }

    function findPlayerSlot(player, target) {
      const club = guestProgress.club;
      if (!club) return null;
      const positions = formationSlots(club.formation);
      if (target && target.kind === "player") {
        const key = target.area === "starter" ? "starters" : "bench";
        const slots = club[key];
        const index = target.index;
        const replacing = target.replaceName && slots[index] === target.replaceName;
        if (!Number.isInteger(index) || index < 0 || index >= slots.length ||
          (slots[index] !== null && !replacing)) return null;
        const required = key === "starters" ? positions[index] : BENCH_SLOT_POSITIONS[index];
        const requiredRole = key === "starters" ? formationRoleSlots(club.formation)[index] : null;
        if (required && !playsGroup(player, required)) return null;
        if (requiredRole && !playsRole(player, requiredRole)) return null;
        return { key, index };
      }

      const starterIndex = bestStarterIndex(player, club.formation, club.starters);
      if (starterIndex !== -1) return { key: "starters", index: starterIndex };
      const reserveIndex = emptyGroupIndex(player, BENCH_SLOT_POSITIONS, club.bench);
      if (reserveIndex !== -1) return { key: "bench", index: reserveIndex };
      const flexibleIndex = BENCH_SLOT_POSITIONS.findIndex((position, index) =>
        position === null && club.bench[index] === null);
      return flexibleIndex === -1 ? null : { key: "bench", index: flexibleIndex };
    }

/* ================= أضافي اللاعبين + سلوك التشكيلة + المدربين (اتنقل من 05c-market.js) ================= */
    /* كل كود النادي/التشكيلة/المخزن هنا؛ ملف 05c-market.js فيه السوق والحزم بس. */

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

/* ================= أضافي اللاعبين · شاشة "اللاعبون" ================= */
    /* أي لاعب تكسبه والتشكيلة كاملة بيتحفظ هنا، والشاشة بتعرض الاحتياطي وأضافي
       بنفس شكل السوق وتصفية السوق (بحث + تقييم + مراكز). */
    const CLUB_STORE_KEY = "gg_club_store_v1";
    const storeFilter = { query: "", ratingSort: "", roles: [], filtersOpen: false, searchOpen: false };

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
      } catch (_) { toast("تعذر حفظ أضافي اللاعبين على هذا الجهاز"); return false; }
    }

    function addToClubStore(player) {
      const names = loadClubStore();
      if (names.includes(player.n)) return true;
      return saveClubStore([...names, player.n]);
    }

    function removeFromClubStore(name) {
      return saveClubStore(loadClubStore().filter(item => item !== name));
    }

    /* اللاعبون اللي معاك ومش في الأساسي: احتياطي التشكيلة + أضافي */
    function clubStoreEntries() {
      const club = guestProgress.club;
      const starters = club ? club.starters.filter(Boolean) : [];
      const entries = [];
      /* الاحتياطي مش جزء من أضافي — مكانه في شاشة التشكيلة بس */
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
.gg-dialog-swap{margin-top:12px;text-align:right}
.gg-dialog-swap-title{font-size:11.5px;font-weight:900;color:var(--mu);margin:0 0 6px}
.row.swap-opt-row.gg-bench-swap{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 6px;padding:7px 9px;box-sizing:border-box;text-align:right;justify-content:flex-start;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);border-radius:12px}
.row.swap-opt-row.gg-bench-swap:active{transform:scale(.985)}
`;
      document.head.appendChild(style);
    }

    function storeCardHTML(entry, index) {
      const player = entry.player;
      const hasPrice = Number.isSafeInteger(player.price) && player.price > 0;
      const value = hasPrice ? player.price : player.suggestedPrice;
      return `<div class="market-item player-market-card" data-store-item data-store-open="${index}" data-market-player data-market-rating="${player.r}" data-market-price="${hasPrice ? player.price : ""}" role="button" tabindex="0" aria-label="${esc(player.n)} · اضغط لعرض الإجراءات">
        ${cardHTML(player, "market-player-card")}
        <small class="market-item-price">${entry.place === "bench" ? "احتياطي" : "أضافي"} · ${formatCoins(value)} 🪙</small>
      </div>`;
    }

    /* نافذة كارت في نص الشاشة (نفس شكل كشف الحزمة): الكارت كبير وتحته أزرار الإجراءات */
    function openCenteredCardDialog({ title, cardMarkup, note, buttons, extraMarkup, bind }) {
      ensureStoreStyle();
      document.getElementById("gg-card-dialog")?.remove();
      const overlay = document.createElement("div");
      overlay.id = "gg-card-dialog";
      overlay.className = "gg-card-overlay";
      overlay.innerHTML = `<div class="gg-card-box" role="dialog" aria-modal="true">
        <div class="gg-card-title">${title}</div>
        <div class="gg-card-cards" style="grid-template-columns:1fr">${cardMarkup}</div>
        ${note ? `<p class="gg-card-note">${note}</p>` : ""}
        ${extraMarkup || ""}
        <div class="card-dialog-actions">${buttons.map(button => button.html).join("")}</div>
        <button class="btn g w mt-s" type="button" data-dialog-close>إغلاق</button>
      </div>`;
      document.body.appendChild(overlay);
      const close = () => {
        overlay.remove();
        document.removeEventListener("keydown", handleKeydown);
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

    function storeActionsDialog(entry) {
      if (!entry) return;
      const player = entry.player;
      const club = guestProgress.club;
      const starterIndex = club ? bestStarterIndex(player, club.formation, club.starters) : -1;
      /* أضافي بيتربط بالاحتياطي كمان: لو فيه خانة فاضية مناسبة في الاحتياطي نظهر زرارها */
      const benchTarget = club && entry.place === "store" ? firstEmptySquadSlot("bench", player.n) : null;
      const salePrice = cardSalePrice(player);
      const hasPrice = Number.isSafeInteger(player.price) && player.price > 0;
      const value = hasPrice ? player.price : player.suggestedPrice;
      const buttons = [];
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
      if (!buttons.length) buttons.push({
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
        html: `<button class="btn sell w" type="button" data-dialog-act="sell" ${salePrice ? "" : "disabled"}>بيع${salePrice ? ` · ${formatCoins(salePrice)} 🪙` : ""}</button>`,
        run: () => openCardSaleDialog(player, price => storeSellPlayer(entry, price))
      });
      /* بدّل مع الاحتياطي على طول من نفس النافذة: اللاعب ده ياخد مكان الاحتياطي، والاحتياطي ينزل أضافي */
      const benchRows = club ? club.bench.map((name, index) => {
        if (!name || name === player.n) return null;
        const benchPlayer = findPlayer(name);
        if (!benchPlayer || !canPlayerUseSlot(player.n, { area: "bench", index })) return null;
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
        bind: overlay => {
          overlay.querySelectorAll("[data-bench-swap]").forEach(button => button.onclick = () => {
            const row = benchRows[Number(button.dataset.benchSwap)];
            if (row) storeSwapPlayer(entry, { area: "bench", index: row.index, player: row.player }, overlay, "store");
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
        html: `<button class="btn sell w" type="button" data-dialog-act="sell">بيع · ${formatCoins(salePrice)} 🪙</button>`,
        run: () => sellOwnedSquadPlayer(player)
      });
      if (!club.confirmed) buttons.push({
        act: "remove",
        html: `<button class="btn g w" type="button" data-dialog-act="remove">إزالة من التشكيلة</button>`,
        run: () => { selectedSquadSlot = { ...slot }; removeDraftSquadPlayer(); }
      });
      openCenteredCardDialog({
        title: `${esc(player.n)} · ${player.r}`,
        cardMarkup: cardHTML(player, "market-player-card", "", role),
        note: `${slot.area === "starter" ? "أساسي" : "احتياطي"} · ${POS_NAME[role] || esc(playerPosLabel(player))} · القيمة ${formatCoins(value)} 🪙`,
        buttons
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
  <div class="hdr"><div class="l"><span class="pos">اللاعبون</span><span class="cnt">${entries.length}</span></div>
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
  <div class="market-list player-grid" id="store-list">${entries.map(storeCardHTML).join("") || `<div class="rows" data-store-empty><div class="row"><span class="n">أضافي فاضي — أي لاعب تكسبه زيادة عن التشكيلة هيتحفظ هنا.</span></div></div>`}
    <div class="rows market-search-empty" id="store-search-empty" hidden><div class="row"><span class="n">مفيش نتائج مطابقة.</span></div></div>
  </div>`;
      $("bk").onclick = screenHome;
      const search = $("store-search");
      const applyStoreFilters = () => {
        const query = search ? search.value.trim().toLocaleLowerCase() : "";
        if (search) storeFilter.query = search.value;
        let hasMatch = false;
        app.querySelectorAll("[data-store-item]").forEach(item => {
          const matches = !query || item.textContent.toLocaleLowerCase().includes(query);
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

    /* نقل لاعب من أضافي لخانة فاضية محددة (أساسي أو احتياطي) */
    function storeMoveToSquadSlot(entry, target, back) {
      const club = guestProgress.club;
      const done = typeof back === "function" ? back : screenMyTeam;
      if (!club || !entry || !target) return toast("اختار تشكيلتك الأول");
      const player = entry.player;
      const key = target.area === "starter" ? "starters" : "bench";
      if (club[key][target.index] !== null) { toast("المكان لم يعد فارغًا"); return done(); }
      if (!canPlayerUseSlot(player.n, target)) return toast("اللاعب مش مناسب للمكان ده");
      if (clubHasOtherVersion(club, player, player.n)) return toast("نفس اللاعب موجود في تشكيلتك بنسخة تانية");
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      club[key][target.index] = player.n;
      club.assetCosts.players[player.n] = 0;
      saveClubStore(previousStore.filter(name => name !== player.n));
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      showBench = target.area === "bench";
      toast(target.area === "starter" ? `اتضاف ${player.n} للتشكيلة` : `اتضاف ${player.n} للاحتياطي`);
      done();
    }

    /* نقل لاعب من أضافي لأول خانة فاضية مناسبة في الاحتياطي */
    function storeMoveToBench(entry) {
      const club = guestProgress.club;
      if (!club || !entry) return toast("اختار تشكيلتك الأول");
      const target = firstEmptySquadSlot("bench", entry.player.n);
      if (!target) return toast("مفيش خانة فاضية في الاحتياطي");
      storeMoveToSquadSlot(entry, target, screenClubStore);
    }

    /* مفيش خانة فاضية مناسبة: استبدال بلاعب من الأساسي أو الاحتياطي.
       اللاعب الخارج يتباع بـ 70٪ أو يتحفظ في أضافي — حسب اختيارك. */
    function storeSwapDialog(entry) {
      const club = guestProgress.club;
      if (!club || !entry) return toast("اختار تشكيلتك الأول");
      const player = entry.player;
      const candidates = [];
      club.starters.forEach((name, index) => {
        const slotPlayer = name && findPlayer(name);
        if (slotPlayer && canPlayerUseSlot(player.n, { area: "starter", index })) {
          candidates.push({ area: "starter", index, player: slotPlayer });
        }
      });
      club.bench.forEach((name, index) => {
        if (!name || name === player.n) return;
        const slotPlayer = findPlayer(name);
        if (slotPlayer && canPlayerUseSlot(player.n, { area: "bench", index })) {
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
        const salePrice = cardSalePrice(slot.player);
        if (!salePrice) return storeSwapPlayer(entry, slot, overlay, "store");
        overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
        <div class="pick-dialog-title">${esc(slot.player.n)} هيخرج مكانه ${esc(player.n)}</div>
        <div class="pick-actions">
          <button class="btn" type="button" id="store-swap-sell">بيع · +${formatCoins(salePrice)} 🪙</button>
          <button class="btn g" type="button" id="store-swap-store">نقل للأضافي</button>
        </div>
        <button class="btn g w mt" id="store-swap-back2">رجوع</button>
      </div>`;
        overlay.querySelector("#store-swap-sell").onclick = () => storeSwapPlayer(entry, slot, overlay, "sell");
        overlay.querySelector("#store-swap-store").onclick = () => storeSwapPlayer(entry, slot, overlay, "store");
        overlay.querySelector("#store-swap-back2").onclick = renderList;
      };
      document.body.appendChild(overlay);
      renderList();
    }

    function storeSwapPlayer(entry, slot, overlay, mode) {
      const club = guestProgress.club;
      const player = entry && entry.player;
      if (!club || !player || !slot) return toast("اختار مكانًا مناسبًا");
      const key = slot.area === "starter" ? "starters" : "bench";
      const oldName = club[key][slot.index];
      const oldPlayer = oldName && findPlayer(oldName);
      if (!oldPlayer || oldName === player.n || !canPlayerUseSlot(player.n, slot)) return toast("اختار مكانًا مناسبًا");
      const salePrice = cardSalePrice(oldPlayer);
      if (mode !== "sell" && mode !== "store") mode = salePrice ? "sell" : "store";
      if (mode === "sell" && !salePrice) mode = "store";
      if (mode === "sell" && guestProgress.coins > Number.MAX_SAFE_INTEGER - salePrice) return toast("رصيدك وصل للحد الأقصى للكوينز");
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      let nextStore = previousStore.filter(name => name !== player.n);
      if (mode === "sell") {
        guestProgress.coins += salePrice;
        delete club.assetCosts.players[oldName];
      } else {
        /* اللاعب الخارج بيتحفظ في أضافي بدل البيع */
        delete club.assetCosts.players[oldName];
        if (!nextStore.includes(oldName)) nextStore = [...nextStore, oldName];
      }
      if (entry.place === "bench") {
        const benchIndex = club.bench.indexOf(player.n);
        if (benchIndex !== -1) club.bench[benchIndex] = null;
        club.assetCosts.players[player.n] = club.assetCosts.players[player.n] || 0;
      } else {
        club.assetCosts.players[player.n] = 0;
      }
      club[key][slot.index] = player.n;
      saveClubStore(nextStore);
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      overlay.remove();
      toast(mode === "sell"
        ? `اتضاف ${player.n} واتباع ${oldName} · +${formatCoins(salePrice)} 🪙`
        : `اتضاف ${player.n} و${oldName} اتحفظ في أضافي`);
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

/* ================= حركة حرة بين الأساسي والاحتياطي وأضافي (من غير بيع) ================= */
    function pendingUnpaidSlot(club, name) {
      return !club.confirmed && Number(club.assetCosts.players[name]) > 0;
    }

    /* لاعب (أساسي أو احتياطي) → أضافي */
    function moveSquadSlotToStore(slot, after) {
      const club = guestProgress.club;
      const done = typeof after === "function" ? after : screenMyTeam;
      if (!club || !slot) return;
      const key = slot.area === "starter" ? "starters" : "bench";
      const name = club[key][slot.index];
      if (!name) { toast("اللاعب لم يعد في مكانه"); return done(); }
      if (pendingUnpaidSlot(club, name)) return toast("اللاعب لسه ما اتدفعش · اضغط إزالة أو أكد التشكيلة الأول");
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      club[key][slot.index] = null;
      delete club.assetCosts.players[name];
      if (!saveClubStore([...previousStore.filter(n => n !== name), name])) { restoreClubProgress(previous); return; }
      selectedSquadSlot = null;
      showBench = slot.area === "bench";
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      toast(slot.area === "starter" ? `${name} اتنقل للأضافي · خانة الأساسي بقت فاضية` : `${name} اتنقل للأضافي`);
      done();
    }

    /* لاعب من أضافي يدخل مكان لاعب موجود، واللاعب الخارج يتحفظ في أضافي (من غير بيع) */
    function swapSlotWithStorePlayer(slot, storeName) {
      const club = guestProgress.club;
      if (!club || !slot) return;
      const key = slot.area === "starter" ? "starters" : "bench";
      const outName = club[key][slot.index];
      const incoming = findPlayer(storeName);
      if (!outName || !incoming || outName === storeName) return toast("اختار مكانًا مناسبًا");
      if (!canPlayerUseSlot(storeName, slot)) return toast("اللاعب مش مناسب للمكان ده");
      if (clubHasOtherVersion(club, incoming, outName)) return toast("نفس اللاعب موجود في تشكيلتك بنسخة تانية");
      if (pendingUnpaidSlot(club, outName)) return toast("اللاعب لسه ما اتدفعش · اضغط إزالة أو أكد التشكيلة الأول");
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      delete club.assetCosts.players[outName];
      club.assetCosts.players[storeName] = 0;
      club[key][slot.index] = storeName;
      const nextStore = [...previousStore.filter(n => n !== storeName && n !== outName), outName];
      if (!saveClubStore(nextStore)) { restoreClubProgress(previous); return; }
      selectedSquadSlot = null;
      showBench = slot.area === "bench";
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      toast(`دخل ${storeName} و${outName} اتحفظ في أضافي`);
      screenMyTeam();
    }

    /* كارت اللاعب المصغّر جوه نوافذ الاستبدال (صورة الكارت نفسها بدل نص) */
    function ensureSwapCardStyle() {
      if (document.getElementById("gg-swap-card-style")) return;
      const style = document.createElement("style");
      style.id = "gg-swap-card-style";
      style.textContent = `
.pick-dialog .swap-card-head{display:flex;align-items:center;gap:10px;margin:0 0 10px;padding:8px 10px;border:1px solid rgba(255,255,255,.10);border-radius:14px;background:rgba(255,255,255,.04);text-align:right}
.swap-thumb{display:block;flex:0 0 54px;width:54px;filter:drop-shadow(0 4px 9px rgba(0,0,0,.45))}
.swap-thumb .fc{width:100%;height:auto;border-radius:8px}
.swap-thumb .fc-name,.swap-thumb .fc-meta,.swap-thumb .fc-rule,.swap-thumb .fc-era,.swap-thumb .fc-player-silhouette{display:none}
.pick-dialog .row.swap-opt-row{display:flex;align-items:center;gap:10px;width:100%;margin:0;padding:7px 9px;box-sizing:border-box;text-align:right;justify-content:flex-start}
.swap-info{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 auto;text-align:right}
.swap-info .nm{font-size:12.5px;font-weight:900;color:var(--tx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.swap-info .mt{font-size:10.5px;font-weight:700;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.swap-place{flex:0 0 auto;font-size:10px;font-weight:900;padding:4px 8px;border-radius:999px;white-space:nowrap;border:1px solid rgba(46,224,138,.30);background:rgba(46,224,138,.13);color:var(--ac)}
.swap-place.bench{color:#8fd0ff;border-color:rgba(143,208,255,.30);background:rgba(143,208,255,.12)}
.swap-place.store{color:#ffd166;border-color:rgba(255,209,102,.30);background:rgba(255,209,102,.12)}
`;
      document.head.appendChild(style);
    }

    function swapThumbHTML(player) {
      /* الكارت في نافذة الاستبدال ظاهر على طول، فبنحمّل صورته فورًا بدل lazy */
      const art = cardHTML(player, "swap-fc").replace(' loading="lazy"', ' loading="eager"');
      return `<span class="swap-thumb">${art}</span>`;
    }

    function playerPosLabel(player) {
      return (player && (POS_NAME[player.role] || POS_NAME[player.p])) || "";
    }

    /* زرار "استبدال" على لاعب في الأساسي أو الاحتياطي: أضافي والاحتياطي الأول، والسوق آخر خيار */
    function openSquadPlayerSwap() {
      const club = guestProgress.club;
      if (!selectedSquadSlot || !club) return;
      const slot = { ...selectedSquadSlot };
      const playerName = squadSlotPlayer(slot);
      const player = findPlayer(playerName);
      if (!player) return toast("اللاعب المحدد غير موجود");
      const options = [];
      loadClubStore().forEach(name => {
        const p = findPlayer(name);
        if (p && name !== playerName && !club.starters.includes(name) && !club.bench.includes(name) && canPlayerUseSlot(name, slot)) {
          options.push({ p, from: "store" });
        }
      });
      const otherKey = slot.area === "starter" ? "bench" : "starters";
      const otherArea = slot.area === "starter" ? "bench" : "starter";
      club[otherKey].forEach((name, index) => {
        const p = name && findPlayer(name);
        const other = { area: otherArea, index };
        if (p && canPlayerUseSlot(name, slot) && canPlayerUseSlot(playerName, other)) options.push({ p, from: otherArea, index });
      });
      options.sort((a, b) => b.p.r - a.p.r);
      const label = o => o.from === "store" ? "أضافي" : o.from === "bench" ? "احتياطي" : "أساسي";
      ensureSwapCardStyle();
      const overlay = document.createElement("div");
      overlay.className = "pick-overlay sale-overlay";
      overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
        <div class="pick-dialog-title">استبدال ${esc(playerName)}</div>
        <div class="swap-card-head">${swapThumbHTML(player)}
          <span class="swap-info"><span class="nm">${esc(playerName)}</span><span class="mt">${player.r} · ${esc(playerPosLabel(player))} · ${slot.area === "starter" ? "أساسي" : "احتياطي"}</span></span>
        </div>
        ${options.length ? `<div class="rows">${options.map((o, i) => `<button class="row swap-opt-row" data-swap-opt="${i}">${swapThumbHTML(o.p)}<span class="swap-info"><span class="nm">${esc(o.p.n)}</span><span class="mt">${o.p.r} · ${esc(playerPosLabel(o.p))}</span></span><span class="swap-place ${o.from}">${label(o)}</span></button>`).join("")}</div>` : `<p class="note">مفيش لاعب مناسب في أضافي أو الاحتياطي لمكان ده.</p>`}
        <div class="pick-actions">
          <button class="btn g" type="button" id="swap-to-store">نقل ${esc(playerName)} للأضافي</button>
          <button class="btn g" type="button" id="swap-to-market">شراء من السوق</button>
        </div>
        <button class="btn g w mt" id="swap-cancel">رجوع</button>
      </div>`;
      document.body.appendChild(overlay);
      overlay.querySelector("#swap-cancel").onclick = () => overlay.remove();
      overlay.querySelector("#swap-to-store").onclick = () => { overlay.remove(); moveSquadSlotToStore(slot); };
      overlay.querySelector("#swap-to-market").onclick = () => {
        overlay.remove();
        const slotGroup = squadSlotPosition(slot) || player.p;
        openMarket(slotGroup, { kind: "player", area: slot.area, index: slot.index, position: squadSlotRole(slot) || slotGroup, replaceName: player.n }, "team");
      };
      overlay.querySelectorAll("[data-swap-opt]").forEach(button => button.onclick = () => {
        const o = options[Number(button.dataset.swapOpt)];
        overlay.remove();
        if (!o) return;
        if (o.from === "store") return swapSlotWithStorePlayer(slot, o.p.n);
        selectedSquadSlot = slot;
        moveSelectedSquadPlayer({ area: o.from, index: o.index });
      });
    }

    /* إعادة بناء التشكيلة من الأول (قبل التأكيد بس): بضغطة واحدة بترجّع التشكيلة لحالة البداية.
       قبل التأكيد مفيش حاجة اتدفعت، فكل لاعب/مدرب/خطة اشتريتهم في التجهيز بيتشالوا من غير خصم وترجع الفلوس لحسبة الإجمالي.
       اللاعبين المجانيين (هدايا/أضافي، تكلفتهم 0) بيرجعوا للأضافي عشان ما يضيعوش. مفيش حاجة بتتباع. */
    function openResetStartersDialog() {
      const club = guestProgress.club;
      if (!club || club.confirmed) return;
      const names = [...club.starters, ...club.bench].filter(Boolean);
      const paid = names.filter(n => Number(club.assetCosts.players[n]) > 0);
      const free = names.length - paid.length;
      const extras = [];
      if (club.coaches.some(n => Number(club.assetCosts.coaches[n]) > 0)) extras.push("المدربين المضافين");
      if (club.ownedFormations.some(id => Number(club.assetCosts.formations[id]) > 0)) extras.push("الخطط الإضافية");
      if (!names.length && !extras.length) return toast("التشكيلة فاضية بالفعل");
      const cost = clubSetupCostBreakdown(club).total;
      const overlay = document.createElement("div");
      overlay.className = "pick-overlay sale-overlay";
      overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
        <div class="pick-dialog-title">إعادة بناء التشكيلة من الأول</div>
        <p class="note">هتتشال ${paid.length} لاعب${extras.length ? ` و${extras.join(" و")}` : ""} من غير خصم${cost ? ` (إجمالي ${formatCoins(cost)} 🪙 بيرجع صفر)` : ""}.${free ? ` ${free} لاعب مجاني هيرجعوا للأضافي.` : ""} مفيش حاجة بتتباع.</p>
        <div class="pick-actions">
          <button class="btn" type="button" id="reset-xi-ok">إعادة من الأول</button>
          <button class="btn g" type="button" id="reset-xi-no">إلغاء</button>
        </div>
      </div>`;
      document.body.appendChild(overlay);
      overlay.querySelector("#reset-xi-no").onclick = () => overlay.remove();
      overlay.querySelector("#reset-xi-ok").onclick = () => { overlay.remove(); resetClubSetup(); };
    }

    function resetClubSetup() {
      const club = guestProgress.club;
      if (!club || club.confirmed) return;
      const previousStore = loadClubStore();
      const previous = snapshotClubProgress();
      const nextStore = previousStore.slice();
      [...club.starters, ...club.bench].forEach(name => {
        if (name && !(Number(club.assetCosts.players[name]) > 0) && !nextStore.includes(name)) nextStore.push(name);
      });
      club.starters = Array(11).fill(null);
      club.bench = Array(club.bench.length).fill(null);
      club.assetCosts.players = {};
      club.coaches = club.coaches.filter(n => !(Number(club.assetCosts.coaches[n]) > 0));
      Object.keys(club.assetCosts.coaches).forEach(n => { if (!club.coaches.includes(n)) delete club.assetCosts.coaches[n]; });
      if (club.coach && !club.coaches.includes(club.coach)) club.coach = club.coaches[0] || null;
      let owned = club.ownedFormations.filter(id => !(Number(club.assetCosts.formations[id]) > 0));
      if (!owned.length) owned = [DEFAULT_FORMATION];
      if (!owned.includes(club.formation)) club.formation = owned[0];
      club.ownedFormations = owned;
      Object.keys(club.assetCosts.formations).forEach(id => { if (!owned.includes(id)) delete club.assetCosts.formations[id]; });
      owned.forEach(id => { if (!(id in club.assetCosts.formations)) club.assetCosts.formations[id] = 0; });
      if (!saveClubStore(nextStore)) { restoreClubProgress(previous); return; }
      selectedSquadSlot = null;
      showBench = false;
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      toast("التشكيلة رجعت لحالة البداية · الإجمالي 0 🪙");
      screenMyTeam();
    }

/* ================= الهدايا أول ما تفتح اللعبة ================= */
    /* بنلفّ شاشة البداية عشان شريط استلام الهدايا يتحط تحت الهيدر على طول والتوهج يتجدد على زرار السوق،
       وكمان بنقسّم زرار "تشكيلتي" لزرارين: اللاعبون (أضافي النادي) + التشكيلة. */
    (function () {
      const baseScreenHome = typeof screenHome === "function" ? screenHome : null;
      if (!baseScreenHome) return;

      function ensureHomeTeamStyle() {
        if (document.getElementById("gg-home-team-style")) return;
        const style = document.createElement("style");
        style.id = "gg-home-team-style";
        style.textContent = `
.start-team-row{display:grid;grid-template-columns:88px minmax(0,1fr);gap:8px;align-items:stretch}
.start-team-row .start-team-summary{width:100%;min-width:0;gap:7px;padding:10px}
.start-team-row .start-summary-arrow{display:none}
.start-team-row .start-summary-title{flex:1 1 auto;min-width:0;overflow:hidden}
.start-team-row .start-summary-title b{font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.start-team-row .start-summary-title small{display:none}
.start-team-row .start-summary-value{min-width:0;flex:0 0 auto}
.start-team-row .start-summary-value b{font-size:13px;white-space:nowrap}
.start-team-row .start-summary-value small{font-size:9px;margin-top:2px}
.start-club-store{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:0;padding:8px 6px;border:1px solid rgba(46,224,138,.24);border-radius:14px;background:linear-gradient(140deg,rgba(18,58,38,.92),rgba(9,28,19,.96));color:var(--tx);font:inherit;text-align:center;cursor:pointer}
.start-club-store .ics{font-size:20px;line-height:1}
.start-club-store .txs{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:0;max-width:100%}
.start-club-store b{font-size:11.5px;font-weight:900;white-space:nowrap}
.start-club-store small{font-size:9px;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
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
        storeButton.setAttribute("aria-label", "اللاعبون · أضافي النادي");
        storeButton.innerHTML = `<span class="ics" aria-hidden="true">${typeof HP_ICONS !== "undefined" ? HP_ICONS.users : "👥"}</span><span class="txs"><b>اللاعبون</b>${count ? `<small>${count}</small>` : ""}</span>`;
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

/* ================= ربط أضافي بالتشكيلة ================= */
    /* تعديلات على شاشة التشكيلة (05b-club.js):
       - الخانة الفاضية في التشكيلة تفتح شاشة الاحتياطي وأضافي بدل ما تفتح السوق على طول
       - أضافي بيتربط بالاحتياطي كمان مش بالأساسي بس
       - كارت "أضافي +N" جنب كروت الاحتياطي بنفس حجمها */

    /* اللاعبون المناسبون لخانة فاضية: من الاحتياطي (للأساسي) + من أضافي (للاتنين) */
    function reservePlayersForSlot(target) {
      const club = guestProgress.club;
      if (!club || !target) return [];
      const results = [];
      if (target.area === "starter") {
        club.bench.forEach((name, index) => {
          const player = name && findPlayer(name);
          if (player && canPlayerUseSlot(player.n, target)) results.push({ player, place: "bench", index });
        });
      }
      const inClub = new Set([...club.starters, ...club.bench].filter(Boolean));
      loadClubStore().forEach(name => {
        if (inClub.has(name)) return;
        const player = findPlayer(name);
        if (player && canPlayerUseSlot(player.n, target)) results.push({ player, place: "store" });
      });
      return results;
    }

    /* شاشة اختيار لاعب لخانة فاضية: الاحتياطي وأضافي أولاً، والسوق بزرار */
    function screenReserveChoices(target) {
      _origPush(screenReserveChoices);
      const candidates = reservePlayersForSlot(target);
      const position = squadSlotPosition(target);
      const role = squadSlotRole(target);
      const positionLabel = POS_NAME[role] || POS_NAME[position] || "أي مركز";
      const openSlotMarket = () => openMarket(position || "ANY", {
        kind: "player",
        area: target.area,
        index: target.index,
        position: role || position || null
      }, "team");
      app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">${target.area === "starter" ? "اختار من الاحتياطي وأضافي" : "اختار من أضافي"}</span><span class="cnt">${positionLabel}</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  ${candidates.length ? "" : `<p class="note">مفيش لاعب مناسب للمكان ده.</p>`}
  ${candidates.length ? `<div class="market-list player-grid">
    ${candidates.map((item, i) => `<div class="market-item player-market-card">
      ${cardHTML(item.player, "reserve-choice-card")}
      <small class="market-item-price">${item.place === "bench" ? "احتياطي" : "أضافي"}</small>
      <button class="btn sm" data-use-reserve="${i}">${target.area === "starter" ? "إضافة للتشكيلة" : "إضافة للاحتياطي"}</button>
    </div>`).join("")}
  </div>` : ""}
  <button class="btn g w mt" id="reserve-market">شراء لاعب من السوق</button>`;
      $("bk").onclick = screenMyTeam;
      $("reserve-market").onclick = openSlotMarket;
      app.querySelectorAll("[data-use-reserve]").forEach(button => {
        button.onclick = () => {
          const item = candidates[Number(button.dataset.useReserve)];
          if (!item) return;
          const currentTarget = { area: target.area, index: target.index };
          if (squadSlotPlayer(currentTarget) !== null) {
            toast("المكان لم يعد فارغًا");
            return screenMyTeam();
          }
          if (item.place === "bench") {
            selectedSquadSlot = { area: "bench", index: item.index };
            moveSelectedSquadPlayer(currentTarget);
          } else {
            storeMoveToSquadSlot({ player: item.player, place: "store" }, currentTarget, screenMyTeam);
          }
        };
      });
    }

    /* تاب قصيرة على لاعب موجود = كارته وإجراءاته على طول (نقل/استبدال/بيع/أضافي).
       الضغط المطوّل هو اللي بيظهر الاحتياطي ويبدأ السحب.
       تاب على خانة فاضية = اختيار من الاحتياطي وأضافي، أو نقل اللاعب المحدد لو فيه حد محدد. */
    function handleSquadSlotTap(area, index, position) {
      const target = { area, index };
      if (squadSlotPlayer(target)) return squadPlayerActionsDialog(target);
      if (!selectedSquadSlot) return screenReserveChoices(target);
      moveSelectedSquadPlayer(target);
    }

    /* كارت أضافي "+N" جنب كروت الاحتياطي في شاشة التشكيلة */
    (function () {
      const baseScreenMyTeam = typeof screenMyTeam === "function" ? screenMyTeam : null;
      if (!baseScreenMyTeam) return;

      function ensureBenchStoreStyle() {
        if (document.getElementById("gg-bench-store-style")) return;
        const style = document.createElement("style");
        style.id = "gg-bench-store-style";
        style.textContent = `
.bench-slot.bench-store-card{align-items:center;justify-content:center;text-align:center;gap:2px;padding:6px 3px;border:1px dashed rgba(46,224,138,.45);border-radius:9px;background:var(--card)}
.bench-slot.bench-store-card small{position:static;right:auto;bottom:auto;color:var(--mu);font-size:10px;opacity:1}
.bench-slot.bench-store-card .bench-store-ico{font-size:16px;line-height:1}
.bench-slot.bench-store-card .bench-store-count{display:block;font-size:20px;font-weight:900;color:var(--ac);line-height:1.1}
.bench-slot.bench-store-card:active{transform:scale(.97)}
`;
        document.head.appendChild(style);
      }

      function mountBenchStoreCard() {
        const grid = app.querySelector(".squad-screen .bench-grid");
        if (!grid || grid.querySelector(".bench-store-card")) return;
        ensureBenchStoreStyle();
        const count = loadClubStore().length;
        const card = document.createElement("button");
        card.type = "button";
        card.className = "bench-slot bench-store-card";
        card.setAttribute("aria-label", count ? `أضافي اللاعبين · ${count} لاعب` : "أضافي اللاعبين فاضي");
        card.innerHTML = `<small>أضافي</small><span class="bench-store-ico" aria-hidden="true">👥</span><span class="bench-store-count" dir="ltr">+${count}</span>`;
        card.onclick = () => selectedSquadSlot ? moveSquadSlotToStore({ ...selectedSquadSlot }) : screenClubStore();
        grid.appendChild(card);
      }

      window.screenMyTeam = function screenMyTeam() {
        baseScreenMyTeam();
        try {
          const strip = app.querySelector(".squad-substrip");
          if (strip && !$("reset-xi") && guestProgress.club && !guestProgress.club.confirmed) {
            const reset = document.createElement("button");
            reset.className = "btn g sm"; reset.id = "reset-xi"; reset.type = "button"; reset.textContent = "إعادة";
            reset.onclick = openResetStartersDialog;
            strip.appendChild(reset);
          }
        } catch (error) { console.error("GG reset button:", error); }
        try { mountBenchStoreCard(); } catch (error) { console.error("GG bench store card:", error); }
      };
    })();


/* ================= سحب اللاعب على الملعب ================= */
    /* محرك واحد للشاشتين: التشكيلة الأساسية والدريفت.
       ضغط مطوّل على كارت لاعب → الكارت يتشال ويتبع صباعك، وصف الاحتياطي يظهر،
       والخانات اللي ينفع يتحط فيها تتلوّن. تسيبه على خانة = تبديل، تسيبه برة = رجوع من غير تغيير. */
    (function () {
      const HOLD_MS = 300;
      const TOL = 12;
      let drag = null;
      let pending = null;

      function ensureStyle() {
        if (document.getElementById("gg-drag-style")) return;
        const st = document.createElement("style");
        st.id = "gg-drag-style";
        st.textContent = `
.squad-screen .squad-slot,.squad-screen .bench-slot,.choice-draft-screen .pitch-player,.choice-draft-screen .bench-slot{touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
/* صف الاحتياطي بيتسحب بالصباع عادي؛ السحب بيقفل التمرير وقت السحب بس */
.squad-sheet .bench-grid,.choice-bench-sheet .bench-grid{touch-action:pan-x pan-y;overscroll-behavior-x:contain}
.gg-drag-src{opacity:.3;filter:saturate(.45)}
.gg-drag-ghost{position:fixed;left:0;top:0;z-index:100000;pointer-events:none;will-change:transform;filter:drop-shadow(0 14px 26px rgba(0,0,0,.72))}
.gg-drag-ghost .fc{width:100%;margin:0}
.gg-drop-ok{outline:2px dashed rgba(46,224,138,.5);outline-offset:2px;border-radius:12px}
.gg-drop-hover{outline:2px solid var(--ac);outline-offset:2px;border-radius:12px;background:rgba(46,224,138,.14)}
.gg-drop-bad{outline:2px solid rgba(255,93,93,.55);outline-offset:2px;border-radius:12px}
html.gg-dragging,html.gg-dragging body{overflow:hidden}
`;
        document.head.appendChild(st);
      }

      function paintTargets() {
        if (!drag) return;
        document.querySelectorAll(drag.cfg.slotSelector).forEach(el => {
          const info = drag.cfg.parse(el);
          if (!info) return;
          const same = info.area === drag.info.area && info.index === drag.info.index;
          el.classList.toggle("gg-drag-src", same);
          el.classList.toggle("gg-drop-ok", !same && drag.cfg.canDrop(drag.info, info));
        });
      }

      function placeGhost(x, y) {
        const w = drag.w;
        const h = w * 1.36;
        drag.ghost.style.transform = "translate3d(" + Math.round(x - w / 2) + "px," + Math.round(y - h * .66) + "px,0)";
      }

      function begin(cfg, el, info, x, y) {
        const rect = el.getBoundingClientRect();
        const w = Math.min(112, Math.max(66, Math.round(rect.width * 1.3)));
        const ghost = document.createElement("div");
        ghost.className = "gg-drag-ghost";
        ghost.style.width = w + "px";
        const art = el.querySelector(".fc");
        if (art) {
          const clone = art.cloneNode(true);
          clone.querySelectorAll("img").forEach(img => { img.loading = "eager"; });
          ghost.appendChild(clone);
        } else {
          ghost.textContent = info.label || "";
        }
        document.body.appendChild(ghost);
        el.classList.add("gg-drag-src");
        document.documentElement.classList.add("gg-dragging");
        drag = { cfg, el, info, ghost, w, x, y, hover: null };
        placeGhost(x, y);
        if (typeof buzz === "function") buzz(8);
        window.addEventListener("pointermove", onMove, true);
        window.addEventListener("pointerup", onUp, true);
        window.addEventListener("pointercancel", onCancel, true);
        document.addEventListener("contextmenu", blockMenu, true);
        document.addEventListener("touchmove", blockScroll, { passive: false, capture: true });
        paintTargets();
        if (typeof cfg.onActivate === "function") {
          try { cfg.onActivate(info); } catch (error) { console.error("GG drag activate:", error); }
        }
        paintTargets();
      }

      function onMove(ev) {
        if (!drag) return;
        drag.x = ev.clientX;
        drag.y = ev.clientY;
        placeGhost(drag.x, drag.y);
        const under = document.elementFromPoint(drag.x, drag.y);
        const targetEl = under instanceof Element ? under.closest(drag.cfg.slotSelector) : null;
        let info = targetEl ? drag.cfg.parse(targetEl) : null;
        if (info && info.area === drag.info.area && info.index === drag.info.index) info = null;
        if (drag.hover && drag.hover.el !== targetEl) {
          drag.hover.el.classList.remove("gg-drop-hover", "gg-drop-bad");
          drag.hover = null;
        }
        if (targetEl && info) {
          const ok = drag.cfg.canDrop(drag.info, info);
          targetEl.classList.toggle("gg-drop-hover", ok);
          targetEl.classList.toggle("gg-drop-bad", !ok);
          drag.hover = { el: targetEl, info, ok };
        }
      }

      function onUp() {
        if (!drag) return;
        const d = drag;
        const hover = d.hover;
        finish();
        if (hover && hover.ok && typeof d.cfg.onDrop === "function") {
          try { d.cfg.onDrop(d.info, hover.info); } catch (error) { console.error("GG drag drop:", error); }
          return;
        }
        if (hover && !hover.ok && typeof d.cfg.onInvalid === "function") {
          try { d.cfg.onInvalid(d.info, hover.info); } catch (error) { console.error("GG drag invalid:", error); }
        }
        if (typeof d.cfg.onCancel === "function") {
          try { d.cfg.onCancel(d.info); } catch (error) { console.error("GG drag cancel:", error); }
        }
      }

      function onCancel() {
        if (!drag) return;
        const d = drag;
        finish();
        if (typeof d.cfg.onCancel === "function") {
          try { d.cfg.onCancel(d.info); } catch (error) { console.error("GG drag cancel:", error); }
        }
      }

      function blockMenu(ev) { ev.preventDefault(); }
      /* وقت السحب بس: نمنع تمرير الصف/الصفحة عشان اللاعب يفضل في إيدك */
      function blockScroll(ev) { if (ev.cancelable) ev.preventDefault(); }

      function finish() {
        const d = drag;
        drag = null;
        window.removeEventListener("pointermove", onMove, true);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", onCancel, true);
        document.removeEventListener("contextmenu", blockMenu, true);
        document.removeEventListener("touchmove", blockScroll, true);
        if (d) {
          if (d.el && d.el.isConnected) d.el.classList.remove("gg-drag-src");
          if (d.ghost && d.ghost.parentNode) d.ghost.remove();
        }
        document.documentElement.classList.remove("gg-dragging");
        document.querySelectorAll(".gg-drop-ok,.gg-drop-hover,.gg-drop-bad,.gg-drag-src").forEach(el =>
          el.classList.remove("gg-drop-ok", "gg-drop-hover", "gg-drop-bad", "gg-drag-src"));
        /* نمنع الضغطة اللي بتيجي بعد ما تسيب اللاعب إنها تفتح حاجة */
        const block = ev => { ev.stopPropagation(); ev.preventDefault(); document.removeEventListener("click", block, true); };
        document.addEventListener("click", block, true);
        setTimeout(() => document.removeEventListener("click", block, true), 700);
      }

      function attach(cfg) {
        const root = cfg && cfg.root;
        if (!root || root.dataset.ggDragBound) return;
        ensureStyle();
        root.dataset.ggDragBound = "1";
        const clearPending = () => {
          if (!pending) return;
          clearTimeout(pending.timer);
          pending = null;
        };
        root.addEventListener("pointerdown", ev => {
          if (drag || pending) return;
          if (ev.pointerType === "mouse" && ev.button !== 0) return;
          const el = ev.target instanceof Element ? ev.target.closest(cfg.slotSelector) : null;
          if (!el || !root.contains(el) || !cfg.isSource(el)) return;
          const x = ev.clientX;
          const y = ev.clientY;
          pending = {
            el, x, y, timer: setTimeout(() => {
              const p = pending;
              pending = null;
              if (!p || !p.el.isConnected) return;
              const info = cfg.parse(p.el);
              if (info) begin(cfg, p.el, info, p.x, p.y);
            }, HOLD_MS)
          };
        });
        root.addEventListener("pointermove", ev => {
          if (!pending) return;
          if (Math.abs(ev.clientX - pending.x) > TOL || Math.abs(ev.clientY - pending.y) > TOL) clearPending();
        }, true);
        ["pointerup", "pointercancel", "pointerleave"].forEach(type => root.addEventListener(type, clearPending, true));
      }

      window.ggDragSwap = { attach };
    })();

    /* --- سحب اللاعب على ملعب التشكيلة الأساسية --- */
    function squadDragSlot(el) {
      if (!el || !el.dataset || el.dataset.squadSlot === undefined) return null;
      const index = Number(el.dataset.index);
      if (!Number.isInteger(index)) return null;
      return { area: el.dataset.squadSlot, index };
    }

    function squadDragPlayer(info) {
      const club = guestProgress.club;
      if (!club || !info) return null;
      return club[info.area === "starter" ? "starters" : "bench"][info.index] || null;
    }

    function squadDragCanDrop(src, dst) {
      const club = guestProgress.club;
      if (!club || !src || !dst) return false;
      if (src.area === dst.area && src.index === dst.index) return false;
      const name = squadDragPlayer(src);
      if (!name || !canPlayerUseSlot(name, dst)) return false;
      const other = squadDragPlayer(dst);
      if (other && !canPlayerUseSlot(other, src)) return false;
      return true;
    }

    function attachSquadDrag() {
      const root = app.querySelector(".squad-screen");
      if (!root || !window.ggDragSwap) return;
      window.ggDragSwap.attach({
        root,
        slotSelector: ".squad-screen [data-squad-slot]",
        isSource: el => !!squadDragPlayer(squadDragSlot(el)),
        parse: squadDragSlot,
        canDrop: squadDragCanDrop,
        onActivate: () => { if (!showBench) { showBench = true; screenMyTeam(); } },
        onDrop: (src, dst) => { selectedSquadSlot = { ...src }; moveSelectedSquadPlayer(dst); },
        onInvalid: () => toast("اللاعب مش مناسب للمكان ده"),
        onCancel: () => screenMyTeam()
      });
    }
