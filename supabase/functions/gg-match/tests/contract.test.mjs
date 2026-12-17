import { assertEquals, assert, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { GENERATED_ENGINE, createDivision, replayDivision } from "../division.mjs";

function makeSquad() {
  const formation = "4-3-3";
  const used = new Set();
  const lineup = GENERATED_ENGINE.formationRoleSlots(formation).map(role => {
    const card = GENERATED_ENGINE.players.find(p => p?.id && !used.has(p.person) && GENERATED_ENGINE.playsRole(p, role));
    if (!card) throw new Error("test_catalog_missing_role:" + role);
    used.add(card.person); return card.id;
  });
  const bench = ["GK","CB","CM","ST"].map(role => {
    const card = GENERATED_ENGINE.players.find(p => p?.id && !used.has(p.person) && GENERATED_ENGINE.playsRole(p, role));
    if (!card) throw new Error("test_catalog_missing_bench_role:" + role);
    used.add(card.person); return card.id;
  });
  return {lineup,bench,formation,coach:GENERATED_ENGINE.coaches[0].n};
}

Deno.test("division snapshot conforms to the documented render contract", () => {
  const squad = makeSquad();
  const result = replayDivision(createDivision({mode:"division",squad,tactics:null},squad,0x10203040),[],0);
  assertEquals(result.ok,true);
  const s = result.snapshot;
  assertEquals(Object.keys(s).sort(),["away","clock","events","home","score"]);
  assertEquals(Object.keys(s.clock).sort(),["elapsed","half","minute","status"]);
  assertEquals(s.clock,{minute:0,half:1,elapsed:0,status:"active"});
  assertEquals(Object.keys(s.score).sort(),["me","opp"]);
  for (const side of ["home","away"]) {
    assertEquals(Object.keys(s[side]).sort(), side === "home"
      ? ["bench","formation","players","ratings","sentOff","subsLeft","tactics","used"]
      : ["bench","formation","players","ratings","tactics"]);
    assertEquals(s[side].players.length,11);
    assert(s[side].bench.length >= 1);
    assert(typeof s[side].formation === "string");
    assert(Array.isArray(s[side].ratings));
    for (const p of s[side].players.filter(Boolean)) {
      for (const key of ["id","n","p","role","r","stats"]) assert(Object.hasOwn(p,key));
      assertEquals(typeof p.stats,"object");
    }
  }
  assertEquals(Array.isArray(s.events),true);
  assertEquals(JSON.parse(JSON.stringify(s)),s,"snapshot must be JSON serializable");
  assertNotEquals(result.snapshot.home.players[0],undefined);
});
