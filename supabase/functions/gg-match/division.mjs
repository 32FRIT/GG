// Division replay adapter (server-authoritative, replay-at-finish).
// The client plays the coach match locally with the server-issued seed, records every own
// change (tactic / substitution / position swap / penalty taker) and posts the log once.
// This module rebuilds the same state and replays the same minutes on the server, so the
// official result, player ratings and man of the match come from the server, not the device.
//
// Ordering mirrors js/06b-coach.js: per minute aiCoachTick -> advance queued events -> apply
// the changes recorded for that minute, then recompute. Every change is applied at the minute
// it happened (offline coach matches apply changes immediately, not after CHANGE_LEAD).
import { createCoachCore, players as CATALOG, coaches as COACHES, formations as FORMATIONS,
  formationSlots, formationRoleSlots, lineupBaseRating, coachAdjustedPower, playsRole } from './engine.generated.mjs';

const MAX_SUBS = 4;
const MAX_TAC = Infinity;
const HALF_MINUTES = 45;
const LAST_MINUTE = 90;

// The engine build is injectable: the server passes the generated bundle, the parity harness
// passes the browser engine so both builds run the exact same replay code.
export const GENERATED_ENGINE = {
  create: createCoachCore,
  players: CATALOG,
  coaches: COACHES,
  formations: FORMATIONS,
  formationSlots,
  formationRoleSlots,
  lineupBaseRating,
  coachAdjustedPower,
  playsRole
};

const catalogs = new WeakMap();
function catalogFor(engine) {
  let entry = catalogs.get(engine);
  if (entry) return entry;
  const byId = new Map();
  const byName = new Map();
  for (const card of engine.players) {
    if (card && card.id) byId.set(card.id, card);
    if (card && card.n && !byName.has(card.n)) byName.set(card.n, card);
  }
  const coaches = new Map((engine.coaches || []).map(coach => [coach.n, coach]));
  const formations = new Set((engine.formations || []).map(item => item.id || item.name || item));
  entry = {byId, byName, coaches, formations};
  catalogs.set(engine, entry);
  return entry;
}

export const DIVISION_LIMITS = {MAX_SUBS, MAX_TAC, HALF_MINUTES, LAST_MINUTE};
export const divisionEngineVersion = () => true; // engineVersion is exported by the caller

const isId = value => typeof value === 'string' && value.length > 0 && value.length <= 80;
const isIdList = (value, length) => Array.isArray(value) && value.length === length && value.every(isId);
const unique = list => new Set(list).size === list.length;

export function cardFor(ref, engine = GENERATED_ENGINE) {
  if (typeof ref !== 'string' || !ref) return null;
  const catalog = catalogFor(engine);
  return catalog.byId.get(ref) || catalog.byName.get(ref) || null;
}
function coachFor(ref, engine = GENERATED_ENGINE) {
  if (typeof ref !== 'string' || !ref) return null;
  return catalogFor(engine).coaches.get(ref) || null;
}

// A squad is the 11 starter card ids in slot order, the bench card ids, a formation and a coach.
export function validateSquad(squad, {bench = true, engine = GENERATED_ENGINE} = {}) {
  if (!squad || typeof squad !== 'object') return 'squad_required';
  if (!isIdList(squad.lineup, 11)) return 'lineup_required';
  if (bench && (!Array.isArray(squad.bench) || squad.bench.length < 1 || squad.bench.length > 7 ||
      !squad.bench.every(isId))) return 'bench_required';
  if (!unique(squad.lineup)) return 'lineup_duplicate';
  if (bench && !unique(squad.bench)) return 'bench_duplicate';
  const starters = squad.lineup.map(ref => cardFor(ref, engine));
  if (starters.some(card => !card)) return 'unknown_player';
  if (bench) {
    const subs = squad.bench.map(ref => cardFor(ref, engine));
    if (subs.some(card => !card)) return 'unknown_player';
    const persons = new Set(starters.map(card => card.person));
    if (subs.some(card => persons.has(card.person))) return 'player_twice';
  }
  if (typeof squad.formation !== 'string' || !catalogFor(engine).formations.has(squad.formation)) return 'bad_formation';
  if (!coachFor(squad.coach, engine)) return 'unknown_coach';
  const roles = engine.formationRoleSlots(squad.formation);
  if (!roles || roles.length !== 11) return 'bad_formation';
  if (!starters.every((card, index) => engine.playsRole(card, roles[index]))) return 'lineup_role_mismatch';
  return null;
}

export function validateDivisionSetup(setup, engine = GENERATED_ENGINE) {
  if (!setup || typeof setup !== 'object') return 'bad_request';
  if (setup.mode !== 'division') return 'bad_mode';
  const home = validateSquad(setup.squad, {bench: true, engine});
  if (home) return home;
  if (setup.tactics !== null && setup.tactics !== undefined && typeof setup.tactics !== 'object') return 'bad_tactics';
  return null;
}

function buildTeam(squad, engine) {
  const players = squad.lineup.map(ref => cardFor(ref, engine));
  const benchPlayers = squad.bench.map(ref => cardFor(ref, engine));
  const formation = squad.formation;
  const slots = engine.formationSlots(formation);
  const coach = coachFor(squad.coach, engine);
  const baseAvg = engine.lineupBaseRating(players, formation);
  return {
    players,
    names: players.map(card => card.n),
    benchPlayers,
    benchNames: benchPlayers.map(card => card.n),
    formation,
    slots,
    coach,
    baseAvg,
    avg: engine.coachAdjustedPower(baseAvg, coach)
  };
}

// Creates the same state js/06b-coach.js builds in startMatch for an offline coach match.
export function createDivision(setup, opponentSquad, seed, engine = GENERATED_ENGINE) {
  const home = buildTeam(setup.squad, engine);
  const away = buildTeam(opponentSquad, engine);
  const CG = {
    live: true, phase: 'live', level: null,
    names: home.names.slice(), players: home.players.slice(),
    benchSlots: home.benchPlayers.slice(), benchNames: home.benchNames.slice(),
    slots: home.slots.slice(), formation: home.formation, coach: home.coach, seed: seed >>> 0,
    half: 1, elapsed: 0, minute: 1, running: true, paused: false, halftime: false,
    scoreMe: 0, scoreOpp: 0, feed: [], future: [], mine: true,
    subsLeft: MAX_SUBS, tacLeft: MAX_TAC, subOpen: false,
    tactics: null, tacticsBreakdown: null, split: null, oppSplit: null,
    used: [], sentOff: [], off: {}, offAt: {},
    penOpen: false, penMine: true, penFoul: '', penReason: '',
    online: false, guest: false,
    pendIn: [], pending: [], seq: 0, autoSubAt: 0, aiLastMin: 0,
    divisionMatch: true, seasonMatch: false, tournamentMatch: false,
    myName: 'فريقي', oppName: 'الخصم',
    opp: {
      players: away.players.slice(), names: away.names.slice(),
      bench: away.benchPlayers.slice(), benchNames: away.benchNames.slice(),
      formation: away.formation, slots: away.slots.slice(), coach: away.coach,
      baseAvg: away.baseAvg, avg: away.avg, aiBench: true
    }
  };
  const ENG = engine.create({CG, sig: {v: ''}, consts: {MAX_SUBS, MAX_TAC}});
  if (setup.tactics) CG.tactics = ENG.normalizeTactics(setup.tactics, CG.players, CG.slots);
  ENG.ensureTactics();
  CG.oppTactics = ENG.oppTacticsFor(CG.seed);
  ENG.oppRecalc();
  ENG.recompute(0);
  CG.startPlayers = CG.players.slice();
  CG.startBench = CG.benchSlots.slice();
  return {CG, ENG, engine};
}

const sk = (mine, name) => (mine ? 'm:' : 'o:') + name;

// Mirrors js/06b-coach.js markOff: a player who left the pitch never appears again.
function markOff(CG, ENG, name, mine, minute, why) {
  if (!name) return;
  const evMine = ENG.__shared.evMine;
  const key = sk(mine !== false, name);
  const info = CG.off[key];
  if (!info || info.m > minute) CG.off[key] = {m: minute, why};
  CG.offAt[key] = Math.min(CG.offAt[key] === undefined ? minute : CG.offAt[key], minute);
  if (why === 'red' && mine !== false && CG.sentOff.indexOf(name) < 0) CG.sentOff.push(name);
  if (Array.isArray(CG.future)) {
    CG.future = CG.future.filter(event => {
      if (event.type === 'sub') return true;
      if (event.type === 'red' && event.who === name && evMine(event) === (mine !== false)) return event.m <= minute;
      return !ENG.evPairs(event).some(pair => pair[0] === name && pair[1] === (mine !== false) && event.m > minute);
    });
  }
}

function pickPenaltyTaker(CG, ENG, mine, minute, ctx) {
  const {isOff} = ENG.__shared;
  if (mine) {
    const pick = ENG.spPick('pen', CG.tactics, CG.players, CG.slots, formationRoleSlots(CG.formation));
    if (pick && !pick.auto && !isOff(pick.player.n, true)) return pick.player;
    const chosen = ctx.penalties.get(minute);
    if (chosen) {
      const onPitch = CG.players.find(player => player && player.n === chosen);
      if (onPitch) return onPitch;
      const onBench = CG.benchSlots.find(player => player && player.n === chosen);
      if (onBench) return onBench;
    }
  }
  const list = ENG.penTakers(!!mine);
  const free = list.filter(item => !isOff(item.player.n, !!mine));
  return (free[0] || list[0] || {}).player || null;
}

function resolvePenalty(CG, ENG, mine, minute, ctx) {
  const taker = pickPenaltyTaker(CG, ENG, mine, minute, ctx);
  if (!taker) return;
  const chance = ENG.penaltyGoalChance(taker, mine);
  const roll = ENG.hashRoll(CG.seed, minute, 'penkick' + taker.n + (ENG.cm(mine) ? 'm' : 'o'));
  if (roll < chance) {
    applyEvent(CG, ENG, {m: minute, type: 'goal', me: mine, who: taker.n, pen: true, reason: CG.penReason}, ctx);
    return;
  }
  const keeper = ENG.keeperName(!mine);
  if (keeper) applyEvent(CG, ENG, {m: minute, type: 'act', kind: 'save', pen: true, me: !mine, who: keeper, by: taker.n, reason: CG.penReason}, ctx);
  else applyEvent(CG, ENG, {m: minute, type: 'penmiss', me: mine, who: taker.n, reason: CG.penReason}, ctx);
}

// Mirrors the state side of js/06b-coach.js showEvent (no DOM, no sound, no timers).
function applyEvent(CG, ENG, event, ctx) {
  const isOff = ENG.__shared.isOff;
  const evMine = ENG.__shared.evMine;
  const evPairs = ENG.evPairs;
  if (event.type !== 'sub' && event.type !== 'red' &&
      evPairs(event).some(pair => isOff(pair[0], pair[1], event.m))) return;
  if (event.type === 'red' && isOff(event.who, evMine(event))) return;
  const mine = !!event.me;
  if (event.type === 'goal') { if (mine) CG.scoreMe++; else CG.scoreOpp++; }
  const foulPenalty = ENG.penaltyFromFoul(event, mine);
  if (foulPenalty) CG.penReason = ENG.penaltyReason(event.m, event.who, event.type);
  CG.feed.push(Object.assign({}, event, {mine, m: event.m}));
  if (event.type === 'red' && event.who) markOff(CG, ENG, event.who, mine, event.m, 'red');
  if (foulPenalty) {
    CG.feed.push({m: event.m, type: 'pen', mine: !mine, me: !mine, who: event.who, reason: CG.penReason});
    CG.penMinute = event.m;
    resolvePenalty(CG, ENG, !mine, event.m, ctx);
  }
  if (event.type === 'yellow') {
    const yellows = CG.feed.filter(item => item.type === 'yellow' && item.who === event.who && evMine(item) === mine).length;
    const alreadyOff = CG.feed.some(item => item.type === 'red' && item.who === event.who && evMine(item) === mine);
    if (yellows >= 2 && !alreadyOff) {
      CG.feed.push({m: event.m, type: 'red', mine, me: mine, who: event.who, second: true});
      markOff(CG, ENG, event.who, mine, event.m, 'red');
    }
  }
}

// Mirrors js/06b-coach.js swapOwn exactly: the swap plus the feed line, nothing else.
// The bookkeeping (used list, subs left) belongs to the caller, as in the client: applySub does
// it for a player request, benchAutoSub does it before queueing the engine's own substitution.
function swapOwnState(CG, ENG, outName, inName, minute) {
  const pitchIndex = CG.players.findIndex(player => player && player.n === outName);
  const benchIndex = CG.benchSlots.findIndex(player => player && player.n === inName);
  if (pitchIndex < 0 || benchIndex < 0) return 'sub_not_available';
  const incoming = CG.benchSlots[benchIndex];
  const outgoing = CG.players[pitchIndex];
  CG.players[pitchIndex] = incoming;
  CG.names[pitchIndex] = incoming.n;
  CG.benchSlots[benchIndex] = outgoing;
  CG.benchNames[benchIndex] = outgoing.n;
  CG.pendIn = CG.pendIn.filter(name => name !== incoming.n);
  ENG.ensureTactics();
  CG.feed.push({m: minute, type: 'sub', mine: true, me: true, who: outgoing.n, for: incoming.n});
  markOff(CG, ENG, outgoing.n, true, minute, 'sub');
  ENG.recompute(minute);
  return null;
}

// Mirrors js/06b-coach.js applySub: the player's own substitution request, validated first.
function applyManualSub(CG, ENG, outName, inName, minute) {
  const isOff = ENG.__shared.isOff;
  const usedName = ENG.__shared.usedName;
  const incoming = CG.benchSlots.find(player => player && player.n === inName);
  const outgoing = CG.players.find(player => player && player.n === outName);
  if (!incoming || !outgoing) return 'sub_not_available';
  if (usedName(incoming.n) || usedName(outgoing.n) || CG.pendIn.indexOf(incoming.n) >= 0) return 'sub_player_used';
  if (isOff(outgoing.n, true)) return 'sub_player_off';
  if (CG.subsLeft <= 0) return 'sub_limit';
  CG.used.push(outgoing.n);
  CG.subsLeft--;
  return swapOwnState(CG, ENG, outName, inName, minute);
}

// Mirrors js/06b-coach.js swapPitch: two players on the pitch change slots.
function swapPitch(CG, ENG, aName, bName, minute) {
  const {fitsSlotIn} = ENG;
  const i = CG.names.indexOf(aName);
  const j = CG.names.indexOf(bName);
  if (i < 0 || j < 0 || i === j) return 'swap_not_available';
  const pa = CG.players[i];
  const pb = CG.players[j];
  if (!pa || !pb) return 'swap_not_available';
  if (!fitsSlotIn(CG.slots, pa, j) || !fitsSlotIn(CG.slots, pb, i)) return 'swap_role_mismatch';
  CG.players[i] = pb;
  CG.players[j] = pa;
  CG.names[i] = pb.n;
  CG.names[j] = pa.n;
  ENG.ensureTactics();
  CG.feed.push({m: minute, type: 'swap', mine: true, me: true, who: pa.n, for: pb.n});
  ENG.recompute(minute);
  return null;
}

function applyTactic(CG, ENG, entry, minute) {
  const group = entry.g || 'press';
  const allowed = new Set([...(ENG.__shared.TAC_LIVE || []), ...(ENG.__shared.SP_KEYS || []), 'line']);
  if (!allowed.has(group)) return 'bad_tactic';
  CG.tactics = ENG.normalizeTactics(Object.assign({}, CG.tactics, {[group]: entry.v}), CG.players, CG.slots);
  ENG.recompute(minute);
  return null;
}

const LOG_KINDS = new Set(['tac', 'sub', 'swap', 'pen']);

// Validates the client's change log: bounded size, known kinds, integer minutes, known names.
export function normalizeLog(log) {
  if (log === undefined || log === null) return [];
  if (!Array.isArray(log) || log.length > 40) return null;
  const out = [];
  for (const entry of log) {
    if (!entry || typeof entry !== 'object') return null;
    if (!LOG_KINDS.has(entry.k)) return null;
    if (!Number.isInteger(entry.m) || entry.m < 1 || entry.m > LAST_MINUTE) return null;
    if (entry.k === 'sub') {
      if (typeof entry.out !== 'string' || typeof entry.inn !== 'string') return null;
      out.push({k: 'sub', m: entry.m, out: entry.out, inn: entry.inn});
    } else if (entry.k === 'swap') {
      if (typeof entry.a !== 'string' || typeof entry.b !== 'string') return null;
      out.push({k: 'swap', m: entry.m, a: entry.a, b: entry.b});
    } else if (entry.k === 'tac') {
      if (typeof entry.g !== 'string') return null;
      out.push({k: 'tac', m: entry.m, g: entry.g, v: entry.v === undefined ? null : entry.v});
    } else {
      if (typeof entry.who !== 'string') return null;
      out.push({k: 'pen', m: entry.m, who: entry.who});
    }
  }
  return out;
}

// Mirrors js/06b-coach.js swapOpp: the opponent AI substitutes from its own bench.
function swapOpp(CG, ENG, outName, incoming, minute) {
  const opp = CG.opp;
  if (!opp || !Array.isArray(opp.names)) return 'opp_missing';
  const index = opp.names.indexOf(outName);
  if (index < 0) return 'opp_player_not_found';
  const old = opp.players[index];
  if (Array.isArray(opp.shownBench) && old) {
    opp.shownBench = opp.shownBench.map(player => player && player.n === incoming.n ? old : player);
    opp.usedBench = (opp.usedBench || []).concat([old.n]);
  }
  opp.players[index] = incoming;
  opp.names[index] = incoming.n;
  CG.oppTactics = ENG.normalizeTactics(Object.assign({}, CG.oppTactics), opp.players, opp.slots || formationSlots(opp.formation));
  ENG.oppRecalc();
  CG.feed.push({m: minute, type: 'sub', mine: false, me: false, who: outName, for: incoming.n});
  markOff(CG, ENG, outName, false, minute, 'sub');
  return null;
}

function applyOppTactic(CG, ENG, entry, minute) {
  const opp = CG.opp;
  if (!opp) return 'opp_missing';
  const group = entry.g || 'press';
  CG.oppTactics = ENG.normalizeTactics(Object.assign({}, CG.oppTactics, {[group]: entry.v}), opp.players, opp.slots || formationSlots(opp.formation));
  ENG.oppRecalc();
  ENG.recompute(minute);
  return null;
}

// Mirrors js/06b-coach.js applyChange for a queued engine change (own auto substitution,
// opponent AI substitution or opponent pressure change).
function applyQueued(CG, ENG, change, minute) {
  if (!change) return null;
  if (change.k === 'sub' && change.own) return swapOwnState(CG, ENG, change.out, change.inn && change.inn.n ? change.inn.n : change.inn, minute);
  if (change.k === 'sub') return swapOpp(CG, ENG, change.out, change.inn, minute);
  if (change.k === 'tac' && change.own) return applyTactic(CG, ENG, change, minute);
  if (change.k === 'tac') return applyOppTactic(CG, ENG, change, minute);
  return null;
}

// Replays minutes 1..90 and returns the official result exactly as the device saw it.
export function replayDivision(game, log = [], untilMinute = LAST_MINUTE) {
  const {CG, ENG} = game;
  if (!Number.isInteger(untilMinute) || untilMinute < 0 || untilMinute > LAST_MINUTE) {
    return {ok: false, error: 'bad_minute'};
  }
  const entries = normalizeLog(log);
  if (!entries) return {ok: false, error: 'bad_log'};
  const ctx = {penalties: new Map()};
  const byMinute = new Map();
  for (const entry of entries) {
    if (entry.k === 'pen') {
      if (!ctx.penalties.has(entry.m)) ctx.penalties.set(entry.m, entry.who);
      continue;
    }
    if (!byMinute.has(entry.m)) byMinute.set(entry.m, []);
    byMinute.get(entry.m).push(entry);
  }
  const advanceEvents = minute => {
    while (CG.future.length && CG.future[0].m <= minute) applyEvent(CG, ENG, CG.future.shift(), ctx);
  };
  const problems = [];
  for (let minute = 1; minute <= untilMinute; minute++) {
    if (minute === HALF_MINUTES + 1) { CG.half = 2; CG.elapsed = 0; CG.halftime = false; }
    CG.minute = minute;
    CG.elapsed = minute <= HALF_MINUTES ? minute : minute - HALF_MINUTES;
    ENG.aiCoachTick(minute);
    for (;;) {
      const next = CG.pending && CG.pending[0];
      if (!next || next.E > minute) break;
      advanceEvents(next.E);
      if (CG.future.length && CG.future[0].m <= next.E) break;
      CG.pending.shift();
      const error = applyQueued(CG, ENG, next, next.E);
      if (error) problems.push({m: next.E, k: next.k, error});
    }
    advanceEvents(minute);
    for (const entry of (byMinute.get(minute) || [])) {
      const error = entry.k === 'sub' ? applyManualSub(CG, ENG, entry.out, entry.inn, minute)
        : entry.k === 'swap' ? swapPitch(CG, ENG, entry.a, entry.b, minute)
        : applyTactic(CG, ENG, entry, minute);
      if (error) problems.push({m: minute, k: entry.k, error});
    }
  }
  advanceEvents(untilMinute);
  const table = ENG.finalTable();
  const all = [...table.mine, ...table.opp].sort((a, b) => b.rating - a.rating || b.goals - a.goals);
  const mvp = all[0] || null;
  return {
    ok: true,
    score: {me: CG.scoreMe, opp: CG.scoreOpp},
    minute: untilMinute,
    events: CG.feed.map(event => Object.assign({}, event)),
    ratings: {mine: table.mine, opp: table.opp},
    motm: mvp ? {name: mvp.name, side: mvp.side, rating: mvp.rating, goals: mvp.goals} : null,
    subs: {
      mine: CG.feed.filter(event => event.type === 'sub' && event.mine).length,
      opp: CG.feed.filter(event => event.type === 'sub' && !event.mine).length,
      left: CG.subsLeft
    },
    problems,
    snapshot: {
      clock: {minute: untilMinute, half: untilMinute > HALF_MINUTES ? 2 : 1,
        elapsed: untilMinute > HALF_MINUTES ? untilMinute - HALF_MINUTES : untilMinute,
        status: untilMinute >= LAST_MINUTE ? 'finished' : 'active'},
      score: {me: CG.scoreMe, opp: CG.scoreOpp},
      home: {
        players: CG.players.map(player => player && ({id: player.id, n: player.n, p: player.p,
          role: player.role, r: player.r, stats: player.stats})),
        bench: CG.benchSlots.map(player => player && ({id: player.id, n: player.n, p: player.p,
          role: player.role, r: player.r, stats: player.stats})),
        formation: CG.formation, tactics: CG.tactics, subsLeft: CG.subsLeft,
        used: CG.used.slice(), sentOff: CG.sentOff.slice(), ratings: table.mine
      },
      away: {
        players: CG.opp.players.map(player => player && ({id: player.id, n: player.n, p: player.p,
          role: player.role, r: player.r, stats: player.stats})),
        bench: (CG.opp.bench || []).map(player => player && ({id: player.id, n: player.n, p: player.p,
          role: player.role, r: player.r, stats: player.stats})),
        formation: CG.opp.formation, tactics: CG.oppTactics, ratings: table.opp
      },
      events: CG.feed.map(event => Object.assign({}, event))
    }
  };
}
