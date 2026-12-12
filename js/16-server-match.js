/* ================= GG server-authoritative match transport =================
   Transport only: this file does not simulate, score, or render a match.
   It is intentionally inert until a mode explicitly opts into GGMatchServer.
   Server contract: gg-match actions create / advance / command / snapshot /
   finish / abandon. The server owns session state, clock, events and result.
*/
(function () {
  "use strict";

  var FN = "gg-match";
  var FN_URL = "https://mprpjjfqmhfxrpgrsqai.supabase.co/functions/v1/" + FN;
  var TIMEOUT = 15000;
  var active = null;
  var lastError = "";

  function cloud() { return window.ggCloud; }

  function session() {
    try {
      var c = cloud();
      var s = c && typeof c.session === "function" ? c.session() : null;
      return s && s.access_token ? s : null;
    } catch (e) { return null; }
  }

  function timeout(ms) {
    return new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error("timeout")); }, ms);
    });
  }

  function call(action, body) {
    var s = session();
    if (!s) return Promise.reject(new Error("not_signed_in"));
    var payload = Object.assign({ action: action }, body || {});
    var c = cloud();
    var request;
    try {
      if (c && typeof c.fn === "function") {
        request = c.fn(FN, payload);
      } else {
        request = fetch(FN_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + s.access_token
          },
          body: JSON.stringify(payload),
          cache: "no-store"
        }).then(function (res) {
          return res.text().then(function (raw) {
            var out = null;
            try { out = raw ? JSON.parse(raw) : null; } catch (e) {}
            if (!res.ok) {
              var err = new Error((out && out.error) || ("HTTP " + res.status));
              err.status = res.status;
              err.payload = out;
              throw err;
            }
            return out || {};
          });
        });
      }
    } catch (e) {
      return Promise.reject(e);
    }
    return Promise.race([request, timeout(TIMEOUT)]).then(function (out) {
      if (out && out.ok === false) {
        var err = new Error(out.error || "server_error");
        err.payload = out;
        throw err;
      }
      lastError = "";
      return out || {};
    }, function (err) {
      lastError = err && err.message ? err.message : "network";
      throw err;
    });
  }

  function create(setup) {
    if (!setup || typeof setup !== "object") return Promise.reject(new Error("bad_setup"));
    return call("create", { setup: setup }).then(function (out) {
      if (!out.sessionId) throw new Error("missing_session_id");
      active = { id: out.sessionId, seq: Number(out.seq) || 0, mode: setup.mode || "" };
      return out;
    });
  }

  function advance(targetMinute) {
    if (!active) return Promise.reject(new Error("no_match_session"));
    var minute = Math.max(0, Math.min(90, Math.floor(Number(targetMinute) || 0)));
    return call("advance", {
      sessionId: active.id,
      expectedSeq: active.seq,
      targetMinute: minute
    }).then(function (out) {
      if (Number.isFinite(out.seq)) active.seq = out.seq;
      return out;
    });
  }

  function command(command) {
    if (!active) return Promise.reject(new Error("no_match_session"));
    if (!command || typeof command !== "object") return Promise.reject(new Error("bad_command"));
    return call("command", {
      sessionId: active.id,
      expectedSeq: active.seq,
      commandId: command.commandId || "",
      command: command
    }).then(function (out) {
      if (Number.isFinite(out.seq)) active.seq = out.seq;
      return out;
    });
  }

  function snapshot() {
    if (!active) return Promise.reject(new Error("no_match_session"));
    return call("snapshot", { sessionId: active.id }).then(function (out) {
      if (Number.isFinite(out.seq)) active.seq = out.seq;
      return out;
    });
  }

  function finish() {
    if (!active) return Promise.reject(new Error("no_match_session"));
    var id = active.id;
    return call("finish", { sessionId: id, expectedSeq: active.seq }).then(function (out) {
      active = null;
      return out;
    });
  }

  function abandon() {
    if (!active) return Promise.resolve({ ok: true, abandoned: false });
    var id = active.id;
    return call("abandon", { sessionId: id }).then(function (out) {
      active = null;
      return out;
    });
  }

  window.GGMatchServer = {
    ready: function () { return !!session() && typeof fetch === "function"; },
    create: create,
    advance: advance,
    command: command,
    snapshot: snapshot,
    finish: finish,
    abandon: abandon,
    state: function () {
      return { active: active ? Object.assign({}, active) : null, error: lastError };
    }
  };
})();
