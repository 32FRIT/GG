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
    /* اسم المستخدم بيتحوّل لإيميل وهمي: <username>@32frit.github.io
       سوبابيز بترفض الدومينات الوهمية زي .local، والدومين ده بتاعك ومقبول. */
    domain: "32frit.github.io",
    table: "gg_profiles"
  };

  var SESSION_KEY = "ggcloud_session_v1";   /* مش بيبدأ بـ gg_ فزرار "مسح البيانات" مابيمسحوش */
  var META_KEY = "ggcloud_meta_v1";
  var DEVICE_KEY = "ggcloud_device_v1";
  var SKIP = {
    "ggcloud_session_v1": 1, "ggcloud_meta_v1": 1, "ggcloud_device_v1": 1,
    "gg_asset_hashes_v1": 1, "gg_assets_v1": 1   /* كاش صور على الجهاز، مش تقدم */
  };
  var POLL_MS = 4000;
  var PUSH_DELAY = 1200;
  var MAX_BYTES = 600000;

  var state = {
    session: null,
    ready: false,       /* true بعد أول مزامنة ناجحة مع السحابة */
    busy: false,        /* عملية سحب/مقارنة شغالة */
    syncing: false,     /* رفع شغال */
    paused: false,      /* بنكتب بيانات السحابة على الجهاز */
    pushedSig: "",
    timer: null,
    pushTimer: null,
    lastError: "",
    lastSyncAt: 0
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
      try { out[k] = localStorage.getItem(k); } catch (e) { }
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
  }
  function clearSession() { state.session = null; state.ready = false; try { localStorage.removeItem(SESSION_KEY); } catch (e) { } }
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

  function emailFor(username) { return String(username).toLowerCase() + "@" + CFG.domain; }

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

  function signUp(username, password) {
    return api("/auth/v1/signup", { method: "POST", body: { email: emailFor(username), password: password } })
      .then(function (json) {
        var s = sessionFrom(json, username);
        if (!s) { var e = new Error("no_session"); e.code = "no_session"; throw e; }
        return s;
      });
  }

  function signIn(username, password) {
    return api("/auth/v1/token?grant_type=password", { method: "POST", body: { email: emailFor(username), password: password } })
      .then(function (json) {
        var s = sessionFrom(json, username);
        if (!s) { var e = new Error("no_session"); e.code = "no_session"; throw e; }
        return s;
      });
  }

  function refreshSession() {
    var s = state.session;
    if (!s || !s.refresh_token) return Promise.reject(new Error("no_session"));
    return api("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh_token } })
      .then(function (json) {
        var next = sessionFrom(json, s.username);
        if (!next) throw new Error("refresh_failed");
        saveSession(next);
        return next;
      });
  }

  function ensureToken() {
    var s = state.session;
    if (!s) return Promise.reject(new Error("no_session"));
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
          username: s.username || "",
          username_lower: String(s.username || "").toLowerCase(),
          data: data,
          device: deviceTag()
        }]
      });
    }).then(function (rows) { return Array.isArray(rows) && rows[0] ? rows[0] : null; });
  }

  /* ---------- كتابة بيانات السحابة على الجهاز ---------- */
  function applyData(data) {
    state.paused = true;
    try {
      allKeys().forEach(function (k) {
        if (isGameKey(k) && !Object.prototype.hasOwnProperty.call(data, k)) localStorage.removeItem(k);
      });
      Object.keys(data).forEach(function (k) {
        if (typeof data[k] === "string") localStorage.setItem(k, data[k]);
      });
    } finally { state.paused = false; }
  }

  function adoptCloud(row, data) {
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
    safeToast("تم تنزيل تقدم الحساب");
    setTimeout(function () { location.reload(); }, 400);
  }

  /* ---------- الرفع ---------- */
  function pushNow(opts) {
    opts = opts || {};
    if (!state.session) return Promise.resolve(false);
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
    return saveProfile(data, opts.keepalive).then(function (row) {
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
      state.lastError = err && err.message ? err.message : "خطأ";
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
    if (sigOf(snapshot()) === state.pushedSig) return;
    paintBadge("pending");
    schedulePush();
  }

  function handleAuthError(err) {
    var code = (err && err.code) || "";
    if (code === "PGRST301" || (err && err.status === 401)) {
      /* التوكن انتهى أو الجلسة اتلغت */
      if (state.session && state.session.refresh_token) {
        refreshSession().then(function () { state.ready = true; }).catch(function () { clearSession(); paintBadge("guest"); });
      }
    }
  }

  /* ---------- المزامنة الكاملة (وقت الفتح أو بزرار) ---------- */
  function syncFromCloud(reason) {
    if (!state.session) return Promise.resolve();
    if (state.busy) return Promise.resolve();
    state.busy = true;
    paintBadge("syncing");
    return fetchProfile().then(function (row) {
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
      if (progressEmpty(localData)) { adoptCloud(row, cloudData); return; }
      if (progressEmpty(cloudData)) { return pushNow({ force: true }); }
      /* الجهاز ده لسه ماشافش الحساب ده قبل كده: تقدمين مختلفين = اسأل */
      if (!seen) { askConflict(row, cloudData); return; }
      if (cloudChanged && localChanged) { askConflict(row, cloudData); return; }
      if (cloudChanged) { adoptCloud(row, cloudData); return; }
      return pushNow({ force: true });
    }).catch(function (err) {
      state.busy = false;
      state.lastError = (err && err.message) || "خطأ";
      paintBadge("bad");
      handleAuthError(err);
      if (reason === "manual") throw err;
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
      ".ggc-acc-head{display:flex;align-items:center;justify-content:space-between;gap:12px}",
      ".ggc-acc-user{display:flex;align-items:center;gap:10px}",
      ".ggc-avatar{width:46px;height:46px;border-radius:15px;display:grid;place-items:center;background:linear-gradient(150deg,#123a26,#0d2418);border:1px solid rgba(46,224,138,.35);font-size:19px;font-weight:900;color:var(--ac)}",
      ".ggc-acc-name{font-size:16px;font-weight:900;direction:ltr;text-align:right}",
      ".ggc-acc-sub{color:var(--mu);font-size:11.5px;font-weight:700;margin-top:2px}"
    ].join("\n");
    var el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = css;
    (document.head || document.documentElement).appendChild(el);
  }

  function paintBadge(kind) {
    var dot = document.querySelector("[data-ggc-dot]");
    if (!dot) return;
    if (!state.session || kind === "guest") { dot.hidden = true; return; }
    dot.hidden = false;
    dot.className = "ggc-dot" + (kind === "bad" ? " bad" : kind === "pending" || kind === "syncing" ? " warn" : "");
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

  /* ---------- شاشة الحساب ---------- */
  function openAccount() {
    try { if (typeof _origPush === "function") _origPush(ggAccountScreen); } catch (e) { }
    ggAccountScreen();
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function timeAgo(ts) {
    if (!ts) return "—";
    var diff = Math.max(0, Date.now() - ts);
    if (diff < 60000) return "دلوقتي";
    var m = Math.floor(diff / 60000);
    if (m < 60) return "من " + m + " دقيقة";
    var h = Math.floor(m / 60);
    if (h < 24) return "من " + h + " ساعة";
    return "من " + Math.floor(h / 24) + " يوم";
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
        '<div class="ggc-field"><label for="ggc-user">اسم المستخدم</label>' +
        '<input class="ggc-input" id="ggc-user" dir="ltr" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="tarik10"></div>' +
        '<div class="ggc-field"><label for="ggc-pass">الباسورد</label>' +
        '<input class="ggc-input" id="ggc-pass" type="password" dir="ltr" autocomplete="current-password" maxlength="64" placeholder="••••••"></div>' +
        '<div class="ggc-err" id="ggc-err" hidden></div>' +
        '<button class="btn w mt" id="ggc-login">تسجيل الدخول</button>' +
        '<button class="btn g w mt" id="ggc-signup">إنشاء حساب جديد</button>' +
        '<div class="ggc-note">الاسم بحروف إنجليزي أو أرقام أو _ ، من 3 لـ 20 حرف، وبيتحوّل لحروف صغيرة. الباسورد 6 حروف على الأقل. متكتبش باسورد بتاع حساب مهم عندك.</div>';
      bindGuestScreen();
      return;
    }
    var meta = getMeta();
    var statusText = state.syncing || state.busy ? "بيزامن..." :
      state.lastError ? "مشكلة في المزامنة" :
        (state.pushedSig && sigOf(snapshot()) !== state.pushedSig ? "بيترفع..." : "متزامن");
    host.innerHTML = '' +
      '<div class="hdr"><div class="l"><span class="pos">الحساب</span></div>' + back + "</div>" +
      '<div class="ggc-acc-head">' +
      '<div class="ggc-acc-user"><div class="ggc-avatar">' + esc(String(session.username || "?").charAt(0).toUpperCase()) + '</div>' +
      '<div><div class="ggc-acc-name">@' + esc(session.username || "—") + "</div>" +
      '<div class="ggc-acc-sub">تقدمك محفوظ على السحابة</div></div></div>' +
      "</div>" +
      '<div class="rows">' +
      '<div class="row"><span class="n">آخر مزامنة</span><span class="v">' + esc(timeAgo(state.lastSyncAt || meta.lastPushAt)) + "</span></div>" +
      '<div class="row"><span class="n">الحالة</span><span class="v">' + esc(statusText) + "</span></div>" +
      "</div>" +
      '<div class="ggc-err" id="ggc-err" hidden></div>' +
      '<button class="btn w mt" id="ggc-sync">مزامنة الآن</button>' +
      '<button class="btn g w mt" id="ggc-passwd">تغيير الباسورد</button>' +
      '<button class="btn g w mt" id="ggc-logout">تسجيل خروج</button>';
    bindUserScreen();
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
    if (/user_already_exists|already registered|already been registered/i.test(all)) return "الاسم ده محجوز، جرّب اسم تاني.";
    if (/invalid_credentials|Invalid login credentials/i.test(all)) return "الاسم أو الباسورد غلط.";
    if (/email_not_confirmed/i.test(all)) return "الحساب اتعمل بس محتاج تأكيد البريد. لازم تقفل خيار تأكيد الإيميل في إعدادات سوبابيز (Authentication ← Sign In / Providers ← Email ← Confirm email) وبعدين جرّب تدخل تاني.";
    if (/email_address_invalid/i.test(all)) return "اسم المستخدم مش مقبول. جرّب حروف إنجليزي وأرقام بس.";
    if (/weak_password|Password should be at least|password_too_short/i.test(all)) return "الباسورد ضعيف، لازم 6 حروف على الأقل.";
    if (/over_email_send_rate_limit|over_request_rate_limit|rate limit/i.test(all)) return "سوبابيز رفضت الطلب مؤقتًا (حد الإيميلات). استنى شوية وجرّب تاني.";
    if (/signup_disabled/i.test(all)) return "التسجيل مقفول في إعدادات المشروع.";
    if (/Failed to fetch|NetworkError|Load failed|network error/i.test(msg)) return "مفيش اتصال بالإنترنت. جرّب تاني لما الشبكة ترجع.";
    if (code === "no_session") return "الحساب اتعمل بس مفيش جلسة. اتأكد إن تأكيد الإيميل مقفول في إعدادات سوبابيز.";
    return msg || "حصل خطأ، جرّب تاني.";
  }

  function normalizeUsername(raw) {
    var u = String(raw || "").trim().toLowerCase().replace(/\s+/g, "_");
    return u;
  }

  function readForm() {
    var user = normalizeUsername((document.getElementById("ggc-user") || {}).value);
    var pass = (document.getElementById("ggc-pass") || {}).value || "";
    if (!/^[a-z0-9_]{3,20}$/.test(user)) {
      showError("اسم المستخدم لازم يكون من 3 لـ 20 حرف: حروف إنجليزي أو أرقام أو _");
      return null;
    }
    if (pass.length < 6) { showError("الباسورد لازم 6 حروف على الأقل"); return null; }
    return { user: user, pass: pass };
  }

  function afterAuth(session, isNew) {
    saveSession(session);
    paintBadge("ok");
    state.ready = false;
    syncFromCloud("manual").then(function () {
      if (isNew) safeToast("تم إنشاء الحساب");
      if (document.getElementById("ggc-back")) ggAccountScreen();
    }).catch(function (err) {
      showError(authErrorText(err));
      ggAccountScreen();
    });
  }

  function bindGuestScreen() {
    var back = document.getElementById("ggc-back");
    if (back) back.onclick = function () { try { history.back(); } catch (e) { } };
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
      var form = readForm();
      if (!form) return;
      busy(true);
      var call = isNew ? signUp(form.user, form.pass) : signIn(form.user, form.pass);
      call.then(function (session) {
        busy(false);
        afterAuth(session, isNew);
      }).catch(function (err) {
        busy(false);
        showError(authErrorText(err));
      });
    }
    if (signupBtn) signupBtn.onclick = function () { run(true); };
    if (loginBtn) loginBtn.onclick = function () { run(false); };
    var pass = document.getElementById("ggc-pass");
    if (pass) pass.addEventListener("keydown", function (e) { if (e.key === "Enter") run(false); });
  }

  function bindUserScreen() {
    var back = document.getElementById("ggc-back");
    if (back) back.onclick = function () { try { history.back(); } catch (e) { } };

    var syncBtn = document.getElementById("ggc-sync");
    if (syncBtn) syncBtn.onclick = function () {
      syncBtn.disabled = true;
      syncBtn.textContent = "بيزامن...";
      syncFromCloud("manual").then(function () {
        syncBtn.disabled = false;
        syncBtn.textContent = "مزامنة الآن";
        ggAccountScreen();
      }).catch(function (err) {
        syncBtn.disabled = false;
        syncBtn.textContent = "مزامنة الآن";
        showError(authErrorText(err));
      });
    };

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
  function askConflict(row, cloudData) {
    dialog("في تقدمين مختلفين",
      ["على الحساب فيه تقدم محفوظ من جهاز تاني، وعلى الجهاز ده فيه تقدم مختلف. اختار اللي تكمل بيه — التاني هيتمسح."],
      [{
        label: "كمّل بتقدم الحساب", kind: "w", run: function () {
          adoptCloud(row, cloudData);
        }
      }, {
        label: "كمّل بتقدم الجهاز ده", kind: "g", run: function () {
          pushNow({ force: true });
        }
      }]);
  }

  /* ---------- مسح البيانات من اللعبة وهو مسجّل ---------- */
  function askReset() {
    dialog("انت مسحت بيانات اللعبة",
      ["بيانات الجهاز اتمسحت. تقدمك على الحساب لسه موجود. تحب ترجّعه من السحابة ولا تمسحه من الحساب كمان؟"],
      [{
        label: "رجّع تقدم الحساب", kind: "w", run: function () {
          var meta = getMeta();
          delete meta.pendingReset;
          saveMeta(meta);
          state.ready = false;
          syncFromCloud("manual").catch(function () { });
        }
      }, {
        label: "امسح تقدم الحساب كمان", kind: "g", run: function () {
          var meta = getMeta();
          delete meta.pendingReset;
          saveMeta(meta);
          state.ready = true;
          pushNow({ force: true, allowEmpty: true });
        }
      }]);
  }

  /* ---------- متابعة التغييرات ---------- */
  function startPolling() {
    if (state.timer) return;
    state.timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { if (state.session && state.ready) pushNow(); }
      else tick();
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
    injectStyle();
    injectHomeButton();
    try {
      var appNode = appEl();
      if (appNode && window.MutationObserver) {
        new MutationObserver(function () { injectHomeButton(); }).observe(appNode, { childList: true });
      }
    } catch (e) { }
    state.session = readSession();
    if (state.session) saveSession(state.session);
    state.pushedSig = getMeta().pushedSig || "";
    if (!state.session) { paintBadge("guest"); startPolling(); return; }
    var meta = getMeta();
    if (meta.pendingReset && Date.now() - meta.pendingReset < 20 * 60 * 1000) {
      paintBadge("ok");
      setTimeout(askReset, 900);
      startPolling();
      return;
    }
    syncFromCloud("boot").then(startPolling, function () { startPolling(); });
  }

  window.ggCloud = {
    open: openAccount,
    sync: function () { return syncFromCloud("manual"); },
    signOut: function () { clearSession(); paintBadge("guest"); },
    session: function () { return state.session; },
    status: function () { return { ready: state.ready, syncing: state.syncing, error: state.lastError, lastSyncAt: state.lastSyncAt }; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
