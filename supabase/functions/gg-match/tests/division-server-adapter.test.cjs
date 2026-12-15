const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

global.window = global;
global.crypto = crypto.webcrypto;
global.localStorage = {
  getItem(key) {
    if (key !== "ggcloud_session_v1") return null;
    return JSON.stringify({access_token:"test-access-token"});
  }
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

  const clock = await api.clock();
  assert.equal(clock.minute,1);
  const command = await api.command({k:"tac",g:"press",v:"high"});
  assert.equal(command.seq,1);
  assert.equal(api.matchState().seq,1);

  await api.pause();
  await api.resume();
  const result = await api.finishLive();
  assert.equal(result.score.me,1);
  assert.equal(api.matchState().status,"finished");

  assert.deepEqual(calls.map(call=>call.body.action),[
    "div_create","div_clock","div_command","div_pause","div_resume","div_finish"
  ]);
  assert.ok(calls.every(call=>call.url.endsWith("/functions/v1/gg-match")));
  assert.ok(calls.every(call=>call.options.headers.Authorization === "Bearer test-access-token"));
});
