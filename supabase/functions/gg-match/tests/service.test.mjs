import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { GENERATED_ENGINE } from "../division.mjs";
import { engineVersion } from "../engine.generated.mjs";
import { makeDivisionService } from "../service.mjs";

function squad() {
  const formation = "4-3-3";
  const used = new Set();
  const lineup = GENERATED_ENGINE.formationRoleSlots(formation).map(role => {
    const p = GENERATED_ENGINE.players.find(x => x?.id && !used.has(x.person) && GENERATED_ENGINE.playsRole(x, role));
    used.add(p.person);
    return p.id;
  });
  const bench = ["GK", "CB", "CM", "ST"].map(role => {
    const p = GENERATED_ENGINE.players.find(x => x?.id && !used.has(x.person) && GENERATED_ENGINE.playsRole(x, role));
    used.add(p.person);
    return p.id;
  });
  return {lineup, bench, formation, coach:GENERATED_ENGINE.coaches[0].n};
}

function fakeDb({minute = 90, phase = "finished", log = []} = {}) {
  const team = squad();
  const row = {
    match_key:"11111111-1111-4111-8111-111111111111",
    seed:123456,
    engine_version:engineVersion,
    home:{...team,tactics:null},
    away:team,
    change_log:log,
    result:null,
    seq:log.length,
    status:"active"
  };
  const state = {row, updates:[]};
  const db = {
    from() {
      let update = null;
      const q = {
        select() { return q; },
        eq() { return q; },
        is() { return q; },
        maybeSingle() { return Promise.resolve({data:update ? {...row,...update} : row,error:null}); },
        single() { return Promise.resolve({data:row,error:null}); },
        update(values) { update = values; state.updates.push(values); return q; }
      };
      return q;
    },
    async rpc(name,args) {
      if (name === "gg_division_clock_read")
        return {data:{ok:true,minute,phase,paused:false},error:null};
      if (name === "gg_division_append_command") {
        state.appended = args;
        return {data:{ok:true,seq:(args.p_expected_seq || 0)+1,minute:args.p_minute,status:"active"},error:null};
      }
      throw new Error("unexpected_rpc:" + name);
    }
  };
  return {db,state};
}

const key = "11111111-1111-4111-8111-111111111111";

Deno.test("division finish rejects a client-supplied log", async () => {
  const {db,state} = fakeDb();
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    {action:"div_finish",matchKey:key,log:[{k:"tac",m:4,g:"press",v:"high"}]});
  assertEquals(result.error,"bad_request");
  assertEquals(state.updates.length,0);
});

Deno.test("division finish refuses to finalize before server clock reaches 90", async () => {
  const {db,state} = fakeDb({minute:89,phase:"second_half"});
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    {action:"div_finish",matchKey:key});
  assertEquals(result.error,"match_in_progress");
  assertEquals(state.updates.length,0);
});

Deno.test("division finish derives result from persisted server journal and closes the session", async () => {
  const serverLog = [{k:"tac",m:10,g:"press",v:"high"}];
  const {db,state} = fakeDb({log:serverLog});
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    {action:"div_finish",matchKey:key});
  assertEquals(result.ok,true);
  assertEquals(result.minute,90);
  assertEquals(state.updates.length,1);
  assertEquals(state.updates[0].status,"finished");
  assertEquals(state.updates[0].minute,90);
  assertEquals(state.updates[0].result.score,result.score);
});

Deno.test("division rejects penalty taker commands without a live home penalty", async () => {
  const {db,state} = fakeDb({minute:1,phase:"first_half"});
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", {
    action:"div_command",
    matchKey:key,
    expectedSeq:0,
    commandId:"22222222-2222-4222-8222-222222222222",
    command:{k:"pen",who:"LEO MESSI"}
  });
  assertEquals(result.error,"penalty_choice_unavailable");
  assertEquals(state.updates.length,0);
});

Deno.test("division create persists the complete server-generated opponent squad", async () => {
  const setupSquad = squad();
  const state = {};
  const db = {
    from() {
      let inserted = null;
      const q = {
        insert(value) { inserted = value; state.inserted = value; return q; },
        select() { return q; },
        single() {
          return Promise.resolve({data:{
            match_key:inserted.match_key,seed:inserted.seed,home:inserted.home,away:inserted.away
          },error:null});
        }
      };
      return q;
    }
  };
  const serve = makeDivisionService(db,{seed:()=>123456});
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_create",
    matchKey:key,
    setup:{mode:"division",squad:setupSquad,tactics:null}
  });
  assertEquals(result.ok,true);
  assertEquals(Array.isArray(state.inserted.away.bench),true);
  assertEquals(state.inserted.away.bench.length > 0,true);
  assertEquals(result.opp.bench.length,state.inserted.away.bench.length);
});

Deno.test("division accepts a legal tactic only after server replay validation", async () => {
  const {db,state} = fakeDb({minute:20,phase:"first_half"});
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_command",matchKey:key,expectedSeq:0,
    commandId:"33333333-3333-4333-8333-333333333333",
    command:{k:"tac",g:"press",v:"high"}
  });
  assertEquals(result.ok,true);
  assertEquals(result.seq,1);
  assertEquals(state.appended.p_command,{k:"tac",g:"press",v:"high"});
  assertEquals(result.snapshot.clock.minute,20);
  assertEquals(result.snapshotVersion,1);
});

Deno.test("division rejects stale command sequence before appending", async () => {
  const {db,state} = fakeDb({minute:20,phase:"first_half"});
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_command",matchKey:key,expectedSeq:4,
    commandId:"44444444-4444-4444-8444-444444444444",
    command:{k:"tac",g:"press",v:"high"}
  });
  assertEquals(result.error,"stale_seq");
  assertEquals(state.appended,undefined);
});

Deno.test("division command retries reuse the original server receipt", async () => {
  const {db,state} = fakeDb({minute:20,phase:"first_half",log:[{k:"tac",g:"press",v:"high",m:20,seq:1}]});
  const requestId="55555555-5555-4555-8555-555555555555";
  const row = state.row;
  row.seq=1;
  row.request_receipts = {[requestId]:{intent:{k:"tac",g:"press",v:"high"},response:{ok:true,seq:1,minute:20}}};
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_command",matchKey:key,expectedSeq:0,commandId:requestId,
    command:{k:"tac",g:"press",v:"high"}
  });
  assertEquals(result.ok,true);
  assertEquals(result.seq,1);
  assertEquals(state.appended.p_request_id,requestId);
});

Deno.test("division command retry returns its receipt even after the final whistle", async () => {
  const serverLog = [{k:"tac",m:20,g:"press",v:"high"}];
  const {db,state} = fakeDb({minute:90,phase:"finished",log:serverLog});
  const requestId="88888888-8888-4888-8888-888888888888";
  state.row.seq=1;
  state.row.request_receipts = {[requestId]:{
    intent:{k:"tac",g:"press",v:"high"},
    response:{ok:true,seq:1,minute:20}
  }};
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_command",matchKey:key,expectedSeq:0,commandId:requestId,
    command:{k:"tac",g:"press",v:"high"}
  });
  assertEquals(result.ok,true);
  assertEquals(result.seq,1);
  assertEquals(state.appended.p_request_id,requestId);
});

Deno.test("division abandonment is server-owned and rejects a client-supplied result", async () => {
  const {db,state} = fakeDb({minute:24,phase:"first_half"});
  const serve = makeDivisionService(db);
  const forged = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_abandon",matchKey:key,score:{me:99,opp:0}
  });
  assertEquals(forged.error,"bad_request");
  assertEquals(state.updates.length,0);

  const abandoned = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_abandon",matchKey:key
  });
  assertEquals(abandoned.ok,true);
  assertEquals(abandoned.status,"abandoned");
  assertEquals(state.updates[0].status,"abandoned");
});

Deno.test("division rejects commands after the authoritative final whistle", async () => {
  const {db,state} = fakeDb({minute:90,phase:"finished"});
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_command",matchKey:key,expectedSeq:0,
    commandId:"66666666-6666-4666-8666-666666666666",
    command:{k:"tac",g:"press",v:"high"}
  });
  assertEquals(result.error,"match_finished");
  assertEquals(state.appended,undefined);
});

Deno.test("division cannot be abandoned after full time to evade finalization", async () => {
  const {db,state} = fakeDb({minute:90,phase:"finished"});
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_abandon",matchKey:key
  });
  assertEquals(result.error,"match_finished_requires_finish");
  assertEquals(state.updates.length,0);
});

Deno.test("division service surfaces an atomic stale-clock rejection from the database", async () => {
  const {db} = fakeDb({minute:12,phase:"first_half"});
  const baseRpc = db.rpc.bind(db);
  db.rpc = async (name,args) => {
    if (name === "gg_division_append_command")
      return {data:{ok:false,error:"stale_clock",seq:0,minute:13},error:null};
    return baseRpc(name,args);
  };
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_command",matchKey:key,expectedSeq:0,
    commandId:"77777777-7777-4777-8777-777777777777",
    command:{k:"tac",g:"press",v:"high"}
  });
  assertEquals(result.error,"stale_clock");
  assertEquals(result.minute,13);
});

Deno.test("division clock response pins the snapshot schema version", async () => {
  const {db} = fakeDb({minute:20,phase:"first_half"});
  const serve = makeDivisionService(db);
  const result = await serve("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",{
    action:"div_clock",matchKey:key
  });
  assertEquals(result.ok,true);
  assertEquals(result.snapshotVersion,1);
  assertEquals(result.snapshot.clock.minute,20);
});
