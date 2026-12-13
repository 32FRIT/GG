/* ================= GG season on the server · js/07c-season-server.js =================
   الوسيط بين شاشات الموسم (07b) وبين دالة السيرفر `gg-season`.
   كل حاجة حساسة (فتح الجولة، الخصم، بذرة الماتش، النتيجة، المكافأة) بقت على السيرفر،
   والملف ده هو المكان الوحيد اللي بيتكلم معاه. لو النت قطع أو السيرفر وقع،
   اللعبة بتكمل زي ما هي، بس الجولة ما بتتحسبش ومفيش مكافأة محلية. */
(function () {
  "use strict";

  var FN = "gg-season";
  /* نفس عنوان المشروع اللي في 00-cloud.js. النداء بيمشي من ggCloud.fn لو موجود،
     وإلا بنداء مباشر بتوكن اللاعب — عشان الملف يقف لوحده حتى لو 00-cloud ما اتظبطش. */
  var FN_URL = "https://mprpjjfqmhfxrpgrsqai.supabase.co/functions/v1/" + FN;
  var TIMEOUT = 15000;
  var online = null;          /* null = لسه مش معروف، true/false بعد أول نداء */
  var lastError = "";
  var log = [];               /* سجل تغييرات الماتش: خطط + تبديلات، للسيرفر عشان يعيد نفس الماتش */
  var ticket = null;          /* {round, seed, oppId, expiresAt} */

  function cloud() { return window.ggCloud; }

  /* اللاعب مسجل دخول؟ الموسم على السيرفر للحسابات بس. الضيف بيلعب محلي زي الأول. */
  function signedIn() {
    try {
      var c = cloud();
      var s = c && typeof c.session === "function" ? c.session() : null;
      return !!(s && s.access_token);
    } catch (e) { return false; }
  }

  function timeout(ms) {
    return new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error("timeout")); }, ms);
    });
  }

  /* نداء واحد للدالة. بيرجع Promise<object>. */
  function call(action, body) {
    var c = cloud();
    var s = c && typeof c.session === "function" ? c.session() : null;
    if (!s || !s.access_token) return Promise.reject(new Error("not_signed_in"));
    var payload = { action: action };
    if (body) { for (var k in body) if (body.hasOwnProperty(k)) payload[k] = body[k]; }
    var p;
    try {
      if (typeof c.fn === "function") {
        p = c.fn(FN, payload);
      } else {
        p = fetch(FN_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + s.access_token },
          body: JSON.stringify(payload)
        }).then(function (res) {
          return res.text().then(function (text) {
            var out = null;
            try { out = text ? JSON.parse(text) : null; } catch (e) { out = null; }
            if (!res.ok) {
              var err = new Error((out && (out.error || out.message)) || ("HTTP " + res.status));
              err.payload = out;
              throw err;
            }
            return out;
          });
        });
      }
    } catch (e) { return Promise.reject(e); }
    return Promise.race([p, timeout(TIMEOUT)]).then(function (res) {
      online = true;
      lastError = "";
      if (res && res.ok === false) {
        var err = new Error(res.error || "server_error");
        err.payload = res;
        throw err;
      }
      return res || {};
    }, function (err) {
      online = false;
      lastError = (err && err.message) || "network";
      throw err;
    });
  }

  /* ---------- السجل: كل تغيير في الماتش بيتسجل عشان السيرفر يعيد نفس الماتش ---------- */
  function logChange(entry) {
    if (!entry || typeof entry !== "object") return;
    var minute = Math.round(Number(entry.m) || 0);
    if (!minute) return;
    if (entry.k === "tac" && entry.g && entry.v !== undefined) {
      log.push({ m: Math.min(90, Math.max(1, minute)), k: "tac", g: String(entry.g), v: entry.v });
    } else if (entry.k === "sub" && entry.out && entry.inn) {
      log.push({ m: Math.min(90, Math.max(1, minute)), k: "sub", out: String(entry.out), inn: String(entry.inn) });
    } else if (entry.k === "swap" && entry.a && entry.b) {
      log.push({ m: Math.min(90, Math.max(1, minute)), k: "swap", a: String(entry.a), b: String(entry.b) });
    }
    if (log.length > 40) log.shift();
  }
  function takeLog() { var out = log.slice(); log = []; return out; }
  function clearLog() { log = []; }

  /* ---------- الموسم ---------- */
  function boot() {
    return call("boot", {}).then(function (res) {
      ticket = res && res.ticket ? res.ticket : null;
      return res;
    });
  }

  function start(league, club, lobby, confirm) {
    return call("start", { league: league, club: club, lobby: lobby || "", confirm: confirm === true }).then(function (res) {
      ticket = null;
      return res;
    });
  }
  /* أرشفة الموسم الحالي (بيتنقل لجدول الأرشيف) عشان موسم جديد يبدأ نضيف */
  function abandon() { return call("season_abandon", {}); }

  function saveXI(xi) { return call("xi", { xi: xi }); }
  function train(name) { return call("train", { name: name }); }
  function market() { return call("market", {}); }
  function buy(name) { return call("buy", { name: name }); }
  function sell(name) { return call("sell", { name: name }); }
  function swap(out, inn) { return call("swap", { out: out, inn: inn }); }

  /* فتح الجولة: السيرفر بيرجع البذرة والخصم. من غيرهم الماتش ما يبدأش. */
  function play() {
    clearLog();
    return call("play", {}).then(function (res) {
      ticket = { round: res.round, seed: res.seed, oppId: res.oppId, expiresAt: res.expiresAt };
      return res;
    });
  }

  /* بعد الماتش: بنبعت السجل بس، والنتيجة بتيجي من السيرفر. */
  function finish(extra) {
    var body = { log: takeLog() };
    if (extra && typeof extra === "object") { for (var k in extra) if (extra.hasOwnProperty(k)) body[k] = extra[k]; }
    return call("finish", body).then(function (res) {
      ticket = null;
      return res;
    });
  }

  function claim() { return call("claim", {}); }


  /* ---------- لوبي الموسم الأونلاين ---------- */
  /* كل النداءات دي بترجع رد السيرفر زي ما هو؛ الشكل والقواعد في 07a. */
  function lobbies(league) { return call("lobby_list", league ? { league: league } : {}); }
  function openLobby(league) { return call("lobby_create", { league: league }); }
  function joinLobby(id, club) { return call("lobby_join", { id: id, club: club }); }
  function leaveLobby(id) { return call("lobby_leave", { id: id }); }
  function lobbyState(id) { return call("lobby_state", { id: id }); }
  function closeLobby(id) { return call("lobby_close", { id: id }); }

  /* ---------- مشاركة الدوري: أصحابي + رسالة الدعوة ----------
     الأصحاب من نفس دالة الأصحاب بتاعة اللعبة، والدعوة بتتحط في gg_messages بنفس شكل
     دعوات اللعب (kind=invite) بس بعلامة g=season عشان الشات يعرضها كدعوة دوري.
     النداءين دول على PostgREST بتوكن اللاعب، مش على دالة الموسم. */
  var REST_URL = "https://mprpjjfqmhfxrpgrsqai.supabase.co/rest/v1";
  /* نفس المفتاح العام اللي في 00-cloud.js (مفتاح publishable، بيتحط في المتصفح عادي) */
  var PUB_KEY = "sb_publishable_5p3wbH0gcfU8qXVwETOlDw_AHzqhegH";

  function rest(path, opts) {
    var c = cloud();
    var s = c && typeof c.session === "function" ? c.session() : null;
    if (!s || !s.access_token) return Promise.reject(new Error("no_session"));
    var o = opts || {};
    var headers = {
      apikey: PUB_KEY,
      Authorization: "Bearer " + s.access_token,
      "Content-Type": "application/json"
    };
    if (o.prefer) headers.Prefer = o.prefer;
    return fetch(REST_URL + path, {
      method: o.method || "GET",
      headers: headers,
      body: o.body == null ? undefined : JSON.stringify(o.body)
    }).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (txt) {
          var err = new Error("http_" + res.status);
          err.status = res.status;
          err.detail = txt;
          throw err;
        });
      }
      if (res.status === 204) return null;
      return res.text().then(function (txt) {
        if (!txt) return null;
        try { return JSON.parse(txt); } catch (e) { return null; }
      });
    });
  }

  function myId() {
    var s = cloud() && typeof cloud().session === "function" ? cloud().session() : null;
    return s ? (s.user_id || "") : "";
  }

  /* قايمة الأصحاب زي شاشة الأصحاب بالظبط: {user_id, username, seen_at, ...} */
  function friends() {
    var c = cloud();
    if (!c || typeof c.rpc !== "function") return Promise.reject(new Error("no_session"));
    return c.rpc("gg_my_friends", {}).then(function (rows) {
      return Array.isArray(rows) ? rows : [];
    });
  }

  /* رسالة الدعوة: الدوري + الكود، والشات بيرسم عليها زرار «انضم» */
  function sendInvite(toId, invite) {
    var me = myId();
    if (!me) return Promise.reject(new Error("no_session"));
    if (!toId || String(toId) === String(me)) return Promise.reject(new Error("bad_recipient"));
    var body = {
      t: "season",
      g: "season",
      lg: String((invite && invite.league) || ""),
      name: String((invite && invite.name) || ""),
      code: String((invite && invite.code) || "").toUpperCase(),
      ts: Date.now()
    };
    if (!body.code) return Promise.reject(new Error("no_code"));
    return rest("/gg_messages", {
      method: "POST",
      prefer: "return=minimal",
      body: [{ from_id: me, to_id: toId, kind: "invite", body: JSON.stringify(body) }]
    });
  }

  window.ggSeasonServer = {
    ready: signedIn,
    call: call,
    state: function () { return { online: online, error: lastError, ticket: ticket, logLength: log.length }; },
    boot: boot, start: start,
    saveXI: saveXI, train: train, market: market, buy: buy, sell: sell, swap: swap,
    play: play, finish: finish, claim: claim, abandon: abandon,
    lobbies: lobbies, openLobby: openLobby, joinLobby: joinLobby, leaveLobby: leaveLobby,
    lobbyState: lobbyState, closeLobby: closeLobby,
    friends: friends, sendInvite: sendInvite,
    logChange: logChange, takeLog: takeLog, clearLog: clearLog
  };
})();
