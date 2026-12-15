import { playMatch, players, coaches, lineupBaseRating, coachAdjustedPower, formationSlots, formationRoleSlots, playsRole } from './engine.generated.mjs';

// Explicit staging-only fixtures. No enrollment, currency, or reward paths.
export function buildFixture(fixture, seed, opponentBench = false) {
  const formation = fixture === 'wide' ? '4-3-3' : '4-4-2';
  function team(offset, withBench, teamSeed) {
    const used = new Set();
    const pick = (role) => {
      const p = players.find((card, i) => i >= offset && playsRole(card, role) && !used.has(card.person));
      if (!p) throw new Error('fixture_incomplete');
      used.add(p.person);
      return p;
    };
    const cards = formationRoleSlots(formation).map(pick);
    const benchPlayers = withBench ? ['GK','CB','CM','ST'].map(pick) : [];
    const coach = coaches[offset % coaches.length];
    const baseAvg = lineupBaseRating(cards, formation);
    return {
      players: cards, names: cards.map(p => p.n),
      benchPlayers, benchNames: benchPlayers.map(p => p.n),
      formation, slots: formationSlots(formation), coach,
      baseAvg, avg: coachAdjustedPower(baseAvg, coach),
      ...(teamSeed === undefined ? {} : { seed: teamSeed })
    };
  }
  return [team(1, true, seed), team(42, opponentBench, fixture === 'wide' ? (seed ^ 0x9e3779b9) >>> 0 : undefined)];
}

export function createStandard(fixture, seed) {
  const [me, opponent] = buildFixture(fixture, seed);
  const { ev, ratings, motm, mine } = playMatch(me, opponent);
  const goals = ev.filter(e => e.type === 'goal');
  const home = goals.filter(e => (e.s === 'A') === mine).length;
  const preview = team => ({ formation: team.formation, names: team.names, benchNames: team.benchNames, coach: team.coach.n, avg: team.avg });
  return { timeline: ev, result: { home, away: goals.length - home, mine, ratings, motm }, teams: [preview(me), preview(opponent)] };
}
