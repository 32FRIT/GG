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
              /* الحالة والكود: عليهم بنعرف إن الجلسة انتهت (401) ونعرض «سجّل دخولك تاني». */
              err.status = res.status;
              err.code = (out && (out.error_code || out.error || out.code)) || "";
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
        err.code = String(res.error || res.error_code || "");
        throw err;
      }
      return res || {};
    }, function (err) {
      online = false;
      lastError = (err && err.message) || "network";
      if (authLost(err)) notifyAuthLost(err);
      throw err;
    });
  }

  /* 401 أو جلسة مرفوضة: دي مش «جرّب تاني»، دي جلسة انتهت — الشاشة بتعرض دخول تاني. */
  function authLost(err) {
    var status = Number(err && err.status) || 0;
    var payload = (err && err.payload) || {};
    var all = String((err && (err.code || err.message)) || "") + " " +
      String(payload.error || "") + " " + String(payload.error_code || "") + " " + String(payload.detail || "");
    if (status === 401) return true;
    return /not_signed_in|needs_relogin|token_rejected|invalid_jwt|jwt_expired|PGRST301/i.test(all);
  }
  function notifyAuthLost(err) {
    try {
      if (typeof window.__ggSeasonAuthLost === "function") window.__ggSeasonAuthLost(err);
    } catch (e) { }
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
  /* الموسم المفتوح دلوقتي: اللاعب بقى ممكن يكون عنده أكتر من موسم (لوبي لكل موسم)،
     والسيرفر بياخد instance في كل نداء موسم عشان ما يروحش لأحدث موسم. بنحتفظ
     بالمفتوح من boot/start، وأي نداء بيبعته، وأي شاشة تقدر تحدده بنفسها. */
  var currentInstance = null;
  function setInstance(id) { currentInstance = id ? String(id) : null; return currentInstance; }
  function instanceNow(instance) { return instance ? String(instance) : currentInstance; }
  function withSeason(body, instance) {
    var out = body || {};
    var id = instanceNow(instance);
    if (id) out.instance = id;
    return out;
  }
  /* boot بياخد instance الموسم اللي عايزينه (أو lobby) — السيرفر بيرجّع حالته
     ومعاه seasons[] فيها كل مواسم اللاعب. من غير instance بيرجّع الموسم الافتراضي. */
  function boot(instance) {
    var body = instance ? { instance: String(instance) } : {};
    return call("boot", body).then(function (res) {
      ticket = res && res.ticket ? res.ticket : null;
      setInstance((res && (res.instance || res.instanceId)) || instance || null);
      return res;
    });
  }

  /* start بياخد الخطة اللي اللاعب شافها في شاشة النادي عشان السيرفر يخزنها مع الموسم. */
  function start(league, club, lobby, confirm, formation) {
    var body = { league: league, club: club, lobby: lobby || "", confirm: confirm === true };
    if (formation) body.formation = String(formation);
    return call("start", body).then(function (res) {
      ticket = null;
      setInstance((res && (res.instance || res.instanceId)) || null);
      return res;
    });
  }
  /* أرشفة الموسم الحالي (بيتنقل لجدول الأرشيف) عشان موسم جديد يبدأ نضيف.
     الأرشفة بتمسح موسم اللاعب، فالسيرفر بيطلب confirm: true — بنبعتها من سؤال
     اللاعب بس (أو من زرار «انسحاب» اللي اللاعب أكده بنفسه). */
  function abandon(confirm, instance) {
    var body = withSeason({}, instance);
    if (confirm === true) body.confirm = true;
    return call("season_abandon", body);
  }

  function saveXI(xi, instance) { return call("xi", withSeason({ xi: xi }, instance)); }
  function train(name, instance) { return call("train", withSeason({ name: name }, instance)); }
  function swap(out, inn, instance) { return call("swap", withSeason({ out: out, inn: inn }, instance)); }

  /* فتح الجولة: السيرفر بيرجع البذرة والخصم. من غيرهم الماتش ما يبدأش. */
  function play(instance) {
    clearLog();
    return call("play", withSeason({}, instance)).then(function (res) {
      ticket = { round: res.round, seed: res.seed, oppId: res.oppId, expiresAt: res.expiresAt };
      return res;
    });
  }

  /* بعد الماتش: بنبعت السجل بس، والنتيجة بتيجي من السيرفر. */
  function finish(extra, instance) {
    var body = { log: takeLog() };
    if (extra && typeof extra === "object") { for (var k in extra) if (extra.hasOwnProperty(k)) body[k] = extra[k]; }
    return call("finish", withSeason(body, instance)).then(function (res) {
      ticket = null;
      return res;
    });
  }

  function claim(instance) { return call("claim", withSeason({}, instance)); }

  /* ---------- سوق الموسم: كشافه + عروض اللاعيبة + إحصائيات اللاعب ----------
     كلها سيرفر الأول (مفيش تطبيق محلي مبدئي زي التدريب والشراء القديم): العشوائية
     والأسعار والملكية بتتحسب على السيرفر، والكلاينت بياخد حالة الموسم من الرد. */
  function scoutRoll(instance) { return call("scout_roll", withSeason({}, instance)); }
  function scoutSign(name, instance) { return call("scout_sign", withSeason({ name: name }, instance)); }
  function listPlayer(name, price, instance) { return call("list_player", withSeason({ name: name, price: price }, instance)); }
  function cancelListing(id, instance) { return call("cancel_listing", withSeason({ id: id }, instance)); }
  /* name اختياري: عرض لاعب واحد بس (لمعاينة فريق من برّه) */
  function listings(name, instance) { return call("listings", withSeason(name ? { name: name } : {}, instance)); }
  function myListings(instance) { return call("my_listings", withSeason({}, instance)); }
  /* دورة العرض: عرض ← رد بسعر ← موافقة/رفض/إنهاء. الشراء المباشر اتشال. */
  function offerCreate(listingId, price, instance) { return call("offer_create", withSeason({ listingId: listingId, price: price }, instance)); }
  function offerCounter(id, price, instance) { return call("offer_counter", withSeason({ id: id, price: price }, instance)); }
  function offerAccept(id, instance) { return call("offer_accept", withSeason({ id: id }, instance)); }
  function offerBuyNow(listingId, instance) { return call("offer_buy_now", withSeason({ listingId: listingId }, instance)); }
  function playerQuote(name, club, instance) { return call("player_quote", withSeason({ name: name, club: club || "" }, instance)); }
  function offerByPlayer(name, club, price, instance) { return call("offer_by_player", withSeason({ name: name, club: club || "", price: price }, instance)); }
  function offerClose(id, reason, instance) { return call("offer_close", withSeason({ id: id, reason: reason }, instance)); }
  function offerSeen(id, instance) { return call("offer_seen", withSeason({ id: id }, instance)); }
  function offersList(instance) { return call("offers_list", withSeason({}, instance)); }
  function stats(instance) { return call("stats", withSeason({}, instance)); }


  /* ---------- لوبي الموسم الأونلاين ---------- */
  /* كل النداءات دي بترجع رد السيرفر زي ما هو؛ الشكل والقواعد في 07a. */
  function lobbies(league) { return call("lobby_list", league ? { league: league } : {}); }
  function openLobby(league) { return call("lobby_create", { league: league }); }
  function joinLobby(id, club) { return call("lobby_join", { id: id, club: club }); }
  function leaveLobby(id) { return call("lobby_leave", { id: id }); }
  function lobbyState(id) { return call("lobby_state", { id: id }); }
  /* ترتيب وجولات دوري بعينه قبل ما اللاعب يدخل فيه (شاشة اختيار الفريق).
     بيرجّع league, name, clubs[{id,club,rating}], fixtures[][], rows{}, results[], round. */
  function leagueView(league) { return call("league_view", { league: league }); }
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
    setInstance: setInstance, instance: function () { return currentInstance; },
    saveXI: saveXI, train: train, swap: swap,
    play: play, finish: finish, claim: claim, abandon: abandon,
    scoutRoll: scoutRoll, scoutSign: scoutSign, listPlayer: listPlayer, cancelListing: cancelListing,
    listings: listings, myListings: myListings, stats: stats,
    offerCreate: offerCreate, offerCounter: offerCounter, offerAccept: offerAccept, offerBuyNow: offerBuyNow, playerQuote: playerQuote, offerByPlayer: offerByPlayer,
    offerClose: offerClose, offerSeen: offerSeen, offersList: offersList,
    lobbies: lobbies, openLobby: openLobby, joinLobby: joinLobby, leaveLobby: leaveLobby,
    lobbyState: lobbyState, leagueView: leagueView, closeLobby: closeLobby,
    friends: friends, sendInvite: sendInvite,
    logChange: logChange, takeLog: takeLog, clearLog: clearLog
  };
})();

/* ================= مزامنة تعديلات الموسم مع السيرفر · js/07c-season-server.js =================
   الموسم مصدره السيرفر: شاشات 07b بتاخد حالته من boot وتحطها فوق المحلي (S = res.state).
   شاشة التشكيلة والسوق والتدريب كانوا بيكتبوا في localStorage بس، فأول boot بيرجّع نسخة
   السيرفر القديمة فوق التعديل فيضيع (تشكيلة، خطة، تدريب، شراء لاعب).
   الطبقة دي بتخلي كل تعديل يوصل للسيرفر، وبتحمي الخطة والتشكيلة من نسخة السيرفر القديمة. */
(function () {
  "use strict";

  var SYNC_KEY = "ggseasonsync_v1";   /* مش gg_ : ده حال الجهاز (آخر حاجة اتزامنت) مش تقدم اللاعب */
  var XI_DELAY = 700;                 /* تجميع تعديلات السحب المتتالية في نداء واحد */
  var RETRY_DELAY = 4000;

  var xiTimer = null;
  var xiBusy = false;
  var xiPending = null;
  var xiRetry = 0;

  function srv() { return window.ggSeasonServer; }
  function engine() { return window.GGSeasonEngine; }
  function online() { var s = srv(); return !!(s && typeof s.ready === "function" && s.ready()); }
  function note(msg) { try { if (typeof toast === "function") toast(msg); } catch (e) { } }
  function readSync() { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || "null") || {}; } catch (e) { return {}; } }
  function writeSync(meta) { try { localStorage.setItem(SYNC_KEY, JSON.stringify(meta)); } catch (e) { } }
  function loadLocal() { var e = engine(); try { return e ? e.load() : null; } catch (x) { return null; } }
  function myClubOf(st) {
    if (!st || !Array.isArray(st.clubs)) return null;
    for (var i = 0; i < st.clubs.length; i++) if (st.clubs[i] && st.clubs[i].mine) return st.clubs[i];
    return null;
  }
  function seasonKeyOf(st) {
    return st ? [st.seed, st.leagueId, st.myClub, st.lobbyId || ""].join("|") : "";
  }
  function xiShape(xi) {
    if (!Array.isArray(xi) || xi.length !== 11) return false;
    var seen = Object.create(null);
    for (var i = 0; i < xi.length; i++) {
      var name = xi[i];
      if (typeof name !== "string" || !name || seen[name]) return false;
      seen[name] = 1;
    }
    return true;
  }
  /* الخطة معروفة ولا لأ: نفس مفاتيح FORMATION_ROLE_LINES اللي في js/01-data.js */
  function formationKnown(id) {
    var key = String(id || "");
    if (!key) return false;
    try {
      if (typeof FORMATION_ROLE_LINES === "object" && FORMATION_ROLE_LINES && FORMATION_ROLE_LINES[key]) return true;
    } catch (e) { }
    return false;
  }
  /* سبب رفض التشكيلة برسالة مفهومة للاعب — بدل المنع الصامت */
  function xiProblem(club) {
    var xi = (club && club.xi) || [];
    var squad = (club && club.squad) || [];
    var names = Object.create(null);
    for (var i = 0; i < squad.length; i++) {
      var p = squad[i];
      if (p && p.n) names[String(p.n)] = 1;
    }
    var distinct = 0;
    var seen = Object.create(null);
    for (var j = 0; j < xi.length; j++) {
      var nm = String(xi[j] || "");
      if (!nm || seen[nm]) continue;
      seen[nm] = 1;
      if (names[nm]) distinct++;
    }
    if (distinct >= 11 && xiShape(xi)) return "";
    return "التشكيلة مش هتتحفظ: محتاج ١١ لاعب مختلف من قائمتك (عندك " + distinct + ")";
  }
  var lastXiNote = "";
  function validXI(st, xi) {
    if (!xiShape(xi)) return false;
    var me = myClubOf(st);
    if (!me) return false;
    var squad = Object.create(null);
    (me.squad || []).forEach(function (p) { if (p && p.n) squad[p.n] = 1; });
    for (var i = 0; i < xi.length; i++) if (!squad[xi[i]]) return false;
    return true;
  }

  /* ---------- رفع التشكيلة ---------- */
  /* السيرفر بياخد التشكيلة والخطة مع بعض في action `xi` (من v47). التشكيلة لازم
     توصل عشان الجولة تتحسب بيها، والخطة عشان تتخزن على السيرفر مش على الجهاز بس. */
  function pushXI(xi) {
    if (!online()) return;
    var local = loadLocal();
    /* بنربط الرفع بموسمه: نداء `xi` مالوش معرّف موسم، فلو الموسم اتغير (موسم جديد
       أو حساب تاني) والرفع لسه في الطابور، لازم يتلغي بدل ما يتطبق على الموسم الجديد. */
    xiPending = { xi: xi.slice(), seed: String((local || {}).seed || "") };
    xiRetry = 0;
    if (xiTimer) clearTimeout(xiTimer);
    xiTimer = setTimeout(function () { xiTimer = null; flushXI(); }, XI_DELAY);
  }
  function flushXI() {
    if (xiBusy || !xiPending) return;
    /* الجلسة راحت (logout أو الشبكة): منسيبش حاجة في الطابور تطلع على حساب تاني */
    if (!online()) { xiPending = null; return; }
    var pending = xiPending;
    xiPending = null;
    var localNow2 = loadLocal();
    var seedNow = String((localNow2 || {}).seed || "");
    if (pending.seed && seedNow && pending.seed !== seedNow) return;
    var xi = pending.xi;
    xiBusy = true;
    /* الخطة بتتبعت مع التشكيلة (السيرفر بقى بيخزنها من v47)، ومنقراها وقت الرفع
       عشان تكون آخر حاجة اللاعب اختارها. */
    var formation = "";
    try {
      var lm = myClubOf(loadLocal());
      var wanted = lm && lm.formation ? String(lm.formation) : "";
      /* الخطة تتبعت بس لو معروفة: خطة فاضية أو مش معروفة بتخلي السيرفر يرفض الطلب كله
         (bad_formation)، ووقتها التشكيلة نفسها مش بتتحفظ. لو مش معروفة بنسيب السيرفر
         على الخطة المحفوظة عنده، والتشكيلة بتتحفظ عادي. */
      if (wanted && formationKnown(wanted)) formation = wanted;
    } catch (e) { formation = ""; }
    /* النداء بيخص موسم واحد: بنبعت instance الموسم اللي الرفع ده بتاعه، عشان
       التعديل ما يطلعش على موسم تاني مفتوح في نفس الوقت. */
    var inst = "";
    try { inst = String((localNow2 && (localNow2.instanceId || localNow2.instance)) || ""); } catch (e) { inst = ""; }
    var body = { xi: xi };
    if (formation) body.formation = formation;
    if (inst) body.instance = inst;
    srv().call("xi", body).then(function () {
      xiBusy = false;
      var meta = readSync();
      var localNow = loadLocal();
      var meNow = myClubOf(localNow);
      meta.seed = String((localNow || {}).seed || "");
      meta.sigKey = meNow ? sigOfClub(meNow) : xi.join("|");
      meta.xiKey = xi.join("|");
      meta.at = Date.now();
      writeSync(meta);
      if (xiPending) flushXI();
    }, function () {
      xiBusy = false;
      var failed = readSync();
      failed.failedAt = Date.now();
      writeSync(failed);
      if (xiRetry++ < 2) {
        xiPending = xiPending || pending;
        setTimeout(flushXI, RETRY_DELAY);
        return;
      }
      xiPending = null;
      note("التشكيلة اتعدلت على الجهاز — التثبيت على السيرفر فشل، جرّب تاني");
    });
  }

  function sigOfClub(me) {
    if (!me) return "";
    var xi = (me.xi || []).join("|");
    var squad = (me.squad || []).map(function (p) { return (p && p.n) || ""; }).join("|");
    return String(me.formation || "") + "|" + xi + "#" + squad;
  }

  /* ---------- حماية التعديل المحلي من نسخة السيرفر ---------- */
  function keepLocalSquad(state) {
    if (!state || !Array.isArray(state.clubs)) return state;
    var local = loadLocal();
    if (!local || seasonKeyOf(local) !== seasonKeyOf(state)) return state;
    var lm = myClubOf(local);
    var sm = myClubOf(state);
    if (!lm || !sm) return state;
    if (lm.formation && lm.formation !== sm.formation) sm.formation = lm.formation;
    if (validXI(state, lm.xi) && lm.xi.join("|") !== (sm.xi || []).join("|")) {
      sm.xi = lm.xi.slice();
      pushXI(lm.xi);
    }
    /* ترتيب القايمة (اللي منه الاحتياطي) بيتحفظ محلي: بنحافظ على ترتيب الجهاز
       وبنحط وراه أي لاعب السيرفر ضافه، وبنشيل اللي مش موجود عنده. */
    if (Array.isArray(lm.squad) && Array.isArray(sm.squad) && lm.squad.length) {
      var onServer = Object.create(null);
      sm.squad.forEach(function (p) { if (p && p.n) onServer[p.n] = p; });
      var ordered = [];
      lm.squad.forEach(function (p) {
        if (p && p.n && onServer[p.n]) { ordered.push(onServer[p.n]); delete onServer[p.n]; }
      });
      Object.keys(onServer).forEach(function (n) { ordered.push(onServer[n]); });
      if (ordered.length === sm.squad.length) sm.squad = ordered;
    }
    return state;
  }

  /* ---------- دمج رد السيرفر بعد تدريب/شراء/بيع ---------- */
  function adoptServerSquad(st, serverState) {
    if (!st || !serverState) return;
    var me = myClubOf(st);
    var sm = myClubOf(serverState);
    if (!me || !sm) return;
    if (Number.isFinite(serverState.budget)) st.budget = serverState.budget;
    var mine = Object.create(null);
    (me.squad || []).forEach(function (p) { if (p && p.n) mine[p.n] = p; });
    me.squad = (sm.squad || []).map(function (p) {
      var have = mine[p.n];
      if (have) return have;
      return { n: p.n, r: p.r, role: p.role, alt: Array.isArray(p.alt) ? p.alt : [] };
    });
    if (serverState.boosts && typeof serverState.boosts === "object") st.boosts = serverState.boosts;
    st.trainedOn = serverState.trainedOn || null;
    st.trainedAt = serverState.trainedAt || null;
    if (!validXI(st, me.xi) && Array.isArray(sm.xi) && validXI(st, sm.xi)) me.xi = sm.xi.slice();
    /* لاعب اتباع وهو في التشكيلة: بنكمّل بخيار تلقائي بدل تشكيلة ناقصة */
    if (!validXI(st, me.xi)) {
      try {
        var fixed = engine().pickXI(me.squad, me.formation, st);
        if (fixed && fixed.length === 11) me.xi = fixed;
      } catch (e) { }
    }
  }

  /* بناخد صورة للحقول اللي العملية دي بتلمسها بس، عشان رجوع عملية ما يلغيش عملية تانية */
  function clubSnapshot(st, fields) {
    var me = myClubOf(st);
    if (!me) return null;
    var snap = { fields: fields };
    fields.forEach(function (f) {
      if (f === "squad") snap.squad = (me.squad || []).map(function (p) { return p && p.n; }).filter(Boolean);
      else if (f === "xi") snap.xi = (me.xi || []).slice();
      else if (f === "boosts") snap.boosts = JSON.parse(JSON.stringify(st.boosts || {}));
      else if (f === "news") snap.news = Array.isArray(st.news) ? st.news.length : 0;
      else snap[f] = st[f];
    });
    return snap;
  }
  function clubRestore(st, snap) {
    if (!st || !snap) return;
    var me = myClubOf(st);
    snap.fields.forEach(function (f) {
      if (f === "squad") {
        if (!me) return;
        var byName = Object.create(null);
        (me.squad || []).forEach(function (p) { if (p && p.n) byName[p.n] = p; });
        me.squad = snap.squad.map(function (n) { return byName[n]; }).filter(Boolean);
      } else if (f === "xi") {
        if (me) me.xi = snap.xi.slice();
      } else if (f === "news") {
        if (Array.isArray(st.news) && st.news.length > snap.news) st.news = st.news.slice(0, snap.news);
      } else {
        st[f] = snap[f];
      }
    });
  }
  function failureText(err, action) {
    var code = String((err && (err.code || err.message)) || "");
    if (action === "train" && /train|already|day/i.test(code)) return "التدريب النهاردة اتسجل قبل كده — مش هيتحسب تاني";
    if (/budget|money|insufficient|price/i.test(code)) return "الميزانية مش كافية على السيرفر";
    if (/not_signed|session|jwt|401/i.test(code)) return "الحساب مش متصل — التعديل ماوصلش للسيرفر";
    return "السيرفر مش راضي يسجّل التعديل — رجعناه، جرّب تاني";
  }

  /* ---------- تدريب / شراء / بيع: محلي فورًا، والسيرفر هو اللي بيثبّت ---------- */
  function mirrorAction(name, action, fields) {
    var e = engine();
    if (!e || typeof e[name] !== "function" || e["__ggMirror_" + name]) return;
    var orig = e[name];
    e[name] = function (st, arg) {
      var snap = clubSnapshot(st, fields);
      var res = orig.apply(e, arguments);
      if (!res || !res.ok || !online()) return res;
      srv().call(action, { name: arg }).then(function (out) {
        if (out && out.state) {
          adoptServerSquad(st, out.state);
          e.save(st);
        }
      }, function (err) {
        clubRestore(st, snap);
        e.save(st);
        note(failureText(err, action));
      });
      return res;
    };
    e["__ggMirror_" + name] = true;
  }

  /* ---------- حفظ الموسم: أي تغيير في التشكيلة يروح للسيرفر ---------- */
  function wrapSave() {
    var e = engine();
    if (!e || typeof e.save !== "function" || e.__ggSaveWrapped) return;
    var orig = e.save;
    e.save = function (st) {
      var out = orig.apply(e, arguments);
      try {
        var me = myClubOf(st);
        if (me && xiShape(me.xi) && online()) {
          lastXiNote = "";
          var meta = readSync();
          var key = sigOfClub(me);
          var justFailed = meta.failedAt && (Date.now() - meta.failedAt) < 15000;
          if (!justFailed && (meta.seed !== String(st.seed) || meta.sigKey !== key)) pushXI(me.xi);
        } else if (me && online() && !xiShape(me.xi)) {
          /* قائمة أقل من ١١ لاعب مختلف: الرفع بيتوقف، واللاعب لازم يعرف السبب بدل ما
             التعديل يضيع بصمت. الرسالة بتظهر مرة واحدة لكل سبب. */
          var why = xiProblem(me);
          if (why && why !== lastXiNote) { lastXiNote = why; note(why); }
        }
      } catch (x) { }
      return out;
    };
    e.__ggSaveWrapped = true;
  }

  /* ---------- ردود السيرفر: نمرّرها بحماية التعديل المحلي ---------- */
  function decorateServer() {
    var s = srv();
    if (!s || s.__ggSeasonSync) return;
    ["boot", "start", "xi", "train", "swap", "play", "finish", "claim",
      "scoutRoll", "scoutSign", "listPlayer", "cancelListing", "stats",
      "offerCreate", "offerCounter", "offerAccept", "offerBuyNow", "playerQuote", "offerByPlayer", "offerClose"].forEach(function (name) {
      var orig = s[name];
      if (typeof orig !== "function") return;
      s[name] = function () {
        var p = orig.apply(s, arguments);
        if (!p || typeof p.then !== "function") return p;
        return p.then(function (res) {
          if (res && res.state) keepLocalSquad(res.state);
          return res;
        });
      };
    });
    s.__ggSeasonSync = true;
  }

  wrapSave();
  mirrorAction("train", "train", ["boosts", "trainedOn", "trainedAt", "news"]);
  decorateServer();
})();
