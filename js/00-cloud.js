/* ================= GG CLOUD ACCOUNTS · js/00-cloud.js ================= */
/* حسابات اللعبة: تسجيل باسم مستخدم + باسورد، وحفظ التقدم على Supabase.
   الملف ده بيتحمّل الأول قبل أي ملف تاني، ومش بيغيّر أي حاجة في اللعبة نفسها:
   لو مفيش إنترنت أو مفيش تسجيل دخول، اللعبة بتشتغل عادي زي ما هي. */
(function () {
  "use strict";

  /* ---------- إعدادات المشروع (مش أسرار) ---------- */
  var CFG = {
    url: "https://mprpjjfqmhfxrpgrsqai.supabase.co",
    key: "sb_publishable_5p3wbH0gcfU8qXVwETOlDw_AHzqhegH",
    /* كل الحسابات بتسجل وتدخل بإيميلها الحقيقي. */
    domain: "32frit.github.io",
    table: "gg_profiles"
  };

  var SESSION_KEY = "ggcloud_session_v1";   /* مش بيبدأ بـ gg_ فزرار "مسح البيانات" مابيمسحوش */
  var META_KEY = "ggcloud_meta_v1";
  var DEVICE_KEY = "ggcloud_device_v1";
  var LAST_USER_KEY = "ggcloud_last_user_v1";   /* آخر إيميل/اسم دخل، عشان شاشة الدخول تملّيه لوحدها */
  var SKIP = {
    "ggcloud_session_v1": 1, "ggcloud_meta_v1": 1, "ggcloud_device_v1": 1,
    "gg_asset_hashes_v1": 1, "gg_assets_v1": 1,
    "gg_wallet_v1": 1,   /* رصيد الحساب مصدره محفظة السيرفر، مش مزامنة LocalStorage */
    /* النسخة الاحتياطية للجهاز: لو دخلت المزامنة بتتمسح فورًا بعد ما تتكتب
       (applyData بيمسح أي مفتاح gg_ مش في نسخة السحابة) وبتتضخم جوّه نفسها. */
    "gg_device_backup_v1": 1
  };
  var LOCK_KEY = "ggcloud_refresh_lock_v1";   /* عشان تابين مايجدّدوش بنفس التوكن في نفس اللحظة */
  var POLL_MS = 4000;
  var PUSH_DELAY = 1200;
  var MAX_BYTES = 600000;

  var state = {
    session: null,
    ready: false,       /* true بعد أول مزامنة ناجحة مع السحابة */
    busy: false,        /* عملية سحب/مقارنة شغالة */
    syncing: false,     /* رفع شغال */
    refreshing: null,   /* وعد تجديد الجلسة الشغال (عشان مايتعملش مرتين) */
    paused: false,      /* بنكتب بيانات السحابة على الجهاز */
    pushedSig: "",
    timer: null,
    pushTimer: null,
    lastError: "",
    lastSyncAt: 0,
    account: null,        /* {username, player_id, email} */
    accountTried: false,
    needsRelogin: false,   /* الجلسة بقت ميتة (توكن اتلغى) — بنحاول لوحدنا وبنعرض "دخول تاني" */
    deadSince: 0,
    retryTimer: null,      /* محاولة إنقاذ بطيئة بعد ما الجلسة تموت */
    retryDelay: 0,
    lockId: Math.random().toString(36).slice(2) + Date.now().toString(36)   /* قفل تجديد مشترك بين التابات */
  };

  /* ---------- أدوات صغيرة ---------- */
  function readJSON(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key) || "null"); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function isGameKey(k) { return !!k && k.indexOf("gg_") === 0 && !SKIP[k]; }
  function allKeys() {
    var keys = [];
    try { for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)); } catch (e) { }
    return keys;
  }
  function snapshot() {
    var out = {};
    allKeys().forEach(function (k) {
      if (!isGameKey(k)) return;
      try {
        var raw = localStorage.getItem(k);
        if (k === "gg_guest_progress_v1" && raw) {
          /* نرحّل سجل اللعب والتشكيلة، لكن رصيد الضيف قابل للتعديل من الجهاز
             فلا يتحولش لرصيد حساب موثوق. */
          var progress = JSON.parse(raw);
          if (progress && typeof progress === "object" && !Array.isArray(progress)) {
            delete progress.coins;
            raw = JSON.stringify(progress);
          }
        }
        out[k] = raw;
      } catch (e) { }
    });
    return out;
  }
  function sigOf(data) {
    var keys = Object.keys(data || {}).sort(), h = 2166136261;
    for (var i = 0; i < keys.length; i++) {
      var s = keys[i] + "\u0001" + data[keys[i]] + "\u0002";
      for (var j = 0; j < s.length; j++) { h ^= s.charCodeAt(j); h = (h * 16777619) >>> 0; }
    }
    return keys.length + ":" + h.toString(36);
  }
  function bytesOf(obj) { try { return JSON.stringify(obj).length; } catch (e) { return 0; } }
  function deviceTag() {
    var tag = localStorage.getItem(DEVICE_KEY);
    if (!tag) {
      tag = "d" + Math.random().toString(36).slice(2, 8);
      try { localStorage.setItem(DEVICE_KEY, tag); } catch (e) { }
    }
    return tag;
  }
  function getMeta() { return readJSON(META_KEY, {}); }
  function saveMeta(meta) { writeJSON(META_KEY, meta); }
  function readSession() {
    var s = readJSON(SESSION_KEY, null);
    return s && s.access_token && s.user_id ? s : null;
  }
  function saveSession(s) {
    var meta = getMeta();
    if (meta.accountId && meta.accountId !== s.user_id) {
      /* حساب تاني على نفس الجهاز: ننسى اللي عرفناه عن الحساب القديم */
      delete meta.cloudSeen;
      delete meta.pushedSig;
    }
    meta.accountId = s.user_id;
    saveMeta(meta);
    state.pushedSig = meta.pushedSig || "";
    state.session = s;
    writeJSON(SESSION_KEY, s);
    try {
      if (clubState.booted && clubGameReady()) { clubUseAccount(); clubPull("login").catch(function () { }); }
    } catch (e) { }
    writeJSON(SESSION_KEY, s);
  }
  function clearSession() { state.session = null; state.ready = false; try { localStorage.removeItem(SESSION_KEY); } catch (e) { } notifyName(); }

  /* ---------- اسم اللاعب اللي بيتعرض في الهيدر ----------
     صف الحساب هو الحقيقة، وبعده الاسم المحفوظ في الجلسة. بيرجع "" معناها
     «لسه مش عارفين الاسم»، ومش معناها إن اللاعب ضيف. */
  function accountName() {
    var n = (state.account && state.account.username) || (state.session && state.session.username) || "";
    return String(n).trim();
  }
  /* الجلسة بقت في الذاكرة؟ بنقراها من الجهاز كمان، لأن الشاشة الرئيسية
     بترسم قبل ما boot بتاعنا يشتغل (والـ state لسه فاضي وقتها). */
  function storedSession() { return state.session || readSession(); }
  function hasSession() { var s = storedSession(); return !!(s && s.access_token); }
  var nameSubs = [];
  /* بنبلّغ الشاشة الرئيسية أول ما الاسم يوصل أو يتغير، عشان سطر الهيدر يتحدّث
     مكانه من غير إعادة رسم الصفحة كلها. */
  function notifyName() {
    var n = accountName();
    for (var i = 0; i < nameSubs.length; i++) { try { nameSubs[i](n); } catch (e) { } }
  }
  function onName(fn) {
    if (typeof fn !== "function") return function () { };
    nameSubs.push(fn);
    try { fn(accountName()); } catch (e) { }
    return function () { var i = nameSubs.indexOf(fn); if (i >= 0) nameSubs.splice(i, 1); };
  }
  function appEl() { return document.getElementById("app"); }
  function safeToast(msg) { try { if (typeof toast === "function") toast(msg); } catch (e) { } }

  /* ---------- حالة التقدم: فاضي ولا فيه لعب ---------- */
  function progressEmpty(data) {
    var raw = data && Object.prototype.hasOwnProperty.call(data, "gg_guest_progress_v1")
      ? data["gg_guest_progress_v1"]
      : localStorage.getItem("gg_guest_progress_v1");
    if (!raw) return true;
    try {
      var p = JSON.parse(raw);
      if (!p) return true;
      var played = Number(p.record && p.record.played) || 0;
      var coins = p.coins;
      return !played && !p.club && (coins == null || coins === 9000000);
    } catch (e) { return true; }
  }

  /* ---------- الشبكة ---------- */
  function api(path, opts) {
    opts = opts || {};
    var headers = { "apikey": CFG.key, "Content-Type": "application/json" };
    headers["Authorization"] = "Bearer " + (opts.token || CFG.key);
    if (opts.headers) { for (var k in opts.headers) if (opts.headers.hasOwnProperty(k)) headers[k] = opts.headers[k]; }
    var init = { method: opts.method || "GET", headers: headers, cache: "no-store" };
    if (opts.body !== undefined && opts.body !== null) init.body = JSON.stringify(opts.body);
    if (opts.keepalive) init.keepalive = true;
    return fetch(CFG.url + path, init).then(function (res) {
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
        if (!res.ok) {
          var err = new Error((json && (json.msg || json.message || json.error_description || json.error)) || ("HTTP " + res.status));
          err.status = res.status;
          err.code = (json && (json.error_code || json.code || json.error)) || "";
          err.payload = json;
          throw err;
        }
        return json;
      });
    });
  }


  function sessionFrom(json, username) {
    if (!json || !json.access_token) return null;
    return {
      access_token: json.access_token,
      refresh_token: json.refresh_token,
      expires_at: Date.now() + ((json.expires_in || 3600) * 1000) - 60000,
      user_id: (json.user && json.user.id) || "",
      username: username || (state.session && state.session.username) || ""
    };
  }

  function isEmail(v) {
    return /^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(String(v || "").trim());
  }

  /* الحساب الجديد: سوبابيز بتاخد الإيميل الحقيقي، فالدخول بعد كده بالإيميل.
     اسم المستخدم بيتخزن في صف الحساب ومش بيتكرر (وبيتحجز قبل إنشاء الحساب). */
  function signUp(username, email, password) {
    var mail = String(email || "").trim().toLowerCase();
    if (!isEmail(mail)) { var e0 = new Error("bad_email"); e0.code = "bad_email"; return Promise.reject(e0); }
    return api("/rest/v1/rpc/gg_email_available", { method: "POST", body: { p_email: mail } })
      .then(function (free) {
        if (free === false) { var e1 = new Error("email_taken"); e1.code = "email_taken"; throw e1; }
        return api("/rest/v1/rpc/gg_username_available", { method: "POST", body: { p_username: username } });
      })
      .then(function (free) {
        if (free === false) { var e2 = new Error("username_taken"); e2.code = "username_taken"; throw e2; }
        return api("/auth/v1/signup", {
          method: "POST",
          body: { email: mail, password: password, data: { username: username } }
        });
      })
      .then(function (json) {
        var s = sessionFrom(json, username);
        if (!s) { var e = new Error("no_session"); e.code = "no_session"; throw e; }
        return claimAccount(s, username, mail).then(function () {
          try { if (localStorage.getItem(INSTALL_SEEN_KEY) !== "1") localStorage.setItem(INSTALL_PENDING_KEY, "1"); } catch (e) { }
          setTimeout(maybeShowInstallGuide, 2500);
          return s;
        }, function (err) {
          /* الاسم اتاخد في نفس اللحظة: بنقفل الجلسة عشان مايفضلش حساب من غير ملف */
          if (String((err && err.code) || "") === "username_taken") {
            try { api("/auth/v1/logout", { method: "POST", token: s.access_token }); } catch (e3) { }
            clearSession();
          }
          throw err;
        });
      });
  }

  /* بيثبّت صف الحساب: اسم + إيميل + ID. وبيعمل ID لأي حساب قديم لسه ماعندوش. */
  function claimAccount(session, username, email) {
    if (!session || !session.access_token) return Promise.resolve(null);
    return api("/rest/v1/rpc/gg_claim_account", {
      method: "POST",
      token: session.access_token,
      body: { p_username: username || null, p_email: email || null }
    }).then(function (res) {
      var row = Array.isArray(res) ? res[0] : res;
      if (row && row.player_id) {
        state.account = { username: row.username || "", player_id: row.player_id, email: row.email || "" };
        state.accountTried = true;
        notifyName();
      }
      return row;
    });
  }

  /* مرة واحدة كل جلسة: نتأكد إن الحساب عنده صف و ID.
     بنستخدم الاسم اللي على السيرفر لو موجود، عشان جهاز تاني مايرجّعش الاسم القديم. */
  function ensureAccount() {
    var s = state.session;
    if (!s || !s.access_token || state.accountTried) return Promise.resolve();
    state.accountTried = true;
    if (state.account && state.account.player_id) return Promise.resolve();
    var name = (state.account && state.account.username) || s.username || null;
    return claimAccount(s, name, null).catch(function () { });
  }

  function loadAccount() {
    var s = state.session;
    if (!s || !s.access_token) return Promise.resolve();
    return api("/rest/v1/" + CFG.table + "?user_id=eq." + encodeURIComponent(s.user_id) + "&select=username,player_id,email", { token: s.access_token })
      .then(function (rows) {
        var r = rows && rows[0];
        if (!r) return;
        state.account = { username: r.username || "", player_id: r.player_id || "", email: r.email || "" };
        /* الدخول بالإيميل مش بيرجّع اسم المستخدم، فبناخده من صف الحساب */
        if (r.username && state.session && state.session.username !== r.username) {
          state.session.username = r.username;
          saveSession(state.session);
        }
        notifyName();
      }).catch(function () { });
  }

  function passwordLogin(mail, password) {
    return api("/auth/v1/token?grant_type=password", { method: "POST", body: { email: mail, password: password } })
      .then(function (json) {
        var s = sessionFrom(json, "");
        if (!s) { var e = new Error("no_session"); e.code = "no_session"; throw e; }
        return s;
      });
  }

  /* الدخول بالإيميل والباسورد بس. اسم المستخدم للعرض ومش بيدخل بيه حد. */
  function signIn(identifier, password) {
    var id = String(identifier || "").trim().toLowerCase();
    if (!id || !isEmail(id)) { var e0 = new Error("bad_login"); e0.code = "bad_login"; return Promise.reject(e0); }
    return passwordLogin(id, password);
  }

  function delay(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  /* تاب تاني على نفس الجهاز ممكن يكون جدّد الجلسة: ناخد الجديدة بدل ما نستخدم توكن مستعمل */
  function adoptStored() {
    var stored = readSession();
    if (!stored || !stored.refresh_token) return null;
    if (!state.session) return null;
    if (stored.refresh_token === state.session.refresh_token) return null;
    if (stored.expires_at && state.session.expires_at && stored.expires_at < state.session.expires_at) return null;
    state.session = stored;
    state.needsRelogin = false;
    state.deadSince = 0;
    state.retryDelay = 0;
    state.lastError = "";
    paintBadge("ok");
    return stored;
  }

  function readLock() {
    try { return JSON.parse(localStorage.getItem(LOCK_KEY) || "null"); } catch (e) { return null; }
  }
  function takeLock() {
    try { localStorage.setItem(LOCK_KEY, JSON.stringify({ id: state.lockId, ts: Date.now() })); } catch (e) { }
  }
  /* القفل ده هو اللي بيمنع تابين (أو PWA + تاب) يجدّدوا بنفس الـrefresh token في
     نفس اللحظة: سوبابيز بتدوّر التوكن، والتوكن المستعمل مرتين بيفصل العيلة كلها
     (invalid_grant) واللاعب يلاقي نفسه بره الحساب. setItem لوحده مش كفاية:
     الاتنين بيقروا "مفيش قفل" في نفس التيك، فبنتأكد بعد الكتابة إن القفل بتاعنا. */
  function lockIsMine() {
    var l = readLock();
    return !!(l && l.id === state.lockId);
  }
  function dropLock() {
    try {
      var l = readLock();
      if (!l || l.id === state.lockId) localStorage.removeItem(LOCK_KEY);
    } catch (e) { }
  }

  function attemptRefresh(s) {
    return api("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh_token } })
      .then(function (json) {
        var next = sessionFrom(json, s.username);
        if (!next) { var e = new Error("refresh_failed"); e.code = "refresh_failed"; throw e; }
        if (!next.user_id) next.user_id = s.user_id;
        saveSession(next);
        return next;
      });
  }

  /* تجديد الجلسة: بيجرّب بسرعة قبل ما يستسلم.
     مهم: سوبابيز بتقبل نفس التوكن القديم لمدة ~10 ثواني بعد التدوير،
     فلو الرد ضاع في الشبكة والتوكن اتجدّد على السيرفر، المحاولة السريعة بتنقذ الجلسة. */
  function refreshSession() {
    if (state.refreshing) return state.refreshing;
    var adopted = adoptStored();
    if (adopted) return Promise.resolve(adopted);
    var s = state.session;
    if (!s || !s.refresh_token) return Promise.reject(new Error("no_session"));

    state.refreshing = (function () {
      var attempt = 0;
      function go() {
        attempt++;
        var cur = state.session || s;
        var lock = readLock();
        var busyOther = !!(lock && lock.id !== state.lockId && (Date.now() - (lock.ts || 0)) < 7000);
        return (busyOther ? delay(1300) : Promise.resolve()).then(function () {
          var other = adoptStored();
          if (other) return other;
          takeLock();
          if (!lockIsMine()) {
            /* تاب تاني سبقنا بنفس اللحظة: نستنى يخلص ونجيب التوكن اللي هو جدّده */
            return delay(900).then(function () {
              var third = adoptStored();
              if (third) return third;
              if (attempt < 3) return go();
              throw new Error("refresh_busy");
            });
          }
          return attemptRefresh(cur).then(function (next) { dropLock(); return next; }, function (err) {
            dropLock();
            var other2 = adoptStored();          /* تاب تاني جدّد في نفس اللحظة */
            if (other2) return other2;
            if (isDeadSession(err)) {
              /* ممكن التوكن اتستخدم قبل لحظة في تاب تاني: محاولة تانية واحدة */
              if (attempt < 2) return delay(450).then(go);
              throw err;
            }
            /* مشكلة نت أو سيرفر: نجرّب تاني بسرعة (جوه الـ10 ثواني) */
            if (attempt < 4) return delay([900, 1800, 3000][attempt - 1] || 3000).then(go);
            throw err;
          });
        });
      }
      return go().then(function (next) {
        state.refreshing = null;
        state.needsRelogin = false;
        state.deadSince = 0;
        state.retryDelay = 0;
        state.lastError = "";
        state.ready = true;
        paintBadge("ok");
        return next;
      }, function (err) {
        state.refreshing = null;
        if (isDeadSession(err)) markNeedsRelogin(err);
        else { state.lastError = authErrorText(err); paintBadge("bad"); }
        throw err;
      });
  
  /* ---------- مزامنة كروت الجهاز مرة واحدة (18 ديسمبر 2026) ----------
     السيرفر هو المرجع. المزامنة بترفع قايمة الكروت اللي على الجهاز مرة واحدة بس،
     بعد ما تحفظ نسخة منها كملف على الجهاز، والدالة على السيرفر بتتحقق من كل id
     في كتالوج الكروت قبل ما تضيفه. */
  var INV_SYNC_KEY = "gg_inv_sync_done_v2";
  var INV_BACKUP_KEY = "gg_inv_backup_done_v1";
  function localCardMap() {
    var out = {};
    ["gg_owned_cards_v1", "gg_club_store_v1"].forEach(function (k) {
      var v = null;
      try { v = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { v = null; }
      if (!v) return;
      var arr = Array.isArray(v) ? v : (Array.isArray(v.cards) ? v.cards : Object.keys(v || {}));
      arr.forEach(function (id) { if (typeof id === "string" && id) out[id] = (out[id] || 0) + 1; });
    });
    return out;
  }
  function backupCards(map) {
    try {
      var blob = new Blob([JSON.stringify({ at: new Date().toISOString(), cards: map }, null, 1)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "gg-cards-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) { } }, 4000);
    } catch (e) { }
  }
  var invSyncBusy = false;
  function runInventorySync() {
    var s = state.session;
    if (invSyncBusy || !s || !s.access_token) return;
    try { if (localStorage.getItem(INV_SYNC_KEY) === "1") return; } catch (e) { }
    var map = localCardMap(), n = Object.keys(map).length;
    if (!n) return;
    invSyncBusy = true;
    try { console.log("[gg] inventory sync: uploading", n, "cards"); } catch (e) { }
    try { if (localStorage.getItem(INV_BACKUP_KEY) !== "1") { backupCards(map); localStorage.setItem(INV_BACKUP_KEY, "1"); } } catch (e) { }
    api("/rest/v1/rpc/gg_inventory_sync", { method: "POST", body: { p_items: map }, token: s.access_token })
      .then(function (r) {
        invSyncBusy = false;
        try { localStorage.setItem(INV_SYNC_KEY, "1"); } catch (e) { }
        console.log("[gg] inventory sync done:", r);
      })
      .catch(function (e) {
        invSyncBusy = false;
        console.warn("[gg] inventory sync failed:", e && e.message);
      });
  }
  (function invSyncWatch() {
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      runInventorySync();
      var done = false;
      try { done = localStorage.getItem(INV_SYNC_KEY) === "1"; } catch (e) { }
      if (done || tries >= 5) clearInterval(t);
    }, 4000);
  })();
  })();
    return state.refreshing;
  }

  function ensureToken() {
    var s = state.session;
    if (!s) return Promise.reject(new Error("no_session"));
    if (state.needsRelogin) { var e = new Error("needs_relogin"); e.code = "needs_relogin"; return Promise.reject(e); }
    if (s.expires_at && s.expires_at > Date.now() + 30000) return Promise.resolve(s);
    return refreshSession();
  }

  function fetchProfile() {
    return ensureToken().then(function (s) {
      return api("/rest/v1/" + CFG.table + "?user_id=eq." + encodeURIComponent(s.user_id) +
        "&select=user_id,username,data,updated_at", { token: s.access_token });
    }).then(function (rows) { return Array.isArray(rows) && rows[0] ? rows[0] : null; });
  }

  function saveProfile(data, keepalive) {
    return ensureToken().then(function (s) {
      return api("/rest/v1/" + CFG.table, {
        method: "POST",
        token: s.access_token,
        keepalive: !!keepalive,
        headers: { "Prefer": "resolution=merge-duplicates,return=representation" },
        body: [{
          user_id: s.user_id,
          /* الاسم من صف الحساب (اللي على السيرفر) مش من الجلسة،
             عشان جهاز قديم مايرجّعش الاسم القديم بعد ما اللاعب يغيّره من جهاز تاني. */
          username: (state.account && state.account.username) || s.username || "",
          username_lower: String((state.account && state.account.username) || s.username || "").toLowerCase(),
          data: data,
          device: deviceTag()
        }]
      });
    }).then(function (rows) { return Array.isArray(rows) && rows[0] ? rows[0] : null; });
  }

  /* ---------- كتابة بيانات السحابة على الجهاز ---------- */
  function applyData(data) {
    /* نسخة محلية احتياطية قبل ما نكتب فوق حالة الجهاز */
    try {
      var localSnap = snapshot();
      if (localSnap && Object.keys(localSnap).length) {
        localStorage.setItem("gg_device_backup_v1", JSON.stringify({ at: new Date().toISOString(), data: localSnap }));
      }
    } catch (e) { }
    state.paused = true;
    try {
      allKeys().forEach(function (k) {
        if (isGameKey(k) && !Object.prototype.hasOwnProperty.call(data, k)) localStorage.removeItem(k);
      });
      Object.keys(data).forEach(function (k) {
        if (typeof data[k] !== "string" || k === "gg_wallet_v1") return;
        if (k === "gg_guest_progress_v1") {
          try {
            var incoming = JSON.parse(data[k]);
            var current = JSON.parse(localStorage.getItem(k) || "null");
            if (incoming && typeof incoming === "object" && !Array.isArray(incoming)) {
              /* رصيد الحساب لا يأتي من نسخة Cloud قديمة أو من جهاز آخر. */
              if (current && Object.prototype.hasOwnProperty.call(current, "coins")) incoming.coins = current.coins;
              else delete incoming.coins;
              /* نسخة سحابة ناديها ناقص أو فاضي (نسخة قديمة/بايظة) مايمسحش نادي الجهاز:
                 بنكمّل بنادي الجهاز والسحب اللي بعده بيرجّعه للسيرفر. */
              var inClub = incoming.club, curClub = current && current.club;
              var inClubEmpty = !inClub || typeof inClub !== "object" || !clubAnyRef(inClub.starters);
              if (inClubEmpty && curClub && typeof curClub === "object" && clubAnyRef(curClub.starters)) {
                incoming.club = curClub;
              }
              localStorage.setItem(k, JSON.stringify(incoming));
              return;
            }
          } catch (e) { }
        }
        localStorage.setItem(k, data[k]);
      });
    } finally { state.paused = false; }
  }

  /* نفس نسخة السحابة دي اتسحبت قبل كده في الجلسة دي؟ (بنقارن التوقيع، مش الوقت:
     لو الجهاز فضل «فاضي» بعد السحب، نافذة زمنية بتخلّي الـreload يرجع كل شوية.) */
  var ADOPT_ONCE_KEY = "gg_cloud_adopt_sig";
  function alreadyAdopted(sig) {
    try { return !!sig && sessionStorage.getItem(ADOPT_ONCE_KEY) === String(sig); } catch (e) { return false; }
  }
  function markAdopted(sig) {
    try { sessionStorage.setItem(ADOPT_ONCE_KEY, String(sig || "")); } catch (e) { }
  }

  function adoptCloud(row, data, opts) {
    applyData(data);
    var meta = getMeta();
    meta.cloudSeen = row.updated_at || new Date().toISOString();
    meta.pushedSig = sigOf(data);
    meta.lastPushAt = Date.now();
    meta.lastError = "";
    delete meta.pendingReset;
    saveMeta(meta);
    state.pushedSig = meta.pushedSig;
    state.lastSyncAt = Date.now();
    state.ready = true;
    paintBadge("ok");
    /* لو التقدم المحلي لسه «فاضي» بعد السحب (زي حساب من غير gg_guest_progress_v1)،
       أي reload هنا بيرجّع نفس الحالة ويلف على نفسه للأبد. بنسحب مرة واحدة في الجلسة
       والبيانات بتتطبق فوق خلاص — من غير reload تاني. */
    var adoptedSig = sigOf(data);
    if (alreadyAdopted(adoptedSig)) return;
    markAdopted(adoptedSig);
    /* أي تغيير محلي بيترمي لازم اللاعب يعرف: لو الرفع اتمنع (pushBlocked) أو
       السحب سبق الرفع وفيه تغيير على الجهاز لسه ماتحفظش (opts.dropped). */
    var dropped = state.pushBlocked || !!(opts && opts.dropped);
    state.pushBlocked = false;
    if (dropped) {
      safeToast("في نسخة أحدث من حسابك على السيرفر، فالتغيير ده ماتحفظش");
    } else {
      safeToast("تم تنزيل تقدم الحساب");
    }
    setTimeout(function () { location.reload(); }, 400);
  }

  /* ---------- الرفع ---------- */
  /* ---------- حماية من الكتابة فوق نسخة أحدث (فقدان بيانات) ---------- */
  var PROTECTED_KEYS = ["gg_guest_progress_v1"];

  /* بيملا الحقول الناقصة في نسخة الجهاز من نسخة السحابة بدل ما يمسحها */
  function mergeProtected(localData, cloudData) {
    if (!cloudData || typeof cloudData !== "object") return localData;
    var out = localData;
    PROTECTED_KEYS.forEach(function (k) {
      var lv = out[k], cv = cloudData[k];
      if (cv === undefined) return;
      if (lv === undefined || lv === null || lv === "") { out[k] = cv; return; }
      var lo, co;
      try { lo = typeof lv === "string" ? JSON.parse(lv) : lv; } catch (e) { return; }
      try { co = typeof cv === "string" ? JSON.parse(cv) : cv; } catch (e) { return; }
      if (!lo || !co || typeof lo !== "object" || typeof co !== "object") return;
      var lc = lo.club, cc = co.club;
      /* الجهاز مالوش نادي خالص (مسح بيانات/جهاز جديد) والسيرفر عنده: ناخد نادي السيرفر
         بدل ما نرفع null فوق نسخة فيها تشكيلة ومدرب. */
      if (cc && typeof cc === "object" && (!lc || typeof lc !== "object")) {
        lo.club = cc;
        lc = cc;
      }
      if (lc && cc && typeof lc === "object" && typeof cc === "object") {
        ["coaches", "starters", "bench", "formation"].forEach(function (f) {
          var a = lc[f], b = cc[f];
          var aEmpty = a === undefined || a === null || a === "" || (Array.isArray(a) && a.length === 0);
          var bHas = b !== undefined && b !== null && b !== "" && (!Array.isArray(b) || b.length > 0);
          if (aEmpty && bHas) lc[f] = b;
        });
        if (lc.confirmed !== true && cc.confirmed === true) lc.confirmed = true;
      }
      out[k] = (typeof lv === "string") ? JSON.stringify(lo) : lo;
    });
    return out;
  }

  /* نسخة احتياطية للسحابة قبل أي كتابة — لو الجدول مش موجود بنكمّل عادي */
  function backupCloudRow(row) {
    if (!row || !row.data) return Promise.resolve(false);
    return ensureToken().then(function (s) {
      return api("/rest/v1/gg_profile_backups", {
        method: "POST",
        token: s.access_token,
        headers: { "Prefer": "return=minimal" },
        body: [{ user_id: s.user_id, data: row.data, cloud_updated_at: row.updated_at || null }]
      });
    }).then(function () { return true; }).catch(function () { return false; });
  }

  function guardBeforePush(data, opts) {
    return fetchProfile().then(function (row) {
      if (!row) return data;
      var meta = getMeta();
      var seen = meta.cloudSeen ? Date.parse(meta.cloudSeen) : 0;
      var cloudAt = row.updated_at ? Date.parse(row.updated_at) : 0;
      /* السحابة أحدث من آخر نسخة شفناها: مش بنكتب فوقها، بنسيب السحب يحدّث الجهاز */
      if (!opts.force && seen && cloudAt > seen + 1500) return null;
      return backupCloudRow(row).then(function () { return mergeProtected(data, row.data); });
    }).catch(function () { return data; });
  }

  function pushNow(opts) {
    opts = opts || {};
    if (!state.session) return Promise.resolve(false);
    if (state.needsRelogin) return Promise.resolve(false);   /* الجلسة ميتة: منحاولش نرفع كل 4 ثواني */
    if (state.syncing) return Promise.resolve(false);
    if (!state.ready && !opts.force) return Promise.resolve(false);
    var data = snapshot();
    var sig = sigOf(data);
    var meta = getMeta();
    if (!opts.force && sig === state.pushedSig) return Promise.resolve(false);
    /* ممنوع نرفع تقدم فاضي لو الحساب عليه لعب، إلا لو المستخدم طلب مسح الحساب */
    if (!opts.allowEmpty && progressEmpty(data) && meta.pushedSig) return Promise.resolve(false);
    if (bytesOf(data) > MAX_BYTES) {
      state.lastError = "البيانات كبيرة أوي على الرفع";
      paintBadge("bad");
      return Promise.resolve(false);
    }
    state.syncing = true;
    return guardBeforePush(data, opts).then(function (guarded) {
      if (guarded === null) { state.syncing = false; state.pushBlocked = true; state.lastError = "النسخة السحابية أحدث — هنحدّث الجهاز بدل ما نكتب فوقها"; return false; }
      return saveProfile(guarded, opts.keepalive);
    }).then(function (row) {
      if (!row) { state.syncing = false; return false; }
      state.syncing = false;
      state.ready = true;
      state.pushedSig = sig;
      state.lastError = "";
      state.lastSyncAt = Date.now();
      meta.pushedSig = sig;
      meta.cloudSeen = (row && row.updated_at) || new Date().toISOString();
      meta.lastPushAt = Date.now();
      meta.lastError = "";
      saveMeta(meta);
      paintBadge("ok");
      /* لو اللعبة كتبت حاجة وهو بيرفع، نرفعها كمان */
      if (sigOf(snapshot()) !== sig) schedulePush();
      return true;
    }).catch(function (err) {
      state.syncing = false;
      state.lastError = authErrorText(err);
      paintBadge("bad");
      handleAuthError(err);
      return false;
    });
  }

  function schedulePush() {
    if (state.pushTimer) clearTimeout(state.pushTimer);
    state.pushTimer = setTimeout(function () { state.pushTimer = null; pushNow(); }, PUSH_DELAY);
  }

  function tick() {
    if (!state.session || !state.ready || state.paused || state.busy || state.syncing) return;
    if (navigator.onLine === false || state.needsRelogin) return;
    if (sigOf(snapshot()) === state.pushedSig) return;
    paintBadge("pending");
    schedulePush();
  }

  function isAuthError(err) {
    var code = (err && err.code) || "";
    return code === "PGRST301" || (err && err.status === 401);
  }

  /* خطأ معناه إن الجلسة نفسها انتهت (مش مشكلة نت) */
  function isDeadSession(err) {
    var code = String((err && (err.code || (err.payload && (err.payload.error_code || err.payload.error)))) || "");
    var msg = String((err && err.message) || "");
    var all = code + " " + msg;
    return /invalid_grant|refresh_token_not_found|refresh_token_already_used|session_not_found|Invalid Refresh Token|Invalid JWT|refresh token/i.test(all) &&
      !/Failed to fetch|NetworkError|Load failed|network error|timeout/i.test(msg);
  }

  /* الجلسة ميتة نهائيًا: منمسحش حاجة، ومنطلبش من اللاعب يعمل logout.
     بنفضل نحاول في الخلفية بهدوء (ممكن تاب/جهاز تاني يجدّد)،
     وبنعرض زرار "دخول تاني" واحد في شاشة الحساب. */
  function markNeedsRelogin(err) {
    if (!state.session) return;
    state.needsRelogin = true;
    if (!state.deadSince) state.deadSince = Date.now();
    state.lastError = authErrorText(err);
    paintBadge("warn");
    scheduleRecovery();
  }

  function scheduleRecovery() {
    if (state.retryTimer || !state.session) return;
    state.retryDelay = state.retryDelay ? Math.min(state.retryDelay * 2, 300000) : 60000;
    state.retryTimer = setTimeout(function () {
      state.retryTimer = null;
      if (!state.session || !state.needsRelogin) return;
      refreshSession().then(function () { ggAccountScreen(); }, function () { });
    }, state.retryDelay);
  }

  function handleAuthError(err) {
    if (!state.session || !state.session.refresh_token) return;
    if (!isAuthError(err) && !isDeadSession(err)) return;
    refreshSession().then(function () { state.ready = true; paintBadge("ok"); }, function () { });
  }


  function ownerMarker(data) {
    var raw = data && data["gg_owner_edit_v1"];
    if (typeof raw !== "string") return null;
    try {
      var m = JSON.parse(raw);
      return m && typeof m.ts === "number" ? m : null;
    } catch (e) { return null; }
  }

  /* لو المالك زوّد كوينز من اللوحة، بندمج الزيادة على تقدم اللاعب بدل حوار التعارض */
  function applyOwnerGrant(cloudData, localData) {
    var cloud = ownerMarker(cloudData);
    if (!cloud) return false;
    var local = ownerMarker(localData);
    if (local && local.ts >= cloud.ts) return false;      /* الشحن ده اتطبق قبل كده */
    var progress = null;
    try { progress = JSON.parse(localData["gg_guest_progress_v1"] || "null"); } catch (e) { progress = null; }
    if (!progress || typeof progress !== "object") return false;
    var coins = Number(progress.coins);
    if (!isFinite(coins)) coins = 0;
    var next = typeof cloud.set === "number" ? cloud.set : coins + (Number(cloud.delta) || 0);
    if (!(next >= 0)) next = coins;
    progress.coins = Math.min(Math.round(next), Number.MAX_SAFE_INTEGER);
    try { if (typeof window.ggWalletOwnerGrant === "function") window.ggWalletOwnerGrant(progress.coins); } catch (e) { }
    var merged = {};
    Object.keys(localData).forEach(function (k) { merged[k] = localData[k]; });
    merged["gg_guest_progress_v1"] = JSON.stringify(progress);
    merged["gg_owner_edit_v1"] = cloudData["gg_owner_edit_v1"];
    applyData(merged);
    var meta = getMeta();
    meta.pushedSig = "";
    saveMeta(meta);
    state.pushedSig = "";
    state.ready = true;
    state.lastError = "";
    paintBadge("ok");
    safeToast("تم تحديث رصيدك: " + progress.coins);
    pushNow({ force: true });
    setTimeout(function () { location.reload(); }, 1400);
    return true;
  }

  /* ---------- المزامنة الكاملة (وقت الفتح أو بزرار) ---------- */
  /* مباراة أو درافت أو شاشة مدرب ظاهرة: السحب التلقائي ما يلمسش حاجة (adoptCloud بيعمل reload)، وبيتاخد في أول دورة بعد ما تخلص */
  function matchOnScreen() {
    var app = document.getElementById("app");
    return !!(app && app.querySelector('#match, .choice-draft-screen, [id^="ggm-"]'));
  }

  function syncFromCloud(reason) {
    if (!state.session) return Promise.resolve();
    if (state.busy) return Promise.resolve();
    if (reason === "auto" && matchOnScreen()) return Promise.resolve();
    state.busy = true;
    paintBadge("syncing");
    return fetchProfile().then(function (row) {
      /* المباراة بدأت والطلب في الطريق: نسيب الرد، وهيتسحب بعدين */
      if (reason === "auto" && matchOnScreen()) { state.busy = false; paintBadge("ok"); return; }
      var localData = snapshot();
      var localSig = sigOf(localData);
      var meta = getMeta();
      var cloudData = row && row.data && typeof row.data === "object" ? row.data : {};
      var cloudSig = row ? sigOf(cloudData) : "";
      var seen = !!meta.cloudSeen;
      var cloudChanged = !!(seen && row && row.updated_at && row.updated_at > meta.cloudSeen);
      var localChanged = localSig !== (meta.pushedSig || "");
      state.busy = false;
      state.ready = true;
      state.lastSyncAt = Date.now();
      state.lastError = "";
      paintBadge("ok");

      if (!row) { return pushNow({ force: true }); }

      if (cloudSig === localSig) {
        meta.cloudSeen = row.updated_at || new Date().toISOString();
        meta.pushedSig = localSig;
        meta.lastError = "";
        saveMeta(meta);
        state.pushedSig = localSig;
        return;
      }
      /* نفس نسخة السحابة اتسحبت قبل شوية والجهاز لسه فاضي: مفيش داعي نسحب تاني
         (ده اللي كان بيعمل reload لا نهائي على جهاز جديد). */
      if (progressEmpty(localData) && !alreadyAdopted(cloudSig)) { adoptCloud(row, cloudData, { dropped: false }); return; }
      if (progressEmpty(cloudData)) { return pushNow({ force: true }); }
      /* المالك شحن كوينز من لوحة التحكم: ندمج الشحن بدل ما نسأل اللاعب */
      if (cloudChanged && applyOwnerGrant(cloudData, localData)) { return; }
      /* الجهاز ده لسه ماشافش الحساب ده قبل كده: تقدمين مختلفين = اسأل */
      if (!seen) { askConflict(row, cloudData); return; }
      if (cloudChanged && localChanged) { askConflict(row, cloudData, { dropped: true }); return; }
      if (cloudChanged) { adoptCloud(row, cloudData, { dropped: localChanged }); return; }
      return pushNow({ force: true });
    }).catch(function (err) {
      state.busy = false;
      state.lastError = authErrorText(err);
      paintBadge("bad");
      handleAuthError(err);
      if (reason === "manual") throw err;
    });
  }


  /* ================= حالة النادي على السيرفر (gg_club_state) ================= */
  /* التشكيلة والخطة والمدرب والتأكيد بقوا محفوظين على السيرفر كمان، مش على الجهاز بس:
     جهاز قديم بيرفع نسخة مايمسحش شغل جهاز تاني، ولوحة المالك تقدر تعدّلهم.
     القواعد: (1) السيرفر هو المرجع لو نسخته أحدث، (2) بنرفع الحقول اللي اتغيرت بس
     عشان الدمج مايمسحش تعديل حد تاني، (3) ممنوع نرفع نسخة فاضية فوق نسخة فيها نادي،
     (4) لو السيرفر وقع اللعبة بتكمل على الجهاز زي ما هي. */
  var CLUB_META_KEY = "ggclub_cloud_v1";   /* مش gg_ → مش بيتزامن ومش بيتمسح مع مسح البيانات */
  var CLUB_SLOTS = { starters: 11, bench: 12 };
  var clubState = {
    booted: false, saveHooked: false, busy: false, pulled: false, account: "",
    timer: null, retry: null, lastPullAt: 0,
    ts: 0,        /* آخر client_ts اتعاملنا معاه */
    last: null    /* آخر حالة معروفة من السيرفر (عشان نرفع اللي اتغير بس) */
  };

  function clubMeta() { return readJSON(CLUB_META_KEY, {}); }
  function saveClubMeta() {
    writeJSON(CLUB_META_KEY, {
      account: clubState.account || "",
      ts: clubState.ts || 0,
      at: Date.now(),
      state: clubState.last || null
    });
  }
  /* المفتاح ده على الجهاز، والحساب ممكن يتغير عليه (تسجيل خروج ودخول بحساب تاني).
     لو الحساب اتغير، اللي محفوظ من الحساب القديم مايتحسبش: صفر ونبدأ من الأول،
     وإلا الجهاز يفتكر إن السيرفر عنده نفس التشكيلة ومايرفعش حاجة أبدًا. */
  function clubUseAccount() {
    var uid = (state.session && state.session.user_id) || "";
    if (clubState.account === uid) return;
    clubState.account = uid;
    var meta = clubMeta();
    if (meta.account && uid && meta.account !== uid) {
      clubState.ts = 0;
      clubState.last = null;
      clubState.pulled = false;
      saveClubMeta();
    }
  }
  function clubGameReady() {
    return typeof window.snapshotClubProgress === "function" &&
      typeof window.restoreClubProgress === "function" &&
      typeof window.saveGuestProgress === "function";
  }

  function clubLocalSnap() {
    try {
      if (typeof window.snapshotClubProgress !== "function") return null;
      var snap = window.snapshotClubProgress();
      return snap && typeof snap === "object" ? snap : null;
    } catch (e) { return null; }
  }
  /* التشكيلة مصفوفة مراكز: الفاضي فيها null. أي دمج لازم يحافظ على مكان كل لاعب،
     عشان لاعب في مركز 6 مايتحولش لمركز 5 لمجرد إن فيه مركز فاضي قبله. */
  function clubSlotOut(list) {
    var out = (Array.isArray(list) ? list : []).map(function (ref) { return typeof ref === "string" && ref ? ref : null; });
    while (out.length && out[out.length - 1] === null) out.pop();
    return out;
  }
  function clubSlotIn(list, size) {
    var src = Array.isArray(list) ? list : [];
    var out = [], unknown = [];
    for (var i = 0; i < size; i++) {
      var ref = src[i];
      if (typeof ref !== "string" || !ref) { out.push(null); continue; }
      var ok = false;
      try { ok = typeof window.findPlayer === "function" && !!window.findPlayer(ref); } catch (e) { ok = false; }
      if (ok) out.push(ref); else { out.push(null); unknown.push(ref); }
    }
    /* الكروت اللي النسخة دي ماتعرفهاش بتتسجل بدل ما تختفي من غير أثر */
    if (unknown.length && typeof window.noteUnknownCards === "function") { try { window.noteUnknownCards(unknown); } catch (e) { } }
    return out;
  }
  function clubAnyRef(list) {
    return (Array.isArray(list) ? list : []).some(function (ref) { return typeof ref === "string" && !!ref; });
  }
  /* الحقول اللي بنبعتها للسيرفر من نادي الجهاز — الحقل الفاضي مايتبعتش خالص */
  function clubPayloadOf(club) {
    var out = {};
    if (!club) return out;
    var starters = clubSlotOut(club.starters), bench = clubSlotOut(club.bench);
    if (clubAnyRef(starters) || clubAnyRef(bench)) out.players = { starters: starters, bench: bench };
    if (typeof club.formation === "string" && club.formation) out.formation = club.formation;
    if (typeof club.coach === "string" && club.coach) out.coach = club.coach;
    if (club.confirmed === true) out.confirmed = true;
    return out;
  }
  function clubPayloadOfServer(server) {
    var out = {};
    if (!server) return out;
    if (server.players && (clubAnyRef(server.players.starters) || clubAnyRef(server.players.bench))) {
      out.players = { starters: clubSlotOut(server.players.starters), bench: clubSlotOut(server.players.bench) };
    }
    if (server.formation) out.formation = server.formation;
    if (server.coach) out.coach = server.coach;
    if (server.confirmed === true) out.confirmed = true;
    return out;
  }
  function clubDiff(payload, last) {
    var out = {}, changed = false;
    ["players", "formation", "coach", "confirmed"].forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(payload, k)) return;
      var a = payload[k], b = last ? last[k] : undefined;
      if (JSON.stringify(a) === JSON.stringify(b)) return;
      out[k] = a; changed = true;
    });
    return changed ? out : null;
  }
  function clubServerState(row) {
    var s = row && typeof row === "object" ? row : {};
    var players = s.players, starters = [], bench = [];
    if (players && typeof players === "object" && !Array.isArray(players)) {
      starters = clubSlotOut(players.starters); bench = clubSlotOut(players.bench);
    } else if (Array.isArray(players)) {
      starters = clubSlotOut(players);
    }
    return {
      players: { starters: starters, bench: bench },
      formation: typeof s.formation === "string" && s.formation ? s.formation : null,
      coach: typeof s.coach === "string" && s.coach ? s.coach : null,
      confirmed: s.confirmed === true,
      client_ts: Math.max(0, Number(s.client_ts) || 0)
    };
  }
  function clubHasPlayers(server) {
    return !!(server && server.players && clubAnyRef(server.players.starters));
  }
  function clubLocalHasPlayers(snap) {
    return !!(snap && snap.club && clubAnyRef(snap.club.starters));
  }
  function clubFormationKnown(id) {
    if (!id) return false;
    try { return typeof formationById === "function" && !!formationById(id); } catch (e) { return false; }
  }
  function clubCoachKnown(name) {
    if (!name) return false;
    try { return typeof COACHES !== "undefined" && Array.isArray(COACHES) && COACHES.some(function (c) { return c && c.n === name; }); } catch (e) { return false; }
  }
  function clubBlank(formation) {
    return {
      formation: formation || null,
      confirmed: false,
      ownedFormations: formation ? [formation] : [],
      starters: [],
      bench: [],
      coaches: [],
      coach: null,
      assetCosts: { players: {}, coaches: {}, formations: formation ? (function () { var f = {}; f[formation] = 0; return f; })() : {} }
    };
  }

  /* نسخة السيرفر على الجهاز: بندمج الحقول اللي السيرفر عنده بس، والباقي بيفضل زي ما هو */
  /* force: السيرفر هو المرجع (client_ts أحدث) — يعني حتى لو التشكيلة أو المدرب
     فاضيين دول فاضيين بقرار من لوحة المالك، مش «لسه مفيش». */
  function clubApplyServer(server, opts) {
    var snap = clubLocalSnap();
    if (!snap) return false;
    var forced = !!(opts && opts.force);
    if (!forced && !clubHasPlayers(server)) return false;
    /* مباراة أو درافت شغال: مانلمسش التشكيلة في نص اللعب */
    if (matchOnScreen()) return false;
    var club = snap.club && typeof snap.club === "object" ? snap.club : null;
    var fresh = !club;
    if (fresh) {
      if (!clubHasPlayers(server)) return false;   /* جهاز فاضي وسيرفر فاضي: مفيش حاجة نعملها */
      club = clubBlank(clubFormationKnown(server.formation) ? server.formation : null);
    }
    var changed = fresh;
    var starters = clubSlotIn(server.players.starters, CLUB_SLOTS.starters);
    var bench = clubSlotIn(server.players.bench, CLUB_SLOTS.bench);
    if (JSON.stringify(starters) !== JSON.stringify(Array.isArray(club.starters) ? club.starters : [])) { club.starters = starters; changed = true; }
    if (JSON.stringify(bench) !== JSON.stringify(Array.isArray(club.bench) ? club.bench : [])) { club.bench = bench; changed = true; }
    if (clubFormationKnown(server.formation) && club.formation !== server.formation) {
      club.formation = server.formation;
      if (!Array.isArray(club.ownedFormations)) club.ownedFormations = [];
      if (club.ownedFormations.indexOf(server.formation) === -1) club.ownedFormations = club.ownedFormations.concat([server.formation]);
      if (club.assetCosts && club.assetCosts.formations && club.assetCosts.formations[server.formation] === undefined) {
        club.assetCosts.formations[server.formation] = 0;
      }
      changed = true;
    }
    if (forced && !server.coach && club.coach) {
      /* المدرب اتشال من لوحة المالك: بنشيله هنا كمان (الملكية بتفضل في coaches) */
      club.coach = null;
      changed = true;
    } else if (clubCoachKnown(server.coach) && club.coach !== server.coach) {
      club.coach = server.coach;
      if (!Array.isArray(club.coaches)) club.coaches = [];
      if (club.coaches.indexOf(server.coach) === -1) club.coaches = club.coaches.concat([server.coach]);
      if (club.assetCosts && club.assetCosts.coaches && club.assetCosts.coaches[server.coach] === undefined) {
        club.assetCosts.coaches[server.coach] = 0;
      }
      changed = true;
    }
    if (server.confirmed === true && club.confirmed !== true) { club.confirmed = true; changed = true; }
    else if (forced && server.confirmed !== true && club.confirmed === true) { club.confirmed = false; changed = true; }
    if (!changed) return false;
    /* نادي جديد لازم يكون له خطة معروفة، وإلا شاشة فريقي مش هتعرف ترسمه */
    if (!clubFormationKnown(club.formation)) return false;
    snap.club = club;
    /* بنسجّل الحالة اللي على الجهاز دلوقتي (مش اللي على السيرفر) قبل الحفظ،
       عشان الـhook بتاع الحفظ مايرفعش حاجة من نفسه تاني. */
    clubState.last = clubPayloadOf(club);
    clubState.ts = server.client_ts || clubState.ts;
    saveClubMeta();
    try { window.restoreClubProgress(snap); } catch (e) { return false; }
    try { if (typeof window.saveGuestProgress === "function") window.saveGuestProgress(); } catch (e) { }
    clubRefreshScreen();
    return true;
  }

  /* لو شاشة فريقي مفتوحة، بنعيد رسمها بالحالة الجديدة */
  function clubRefreshScreen() {
    try {
      var app = appEl();
      if (app && app.querySelector(".squad-screen") && typeof window.screenMyTeam === "function") window.screenMyTeam();
    } catch (e) { }
  }

  function scheduleClubRetry(delay) {
    if (clubState.retry) return;
    clubState.retry = setTimeout(function () {
      clubState.retry = null;
      clubSyncOnce().catch(function () { });
    }, Math.max(1500, delay || 6000));
  }

  /* رفع الحقول اللي اتغيرت بس. بيرجع true لو السيرفر قبل النسخة. */
  function clubSyncOnce(opts) {
    opts = opts || {};
    if (!state.session || !clubGameReady()) return Promise.resolve(false);
    clubUseAccount();
    if (!clubState.pulled && !opts.afterPull) return clubPull("change");
    if (clubState.busy) return Promise.resolve(false);
    var snap = clubLocalSnap();
    if (!snap || !snap.club) return Promise.resolve(false);
    var diff = clubDiff(clubPayloadOf(snap.club), clubState.last);
    if (!diff) return Promise.resolve(false);
    /* ممنوع نرفع تشكيلة فاضية فوق نسخة فيها نادي: الحقل الفاضي بيتشال ويفضل اللي على السيرفر */
    if (diff.players && !clubAnyRef(diff.players.starters) && !clubAnyRef(diff.players.bench)) delete diff.players;
    if (!Object.keys(diff).length) return Promise.resolve(false);
    clubState.busy = true;
    var ts = Date.now();
    /* قبل أي كتابة بنقرا نسخة السيرفر: لو حد كتب بعدنا (جهاز تاني أو لوحة المالك)
       السيرفر هو اللي يكسب، والتغيير المحلي مايتبعتش. من غير الخطوة دي،
       p_client_ts = Date.now() كان هيخلي أي جهاز قديم يكتب فوق الأحدث. */
    return ensureToken().then(function (s) {
      return api("/rest/v1/rpc/gg_club_get", { method: "POST", token: s.access_token, body: {} }).then(function (row) {
        return { token: s.access_token, server: clubServerState(row) };
      });
    }).then(function (fresh) {
      var server = fresh.server;
      if (server.client_ts > clubState.ts) {
        clubState.busy = false;
        clubState.pulled = true;
        clubState.last = clubPayloadOfServer(server);
        clubState.ts = server.client_ts;
        saveClubMeta();
        if (!clubApplyServer(server, { force: true })) {
          /* مش قادرين نطبّق دلوقتي (مباراة شغالة مثلًا): بنسيب الجهاز زي ما هو
             ونمنع أي محاولة رفع تانية، والحالة بتتحل مع أول تحميل. */
          clubState.last = clubPayloadOf(snap.club);
          saveClubMeta();
        }
        safeToast("تشكيلتك اتعدّلت من جهاز تاني، فالتغيير ده ماتحفظش");
        return false;
      }
      /* نعيد حساب الفرق على نسخة السيرفر الحالية عشان نرفع اللي اتغير فعلًا */
      var freshDiff = clubDiff(clubPayloadOf(snap.club), clubPayloadOfServer(server));
      if (freshDiff && freshDiff.players && !clubAnyRef(freshDiff.players.starters) && !clubAnyRef(freshDiff.players.bench)) delete freshDiff.players;
      if (!freshDiff || !Object.keys(freshDiff).length) {
        clubState.busy = false;
        clubState.pulled = true;
        clubState.last = clubPayloadOfServer(server);
        if (server.client_ts > clubState.ts) clubState.ts = server.client_ts;
        saveClubMeta();
        return false;
      }
      return api("/rest/v1/rpc/gg_club_sync", { method: "POST", token: fresh.token, body: { p_state: freshDiff, p_client_ts: ts } }).then(function (row2) {
        clubState.busy = false;
        clubState.pulled = true;
        var after = clubServerState(row2);
        clubState.last = clubPayloadOfServer(after);
        clubState.ts = after.client_ts || ts;
        saveClubMeta();
        if (after.client_ts > ts) {
          /* اترفض في نفس اللحظة (كتب حد بين القراءة والكتابة) */
          if (!clubApplyServer(after, { force: true })) {
            clubState.last = clubPayloadOf(snap.club);
            saveClubMeta();
          }
          safeToast("تشكيلتك اتعدّلت من جهاز تاني، فالتغيير ده ماتحفظش");
          return false;
        }
        return true;
      });
    }).catch(function () {
      /* السيرفر وقع أو الشبكة قطعت: الشغل بيفضل على الجهاز وبنحاول تاني بهدوء */
      clubState.busy = false;
      scheduleClubRetry(6000);
      return false;
    });
  }

  /* سحب حالة النادي من السيرفر ومقارنتها بالجهاز */
  function clubPull(reason) {
    if (!state.session || !clubGameReady()) return Promise.resolve(false);
    clubUseAccount();
    if (reason === "focus") {
      if (Date.now() - clubState.lastPullAt < 8000) return Promise.resolve(false);
      if (matchOnScreen()) return Promise.resolve(false);
    }
    clubState.lastPullAt = Date.now();
    return ensureToken().then(function (s) {
      return api("/rest/v1/rpc/gg_club_get", { method: "POST", token: s.access_token, body: {} });
    }).then(function (row) {
      var server = clubServerState(row);
      var snap = clubLocalSnap();
      /* نسخة السيرفر أحدث = هي المرجع حتى لو التشكيلة فاضية (لوحة المالك فضّتها).
         السيرفر اللي لسه مفيش عليه كتابة (client_ts = 0) مش «فاضي بقرار». */
      var newer = server.client_ts > clubState.ts;
      var clubLocalHadPlayers = clubLocalHasPlayers(snap);
      var serverWins = newer || (clubHasPlayers(server) && !clubLocalHasPlayers(snap));
      clubState.pulled = true;
      if (serverWins) {
        var changed = clubApplyServer(server, { force: newer });
        if (!changed) {
          clubState.last = clubPayloadOfServer(server);
          clubState.ts = server.client_ts || clubState.ts;
          saveClubMeta();
        }
        if (changed && reason === "boot") {
          /* التشكيلة اختفت من السيرفر (لوحة المالك فضّتها): لازم اللاعب يعرف ليه */
          var emptied = clubLocalHadPlayers && !clubHasPlayers(server);
          safeToast(emptied ? "تم تحديث تشكيلة حسابك من السيرفر" : "تم تنزيل تشكيلة حسابك");
        }
        /* ملف الحساب كمان بياخد نفس التشكيلة عشان الجهازين مايتخانقوش */
        if (changed) schedulePush();
        return true;
      }
      if (!clubState.last) clubState.last = clubPayloadOfServer(server);
      if (server.client_ts > clubState.ts) clubState.ts = server.client_ts;
      saveClubMeta();
      return clubSyncOnce({ afterPull: true });
    }).catch(function () {
      /* مفيش سيرفر: اللعبة ماشية على الجهاز عادي */
      return false;
    });
  }

  /* بيتنده مع كل حفظ: لو النادي اتغيّر، بنرفعه بعد لحظة */
  function clubCheck() {
    if (!state.session || clubState.busy || !clubGameReady()) return;
    clubUseAccount();
    var snap = clubLocalSnap();
    if (!snap || !snap.club) return;
    if (!clubDiff(clubPayloadOf(snap.club), clubState.last)) return;
    if (clubState.timer) return;
    clubState.timer = setTimeout(function () {
      clubState.timer = null;
      clubSyncOnce().catch(function () { });
    }, 1200);
  }

  function clubHookSave() {
    if (clubState.saveHooked) return;
    if (typeof window.saveGuestProgress !== "function") return;
    clubState.saveHooked = true;
    var original = window.saveGuestProgress;
    window.saveGuestProgress = function () {
      var result = original.apply(this, arguments);
      try { clubCheck(); } catch (e) { }
      return result;
    };
  }

  function clubBoot() {
    if (clubState.booted) return;
    clubState.booted = true;
    var meta = clubMeta();
    clubState.account = meta.account || "";
    clubState.ts = Number(meta.ts) || 0;
    clubState.last = meta.state && typeof meta.state === "object" ? meta.state : null;
    var tries = 0;
    (function waitGame() {
      if (!clubGameReady()) {
        if (tries++ < 80) setTimeout(waitGame, 400);
        return;
      }
      clubHookSave();
      if (state.session) clubPull("boot").catch(function () { });
    })();
    document.addEventListener("visibilitychange", function () {
      if (document.hidden || !state.session) return;
      clubPull("focus").catch(function () { });
    });
    window.addEventListener("online", function () {
      if (state.session) clubPull("focus").catch(function () { });
    });
  }

  /* ---------- واجهة: أزرار ونوافذ ---------- */
  var STYLE_ID = "ggc-style";
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var css = [
      ".ggc-field{margin-top:14px}",
      ".ggc-field label{display:block;margin-bottom:6px;color:var(--mu);font-size:12px;font-weight:700}",
      ".ggc-input{width:100%;padding:13px 14px;border-radius:13px;border:1.5px solid var(--line);background:var(--card);color:var(--tx);font:inherit;font-size:15px;font-weight:700;text-align:left}",
      ".ggc-input:focus{outline:none;border-color:var(--ac)}",
      ".ggc-input::placeholder{color:var(--mu);font-weight:600}",
      ".ggc-err{margin-top:12px;padding:10px 12px;border:1px solid rgba(255,93,93,.45);border-radius:12px;background:rgba(255,93,93,.08);color:#ffb3b3;font-size:12.5px;font-weight:700;line-height:1.7}",
      ".ggc-ok{margin-top:12px;padding:10px 12px;border:1px solid rgba(46,224,138,.4);border-radius:12px;background:rgba(46,224,138,.08);color:#9bf7c6;font-size:12.5px;font-weight:700;line-height:1.7}",
      ".ggc-note{margin-top:14px;color:var(--mu);font-size:11.5px;line-height:1.75;text-align:right}",
      ".ggc-dot{position:absolute;top:5px;inset-inline-end:5px;width:9px;height:9px;border-radius:50%;background:var(--ac);box-shadow:0 0 0 2px var(--card);display:block}",
      ".ggc-dot.warn{background:var(--gold)}",
      ".ggc-dot.bad{background:var(--bad)}",
      ".ggc-dot[hidden]{display:none}",
      ".ggc-dialog h2{margin:0 0 10px;font-size:16px;font-weight:900}",
      ".ggc-dialog p{margin:0 0 10px;color:var(--mu);font-size:12.5px;line-height:1.75}",
      ".ggc-dialog .pick-actions{display:flex;flex-direction:column;gap:9px;margin-top:16px}",
      ".ggc-dialog .pick-actions .btn{width:100%}",
      ".ggc-acc-head{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0}",
      ".ggc-account-card{margin-top:2px;padding:14px;border:1px solid rgba(255,255,255,.07);border-radius:18px;background:linear-gradient(145deg,rgba(255,255,255,.025),var(--card))}",
      ".ggc-idcard{margin-top:12px;border:0;border-top:1px solid var(--line);border-radius:0;background:transparent;overflow:visible}",
      ".ggc-idrow{display:flex;align-items:center;gap:8px;padding:12px 0 0;border-bottom:0}",
      ".ggc-idrow .n{font-size:12px;font-weight:800;color:var(--mu);min-width:44px}",
      ".ggc-idrow .v{flex:1;min-width:0;font-size:13.5px;font-weight:900;letter-spacing:.4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".ggc-mini{border:1px solid var(--line);background:rgba(255,255,255,.025);color:var(--mu);border-radius:10px;padding:6px 10px;font:800 11.5px Cairo,sans-serif;cursor:pointer}",
      ".ggc-idrow+.ggc-idrow{margin-top:9px;padding-top:10px;border-top:1px solid rgba(255,255,255,.05)}",
      ".ggc-contact-link{display:block;width:100%;margin:11px 0 6px;padding:4px;border:0;background:none;color:#9fb8ab;font:900 12px Cairo,sans-serif;text-align:left;cursor:pointer}",
      ".ggc-contact-link:active{opacity:.7}",
      ".ggc-contact-link svg{width:13px;height:13px;vertical-align:-2px;margin-inline-end:6px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}",
      ".ggc-contact-link span{text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px;text-decoration-color:rgba(159,184,171,.55)}",
      ".ggc-msg{min-height:84px;resize:none;line-height:1.75;text-align:right;font-weight:600;direction:rtl}",
      ".ggc-acc-user{display:flex;align-items:center;gap:10px;flex:1 1 auto;min-width:0}",
      ".ggc-acc-user>div:last-child{min-width:0}",
      ".ggc-acc-logo{display:block;width:46px;height:46px;object-fit:contain;border-radius:14px}",
      ".ggc-avatar{width:46px;height:46px;border-radius:15px;display:grid;place-items:center;background:linear-gradient(150deg,#123a26,#0d2418);border:1px solid rgba(46,224,138,.35);font-size:19px;font-weight:900;color:var(--ac)}",
      ".ggc-acc-name{font-size:16px;font-weight:900;direction:ltr;text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}",
      ".ggc-acc-sub{color:var(--mu);font-size:11.5px;font-weight:700;margin-top:2px}",
      ".ggc-acc-id{display:flex;align-items:center;gap:5px;flex:0 1 auto;min-width:0;max-width:54%;padding:4px;border:1px solid var(--line);border-radius:11px;background:rgba(255,255,255,.025);direction:ltr}",
      ".ggc-acc-id-label{flex:0 0 auto;color:var(--mu);font-size:10px;font-weight:900}",
      ".ggc-acc-id-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;font-weight:800;letter-spacing:.2px}",
      ".ggc-icon-btn{display:grid;place-items:center;flex:0 0 30px;width:30px;height:30px;padding:0;border:1px solid rgba(46,224,138,.55);border-radius:9px;background:rgba(46,224,138,.1);color:var(--ac);cursor:pointer}",
      ".ggc-icon-btn svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}",
      ".ggc-icon-btn:focus-visible{outline:2px solid var(--ac);outline-offset:2px}",
      ".ggc-sync-card{display:flex;flex-direction:column;gap:12px;margin-top:12px;padding:13px 14px;border:1px solid var(--line);border-radius:16px;background:rgba(15,38,25,.72)}",
      ".ggc-sync-head,.ggc-sync-time{display:flex;align-items:center;justify-content:space-between;gap:10px}",
      ".ggc-sync-label,.ggc-sync-time{font-size:12px;font-weight:700;color:var(--mu)}",
      ".ggc-status-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border-radius:999px;font-size:11px;font-weight:800;white-space:nowrap}",
      ".ggc-status-pill.ok{background:rgba(46,224,138,.1);color:#9bf0c4}",
      ".ggc-status-pill.pending{background:rgba(245,196,81,.1);color:#f5d889}",
      ".ggc-status-pill.bad{background:rgba(255,93,93,.09);color:#ffb3b3}",
      ".ggc-status-dot{width:6px;height:6px;border-radius:50%;background:currentColor}",
      ".ggc-sync-time b{font-size:12px;font-weight:800;color:var(--tx)}",
      ".ggc-account-actions{display:flex;flex-direction:column;gap:9px;margin-top:14px}",
      ".ggc-account-actions .btn{width:100%;margin:0}",
      ".ggc-account-actions .ggc-sync-action{box-shadow:0 4px 14px rgba(46,224,138,.14)}",
      ".ggc-account-actions .ggc-logout{margin-top:4px}",
      ".ggc-ig{max-width:360px}",
      ".ggc-ig-tabs{display:flex;gap:6px;margin:4px 0 12px;padding:4px;border:1px solid var(--line);border-radius:13px;background:rgba(255,255,255,.03)}",
      ".ggc-ig-tab{flex:1;padding:9px 6px;border:0;border-radius:10px;background:transparent;color:var(--mu);font:800 13px Cairo,sans-serif;cursor:pointer}",
      ".ggc-ig-tab.on{background:var(--ac);color:#04140c}",
      ".ggc-ig-steps{margin:0 0 12px;padding:0;list-style:none;counter-reset:ig}",
      ".ggc-ig-steps li{position:relative;margin:0 0 9px;padding:0 34px 0 0;color:var(--tx);font-size:13px;font-weight:700;line-height:1.75;counter-increment:ig}",
      ".ggc-ig-steps li::before{content:counter(ig);position:absolute;inset-inline-start:0;top:2px;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:rgba(46,224,138,.14);border:1px solid rgba(46,224,138,.45);color:var(--ac);font-size:12px;font-weight:900}",
      ".ggc-ig-steps b{color:var(--ac);font-weight:900;direction:ltr;unicode-bidi:isolate}",
      ".ggc-ig-note{margin:0 0 10px;padding:9px 11px;border-radius:11px;background:rgba(245,196,81,.08);border:1px solid rgba(245,196,81,.3);color:#f5d889;font-size:12px;font-weight:700;line-height:1.7}"
    ].join("\n");
    var el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = css;
    (document.head || document.documentElement).appendChild(el);
  }

  /* Sync state stays internal; no status indicator is shown to players. */
  function paintBadge() {
    var dot = document.querySelector("[data-ggc-dot]");
    if (dot) dot.hidden = true;
  }

  function injectHomeButton() {
    var host = document.querySelector("#app .start-head-icons");
    if (!host) return;
    if (host.querySelector("[data-ggc-btn]")) { paintBadge(state.session ? "ok" : "guest"); return; }
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "start-icon-btn";
    btn.setAttribute("data-ggc-btn", "");
    btn.setAttribute("aria-label", "الحساب");
    btn.style.position = "relative";
    btn.style.display = "grid";
    btn.style.placeItems = "center";
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="color:var(--tx)"><circle cx="12" cy="8.6" r="3.5"/><path d="M4.9 19.3c.7-3.5 3.5-5.5 7.1-5.5s6.4 2 7.1 5.5"/></svg><span class="ggc-dot" data-ggc-dot hidden></span>';
    btn.addEventListener("click", openAccount);
    host.appendChild(btn);
    paintBadge(state.session ? "ok" : "guest");
  }

  function closeDialog() {
    var d = document.querySelector("[data-ggc-dialog]");
    if (d) d.remove();
  }

  function dialog(title, paragraphs, actions) {
    closeDialog();
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.setAttribute("data-ggc-dialog", "");
    var body = paragraphs.map(function (p) { return "<p>" + p + "</p>"; }).join("");
    var buttons = actions.map(function (a, i) {
      return '<button type="button" class="btn ' + (a.kind || "g") + '" data-ggc-act="' + i + '">' + a.label + "</button>";
    }).join("");
    overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
      "<h2>" + title + "</h2>" + body + '<div class="pick-actions">' + buttons + "</div></div>";
    overlay.addEventListener("click", function (event) {
      var t = event.target;
      if (t === overlay) return closeDialog();
      var act = t && t.closest ? t.closest("[data-ggc-act]") : null;
      if (!act) return;
      var item = actions[Number(act.getAttribute("data-ggc-act"))];
      if (!item) return;
      closeDialog();
      if (item.run) item.run();
    });
    document.body.appendChild(overlay);
  }


  /* ---------- دليل تثبيت اللعبة على الموبايل ---------- */
  /* ggcloud_ مش بيتزامن مع الحساب: التثبيت لكل جهاز. */
  var INSTALL_SEEN_KEY = "ggcloud_install_seen_v1";
  var INSTALL_PENDING_KEY = "ggcloud_install_pending_v1";
  var installPrompt = null;
  try {
    window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installPrompt = e; });
    window.addEventListener("appinstalled", function () {
      installPrompt = null;
      try { localStorage.setItem(INSTALL_SEEN_KEY, "1"); localStorage.removeItem(INSTALL_PENDING_KEY); } catch (x) { }
      closeInstallGuide();
    });
  } catch (e) { }

  function installPlatform() {
    var ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "android";
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
    return "other";
  }
  function isStandalone() {
    try {
      return navigator.standalone === true || !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    } catch (e) { return false; }
  }
  function closeInstallGuide() {
    var old = document.querySelector("[data-ggc-install]");
    if (old) old.remove();
  }
  function markInstallSeen() {
    try { localStorage.setItem(INSTALL_SEEN_KEY, "1"); localStorage.removeItem(INSTALL_PENDING_KEY); } catch (e) { }
  }
  function installGuideSteps(which) {
    if (which === "ios") {
      var ua = navigator.userAgent || "";
      var notSafari = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
      return {
        note: notSafari ? "الخطوات دي لـ Safari. لو فاتح اللعبة من متصفح تاني، انسخ اللينك وافتحه في Safari الأول." : "",
        steps: [
          "افتح اللعبة في <b>Safari</b>.",
          "دوس على زرار المشاركة <b>Share</b>. هتلاقيه في الشريط اللي تحت، أو جوه قايمة <b>…</b> جنب شريط العنوان.",
          "انزل في القايمة ودوس <b>Add to Home Screen</b>. لو مش ظاهر، انزل لآخر القايمة ودوس <b>Edit Actions</b> وضيفه.",
          "لو ظهر خيار <b>Open as Web App</b> سيبه شغّال، وبعدين دوس <b>Add</b>.",
          "هتلاقي أيقونة GG على الشاشة الرئيسية. افتح اللعبة منها."
        ]
      };
    }
    return {
      note: "",
      steps: [
        "افتح اللعبة في <b>Chrome</b>.",
        "دوس على الثلاث نقط <b>⋮</b> (More) فوق عند شريط العنوان.",
        "دوس <b>Install app</b> أو <b>Install and create shortcut</b> (الاسم بيختلف حسب نسخة Chrome). اختار التثبيت مش مجرد اختصار.",
        "كمّل الرسايل اللي بتظهر ودوس <b>Install</b>.",
        "هتلاقي GG بين تطبيقاتك. افتح اللعبة منها."
      ]
    };
  }
  function openInstallGuide(manual) {
    if (document.querySelector("[data-ggc-install]")) return;
    var detected = installPlatform();
    var which = detected === "android" ? "android" : "ios";
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.style.zIndex = "9000";
    overlay.setAttribute("data-ggc-install", "");
    function paint() {
      var g = installGuideSteps(which);
      var list = g.steps.map(function (t) { return "<li>" + t + "</li>"; }).join("");
      var native = which === "android" && installPrompt
        ? '<button type="button" class="btn w" id="ggc-ig-native">ثبّت اللعبة دلوقتي</button>' : "";
      overlay.innerHTML = '<div class="pick-dialog ggc-dialog ggc-ig" role="dialog" aria-modal="true">' +
        "<h2>ثبّت اللعبة على موبايلك</h2>" +
        "<p>تفتحها من أيقونة زي أي تطبيق، وبملء الشاشة.</p>" +
        '<div class="ggc-ig-tabs">' +
        '<button type="button" class="ggc-ig-tab' + (which === "ios" ? " on" : "") + '" data-ig="ios">آيفون (Safari)</button>' +
        '<button type="button" class="ggc-ig-tab' + (which === "android" ? " on" : "") + '" data-ig="android">أندرويد (Chrome)</button></div>' +
        (g.note ? '<div class="ggc-ig-note">' + g.note + "</div>" : "") +
        (native ? "<p>تقدر تثبّتها بضغطة واحدة، أو اتبع الخطوات:</p>" : "") +
        native +
        '<ol class="ggc-ig-steps">' + list + "</ol>" +
        '<div class="pick-actions"><button type="button" class="btn ' + (native ? "g" : "w") + '" id="ggc-ig-ok">فهمت</button></div></div>';
      var tabs = overlay.querySelectorAll("[data-ig]");
      for (var i = 0; i < tabs.length; i++) {
        tabs[i].onclick = function () { which = this.getAttribute("data-ig"); paint(); };
      }
      var ok = overlay.querySelector("#ggc-ig-ok");
      if (ok) ok.onclick = function () { markInstallSeen(); closeInstallGuide(); };
      var nb = overlay.querySelector("#ggc-ig-native");
      if (nb) nb.onclick = function () {
        var ev = installPrompt;
        if (!ev || !ev.prompt) return;
        installPrompt = null;
        try {
          ev.prompt();
          if (ev.userChoice && ev.userChoice.then) {
            ev.userChoice.then(function (c) { if (c && c.outcome === "accepted") { markInstallSeen(); closeInstallGuide(); } else paint(); });
          }
        } catch (e) { paint(); }
      };
    }
    overlay.addEventListener("click", function (event) { if (event.target === overlay) { markInstallSeen(); closeInstallGuide(); } });
    paint();
    document.body.appendChild(overlay);
  }
  /* بيظهر مرة واحدة بس بعد إنشاء أول حساب على الموبايل، ومش لو اللعبة متثبّتة فعلاً. */
  function maybeShowInstallGuide(tries) {
    try {
      if (localStorage.getItem(INSTALL_PENDING_KEY) !== "1" || localStorage.getItem(INSTALL_SEEN_KEY) === "1") return;
    } catch (e) { return; }
    if (isStandalone() || installPlatform() === "other") { markInstallSeen(); return; }
    /* لو شاشة تحميل الصور لسه قدامه، نستنى لحد ما تخلص */
    if (document.querySelector("[data-asset-progress], [data-ggc-dialog]") && (tries || 0) < 40) {
      setTimeout(function () { maybeShowInstallGuide((tries || 0) + 1); }, 1500);
      return;
    }
    openInstallGuide(false);
  }

  /* ---------- شاشة الحساب ---------- */
  function openAccount() {
    try { if (typeof _origPush === "function") _origPush(ggAccountScreen); } catch (e) { }
    ggAccountScreen();
    var before = accountKey();
    loadAccount().then(function () {
      if (!document.getElementById("ggc-back")) return;
      /* منعيدش رسم الشاشة غير لو الحساب اتغير فعلًا: إعادة الرسم بعد loadAccount
         كانت بتشيل اللي اللاعب كتبه وبتخلي زرار «تسجيل الدخول» يبان كأنه ميت
         (الضغطة بتروح على عقدة قديمة والقيم بتضيع). */
      if (accountKey() === before) return;
      var typed = {
        email: (document.getElementById("ggc-email") || {}).value || "",
        pass: (document.getElementById("ggc-pass") || {}).value || "",
        user: (document.getElementById("ggc-user") || {}).value || ""
      };
      ggAccountScreen();
      Object.keys(typed).forEach(function (k) {
        var el = document.getElementById("ggc-" + k);
        if (el && typed[k]) el.value = typed[k];
      });
    });
  }

  /* بصمة حالة الحساب: بتتغير بس لما يبقى فيه حساب/اسم مختلف */
  function accountKey() {
    var s = state.session || readSession();
    return (s && s.user_id ? s.user_id : "") + "|" + ((s && s.username) || "");
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }


  function ggAccountScreen() {
    injectStyle();
    var host = appEl();
    if (!host) return;
    var session = state.session || readSession();
    var back = '<button class="btn g sm" id="ggc-back">رجوع</button>';
    if (!session) {
      host.innerHTML = '' +
        '<div class="hdr"><div class="l"><span class="pos">الحساب</span></div>' + back + "</div>" +
        '<div class="ggc-field" id="ggc-user-wrap" hidden><label for="ggc-user">اسم المستخدم</label>' +
        '<input class="ggc-input" id="ggc-user" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="اسم المستخدم"></div>' +
        '<div class="ggc-field"><label for="ggc-email">الإيميل</label>' +
        '<input class="ggc-input" id="ggc-email" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="80" placeholder="name@example.com"></div>' +
        '<div class="ggc-field"><label for="ggc-pass">الباسورد</label>' +
        '<input class="ggc-input" id="ggc-pass" type="password" dir="ltr" autocomplete="current-password" maxlength="64" placeholder="••••••"></div>' +
        '<div class="ggc-err" id="ggc-err" hidden></div>' +
        '<button class="btn w mt" id="ggc-login">تسجيل الدخول</button>' +
        '<button class="btn g w mt" id="ggc-signup">إنشاء حساب جديد</button>' +
        '<button class="btn g w mt" id="ggc-forgot">نسيت الباسورد؟</button>' +
        '<div class="ggc-note">الدخول بالإيميل والباسورد. اسم المستخدم للعرض بس (الحساب الجديد) بحروف إنجليزي أو أرقام أو _ ، من 3 لـ 20 حرف. الباسورد 6 حروف على الأقل، ومتكتبش باسورد بتاع حساب مهم عندك.</div>';
      var lastId = "";
      try { lastId = localStorage.getItem(LAST_USER_KEY) || ""; } catch (e) { }
      var mailField = document.getElementById("ggc-email");
      if (mailField && lastId) mailField.value = lastId;
      bindGuestScreen();
      return;
    }
    var acc = state.account || {};
    host.innerHTML = '' +
      '<div class="hdr"><div class="l"><span class="pos">الحساب</span></div>' + back + "</div>" +
      '<section class="ggc-account-card">' +
      '<div class="ggc-acc-head">' +
      '<div class="ggc-acc-user"><img class="ggc-acc-logo" src="./assets/icon-512.png" alt="GG" width="46" height="46"></div>' +
      '<div class="ggc-acc-id" dir="ltr"><span class="ggc-acc-id-label">ID</span>' +
      '<b class="ggc-acc-id-value" id="ggc-pid" dir="ltr" title="' + esc(acc.player_id || "…") + '">' + esc(acc.player_id || "…") + "</b>" +
      '<button class="ggc-icon-btn" id="ggc-copy" type="button" aria-label="نسخ ID الحساب" title="نسخ ID الحساب"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"></path></svg></button></div>' +
      "</div>" +
      '<div class="ggc-idcard" id="ggc-idcard">' +
      '<div class="ggc-idrow"><span class="n">الاسم</span>' +
      '<b class="v" dir="ltr">@' + esc(session.username || "—") + "</b>" +
      '<button class="ggc-mini" id="ggc-editname" type="button">تغيير</button></div>' +
      '<div class="ggc-idrow"><span class="n">الإيميل</span>' +
      '<b class="v" dir="ltr">' + esc(acc.email || "—") + "</b>" +
      '<button class="ggc-mini" id="ggc-editmail" type="button">' + (acc.email ? "تغيير" : "إضافة") + "</button></div>" +
      "</div>" +
      "</section>" +
      '<div class="ggc-err" id="ggc-err" hidden></div>' +
      (state.needsRelogin ? '<div class="ggc-note">الجلسة بقت قديمة والسحابة مش بتقبلها. اكتب الباسورد مرة واحدة بس في "دخول تاني" وهترجع المزامنة زي الأول. تقدمك على الجهاز مش هيضيع.</div>' +
        '<div class="ggc-account-actions"><button class="btn w" id="ggc-relogin">دخول تاني</button>' : '<div class="ggc-account-actions">') +
      (isStandalone() ? "" : '<button class="btn g w" id="ggc-install">تثبيت اللعبة على الموبايل</button>') +
      '<button class="btn g w" id="ggc-passwd">تغيير الباسورد</button>' +
      '<button class="btn sell w ggc-logout" id="ggc-logout">تسجيل خروج</button>' +
      '</div>';
    bindUserScreen();
  }

  /* دخول تاني من غير ما نمسح أي حاجة: الباسورد بس */
  function reloginDialog() {
    var user = (state.account && state.account.email) || (state.session && state.session.username) || "";
    if (!user) { try { user = localStorage.getItem(LAST_USER_KEY) || ""; } catch (e) { } }
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.setAttribute("data-ggc-dialog", "");
    overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
      "<h2>دخول تاني</h2>" +
      '<p>الجلسة القديمة بقت مش مقبولة من السحابة. اكتب الباسورد بس، وتقدمك على الجهاز هيتزامن زي ما هو.</p>' +
      '<div class="ggc-field"><label for="ggc-rl-user">الإيميل</label><input class="ggc-input" id="ggc-rl-user" dir="ltr" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="80" value="' + esc(user.indexOf("@") >= 0 ? user : "") + '"' + (user.indexOf("@") >= 0 ? " readonly" : "") + '></div>' +
      '<div class="ggc-field"><label for="ggc-rl-pass">الباسورد</label><input class="ggc-input" id="ggc-rl-pass" type="password" dir="ltr" autocomplete="current-password" maxlength="64"></div>' +
      '<div class="ggc-err" id="ggc-rl-err" hidden></div>' +
      '<div class="pick-actions"><button type="button" class="btn w" id="ggc-rl-go">دخول</button>' +
      '<button type="button" class="btn g" id="ggc-rl-cancel">إلغاء</button></div></div>';
    document.body.appendChild(overlay);
    var err = overlay.querySelector("#ggc-rl-err");
    overlay.querySelector("#ggc-rl-cancel").onclick = function () { overlay.remove(); };
    overlay.querySelector("#ggc-rl-go").onclick = function () {
      var pass = (overlay.querySelector("#ggc-rl-pass").value || "");
      user = String(overlay.querySelector("#ggc-rl-user").value || "").trim();
      if (!isEmail(user)) { err.hidden = false; err.textContent = "اكتب إيميل صح بالشكل ده: name@example.com"; return; }
      if (pass.length < 6) { err.hidden = false; err.textContent = "الباسورد لازم 6 حروف على الأقل"; return; }
      err.hidden = true;
      signIn(user, pass).then(function (next) {
        saveSession(next);
        state.session = next;
        state.needsRelogin = false;
        state.deadSince = 0;
        state.retryDelay = 0;
        if (state.retryTimer) { clearTimeout(state.retryTimer); state.retryTimer = null; }
        try { localStorage.setItem(LAST_USER_KEY, next.username || user); } catch (e) { }
        overlay.remove();
        paintBadge("syncing");
        syncSupportReplies();
        syncFromCloud("manual").then(function () { ggAccountScreen(); }, function () { ggAccountScreen(); });
      }, function (e2) { err.hidden = false; err.textContent = authErrorText(e2); });
    };
    var field = overlay.querySelector("#ggc-rl-pass");
    if (field) field.focus();
  }

  /* ---------- بوب تسجيل الدخول أول ما اللعبة تفتح ---------- */
  /* الترتيب المطلوب: اللعبة تحمّل التحديث/الداتا الأول، وبعدها يظهر البوب.
     فبنستنى لحد ما الرئيسية تكون جاهزة ومفيش نافذة تحميل أو ترحيب شغالة. */
  var POPUP_KEY = "ggcloud_popup_v1";   /* sessionStorage: مرة واحدة كل فتحة */

  function popupSeen() {
    try { return sessionStorage.getItem(POPUP_KEY) === "1"; } catch (e) { return true; }
  }
  function markPopupSeen() {
    try { sessionStorage.setItem(POPUP_KEY, "1"); } catch (e) { }
  }

  function busyOverlay() {
    return !!(document.querySelector("[data-asset-progress]") ||
      document.querySelector("[data-asset-prompt]") ||
      document.querySelector("[data-welcome-guide]") ||
      document.querySelector("[data-ggc-login]"));
  }

  function maybeLoginPopup() {
    if (state.session || popupSeen()) return;
    var started = Date.now();
    var timer = setInterval(function () {
      if (state.session) { clearInterval(timer); return; }
      var app = appEl();
      if (!app || !app.childElementCount) return;            /* الشاشة لسه بتتبني */
      if (!document.querySelector(".start-screen")) return;   /* الرئيسية لسه */
      if (busyOverlay()) return;                              /* التحديث/الداتا أو نافذة تانية */
      if (document.querySelector("main.ggq")) return;         /* جوه «مين اللاعب»: مش بنقاطع اللعب */
      if (Date.now() - started < 1000) return;
      clearInterval(timer);
      showLoginPopup();
    }, 300);
    setTimeout(function () { clearInterval(timer); }, 120000);
  }

  function showLoginPopup() {
    if (state.session || document.querySelector("[data-ggc-login]")) return;
    if (document.querySelector("main.ggq")) return;   /* مفيش بوب فوق شاشة لعب */
    var lastUser = "";
    try { lastUser = localStorage.getItem(LAST_USER_KEY) || ""; } catch (e) { }
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.setAttribute("data-ggc-login", "");
    overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
      '<span class="welcome-kicker">GG FOOTBALL</span>' +
      "<h2>سجّل دخولك</h2>" +
      '<p class="note">سجّل عشان تقدمك يتحفظ على السحابة وتلعب مع أصحابك. مش دلوقتي؟ كمّل كضيف وهتلاقي تقدمك زي ما هو.</p>' +
      '<div class="ggc-field" id="ggc-lp-name-wrap" hidden><label for="ggc-lp-user">اسم المستخدم</label>' +
      '<input class="ggc-input" id="ggc-lp-user" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="tarik10"></div>' +
      '<div class="ggc-field"><label for="ggc-lp-email">الإيميل</label>' +
      '<input class="ggc-input" id="ggc-lp-email" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="80" placeholder="name@example.com" value="' + esc(lastUser) + '"></div>' +
      '<div class="ggc-field"><label for="ggc-lp-pass">الباسورد</label>' +
      '<input class="ggc-input" id="ggc-lp-pass" type="password" dir="ltr" autocomplete="current-password" maxlength="64" placeholder="••••••"></div>' +
      '<div class="ggc-err" id="ggc-lp-err" hidden></div>' +
      '<div class="pick-actions">' +
      '<button type="button" class="btn w" id="ggc-lp-login">تسجيل الدخول</button>' +
      '<button type="button" class="btn g" id="ggc-lp-signup">حساب جديد</button>' +
      '<button type="button" class="btn g" id="ggc-lp-forgot">نسيت الباسورد؟</button>' +
      '<button type="button" class="btn g" id="ggc-lp-guest">كمّل كضيف</button>' +
      "</div></div>";
    document.body.appendChild(overlay);

    var errBox = overlay.querySelector("#ggc-lp-err");
    var loginBtn = overlay.querySelector("#ggc-lp-login");
    var signupBtn = overlay.querySelector("#ggc-lp-signup");

    function showPopupError(msg) {
      if (!errBox) return;
      errBox.hidden = false;
      errBox.textContent = msg;
    }
    function values(isNew) {
      var u = normalizeUsername((overlay.querySelector("#ggc-lp-user") || {}).value);
      var pass = (overlay.querySelector("#ggc-lp-pass") || {}).value || "";
      var mail = ((overlay.querySelector("#ggc-lp-email") || {}).value || "").trim();
      if (pass.length < 6) { showPopupError("الباسورد لازم 6 حروف على الأقل"); return null; }
      if (isNew) {
        if (!/^[a-z0-9_]{3,20}$/.test(u)) { showPopupError("اسم المستخدم لازم يكون من 3 لـ 20 حرف: حروف إنجليزي أو أرقام أو _"); return null; }
        if (!isEmail(mail)) { showPopupError("اكتب إيميل صح بالشكل ده: name@example.com"); return null; }
      } else if (!isEmail(mail)) {
        showPopupError("اكتب إيميل صح بالشكل ده: name@example.com");
        return null;
      }
      return { user: u, pass: pass, email: mail };
    }
    function busy(on) {
      [loginBtn, signupBtn].forEach(function (b) { if (b) b.disabled = !!on; });
      if (loginBtn) loginBtn.textContent = on ? "لحظة..." : "تسجيل الدخول";
      if (signupBtn) signupBtn.textContent = on ? "لحظة..." : "حساب جديد";
    }
    function run(isNew) {
      if (errBox) errBox.hidden = true;
      var form = values(isNew);
      if (!form) return;
      busy(true);
      var call = isNew ? signUp(form.user, form.email, form.pass) : signIn(form.email, form.pass);
      call.then(function (session) {
        busy(false);
        markPopupSeen();
        overlay.remove();
        saveSession(session);
        state.needsRelogin = false;
        state.deadSince = 0;
        state.retryDelay = 0;
        if (state.retryTimer) { clearTimeout(state.retryTimer); state.retryTimer = null; }
        paintBadge("syncing");
        loadAccount().then(function () {
          var nm = (state.account && state.account.username) || session.username || "";
          try {
            var acc = state.account || {};
            localStorage.setItem(LAST_USER_KEY, acc.email || acc.username || form.email || "");
          } catch (e) { }
          safeToast((isNew ? "أهلاً بيك يا @" : "أهلاً بيك تاني يا @") + nm);
          syncFromCloud("manual").then(function () { }, function () { });
        });
      }).catch(function (err) {
        busy(false);
        showPopupError(authErrorText(err));
      });
    }

    if (loginBtn) loginBtn.onclick = function () { run(false); };
    if (signupBtn) signupBtn.onclick = function () {
      var wrap = overlay.querySelector("#ggc-lp-name-wrap");
      if (wrap && wrap.hidden) {
        wrap.hidden = false;
        signupBtn.textContent = "إنشاء الحساب";
        var f = overlay.querySelector("#ggc-lp-user");
        if (f) f.focus();
        return;
      }
      run(true);
    };
    var forgotBtn = overlay.querySelector("#ggc-lp-forgot");
    if (forgotBtn) forgotBtn.onclick = function () {
      forgotDialog((overlay.querySelector("#ggc-lp-email") || {}).value || "");
    };
    var guestBtn = overlay.querySelector("#ggc-lp-guest");
    if (guestBtn) guestBtn.onclick = function () { markPopupSeen(); overlay.remove(); };
    /* دوسة برّه الكارت بتقفل البوب برضه، ومفيش بوب بيفضل فوق ماتش شغال */
    overlay.addEventListener("click", function (ev) {
      if (ev.target === overlay) { markPopupSeen(); overlay.remove(); }
    });
    var playWatch = setInterval(function () {
      if (!document.body.contains(overlay)) { clearInterval(playWatch); return; }
      if (document.querySelector("main.ggq")) { clearInterval(playWatch); overlay.remove(); }
    }, 400);
    var passField = overlay.querySelector("#ggc-lp-pass");
    if (passField) passField.addEventListener("keydown", function (e) { if (e.key === "Enter") run(false); });
  }

  /* إضافة/تغيير الإيميل من شاشة الحساب.
     بيتسجل على صف الحساب على طول (والدخول بيه يشتغل)، وبنسأل سوبابيز كمان
     تغيّر إيميل الدخول نفسه — دي بتبعت رسالة تأكيد على الإيميل الجديد. */
  function emailDialog() {
    var current = (state.account && state.account.email) || "";
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.setAttribute("data-ggc-dialog", "");
    overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
      "<h2>إيميل الحساب</h2>" +
      '<p>الإيميل ده هو اللي هتدخل بيه، وهو اللي بيتبعت عليه لينك الباسورد لو نسيته. اكتب إيميل بتاعك إنت، ومتكتبش إيميل حد تاني.</p>' +
      '<div class="ggc-field"><label for="ggc-em">الإيميل</label>' +
      '<input class="ggc-input" id="ggc-em" dir="ltr" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="80" placeholder="name@example.com" value="' + esc(current) + '"></div>' +
      '<div class="ggc-err" id="ggc-em-err" hidden></div>' +
      '<div class="pick-actions"><button type="button" class="btn w" id="ggc-em-save">حفظ</button>' +
      '<button type="button" class="btn g" id="ggc-em-cancel">إلغاء</button></div></div>';
    document.body.appendChild(overlay);
    var err = overlay.querySelector("#ggc-em-err");
    overlay.querySelector("#ggc-em-cancel").onclick = function () { overlay.remove(); };
    overlay.querySelector("#ggc-em-save").onclick = function () {
      var v = (overlay.querySelector("#ggc-em").value || "").trim().toLowerCase();
      if (!isEmail(v)) { err.hidden = false; err.textContent = "اكتب إيميل صح بالشكل ده: name@example.com"; return; }
      err.hidden = true;
      claimAccount(state.session, null, v).then(function () {
        var token = (state.session && state.session.access_token) || "";
        return api("/auth/v1/user", { method: "PUT", token: token, body: { email: v } })
          .then(function () { return "sent"; }, function () { return "stored"; });
      }).then(function (how) {
        overlay.remove();
        safeToast(how === "sent"
          ? "الإيميل اتسجل. هيجيلك لينك تأكيد عليه، وبعد ما تأكده الدخول هيبقى بيه."
          : "الإيميل اتسجل، والدخول بيه شغال من دلوقتي.");
        loadAccount().then(function () { ggAccountScreen(); }, function () { ggAccountScreen(); });
      }, function (e2) { err.hidden = false; err.textContent = authErrorText(e2); });
    };
  }

  /* تغيير الاسم اللي بيظهر للاعبين. مش إيميل الدخول ومش باسورد.
     بيتحفظ على صف الحساب بنفس دالة gg_claim_account اللي بيتحفظ بيها الإيميل،
     وبعدها بنحدّث نسخة الاسم في gg_public عشان البحث والأصدقاء يشوفوا الاسم الجديد. */
  function usernameDialog() {
    if (document.querySelector("[data-ggc-name]")) return;
    closeDialog();
    var current = (state.account && state.account.username) || (state.session && state.session.username) || "";
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.setAttribute("data-ggc-name", "");
    overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
      "<h2>اسم المستخدم</h2>" +
      "<p>ده الاسم اللي بيظهر للاعبين التانيين. تقدر تغيّره وقت ما تحب، والإيميل والباسورد زي ما هما.</p>" +
      '<div class="ggc-field"><label for="ggc-nm">الاسم</label>' +
      '<input class="ggc-input" id="ggc-nm" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="tarik10" value="' + esc(current) + '"></div>' +
      '<div class="ggc-err" id="ggc-nm-err" hidden></div>' +
      '<div class="pick-actions"><button type="button" class="btn w" id="ggc-nm-save">حفظ</button>' +
      '<button type="button" class="btn g" id="ggc-nm-cancel">إلغاء</button></div>' +
      '<div class="ggc-note">من 3 لـ 20 حرف: حروف إنجليزي أو أرقام أو _</div></div>';
    document.body.appendChild(overlay);
    var err = overlay.querySelector("#ggc-nm-err");
    var field = overlay.querySelector("#ggc-nm");
    var saveBtn = overlay.querySelector("#ggc-nm-save");
    overlay.querySelector("#ggc-nm-cancel").onclick = function () { overlay.remove(); };
    overlay.querySelector("#ggc-nm-save").onclick = function () {
      var v = String(field.value || "").trim();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(v)) {
        err.hidden = false; err.textContent = "الاسم من 3 لـ 20 حرف: حروف إنجليزي أو أرقام أو _"; return;
      }
      if (v.toLowerCase() === String(current || "").toLowerCase()) { overlay.remove(); return; }
      err.hidden = true;
      saveBtn.disabled = true; saveBtn.textContent = "لحظة...";
      api("/rest/v1/rpc/gg_username_available", { method: "POST", body: { p_username: v } })
        .then(function (free) {
          if (free === false) { var e = new Error("username_taken"); e.code = "username_taken"; throw e; }
          return ensureToken().then(function (s) { return claimAccount(s, v, null); });
        })
        .then(function () {
          /* بنقرا الصف من السيرفر بعد الحفظ: لو الاسم مااتغيرش (محجوز)،
             بنقول للاعب إنه محجوز بدل ما نطمّنه واسمه زي ما هو. */
          return loadAccount().then(function () {
            var got = String((state.account && state.account.username) || "");
            if (got.toLowerCase() !== v.toLowerCase()) {
              var e5 = new Error("username_taken");
              e5.code = "username_taken";
              throw e5;
            }
          });
        })
        .then(function () {
          var s = state.session;
          var serverName = (state.account && state.account.username) || v;
          if (s) { s.username = serverName; saveSession(s); }
          if (state.account) state.account.username = serverName;
          else state.account = { username: serverName, player_id: "", email: "" };
          /* نسخة الاسم في gg_public (البحث والأصدقاء). لو فشلت، النبضة اللي بعدها بتحدّثها. */
          try {
            api("/rest/v1/gg_public?user_id=eq." + encodeURIComponent(s.user_id), {
              method: "PATCH",
              token: s.access_token,
              headers: { "Prefer": "return=minimal" },
              body: { username: v }
            }).catch(function () { });
          } catch (e2) { }
          notifyName();
          overlay.remove();
          safeToast("الاسم اتغير");
          ggAccountScreen();
        }, function (e3) {
          saveBtn.disabled = false; saveBtn.textContent = "حفظ";
          err.hidden = false;
          err.textContent = /taken|duplicate|23505/i.test(String((e3 && e3.code) || "") + " " + String((e3 && e3.message) || ""))
            ? "الاسم ده محجوز، جرّب اسم تاني."
            : authErrorText(e3);
        });
    };
    if (field) {
      field.focus();
      try { field.setSelectionRange(field.value.length, field.value.length); } catch (e) { }
    }
  }

  /* ---------- تواصل معنا ---------- */
  /* الرسالة بتتسجل على السيرفر في صندوق الشكاوى والاقتراحات (gg_feedback_add).
     اللعبة بتضيف بس ومش بتقرا حاجة، والقراءة لصاحب اللعبة من لوحة التحكم. */
  function contactPlatform() {
    var ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "Android";
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iPhone";
    return "Web";
  }

  function contactDialog() {
    if (document.querySelector("[data-ggc-contact]")) return;
    closeDialog();
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.setAttribute("data-ggc-contact", "");
    overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
      "<h2>تواصل معنا</h2>" +
      "<p>اكتب المشكلة أو الاقتراح، والرسالة بتوصل لصاحب اللعبة.</p>" +
      '<div class="ggc-field"><label for="ggc-msg">رسالتك</label>' +
      '<textarea class="ggc-input ggc-msg" id="ggc-msg" maxlength="1200" placeholder="اكتب هنا..."></textarea></div>' +
      '<div class="ggc-err" id="ggc-msg-err" hidden></div>' +
      '<div class="pick-actions">' +
      '<button type="button" class="btn w" id="ggc-msg-send">ابعت</button>' +
      '<button type="button" class="btn g" id="ggc-msg-cancel">إلغاء</button></div></div>';
    document.body.appendChild(overlay);
    var err = overlay.querySelector("#ggc-msg-err");
    var box = overlay.querySelector("#ggc-msg");
    var sendBtn = overlay.querySelector("#ggc-msg-send");
    overlay.querySelector("#ggc-msg-cancel").onclick = function () { overlay.remove(); };
    overlay.querySelector("#ggc-msg-send").onclick = function () {
      var text = String(box.value || "").trim();
      if (text.length < 3) { err.hidden = false; err.textContent = "اكتب رسالتك الأول."; box.focus(); return; }
      if (!state.session || !state.session.access_token) {
        err.hidden = false; err.textContent = "سجّل دخول الأول، وبعدها ابعتلنا من حسابك.";
        return;
      }
      err.hidden = true;
      sendBtn.disabled = true; sendBtn.textContent = "بيبعت...";
      ensureToken().then(function (s) {
        return api("/rest/v1/rpc/gg_feedback_add", {
          method: "POST",
          token: s.access_token,
          body: { p_message: text, p_platform: contactPlatform() }
        });
      }).then(function (res) {
        var ok = res === true || !!(res && (res.ok === true || (Array.isArray(res) && res[0] && res[0].ok === true)));
        if (!ok) {
          var why = (res && (res.error || (Array.isArray(res) && res[0] && res[0].error))) || "";
          throw Object.assign(new Error(why || "send_failed"), { code: why });
        }
        overlay.remove();
        safeToast("وصلتنا رسالتك، شكرًا");
      }).catch(function (e) {
        sendBtn.disabled = false; sendBtn.textContent = "ابعت";
        err.hidden = false;
        var code = String((e && e.code) || "") + " " + String((e && e.message) || "");
        if (/too_many/i.test(code)) err.textContent = "وصلتنا رسايل كتير من حسابك. جرّب تاني بعد شوية.";
        else if (/not_signed_in|no_session|needs_relogin|permission|401|JWT/i.test(code)) err.textContent = "سجّل دخول الأول، وبعدها ابعتلنا من حسابك.";
        else err.textContent = "مش قادر أبعت دلوقتي. جرّب تاني.";
      });
    };
    if (box) box.focus();
  }

  /* ---------- ردود الإدارة: بتروح إشعار في صندوق الإشعارات العادي ---------- */
  function feedbackItems(res) {
    if (res && res.items) return res.items;
    if (Array.isArray(res) && res[0] && res[0].items) return res[0].items;
    return [];
  }

  /* ملفات اللعبة بتتحمّل بالترتيب بعد ما الصفحة تقف، فممكن صندوق الإشعارات
     (05c-gift-hub) ميكونش جاهز أول ما بنزامن. بنستنى لحد ما يبقى موجود
     بدل ما نبلع الإشعار. */
  function deliverReplyNotifs(fresh, tries) {
    tries = tries || 0;
    if (typeof window.ggNotifySupport === "function") {
      fresh.forEach(function (r) {
        window.ggNotifySupport({
          id: "fb-" + r.id + "-" + (r.replied_at || ""),
          reply: String(r.reply_text || ""),
          message: String(r.message || ""),
          ts: r.replied_at ? new Date(r.replied_at).getTime() : Date.now()
        });
      });
      return Promise.resolve(true);
    }
    if (tries >= 24) return Promise.resolve(false);
    return new Promise(function (resolve) {
      setTimeout(function () { resolve(deliverReplyNotifs(fresh, tries + 1)); }, 250);
    });
  }

  /* بنقرا رسايل اللاعب من السيرفر، وكل رد جديد بيتحول إشعار محلي في الجرس
     (مرة واحدة لكل رد — التعريف في ggNotifySupport بالـ id). وبعد ما الإشعار
     يتحط فعلاً، بنعلّم السيرفر إن الردود اتقريت عشان مايتضافش تاني. */
  function syncSupportReplies() {
    var s0 = state.session;
    if (!s0 || !s0.access_token) return Promise.resolve();
    var token = "";
    return ensureToken().then(function (s) {
      token = s.access_token;
      return api("/rest/v1/rpc/gg_feedback_mine", { method: "POST", token: token, body: {} });
    }).then(function (res) {
      var fresh = feedbackItems(res).filter(function (r) { return r && r.reply_text && r.unseen; });
      if (!fresh.length) return null;
      return deliverReplyNotifs(fresh, 0).then(function (placed) {
        if (!placed) return null;
        return api("/rest/v1/rpc/gg_feedback_seen", { method: "POST", token: token, body: {} });
      });
    }).catch(function () { });
  }

  /* ---------- نسيت الباسورد ---------- */
  function gameUrl() {
    try { return location.origin + location.pathname; } catch (e) { return ""; }
  }

  function forgotDialog(prefill) {
    if (document.querySelector("[data-ggc-forgot]")) return;
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.setAttribute("data-ggc-forgot", "");
    overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
      "<h2>نسيت الباسورد؟</h2>" +
      "<p>اكتب إيميل حسابك، وهيبعتلك لينك تغيّر منه الباسورد.</p>" +
      '<div class="ggc-field"><label for="ggc-fp-email">الإيميل</label>' +
      '<input class="ggc-input" id="ggc-fp-email" dir="ltr" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="80" placeholder="name@example.com" value="' + esc(prefill || "") + '"></div>' +
      '<div class="ggc-err" id="ggc-fp-err" hidden></div>' +
      '<div class="pick-actions"><button type="button" class="btn w" id="ggc-fp-go">ابعت اللينك</button>' +
      '<button type="button" class="btn g" id="ggc-fp-cancel">إلغاء</button></div></div>';
    document.body.appendChild(overlay);
    var err = overlay.querySelector("#ggc-fp-err");
    overlay.querySelector("#ggc-fp-cancel").onclick = function () { overlay.remove(); };
    overlay.querySelector("#ggc-fp-go").onclick = function () {
      var v = (overlay.querySelector("#ggc-fp-email").value || "").trim().toLowerCase();
      if (!isEmail(v)) { err.hidden = false; err.textContent = "اكتب إيميل صح بالشكل ده: name@example.com"; return; }
      err.hidden = true;
      var body = { email: v };
      var back = gameUrl();
      if (back) body.redirect_to = back;
      api("/auth/v1/recover", { method: "POST", body: body }).then(function () {
        overlay.remove();
        dialog("شوف إيميلك", ["لو الإيميل ده على حساب عندنا، هيجيلك لينك خلال دقيقة. لو ماجالكش، بص في الـ Spam أو كلّم صاحب اللعبة."], [{ label: "تمام", kind: "w" }]);
      }, function (e2) { err.hidden = false; err.textContent = authErrorText(e2); });
    };
  }

  /* ---------- لينك الباسورد اللي راجع من الإيميل ---------- */
  function recoveryFromHash() {
    var h = "";
    try { h = String(location.hash || ""); } catch (e) { return false; }
    if (h.indexOf("access_token=") < 0 || h.indexOf("type=recovery") < 0) return false;
    var q = {};
    h.replace(/^#/, "").split("&").forEach(function (kv) {
      var i = kv.indexOf("=");
      if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    });
    if (!q.access_token) return false;
    /* الـ user_id من جوه التوكن نفسه، عشان الجلسة تبقى كاملة من غير شبكة */
    var uid = "";
    try {
      var parts = String(q.access_token).split(".");
      if (parts.length > 2) {
        var b = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        while (b.length % 4) b += "=";
        var payload = JSON.parse(atob(b));
        uid = payload.sub || "";
      }
    } catch (e) { }
    var s = {
      access_token: q.access_token,
      refresh_token: q.refresh_token || "",
      expires_at: Date.now() + 3000000,
      user_id: uid,
      username: ""
    };
    state.session = s;
    saveSession(s);
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { }
    api("/auth/v1/user", { token: s.access_token }).then(function (u) {
      if (u && u.id) { s.user_id = u.id; saveSession(s); }
    }).catch(function () { });
    setTimeout(newPasswordDialog, 1200);
    return true;
  }

  function newPasswordDialog() {
    if (document.querySelector("[data-ggc-newpass]")) return;
    var overlay = document.createElement("div");
    overlay.className = "pick-overlay";
    overlay.setAttribute("data-ggc-newpass", "");
    overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
      "<h2>باسورد جديد</h2>" +
      "<p>اكتب الباسورد الجديد لحسابك. هيتغير على طول، وهتدخل بيه من أي جهاز.</p>" +
      '<div class="ggc-field"><label for="ggc-np1">الباسورد الجديد</label>' +
      '<input class="ggc-input" id="ggc-np1" type="password" dir="ltr" autocomplete="new-password" maxlength="64"></div>' +
      '<div class="ggc-field"><label for="ggc-np2">تأكيد الباسورد</label>' +
      '<input class="ggc-input" id="ggc-np2" type="password" dir="ltr" autocomplete="new-password" maxlength="64"></div>' +
      '<div class="ggc-err" id="ggc-np-err" hidden></div>' +
      '<div class="pick-actions"><button type="button" class="btn w" id="ggc-np-save">حفظ</button>' +
      '<button type="button" class="btn g" id="ggc-np-later">بعدين</button></div></div>';
    document.body.appendChild(overlay);
    var err = overlay.querySelector("#ggc-np-err");
    overlay.querySelector("#ggc-np-later").onclick = function () { overlay.remove(); };
    overlay.querySelector("#ggc-np-save").onclick = function () {
      var p1 = overlay.querySelector("#ggc-np1").value || "";
      var p2 = overlay.querySelector("#ggc-np2").value || "";
      if (p1.length < 6) { err.hidden = false; err.textContent = "الباسورد لازم 6 حروف على الأقل"; return; }
      if (p1 !== p2) { err.hidden = false; err.textContent = "الباسوردين مش زي بعض"; return; }
      err.hidden = true;
      var token = (state.session && state.session.access_token) || "";
      api("/auth/v1/user", { method: "PUT", token: token, body: { password: p1 } }).then(function () {
        overlay.remove();
        safeToast("الباسورد اتغير. بندخّلك على حسابك...");
        setTimeout(function () { try { location.reload(); } catch (e) { } }, 800);
      }, function (e2) { err.hidden = false; err.textContent = authErrorText(e2); });
    };
  }

  function showError(msg) {
    var box = document.getElementById("ggc-err");
    if (!box) { safeToast(msg); return; }
    box.hidden = false;
    box.textContent = msg;
  }

  function authErrorText(err) {
    var code = String((err && err.code) || "");
    var msg = String((err && err.message) || "");
    var all = code + " " + msg;
    if (/user_already_exists|already registered|already been registered/i.test(all)) return "الإيميل ده معمول بيه حساب قبل كده. اضغط \"تسجيل الدخول\" بدل حساب جديد.";
    if (/invalid_credentials|Invalid login credentials/i.test(all)) return "الإيميل أو الباسورد غلط.";
    if (/email_address_invalid/i.test(all)) return "الإيميل ده مش مقبول. جرّب إيميل حقيقي (Gmail مثلاً) — سوبابيز بترفض example.com.";
    if (/bad_login/i.test(code)) return "اكتب الإيميل والباسورد.";
    if (/email_not_confirmed/i.test(all)) return "الحساب اتعمل بس محتاج تأكيد البريد. لازم تقفل خيار تأكيد الإيميل في إعدادات سوبابيز (Authentication ← Sign In / Providers ← Email ← Confirm email) وبعدين جرّب تدخل تاني.";
    if (/email_address_invalid/i.test(all)) return "اسم المستخدم مش مقبول. جرّب حروف إنجليزي وأرقام بس.";
    if (/weak_password|Password should be at least|password_too_short/i.test(all)) return "الباسورد ضعيف، لازم 6 حروف على الأقل.";
    if (/gg_rate_limited/i.test(all)) return "محاولات كتير في وقت قصير. استنى كام دقيقة وجرّب تاني.";
    if (/gg_rate_limited/i.test(all)) return "محاولات كتير في وقت قصير. استنى كام دقيقة وجرّب تاني.";
    if (/over_email_send_rate_limit|over_request_rate_limit|rate limit/i.test(all)) return "الطلبات كتير مؤقتًا. استنى شوية وجرّب تاني.";
    if (/signup_disabled/i.test(all)) return "التسجيل مقفول في إعدادات المشروع.";
    if (/Failed to fetch|NetworkError|Load failed|network error/i.test(msg)) return "مفيش اتصال بالإنترنت. جرّب تاني لما الشبكة ترجع.";
    if (code === "no_session") return "الحساب اتعمل بس مفيش جلسة. اتأكد إن تأكيد الإيميل مقفول في إعدادات سوبابيز.";
    if (/bad_email/i.test(code)) return "الإيميل مش مظبوط. اكتبه بالشكل ده: name@example.com";
    if (/email_taken/i.test(code + " " + msg)) return "الإيميل ده مستخدم في حساب تاني. جرّب إيميل تاني.";
    if (/username_taken/i.test(code + " " + msg)) return "اسم المستخدم ده محجوز. جرّب اسم تاني.";
    if (code === "needs_relogin") return "الجلسة محتاجة دخول تاني. اضغط \"دخول تاني\" واكتب الباسورد، وتقدمك مش هيضيع.";
    if (/invalid_grant|refresh_token|refresh token|Invalid JWT|Session from session_id claim|session_not_found/i.test(all) ||
      (/validation_failed/i.test(all) && /token/i.test(all))) {
      return "الجلسة محتاجة تتجدّد. بنحاول لوحدنا، ولو مافيش فايدة اضغط \"دخول تاني\" واكتب الباسورد. تقدمك على الجهاز زي ما هو.";
    }
    if (/Failed to fetch|NetworkError|Load failed|network error/i.test(msg)) return "مفيش اتصال بالإنترنت. جرّب تاني لما الشبكة ترجع.";
    /* ممنوع نعرض رسالة سوبابيز الإنجليزي على اللاعب */
    if (code || (err && err.status)) return "حصلت مشكلة في الاتصال بالسحابة. جرّب تاني بعد شوية.";
    return msg || "حصل خطأ، جرّب تاني.";
  }

  function normalizeUsername(raw) {
    var u = String(raw || "").trim().toLowerCase().replace(/\s+/g, "_");
    return u;
  }

  function readForm(isNew) {
    var user = normalizeUsername((document.getElementById("ggc-user") || {}).value);
    var pass = (document.getElementById("ggc-pass") || {}).value || "";
    var email = ((document.getElementById("ggc-email") || {}).value || "").trim();
    if (isNew) {
      if (!/^[a-z0-9_]{3,20}$/.test(user)) {
        showError("اسم المستخدم لازم يكون من 3 لـ 20 حرف: حروف إنجليزي أو أرقام أو _");
        return null;
      }
      if (!isEmail(email)) { showError("اكتب إيميل صح بالشكل ده: name@example.com"); return null; }
    } else if (!isEmail(email)) {
      showError("اكتب إيميل صح بالشكل ده: name@example.com");
      return null;
    }
    if (pass.length < 6) { showError("الباسورد لازم 6 حروف على الأقل"); return null; }
    return { user: user, pass: pass, email: email };
  }

  function afterAuth(session, isNew) {
    saveSession(session);
    markPopupSeen();
    ensureAccount();
    try { localStorage.setItem(LAST_USER_KEY, session.username || ""); } catch (e) { }
    paintBadge("ok");
    state.ready = false;
    loadAccount().then(function () {
      try {
        var acc = state.account || {};
        localStorage.setItem(LAST_USER_KEY, acc.email || acc.username || session.username || "");
      } catch (e) { }
      return syncFromCloud("manual");
    }).then(function () {
      if (isNew) safeToast("تم إنشاء الحساب");
      if (document.getElementById("ggc-back")) ggAccountScreen();
    }).catch(function (err) {
      showError(authErrorText(err));
      ggAccountScreen();
    });
  }

  function bindGuestScreen() {
    var back = document.getElementById("ggc-back");
    if (back) back.onclick = function () { return navBack(screenHome); };
    var errBox = document.getElementById("ggc-err");
    var signupBtn = document.getElementById("ggc-signup");
    var loginBtn = document.getElementById("ggc-login");
    function busy(on) {
      [signupBtn, loginBtn].forEach(function (b) { if (b) b.disabled = !!on; });
      if (signupBtn) signupBtn.textContent = on ? "لحظة..." : "إنشاء حساب جديد";
      if (loginBtn) loginBtn.textContent = on ? "لحظة..." : "تسجيل الدخول";
    }
    function run(isNew) {
      if (errBox) errBox.hidden = true;
      var form = readForm(isNew);
      if (!form) return;
      busy(true);
      var call = isNew ? signUp(form.user, form.email, form.pass) : signIn(form.email, form.pass);
      call.then(function (session) {
        busy(false);
        afterAuth(session, isNew);
      }).catch(function (err) {
        busy(false);
        showError(authErrorText(err));
      });
    }
    var nameWrap = document.getElementById("ggc-user-wrap");
    if (signupBtn) signupBtn.onclick = function () {
      /* أول ضغطة بتفتح خانة اسم المستخدم، والتانية بتنشئ الحساب */
      if (nameWrap && nameWrap.hidden) {
        nameWrap.hidden = false;
        signupBtn.textContent = "إنشاء الحساب";
        var f = document.getElementById("ggc-user");
        if (f) f.focus();
        return;
      }
      run(true);
    };
    if (loginBtn) loginBtn.onclick = function () { run(false); };
    var forgotBtn = document.getElementById("ggc-forgot");
    if (forgotBtn) forgotBtn.onclick = function () {
      forgotDialog((document.getElementById("ggc-email") || {}).value || "");
    };
    var pass = document.getElementById("ggc-pass");
    if (pass) pass.addEventListener("keydown", function (e) { if (e.key === "Enter") run(false); });
  }

  function bindUserScreen() {
    var back = document.getElementById("ggc-back");
    if (back) back.onclick = function () { return navBack(screenHome); };

    var installBtn = document.getElementById("ggc-install");
    if (installBtn) installBtn.onclick = function () { openInstallGuide(true); };
    var copyBtn = document.getElementById("ggc-copy");
    if (copyBtn) copyBtn.onclick = function () {
      var id = (state.account && state.account.player_id) || "";
      if (!id) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(id);
        else {
          var ta = document.createElement("textarea");
          ta.value = id; document.body.appendChild(ta); ta.select();
          document.execCommand("copy"); ta.remove();
        }
        safeToast("الـ ID اتنسخ");
      } catch (e) { safeToast("مش قادر أنسخ، اكتبه بإيدك: " + id); }
    };
    var mailBtn = document.getElementById("ggc-editmail");
    if (mailBtn) mailBtn.onclick = emailDialog;
    var nameBtn = document.getElementById("ggc-editname");
    if (nameBtn) nameBtn.onclick = usernameDialog;


    var reloginBtn = document.getElementById("ggc-relogin");
    if (reloginBtn) reloginBtn.onclick = reloginDialog;

    var passBtn = document.getElementById("ggc-passwd");
    if (passBtn) passBtn.onclick = function () {
      dialog("تغيير الباسورد",
        ["اكتب الباسورد الجديد. هيتغير على الحساب فورًا، وهتحتاج تدخل بيه بعد كده من أي جهاز."],
        [{
          label: "متابعة", kind: "w", run: function () {
            var overlay = document.createElement("div");
            overlay.className = "pick-overlay";
            overlay.setAttribute("data-ggc-dialog", "");
            overlay.innerHTML = '<div class="pick-dialog ggc-dialog" role="dialog" aria-modal="true">' +
              "<h2>الباسورد الجديد</h2>" +
              '<div class="ggc-field"><label for="ggc-newpass">الباسورد</label><input class="ggc-input" id="ggc-newpass" type="password" dir="ltr" autocomplete="new-password" maxlength="64"></div>' +
              '<div class="ggc-field"><label for="ggc-newpass2">تأكيد الباسورد</label><input class="ggc-input" id="ggc-newpass2" type="password" dir="ltr" autocomplete="new-password" maxlength="64"></div>' +
              '<div class="ggc-err" id="ggc-passerr" hidden></div>' +
              '<div class="pick-actions"><button type="button" class="btn w" id="ggc-savenew">حفظ</button>' +
              '<button type="button" class="btn g" id="ggc-cancelnew">إلغاء</button></div></div>';
            document.body.appendChild(overlay);
            overlay.querySelector("#ggc-cancelnew").onclick = function () { overlay.remove(); };
            overlay.querySelector("#ggc-savenew").onclick = function () {
              var p1 = overlay.querySelector("#ggc-newpass").value || "";
              var p2 = overlay.querySelector("#ggc-newpass2").value || "";
              var err = overlay.querySelector("#ggc-passerr");
              if (p1.length < 6) { err.hidden = false; err.textContent = "الباسورد لازم 6 حروف على الأقل"; return; }
              if (p1 !== p2) { err.hidden = false; err.textContent = "الباسوردين مش زي بعض"; return; }
              err.hidden = true;
              ensureToken().then(function (s) {
                return api("/auth/v1/user", { method: "PUT", token: s.access_token, body: { password: p1 } });
              }).then(function () {
                overlay.remove();
                safeToast("تم تغيير الباسورد");
              }).catch(function (e) {
                err.hidden = false;
                err.textContent = authErrorText(e);
              });
            };
          }
        }, { label: "إلغاء", kind: "g", run: function () { } }]);
    };

    var outBtn = document.getElementById("ggc-logout");
    if (outBtn) outBtn.onclick = function () {
      dialog("تسجيل خروج؟",
        ["تقدمك هيفضل محفوظ على الحساب في السحابة. اللي على الجهاز ده هيفضل زي ما هو كمان، فتقدر تلعب من غير حساب."],
        [{
          label: "تسجيل الخروج", kind: "w", run: function () {
            var s = state.session;
            clearSession();
            paintBadge("guest");
            if (s && s.access_token) {
              api("/auth/v1/logout", { method: "POST", token: s.access_token }).catch(function () { });
            }
            safeToast("تم تسجيل الخروج");
            ggAccountScreen();
          }
        }, { label: "إلغاء", kind: "g", run: function () { } }]);
    };
  }

  /* ---------- تعارض بين الجهاز والحساب ---------- */
  /* السيرفر هو الأصل: مفيش خيار «امسح التقدم التاني» خالص. بنحتفظ بنسخة من تقدم
     الجهاز محليًا (احتياطي، من غير ما يظهر للاعب) وبعدين بنظبط الجهاز على تقدم
     الحساب — من غير مسح لأي حاجة ومن غير سؤال. */
  function askConflict(row, cloudData, opts) {
    try {
      var local = snapshot();
      if (local) localStorage.setItem("gg_device_backup_v1", JSON.stringify({ at: Date.now(), data: local }));
    } catch (e) { }
    adoptCloud(row, cloudData, opts || { dropped: true });
  }

  /* ---------- مسح البيانات من اللعبة وهو مسجّل ----------
     السيرفر هو الأصل في اللعبة كلها: بيانات الجهاز اتمسحت → بنرجّع تقدم الحساب
     تلقائيًا. مفيش خيار «امسح تقدم الحساب» خالص. */
  function askReset() {
    var meta = getMeta();
    delete meta.pendingReset;
    saveMeta(meta);
    state.ready = false;
    safeToast("بيانات الجهاز اتمسحت — بنرجّع تقدم حسابك");
    syncFromCloud("manual").catch(function () { });
  }

  /* ---------- متابعة التغييرات ---------- */
  function startPolling() {
    if (state.timer) return;
    state.timer = setInterval(function () {
      /* نجدّد الجلسة قبل ما تنتهي بدقيقتين، مش وقت الرفع بالظبط */
      if (state.session && state.session.expires_at && state.session.expires_at - Date.now() < 120000) {
        refreshSession().catch(function () { });
      }
      tick();
    }, POLL_MS);
    /* Keep other signed-in devices in sync automatically while online. */
    state.pullTimer = setInterval(function () {
      if (state.session && state.ready && navigator.onLine !== false && !document.hidden) {
        syncFromCloud("auto").catch(function () { });
      }
    }, 15000);
    window.addEventListener("online", function () {
      if (state.session) syncFromCloud("auto").catch(function () { });
      else tick();
    });
    window.addEventListener("storage", function (event) {
      if (!event || event.key !== SESSION_KEY) return;
      var stored = readSession();
      if (stored) {
        state.session = stored; state.ready = true;
        state.needsRelogin = false; state.deadSince = 0; state.retryDelay = 0;
        if (state.retryTimer) { clearTimeout(state.retryTimer); state.retryTimer = null; }
        paintBadge("ok");
      }
      else if (state.session) { state.session = null; state.ready = false; paintBadge("guest"); }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { if (state.session && state.ready) pushNow(); }
      else {
        tick();
        if (state.session && navigator.onLine !== false) syncFromCloud("auto").catch(function () { });
      }
    });
    window.addEventListener("pagehide", function () {
      if (state.session && state.ready) pushNow({ keepalive: true });
    });
  }

  /* ---------- اعتراض مسح التقدم عشان نعرف إنه عمل Reset ---------- */
  try {
    var _removeItem = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      try {
        if (key === "gg_guest_progress_v1" && readSession()) {
          var m = getMeta();
          m.pendingReset = Date.now();
          saveMeta(m);
        }
      } catch (e) { }
      return _removeItem.apply(this, arguments);
    };
  } catch (e) { }

  /* ---------- التشغيل ---------- */
  function boot() {
    clubBoot();
    injectStyle();
    recoveryFromHash();
    injectHomeButton();
    try {
      var appNode = appEl();
      if (appNode && window.MutationObserver) {
        new MutationObserver(function () { injectHomeButton(); }).observe(appNode, { childList: true });
      }
    } catch (e) { }
    setTimeout(maybeShowInstallGuide, 3000);
    state.session = readSession();
    if (state.session) saveSession(state.session);
    notifyName();
    if (state.session) {
      /* بنقرا صف الحساب الأول: الاسم اللي على السيرفر هو الحقيقة،
         فجهاز تاني بيفتح باسم اللاعب الجديد قبل أي مزامنة. */
      loadAccount().then(function () { ensureAccount(); syncSupportReplies(); }, function () { ensureAccount(); syncSupportReplies(); });
    }
    state.pushedSig = getMeta().pushedSig || "";
    if (!state.session) { paintBadge("guest"); startPolling(); maybeLoginPopup(); return; }
    var meta = getMeta();
    if (meta.pendingReset && Date.now() - meta.pendingReset < 20 * 60 * 1000) {
      paintBadge("ok");
      setTimeout(askReset, 900);
      startPolling();
      maybeLoginPopup();
      return;
    }
    syncFromCloud("boot").then(startPolling, function () { startPolling(); });
    maybeLoginPopup();
  }

  window.ggCloud = {
    open: openAccount,
    contact: contactDialog,
    syncReplies: function () { return syncSupportReplies(); },
    sync: function () { return syncFromCloud("manual"); },
    signOut: function () { clearSession(); paintBadge("guest"); },
    /* «دخول تاني»: الباسورد بس، من غير ما نمسح أي تقدم على الجهاز. */
    relogin: reloginDialog,
    /* شاشة الدخول/الحساب الجديد للضيف (اللي عنده موسم أو أي حاجة محتاجة حساب). */
    login: showLoginPopup,
    session: function () { return state.session; },
    /* الاسم الحقيقي للهيدر ("" = لسه مش عارفينه) وتسجيل التغيير عليه. */
    name: accountName,
    signedIn: hasSession,
    onName: onName,
    /* نداء دالة على السيرفر بتوكن اللاعب (للمكافآت والباس). بيرفض لو مفيش تسجيل دخول. */
    rpc: function (name, body) {
      return ensureToken().then(function (s) {
        return api("/rest/v1/rpc/" + encodeURIComponent(name), { method: "POST", token: s.access_token, body: body || {} });
      });
    },
    /* nada2 Edge Function with the player token (GG season on the server). */
    fn: function (name, body) {
      return ensureToken().then(function (s) {
        return api("/functions/v1/" + encodeURIComponent(name), { method: "POST", token: s.access_token, body: body || {} });
      });
    },
    status: function () { return { ready: state.ready, syncing: state.syncing, needsRelogin: state.needsRelogin, error: state.lastError, lastSyncAt: state.lastSyncAt }; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

