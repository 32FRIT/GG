/* ================= SCREENS · 05d-packs.js ================= */


    function screenEvents() {
      _origPush(screenEvents);
      app.innerHTML = `
  <main class="play-menu">
    <header class="hdr"><div class="l"><span class="pos">الأحداث والبطولات</span></div><button class="btn g sm" id="bk">رجوع</button></header>
    ${Object.keys(EVENT_TOURNAMENTS).map(tournamentTileHTML).join("")}
  </main>`;
      $("bk").onclick = () => navBack(screenModes);
      app.querySelectorAll("[data-event]").forEach(button => button.onclick = () => startEventTournament(button.dataset.event));
    }


    function ensureStarKeeperPack() {
      const guaranteed = ["Peter Schmeichel", "Jan Oblak", "David Raya"];
      const valid = Array.isArray(starKeeperPack) && starKeeperPack.length === 11 && new Set(starKeeperPack).size === 11 &&
        guaranteed.every(name => starKeeperPack.includes(name)) && starKeeperPack.every(name => P.some(player =>
          player.n === name && (guaranteed.includes(name) ? player.p === "G" : player.p === "G" && player.r < 83)));
      if (!valid) {
        const others = shuffle(P.filter(player => player.p === "G" && player.r < 83 && !guaranteed.includes(player.n))).slice(0, 8);
        starKeeperPack = [...guaranteed, ...others.map(player => player.n)];
        try { localStorage.setItem(STAR_KEEPER_PACK_KEY, JSON.stringify(starKeeperPack)) } catch (_) { }
      }
      return starKeeperPack.map(name => P.find(player => player.n === name)).filter(Boolean);
    }

    function playerMarketValue(player) {
      if (player && Number.isSafeInteger(player.price) && player.price > 0) return player.price;
      if (player && Number.isSafeInteger(player.suggestedPrice) && player.suggestedPrice > 0) return player.suggestedPrice;
      return 0;
    }

    function addWonKeeperToClub(player) {
      const club = guestProgress.club;
      if (!club) return "no-club";
      const ref = cardRef(player);
      const owned = [...club.starters, ...club.bench].filter(Boolean);
      if (owned.includes(ref) || clubHasOtherVersion(club, player, null)) {
        starKeeperPendingPlayers = starKeeperPendingPlayers.filter(pending => pending !== ref);
        saveStarKeeperPlayerClaims();
        return "already-owned";
      }
      const slot = findPlayerSlot(player, null);
      if (!slot) {
        if (!storePackWin(player)) return "full";
        starKeeperPendingPlayers = starKeeperPendingPlayers.filter(pending => pending !== ref);
        saveStarKeeperPlayerClaims();
        return "storage";
      }
      const previous = snapshotClubProgress();
      club[slot.key][slot.index] = ref;
      club.assetCosts.players[ref] = 0;
      if (!commitClubProgress(previous)) return "save-failed";
      if (typeof ggMarkOwned === "function") ggMarkOwned(ref);
      starKeeperPendingPlayers = starKeeperPendingPlayers.filter(pending => pending !== ref);
      saveStarKeeperPlayerClaims();
      return "added";
    }

    function processPendingStarKeeperPlayers() {
      if (!guestProgress.club || !starKeeperPendingPlayers.length) return;
      for (const name of starKeeperPendingPlayers.slice()) {
        const player = findPlayer(name);
        if (!player) {
          starKeeperPendingPlayers = starKeeperPendingPlayers.filter(pending => pending !== name);
          saveStarKeeperPlayerClaims();
          continue;
        }
        if (addWonKeeperToClub(player) === "full") break;
      }
    }

    function availableStarKeeperPlayers(players) {
      const owned = ownedCardRefs();
      return players.filter(player => !starKeeperWonPlayers.includes(cardRef(player)) && !owned.has(cardRef(player)));
    }

    /* ===== مسار واحد لكل "كسبت لاعب والتشكيلة مليانة" =====
       حزم التقييم وحزم البطولات وبطولة حارس النجم بيمشوا كلهم من هنا،
       والقديم بيتخلى عنه بـ SALE_PRICE_PERCENT٪ من سعره في كل الطرق. */

    /* نص واحد لسعر التخلي، عشان الرسالة والرقم ما يختلفوش في أي شاشة */
    function packWinSaleText(player) {
      const price = cardSalePrice(player);
      return price ? `تخلّى عنه بـ ${formatCoins(price)} 🪙` : "تخلّى عنه";
    }

    function packWinNoteHTML(player) {
      const price = cardSalePrice(player);
      return `تشكيلتك ممتلئة. لو استبدلت لاعب، القديم بيتخلى عنه بـ ${SALE_PRICE_PERCENT}٪ من سعره` +
        (price ? `، ولو تخلّيت عن ${esc(player.n)} هتاخد ${formatCoins(price)} 🪙` : "");
    }

    function packWinSaleSlots(player) {
      const club = guestProgress.club;
      if (!club) return [];
      return [...club.starters.map((name, index) => ({ name, area: "starter", index })),
        ...club.bench.map((name, index) => ({ name, area: "bench", index }))]
        .filter(slot => slot.name)
        .map(slot => ({ ...slot, player: findPlayer(slot.name) }))
        .filter(slot => slot.player && cardSalePrice(slot.player) > 0 && canPlayerUseSlot(cardRef(player), slot));
    }

    /* ===== فتح الحزمة على السيرفر ===== */
    /* السيرفر هو اللي بيختار الكارت، بيسجّل الفوز، وبيدفع التخلي. مسح الحفظة
       على الجهاز مايفتحش الحزمة من الأول، والكارت مايتدفعش عنه الكوينز مرتين. */
    function ggPackRpc(name, body) {
      if (!window.ggCloud || typeof window.ggCloud.rpc !== "function") return Promise.reject(new Error("no_cloud"));
      return window.ggCloud.rpc(name, body || {});
    }
    /* الضيف يفتح الحزم محليًا؛ لا نرسل طلبات فتح أو فرص للسيرفر. */
    function ggPackIsGuest() {
      try {
        return !window.ggCloud || typeof window.ggCloud.session !== "function" || !window.ggCloud.session();
      } catch (_) { return true; }
    }
    function ggPackOpenLocal(packId, eligible) {
      if (!ggPackIsGuest() || !freePackChances || !Array.isArray(eligible) || !eligible.length) return null;
      const winner = eligible[Math.floor(Math.random() * eligible.length)];
      const ref = winner && cardRef(winner);
      if (!winner || !ref) return null;
      if (packId === "star-keeper") {
        if (!starKeeperWonPlayers.includes(ref)) starKeeperWonPlayers.push(ref);
        if (!starKeeperPendingPlayers.includes(ref)) starKeeperPendingPlayers.push(ref);
        if (!saveStarKeeperPlayerClaims()) {
          starKeeperWonPlayers = starKeeperWonPlayers.filter(item => item !== ref);
          starKeeperPendingPlayers = starKeeperPendingPlayers.filter(item => item !== ref);
          return null;
        }
        starKeeperPackOpened = true;
        starKeeperPackWinner = ref;
        try {
          localStorage.setItem(STAR_KEEPER_PACK_OPENED_KEY, "true");
          localStorage.setItem(STAR_KEEPER_PACK_WINNER_KEY, ref);
        } catch (_) { }
      } else {
        if (!claimPackPlayer(packId, winner)) return null;
        if (!setPackPending(packId, ref, true)) return null;
      }
      freePackChances = Math.max(0, freePackChances - 1);
      savePackChances();
      return { status: "ok", card_ref: ref, name: winner.n, chances_left: freePackChances, local: true };
    }
    function packIdOfCard(player) {
      const ref = cardRef(player);
      try {
        const packs = window.GG_PACKS || {};
        for (const id of Object.keys(packs)) {
          const list = packs[id] && packs[id].players;
          if (Array.isArray(list) && list.some(card => cardRef(card) === ref)) return id;
        }
      } catch (_) { }
      return "star-keeper";
    }
    function ggPackSyncChances() {
      if (ggPackIsGuest()) return Promise.resolve(null);
      return ggPackRpc("gg_pack_chances").then(res => {
        const left = Number(res && res.chances_left);
        if (Number.isFinite(left)) { freePackChances = left; savePackChances(); }
        /* باكات مكافأة الديفيجن (من السيرفر) بتظهر كتذاكر لحد ما تتفتح */
        if (res && Array.isArray(res.grants)) {
          window.__ggDivGrants = res.grants.filter(g => /^div-/.test(String((g && g.pack) || "")));
        }
        return res;
      }).catch(() => null);
    }

    /* ===== باكات مكافأة الديفيجن ===== */
    function divisionPackLabel(id) {
      return ({ "div-90": "باك 90+", "div-92": "باك 92+", "div-95-icon": "باك نيمار 95+", "div-98-icon": "باك رونالدينيو 98+" })[id] || "باك الديفيجن";
    }
    function divisionGrantTilesHTML() {
      const list = window.__ggDivGrants || [];
      if (!list.length) return "";
      return list.map(g => `<button class="star-keeper-pack-tile div-pack-tile" data-div-pack="${esc(g.pack)}"><span class="star-keeper-pack-tile-copy"><b>${esc(divisionPackLabel(g.pack))}</b><small>مكافأة موسم الديفيجن · اضغط للفتح</small></span></button>`).join("");
    }
    async function openDivisionPack(packId, button, opts) {
      /* صوت الكشف جوه الضغطة نفسها (iOS) قبل أي await */
      if (typeof ggRevealUnlock === "function") ggRevealUnlock();
      if (button) button.disabled = true;
      let opened = null;
      try { opened = await ggPackOpenRemote(packId); } catch (_) { opened = null; }
      if (!opened || opened.status !== "ok") {
        if (button) button.disabled = false;
        toast(opened && opened.status === "all_won" ? "جمعت كل لاعبي الباك" : "الباك مش اتفتح — جرّب تاني");
        return;
      }
      freePackChances = Number.isFinite(Number(opened.chances_left)) ? Number(opened.chances_left) : freePackChances;
      savePackChances();
      /* الفوز بيتسجل على السيرفر، وبنحفظه على الجهاز كمان عشان مايضيعش لو التشكيلة فاضية */
      setPackPending(packId, opened.card_ref, true);
      const winner = await resolvePackWinner(opened.card_ref);
      if (!winner) {
        /* الكارت مش في كتالوج الجهاز (كروت الباكات الخاصة لسه بتنزل): بنعرضه من بيانات السيرفر
           نفسه — اسم وريتينج — بدل ما اللاعب يشوف «حدّث الصفحة» من غير كارت. */
        showDivisionRewardCard(opened, packId);
        if (!(opts && opts.noRerender)) renderPacksScreen();
        return;
      }
      /* كشف الكارت (١٠ ثواني) على باك مكافأة الديفيجن */
      try { if (typeof ggCardReveal === "function") await ggCardReveal(winner, { title: divisionPackLabel(packId) }); }
      catch (revealError) { console.warn("Card reveal failed.", revealError); }
      const result = addPackPlayerToClub(winner);
      if (result === "full") openPackWinChoice({ player: winner, onDone: () => renderPacksScreen() });
      else toast(`كسبت ${winner.n} من ${divisionPackLabel(packId)}`);
      if (!(opts && opts.noRerender)) renderPacksScreen();
    }
    /* كارت مكافأة الديفيجن لما الكارت نفسه لسه مش في كتالوج الجهاز */
    function showDivisionRewardCard(opened, packId) {
      const old = document.getElementById("div-pack-reveal");
      if (old) old.remove();
      const box = document.createElement("div");
      box.id = "div-pack-reveal";
      box.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(3,12,8,.78);backdrop-filter:blur(3px);padding:18px";
      box.innerHTML = `<div style="width:100%;max-width:340px;background:linear-gradient(160deg,#123a26,#0a1f14);border:1px solid rgba(46,224,138,.55);border-radius:18px;padding:18px;text-align:center;color:#eafff5;font-weight:800">
        <div style="font-size:12.5px;color:#9fb0a6">${esc(divisionPackLabel(packId))}</div>
        <div style="margin-top:10px;font-size:26px;font-weight:900">${esc(opened.name || "كارت")}</div>
        ${Number(opened.rating) ? `<div style="margin-top:6px;font-size:40px;font-weight:900;color:#2ee08a;direction:ltr">${Number(opened.rating)}</div>` : ""}
        ${opened.featured ? `<div style="margin-top:4px;font-size:12px;color:#f5c542">كارت مميز</div>` : ""}
        <div style="margin-top:10px;font-size:12px;color:#9fb0a6">الكارت اتسجل في حسابك وبيضاف لتشكيلتك</div>
        <button type="button" id="div-reveal-ok" style="margin-top:14px;width:100%;padding:11px;border-radius:12px;border:0;background:#2ee08a;color:#06140d;font:inherit;font-weight:900">تمام</button>
      </div>`;
      document.body.appendChild(box);
      const close = () => box.remove();
      box.querySelector("#div-reveal-ok").onclick = close;
      box.onclick = e => { if (e.target === box) close(); };
    }

    /* بتتنادى من شاشة الليج بعد استلام مكافأة الموسم: الباك بيتفتح على طول */
    window.ggPacksOpenDivision = openDivisionPack;
    function ggPackRefreshCounters() {
      const count = document.getElementById("keeper-opening-count") || document.getElementById("pack-opening-count");
      if (count) count.textContent = String(freePackChances);
      app.querySelectorAll(".star-keeper-pack-tile small").forEach(el => { el.textContent = `${freePackChances} فرصة فتح` });
    }
    function ggPackOpenRemote(packId) {
      return ggPackRpc("gg_pack_open", { p_pack: packId });
    }
    function ggPackSellRemote(packId, card) {
      return ggPackRpc("gg_pack_sell", { p_pack: packId, p_card: card }).then(res => {
        const balance = Number(res && res.balance);
        if (Number.isFinite(balance) && typeof ggWalletAdoptServer === "function") ggWalletAdoptServer(balance);
        if (typeof tradeInvSync === "function") { try { tradeInvSync(true); } catch (_) { } }
        return res;
      });
    }

    /* البيع: نفس رقم الرسالة بالظبط (cardSalePrice = 30٪)، ومفيش أي مسار تاني للسعر */
    function packWinSell(player) {
      const price = cardSalePrice(player);
      if (!price) { toast("سعر التخلي غير متاح"); return Promise.resolve(false) }
      /* الدفع بقى من السيرفر: gg_pack_sell بيتأكد إن الفوز مسجّل ومش اتباع قبل كده.
         لو رفض، الفوز بيفضل مسجّل واللاعب ياخده بعدين بدل ما يضيع. */
      return ggPackSellRemote(packIdOfCard(player), cardRef(player)).then(res => {
        if (!res || res.status !== "ok") {
          toast(res && res.status === "already_sold" ? "الكارت ده اتباع قبل كده" : "السيرفر رفض التخلي — الكارت لسه معاك");
          return false;
        }
        toast(`تم التخلي عن ${player.n} · +${formatCoins(Number(res.coins || res.price || price))} 🪙`);
        return true;
      }).catch(() => { toast("مفيش نت — الكارت لسه معاك، جرّب تاني"); return false; });
    }

    /* الاستبدال: الجديد بيدخل مكان القديم، والقديم بيتخلى عنه بـ 30٪ */
    function packWinSwap(player, slot) {
      const club = guestProgress.club;
      const key = slot.area === "starter" ? "starters" : "bench";
      const oldName = club && club[key][slot.index];
      const oldPlayer = oldName && findPlayer(oldName);
      const ref = cardRef(player);
      if (!club || !oldPlayer || !canPlayerUseSlot(ref, { area: slot.area, index: slot.index })) {
        toast("اختار مكانًا مناسبًا");
        return Promise.resolve(null);
      }
      const price = cardSalePrice(oldPlayer);
      if (!price) { toast("سعر التخلي عن اللاعب المحدد غير متاح"); return Promise.resolve(null) }
      if (guestProgress.coins > Number.MAX_SAFE_INTEGER - price) { toast("رصيدك وصل للحد الأقصى للكوينز"); return Promise.resolve(null) }
      /* القديم بيتخلى عنه: السيرفر بيدفع الأول، ولو رفض مفيش استبدال والقديم بيفضل مكانه. */
      return ggReleaseThen(oldName, "club_player", price, (paid, local) => {
        const nowClub = guestProgress.club;
        if (!nowClub || nowClub[key][slot.index] !== oldName) {
          toast("اللاعب مش في مكانه — اعمل reload");
          return;
        }
        const previous = snapshotClubProgress();
        if (local) { ggCoinTag("release", "pack_swap"); guestProgress.coins += paid; }
        delete nowClub.assetCosts.players[oldName];
        nowClub[key][slot.index] = ref;
        nowClub.assetCosts.players[ref] = 0;
        if (!commitClubProgress(previous)) return;
        if (typeof ggMarkOwned === "function") ggMarkOwned(ref);
        toast(`اتضاف ${player.n} واتخلى عن ${oldPlayer.n} · +${formatCoins(paid)} 🪙`);
      }).then(ok => (ok ? price : null));
    }

    /* الفلو الوحيد: اختيار → استبدال أو تخلي، والرقم ظاهر قبل التأكيد */
    function openPackWinChoice(options) {
      const player = options && options.player;
      if (!player) return;
      const overlayId = "pack-win-choice";
      document.getElementById(overlayId)?.remove();
      const overlay = document.createElement("div");
      overlay.id = overlayId;
      overlay.className = "pick-overlay sale-overlay";
      const close = () => overlay.remove();
      const finish = () => {
        close();
        if (typeof options.onDone === "function") options.onDone();
      };

      const showChoice = () => {
        const sellPrice = cardSalePrice(player);
        /* التشكيلة مليانة ومفيش خانة: لازم يبقى فيه طريق لأضافي بدل ما اللاعب يضيع */
        const canStore = options.allowStore !== false && typeof addToClubStore === "function" &&
          findPlayerSlot(player, null) === null;
        overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
          <div class="pick-dialog-title">كسبت ${esc(player.n)} · ${player.r}</div>
          <p class="note">${packWinNoteHTML(player)}</p>
          <button class="btn w" type="button" id="pack-win-replace">استبدال لاعب من التشكيلة</button>
          <button class="btn g w mt-s" type="button" id="pack-win-sell">${sellPrice ? `التخلي عن ${esc(player.n)} · +${formatCoins(sellPrice)} 🪙` : "التخلي عن اللاعب الفائز"}</button>
          ${canStore ? `<button class="btn g w mt-s" type="button" id="pack-win-store">حطه في أضافي</button>` : ""}
          ${options.allowLater === false ? "" : `<button class="btn g w mt-s" type="button" id="pack-win-later">لاحقًا</button>`}
        </div>`;
        if (!overlay.isConnected) document.body.appendChild(overlay);
        overlay.querySelector("#pack-win-replace").onclick = showReplaceList;
        overlay.querySelector("#pack-win-sell").onclick = () => { packWinSell(player).then(ok => { if (ok) finish() }) };
        const storeButton = overlay.querySelector("#pack-win-store");
        if (storeButton) storeButton.onclick = () => {
          if (!storePackWin(player)) return toast("تعذر حفظ اللاعب في أضافي");
          toast(`تشكيلتك كاملة · اتحفظ ${player.n} في أضافي اللاعبين`);
          finish();
        };
        const later = overlay.querySelector("#pack-win-later");
        if (later) later.onclick = () => {
          close();
          if (typeof options.onLater === "function") options.onLater();
        };
      };

      const showReplaceList = () => {
        const slots = packWinSaleSlots(player);
        overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
          <div class="pick-dialog-title">اختار لاعبًا للاستبدال</div>
          <p class="note">اللاعب القديم بيتخلى عنه بـ ${SALE_PRICE_PERCENT}٪ من سعره.</p>
          ${slots.length ? "" : `<p class="note">مفيش خانة مناسبة للاستبدال؛ تقدر تتخلى عن اللاعب الفائز.</p>`}
          <div class="rows">${slots.map((slot, index) => `<button class="row" type="button" data-pack-win-slot="${index}"><span class="n">${esc(slot.player.n)} · ${slot.player.r}</span><span class="v">تخلي · ${formatCoins(cardSalePrice(slot.player))} 🪙</span></button>`).join("")}</div>
          <button class="btn g w mt" type="button" id="pack-win-back">رجوع</button></div>`;
        overlay.querySelector("#pack-win-back").onclick = showChoice;
        overlay.querySelectorAll("[data-pack-win-slot]").forEach(button => button.onclick = () =>
          showReplaceConfirm(slots[Number(button.dataset.packWinSlot)]));
      };

      /* خطوة التأكيد: الرقم اللي هيتاخد مكتوب قبل ما يدوس تأكيد */
      const showReplaceConfirm = slot => {
        const price = slot && slot.player ? cardSalePrice(slot.player) : null;
        if (!slot || !price) return showReplaceList();
        overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
          <div class="pick-dialog-title">تأكيد الاستبدال</div>
          <p class="note">هيخرج ${esc(slot.player.n)} · ${slot.player.r} ويتضاف ${esc(player.n)} · ${player.r}.</p>
          <p class="note">هتاخد ${formatCoins(price)} 🪙 · ${SALE_PRICE_PERCENT}٪ من سعر ${esc(slot.player.n)}.</p>
          <button class="btn" type="button" id="pack-win-confirm">تأكيد · +${formatCoins(price)} 🪙</button>
          <button class="btn g w mt-s" type="button" id="pack-win-cancel">رجوع</button></div>`;
        overlay.querySelector("#pack-win-confirm").onclick = () => { packWinSwap(player, slot).then(price => { if (price !== null) finish() }) };
        overlay.querySelector("#pack-win-cancel").onclick = showReplaceList;
      };

      showChoice();
    }

    /* الفرق الوحيد بين الحزم: قائمة الانتظار اللي بتتشال والشاشة اللي بتتحدث */
    function finishStarKeeperWin(player) {
      starKeeperPendingPlayers = starKeeperPendingPlayers.filter(pending => pending !== cardRef(player));
      saveStarKeeperPlayerClaims();
      screenStarKeeperPackDetails();
    }

    function finishPackWin(player, packId) {
      clearPackPending(cardRef(player));
      screenPackDetails(packId);
    }

    function starKeeperCoverHTML() {
      const owned = ownedCardRefs();
      return `<div class="star-keeper-cover">${["Peter Schmeichel", "Jan Oblak", "David Raya"].map(name => findPlayer(name)).filter(Boolean)
        .sort((a, b) => b.r - a.r).map(player => `<div class="star-keeper-cover-card ${starKeeperWonPlayers.includes(cardRef(player)) || owned.has(cardRef(player)) ? "is-owned" : ""}">${cardHTML(player, "pack-player-card")}</div>`).join("")}</div>`;
    }

    /* كروت الحزم مش كلها في كتالوج اللعبة، والـid بتاعها بيتحسب من اسم الصورة.
       بنسجّلها أول ما ملف الحزم يتحمّل عشان card_ref اللي السيرفر بيرجّعه يتحل،
       ووسم «فزت به» يبان، والكارت اللي كسبته مايفضلش معروض كإنه متاح. */
    function indexPackCards() {
      try {
        const packs = window.GG_PACKS;
        if (!packs || typeof packs !== "object" || typeof cardIdFor !== "function") return 0;
        let added = 0;
        Object.values(packs).forEach(pack => {
          const players = pack && Array.isArray(pack.players) ? pack.players : [];
          players.forEach(player => {
            if (!player || typeof player !== "object" || typeof player.n !== "string") return;
            if (!player.id) player.id = cardIdFor(player);
            if (!player.id || findPlayer(player.id)) return;
            if (typeof registerPackPlayer === "function" && registerPackPlayer(player)) added++;
          });
        });
        return added;
      } catch (_) { return 0; }
    }

    let packsLoadPromise = null;
    function loadPacks() {
      if (window.GG_PACKS) { indexPackCards(); return Promise.resolve(window.GG_PACKS); }
      if (!packsLoadPromise) {
        packsLoadPromise = new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = `./packs/gg-packs.js?v=${typeof V !== "undefined" ? V : Date.now()}`;
          script.onload = () => {
            if (window.assetManager && typeof window.assetManager.addPackArt === "function") window.assetManager.addPackArt();
            indexPackCards();
            resolve(window.GG_PACKS || {});
          };
          script.onerror = () => { packsLoadPromise = null; reject(new Error("Pack file failed to load")) };
          document.head.appendChild(script);
        });
      }
      return packsLoadPromise;
    }

    /* كل الكروت اللي مع اللاعب: التشكيلة + أضافي. الحزم بتستخدمها عشان الكارت
       اللي كسبته مايفضلش معروض كإنه متاح (ومينفعش يتكسب تاني من غير ما يبان). */
    function ownedCardRefs() {
      const refs = new Set();
      try {
        const club = guestProgress.club;
        if (club) {
          (club.starters || []).forEach(ref => { if (ref) refs.add(ref) });
          (club.bench || []).forEach(ref => { if (ref) refs.add(ref) });
        }
        if (typeof loadClubStore === "function") loadClubStore().forEach(ref => { if (ref) refs.add(ref) });
      } catch (_) { }
      return refs;
    }

    function validPack(pack) {
      return !!pack && typeof pack.id === "string" && !!pack.id && typeof pack.name === "string" &&
        Array.isArray(pack.players) && pack.players.length > 0 &&
        pack.players.every(player => validPackPlayer(player, player && player.n)) &&
        new Set(pack.players.map(player => player.n)).size === pack.players.length;
    }

    function currentPack(packId) {
      const pack = window.GG_PACKS && window.GG_PACKS[packId];
      return validPack(pack) ? pack : null;
    }

    function packCoverHTML(pack) {
      const owned = ownedCardRefs();
      return `<div class="star-keeper-cover">${pack.players.slice().sort((a, b) => b.r - a.r).slice(0, 3)
        .map(player => `<div class="star-keeper-cover-card ${packWonName(pack.id, cardRef(player)) || owned.has(cardRef(player)) ? "is-owned" : ""}">${cardHTML(player, "pack-player-card")}</div>`).join("")}</div>`;
    }

    function renderPacksScreen() {
      ensureStarKeeperPack();
      indexPackCards();
      processPendingPackPlayers();
      const packs = Object.values(window.GG_PACKS || {}).filter(validPack);
      app.innerHTML = `<div class="hdr"><div class="l"><span class="pos">الحزم</span><span class="cnt">${freePackChances} فرصة فتح متاحة</span></div><button class="btn g sm" id="bk">رجوع</button></div>
        <button class="star-keeper-pack-tile" id="open-star-keeper-pack"><span class="star-keeper-pack-tile-copy"><b>حزمة حارس نجم</b><small>${freePackChances} فرصة فتح</small></span>${starKeeperCoverHTML()}</button>
        ${packs.map(pack => `<button class="star-keeper-pack-tile" data-open-pack="${esc(pack.id)}"><span class="star-keeper-pack-tile-copy"><b>${esc(pack.name)}</b><small>${freePackChances} فرصة فتح</small></span>${packCoverHTML(pack)}</button>`).join("")}
        ${divisionGrantTilesHTML()}`;
      $("bk").onclick = () => navBack(screenHome);
      $("open-star-keeper-pack").onclick = screenStarKeeperPackDetails;
      app.querySelectorAll("[data-open-pack]").forEach(button => button.onclick = () => screenPackDetails(button.dataset.openPack));
      app.querySelectorAll("[data-div-pack]").forEach(button => button.onclick = () => openDivisionPack(button.dataset.divPack, button));
      ggPackSyncChances().then(() => {
        ggPackRefreshCounters();
        const sig = (window.__ggDivGrants || []).map(g => g.pack).join(",");
        if (sig !== (window.__ggDivSig || "")) { window.__ggDivSig = sig; renderPacksScreen(); }
      });
    }

    function screenPacks() {
      _origPush(() => screenPacks(), "packs");
      if (!window.GG_PACKS) {
        app.innerHTML = `<div class="hdr"><div class="l"><span class="pos">الحزم</span></div><button class="btn g sm" id="bk">رجوع</button></div><p class="note">بنحمّل ملف الحزم…</p>`;
        $("bk").onclick = () => navBack(screenHome);
        loadPacks().then(renderPacksScreen).catch(error => {
          console.warn("Could not load packs.", error);
          renderPacksScreen();
          toast("تعذر تحميل الحزم — جرّب تاني");
        });
        return;
      }
      renderPacksScreen();
    }

    async function animateStarKeeperPackOpening(winnerName) {
      const cards = Array.from(app.querySelectorAll(".keeper-pack-row:not(.is-owned)"));
      const winnerIndex = cards.findIndex(card => card.dataset.playerName === winnerName);
      if (!cards.length || winnerIndex < 0) return;
      const loops = cards.length * 3;
      const steps = loops + ((winnerIndex - ((loops - 1) % cards.length) + cards.length) % cards.length);
      for (let step = 0; step < steps; step++) {
        cards.forEach(card => card.classList.remove("opening-highlight"));
        const card = cards[step % cards.length];
        card.classList.add("opening-highlight");
        const rect = card.getBoundingClientRect();
        if (rect.top < 72 || rect.bottom > window.innerHeight - 56) card.scrollIntoView({ behavior: "smooth", block: "center" });
        const easing = Math.max(0, step - Math.floor(steps * .52));
        await new Promise(resolve => setTimeout(resolve, Math.min(360, 48 + Math.pow(easing, 1.55) * 1.5)));
      }
      cards.forEach(card => card.classList.remove("opening-highlight"));
      cards[winnerIndex].classList.add("is-winner");
    }

    function screenStarKeeperPackDetails() {
      _origPush(() => screenStarKeeperPackDetails(), "star-keeper-pack");
      const packPlayers = ensureStarKeeperPack();
      processPendingStarKeeperPlayers();
      const available = availableStarKeeperPlayers(packPlayers);
      const pending = starKeeperPendingPlayers.map(name => findPlayer(name)).find(Boolean);
      const ownedRefs = ownedCardRefs();
      const storeRefs = new Set(typeof loadClubStore === "function" ? loadClubStore() : []);
      app.innerHTML = `<div class="hdr"><div class="l"><span class="pos">حزمة حارس نجم</span><span class="cnt">11 حارسًا · <span id="keeper-opening-count">${freePackChances}</span> فرصة فتح</span></div><button class="btn g sm" id="bk">رجوع</button></div>
        ${pending ? `<div class="star-keeper-winner">${guestProgress.club ? `اختار مكانًا لـ${esc(pending.n)} أو ${packWinSaleText(pending)}.` : `${esc(pending.n)} محفوظ وسيضاف لتشكيلتك بعد اختيارها.`}<button class="btn g w mt-s" id="manage-pending-keeper">التصرف في اللاعب الفائز</button></div>` : ""}
        <div class="sec-title">اللاعبون داخل الحزمة · ${packPlayers.length}</div>
        <div class="keeper-pack-list">${packPlayers.map((player, index) => { const owned = starKeeperWonPlayers.includes(cardRef(player)) || ownedRefs.has(cardRef(player)); const tag = starKeeperWonPlayers.includes(cardRef(player)) ? "فزت به" : owned ? (storeRefs.has(cardRef(player)) ? "في أضافي" : "في تشكيلتك") : ""; return `<div class="keeper-pack-row ${owned ? "is-owned" : ""}" data-pack-index="${index}" data-player-name="${esc(player.n)}">${cardHTML(player, "pack-player-card")}${tag ? `<span class="keeper-pack-owned-tag">${tag}</span>` : ""}</div>` }).join("")}</div>
        <button class="btn ${freePackChances > 0 && available.length ? "" : "g"} w mt" id="buy-star-keeper-pack" ${freePackChances > 0 && available.length ? "" : "disabled"}>${!available.length ? "تم جمع كل لاعبي الحزمة" : freePackChances > 0 ? `فتح الحزمة مجانًا · ${freePackChances} فرصة` : "لا توجد فرص فتح"}</button>`;
      $("bk").onclick = () => navBack(screenPacks);
      if ($("manage-pending-keeper")) $("manage-pending-keeper").onclick = () => {
        if (!guestProgress.club) return screenClubFormations();
        const status = addWonKeeperToClub(pending);
        if (status === "added" || status === "already-owned" || status === "storage") return screenStarKeeperPackDetails();
        if (status === "full") return openPackWinChoice({ player: pending, onDone: () => finishStarKeeperWin(pending) });
      };
      ggPackSyncChances().then(() => ggPackRefreshCounters());
      $("buy-star-keeper-pack").onclick = async event => {
        /* فتح صوت الكشف لازم يحصل جوه الضغطة نفسها (iOS) قبل أي await */
        if (typeof ggRevealUnlock === "function") ggRevealUnlock();
        const eligible = availableStarKeeperPlayers(packPlayers);
        if (!freePackChances || !eligible.length) return;
        const button = event.currentTarget, back = $("bk");
        button.disabled = true; if (back) back.disabled = true;
        button.textContent = "جاري فتح الحزمة…";
        let opened = null;
        if (ggPackIsGuest()) {
          opened = ggPackOpenLocal("star-keeper", eligible);
        } else {
          try { opened = await ggPackOpenRemote("star-keeper"); } catch (_) { opened = null; }
        }
        if (!opened || opened.status !== "ok") {
          ggPackRefreshCounters();
          button.disabled = false; button.classList.remove("g");
          button.textContent = freePackChances > 0 ? `فتح الحزمة مجانًا · ${freePackChances} فرصة` : "لا توجد فرص فتح";
          if (back) back.disabled = false;
          return toast(freePackChances > 0 ? "تعذر فتح الحزمة وحفظ النتيجة — فرصك محفوظة، جرّب تاني" : "لا توجد فرص فتح");
        }
        const winner = await resolvePackWinner(opened.card_ref);
        if (!winner) {
          /* الفوز مسجل على السيرفر والكارت في الحساب. منسيبش اللاعب من غير كارت
             ولا إشعار: بنحفظ الانتظار ونقولله اسم اللي كسبه من رد السيرفر. */
          if (!starKeeperPendingPlayers.includes(opened.card_ref)) starKeeperPendingPlayers.push(opened.card_ref);
          saveStarKeeperPlayerClaims();
          if (back) back.disabled = false;
          button.disabled = false; button.classList.remove("g");
          button.textContent = freePackChances ? `فتح الحزمة مجانًا · ${freePackChances} فرصة` : "لا توجد فرص فتح";
          return toast(opened.name ? `كسبت ${opened.name} · اتسجل في حسابك وبيظهر أول ما الصفحة تتحدّث` : "اتفتحت الحزمة والكارت اتسجل في حسابك · حدّث الصفحة");
        }
        freePackChances = Number.isFinite(Number(opened.chances_left)) ? Number(opened.chances_left) : Math.max(0, freePackChances - 1);
        starKeeperPackOpened = true;
        starKeeperPackWinner = opened.card_ref;
        if (!starKeeperWonPlayers.includes(opened.card_ref)) starKeeperWonPlayers.push(opened.card_ref);
        if (!starKeeperPendingPlayers.includes(opened.card_ref)) starKeeperPendingPlayers.push(opened.card_ref);
        saveStarKeeperPlayerClaims(); savePackChances();
        try { localStorage.setItem(STAR_KEEPER_PACK_OPENED_KEY, "true"); localStorage.setItem(STAR_KEEPER_PACK_WINNER_KEY, cardRef(winner)) } catch (_) { }
        const count = $("keeper-opening-count"); if (count) count.textContent = String(freePackChances);
        button.textContent = "جاري فتح الحزمة…";
        await animateStarKeeperPackOpening(winner.n);
        /* كشف الكارت (١٠ ثواني): بياخد الكارت اللي كسبه ويركبه على الأنيميشن */
        try { if (typeof ggCardReveal === "function") await ggCardReveal(winner, { title: "كأس حارس النجوم" }); }
        catch (revealError) { console.warn("Card reveal failed.", revealError); }
        const winnerCard = Array.from(app.querySelectorAll(".keeper-pack-row")).find(card => card.dataset.playerName === winner.n);
        if (winnerCard) { winnerCard.classList.add("is-owned"); winnerCard.insertAdjacentHTML("beforeend", `<span class="keeper-pack-owned-tag">فزت به</span>`) }
        const result = addWonKeeperToClub(winner);
        const remaining = availableStarKeeperPlayers(packPlayers).length;
        button.disabled = !freePackChances || !remaining;
        button.classList.toggle("g", button.disabled);
        button.textContent = !remaining ? "تم جمع كل لاعبي الحزمة" : freePackChances ? `فتح الحزمة مجانًا · ${freePackChances} فرصة` : "لا توجد فرص فتح";
        if (back) back.disabled = false;
        if (result === "full") openPackWinChoice({ player: winner, onDone: () => finishStarKeeperWin(winner) });
        else if (result === "added") toast(`كسبت ${winner.n} واتضاف للتشكيلة مجانًا`);
        else if (result === "storage") toast(`كسبت ${winner.n} · تشكيلتك كاملة · اتحفظ في أضافي اللاعبين`);
        else if (result === "no-club") toast(`كسبت ${winner.n} · اختار تشكيلتك عشان يتضاف`);
        else if (result === "save-failed") toast("كسبت اللاعب، لكن تعذر حفظ إضافته للتشكيلة");
        else toast(`كسبت ${winner.n}`);
      };
    }

    function packEligiblePlayers(pack) {
      const owned = ownedCardRefs();
      return pack.players.filter(player => !packWonName(pack.id, cardRef(player)) && !owned.has(cardRef(player)));
    }

    /* التشكيلة كاملة: اللاعب بيتحفظ في أضافي اللاعبين بدل ما يضيع — نفس مسار السوق.
       بنسجّله الأول عشان أضافي بيحفظ الـid وبيتحل بـfindPlayer وقت العرض. */
    function storePackWin(player) {
      if (!player || typeof addToClubStore !== "function") return false;
      if (!player.id) player.id = cardIdFor(player);
      if (!player.id) return false;
      if (!findPlayer(player.id) && typeof registerPackPlayer === "function" && !registerPackPlayer(player)) return false;
      return !!addToClubStore(player);
    }

    function addPackPlayerToClub(player) {
      const club = guestProgress.club;
      if (!club) return "no-club";
      const ref = cardRef(player);
      const owned = [...club.starters, ...club.bench].filter(Boolean);
      if (owned.includes(ref) || clubHasOtherVersion(club, player, null)) { clearPackPending(ref); return "already-owned" }
      const slot = findPlayerSlot(player, null);
      if (!slot) {
        if (!storePackWin(player)) return "full";
        clearPackPending(ref);
        return "storage";
      }
      const previous = snapshotClubProgress();
      club[slot.key][slot.index] = ref;
      club.assetCosts.players[ref] = 0;
      if (!commitClubProgress(previous)) return "save-failed";
      if (typeof ggMarkOwned === "function") ggMarkOwned(ref);
      clearPackPending(ref);
      return "added";
    }

    /* ملف الحزم (packs/gg-packs.js) بيتحمّل لما شاشة الحزم تفتح بس. أي فتح حزمة
       من مكان تاني بيرجع card_ref مش معروف على الجهاز، والفوز بيتسجل على السيرفر
       والفرصة بتتحرق من غير كارت ولا إشعار. بنحمّل الملف ونعيد المحاولة. */
    async function resolvePackWinner(ref) {
      let player = findPlayer(ref);
      if (player) return player;
      try { await loadPacks(); } catch (_) { }
      indexPackCards();
      return findPlayer(ref);
    }

    function processPendingPackPlayers() {
      if (!guestProgress.club || !packPending.length) return;
      for (const entry of packPending.slice()) {
        const player = findPlayer(entry.ref);
        /* الكارت لسه مش معروف (ملف الحزم ماتحمّلش): بنسيب الانتظار مكانه بدل
           ما نمسحه، وإلا الفوز يضيع من على الجهاز خالص. */
        if (!player) continue;
        if (addPackPlayerToClub(player) === "full") break;
      }
    }

    function screenPackDetails(packId) {
      const pack = currentPack(packId);
      if (!pack) { toast("الحزمة غير متاحة"); return navRedirect(screenPacks) }
      _origPush(() => screenPackDetails(packId), "pack-" + packId);
      indexPackCards();
      processPendingPackPlayers();
      const available = packEligiblePlayers(pack);
      const sortedPlayers = pack.players.slice().sort((a, b) => b.r - a.r);
      const pending = pendingPackPlayers(packId)[0];
      const ownedRefs = ownedCardRefs();
      const storeRefs = new Set(typeof loadClubStore === "function" ? loadClubStore() : []);
      app.innerHTML = `<div class="hdr"><div class="l"><span class="pos">${esc(pack.name)}</span><span class="cnt">${pack.players.length} لاعب · <span id="pack-opening-count">${freePackChances}</span> فرصة فتح</span></div><button class="btn g sm" id="bk">رجوع</button></div>
        ${pending ? `<div class="star-keeper-winner">${guestProgress.club ? `اختار مكانًا لـ${esc(pending.n)} أو ${packWinSaleText(pending)}.` : `${esc(pending.n)} محفوظ وسيضاف لتشكيلتك بعد اختيارها.`}<button class="btn g w mt-s" id="manage-pending-pack">التصرف في اللاعب الفائز</button></div>` : ""}
        <div class="sec-title">اللاعبون داخل الحزمة · ${pack.players.length}</div>
        <div class="keeper-pack-list">${sortedPlayers.map((player, index) => {
          const won = packWonName(pack.id, cardRef(player));
          const owned = won || ownedRefs.has(cardRef(player));
          const tag = won ? "فزت به" : owned ? (storeRefs.has(cardRef(player)) ? "في أضافي" : "في تشكيلتك") : "";
          return `<div class="keeper-pack-row ${owned ? "is-owned" : ""}" data-pack-index="${index}" data-player-name="${esc(player.n)}">${cardHTML(player, "pack-player-card")}${tag ? `<span class="keeper-pack-owned-tag">${tag}</span>` : ""}</div>`;
        }).join("")}</div>
        <button class="btn ${freePackChances > 0 && available.length ? "" : "g"} w mt" id="open-pack" ${freePackChances > 0 && available.length ? "" : "disabled"}>${!available.length ? "تم جمع كل لاعبي الحزمة" : freePackChances > 0 ? `فتح الحزمة مجانًا · ${freePackChances} فرصة` : "لا توجد فرص فتح"}</button>`;
      $("bk").onclick = () => navBack(screenPacks);
      if ($("manage-pending-pack")) $("manage-pending-pack").onclick = () => {
        if (!guestProgress.club) return screenClubFormations();
        const status = addPackPlayerToClub(pending);
        if (status === "added" || status === "already-owned" || status === "storage") return screenPackDetails(packId);
        if (status === "full") return openPackWinChoice({ player: pending, onDone: () => finishPackWin(pending, packId) });
      };
      ggPackSyncChances().then(() => ggPackRefreshCounters());
      $("open-pack").onclick = async event => {
        /* فتح صوت الكشف لازم يحصل جوه الضغطة نفسها (iOS) قبل أي await */
        if (typeof ggRevealUnlock === "function") ggRevealUnlock();
        const eligible = packEligiblePlayers(pack);
        if (!freePackChances || !eligible.length) return;
        const button = event.currentTarget, back = $("bk");
        button.disabled = true; if (back) back.disabled = true;
        button.textContent = "جاري فتح الحزمة…";
        let opened = null;
        if (ggPackIsGuest()) {
          opened = ggPackOpenLocal(pack.id, eligible);
        } else {
          try { opened = await ggPackOpenRemote(pack.id); } catch (_) { opened = null; }
        }
        if (!opened || opened.status !== "ok") {
          ggPackRefreshCounters();
          button.disabled = false; button.classList.remove("g");
          button.textContent = freePackChances > 0 ? `فتح الحزمة مجانًا · ${freePackChances} فرصة` : "لا توجد فرص فتح";
          if (back) back.disabled = false;
          return toast(freePackChances > 0 ? "تعذر فتح الحزمة وحفظ النتيجة — فرصك محفوظة، جرّب تاني" : "لا توجد فرص فتح");
        }
        const winner = await resolvePackWinner(opened.card_ref);
        if (!winner) {
          /* نفس السبب: الفوز محفوظ على السيرفر، والكارت هيتحل أول ما ملف الحزم
             يتحدّث. بنسجّل الانتظار بدل ما الفرصة تضيع في صمت. */
          setPackPending(pack.id, opened.card_ref, true);
          if (back) back.disabled = false;
          button.disabled = false; button.classList.remove("g");
          button.textContent = freePackChances ? `فتح الحزمة مجانًا · ${freePackChances} فرصة` : "لا توجد فرص فتح";
          return toast(opened.name ? `كسبت ${opened.name} · اتسجل في حسابك وبيظهر أول ما الصفحة تتحدّث` : "اتفتحت الحزمة والكارت اتسجل في حسابك · حدّث الصفحة");
        }
        freePackChances = Number.isFinite(Number(opened.chances_left)) ? Number(opened.chances_left) : Math.max(0, freePackChances - 1);
        setPackPending(pack.id, opened.card_ref, true);
        savePackChances();
        const count = $("pack-opening-count"); if (count) count.textContent = String(freePackChances);
        button.textContent = "جاري فتح الحزمة…";
        await animateStarKeeperPackOpening(winner.n);
        /* كشف الكارت (١٠ ثواني): نفس الأنيميشن على كارت الحزمة اللي كسبه */
        try { if (typeof ggCardReveal === "function") await ggCardReveal(winner, { title: pack && pack.name }); }
        catch (revealError) { console.warn("Card reveal failed.", revealError); }
        const winnerCard = Array.from(app.querySelectorAll(".keeper-pack-row")).find(card => card.dataset.playerName === winner.n);
        if (winnerCard) { winnerCard.classList.add("is-owned"); winnerCard.insertAdjacentHTML("beforeend", `<span class="keeper-pack-owned-tag">فزت به</span>`) }
        const result = addPackPlayerToClub(winner);
        const remaining = packEligiblePlayers(pack).length;
        button.disabled = !freePackChances || !remaining;
        button.classList.toggle("g", button.disabled);
        button.textContent = !remaining ? "تم جمع كل لاعبي الحزمة" : freePackChances ? `فتح الحزمة مجانًا · ${freePackChances} فرصة` : "لا توجد فرص فتح";
        if (back) back.disabled = false;
        if (result === "full") openPackWinChoice({ player: winner, onDone: () => finishPackWin(winner, pack.id) });
        else if (result === "added") toast(`كسبت ${winner.n} واتضاف للتشكيلة مجانًا`);
        else if (result === "storage") toast(`كسبت ${winner.n} · تشكيلتك كاملة · اتحفظ في أضافي اللاعبين`);
        else if (result === "no-club") toast(`كسبت ${winner.n} · اختار تشكيلتك عشان يتضاف`);
        else if (result === "save-failed") toast("كسبت اللاعب، لكن تعذر حفظ إضافته للتشكيلة");
        else toast(`كسبت ${winner.n}`);
      };
    }

    /* كروت الحزم (زي قلوب الدفاع) مش في كتالوج اللعبة، فبتتسجّل في الرستر من ملف
       الحزم نفسه. الملف بيتحمّل مع اللعبة، بس indexPackCards كان بيتنادى وقت فتح
       شاشة الحزم فقط، فكان card_ref اللي السيرفر بيرجّعه مش بيتحل، والفتح يقول
       «تعذر تحميل الكارت» والفرصة تتحرق. بنسجّلها أول ما الصفحة تفتح. */
    if (window.GG_PACKS && typeof indexPackCards === "function") {
      try { indexPackCards(); } catch (_) { }
    }
