/* ================= الديفيجن · السيرفر (js/07d-division-server.js) =================
   Adapter remains additive until the authoritative UI parity gate passes.
   الديفيجن هو الترتيب بين اللاعبين، فبيتحسب على السيرفر مش على الجهاز:
   - div_boot: صفّي في الديفيجن + ترتيب ديفيجني (النقاط ثم فارق الأهداف).
   - div_play: السيرفر بيدّي البذرة والخصم، والماتش بيتلعب على الشاشة بنفس البذرة.
   - div_finish: السيرفر بيعيد حساب النتيجة بنفس المحرك وبيحدّث الجدول والريتينج مرة واحدة.
   لو السيرفر مش متاح (أو اللاعب مش مسجل دخول) الدالة ready() بترجع false، واللعبة بتكمل
   محليًا زي ما هي — الشاشات مش بتقف ومش بتفضل فاضية. */
(function () {
  "use strict";
  if (typeof window === "undefined") return;

  var URL = "https://mprpjjfqmhfxrpgrsqai.supabase.co/functions/v1/gg-season";
  var KEY = "sb_publishable_5p3wbH0gcfU8qXVwETOlDw_AHzqhegH";
  var SESSION_KEY = "ggcloud_session_v1";
  var log = [];
  var last = null;
  var lastError = "";

  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      return s && s.access_token ? s : null;
    } catch (e) { return null; }
  }
  function ready() { return !!session() && typeof fetch === "function"; }

  function call(action, body) {
    var s = session();
    if (!s) return Promise.reject(new Error("not_signed_in"));
    return fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": KEY, "Authorization": "Bearer " + s.access_token },
      body: JSON.stringify(Object.assign({ action: action }, body || {}))
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || (j && j.ok === false)) {
          lastError = (j && j.error) || ("http_" + r.status);
          var err = new Error(lastError);
          err.code = lastError;
          err.status = r.status;
          throw err;
        }
        lastError = "";
        return j;
      });
    }, function (e) { lastError = "network"; throw e; });
  }

  function boot() { return call("div_boot", {}).then(function (r) { last = r; return r; }); }
  /* الترتيب العام للعبة كلها: كل اللاعبين مرتبين بريتينج الديفيجن */
  function global() { return call("div_global", {}).then(function (r) { last = r; return r; }); }
  function play(mode) { return call("div_play", { mode: mode === "online" ? "online" : "ai" }).then(function (r) { last = r; return r; }); }
  /* مكافأة موسم الديفيجن: الصرف مرة واحدة من السيرفر (gg_division_claim) */
  function claim() { return call("div_claim", {}).then(function (r) { last = r; return r; }); }
  function finish(payload) {
    var body = payload || {};
    body.log = takeLog();
    return call("div_finish", body).then(function (r) { last = r; return r; });
  }
  /* تغييرات الماتش (خطة/تبديل) بتتبعت للسيرفر عشان إعادة الحساب تطلع نفس النتيجة */
  function logChange(entry) {
    if (!entry || log.length >= 40) return;
    log.push(entry);
  }
  function takeLog() { var out = log.slice(); log = []; return out; }
  function clearLog() { log = []; }

  /* ================= live authoritative match API =================
     The match engine, clock, commands and final result live in gg-match.
     These methods are additive; standings/claim APIs above remain on gg-season.
  */
  var MATCH_URL = "https://mprpjjfqmhfxrpgrsqai.supabase.co/functions/v1/gg-match";
  var LIVE_MATCH_KEY = "gg_live_division_match_v1";
  var liveMatch = null;

  function persistLiveMatch() {
    try {
      if (liveMatch) localStorage.setItem(LIVE_MATCH_KEY, JSON.stringify(liveMatch));
      else localStorage.removeItem(LIVE_MATCH_KEY);
    } catch (e) { }
  }
  function restoreLiveMatch() {
    try {
      var saved = JSON.parse(localStorage.getItem(LIVE_MATCH_KEY) || "null");
      if (saved && typeof saved.matchKey === "string" && /^[0-9a-f-]{36}$/i.test(saved.matchKey)) liveMatch = saved;
    } catch (e) { liveMatch = null; }
  }
  restoreLiveMatch();

  function callMatch(body) {
    var s = session();
    if (!s) return Promise.reject(new Error("not_signed_in"));
    return fetch(MATCH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": KEY, "Authorization": "Bearer " + s.access_token },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || (j && j.ok === false)) {
          lastError = (j && j.error) || ("http_" + r.status);
          var err = new Error(lastError);
          err.code = lastError;
          err.status = r.status;
          throw err;
        }
        lastError = "";
        return j;
      });
    }, function (e) { lastError = "network"; throw e; });
  }

  function createMatchBody(squad, tactics, matchKey) {
    return {action:"div_create",matchKey:matchKey,setup:{mode:"division",squad:{
      lineup:squad.lineup.slice(),bench:squad.bench.slice(),
      formation:squad.formation,coach:squad.coach
    },tactics:tactics || null}};
  }

  function applyCreateTicket(r) {
    liveMatch = {
      matchKey:r.matchKey,seed:r.seed,engineVersion:r.engineVersion,
      seq:0,minute:0,status:"active",opponent:r.opp || null,
      snapshot:null,snapshotVersion:null,pendingCreate:null,pendingCommand:null
    };
    persistLiveMatch();
    return r;
  }

  function sendPendingCreate() {
    if (!liveMatch || !liveMatch.pendingCreate) return Promise.reject(new Error("no_pending_create"));
    var pending = liveMatch.pendingCreate;
    return callMatch(pending.body).then(function (r) {
      return applyCreateTicket(r);
    }, function (err) {
      // Only definitive client/setup rejections discard the pending create.
      if (err && ["bad_request","bad_setup","request_id_reused","not_signed_in"].indexOf(err.code) >= 0) {
        liveMatch = null;
        persistLiveMatch();
      }
      throw err;
    });
  }

  function createMatch(squad, tactics) {
    if (!squad || !Array.isArray(squad.lineup) || !Array.isArray(squad.bench)) {
      return Promise.reject(new Error("bad_setup"));
    }
    if (liveMatch && liveMatch.pendingCreate) return Promise.reject(new Error("pending_create_unresolved"));
    if (liveMatch && liveMatch.status === "active") return Promise.reject(new Error("live_match_exists"));
    var matchKey = newCommandId();
    liveMatch = {
      matchKey:matchKey,status:"creating",seq:0,minute:0,
      pendingCreate:{body:createMatchBody(squad,tactics,matchKey)}
    };
    persistLiveMatch();
    return sendPendingCreate().catch(function (err) {
      if (err && (err.code === "network" || err.status >= 500 || !err.code)) {
        return sendPendingCreate();
      }
      throw err;
    });
  }

  function retryPendingCreate() {
    if (!liveMatch || !liveMatch.pendingCreate) return Promise.reject(new Error("no_pending_create"));
    return sendPendingCreate();
  }

  function liveClock() {
    if (!liveMatch) return Promise.reject(new Error("match_not_created"));
    return callMatch({action:"div_clock",matchKey:liveMatch.matchKey}).then(function (r) {
      liveMatch.seq = Number(r.seq) || liveMatch.seq;
      liveMatch.minute = Number(r.minute) || 0;
      liveMatch.status = r.phase === "finished" ? "finished" : "active";
      liveMatch.snapshot = r.snapshot || null;
      liveMatch.snapshotVersion = r.snapshotVersion || null;
      persistLiveMatch();
      return r;
    });
  }

  function newCommandId() {
    return (typeof crypto !== "undefined" && crypto.randomUUID)
      ? crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (ch) {
          var r = Math.random() * 16 | 0;
          return (ch === "x" ? r : (r & 3 | 8)).toString(16);
        });
  }

  function sendPendingCommand() {
    if (!liveMatch || !liveMatch.pendingCommand) return Promise.reject(new Error("no_pending_command"));
    var pending = liveMatch.pendingCommand;
    return callMatch(pending.body).then(function (r) {
      liveMatch.seq = Number(r.seq) || liveMatch.seq;
      liveMatch.minute = Number(r.minute) || liveMatch.minute;
      liveMatch.status = r.phase === "finished" ? "finished" : "active";
      liveMatch.snapshot = r.snapshot || null;
      liveMatch.snapshotVersion = r.snapshotVersion || null;
      liveMatch.pendingCommand = null;
      persistLiveMatch();
      return r;
    }, function (err) {
      if (err && ["stale_seq","stale_clock","bad_command","illegal_command",
        "penalty_choice_unavailable","match_finished","session_closed","command_limit"].indexOf(err.code) >= 0) {
        liveMatch.pendingCommand = null;
        persistLiveMatch();
        if (err.code === "stale_seq" || err.code === "stale_clock") {
          return liveClock().then(function () { throw err; });
        }
      }
      // Ambiguous network/server failure: retain exact payload and command UUID.
      throw err;
    });
  }

  function liveCommand(command) {
    if (!liveMatch) return Promise.reject(new Error("match_not_created"));
    if (!command || typeof command !== "object") return Promise.reject(new Error("bad_command"));
    if (liveMatch.pendingCommand) return Promise.reject(new Error("pending_command_unresolved"));
    var commandId = newCommandId();
    liveMatch.pendingCommand = {commandId:commandId,body:{
      action:"div_command",matchKey:liveMatch.matchKey,expectedSeq:liveMatch.seq,
      commandId:commandId,command:command
    }};
    persistLiveMatch();
    return sendPendingCommand().catch(function (err) {
      if (err && (err.code === "network" || err.status >= 500 || !err.code)) {
        return sendPendingCommand();
      }
      throw err;
    });
  }

  function retryPendingCommand() {
    if (!liveMatch || !liveMatch.pendingCommand) return Promise.reject(new Error("no_pending_command"));
    return sendPendingCommand();
  }

  function livePause() {
    if (!liveMatch) return Promise.reject(new Error("match_not_created"));
    return callMatch({action:"div_pause",matchKey:liveMatch.matchKey});
  }
  function liveResume() {
    if (!liveMatch) return Promise.reject(new Error("match_not_created"));
    return callMatch({action:"div_resume",matchKey:liveMatch.matchKey});
  }
  function liveFinish() {
    if (!liveMatch) return Promise.reject(new Error("match_not_created"));
    return callMatch({action:"div_finish",matchKey:liveMatch.matchKey}).then(function (r) {
      liveMatch.status = "finished";
      liveMatch.result = r;
      persistLiveMatch();
      return r;
    });
  }
  function liveAbandon() {
    if (!liveMatch) return Promise.reject(new Error("match_not_created"));
    return callMatch({action:"div_abandon",matchKey:liveMatch.matchKey}).then(function (r) {
      liveMatch.status = r.status || "abandoned";
      persistLiveMatch();
      return r;
    });
  }
  function clearLiveMatch() { liveMatch = null; persistLiveMatch(); }

  window.ggDivisionServer = {
    ready: ready, boot: boot, global: global, play: play, finish: finish, claim: claim,
    createMatch:createMatch, retryPendingCreate:retryPendingCreate, clock:liveClock, command:liveCommand, retryPendingCommand:retryPendingCommand,
    pause:livePause, resume:liveResume, finishLive:liveFinish, abandon:liveAbandon, clearLiveMatch:clearLiveMatch,
    matchState:function(){return liveMatch ? Object.assign({},liveMatch) : null;},
    logChange: logChange, takeLog: takeLog, clearLog: clearLog,
    state: function () { return { last: last, error: lastError, logLength: log.length, online: ready(), match: liveMatch ? Object.assign({},liveMatch) : null }; }
  };
})();
