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
      ${formationThumbHTML(formation)}<b dir="ltr">${formation.id}</b>
    </button>`).join("")}
  </div>`;
      $("bk").onclick = () => navBack(screenHome);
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
      const fixedIds = new Set(fixedBench.filter(Boolean));
      const remaining = new Set(inventory.map(player => player.id).filter(id => !fixedIds.has(id)));
      const starterRoles = formationRoleSlots(formationId);
      const starterGroups = formationSlots(formationId);
      const starters = starterGroups.map(() => null);
      /* 1) main role  2) extra role  3) same line. أي حد لسه ملوش مكان بينزل
         في أول خانة فاضية، عشان تغيير الخطة مايتلغيش أبدًا. */
      [
        (item, role) => item.role === role,
        (item, role) => playsRole(item, role),
        (item, role, group) => playsGroup(item, group)
      ].forEach(match => {
        starterRoles.forEach((role, i) => {
          if (starters[i] !== null) return;
          const found = inventory.find(item => remaining.has(item.id) && match(item, role, starterGroups[i]));
          if (found) { remaining.delete(found.id); starters[i] = found.id; }
        });
      });
      /* لسه فيه خانة أساسية فاضية؟ بنكمّلها بأقوى الباقي قبل ما ننزل بالباقي للبنش */
      inventory.filter(player => remaining.has(player.id))
        .sort((a, b) => b.r - a.r || a.n.localeCompare(b.n))
        .forEach(player => {
          if (!remaining.has(player.id)) return;
          const starterIndex = starters.findIndex(name => name === null);
          if (starterIndex === -1) return;
          starters[starterIndex] = player.id;
          remaining.delete(player.id);
        });
      const bench = Array(BENCH_SLOT_POSITIONS.length).fill(null);
      fixedBench.forEach((name, index) => {
        if (name) bench[index] = name;
      });
      BENCH_SLOT_POSITIONS.forEach((position, index) => {
        if (!position || bench[index] !== null) return;
        const player = inventory
          .filter(item => remaining.has(item.id) && playsGroup(item, position))
          .sort((a, b) => b.r - a.r || a.n.localeCompare(b.n))[0];
        if (player) {
          bench[index] = player.id;
          remaining.delete(player.id);
        }
      });
      /* الباقي: أي خانة فاضية في الاحتياطي، وبعدها أي خانة فاضية في الأساسي */
      inventory.filter(player => remaining.has(player.id))
        .sort((a, b) => b.r - a.r || a.n.localeCompare(b.n))
        .forEach(player => {
          if (!remaining.has(player.id)) return;
          let index = bench.findIndex((name, i) => name === null && BENCH_SLOT_POSITIONS[i] === null);
          if (index === -1) index = bench.findIndex(name => name === null);
          if (index !== -1) { bench[index] = player.id; remaining.delete(player.id); return; }
          const starterIndex = starters.findIndex(name => name === null);
          if (starterIndex !== -1) { starters[starterIndex] = player.id; remaining.delete(player.id); }
        });

      return { starters, bench };
    }

    function switchClubFormation(formationId) {
      const club = guestProgress.club;
      if (!club || !club.ownedFormations.includes(formationId)) {
        return toast("التشكيلة دي مش مملوكة");
      }
      if (club.formation === formationId) return screenMyTeam();

      const previous = snapshotClubProgress();
      const before = [...club.starters, ...club.bench].filter(Boolean);
      const lineup = arrangeClubForFormation(club, formationId);
      const seated = new Set([...lineup.starters, ...lineup.bench].filter(Boolean));
      const left = before.filter(name => !seated.has(name));
      club.formation = formationId;
      club.starters = lineup.starters;
      club.bench = lineup.bench;
      selectedSquadSlot = null;
      showBench = false;
      if (!commitClubProgress(previous)) return screenMyTeam();
      toast(left.length
        ? `تم تغيير التشكيلة إلى ${formationId} · ${left.length} لاعب مالهمش مكان`
        : `تم تغيير التشكيلة إلى ${formationId}`);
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
      const before = [...club.starters, ...club.bench].filter(Boolean);
      const lineup = arrangeClubForFormation(club, formationId);
      const seated = new Set([...lineup.starters, ...lineup.bench].filter(Boolean));
      const left = before.filter(name => !seated.has(name));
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
      if (!club) return navRedirect(screenClubFormations);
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
      $("bk").onclick = () => navBack(screenMyTeam);
      $("buy-formation").onclick = () => openMarket("FORMATION", null, "team");
      app.querySelectorAll("[data-switch-club-formation]").forEach(button => {
        button.onclick = () => switchClubFormation(button.dataset.switchClubFormation);
      });
      app.querySelectorAll("[data-select-free-formation]").forEach(button => {
        button.onclick = () => selectDraftFreeFormation(button.dataset.selectFreeFormation);
      });
    }

    /* OVR الدقيق: كل لاعب بتقييمه في مكانه (slotEffectiveRating نفس اللي المحاكي بيستخدمه) من غير تقريب،
       وخصم اللي برّه مركزه بيتحسب لوحده عشان يبان على الشاشة */
    function lineupExact(players, formationId, coach) {
      if (!Array.isArray(players) || players.length !== 11 || players.some(p => !p)) return null;
      const roles = formationRoleSlots(formationId);
      const slots = formationSlots(formationId);
      const eff = players.reduce((sum, p, i) => sum + slotEffectiveRating(p, roles[i], slots[i]), 0) / 11;
      const nat = players.reduce((sum, p) => sum + p.r, 0) / 11;
      const mult = coach ? coachMultiplier(coach) : 1;
      return { raw: Math.min(99, Math.max(1, eff * mult)), cost: Math.max(0, (nat - eff) * mult) };
    }
    window.ggLineupExact = lineupExact;

    function squadOverallInfo(club) {
      const clubPlayers = club.starters.map(name => name && findPlayer(name)).filter(Boolean);
      const coach = COACHES.find(item => item.n === club.coach);
      const baseRating = clubPlayers.length === 11
        ? lineupBaseRating(clubPlayers, club.formation)
        : null;
      const overall = baseRating === null
        ? null
        : coach ? coachAdjustedPower(baseRating, coach) : baseRating;
      const exact = lineupExact(clubPlayers, club.formation, coach);
      return {
        overall,
        raw: exact ? exact.raw : null,
        cost: exact ? exact.cost : 0,
        details: `${clubPlayers.length}/11 لاعبين · ${coach ? `مدرب ${coach.n}` : "بدون مدرب"}`
      };
    }

    /* أكبر حجم كارت ممكن من غير ما كارتين يتلاقوا: بنكبر لحد الحد الأقصى وبعدين نصغّر
       بمقدار ٤px لحد ما مفيش تقاطع. كل تشكيلة بتاخد حجمها هي، على أي عرض شاشة. */
    function fitCoordCards(root) {
      const scope = root || app;
      scope.querySelectorAll(".squad-pitch.coord-pitch").forEach(pitch => {
        const slots = [...pitch.querySelectorAll(".coord-slot")];
        if (slots.length < 2) return;
        const max = Math.min(132, pitch.clientWidth * 0.34);
        let size = max;
        pitch.style.setProperty("--card-w", size + "px");
        for (let pass = 0; pass < 14; pass++) {
          const rects = slots.map(slot => slot.getBoundingClientRect());
          let clash = false;
          for (let i = 0; i < rects.length && !clash; i++) {
            for (let j = i + 1; j < rects.length; j++) {
              const a = rects[i], b = rects[j];
              if (Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2) < (a.width + b.width) / 2 + 2 &&
                  Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < (a.height + b.height) / 2 + 2) {
                clash = true;
                break;
              }
            }
          }
          if (!clash) break;
          size -= 4;
          if (size < 64) { size = 64; pitch.style.setProperty("--card-w", size + "px"); break; }
          pitch.style.setProperty("--card-w", size + "px");
        }
        /* شريط الاحتياطي/اختيار اللاعب بيفتح فوق آخر الملعب: بنظبط طبقة الكروت
           عشان تبان كلها فوق الشريط (اللاعبين كانوا بيتغطوا بالشريط). */
        const layer = pitch.querySelector(".coord-layer");
        if (!layer) return;
        layer.style.transform = "";
        const sheet = document.querySelector(".squad-screen.has-squad-sheet .squad-sheet");
        if (!sheet) return;
        const strip = document.querySelector(".squad-substrip");
        const pitchBox = pitch.getBoundingClientRect();
        const bandTop = (strip ? strip.getBoundingClientRect().bottom : pitchBox.top) + 6;
        const bandBottom = sheet.getBoundingClientRect().top - 6;
        const rects = slots.map(slot => slot.getBoundingClientRect());
        const contentTop = Math.min(...rects.map(rect => rect.top));
        const contentBottom = Math.max(...rects.map(rect => rect.bottom));
        if (bandBottom - bandTop < 60 || contentBottom - contentTop < 10) return;
        const scale = Math.min(1, (bandBottom - bandTop) / (contentBottom - contentTop));
        if (scale > 0.995) return;
        const pitchCenter = pitchBox.top + pitchBox.height / 2;
        const contentCenter = (contentTop + contentBottom) / 2;
        const bandCenter = (bandTop + bandBottom) / 2;
        const shift = (bandCenter - pitchCenter - scale * (contentCenter - pitchCenter)) / scale;
        layer.style.transformOrigin = "center center";
        layer.style.transform = `scale(${scale.toFixed(3)}) translateY(${shift.toFixed(1)}px)`;
      });
    }
    window.ggFitCoordCards = fitCoordCards;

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
      const coordMap = FORMATION_COORDS[formation.id];
      /* توسيع الخطوط: خط الدفاع بينزل لحد ما يبدأ على خط الـ18 بتاع الحارس،
         والارتكاز (خط الوسط اللي ورا الدفاع، لو خانته لوحدها) بينزل معاه ويقرب منه.
         الهجوم والحارس زي ما هما. النسب دي من طول الملعب. */
      const coordY = (() => {
        const ys = coordMap ? coordMap.map(point => point[1]) : [];
        if (!coordMap) return [];
        const groups = slots.map((position, index) => POSITION_GROUP[roles[index]] || position);
        const defence = groups.map((group, index) => group === "D" ? index : -1).filter(index => index >= 0);
        if (!defence.length) return ys;
        const CARD_H = 13.75;              /* طول الكارت كنسبة من طول الملعب (كارت ٧٦px) */
        const BOX18 = 79.8;                /* خط الـ18 بتاع الحارس في رسمة الملعب */
        const deepest = Math.max(...defence.map(index => ys[index]));
        const highest = Math.min(...defence.map(index => ys[index]));
        const drop = (BOX18 - CARD_H / 2) - deepest;
        const midAbove = groups.map((group, index) => group === "M" && ys[index] < highest ? ys[index] : null).filter(value => value !== null);
        const pivotY = midAbove.length ? Math.max(...midAbove) : null;
        const pivotSlots = pivotY === null ? 0 : ys.filter(y => y === pivotY).length;
        return ys.map((y, index) => {
          if (groups[index] === "D") return y + drop;
          if (pivotY !== null && pivotSlots === 1 && y === pivotY) return (deepest + drop) - (CARD_H + 1.5);
          return y;
        });
      })();
      const slotAt = (index, position) => {
        const name = club.starters[index];
        const player = name && findPlayer(name);
        const selected = selectedSquadSlot && selectedSquadSlot.area === "starter" && selectedSquadSlot.index === index;
        const role = roles[index];
        const roleState = player && role ? slotRoleState(player, role) : "";
        const warn = roleState === "group" || roleState === "out";
        const point = coordMap && coordMap[index];
        const pointY = point ? coordY[index] : 0;
        const place = point ? ` style="left:${point[0]}%;top:${pointY}%"` : "";
        return `<button class="pitch-player squad-slot ${player ? "has-player-card" : "empty"} ${selected ? "selected" : ""}${point ? " coord-slot" : ""}"
          data-squad-slot="starter" data-index="${index}" data-position="${position}" data-role="${role || ""}" aria-pressed="${!!selected}"${place}
          aria-label="${player ? `اختيار ${esc(player.n)}` : `إضافة ${POS_NAME[role]}`}">
          ${player ? cardHTML(player, "squad-player-card", "", role) : emptySlotCardHTML(role)}
          ${player && role ? `<span class="match-role-tag${warn ? " warn" : ""}${roleState === "alt" ? " alt" : ""}" dir="ltr" aria-label="${POS_SHORT[role] || role}${warn ? " · مركز غير مناسب" : roleState === "alt" ? " · مركز بديل" : ""}"><i>${POS_SHORT[role] || role}</i><b aria-hidden="true">${warn ? "!" : "◆"}</b></span>` : ""}
        </button>`;
      };
      const shellStyle = `--rows:${formation.lines.length};--cols:${Math.max(...formation.lines.map(line => line[1]))}`;
      if (coordMap) {
        const placed = slots.map((position, index) => slotAt(index, position)).join("");
        return `<div class="pitch squad-pitch fut-pitch coord-pitch" data-rows="${formation.lines.length}" style="${shellStyle}">${overlayHTML || ""}<div class="coord-layer">${placed}</div></div>`;
      }
      const rows = formation.lines.map(([position, count]) => {
        const players = Array.from({ length: count }, () => slotAt(offsets[position] + used[position]++, position)).join("");
        return `<div class="pitch-row" data-line="${position}" data-count="${count}">${players}</div>`;
      }).join("");
      return `<div class="pitch squad-pitch fut-pitch" style="${shellStyle}">${overlayHTML || ""}${rows}</div>`;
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

    /* أي لاعب ينفع في أي خانة: أساسي أو احتياطي، والحارس كمان. المركز الغلط
       بيتعلّم عليه بعلامة حمرا وبيخصم من تقييمه، بس مابيمنعش الوضع. */
    function canPlayerUseSlot(playerName) {
      return !!findPlayer(playerName);
    }

    /* نفس القاعدة القديمة، بقت للتنبيه بس: الخانة دي مناسبة للاعب؟ (الحلقة الخضرا) */
    function slotSuitsPlayer(playerName, slot) {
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
      if (!sourceName) return;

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
      /* كارت مدفوع (شراء أو هدية أو حزمة) مايضيعش: بيرجع لأضافي اللاعبين.
         كروت الدرافت المجانية بتتشال زي الأول. */
      if (typeof ggIsOwned === "function" && ggIsOwned(playerName)) {
        const ownedPlayer = findPlayer(playerName);
        if (ownedPlayer && typeof addToClubStore === "function" && addToClubStore(ownedPlayer)) {
          toast("اتشال من التشكيلة ورجع لأضافي اللاعبين");
          return screenMyTeam();
        }
      }
      toast("تمت إزالة اللاعب بدون خصم");
      screenMyTeam();
    }

    /* البدلاء الأساسيين الناقصين (حارس/مدافع/وسط/مهاجم): اللعبة بتطلب الأربعة قبل
       اللعب، واللاعب لازم يعرف ناقص إيه بالظبط بدل رسالة عامة. */
    const BENCH_GROUP_LABELS = { G: "حارس", D: "مدافع", M: "وسط", F: "مهاجم" };
    function missingBenchGroups(bench) {
      return BENCH_SLOT_POSITIONS
        .map((position, index) => position && !(bench && bench[index]) ? BENCH_GROUP_LABELS[position] : null)
        .filter(Boolean);
    }

    /* ================= أفضل تشكيلة ================= */
    let bestXIPreview = null;

    /* كل لاعب متاح: الأساسي والاحتياطي الأول (وهما صاحب النسخة الأصلية)، وبعدهم
       نسخ أضافي اللاعبين — نسخة واحدة لكل لاعب. */
    function bestXIPool(club) {
      const seen = new Set();
      const pool = [];
      const add = (ref, from) => {
        const player = findPlayer(ref);
        if (!player || seen.has(personOf(player))) return;
        seen.add(personOf(player));
        pool.push({ ref: cardRef(player), player, from });
      };
      [...club.starters, ...club.bench].filter(Boolean).forEach(ref => add(ref, "squad"));
      loadClubStore().forEach(ref => add(ref, "store"));
      return pool;
    }

    /* أقوى ١١ للخطة الحالية: أعلى تقييم فعلي لكل خانة (بعد خصم المركز الغلط)،
       وبعدهم أقوى الباقي على البنش. */
    /* Optimal one-to-one assignment of players to slots (Hungarian algorithm). */
    function maximumWeightAssignment(weights) {
      const rowCount = weights.length;
      if (!rowCount) return [];
      const candidateCount = Math.max(...weights.map(row => row.length));
      const columnCount = Math.max(rowCount, candidateCount);
      const rowPotential = Array(rowCount + 1).fill(0);
      const columnPotential = Array(columnCount + 1).fill(0);
      const matchedRow = Array(columnCount + 1).fill(0);
      const previousColumn = Array(columnCount + 1).fill(0);

      for (let row = 1; row <= rowCount; row++) {
        matchedRow[0] = row;
        let currentColumn = 0;
        const bestCost = Array(columnCount + 1).fill(Infinity);
        const visited = Array(columnCount + 1).fill(false);
        do {
          visited[currentColumn] = true;
          const currentRow = matchedRow[currentColumn];
          let delta = Infinity;
          let nextColumn = 0;
          for (let column = 1; column <= columnCount; column++) {
            if (visited[column]) continue;
            const weight = column <= candidateCount ? (weights[currentRow - 1][column - 1] || 0) : 0;
            const cost = 100 - weight - rowPotential[currentRow] - columnPotential[column];
            if (cost < bestCost[column]) {
              bestCost[column] = cost;
              previousColumn[column] = currentColumn;
            }
            if (bestCost[column] < delta) {
              delta = bestCost[column];
              nextColumn = column;
            }
          }
          for (let column = 0; column <= columnCount; column++) {
            if (visited[column]) {
              rowPotential[matchedRow[column]] += delta;
              columnPotential[column] -= delta;
            } else {
              bestCost[column] -= delta;
            }
          }
          currentColumn = nextColumn;
        } while (matchedRow[currentColumn] !== 0);

        do {
          const nextColumn = previousColumn[currentColumn];
          matchedRow[currentColumn] = matchedRow[nextColumn];
          currentColumn = nextColumn;
        } while (currentColumn !== 0);
      }

      const assignment = Array(rowCount).fill(-1);
      for (let column = 1; column <= candidateCount; column++) {
        if (matchedRow[column]) assignment[matchedRow[column] - 1] = column - 1;
      }
      return assignment;
    }

    function bestXILineup(formationId) {
      const club = guestProgress.club;
      if (!club) return null;
      const roles = formationRoleSlots(formationId);
      const groups = formationSlots(formationId);
      const pool = bestXIPool(club);
      const starters = Array(roles.length).fill(null);
      const used = new Set();
      const assignment = maximumWeightAssignment(roles.map((role, index) =>
        pool.map(candidate => slotEffectiveRating(candidate.player, role, groups[index]))
      ));
      assignment.forEach((candidateIndex, slotIndex) => {
        if (candidateIndex < 0) return;
        const candidate = pool[candidateIndex];
        starters[slotIndex] = candidate.ref;
        used.add(candidate.ref);
      });
      const rest = pool.filter(candidate => !used.has(candidate.ref))
        .sort((a, b) => b.player.r - a.player.r || a.player.n.localeCompare(b.player.n));
      const bench = Array(BENCH_SLOT_POSITIONS.length).fill(null);
      BENCH_SLOT_POSITIONS.forEach((position, index) => {
        if (!position) return;
        const pick = rest.find(candidate => !used.has(candidate.ref) && playsGroup(candidate.player, position));
        if (pick) { bench[index] = pick.ref; used.add(pick.ref); }
      });
      for (let index = 0; index < bench.length; index++) {
        if (bench[index] !== null) continue;
        const pick = rest.find(candidate => !used.has(candidate.ref));
        if (!pick) break;
        bench[index] = pick.ref;
        used.add(pick.ref);
      }
      const fromStore = pool
        .filter(candidate => candidate.from === "store" && used.has(candidate.ref))
        .map(candidate => candidate.ref);
      const chosen = starters.map(ref => ref && findPlayer(ref)).filter(Boolean);
      const base = chosen.length === 11 ? lineupBaseRating(chosen, formationId) : null;
      const coach = COACHES.find(item => item.n === club.coach);
      return {
        formation: formationId,
        starters,
        bench,
        fromStore,
        overall: base === null ? null : (() => { const ex = lineupExact(chosen, formationId, coach); return ex ? ex.raw.toFixed(1) : (coach ? coachAdjustedPower(base, coach) : base); })()
      };
    }

    function openBestXIPreview() {
      const club = guestProgress.club;
      if (!club) return;
      const lineup = bestXILineup(club.formation);
      if (!lineup) return;
      bestXIPreview = lineup;
      selectedSquadSlot = null;
      screenMyTeam();
    }

    function closeBestXIPreview() {
      if (!bestXIPreview) return;
      bestXIPreview = null;
      screenMyTeam();
    }

    function bestXIBarHTML(preview, currentOverall) {
      const before = currentOverall === null ? "—" : currentOverall;
      const after = preview.overall === null ? "—" : preview.overall;
      const missing = missingBenchGroups(preview.bench);
      /* خانات أساسية فاضية (—): الزرار ميقفلش على تشكيلة ناقصة */
      const emptySlots = preview.starters.filter(ref => !ref).length;
      return `<div class="best-xi-modal" id="best-xi-modal" role="dialog" aria-modal="true">
      <div class="best-xi-pop">
        <div class="best-xi-info">
          <b>أفضل تشكيلة · <span dir="ltr">${esc(preview.formation)}</span></b>
          <span>OVR <b dir="ltr">${after}</b> بدل <span dir="ltr">${before}</span>${preview.fromStore.length ? ` · ${preview.fromStore.length} من الأضافي` : ""}</span>
          ${missing.length ? `<span class="best-xi-missing">لسه ناقص بدلاء: ${missing.join(" · ")} — هاتهم من السوق</span>` : ""}
          ${emptySlots ? `<span class="best-xi-missing">التشكيلة ناقصة ${emptySlots} خانة — كمّل الـ11 الأول عشان تطبّق</span>` : ""}
        </div>
        <div class="best-xi-actions">
          <button class="btn w sm" id="best-xi-apply" type="button"${emptySlots ? " disabled" : ""}>طبّق</button>
          <button class="btn g sm" id="best-xi-cancel" type="button">إلغاء</button>
        </div>
      </div>
    </div>`;
    }

    function ensureBestXIStyle() {
      if (document.getElementById("gg-best-xi-style")) return;
      const style = document.createElement("style");
      style.id = "gg-best-xi-style";
      style.textContent = `
.best-xi-modal{position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;padding:16px;
  background:rgba(0,0,0,.5);animation:bxiFade .18s ease-out}
.best-xi-pop{width:min(320px,100%);display:flex;flex-direction:column;align-items:stretch;gap:14px;
  padding:16px;border-radius:18px;border:1px solid rgba(46,224,138,.55);background:rgba(6,12,20,.97);
  box-shadow:0 18px 40px rgba(0,0,0,.6);color:#eaf3ff;animation:bxiPop .2s ease-out}
.best-xi-info{display:flex;flex-direction:column;gap:4px;font-size:13px;line-height:1.4;text-align:center}
.best-xi-info b{font-size:15px}
.best-xi-info span{opacity:.85}
.best-xi-info span b{color:#2ee08a;font-size:15px}
.best-xi-info .best-xi-missing{opacity:1;color:#ffc9a3;font-size:12px}
.best-xi-actions{display:flex;gap:8px}
.best-xi-actions .btn{flex:1}
.best-xi-actions .btn[disabled]{opacity:.4;pointer-events:none}
@keyframes bxiFade{from{opacity:0}to{opacity:1}}
@keyframes bxiPop{from{transform:scale(.92);opacity:0}to{transform:scale(1);opacity:1}}
`;
      document.head.appendChild(style);
    }

    /* التطبيق: نسخ الأضافي بتدخل بالتشكيلة، واللي خرج من التشكيلة بيرجع للأضافي،
       وجدول الأسعار بيتظبط عشان اللعبة مايعتبرش التشكيلة غلط. */
    function applyBestXIPreview() {
      const preview = bestXIPreview;
      const club = guestProgress.club;
      if (!preview || !club) return;
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      const before = [...club.starters, ...club.bench].filter(Boolean);
      const seated = new Set([...preview.starters, ...preview.bench].filter(Boolean));
      const displaced = before.filter(name => !seated.has(name));
      let nextStore = previousStore.slice();
      preview.fromStore.forEach(name => { nextStore = removeOneClubStoreCopy(nextStore, name); });
      nextStore = nextStore.concat(displaced);
      Object.keys(club.assetCosts.players).forEach(name => {
        if (!seated.has(name)) delete club.assetCosts.players[name];
      });
      preview.fromStore.forEach(name => { club.assetCosts.players[name] = 0; });
      club.starters = preview.starters.slice();
      club.bench = preview.bench.slice();
      bestXIPreview = null;
      if (!saveClubStore(nextStore)) { restoreClubProgress(previous); return screenMyTeam(); }
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return screenMyTeam(); }
      toast(preview.fromStore.length
        ? `تم ترتيب أفضل تشكيلة · دخل ${preview.fromStore.length} من الأضافي`
        : "تم ترتيب أفضل تشكيلة");
      screenMyTeam();
    }

    /* فريقي من غير هوية: شاشة تشكيلة فاضية واضحة بدل ما الشاشة تنطّر على هوية فريقك */
    function ensureEmptySquadStyle() {
      if (document.getElementById("gg-squad-empty-style")) return;
      const style = document.createElement("style");
      style.id = "gg-squad-empty-style";
      style.textContent = `
.sq-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;min-height:calc(100vh - 200px);padding:6px 4px 18px}
.sq-empty-pitch{position:relative;width:100%;max-width:290px;aspect-ratio:3/4;border-radius:18px;border:1px solid rgba(46,224,138,.22);background:radial-gradient(ellipse 80% 60% at 50% 0%,rgba(46,224,138,.10),transparent 70%),rgba(6,18,12,.55);overflow:hidden}
.sq-empty-pitch::before{content:"";position:absolute;left:50%;top:0;bottom:0;width:1px;background:rgba(126,240,184,.16)}
.sq-empty-pitch::after{content:"";position:absolute;left:50%;top:50%;width:74px;height:74px;transform:translate(-50%,-50%);border:1px solid rgba(126,240,184,.16);border-radius:50%}
.sq-empty-row{position:absolute;left:0;right:0;display:flex;justify-content:center;gap:8px}
.sq-empty-slot{width:30px;height:30px;border-radius:50%;border:1px dashed rgba(126,240,184,.35);background:rgba(255,255,255,.03)}
.sq-empty-b{font-size:17px;font-weight:900;color:var(--tx)}
.sq-empty-p{margin:0;font-size:12.5px;line-height:1.85;color:var(--mu);max-width:272px}
.sq-empty .btn{width:100%;max-width:290px}
`;
      document.head.appendChild(style);
    }

    function screenMyTeamEmpty() {
      ensureEmptySquadStyle();
      _origPush(screenMyTeamEmpty);
      const row = (top, n) => `<div class="sq-empty-row" style="top:${top}%">${Array.from({ length: n }, () => '<span class="sq-empty-slot"></span>').join("")}</div>`;
      app.innerHTML = `<div class="squad-screen">
  <div class="squad-topline">
    <button class="squad-back" id="bk" type="button" aria-label="رجوع" title="رجوع">‹</button>
    <div class="squad-overall" aria-label="التقييم الكلي OVR"><b>—</b><span>OVR</span></div>
    <span aria-hidden="true"></span>
  </div>
  <div class="sq-empty">
    <div class="sq-empty-pitch" aria-hidden="true">${row(76, 1)}${row(56, 4)}${row(36, 3)}${row(16, 3)}</div>
    <b class="sq-empty-b">لسه مفيش فريق</b>
    <p class="sq-empty-p">سمّي فريقك واختار الخطة، وبعدها اختار 11 لاعب أساسي و4 بدلاء ومدرب.</p>
    <button class="btn w" id="squad-create" type="button">سمّي فريقك وابدأ</button>
  </div>
  </div>`;
      $("bk").onclick = () => navBack(screenHome);
      $("squad-create").onclick = () => screenClubFormations();
    }

    /* خانة البديل المرن الفاضية: ملهاش مركز، فمينفعش تلبس كارت «MF / لاعب وسط»
       زي خانات البدلاء الأساسيين — دي مجرد خانة زيادة فاضية، بتتعرض خانة فاضية هادية. */
    function flexibleBenchSlotHTML() {
      return `<div class="empty-slot-card is-flex" aria-hidden="true"><span class="empty-slot-plus">＋</span></div>`;
    }

    function screenMyTeam() {
      if (!guestProgress.club) return screenMyTeamEmpty();
      processPendingStarKeeperPlayers();
      processPendingPackPlayers();
      arrangeClubBenchIfNeeded();
      if (selectedSquadSlot && selectedSquadSlot.area === "bench") showBench = true;
      _origPush(screenMyTeam);
      const club = guestProgress.club;
      if (bestXIPreview && bestXIPreview.formation !== club.formation) bestXIPreview = null;
      const preview = bestXIPreview;
      const viewClub = preview
        ? Object.assign({}, club, { starters: preview.starters, bench: preview.bench })
        : club;
      const setupCost = club.confirmed ? null : clubSetupCostBreakdown(club);
      const ovrInfo = squadOverallInfo(club);
      const { overall, details: ratingDetails } = ovrInfo;
      if (preview) ensureBestXIStyle();
      const selectionHTML = preview ? "" : squadSelectionHTML();
      const benchHTML = showBench ? `<div class="bench-grid">
    ${BENCH_SLOT_POSITIONS.map((position, index) => {
        const name = viewClub.bench[index];
        const player = name && findPlayer(name);
        const label = position ? `بديل ${POS_NAME[position]}` : "احتياطي مرن";
        const selected = selectedSquadSlot && selectedSquadSlot.area === "bench" && selectedSquadSlot.index === index;
        return `<button class="bench-slot ${player ? "owned-slot" : ""} ${selected ? "selected" : ""}"
          data-squad-slot="bench" data-index="${index}" data-position="${position || "ANY"}" aria-pressed="${!!selected}">
        ${player ? `<small>${label}</small>${cardHTML(player, "bench-player-card")}` : (position ? emptySlotCardHTML(position) : flexibleBenchSlotHTML())}
        </button>`;
      }).join("")}
  </div>` : "";
      const pitchOverlay = `<div class="squad-topline">
      <button class="squad-back" id="bk" type="button" aria-label="رجوع" title="رجوع">‹</button>
      <div class="squad-overall" title="${esc(ratingDetails)}" aria-label="التقييم الكلي OVR: ${overall === null ? "غير متاح" : overall}">
        <b>${overall === null ? "—" : (ovrInfo.raw === null ? overall : ovrInfo.raw.toFixed(1))}</b><span>OVR</span>
      </div>
      ${ovrInfo.cost >= 0.05 ? `<small class="ggm-oop" dir="rtl">خارج المركز<br><span dir="ltr">-${ovrInfo.cost.toFixed(1)}</span></small>` : `<span aria-hidden="true"></span>`}
    </div>
    <div class="squad-substrip">
      
<button class="btn g sm" id="best-xi" type="button">أفضل تشكيلة</button>
      <button class="btn g sm" id="change-club-formation">الخطة · <span dir="ltr">${formationById(club.formation).id}</span></button>
      <button class="btn g sm" id="squad-store" type="button" aria-label="أضافي اللاعبين">أضافي · <span dir="ltr">${loadClubStore().length}</span></button>
    </div>
    <div class="squad-pitch-actions">
      <button class="btn g sm" id="bench-toggle" aria-expanded="${showBench}"><svg class="sq-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M8.5 4L3 7l2 4.5 2.5-1V20h9V10.5l2.5 1L21 7l-5.5-3c-.6 1.3-1.8 2-3.5 2s-2.9-.7-3.5-2z"/></svg><span>${showBench ? "إخفاء الاحتياطي" : "الاحتياطي · 12"}</span></button>
      <button class="btn g sm" id="club-coach" type="button">${club.coach ? esc(club.coach) : "＋ إضافة مدرب"}</button>
    </div>
    ${selectionHTML || benchHTML ? `<div class="squad-sheet">${selectionHTML}${benchHTML}</div>` : ""}`;
      app.innerHTML = `<div class="squad-screen${selectionHTML || benchHTML ? " has-squad-sheet" : ""}">
  ${rematchContext ? `<button class="btn w" id="start-rematch-edit">${rematchContext.online ? "جاهز بعد التعديل · ابدأ مع صاحبك" : "ابدأ المباراة بالتشكيلة دي"}</button>` : ""}
  ${squadPitchHTML(viewClub, pitchOverlay)}
  ${preview ? bestXIBarHTML(preview, ovrInfo.raw === null ? overall : ovrInfo.raw.toFixed(1)) : ""}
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
      $("bk").onclick = () => navBack(screenHome);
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
      /* أضافي بقى ليه زرار ثابت فوق، مش مستني حد يسحب شريط الاحتياطي لآخره. */
      if ($("squad-store")) $("squad-store").onclick = () => screenClubStore();
      if ($("best-xi")) $("best-xi").onclick = openBestXIPreview;
      if ($("best-xi-apply")) $("best-xi-apply").onclick = function () {
        const preview = bestXIPreview;
        const emptySlots = preview && Array.isArray(preview.starters) ? preview.starters.filter(ref => !ref).length : 0;
        if (emptySlots) { toast("التشكيلة ناقصة " + emptySlots + " خانة — كمّل الـ11 الأول"); return; }
        applyBestXIPreview();
      };
      if ($("best-xi-cancel")) $("best-xi-cancel").onclick = closeBestXIPreview;
      if ($("best-xi-modal")) $("best-xi-modal").onclick = e => { if (e.target.id === "best-xi-modal") closeBestXIPreview(); };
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
      app.querySelectorAll("[data-squad-slot]").forEach(button => {
        button.onclick = () => {
        if (bestXIPreview) return;
        return handleSquadSlotTap(
          button.dataset.squadSlot,
          Number(button.dataset.index),
          button.dataset.position === "ANY" ? null : button.dataset.position
        );
        };
      });
      /* تاب على لاعب موجود بيفتح الاحتياطي، وميخلّيش المستمع العام يقفله في نفس التاب */
      const squadPitchEl = app.querySelector(".squad-pitch");
      if (squadPitchEl) squadPitchEl.addEventListener("click", event => {
        if (event.target instanceof Element && event.target.closest(".pitch-player.has-player-card")) event.stopPropagation();
      });
      attachSquadDrag();
      try { fitCoordCards(app); } catch (error) { console.error("GG fit coord cards:", error); }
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
        ggCoinTag("spend", "club_confirm");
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
      if (index === -1) index = positions.findIndex((position, i) => occupied[i] === null);
      return index;
    }

    /* أحسن خانة أساسية: المركز الأساسي ← مركز إضافي ← نفس المجموعة */
    function bestStarterIndex(player, formationId, occupied) {
      const roles = formationRoleSlots(formationId);
      let index = roles.findIndex((role, i) => role === player.role && occupied[i] === null);
      if (index === -1) index = roles.findIndex((role, i) => playsRole(player, role) && occupied[i] === null);
      if (index === -1) index = occupied.findIndex(name => name === null);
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
        toast("سعر التخلي غير متاح");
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
          <div class="pick-dialog-title" id="sale-dialog-title">تأكيد التخلي عن الكارت</div>
          <h3>${esc(card.n)}</h3>
          <div class="sale-breakdown">
            <span>السعر الحالي: <b>${formatCoins(card.price)} 🪙</b></span>
            <span class="loss">الخسارة: <b>${formatCoins(loss)} 🪙</b></span>
            <span>هتستلم: <b>${formatCoins(salePrice)} 🪙</b></span>
          </div>
          <div class="pick-actions">
            <button class="btn" type="button" data-confirm-sale>تأكيد التخلي</button>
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
      if (!club || !club.confirmed || !player) return toast("لا يمكن التخلي قبل تأكيد التشكيلة");
      const ref = cardRef(player);
      const starterIndex = club.starters.indexOf(ref);
      const benchIndex = club.bench.indexOf(ref);
      const slot = starterIndex >= 0
        ? { area: "starter", index: starterIndex }
        : benchIndex >= 0 ? { area: "bench", index: benchIndex } : null;
      if (!slot) return toast("اللاعب غير موجود في تشكيلتك");
      /* السيرفر الأول: لو رفض إضافة الكوينز، مفيش أي تغيير محلي والكارت بيفضل مكانه. */
      openCardSaleDialog(player, salePrice => ggReleaseThen(ref, "club_player", salePrice, (price, local) => {
        const currentClub = guestProgress.club;
        const key = slot.area === "starter" ? "starters" : "bench";
        if (!currentClub || !currentClub.confirmed || currentClub[key][slot.index] !== ref) {
          if (typeof tradeInvSync === "function") { try { tradeInvSync(true); } catch (_) { } }
          return toast("تم التخلي عن الكارت · اتحدّثت التشكيلة");
        }
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - price) {
          return toast("رصيدك وصل للحد الأقصى للكوينز");
        }
        const previous = snapshotClubProgress();
        currentClub[key][slot.index] = null;
        delete currentClub.assetCosts.players[ref];
        if (local) { ggCoinTag("release", "club_player"); guestProgress.coins += price; }
        selectedSquadSlot = null;
        showBench = slot.area === "bench";
        if (!commitClubProgress(previous)) return screenMyTeam();
        /* البيع لازم يثبت على السيرفر فورًا: الصورة العادية متجدولة/متلغية بالthrottle،
           ولو الرفع اتأخر واللاعب عمل reload السيرفر يرجّع الكارت في tradeInvMerge. */
        if (typeof tradeSoldMark === "function") { try { tradeSoldMark(ref); } catch (_) { } }
        if (typeof tradeInvSync === "function") { try { tradeInvSync(true); } catch (_) { } }
        toast(`تم التخلي عن ${player.n} · +${formatCoins(price)} 🪙`);
        screenMyTeam();
      }));
    }

    function sellClubCoach(coachIndex) {
      const club = guestProgress.club;
      const coach = COACHES[coachIndex];
      if (!club || !coach || !club.coaches.includes(coach.n)) {
        return toast("المدرب غير موجود في مجموعتك");
      }
      /* نفس معالجة اللاعب: السيرفر الأول، ولو رفض المدرب بيفضل في مجموعتك. */
      /* gg_coach_sell بيستقبل اسم المدرب نفسه (مش الـref) */
      openCardSaleDialog(coach, salePrice => ggReleaseThen(coach.n, "club_coach", salePrice, (price, local) => {
        const currentClub = guestProgress.club;
        if (!currentClub || !currentClub.coaches.includes(coach.n)) {
          return toast("المدرب لم يعد في مجموعتك");
        }
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - price) {
          return toast("رصيدك وصل للحد الأقصى للكوينز");
        }
        const previous = snapshotClubProgress();
        currentClub.coaches = currentClub.coaches.filter(name => name !== coach.n);
        delete currentClub.assetCosts.coaches[coach.n];
        if (currentClub.coach === coach.n) currentClub.coach = currentClub.coaches[0] || null;
        if (local) { ggCoinTag("release", "club_coach"); guestProgress.coins += price; }
        if (!commitClubProgress(previous)) return screenClubCoaches();
        if (typeof tradeSoldMark === "function") { try { tradeSoldMark(cardRef(coach)); } catch (_) { } }
        if (typeof tradeInvSync === "function") { try { tradeInvSync(true); } catch (_) { } }
        toast(`تم التخلي عن ${coach.n} · +${formatCoins(price)} 🪙`);
        screenClubCoaches();
      }));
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
      if (!club) return navRedirect(screenMyTeam);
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
            : `<button class="btn g sm sell" data-sell-coach="${COACHES.indexOf(coach)}" ${canSell ? "" : "disabled"}>تخلي</button>`;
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
      $("bk").onclick = () => navBack(screenMyTeam);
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

    /* ================= شاشة الأندية · js/05b-club.js ================= */
    /* زر «الأندية» في الرئيسية كان بيفتح شاشة «فريقي» (نفس الشاشة)، ومكانش في اللعبة
       شاشة أندية خالص. الشاشة دي كتالوج أندية اللعبة الحقيقية: شعار النادي وعدد كروته
       ومتوسط تقييمه، ومن هنا تدوس على أي نادي تشوف كروته. */
    function ggClubsSlug(name) {
      return String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    }
    function ggClubsCrest(name, px) {
      const size = px || 34;
      const initials = String(name || "").split(/\s+/).filter(Boolean).slice(0, 2)
        .map(w => (w[0] || "")).join("");
      return '<span class="ggc-club-crest" style="width:' + size + 'px;height:' + size + 'px">' +
        '<b>' + esc(initials) + '</b>' +
        '<img src="./assets/clubs/' + ggClubsSlug(name) + '.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()"></span>';
    }
    /* الكتالوج من دوريات الموسم (نفس أندية اللعبة)، ولو مش متاح بنجمّع الأندية من كروت
       اللاعبين نفسها عشان الشاشة تشتغل في أي حالة. */
    function ggClubsCatalog() {
      const out = [];
      const seen = new Set();
      try {
        const leagues = window.GGSeasonEngine && typeof window.GGSeasonEngine.leagues === "function"
          ? window.GGSeasonEngine.leagues() : [];
        leagues.forEach(l => {
          const clubs = (l.clubs || []).map(c => ({
            club: c.club, rating: Number(c.rating) || 0, depth: Number(c.depth) || 0
          })).filter(c => c.club && !seen.has(c.club.toLowerCase()));
          clubs.forEach(c => seen.add(c.club.toLowerCase()));
          if (clubs.length) out.push({ id: l.id, name: l.ar || l.name || l.id, clubs: clubs });
        });
      } catch (e) { }
      if (out.length) return out;
      const byClub = new Map();
      (window.GG_CUSTOM_PLAYERS || []).forEach(p => {
        const club = String(p && p.club || "").trim();
        if (!club) return;
        const key = club.toLowerCase();
        const row = byClub.get(key) || { club: club, sum: 0, n: 0 };
        row.sum += Number(p.r) || 0; row.n += 1;
        byClub.set(key, row);
      });
      const clubs = [...byClub.values()]
        .map(r => ({ club: r.club, rating: Math.round(r.sum / Math.max(1, r.n)), depth: r.n }))
        .sort((a, b) => b.rating - a.rating || String(a.club).localeCompare(String(b.club)));
      return clubs.length ? [{ id: "all", name: "كل الأندية", clubs: clubs }] : [];
    }
    function ggClubsPlayers(clubName) {
      const want = String(clubName || "").toLowerCase();
      const names = (window.GG_CUSTOM_PLAYERS || [])
        .filter(p => String(p && p.club || "").toLowerCase() === want)
        .map(p => p.n);
      const cards = names.map(n => (typeof findPlayer === "function" ? findPlayer(n) : null)).filter(Boolean);
      return cards.sort((a, b) => (Number(b.r) || 0) - (Number(a.r) || 0));
    }
    let ggClubsLeagueId = "all";
    function ggClubsStyle() {
      if (document.getElementById("gg-clubs-style")) return;
      const s = document.createElement("style");
      s.id = "gg-clubs-style";
      s.textContent = [
        '#app .ggc-clubs-search{width:100%;padding:12px 14px;border-radius:13px;border:1.5px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#eafff6;font:800 13.5px Cairo,sans-serif;margin-bottom:10px}',
        '#app .ggc-clubs-search:focus{outline:none;border-color:rgba(46,224,138,.55)}',
        '#app .ggc-clubs-tabs{display:flex;gap:8px;overflow-x:auto;padding:2px 0 10px;margin-bottom:2px;scrollbar-width:none}',
        '#app .ggc-clubs-tabs::-webkit-scrollbar{display:none}',
        '#app .ggc-clubs-tab{flex:0 0 auto;padding:8px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#bfe8d2;font:800 12px Cairo,sans-serif;cursor:pointer;white-space:nowrap}',
        '#app .ggc-clubs-tab.on{background:rgba(46,224,138,.16);border-color:rgba(46,224,138,.5);color:#fff}',
        '#app .ggc-clubs-list{display:flex;flex-direction:column;gap:8px;padding-bottom:14px}',
        '#app .ggc-club{display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);color:#eafff6;font:inherit;text-align:right;cursor:pointer}',
        '#app .ggc-club:active{background:rgba(255,255,255,.09)}',
        '#app .ggc-club[hidden]{display:none}',
        '#app .ggc-club-crest{position:relative;flex:none;display:grid;place-items:center;border-radius:50%;background:rgba(255,255,255,.08);overflow:hidden}',
        '#app .ggc-club-crest b{font:900 11px Cairo,sans-serif;color:#bfe8d2}',
        '#app .ggc-club-crest img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}',
        '#app .ggc-club-tx{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
        '#app .ggc-club-tx b{font:900 13.5px Cairo,sans-serif;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '#app .ggc-club-tx small{font:700 11px Cairo,sans-serif;color:#9fb8ab}',
        '#app .ggc-club-ovr{flex:none;min-width:34px;text-align:center;padding:5px 8px;border-radius:10px;background:rgba(245,196,81,.14);border:1px solid rgba(245,196,81,.35);color:#ffe9a8;font:900 13px Cairo,sans-serif}',
        '#app .ggc-clubs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;padding-bottom:18px}',
        '#app .ggc-clubs-grid .fc{width:100%;margin:0}',
        '#app .ggc-clubs-empty{padding:18px 6px;text-align:center;color:#9fb8ab;font:800 13px Cairo,sans-serif}'
      ].join("\n");
      document.head.appendChild(s);
    }
    function screenClubs() {
      ggClubsStyle();
      _origPush(screenClubs);
      const catalog = ggClubsCatalog();
      if (!catalog.length) {
        app.innerHTML = '<div class="hdr"><div class="l"><span class="pos">الأندية</span></div>' +
          '<button class="btn g sm" id="bk" type="button">رجوع</button></div>' +
          '<p class="note">كتالوج الأندية مش متحمّل — جرّب تحديث الصفحة.</p>';
        $("bk").onclick = () => navBack(screenHome);
        return;
      }
      if (!catalog.some(l => l.id === ggClubsLeagueId)) ggClubsLeagueId = catalog[0].id;
      const league = catalog.find(l => l.id === ggClubsLeagueId) || catalog[0];
      const tabs = catalog.length > 1
        ? '<div class="ggc-clubs-tabs" id="ggc-clubs-tabs">' + catalog.map(l =>
          '<button type="button" class="ggc-clubs-tab' + (l.id === league.id ? " on" : "") +
          '" data-clubs-league="' + esc(l.id) + '">' + esc(l.name) + '</button>').join("") + '</div>'
        : "";
      const rows = league.clubs.slice().sort((a, b) => b.rating - a.rating)
        .map(c => '<button type="button" class="ggc-club" data-club="' + esc(c.club) + '" data-q="' +
          esc(String(c.club).toLowerCase()) + '">' + ggClubsCrest(c.club, 34) +
          '<span class="ggc-club-tx"><b>' + esc(c.club) + '</b><small>' + c.depth + ' كارت</small></span>' +
          '<span class="ggc-club-ovr">' + (c.rating || "—") + '</span></button>').join("");
      app.innerHTML = '<div class="hdr"><div class="l"><span class="pos">الأندية</span></div>' +
        '<button class="btn g sm" id="bk" type="button">رجوع</button></div>' +
        '<input class="ggc-clubs-search" id="ggc-clubs-q" type="search" dir="auto" autocomplete="off" placeholder="ابحث باسم النادي">' +
        tabs +
        '<div class="ggc-clubs-list" id="ggc-clubs-list">' + (rows || '<p class="ggc-clubs-empty">مفيش أندية في الدوري ده</p>') + '</div>';
      $("bk").onclick = () => navBack(screenHome);
      const list = $("ggc-clubs-list");
      if (list) list.querySelectorAll("[data-club]").forEach(b => {
        b.onclick = () => screenClubCards(b.getAttribute("data-club"));
      });
      const tabsBox = $("ggc-clubs-tabs");
      if (tabsBox) tabsBox.querySelectorAll("[data-clubs-league]").forEach(b => {
        b.onclick = () => { ggClubsLeagueId = b.getAttribute("data-clubs-league"); screenClubs(); };
      });
      const search = $("ggc-clubs-q");
      if (search && list) {
        /* الفلترة على الصفوف نفسها من غير إعادة رسم، عشان الكتابة ماتفقدش الفوكس */
        search.addEventListener("input", () => {
          const q = String(search.value || "").trim().toLowerCase();
          list.querySelectorAll("[data-club]").forEach(b => {
            b.hidden = !!q && String(b.getAttribute("data-q") || "").indexOf(q) === -1;
          });
        });
      }
    }
    function screenClubCards(clubName) {
      ggClubsStyle();
      _origPush(() => screenClubCards(clubName));
      const cards = ggClubsPlayers(clubName);
      const avg = cards.length ? Math.round(cards.reduce((sum, p) => sum + (Number(p.r) || 0), 0) / cards.length) : 0;
      const grid = cards.map(p => cardHTML(p, "pick")).join("");
      app.innerHTML = '<div class="hdr"><div class="l"><span class="pos">' + esc(clubName) + '</span></div>' +
        '<button class="btn g sm" id="bk" type="button">رجوع</button></div>' +
        '<p class="note">' + cards.length + ' كارت · متوسط التقييم ' + (avg || "—") + '</p>' +
        (cards.length ? '<div class="ggc-clubs-grid">' + grid + '</div>'
          : '<p class="ggc-clubs-empty">مفيش كروت للنادي ده في الكتالوج</p>');
      $("bk").onclick = () => navBack(screenClubs);
    }
    window.screenClubs = screenClubs;
