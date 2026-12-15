/* ================= GG FRIENDS · js/05h-friends.js ================= */
/* الأصدقاء: إضافة باسم المستخدم، تشوف فريقه، تتحداه في ماتش (درافت / بتشكيلتي /
   وضع المدرب)، شات، ونقطة خضرا/رمادي جنب الاسم (من غير كلام).
   التحدي بيوصله بوب قبول/رفض، ولو رفض بيرجعلك إشعار بده.
   كل اللي بيتخزن بره اللعبة: اسمك وفريقك وآخر ظهور + الرسايل.
   الكوينز والكروت مش بتطلع من حسابك لأي حد. */
(function () {
  "use strict";

  /* نفس مشروع اللعبة (المفتاح العام، مش سر) */
  var CFG = {
    url: "https://mprpjjfqmhfxrpgrsqai.supabase.co",
    key: "sb_publishable_5p3wbH0gcfU8qXVwETOlDw_AHzqhegH"
  };

  var READ_KEY = "gg_friends_read_v1";   /* آخر رسالة مقروءة لكل صاحب */
  var POLL_MS = 3000;                    /* كل قد إيه بنسأل على رسايل جديدة */
  var HEARTBEAT_MS = 30000;              /* كل قد إيه بنقول "أنا موجود" */
  var ONLINE_MS = 75000;                 /* أقدم من كده = أوفلاين (حتى لو التاب اتقفل فجأة) */
  var INVITE_POLL_MS = 6000;             /* كل قد إيه بنسأل: في تحدي جديد؟ */
  var INV_SEEN_KEY = "gg_friends_inv_seen_v1";   /* آخر تحدي اتشاف، عشان مايتكررش */
  var PENDING_KEY = "gg_friends_pending_v1";     /* تحدي بعته ولسه مستني رد */
  var INVITE_MS = 180000;                /* الدعوة بتنتهي بعد 3 دقايق */
  var MSG_TTL_DAYS = 7;                  /* الشات بيتمسح بعد أسبوع: بنقرا ونعدّ آخر 7 أيام بس */
  var MSG_TTL_MS = MSG_TTL_DAYS * 24 * 60 * 60 * 1000;
  var STYLE_ID = "ggf-style";

  /* إشعارات الجهاز (Web Push). المفتاح العام بيتجاب من الفانكشن، فلو الفانكشن مش متركّبة الكارت بيختفي. */
  var PUSH_FN = CFG.url + "/functions/v1/send-push";
  var push = { st: "hidden", key: "", checked: false };   /* hidden | ios | off | on | denied | busy */

  var state = {
    friends: [],
    requests: [],
    unread: {},
    error: "",
    info: "",
    busy: false,
    searchQuery: "",
    searchResults: [],
    searching: false,
    searchError: "",
    sentRequests: {},
    chat: null,          /* صاحب الشات المفتوح */
    chatFrom: "",        /* الشات اتفتح منين */
    team: null,          /* صاحب شاشة الفريق */
    chatTimer: null,
    messages: [],
    lastId: 0,
    heartbeat: null,
    inviteTimer: null,
    pendingInvite: null,     /* التحدي اللي بعته ولسه مستني رد */
    hostingInvite: null      /* تحدي قبلته وفتحت غرفته */
  };

  /* ---------- أدوات ---------- */
  function appEl() { return document.getElementById("app"); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function toastSafe(msg) { try { if (typeof toast === "function") toast(msg); } catch (e) { } }
  function session() {
    try { return window.ggCloud && typeof window.ggCloud.session === "function" ? window.ggCloud.session() : null; }
    catch (e) { return null; }
  }
  function myId() { var s = session(); return s ? s.user_id : ""; }
  function readMarks() {
    try { var v = JSON.parse(localStorage.getItem(READ_KEY) || "{}"); return v && typeof v === "object" ? v : {}; }
    catch (e) { return {}; }
  }
  /* العلامة على السيرفر كمان: تقرا من أي جهاز، الرسالة تفضل مقروءة على كل الأجهزة.
     لو جدول gg_reads لسه مش متعمل، الكتابة بتفشل بهدوء والعلامة المحلية شغالة زي الأول. */
  function saveServerMark(friendId, id) {
    var me = myId();
    if (!me || !friendId) return;
    api("/rest/v1/gg_reads", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: { user_id: me, friend_id: friendId, last_id: Number(id), updated_at: new Date().toISOString() }
    }).catch(function () { });
  }

  function loadServerMarks() {
    var me = myId();
    if (!me) return Promise.resolve({});
    return api("/rest/v1/gg_reads?select=friend_id,last_id&user_id=eq." + encodeURIComponent(me))
      .then(function (rows) {
        var marks = {};
        (rows || []).forEach(function (r) { marks[r.friend_id] = Number(r.last_id) || 0; });
        return marks;
      }).catch(function () { return {}; });
  }

  function setMark(friendId, id) {
    var last = Number(id) || 0;
    if (!friendId || !last) return;
    try {
      var m = readMarks();
      if (Number(m[friendId] || 0) < last) {
        m[friendId] = last;
        localStorage.setItem(READ_KEY, JSON.stringify(m));
      }
    } catch (e) { }
    saveServerMark(friendId, last);
  }
  /* أول لحظة بنقرا منها في الشات: دلوقتي ناقص 7 أيام */
  function msgCutoff() { return new Date(Date.now() - MSG_TTL_MS).toISOString(); }
  function onlineOf(seen) {
    if (!seen) return false;
    var t = new Date(seen).getTime();
    return Number.isFinite(t) && (Date.now() - t) < ONLINE_MS;
  }
  function agoText(seen) {
    if (!seen) return "لسه مظهرش";
    var d = Date.now() - new Date(seen).getTime();
    if (!Number.isFinite(d)) return "—";
    if (d < 60000) return "دلوقتي";
    var m = Math.floor(d / 60000);
    if (m < 60) return "من " + m + " دقيقة";
    var h = Math.floor(m / 60);
    if (h < 24) return "من " + h + " ساعة";
    return "من " + Math.floor(h / 24) + " يوم";
  }

  /* النقطة لوحدها كفاية: مفيش كلمة "أونلاين"، وبنكتب آخر ظهور بس لو مش موجود */
  function presenceText(on, seen) {
    return on ? "" : "آخر ظهور " + agoText(seen);
  }
  function gameBusy() {
    try { if (typeof gameInProgress === "function" && gameInProgress()) return true; } catch (e) { }
    try { if (window.ggCoach && window.ggCoach.state && window.ggCoach.state.online) return true; } catch (e) { }
    return false;
  }

  /* ---------- الشبكة ---------- */
  function api(path, opts, retried) {
    var s = session();
    if (!s || !s.access_token) return Promise.reject(new Error("no_session"));
    opts = opts || {};
    var headers = {
      apikey: CFG.key,
      Authorization: "Bearer " + s.access_token,
      Accept: "application/json"
    };
    if (opts.headers) {
      for (var k in opts.headers) if (Object.prototype.hasOwnProperty.call(opts.headers, k)) headers[k] = opts.headers[k];
    }
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    return fetch(CFG.url + path, {
      method: opts.method || "GET",
      headers: headers,
      cache: "no-store",
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    }).then(function (res) {
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
        if (!res.ok) {
          var m = (json && (json.message || json.hint || json.error_description || json.error)) || ("HTTP " + res.status);
          var err = new Error(m);
          err.status = res.status;
          err.payload = json;
          throw err;
        }
        return json;
      });
    }).catch(function (err) {
      var auth = err && (err.status === 401 || err.status === 403);
      if (!retried && auth && window.ggCloud && typeof window.ggCloud.sync === "function") {
        return window.ggCloud.sync().then(function () { return api(path, opts, true); });
      }
      throw err;
    });
  }

  function errorText(err) {
    var s = String((err && err.message) || "");
    if (err && err.message === "no_session") return "لازم تسجّل دخول الأول من زرار الحساب.";
    if (/relation .* does not exist|Could not find the function|schema cache/i.test(s)) return "قاعدة بيانات الأصدقاء لسه مش متظبطة. لازم تشغّل ملف gg-friends.sql في سوبابيس.";
    if (/permission denied|JWT|Invalid API key/i.test(s)) return "مشكلة صلاحيات. اتأكد إنك مسجّل دخول.";
    if (/Failed to fetch|NetworkError|Load failed/i.test(s)) return "مفيش نت. جرّب تاني.";
    return s || "حصل خطأ";
  }

  /* ---------- فريق اللاعب (اللي بيشوفه صاحبه) ---------- */
  function teamSnapshot() {
    var p = (typeof guestProgress !== "undefined" && guestProgress) ? guestProgress : null;
    var club = p && p.club ? p.club : null;
    var last = p && p.lastTeam ? p.lastTeam : null;
    var names = [];
    /* الشكل اللي بيتبعت للسيرفر لازم يفضل أسماء لاعبين (زي النسخ القديمة على أجهزة تانية)،
       فبنحوّل هوية الكارت لاسم هنا. */
    var refToName = function (ref) {
      try {
        var card = typeof findPlayer === "function" ? findPlayer(ref) : null;
        return card ? card.n : null;
      } catch (e) { return null; }
    };
    if (club && Array.isArray(club.starters)) names = club.starters.slice(0, 11).map(refToName).filter(Boolean);
    if (!names.length && last && typeof lastTeamRefs === "function") names = lastTeamRefs(last).slice(0, 11).map(refToName).filter(Boolean);
    var formation = (club && club.formation) || (last && last.formation) || "";
    var coach = (club && club.coach) || (last && last.coach) || "";
    var rating = 0;
    try {
      if (names.length && typeof findPlayer === "function") {
        var players = names.map(function (n) { return findPlayer(n); }).filter(Boolean);
        if (players.length) {
          var base = Math.round(players.reduce(function (sum, pl) { return sum + pl.r; }, 0) / players.length);
          var adj = (coach && typeof coachAdjustedPower === "function") ? coachAdjustedPower(base, coach) : base;
          /* لو المدرب مش معروف للدالة، بنبعت تقييم اللاعبين نفسه بدل ما نبعت رقم بايظ */
          rating = (typeof adj === "number" && isFinite(adj) && adj > 0) ? Math.round(adj) : base;
        }
      }
    } catch (e) { }
    var identity = null;
    try { identity = window.GGTeamIdentity && window.GGTeamIdentity.load ? window.GGTeamIdentity.load() : null; } catch (e) { }
    var team = {
      name: (identity && identity.name) || "",
      identity: identity || null,
      rating: rating,
      formation: formation,
      coach: coach,
      xi: normStarters(names)
    };
    try { if (JSON.stringify(team).length > 1800) delete team.identity; } catch (e) { }
    return team;
  }

  /* ---------- الحضور ---------- */
  function heartbeat() {
    var s = session();
    if (!s) return Promise.resolve();
    return api("/rest/v1/gg_public", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: [{ user_id: s.user_id, username: s.username || "", team: teamSnapshot(), seen_at: new Date().toISOString() }]
    }).catch(function () { });
  }

  /* لما يقفل اللعبة: بنقول للسحابة "خرجت" فورًا بدل ما يستنى انتهاء المهلة.
     keepalive عشان الطلب يكمّل حتى لو الصفحة بتتقفل. */
  function goOffline() {
    var s = session();
    if (!s || !s.access_token) return;
    try {
      fetch(CFG.url + "/rest/v1/gg_public", {
        method: "POST",
        keepalive: true,
        headers: {
          apikey: CFG.key,
          Authorization: "Bearer " + s.access_token,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify([{ user_id: s.user_id, username: s.username || "", team: teamSnapshot(), seen_at: "2000-01-01T00:00:00.000Z" }])
      });
    } catch (e) { }
  }

  /* ---------- قراءة ---------- */
  function loadFriends() {
    return Promise.all([
      api("/rest/v1/rpc/gg_my_friends", { method: "POST", body: {} }),
      api("/rest/v1/rpc/gg_pending_requests", { method: "POST", body: {} })
    ]).then(function (res) {
      state.friends = Array.isArray(res[0]) ? res[0] : [];
      state.requests = Array.isArray(res[1]) ? res[1] : [];
      state.error = "";
    }).catch(function (err) {
      state.error = errorText(err);
    });
  }

  function loadUnread() {
    var me = myId();
    if (!me) return Promise.resolve();
    return Promise.all([
      api("/rest/v1/gg_messages?select=id,from_id&to_id=eq." + encodeURIComponent(me) + "&created_at=gte." + msgCutoff() + "&order=id.desc&limit=300"),
      loadServerMarks()
    ]).then(function (res) {
      var rows = res[0] || [], server = res[1] || {};
      var local = readMarks();
      /* الأبعد بين المحلي والسيرفر: جهاز تاني قريت منه يبقى مقروء هنا كمان */
      var marks = {};
      Object.keys(server).forEach(function (k) { marks[k] = Number(server[k]) || 0; });
      Object.keys(local).forEach(function (k) {
        marks[k] = Math.max(Number(local[k]) || 0, Number(marks[k]) || 0);
      });
      var counts = {};
      rows.forEach(function (r) {
        if (Number(r.id) > Number(marks[r.from_id] || 0)) counts[r.from_id] = (counts[r.from_id] || 0) + 1;
      });
      try { localStorage.setItem(READ_KEY, JSON.stringify(marks)); } catch (e) { }
      state.unread = counts;
      paintBadge();
    }).catch(function () { });
  }

  function loadMessages(friend) {
    var me = myId();
    /* آخر 7 أيام بس، وآخر 200 رسالة منهم. بنجيب الأحدث الأول (desc) وبعدين بنقلبهم
       عشان العرض يفضل من القديم للجديد. طلب asc مع limit كان بيجيب أقدم 200 رسالة،
       فالرسايل الجديدة في الشات الطويل ماكانتش بتوصل وعلامة المقروء كانت بتقف مكانها. */
    var q = "/rest/v1/gg_messages?select=id,from_id,to_id,kind,body,created_at" +
      "&or=(and(from_id.eq." + encodeURIComponent(me) + ",to_id.eq." + encodeURIComponent(friend.user_id) + ")," +
      "and(from_id.eq." + encodeURIComponent(friend.user_id) + ",to_id.eq." + encodeURIComponent(me) + "))" +
      "&created_at=gte." + msgCutoff() +
      "&order=id.desc&limit=200";
    return api(q).then(function (rows) { return Array.isArray(rows) ? rows.slice().reverse() : []; });
  }

  /* ---------- أفعال ---------- */
  function addFriend(name) {
    var v = String(name || "").trim();
    if (v.length < 3) { state.info = ""; state.error = "اكتب اسم المستخدم أو الـ ID (3 حروف على الأقل)."; renderFriends(); return; }
    /* الـ ID شكله GG-XXXXXX، بنبعته زي ما هو عشان السيرفر يدوّر بالاتنين */
    state.busy = true; state.error = ""; state.info = "بندوّر على الاسم...";
    renderFriends();
    api("/rest/v1/rpc/gg_add_friend", { method: "POST", body: { p_username: v } })
      .then(function (res) {
        state.busy = false;
        var code = String(res || "").replace(/^"|"$/g, "");
        var msg = {
          sent: "تم إرسال طلب صداقة لـ " + v + ".",
          accepted: "تمام، " + v + " كان باعتلك طلب، بقيتم أصحاب.",
          already: v + " صاحبك أصلًا.",
          self: "ده اسمك انت.",
          not_found: "مفيش لاعب بالاسم ده.",
          bad_name: "الاسم قصير أوي.",
          no_auth: "لازم تسجّل دخول الأول."
        }[code] || ("نتيجة غير معروفة: " + code);
        if (code === "sent" || code === "accepted") {
          state.info = msg;
          state.error = "";
          state.sentRequests[v.toLowerCase()] = true;
        }
        else { state.error = msg; state.info = ""; }
        return loadFriends();
      })
      .then(function () { renderFriends(); })
      .catch(function (err) { state.busy = false; state.error = errorText(err); state.info = ""; renderFriends(); });
  }

  function searchPlayers(query) {
    var value = String(query || "").trim();
    state.searchQuery = value;
    state.searchResults = [];
    state.searchError = "";
    if (!value) { renderFriends(); return; }
    if (/^GG-[A-Z0-9]{6}$/i.test(value)) {
      state.searchResults = [{ username: value, isId: true }];
      renderFriends();
      return;
    }
    if (!/^[A-Z0-9_]{3,20}$/i.test(value)) {
      state.searchError = "اكتب اسم مستخدم من 3 لـ 20 حرف أو ID صحيح.";
      renderFriends();
      return;
    }
    var me = myId();
    state.searching = true;
    renderFriends();
    api("/rest/v1/gg_public?select=user_id,username,seen_at&username=ilike.*" +
      encodeURIComponent(value) + "*&user_id=neq." + encodeURIComponent(me) +
      "&order=username.asc&limit=20")
      .then(function (rows) {
        state.searching = false;
        state.searchResults = (Array.isArray(rows) ? rows : []).filter(function (player) {
          return player && player.user_id && player.user_id !== me && typeof player.username === "string";
        });
        if (!state.searchResults.length) state.searchError = "مفيش لاعب مطابق للبحث.";
        renderFriends();
      })
      .catch(function (err) {
        state.searching = false;
        state.searchError = errorText(err);
        renderFriends();
      });
  }

  function acceptRequest(id) {
    state.busy = true; renderFriends();
    api("/rest/v1/rpc/gg_accept_friend", { method: "POST", body: { p_id: id } })
      .then(function () { return loadFriends(); })
      .then(function () { state.busy = false; state.info = "بقيتم أصحاب."; renderFriends(); })
      .catch(function (err) { state.busy = false; state.error = errorText(err); renderFriends(); });
  }

  function declineRequest(id) {
    state.busy = true; renderFriends();
    api("/rest/v1/rpc/gg_decline_friend", { method: "POST", body: { p_id: id } })
      .then(function () { return loadFriends(); })
      .then(function () { state.busy = false; renderFriends(); })
      .catch(function (err) { state.busy = false; state.error = errorText(err); renderFriends(); });
  }

  function removeFriend(friend) {
    if (!confirm("تشيل " + friend.username + " من أصحابك؟")) return;
    closeSheet();
    state.busy = true; renderFriends();
    api("/rest/v1/rpc/gg_remove_friend", { method: "POST", body: { p_user: friend.user_id } })
      .then(function () { return loadFriends(); })
      .then(function () { state.busy = false; state.info = "اتشال من أصحابك."; renderFriends(); })
      .catch(function (err) { state.busy = false; state.error = errorText(err); renderFriends(); });
  }

  function sendMessage(friend, kind, body) {
    var me = myId();
    return api("/rest/v1/gg_messages", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: [{ from_id: me, to_id: friend.user_id, kind: kind, body: body }]
    });
  }

  function randomCode() {
    var alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    var out = "";
    for (var i = 0; i < 6; i++) out += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    return out;
  }

  /* بنبعت الطلب وبنمشي: مفيش غرفة بتتفتح غير لما صاحبك يقبل.
     opts.draftMode: "hidden" أو "choice" — بنبعتها مع الدعوة عشان الطرف التاني
     يفتح الغرفة بنفس نوع الدريفت، وإلا الاتصال بيترفض (نوع الدريفت مختلف). */
  function challenge(friend, gameType, opts) {
    closeSheet();
    opts = opts || {};
    var code = (typeof newRoomCode === "function") ? newRoomCode() : randomCode();
    var body = { code: code, game: gameType, ts: Date.now(), t: "ch" };
    var dm = gameType === "draft" ? (opts.draftMode === "choice" ? "choice" : "hidden") : "";
    if (dm) {
      body.dm = dm;
      if (dm === "choice") {
        var mins = [3, 5, 10].indexOf(choiceMatchMinutes) >= 0 ? choiceMatchMinutes : 5;
        body.cm = mins;
        try { choiceMatchMinutes = mins; } catch (e) { }
      }
      /* نفس الاختيار محليًا: إحنا اللي بندخل الغرفة بعد القبول، فلازم نوع الدريفت يطابق */
      try { draftMode = dm; } catch (e) { }
    }
    var payload = JSON.stringify(body);
    var pending = { code: code, game: gameType, id: friend.user_id, name: friend.username || "", ts: Date.now() };
    state.pendingInvite = pending;
    savePending(pending);
    setTimeout(function () {
      if (state.pendingInvite && state.pendingInvite.code === code) { state.pendingInvite = null; clearPending(); }
    }, INVITE_MS);
    state.busy = true;
    sendMessage(friend, "invite", payload).then(function () {
      state.busy = false;
      stopChatPolling();
      sentSheet(friend, gameType, dm);
    }).catch(function (err) {
      state.busy = false;
      state.pendingInvite = null;
      clearPending();
      state.error = errorText(err);
      renderFriends();
    });
  }

  function savePending(p) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(p)); } catch (e) { } }
  function clearPending() { try { localStorage.removeItem(PENDING_KEY); } catch (e) { } }
  function readPending() {
    try {
      var p = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
      if (p && p.code && p.ts && (Date.now() - p.ts) < INVITE_MS) return p;
      localStorage.removeItem(PENDING_KEY);
    } catch (e) { }
    return null;
  }

  /* "تم إرسال التحدي" — ويقدر يقفل ويكمل اللي هو فيه */
  function sentSheet(friend, gameType, dm) {
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay ggf-top";
    overlay.setAttribute("data-ggf-sent", "");
    overlay.innerHTML = '<div class="pick-dialog"><div class="ggf-sheet">' +
      '<div class="ggf-nm">تم إرسال التحدي</div>' +
      '<div class="ggf-sub">@' + esc(friend.username) + ' هيجيله بوب بـ' + esc(inviteLabel(gameType, { dm: dm })) +
      '. أول ما يقبل هتخشوا الماتش على طول، وتقدر تكمّل عادي لحد ما يرد.</div>' +
      '<button class="ggf-btn" id="ggf-sent-ok">تمام</button>' +
      '</div></div>';
    document.body.appendChild(overlay);
    document.getElementById("ggf-sent-ok").onclick = function () { overlay.remove(); };
  }

  function joinInvite(friend, raw) {
    var data = null;
    try { data = JSON.parse(raw); } catch (e) { data = null; }
    if (!data || !data.code) { toastSafe("الدعوة مش صالحة"); return; }
    leaveChatForMatch();
    if (typeof joinRoom === "function") joinRoom(data.code, data.game || "draft");
    else toastSafe("مش قادر أدخل الغرفة");
  }

  /* ---------- التحديات: بوب قبول/رفض + إشعار الرفض ---------- */
  function friendById(id) {
    var list = state.friends || [];
    for (var i = 0; i < list.length; i++) if (list[i].user_id === id) return list[i];
    return null;
  }
  function nameOf(id) {
    var f = friendById(id);
    if (f && f.username) return Promise.resolve(f.username);
    return api("/rest/v1/gg_public?select=user_id,username&user_id=eq." + encodeURIComponent(id))
      .then(function (rows) { return (rows && rows[0] && rows[0].username) || "صاحبك"; })
      .catch(function () { return "صاحبك"; });
  }
  function inviteLabel(game, data) {
    if (game === "coach") return "وضع المدرب";
    if (game === "club") return "ماتش بتشكيلتي";
    if (game === "guess") return "مين اللاعب؟";
    return data && data.dm === "choice" ? "دريفت اختار لاعب" : "دريفت كروت مخفية";
  }
  function hasClub() {
    return !!(typeof guestProgress !== "undefined" && guestProgress && guestProgress.club);
  }
  function sendInviteReply(friendId, data, answer) {
    var me = myId();
    if (!me) return Promise.resolve();
    return api("/rest/v1/gg_messages", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: [{ from_id: me, to_id: friendId, kind: "invite", body: JSON.stringify({ code: data.code, game: data.game, ts: data.ts, t: answer }) }]
    }).catch(function () { });
  }

  function showInvitePopup(fromId, username, data) {
    if (document.querySelector("[data-ggf-invite]") || document.querySelector("[data-ggc-login]")) return;
    var label = inviteLabel(data.game, data);
    var overlay = document.createElement("div");
    /* ggf-top: البوب لازم يطلع فوق الشات كمان، مش وراه */
    overlay.className = "pick-overlay ggf-top";
    overlay.setAttribute("data-ggf-invite", "");
    overlay.innerHTML = '<div class="pick-dialog"><div class="ggf-sheet">' +
      '<div class="ggf-nm">@' + esc(username) + ' بيتحداك</div>' +
      '<div class="ggf-sub">' + esc(label) + '</div>' +
      '<button class="ggf-btn" id="ggf-inv-yes">قبول</button>' +
      '<button class="ggf-btn g" id="ggf-inv-no">رفض</button>' +
      '</div></div>';
    document.body.appendChild(overlay);
    /* دوسة بره البوب = بعده دلوقتي، والدعوة تفضل في الشات زرار "انضم" */
    overlay.addEventListener("click", function (e) { if (e.target === overlay) overlay.remove(); });
    document.getElementById("ggf-inv-no").onclick = function () {
      overlay.remove();
      sendInviteReply(fromId, data, "no");
      toastSafe("رفضت التحدي");
    };
    document.getElementById("ggf-inv-yes").onclick = function () {
      if ((data.game === "coach" || data.game === "club") && !hasClub()) {
        /* من غير تشكيلة الغرفة مستحيلة تفتح، وكان البوب بيفضل مفتوح ومحدش بيرد
           على صاحبك، فالتحدي يموت في صمت. بنقفل ونبلغه إن السبب التشكيلة. */
        overlay.remove();
        sendInviteReply(fromId, data, "no");
        toastSafe("محتاج تشكيلة الأول عشان تلعب " + label);
        return;
      }
      /* تشكيلة ناقصة أو مش مؤكدة = hostRoom بترجع من غير ما تفتح غرفة، وصاحبك
         بيفضل مستني من غير رد. بنتأكد قبل ما نفتح أي حاجة ونرد بالرفض لو مش جاهزين. */
      if ((data.game === "coach" || data.game === "club") && typeof getClubMatchSetup === "function") {
        const setup = getClubMatchSetup();
        if (!setup) {
          overlay.remove();
          sendInviteReply(fromId, data, "no");
          return;
        }
      }
      /* نوع الدريفت ووقت التشكيلة جايين في الدعوة: الغرفة لازم تتفتح بيهم
         وإلا صاحبك هيلاقي "نوع الدريفت مختلف" */
      if (data.game === "draft") {
        try { draftMode = data.dm === "choice" ? "choice" : "hidden"; } catch (e) { }
        if (data.dm === "choice") {
          var mins = Number(data.cm);
          if ([3, 5, 10].indexOf(mins) >= 0) { try { choiceMatchMinutes = mins; } catch (e) { } }
        }
      }
      overlay.remove();
      /* بنفتح الغرفة الأول، ولما تبقى جاهزة فعلاً بنقوله "قبلت" وهو بيدخل علينا */
      state.hostingInvite = data.code;
      setTimeout(function () { if (state.hostingInvite === data.code) state.hostingInvite = null; }, INVITE_MS);
      if (data.game === "guess") {
        if (!(window.GGGuess && typeof window.GGGuess.hostChallenge === "function")) { toastSafe("مش قادر أفتح الغرفة"); return; }
        toastSafe("بنجهز الغرفة، استنى صاحبك ثانية");
        leaveChatForMatch();
        window.GGGuess.hostChallenge(data.code, function () { sendInviteReply(fromId, data, "yes"); });
        return;
      }
      if (typeof hostRoom === "function") {
        toastSafe("بنجهز الغرفة، استنى صاحبك ثانية");
        leaveChatForMatch();
        hostQuiet(data.code, data.game || "draft", function () { sendInviteReply(fromId, data, "yes"); });
      } else toastSafe("مش قادر أفتح الغرفة");
    };
  }

  /* بنفتح الغرفة إحنا (إحنا اللي قبلنا التحدي) من غير شاشة كود:
     شاشة الانتظار بتاعة hostRoom بتقول "ابعت الكود لصاحبك" ودي مش مكانها هنا. */
  function hostQuiet(code, gameType, onReady) {
    var orig = window.screenWait;
    var done = false;
    function restore() { if (window.screenWait === wrapped) window.screenWait = orig; }
    function wrapped(title, sub, roomCode, cancel) {
      if (!roomCode) return orig.apply(null, arguments);
      done = true;
      restore();
      return orig("بندخل الماتش", "بنتوصل بصاحبك...", undefined, cancel);
    }
    window.screenWait = wrapped;
    setTimeout(function () { if (!done) restore(); }, 12000);
    hostRoom(code, false, gameType, onReady);
  }

  function showDeclined(username) {
    if (document.querySelector("[data-ggf-declined]")) return;
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay ggf-top";
    overlay.setAttribute("data-ggf-declined", "");
    overlay.innerHTML = '<div class="pick-dialog"><div class="ggf-sheet">' +
      '<div class="ggf-nm">@' + esc(username || "صاحبك") + ' رفض التحدي</div>' +
      '<div class="ggf-sub">تقدر تجرّب تحديه تاني في أي وقت.</div>' +
      '<button class="ggf-btn" id="ggf-dec-ok">تمام</button>' +
      '<button class="ggf-btn g" id="ggf-dec-home">رجوع للرئيسية</button>' +
      '</div></div>';
    document.body.appendChild(overlay);
    document.getElementById("ggf-dec-ok").onclick = function () { overlay.remove(); };
    document.getElementById("ggf-dec-home").onclick = function () {
      overlay.remove();
      if (typeof screenHome === "function") screenHome();
    };
  }

  /* صاحبك في ماتش: نطلعه من شاشة الانتظار ونقوله */
  function showBusyNotice() {
    if (document.querySelector("[data-ggf-busy]")) return;
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay ggf-top";
    overlay.setAttribute("data-ggf-busy", "");
    overlay.innerHTML = '<div class="pick-dialog"><div class="ggf-sheet">' +
      '<div class="ggf-nm">صاحبك في جيم دلوقتي</div>' +
      '<div class="ggf-sub">قبل التحدي بس هو بيلعب حالًا. جرّب تبعتهوله تاني بعد شوية.</div>' +
      '<button class="ggf-btn" id="ggf-busy-ok">تمام</button>' +
      '</div></div>';
    document.body.appendChild(overlay);
    document.getElementById("ggf-busy-ok").onclick = function () {
      overlay.remove();
      if (typeof screenHome === "function") screenHome();
    };
  }

  function handleInviteMessage(m) {
    var data = null;
    try { data = JSON.parse(m.body); } catch (e) { return; }
    if (!data || !data.code) return;
    /* دعوة دوري: بتتعرض في الشات بكودها وزرار انضم، ومش تحدّي لعب */
    if (data.g === "season") return;
    if (data.t === "no") {
      var p = state.pendingInvite;
      if (p && p.code === data.code) {
        state.pendingInvite = null;
        clearPending();
        showDeclined(p.name);
      }
      return;
    }
    if (data.t === "yes") {
      var q = state.pendingInvite;
      if (!q || q.code !== data.code) return;
      state.pendingInvite = null;
      clearPending();
      if (gameBusy()) {
        /* أنا في ماتش: أقولّه وأكمّل أنا */
        sendInviteReply(m.from_id, data, "busy");
        toastSafe("@" + (q.name || "") + " قبل التحدي، بس إنت في ماتش دلوقتي");
        return;
      }
      toastSafe("@" + (q.name || "") + " قبل! بندخل الماتش");
      leaveChatForMatch();
      if (data.game === "guess") {
        if (window.GGGuess && typeof window.GGGuess.joinChallenge === "function") window.GGGuess.joinChallenge(data.code);
        else toastSafe("مش قادر أدخل الغرفة");
        return;
      }
      if (typeof joinRoom === "function") joinRoom(data.code, data.game || "draft");
      else toastSafe("مش قادر أدخل الغرفة");
      return;
    }
    if (data.t === "busy") {
      if (state.hostingInvite && state.hostingInvite === data.code) {
        state.hostingInvite = null;
        showBusyNotice();
      }
      return;
    }
    if (!data.ts || (Date.now() - Number(data.ts)) > INVITE_MS) return;
    if (gameBusy()) return;                     /* في ماتش شغال: منقاطعوش */
    nameOf(m.from_id).then(function (n) { showInvitePopup(m.from_id, n, data); });
  }

  function seenInviteId() {
    try { return Number(localStorage.getItem(INV_SEEN_KEY) || 0); } catch (e) { return 0; }
  }
  function markInviteSeen(id) {
    try { localStorage.setItem(INV_SEEN_KEY, String(id)); } catch (e) { }
  }

  /* بنسأل كل 6 ثواني: في تحدي جديد أو رد على تحدي بعته؟ */
  function pollInvites() {
    var me = myId();
    if (!me) return Promise.resolve();
    return api("/rest/v1/gg_messages?select=id,from_id,kind,body,created_at&to_id=eq." +
      encodeURIComponent(me) + "&created_at=gte." + msgCutoff() + "&kind=eq.invite&order=id.desc&limit=20")
      .then(function (rows) {
        var list = Array.isArray(rows) ? rows : [];
        if (!list.length) return;
        var seen = seenInviteId();
        var fresh = list.filter(function (r) { return Number(r.id) > seen; }).reverse();
        if (!fresh.length) return;
        markInviteSeen(Number(list[0].id));
        fresh.forEach(handleInviteMessage);
      }).catch(function () { });
  }

  /* ---------- ستايل ---------- */
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var css = [
      ".ggf-wrap{display:flex;flex-direction:column;gap:12px;padding-bottom:calc(16px + var(--sab,0px))}",
      ".ggf-card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px}",
      ".ggf-add{display:flex;gap:8px}",
      ".ggf-input{flex:1;min-width:0;padding:12px 13px;border-radius:13px;border:1.5px solid var(--line);background:var(--card2,#143322);color:var(--tx);font:inherit;font-size:14px;font-weight:700}",
      ".ggf-input:focus{outline:none;border-color:var(--ac)}",
      ".ggf-search-btn{display:grid;place-items:center;flex:0 0 46px;width:46px;min-height:44px;padding:0;border:1.5px solid var(--line);border-radius:13px;background:var(--card2,#143322);color:var(--ac);cursor:pointer}",
      ".ggf-search-btn:disabled{opacity:.45;cursor:not-allowed}",
      ".ggf-search-btn svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}",
      ".ggf-btn{border:0;border-radius:13px;padding:11px 15px;font:800 13.5px Cairo,sans-serif;background:var(--ac);color:#04150d;cursor:pointer;min-height:44px}",
      ".ggf-btn:disabled{opacity:.45;cursor:not-allowed}",
      ".ggf-btn.g{background:transparent;border:1.5px solid var(--line);color:var(--tx)}",
      ".ggf-btn.sm{padding:8px 11px;font-size:12px;border-radius:11px;min-height:36px}",
      ".ggf-btn.d{background:transparent;border:1.5px solid rgba(255,93,93,.45);color:#ffb3b3}",
      ".ggf-msg{margin-top:10px;font-size:12.5px;font-weight:700;line-height:1.7}",
      ".ggf-msg.err{color:#ffb3b3}",
      ".ggf-msg.ok{color:#9bf7c6}",
      ".ggf-list{border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--card)}",
      ".ggf-row{display:flex;align-items:center;gap:10px;padding:11px 12px;border-bottom:1px solid var(--line)}",
      ".ggf-row:last-child{border-bottom:0}",
      ".ggf-row:active{background:var(--card2,#143322)}",
      ".ggf-main{flex:1;min-width:0;display:flex;align-items:center;gap:9px;background:none;border:0;color:var(--tx);text-align:right;font:inherit;cursor:pointer;padding:0}",
      ".ggf-dot{width:10px;height:10px;border-radius:50%;background:#5d6f66;flex:0 0 auto;box-shadow:0 0 0 2px rgba(0,0,0,.28)}",
      ".ggf-dot.on{background:var(--ac);box-shadow:0 0 9px rgba(46,224,138,.8)}",
      ".ggf-nm{display:block;font-weight:800;font-size:14px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".ggf-pid{font:800 10.5px Cairo,sans-serif;letter-spacing:.6px;color:var(--mu);border:1px solid var(--line);border-radius:999px;padding:1px 7px;white-space:nowrap}",
      ".ggf-sub{display:block;color:var(--mu);font-size:11.5px;font-weight:700;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".ggf-col{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}",
      ".ggf-badge{min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--ac);color:#04150d;font-size:11px;font-weight:900;line-height:20px;text-align:center;flex:0 0 auto}",
      ".ggf-empty{padding:18px 14px;text-align:center;color:var(--mu);font-size:12.5px;font-weight:700;line-height:1.9}",
      ".ggf-push{display:flex;align-items:center;gap:10px}",
      ".ggf-pushtx{flex:1;min-width:0;font-size:12px;font-weight:700;line-height:1.7;color:var(--mu)}",
      ".ggf-h{font-size:12px;font-weight:900;color:var(--mu);margin:2px 2px 6px}",
      ".ggf-crest{width:34px;height:34px;flex:0 0 auto;border-radius:10px;overflow:hidden;background:rgba(255,255,255,.05);display:grid;place-items:center}",
      ".ggf-msgs{display:flex;flex-direction:column;gap:12px;padding:14px;min-height:0;max-height:none;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;border:1px solid rgba(177,220,197,.22);border-radius:20px;background:rgba(5,27,18,.34)}",
      "html.ggf-chat-open,body.ggf-chat-open{height:100%;overflow:hidden!important;overscroll-behavior:none!important}",
      /* بوب التحدي وشيتس الأصدقاء فوق أي طبقة في اللعبة: الشات 1000، أوفرلايات الهدايا 9999/10050، شيتات المدرب 99998، أشيفال السحب 100000 */
      ".pick-overlay.ggf-top{z-index:100000}",
      ".ggf-chat-screen{position:fixed!important;inset:0!important;z-index:1000;box-sizing:border-box;width:100%;height:100vh;height:100dvh;min-height:0;overflow:hidden;padding:calc(env(safe-area-inset-top,0px) + 12px) 12px calc(env(safe-area-inset-bottom,0px) + 12px);gap:12px;background:var(--bg,#07130d)}",
      ".ggf-chat-screen>.hdr{flex:0 0 auto;min-height:54px}",
      ".ggf-chat-screen .ggf-msgs{flex:1 1 0;min-height:0;max-height:none;}",
      ".ggf-message-row{display:flex;flex-direction:column;gap:3px;max-width:86%;min-width:0}",
      ".ggf-message-row.me{align-self:flex-end;align-items:flex-end}",
      ".ggf-message-row.them{align-self:flex-start;align-items:flex-start}",
      ".ggf-bubble{max-width:100%;box-sizing:border-box;padding:10px 14px;border-radius:17px;font-size:13.5px;line-height:1.7;word-break:break-word;box-shadow:0 2px 8px rgba(0,0,0,.08)}",
      ".ggf-message-row.me .ggf-bubble{background:rgba(46,224,138,.16);border:1px solid rgba(46,224,138,.28);border-end-end-radius:6px}",
      ".ggf-message-row.them .ggf-bubble{background:rgba(255,255,255,.075);border:1px solid rgba(210,232,220,.12);border-end-start-radius:6px}",
      ".ggf-message-time{padding:0 6px;color:var(--mu);font-size:10px;font-weight:700;line-height:1.4;opacity:.9}",
      ".ggf-invite{display:flex;flex-direction:column;gap:7px;align-items:flex-start}",
      ".ggf-invite b{font-size:13px}",
      ".ggf-send{display:flex;flex:0 0 auto;align-items:center;gap:9px;padding:7px;border:1px solid rgba(177,220,197,.2);border-radius:20px;background:rgba(5,27,18,.78);box-shadow:0 5px 18px rgba(0,0,0,.12)}",
      ".ggf-send .ggf-input{min-height:46px;padding:10px 14px;border-radius:15px;border:1px solid rgba(177,220,197,.14);background:rgba(255,255,255,.055)}",
      ".ggf-send .ggf-btn{min-width:76px;min-height:46px;border-radius:15px;box-shadow:0 3px 10px rgba(46,224,138,.12)}",
      "@media(max-width:600px){.ggf-chat-screen{padding-inline:10px}.ggf-chat-screen .ggf-msgs{padding:12px}.ggf-message-row{max-width:88%}}",
      ".ggf-sheet{display:flex;flex-direction:column;gap:10px;text-align:right;max-width:min(92vw,420px);margin:0 auto;box-sizing:border-box}",
      ".ggf-sheet .ggf-nm,.ggf-sheet .ggf-sub{white-space:normal;overflow:visible;text-overflow:clip;line-height:1.7}",
      ".ggf-sheet .ggf-sub{font-size:12.5px}",
      ".ggf-sheet-h{display:flex;align-items:center;gap:10px}",
      ".ggf-xi{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}",
      ".ggf-chip{font-size:11.5px;font-weight:800;padding:4px 8px;border-radius:9px;background:var(--card2,#143322);border:1px solid var(--line)}",
      ".ggf-ro{pointer-events:none}",
      "#ggf-team-del{color:#ffc2c2 !important}",
      ".ggf-who{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:54%;font-size:11.5px;font-weight:800;color:#d6efe4;text-shadow:0 1px 6px rgba(0,0,0,.85);overflow:hidden;white-space:nowrap}",
      ".ggf-who .ggf-dot{width:8px;height:8px;box-shadow:0 0 8px rgba(46,224,138,.85)}",
      ".ggf-who-t{color:#9ec6b3;font-weight:700;overflow:hidden;text-overflow:ellipsis}"
    ].join("\n");
    var el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = css;
    (document.head || document.documentElement).appendChild(el);
  }

  /* ---------- زرار الأصدقاء في الرئيسية ---------- */
  function paintBadge() {
    var badge = document.querySelector("[data-ggf-badge]");
    if (!badge) return;
    var n = (state.requests ? state.requests.length : 0);
    for (var k in state.unread) if (Object.prototype.hasOwnProperty.call(state.unread, k)) n += state.unread[k];
    if (!n) { badge.hidden = true; badge.textContent = ""; return; }
    badge.hidden = false;
    badge.textContent = n > 9 ? "9+" : String(n);
  }

  function injectHomeButton() {
    var host = document.querySelector("#app .start-head-icons");
    if (!host) return;
    if (!host.querySelector("[data-ggf-btn]")) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "start-icon-btn";
      btn.setAttribute("data-ggf-btn", "");
      btn.setAttribute("aria-label", "الأصدقاء");
      btn.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:#7ef0b8"><circle cx="9" cy="8.6" r="3.2"/><path d="M3.6 19c.6-3.3 3-5.1 5.4-5.1s4.8 1.8 5.4 5.1"/><path d="M16.2 6.4a3 3 0 0 1 0 5.5"/><path d="M17.8 14.5c1.7.8 2.8 2.4 3.1 4.5"/></svg><span class="start-icon-badge" data-ggf-badge hidden></span>';
      btn.addEventListener("click", screenFriends);
      var profileBtn = host.querySelector("[data-ggc-btn]");
      if (profileBtn) host.insertBefore(btn, profileBtn);
      else host.appendChild(btn);
    }
    paintBadge();
  }

  /* ---------- شاشة الأصدقاء ---------- */
  function screenFriends() {
    stopChatPolling();
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenFriends);
    var app = appEl();
    if (!app) return;
    state.chat = null;
    state.team = null;
    state.chatFrom = "";
    app.innerHTML = friendsHTML();
    bindFriends();
    if (session()) {
      loadFriends().then(function () { renderFriends(); });
      loadUnread();
      heartbeat();
    }
  }
  try { window.screenFriends = screenFriends; } catch (_) {}


  /* ---------- إشعارات الجهاز ---------- */
  function pushSupported() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    try { return window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches; }
    catch (e) { return false; }
  }
  function keyBytes(b64) {
    var s = (b64 + "=".repeat((4 - b64.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
    var raw = atob(s), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function pushKeyMatches(sub) {
    try {
      var current = sub && sub.options && sub.options.applicationServerKey;
      if (!current || !push.key) return false;
      var a = new Uint8Array(current), b = keyBytes(push.key);
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    } catch (e) { return false; }
  }
  function discardPushSubscription(sub) {
    if (!sub) return Promise.resolve(null);
    var endpoint = sub.endpoint;
    return Promise.resolve(sub.unsubscribe()).catch(function () { return false; }).then(function () {
      return api("/rest/v1/rpc/gg_push_remove", { method: "POST", body: { p_endpoint: endpoint } }).catch(function () { });
    }).then(function () { return null; });
  }
  function pushSave(sub) {
    var j = sub.toJSON ? sub.toJSON() : {};
    var k = j.keys || {};
    return api("/rest/v1/rpc/gg_push_save", { method: "POST", body: { p_endpoint: sub.endpoint, p_p256dh: k.p256dh || "", p_auth: k.auth || "" } });
  }
  function pushInit() {
    if (push.checked) return;
    push.checked = true;
    fetch(PUSH_FN + "?key=1", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.key) { push.st = "hidden"; return; }
        push.key = j.key;
        if (!pushSupported()) { push.st = (isIOS() && !isStandalone()) ? "ios" : "hidden"; return; }
        if (Notification.permission === "denied") { push.st = "denied"; return; }
        return navigator.serviceWorker.ready
          .then(function (reg) { return reg.pushManager.getSubscription(); })
          .then(function (sub) {
            if (sub && !pushKeyMatches(sub)) return discardPushSubscription(sub);
            return sub;
          })
          .then(function (sub) {
            push.st = sub && Notification.permission === "granted" ? "on" : "off";
            if (sub && push.st === "on") pushSave(sub).catch(function () { });   /* تجديد صامت */
          });
      })
      .catch(function () { push.st = "hidden"; })
      .then(function () { renderFriends(); });
  }
  function pushEnable() {
    if (push.st === "busy") return;
    var perm = Notification.requestPermission();   /* لازم تتندهي من نفس الضغطة */
    push.st = "busy"; renderFriends();
    Promise.resolve(perm).then(function (p) {
      if (p !== "granted") throw { denied: true };
      return navigator.serviceWorker.ready;
    }).then(function (reg) {
      return reg.pushManager.getSubscription().then(function (s) {
        if (s && !pushKeyMatches(s)) return discardPushSubscription(s);
        return s;
      }).then(function (s) {
        return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(push.key) });
      });
    }).then(function (sub) { return pushSave(sub); })
      .then(function () { push.st = "on"; toastSafe("الإشعارات اتفعّلت"); })
      .catch(function (e) {
        push.st = e && e.denied ? "denied" : "off";
        toastSafe(e && e.denied ? "الإشعارات مقفولة من إعدادات الجهاز" : "ماقدرناش نفعّل الإشعارات، جرّب تاني");
      })
      .then(renderFriends);
  }
  function pushDisable() {
    if (push.st === "busy") return;
    push.st = "busy"; renderFriends();
    navigator.serviceWorker.ready
      .then(function (reg) { return reg.pushManager.getSubscription(); })
      .then(function (sub) {
        if (!sub) return;
        var ep = sub.endpoint;
        return sub.unsubscribe().then(function () {
          return api("/rest/v1/rpc/gg_push_remove", { method: "POST", body: { p_endpoint: ep } }).catch(function () { });
        });
      })
      .then(function () { push.st = "off"; toastSafe("الإشعارات اتقفلت"); })
      .catch(function () { push.st = "on"; })
      .then(renderFriends);
  }
  function pushCardHTML() {
    var st = push.st;
    if (st === "hidden") return "";
    var text = st === "on" ? "الإشعارات شغالة: هيجيلك إشعار لما حد يتحداك أو يبعتلك رسالة أو ينزل عرض جديد في تريد."
      : st === "denied" ? "الإشعارات مقفولة من إعدادات الجهاز. افتحها من هناك وارجع هنا."
      : st === "ios" ? "عشان الإشعارات تشتغل على الآيفون: ضيف اللعبة للشاشة الرئيسية وافتحها من الأيقونة."
      : "فعّل الإشعارات عشان يجيلك تنبيه لما حد يتحداك أو يبعتلك رسالة وإنت برا اللعبة.";
    var btn = st === "on" ? '<button class="ggf-btn sm g" id="ggf-push-off">إيقاف</button>'
      : st === "off" ? '<button class="ggf-btn sm" id="ggf-push-on">تفعيل</button>'
      : st === "busy" ? '<button class="ggf-btn sm" disabled>...</button>' : "";
    return '<div class="ggf-card ggf-push"><div class="ggf-pushtx">' + esc(text) + '</div>' + btn + '</div>';
  }

  function renderFriends() {
    var app = appEl();
    if (!app || state.chat || state.team) return;
    if (session()) pushInit();
    app.innerHTML = friendsHTML();
    bindFriends();
  }

  function friendsHTML() {
    var s = session();
    if (!s) {
      return '<main class="ggf-wrap">' +
        '<header class="hdr"><div class="l"><span class="pos">الأصدقاء</span></div>' +
        '<button class="btn g sm" id="ggf-back">رجوع</button></header>' +
        '<div class="ggf-card"><div class="ggf-empty">الأصدقاء بيحتاجوا حساب.<br>سجّل دخول من زرار الحساب في الرئيسية وبعدها ارجع هنا.</div>' +
        '<button class="ggf-btn" id="ggf-login" style="width:100%;margin-top:10px">تسجيل الدخول</button></div></main>';
    }

    var requests = state.requests || [];
    var friends = state.friends || [];
    var unread = state.unread || {};

    var reqHTML = requests.length ? (
      '<div class="ggf-h">طلبات صداقة (' + requests.length + ')</div>' +
      '<div class="ggf-list">' + requests.map(function (r) {
        return '<div class="ggf-row">' +
          '<div class="ggf-dot"></div>' +
          '<div class="ggf-col"><span class="ggf-nm" dir="ltr">@' + esc(r.username) + '</span>' +
          '<span class="ggf-sub">عايز يبقى صاحبك</span></div>' +
          '<button class="ggf-btn sm" data-accept="' + esc(r.id) + '">قبول</button>' +
          '<button class="ggf-btn sm g" data-decline="' + esc(r.id) + '">رفض</button>' +
          '</div>';
      }).join("") + '</div>'
    ) : "";

    var listHTML = friends.length ? (
      '<div class="ggf-h">أصحابك (' + friends.length + ')</div>' +
      '<div class="ggf-list">' + friends.map(function (f) {
        var team = f.team || {};
        var on = onlineOf(f.seen_at);
        var n = unread[f.user_id] || 0;
        var sub = [f.player_id, team.name, team.formation, team.rating ? ("OVR " + team.rating) : ""].filter(Boolean).join(" · ") || "لسه مفتحش اللعبة بالنسخة الجديدة";
        return '<div class="ggf-row">' +
          '<button class="ggf-main" data-open="' + esc(f.user_id) + '">' +
          '<span class="ggf-dot' + (on ? " on" : "") + '"></span>' +
          '<span class="ggf-col"><span class="ggf-nm" dir="ltr">@' + esc(f.username) + '</span>' +
          '<span class="ggf-sub">' + esc(sub) + '</span></span>' +
          '</button>' +
          (n ? '<span class="ggf-badge">' + (n > 9 ? "9+" : n) + '</span>' : "") +
          '<button class="ggf-btn sm" data-chat="' + esc(f.user_id) + '">شات</button>' +
          '</div>';
      }).join("") + '</div>'
    ) : '<div class="ggf-list"><div class="ggf-empty">لسه مفيش أصحاب.<br>ابحث عن صاحبك من فوق وابعتله طلب.</div></div>';

    var searchHTML = "";
    if (state.searching) {
      searchHTML = '<div class="ggf-list"><div class="ggf-empty">بندور على اللاعبين...</div></div>';
    } else if (state.searchQuery) {
      if (state.searchResults.length) {
        searchHTML = '<div class="ggf-h">نتائج البحث (' + state.searchResults.length + ')</div>' +
          '<div class="ggf-list">' + state.searchResults.map(function (player) {
            var isFriend = !player.isId && friends.some(function (friend) { return friend.user_id === player.user_id; });
            var requested = !!state.sentRequests[player.username.toLowerCase()];
            var online = !player.isId && onlineOf(player.seen_at);
            var disabled = state.busy || isFriend || requested;
            var label = isFriend ? "صاحبك" : requested ? "تم الإرسال" : state.busy ? "انتظر" : "إضافة";
            return '<div class="ggf-row">' +
              '<span class="ggf-dot' + (online ? " on" : "") + '"></span>' +
              '<span class="ggf-col"><span class="ggf-nm" dir="ltr">' +
              (player.isId ? esc(player.username) : "@" + esc(player.username)) + '</span>' +
              '<span class="ggf-sub">' + (player.isId ? "إضافة باستخدام الـ ID" : online ? "متصل الآن" : "لاعب") + '</span></span>' +
              '<button class="ggf-btn sm" type="button" data-add-friend="' + esc(player.username) + '"' +
              (disabled ? " disabled" : "") + ' aria-label="إضافة ' + esc(player.username) + '">' + label + '</button>' +
              '</div>';
          }).join("") + '</div>';
      } else {
        searchHTML = state.searchError
          ? '<div class="ggf-msg err">' + esc(state.searchError) + '</div>'
          : '<div class="ggf-list"><div class="ggf-empty">مفيش لاعب مطابق للبحث.</div></div>';
      }
    }

    return '<main class="ggf-wrap">' +
      '<header class="hdr"><div class="l"><span class="pos">الأصدقاء</span></div>' +
      '<button class="btn g sm" id="ggf-back">رجوع</button></header>' +
      '<div class="ggf-card">' +
      '<div class="ggf-add">' +
      '<input class="ggf-input" id="ggf-name" placeholder="ابحث باسم المستخدم أو الـ ID" dir="ltr" autocomplete="off" spellcheck="false" maxlength="20"' +
      (state.searching || state.busy ? " disabled" : "") + ' value="' + esc(state.searchQuery) + '">' +
      '<button class="ggf-search-btn" id="ggf-search" type="button" aria-label="بحث عن لاعب" title="بحث عن لاعب"' +
      (state.searching || state.busy ? " disabled" : "") + '><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 5 5"></path></svg></button>' +
      '</div>' +
      (state.error ? '<div class="ggf-msg err">' + esc(state.error) + '</div>' : "") +
      (state.info ? '<div class="ggf-msg ok">' + esc(state.info) + '</div>' : "") +
      '</div>' +
      searchHTML +
      reqHTML +
      listHTML +
      pushCardHTML() +
      '</main>';
  }

  function bindFriends() {
    var app = appEl();
    if (!app) return;
    var back = document.getElementById("ggf-back");
    if (back) back.onclick = function () {
      stopChatPolling();
      return navBack(screenHome);
    };
    var pOn = document.getElementById("ggf-push-on");
    if (pOn) pOn.onclick = pushEnable;
    var pOff = document.getElementById("ggf-push-off");
    if (pOff) pOff.onclick = pushDisable;
    var login = document.getElementById("ggf-login");
    if (login) login.onclick = function () {
      if (window.ggCloud && typeof window.ggCloud.open === "function") window.ggCloud.open();
    };
    var searchBtn = document.getElementById("ggf-search");
    if (searchBtn) searchBtn.onclick = function () { searchPlayers(document.getElementById("ggf-name").value); };
    var nameInput = document.getElementById("ggf-name");
    if (nameInput) nameInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); searchBtn.click(); }
    });

    Array.prototype.forEach.call(app.querySelectorAll("[data-add-friend]"), function (b) {
      b.onclick = function () { addFriend(b.getAttribute("data-add-friend")); };
    });

    Array.prototype.forEach.call(app.querySelectorAll("[data-accept]"), function (b) {
      b.onclick = function () { acceptRequest(b.getAttribute("data-accept")); };
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-decline]"), function (b) {
      b.onclick = function () { declineRequest(b.getAttribute("data-decline")); };
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-chat]"), function (b) {
      b.onclick = function () { openChat(findFriend(b.getAttribute("data-chat"))); };
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-open]"), function (b) {
      b.onclick = function () { openTeam(findFriend(b.getAttribute("data-open"))); };
    });
  }

  function findFriend(id) {
    var list = state.friends || [];
    for (var i = 0; i < list.length; i++) if (list[i].user_id === id) return list[i];
    return null;
  }

  /* ---------- فريق الصاحب (نفس شاشة تشكيلتي) ---------- */
  function closeSheet() {
    var d = document.querySelector("[data-ggf-sheet]");
    if (d) d.remove();
  }

  function normStarters(xi) {
    var src = Array.isArray(xi) ? xi : [];
    var out = [];
    for (var i = 0; i < 11; i++) out.push(src[i] ? String(src[i]) : null);
    return out;
  }

  function clubFor(team) {
    team = team || {};
    var formation = "";
    try {
      if (team.formation && typeof formationById === "function") formation = (formationById(team.formation) || {}).id || "";
    } catch (e) { formation = ""; }
    return {
      starters: normStarters(team.xi),
      formation: formation || "4-3-3",
      coach: team.coach || "",
      confirmed: true
    };
  }

  function overallOf(club, team) {
    try {
      if (typeof squadOverallInfo === "function") {
        var info = squadOverallInfo(club);
        if (info && info.overall !== null && info.overall !== undefined) return { ovr: info.overall, details: info.details || "" };
      }
    } catch (e) { }
    return { ovr: (team && team.rating) || "—", details: "" };
  }

  function identityChip(team) {
    var identity = (team && team.identity) || null;
    var name = (team && team.name) || "";
    var crest = "";
    try {
      if (identity && window.GGTeamIdentity && typeof window.GGTeamIdentity.crestSVG === "function") {
        crest = window.GGTeamIdentity.crestSVG(identity, 26);
      }
    } catch (e) { crest = ""; }
    if (!crest && !name) return "";
    return '<button type="button" class="gg-ti-chip" tabindex="-1" aria-disabled="true" style="pointer-events:none">' +
      crest + '<span class="gg-ti-chip-name">' + esc(name || "فريق") + '</span></button>';
  }

  function openTeam(friend) {
    if (!friend) return;
    stopChatPolling();
    state.chat = null;
    state.team = friend;
    if (typeof _origPush === "function") _origPush(() => openTeam(friend), "ggf-team-" + friend.user_id);
    renderTeam();
  }

  function renderTeam() {
    var app = appEl();
    var friend = state.team;
    if (!app || !friend) return;
    app.innerHTML = teamHTML(friend);
    bindTeam(friend);
  }

  function teamHTML(friend) {
    var team = friend.team || {};
    var club = clubFor(team);
    var ovr = overallOf(club, team);
    var on = onlineOf(friend.seen_at);
    var coachObj = null;
    try {
      if (club.coach && typeof COACHES !== "undefined") {
        for (var i = 0; i < COACHES.length; i++) if (COACHES[i].n === club.coach) { coachObj = COACHES[i]; break; }
      }
    } catch (e) { coachObj = null; }

    var coachHTML = coachObj
      ? '<span class="btn g sm ggf-ro" aria-label="مدرب ' + esc(coachObj.n) + '">' + esc(coachObj.n) + '</span>'
      : "";

    var overlay =
      '<div class="squad-topline">' +
        '<button class="squad-back" id="ggf-team-back" type="button" aria-label="رجوع" title="رجوع">‹</button>' +
        '<div class="squad-overall" title="' + esc(ovr.details) + '" aria-label="التقييم الكلي OVR: ' + esc(ovr.ovr) + '"><b>' + esc(ovr.ovr) + '</b><span>OVR</span></div>' +
        (identityChip(team) || '<span aria-hidden="true"></span>') +
      '</div>' +
      '<div class="squad-substrip">' +
        '<span class="ggf-who"><span class="ggf-dot' + (on ? " on" : "") + '"></span>' +
        '<span dir="ltr">@' + esc(friend.username) + '</span>' +
        (friend.player_id ? '<span class="ggf-pid" dir="ltr">' + esc(friend.player_id) + '</span>' : '') +
        '<span class="ggf-who-t">' + esc(presenceText(on, friend.seen_at)) + '</span></span>' +
        '<span class="btn g sm ggf-ro" aria-disabled="true">الخطة · <span dir="ltr">' + esc(club.formation) + '</span></span>' +
      '</div>' +
      '<div class="squad-pitch-actions">' +
        coachHTML +
        '<button class="btn g sm" id="ggf-team-chat" type="button">شات</button>' +
        '<button class="btn g sm" id="ggf-team-chal" type="button">تحديه في ماتش</button>' +
        '<button class="btn g sm" id="ggf-team-del" type="button">شيله</button>' +
      '</div>';

    var pitch = "";
    try {
      if (typeof squadPitchHTML === "function") pitch = squadPitchHTML(club, overlay);
    } catch (e) { pitch = ""; }
    if (pitch) return '<div class="squad-screen ggf-team">' + pitch + '</div>';

    /* لو النسخة القديمة مفيهاش ملعب، نعرض الأسماء */
    var names = club.starters.filter(Boolean).map(function (n) { return '<span class="ggf-chip">' + esc(n) + '</span>'; }).join("");
    return '<main class="ggf-wrap">' +
      '<header class="hdr"><div class="l"><span class="pos" dir="ltr">@' + esc(friend.username) + '</span></div>' +
      '<button class="btn g sm" id="ggf-team-back">رجوع</button></header>' +
      '<div class="ggf-card"><div class="ggf-sub">' + esc([team.name, club.formation, "OVR " + ovr.ovr].filter(Boolean).join(" · ")) + '</div>' +
      '<div class="ggf-xi">' + (names || '<span class="ggf-sub">لسه مفيش فريق</span>') + '</div></div></main>';
  }

  function bindTeam(friend) {
    var back = document.getElementById("ggf-team-back");
    if (back) back.onclick = function () { state.team = null; return navBack(screenFriends); };
    var chat = document.getElementById("ggf-team-chat");
    if (chat) chat.onclick = function () { state.chatFrom = "team"; openChat(friend); };
    var chal = document.getElementById("ggf-team-chal");
    if (chal) chal.onclick = function () { chooseChallenge(friend); };
    var del = document.getElementById("ggf-team-del");
    if (del) del.onclick = function () { removeFriend(friend); };
  }

  /* قايمة التحدي (من غير ديفيجن): دريفت الكروت · تحديات · مود المدرب · تشكيلتي */
  function chooseChallenge(friend) {
    closeSheet();
    sheetButtons(friend, "تحدي <span dir=\"ltr\">@" + esc(friend.username) + "</span>",
      "اختار نوع الماتش. صاحبك هيجيله بوب قبول أو رفض.", [
        { label: "دريفت الكروت", go: function () { draftModesSheet(friend); } },
        { label: "تحديات", go: function () { infoSheet(friend); } },
        { label: "مود المدرب", go: function () { clubOnlyChallenge(friend, "coach", "وضع المدرب"); } },
        { label: "تشكيلتي", go: function () { clubOnlyChallenge(friend, "club", "ماتش بتشكيلتي"); } }
      ]);
  }

  /* دريفت الكروت: اختيارين بس — كروت مخفية أو اختار لاعب */
  function draftModesSheet(friend) {
    sheetButtons(friend, "دريفت الكروت", "اختار نوع الدريفت اللي هتحدى بيه صاحبك.", [
      { label: "كروت مخفية", go: function () { challenge(friend, "draft", { draftMode: "hidden" }); } },
      { label: "اختار لاعب", go: function () { challenge(friend, "draft", { draftMode: "choice" }); } }
    ]);
  }

  /* تحديات: مين اللاعب حاليًا، والباقي لما يتعمل */
  function infoSheet(friend) {
    sheetButtons(friend, "تحديات", "اختار التحدي اللي هتبعته لصاحبك.", [
      { label: "مين اللاعب؟", go: function () { challenge(friend, "guess"); } }
    ]);
  }

  /* مود المدرب وتشكيلتي محتاجين تشكيلة محفوظة عنده */
  function clubOnlyChallenge(friend, gameType, label) {
    if (!hasClub()) { toastSafe("محتاج تشكيلة الأول عشان تلعب " + label); return; }
    challenge(friend, gameType);
  }

  /* شيت أزرار عام: كل زرار بيفتح حاجة، وآخر زرار بيرجع للقايمة اللي فوقه */
  function sheetButtons(friend, title, sub, entries) {
    closeSheet();
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay ggf-top";
    overlay.setAttribute("data-ggf-sheet", "");
    var html = '<div class="pick-dialog"><div class="ggf-sheet">' +
      '<div class="ggf-nm">' + title + '</div>' +
      '<div class="ggf-sub">' + esc(sub) + '</div>';
    for (var i = 0; i < entries.length; i++) {
      html += '<button class="ggf-btn' + (i ? " g" : "") + '" type="button" data-i="' + i + '">' + esc(entries[i].label) + '</button>';
    }
    html += '<button class="ggf-btn g" type="button" data-back="1">رجوع</button>' +
      '</div></div>';
    overlay.innerHTML = html;
    overlay.addEventListener("click", function (e) { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
    Array.prototype.forEach.call(overlay.querySelectorAll("[data-i]"), function (b) {
      b.onclick = function () {
        var entry = entries[Number(b.getAttribute("data-i"))];
        if (!entry) return;
        overlay.remove();
        entry.go();
      };
    });
    var backBtn = overlay.querySelector("[data-back]");
    if (backBtn) backBtn.onclick = function () { overlay.remove(); chooseChallenge(friend); };
  }

  /* ---------- الشات ---------- */
  function stopChatPolling() {
    if (state.chatTimer) { clearInterval(state.chatTimer); state.chatTimer = null; }
  }

  /* بنسيب الشات لما ندخل ماتش: كلاسات ggf-chat-open بتقفل تمرير الصفحة،
     فلو فضلت الشاشة الجديدة (الماتش) مش هتتحرك */
  function leaveChatForMatch() {
    stopChatPolling();
    state.chat = null;
    state.chatFrom = "";
    try {
      document.documentElement.classList.remove("ggf-chat-open");
      document.body.classList.remove("ggf-chat-open");
    } catch (e) { }
  }

  function openChat(friend) {
    if (!friend) return;
    stopChatPolling();
    state.chat = friend;
    state.messages = [];
    state.lastId = 0;
    if (typeof _origPush === "function") _origPush(() => openChat(friend), "ggf-chat-" + friend.user_id);
    renderChat();
    refreshChat(true);
    state.chatTimer = setInterval(function () {
      if (document.hidden) return;
      refreshChat(false);
    }, POLL_MS);
  }

  function chatHeader(friend) {
    var on = onlineOf(friend.seen_at);
    return '<header class="hdr">' +
      '<div class="l"><span class="pos" dir="ltr" style="display:inline">@' + esc(friend.username) + '</span>' +
      '<span class="ggf-sub" style="display:block"><span class="ggf-dot' + (on ? " on" : "") + '" style="display:inline-block;vertical-align:middle;margin-inline-end:6px"></span>' +
      esc(presenceText(on, friend.seen_at)) + '</span></div>' +
      '<div style="display:flex;gap:8px">' +
      '<button class="btn g sm" id="ggf-chal">تحدي</button>' +
      '<button class="btn g sm" id="ggf-back">رجوع</button>' +
      '</div></header>';
  }

  function renderChat() {
    var app = appEl();
    var friend = state.chat;
    if (!app || !friend) return;
    document.documentElement.classList.add("ggf-chat-open");
    document.body.classList.add("ggf-chat-open");
    app.innerHTML = '<main class="ggf-wrap ggf-chat ggf-chat-screen">' + chatHeader(friend) +
      '<div class="ggf-sub" style="white-space:normal;text-align:center;padding:6px 12px 0">الرسايل بتتحفظ ' + MSG_TTL_DAYS + ' أيام وبعدها بتتمسح</div>' +
      '<div class="ggf-msgs" id="ggf-msgs"></div>' +
      '<div class="ggf-send">' +
      '<input class="ggf-input" id="ggf-text" placeholder="اكتب رسالة" maxlength="400">' +
      '<button class="ggf-btn" id="ggf-send">إرسال</button>' +
      '</div></main>';
    document.getElementById("ggf-back").onclick = function () {
      stopChatPolling();
      state.chat = null;
      document.documentElement.classList.remove("ggf-chat-open");
      document.body.classList.remove("ggf-chat-open");
      /* الرجوع بيرجع للصفحة اللي فتحت الشات: فريق صاحبك أو قايمة الأصدقاء */
      const fromTeam = state.chatFrom === "team" && state.team;
      state.chatFrom = "";
      navBack(fromTeam ? renderTeam : screenFriends);
      loadUnread().then(function () { if (!state.chat && !state.team) renderFriends(); });
    };
    document.getElementById("ggf-chal").onclick = function () { chooseChallenge(friend); };
    var send = document.getElementById("ggf-send");
    send.onclick = sendChatText;
    document.getElementById("ggf-text").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); sendChatText(); }
    });
    paintMessages();
  }

  function sendChatText() {
    var friend = state.chat;
    var input = document.getElementById("ggf-text");
    if (!friend || !input) return;
    var text = String(input.value || "").trim();
    if (!text) return;
    input.value = "";
    sendMessage(friend, "text", text).then(function () {
      return refreshChat(false);
    }).catch(function (err) {
      toastSafe(errorText(err));
      input.value = text;
    });
  }

  function refreshChat(first) {
    var friend = state.chat;
    if (!friend) return;
    loadMessages(friend).then(function (rows) {
      if (state.chat !== friend) return;
      var last = rows.length ? Number(rows[rows.length - 1].id) : state.lastId;
      state.messages = rows;
      if (last > state.lastId) {
        state.lastId = last;
        setMark(friend.user_id, last);
        /* اللي اتقرا ميتعدش جديد: العداد بيتشال في نفس اللحظة مش بعد 30 ثانية */
        if (state.unread[friend.user_id]) {
          delete state.unread[friend.user_id];
        }
        paintBadge();
      }
      if (first) paintMessages(); else paintMessages(true);
    }).catch(function (err) {
      if (first) {
        var box = document.getElementById("ggf-msgs");
        if (box) box.innerHTML = '<div class="ggf-empty">' + esc(errorText(err)) + '</div>';
      }
    });
  }

  function bubble(m) {
    var mine = m.from_id === myId();
    var time = "";
    try {
      time = new Date(m.created_at).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
    } catch (e) { time = ""; }
    var content = "";
    if (m.kind === "invite") {
      var data = null;
      try { data = JSON.parse(m.body); } catch (e) { data = null; }
      if (data && data.g === "season") {
        /* دعوة دوري (مش تحدّي لعب): اسم الدوري + كود اللوبي + زرار «انضم» */
        content = '<div class="ggf-invite"><b>دعوة دوري · ' + esc(data.name || "") + '</b>' +
          '<span class="ggf-season-code" dir="ltr">' + esc(data.code || "") + '</span>' +
          (mine
            ? '<span class="ggf-sub">مستني صاحبك ينضم</span>'
            : '<button class="ggf-btn sm" data-season="' + esc(data.code || "") + '">انضم</button>') +
          '</div>';
      } else {
      var fresh = data && data.ts && (Date.now() - Number(data.ts) < INVITE_MS);
      var label = inviteLabel(data && data.game);
      if (data && (data.t === "no" || data.t === "yes" || data.t === "busy")) {
        var note = data.t === "no" ? "رفض الدعوة" : data.t === "yes" ? "قبل الدعوة" : "كان في ماتش";
        content = '<div class="ggf-invite"><span class="ggf-sub">' + esc(note) + '</span></div>';
      } else {
        content = '<div class="ggf-invite"><b>دعوة ' + esc(label) + '</b>' +
          (fresh && !mine ? '<button class="ggf-btn sm" data-join="' + esc(m.id) + '">انضم</button>' : '<span class="ggf-sub">' + (mine ? "مستني صاحبك ينضم" : "الدعوة انتهت") + '</span>') +
          '</div>';
      }
      }
    } else {
      content = esc(m.body);
    }
    return '<div class="ggf-message-row ' + (mine ? "me" : "them") + '">' +
      '<div class="ggf-bubble">' + content + '</div>' +
      (time ? '<span class="ggf-message-time">' + esc(time) + '</span>' : '') +
      '</div>';
  }

  function paintMessages(scroll) {
    var box = document.getElementById("ggf-msgs");
    if (!box) return;
    var msgs = state.messages || [];
    var keepAtBottom = !scroll || (box.scrollHeight - box.scrollTop - box.clientHeight < 90);
    box.innerHTML = msgs.length
      ? msgs.map(bubble).join("")
      : '<div class="ggf-empty">ابدأ الكلام. لو عايز تتحداه، اضغط "تحدي" فوق.</div>';
    Array.prototype.forEach.call(box.querySelectorAll("[data-join]"), function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-join");
        var m = null;
        for (var i = 0; i < msgs.length; i++) if (String(msgs[i].id) === String(id)) m = msgs[i];
        if (m) joinInvite(state.chat, m.body);
      };
    });
    Array.prototype.forEach.call(box.querySelectorAll("[data-season]"), function (b) {
      b.onclick = function () {
        var code = b.getAttribute("data-season");
        /* بنقفل الشات الأول: كلاسات ggf-chat-open بتقفل تمرير الصفحة،
           فلو فتحنا شاشة الدوري وراه مش هتتحرك */
        leaveChatForMatch();
        if (window.ggSeason && typeof window.ggSeason.joinByCode === "function") window.ggSeason.joinByCode(code);
        else toastSafe("شاشة الدوري مش متاحة");
      };
    });
    if (keepAtBottom) box.scrollTop = box.scrollHeight;
  }

  /* ---------- التشغيل ---------- */
  function boot() {
    injectStyle();
    injectHomeButton();
    try {
      var app = appEl();
      if (app && window.MutationObserver) {
        new MutationObserver(function () { injectHomeButton(); }).observe(app, { childList: true });
      }
    } catch (e) { }
    var s = session();
    if (s) { heartbeat(); loadUnread(); }
    if (!state.pendingInvite) state.pendingInvite = readPending();
    if (!state.heartbeat) {
      state.heartbeat = setInterval(function () {
        if (document.hidden) return;
        if (!session()) return;
        heartbeat();
        loadUnread();
      }, HEARTBEAT_MS);
    }
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && session()) { heartbeat(); loadUnread(); pollInvites(); }
    });
    /* قفل اللعبة = أوفلاين على طول */
    window.addEventListener("pagehide", goOffline);
    window.addEventListener("beforeunload", goOffline);
    if (!state.inviteTimer) {
      state.inviteTimer = setInterval(function () {
        if (document.hidden) return;
        if (!session()) return;
        pollInvites();
      }, INVITE_POLL_MS);
    }
  }


  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
