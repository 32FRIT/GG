/* ================= CHOICE DRAFT | js/06a-choice-draft.js ================= */
    function choicePlayerFitsRole(player, role) {
      if (!player || !role) return false;
      return playsRole(player, role);
    }

    function choicePlayerFitsGroup(player, group) {
      if (!player || !group) return false;
      return playsGroup(player, group);
    }

    function choiceBenchGroup(index) {
      return BENCH_SLOT_POSITIONS[index] || null;
    }

    /* --- سحب اللاعب في الدريفت: نفس محرك السحب اللي في التشكيلة --- */
    function draftDragSlot(el) {
      if (!el || !el.dataset) return null;
      if (el.dataset.choiceBenchSlot !== undefined) {
        const benchIndex = Number(el.dataset.choiceBenchSlot);
        return Number.isInteger(benchIndex) ? { area: "bench", index: benchIndex } : null;
      }
      const raw = el.dataset.choiceEdit !== undefined ? el.dataset.choiceEdit : el.dataset.choiceIndex;
      if (raw === undefined) return null;
      const index = Number(raw);
      return Number.isInteger(index) ? { area: "starter", index } : null;
    }

    function draftDragPlayer(info) {
      if (!S || !info) return null;
      return (info.area === "starter" ? S.starters[info.index] : S.bench[info.index]) || null;
    }

    function draftDragCanDrop(src, dst) {
      if (!S || !src || !dst) return false;
      if (src.area === dst.area && src.index === dst.index) return false;
      const srcPlayer = draftDragPlayer(src);
      if (!srcPlayer) return false;
      if (dst.area === "bench") {
        const group = choiceBenchGroup(dst.index);
        if (group && !choicePlayerFitsGroup(srcPlayer, group)) return false;
      } else if (!choicePlayerFitsRole(srcPlayer, S.roles[dst.index])) return false;
      const dstPlayer = draftDragPlayer(dst);
      if (dstPlayer) {
        if (src.area === "bench") {
          /* الأساسي اللي بيروح مكان الاحتياطي لازم يناسب مجموعة مكان الاحتياطي نفسه */
          const benchGroup = choiceBenchGroup(src.index);
          if (benchGroup && !choicePlayerFitsGroup(dstPlayer, benchGroup)) return false;
        } else if (dst.area === "bench") {
          const group = choiceBenchGroup(src.index);
          if (group && !choicePlayerFitsGroup(dstPlayer, group)) return false;
        } else if (!choicePlayerFitsRole(dstPlayer, S.roles[src.index])) return false;
      }
      return true;
    }

    function draftDragDrop(src, dst) {
      if (!S || !src || !dst) return;
      const srcPlayer = draftDragPlayer(src);
      const dstPlayer = draftDragPlayer(dst);
      if (!srcPlayer) return;
      if (src.area === "starter" && dst.area === "starter") {
        S.starters[dst.index] = srcPlayer;
        S.starters[src.index] = dstPlayer || null;
      } else if (src.area === "starter" && dst.area === "bench") {
        S.bench[dst.index] = srcPlayer;
        S.starters[src.index] = dstPlayer || null;
      } else if (src.area === "bench" && dst.area === "starter") {
        S.starters[dst.index] = srcPlayer;
        const group = choiceBenchGroup(src.index);
        S.bench[src.index] = dstPlayer && (!group || choicePlayerFitsGroup(dstPlayer, group)) ? dstPlayer : null;
      } else {
        S.bench[dst.index] = srcPlayer;
        S.bench[src.index] = dstPlayer || null;
      }
      S.choiceSelectedIndex = null;
      S.choiceBenchSelectedIndex = null;
      S.team = S.starters.filter(Boolean);
      if (choiceReadyLocal) {
        choiceReadyLocal = false;
        if (conn && conn.open) try { conn.send({ t: "choice-unready" }); } catch (_) { }
      }
      buzz(8);
      drawChoiceLineup(true);
    }

    /* تبديل الاحتياطي المحدد بالأساسي اللي اتلمس — يكمل التاب-بعد-تاب بدل ما يفتح الكارت وخلاص */
    function swapDraftBenchWithStarter(starterIndex) {
      if (!S || !Number.isInteger(starterIndex)) return;
      const benchIndex = S.choiceBenchSelectedIndex;
      S.choiceBenchSelectedIndex = null;
      if (!Number.isInteger(benchIndex)) return drawChoiceLineup();
      const benchPlayer = S.bench[benchIndex];
      const starterPlayer = S.starters[starterIndex];
      if (!benchPlayer) return drawChoiceLineup();
      const role = S.roles[starterIndex];
      if (!choicePlayerFitsRole(benchPlayer, role)) {
        toast(`الاحتياطي ده لا يناسب مركز ${POS_NAME[role] || role}`);
        return drawChoiceLineup();
      }
      const group = choiceBenchGroup(benchIndex);
      if (starterPlayer && group && !choicePlayerFitsGroup(starterPlayer, group)) {
        toast("اللاعب لا يناسب مكان الاحتياطي");
        return drawChoiceLineup();
      }
      S.starters[starterIndex] = benchPlayer;
      S.bench[benchIndex] = starterPlayer || null;
      S.team = S.starters.filter(Boolean);
      if (choiceReadyLocal) {
        choiceReadyLocal = false;
        if (conn && conn.open) try { conn.send({ t: "choice-unready" }); } catch (_) {}
      }
      buzz(6);
      drawChoiceLineup(true);
    }

    function attachDraftDrag() {
      const root = app.querySelector(".choice-draft-screen");
      if (!root || !window.ggDragSwap) return;
      window.ggDragSwap.attach({
        root,
        slotSelector: ".choice-draft-screen [data-choice-edit], .choice-draft-screen [data-choice-index], .choice-draft-screen [data-choice-bench-slot]",
        isSource: el => !!draftDragPlayer(draftDragSlot(el)),
        parse: draftDragSlot,
        canDrop: draftDragCanDrop,
        onActivate: () => { if (!S.choiceBenchVisible) { S.choiceBenchVisible = true; drawChoiceLineup(true); } },
        onDrop: (src, dst) => draftDragDrop(src, dst),
        onInvalid: () => toast("اللاعب مش مناسب للمكان ده"),
        onCancel: () => drawChoiceLineup(true)
      });
    }


    function choicePool(poolSize, role) {
      const used = new Set(S && S.used ? S.used : []);
      if (S && S.captain) used.add(S.captain.n);
      let available = P.filter(player => !used.has(player.n));
      if (role) {
        available = available.filter(player => choicePlayerFitsRole(player, role));
      }
      const strong = available.filter(player => player.r >= 90);
      const regular = available.filter(player => player.r >= 80 && player.r < 90);
      const weak = available.filter(player => player.r < 80);
      const pool = [];
      const strongLimit = 3;
      if (strong.length && S.choiceStrongCount < strongLimit && Math.random() < .58) pool.push(shuffle(strong)[0]);
      shuffle(regular).forEach(player => {
        if (pool.length < poolSize && !pool.includes(player)) pool.push(player);
      });
      shuffle(weak).forEach(player => {
        if (pool.length < poolSize && !pool.includes(player)) pool.push(player);
      });
      shuffle(available).forEach(player => {
        if (pool.length < poolSize && !pool.includes(player)) pool.push(player);
      });
      return shuffle(pool.slice(0, poolSize));
    }

    function startChoiceDraft() {
      gameLive = true;
      startChoiceDeadline();
      choiceReadyLocal = false;
      choiceReadyRemote = false;
      S = {
        i: 0, team: [], starters: [], bench: Array(12).fill(null), used: new Set(), pool: [], captain: null, coach: null,
        formation: selectedFormation, phase: "choice-coach", draftMode: "choice",
        choiceStrongCount: 0, choiceStrongLimit: 3,
        choiceBenchVisible: false, choiceBenchSelectedIndex: null,
        mode: conn && conn.open ? "online" : "ai", entry: "draft"
      };
      drawChoiceFormation();
    }

    function drawChoiceCoach() {
      S.phase = "choice-coach";
      S.coachPool = shuffle(COACHES).slice(0, 6);
      app.innerHTML = `<div class="hdr"><div class="l"><span class="pos">اختار المدرب</span><span class="cnt">الجولة الثانية</span></div><button class="btn g sm" id="quit">انسحاب</button></div>
        <div class="grid pick-grid choice-grid">${S.coachPool.map((coach, index) => `<button class="fcwrap choice-card" data-choice-coach="${index}" aria-label="اختار مدرب ${esc(coach.n)}">${coachCardHTML(coach, "pick")}</button>`).join("")}</div>`;
      bindQuitButton();
      app.querySelectorAll("[data-choice-coach]").forEach(button => {
        button.onclick = () => {
          S.coach = S.coachPool[+button.dataset.choiceCoach];
          buzz(8);
          drawChoiceCaptain();
        };
      });
    }

    function drawChoiceCaptain() {
      S.phase = "choice-captain";
      const availableRoles = [...new Set(S.roles.filter(Boolean))];
      S.captainPool = shuffle(P.filter(player =>
        player.r >= 90 &&
        availableRoles.some(role => choicePlayerFitsRole(player, role))
      )).slice(0, 6);
      app.innerHTML = `<div class="hdr"><div class="l"><span class="pos">اختار الكابتن</span><span class="cnt">الجولة الثالثة</span></div><button class="btn g sm" id="quit">انسحاب</button></div>
        <div class="grid pick-grid choice-grid">${S.captainPool.map((player, index) => `<button class="fcwrap choice-card" data-choice-captain="${index}" aria-label="اختار كابتن ${esc(player.n)}">${cardHTML(player, "pick")}</button>`).join("")}</div>`;
      bindQuitButton();
      app.querySelectorAll("[data-choice-captain]").forEach(button => {
        button.onclick = () => {
          S.captain = S.captainPool[+button.dataset.choiceCaptain];
          S.team = [S.captain];
          S.used = new Set([S.captain.n]);
          S.starters = Array(S.roles.length).fill(null);
          let captainIndex = S.roles.findIndex(role => choicePlayerFitsRole(S.captain, role));
          if (captainIndex < 0) captainIndex = -1;
          if (captainIndex < 0) {
            toast("الكابتن غير مناسب لأي دور في الخطة");
            return;
          }
          S.starters[captainIndex] = S.captain;
          S.choiceStrongCount = 1;
          buzz(10);
          drawChoiceLineup(true);
        };
      });
    }

    function drawChoiceFormation() {
      S.phase = "choice-formation";
      app.innerHTML = `<div class="hdr"><div class="l"><span class="pos">اختار التشكيلة</span><span class="cnt">الجولة الأولى</span></div><button class="btn g sm" id="quit">انسحاب</button></div>
        <div class="formation-grid">${FORMATIONS.map(formation => `<button class="formation-option ${formation.id === selectedFormation ? "active" : ""}" data-choice-formation="${formation.id}" aria-pressed="${formation.id === selectedFormation}">
          ${formationThumbHTML(formation)}<b>${formation.id}</b>
        </button>`).join("")}</div>`;
      bindQuitButton();
      app.querySelectorAll("[data-choice-formation]").forEach(button => {
        button.onclick = () => {
          selectedFormation = button.dataset.choiceFormation;
          S.formation = selectedFormation;
          S.roles = formationRoleSlots(selectedFormation);
          drawChoiceCoach();
        };
      });
    }

    /* بناء زر خانة اللاعب الأساسي — مشترك بين الرسم الكامل والتحديث الجزئي */
    /* الكارت بيطبع مركز اللاعب نفسه، فلازم نسيب له مركز المكان اللي واقف فيه
       (أو مركزه البديل لو هو ده اللي بيغطيه) عشان الرقم على الكارت يتغير مع الحركة */
    function slotCard(player, role) {
      /* المركز بيتطبع من الخانة، واللاعب بيفضل زي ما هو عشان رسمة الكارت تتحدث */
      return player;
    }

    function choicePitchSlotHTML(index, role, player) {
      if (!player) return `<button class="pitch-player squad-slot empty" data-choice-role="${role}" data-choice-index="${index}" type="button" aria-label="اختار لاعب ${POS_NAME[role]}">
                ${emptySlotCardHTML(role)}
              </button>`;
      const isCaptain = player.n === (S.captain && S.captain.n);
      const label = isCaptain ? `الكابتن ${esc(player.n)}` : `تبديل ${esc(player.n)} في مركز ${POS_NAME[role]}`;
      return `<button class="pitch-player squad-slot has-player-card ${S.choiceSelectedIndex === index ? "selected" : ""}" data-choice-edit="${index}" data-choice-role="${role}" data-role="${role || ""}" type="button" aria-label="${label}">
                ${cardHTML(slotCard(player, role), "squad-player-card", "", role)}
                ${role ? `<span class="match-role-tag" dir="ltr"><i>${POS_SHORT[role]}</i><b>◆</b></span>` : ""}
              </button>`;
    }

    function choiceBenchSlotHTML(index, position) {
      if (index >= 4) return `<button class="bench-slot choice-bench-lock" type="button" disabled aria-label="مكان احتياطي مقفل">🔒<small>مقفل</small></button>`;
      const player = S.bench[index];
      const label = position ? `بديل ${POS_NAME[position]}` : "احتياطي مرن";
      return `<button class="bench-slot ${player ? "owned-slot" : ""} ${S.choiceBenchSelectedIndex === index ? "selected" : ""}" data-choice-bench-slot="${index}" data-position="${position || "ANY"}" type="button" aria-label="${player ? `تبديل ${esc(player.n)}` : `إضافة ${esc(label)}`}">
              ${player ? `<small>${label}</small>${cardHTML(player, "bench-player-card")}` : `${emptySlotCardHTML(position || "M")}`}
            </button>`;
    }

    function replaceOuterHTMLIfChanged(node, html) {
      if (!node || node.outerHTML === html) return;
      const t = document.createElement("template");
      t.innerHTML = html.trim();
      node.replaceWith(t.content.firstChild);
    }

    /* تاب قصيرة على لاعب في الدريفت = كارته وإجراءاته.
       الضغط المطوّل هو اللي بيبدأ السحب ويظهر الاحتياطي. */
    function openDraftPlayerDialog(index) {
      if (!S || !Number.isInteger(index)) return;
      const player = S.starters[index];
      if (!player) return;
      const role = S.roles[index];
      openCenteredCardDialog({
        title: `${esc(player.n)} · ${player.r}`,
        cardMarkup: cardHTML(player, "market-player-card", "", role),
        note: `أساسي · ${POS_NAME[role] || esc(player.p)} · التقييم ${player.r}`,
        buttons: [
          {
            act: "bench",
            html: `<button class="btn w" type="button" data-dialog-act="bench">بدّل مع الاحتياطي</button>`,
            run: () => {
              S.choiceSelectedIndex = index;
              S.choiceBenchVisible = true;
              drawChoiceLineup();
              toast("دوس على مكان الاحتياطي");
            }
          },
          {
            act: "swap",
            html: `<button class="btn g w" type="button" data-dialog-act="swap">بدّل مع أساسي تاني</button>`,
            run: () => {
              S.choiceSelectedIndex = index;
              drawChoiceLineup();
              toast("دوس على اللاعب التاني");
            }
          }
        ]
      });
    }

    function drawChoiceLineup(full) {
      if (!S) return;
      S.phase = "choice-position";
      const filled = S.starters.filter(Boolean).length;
      const benchFilled = S.bench ? S.bench.slice(0,4).filter(Boolean).length : 0;
      const teamReady = filled >= 11 && benchFilled >= 4;
      const lineupTeam = S.starters;
      const lineupRating = lineupTeam.length === 11
        ? lineupBaseRating(lineupTeam, S.formation)
        : null;
      const liveOverall = lineupRating === null
        ? "—"
        : coachAdjustedPower(lineupRating, S.coach);
      const formation = formationById(S.formation);
      const slots = formationSlots(S.formation);
      const offsets = {
        G: 0,
        D: 1,
        M: 1 + slots.filter(position => position === "D").length,
        F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length
      };
      const used = { G: 0, D: 0, M: 0, F: 0 };
      const rows = formation.lines.map(([position, count]) => {
        const cells = Array.from({ length: count }, () => {
          const index = offsets[position] + used[position]++;
          return choicePitchSlotHTML(index, S.roles[index], S.starters[index]);
        }).join("");
        return `<div class="pitch-row" data-line="${position}" data-count="${count}">${cells}</div>`;
      }).join("");
      const sheetHTML = S.choiceBenchVisible ? `<div class="choice-bench-sheet"><div class="bench-grid">
          ${BENCH_SLOT_POSITIONS.map((position, index) => choiceBenchSlotHTML(index, position)).join("")}
        </div></div>` : "";
      const shell = document.querySelector(".choice-draft-screen");
      /* التحديث الجزئي: نغيّر النصوص والخانات اللي اتغيرت بس بدل إعادة بناء الشاشة كلها.
         اللي بيفرق: التبديل بين اللاعبين، الاختيار، عداد الأساسي، الـ OVR، وزر مستعد. */
      const canPatch = !full && shell &&
        (shell.querySelector(".choice-bench-sheet") !== null) === S.choiceBenchVisible;
      if (canPatch) {
        const cnt = shell.querySelector(".hdr .cnt");
        if (cnt) cnt.innerHTML = `الأساسي ${filled} من 11 · <b dir="ltr">${esc(S.formation)}</b>`;
        const ovr = shell.querySelector(".choice-live-ovr b");
        if (ovr) ovr.textContent = String(liveOverall);
        shell.querySelectorAll("[data-choice-edit]").forEach(btn => {
          const index = +btn.dataset.choiceEdit;
          replaceOuterHTMLIfChanged(btn, choicePitchSlotHTML(index, S.roles[index], S.starters[index]));
        });
        shell.querySelectorAll(".pitch-player.squad-slot.empty[data-choice-index]").forEach(btn => {
          const index = +btn.dataset.choiceIndex;
          replaceOuterHTMLIfChanged(btn, choicePitchSlotHTML(index, S.roles[index], S.starters[index]));
        });
        if (S.choiceBenchVisible) {
          const grid = shell.querySelector(".bench-grid");
          if (grid) BENCH_SLOT_POSITIONS.forEach((position, index) =>
            replaceOuterHTMLIfChanged(grid.children[index], choiceBenchSlotHTML(index, position)));
        }
        const actions = shell.querySelector(".choice-draft-actions");
        if (actions) actions.innerHTML = `<button class="choice-bench-inline" id="choice-bench-inline" type="button">${S.choiceBenchVisible ? "إخفاء الاحتياطي" : "الاحتياطي"}</button>
          ${teamReady ? `<button class="choice-ready-inline" id="choice-ready-inline" type="button">${choiceReadyLocal ? "مستعد ✓" : "مستعد"}</button>` : ""}`;
      } else {
        app.innerHTML = `<div class="choice-draft-screen">
        <div class="hdr"><div class="l"><span class="pos">تشكيلتي</span><span class="cnt">الأساسي ${filled} من 11 · <b dir="ltr">${S.formation}</b></span></div><button class="btn g sm" id="quit">انسحاب</button></div>
        <div class="choice-draft-top">
          <span>مدربك: <b>${esc(S.coach.n)}</b></span>
          <span>كابتن: <b>${esc(S.captain.n)}</b></span>
          <span class="choice-live-ovr">OVR <b dir="ltr">${liveOverall}</b></span>
        </div>
        <div class="pitch squad-pitch fut-pitch choice-draft-pitch" style="--rows:${formation.lines.length};--cols:${Math.max(...formation.lines.map(line => line[1]))}">${rows}</div>
        ${sheetHTML}
        <div class="choice-draft-actions" dir="ltr">
          <button class="choice-bench-inline" id="choice-bench-inline" type="button">${S.choiceBenchVisible ? "إخفاء الاحتياطي" : "الاحتياطي"}</button>
          ${teamReady ? `<button class="choice-ready-inline" id="choice-ready-inline" type="button">${choiceReadyLocal ? "مستعد ✓" : "مستعد"}</button>` : ""}
        </div>
      </div>`;
      }
      bindQuitButton();
      app.querySelectorAll("[data-choice-role]").forEach(button => {
        button.onclick = () => {
          const targetIndex = +button.dataset.choiceIndex;
          if (Number.isInteger(S.choiceSelectedIndex)) {
            const sourceIndex = S.choiceSelectedIndex;
            const sourcePlayer = S.starters[sourceIndex];
            const targetRole = S.roles[targetIndex];
            if (!sourcePlayer || !choicePlayerFitsRole(sourcePlayer, targetRole)) {
              toast(`هذا اللاعب لا يلائم مركز ${POS_NAME[targetRole] || targetRole}`);
              S.choiceSelectedIndex = null;
              drawChoiceLineup();
              return;
            }
            S.starters[targetIndex] = S.starters[sourceIndex];
            S.starters[sourceIndex] = null;
            S.choiceSelectedIndex = null;
            S.team = S.starters.filter(Boolean);
            if (choiceReadyLocal) {
              choiceReadyLocal = false;
              if (conn && conn.open) try { conn.send({ t: "choice-unready" }); } catch (_) {}
            }
            buzz(6);
            drawChoiceLineup();
            return;
          }
          drawChoicePlayerRound(button.dataset.choiceRole, targetIndex);
        };
      });
      app.querySelectorAll("[data-choice-edit]").forEach(button => {
        button.onclick = () => {
          const index = +button.dataset.choiceEdit;
          /* لو فيه احتياطي متحدد قبله، التاب على الأساسي بيكمّل التبديل على طول */
          if (Number.isInteger(S.choiceBenchSelectedIndex)) return swapDraftBenchWithStarter(index);
          openDraftPlayerDialog(index);
        };
      });
      if ($("choice-bench-inline")) $("choice-bench-inline").onclick = () => {
        S.choiceBenchVisible = !S.choiceBenchVisible;
        drawChoiceLineup();
      };
      app.querySelectorAll("[data-choice-bench-slot]").forEach(button => {
        button.onclick = () => {
          const index = +button.dataset.choiceBenchSlot;
          if (index >= 4) return toast("مكان الاحتياطي المقفل غير متاح في الدريفت");
          const position = button.dataset.position;
          if (Number.isInteger(S.choiceSelectedIndex)) {
            const starterIndex = S.choiceSelectedIndex;
            const starterPlayer = S.starters[starterIndex];
            const benchGroup = choiceBenchGroup(index);
            if (!starterPlayer || (benchGroup && !choicePlayerFitsGroup(starterPlayer, benchGroup))) {
              toast("اللاعب لا يناسب مكان الاحتياطي");
              return;
            }
            /* تبديل حقيقي: الاحتياطي الموجود بيروح مكان اللاعب بدل ما يتمسح */
            const benchPlayer = S.bench[index] || null;
            if (benchPlayer && !choicePlayerFitsRole(benchPlayer, S.roles[starterIndex])) {
              toast("الاحتياطي ده لا يناسب مركز اللاعب");
              return;
            }
            S.bench[index] = starterPlayer;
            S.starters[starterIndex] = benchPlayer;
            S.choiceSelectedIndex = null;
            S.team = S.starters.filter(Boolean);
            if (choiceReadyLocal) {
              choiceReadyLocal = false;
              if (conn && conn.open) try { conn.send({ t: "choice-unready" }); } catch (_) {}
            }
            buzz(6);
            drawChoiceLineup();
            return;
          }
          if (S.bench[index]) {
            S.choiceBenchSelectedIndex = S.choiceBenchSelectedIndex === index ? null : index;
            drawChoiceLineup();
            return;
          }
          if (Number.isInteger(S.choiceBenchSelectedIndex)) {
            const sourceIndex = S.choiceBenchSelectedIndex;
            const sourcePlayer = S.bench[sourceIndex];
            if (!sourcePlayer) {
              S.choiceBenchSelectedIndex = null;
              return drawChoiceLineup();
            }
            if (choiceBenchGroup(index) && !choicePlayerFitsGroup(sourcePlayer, choiceBenchGroup(index))) {
              toast("اللاعب لا يناسب مكان الاحتياطي");
              return;
            }
            S.bench[index] = sourcePlayer;
            S.bench[sourceIndex] = null;
            S.choiceBenchSelectedIndex = null;
            drawChoiceLineup();
            return;
          }
          drawChoiceBenchPlayerRound(index);
        };
      });
      if ($("choice-ready-inline")) $("choice-ready-inline").onclick = () => markChoiceReady();
      attachDraftDrag();
    }

    function drawChoicePlayerRound(role, slotIndex) {
      if (!S) return;
      S.phase = "choice-player";
      S.choiceRole = role;
      S.choiceSlotIndex = slotIndex;
      S.pool = choicePool(6, role);
      S.pool = S.pool.filter(player => player.n !== S.captain.n).slice(0, 6);
      app.innerHTML = `<div class="hdr"><div class="l"><span class="pos">${role} · ${POS_NAME[role] || role}</span><span class="cnt">الأساسيات ${S.team.length} من 11</span></div><button class="btn g sm" id="quit">انسحاب</button></div>
        <div class="grid pick-grid choice-grid">${S.pool.map((player, index) => `<button class="fcwrap choice-card" data-choice-player="${index}" aria-label="اختار ${esc(player.n)}">${cardHTML(player, "pick", "", role)}</button>`).join("")}</div>`;
      bindQuitButton();
      app.querySelectorAll("[data-choice-player]").forEach(button => {
        button.onclick = () => keepChoicePlayer(+button.dataset.choicePlayer);
      });
    }

    function keepChoicePlayer(index) {
      if (!S || S.phase !== "choice-player") return;
      const player = S.pool[index];
      if (!player) return;
      if (!Number.isInteger(S.choiceSlotIndex) || S.starters[S.choiceSlotIndex]) return;
      S.starters[S.choiceSlotIndex] = player;
      S.team = S.starters.filter(Boolean);
      if (choiceReadyLocal) {
        choiceReadyLocal = false;
        if (conn && conn.open) try { conn.send({ t: "choice-unready" }); } catch (_) {}
      }
      S.used.add(player.n);
      if (player.r >= 90) S.choiceStrongCount++;
      buzz(10); sfxGood();
      setTimeout(() => {
        if (S && S.phase === "choice-player") drawChoiceLineup(true);
      }, 350);
    }

    function markChoiceReady() {
      if (!S || !S.starters || S.starters.filter(Boolean).length < 11) return toast("اكمل التشكيلة الأساسية أولًا");
      if (!S.bench || S.bench.slice(0,4).filter(Boolean).length < 4) return toast("اختار أربعة احتياطيين أولًا");
      choiceReadyLocal = true;
      buzz(10);
      if (conn && conn.open) {
        try { conn.send({ t: "choice-ready" }); } catch (_) { return netFail("تعذر إرسال حالة الاستعداد", screenModes); }
        toast(choiceReadyRemote ? "الطرفان مستعدان — بنبدأ المباراة" : "انت مستعد — مستني خصمك");
      }
      drawChoiceLineup(true);
      if (!conn || !conn.open) finishChoiceDraft();
      else if (choiceReadyRemote) finishChoiceDraft();
    }

    function choiceLineupPitchHTML() {
      if (!S || !S.formation) return "";
      const formation = formationById(S.formation);
      const slots = formationSlots(S.formation);
      const offsets = {
        G: 0,
        D: 1,
        M: 1 + slots.filter(position => position === "D").length,
        F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length
      };
      const used = { G: 0, D: 0, M: 0, F: 0 };
      const rows = formation.lines.map(([position, count]) => {
        const cells = Array.from({ length: count }, () => {
          const index = offsets[position] + used[position]++;
          const role = S.roles[index];
          const player = S.starters[index];
          return player
            ? `<div class="pitch-player squad-slot has-player-card" data-role="${role || ""}">${cardHTML(slotCard(player, role), "squad-player-card", "", role)}<span class="match-role-tag" dir="ltr"><i>${POS_SHORT[role]}</i><b>◆</b></span></div>`
            : `<div class="pitch-player squad-slot empty" data-role="${role || ""}">${emptySlotCardHTML(role)}</div>`;
        }).join("");
        return `<div class="pitch-row" data-line="${position}" data-count="${count}">${cells}</div>`;
      }).join("");
      return `<div class="pitch squad-pitch fut-pitch choice-draft-pitch choice-bench-lineup" style="--rows:${formation.lines.length};--cols:${Math.max(...formation.lines.map(line => line[1]))}">${rows}</div>`;
    }

    function drawChoiceBenchRound() {
      if (!S) return;
      S.choiceBenchVisible = true;
      drawChoiceLineup(true);
    }

    function drawChoiceBenchPlayerRound(benchIndex) {
      if (!S || benchIndex < 0 || benchIndex >= 4 || S.bench[benchIndex]) return drawChoiceBenchRound();
      const position = BENCH_SLOT_POSITIONS[benchIndex];
      const role = position === "G" ? "GK" : position === "D" ? "CB" : position === "M" ? "CM" : position === "F" ? "ST" : null;
      S.phase = "choice-bench-player";
      if (position === "D") {
        S.pool = shuffle(P.filter(player =>
          !S.used.has(player.n) &&
          ["LB","CB","RB"].some(defenderRole => choicePlayerFitsRole(player, defenderRole))
        )).slice(0,6);
      } else if (position === "M") {
        S.pool = shuffle(P.filter(player =>
          !S.used.has(player.n) &&
          ["CM","CDM","CAM","LM","RM"].some(midRole => choicePlayerFitsRole(player, midRole))
        )).slice(0,6);
      } else if (position === "F") {
        S.pool = shuffle(P.filter(player =>
          !S.used.has(player.n) &&
          ["LW","ST","RW"].some(forwardRole => choicePlayerFitsRole(player, forwardRole))
        )).slice(0,6);
      } else {
        S.pool = choicePool(6, role);
      }
      app.innerHTML = `<div class="choice-draft-screen">
        <div class="hdr"><div class="l"><span class="pos">${POS_NAME[position]}</span><span class="cnt">الاحتياطي ${benchIndex + 1} من 4</span></div><button class="btn g sm" id="quit">انسحاب</button></div>
        <div class="choice-draft-top"><span dir="ltr">${role}</span></div>
        <div class="grid pick-grid choice-grid">${S.pool.map((player, index) => `<button class="fcwrap choice-card" data-choice-bench="${index}" aria-label="اختار احتياطي ${esc(player.n)}">${cardHTML(player, "pick", "", role)}</button>`).join("")}</div>
        <button class="btn g w mt" id="bench-change-slot">تغيير المركز</button>
      </div>`;
      bindQuitButton();
      $("bench-change-slot").onclick = drawChoiceBenchRound;
      app.querySelectorAll("[data-choice-bench]").forEach(button => {
        button.onclick = () => {
          const player = S.pool[+button.dataset.choiceBench];
          if (!player) return;
          S.bench[benchIndex] = player;
          S.used.add(player.n);
          if (choiceReadyLocal) {
            choiceReadyLocal = false;
            if (conn && conn.open) try { conn.send({ t: "choice-unready" }); } catch (_) {}
          }
          buzz(10); sfxGood();
          drawChoiceBenchRound();
        };
      });
    }

    function finishChoiceDraft() {
      stopChoiceDeadline();
      S.phase = "choice-result";
      S.team = S.starters.filter(Boolean);
      S.bench = S.bench.map(player => player || null);
      S.slots = formationSlots(S.formation);
      S.roles = formationRoleSlots(S.formation);
      S.i = 11;
      S.matchSeed = Math.floor(Math.random() * 0x100000000);
      OPP = aiTeam(opponentFormation || S.formation);
      endGame();
    }

/* تاب في أي مكان تاني في شاشة الدريفت = إلغاء التحديد وقفل الاحتياطي */
    (function () {
      document.addEventListener("click", event => {
        if (!S || S.phase !== "choice-position") return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (!document.querySelector(".choice-draft-screen")) return;
        if (target.closest(".choice-bench-sheet, [data-choice-edit], [data-choice-bench-slot], #choice-bench-inline")) return;
        if (!S.choiceBenchVisible && !Number.isInteger(S.choiceSelectedIndex)) return;
        S.choiceBenchVisible = false;
        S.choiceSelectedIndex = null;
        drawChoiceLineup();
      });
    })();
