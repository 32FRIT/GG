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
global.fetch = async (url, options) => {
  const body = JSON.parse(options.body);
  calls.push({url, options, body});
  let result;
  if (body.action === "div_create") {
    result = {ok:true,matchKey:body.matchKey,seed:123456,engineVersion:"v-test",
      opp:{lineup:["a"],bench:["b"],formation:"4-3-3",coach:"Coach"}};
  } else if (body.action === "div_clock") {
    result = {ok:true,seq:0,minute:1,phase:"first_half",paused:false,snapshot:{}};
  } else if (body.action === "div_command") {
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
