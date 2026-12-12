/* ================= الديفيجن · السيرفر (js/07d-division-server.js) =================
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

  window.ggDivisionServer = {
    ready: ready, boot: boot, global: global, play: play, finish: finish, claim: claim,
    logChange: logChange, takeLog: takeLog, clearLog: clearLog,
    state: function () { return { last: last, error: lastError, logLength: log.length, online: ready() }; }
  };
})();
