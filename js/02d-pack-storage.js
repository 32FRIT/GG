/* ================= PACK STORAGE · js/02d-pack-storage.js ================= */
/* تخزين الحزم: مفاتيح التخزين، رستر الحزم وملكيتها، فرص الفتح، ولاعبين حارس نجم.
   بيتحمّل قبل 02-helpers لأن findPlayer بيقرأ رستر الحزم، وحمل تقدّم اللاعب بيستعمل findPlayer.
   بيستعمل readFlag/writeFlag/grantTournamentGift من 01b-tournaments.js. */

    /* كارت موجود في الرستر أو في الكتالوج (بدون الاعتماد على 02-helpers).
       المدخل ممكن يكون id كارت أو اسم (حفظة قديمة). بيرجع كارت أو null. */
    function findPlayer(ref) {
      if (typeof ref !== "string" || !ref) return null;
      return packRoster[ref] || cardOf(ref) || null;
    }
    /* أي مرجع محفوظ (اسم قديم أو id) → id كارت. الرستر بياخد الأولوية. */
    function packRefOf(ref) {
      if (typeof ref !== "string" || !ref) return "";
      if (packRoster[ref]) return ref;
      const byName = packRosterByName.get(ref);
      if (byName) return byName;
      return cardIdOfRef(ref);
    }
    function packHasPlayer(ref) {
      return !!findPlayer(packRefOf(ref) || ref);
    }
    const PACK_CHANCES_KEY = "gg_pack_chances_v1";
    const STAR_KEEPER_PACK_KEY = "gg_star_keeper_pack_v1";
    const STAR_KEEPER_PACK_OPENED_KEY = "gg_star_keeper_pack_opened_v1";
    const STAR_KEEPER_PACK_WINNER_KEY = "gg_star_keeper_pack_winner_v1";
    const STAR_KEEPER_FREE_OPENING_KEY = "gg_star_keeper_free_opening_granted_v1";
    const STAR_KEEPER_WON_PLAYERS_KEY = "gg_star_keeper_won_players_v1";
    const STAR_KEEPER_PENDING_PLAYERS_KEY = "gg_star_keeper_pending_players_v1";
    const PACK_START_GIFTS_KEY = "gg_pack_start_gifts_v1";
    const PACK_ROSTER_KEY = "gg_pack_players_v1";
    const PACK_CLAIMS_KEY = "gg_pack_claims_v1";
    const PACK_PENDING_KEY = "gg_pack_pending_v1";
    let packRoster = {};
    let packRosterByName = new Map();
    let packClaims = {};
    let packPending = [];
    function indexPackRoster() {
      packRosterByName = new Map(Object.values(packRoster).filter(player => player && player.n).map(player => [player.n, player.id]));
    }

    function validPackPlayer(player, ref) {
      const refOk = ref === undefined || ref === null || ref === "" ||
        cardIdFor(player) === ref || (!!player && player.n === ref);
      return !!player && typeof player === "object" && typeof player.n === "string" && refOk &&
        ["G", "D", "M", "F"].includes(player.p) &&
        typeof player.role === "string" && !!POSITION_GROUP[player.role] &&
        Number.isInteger(player.r) && player.r >= 1 && player.r <= 99 &&
        typeof player.nat === "string" && typeof player.club === "string";
    }

    function readStoredJSON(key, fallback) {
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || "null");
        return parsed == null ? fallback : parsed;
      } catch (error) {
        return fallback;
      }
    }

    function savePackRoster() {
      try { localStorage.setItem(PACK_ROSTER_KEY, JSON.stringify(packRoster)); return true }
      catch (error) { console.warn("Could not save pack players.", error); return false }
    }

    function savePackClaims() {
      try { localStorage.setItem(PACK_CLAIMS_KEY, JSON.stringify(packClaims)); return true }
      catch (error) { console.warn("Could not save pack claims.", error); return false }
    }

    function savePackPending() {
      try { localStorage.setItem(PACK_PENDING_KEY, JSON.stringify(packPending)); return true }
      catch (error) { console.warn("Could not save pending pack players.", error); return false }
    }

    (() => {
      let migrated = false;
      const savedRoster = readStoredJSON(PACK_ROSTER_KEY, {});
      if (savedRoster && typeof savedRoster === "object" && !Array.isArray(savedRoster)) {
        Object.entries(savedRoster).forEach(([key, player]) => {
          if (!player || typeof player !== "object") return;
          /* المفتاح القديم كان اسم اللاعب؛ الجديد id كارت. بنقبل الاتنين ونخزّن بالـid. */
          if (!validPackPlayer(player, player.n)) return;
          const id = (typeof key === "string" && CARD_BY_ID.has(key)) ? key : cardIdFor(player);
          if (!id) return;
          if (key !== id) migrated = true;
          packRoster[id] = { ...player, id };
        });
        indexPackRoster();
      }
      const savedClaims = readStoredJSON(PACK_CLAIMS_KEY, {});
      if (savedClaims && typeof savedClaims === "object" && !Array.isArray(savedClaims)) {
        Object.entries(savedClaims).forEach(([id, refs]) => {
          if (!Array.isArray(refs)) return;
          const converted = [...new Set(refs.map(packRefOf).filter(Boolean))];
          if (JSON.stringify(converted) !== JSON.stringify(refs)) migrated = true;
          packClaims[id] = converted;
        });
      }
      const savedPending = readStoredJSON(PACK_PENDING_KEY, []);
      if (Array.isArray(savedPending)) {
        packPending = savedPending.map(entry => {
          if (!entry || typeof entry.id !== "string") return null;
          const ref = packRefOf(entry.ref || entry.cardId || entry.n);
          return ref && findPlayer(ref) ? { id: entry.id, ref } : null;
        }).filter(Boolean);
        if (JSON.stringify(packPending) !== JSON.stringify(savedPending)) migrated = true;
      }
      /* بنكتب الشكل الجديد على الجهاز مرة واحدة بدل ما نفضل نحوّل كل مرة */
      if (migrated) {
        if (Object.keys(packRoster).length) savePackRoster();
        if (Object.keys(packClaims).length) savePackClaims();
        if (packPending.length) savePackPending();
      }
    })();

    function registerPackPlayer(player) {
      if (!validPackPlayer(player, player && player.n)) return false;
      const id = cardIdFor(player);
      if (!id) return false;
      packRoster[id] = { ...player, id, alt: Array.isArray(player.alt) ? player.alt.slice() : [] };
      indexPackRoster();
      return savePackRoster();
    }

    function claimPackPlayer(packId, player) {
      if (typeof packId !== "string" || !packId || !registerPackPlayer(player)) return false;
      const won = packClaims[packId] || (packClaims[packId] = []);
      const ref = cardIdFor(player);
      if (ref && !won.includes(ref)) won.push(ref);
      savePackClaims();
      return true;
    }

    function packWonName(packId, ref) {
      const id = packRefOf(ref);
      return !!(packClaims[packId] || []).includes(id || ref);
    }


    function pendingPackPlayers(packId) {
      return packPending.filter(entry => !packId || entry.id === packId)
        .map(entry => findPlayer(entry.ref)).filter(Boolean);
    }

    function setPackPending(packId, ref, pending) {
      const id = packRefOf(ref) || ref;
      packPending = packPending.filter(entry => !(entry.id === packId && entry.ref === id));
      if (pending) packPending.push({ id: packId, ref: id });
      return savePackPending();
    }

    function clearPackPending(ref) {
      const id = packRefOf(ref) || ref;
      const before = packPending.length;
      packPending = packPending.filter(entry => entry.ref !== id);
      if (packPending.length !== before) savePackPending();
    }

    let starKeeperPack = null, starKeeperPackOpened = false, starKeeperPackWinner = null;
    let starKeeperWonPlayers = [], starKeeperPendingPlayers = [];
    let starKeeperClaimsMigrated = false;
    try {
      starKeeperPack = JSON.parse(localStorage.getItem(STAR_KEEPER_PACK_KEY) || "null");
      starKeeperPackOpened = localStorage.getItem(STAR_KEEPER_PACK_OPENED_KEY) === "true";
      const savedWinnerRef = localStorage.getItem(STAR_KEEPER_PACK_WINNER_KEY) || null;
      starKeeperPackWinner = savedWinnerRef ? (packRefOf(savedWinnerRef) || null) : null;
      const savedWinners = JSON.parse(localStorage.getItem(STAR_KEEPER_WON_PLAYERS_KEY) || "[]");
      const savedPending = JSON.parse(localStorage.getItem(STAR_KEEPER_PENDING_PLAYERS_KEY) || "[]");
      starKeeperWonPlayers = Array.isArray(savedWinners)
        ? [...new Set(savedWinners.map(packRefOf).filter(ref => !!ref && !!packHasPlayer(ref)))] : [];
      starKeeperPendingPlayers = Array.isArray(savedPending)
        ? [...new Set(savedPending.map(packRefOf).filter(ref => !!ref && starKeeperWonPlayers.includes(ref) && !!packHasPlayer(ref)))] : [];
      if (JSON.stringify(starKeeperWonPlayers) !== JSON.stringify(savedWinners) ||
        JSON.stringify(starKeeperPendingPlayers) !== JSON.stringify(savedPending)) {
        /* الحفظة القديمة كانت بالأسماء: بنكتبها بالـid مرة واحدة */
        starKeeperClaimsMigrated = true;
      }
    } catch (_) {
      starKeeperPack = null;
      starKeeperPackOpened = false; starKeeperPackWinner = null; starKeeperWonPlayers = []; starKeeperPendingPlayers = [];
    }
    let freePackChances = 0;
    try {
      const savedPackChances = Number(localStorage.getItem(PACK_CHANCES_KEY));
      if (Number.isSafeInteger(savedPackChances) && savedPackChances > 0) freePackChances = savedPackChances;
    } catch (error) { console.warn("Could not read pack chances.", error) }
    function savePackChances() {
      try { localStorage.setItem(PACK_CHANCES_KEY, String(freePackChances)); return true }
      catch (error) { console.warn("Could not save pack chances.", error); return false }
    }
    function saveStarKeeperPlayerClaims() {
      try {
        localStorage.setItem(STAR_KEEPER_WON_PLAYERS_KEY, JSON.stringify(starKeeperWonPlayers));
        localStorage.setItem(STAR_KEEPER_PENDING_PLAYERS_KEY, JSON.stringify(starKeeperPendingPlayers));
        return true;
      } catch (error) { console.warn("Could not save Star Keeper players.", error); return false }
    }
    if (starKeeperClaimsMigrated) { starKeeperClaimsMigrated = false; saveStarKeeperPlayerClaims(); }
    if (starKeeperPackWinner && packHasPlayer(starKeeperPackWinner) && !starKeeperWonPlayers.includes(starKeeperPackWinner)) {
      starKeeperWonPlayers.push(starKeeperPackWinner);
      starKeeperPendingPlayers.push(starKeeperPackWinner);
      saveStarKeeperPlayerClaims();
    }
    if (starKeeperPackOpened && !starKeeperPackWinner) {
      starKeeperPackOpened = false;
      try { localStorage.removeItem(STAR_KEEPER_PACK_OPENED_KEY) } catch (_) { }
    }
    /* أول فتحتين مجانيتين (حارس نجم + قلوب الدفاع) بيوصلوا هديتين في صندوق الهدايا،
       مش فرص جاهزة: تتستلم من الصندوق الأول، وبعدها الحزمة تتفتح من شاشة الحزم. */
    if (!readFlag(PACK_START_GIFTS_KEY)) {
      const oldSave = readFlag(STAR_KEEPER_FREE_OPENING_KEY) || readFlag(CENTER_BACKS_FREE_OPENING_KEY);
      writeFlag(PACK_START_GIFTS_KEY);
      if (oldSave) {
        /* حفظة قديمة: أي فرصة لسه ماتاخدتش تتاخد زي الأول */
        if (!readFlag(STAR_KEEPER_FREE_OPENING_KEY) && !starKeeperPackOpened && !starKeeperPackWinner) freePackChances = Math.max(1, freePackChances);
        if (!readFlag(CENTER_BACKS_FREE_OPENING_KEY)) freePackChances++;
      } else {
        /* لاعب جديد: الفرصتين بيوصلوا هدايا في الصندوق بدل ما يبقوا جاهزين على شاشة الحزم */
        grantTournamentGift("star-keeper");
        grantTournamentGift("center-backs");
      }
      writeFlag(STAR_KEEPER_FREE_OPENING_KEY);
      writeFlag(CENTER_BACKS_FREE_OPENING_KEY);
      savePackChances();
    }
