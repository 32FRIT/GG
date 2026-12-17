/* ================= TOURNAMENTS · js/01b-tournaments.js ================= */
/* بطولات الأحداث: مفاتيح التخزين، إعدادات كل بطولة، حالة البطولة الجارية،
   وقراءة/كتابة التقدم. مفيش شاشات هنا — الشاشات في ملف الأحداث.
   بيتحمّل بعد 01-data وقبل 02-helpers لأن 02 بيقرا EVENT_TOURNAMENTS وقت التحميل. */

    const STAR_KEEPER_CUP_WON_KEY = "gg_star_keeper_cup_won_v1";
    const STAR_KEEPER_CUP_OPENING_GRANTED_KEY = "gg_star_keeper_cup_opening_granted_v1";
    const STAR_KEEPER_TOURNAMENT_KEY = "gg_star_keeper_tournament_v1";
    const STAR_KEEPER_COMPUTER_LEVEL = { id: "star-keeper-89", name: "89", min: 86, max: 92, target: 89, coachTarget: 80 };
    const CENTER_BACKS_TOURNAMENT_KEY = "gg_center_backs_tournament_v1";
    const CENTER_BACKS_CUP_WON_KEY = "gg_center_backs_cup_won_v1";
    const CENTER_BACKS_CUP_OPENING_GRANTED_KEY = "gg_center_backs_cup_opening_granted_v1";
    const CENTER_BACKS_FREE_OPENING_KEY = "gg_center_backs_free_opening_granted_v1";
    const TOURNAMENT_GIFTS_KEY = "gg_tournament_gifts_v1";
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
        level: { id: "center-backs-88-91", name: "\u206688–91\u2069", min: 88, max: 91, target: 89, coachTarget: 80 },
        fixedAvg: null,
        computerLabel: "مستوى الكمبيوتر \u206688–91\u2069",
        storageKey: CENTER_BACKS_TOURNAMENT_KEY,
        cupWonKey: CENTER_BACKS_CUP_WON_KEY,
        rewardKey: CENTER_BACKS_CUP_OPENING_GRANTED_KEY
      }
    };
    const TOURNAMENT_ROUND_LABELS = ["ربع النهائي", "نصف النهائي", "النهائي"];
    let activeTournament = null, tournamentTeam = null, tournamentResult = null;
    let tournamentRounds = {};   /* لكل جولة: الخصم اللي اتقّرر + نتيجة الماتش لو اتلعب */
    let activeTournamentEvent = null;
    let eventTournamentRoundLabel = TOURNAMENT_ROUND_LABELS[0];
    const savedTournamentStates = {};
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
        const rounds = {};
        const rawRounds = saved.rounds && typeof saved.rounds === "object" ? saved.rounds : {};
        Object.keys(rawRounds).forEach(key => {
          const index = Number(key), entry = rawRounds[key];
          if (!Number.isInteger(index) || index < 1 || index > 3 || !entry || typeof entry !== "object") return;
          const clean = {};
          const opp = entry.opponent;
          if (opp && Array.isArray(opp.names) && opp.names.length === 11 && typeof opp.formation === "string" &&
            typeof opp.coach === "string" && Number.isFinite(opp.avg)) {
            clean.opponent = { names: opp.names.slice(), formation: opp.formation, coach: opp.coach,
              avg: opp.avg, baseAvg: Number.isFinite(opp.baseAvg) ? opp.baseAvg : opp.avg };
          }
          if (Number.isInteger(entry.gf) && Number.isInteger(entry.ga)) { clean.gf = entry.gf; clean.ga = entry.ga; }
          if (Object.keys(clean).length) rounds[index] = clean;
        });
        return {
          activeTournament: { round, total, event: eventId },
          tournamentTeam: restoredTeam,
          tournamentResult: result || null,
          rounds,
          label: typeof saved.eventTournamentRoundLabel === "string" ? saved.eventTournamentRoundLabel : TOURNAMENT_ROUND_LABELS[round - 1]
        };
      } catch (error) {
        console.warn("Invalid saved tournament.", error);
        try { localStorage.removeItem(config.storageKey) } catch (_) { }
        return null;
      }
    }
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
        const payload = { activeTournament, rounds: tournamentRounds, tournamentTeam: tournamentTeam ? {
          names: tournamentTeam.team.map(player => cardRef(player)),
          benchNames: (tournamentTeam.bench || Array(12).fill(null)).map(player => player ? cardRef(player) : null),
          formation: tournamentTeam.formation, coach: tournamentTeam.coach.n
        } : null, tournamentResult, eventTournamentRoundLabel };
        localStorage.setItem(config.storageKey, JSON.stringify(payload));
        savedTournamentStates[eventId] = { activeTournament, tournamentTeam, tournamentResult, rounds: tournamentRounds, label: eventTournamentRoundLabel };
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
      tournamentRounds = state && state.rounds ? state.rounds : {};
      eventTournamentRoundLabel = state ? state.label : TOURNAMENT_ROUND_LABELS[0];
      return true;
    }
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
