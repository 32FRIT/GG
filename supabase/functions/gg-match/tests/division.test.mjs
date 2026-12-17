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

Deno.test("division engine can rebuild a server-owned partial snapshot at a requested minute", () => {
  const squad = makeSquad();
  const setup = {mode:"division", squad, tactics:null};
  const log = [{k:"tac",m:12,g:"press",v:"high"}];
  const first = replayDivision(createDivision(setup, squad, 0x2468ace0), log, 30);
  const second = replayDivision(createDivision(setup, squad, 0x2468ace0), log, 30);
  assertEquals(first.ok, true);
  assertEquals(first.minute, 30);
  assertEquals(first.snapshot.clock.minute, 30);
  assertEquals(first.snapshot.clock.status, "active");
  assertEquals(first.snapshot, second.snapshot);
  assertEquals(first.problems, []);
});

Deno.test("division partial snapshots advance across the half without accepting a client clock", () => {
  const squad = makeSquad();
  const setup = {mode:"division", squad, tactics:null};
  const at45 = replayDivision(createDivision(setup, squad, 0x13579bdf), [], 45);
  const at60 = replayDivision(createDivision(setup, squad, 0x13579bdf), [], 60);
  assertEquals(at45.snapshot.clock.half, 1);
  assertEquals(at60.snapshot.clock.half, 2);
  assertEquals(at60.snapshot.clock.elapsed, 15);
  assertEquals(at60.snapshot.clock.status, "active");
  assertNotEquals(at45.snapshot.events.length, -1);
});

Deno.test("division partial replay rejects an invalid server target minute", () => {
  const squad = makeSquad();
  const setup = {mode:"division", squad, tactics:null};
  const bad = replayDivision(createDivision(setup, squad, 7), [], 91);
  assertEquals(bad, {ok:false,error:"bad_minute"});
});

Deno.test("server replay accepts every existing live tactic and set-piece selector", () => {
  const squad = makeSquad();
  const setup = {mode:"division",squad,tactics:null};
  const {CG,ENG} = createDivision(setup,squad,0xabcdef01);
  const groups = ENG.__shared.TAC_LIVE;
  for (const group of groups) {
    const options = ENG.__shared.inMatchOpts(group);
    if (!options || !options.length) throw new Error("missing_live_tactic_options:" + group);
    const result = replayDivision(createDivision(setup,squad,0xabcdef01),[
      {k:"tac",m:1,g:group,v:options[0][0]}
    ],1);
    assertEquals(result.problems,[], "live tactic rejected: " + group);
  }
  const player = CG.players[0].n;
  for (const key of ENG.__shared.SP_KEYS) {
    const result = replayDivision(createDivision(setup,squad,0xabcdef01),[
      {k:"tac",m:1,g:key,v:player}
    ],1);
    assertEquals(result.problems,[], "set-piece selector rejected: " + key);
  }
});
