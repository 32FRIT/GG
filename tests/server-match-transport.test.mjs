import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../js/16-server-match.js", import.meta.url), "utf8");
const calls = [];
let nextId = 0;
const responses = {
  create: () => ({ sessionId: "test-session", seq: 0 }),
  advance: body => ({ seq: body.expectedSeq + 1, minute: body.targetMinute, events: [] }),
  command: body => ({ seq: body.expectedSeq + 1, accepted: true }),
  snapshot: () => ({ seq: 2, minute: 45 }),
  finish: () => ({ ok: true, result: { home: 1, away: 0 } }),
  abandon: () => ({ ok: true, abandoned: true })
};
const window = {
  ggCloud: {
    session: () => ({ access_token: "test-token" }),
    fn: async (name, body) => {
      calls.push({ name, body });
      const action = body.action;
      if (!responses[action]) throw new Error("unexpected action " + action);
      return responses[action](body);
    }
  }
};
vm.runInNewContext(source, { window, fetch: async () => { throw new Error("unexpected fetch"); }, setTimeout: () => ++nextId, Promise, Object, Number, Math, Error });
const api = window.GGMatchServer;
assert.equal(api.ready(), true);
const created = await api.create({ mode: "test", setup: { seed: 123 } });
assert.equal(created.sessionId, "test-session");
assert.equal(api.state().active.id, "test-session");
const advanced = await api.advance(12);
assert.equal(advanced.minute, 12);
assert.equal(api.state().active.seq, 1);
const commanded = await api.command({ type: "tactic", value: "press", commandId: "cmd-1" });
assert.equal(commanded.accepted, true);
assert.equal(api.state().active.seq, 2);
const snap = await api.snapshot();
assert.equal(snap.minute, 45);
assert.equal(await api.finish().then(x => x.ok), true);
assert.equal(api.state().active, null);
assert.deepEqual(calls.map(x => x.body.action), ["create", "advance", "command", "snapshot", "finish"]);
assert.equal(calls[1].body.expectedSeq, 0);
assert.equal(calls[2].body.expectedSeq, 1);
console.log("PASS: authenticated transport create/advance/command/snapshot/finish sequence");
