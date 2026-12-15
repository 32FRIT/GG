import { assertEquals, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  GENERATED_ENGINE, createDivision, replayDivision, validateDivisionSetup,
  validateSquad, normalizeLog
} from "../division.mjs";

function makeSquad() {
  const formation = "4-3-3";
  const used = new Set();
  const lineup = GENERATED_ENGINE.formationRoleSlots(formation).map(role => {
    const card = GENERATED_ENGINE.players.find(p => p?.id && !used.has(p.person) &&
      GENERATED_ENGINE.playsRole(p, role));
    if (!card) throw new Error("test_catalog_missing_role:" + role);
    used.add(card.person);
    return card.id;
  });
  const bench = ["GK", "CB", "CM", "ST"].map(role => {
    const card = GENERATED_ENGINE.players.find(p => p?.id && !used.has(p.person) &&
      GENERATED_ENGINE.playsRole(p, role));
    if (!card) throw new Error("test_catalog_missing_bench_role:" + role);
    used.add(card.person);
    return card.id;
  });
  return {lineup, bench, formation, coach: GENERATED_ENGINE.coaches[0].n};
}

Deno.test("division setup accepts a complete legal squad", () => {
  const squad = makeSquad();
  assertEquals(validateSquad(squad), null);
  assertEquals(validateDivisionSetup({mode:"division", squad, tactics:null}), null);
});

Deno.test("division setup rejects duplicate starters and invalid formations", () => {
  const squad = makeSquad();
  const duplicate = {...squad, lineup:[...squad.lineup]};
  duplicate.lineup[1] = duplicate.lineup[0];
  assertEquals(validateSquad(duplicate), "lineup_duplicate");
  assertNotEquals(validateDivisionSetup({mode:"division", squad:{...squad, formation:"5-5-1"}, tactics:null}), null);
});

Deno.test("same seed and same setup produce the same server replay", () => {
  const squad = makeSquad();
  const setup = {mode:"division", squad, tactics:null};
  const first = replayDivision(createDivision(setup, squad, 0x12345678), []);
  const second = replayDivision(createDivision(setup, squad, 0x12345678), []);
  assertEquals(first.ok, true);
  assertEquals(second.ok, true);
  assertEquals(first, second);
  assertEquals(first.minute, 90);
  assertEquals(first.problems, []);
});

Deno.test("malformed client change logs are rejected", () => {
  assertEquals(normalizeLog([{k:"unknown",m:10}]), null);
  assertEquals(normalizeLog([{k:"tac",m:91,g:"press",v:"high"}]), null);
  assertEquals(normalizeLog(new Array(41).fill({k:"tac",m:10,g:"press",v:"high"})), null);
});
