/* ================= البطولات · السيرفر (js/07e-tournament-server.js) =================
   كؤوس الأحداث (بطولة حارس نجم / بطولة قلوب الدفاع) بقت على السيرفر:
   - tour_boot: الجولة الحالية والنتايج اللي اتسجلت.
   - tour_play: السيرفر بيدّي الخصم والبذرة، والشاشة بتعرض نفس الخصم وبتلعب بنفس البذرة.
   - tour_finish: السيرفر بيعيد حساب الماتش بنفس المحرك، وبيسجّل الجولة ويفتح اللي بعدها.
   - tour_claim: المكافأة بتتسجل على السيرفر مرة واحدة قبل ما تتستلم من صندوق الهدايا.
   لو السيرفر مش متاح (أو اللاعب مش مسجل دخول) الدالة ready() بترجع false،
   والبطولة بتكمل محليًا زي ما هي — الشاشات مش بتقف ومش بتفضل فاضية. */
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

  function boot(event) {
    return call("tour_boot", { event: event }).then(function (r) { last = r; return r; });
  }
  function play(event) {
    return call("tour_play", { event: event }).then(function (r) { last = r; return r; });
  }
  function finish(event, payload) {
    var body = payload || {};
    body.event = event;
    body.log = takeLog();
    return call("tour_finish", body).then(function (r) { last = r; return r; });
  }
  function claim(event) {
    return call("tour_claim", { event: event }).then(function (r) { last = r; return r; });
  }

  /* تغييرات الماتش (خطة/تبديل) بتتبعت للسيرفر عشان إعادة الحساب تطلع نفس النتيجة */
  function logChange(entry) {
    if (!entry || log.length >= 40) return;
    log.push(entry);
  }
  function takeLog() { var out = log.slice(); log = []; return out; }
  function clearLog() { log = []; }

  window.ggTournamentServer = {
    ready: ready, boot: boot, play: play, finish: finish, claim: claim,
    logChange: logChange, takeLog: takeLog, clearLog: clearLog,
    state: function () { return { last: last, error: lastError, logLength: log.length, online: ready() }; }
  };
})();
