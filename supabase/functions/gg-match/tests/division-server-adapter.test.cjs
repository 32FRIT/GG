const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

global.window = global;
global.crypto = crypto.webcrypto;
const localStore = new Map();
global.localStorage = {
  getItem(key) {
    if (key === "ggcloud_session_v1") return JSON.stringify({access_token:"test-access-token"});
    return localStore.has(key) ? localStore.get(key) : null;
  },
  setItem(key,value) { localStore.set(key,String(value)); },
  removeItem(key) { localStore.delete(key); }
};

const calls = [];
let failCommandAttempts = 0;
let failCreateAttempts = 0;
global.fetch = async (url, options) => {
  const body = JSON.parse(options.body);
  calls.push({url, options, body});
  let result;
  if (body.action === "div_create") {
    if (failCreateAttempts > 0) { failCreateAttempts--; throw new TypeError("simulated_create_response_loss"); }
    result = {ok:true,matchKey:body.matchKey,seed:123456,engineVersion:"v-test",
      opp:{lineup:["a"],bench:["b"],formation:"4-3-3",coach:"Coach"}};
  } else if (body.action === "div_clock") {
    result = {ok:true,seq:0,minute:1,phase:"first_half",paused:false,snapshot:{}};
  } else if (body.action === "div_command") {
    if (failCommandAttempts > 0) { failCommandAttempts--; throw new TypeError("simulated_network_drop"); }
    result = {ok:true,seq:1,minute:2,phase:"first_half",paused:false,snapshot:{}};
  } else if (body.action === "div_pause" || body.action === "div_resume") {
    result = {ok:true,paused:body.action === "div_pause"};
  } else if (body.action === "div_finish") {
    result = {ok:true,minute:90,score:{me:1,opp:0}};
  } else if (body.action === "div_abandon") {
    result = {ok:true,status:"abandoned"};
  } else {
    result = {ok:false,error:"unexpected_action"};
  }
  return {ok:true,status:200,json:async()=>result};
};

require("../../../../js/07d-division-server.js");

test("Division browser adapter calls the live server API for the whole session", async () => {
  const api = global.ggDivisionServer;
  api.clearLiveMatch();
  assert.equal(api.ready(),true);
  const created = await api.createMatch({
    lineup:Array.from({length:11},(_,i)=>"p"+i),
    bench:["b1","b2","b3","b4"],
    formation:"4-3-3",
    coach:"Coach"
  },null);
  assert.equal(created.ok,true);
  assert.equal(api.matchState().matchKey,created.matchKey);
  assert.equal(api.matchState().seq,0);
  assert.ok(localStore.has("gg_live_division_match_v1"));

  // Simulate a page reload: the server-owned match key/cursor must be recoverable.
  delete require.cache[require.resolve("../../../../js/07d-division-server.js")];
  require("../../../../js/07d-division-server.js");
  const reloadedApi = global.ggDivisionServer;
  assert.equal(reloadedApi.matchState().matchKey,created.matchKey);

  const clock = await reloadedApi.clock();
  assert.equal(clock.minute,1);
  const command = await reloadedApi.command({k:"tac",g:"press",v:"high"});
  assert.equal(command.seq,1);
  assert.equal(reloadedApi.matchState().seq,1);

  await reloadedApi.pause();
  await reloadedApi.resume();
  const result = await reloadedApi.finishLive();
  assert.equal(result.score.me,1);
  assert.equal(reloadedApi.matchState().status,"finished");

  await reloadedApi.createMatch({
    lineup:Array.from({length:11},(_,i)=>"q"+i),
    bench:["qb1","qb2","qb3","qb4"],
    formation:"4-3-3",
    coach:"Coach"
  },null);
  const abandoned = await reloadedApi.abandon();
  assert.equal(abandoned.status,"abandoned");
  assert.equal(reloadedApi.matchState().status,"abandoned");

  assert.deepEqual(calls.map(call=>call.body.action),[
    "div_create","div_clock","div_command","div_pause","div_resume","div_finish","div_create","div_abandon"
  ]);
  assert.ok(calls.every(call=>call.url.endsWith("/functions/v1/gg-match")));
  assert.ok(calls.every(call=>call.options.headers.Authorization === "Bearer test-access-token"));
});


test("ambiguous command response retries the exact same idempotency key and payload", async () => {
  const api = global.ggDivisionServer;
  api.clearLiveMatch();
  await api.createMatch({
    lineup:Array.from({length:11},(_,i)=>"r"+i),bench:["rb1","rb2","rb3","rb4"],
    formation:"4-3-3",coach:"Coach"
  },null);
  failCommandAttempts = 1;
  const before = calls.length;
  const result = await api.command({k:"tac",g:"press",v:"high"});
  const attempts = calls.slice(before).filter(call => call.body.action === "div_command");
  assert.equal(result.ok,true);
  assert.equal(attempts.length,2);
  assert.equal(attempts[0].body.commandId,attempts[1].body.commandId);
  assert.deepEqual(attempts[0].body,attempts[1].body);
  assert.equal(api.matchState().pendingCommand,null);
});

test("pending command survives repeated network failure and can be retried after reload", async () => {
  const api = global.ggDivisionServer;
  api.clearLiveMatch();
  await api.createMatch({
    lineup:Array.from({length:11},(_,i)=>"s"+i),bench:["sb1","sb2","sb3","sb4"],
    formation:"4-3-3",coach:"Coach"
  },null);
  failCommandAttempts = 2;
  await assert.rejects(api.command({k:"tac",g:"press",v:"low"}));
  const pending = api.matchState().pendingCommand;
  assert.ok(pending && pending.commandId);
  assert.equal(api.matchState().seq,0);
  await assert.rejects(api.command({k:"swap",a:"x",b:"y"}),/pending_command_unresolved/);

  delete require.cache[require.resolve("../../../../js/07d-division-server.js")];
  require("../../../../js/07d-division-server.js");
  const recovered = global.ggDivisionServer;
  assert.equal(recovered.matchState().pendingCommand.commandId,pending.commandId);
  const before = calls.length;
  const result = await recovered.retryPendingCommand();
  const attempts = calls.slice(before).filter(call => call.body.action === "div_command");
  assert.equal(result.ok,true);
  assert.equal(attempts.length,1);
  assert.deepEqual(attempts[0].body,pending.body);
  assert.equal(recovered.matchState().pendingCommand,null);
});


test("ambiguous match creation retries the same match key and exact setup", async () => {
  const api = global.ggDivisionServer;
  api.clearLiveMatch();
  const squad = {lineup:Array.from({length:11},(_,i)=>"create"+i),
    bench:["cb1","cb2","cb3","cb4"],formation:"4-3-3",coach:"Coach"};
  failCreateAttempts = 1;
  const before = calls.length;
  const result = await api.createMatch(squad,{press:"high"});
  const attempts = calls.slice(before).filter(call => call.body.action === "div_create");
  assert.equal(result.ok,true);
  assert.equal(attempts.length,2);
  assert.equal(attempts[0].body.matchKey,attempts[1].body.matchKey);
  assert.deepEqual(attempts[0].body,attempts[1].body);
  assert.equal(api.matchState().status,"active");
  assert.equal(api.matchState().pendingCreate,null);
});

test("pending match creation survives reload and can be retried with same match key", async () => {
  const api = global.ggDivisionServer;
  api.clearLiveMatch();
  const squad = {lineup:Array.from({length:11},(_,i)=>"recover"+i),
    bench:["db1","db2","db3","db4"],formation:"4-3-3",coach:"Coach"};
  failCreateAttempts = 2;
  await assert.rejects(api.createMatch(squad,null));
  const pending = api.matchState().pendingCreate;
  assert.ok(pending);
  assert.equal(api.matchState().status,"creating");
  await assert.rejects(api.createMatch(squad,null),/pending_create_unresolved/);

  delete require.cache[require.resolve("../../../../js/07d-division-server.js")];
  require("../../../../js/07d-division-server.js");
  const recovered = global.ggDivisionServer;
  const matchKey = recovered.matchState().matchKey;
  assert.equal(matchKey,pending.body.matchKey);
  const before = calls.length;
  const result = await recovered.retryPendingCreate();
  const attempts = calls.slice(before).filter(call => call.body.action === "div_create");
  assert.equal(result.ok,true);
  assert.equal(attempts.length,1);
  assert.deepEqual(attempts[0].body,pending.body);
  assert.equal(recovered.matchState().pendingCreate,null);
});
