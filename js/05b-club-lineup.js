/* ================= CLUB LINEUP | js/05b-club-lineup.js ================= */
/* ================= حركة حرة بين الأساسي والاحتياطي وأضافي (من غير بيع) ================= */
    let pauseClubBenchAutoArrange = false;

    function planClubBenchArrangement(club, storeNames, excludedStoreNames) {
      if (!club || !Array.isArray(club.starters) || !Array.isArray(club.bench) ||
        club.bench.length !== BENCH_SLOT_POSITIONS.length ||
        !club.assetCosts || !club.assetCosts.players || !Array.isArray(storeNames)) return null;

      const excludedCounts = new Map();
      (excludedStoreNames || []).forEach(name => excludedCounts.set(name, (excludedCounts.get(name) || 0) + 1));
      const fixedCount = BENCH_SLOT_POSITIONS.filter(Boolean).length;
      const emptySlots = [];
      for (let index = 0; index < fixedCount; index++) {
        if (club.bench[index] === null) emptySlots.push(index);
      }

      const rosterNames = [...club.starters, ...club.bench].filter(Boolean);
      const occupiedNames = [...club.starters, ...club.bench.slice(0, fixedCount)].filter(Boolean);
      const occupiedPids = new Set(occupiedNames.map(pidOfName));
      const flexibleCandidates = new Map();
      const storedCandidates = new Map();
      const hasDuplicateName = name => rosterNames.filter(existing => existing === name).length > 1;

      for (const name of club.bench.slice(fixedCount)) {
        const player = findPlayer(name);
        const pid = player && pidOfName(name);
        if (!player || hasDuplicateName(name) || occupiedPids.has(pid) ||
          clubHasOtherVersion(club, player, name)) continue;
        const current = flexibleCandidates.get(pid);
        if (!current || player.r > current.player.r ||
          (player.r === current.player.r && name.localeCompare(current.name) < 0)) {
          flexibleCandidates.set(pid, { name, player, source: "bench" });
        }
      }

      for (const name of storeNames) {
        const excludedCount = excludedCounts.get(name) || 0;
        if (excludedCount) {
          excludedCounts.set(name, excludedCount - 1);
          continue;
        }
        const player = findPlayer(name);
        const pid = player && pidOfName(name);
        if (!player || rosterNames.includes(name) || occupiedPids.has(pid) ||
          flexibleCandidates.has(pid) || clubHasOtherVersion(club, player, null)) continue;
        const current = storedCandidates.get(pid);
        if (!current || player.r > current.player.r ||
          (player.r === current.player.r && name.localeCompare(current.name) < 0)) {
          storedCandidates.set(pid, { name, player, source: "store" });
        }
      }

      const candidates = [
        ...flexibleCandidates.values(),
        ...storedCandidates.values()
      ].sort((a, b) =>
        (a.source === b.source ? 0 : a.source === "bench" ? -1 : 1) ||
        b.player.r - a.player.r ||
        a.name.localeCompare(b.name));

      let states = new Array(1 << emptySlots.length);
      states[0] = { flexibleCount: 0, rating: 0, assignment: Array(emptySlots.length).fill(null) };
      for (const candidate of candidates) {
        const nextStates = states.slice();
        states.forEach((state, mask) => {
          if (!state) return;
          emptySlots.forEach((slot, position) => {
            const bit = 1 << position;
            if ((mask & bit) || !playsGroup(candidate.player, BENCH_SLOT_POSITIONS[slot])) return;
            const nextMask = mask | bit;
            const assignment = state.assignment.slice();
            assignment[position] = candidate;
            const nextState = {
              flexibleCount: state.flexibleCount + (candidate.source === "bench" ? 1 : 0),
              rating: state.rating + candidate.player.r,
              assignment
            };
            const current = nextStates[nextMask];
            if (!current || nextState.flexibleCount > current.flexibleCount ||
              (nextState.flexibleCount === current.flexibleCount && nextState.rating > current.rating)) {
              nextStates[nextMask] = nextState;
            }
          });
        });
        states = nextStates;
      }

      let bestState = states[0];
      let bestCount = 0;
      states.forEach((state, mask) => {
        if (!state) return;
        let count = 0;
        for (let bits = mask; bits; bits &= bits - 1) count++;
        if (count > bestCount ||
          (count === bestCount && state.flexibleCount > bestState.flexibleCount) ||
          (count === bestCount && state.flexibleCount === bestState.flexibleCount && state.rating > bestState.rating)) {
          bestState = state;
          bestCount = count;
        }
      });

      const nextBench = club.bench.slice();
      const selectedFlexible = new Set();
      const selectedFromStore = [];
      emptySlots.forEach((slot, position) => {
        const candidate = bestState.assignment[position];
        if (!candidate) return;
        nextBench[slot] = candidate.name;
        if (candidate.source === "bench") selectedFlexible.add(candidate.name);
        else selectedFromStore.push(candidate.name);
      });

      const flexibleNames = club.bench.slice(fixedCount)
        .filter(name => name && !selectedFlexible.has(name))
        .sort((a, b) => {
          const playerA = findPlayer(a), playerB = findPlayer(b);
          return (playerB ? playerB.r : -1) - (playerA ? playerA.r : -1) ||
            a.localeCompare(b);
        });
      nextBench.splice(fixedCount, nextBench.length - fixedCount, ...flexibleNames,
        ...Array(Math.max(0, BENCH_SLOT_POSITIONS.length - fixedCount - flexibleNames.length)).fill(null));

      const selectedStoreCounts = new Map();
      selectedFromStore.forEach(name => selectedStoreCounts.set(name, (selectedStoreCounts.get(name) || 0) + 1));
      const nextStore = storeNames.filter(name => {
        const selectedCount = selectedStoreCounts.get(name) || 0;
        if (!selectedCount) return true;
        selectedStoreCounts.set(name, selectedCount - 1);
        return false;
      });
      const changed = nextBench.some((name, index) => name !== club.bench[index]) ||
        nextStore.length !== storeNames.length ||
        nextStore.some((name, index) => name !== storeNames[index]);
      return { bench: nextBench, storeNames: nextStore, storePlayers: selectedFromStore, changed };
    }

    function prepareAutomaticClubBenchArrangement(snapshot, options) {
      if (pauseClubBenchAutoArrange || !guestProgress.club) return null;
      const previousStore = loadClubStore();
      const plan = planClubBenchArrangement(
        guestProgress.club,
        previousStore,
        options && options.excludeAutoFillStoreNames
      );
      if (!plan || !plan.changed) return null;

      const storeChanged = plan.storeNames.length !== previousStore.length ||
        plan.storeNames.some((name, index) => name !== previousStore[index]);
      if (storeChanged && !saveClubStore(plan.storeNames)) return false;

      guestProgress.club.bench = plan.bench;
      plan.storePlayers.forEach(name => { guestProgress.club.assetCosts.players[name] = 0; });
      return storeChanged ? () => { saveClubStore(previousStore); } : null;
    }

    clubProgressCommitHook = prepareAutomaticClubBenchArrangement;

    function arrangeClubBenchIfNeeded() {
      if (pauseClubBenchAutoArrange || !guestProgress.club) return true;
      const plan = planClubBenchArrangement(guestProgress.club, loadClubStore());
      if (!plan || !plan.changed) return true;
      return commitClubProgress(snapshotClubProgress());
    }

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
      if (!saveClubStore([...previousStore, name])) { restoreClubProgress(previous); return; }
      selectedSquadSlot = null;
      showBench = slot.area === "bench";
      if (!commitClubProgress(previous, { excludeAutoFillStoreNames: [name] })) {
        saveClubStore(previousStore);
        return;
      }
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
      if (!previousStore.includes(storeName)) return toast("النسخة لم تعد موجودة في أضافي اللاعبين");
      const previous = snapshotClubProgress();
      delete club.assetCosts.players[outName];
      club.assetCosts.players[storeName] = 0;
      club[key][slot.index] = storeName;
      const nextStore = [...removeOneClubStoreCopy(previousStore, storeName), outName];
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
.gg-store-swap-preview{display:grid;grid-template-columns:minmax(0,1fr) 42px minmax(0,1fr);align-items:center;gap:4px;margin:12px 0;padding:10px 6px;border:1px solid rgba(255,255,255,.1);border-radius:14px;background:rgba(255,255,255,.035)}
.gg-store-swap-side{display:flex;min-width:0;flex-direction:column;align-items:center;gap:5px;text-align:center}
.gg-store-swap-side .swap-thumb{width:76px;flex-basis:76px}
.gg-store-swap-side strong{max-width:100%;overflow:hidden;color:var(--tx);font-size:11px;text-overflow:ellipsis;white-space:nowrap}
.gg-store-swap-source{min-height:26px;color:var(--mu);font-size:9px;font-weight:800;line-height:1.35}
.gg-store-swap-arrows{display:flex;flex-direction:column;align-items:center;gap:4px}
.gg-store-swap-arrow{font-size:24px;font-weight:1000;line-height:1}
.gg-store-swap-arrow.green{color:#35dc87}
.gg-store-swap-arrow.red{color:#ff647c}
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
        openMarket(slotGroup, { kind: "player", area: slot.area, index: slot.index, position: squadSlotRole(slot) || slotGroup, replaceName: cardRef(player) }, "team");
      };
      overlay.querySelectorAll("[data-swap-opt]").forEach(button => button.onclick = () => {
        const o = options[Number(button.dataset.swapOpt)];
        overlay.remove();
        if (!o) return;
        if (o.from === "store") return swapSlotWithStorePlayer(slot, cardRef(o.p));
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
        if (name && !(Number(club.assetCosts.players[name]) > 0)) nextStore.push(name);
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
      pauseClubBenchAutoArrange = true;
      try {
        if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
        toast("التشكيلة رجعت لحالة البداية · الإجمالي 0 🪙");
        screenMyTeam();
      } finally {
        pauseClubBenchAutoArrange = false;
      }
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

    /* اللاعبون المناسبون لمكان: الأساسي والاحتياطي وأضافي، الأقوى في المكان ده الأول.
       "مناسب" = نفس المركز أو مركز بديل أو نفس الخط (نفس قاعدة اللون الأخضر على الملعب). */
    function suitablePlayersForSlot(target) {
      const club = guestProgress.club;
      if (!club || !target) return [];
      const position = squadSlotPosition(target);
      const role = squadSlotRole(target);
      const key = target.area === "starter" ? "starters" : "bench";
      const here = club[key][target.index] || null;
      const rows = [];
      const seen = new Set();
      const add = (name, place, index) => {
        if (!name || name === here || seen.has(name)) return;
        const player = findPlayer(name);
        if (!player || !slotSuitsPlayer(name, target)) return;
        seen.add(name);
        const eff = role ? slotEffectiveRating(player, role, position) : player.r;
        rows.push({ player, place, index, eff });
      };
      club.starters.forEach((name, index) => add(name, "starter", index));
      club.bench.forEach((name, index) => add(name, "bench", index));
      const inClub = new Set([...club.starters, ...club.bench].filter(Boolean));
      loadClubStore().forEach(name => { if (!inClub.has(name)) add(name, "store", -1); });
      return rows.sort((a, b) => b.eff - a.eff || b.player.r - a.player.r || String(a.player.n).localeCompare(String(b.player.n)));
    }

    function ensureSuitableStyle() {
      if (document.getElementById("gg-suit-style")) return;
      const style = document.createElement("style");
      style.id = "gg-suit-style";
      style.textContent = `
.sp-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0 0}
.sp-list .sp-card{content-visibility:auto;contain-intrinsic-size:360px;display:flex;flex-direction:column;align-items:stretch;gap:6px;padding:0;border:0;background:transparent}
.sp-list .sp-card .fc{width:100%}
.sp-list .sp-card .market-item-price{padding:2px 0;color:var(--gold);font-size:9.5px;font-weight:800;text-align:center;line-height:1.3}
.sp-list .sp-card .market-price{flex:0 0 auto;width:100%;max-width:none;height:auto;min-height:34px;padding:4px 6px;margin-top:auto}
.gg-dialog-suit{margin-top:12px;text-align:right}
.gg-dialog-suit .sp-list{max-height:38vh;overflow-y:auto;overscroll-behavior:contain;padding-inline-end:2px;grid-template-columns:repeat(2,minmax(0,1fr))}
.gg-dialog-suit-title{font-size:11.5px;font-weight:900;color:var(--mu);margin:0 2px 6px}
/* جوه النافذة اللي بتناسب الفون: القايمة هي الوحيدة اللي بتسكرول، والكروت بحجم السوق */
.gg-card-box.fit .gg-dialog-suit{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:6px}
.gg-card-box.fit .gg-dialog-suit-title{font-size:11px;margin:0 2px 4px}
.gg-card-box.fit .gg-dialog-suit .sp-list{flex:1 1 auto;min-height:0;max-height:none;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:2px;padding-bottom:6px}
.gg-card-box.fit .gg-dialog-suit .sp-card .market-price{min-height:28px;padding:3px 4px;font-size:11px;border-radius:9px}
.gg-card-box.fit .gg-dialog-suit .sp-card .market-item-price{font-size:9px;padding:1px 0}
`;
      document.head.appendChild(style);
    }

    /* كارت كامل زي السوق + سطر المصدر + زرار الإضافة/التبديل */
    function suitableCardHTML(item, index, mode) {
      const dropped = item.eff !== item.player.r;
      const placeLabel = item.place === "starter" ? "أساسي" : item.place === "bench" ? "احتياطي" : "أضافي";
      return `<div class="market-item player-market-card sp-card">
        ${cardHTML(item.player, "market-player-card")}
        <small class="market-item-price">#${index + 1} · ${placeLabel}${dropped ? ` · ${item.eff} هنا` : ""}</small>
        <button class="btn g sm market-price" type="button" data-suit-pick="${index}">${mode === "replace" ? "بدّل" : "إضافة"}</button>
      </div>`;
    }

    /* ضغطة على لاعب من القايمة: فاضي → يدخل، مليان → يبدّل (الخارج لأضافي لو الداخل من أضافي) */
    function applySuitablePick(target, item) {
      const club = guestProgress.club;
      if (!club || !target || !item) return;
      const key = target.area === "starter" ? "starters" : "bench";
      const occupied = !!club[key][target.index];
      const current = { area: target.area, index: target.index };
      if (!occupied) {
        if (item.place === "store") return storeMoveToSquadSlot({ player: item.player, place: "store" }, current, screenMyTeam);
        selectedSquadSlot = { area: item.place, index: item.index };
        return moveSelectedSquadPlayer(current);
      }
      if (item.place === "store") return swapSlotWithStorePlayer(current, cardRef(item.player));
      selectedSquadSlot = { area: item.place, index: item.index };
      return moveSelectedSquadPlayer(current);
    }

    /* شاشة المناسبين للمكان: عمود واحد بيسكرول، الأقوى أول، والعدد في الهيدر */
    function screenReserveChoices(target) {
      _origPush(() => screenReserveChoices(target), "reserve-choices");
      ensureSuitableStyle();
      ensureSwapCardStyle();
      const rows = suitablePlayersForSlot(target);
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
  <div class="hdr"><div class="l"><span class="pos">المناسبين للمكان</span><span class="cnt">${positionLabel} · ${rows.length} لاعب</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  ${rows.length ? `<div class="sp-list">${rows.map((item, i) => suitableCardHTML(item, i, "add")).join("")}</div>` : `<p class="note">مفيش لاعب مناسب للمكان ده في الأساسي أو الاحتياطي أو أضافي.</p>`}
  <button class="btn g w mt" id="reserve-market">شراء لاعب من السوق</button>`;
      $("bk").onclick = () => navBack(screenMyTeam);
      $("reserve-market").onclick = openSlotMarket;
      app.querySelectorAll("[data-suit-pick]").forEach(button => {
        button.onclick = () => {
          const item = rows[Number(button.dataset.suitPick)];
          const current = { area: target.area, index: target.index };
          if (squadSlotPlayer(current) !== null) {
            toast("المكان لم يعد فارغًا");
            return screenMyTeam();
          }
          applySuitablePick(current, item);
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
      let dragCardWPrev = "";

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
.gg-drop-ok{outline:3px solid rgba(46,224,138,.9);outline-offset:2px;border-radius:12px}
.gg-drop-warn{outline:3px solid rgba(255,93,93,.95);outline-offset:2px;border-radius:12px}
.gg-drop-hover-warn{outline:3px solid #ff5d5d;outline-offset:2px;border-radius:12px;background:rgba(255,93,93,.16)}
.ggm-oop{font-size:11px;font-weight:700;color:#ffb4a8;line-height:1.25;text-align:center;white-space:nowrap;min-width:48px}
.gg-drop-hover{outline:2px solid var(--ac);outline-offset:2px;border-radius:12px;background:rgba(46,224,138,.14)}
.gg-drop-bad{outline:2px solid rgba(255,93,93,.55);outline-offset:2px;border-radius:12px}
html.gg-dragging,html.gg-dragging body{overflow:hidden}
/* وقت السحب: صف الاحتياطي بينزل كصف ثابت في آخر الملعب بدل ما يطفو فوق خانة الحارس،
   عشان الحارس وكل خانة تفضل ظاهرة والصف يفضل موجود. الرسمة بترجع تطفو تاني أول ما السحب يخلص. */
html.gg-dragging .squad-screen .squad-sheet{position:absolute;left:6px;right:6px;bottom:6px;top:auto;order:0;z-index:6;animation:none}
html.gg-dragging .squad-screen .squad-pitch.fut-pitch{padding-bottom:calc(var(--gg-drag-sheet, 108px) + 16px) !important;--row-h:calc((100cqh - 150px - var(--gg-drag-sheet, 108px)) / var(--rows)) !important}
html.gg-dragging .squad-screen .coord-pitch .coord-layer{bottom:calc(var(--gg-drag-sheet, 108px) + 20px)}
/* كروت الملعب بتحافظ على مقاسها العادي وقت السحب — مفيش تصغير خالص. */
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
          const suits = typeof drag.cfg.highlight === "function"
            ? drag.cfg.highlight(drag.info, info)
            : drag.cfg.canDrop(drag.info, info);
          const can = !same && drag.cfg.canDrop(drag.info, info);
          /* أخضر = مركزه الأساسي أو البديل، أحمر = هيتخصم من تقييمه */
          el.classList.toggle("gg-drop-ok", !same && suits);
          el.classList.toggle("gg-drop-warn", can && !suits);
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
        drag = { cfg, el, info, ghost, w, x, y, hover: null, baseHTML: ghost.innerHTML, hoverEl: null };
        /* صف الاحتياطي وقت السحب: بنقيس طوله ونحجزه تحت الملعب عشان ما يغطيش الحارس،
           وكروت الملعب بتصغر تصغير بسيط (٨٠٪ من مقاسها العادي) عشان الصف يلاقي مكان،
           من غير ما الرقم والمركز يبقوا مش واضحين. */
        try {
          const sheet = document.querySelector(".squad-screen .squad-sheet");
          const pitch = document.querySelector(".squad-screen .squad-pitch");
          const sheetH = sheet ? Math.round(sheet.getBoundingClientRect().height) : 108;
          document.documentElement.style.setProperty("--gg-drag-sheet", sheetH + "px");
          /* مقاس الكارت العادي بنقيسه من أول خانة قبل ما نلمس أي حاجة، وبعدين بنحط
             ٨٠٪ منه وقت السحب (بحد أدنى ٦٠px) — تصغير معقول بس، والكارت يفضل مقروء. */
          if (pitch) {
            const slot = pitch.querySelector(".squad-slot > .fc, .squad-slot");
            const normal = slot ? slot.getBoundingClientRect().width : 0;
            if (normal > 0) {
              dragCardWPrev = pitch.style.getPropertyValue("--card-w");
              const dragW = Math.max(60, Math.round(normal * 0.8));
              pitch.style.setProperty("--card-w", dragW + "px");
            }
            /* وبعد ما الكروت صغرت، بنظبط مساحة الإحداثيات: اللاعبين بيترسموا بنسبة من
               ارتفاع الطبقة، فبنحدد أعلى وأسفل الطبقة عشان أعلى كارت يفضل تحت الشريط
               والحارس يفضل فوق صف الاحتياطي بالظبط — من غير أي تداخل. */
            const layer = pitch.querySelector(".coord-layer");
            const slots = [...pitch.querySelectorAll(".coord-slot")];
            if (layer && slots.length) {
              const pr = pitch.getBoundingClientRect();
              const sub = document.querySelector(".squad-screen .squad-substrip");
              const subR = sub ? sub.getBoundingClientRect() : null;
              const sheetR = sheet ? sheet.getBoundingClientRect() : null;
              const cardH = slots[0].getBoundingClientRect().height;
              const safeTop = (subR ? subR.bottom - pr.top : 0) + 4;
              const safeBottom = (sheetR ? sheetR.top - pr.top : pr.height) - 8;
              const ps = slots.map(sl => (parseFloat(sl.style.top) || 0) / 100);
              const pMin = Math.min(...ps), pMax = Math.max(...ps);
              if (pMax > pMin) {
                let H = (safeBottom - cardH / 2 - (safeTop + cardH / 2)) / (pMax - pMin);
                let T = (safeTop + cardH / 2) - pMin * H;
                if (H > pr.height) { H = pr.height; T = 0; }
                if (T < 0) T = 0;
                layer.style.top = Math.round(T) + "px";
                layer.style.bottom = Math.max(0, Math.round(pr.height - T - H)) + "px";
              }
            }
          }
        } catch (error) { console.warn("GG drag sheet measure:", error); }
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
          drag.hover.el.classList.remove("gg-drop-hover", "gg-drop-hover-warn", "gg-drop-bad");
          drag.hover = null;
        }
        /* الكارت اللي في إيدك بيتغيّر مع الخانة اللي هو فوقها: المركز والرقم بتاع الخانة دي */
        if (drag.hoverEl !== targetEl) {
          drag.hoverEl = targetEl;
          let html = null;
          if (targetEl && info && typeof drag.cfg.ghostFor === "function") {
            try { html = drag.cfg.ghostFor(drag.info, info); } catch (error) { console.error("GG drag ghost:", error); }
          }
          drag.ghost.innerHTML = html || drag.baseHTML;
        }
        if (targetEl && info) {
          const ok = drag.cfg.canDrop(drag.info, info);
          const suitsHere = typeof drag.cfg.highlight === "function" ? drag.cfg.highlight(drag.info, info) : ok;
          targetEl.classList.toggle("gg-drop-hover", ok && suitsHere);
          targetEl.classList.toggle("gg-drop-hover-warn", ok && !suitsHere);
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
        document.documentElement.style.removeProperty("--gg-drag-sheet");
        try {
          const pitch = document.querySelector(".squad-screen .squad-pitch");
          if (pitch) {
            pitch.style.removeProperty("--card-w");
            if (dragCardWPrev) pitch.style.setProperty("--card-w", dragCardWPrev);
            dragCardWPrev = "";
            const layer = pitch.querySelector(".coord-layer");
            if (layer) { layer.style.removeProperty("top"); layer.style.removeProperty("bottom"); }
          }
        } catch (error) { console.warn("GG drag card width restore:", error); }

        document.querySelectorAll(".gg-drop-ok,.gg-drop-warn,.gg-drop-hover,.gg-drop-hover-warn,.gg-drop-bad,.gg-drag-src").forEach(el =>
          el.classList.remove("gg-drop-ok", "gg-drop-warn", "gg-drop-hover", "gg-drop-hover-warn", "gg-drop-bad", "gg-drag-src"));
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

    /* أي خانة بتقبل أي لاعب (حارس كمان)؛ المركز الغلط بيتعلّم بعلامة حمرا */
    function squadDragCanDrop(src, dst) {
      const club = guestProgress.club;
      if (!club || !src || !dst) return false;
      if (src.area === dst.area && src.index === dst.index) return false;
      return !!squadDragPlayer(src);
    }

    /* الخانة المناسبة للاعب = الحلقة الخضرا وقت السحب */
    function squadDragSuits(src, dst) {
      const name = squadDragPlayer(src);
      return !!name && slotSuitsPlayer(name, dst);
    }

    function attachSquadDrag() {
      const root = app.querySelector(".squad-screen");
      if (!root || !window.ggDragSwap) return;
      if (bestXIPreview) return;
      window.ggDragSwap.attach({
        root,
        slotSelector: ".squad-screen [data-squad-slot]",
        isSource: el => !!squadDragPlayer(squadDragSlot(el)),
        parse: squadDragSlot,
        canDrop: squadDragCanDrop,
        highlight: squadDragSuits,
        ghostFor: (src, dst) => {
          const name = squadDragPlayer(src);
          const player = name && findPlayer(name);
          const role = dst ? squadSlotRole(dst) : null;
          if (!player || !role) return null;
          return cardHTML(player, "squad-player-card", "", role);
        },
        onActivate: () => { if (!showBench) { showBench = true; screenMyTeam(); } },
        onDrop: (src, dst) => { selectedSquadSlot = { ...src }; moveSelectedSquadPlayer(dst); },
        onInvalid: () => toast("اللاعب مش مناسب للمكان ده"),
        onCancel: () => screenMyTeam()
      });
    }
