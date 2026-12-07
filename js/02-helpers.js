/* ================= HELPERS ================= */
    const app = document.getElementById("app");
    const $ = id => document.getElementById(id);
    const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[b[i], b[j]] = [b[j], b[i]] } return b };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    let toastT = null;
    function toast(msg) {
      document.querySelectorAll(".toast").forEach(t => t.remove());
      const d = document.createElement("div");
      d.className = "toast"; d.innerHTML = "<i>" + esc(msg) + "</i>";
      document.body.appendChild(d);
      clearTimeout(toastT);
      toastT = setTimeout(() => d.remove(), 1800);
    }
    function buzz(ms) { try { navigator.vibrate && navigator.vibrate(ms) } catch (e) { } }

    const GUEST_PROGRESS_KEY = "gg_guest_progress_v1";
    const PACK_CHANCES_KEY = "gg_pack_chances_v1";
    const STAR_KEEPER_CUP_WON_KEY = "gg_star_keeper_cup_won_v1";
    const STAR_KEEPER_PACK_KEY = "gg_star_keeper_pack_v1";
    const STAR_KEEPER_PACK_OPENED_KEY = "gg_star_keeper_pack_opened_v1";
    const STAR_KEEPER_PACK_WINNER_KEY = "gg_star_keeper_pack_winner_v1";
    const STAR_KEEPER_FREE_OPENING_KEY = "gg_star_keeper_free_opening_granted_v1";
    const STAR_KEEPER_CUP_OPENING_GRANTED_KEY = "gg_star_keeper_cup_opening_granted_v1";
    const STAR_KEEPER_WON_PLAYERS_KEY = "gg_star_keeper_won_players_v1";
    const STAR_KEEPER_PENDING_PLAYERS_KEY = "gg_star_keeper_pending_players_v1";
    const STAR_KEEPER_TOURNAMENT_KEY = "gg_star_keeper_tournament_v1";
    const STAR_KEEPER_COMPUTER_LEVEL = { id: "star-keeper-89", name: "89", min: 86, max: 92, target: 89, coachTarget: 80 };
    const CENTER_BACKS_TOURNAMENT_KEY = "gg_center_backs_tournament_v1";
    const CENTER_BACKS_CUP_WON_KEY = "gg_center_backs_cup_won_v1";
    const CENTER_BACKS_CUP_OPENING_GRANTED_KEY = "gg_center_backs_cup_opening_granted_v1";
    const CENTER_BACKS_FREE_OPENING_KEY = "gg_center_backs_free_opening_granted_v1";
    const TOURNAMENT_GIFTS_KEY = "gg_tournament_gifts_v1";
    const PACK_START_GIFTS_KEY = "gg_pack_start_gifts_v1";
    const EVENT_TOURNAMENTS = {
      "star-keeper": {
        id: "star-keeper",
        name: "بطولة حارس نجم",
        icon: "🏆",
        level: STAR_KEEPER_COMPUTER_LEVEL,
        fixedAvg: 89,
        computerLabel: "مستوى الكمبيوتر 89",
        storageKey: STAR_KEEPER_TOURNAMENT_KEY,
        cupWonKey: STAR_KEEPER_CUP_WON_KEY,
        rewardKey: STAR_KEEPER_CUP_OPENING_GRANTED_KEY
      },
      "center-backs": {
        id: "center-backs",
        name: "بطولة قلوب الدفاع",
        icon: "🛡️",
        level: { id: "center-backs-88-91", name: "88–91", min: 88, max: 91, target: 89, coachTarget: 80 },
        fixedAvg: null,
        computerLabel: "مستوى الكمبيوتر 88–91",
        storageKey: CENTER_BACKS_TOURNAMENT_KEY,
        cupWonKey: CENTER_BACKS_CUP_WON_KEY,
        rewardKey: CENTER_BACKS_CUP_OPENING_GRANTED_KEY
      }
    };
    const TOURNAMENT_ROUND_LABELS = ["ربع النهائي", "نصف النهائي", "النهائي"];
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

    /* Pack cards are resolved before the base catalog so a pack version wins
       over a same-named base card after it is claimed. */
    function findPlayer(name) {
      if (typeof name !== "string" || !name) return null;
      return packRoster[name] || PLAYER_BY_NAME.get(name) || null;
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

    function packPendingNames(packId) {
      return packPending.filter(entry => entry.id === packId).map(entry => entry.n);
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

    let activeTournament = null, tournamentTeam = null, tournamentResult = null;
    let activeTournamentEvent = null;
    let eventTournamentRoundLabel = TOURNAMENT_ROUND_LABELS[0];
    const savedTournamentStates = {};
    const tournamentFlags = {};
    function readFlag(key) {
      try { return localStorage.getItem(key) === "true" } catch (_) { return false }
    }
    function writeFlag(key) {
      try { localStorage.setItem(key, "true") } catch (_) { }
    }
    function readTournamentState(eventId) {
      const config = EVENT_TOURNAMENTS[eventId];
      try {
        const saved = JSON.parse(localStorage.getItem(config.storageKey) || "null");
        if (!saved) return null;
        const round = saved.activeTournament && saved.activeTournament.round, total = saved.activeTournament && saved.activeTournament.total;
        if (!Number.isInteger(round) || round < 1 || round > 3 || total !== 3) throw new Error("Invalid tournament stage");
        let restoredTeam = null;
        if (saved.tournamentTeam) {
          const names = saved.tournamentTeam.names, formation = FORMATIONS.find(item => item.id === saved.tournamentTeam.formation);
          const coach = COACHES.find(item => item.n === saved.tournamentTeam.coach);
          if (!Array.isArray(names) || names.length !== 11 || new Set(names).size !== 11 || !formation || !coach) throw new Error("Invalid tournament team");
          const team = names.map(name => findPlayer(name));
          if (team.some(player => !player)) throw new Error("Invalid starters");
          const benchNames = Array.isArray(saved.tournamentTeam.benchNames) ? saved.tournamentTeam.benchNames : Array(12).fill(null);
          const validBench = benchNames.length === BENCH_SLOT_POSITIONS.length && benchNames.every(name =>
            name === null || typeof name === "string" && !!findPlayer(name)) &&
            new Set([...names, ...benchNames.filter(Boolean)]).size === names.length + benchNames.filter(Boolean).length;
          if (!validBench) throw new Error("Invalid bench");
          restoredTeam = { team, bench: benchNames.map(name => name ? findPlayer(name) : null), formation: formation.id, coach };
        }
        const result = saved.tournamentResult;
        if (result != null && (!result || typeof result.won !== "boolean" || typeof result.final !== "boolean")) throw new Error("Invalid result");
        return {
          activeTournament: { round, total, event: eventId },
          tournamentTeam: restoredTeam,
          tournamentResult: result || null,
          label: typeof saved.eventTournamentRoundLabel === "string" ? saved.eventTournamentRoundLabel : TOURNAMENT_ROUND_LABELS[round - 1]
        };
      } catch (error) {
        console.warn("Invalid saved tournament.", error);
        try { localStorage.removeItem(config.storageKey) } catch (_) { }
        return null;
      }
    }
    Object.keys(EVENT_TOURNAMENTS).forEach(eventId => {
      const state = readTournamentState(eventId);
      if (state) savedTournamentStates[eventId] = state;
      tournamentFlags[eventId] = {
        won: readFlag(EVENT_TOURNAMENTS[eventId].cupWonKey),
        granted: readFlag(EVENT_TOURNAMENTS[eventId].rewardKey)
      };
    });
    function saveTournamentProgress() {
      const eventId = activeTournament ? activeTournament.event : activeTournamentEvent;
      const config = EVENT_TOURNAMENTS[eventId];
      if (!config) return true;
      try {
        if (!activeTournament) {
          localStorage.removeItem(config.storageKey);
          delete savedTournamentStates[eventId];
          return true;
        }
        const payload = { activeTournament, tournamentTeam: tournamentTeam ? {
          names: tournamentTeam.team.map(player => player.n),
          benchNames: (tournamentTeam.bench || Array(12).fill(null)).map(player => player ? player.n : null),
          formation: tournamentTeam.formation, coach: tournamentTeam.coach.n
        } : null, tournamentResult, eventTournamentRoundLabel };
        localStorage.setItem(config.storageKey, JSON.stringify(payload));
        savedTournamentStates[eventId] = { activeTournament, tournamentTeam, tournamentResult, label: eventTournamentRoundLabel };
        return true;
      } catch (error) { console.warn("Could not save tournament progress.", error); return false; }
    }
    function activateTournament(eventId) {
      if (!EVENT_TOURNAMENTS[eventId]) return false;
      activeTournamentEvent = eventId;
      const state = savedTournamentStates[eventId] || null;
      activeTournament = state ? state.activeTournament : null;
      tournamentTeam = state ? state.tournamentTeam : null;
      tournamentResult = state ? state.tournamentResult : null;
      eventTournamentRoundLabel = state ? state.label : TOURNAMENT_ROUND_LABELS[0];
      return true;
    }
    let starKeeperPack = null, starKeeperPackOpened = false, starKeeperPackWinner = null;
    let starKeeperWonPlayers = [], starKeeperPendingPlayers = [];
    try {
      starKeeperPack = JSON.parse(localStorage.getItem(STAR_KEEPER_PACK_KEY) || "null");
      starKeeperPackOpened = localStorage.getItem(STAR_KEEPER_PACK_OPENED_KEY) === "true";
      starKeeperPackWinner = localStorage.getItem(STAR_KEEPER_PACK_WINNER_KEY) || null;
      const savedWinners = JSON.parse(localStorage.getItem(STAR_KEEPER_WON_PLAYERS_KEY) || "[]");
      const savedPending = JSON.parse(localStorage.getItem(STAR_KEEPER_PENDING_PLAYERS_KEY) || "[]");
      starKeeperWonPlayers = Array.isArray(savedWinners) ? [...new Set(savedWinners.filter(name => !!findPlayer(name)))] : [];
      starKeeperPendingPlayers = Array.isArray(savedPending) ? [...new Set(savedPending.filter(name => starKeeperWonPlayers.includes(name) && !!findPlayer(name)))] : [];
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
    if (starKeeperPackWinner && findPlayer(starKeeperPackWinner) && !starKeeperWonPlayers.includes(starKeeperPackWinner)) {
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
    function grantTournamentGift(eventId) {
      try {
        const saved = JSON.parse(localStorage.getItem(TOURNAMENT_GIFTS_KEY) || "{}");
        const gifts = saved && typeof saved === "object" ? saved : {};
        const current = gifts[eventId] === true ? 1 : Number(gifts[eventId]) || 0;
        gifts[eventId] = current + 1;
        localStorage.setItem(TOURNAMENT_GIFTS_KEY, JSON.stringify(gifts));
        return true;
      } catch (error) {
        console.warn("Could not grant tournament gift.", error);
        return false;
      }
    }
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
    /* مكافأة الفوز بالبطولة بقت هدية بتتستلم من صندوق الهدايا الأول، وبعدها تتفتح يدويًا من شاشة الحزم.
       هنا بنجهز الهدية للحفظات القديمة اللي سجلت فوز من غير ما تتصرف المكافأة. */
    Object.keys(EVENT_TOURNAMENTS).forEach(eventId => {
      const flags = tournamentFlags[eventId];
      if (flags.won && !flags.granted) {
        flags.granted = true;
        writeFlag(EVENT_TOURNAMENTS[eventId].rewardKey);
        if (!grantTournamentGift(eventId)) {
          freePackChances++;
          savePackChances();
        }
      }
    });

    function emptyGuestProgress() {
      return {
        version: 7,
        record: { played: 0, wins: 0, draws: 0, losses: 0, bestRating: 0 },
        lastTeam: null,
        coins: STARTING_COINS,
        club: null
      };
    }

    function validGuestRecord(record) {
      const counts = record && [record.played, record.wins, record.draws, record.losses];
      return !!(counts && counts.every(value => Number.isSafeInteger(value) && value >= 0) &&
        Number.isInteger(record.bestRating) && record.bestRating >= 0 && record.bestRating <= 99 &&
        record.wins + record.draws + record.losses === record.played);
    }

    function validLastTeam(lastTeam) {
      return lastTeam === null || !!(lastTeam &&
        Array.isArray(lastTeam.names) && lastTeam.names.length === 11 &&
        lastTeam.names.every(name => !!findPlayer(name)) &&
        FORMATIONS.some(formation => formation.id === lastTeam.formation) &&
        COACHES.some(coach => coach.n === lastTeam.coach) &&
        Number.isInteger(lastTeam.rating) && lastTeam.rating >= 1 && lastTeam.rating <= 99);
    }

    function validCostTable(table, keys) {
      if (!table || typeof table !== "object" || Array.isArray(table)) return false;
      const entries = Object.entries(table);
      return entries.length === keys.length &&
        keys.every(key => Object.prototype.hasOwnProperty.call(table, key)) &&
        entries.every(([key, value]) => keys.includes(key) && Number.isSafeInteger(value) && value >= 0);
    }

    function clubSetupCostBreakdown(club) {
      const sum = table => Object.values(table).reduce((total, cost) => total + cost, 0);
      const players = sum(club.assetCosts.players);
      const coaches = sum(club.assetCosts.coaches);
      const formations = sum(club.assetCosts.formations);
      return { players, coaches, formations, total: players + coaches + formations };
    }

    function validClub(club) {
      if (club === null) return true;
      if (!club || !FORMATIONS.some(formation => formation.id === club.formation) ||
        typeof club.confirmed !== "boolean" ||
        !Array.isArray(club.ownedFormations) ||
        club.ownedFormations.some(id => !FORMATIONS.some(formation => formation.id === id)) ||
        new Set(club.ownedFormations).size !== club.ownedFormations.length ||
        !club.ownedFormations.includes(club.formation) ||
        !Array.isArray(club.starters) || club.starters.length !== 11 ||
        !Array.isArray(club.bench) || club.bench.length !== BENCH_SLOT_POSITIONS.length ||
        !Array.isArray(club.coaches) ||
        club.coaches.some(name => !COACHES.some(coach => coach.n === name)) ||
        new Set(club.coaches).size !== club.coaches.length ||
        (club.coach !== null && (!club.coaches.includes(club.coach) ||
          !COACHES.some(coach => coach.n === club.coach)))) return false;

      const starters = formationSlots(club.formation);
      const names = [...club.starters, ...club.bench].filter(name => name !== null);
      const costs = club.assetCosts;
      if (names.some(name => !findPlayer(name)) ||
        new Set(names).size !== names.length ||
        !costs ||
        !validCostTable(costs.players, names) ||
        !validCostTable(costs.coaches, club.coaches) ||
        !validCostTable(costs.formations, club.ownedFormations)) return false;
      /* أي لاعب ينفع في أي خانة (بما فيها الحارس): اللعبة بتعلّم الخانة الغلط
         بعلامة حمرا وبتخصم من التقييم، بس ممنعتش الوضع. فمفيش فحص مركز هنا. */
      return true;
    }

    /* Saves written before the catalog encoding fix hold names like "PelÃ©".
       Repair them instead of silently dropping the card from the squad. */
    function coherenceName(raw) {
      if (typeof raw !== "string" || packRoster[raw] || PLAYER_BY_NAME.has(raw) || COACH_BY_NAME.has(raw)) return raw;
      const chars = [...raw];
      if (!chars.some(char => char.charCodeAt(0) > 0x7F) ||
        chars.some(char => char.charCodeAt(0) > 0xFF)) return raw;
      try {
        return new TextDecoder("utf-8", { fatal: true })
          .decode(Uint8Array.from(chars, char => char.charCodeAt(0)));
      } catch (error) {
        return raw;
      }
    }

    function normalizeSavedTeam(lastTeam) {
      if (!lastTeam) return null;
      const candidate = {
        ...lastTeam,
        names: Array.isArray(lastTeam.names) ? lastTeam.names.map(coherenceName) : lastTeam.names,
        coach: coherenceName(lastTeam.coach)
      };
      return validLastTeam(candidate) ? candidate : null;
    }

    function sanitizeSavedClub(club) {
      if (club === null) return null;
      if (!club || !FORMATIONS.some(formation => formation.id === club.formation) ||
        !Array.isArray(club.starters) || club.starters.length !== 11 ||
        !Array.isArray(club.bench) || club.bench.length !== BENCH_SLOT_POSITIONS.length) return null;

      club = {
        ...club,
        starters: club.starters.map(coherenceName),
        bench: club.bench.map(coherenceName),
        coaches: Array.isArray(club.coaches) ? club.coaches.map(coherenceName) : club.coaches,
        coach: coherenceName(club.coach)
      };

      const positions = formationSlots(club.formation);
      const resolved = names => Array.isArray(names) && names.every(name =>
        name === null || typeof name === "string" && !!findPlayer(name));
      const unique = names => new Set(names.filter(Boolean)).size === names.filter(Boolean).length;
      let starters, bench;
      if (resolved(club.starters) && resolved(club.bench) &&
        unique([...club.starters, ...club.bench])) {
        /* التشكيلة سليمة زي ما هي: بنسيب ترتيب اللاعب زي ما حفظه، أي خانة كانت.
           (إعادة التوزيع بالمركز بتلغي اختياره وبتضيّع أي لاعب مالوش خانة) */
        starters = club.starters.slice();
        bench = club.bench.slice();
      } else {
        const candidates = [...new Set([...club.starters, ...club.bench]
          .filter(name => typeof name === "string" && !!findPlayer(name)))];
        const takePlayer = requiredPosition => {
          let index = candidates.findIndex(name =>
            !requiredPosition || playsGroup(findPlayer(name), requiredPosition));
          if (index === -1) index = 0; /* مفيش حد مناسب للخانة: أي حد أحسن من إنه يضيع */
          return index < 0 ? null : candidates.splice(index, 1)[0];
        };
        starters = positions.map(takePlayer);
        bench = BENCH_SLOT_POSITIONS.map(position => position ? takePlayer(position) : null);
        BENCH_SLOT_POSITIONS.forEach((position, index) => {
          if (position === null && candidates.length) bench[index] = candidates.shift();
        });
      }
      const ownedFormations = Array.isArray(club.ownedFormations)
        ? [...new Set(club.ownedFormations.filter(id => FORMATIONS.some(formation => formation.id === id)))]
        : [];
      if (!ownedFormations.includes(club.formation)) ownedFormations.unshift(club.formation);
      const activeCoach = COACHES.some(coach => coach.n === club.coach) ? club.coach : null;
      const coaches = Array.isArray(club.coaches)
        ? [...new Set(club.coaches.filter(name => COACHES.some(coach => coach.n === name)))]
        : [];
      if (activeCoach && !coaches.includes(activeCoach)) coaches.unshift(activeCoach);
      const playerNames = [...starters, ...bench].filter(name => name !== null);
      const savedCosts = club.assetCosts || {};
      const costsFor = (table, keys, fallback) => Object.fromEntries(keys.map(key => {
        const savedCost = table && table[key];
        const defaultCost = fallback(key);
        return [key, Number.isSafeInteger(savedCost) && savedCost >= 0
          ? savedCost
          : Number.isSafeInteger(defaultCost) && defaultCost >= 0 ? defaultCost : 0];
      }));
      const sanitized = {
        formation: club.formation,
        confirmed: typeof club.confirmed === "boolean" ? club.confirmed : true,
        ownedFormations,
        starters,
        bench,
        coaches,
        coach: activeCoach,
        assetCosts: {
          players: costsFor(savedCosts.players, playerNames, name => findPlayer(name)?.price),
          coaches: costsFor(savedCosts.coaches, coaches, name => coachPrice(COACHES.find(coach => coach.n === name))),
          formations: costsFor(savedCosts.formations, ownedFormations,
            id => id === ownedFormations[0] ? 0 : FORMATION_PRICE)
        }
      };
      return validClub(sanitized) ? sanitized : null;
    }

    function loadGuestProgress() {
      try {
        const raw = localStorage.getItem(GUEST_PROGRESS_KEY);
        if (!raw) return emptyGuestProgress();
        const saved = JSON.parse(raw);
        if (!saved || !validGuestRecord(saved.record)) {
          console.warn("Saved guest progress is invalid; starting a new local record.");
          toast("بيانات التقدم المحفوظ غير صالحة، بدأنا سجلًا جديدًا");
          return emptyGuestProgress();
        }
        const lastTeam = normalizeSavedTeam(saved.lastTeam);
        const club = sanitizeSavedClub(saved.club);
        if (saved.version === 1 || saved.version === 2) {
          return {
            version: 7,
            record: saved.record,
            lastTeam,
            coins: STARTING_COINS,
            club
          };
        }
        if (![3, 4, 5, 6, 7].includes(saved.version) || !Number.isSafeInteger(saved.coins) || saved.coins < 0) {
          console.warn("Saved guest progress is invalid; starting a new local record.");
          toast("بيانات التقدم المحفوظ غير صالحة، بدأنا سجلًا جديدًا");
          return emptyGuestProgress();
        }
        return {
          version: 7,
          record: saved.record,
          lastTeam,
          coins: saved.coins,
          club
        };
      } catch (error) {
        console.error("Could not load guest progress from this device.", error);
        toast("تعذر تحميل التقدم المحفوظ من هذا الجهاز");
        return emptyGuestProgress();
      }
    }

    let guestProgress = loadGuestProgress();
    let clubProgressCommitHook = null;

    function saveGuestProgress() {
      try {
        localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify(guestProgress));
        try { ggAuditAfterSave(); } catch (_) { /* التقرير لا يوقف اللعبة أبدًا */ }
        try { ggWalletAfterSave(); } catch (_) { /* رصيد السيرفر لا يوقف اللعبة أبدًا */ }
        return true;
      } catch (error) {
        console.error("Could not save guest progress to this device.", error);
        toast("تعذر حفظ التقدم على هذا الجهاز");
        return false;
      }
    }

    /* ---- رصيد الكوينز على السيرفر (المرحلة 1) ----
       السيرفر هو صاحب الرصيد. أي تغيير محلي بيتحول لطلب زيادة/خصم، والسيرفر بيرجّع الرصيد
       النهائي واللعبة بتاخده زي ما هو. من غير تسجيل دخول (ضيف) الرصيد بيفضل على الجهاز زي الأول. */
    const GG_WALLET_KEY = "gg_wallet_v1";
    let ggWalletServer = null;      /* الرصيد المتوقع بعد كل التغييرات اللي في الطابور · null = لسه بنسأل */
    let ggWalletConfirmed = null;   /* آخر رقم قاله السيرفر نفسه (بنرجعله لو رفض) */
    let ggWalletQueue = [];         /* تغييرات لسه ماوصلتش للسيرفر */
    let ggWalletBusy = false, ggWalletTimer = null, ggWalletAdopt = false;
    let ggWalletSyncAt = null;
    /* أي تغييرات لسه في الطابور من آخر مرة اللعبة كانت مفتوحة */
    (function () { const s = ggWalletRead(); ggWalletServer = s.coins; ggWalletConfirmed = s.coins; ggWalletQueue = s.q; })();

    function ggWalletSignedIn() {
      try { return !!(window.ggCloud && window.ggCloud.session && window.ggCloud.session()); } catch (_) { return false; }
    }
    function ggWalletRead() {
      try {
        const s = JSON.parse(localStorage.getItem(GG_WALLET_KEY) || "null");
        if (s && Array.isArray(s.q)) return { coins: Number.isSafeInteger(s.coins) ? s.coins : null, q: s.q.filter(e => e && Number.isSafeInteger(e.d)) };
      } catch (_) { }
      return { coins: null, q: [] };
    }
    function ggWalletWrite() {
      try { localStorage.setItem(GG_WALLET_KEY, JSON.stringify({ coins: ggWalletConfirmed, q: ggWalletQueue })); } catch (_) { }
    }
    /* الكوينز معروضة في أكتر من مكان: بنحدّث اللي ظاهر على الشاشة من غير ما نعيد رسمها */
    function ggRefreshCoinsUI() {
      try {
        document.querySelectorAll("#market-wallet b, .brand-wallet b").forEach(el => {
          if (el && typeof formatCoins === "function") el.textContent = formatCoins(guestProgress.coins);
        });
      } catch (_) { }
    }
    function ggWalletPull() {
      if (!ggWalletSignedIn() || !window.ggCloud || typeof window.ggCloud.rpc !== "function") return;
      window.ggCloud.rpc("gg_coins_get", {}).then(res => {
        const n = Number(res);
        if (!Number.isFinite(n) || n < 0) return;
        ggWalletServer = n;
        ggWalletConfirmed = n;
        ggWalletSyncAt = ggAuditLastSync();
        ggWalletAdopt = true;
        guestProgress.coins = n;
        saveGuestProgress();
        ggWalletAdopt = false;
        ggRefreshCoinsUI();
        ggWalletWrite();
        if (ggWalletQueue.length) ggWalletSchedule(400);   /* تغييرات حصلت وانت أوفلاين */
      }).catch(() => { /* مفيش نت: بنكمل باللي عندنا ونجرب تاني */ });
    }
    function ggWalletSchedule(ms) {
      if (ggWalletTimer || !ggWalletQueue.length) return;
      ggWalletTimer = setTimeout(() => { ggWalletTimer = null; ggWalletFlush(); }, ms);
    }
    function ggWalletFlush() {
      if (ggWalletBusy || !ggWalletQueue.length || !ggWalletSignedIn()) return;
      if (!window.ggCloud || typeof window.ggCloud.rpc !== "function") return;
      const item = ggWalletQueue[0];
      ggWalletBusy = true;
      window.ggCloud.rpc("gg_coins_apply", { p_delta: item.d, p_reason: item.r || "" }).then(res => {
        const n = Number(res && res.coins);
        ggWalletQueue.shift();
        if (Number.isFinite(n) && n >= 0) {
          ggWalletServer = n;
          ggWalletConfirmed = n;
          ggWalletAdopt = true;
          guestProgress.coins = n;
          saveGuestProgress();
          ggWalletAdopt = false;
          ggRefreshCoinsUI();
        }
        ggWalletWrite();
      }).catch(err => {
        const msg = String((err && (err.message || err)) || "");
        if (/insufficient|earn_too_big|earn_daily_cap|spend_too_big|bad_delta|no_session/.test(msg)) {
          ggWalletQueue.shift();                     /* السيرفر رفض: بناخد رقمه هو */
          ggWalletServer = ggWalletConfirmed;
          if (ggWalletConfirmed !== null) {
            ggWalletAdopt = true;
            guestProgress.coins = ggWalletConfirmed;
            saveGuestProgress();
            ggWalletAdopt = false;
            ggRefreshCoinsUI();
          }
          if (/insufficient/.test(msg)) { try { toast("الرصيد مش كفاية"); } catch (_) { } }
        } else {
          item.tries = (item.tries || 0) + 1;        /* مشكلة نت: بنجرب تاني بعد شوية */
          if (item.tries > 6) ggWalletQueue.shift();
        }
        ggWalletWrite();
      }).then(() => {
        ggWalletBusy = false;
        if (ggWalletQueue.length) ggWalletSchedule(600);
      });
    }
    /* بيتنادى بعد كل حفظ: بنحوّل فرق الرصيد لطلب واحد للسيرفر */
    function ggWalletAfterSave() {
      if (ggWalletAdopt) return;                     /* الرقم ده جاي من السيرفر نفسه */
      if (!ggWalletSignedIn()) return;               /* ضيف: الرصيد محلي زي الأول */
      const sync = ggAuditLastSync();
      if (sync !== ggWalletSyncAt) {                 /* مزامنة سحابة: بنسأل السيرفر من جديد */
        ggWalletSyncAt = sync;
        ggWalletServer = null;
        ggWalletConfirmed = null;
        ggWalletQueue = [];
        ggWalletWrite();
        ggWalletPull();
        return;
      }
      if (ggWalletServer === null) return;           /* لسه مستنيين رد السيرفر */
      const coins = Number(guestProgress.coins);
      if (!Number.isSafeInteger(coins)) return;
      const delta = coins - ggWalletServer;
      if (!delta) return;
      ggWalletServer = coins;                        /* بنحسب الفرق مرة واحدة بس */
      ggWalletQueue.push({ d: delta, r: window.__ggCoinReason || "", tries: 0 });
      if (ggWalletQueue.length > 60) ggWalletQueue.splice(0, ggWalletQueue.length - 60);
      ggWalletWrite();
      ggWalletSchedule(300);
    }

    /* ---- تقرير الشراء والبيع (للمراجعة فقط · مابيمنعش حاجة) ----
       بعد كل حفظ بنقارن الرصيد والكروت بآخر حالة اتبلغ عنها، ونبعت الفرق للسيرفر في الخلفية.
       لو النت أو السيرفر واقع: بنحتفظ بالتقارير ونبعتها بعدين واللعبة بتكمل زي ما هي. */
    const GG_AUDIT_KEY = "gg_audit_v1";
    let ggAuditState = null, ggAuditTimer = null, ggAuditSending = false, ggAuditSyncAt = null;

    function ggAuditItems() {
      const out = [];
      const club = guestProgress && guestProgress.club;
      if (club) {
        for (const name of [].concat(club.starters || [], club.bench || [])) if (name) out.push(String(name));
        for (const name of club.coaches || []) out.push("coach:" + name);
        for (const id of club.ownedFormations || []) out.push("form:" + id);
      }
      try { if (typeof loadClubStore === "function") for (const name of loadClubStore()) out.push(String(name)); } catch (_) { }
      return out.sort();
    }
    function ggAuditDiff(before, after) {
      const count = list => { const m = new Map(); for (const x of list) m.set(x, (m.get(x) || 0) + 1); return m; };
      const a = count(before), b = count(after), gained = [], lost = [];
      for (const [k, n] of b) for (let i = (a.get(k) || 0); i < n; i++) gained.push(k);
      for (const [k, n] of a) for (let i = (b.get(k) || 0); i < n; i++) lost.push(k);
      return { gained, lost };
    }
    function ggAuditRead() {
      try {
        const s = JSON.parse(localStorage.getItem(GG_AUDIT_KEY) || "null");
        if (s && typeof s.device === "string" && Number.isSafeInteger(s.seq) && Array.isArray(s.q)) return s;
      } catch (_) { }
      const rnd = (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
      return { device: "d" + rnd.replace(/-/g, "").slice(0, 24), seq: 0, coins: null, items: null, q: [] };
    }
    function ggAuditWrite() { try { localStorage.setItem(GG_AUDIT_KEY, JSON.stringify(ggAuditState)); } catch (_) { } }
    function ggAuditSignedIn() { try { return !!(window.ggCloud && window.ggCloud.session && window.ggCloud.session()); } catch (_) { return false; } }
    function ggAuditLastSync() { try { return window.ggCloud && window.ggCloud.status().lastSyncAt || null; } catch (_) { return null; } }

    /* tag: "" · "gift" · "sync" (بعد مزامنة السحابة) · "between_sessions" (التغيير حصل والتطبيق مقفول) */
    function ggAuditCapture(tag) {
      if (!ggAuditState) ggAuditState = ggAuditRead();
      const st = ggAuditState;
      const coins = Number.isSafeInteger(guestProgress.coins) ? guestProgress.coins : 0;
      const items = ggAuditItems();
      if (st.coins === null || st.items === null) { st.coins = coins; st.items = items; ggAuditWrite(); ggAuditSyncAt = ggAuditLastSync(); return; }
      const diff = ggAuditDiff(st.items, items);
      if (coins === st.coins && !diff.gained.length && !diff.lost.length) return;
      const nowSync = ggAuditLastSync();
      if (!tag && nowSync !== ggAuditSyncAt) tag = "sync";
      ggAuditSyncAt = nowSync;
      if (ggAuditSignedIn()) {
        st.seq += 1;
        st.q.push({ seq: st.seq, at: new Date().toISOString(), before: st.coins, after: coins, in: diff.gained.slice(0, 60), out: diff.lost.slice(0, 60), tag: tag || "" });
        if (st.q.length > 100) st.q.splice(0, st.q.length - 100);
      }
      st.coins = coins; st.items = items;
      ggAuditWrite();
    }
    function ggAuditAfterSave() { const tag = window.__ggAuditNextTag || ""; window.__ggAuditNextTag = ""; ggAuditCapture(tag); ggAuditSchedule(2500); }
    function ggAuditSchedule(ms) {
      if (ggAuditTimer || !ggAuditState || !ggAuditState.q.length) return;
      ggAuditTimer = setTimeout(() => { ggAuditTimer = null; ggAuditFlush(); }, ms);
    }
    function ggAuditFlush() {
      try {
        if (ggAuditSending || !ggAuditState || !ggAuditState.q.length || !ggAuditSignedIn()) return;
        if (!window.ggCloud || typeof window.ggCloud.rpc !== "function") return;
        const batch = ggAuditState.q.slice(0, 40);
        ggAuditSending = true;
        window.ggCloud.rpc("gg_audit_report", { p_device: ggAuditState.device, p_events: batch }).then(() => {
          const sent = new Set(batch.map(e => e.seq));
          ggAuditState.q = ggAuditState.q.filter(e => !sent.has(e.seq));
          ggAuditWrite();
        }).catch(() => { /* السيرفر بطيء أو واقع: هنجرب تاني بعدين، واللعبة مكملة عادي */ })
          .then(() => { ggAuditSending = false; if (ggAuditState.q.length) ggAuditSchedule(60000); });
      } catch (_) { ggAuditSending = false; }
    }
    /* عند فتح اللعبة: أي تغيير حصل بين المرتين بيتسجل بعلامة، وبنبعت اللي متأخر */
    window.addEventListener("load", () => {
      try {
        ggAuditState = ggAuditRead();
        ggAuditSyncAt = ggAuditLastSync();
        ggAuditCapture("between_sessions");
        ggAuditSchedule(8000);
      } catch (_) { }
    });
    window.addEventListener("online", () => { try { ggAuditSchedule(3000); } catch (_) { } });
    /* رصيد السيرفر: بنسأل أول ما اللعبة تفتح وبعد ما تسجيل الدخول يبقى جاهز */
    window.addEventListener("load", () => { setTimeout(ggWalletPull, 1200); setTimeout(ggWalletPull, 6000); });
    window.addEventListener("online", () => { setTimeout(ggWalletPull, 2500); });
    window.ggAuditNote = tag => { try { ggAuditCapture(tag || ""); ggAuditSchedule(2500); } catch (_) { } };

    function snapshotClubProgress() {
      const club = guestProgress.club;
      return {
        coins: guestProgress.coins,
        club: club ? {
          ...club,
          ownedFormations: club.ownedFormations.slice(),
          starters: club.starters.slice(),
          bench: club.bench.slice(),
          coaches: club.coaches.slice(),
          assetCosts: {
            players: { ...club.assetCosts.players },
            coaches: { ...club.assetCosts.coaches },
            formations: { ...club.assetCosts.formations }
          }
        } : null
      };
    }

    function restoreClubProgress(snapshot) {
      guestProgress.coins = snapshot.coins;
      guestProgress.club = snapshot.club;
    }

    function commitClubProgress(snapshot, options) {
      const rollbackHook = typeof clubProgressCommitHook === "function"
        ? clubProgressCommitHook(snapshot, options || {})
        : null;
      if (rollbackHook === false) {
        restoreClubProgress(snapshot);
        return false;
      }
      if (saveGuestProgress()) return true;
      restoreClubProgress(snapshot);
      if (typeof rollbackHook === "function") rollbackHook();
      return false;
    }

    function recordGuestMatch(match, goalsFor, goalsAgainst) {
      const win = goalsFor > goalsAgainst;
      const draw = goalsFor === goalsAgainst;
      const online = match.mode === "online";
      if (!online && match.mode !== "ai") return;

      const rewards = online ? MATCH_REWARDS : OFFLINE_MATCH_REWARDS;
      const reward = win ? rewards.win : draw ? rewards.draw : rewards.loss;
      const previousCoins = guestProgress.coins;
      const previousRecord = online ? { ...guestProgress.record } : null;
      const previousTeam = online ? guestProgress.lastTeam : null;
      guestProgress.coins = Math.min(Number.MAX_SAFE_INTEGER, previousCoins + reward);

      if (online) {
        guestProgress.record.played++;
        if (win) guestProgress.record.wins++;
        else if (draw) guestProgress.record.draws++;
        else guestProgress.record.losses++;
        guestProgress.record.bestRating = Math.max(guestProgress.record.bestRating, match.avg);
        guestProgress.lastTeam = {
          names: match.names,
          formation: match.formation,
          coach: match.coach.n,
          rating: match.avg
        };
      }

      if (!saveGuestProgress()) {
        guestProgress.coins = previousCoins;
        if (online) {
          guestProgress.record = previousRecord;
          guestProgress.lastTeam = previousTeam;
        }
        return;
      }
      toast(online
        ? `مكافأة المباراة: +${reward.toLocaleString("en-US")} 🪙`
        : `مكافأة الأوفلاين: +${reward.toLocaleString("en-US")} 🪙`);
    }
    /* ---- sound (only after a real user gesture) ---- */
    let AC = null, muted = true;
    try { muted = localStorage.getItem("gg_muted") !== "false" } catch (e) { }
    function beep(freq, dur, type, vol) {
      if (muted) return;
      try {
        if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
        if (AC.state === "suspended") AC.resume();
        const o = AC.createOscillator(), g = AC.createGain();
        o.type = type || "sine"; o.frequency.value = freq;
        g.gain.setValueAtTime(0, AC.currentTime);
        g.gain.linearRampToValueAtTime(vol || .06, AC.currentTime + .01);
        g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + (dur || .12));
        o.connect(g); g.connect(AC.destination);
        o.start(); o.stop(AC.currentTime + (dur || .12) + .02);
      } catch (e) { }
    }
    const sfxPick = () => { beep(520, .09, "triangle", .05); setTimeout(() => beep(780, .1, "triangle", .05), 70) };
    const sfxGood = () => { beep(660, .1, "sine", .06); setTimeout(() => beep(990, .14, "sine", .06), 90) };
    const sfxBad = () => beep(180, .18, "sawtooth", .05);
    const sfxGoal = () => { beep(440, .1, "square", .05); setTimeout(() => beep(660, .1, "square", .05), 100); setTimeout(() => beep(880, .18, "square", .05), 200) };
    const sfxWhistle = () => { beep(900, .08, "sine", .07); setTimeout(() => beep(1100, .12, "sine", .07), 90); setTimeout(() => beep(900, .18, "sine", .05), 200) };
    const sfxYellow = () => { beep(440, .06, "square", .04); setTimeout(() => beep(330, .1, "square", .04), 70) };
    const sfxRed = () => { beep(220, .1, "sawtooth", .06); setTimeout(() => beep(180, .18, "sawtooth", .06), 110) };


