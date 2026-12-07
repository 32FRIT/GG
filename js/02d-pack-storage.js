/* ================= PACK STORAGE · js/02d-pack-storage.js ================= */
/* تخزين الحزم: مفاتيح التخزين، رستر الحزم وملكيتها، فرص الفتح، ولاعبين حارس نجم.
   بيتحمّل قبل 02-helpers لأن findPlayer بيقرأ رستر الحزم، وحمل تقدّم اللاعب بيستعمل findPlayer.
   بيستعمل readFlag/writeFlag/grantTournamentGift من 01b-tournaments.js. */

    /* اسم موجود في الكتالوج أو في رستر الحزم (بدون الاعتماد على 02-helpers) */
    function findPlayer(name) {
      return typeof name === "string" && (!!packRoster[name] || PLAYER_BY_NAME.has(name));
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
    let packClaims = {};
    let packPending = [];

    function validPackPlayer(player, name) {
      return !!player && typeof player === "object" && typeof player.n === "string" &&
        player.n === name && ["G", "D", "M", "F"].includes(player.p) &&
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
      const savedRoster = readStoredJSON(PACK_ROSTER_KEY, {});
      if (savedRoster && typeof savedRoster === "object" && !Array.isArray(savedRoster)) {
        Object.entries(savedRoster).forEach(([name, player]) => {
          if (validPackPlayer(player, name)) packRoster[name] = player;
        });
      }
      const savedClaims = readStoredJSON(PACK_CLAIMS_KEY, {});
      if (savedClaims && typeof savedClaims === "object" && !Array.isArray(savedClaims)) {
        Object.entries(savedClaims).forEach(([id, names]) => {
          if (Array.isArray(names)) packClaims[id] = [...new Set(names.filter(name => typeof name === "string" && name))];
        });
      }
      const savedPending = readStoredJSON(PACK_PENDING_KEY, []);
      if (Array.isArray(savedPending)) {
        packPending = savedPending.filter(entry => entry && typeof entry.id === "string" &&
          typeof entry.n === "string" && !!findPlayer(entry.n));
      }
    })();

    function registerPackPlayer(player) {
      if (!validPackPlayer(player, player && player.n)) return false;
      packRoster[player.n] = { ...player, alt: Array.isArray(player.alt) ? player.alt.slice() : [] };
      return savePackRoster();
    }

    function claimPackPlayer(packId, player) {
      if (typeof packId !== "string" || !packId || !registerPackPlayer(player)) return false;
      const won = packClaims[packId] || (packClaims[packId] = []);
      if (!won.includes(player.n)) won.push(player.n);
      savePackClaims();
      return true;
    }

    function packWonName(packId, name) {
      return !!(packClaims[packId] || []).includes(name);
    }


    function pendingPackPlayers(packId) {
      return packPending.filter(entry => !packId || entry.id === packId)
        .map(entry => findPlayer(entry.n)).filter(Boolean);
    }

    function setPackPending(packId, name, pending) {
      packPending = packPending.filter(entry => !(entry.id === packId && entry.n === name));
      if (pending) packPending.push({ id: packId, n: name });
      return savePackPending();
    }

    function clearPackPending(name) {
      const before = packPending.length;
      packPending = packPending.filter(entry => entry.n !== name);
      if (packPending.length !== before) savePackPending();
    }

    let starKeeperPack = null, starKeeperPackOpened = false, starKeeperPackWinner = null;
    let starKeeperWonPlayers = [], starKeeperPendingPlayers = [];
    try {
      starKeeperPack = JSON.parse(localStorage.getItem(STAR_KEEPER_PACK_KEY) || "null");
      starKeeperPackOpened = localStorage.getItem(STAR_KEEPER_PACK_OPENED_KEY) === "true";
      starKeeperPackWinner = localStorage.getItem(STAR_KEEPER_PACK_WINNER_KEY) || null;
      const savedWinners = JSON.parse(localStorage.getItem(STAR_KEEPER_WON_PLAYERS_KEY) || "[]");
      const savedPending = JSON.parse(localStorage.getItem(STAR_KEEPER_PENDING_PLAYERS_KEY) || "[]");
      starKeeperWonPlayers = Array.isArray(savedWinners) ? [...new Set(savedWinners.filter(name => !!packHasPlayer(name)))] : [];
      starKeeperPendingPlayers = Array.isArray(savedPending) ? [...new Set(savedPending.filter(name => starKeeperWonPlayers.includes(name) && !!packHasPlayer(name)))] : [];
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
