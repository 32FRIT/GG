/* ================= GG NEWS · js/05j-news.js ================= */
/* فيد «الأخبار» جوه اللعبة: تايم لاين زي إكس، البوستات مولّدة من أحداث اللعبة.
   الميديا على الشمال (كارت اللاعب / لوجو الفريقين / لوجو نادي) والنص على اليمين،
   وفوق كل بوست سطر الناشر: لوجو GG + اسم اللعبة + وقت الخبر، وشيب نوع الخبر.
   زرارين بس: لايك (بيتحول أخضر) وشير (بيطلع صورة 1080×1080 للبوست).
   مفيش كومنت، ومفيش أي كتابة بتحصل من الكلاينت: الفيد بيتقرا من gg_news
   واللايك بيروح لـ gg_news_like. لو مفيش سيرفر/إنترنت الشاشة بتعرض فيد تجريبي
   من نفس الشكل عشان ماتبقاش فاضية.
   التحميل: "js/05j-news.js" في قائمة السكريبتات في index.html بعد 05h-friends.js
   و"./js/05j-news.js" في SHELL في sw.js، وscreenNews في RELATED في 14-tabbar.js. */
(function () {
  "use strict";
  if (window.screenNews) return;

  /* نفس مشروع اللعبة (المفتاح العام، مش سر) */
  var CFG = {
    url: "https://mprpjjfqmhfxrpgrsqai.supabase.co",
    key: "sb_publishable_5p3wbH0gcfU8qXVwETOlDw_AHzqhegH"
  };

  var STYLE_ID = "ggn-style";
  var PAGE = 20;

  var state = {
    posts: [],
    loading: false,
    error: "",
    cursor: null,
    done: false,
    offline: false,
    likeBusy: {},
    shareBusy: false
  };

  /* ---------- أدوات ---------- */
  function appEl() { return document.getElementById("app"); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function session() {
    try { return window.ggCloud && typeof window.ggCloud.session === "function" ? window.ggCloud.session() : null; }
    catch (e) { return null; }
  }
  function myId() {
    var s = session();
    return (s && s.user_id) || "";
  }
  function api(path, opts, retried) {
    var s = session();
    if (!s || !s.access_token) return Promise.reject(new Error("no_session"));
    opts = opts || {};
    var headers = { apikey: CFG.key, Authorization: "Bearer " + s.access_token, Accept: "application/json" };
    if (opts.headers) for (var k in opts.headers) if (Object.prototype.hasOwnProperty.call(opts.headers, k)) headers[k] = opts.headers[k];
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
  function arName(kind, value) {
    try { return typeof window.GGArName === "function" ? window.GGArName(kind, value) : value; }
    catch (e) { return value; }
  }
  function playerOf(ref) {
    if (!ref) return null;
    try { return typeof window.findPlayer === "function" ? window.findPlayer(ref) : null; }
    catch (e) { return null; }
  }
  function buzz(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } }

  /* الخبر بيتكتب على السيرفر باسم الكارت اللاتيني (gg_card_catalog)، وهنا بنبدّله
     بالاسم العربي من data/players-ar.js لو الكارت موجود في الكتالوج المحلي. */
  function cardAr(p) {
    var pl = playerOf(p && p.player_card_id);
    if (!pl || !pl.n) return null;
    var ar = (window.GG_PLAYER_AR && window.GG_PLAYER_AR[pl.n]) || "";
    return ar && ar !== pl.n ? { from: pl.n, to: ar } : null;
  }
  function localized(text, p) {
    var s = String(text == null ? "" : text), m = cardAr(p);
    return m ? s.split(m.from).join(m.to) : s;
  }

  /* «منذ 3 د» / «منذ ساعتين» / «أمس» / «منذ 3 أيام» */
  function timeAgo(iso) {
    var t = Date.parse(iso);
    if (!isFinite(t)) return "";
    var mins = Math.max(0, Math.floor((Date.now() - t) / 60000));
    if (mins < 1) return "الآن";
    if (mins === 1) return "منذ دقيقة";
    if (mins === 2) return "منذ دقيقتين";
    if (mins < 60) return "منذ " + mins + " د";
    var h = Math.floor(mins / 60);
    if (h === 1) return "منذ ساعة";
    if (h === 2) return "منذ ساعتين";
    if (h < 24) return "منذ " + h + " ساعات";
    var d = Math.floor(h / 24);
    if (d === 1) return "أمس";
    if (d === 2) return "منذ يومين";
    if (d < 30) return "منذ " + d + " أيام";
    return "منذ " + Math.floor(d / 30) + " شهر";
  }

  /* ---------- ستايل الشاشة (نفس توكنز css/app.css) ---------- */
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = [
      "#app:has(.ggn-feed){padding-bottom:calc(var(--gg-bar-h,68px) + var(--gg-bar-gap,12px) + 44px + env(safe-area-inset-bottom,0px)) !important}",
      ".ggn-hdr{margin-bottom:8px}",
      ".ggn-feed{display:flex;flex-direction:column;gap:9px}",
      ".ggn-post{position:relative;display:flex;gap:11px;align-items:flex-start;padding:10px 11px 9px;border-radius:17px;border:1px solid rgba(255,255,255,.075);background:linear-gradient(160deg,rgba(18,46,31,.92) 0%,rgba(7,22,15,.97) 58%,rgba(4,14,10,.98) 100%);box-shadow:0 8px 20px -8px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.05)}",
      ".ggn-post.gold{border-color:rgba(245,196,81,.26);box-shadow:0 8px 20px -8px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.06),0 0 18px -8px rgba(245,196,81,.35)}",
      ".ggn-tx{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:4px}",
      ".ggn-meta{display:flex;align-items:center;gap:5px;min-width:0}",
      ".ggn-gg{flex:none;width:19px;height:19px;border-radius:50%;padding:1px;background:conic-gradient(from 200deg,#8a5a09,#ffe9a8 18%,#c98a14 42%,#ffe9a8 62%,#8a5a09 82%,#ffe9a8);box-shadow:0 1px 5px rgba(0,0,0,.6)}",
      ".ggn-gg img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;border:1px solid #06180f}",
      ".ggn-pub{font:900 11px/1 Cairo,sans-serif;color:#fff;letter-spacing:.2px}",
      ".ggn-dot{color:#5f7d6f;font:700 10px/1 Cairo,sans-serif}",
      ".ggn-time{font:600 10px/1 Cairo,sans-serif;color:#7f9d8e;white-space:nowrap}",
      ".ggn-kind{flex:none;margin-inline-start:auto;padding:3px 7px 2px;border-radius:7px;font:800 9.5px/1 Cairo,sans-serif;letter-spacing:.2px;color:#2a1a02;background:linear-gradient(180deg,#ffe9a8,#f5c451 58%,#c98a14);box-shadow:0 1px 4px rgba(245,196,81,.3),inset 0 1px 0 rgba(255,255,255,.55)}",
      ".ggn-kind.green{color:#04150d;background:linear-gradient(180deg,#8bf7c0,#2ee08a 60%,#12a866);box-shadow:0 1px 4px rgba(46,224,138,.3),inset 0 1px 0 rgba(255,255,255,.45)}",
      ".ggn-h{font:800 14px/1.35 Cairo,sans-serif;color:#fff;letter-spacing:-.1px;margin-top:1px}",
      ".ggn-b{font:600 11.5px/1.62 Cairo,sans-serif;color:#a9c4b7}",
      ".ggn-acts{display:flex;align-items:center;gap:6px;margin-top:3px}",
      ".ggn-act{display:inline-flex;align-items:center;gap:5px;padding:5px 9px 5px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.035);color:#8aa79a;font:800 10.5px/1 Cairo,sans-serif}",
      ".ggn-act svg{width:13px;height:13px;display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}",
      ".ggn-act.on{color:#2ee08a;border-color:rgba(46,224,138,.38);background:rgba(46,224,138,.12)}",
      ".ggn-act.on svg{fill:currentColor;stroke:none}",
      ".ggn-act.share{padding:5px 9px}",
      ".ggn-act.share svg{width:12px;height:12px;stroke-width:2.1}",
      ".ggn-act:active{transform:scale(.94)}",
      ".ggn-media{position:relative;flex:none;width:76px}",
      ".ggn-media .fc{width:76px;filter:drop-shadow(0 6px 10px rgba(0,0,0,.55))}",
      ".ggn-badge{position:absolute;bottom:-3px;left:-4px;width:25px;height:25px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(180deg,#143322,#060f0b);border:1.5px solid rgba(245,196,81,.8);box-shadow:0 3px 8px rgba(0,0,0,.7),0 0 10px rgba(245,196,81,.3)}",
      ".ggn-badge img{width:16px;height:16px;object-fit:contain;display:block}",
      ".ggn-tile{width:76px;height:99px;border-radius:15px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:1px solid rgba(245,196,81,.28);background:radial-gradient(90% 60% at 50% 0%,rgba(46,224,138,.16),transparent 70%),linear-gradient(165deg,#123726,#071a12 62%,#04100b);box-shadow:0 6px 12px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.07)}",
      ".ggn-tile img{width:34px;height:34px;object-fit:contain;display:block;filter:drop-shadow(0 2px 5px rgba(0,0,0,.6))}",
      ".ggn-cup{font-size:32px;line-height:1;filter:drop-shadow(0 4px 8px rgba(0,0,0,.55))}",
      ".ggn-tile b{font:900 8px/1 Cairo,sans-serif;letter-spacing:.5px;color:#04150d;padding:2px 5px;border-radius:5px;background:linear-gradient(180deg,#ffe9a8,#f5c451 60%,#c98a14)}",
      ".ggn-tile.score b{font:900 11px/1 Cairo,sans-serif;padding:3px 6px}",
      /* ماتشات اللعبة: مربع نتيجة واحد واضح بدل بادجين متكررين */
      ".ggn-tile.solo{gap:6px}",
      ".ggn-tile.solo b{font:900 17px/1 Cairo,sans-serif;padding:6px 9px;letter-spacing:0;direction:ltr;unicode-bidi:isolate}",
      ".ggn-cap{font:800 9px/1 Cairo,sans-serif;color:#8aa79a}",
      ".ggn-tile.one img{width:44px;height:44px}",
      ".ggn-tile .ggn-miss{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font:900 14px/1 Cairo,sans-serif;color:#cfe6d9;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12)}",
      ".ggn-fade{position:fixed;left:0;right:0;bottom:0;height:96px;pointer-events:none;z-index:850;background:linear-gradient(to top,#06120c 46%,rgba(6,18,12,.85) 72%,rgba(6,18,12,0) 100%)}",
      ".ggn-empty{padding:34px 14px;text-align:center;color:#8aa79a;font:700 12.5px/1.7 Cairo,sans-serif}",
      ".ggn-more{display:block;width:100%;margin:10px 0 4px;padding:12px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#cfe6d9;font:800 12.5px/1 Cairo,sans-serif}",
      ".ggn-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + var(--sab,0px));z-index:950;padding:10px 16px;border-radius:999px;background:rgba(6,20,13,.96);border:1px solid rgba(46,224,138,.35);color:#eef7f1;font:700 12px/1 Cairo,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.6)}"
    ].join("\n");
    document.head.appendChild(st);
  }

  /* ---------- فيد تجريبي (لو مفيش سيرفر) ---------- */
  function seedFeed() {
    var now = Date.now();
    var ago = function (m) { return new Date(now - m * 60000).toISOString(); };
    return [
      { id: "seed-1", kind: "transfer", title: "بالمر يقترب من ريال مدريد", body: "اتفاق على كل البنود الشخصية، والصفقة تُحسم قبل يناير. أول طلب لريال هذا الشتاء.", player_card_id: "Cole Palmer", club_to: "real-madrid", published_at: ago(4), likes_count: 124, share_count: 3, liked_by_me: true },
      { id: "seed-2", kind: "contract", title: "ميسي يجدّد حتى 2028", body: "ثلاثة مواسم إضافية في فلوريدا، والإعلان الرسمي غدًا. ميسي يبقى حتى الـ41.", player_card_id: "LEO MESSI", published_at: ago(26), likes_count: 318, share_count: 11, liked_by_me: false },
      { id: "seed-3", kind: "fixture", title: "ليفربول وأرسنال... قمة أنفيلد", body: "قمة البريميرليج: المتصدر يستقبل أقرب مطارديه في الجولة 14. ثلاث نقاط تفصل بينهما.", home_club: "liverpool", away_club: "arsenal", competition: "Premier League", round: 14, published_at: ago(60), likes_count: 92, share_count: 5, liked_by_me: false },
      { id: "seed-4", kind: "result", title: "تشيلسي يوقف سيتي في الوقت القاتل", body: "هدف في الدقيقة 89 يمنع سيتي من الاقتراب من الصدارة. نقطة واحدة تُهدى للثاني.", home_club: "manchester-city", away_club: "chelsea", home_score: 1, away_score: 1, competition: "Premier League", published_at: ago(120), likes_count: 61, share_count: 2, liked_by_me: false },
      { id: "seed-5", kind: "coach", title: "تشيلسي يحسم مدربه الجديد", body: "عقد لثلاثة مواسم، والإعلان بعد المباراة الأخيرة في الكأس.", club_slug: "chelsea", published_at: ago(180), likes_count: 48, share_count: 1, liked_by_me: false }
    ];
  }

  var KINDS = {
    transfer: { label: "انتقال", green: false, gold: false },
    contract: { label: "عقد", green: false, gold: false },
    fixture: { label: "مواجهة", green: true, gold: true },
    result: { label: "نتيجة", green: true, gold: false },
    coach: { label: "مدرب", green: false, gold: false },
    /* الأنواع اللي بتتولّد من أحداث اللعبة نفسها (sql/gg-news-events.sql) */
    pack: { label: "كارت", green: true, gold: false },
    match: { label: "ماتش", green: true, gold: false },
    derby: { label: "ديربي", green: true, gold: true },
    cup: { label: "بطولة", green: false, gold: true }
  };

  /* ---------- الميديا ---------- */
  function logoHTML(slug) {
    if (!slug) return '<span class="ggn-miss">?</span>';
    return '<img src="assets/clubs/' + esc(slug) + '.webp" alt="" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">';
  }
  function ggIcon() { return '<img src="assets/icon-512.png" alt="">'; }
  function logoOrGG(slug) { return slug ? logoHTML(slug) : ggIcon(); }
  function mediaHTML(p) {
    if (p.kind === "match") {
      var msc = (p.home_score == null ? "-" : p.home_score) + " - " + (p.away_score == null ? "-" : p.away_score);
      return '<div class="ggn-tile score solo"><b>' + esc(msc) + '</b><span class="ggn-cap">' + esc(p.competition || "GG") + '</span></div>';
    }
    if (p.kind === "cup") {
      return '<div class="ggn-tile one"><span class="ggn-cup">🏆</span></div>';
    }
    /* ديربي: لوجوهات الناديين حوالين النتيجة (الأندية بتيجي من تريجر الموسم) */
    if (p.kind === "derby") {
      var dsc = (p.home_score == null ? "-" : p.home_score) + " - " + (p.away_score == null ? "-" : p.away_score);
      return '<div class="ggn-tile score">' + logoOrGG(p.home_club) + "<b dir=\"ltr\">" + esc(dsc) + "</b>" + logoOrGG(p.away_club) + "</div>";
    }
    if (p.kind === "fixture") {
      return '<div class="ggn-tile">' + logoOrGG(p.home_club) + "<b dir=\"ltr\">VS</b>" + logoOrGG(p.away_club) + "</div>";
    }
    if (p.kind === "result") {
      var sc = (p.home_score == null ? "-" : p.home_score) + " - " + (p.away_score == null ? "-" : p.away_score);
      return '<div class="ggn-tile score">' + logoOrGG(p.home_club) + "<b dir=\"ltr\">" + esc(sc) + "</b>" + logoOrGG(p.away_club) + "</div>";
    }
    if (p.kind === "coach") {
      return '<div class="ggn-tile one">' + logoHTML(p.club_slug || p.club_to) + "</div>";
    }
    /* انتقال/عقد: كارت اللاعب + لوجو النادي الجديد (النقل) على ركن الكارت */
    var player = playerOf(p.player_card_id);
    var card = player && typeof window.cardHTML === "function" ? window.cardHTML(player, "ggn-card") : "";
    if (!card) return '<div class="ggn-tile one">' + logoHTML(p.club_to || p.club_slug) + "</div>";
    return card + (p.club_to ? '<span class="ggn-badge">' + logoHTML(p.club_to) + "</span>" : "");
  }

  /* ---------- البوست ---------- */
  function postHTML(p) {
    var k = KINDS[p.kind] || { label: p.kind || "خبر", green: false, gold: false };
    var liked = !!p.liked_by_me;
    return '<article class="ggn-post' + (k.gold ? " gold" : "") + '" data-news="' + esc(p.id) + '">' +
      '<div class="ggn-tx">' +
        '<div class="ggn-meta">' +
          '<span class="ggn-gg"><img src="assets/icon-512.png" alt="GG"></span>' +
          '<span class="ggn-pub">GG</span>' +
          '<span class="ggn-dot">·</span>' +
          '<span class="ggn-time">' + esc(timeAgo(p.published_at)) + "</span>" +
          '<span class="ggn-kind' + (k.green ? " green" : "") + '">' + esc(k.label) + "</span>" +
        "</div>" +
        '<h3 class="ggn-h">' + esc(localized(p.title, p)) + "</h3>" +
        (p.body ? '<p class="ggn-b">' + esc(localized(p.body, p)) + "</p>" : "") +
        '<div class="ggn-acts">' +
          '<button type="button" class="ggn-act like' + (liked ? " on" : "") + '" data-like="' + esc(p.id) + '" aria-pressed="' + (liked ? "true" : "false") + '" aria-label="لايك">' +
            '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7 3.1C19 15.6 12 20 12 20z"/></svg>' +
            "<span>" + esc(p.likes_count || 0) + "</span>" +
          "</button>" +
          '<button type="button" class="ggn-act share" data-share="' + esc(p.id) + '" aria-label="شير">' +
            '<svg viewBox="0 0 24 24"><path d="M12 16V4M8 8l4-4 4 4"/><path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/></svg>' +
          "</button>" +
        "</div>" +
      "</div>" +
      '<div class="ggn-media">' + mediaHTML(p) + "</div>" +
    "</article>";
  }

  function feedHTML() {
    var count = state.posts.length;
    return '<div class="hdr ggn-hdr">' +
        '<div class="l"><span class="pos">الأخبار</span><span class="cnt">' +
          (count ? count + " خبر" : "آخر ما يحدث في GG") +
        "</span></div>" +
        '<button class="btn g sm" id="bk">رجوع</button>' +
      "</div>" +
      '<div class="ggn-feed" id="ggn-feed">' +
        (count ? state.posts.map(postHTML).join("") : (state.loading
          ? '<div class="ggn-empty">بنجيب الأخبار…</div>'
          : '<div class="ggn-empty">' + esc(state.error || "مفيش أخبار جديدة") + "</div>")) +
        (count && !state.done ? '<button type="button" class="ggn-more" id="ggn-more">هات الأخبار الأقدم</button>' : "") +
      "</div>" +
      '<div class="ggn-fade"></div>';
  }

  function paint() {
    var app = appEl();
    if (!app) return;
    app.innerHTML = feedHTML();
    var back = document.getElementById("bk");
    if (back) back.onclick = function () { if (typeof screenHome === "function") screenHome(); };
    var more = document.getElementById("ggn-more");
    if (more) more.onclick = function () { more.disabled = true; more.textContent = "بنجيب…"; loadFeed(true); };
    app.querySelectorAll("[data-like]").forEach(function (b) {
      b.onclick = function () { toggleLike(b.getAttribute("data-like")); };
    });
    app.querySelectorAll("[data-share]").forEach(function (b) {
      b.onclick = function () { sharePost(b.getAttribute("data-share")); };
    });
  }

  /* ---------- القراءة من السيرفر ---------- */
  function loadFeed(older) {
    if (state.loading) return;
    state.loading = true;
    if (!older) state.error = "";
    var before = older ? state.cursor : null;
    var req = session()
      ? api("/rest/v1/rpc/gg_news_feed", { method: "POST", body: { p_limit: PAGE, p_before: before } })
      : Promise.reject(new Error("no_session"));
    req.then(function (rows) {
      var list = Array.isArray(rows) ? rows : [];
      state.posts = older ? state.posts.concat(list) : list;
      state.cursor = list.length ? list[list.length - 1].published_at : state.cursor;
      state.done = list.length < PAGE;
      state.offline = false;
      state.loading = false;
      paint();
    }).catch(function (err) {
      state.loading = false;
      /* مفيش نت أو الـSQL لسه ما اتنفذش: بنعرض الفيد التجريبي بدل شاشة فاضية */
      if (!older) {
        state.posts = seedFeed();
        state.done = true;
        state.offline = true;
        state.error = "";
        paint();
        return;
      }
      state.done = true;
      state.error = (err && err.message) || "مش عارفين نجيب الأخبار دلوقتي";
      paint();
    });
  }

  /* ---------- اللايك ---------- */
  function toggleLike(id) {
    var p = null;
    for (var i = 0; i < state.posts.length; i++) if (String(state.posts[i].id) === String(id)) { p = state.posts[i]; break; }
    if (!p || state.likeBusy[id]) return;
    var on = !p.liked_by_me;
    p.liked_by_me = on;
    p.likes_count = Math.max(0, (p.likes_count || 0) + (on ? 1 : -1));
    paint();
    buzz(8);
    if (state.offline || !session()) return;   /* الفيد التجريبي بيتحرك محليًا بس */
    state.likeBusy[id] = true;
    api("/rest/v1/rpc/gg_news_like", { method: "POST", body: { p_news_id: id, p_on: on } })
      .then(function (res) {
        var row = Array.isArray(res) ? res[0] : res;
        if (row && typeof row.likes_count === "number") { p.likes_count = row.likes_count; paint(); }
      })
      .catch(function () {
        /* رجّع الحالة زي ما كانت لو السيرفر رفض */
        p.liked_by_me = !on;
        p.likes_count = Math.max(0, (p.likes_count || 0) + (on ? -1 : 1));
        paint();
        toastMsg("اللايك ما اتحفظش، جرّب تاني");
      })
      .then(function () { delete state.likeBusy[id]; });
  }

  function toastMsg(text) {
    var old = document.getElementById("ggn-toast");
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var d = document.createElement("div");
    d.id = "ggn-toast";
    d.className = "ggn-toast";
    d.textContent = text;
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2400);
  }

  /* ---------- الشير: صورة 1080×1080 (كارت + نص + لوجو GG) ---------- */
  function wrapLines(ctx, text, maxWidth) {
    var words = String(text || "").split(/\s+/), lines = [], line = "";
    words.forEach(function (w) {
      var test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
      else line = test;
    });
    if (line) lines.push(line);
    return lines;
  }
  function loadImage(src) {
    return new Promise(function (res) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () { res(img); };
      img.onerror = function () { res(null); };
      img.src = src;
    });
  }
  /* نفس شكل الكارت في CSS: polygon(50% 0, 100% 6%, 100% 91%, 50% 100%, 0 91%, 0 6%) */
  function cardPath(ctx, x, y, w, h) {
    var pts = [[0.5, 0], [1, 0.06], [1, 0.91], [0.5, 1], [0, 0.91], [0, 0.06]];
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var X = x + pts[i][0] * w, Y = y + pts[i][1] * h;
      if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
    }
    ctx.closePath();
  }
  var TOP_INK = { icon: "#f7d97a", legendary: "#f7d97a", special: "#fff1e0", gold: "#302004", silver: "#1d2429", bronze: "#2a1608" };
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function sharePost(id) {
    var p = null;
    for (var i = 0; i < state.posts.length; i++) if (String(state.posts[i].id) === String(id)) { p = state.posts[i]; break; }
    if (!p || state.shareBusy) return;
    state.shareBusy = true;
    var k = KINDS[p.kind] || { label: p.kind || "خبر" };
    var player = playerOf(p.player_card_id);
    var cardSrc = player && player.art ? player.art : "";
    var logoA = p.home_club ? "assets/clubs/" + p.home_club + ".webp" : "";
    var logoB = p.away_club ? "assets/clubs/" + p.away_club + ".webp" : "";

    Promise.all([loadImage("assets/icon-512.png"), loadImage(cardSrc), loadImage(logoA), loadImage(logoB)]).then(function (imgs) {
      var W = 1080, H = 1080, c = document.createElement("canvas");
      c.width = W; c.height = H;
      var ctx = c.getContext("2d");
      ctx.direction = "rtl";
      ctx.textAlign = "right";

      /* خلفية */
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#0b2418"); g.addColorStop(.46, "#071710"); g.addColorStop(1, "#040f0a");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var rg = ctx.createRadialGradient(W / 2, -60, 0, W / 2, -60, 720);
      rg.addColorStop(0, "rgba(46,224,138,.22)"); rg.addColorStop(1, "rgba(46,224,138,0)");
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, 700);
      /* إطار */
      ctx.strokeStyle = "rgba(245,196,81,.28)"; ctx.lineWidth = 3;
      roundRect(ctx, 22, 22, W - 44, H - 44, 40); ctx.stroke();

      /* سطر الناشر */
      if (imgs[0]) {
        ctx.save(); ctx.beginPath(); ctx.arc(960, 100, 38, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(imgs[0], 922, 62, 76, 76); ctx.restore();
      }
      ctx.fillStyle = "#fff"; ctx.font = "900 34px Cairo, sans-serif";
      ctx.fillText("GG", 862, 96);
      ctx.fillStyle = "#8aa79a"; ctx.font = "700 22px Cairo, sans-serif";
      ctx.fillText("الأخبار · " + timeAgo(p.published_at), 862, 128);

      /* شيب النوع */
      ctx.font = "900 24px Cairo, sans-serif";
      var chipW = ctx.measureText(k.label).width + 40;
      ctx.fillStyle = "#f5c451";
      roundRect(ctx, 60, 70, chipW, 46, 14); ctx.fill();
      ctx.fillStyle = "#2a1a02"; ctx.textAlign = "center";
      ctx.fillText(k.label, 60 + chipW / 2, 103);
      ctx.textAlign = "right";

      /* الميديا: الكارت على اليمين (مقصوص بنفس شكل الكارت) أو لوجوهات */
      var mediaTop = 296, tx = W - 60, textW = W - 120;
      if (imgs[1]) {
        var cardW = 430, cardH = cardW * 854 / 700;
        var cardX = W - 60 - cardW, cardY = mediaTop;
        var inset = cardW * 0.012;
        ctx.save();
        cardPath(ctx, cardX + inset, cardY + inset, cardW - inset * 2, cardH - inset * 2);
        ctx.clip();
        ctx.drawImage(imgs[1], cardX, cardY, cardW, cardH);
        ctx.restore();
        /* التقييم والمركز فوق الكارت (نفس مكانهم في اللعبة) */
        if (player) {
          ctx.fillStyle = TOP_INK[player.rarity] || TOP_INK.gold;
          ctx.textAlign = "right";
          ctx.font = "900 " + Math.round(cardW * 0.145) + "px system-ui, sans-serif";
          ctx.fillText(String(player.r), cardX + cardW * 0.30, cardY + cardH * 0.20);
          ctx.font = "900 " + Math.round(cardW * 0.062) + "px system-ui, sans-serif";
          ctx.fillText(player.role || "", cardX + cardW * 0.30, cardY + cardH * 0.28);
        }
        tx = cardX - 48;
        textW = tx - 60;
      } else if (imgs[2] || imgs[3]) {
        var y2 = mediaTop + 40;
        if (imgs[2]) { ctx.drawImage(imgs[2], W - 60 - 220, y2, 220, 220); y2 += 250; }
        if (imgs[3]) { ctx.drawImage(imgs[3], W - 60 - 220, y2, 220, 220); }
        tx = W - 60 - 260;
        textW = tx - 60;
      }

      /* العنوان والنص (على الشمال، من غير ما يدخل على الكارت) */
      ctx.textAlign = "right";
      ctx.fillStyle = "#fff"; ctx.font = "900 54px Cairo, sans-serif";
      var ty = imgs[1] ? mediaTop + 96 : 460;
      wrapLines(ctx, localized(p.title, p), textW).slice(0, 4).forEach(function (line) {
        ctx.fillText(line, tx, ty); ty += 70;
      });
      ctx.fillStyle = "#b7d0c2"; ctx.font = "600 28px Cairo, sans-serif";
      ty += 16;
      wrapLines(ctx, localized(p.body || "", p), textW).slice(0, 6).forEach(function (line) {
        ctx.fillText(line, tx, ty); ty += 46;
      });

      /* الفوتر */
      ctx.strokeStyle = "rgba(255,255,255,.08)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(60, 950); ctx.lineTo(W - 60, 950); ctx.stroke();
      if (imgs[0]) ctx.drawImage(imgs[0], W - 60 - 44, 972, 44, 44);
      ctx.fillStyle = "#fff"; ctx.font = "900 26px Cairo, sans-serif";
      ctx.fillText("GG", W - 60 - 58, 1006);
      ctx.fillStyle = "#f5c451"; ctx.font = "800 22px Cairo, sans-serif";
      ctx.direction = "ltr"; ctx.textAlign = "left";
      ctx.fillText("32frit.github.io/GG", 60, 1006);
      ctx.direction = "rtl"; ctx.textAlign = "right";

      c.toBlob(function (blob) {
        state.shareBusy = false;
        if (!blob) { toastMsg("مش عارفين نعمل الصورة"); return; }
        var file = new File([blob], "gg-news.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], text: p.title }).catch(function () { });
        } else {
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url; a.download = "gg-news.png";
          document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1000);
          toastMsg("الصورة اتحفظت");
        }
        if (!state.offline && session()) {
          api("/rest/v1/rpc/gg_news_share", { method: "POST", body: { p_news_id: id } }).catch(function () { });
        }
      }, "image/png");
    });
  }

  /* ---------- الشاشة ---------- */
  function screenNews() {
    injectStyle();
    if (typeof _origPush === "function") _origPush(screenNews);
    state.posts = [];
    state.cursor = null;
    state.done = false;
    state.error = "";
    state.offline = false;
    paint();
    loadFeed(false);
  }
  window.screenNews = screenNews;
})();
