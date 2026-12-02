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
      const fixedCount = BENCH_SLOT_POSITIONS.filter(Boolean).length;
      const fixedBench = club.bench.slice(0, fixedCount);
      const fixedNames = new Set(fixedBench.filter(Boolean));
      const remaining = new Set(inventory.map(player => player.n).filter(name => !fixedNames.has(name)));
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
      fixedBench.forEach((name, index) => {
        if (name) bench[index] = name;
      });
      BENCH_SLOT_POSITIONS.forEach((position, index) => {
        if (!position || bench[index] !== null) return;
        const player = inventory
          .filter(item => remaining.has(item.n) && playsGroup(item, position))
          .sort((a, b) => b.r - a.r || a.n.localeCompare(b.n))[0];
        if (player) {
          bench[index] = player.n;
          remaining.delete(player.n);
        }
      });
      inventory.filter(player => remaining.has(player.n))
        .sort((a, b) => b.r - a.r || a.n.localeCompare(b.n))
        .slice(0, BENCH_SLOT_POSITIONS.length - fixedCount)
        .forEach((player, index) => { bench[fixedCount + index] = player.n; });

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
      const previous = snapshotClubProgress();
      guestProgress.club[targetKey][target.index] = sourceName;
      guestProgress.club[sourceKey][source.index] = targetName || null;
      selectedSquadSlot = null;
      showBench = source.area === "bench" || target.area === "bench";
      if (!commitClubProgress(previous)) return screenMyTeam();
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
      const previous = snapshotClubProgress();
      club[key][slot.index] = null;
      delete club.assetCosts.players[playerName];
      selectedSquadSlot = null;
      showBench = slot.area === "bench";
      if (!commitClubProgress(previous)) return screenMyTeam();
      toast("تمت إزالة اللاعب بدون خصم");
      screenMyTeam();
    }

    function screenMyTeam() {
      if (!guestProgress.club) return screenClubFormations();
      processPendingStarKeeperPlayers();
      processPendingPackPlayers();
      arrangeClubBenchIfNeeded();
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
