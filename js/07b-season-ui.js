/* ================= مود الموسم · الشاشات (js/07b-season-ui.js) =================
   شاشات الموسم: اختيار الدوري والنادي، الرئيسية (الماتش الجاي + التايمر + الجدول + نتايج الجولة)،
   التشكيلة بالجاهزية والتقوية، تقرير الخصم، التدريب اليومي، سوق الموسم، الأخبار، ونهاية الموسم.
   المنطق كله في 07a-season-engine.js، والماتش نفسه بيتم في وضع المدرب زي ما هو:
   بنمرر تشكيلة النادي الحقيقية قبل الماتش وبنسحب النتيجة بعده. */
(function () {
  "use strict";
  if (typeof document === "undefined") return;
  const EN = window.GGSeasonEngine;
  if (!EN) return;

  const root = () => document.getElementById("app");
  let S = null;
  let tickTimer = null;
  let MATCH = null;
  let OBS = null;
  let AI_BACK = null, SETUP_BACK = null, IDENTITY_BACK = null;
  let SEASON_BENCH_OPEN = false;   /* زي شاشة «فريقي»: الاحتياطي مقفول لحد ما اللاعب يفتحه */
  let SQ_PICK = null;          /* الخانة المختارة في شاشة التشكيلة (أساسي/احتياطي) */

  const esc2 = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const num = v => Number(v) || 0;
  const el = id => document.getElementById(id);

  /* ---------- أيقونات (SVG متجهة، مفيش إيموجي عشان تبان على كل الأجهزة) ---------- */
  const P = {
    bell: '<path d="M12 3a5 5 0 0 0-5 5v4l-1.8 3.6h13.6L17 12V8a5 5 0 0 0-5-5z"/><path d="M9.8 19a2.3 2.3 0 0 0 4.4 0"/>',
    shirt: '<path d="M8.4 3.5 4 5.6l1.9 4 2-1v10.9h8.2V8.6l2 1 1.9-4-4.4-2.1-1.7 1.9h-3.8z"/>',
    gym: '<path d="M4 9.5v5M7.2 7v10M16.8 7v10M20 9.5v5M7.2 12h9.6"/>',
    cart: '<path d="M3.5 5h2.2l2 9.6h9.9l2-6.9H7"/><circle cx="9.6" cy="18.4" r="1.5"/><circle cx="16.6" cy="18.4" r="1.5"/>',
    coin: '<circle cx="12" cy="12" r="8.2"/><path d="M12 8.2v7.6M9.6 10.2h4M9.6 13.8h4"/>',
    ball: '<circle cx="12" cy="12" r="8.2"/><path d="M12 8.4l3.1 2.1-1.1 3.6h-4l-1.1-3.6z"/>',
    cup: '<path d="M7.5 4h9v4.6a4.5 4.5 0 0 1-9 0z"/><path d="M16.5 5.6H20v1.8a2.9 2.9 0 0 1-2.9 2.9M7.5 5.6H4v1.8a2.9 2.9 0 0 0 2.9 2.9"/><path d="M12 13.4v4.2M8.6 20h6.8"/>',
    news: '<rect x="4" y="5" width="16" height="14" rx="2.2"/><path d="M7.4 9.2h9.2M7.4 12.6h5.6"/>',
    clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.8v4.4l3 1.8"/>',
    pen: '<path d="M4 20l4.2-1L19 8.2 15.8 5 5 15.8z"/>',
    cash: '<rect x="3.2" y="6.2" width="17.6" height="11.6" rx="2.2"/><circle cx="12" cy="12" r="2.8"/>',
    card: '<rect x="8" y="4" width="8" height="12" rx="1.6"/>',
    check: '<path d="M4.5 12.5l5 5 10-11"/>',
    play: '<path d="M8 5.2v13.6L19 12z"/>',
    copy: '<rect x="9" y="9.2" width="10.4" height="10.4" rx="2.2"/><path d="M15.6 5.4H7.2A1.8 1.8 0 0 0 5.4 7.2v8.4"/>',
    share: '<circle cx="17.6" cy="6" r="2.4"/><circle cx="6.4" cy="12" r="2.4"/><circle cx="17.6" cy="18" r="2.4"/><path d="M8.6 10.9l6.8-3.7M8.6 13.1l6.8 3.7"/>',
    scout: '<circle cx="11" cy="11" r="6.2"/><path d="M15.6 15.6 20.4 20.4"/>',
    tag: '<path d="M11.4 4.4H19a1.6 1.6 0 0 1 1.6 1.6v7.6L12 22.2 4.8 15z"/><circle cx="16.4" cy="8.6" r="1.4"/>'
  };
  const icon = (name, cls) => '<svg class="ss-i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || P.news) + '</svg>';
  const NEWS_ICON = { start: "ball", round: "news", next: "clock", cup: "cup", train: "gym", red: "card", late: "clock", news: "news", scout: "scout", list: "tag", sold: "cash" };

  function stopTick() { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }
  function paint(html, after) {
    stopTick();
    stopPreviewPoll();
    root().innerHTML = html;
    if (typeof after === "function") after();
    window.scrollTo(0, 0);
  }

  /* ---------- شعارات ---------- */
  function clubSlug(name) {
    return String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function initials(name) {
    const w = String(name || "").split(/\s+/).filter(Boolean);
    return ((w[0] || " ")[0] || "") + ((w[1] || " ")[0] || "");
  }
  function crest(club, px) {
    const size = px || 34;
    return '<span class="ss-crest" style="width:' + size + 'px;height:' + size + 'px">' +
      '<b>' + esc2(initials(club)) + '</b>' +
      '<img src="./assets/clubs/' + clubSlug(club) + '.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()">' +
      '</span>';
  }

  /* ---------- كروت ---------- */
  function cardFor(name, clubName, rating, cls, attr) {
    const base = (typeof findPlayer === "function") ? findPlayer(name) : null;
    const p = base ? Object.assign({}, base)
      : { n: name, r: 72, role: "", p: "M", nat: "", club: clubName || "", era: "C", art: null };
    if (Number.isFinite(rating)) p.r = rating;
    return cardHTML(p, "ss-card " + (cls || ""), attr || "", "");
  }
  function ratingOf(name) {
    const card = (typeof findPlayer === "function") ? findPlayer(name) : null;
    if (!S) return card ? card.r : 72;
    const p = EN.playerOf(S, "me", name);
    return p ? EN.effectiveRating(S, p) : (card ? card.r : 72);
  }
  /* ترتيب الملعب: الخانات جاية من formationSlots (حارس → دفاع → وسط → هجوم)،
     والعرض من الهجوم للدفاع زي باقي شاشات اللعبة. */
  function pitchLines(formation, xi) {
    let slots = [];
    try { slots = formationSlots(formation) || []; } catch (e) { slots = []; }
    if (!slots.length) slots = ["G", "D", "D", "D", "D", "M", "M", "M", "F", "F", "F"];
    const rows = { G: [], D: [], M: [], F: [] };
    /* بنحفظ رقم الخانة مع الاسم عشان السحب يعرف يحط اللاعب في مكانه الصح */
    slots.forEach(function (g, i) { if (xi[i]) (rows[g] || (rows[g] = [])).push({ name: xi[i], index: i }); });
    return ["F", "M", "D", "G"].filter(function (g) { return rows[g] && rows[g].length; })
      .map(function (g) { return { g: g, cells: rows[g] }; });
  }

  /* ---------- الدخول ---------- */
  /* الموسم أونلاين بس: الضيف (من غير حساب) مالوش دخول خالص — رسالة واضحة وزرار
     تسجيل، ومفيش أي تنقّل للشاشة. */
  function guestSeasonGate() {
    if (document.querySelector("[data-ss-guestgate]")) return;
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.setAttribute("data-ss-guestgate", "");
    sheet.innerHTML = '<div class="ss-sheet-in ss-confirm">' +
      '<b>الموسم محتاج حساب</b>' +
      '<p>الموسم بيتلعب أونلاين مع لاعبين تانيين وبيتحفظ على حسابك، فمحتاج تسجّل حساب بإيميل الأول. سجّل حساب، وبعدها الموسم هيفتح معاك على طول.</p>' +
      '<div class="ss-confirm-btns">' +
      '<button type="button" class="ss-btn" data-login="1">تسجيل حساب</button>' +
      '<button type="button" class="ss-btn ghost" data-close="1">رجوع</button>' +
      '</div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("[data-close]").onclick = function () { sheet.remove(); };
    sheet.querySelector("[data-login]").onclick = function () {
      sheet.remove();
      try {
        if (window.ggCloud && typeof window.ggCloud.login === "function") return window.ggCloud.login();
        if (window.ggCloud && typeof window.ggCloud.open === "function") return window.ggCloud.open();
      } catch (e) { }
    };
  }
  function open() {
    /* مود الموسم بقى أونلاين: أول شاشة هي الليجات (كام لاعب، مين واخد أنهي فريق،
       واللي لسه في الانتظار). الضيف مالوش دخول — بياخد رسالة تسجيل. */
    if (!serverReady()) return guestSeasonGate();
    return screenSeasonLeagues();
  }

  /* ---------- اختيار الدوري ---------- */
  function screenSeasonPick() {
    if (typeof _origPush === "function") _origPush(screenSeasonPick, "season-pick");
    const list = EN.leagues();
    const items = list.map(l =>
      '<button class="ss-pick" type="button" data-lg="' + esc2(l.id) + '">' +
      '<img class="ss-pick-logo" src="./assets/leagues/' + esc2(l.logo) + '.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()">' +
      '<span class="ss-pick-txt"><b>' + esc2(l.ar || l.name) + '</b><small>' + l.clubs.length + ' نادي</small></span>' +
      '<span class="ss-pick-go">›</span></button>').join("");
    paint('<main class="ss">' +
      '<header class="ss-top"><button class="ss-back" id="ssBack" type="button">رجوع</button><h1>الموسم</h1><span class="ss-top-sp"></span></header>' +
      '<p class="ss-lead">اختار دوري، وخد نادي، والعبه موسم كامل.</p>' +
      '<div class="ss-list">' + (items || '<p class="ss-empty">مفيش دوري جاهز</p>') + '</div></main>',
      () => {
        el("ssBack").onclick = () => navBack(screenModes);
        root().querySelectorAll("[data-lg]").forEach(b => { b.onclick = () => screenSeasonClubs(b.dataset.lg); });
      });
  }

  function screenSeasonClubs(leagueId) {
    if (typeof _origPush === "function") _origPush(() => screenSeasonClubs(leagueId), "season-clubs-" + leagueId);
    const league = EN.leagueById(leagueId);
    if (!league) return navRedirect(screenSeasonPick);
    const items = league.clubs.slice().sort((a, b) => b.rating - a.rating).map(c =>
      '<button class="ss-club" type="button" data-club="' + esc2(c.club) + '">' + crest(c.club, 38) +
      '<span class="ss-club-txt"><b>' + esc2(c.club) + '</b><small>' + c.depth + ' كارت</small></span>' +
      '<span class="ss-club-ovr">' + c.rating + '</span></button>').join("");
    paint('<main class="ss">' +
      '<header class="ss-top"><button class="ss-back" id="ssBack" type="button">رجوع</button><h1>' + esc2(league.ar || league.name) + '</h1><span class="ss-top-sp"></span></header>' +
      '<p class="ss-lead">اختار النادي اللي هتدربه. تشكيلته هي تشكيلة النادي الحقيقية من الكروت.</p>' +
      '<div class="ss-list">' + items + '</div></main>',
      () => {
        el("ssBack").onclick = () => navBack(screenSeasonPick);
        /* مفيش موسم من غير لوبي: اختيار النادي هنا بيوديك على لوبي الدوري نفسه
           (join)، ومفيش بداية موسم من بره اللوبي. */
        root().querySelectorAll("[data-club]").forEach(b => {
          b.onclick = function () {
            if (!serverReady()) return toast("الموسم بيتلعب أونلاين — سجّل دخول الأول");
            return openLeagueLobby(leagueId);
          };
        });
      });
  }

  /* خطأ بدء الموسم: رسالة مفهومة بدل توست عام. */
  function startErrorSheet(title, text) {
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-confirm">' +
      '<b>' + esc2(title) + '</b>' +
      '<p>' + esc2(text) + '</p>' +
      '<div class="ss-confirm-btns"><button type="button" class="ss-btn" data-ok="1">تمام</button></div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("[data-ok]").onclick = function () { sheet.remove(); screenSeasonLeagues(); };
  }
  /* ---------- الرئيسية ---------- */
  /* السيرفر رد بـ state: null = مفيش موسم عنده. الموسم اللي على الجهاز بقى شبح،
     فبنمسحه وبنروح لشاشة البداية (الليجات) بدل ما نفضل عارضين نسخة قديمة من
     localStorage كأنها موسم شغال. */
  function clearGhostSeason() {
    /* السيرفر ماعندهوش الموسم ده: بنمسح نسخته المحلية بس. لو فيه مواسم تانية
       بنفتح واحدة منها، ولو مفيش بنمسح الكل ونرجع لشاشة الليجات. */
    const gone = ACTIVE_INSTANCE;
    if (gone) DEAD_INSTANCES[gone] = 1;
    try { EN.clear(gone); } catch (e) { }
    SEASONS = SEASONS.filter(function (it) { return String(it.instance || it.instanceId || "") !== String(gone); });
    S = null;
    SERVER_STATE = null;
    LOBBY = null;
    HUB_SYNC = "";
    HUB_READY_KEY = "";
    BYE_TRIED = "";
    TABLE_SEATS_ASKED = "";
    if (SEASONS.length) {
      ACTIVE_INSTANCE = String(SEASONS[0].instance || SEASONS[0].instanceId || "");
      return screenSeasonHub();
    }
    ACTIVE_INSTANCE = "";
    DEAD_INSTANCES = {};
    try { EN.clear(); } catch (e) { }
    if (serverReady()) return screenSeasonLeagues();
    return screenSeasonPick();
  }
  /* اللاعب اللي ناديه في راحة: بنسأل السيرفر يقفل الجولة (هو اللي بيحسب النتيجة) ونرندر تاني */
  let BYE_TRIED = "";
  function syncByeRound() {
    if (!serverReady()) return;
    const key = String(S.seed) + ":" + S.round;
    if (BYE_TRIED === key) return;
    BYE_TRIED = key;
    bootShown().then(function (res) {
      const st = res && res.state;
      if (!st) return clearGhostSeason();
      if (st.round !== S.round || !!st.done !== !!S.done) {
        S = st; EN.save(S);
        if (res.byes > 0) toast(st.done ? "كان عندك راحة في الجولة الأخيرة — الموسم خلص" : "كان عندك راحة في الجولة دي — الجولة اتقدمت");
        return screenSeasonHub();
      }
    }, function () { BYE_TRIED = ""; });
  }
  /* الهب كان بيقرا نسخة الجهاز بس، فالجولات اللي خلصت على السيرفر مكانت بتظهر:
     الجدول كله أصفار ونتايج الجولة مفيش. بنسأل boot مرة كل جولة ونعتمد حالته لو
     اختلفت عن المحلي (جولة جديدة، موسم خلص، أو نتايج جديدة). */
  let HUB_SYNC = "";
  function syncSeasonFromServer() {
    if (!serverReady() || !S) return;
    const key = [S.seed, S.lobbyId || "", S.round].join(":");
    if (HUB_SYNC === key) return;
    HUB_SYNC = key;
    bootShown().then(function (res) {
      const st = res && res.state;
      if (!st) return clearGhostSeason();
      SERVER_STATE = st;
      const count = value => (Array.isArray(value) ? value.length : 0);
      /* openAt بيدخل في المقارنة: الجولة لما تفتح بيتغيّر موعدها، من غيره الزرار
         والعدّاد بيفضلوا على الحالة القديمة. */
      const changed = Number(st.round) !== Number(S.round) || !!st.done !== !!S.done ||
        Number(st.openAt) !== Number(S.openAt) ||
        count(st.results) !== count(S.results) || count(st.history) !== count(S.history);
      if (!changed) return;
      S = st;
      EN.save(S);
      HUB_SYNC = [S.seed, S.lobbyId || "", S.round].join(":");
      screenSeasonHub();
    }, function () { HUB_SYNC = ""; });
  }
  /* نفس الحاجة بس على الطول من غير شرط HUB_SYNC: بنستخدمها لما اللاعب يفتح الماتش
     ويلاقي السيرفر لسه ما سجّلش الجولة. */
  function pullSeasonState() {
    if (!serverReady() || !S) return;
    bootShown().then(function (res) {
      const st = res && res.state;
      if (!st) return clearGhostSeason();
      const count = value => (Array.isArray(value) ? value.length : 0);
      const changed = Number(st.round) !== Number(S.round) || !!st.done !== !!S.done ||
        Number(st.openAt) !== Number(S.openAt) || count(st.results) !== count(S.results);
      SERVER_STATE = st;
      S = st;
      EN.save(S);
      HUB_SYNC = [S.seed, S.lobbyId || "", S.round].join(":");
      if (changed) screenSeasonHub();
    }, function () { });
  }
  /* ---------- انسحاب واحد في كل مكان ----------
     نفس الزرار ونفس النص في الهب وفي شاشة الليجات وفي كرسي اللوبي: بيأرشف الموسم
     (abandon) ويسيب المقعد (leave) مع بعض، ومفيش انسحاب بالسكوت. */
  function withdrawFromSeasonAndLeague(lobbyId) {
    const jobs = [];
    const srv = window.ggSeasonServer;
    if (srv && srv.ready && srv.ready()) {
      if (typeof srv.abandon === "function" && (S || ACTIVE_INSTANCE)) {
        /* v80: الأرشفة بـ confirm:true ومع الـinstance بتاع الموسم المفتوح. */
        const inst = String((typeof EN.seasonInstance === "function" ? EN.seasonInstance(S) : "") ||
          ACTIVE_INSTANCE || "");
        jobs.push(srv.abandon(true, inst || undefined).then(function () { return true; }, function () { return false; }));
      }
      if (lobbyId && typeof srv.leaveLobby === "function") {
        jobs.push(srv.leaveLobby(lobbyId).then(function () { return true; }, function () { return false; }));
      }
    }
    return Promise.all(jobs);
  }
  function askWithdraw(lobbyId, onDone) {
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-confirm">' +
      '<b>تنسحب؟</b>' +
      '<p>موسمك هيتأرشف وفريقك ومكانك هيتسيبوا. لو رجعت ممكن تلاقي الفريق ده اتاخد.</p>' +
      '<div class="ss-confirm-btns">' +
      '<button type="button" class="ss-btn danger" data-yes="1">انسحاب</button>' +
      '<button type="button" class="ss-btn ghost" data-no="1">خلاص لا</button>' +
      '</div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("[data-no]").onclick = function () { sheet.remove(); };
    sheet.querySelector("[data-yes]").onclick = function () {
      sheet.remove();
      const inst = String((typeof EN.seasonInstance === "function" ? EN.seasonInstance(S) : "") ||
        ACTIVE_INSTANCE || "");
      const finish = function () {
        try { if (inst) EN.clear(inst); } catch (e) { }
        S = null;
        LOBBY = null;
        HUB_SYNC = "";
        HUB_READY_KEY = "";
        toast("انسحبت");
        if (onDone) onDone();
        else screenSeasonLeagues();
      };
      withdrawFromSeasonAndLeague(lobbyId).then(finish, function () {
        toast("السيرفر مش متاح دلوقتي — جرّب تاني");
      });
    };
  }
  function confirmWithdrawSeason() {
    if (!S && !LOBBY) return;
    return askWithdraw((S && S.lobbyId) || (LOBBY && LOBBY.id) || "");
  }
  /* أول دخول على الهب: بنستنى رد السيرفر بدل ما نرندر نسخة قديمة من الجهاز
     (ومضة حالة قديمة). لو السيرفر مش متاح بنكمّل بالمحلي عادي. */
  let HUB_READY_KEY = "";
  /* دخل الليج ولسه مختارش فريق: الهب بيبقى شاشة اختيار الفريق (من غير فلوس ولا
     شريط سفلي، والبوكس بيبقى زرار «اختار فريق»). القيمة = id الدوري. */
  let HUB_NO_CLUB = null;
  /* بنحمّل اللوبي مرة واحدة بس في وضع اختيار الفريق (مش كل رسمة). */
  let PICK_LOADING = 0;
  /* كل مواسم اللاعب من رد boot (seasons[]) + الـinstance المفتوح دلوقتي.
     موسم واحد = نفس الشاشة القديمة بالظبط، مفيش بار تبديل. */
  let SEASONS = [];
  let ACTIVE_INSTANCE = "";
  /* مواسم السيرفر قال إنها مش موجودة في الجلسة دي — عشان ما نلفّش عليها تاني. */
  let DEAD_INSTANCES = {};
  /* الدوري المفتوح قبل ما اللاعب يختار فريق: الجدول والجولات بتوع الدوري ده نفسه،
     مش الموسم التاني اللي على الجهاز. السيرفر بيبعت (clubs/rows/fixtures/round)
     في رد lobby_state؛ لو لسه مابعتهمش بنرسم أندية الدوري من القايمة المحلية
     كلهم بصفر، وبنبدّلها أول ما الحقول توصل. */
  let PICK_VIEW = null;
  /* رد league_view للدوري اللي اللاعب فاتحه، لو السيرفر رجّعه. */
  let LEAGUE_VIEW = null;
  function pickView(leagueId) {
    const same = function (obj) { return !!(obj && (!obj.league || String(obj.league) === String(leagueId))); };
    const st = (same(LEAGUE_VIEW) && Array.isArray(LEAGUE_VIEW.clubs) && LEAGUE_VIEW.clubs.length) ? LEAGUE_VIEW
      : (same(LOBBY) ? LOBBY : null);
    const srvClubs = (st && Array.isArray(st.clubs)) ? st.clubs : null;
    if (srvClubs && srvClubs.length) {
      const clubs = srvClubs.map(function (c, i) {
        return { id: String(c.id || ("p" + (i + 1))), club: c.club || c.name || String(c.id || ""), rating: Number(c.rating) || 0 };
      });
      const srvRows = (st.rows && typeof st.rows === "object") ? st.rows : {};
      const rows = {};
      const posMap = {};
      clubs.forEach(function (c) {
        const r = srvRows[c.id] || {};
        rows[c.id] = { p: num(r.p), w: num(r.w), d: num(r.d), l: num(r.l), gf: num(r.gf), ga: num(r.ga), pts: num(r.pts) };
        /* السيرفر بيبعت المركز، فمفيش ترتيبين مختلفين للجدول. */
        if (Number(r.pos)) posMap[c.id] = Number(r.pos);
      });
      PICK_VIEW = {
        leagueId: leagueId, src: "server", clubs: clubs, rows: rows, posMap: posMap,
        fixtures: Array.isArray(st.fixtures) ? st.fixtures : [],
        round: Number(st.round) || 0,
        results: Array.isArray(st.results) ? st.results : []
      };
      return PICK_VIEW;
    }
    /* السيرفر لسه مابعتش ترتيب/جولات الدوري: بنرسم أندية الدوري نفسه (كلهم صفر)
       وجولاته من قايمة الأندية المحلية، لحد ما الحقول توصل. */
    const list = (typeof EN.leagueClubs === "function" ? EN.leagueClubs(leagueId) : []).slice()
      .sort(function (a, b) { return (Number(b.rating) || 0) - (Number(a.rating) || 0); });
    const clubs = list.map(function (c, i) { return { id: "p" + (i + 1), club: c.club, rating: c.rating }; });
    const rows = {};
    clubs.forEach(function (c) { rows[c.id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; });
    PICK_VIEW = {
      leagueId: leagueId, src: "local", clubs: clubs, rows: rows,
      fixtures: (typeof EN.fixturesFor === "function") ? EN.fixturesFor(clubs.map(c => c.id)) : [],
      round: 0, results: []
    };
    return PICK_VIEW;
  }
  /* جدول الدوري المفتوح: نفس دوال المحرك، ومركز السيرفر لو موجود. */
  function pickTable(leagueId) {
    const view = pickView(leagueId);
    const rows = EN.table({ clubs: view.clubs, rows: view.rows });
    if (view.posMap) {
      rows.forEach(function (r) { if (view.posMap[r.id]) r.pos = view.posMap[r.id]; });
      rows.sort(function (a, b) { return a.pos - b.pos; });
    }
    return rows;
  }
  /* ترتيب وجولات الدوري المعروض من السيرفر (league_view) — مرة عند فتح الدوري. */
  function loadLeagueView(leagueId) {
    if (!window.ggSeasonServer || typeof window.ggSeasonServer.leagueView !== "function") return;
    window.ggSeasonServer.leagueView(leagueId).then(function (res) {
      if (!res || !Array.isArray(res.clubs) || !res.clubs.length) return;
      LEAGUE_VIEW = res;
      if (HUB_NO_CLUB && String(HUB_NO_CLUB) === String(leagueId)) screenSeasonHub();
    }, function () { /* السيرفر مش متاح: بنكمل بالقايمة المحلية */ });
  }
  function paintHubLoading() {
    paint('<main class="ss ss-hub"><div class="ss-hub-loading" role="status" aria-live="polite">' +
      '<span class="ss-spin"></span></div></main>', function () { });
  }
  /* مفتاح «الهب جاهز» بقى بالـinstance: كل موسم بيتحمّل من السيرفر مرة واحدة. */
  function hubReadyKey() {
    const season = S || EN.load(ACTIVE_INSTANCE);
    return [ACTIVE_INSTANCE, season ? String(season.lobbyId || season.seed || "") : ""].join("|");
  }
  /* v70 بيرجّع حالة الموسم المطلوب؛ لو ناقصة (مفيش fixtures، أو نادي واحد بس)
     بنكمّل من النسخة المحفوظة لنفس الـinstance بدل ما الشاشة تفضى. */
  function mergeSeasonState(local, st) {
    if (!st) return local || null;
    if (!local) return st;
    const out = Object.assign({}, local, st);
    if (!Array.isArray(st.fixtures) || !st.fixtures.length) out.fixtures = local.fixtures;
    const srvClubs = Array.isArray(st.clubs) ? st.clubs : [];
    if (srvClubs.length < 6) {
      out.clubs = local.clubs;
      if (!st.rows || !Object.keys(st.rows).length) out.rows = local.rows;
    }
    if (!out.leagueId) out.leagueId = local.leagueId;
    if (!out.myClub) out.myClub = local.myClub;
    if (!out.leagueName) out.leagueName = local.leagueName;
    return out;
  }
  function screenSeasonHub() {
    if (typeof _origPush === "function") _origPush(screenSeasonHub);
    S = EN.load(ACTIVE_INSTANCE) || S;
    /* كل نداء موسم (تشكيلة، تدريب، بدء جولة، عروض) بياخد instance الموسم المعروض
       دلوقتي، مش «أحدث موسم» عند اللاعب. */
    if (window.ggSeasonServer && typeof window.ggSeasonServer.setInstance === "function") {
      try { window.ggSeasonServer.setInstance(EN.seasonInstance(S) || ACTIVE_INSTANCE || ""); } catch (e) { }
    }
    /* لو مفيش موسم مفتوح، الافتراضي هو موسم اللوبي بتاعي مش أحدث موسم على السيرفر. */
    if (!ACTIVE_INSTANCE) { const pref = preferredInstance(); if (pref) ACTIVE_INSTANCE = pref; }
    /* وضع اختيار الفريق: شاشة الموسم نفسها هي شاشة الاختيار — مفيش شاشة لوبي
       ولا شاشة انتظار منفصلة (قرار طارق). بنجيب اللوبي مرة (أسماء الفرق المتاحة)
       وبعدها بنرسم الشاشة على طول. */
    if (HUB_NO_CLUB) {
      if (!LOBBY && serverReady() && !PICK_LOADING) {
        PICK_LOADING = 1;
        return loadPickLobby(HUB_NO_CLUB, function () { PICK_LOADING = 0; screenSeasonHub(); });
      }
      return navRedirect(paintPickHub);
    }
    /* مفيش موسم محلي ومفيش instance: بنسأل السيرفر الأول (ممكن عنده مواسم) */
    if (!S && !ACTIVE_INSTANCE && !serverReady()) return navRedirect(screenSeasonPick);
    /* السيرفر بيبعت phase='done' لما الموسم يخلص — بنعامله زي done المحلي. */
    if (S && !S.done && String(S.phase || "") === "done") S.done = true;
    const readyKey = hubReadyKey();
    if (serverReady() && HUB_READY_KEY !== readyKey) {
      HUB_READY_KEY = readyKey;
      paintHubLoading();
      window.ggSeasonServer.boot(ACTIVE_INSTANCE).then(function (res) {
        const st = res && res.state;
        /* seasons[]: كل مواسم اللاعب. السيرفر القديم مابيبعتهاش — بنكمل بموسم واحد. */
        SEASONS = ((res && Array.isArray(res.seasons)) ? res.seasons : []).filter(function (it) {
          return !DEAD_INSTANCES[String(it.instance || it.instanceId || "")];
        });
        /* وضع اختيار الفريق وانت عندك موسم في نفس الدوري: بنفتح موسمك بدل الاختيار. */
        if (HUB_NO_CLUB) {
          const mineSeason = SEASONS.find(function (it) {
            return String(it.league || it.leagueId || "") === String(HUB_NO_CLUB) && !it.done;
          });
          const mi = mineSeason ? String(mineSeason.instance || mineSeason.instanceId || "") : "";
          if (mi && mi !== ACTIVE_INSTANCE) {
            HUB_NO_CLUB = null;
            ACTIVE_INSTANCE = mi;
            HUB_READY_KEY = "";
            SERVER_STATE = null;
            S = null;
            return screenSeasonHub();
          }
        }
        const inst = (res && res.instance) || (st && (st.instanceId || st.instance)) || ACTIVE_INSTANCE || "";
        if (inst) ACTIVE_INSTANCE = String(inst);
        /* مفيش موسم على السيرفر: مفيش موسم على الجهاز كمان. */
        /* مفيش حالة للموسم المطلوب: clearGhostSeason بتشيله وتفتح موسم تاني لو موجود. */
        if (!st) return clearGhostSeason();
        S = mergeSeasonState(EN.load(ACTIVE_INSTANCE), st);
        EN.save(S);
        SERVER_STATE = st;
        HUB_SYNC = [S.seed, S.lobbyId || "", S.round].join(":");
        HUB_READY_KEY = hubReadyKey();
        screenSeasonHub();
      }, function () {
        /* السيرفر مش متاح: بنكمل بالمحلي لو موجود */
        if (!S) return navRedirect(screenSeasonPick);
        screenSeasonHub();
      });
      return;
    }
    /* مفيش موسم محلي والسيرفر متاح: مكان الموسم هو شاشة الليجات، مش بداية سولو. */
    if (!S) return navRedirect(serverReady() ? screenSeasonLeagues : screenSeasonPick);
    const me = EN.myClub(S);
    const row = EN.myRow(S);
    const match = EN.myMatch(S);
    const openNow = watchOpen();
    const unread = num(S.unread) + num(S.offersPending) + num(S.offersNews);
    /* نادي في راحة الجولة (دوري بعدد أندية فردي): الجولة بتتقفل لوحدها على السيرفر */
    const onBye = !S.done && !match && openNow;
    const hero = S.done ? doneHero(row) : (match ? matchHero(match, openNow)
      : (onBye ? '<section class="ss-hero"><b>ناديك في راحة الجولة دي</b><small>مفيش ماتش ليك في الجولة ' + (S.round + 1) + ' — الجولة بتتقفل لوحدها.</small><div class="ss-hero-btns ss-hero-btns-1">' + newsBtnHTML() + '</div></section>'
        : '<section class="ss-hero"><b>استنى الجولة الجاية</b></section>'));

    paint('<main class="ss ss-hub">' +
      /* الشريط العلوي: الإشعارات يمين، الكوينز في النص، والانسحاب والرجوع على الشمال. */
      '<header class="ss-top ss-top-hub">' +
      /* زرار «أخبار» بيفتح فيد إكس (screenNews) وبيظهر دايمًا؛ الجرس فضل على screenSeasonNews. */
      '<div class="ss-hub-acts">' +
      '<button class="ss-bell" id="ssBell" type="button" aria-label="الإشعارات" title="الإشعارات">' + icon("bell") + (unread ? '<i>' + unread + '</i>' : '') + '</button>' +
      '</div>' +
      '<div class="ss-coins" title="ميزانية الموسم — غير رصيد الكوينز">' + icon("coin") + '<b>' + num(S.budget) + '</b><small class="ss-coins-lbl">ميزانية الموسم</small></div>' +
      '<button class="btn g sm" id="ssBack" type="button">رجوع</button>' +
      '</header>' +
      /* شريط المواسم اتشال بقرار طارق: التبديل بين المواسم من شاشة «دورياتي»
         (كارت كل لوبي بيفتح موسمه)، فمفيش شرائط فوق الهب. */
      '<div class="ss-hub-scroll">' + hero +
      /* الجدول والجولات: في وضع اختيار الفريق بيتقروا من الدوري المفتوح نفسه
         (pickView)، وفي الموسم العادي من الموسم بتاع اللاعب. */
      '<section class="ss-box ss-tablebox"><div class="ss-box-head"><b>الجدول</b><button type="button" id="ssTableBtn">الكل</button></div>' +
      '<div class="ss-table">' + tableRows(5) + '</div></section>' +
      '<section class="ss-box ss-fixbox"><div class="ss-box-head ss-round-head">' +
      '<span class="ss-round-count" dir="ltr">' + roundsTotal() + '/' + shownRound() + '</span>' +
      '<button type="button" class="ss-round-pick" id="ssRoundPick" aria-haspopup="listbox">الجولة ' + shownRound() + ' <i>▾</i></button>' +
      '</div><div class="ss-fixlist">' + fixturesHTML(shownRound()) + '</div></section></div>' +
      /* الشريط السفلي: السوق يمين والانسحاب شمال، بوكسين متساويين.
         «تشكيلتي» بقت من بوكس «ضد»، و«تدريب» جوه شاشة التشكيلة. */
      '<nav class="ss-acts ss-acts-2">' +
      '<button type="button" id="ssMarket">' + icon("cart") + 'السوق</button>' +
      '<button type="button" class="ss-act-danger" id="ssWithdrawBottom">انسحاب</button>' +
      '</nav></main>',
      () => {
        el("ssBack").onclick = function () { return navBack(screenSeasonLeagues); };
        el("ssBell").onclick = screenSeasonNews;
        const withdrawBtn = el("ssWithdrawBottom");
        if (withdrawBtn) withdrawBtn.onclick = confirmWithdrawSeason;
        if (onBye) syncByeRound(); else syncSeasonFromServer();
        const marketBtn = el("ssMarket");
        if (marketBtn) marketBtn.onclick = screenSeasonMarket;
        const tableBtn = el("ssTableBtn");
        if (tableBtn) tableBtn.onclick = screenSeasonTable;
        /* الجدول: أي فريق بيتداس عليه — فريقي على «تشكيلتي»، وغيره على تشكيلته للعرض. */
        root().querySelectorAll(".ss-tablebox [data-club]").forEach(function (b) {
          b.onclick = function () { openTableClub(b.dataset.club, screenSeasonHub); };
        });
        const play = el("ssPlay");
        if (play) play.onclick = playSeasonMatch;
        const roundPick = el("ssRoundPick");
        if (roundPick) roundPick.onclick = openRoundPicker;
        document.querySelectorAll("[data-replay]").forEach(row => {
          row.onclick = () => openSeasonReplay(Number(row.dataset.replay));
        });
        const news = el("ssNews");
        if (news) news.onclick = function () {
          if (typeof window.screenNews === "function") return window.screenNews();
          return screenSeasonNews();
        };
        /* جنب فريقي = «تشكيلتي»، وجنب الخصم = تقرير الخصم.
           بنبعت اسم نادي الخصم صريح، وكمان من غير ما الـevent يتسرب كأول باراميتر. */
        const vsMine = el("ssVsMine");
        if (vsMine) vsMine.onclick = function (ev) { if (ev) ev.preventDefault(); screenSeasonSquad(); };
        const vsOpp = el("ssVsOpp");
        if (vsOpp) vsOpp.onclick = function (ev) {
          if (ev) ev.preventDefault();
          screenSeasonReport((match && match.opp && match.opp.club) || "", { back: screenSeasonHub });
        };
        /* زرار الشير: نفس شيت مشاركة الدوري اللي كان في اللوبي. */
        const vsShare = el("ssVsShare");
        if (vsShare) vsShare.onclick = function (ev) {
          ev.stopPropagation();
          /* لو اللوبيهات لسه مجابتش (دخلت الهب على طول)، بنجيبها الأول عشان الشيت يلاقي الكود. */
          if (!(LEAGUE_ROWS && LEAGUE_ROWS.length) && serverReady()) {
            window.ggSeasonServer.lobbies().then(function (res) {
              LEAGUE_ROWS = (res && res.lobbies) || [];
              openShareSheet(S.leagueId);
            }, function () { openShareSheet(S.leagueId); });
            return;
          }
          openShareSheet(S.leagueId);
        };
        const end = el("ssEnd");
        if (end) end.onclick = screenSeasonEnd;
        /* الجولة مقفولة: العدّاد بيتحرك على الزرار لحد ٩ بالليل، وعند ٩ بنسأل السيرفر
           (كل ١٥ ثانية لو لسه ما فتحش). مفيش أي حاجة بتتحسب من الشاشة. */
        const timer = el("ssTimer");
        if (timer && !openNow && !S.done) {
          let ticks = 0;
          tickTimer = setInterval(function () {
            const left = countdownTo() - Date.now();
            timer.textContent = EN.countdown(left > 0 ? left : 0);
            if (left <= 0 && ticks % 15 === 0) pullSeasonState();
            ticks++;
          }, 1000);
        }
        /* الجولة شغالة: الزرار «مشاهدة مباشر» لحد ما الماتش يخلص، وبعدها «مشاهدة» —
           بنقلبها لوحدها من غير ما اللاعب يعمل حاجة. */
        if (play && openNow && liveNow()) {
          tickTimer = setInterval(function () {
            if (liveNow()) return;
            stopTick();
            screenSeasonHub();
          }, 1000);
        }
      });
  }
  function tableRows(limit) {
    /* وضع اختيار الفريق: الجدول بجدول الدوري المفتوح. الصفوف مش أزرار لأن مفيش
       نادي ليه تشكيلة في الموسم ده لسه. */
    if (HUB_NO_CLUB) {
      return pickTable(HUB_NO_CLUB).slice(0, limit).map(r =>
        '<div class="ss-tr">' +
        '<span class="ss-tp">' + r.pos + '</span>' +
        '<span class="ss-tc">' + crest(r.club, 22) + '<b>' + esc2(r.club) + '</b></span>' +
        '<span class="ss-tn">' + r.pts + '</span></div>').join("");
    }
    const rows = EN.table(S);
    const pick = rows.slice(0, limit).concat(rows.filter(r => r.isMe && r.pos > limit));
    /* صفوف الجدول بقت أزرار: أي نادي بيتداس عليه يفتح تشكيلته على طول،
       من غير ما تحتاج تدخل تاب «الكل» الأول. */
    /* صفوف الجدول أزرار: فريقي بيفتح «تشكيلتي»، وأي فريق تاني بيفتح تشكيلته الحالية
       للعرض بس (نفس بوكس تقرير الفريق، من غير تعديل). */
    return pick.map(r =>
      '<button type="button" class="ss-tr' + (r.isMe ? ' me' : '') + '" data-club="' + esc2(r.club) + '">' +
      '<span class="ss-tp">' + r.pos + '</span>' +
      '<span class="ss-tc">' + crest(r.club, 22) + '<b>' + esc2(r.club) + '</b></span>' +
      '<span class="ss-tn">' + r.pts + '</span></button>').join("");
  }
  /* نتايج الجولات: السيرفر (v55) بيبعت `state.results` بشكل [{round, scores:[{home,away,gh,ga}]}]
     لكل جولة اتلعبت، فبنفضّله على أي نسخة محلية. لو الحالة لسه ما وصلتش، بنرجع
     للمحلي، وبعدين لأي `history[]` فيه `scores`. */
  let SERVER_STATE = null;
  function roundResults() {
    if (HUB_NO_CLUB) return pickView(HUB_NO_CLUB).results;
    const server = (SERVER_STATE && Array.isArray(SERVER_STATE.results)) ? SERVER_STATE.results : [];
    if (server.length) return server;
    const local = Array.isArray(S.results) ? S.results : [];
    if (local.length) return local;
    const hist = Array.isArray(S.history) ? S.history : [];
    return hist.filter(h => h && Array.isArray(h.scores) && h.scores.length)
      .map(h => ({ round: Number(h.round) || 0, scores: h.scores }));
  }
  /* الجولة اللي معروضة في بوكس الجولة. الافتراضي: نتايج آخر جولة لحد ١٢ بالليل،
     وبعد ١٢ البوكس بيقلب لجدول الجولة اللي بعدها (مين هيلاعب مين). واللاعب يقدر
     يغيّر الجولة من القايمة المنسدلة. */
  let HUB_ROUND = 0;
  function roundsTotal() {
    if (HUB_NO_CLUB) {
      try { return Math.max(1, pickView(HUB_NO_CLUB).fixtures.length || 1); } catch (e) { return 1; }
    }
    try { return Math.max(1, EN.roundsOf(S) || 1); } catch (e) { return 1; }
  }
  const cairoFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  });
  function cairoFieldsOf(stamp) {
    return Object.fromEntries(cairoFmt.formatToParts(stamp).filter(p => p.type !== "literal")
      .map(p => [p.type, Number(p.value)]));
  }
  /* ١٢ بالليل بتوقيت القاهرة لليوم اللي فيه اللحظة دي */
  function cairoMidnight(stamp) {
    const f = cairoFieldsOf(Number(stamp) || Date.now());
    const target = Date.UTC(f.year, f.month - 1, f.day);
    const shift = function (s) {
      const g = cairoFieldsOf(s);
      return s + target - Date.UTC(g.year, g.month - 1, g.day, g.hour, g.minute, g.second);
    };
    return shift(shift(target));
  }
  /* ---------- حالة الجولة: السيرفر هو اللي بيحسم ----------
     السيرفر بيبعت phase (upcoming/live) و settledAt (وقت الحسم) و closeAt (آخر لحظة
     بتتعرض فيها النتايج). الحسم تلقائي ٩ بالليل — مفيش أي ضغطة من اللاعب في حساب
     الجولة. لو الحالة محلية (مفيش phase) بنحسبها من openAt زي الأول. */
  function phaseOf() {
    const p = String((S && S.phase) || "");
    if (p === "live" || p === "upcoming" || p === "done") return p;
    if (!S || S.done) return "upcoming";
    return EN.roundOpen(S) ? "live" : "upcoming";
  }
  /* الجولة شغالة دلوقتي (٩ لـ١٢)؟ ده اللي بيسمح بالمشاهدة. */
  function watchOpen() { return !!(S && !S.done && phaseOf() === "live"); }
  function stampOf(value) {
    const n = num(value);
    return n && n < 1e12 ? n * 1000 : n;
  }
  /* وقت حسم الجولة: من السيرفر، وإلا ٩ بالليل. */
  function settledAt() {
    return stampOf(S && (S.settledAt || S.settled_at)) || num(S && S.openAt) || 0;
  }
  /* آخر لحظة بتتعرض فيها نتايج الجولة: closeAt من السيرفر، وإلا نص الليل اللي بعد الفتح. */
  function closeAt() {
    const fromServer = stampOf(S && (S.closeAt || S.close_at));
    if (fromServer) return fromServer;
    const openAt = num(S && S.openAt);
    return openAt ? cairoMidnight(openAt) : 0;
  }
  /* الماتش نفسه لسه شغال؟ (مدة الماتش من السيرفر، وإلا ٣ دقايق زي شاشة المشاهدة) */
  function matchEndAt() {
    const start = settledAt();
    return start ? start + (Number(S && S.matchDurationMs) || 180000) : 0;
  }
  function liveNow() { const end = matchEndAt(); return !!end && Date.now() < end; }
  /* ٩ بالليل الجاي: اللي الزرار بيعّد له وقت الجولة المقفولة. */
  function countdownTo() {
    /* نفس رقم كارت الدوري بالظبط: openAt من السيرفر، من غير حساب محلي تاني. */
    const openAt = openAtOf(S) || openAtOf(LOBBY);
    if (openAt) return openAt;
    try { return EN.nextOpenAt(Date.now()) || 0; } catch (e) { return 0; }
  }
  function shownRound() {
    const total = roundsTotal();
    const pick = Number(HUB_ROUND) || 0;
    if (pick >= 1 && pick <= total) return pick;
    /* وضع اختيار الفريق: الجولة الجاية في الليج ده (مفيش نتايج لسه). */
    if (HUB_NO_CLUB) return Math.min(total, (Number(pickView(HUB_NO_CLUB).round) || 0) + 1) || 1;
    const results = roundResults();
    if (results.length) {
      const last = Math.min(total, Number(results[results.length - 1].round) || 1);
      if (S.done) return last;
      /* النتايج لحد ١٢ بالليل، وبعدها البوكس يقلب على الجولة اللي بعدها. */
      const until = closeAt();
      return (until && Date.now() < until) ? last : Math.min(total, last + 1);
    }
    return Math.min(total, Number(S.round || 0) + (S.done ? 0 : 1)) || 1;
  }
  function fixturesHTML(round) {
    const wanted = Number(round) || shownRound();
    const results = roundResults();
    const view = HUB_NO_CLUB ? pickView(HUB_NO_CLUB) : null;
    const clubName = id => (((view ? view.clubs : S.clubs).find(c => c.id === id)) || {}).club || id;
    const played = results.find(r => Number(r.round) === wanted);
    if (played && Array.isArray(played.scores) && played.scores.length) {
      return played.scores.map(m => {
        const mine = m.home === "me" || m.away === "me";
        return '<div class="ss-fix' + (mine ? ' me' : '') + '"' +
          (mine ? ' data-replay="' + played.round + '" role="button" tabindex="0"' : '') + '>' +
          '<span class="ss-fh">' + crest(clubName(m.home), 18) + esc2(clubName(m.home)) + '</span>' +
          '<b>' + m.gh + ' - ' + m.ga + '</b>' +
          '<span class="ss-fa">' + esc2(clubName(m.away)) + crest(clubName(m.away), 18) + '</span></div>';
      }).join("");
    }
    const pairs = (view ? (view.fixtures[wanted - 1] || []) : EN.roundFixtures(S, wanted - 1)) || [];
    return pairs.map(p =>
      '<div class="ss-fix' + ((p[0] === "me" || p[1] === "me") ? ' me' : '') + '">' +
      '<span class="ss-fh">' + crest(clubName(p[0]), 18) + esc2(clubName(p[0])) + '</span><b class="vs">ضد</b>' +
      '<span class="ss-fa">' + esc2(clubName(p[1])) + crest(clubName(p[1]), 18) + '</span></div>').join("");
  }
  /* قايمة الجولات: بتبدّل الجولة اللي البوكس بيعرضها من غير ما تخرج من الهب. */
  function openRoundPicker() {
    const total = roundsTotal();
    const current = shownRound();
    const playedRounds = new Set(roundResults().map(r => Number(r.round)));
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-box"><b>اختار الجولة</b>' +
      '<div class="ss-round-list">' + Array.from({ length: total }, (_, i) => i + 1).map(n =>
        '<button type="button" class="ss-round-item' + (n === current ? " on" : "") + (playedRounds.has(n) ? " done" : "") +
        '" data-round="' + n + '">الجولة ' + n + '</button>').join("") +
      '</div><button type="button" class="ss-btn" id="ssRoundClose">تم</button></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("#ssRoundClose").onclick = function () { sheet.remove(); };
    sheet.querySelectorAll("[data-round]").forEach(function (b) {
      b.onclick = function () {
        HUB_ROUND = Number(b.dataset.round) || 1;
        sheet.remove();
        screenSeasonHub();
      };
    });
  }
  /* اسم زرار الماتش: «مشاهدة مباشر» من ٩ بالليل لحد ما الماتش يخلص فعليًا، وبعد كده
     «مشاهدة». الجولة المقفولة مالهاش أي كلمة على الزرار — العدّاد بس. */
  function matchButtonLabel() {
    return liveNow() ? "مشاهدة مباشر" : "مشاهدة";
  }
  function matchButtonHTML(watching) {
    if (!watching) {
      return '<button type="button" class="ss-btn off ss-btn-wait" id="ssPlay" disabled>' +
        '<em class="ss-clock" id="ssTimer">' + EN.countdown(countdownTo() - Date.now()) + '</em></button>';
    }
    return '<button type="button" class="ss-btn" id="ssPlay">' + matchButtonLabel() + '</button>';
  }
  /* بوكس الخصم: فريقي ضد الخصم. الجنب بيتحدد حسب صاحب الأرض — على أرضي فريقي
     على الشمال، وبرّه فريقي على اليمين. الجنبين قابلين للضغط: فريقي بيفتح
     «تشكيلتي»، والخصم بيفتح تقريره. */
  /* زرار «أخبار»: مكانه الأصلي جنب العداد/زرار الماتش تحت الفريقين (قرار طارق). */
  function newsBtnHTML() {
    return '<button type="button" class="ss-btn ss-btn-news" id="ssNews" aria-label="الأخبار" title="الأخبار">' +
      icon("news") + '<b>أخبار</b></button>';
  }
  function matchHero(match, openNow) {
    const opp = match.opp;
    const me = EN.myClub(S) || {};
    const side = function (club, rating, id, extra) {
      return '<button type="button" class="ss-vsside' + (extra || '') + '" id="' + id + '">' +
        crest(club, 46) +
        '<span class="ss-vsside-txt"><b>' + esc2(club) + '</b><small>تقييم ' + rating + '</small></span></button>';
    };
    const mineSide = side(me.club || "فريقي", me.rating || 0, "ssVsMine");
    const oppSide = side(opp.club, opp.rating, "ssVsOpp", " ss-vsside-opp");
    const mid = '<div class="ss-vsmid">' +
      '<button type="button" class="ss-vsshare" id="ssVsShare" aria-label="شارك الدوري" title="شارك الدوري">' + icon("share") + '</button>' +
      '<span class="ss-vsscore"><b>ضد</b></span></div>';
    /* في RTL أول عنصر بيظهر على اليمين، فترتيب العنصرين هو اللي بيحدد الجنب. */
    const row = match.mineHome ? (oppSide + mid + mineSide) : (mineSide + mid + oppSide);
    return '<section class="ss-hero ss-hero-vs">' +
      '<div class="ss-vsrow">' + row + '</div>' +
      '<div class="ss-hero-btns">' +
      matchButtonHTML(openNow) + newsBtnHTML() +
      '</div></section>';
  }
  function doneHero(row) {
    return '<section class="ss-hero ss-hero-done"><span class="ss-venue">خلص الموسم</span>' +
      '<div class="ss-vs"><span class="ss-medal">' + icon("cup") + '</span>' +
      '<div class="ss-vs-txt"><b>المركز ' + (row ? row.pos : "-") + '</b><small>' + (row ? row.pts : 0) + ' نقطة</small>' +
      '<em class="ss-open">مكافآتك مستنية</em></div></div>' +
      '<div class="ss-hero-btns"><button type="button" class="ss-btn" id="ssEnd">شوف المكافأة</button>' + newsBtnHTML() + '</div></section>';
  }

  /* ---------- الجدول الكامل ---------- */
  /* كراسي اللوبي (اسم اللاعب اللي ماسك كل فريق) بتيجي من نفس مكان شاشة اللوبي،
     بس من غير ما نفتح اللوبي: بنسأل السيرفر مرة عن حالة اللوبي ونحتفظ بيها. */
  let TABLE_SEATS_ASKED = "";
  function seatsForMyLobby() {
    if (!LOBBY || !S || String(LOBBY.id) !== String(S.lobbyId)) return [];
    return EN.lobbyTable(LOBBY) || [];
  }
  function screenSeasonTable() {
    if (typeof _origPush === "function") _origPush(screenSeasonTable);
    /* وضع اختيار الفريق: جدول الدوري المفتوح كامل (كل الأندية)، ومفيش تدويس على
       صف لأن مفيش موسم لسه. */
    if (HUB_NO_CLUB) {
      const viewRows = pickTable(HUB_NO_CLUB);
      paint('<main class="ss ss-table-screen"><header class="ss-top"><button class="ss-back" id="ssBack" type="button">رجوع</button><h1>الجدول</h1><span class="ss-top-sp"></span></header>' +
        '<div class="ss-box ss-box-flat ss-tablebox"><div class="ss-table ss-table-full"><div class="ss-th"><span class="ss-tp">#</span><span class="ss-tc">النادي</span><span class="ss-td">لعب</span><span class="ss-td">فارق</span><span class="ss-tn">ن</span></div>' +
        viewRows.map(r =>
          '<div class="ss-tr"><span class="ss-tp">' + r.pos + '</span>' +
          '<span class="ss-tc">' + crest(r.club, 22) + '<span class="ss-tc-txt"><b>' + esc2(r.club) + '</b></span></span>' +
          '<span class="ss-td">' + r.p + '</span><span class="ss-td">' + r.gd + '</span><span class="ss-tn">' + r.pts + '</span></div>').join("") +
        '</div></div></main>',
        () => { el("ssBack").onclick = () => navBack(screenSeasonHub); });
      return;
    }
    S = EN.load() || S;
    /* لسه معندناش كراسي اللوبي؟ بنجيبها مرة واحدة وبعدين نرندر تاني بالأسماء. */
    if (serverReady() && S && S.lobbyId && !seatsForMyLobby().length && TABLE_SEATS_ASKED !== String(S.lobbyId)) {
      TABLE_SEATS_ASKED = String(S.lobbyId);
      window.ggSeasonServer.lobbyState(S.lobbyId).then(function (st) {
        if (st) LOBBY = st;
        screenSeasonTable();
      }, function () { });
    }
    const seats = seatsForMyLobby();
    const seatByClub = {};
    seats.forEach(function (s) { seatByClub[String(s.club || "").toLowerCase()] = s; });
    /* اسم اللاعب اللي ماسك الفريق زي اللوبي بالظبط؛ كرسي الـCPU من غير اسم. */
    const managerOf = function (club) {
      const seat = seatByClub[String(club || "").toLowerCase()];
      if (!seat || seat.cpu) return "";
      return String(seat.name || "").trim();
    };
    const rows = EN.table(S);
    const body = rows.map(r => {
      const mgr = managerOf(r.club);
      return '<button type="button" class="ss-tr' + (r.isMe ? ' me' : '') + '" data-club="' + esc2(r.club) + '">' +
        '<span class="ss-tp">' + r.pos + '</span>' +
        '<span class="ss-tc">' + crest(r.club, 22) + '<span class="ss-tc-txt"><b>' + esc2(r.club) + '</b>' +
        (mgr ? '<small>' + esc2(mgr) + '</small>' : '') + '</span></span>' +
        '<span class="ss-td">' + r.p + '</span><span class="ss-td">' + r.gd + '</span><span class="ss-tn">' + r.pts + '</span></button>';
    }).join("");
    paint('<main class="ss ss-table-screen"><header class="ss-top"><button class="ss-back" id="ssBack" type="button">رجوع</button><h1>الجدول</h1><span class="ss-top-sp"></span></header>' +
      '<div class="ss-box ss-box-flat ss-tablebox"><div class="ss-table ss-table-full"><div class="ss-th"><span class="ss-tp">#</span><span class="ss-tc">النادي</span><span class="ss-td">لعب</span><span class="ss-td">فارق</span><span class="ss-tn">ن</span></div>' + body + '</div></div></main>',
      () => {
        el("ssBack").onclick = () => navBack(screenSeasonHub);
        root().querySelectorAll("[data-club]").forEach(function (b) {
          b.onclick = function () { openTableClub(b.dataset.club, screenSeasonTable); };
        });
      });
  }

  /* الضغط على فريق في جدول الترتيب (الهب أو الجدول الكامل):
     - فريقي أنا → «تشكيلتي» (الشاشة اللي بعدّل فيها: السوق والمدرب والتدريب).
     - أي فريق تاني → تشكيلته الحالية للعرض بس، نفس بوكس تقرير الفريق من غير تعديل. */
  function openTableClub(club, back) {
    S = EN.load(ACTIVE_INSTANCE) || S;
    const me = EN.myClub(S);
    if (me && String(me.club || "").toLowerCase() === String(club || "").toLowerCase()) {
      return screenSeasonSquad();
    }
    return screenSeasonReport(club, { back: back });
  }

  /* ---------- التشكيلة ---------- */
  /* ---------- تشكيلة الموسم ----------
     نفس وظايف شاشة «فريقي» (ملعب + أفضل تشكيلة + الخطة + احتياطي + مدرب للعرض + سحب)،
     بس بتصميم خاص بيها: هيدر بهوية الدوري والجولة، بانلات مشطوفة وألوان سماوي/تركواز
     زي شاشة اختيار اللاعب في الدريفت (06a-choice-draft.js + .choice-draft-screen).
     الكروت والملعب والأزرار كلها مكوّنات اللعبة نفسها — الستايل بس في css/season.css. */
  /* ---------- شاشة التشكيلة ----------
     نفس شكل وقدرات شاشة «فريقي» الأساسية (نفس القشرة والمكوّنات: topline / substrip /
     pitch-actions / squad-sheet / bench-grid)، والبيانات بتيجي من موسم اللوبي مش من نادي
     اللاعب الأساسي. عشان كده الشاشة بتستخدم كلاسات اللعبة نفسها من غير أي سكين خاص. */
  /* كروت الموسم لازم تعرض تقييم اللاعب بعد التقوية، مش الرقم الأصلي اللي جاي من
     قاعدة اللاعبين أو المحروق في الصورة. بنلفّ findPlayer وقت بناء الشاشة بس،
     فكل كارت (ملعب/احتياطي/أضافي) بياخد تقييمه الموسمي، والرقم الأصلي بيفضل
     معروف للكارت (baseRating) عشان يعرف يعيد رسم الرقم على الصورة. */
  function withSeasonRatings(build) {
    const original = window.findPlayer;
    if (typeof original !== "function") return build();
    window.findPlayer = function (ref) {
      let player = original.apply(this, arguments);
      if (!player) return player;
      /* كارت الموسم = الجولد أو الأقل: لو اللاعب عنده نسخة أعلى مسجلة قبل كده في الكاتالوج،
         الموسم بيعرض النسخة المؤهلة بدل الأعلى. */
      try {
        const seasonCard = typeof EN.seasonCardOf === "function" ? EN.seasonCardOf(player.n) : null;
        if (seasonCard && seasonCard !== player) player = seasonCard;
      } catch (e) { }
      /* بنحسب التقييم من المحرك مباشرة: ratingOf بينده findPlayer تاني، فالنداء
         من هنا بيعمل لفة لا نهائية. */
      let rated = 0;
      try { rated = S ? EN.effectiveRating(S, player) : 0; } catch (e) { rated = 0; }
      if (!rated || rated === player.r) return player;
      return Object.assign({}, player, { r: rated, baseRating: player.r });
    };
    try { return build(); } finally { window.findPlayer = original; }
  }

  function screenSeasonSquad() {
    if (typeof _origPush === "function") _origPush(screenSeasonSquad);
    S = EN.load() || S;
    const me = EN.myClub(S);
    const xi = EN.myXI(S);
    const coach = realCoachFor(me.club, me.rating);
    const benchAll = me.squad.filter(function (p) { return xi.indexOf(p.n) < 0; });
    const slots = (typeof BENCH_SLOT_POSITIONS !== "undefined" && BENCH_SLOT_POSITIONS.length)
      ? BENCH_SLOT_POSITIONS : ["G", "D", "M", "F"];
    const shown = benchAll.slice(0, slots.length);
    const extra = benchAll.slice(slots.length);
    const ratings = xi.map(function (n) { return ratingOf(n); });
    const baseAvg = ratings.length ? ratings.reduce(function (a, b) { return a + b; }, 0) / ratings.length : 0;
    let ovr = baseAvg;
    try { if (typeof coachAdjustedPower === "function" && coach) ovr = coachAdjustedPower(baseAvg, coach); } catch (e) { }
    const open = SEASON_BENCH_OPEN;
    const posName = function (p) {
      try { return (typeof POS_NAME !== "undefined" && POS_NAME[p]) ? POS_NAME[p] : ""; } catch (e) { return ""; }
    };
    const benchHTML = withSeasonRatings(function () { return '<div class="bench-grid">' + slots.map(function (pos, i) {
      const entry = shown[i];
      const player = entry ? ((typeof findPlayer === "function") ? findPlayer(entry.n) : null) : null;
      const label = player
        ? ("بديل " + (typeof POS_SHORT !== "undefined" && POS_SHORT[player.p] ? POS_SHORT[player.p] : posName(player.p)))
        : (pos ? ("بديل " + (typeof POS_SHORT !== "undefined" && POS_SHORT[pos] ? POS_SHORT[pos] : posName(pos))) : "مرن");
      /* نفس خانة الاحتياطي في «فريقي» بالظبط: نفس الكارت ونفس الخانة الفاضية */
      const empty = (function () {
        try {
          if (pos && typeof emptySlotCardHTML === "function") return emptySlotCardHTML(pos);
          if (!pos && typeof flexibleBenchSlotHTML === "function") return flexibleBenchSlotHTML();
          if (typeof emptySlotCardHTML === "function") return emptySlotCardHTML(pos);
        } catch (e) { }
        return '<span class="ss-bench-empty"><b>' + esc2(pos ? posName(pos) : "مرن") + '</b><small>فاضي</small></span>';
      })();
      return '<button class="bench-slot' + (player ? " owned-slot" : "") + '" type="button"' +
        ' data-squad-slot="bench" data-index="' + i + '" data-position="' + (pos || "ANY") + '" aria-pressed="false">' +
        '<small>' + esc2(label) + '</small>' +
        (player ? cardHTML(player, "bench-player-card") : empty) +
        '</button>';
    }).join("") +
      '<button class="bench-slot bench-store-card" type="button" id="ssExtra" aria-label="أضافي اللاعبين">' +
      '<small>أضافي</small><span class="bench-store-ico" aria-hidden="true">👥</span>' +
      '<span class="bench-store-count" dir="ltr">+' + extra.length + '</span></button>' +
      '</div>'; });
    const overlay = '<div class="squad-topline">' +
        '<button class="btn g sm ss-sq-back" id="ssBack" type="button">رجوع</button>' +
        '<div class="squad-overall" title="تقييم التشكيلة مع مدرب النادي"><b>' + ovr.toFixed(1) + '</b><span>OVR</span></div>' +
        '<span class="gg-ti-chip" aria-disabled="true" title="نادي الموسم">' +
          seasonCrest(me.club, 22) + '<span class="gg-ti-chip-name"><i class="ss-mode-tag">الموسم</i>' +
          esc2(me.club) + '</span></span>' +
      '</div>' +
      '<div class="squad-substrip ss-squad-substrip-3">' +
        '<button class="btn g sm" id="ssBestXI" type="button">أفضل تشكيلة</button>' +
        '<button class="btn g sm" id="ssTrain2" type="button">تدريب</button>' +
        '<button class="btn g sm" id="ssFormation" type="button">الخطة · <span dir="ltr">' + esc2(me.formation) + '</span></button>' +
      '</div>' +
      '<div class="squad-pitch-actions">' +
        '<button class="btn g sm" id="ssBenchToggle" type="button" aria-expanded="' + (open ? "true" : "false") + '">' +
          '<span>' + (open ? "إخفاء الاحتياطي" : "الاحتياطي · " + benchAll.length) + '</span></button>' +
        '<button class="btn g sm" id="ssCoach" type="button" aria-disabled="true" title="مدرب النادي">' +
          esc2(coach ? coach.n : "بدون مدرب") + '</button>' +
      '</div>' +
      (benchAll.length ? '<div class="squad-sheet">' + benchHTML + '</div>' : '');
    const pitch = withSeasonRatings(function () {
      return (typeof squadPitchHTML === "function")
        ? squadPitchHTML({ formation: me.formation, starters: xi, bench: [] }, overlay)
        : seasonPitch(xi, me.formation, ratingOf, me.club);
    });
    paint('<div class="squad-screen ss-season-squad' + (open ? ' has-squad-sheet' : ' ss-bench-off') + '">' + pitch + '</div>', function () {
      /* الجاهزية تحت كل لاعب — بتتحقن بعد الرسم لأن الكروت جاية من مكوّن اللعبة نفسه. */
      paintCondBars(shown);
      el("ssBack").onclick = () => navBack(screenSeasonHub);
      const f = el("ssFormation");
      if (f) f.onclick = function () { openSeasonFormationSheet(screenSeasonSquad); };
      const trainBtn = el("ssTrain2");
      if (trainBtn) trainBtn.onclick = screenSeasonTraining;
      const bt = el("ssBenchToggle");
      if (bt) bt.onclick = function () { SEASON_BENCH_OPEN = !SEASON_BENCH_OPEN; screenSeasonSquad(); };
      const extraBtn = el("ssExtra");
      if (extraBtn) extraBtn.onclick = function () { openSeasonExtraSheet(extra); };
      const best = el("ssBestXI");
      if (best) best.onclick = function () {
        const picked = EN.pickXI(me.squad, me.formation, S);
        /* قائمة مش مكفية: بنقول للاعب بدل ما نحط تشكيلة ناقصة تترفض على السيرفر بصمت */
        if (!Array.isArray(picked) || picked.length < 11) {
          const have = (me.squad || []).length;
          toast("قائمتك فيها " + have + " لاعب — محتاج ١١ لاعب مختلف على الأقل عشان أفضل تشكيلة تتظبط");
          return;
        }
        me.xi = picked;
        EN.save(S);
        screenSeasonSquad();
        /* الرفع للسيرفر بيمشي من مسار واحد بس: wrapper الحفظ في js/07c-season-server.js */
        toast("أفضل تشكيلة");
      };
      /* ضغطة على خانة = اختيار، وضغطة على خانة تانية = تبديل (نفس فكرة الشاشة الأساسية) */
      if (SQ_PICK) {
        const node = root().querySelector('[data-squad-slot="' + SQ_PICK.area + '"][data-index="' + SQ_PICK.index + '"]');
        if (node) node.classList.add("selected");
      }
      root().querySelectorAll("[data-squad-slot]").forEach(function (node) {
        node.onclick = function () {
          if (dragJustEnded()) return;
          const slot = { area: node.dataset.squadSlot, index: Number(node.dataset.index) };
          /* الضغط على كارت لاعب بيفتح ورقته (جاهزية/سعر/عرض للبيع/تفاصيل)، زي شاشة «فريقي». */
          const cardName = slot.area === "starter"
            ? (EN.myXI(S)[slot.index] || "")
            : (((shown[slot.index] || {}).n) || "");
          if (cardName) return playerSheet(cardName);
          if (!SQ_PICK) { SQ_PICK = slot; return screenSeasonSquad(); }
          if (SQ_PICK.area === slot.area && SQ_PICK.index === slot.index) { SQ_PICK = null; return screenSeasonSquad(); }
          const done = seasonSlotSwap(SQ_PICK, slot);
          SQ_PICK = done ? null : slot;
          screenSeasonSquad();
        };
      });
      wireSeasonDrag();
      /* الاحتياطي مفتوح: بنحجز مساحته من الملعب، عشان آخر صف (حارس المرمى)
         ما يستخبىش تحت شريط الاحتياطي في التشكيلات اللي بتترسم صفوف */
      wireSeasonSquadFit();
    });
  }

  /* طبقة الكروت ممدودة على الملعب كله (inset:0)، فالصف الأول ممكن يطلع فوق سطر
     الأدوات، وآخر صف يستخبى تحت الاحتياطي. بنحصر الطبقة في المساحة بينهم:
     من تحت السطر لحد بداية الاحتياطي (أو آخر الملعب لو الاحتياطي مقفول). */
  function fitSeasonSquadLayer() {
    const pitch = root().querySelector(".squad-pitch.coord-pitch");
    if (!pitch) return;
    const layer = pitch.querySelector(".coord-layer");
    const strip = root().querySelector(".squad-substrip");
    if (!layer || !strip) return;
    layer.style.transform = "";
    const slots = Array.prototype.slice.call(pitch.querySelectorAll(".coord-slot"));
    if (slots.length < 2) return;
    const pitchBox = pitch.getBoundingClientRect();
    const padB = parseFloat(getComputedStyle(pitch).paddingBottom) || 0;
    const sheet = root().querySelector(".squad-sheet");
    const sheetOpen = !!sheet && getComputedStyle(sheet).visibility !== "hidden";
    const bandTop = strip.getBoundingClientRect().bottom + 4;
    const bandBottom = sheetOpen ? (sheet.getBoundingClientRect().top - 12) : (pitchBox.bottom - padB - 4);
    if (bandBottom - bandTop < 60) return;
    const rects = slots.map(function (sl) { return sl.getBoundingClientRect(); });
    const contentTop = Math.min.apply(null, rects.map(function (r) { return r.top; }));
    const contentBottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
    if (contentBottom - contentTop < 10) return;
    const scale = Math.min(1, (bandBottom - bandTop) / (contentBottom - contentTop));
    const pitchCenter = pitchBox.top + pitchBox.height / 2;
    const contentCenter = (contentTop + contentBottom) / 2;
    const bandCenter = (bandTop + bandBottom) / 2;
    const shift = (bandCenter - pitchCenter - scale * (contentCenter - pitchCenter)) / scale;
    layer.style.transformOrigin = "center center";
    layer.style.transform = "scale(" + scale.toFixed(3) + ") translateY(" + shift.toFixed(1) + "px)";
  }

  /* الملعب بيتظبط على شريط الاحتياطي. صور الاحتياطي بتوصل بعد الرسم وبتغيّر
     ارتفاع الشريط، ولو اتظبط مرة واحدة بس الحارس بيدخل تحته. فبنعيد الحساب كل
     ما الشريط أو الملعب يغيّروا مقاسهم، وكل ما صورة تخلص تحميل. */
  let SQUAD_FIT_RO = null, SQUAD_FIT_RAF = 0, SQUAD_FIT_WIN = false;
  function fitSeasonSquad() {
    const scr = root().querySelector(".squad-screen.ss-season-squad");
    if (!scr) return;
    const pitchEl = scr.querySelector(".squad-pitch");
    const sheetEl = scr.querySelector(".squad-sheet");
    if (pitchEl && sheetEl) {
      const open = getComputedStyle(sheetEl).visibility !== "hidden";
      const base = open ? Math.round(pitchEl.getBoundingClientRect().bottom - sheetEl.getBoundingClientRect().top + 12) : 0;
      const cur = parseFloat(pitchEl.style.getPropertyValue("--ss-sheet-reserve")) || 0;
      if (base > 0 && Math.abs(cur - base) > 1) pitchEl.style.setProperty("--ss-sheet-reserve", base + "px");
      /* التشكيلات اللي بتترسم صفوف: الكارت ممكن يطلع أطول من صفه، فآخر صف بيدخل
         تحت الشريط شوية. بنقيس الفرق الحقيقي ونزوّد الحجز بمقداره (لحد 4 مرات). */
      if (base > 0) {
        let reserve = base;
        for (let pass = 0; pass < 4; pass++) {
          const top = sheetEl.getBoundingClientRect().top - 8;
          const bottoms = Array.prototype.map.call(scr.querySelectorAll(".squad-pitch .squad-slot, .squad-pitch .coord-slot"),
            function (s) { return s.getBoundingClientRect().bottom; });
          if (!bottoms.length) break;
          const over = Math.ceil(Math.max.apply(null, bottoms) - top);
          if (over <= 0) break;
          reserve += over;
          pitchEl.style.setProperty("--ss-sheet-reserve", reserve + "px");
        }
      }
    }
    try { if (typeof window.ggFitCoordCards === "function") window.ggFitCoordCards(root()); } catch (e) { }
    fitSeasonSquadLayer();
  }
  function wireSeasonSquadFit() {
    const scr = root().querySelector(".squad-screen.ss-season-squad");
    if (!scr) return;
    const queue = function () {
      if (!SQUAD_FIT_RAF) SQUAD_FIT_RAF = requestAnimationFrame(function () { SQUAD_FIT_RAF = 0; fitSeasonSquad(); });
    };
    fitSeasonSquad();
    queue();
    try {
      if (typeof ResizeObserver === "function") {
        if (SQUAD_FIT_RO) SQUAD_FIT_RO.disconnect();
        SQUAD_FIT_RO = new ResizeObserver(queue);
        [scr.querySelector(".squad-pitch"), scr.querySelector(".squad-sheet"), scr.querySelector(".squad-sheet .bench-grid")]
          .forEach(function (n) { if (n) SQUAD_FIT_RO.observe(n); });
      }
    } catch (e) { }
    scr.querySelectorAll(".squad-sheet img, .squad-pitch img").forEach(function (img) {
      if (img.complete) return;
      img.addEventListener("load", queue, { once: true });
      img.addEventListener("error", queue, { once: true });
    });
    resetBenchScroll();
    if (!SQUAD_FIT_WIN) {
      SQUAD_FIT_WIN = true;
      window.addEventListener("resize", function () {
        if (root().querySelector(".squad-screen.ss-season-squad")) fitSeasonSquad();
      }, { passive: true });
    }
  }

  /* أول كارت في شريط الاحتياطي لازم يبان من أول الشريط: بعض المتصفحات بتبدأ
     السكرول الأفقي في مكان غلط مع الاتجاه العربي، فبنظبطه على أول خانة. */
  function resetBenchScroll() {
    const scr = root().querySelector(".squad-screen.ss-season-squad");
    if (!scr) return;
    const sheet = scr.querySelector(".squad-sheet");
    const grid = sheet && sheet.querySelector(".bench-grid");
    const first = grid && grid.querySelector(".bench-slot");
    if (!grid || !first || !first.isConnected) return;
    if (sheet && getComputedStyle(sheet).visibility === "hidden") return;
    const gr = grid.getBoundingClientRect(), fr = first.getBoundingClientRect();
    if (!gr.width || !fr.width) return;
    if (fr.left >= gr.left - 1 && fr.right <= gr.right + 1) return;
    try { first.scrollIntoView({ block: "nearest", inline: "start" }); } catch (e) { try { first.scrollIntoView(); } catch (e2) { } }
  }

  /* اللاعبين اللي بره الاحتياطي الظاهر (أضافي): سطر لكل واحد، والضغط بيحطه في أول خانة فاضية */
  function openSeasonExtraSheet(list) {
    if (!list || !list.length) return toast("مفيش لاعبين أضافي");
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-extra">' +
      '<div class="ss-share-head"><b>أضافي · ' + list.length + '</b>' +
      '<button type="button" class="ss-share-x" data-x="1" aria-label="اقفل">✕</button></div>' +
      '<div class="ss-extra-list">' + withSeasonRatings(function () { return list.map(function (p, i) {
        const player = (typeof findPlayer === "function") ? findPlayer(p.n) : null;
        return '<button type="button" class="ss-extra-row" data-extra="' + i + '">' +
          '<span class="ss-extra-card">' + (player ? cardHTML(player, "bench-player-card") : '') + '</span>' +
          '<span class="ss-extra-name">' + esc2(p.n) + '</span>' +
          '<em>حطّه في الاحتياطي</em></button>';
      }).join(""); }) + '</div></div>';
    document.body.appendChild(sheet);
    const close = function () { sheet.remove(); };
    sheet.onclick = function (ev) { if (ev.target === sheet) close(); };
    sheet.querySelector("[data-x]").onclick = close;
    sheet.querySelectorAll("[data-extra]").forEach(function (b) {
      b.onclick = function () {
        const pick = list[Number(b.dataset.extra)];
        if (!pick) return;
        if (seasonBenchMove(pick.n)) { close(); screenSeasonSquad(); }
        else toast("مفيش خانة فاضية في الاحتياطي — بدّل لاعب الأول");
      };
    });
  }

  /* تبديل بين خانتين في تشكيلة الموسم: أساسي↔أساسي، أساسي↔احتياطي، احتياطي↔احتياطي */
  function seasonSlotSwap(a, b) {
    const me = EN.myClub(S);
    if (!me) return false;
    const xi = EN.myXI(S).slice();
    const bench = me.squad.filter(function (p) { return xi.indexOf(p.n) < 0; });
    const nameAt = function (slot) {
      if (slot.area === "starter") return xi[slot.index] || "";
      const entry = bench[slot.index];
      return entry ? entry.n : "";
    };
    const aName = nameAt(a), bName = nameAt(b);
    if (!aName && !bName) return false;
    const swapSquad = function (n1, n2) {
      const i1 = me.squad.findIndex(function (p) { return p.n === n1; });
      const i2 = me.squad.findIndex(function (p) { return p.n === n2; });
      if (i1 < 0 || i2 < 0) return;
      const tmp = me.squad[i1]; me.squad[i1] = me.squad[i2]; me.squad[i2] = tmp;
    };
    if (a.area === "starter" && b.area === "starter") {
      if (!aName || !bName) return false;
      xi[a.index] = bName; xi[b.index] = aName;
      EN.setMyXI(S, xi); EN.save(S);
      return true;
    }
    if (a.area === "starter" || b.area === "starter") {
      const st = a.area === "starter" ? a : b;
      const bn = a.area === "starter" ? b : a;
      const stName = xi[st.index] || "";
      const bnName = nameAt(bn);
      if (!bnName) return false;
      xi[st.index] = bnName;
      EN.setMyXI(S, xi);
      if (stName) swapSquad(stName, bnName);
      EN.save(S);
      return true;
    }
    if (!aName || !bName) return false;
    swapSquad(aName, bName);
    EN.save(S);
    return true;
  }

  /* نقل لاعب من «أضافي» لأول خانة فاضية في الاحتياطي (بترتيب قايمة الفريق) */
  function seasonBenchMove(name) {
    const me = EN.myClub(S);
    const xi = EN.myXI(S);
    const bench = me.squad.filter(function (p) { return xi.indexOf(p.n) < 0; });
    const slots = (typeof BENCH_SLOT_POSITIONS !== "undefined" && BENCH_SLOT_POSITIONS.length)
      ? BENCH_SLOT_POSITIONS : ["G", "D", "M", "F"];
    const emptyAt = bench.length < slots.length ? bench.length : -1;
    if (emptyAt < 0) return false;
    const from = me.squad.findIndex(function (p) { return p.n === name; });
    const to = me.squad.indexOf(bench[emptyAt - 1]) + 1;
    if (from < 0) return false;
    const item = me.squad.splice(from, 1)[0];
    me.squad.splice(from < to ? to - 1 : to, 0, item);
    EN.save(S);
    return true;
  }

  /* ---------- سحب اللاعبين في الموسم ----------
     نفس سحب شاشة «فريقي»: تسحب كارت من الاحتياطي على خانة في الملعب، أو تبدّل اتنين،
     أو تنزّل أساسي على كارت احتياطي. الضغطة العادية من غير سحب مش بتعمل حاجة هنا. */
  let DRAG_ENDED_AT = 0;
  let DRAG_LISTENERS = null;
  function dragJustEnded() { return Date.now() - DRAG_ENDED_AT < 350; }

  function detachSeasonDrag() {
    if (!DRAG_LISTENERS) return;
    document.removeEventListener("pointermove", DRAG_LISTENERS.move, true);
    document.removeEventListener("pointerup", DRAG_LISTENERS.up, true);
    document.removeEventListener("pointercancel", DRAG_LISTENERS.cancel, true);
    DRAG_LISTENERS = null;
  }

  /* اسم اللاعب اللي في الخانة: أساسي (بترتيب الـxi) أو احتياطي (بترتيب الدكة) */
  function seasonSlotName(area, index) {
    if (area === "starter") return EN.myXI(S)[index] || "";
    const me = EN.myClub(S);
    const xi = EN.myXI(S);
    const bench = me.squad.filter(function (p) { return xi.indexOf(p.n) < 0; });
    const entry = bench[index];
    return entry ? entry.n : "";
  }

  function wireSeasonDrag() {
    detachSeasonDrag();
    const surface = root();
    if (!surface) return;
    /* نفس محرك السحب بتاع «فريقي»: ضغط مع الاستمرار ٣٠٠ms بعدين تسحب.
       ده الفرق الحقيقي: المحرك بيمنع سكرول الصفحة وقت السحب (touchmove
       preventDefault)، فالسحب بيكمّل على الموبايل. السحب القديم هنا كان
       بيبدأ بعد ٨px حركة، والمتصفح كان بيبدأ سكرول ويلغي السحب قبل ما يبدأ. */
    if (window.ggDragSwap && typeof window.ggDragSwap.attach === "function") {
      const scr = surface.querySelector(".squad-screen");
      if (scr) {
        window.ggDragSwap.attach({
          root: scr,
          slotSelector: ".squad-screen [data-squad-slot]",
          isSource: function (el) {
            return !!seasonSlotName(el.dataset.squadSlot, Number(el.dataset.index));
          },
          parse: function (el) {
            return { area: el.dataset.squadSlot, index: Number(el.dataset.index) };
          },
          canDrop: function (src, dst) {
            return !(src.area === dst.area && src.index === dst.index);
          },
          /* الموسم مفيش فيه عقوبة مركز: كل الخانات بتقبل أي لاعب */
          highlight: function () { return true; },
          ghostFor: function (src) {
            return withSeasonRatings(function () {
              const name = seasonSlotName(src.area, src.index);
              const player = name && (typeof findPlayer === "function") ? findPlayer(name) : null;
              return player ? cardHTML(player, "squad-player-card") : null;
            });
          },
          /* زي «فريقي»: أول ما تمسك لاعب والاحتياطي مقفول، الاحتياطي بيفتح
             عشان تقدر تنزّل عليه */
          onActivate: function () {
            if (!SEASON_BENCH_OPEN) { SEASON_BENCH_OPEN = true; screenSeasonSquad(); }
          },
          onDrop: function (src, dst) {
            const name = seasonSlotName(src.area, src.index);
            if (name) dropSeasonPlayer(name, dst.area, dst.index);
          }
        });
      }
      return;
    }
    let drag = null;

    function slotAt(x, y) {
      const node = document.elementFromPoint(x, y);
      const slot = node && node.closest ? node.closest("[data-squad-slot]") : null;
      if (!slot) return null;
      return { area: slot.dataset.squadSlot, index: Number(slot.dataset.index), el: slot };
    }
    function clearHints() {
      surface.querySelectorAll(".ss-drop").forEach(function (n) { n.classList.remove("ss-drop"); });
    }

    surface.querySelectorAll("[data-squad-slot]").forEach(function (slot) {
      slot.addEventListener("pointerdown", function (ev) {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        const area = slot.dataset.squadSlot;
        const index = Number(slot.dataset.index);
        const name = seasonSlotName(area, index);
        if (!name) return;
        const rect = slot.getBoundingClientRect();
        drag = { name: name, area: area, index: index, card: slot, x0: ev.clientX, y0: ev.clientY, rect: rect, active: false, ghost: null,
          bench: !!slot.closest(".bench-grid") };
      });
    });

    function move(ev) {
      if (!drag) return;
      const dx = ev.clientX - drag.x0, dy = ev.clientY - drag.y0;
      if (!drag.active) {
        if (Math.sqrt(dx * dx + dy * dy) < 8) return;
        /* سحب أفقي على كارت احتياطي = تمرير شريط الاحتياطي مش سحب لاعب */
        if (drag.bench && Math.abs(dx) > Math.abs(dy)) { cancelDrag(); return; }
        drag.active = true;
        const ghost = drag.card.cloneNode(true);
        ghost.className = ghost.className + " ss-drag-ghost";
        ghost.style.width = drag.rect.width + "px";
        ghost.style.height = drag.rect.height + "px";
        document.body.appendChild(ghost);
        drag.ghost = ghost;
        drag.card.classList.add("ss-dragging");
        surface.classList.add("ss-drag-on");
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { }
      }
      ev.preventDefault();
      drag.ghost.style.left = (ev.clientX - drag.rect.width / 2) + "px";
      drag.ghost.style.top = (ev.clientY - drag.rect.height / 2) + "px";
      clearHints();
      const over = slotAt(ev.clientX, ev.clientY);
      if (over && over.el !== drag.card) over.el.classList.add("ss-drop");
    }

    function cancelDrag() {
      if (!drag) return;
      const current = drag;
      drag = null;
      if (current.ghost) current.ghost.remove();
      current.card.classList.remove("ss-dragging");
      surface.classList.remove("ss-drag-on");
      clearHints();
      if (current.active) DRAG_ENDED_AT = Date.now();
    }

    function up(ev) {
      if (!drag) return;
      const current = drag;
      drag = null;
      if (current.ghost) current.ghost.remove();
      current.card.classList.remove("ss-dragging");
      surface.classList.remove("ss-drag-on");
      clearHints();
      if (!current.active) return;
      DRAG_ENDED_AT = Date.now();
      const over = slotAt(ev.clientX, ev.clientY);
      if (!over || over.el === current.card) return;
      dropSeasonPlayer(current.name, over.area, over.index);
    }

    DRAG_LISTENERS = { move: move, up: up, cancel: cancelDrag };
    document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerup", up, true);
    /* إلغاء المؤشر (المتصفح بدأ يعمل سكرول) = نلغي السحب من غير ما ننزّل لاعب */
    document.addEventListener("pointercancel", cancelDrag, true);
  }

  /* تبديل/تحريك لاعب في تشكيلة الموسم */
  function dropSeasonPlayer(fromName, toArea, toIndex) {
    const me = EN.myClub(S);
    const xi = EN.myXI(S);
    const toName = seasonSlotName(toArea, toIndex);
    if (!toName || toName === fromName) return;
    const fromIndex = xi.indexOf(fromName);
    if (toArea === "starter") {
      if (fromIndex >= 0) {
        xi[fromIndex] = toName;
        xi[toIndex] = fromName;
      } else {
        xi[toIndex] = fromName;      /* من الاحتياطي: اللاعب اللي في الخانة بينزل احتياطي */
      }
      EN.setMyXI(S, xi);
    } else {
      const res = EN.swapXI(S, fromName, toName);
      if (!res || !res.ok) { toast((res && res.reason) || "مش عارف أبدّل"); return; }
    }
    EN.save(S);
    screenSeasonSquad();
    toast("اتظبطت التشكيلة");
  }

  /* شريط الجاهزية تحت كارت كل لاعب في «تشكيلتي» بتاعة الموسم (الأساسي والاحتياطي).
     القيمة من نفس مصدرها في الموسم: EN.condOf(S, name) = state.cond، ونفس سلم ألوان
     الجاهزية القديم (bad/low/mid/ok) اللي في css/season.css. */
  function paintCondBars(benchShown) {
    const scr = root().querySelector(".ss-season-squad");
    if (!scr) return;
    const xi = EN.myXI(S);
    const add = function (slot, name) {
      const card = slot.querySelector(".fc");
      if (!card || !name || card.querySelector(".ss-cond")) return;
      const cond = EN.condOf(S, name);
      const tone = cond < 35 ? "bad" : cond < 55 ? "low" : cond < 75 ? "mid" : "ok";
      const bar = document.createElement("span");
      bar.className = "ss-cond " + tone;
      bar.setAttribute("aria-label", "الجاهزية " + cond + "%");
      bar.innerHTML = '<i style="height:' + cond + '%"></i>';
      /* جوّه الكارت، شريط طولي على حدّه اليمين: الشكل ده مش بيغيّر مقاس الخانات. */
      card.appendChild(bar);
    };
    scr.querySelectorAll('[data-squad-slot="starter"]').forEach(function (slot) {
      add(slot, xi[Number(slot.dataset.index)] || "");
    });
    scr.querySelectorAll('[data-squad-slot="bench"]').forEach(function (slot) {
      const p = (benchShown || [])[Number(slot.dataset.index)] || null;
      add(slot, p ? p.n : "");
    });
  }

  /* ---------- ورقة اللاعب ----------
     الضغط على أي كارت في تشكيلة الموسم بيفتحها (زي شاشة «فريقي» بالظبط): الجاهزية،
     التقييم، سعره في السوق، «اعرض لاعبك للبيع»، و«التفاصيل». */
  function playerSheet(name) {
    S = EN.load() || S;
    const me = EN.myClub(S);
    if (!me) return;
    const player = EN.playerOf(S, "me", name);
    if (!player) return;
    const isStarter = EN.myXI(S).indexOf(name) >= 0;
    const group = EN.groupOf(player.role);
    const swaps = me.squad.filter(p => p.n !== name && EN.myXI(S).indexOf(p.n) < 0 && EN.groupOf(p.role) === group);
    const ban = EN.banOf(S, name);
    const cond = EN.condOf(S, name);
    const tone = cond < 35 ? "bad" : cond < 55 ? "low" : cond < 75 ? "mid" : "ok";
    const eff = EN.effectiveRating(S, player);
    const band = EN.listBand(player.r);
    const boost = EN.boostOf(S, name);
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-pcard">' +
      '<button type="button" class="ss-pcard-x" data-x="1" aria-label="قفل">✕</button>' +
      '<div class="ss-pcard-hero">' +
      '<span class="ss-pcard-img">' + cardFor(name, me.club, eff) + '</span>' +
      '<div class="ss-pcard-id"><b>' + esc2(name) + '</b>' +
      '<small>' + esc2(me.club) + (player.role ? ' · ' + esc2(player.role) : '') + '</small>' +
      '<div class="ss-pcard-chips"><span>تقييم <b>' + eff + '</b></span>' +
      (boost ? '<span class="gold">+' + boost + '</span>' : '') +
      (ban ? '<span class="bad">إيقاف ' + ban + '</span>' : '') +
      '<span>' + (isStarter ? 'أساسي' : 'دكة') + '</span>' +
      '</div></div></div>' +
      '<div class="ss-cond-row"><span>الجاهزية</span><b>' + cond + '%</b></div>' +
      '<span class="ss-cond ' + tone + '"><i style="width:' + cond + '%"></i></span>' +
      '<div class="ss-price-row"><span>سعره في السوق</span><b>' + band.fair + '</b><small>' + band.min + ' – ' + band.max + '</small></div>' +
      '<button type="button" class="ss-btn" data-list="1">اعرض لاعبك للبيع</button>' +
      '<button type="button" class="ss-btn ghost" data-details="1">التفاصيل</button>' +
      (isStarter && swaps.length
        ? '<div class="ss-sheet-list"><small>بدّله مع</small>' + swaps.map(p =>
          '<button type="button" data-swap="' + esc2(p.n) + '"><b>' + esc2(p.n) + '</b><em>' + EN.effectiveRating(S, p) + '</em></button>').join("") + '</div>'
        : (isStarter ? '<p class="ss-note">مفيش بديل في نفس المركز</p>'
          : '<button type="button" class="ss-btn ghost" data-in="1">ادخله الأساسي</button>')) +
      '</div>';
    document.body.appendChild(sheet);
    sheet.onclick = ev => { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("[data-x]").onclick = () => sheet.remove();
    sheet.querySelector("[data-list]").onclick = () => { sheet.remove(); openListDialog(name); };
    sheet.querySelector("[data-details]").onclick = () => openSeasonDetails(name);
    sheet.querySelectorAll("[data-swap]").forEach(b => {
      b.onclick = () => {
        const res = EN.swapXI(S, name, b.dataset.swap);
        if (!res.ok) return toast(res.reason);
        EN.save(S); sheet.remove(); screenSeasonSquad();
      };
    });
    const inBtn = sheet.querySelector("[data-in]");
    if (inBtn) inBtn.onclick = () => {
      const xi = EN.myXI(S);
      let worst = -1, worstRating = 1e9;
      xi.forEach((n, i) => {
        const p = EN.playerOf(S, "me", n);
        if (!p || EN.groupOf(p.role) !== group) return;
        const r = EN.effectiveRating(S, p);
        if (r < worstRating) { worstRating = r; worst = i; }
      });
      if (worst < 0) return toast("مفيش خانة في نفس المركز");
      EN.swapXI(S, xi[worst], name);
      EN.save(S); sheet.remove(); screenSeasonSquad();
    };
  }

  /* ---------- عرض اللاعب في السوق ---------- */
  function openListDialog(name) {
    S = EN.load() || S;
    const me = EN.myClub(S);
    const player = EN.playerOf(S, "me", name);
    if (!me || !player) return;
    if (!serverReady()) return toast("سجّل دخول عشان تعرض لاعب في السوق");
    const band = EN.listBand(player.r);
    const overlay = document.createElement("div");
    overlay.className = "ss-sheet";
    overlay.innerHTML = '<div class="ss-sheet-box">' +
      '<b>اعرض ' + esc2(name) + ' للبيع</b>' +
      '<p class="ss-note">اللاعب بيخرج من فريقك أول ما تعرضه، والتشكيلة بتتكمل بأحسن بديل. مش بيرجع إلا لو لغيت العرض.</p>' +
      '<input class="ss-price-input" id="ssListPrice" type="number" inputmode="numeric" min="' + band.min + '" step="50" dir="ltr" placeholder="السعر" aria-label="سعر العرض">' +
      '<p class="ss-note ss-band">من ' + band.min + ' لـ' + band.max + '</p>' +
      '<button type="button" class="ss-btn" id="ssListOk" disabled>اعرض</button>' +
      '<button type="button" class="ss-btn ghost" id="ssListCancel">إلغاء</button>' +
      '</div>';
    document.body.appendChild(overlay);
    const input = overlay.querySelector("#ssListPrice");
    const ok = overlay.querySelector("#ssListOk");
    const sync = function () {
      const raw = input.value.trim();
      const value = Math.floor(Number(raw));
      const valid = raw !== "" && Number.isFinite(value) && inBand(value);
      input.classList.toggle("is-bad", raw !== "" && !valid);
      ok.disabled = !valid;
    };
    input.oninput = sync;
    sync();
    input.focus();
    const close = () => overlay.remove();
    overlay.onclick = ev => { if (ev.target === overlay) close(); };
    overlay.querySelector("#ssListCancel").onclick = close;
    ok.onclick = function () {
      const value = Math.floor(Number(input.value.trim()));
      if (!inBand(value)) return;
      ok.disabled = true;
      ok.textContent = "بنعرض...";
      window.ggSeasonServer.listPlayer(name, value).then(function (out) {
        close();
        if (out && out.state) { S = out.state; EN.save(S); }
        refreshMarket();
        toast("عرضت " + name + " بـ" + value);
        screenSeasonSquad();
      }, function (err) {
        ok.disabled = false;
        ok.textContent = "اعرض";
        toast(serverErrorText(err, "مش قدرنا نسجّل العرض"));
      });
    };
  }

  /* ---------- بوب التفاصيل ---------- */
  const STATS = { key: "", at: 0, by: null };
  function statTilesHTML(st) {
    const v = st || { m: 0, g: 0, a: 0, mvp: 0 };
    return '<div class="ss-stat"><small>ماتشات</small><b>' + num(v.m) + '</b></div>' +
      '<div class="ss-stat"><small>أهداف</small><b>' + num(v.g) + '</b></div>' +
      '<div class="ss-stat"><small>صناعة</small><b>' + num(v.a) + '</b></div>' +
      '<div class="ss-stat gold"><small>MVP</small><b>' + num(v.mvp) + '</b></div>';
  }
  function loadPlayerStats() {
    const key = String((S && S.seed) || "") + ":" + num(S && S.round);
    if (STATS.by && STATS.key === key && Date.now() - STATS.at < 60000) return Promise.resolve(STATS.by);
    if (!serverReady()) return Promise.resolve(false);
    const srv = window.ggSeasonServer;
    if (!srv || typeof srv.stats !== "function") return Promise.resolve(false);
    return srv.stats().then(function (out) {
      const by = (out && out.players) || {};
      STATS.key = key;
      STATS.at = Date.now();
      STATS.by = by;
      return by;
    }, function () { return false; });
  }
  function openSeasonDetails(name) {
    S = EN.load() || S;
    const me = EN.myClub(S);
    const player = EN.playerOf(S, "me", name);
    if (!me || !player) return;
    const eff = EN.effectiveRating(S, player);
    const overlay = document.createElement("div");
    overlay.className = "ss-sheet ss-details-wrap";
    overlay.innerHTML = '<div class="ss-details" role="dialog" aria-modal="true" aria-label="تفاصيل اللاعب">' +
      '<button type="button" class="ss-pcard-x" data-x="1" aria-label="قفل">✕</button>' +
      '<div class="ss-details-top"><span class="ss-details-img">' + cardFor(name, me.club, eff) + '</span>' +
      '<div class="ss-details-id"><b>' + esc2(name) + '</b>' +
      '<small>' + esc2(me.club) + (player.role ? ' · ' + esc2(player.role) : '') + '</small>' +
      '<em>' + eff + '</em></div></div>' +
      '<div class="ss-details-grid" id="ssDetailsGrid">' + statTilesHTML(null) + '</div>' +
      '<p class="ss-details-note" id="ssDetailsNote">الإحصائيات من جولات الموسم ده.</p>' +
      '</div>';
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.onclick = ev => { if (ev.target === overlay) close(); };
    overlay.querySelector("[data-x]").onclick = close;
    loadPlayerStats().then(function (by) {
      const grid = overlay.querySelector("#ssDetailsGrid");
      if (grid) grid.innerHTML = statTilesHTML(by && by[name] ? by[name] : null);
      const note = overlay.querySelector("#ssDetailsNote");
      if (note && by === false) note.textContent = "الإحصائيات بتتسجل على الحساب.";
    });
  }

  /* ---------- ملعب حقيقي ----------
     الموسم كان بيرسم تشكيلة الخصم جريد كروت، وتشكيلتي صفوف كروت. الاتنين بقوا على نفس
     مكوّن الملعب اللي شاشة «فريقي» ووضع المدرب بيستخدموه (lineupPitchHTML في المحرك)،
     عشان الملعب والخلفية والخانات تبقى واحدة في كل اللعبة. */
  function pitchCard(name, clubName, rating) {
    const base = (typeof findPlayer === "function") ? findPlayer(name) : null;
    const p = base ? Object.assign({}, base) : { n: name, r: 72, role: "", p: "M", nat: "", club: clubName || "", era: "C", art: null };
    if (Number.isFinite(rating)) p.r = rating;
    /* ss-force-shield: كروت الملعب كلها بشكل الدرع حتى اللي ملهاش صورة لاعب،
       بدل ما تطلع مستطيل غامق واسمها يتقص. */
    return cardHTML(p, "squad-player-card ss-force-shield", "", "");
  }

  /* ملعب بكروت بنفس شكل ملعب «فريقي» (نفس الكلاسات والـCSS، عشان الخلفية والخانات تبقى واحدة) */
  function seasonPitch(xiNames, formation, ratingOfName, clubName) {
    const shape = (typeof formationById === "function" ? formationById(formation) : null) ||
      { id: formation || "4-3-3", lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] };
    const lines = pitchLines(formation, xiNames || []);
    const rows = shape.lines.length;
    const cols = Math.max.apply(null, shape.lines.map(function (line) { return line[1]; }));
    const body = lines.map(function (line) {
      return '<div class="pitch-row" data-line="' + line.g + '" data-count="' + line.cells.length + '">' +
        line.cells.map(function (cell) {
          return '<div class="pitch-player has-player-card" data-p="' + esc2(cell.name) + '" data-slot="' + cell.index + '">' +
            pitchCard(cell.name, clubName, ratingOfName(cell.name)) + '</div>';
        }).join("") + '</div>';
    }).join("");
    return '<div class="match-pitch single fut-pitch" style="--match-pitch-max:' + (rows * 118) + 'px;--match-row-count:' + rows + ';--cols:' + cols + '">' + body + '</div>';
  }

  /* ورقة تغيير الخطة: نفس الـ٣٢ خطة بتاعة اللعبة، وبتعيد ترتيب التشكيلة على الخطة الجديدة */
  function openSeasonFormationSheet(afterPick) {
    const me = EN.myClub(S);
    if (!me) return;
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-box"><b>اختار الخطة</b>' +
      '<div class="ss-form-grid">' + FORMATIONS.map(function (f) {
        return '<button type="button" class="' + (f.id === me.formation ? "on" : "") + '" data-f="' + esc2(f.id) + '">' + esc2(f.id) + '</button>';
      }).join("") + '</div>' +
      '<button type="button" class="ss-btn" id="ssSheetClose">تم</button></div>';
    document.body.appendChild(sheet);
    sheet.querySelectorAll("[data-f]").forEach(function (b) {
      b.onclick = function () {
        me.formation = b.dataset.f;
        const picked = EN.pickXI(me.squad, me.formation, S);
        /* نفس حماية زر «أفضل تشكيلة»: قائمة مش مكفية ما تحطش تشكيلة ناقصة بصمت */
        if (!Array.isArray(picked) || picked.length < 11) {
          toast("الخطة اتغيرت، بس قائمتك فيها " + (me.squad || []).length + " لاعب — محتاج ١١ لاعب مختلف عشان التشكيلة تتظبط");
        } else {
          me.xi = picked;
        }
        EN.save(S);
        /* الرفع للسيرفر بيمشي من مسار واحد بس: wrapper الحفظ في js/07c-season-server.js */
        sheet.remove();
        if (typeof afterPick === "function") afterPick();
      };
    });
    sheet.querySelector("#ssSheetClose").onclick = function () { sheet.remove(); };
    sheet.onclick = function (e) { if (e.target === sheet) sheet.remove(); };
  }

  /* ---------- تقرير الخصم ---------- */
  /* تقرير فريق: نفس البوكس اللي بيطلع من «ضد» — عرض بس. بيقبل أي فريق من الجدول
     (اسم أو id)، ولو مفيش فريق بيبقى خصم الجولة. */
  function screenSeasonReport(clubRef, opts) {
    if (typeof _origPush === "function") _origPush(() => screenSeasonReport(clubRef, opts),
      "season-report-" + (typeof clubRef === "string" ? clubRef : "") + "-" + ((opts && opts.back && opts.back.name) || ""));
    /* نفس الموسم المعروض في الهب. EN.load() من غير instance بيرجّع آخر موسم اتفتح
       على الجهاز، فكان ممكن يعرض تشكيلة فريق من موسم تاني بدل الخصم المكتوب. */
    S = EN.load(ACTIVE_INSTANCE) || S;
    /* clubRef ممكن يوصل event لو حد ربط الدالة على الزرار مباشرة — بناخد النص بس. */
    const want = (typeof clubRef === "string") ? clubRef.trim().toLowerCase() : "";
    const picked = want
      ? (S.clubs || []).find(function (c) {
          return String(c.id || "").toLowerCase() === want || String(c.club || "").toLowerCase() === want;
        })
      : null;
    const match = EN.myMatch(S);
    const opp = picked || (match ? match.opp : null);
    if (!opp) return navRedirect(screenSeasonHub);
    const goBack = (opts && typeof opts.back === "function") ? opts.back : screenSeasonHub;
    const style = EN.styleOf(opp);
    const keys = EN.keyPlayers(S, opp);
    const xi = opp.xi || [];
    const me = EN.myClub(S);
    const myXi = EN.myXI(S);
    const oppRating = function (name) {
      const p = (opp.squad || []).find(function (x) { return x.n === name; });
      return p ? p.r : opp.rating;
    };
    const myOvr = myXi.length ? Math.round(myXi.reduce(function (sum, n) { return sum + ratingOf(n); }, 0) / myXi.length) : 0;
    paint('<main class="ss ss-report">' +
      /* زرار الرجوع زي باقي اللعبة وعلى الشمال، وجنبه على اليمين «الاحتياطي». */
      '<header class="ss-top">' +
      '<button class="btn g sm" id="ssBench" type="button">الاحتياطي</button>' +
      '<h1>تقرير الخصم</h1>' +
      '<button class="btn g sm" id="ssBack" type="button">رجوع</button></header>' +
      '<div class="ss-scroll">' +
      '<section class="ss-rep-head">' + crest(opp.club, 52) +
      '<div><b>' + esc2(opp.club) + '</b><small>تقييم ' + opp.rating + ' · خطة ' + esc2(opp.formation) + '</small></div>' +
      '<span class="ss-style ' + style.key + '">' + style.label + '</span></section>' +
      '<p class="ss-hint">' + esc2(style.hint) + '</p>' +
      '<div class="ss-keys"><b>أخطر ٣ لاعبين</b><div class="ss-keys-row">' +
      /* التقييم مكتوب جوه الكارت، فمفيش شارة تقييم تانية تحت الكارت تكرره وتغطي الأرقام. */
      keys.map(function (p) { return '<span class="ss-key">' + cardFor(p.n, opp.club, p.r, "ss-keys-card") + '</span>'; }).join("") + '</div></div>' +
      '<section class="ss-rep-block"><div class="ss-rep-bar"><b>تشكيلة ' + esc2(opp.club) + '</b>' +
      '<span class="ss-rep-form" dir="ltr">' + esc2(opp.formation) + '</span></div>' +
      seasonPitch(xi, opp.formation, oppRating, opp.club) + '</section>' +
      '</div>' +
      '<div class="ss-sticky">' + matchButtonHTML(watchOpen()) + '</div></main>',
      function () {
        el("ssBack").onclick = function () { return navBack(goBack); };
        el("ssBench").onclick = function () { openOppBenchSheet(opp); };
        const b = el("ssPlay"); if (b && !b.disabled) b.onclick = playSeasonMatch;
        /* الجولة مقفولة: العدّاد بيتحرك على الزرار لحد ما تفتح. */
        const timer = el("ssTimer");
        if (timer && !watchOpen() && !S.done) {
          tickTimer = setInterval(function () {
            const left = countdownTo() - Date.now();
            timer.textContent = EN.countdown(left > 0 ? left : 0);
          }, 1000);
        }
      });
  }
  /* احتياطي الخصم: اللي في القايمة وبره التشكيلة الأساسية. */
  function openOppBenchSheet(opp) {
    const xi = (opp && Array.isArray(opp.xi)) ? opp.xi.slice() : [];
    const bench = ((opp && opp.squad) || []).filter(function (p) { return p && p.n && xi.indexOf(p.n) < 0; });
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-box"><b>احتياطي ' + esc2((opp && opp.club) || "") + '</b>' +
      (bench.length
        ? '<div class="bench-grid">' + bench.map(function (p) {
            return '<div class="bench-slot owned-slot">' + cardFor(p.n, opp.club, p.r) + '</div>';
          }).join("") + '</div>'
        : '<p class="ss-empty">مفيش احتياطي</p>') +
      '<button type="button" class="ss-btn" id="ssBenchClose">تم</button></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("#ssBenchClose").onclick = function () { sheet.remove(); };
  }

  /* ---------- التدريب ---------- */
  function screenSeasonTraining() {
    if (typeof _origPush === "function") _origPush(screenSeasonTraining);
    S = EN.load() || S;
    const me = EN.myClub(S);
    const can = EN.canTrain(S);
    const list = me.squad.slice().sort((a, b) => b.r - a.r);
    paint('<main class="ss ss-train">' +
      '<header class="ss-top"><button class="ss-back" id="ssBack" type="button">رجوع</button><h1>التدريب</h1><span class="ss-top-sp"></span></header>' +
      '<p class="ss-lead">' + (can ? 'اختار لاعب واحد ياخد +1 النهاردة. التقوية بتظهر على الكارت.' : 'تدريب النهاردة خلص — استنى بكرة.') + '</p>' +
      '<div class="ss-list">' + list.map(p => {
        const boost = EN.boostOf(S, p.n);
        const maxed = boost >= EN.TRAIN_MAX;
        const on = can && !maxed;
        return '<div class="ss-trow"><span class="ss-tcard">' + cardFor(p.n, me.club, EN.effectiveRating(S, p)) + '</span>' +
          '<span class="ss-ttxt"><b>' + esc2(p.n) + '</b><small>' + esc2(p.role || "") + ' · ' + EN.effectiveRating(S, p) + '</small>' +
          '<em>تقوية +' + boost + ' / ' + EN.TRAIN_MAX + '</em></span>' +
          '<button type="button" class="ss-mini' + (on ? '' : ' off') + '" data-t="' + esc2(p.n) + '"' + (on ? '' : ' disabled') + '>+1</button></div>';
      }).join("") + '</div></main>',
      () => {
        el("ssBack").onclick = () => navBack(screenSeasonHub);
        root().querySelectorAll("[data-t]").forEach(b => {
          b.onclick = () => {
            const res = EN.train(S, b.dataset.t);
            if (!res.ok) return toast(res.reason);
            EN.save(S); toast("تمام، +1 لـ" + b.dataset.t); screenSeasonTraining();
          };
        });
      });
  }

  /* ---------- السوق ----------
     أربع تبويبات: ضم لاعب (أندية الدوري)، كشافه، ترانزيفر (لاعيبة معروضة + تفاوض)، عروضي (المعاملات).
     «بيع» اتشال، والبيع بقى «اعرض لاعبك للبيع» من ورقة اللاعب. الشراء المباشر اتشال: كله تفاوض. */
  /* ٣ تبويبات: كشافه | ترانزيفر | عروضي. «ضم لاعب» (شراء مباشر من أندية الدوري) اتشال
     بقرار طارق: اللاعيبة بتيجي من الكشافه أو من التفاوض مع لاعبين حقيقيين. */
  const MARKET_TABS = [
    { id: "scout", label: "كشافه" },
    { id: "transfer", label: "ترانزيفر" },
    { id: "mine", label: "عروضي" }
  ];
  const OFFER_STATUS = {
    open: "عرض جديد", countered: "رد بسعر", accepted: "تم التعاقد", rejected: "مرفوض", ended: "منتهي"
  };
  let marketTab = "scout";
  let mineTab = "live";   /* عروضي: جارية / اترفضت / اتقبلت */
  /* null = لسه مجابتش، [] = فاضي، مصفوفة = بيانات */
  const MARKET = { transfer: null, mine: null, offers: null, busy: "", error: "" };

  function sinceText(ms) {
    const diff = Math.max(0, Date.now() - Number(ms || 0));
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "الآن";
    if (mins < 60) return "منذ " + mins + " د";
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return "منذ " + hrs + " س";
    return "منذ " + Math.floor(hrs / 24) + " يوم";
  }
  /* صف السيرفر → شكل واحد للشاشة */
  /* ---------- قاعدة الدوري: كل لاعب مرة واحدة بس ----------
     مفيش لاعب يظهر مرتين في السوق/الكشافه، ومفيش فريق يضم لاعب موجود في نادي تاني
     في نفس الدوري. الحجز النهائي على السيرفر؛ ده الفلتر اللي بيظهر للاعب. */
  function dedupeByPlayer(list, nameOf) {
    const seen = Object.create(null);
    return (list || []).filter(function (it) {
      const n = String(nameOf(it) || "").trim().toLowerCase();
      if (!n) return true;
      if (seen[n]) return false;
      seen[n] = 1;
      return true;
    });
  }
  /* اللاعب موجود في نادي تاني في نفس الدوري؟ بيرجّع اسم النادي أو "" */
  function playerElsewhereInLeague(name) {
    const want = String(name || "").trim().toLowerCase();
    if (!want || !S || !Array.isArray(S.clubs)) return "";
    const me = EN.myClub(S);
    const mineClub = String((me && me.club) || "").toLowerCase();
    const hit = S.clubs.find(function (c) {
      if (String(c.club || "").toLowerCase() === mineClub) return false;
      const names = [].concat(c.xi || [], (c.squad || []).map(function (p) { return (p && (p.n || p.name)) || ""; }));
      return names.some(function (n) { return String(n || "").trim().toLowerCase() === want; });
    });
    return hit ? String(hit.club || "") : "";
  }
  function listingOf(row) {
    if (!row || typeof row !== "object") return null;
    const name = String(row.n || row.player_name || "");
    if (!name) return null;
    return {
      id: String(row.id || ""),
      n: name,
      role: String(row.role || row.player_role || ""),
      r: num(row.r || row.player_rating),
      price: num(row.price),
      club: String(row.club || ""),
      at: Number(row.at || Date.parse(row.created_at) || 0)
    };
  }
  function offerOf(row) {
    if (!row || typeof row !== "object") return null;
    const name = String(row.n || row.player_name || "");
    if (!name) return null;
    const status = String(row.status || "open");
    const side = String(row.side || "buyer");
    const live = status === "open" || status === "countered";
    return {
      id: String(row.id || ""),
      n: name,
      role: String(row.role || row.player_role || ""),
      r: num(row.r || row.player_rating),
      price: num(row.price),
      club: String(row.club || ""),
      status: status,
      side: side,
      lastBy: String(row.lastBy || row.last_by || "buyer"),
      myTurn: live && String(row.lastBy || row.last_by || "buyer") !== side,
      live: live,
      at: Number(row.at || Date.parse(row.created_at) || 0),
      updatedAt: Number(row.updatedAt || Date.parse(row.updated_at) || 0)
    };
  }
  /* ---------- عدّاد غير المقروء لعروضي ----------
     محلي على الجهاز (زي تريد): آخر نسخة شافها اللاعب لكل عرض. العرض بيتحسب جديد لو
     اتغير بعد كده وآخر حركة مش منه هو. */
  const OFFERS_SEEN_KEY = "ggseas_offers_seen";
  function offersSeenMap() {
    try { return JSON.parse(localStorage.getItem(OFFERS_SEEN_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function markOffersSeen(list) {
    if (!list || !list.length) return;
    const map = offersSeenMap();
    list.forEach(o => { map[o.id] = o.updatedAt || Date.now(); });
    try { localStorage.setItem(OFFERS_SEEN_KEY, JSON.stringify(map)); } catch (e) { }
  }
  function offerIsNew(o) {
    if (!o) return false;
    if (o.lastBy === o.side) return false;
    return (o.updatedAt || o.at || 0) > (Number(offersSeenMap()[o.id]) || 0);
  }
  function offersBuckets() {
    const all = (MARKET.offers || []).map(offerOf).filter(Boolean);
    return {
      live: all.filter(o => o.live),
      rejected: all.filter(o => o.status === "rejected" || o.status === "ended"),
      accepted: all.filter(o => o.status === "accepted"),
      all: all
    };
  }
  function newCount(list) { return list.filter(offerIsNew).length; }
  function serverErrorText(err, fallback) {
    const code = String((err && (err.code || err.message || err.error)) || "");
    if (/listing_gone|offer_closed|offer_gone/.test(code)) return "العرض أو التفاوض ده اتقفل";
    if (/own_listing/.test(code)) return "العرض ده بتاعك";
    if (/offer_exists/.test(code)) return "عندك عرض مفتوح على اللاعب ده بالفعل";
    if (/not_your_turn/.test(code)) return "الدور على الطرف التاني";
    if (/budget|money|insufficient/.test(code)) return "ميزانية الموسم مش كافية";
    if (/squad_full/.test(code)) return "الفريق كامل (٢٠ لاعب)";
    if (/has_player|dup|in_squad/.test(code)) return "اللاعب عندك بالفعل";
    if (/bad_price/.test(code)) return "السعر بعيد عن قيمة اللاعب";
    if (/no_season/.test(code)) return "مفيش موسم شغال";
    if (/scout/.test(code)) return "الكشافه مش متاحة دلوقتي";
    if (/not_signed|session|jwt|401/.test(code)) return "الجلسة انتهت — سجّل دخولك تاني";
    return fallback || "حصلت مشكلة، جرّب تاني";
  }
  function refreshMarket() { MARKET.transfer = null; MARKET.mine = null; MARKET.offers = null; }

  function screenSeasonMarket() {
    if (typeof _origPush === "function") _origPush(screenSeasonMarket);
    S = EN.load() || S;
    const me = EN.myClub(S);
    if (!me) return navRedirect(screenSeasonHub);
    /* التبويبة المفتوحة عدّادها بيتقفل، والباقي بيفضل ظاهر */
    if (marketTab === "mine" && MARKET.offers) markOffersSeen(offersBuckets()[mineTab] || []);
    const bucketsAll = offersBuckets();
    const offersNew = bucketsAll.all.filter(o => !(marketTab === "mine" && bucketsAll[mineTab].indexOf(o) >= 0)).filter(offerIsNew).length;
    const tabs = '<div class="ss-tabs ss-tabs-3">' + MARKET_TABS.map(t =>
      '<button type="button" class="' + (marketTab === t.id ? "on" : "") + (t.id === "mine" && offersNew ? " has-new" : "") +
      '" data-tab="' + t.id + '">' + t.label + (t.id === "mine" && offersNew ? '<i>' + offersNew + '</i>' : '') + '</button>').join("") + '</div>';
    let body = "";
    if (marketTab === "scout") body = marketScoutHTML(me);
    else if (marketTab === "transfer") body = marketListingsHTML("transfer");
    else body = marketMineHTML();
    paint('<main class="ss ss-market">' +
      '<header class="ss-top"><button class="ss-back" id="ssBack" type="button">رجوع</button><h1>سوق الموسم</h1>' +
      '<span class="ss-budget" title="ميزانية الموسم — غير رصيد الكوينز">' + icon("coin") + '<b>' + num(S.budget) + '</b><small class="ss-coins-lbl">ميزانية</small></span></header>' +
      tabs + body + '</main>',
      function () {
        el("ssBack").onclick = () => navBack(screenSeasonHub);
        root().querySelectorAll("[data-tab]").forEach(b => {
          b.onclick = function () { marketTab = b.dataset.tab; screenSeasonMarket(); };
        });
        root().querySelectorAll("[data-mine]").forEach(b => {
          b.onclick = function () {
            mineTab = b.dataset.mine;
            const bucketsNow = offersBuckets();
            markOffersSeen(bucketsNow[mineTab] || []);
            screenSeasonMarket();
          };
        });
        const rollBtn = el("ssScoutRoll");
        if (rollBtn) rollBtn.onclick = doScoutRoll;
        root().querySelectorAll("[data-sign]").forEach(b => {
          b.onclick = function () { doScoutSign(b.dataset.sign); };
        });
        const retry = el("ssRetry");
        if (retry) retry.onclick = function () { refreshMarket(); screenSeasonMarket(); };
        const scoutRetry = el("ssScoutRetry");
        if (scoutRetry) scoutRetry.onclick = doScoutRoll;
        const goSquad = el("ssGoSquad");
        if (goSquad) goSquad.onclick = screenSeasonSquad;
        root().querySelectorAll("[data-listing]").forEach(b => {
          b.onclick = function () { openNegotiateDialog(b.dataset.listing); };
        });
        root().querySelectorAll("[data-buy-now]").forEach(b => {
          b.onclick = function () { openBuyNowDialog(b.dataset.buyNow); };
        });
        root().querySelectorAll("[data-cancel]").forEach(b => {
          b.onclick = function () { doCancelListing(b.dataset.cancel); };
        });
        root().querySelectorAll("[data-accept]").forEach(b => {
          b.onclick = function () { openAcceptDialog(b.dataset.accept); };
        });
        root().querySelectorAll("[data-counter]").forEach(b => {
          b.onclick = function () { openNegotiateDialog("", b.dataset.counter); };
        });
        root().querySelectorAll("[data-end]").forEach(b => {
          b.onclick = function () { doOfferClose(b.dataset.end, "end"); };
        });
        /* أول فتحة على طابور من السيرفر */
        if (marketTab === "transfer" && MARKET.transfer === null && MARKET.busy !== "transfer") fetchMarket("transfer");
        if (marketTab === "mine" && (MARKET.offers === null || MARKET.mine === null) && MARKET.busy !== "mine") fetchMarket("mine");
        /* عشان عدّاد «عروضي» يبان من غير ما يفتحها */
        if (marketTab !== "mine" && MARKET.offers === null && serverReady() && MARKET.busy !== "mine") fetchMarket("mine");

      });
  }

  /* ---------- تبويب الكشافه ---------- */
  function marketScoutHTML() {
    /* فشل الشبكة: رسالة واضحة وزرار «جرّب تاني» — مفيش فشل صامت. */
    if (MARKET.error === "scout") {
      return '<section class="ss-scout"><p class="ss-empty">' +
        esc2(MARKET.errorText || "الكشافه مش متاحة دلوقتي") + '<br>' +
        '<button type="button" class="ss-btn ghost" id="ssScoutRetry">جرّب تاني</button></p></section>';
    }
    const left = EN.scoutRollsLeft(S);
    const roll = EN.scoutRollOf(S);
    const busy = MARKET.busy === "scout";
    /* كل لاعب مرة واحدة في الكشف (السيرفر ممكن يرجّع نفس الاسم مرتين). */
    const cands = dedupeByPlayer(roll && Array.isArray(roll.candidates) ? roll.candidates : [], function (c) { return c && c.n; })
      .filter(function (c) { return !EN.seasonEligible || EN.seasonEligible({ n: c.n, r: c.r }); });
    const slots = [];
    for (let i = 0; i < EN.SCOUT_CARDS; i++) {
      const c = cands[i] || null;
      if (!c) {
        slots.push('<div class="ss-scout-slot"><span class="ss-scout-back">' + icon("scout") + '</span><b>؟</b><small>لسه مغطي</small></div>');
        continue;
      }
      const signed = roll.signed === c.n;
      slots.push('<div class="ss-scout-slot on' + (signed ? " signed" : "") + '">' +
        '<span class="ss-scout-card">' + cardFor(c.n, "", c.r) + '</span>' +
        '<b>' + esc2(c.n) + '</b><small>' + esc2(c.role || "") + ' · تقييم ' + c.r + '</small>' +
        '<em>' + num(c.price) + '</em>' +
        (signed ? '<span class="ss-scout-done">ضمته</span>'
          : (roll.signed ? '<span class="ss-scout-done muted">فات</span>'
            : '<button type="button" class="ss-mini" data-sign="' + esc2(c.n) + '">ضم</button>')) +
        '</div>');
    }
    return '<section class="ss-scout">' +
      '<div class="ss-scout-head"><b>الكشافه</b><span>متبقي ' + left + ' من ' + EN.SCOUT_ROLLS + ' في الجولة</span></div>' +
      '<p class="ss-lead">لاعيبة من السوق كله، بس بتقييم عشوائي مش بتقييمهم الحقيقي، والسعر على التقييم اللي ظهر. الكشف بـ' + EN.SCOUT_FEE + ' من الميزانية.</p>' +
      '<div class="ss-scout-grid">' + slots.join("") + '</div>' +
      '<button type="button" class="ss-btn' + (left > 0 && !busy ? "" : " off") + '" id="ssScoutRoll"' + (left > 0 && !busy ? "" : " disabled") + '>' +
      (busy ? "بيكشف..." : (left > 0 ? "اكشف" : "الكشافه بترجع مع الجولة الجاية")) + '</button>' +
      '</section>';
  }

  function doScoutRoll() {
    if (MARKET.busy) return;
    MARKET.error = "";
    MARKET.errorText = "";
    MARKET.busy = "scout";
    screenSeasonMarket();
    if (!serverReady()) {
      const res = EN.scoutRoll(S);
      MARKET.busy = "";
      if (!res.ok) { toast(res.reason); return screenSeasonMarket(); }
      EN.save(S);
      return screenSeasonMarket();
    }
    window.ggSeasonServer.scoutRoll().then(function (out) {
      MARKET.busy = "";
      if (out && out.state) { S = out.state; EN.save(S); }
      screenSeasonMarket();
    }, function (err) {
      MARKET.busy = "";
      MARKET.error = "scout";
      MARKET.errorText = serverErrorText(err, "الكشافه مش متاحة دلوقتي — الشبكة قطعت");
      screenSeasonMarket();
    });
  }

  function doScoutSign(name) {
    if (MARKET.busy) return;
    const roll = EN.scoutRollOf(S);
    const cand = roll && Array.isArray(roll.candidates) ? roll.candidates.find(c => c.n === name) : null;
    if (!cand) return toast("اللاعب مش في الكشف ده");
    const otherClub = playerElsewhereInLeague(name);
    if (otherClub) return toast("اللاعب ده في نادي " + otherClub + " في الدوري ده — كل لاعب مرة واحدة");
    MARKET.busy = "scout";
    screenSeasonMarket();
    if (!serverReady()) {
      const res = EN.scoutSign(S, name);
      MARKET.busy = "";
      if (!res.ok) { toast(res.reason); return screenSeasonMarket(); }
      EN.save(S);
      toast("ضميت " + name + " بـ" + num(cand.price));
      return screenSeasonMarket();
    }
    window.ggSeasonServer.scoutSign(name).then(function (out) {
      MARKET.busy = "";
      if (out && out.state) { S = out.state; EN.save(S); }
      toast("ضميت " + name + " بـ" + num(cand.price));
      screenSeasonMarket();
    }, function (err) {
      MARKET.busy = "";
      MARKET.error = "scout";
      MARKET.errorText = serverErrorText(err, "مش قدرنا نضم اللاعب — جرّب تاني");
      screenSeasonMarket();
    });
  }

  /* ---------- تبويب الترانزيفر ---------- */
  function marketListingsHTML(which) {
    if (!serverReady()) {
      return '<p class="ss-empty">سوق اللاعيبة بيشتغل على الحساب.<br>سجّل دخول عشان تستخدمه.</p>';
    }
    if (MARKET.busy === which) {
      return '<div class="ss-list">' + [0, 1, 2, 3].map(() =>
        '<div class="ss-trow ss-skel"><span class="ss-tcard"></span><span class="ss-ttxt"><i></i><i></i></span></div>').join("") + '</div>';
    }
    if (MARKET.error === which) {
      return '<p class="ss-empty">مش قدرنا نجيب السوق دلوقتي.<br>' +
        '<button type="button" class="ss-btn ghost" id="ssRetry">جرّب تاني</button></p>';
    }
    /* كل لاعب مرة واحدة بس في قايمة السوق، ومفيش كارت أعلى من جولد في الموسم. */
    const rows = dedupeByPlayer(MARKET.transfer, function (r) { const l = listingOf(r); return l && l.n; })
      .filter(function (r) { const l = listingOf(r); return !l || !EN.seasonEligible || EN.seasonEligible({ n: l.n, r: l.r }); });
    if (MARKET.transfer === null) return '<p class="ss-empty">بنجيب السوق...</p>';
    if (!rows.length) {
      return '<p class="ss-empty">مفيش لاعيبة معروضة دلوقتي.<br>' +
        '<button type="button" class="ss-btn ghost" id="ssGoSquad">اعرض لاعب من تشكيلتك</button></p>';
    }
    return '<div class="ss-list">' + rows.map(row => {
      const l = listingOf(row);
      if (!l) return "";
      return '<div class="ss-trow"><span class="ss-tcard">' + cardFor(l.n, "", l.r) + '</span>' +
        '<span class="ss-ttxt"><b>' + esc2(l.n) + '</b><small>' + esc2(l.role || "") + ' · تقييم ' + l.r +
        (l.at ? " · " + sinceText(l.at) : "") + '</small><em>' + l.price + '</em></span>' +
        '<span class="ss-row-acts">' +
        '<button type="button" class="ss-mini" data-buy-now="' + esc2(l.id) + '">شراء</button>' +
        '<button type="button" class="ss-mini ghost" data-listing="' + esc2(l.id) + '">تفاوض</button>' +
        '</span></div>';
    }).join("") + '</div>';
  }

  /* ---------- تبويب عروضي: عروض جارية / اترفضت / اتقبلت ---------- */
  const MINE_TABS = [
    { id: "live", label: "جارية" },
    { id: "rejected", label: "اترفضت" },
    { id: "accepted", label: "اتقبلت" }
  ];
  function offerRowHTML(o) {
    const acts = [];
    if (o.live) {
      if (o.myTurn && o.side === "seller") acts.push('<button type="button" class="ss-mini" data-accept="' + esc2(o.id) + '">موافقة</button>');
      if (o.myTurn) acts.push('<button type="button" class="ss-mini ghost" data-counter="' + esc2(o.id) + '">تفاوض</button>');
      acts.push('<button type="button" class="ss-mini off" data-end="' + esc2(o.id) + '">إنهاء</button>');
    }
    return '<div class="ss-offer' + (o.live ? "" : " done") + '">' +
      '<span class="ss-offer-card">' + cardFor(o.n, "", o.r) + '</span>' +
      '<div class="ss-offer-main"><b>' + esc2(o.n) + '</b>' +
      '<small>' + (o.club ? "نادي " + esc2(o.club) + " · " : "") + (o.side === "seller" ? "عرض جالك" : "عرضك") +
      ' · تقييم ' + o.r + (o.at ? " · " + sinceText(o.at) : "") + '</small>' +
      '<span class="ss-offer-price">' + o.price + '</span>' +
      '<span class="ss-offer-chip ' + o.status + '">' + (OFFER_STATUS[o.status] || o.status) + '</span>' +
      (o.live ? '<span class="ss-offer-turn">' + (o.myTurn ? "الدور عليك" : "مستني رد الطرف التاني") + '</span>' : '') +
      '</div>' +
      (acts.length ? '<div class="ss-offer-acts">' + acts.join("") + '</div>' : '') +
      '</div>';
  }
  function marketMineHTML() {
    if (!serverReady()) {
      return '<p class="ss-empty">عروضك ومعاملاتك بتظهر هنا.<br>سجّل دخول عشان تستخدمها.</p>';
    }
    if (MARKET.busy === "mine") {
      return '<div class="ss-list">' + [0, 1, 2].map(() =>
        '<div class="ss-trow ss-skel"><span class="ss-tcard"></span><span class="ss-ttxt"><i></i><i></i></span></div>').join("") + '</div>';
    }
    if (MARKET.error === "mine") {
      return '<p class="ss-empty">مش قدرنا نجيب معاملاتك دلوقتي.<br>' +
        '<button type="button" class="ss-btn ghost" id="ssRetry">جرّب تاني</button></p>';
    }
    const buckets = offersBuckets();
    const live = buckets.live, rejected = buckets.rejected, accepted = buckets.accepted;
    const counts = { live: live.length, rejected: rejected.length, accepted: accepted.length };
    const fresh = { live: newCount(live), rejected: newCount(rejected), accepted: newCount(accepted) };
    const sub = '<div class="ss-tabs ss-tabs-3">' + MINE_TABS.map(t =>
      '<button type="button" class="' + (mineTab === t.id ? "on" : "") + (fresh[t.id] ? " has-new" : "") + '" data-mine="' + t.id + '">' +
      t.label + (counts[t.id] ? ' <b>' + counts[t.id] + '</b>' : '') +
      (fresh[t.id] ? '<i>' + fresh[t.id] + '</i>' : '') + '</button>').join("") + '</div>';
    let body = "";
    if (mineTab === "live") {
      const incoming = live.filter(o => o.side === "seller");
      const outgoing = live.filter(o => o.side === "buyer");
      const mine = (MARKET.mine || []).map(listingOf).filter(Boolean);
      body = '<section class="ss-offers-box"><div class="ss-scout-head"><b>وارد · عروض على لاعيبتك</b><span>' + incoming.length + '</span></div>' +
        (incoming.length ? incoming.map(offerRowHTML).join("") : '<p class="ss-empty">مفيش عروض جاية عليك دلوقتي.</p>') + '</section>' +
        '<section class="ss-offers-box"><div class="ss-scout-head"><b>صادر · عروضك</b><span>' + outgoing.length + '</span></div>' +
        (outgoing.length ? outgoing.map(offerRowHTML).join("") : '<p class="ss-empty">مفيش عروض بعتها.</p>') + '</section>' +
        '<section class="ss-offers-box"><div class="ss-scout-head"><b>لاعيبي المعروضين</b><span>' + mine.length + '</span></div>' +
        (mine.length ? mine.map(l =>
          '<div class="ss-trow"><span class="ss-tcard">' + cardFor(l.n, "", l.r) + '</span>' +
          '<span class="ss-ttxt"><b>' + esc2(l.n) + '</b><small>' + esc2(l.role || "") + ' · تقييم ' + l.r +
          (l.at ? " · " + sinceText(l.at) : "") + '</small><em>' + l.price + '</em></span>' +
          '<button type="button" class="ss-mini off" data-cancel="' + esc2(l.id) + '">إلغاء</button></div>').join("")
          : '<p class="ss-empty">مفيش لاعيبة معروضة منك.<br>' +
          '<button type="button" class="ss-btn ghost" id="ssGoSquad">اعرض لاعب من تشكيلتك</button></p>') + '</section>';
    } else {
      const rows = mineTab === "accepted" ? accepted : rejected;
      body = '<section class="ss-offers-box">' +
        (rows.length ? rows.map(offerRowHTML).join("")
          : '<p class="ss-empty">' + (mineTab === "accepted" ? "مفيش عروض اتقبلت لسه." : "مفيش عروض اترفضت أو اتقفلت.") + '</p>') +
        '</section>';
    }
    return '<div class="ss-offers-wrap">' + sub + body + '</div>';
  }

  function fetchMarket(which) {
    const key = which === "mine" ? "mine" : "transfer";
    if (!serverReady()) { MARKET[key] = []; if (key === "mine") MARKET.offers = []; return; }
    if (MARKET.busy === key) return;
    const srv = window.ggSeasonServer;
    if (!srv) { MARKET[key] = []; return; }
    MARKET.busy = key;
    MARKET.error = "";
    if (key === "mine") { MARKET.mine = null; MARKET.offers = null; } else MARKET[key] = null;
    if (marketTab === key) screenSeasonMarket();
    const jobs = key === "mine"
      ? [srv.myListings(), srv.offersList()]
      : [srv.listings()];
    Promise.all(jobs).then(function (out) {
      MARKET.busy = "";
      if (key === "mine") {
        MARKET.mine = Array.isArray(out[0] && out[0].listings) ? out[0].listings : [];
        MARKET.offers = Array.isArray(out[1] && out[1].offers) ? out[1].offers : [];
      } else {
        MARKET.transfer = Array.isArray(out[0] && out[0].listings) ? out[0].listings : [];
      }
      if (marketTab === key) screenSeasonMarket();
    }, function () {
      MARKET.busy = "";
      MARKET.error = key;
      if (key === "mine") { MARKET.mine = []; MARKET.offers = []; } else MARKET.transfer = [];
      if (marketTab === key) screenSeasonMarket();
    });
  }

  function doCancelListing(id) {
    if (MARKET.busy) return;
    const srv = window.ggSeasonServer;
    if (!srv) return;
    MARKET.busy = "mine";
    screenSeasonMarket();
    srv.cancelListing(id).then(function (out) {
      MARKET.busy = "";
      if (out && out.state) { S = out.state; EN.save(S); }
      refreshMarket();
      toast("العرض اتلغى واللاعب رجع للدكة");
      screenSeasonMarket();
    }, function (err) {
      MARKET.busy = "";
      toast(serverErrorText(err, "مش قدرنا نلغي العرض"));
      screenSeasonMarket();
    });
  }

  /* ---------- الشراء الفوري للمعروض ---------- */
  function openBuyNowDialog(listingId) {
    if (!serverReady()) return toast("سجّل دخول عشان تشتري");
    const l = listingOf(findListingRow(listingId));
    if (!l) return toast("العرض ده اتقفل");
    if (EN.seasonEligible && !EN.seasonEligible({ n: l.n, r: l.r })) return toast("الكارت ده أعلى من جولد — مش بيدخل الموسم");
    const otherClub = playerElsewhereInLeague(l.n);
    if (otherClub) return toast("اللاعب ده في نادي " + otherClub + " في الدوري ده — كل لاعب مرة واحدة");
    const after = num(S.budget) - l.price;
    const overlay = document.createElement("div");
    overlay.className = "ss-sheet ss-sheet-center";
    overlay.innerHTML = '<div class="ss-sheet-box">' +
      '<div class="ss-sheet-head"><div class="ss-sheet-card">' + cardFor(l.n, "", l.r) + '</div>' +
      '<b>' + esc2(l.n) + '</b><button type="button" data-x="1">✕</button></div>' +
      '<div class="ss-sheet-stats"><span>التقييم <b>' + l.r + '</b></span>' +
      '<span>السعر <b>' + l.price + '</b></span>' +
      '<span class="' + (after < 0 ? "bad" : "") + '">بعد الشراء <b>' + after + '</b></span></div>' +
      (after < 0 ? '<p class="ss-note">ميزانية الموسم مش كافيه.</p>'
        : '<p class="ss-note">الشراء بسعر العرض على طول من غير تفاوض. اللاعب بيوصل فريقك فورًا.</p>') +
      '<button type="button" class="ss-btn' + (after < 0 ? " off" : "") + '" data-ok="1"' + (after < 0 ? " disabled" : "") + '>شراء بـ' + l.price + '</button>' +
      '</div>';
    document.body.appendChild(overlay);
    overlay.onclick = ev => { if (ev.target === overlay) overlay.remove(); };
    overlay.querySelector("[data-x]").onclick = () => overlay.remove();
    const ok = overlay.querySelector("[data-ok]");
    if (!ok) return;
    ok.onclick = function () {
      if (ok.disabled) return;
      ok.disabled = true;
      ok.textContent = "بنشتري...";
      window.ggSeasonServer.offerBuyNow(l.id).then(function (out) {
        overlay.remove();
        if (out && out.state) { S = out.state; EN.save(S); }
        refreshMarket();
        toast(out && out.delivered === false ? "تم الشراء — اللاعب هيوصل أول ما تفتح اللعبة" : "ضميت " + l.n);
        screenSeasonMarket();
      }, function (err) {
        ok.disabled = false;
        ok.textContent = "شراء بـ" + l.price;
        toast(serverErrorText(err, "مش قدرنا نكمل الشراء"));
      });
    };
  }

  /* ---------- التفاوض: قدم سعر / اكتب سعرك ---------- */
  function findListingRow(id) {
    const rows = MARKET.transfer || [];
    return rows.find(r => String(r && r.id) === String(id)) || null;
  }
  function findOffer(id) {
    const rows = MARKET.offers || [];
    return rows.map(offerOf).filter(Boolean).find(o => o.id === String(id)) || null;
  }
  function openNegotiateDialog(listingId, offerId, prefill, unlisted) {
    if (!serverReady()) return toast("سجّل دخول عشان تفاوض على لاعب");
    let player = null, title = "";
    if (offerId) {
      const o = findOffer(offerId);
      if (!o) return toast("المعاملة دي مش موجودة");
      if (!o.live) return toast("المعاملة دي اتقفلت");
      player = { n: o.n, role: o.role, r: o.r, price: o.price };
      title = "اكتب سعرك";
    } else if (unlisted) {
      /* لاعب مش معروض: السعر والتقييم جايين من كوتيشن السيرفر لصاحب اللاعب */
      player = { n: unlisted.n, role: "", r: Number(unlisted.r) || 0, price: Number(unlisted.price) || 0 };
      title = "قدم سعر";
    } else {
      const l = listingOf(findListingRow(listingId));
      if (!l) return toast("العرض ده اتقفل");
      player = { n: l.n, role: l.role, r: l.r, price: l.price };
      title = "قدم سعر";
    }
    const band = (unlisted && unlisted.min > 0)
      ? { min: Number(unlisted.min) || 0, max: Number(unlisted.max) || 0 }
      : EN.listBand(player.r);
    const overlay = document.createElement("div");
    /* بوكس «قدم سعر» في نص الشاشة، مش ملزوق تحت */
    overlay.className = "ss-sheet ss-sheet-center";
    overlay.innerHTML = '<div class="ss-sheet-box">' +
      '<b>' + esc2(title) + ' · ' + esc2(player.n) + '</b>' +
      '<p class="ss-note">' + (unlisted ? "سعره" : "سعره المعروض") + ' ' + player.price + '، وتقييمه ' + player.r + '. السعر من ' + band.min + ' لـ' + band.max + '.</p>' +
      '<input class="ss-price-input" id="ssOfferPrice" type="number" inputmode="numeric" min="' + band.min + '" step="50" dir="ltr" placeholder="السعر" aria-label="السعر">' +
      '<div class="ss-offer-btns">' +
      '<button type="button" class="ss-btn" id="ssOfferOk" disabled>' + (offerId ? "ابعت سعرك" : "قدّم العرض") + '</button>' +
      '<button type="button" class="ss-btn ghost" id="ssOfferCancel">إلغاء</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(overlay);
    const input = overlay.querySelector("#ssOfferPrice");
    const ok = overlay.querySelector("#ssOfferOk");
    const sync = function () {
      const raw = input.value.trim();
      const value = Math.floor(Number(raw));
      const valid = raw !== "" && Number.isFinite(value) && EN.listPriceAllowed(player.r, value);
      input.classList.toggle("is-bad", raw !== "" && !valid);
      ok.disabled = !valid;
    };
    input.oninput = sync;
    const inBand = function (v) {
      if (!Number.isFinite(v) || v <= 0) return false;
      if (unlisted) return v >= band.min && v <= band.max;
      return EN.listPriceAllowed(player.r, v);
    };
    const startPrice = Number.isFinite(Number(prefill)) && Number(prefill) > 0 ? Math.round(Number(prefill)) : player.price;
    input.value = String(startPrice);
    sync();
    input.focus();
    const close = () => overlay.remove();
    overlay.onclick = ev => { if (ev.target === overlay) close(); };
    overlay.querySelector("#ssOfferCancel").onclick = close;
    ok.onclick = function () {
      const value = Math.floor(Number(input.value.trim()));
      if (!Number.isFinite(value) || !EN.listPriceAllowed(player.r, value)) return;
      ok.disabled = true;
      ok.textContent = "بنبعت...";
      const srv = window.ggSeasonServer;
      const job = unlisted
        ? srv.offerByPlayer(unlisted.n, unlisted.club, value)
        : (offerId ? srv.offerCounter(offerId, value) : srv.offerCreate(listingId, value));
      job.then(function (out) {
        close();
        if (out && out.state) { S = out.state; EN.save(S); }
        refreshMarket();
        toast(offerId ? "بعتنا سعرك" : "العرض اتبعت — المبلغ محجوز من ميزانيتك");
        /* العرض على لاعب مش معروض بيتبعت من شاشة النادي: مانقفزش للسوق */
        if (!unlisted) screenSeasonMarket();
      }, function (err) {
        ok.disabled = false;
        ok.textContent = offerId ? "ابعت سعرك" : "قدّم العرض";
        toast(serverErrorText(err, "مش قدرنا نبعت العرض"));
      });
    };
  }

  /* ---------- موافقة صاحب اللاعب ---------- */
  function openAcceptDialog(id) {
    const o = findOffer(id);
    if (!o) return toast("المعاملة دي مش موجودة");
    if (!o.live) return toast("المعاملة دي اتقفلت");
    const overlay = document.createElement("div");
    overlay.className = "ss-sheet";
    overlay.innerHTML = '<div class="ss-sheet-box">' +
      '<b>موافقة على بيع ' + esc2(o.n) + '</b>' +
      '<p class="ss-note">هتوافق على ' + o.price + ' من ميزانية الموسم. الفلوس هتدخل ميزانيتك أول ما تفتح اللعبة، واللاعب هيروح لفريق المشتري. باقي العروض على اللاعب هتقفل.</p>' +
      '<button type="button" class="ss-btn" id="ssAcceptOk">موافقة</button>' +
      '<button type="button" class="ss-btn ghost" id="ssAcceptCancel">إلغاء</button>' +
      '</div>';
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.onclick = ev => { if (ev.target === overlay) close(); };
    overlay.querySelector("#ssAcceptCancel").onclick = close;
    const ok = overlay.querySelector("#ssAcceptOk");
    ok.onclick = function () {
      ok.disabled = true;
      ok.textContent = "بنوافق...";
      window.ggSeasonServer.offerAccept(id).then(function (out) {
        close();
        if (out && out.state) { S = out.state; EN.save(S); }
        refreshMarket();
        toast("تم البيع — الفلوس هتدخل ميزانيتك");
        screenSeasonMarket();
      }, function (err) {
        ok.disabled = false;
        ok.textContent = "موافقة";
        toast(serverErrorText(err, "مش قدرنا نوافق على العرض"));
      });
    };
  }

  function doOfferClose(id, reason) {
    if (MARKET.busy) return;
    const srv = window.ggSeasonServer;
    if (!srv) return;
    MARKET.busy = "mine";
    screenSeasonMarket();
    srv.offerClose(id, reason).then(function (out) {
      MARKET.busy = "";
      if (out && out.state) { S = out.state; EN.save(S); }
      refreshMarket();
      toast(reason === "reject" ? "العرض اترفض" : "التفاوض اتقفل");
      screenSeasonMarket();
    }, function (err) {
      MARKET.busy = "";
      toast(serverErrorText(err, "مش قدرنا نقفل المعاملة"));
      screenSeasonMarket();
    });
  }

  /* ---------- الأخبار ---------- */
  /* نص خبر الجولة الحالية بيتحسب من openAt وقت العرض: العدّاد والخبر مايتناقضوش أبدًا. */
  /* رقم الجولة لخبر ميعاد الجولة: من الحقل لو موجود، وإلا من نص الخبر القديم
     اللي كان متحفظ بكلمة "٩ بالليل" الثابتة (مواسم اتعملت قبل الإصلاح). */
  const AR_DIGIT = { "٠": 0, "١": 1, "٢": 2, "٣": 3, "٤": 4, "٥": 5, "٦": 6, "٧": 7, "٨": 8, "٩": 9 };
  function newsRoundOf(n) {
    if (!n) return 0;
    const stored = Number(n.round);
    if (stored > 0) return stored;
    const text = String(n.text || "");
    if (text.indexOf("بتتلعب") < 0) return 0;
    const m = /^الجولة\s+([0-9٠-٩]+)/.exec(text);
    if (!m) return 0;
    return Number(m[1].replace(/[٠-٩]/g, d => String(AR_DIGIT[d])));
  }
  function newsItemText(items, index) {
    const n = items[index];
    if (!n) return "";
    const round = newsRoundOf(n);
    /* بنعيد حساب ميعاد الجولة الجاية من openAt الحقيقي، وأي جولة اتلعبت بتفضل
       بنصها المحفوظ زي ما هو (تاريخ). */
    if (round > (Number(S && S.round) || 0) && typeof EN.roundKickoffText === "function") {
      const isLatestRoundNews = !items.slice(0, index).some(prev => newsRoundOf(prev) > 0);
      if (isLatestRoundNews) return EN.roundKickoffText(S, round);
    }
    return n.text || "";
  }
  function screenSeasonNews() {
    if (typeof _origPush === "function") _origPush(screenSeasonNews, "season-news");
    S = EN.load() || S;
    const items = (S.news || []).slice().reverse();
    const offersIn = num(S.offersPending), offersOut = num(S.offersNews);
    EN.markNewsRead(S); EN.save(S);
    paint('<main class="ss ss-news-page">' +
      '<header class="ss-top"><button class="ss-back" id="ssBack" type="button">رجوع</button><h1>الأخبار</h1><span class="ss-top-sp"></span></header>' +
      ((offersIn || offersOut) ? '<button type="button" class="ss-offer-notice" id="ssOffersNotice">' + icon("tag") +
        '<span><b>عروض على لاعيبتك: ' + offersIn + '</b><small>تحديثات على عروضك: ' + offersOut + '</small></span><em>›</em></button>' : '') +
      '<div class="ss-list">' + (items.length ? items.map((n, i) =>
        '<div class="ss-nitem"><span class="ss-nicon">' + icon(NEWS_ICON[n.icon] || "news") + '</span><div><p>' + esc2(newsItemText(items, i)) + '</p>' +
        '<small>' + new Date(num(n.t)).toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) + '</small></div></div>'
      ).join("") : '<p class="ss-empty">مفيش أخبار لسه</p>') + '</div></main>',
      () => {
        el("ssBack").onclick = () => navBack(screenSeasonHub);
        const notice = el("ssOffersNotice");
        if (notice) notice.onclick = () => { marketTab = "mine"; screenSeasonMarket(); };
      });
  }

  /* ---------- نهاية الموسم ---------- */
  function screenSeasonEnd() {
    if (typeof _origPush === "function") _origPush(screenSeasonEnd, "season-end");
    S = EN.load() || S;
    if (!S || !S.done) return navRedirect(screenSeasonHub);
    const rw = S.rewards || EN.rewardsFor(S);
    const rows = EN.table(S);
    const claim = () => {
      if (S.rewards && S.rewards.claimed) return;
      /* المكافأة بتتصرف من السيرفر مرة واحدة، والعميل مابيزودش كوينز بنفسه */
      if (window.ggSeasonServer && window.ggSeasonServer.ready()) {
        window.ggSeasonServer.claim().then(function (out) {
          S.rewards = Object.assign({}, rw, { claimed: true });
          EN.save(S);
          toast("+" + ((out && out.amount) || rw.coins) + " كوينز");
          try { if (window.ggCloud && typeof window.ggCloud.sync === "function") window.ggCloud.sync(); } catch (e) { }
        }, function () {
          toast("مش قدرنا نصرف المكافأة دلوقتي — جرّب تاني");
        });
        return;
      }
      try {
        guestProgress.coins = Math.min(Number.MAX_SAFE_INTEGER, num(guestProgress.coins) + rw.coins);
        if (typeof saveGuestProgress === "function") saveGuestProgress();
      } catch (e) { }
      S.rewards = Object.assign({}, rw, { claimed: true });
      EN.save(S);
      toast("+" + rw.coins + " كوينز");
    };
    paint('<main class="ss ss-end">' +
      '<header class="ss-top"><button class="ss-back" id="ssBack" type="button">رجوع</button><h1>نهاية الموسم</h1><span class="ss-top-sp"></span></header>' +
      '<section class="ss-hero ss-hero-done"><span class="ss-medal">' + icon("cup") + '</span>' +
      '<b class="ss-end-pos">المركز ' + rw.pos + '</b><small>' + rw.pts + ' نقطة</small>' +
      '<div class="ss-rewards"><span>' + icon("coin") + '+' + rw.coins + ' كوينز</span><span>' + icon("cash") + '+' + rw.budget + ' ميزانية</span></div></section>' +
      '<div class="ss-box"><div class="ss-table ss-table-full">' + rows.map(r =>
        '<div class="ss-tr' + (r.isMe ? ' me' : '') + '"><span class="ss-tp">' + r.pos + '</span>' +
        '<span class="ss-tc">' + crest(r.club, 18) + '<b>' + esc2(r.club) + '</b></span>' +
        '<span class="ss-tn">' + r.pts + '</span></div>').join("") + '</div></div>' +
      '<div class="ss-sticky"><button type="button" class="ss-btn" id="ssNew">موسم جديد</button></div></main>',
      () => {
        el("ssBack").onclick = () => navBack(screenSeasonHub);
        claim();
        el("ssNew").onclick = () => { EN.clear(); S = null; if (serverReady()) return screenSeasonLeagues(); return screenSeasonPick(); };
      });
  }

  /* ================= الماتش ================= */
  function matchCard(name, club) {
    const p = EN.playerOf(S, club.id, name) || { n: name, r: club.rating, role: "" };
    const base = (typeof findPlayer === "function") ? findPlayer(name) : null;
    const card = base ? Object.assign({}, base)
      : { n: p.n, r: p.r, role: p.role, p: "M", nat: "", club: club.club, era: "C", art: null };
    card.r = EN.effectiveRating(S, p);
    return card;
  }
  function pushLevel(level) {
    try {
      if (typeof COMPUTER_DIFFICULTIES !== "undefined" && Array.isArray(COMPUTER_DIFFICULTIES)) {
        const i = COMPUTER_DIFFICULTIES.findIndex(x => x.id === level.id);
        if (i >= 0) COMPUTER_DIFFICULTIES[i] = level; else COMPUTER_DIFFICULTIES.push(level);
      }
    } catch (e) { }
    return level;
  }
  function coachFor(rating) {
    try {
      const list = (typeof COACHES !== "undefined" && Array.isArray(COACHES)) ? COACHES : [];
      if (!list.length) return { n: "مدرب", r: 70 };
      return list.slice().sort((a, b) => Math.abs(num(a.r) - rating) - Math.abs(num(b.r) - rating))[0];
    } catch (e) { return { n: "مدرب", r: 70 }; }
  }
  /* ---------- هوية نادي الموسم ----------
     جوه الموسم الفريق هو نادي الموسم (أرسنال)، مش الفريق اللي اللاعب عامله برا.
     بنبني هوية بنفس شكل هوية الفريق (اسم + اختصار + نادي) عشان شعار النادي يطلع في الماتش. */
  function seasonIdentity(clubName) {
    const name = String(clubName || "").trim();
    if (!name) return null;
    let abbr = name.slice(0, 3).toUpperCase();
    try { if (typeof window.GGTeamIdentity === "object" && window.GGTeamIdentity && typeof window.GGTeamIdentity.abbr === "function") abbr = window.GGTeamIdentity.abbr(name); } catch (e) { }
    const clubs = (typeof TI_CLUBS !== "undefined" && Array.isArray(TI_CLUBS)) ? TI_CLUBS : [];
    return { v: 2, name: name, abbr: abbr, club: clubs.indexOf(name) >= 0 ? name : "" };
  }
  function seasonCrest(clubName, px) {
    try {
      if (window.GGTeamIdentity && typeof window.GGTeamIdentity.crestSVG === "function") {
        return window.GGTeamIdentity.crestSVG(seasonIdentity(clubName), px);
      }
    } catch (e) { }
    return "";
  }

  /* ---------- مدرب النادي الحقيقي ----------
     كل نادي في الموسم بياخد مدربه الحقيقي من كتالوج المدربين بدل مدرب مخترع من التقييم.
     الأسماء اللي مكتوبة بشكل مختلف في الكتالوج ليها جدول بدائل (سبيرز = توتنهام…). */
  const CLUB_COACH_ALIAS = {
    "tottenham hotspur": "spurs",
    "nottingham forest": "nottm forest",
    "bayern munich": "bayern munchen",
    "sporting cp": "sporting"
  };
  const CLUB_STOP_WORDS = ["fc", "cf", "sc", "ac", "afc", "ssc", "as", "us", "club", "calcio", "sl", "sv", "vfl", "vfb", "tsg", "rc", "rcd", "ud", "cd", "ca", "se", "cs", "fk", "sk", "bk", "if", "ff", "aif", "de", "the", "and", "futbol", "football", "sad", "ss", "k"];
  function clubKey(name) {
    const raw = String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/&/g, " and ").replace(/['\u2019]/g, "");
    return raw.split(/[^a-z0-9]+/).filter(function (w) { return w && CLUB_STOP_WORDS.indexOf(w) < 0; }).join(" ");
  }
  let COACH_CLUB_INDEX = null;
  function coachClubIndex() {
    if (COACH_CLUB_INDEX) return COACH_CLUB_INDEX;
    const map = new Map();
    const list = (typeof COACHES !== "undefined" && Array.isArray(COACHES)) ? COACHES : [];
    list.forEach(function (c) {
      if (!c || !c.club) return;
      const key = clubKey(c.club);
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(c);
    });
    COACH_CLUB_INDEX = map;
    return map;
  }
  function bestCoach(list) {
    return list.slice().sort(function (a, b) { return num(b.r) - num(a.r); })[0] || null;
  }
  function realCoachFor(clubName, rating) {
    const list = (typeof COACHES !== "undefined" && Array.isArray(COACHES)) ? COACHES : [];
    const map = coachClubIndex();
    let key = clubKey(clubName);
    if (CLUB_COACH_ALIAS[key]) key = CLUB_COACH_ALIAS[key];
    const direct = key ? map.get(key) : null;
    if (direct && direct.length) return bestCoach(direct);
    /* تطابق بالكلمات: «Benfica» مع «SL Benfica»، «Ipswich Town» مع «Ipswich» */
    const words = key.split(" ").filter(Boolean);
    let loose = [];
    if (words.length) {
      map.forEach(function (list, other) {
        const parts = other.split(" ").filter(Boolean);
        if (!parts.length) return;
        const small = parts.length <= words.length ? parts : words;
        const big = parts.length <= words.length ? words : parts;
        if (small.every(function (w) { return big.indexOf(w) >= 0; })) loose = loose.concat(list);
      });
    }
    if (loose.length) return bestCoach(loose);
    /* النادي ملوش مدرب في الكتالوج: أقرب مدرب «بدون فريق» بالتقييم — مدرب فاضي بيستلم النادي،
       أنضف من إننا نسلّمه مدرب نادي تاني. لو مفيش، أقرب مدرب بالتقييم. */
    const free = list.filter(function (c) { return c && !c.club; });
    if (free.length) return bestCoach(free.slice().sort(function (a, b) {
      return Math.abs(num(a.r) - rating) - Math.abs(num(b.r) - rating);
    }).slice(0, 1));
    return coachFor(rating);
  }

  function oppTeamFor(opp) {
    const names = (opp.xi || []).slice();
    const ratings = names.map(n => {
      const p = (opp.squad || []).find(x => x.n === n);
      return p ? EN.effectiveRating(S, p) : opp.rating;
    });
    const baseAvg = ratings.length ? Math.round(ratings.reduce((a, b) => a + b, 0) / ratings.length) : opp.rating;
    const coach = realCoachFor(opp.club, Math.max(60, opp.rating - 8));
    let avg = baseAvg;
    try { if (typeof coachAdjustedPower === "function") avg = coachAdjustedPower(baseAvg, coach); } catch (e) { }
    let slots = null;
    try { slots = formationSlots(opp.formation); } catch (e) { slots = null; }
    return { avg: avg, baseAvg: baseAvg, names: names, ids: names.slice(), name: opp.club, formation: opp.formation, slots: slots, coach: coach, aiBench: true, identity: seasonIdentity(opp.club) };
  }
  /* موسم GG على السيرفر: البذرة والخصم من السيرفر، والنتيجة بترجع منه.
     لو السيرفر مش متاح: رسالة واضحة والجولة ما بتتحسبش (مفيش مكافآت محلية). */
  /* زرار الماتش = مشاهدة بس. المستخدم مش بيلعب الجولة: السيرفر بيحسمها في ميعادها
     (٩ بالليل)، فإحنا بنفتح الماتش اللي السيرفر سجّله ومش بنبدأ أي ماتش ولا بنحسب
     أي نتيجة من الشاشة. لو السيرفر لسه ما سجّلش الجولة، بنقول للاعب يستنى وبنحدّث الحالة. */
  function playSeasonMatch() {
    const round = Number(S.round || 0) + 1;
    if (!window.ggSeasonServer || !window.ggSeasonServer.ready()) {
      const cached = watchCacheGet(watchKey(round));
      if (cached) return watchServerMatch(cached);
      return toast("الماتش محتاج نت");
    }
    fetchReplay("season", { round: round }).then(function (out) {
      const payload = replayPayload(pickRound(out, round));
      if (payload) return watchServerMatch(payload);
      const cached = watchCacheGet(watchKey(round));
      if (cached) return watchServerMatch(cached);
      /* لسه مفيش ماتش مسجّل للجولة دي: مفيش أي ماتش بيتولّد هنا. */
      toast(liveNow() ? "الماتش شغال دلوقتي — استنى لحظة وجرّب تاني" : "النتيجة لسه ما وصلتش — بنحدّث الحالة");
      pullSeasonState();
    }, function () {
      const cached = watchCacheGet(watchKey(round));
      if (cached) return watchServerMatch(cached);
      toast("الماتش محتاج نت");
    });
  }
  function startSeasonMatch() {
    S = EN.load() || S;
    if (!S || S.done) return screenSeasonHub();
    if (!EN.roundOpen(S)) return toast("الجولة لسه مقفولة");
    if (!window.ggCoach || typeof window.ggCoach.start !== "function") return toast("وضع المدرب مش جاهز");
    const match = EN.myMatch(S);
    if (!match) return toast("مفيش ماتش في الجولة دي");
    const me = EN.myClub(S);
    const xi = EN.myXI(S);
    if (xi.length !== 11 || xi.some(n => !EN.playerOf(S, "me", n))) return toast("التشكيلة ناقصة");
    const team = xi.map(n => matchCard(n, me));
    const benchNames = me.squad.map(p => p.n).filter(n => xi.indexOf(n) < 0).slice(0, 9);
    const bench = benchNames.map(n => matchCard(n, me));
    const coach = realCoachFor(me.club, me.rating);
    const level = pushLevel({
      id: "ss-" + S.seed + "-" + S.round,
      name: match.opp.club,
      min: Math.max(55, match.opp.rating - 3),
      max: Math.min(97, match.opp.rating + 3),
      target: Math.min(95, match.opp.rating),
      coachTarget: Math.max(55, match.opp.rating - 8)
    });
    const oppTeam = oppTeamFor(match.opp);
    if (typeof window.aiClubTeam === "function" && !AI_BACK) {
      AI_BACK = window.aiClubTeam;
      window.aiClubTeam = function () { return oppTeam; };
    }
    /* الأرض من جدول الموسم نفسه: أول فريق في زوج الجولة هو صاحب الأرض (نفس
       اللي EN.myMatch بيحسبه في mineHome). بنمرّر العلم بس، من غير أي حساب هنا. */
    const atHome = !!(match && match.mineHome);
    if (typeof window.getClubMatchSetup === "function" && !SETUP_BACK) {
      SETUP_BACK = window.getClubMatchSetup;
      window.getClubMatchSetup = function () {
        return {
          club: { starters: xi.slice(), bench: benchNames.slice(), formation: me.formation, confirmed: true, ownedFormations: [me.formation] },
          team: team.slice(), bench: bench.slice(), coach: coach, home: atHome
        };
      };
    }
    MATCH = { done: false, xi: xi.slice() };
    /* جوه الموسم الفريق هو نادي الموسم: بنبدّل هوية الفريق مؤقتًا عشان الاسم والشعار
       في شاشة الماتش يبقوا بتوع النادي (أرسنال) مش فريق اللاعب اللي برا الموسم. */
    if (!IDENTITY_BACK && typeof window.loadTeamIdentity === "function") {
      IDENTITY_BACK = window.loadTeamIdentity;
      window.loadTeamIdentity = function () {
        return seasonIdentity(me.club) || (typeof IDENTITY_BACK === "function" ? IDENTITY_BACK() : null);
      };
    }
    watchResult();
    /* بنبعت myName كمان: لو 06b بقى يحترم الاسم اللي جاي في الأوبشنز، الاسم بيطلع صح
       من غير ما نعتمد على تبديل الدالة بس. */
    window.ggCoach.start(level.id, null, { name: match.opp.club, club: match.opp.club, myName: me.club, home: atHome });
  }
  function watchResult() {
    if (OBS) return;
    const app = root();
    if (!app || typeof MutationObserver !== "function") return;
    OBS = new MutationObserver(() => {
      if (!MATCH || MATCH.done) return;
      const box = document.querySelector(".ggm-result");
      if (!box) return;
      finishMatch(box);
    });
    OBS.observe(app, { childList: true, subtree: true });
  }
  function detachMatch() {
    if (OBS) { OBS.disconnect(); OBS = null; }
    if (IDENTITY_BACK) { window.loadTeamIdentity = IDENTITY_BACK; IDENTITY_BACK = null; }
    if (AI_BACK) { window.aiClubTeam = AI_BACK; AI_BACK = null; }
    if (SETUP_BACK) { window.getClubMatchSetup = SETUP_BACK; SETUP_BACK = null; }
  }
  function finishMatch(box) {
    const cg = window.ggCoach && window.ggCoach.state;
    if (!cg || cg.live) return;
    MATCH.done = true;
    detachMatch();
    const gf = Math.max(0, num(cg.scoreMe)), ga = Math.max(0, num(cg.scoreOpp));
    const feed = Array.isArray(cg.feed) ? cg.feed : [];
    const reds = feed.filter(e => e.type === "red" && e.mine).map(e => e.who).filter(Boolean);
    const paint = (sme, sop) => {
      const row = EN.myRow(S);
      const res = sme > sop ? "فوز" : sme === sop ? "تعادل" : "خسارة";
      if (box && box.parentNode) {
        const strip = document.createElement("div");
        strip.className = "ss-rescard";
        strip.innerHTML = '<b>' + res + ' <span dir="ltr">' + sme + '–' + sop + '</span></b>' +
          '<span>المركز ' + (row ? row.pos : "-") + ' · ' + (row ? row.pts : 0) + ' نقطة</span>' +
          (S.done ? '<em>خلص الموسم — مكافأتك مستنية</em>' : '<em>الجولة الجاية بتفتح ' + EN.timeLabel(S.openAt) + '</em>');
        box.parentNode.insertBefore(strip, box);
      }
      const again = document.getElementById("ggm-again");
      if (again) {
        again.textContent = S.done ? "شوف المكافأة" : "رجوع للموسم";
        again.onclick = () => { MATCH = null; S.done ? screenSeasonEnd() : screenSeasonHub(); };
      }
    };
    /* ماتش الموسم: بنبعت سجل التغييرات، والنتيجة اللي بتتحسب هي بتاعة السيرفر */
    if (cg.seasonMatch && window.ggSeasonServer && window.ggSeasonServer.ready()) {
      toast("بنسجل النتيجة على السيرفر…");
      window.ggSeasonServer.finish({ setup: typeof window.ggMatchSetup === "function" ? window.ggMatchSetup() : null }).then(function (out) {
        if (out && out.state) { S = out.state; EN.save(S); }
        const sme = out && Number.isFinite(out.gf) ? out.gf : gf;
        const sop = out && Number.isFinite(out.ga) ? out.ga : ga;
        paint(sme, sop);
      }, function () {
        paint(gf, ga);
        toast("النتيجة مش اتسجلت على السيرفر — الجولة مش محسوبة");
      });
      return;
    }
    EN.applyPostMatch(S, { starters: MATCH.xi, reds: reds });
    EN.resolveRound(S, { gf: gf, ga: ga });
    EN.save(S);
    paint(gf, ga);
  }

  /* ================= وضع المشاهدة (زي OSM) =================
     اللاعب بيجهّز التشكيلة والاحتياطي قبل الجولة وبس. جوه الماتش صفر تحكم:
     مفيش تبديل، مفيش تغيير خطة، مفيش أي زرار بيغيّر الماتش. الشاشة بتعرض
     الأحداث زي ما هي متسجلة، والنتيجة بتيجي من السيرفر.
     الأحداث: لو السيرفر بيرجّعها (ggSeasonServer.watch) بنعرضها هي؛ غير كده
     بنعيد تشغيل نفس بذرة الجولة على الجهاز بنفس المحرك، وبنكاش النتيجة عشان
     الإعادة تفتح تاني في أي وقت. */

  const WATCH_MS = 180000;          /* مدة الماتش كاملة ٣ دقايق — السيرفر يقدر يبعت duration_ms */
  const WATCH_STORE = "gg_watch_v1"; /* كاش إعادات الموسم على الجهاز (بيتمسح مع data wipe) */
  /* WATCH تحت، جوه شاشة المشاهدة */

  /* ---------- المباشر ضد الإعادة: القرار كله هنا وبس ----------
     الجولة بتبدأ ٩ بالليل بتوقيت القاهرة (openAt)، والماتش مدته WATCH_MS.
     بين الاتنين → مباشر ومن الدقيقة اللي هي فيها. بعد كده → إعادة من الدقيقة ٠.
     لو السيرفر بعت kickoff_at أو duration_ms بنستخدمهم بدل الحساب المحلي. */
  /* السيرفر ممكن يبعت التوقيت بالثواني أو بالملي — بنوحّده هنا */
  function watchMs(value) {
    const n = Number(value) || 0;
    return n && n < 1e12 ? n * 1000 : n;
  }
  function watchWindow(season, payload) {
    const src = payload || season || {};
    const kickoff = watchMs(src.kickoff) || watchMs(season && (season.kickoffAt || season.openAt)) || 0;
    const duration = Number(src.duration) || Number(season && season.matchDurationMs) || WATCH_MS;
    const ended = watchMs(src.ended) || (kickoff ? kickoff + duration : 0);
    const stamp = Date.now();
    if (kickoff && stamp >= kickoff && stamp < ended) {
      const minute = Math.max(1, Math.min(90, Math.floor((stamp - kickoff) / duration * 90)));
      return { mode: "live", kickoff: kickoff, duration: duration, minute: minute };
    }
    return { mode: "replay", kickoff: kickoff, duration: duration, minute: 0 };
  }

  /* ---------- كاش الإعادات: آخر ١٢ ماتش على الجهاز ---------- */
  function watchStore() {
    try { return JSON.parse(localStorage.getItem(WATCH_STORE) || "{}") || {}; } catch (e) { return {}; }
  }
  function watchCacheGet(key) {
    const all = watchStore();
    return all[key] || null;
  }
  function watchCachePut(key, payload) {
    try {
      const all = watchStore();
      const keys = Object.keys(all);
      if (keys.length >= 12 && keys.indexOf(key) < 0) delete all[keys[0]];
      all[key] = payload;
      localStorage.setItem(WATCH_STORE, JSON.stringify(all));
    } catch (e) { }
  }
  const watchKey = (round) => String((S && S.seed) || 0) + ":" + Number(round);

  /* ---------- بناء الماتش من الموسم: تشكيلتي + الاحتياطي + الخصم ---------- */
  function seasonPlayerCard(name, club) {
    const base = (typeof findPlayer === "function") ? findPlayer(name) : null;
    const season = S ? EN.playerOf(S, "me", name) : null;
    const rating = season ? EN.effectiveRating(S, season) : (base ? base.r : 70);
    const player = Object.assign({}, base || { n: name, p: "M", role: "", nat: "", club: club || "", era: "C", art: null });
    player.n = name;
    player.r = rating;
    player.role = (season && season.role) || player.role || "";
    return player;
  }
  function watchSeed(round) {
    const fromServer = Number(window.__ggSeasonSeed);
    if (Number.isFinite(fromServer) && fromServer > 0) return fromServer >>> 0;
    let h = 2166136261;
    const text = String((S && S.seed) || 0) + "|" + Number(round) + "|" + String((S && S.myClub) || "");
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function powerWithCoach(rating, coach) {
    try { if (typeof coachAdjustedPower === "function") return coachAdjustedPower(rating, coach); } catch (e) { }
    return rating;
  }
  /* ماتش من فريقين → شكل شاشة المشاهدة. المحرك هو اللي بيطلّع الأحداث والنتيجة،
     فالاتنين متطابقين دايمًا (مفيش سكور من برّه الأحداث). */
  function teamsPayload(opts) {
    if (!window.ggEngine || typeof window.ggEngine.playMatch !== "function") return null;
    const me = opts.me, opp = opts.opp;
    let out = null;
    try { out = window.ggEngine.playMatch(me, opp); } catch (e) { out = null; }
    if (!out || !Array.isArray(out.ev)) return null;
    /* في المحرك أهداف فريقي بتتسجل دايمًا على إنها "A"، وباقي الأحداث (إنذار/طرد/تبديل)
       بتتسجل على ترتيب المحاكاة، فبنعرف مين صاحبها من out.mine. */
    const mineOf = event => event.type === "goal" ? event.s === "A" : (event.s === "A") === !!out.mine;
    const events = out.ev.map(event => ({
      m: event.m, type: event.type, mine: mineOf(event), who: event.who || "",
      for: event.for || null, assist: event.assist || null,
      own: !!event.own, pen: !!event.pen, second: !!event.secondYellow
    })).sort((a, b) => a.m - b.m);
    const goalsFor = side => events.filter(e => e.type === "goal" && !!e.mine === side).length;
    const coachName = coach => (coach && (coach.n || coach)) || "";
    return {
      v: 1, kind: opts.kind || "season", round: Number(opts.round) || 0,
      seed: Number(opts.seed) || 0,
      kickoff: Number(opts.kickoff) || 0, ended: Number(opts.ended) || 0,
      duration: Number(opts.duration) || WATCH_MS,
      meHome: opts.meHome !== false,
      me: {
        club: me.club || "", score: goalsFor(true), formation: me.formation,
        lineup: (me.names || []).slice(0, 11), bench: (me.benchNames || []).slice(0, 9),
        ratings: opts.ratings || {}, coach: coachName(me.coach), avg: Number(me.avg) || 75
      },
      opp: {
        club: opp.club || "", score: goalsFor(false), formation: opp.formation,
        lineup: (opp.names || []).slice(0, 11), coach: coachName(opp.coach), avg: Number(opp.avg) || 75
      },
      events: events,
      motm: out.motm ? { who: out.motm.who, reason: out.motm.reason, mine: (out.motm.s === "A") === !!out.mine } : null,
      setup: opts.setup || null
    };
  }
  function localSeasonPayload(round) {
    if (!S) return null;
    const me = EN.myClub(S);
    const match = EN.myMatch(S);
    if (!me || !match) return null;
    const xi = EN.myXI(S);
    if (xi.length !== 11) return null;
    const coach = realCoachFor(me.club, me.rating);
    const benchNames = me.squad.map(p => p.n).filter(n => xi.indexOf(n) < 0).slice(0, 9);
    const seed = watchSeed(round);
    const opp = oppTeamFor(match.opp);
    const ratings = {};
    xi.concat(benchNames).forEach(n => { ratings[n] = EN.effectiveRating(S, EN.playerOf(S, "me", n) || { r: 70 }); });
    const idOf = n => { const p = findPlayer(n); return (p && p.id) || n; };
    return teamsPayload({
      kind: "season", round: Number(round) + 1, seed: seed,
      kickoff: Number(S.openAt) || 0, duration: Number(S.matchDurationMs) || WATCH_MS,
      meHome: !!match.mineHome, ratings: ratings,
      me: {
        club: me.club, names: xi.slice(), players: xi.map(n => seasonPlayerCard(n, me.club)),
        formation: me.formation, coach: coach,
        avg: powerWithCoach(me.rating, coach), baseAvg: me.rating,
        benchNames: benchNames.slice(), benchPlayers: benchNames.map(n => seasonPlayerCard(n, me.club)),
        seed: seed
      },
      opp: {
        club: match.opp.club, names: opp.names.slice(), players: opp.names.map(n => seasonPlayerCard(n, match.opp.club)),
        slots: opp.slots, formation: opp.formation, coach: opp.coach,
        avg: opp.avg, baseAvg: opp.baseAvg, benchNames: [], benchPlayers: [],
        seed: (seed ^ 0x9E3779B9) >>> 0
      },
      setup: {
        version: 1, lineup: xi.map(idOf), bench: benchNames.map(idOf),
        formation: me.formation, coach: (coach && coach.n) || null, tactics: null
      }
    });
  }

  /* ================= شاشة المشاهدة =================
     مش تصميم جديد: نفس شاشة الماتش العادية بالظبط — endGame() و runMatch()
     في js/07-game-end.js (نفس التخطيط، السكوربورد، الملعب، الكروت، شريط الأحداث،
     الأصوات، وبانر الـMVP). الفرق الوحيد إننا بنشيل كل التحكم من مكان واحد هنا:
     زرار «تخطي للنتيجة» وزرارَي «إعادة المباراة / الرئيسية»، وبنحط مكانهم «رجوع».
     مفيش أي تعديل في 07-game-end.js ولا في لوب اللعب. */

  let WATCH = null;

  /* قراءة/كتابة متغيرات اللعب العامة (S و OPP و gameLive) — معرّفة بـ let
     في 03-state.js، فمش على window؛ الـeval غير المباشر بيوصلها. */
  function ggGlobal(code) {
    try { return window.eval(code); } catch (e) { return null; }
  }

  function screenSeasonWatch(payload, opts) {
    opts = opts || {};
    stopWatch();
    const p = payload;
    const win = p.window || watchWindow(S, p);
    const mine = p.me, theirs = p.opp;
    const seed = (Number(p.seed) || watchSeed(Math.max(0, Number(p.round) - 1))) >>> 0;
    const coachList = (typeof COACHES !== "undefined" && Array.isArray(COACHES)) ? COACHES : [];
    const coach = coachList.find(c => c && c.n === mine.coach) || realCoachFor(mine.club, mine.avg || 75);
    const oppCoach = coachList.find(c => c && c.n === theirs.coach) || realCoachFor(theirs.club, theirs.avg || 75);
    const myPlayers = (mine.lineup || []).map(n => seasonPlayerCard(n, mine.club));
    const myBench = (mine.bench || []).map(n => seasonPlayerCard(n, mine.club));
    const oppPlayers = (theirs.lineup || []).map(n => seasonPlayerCard(n, theirs.club));

    const state = {
      i: 11, team: myPlayers, bench: myBench, used: new Set(myPlayers.map(x => x.n)),
      pool: [], shown: new Set(), sw: 0, phase: "match", sel: null,
      formation: mine.formation, slots: formationSlots(mine.formation), roles: formationRoleSlots(mine.formation),
      coach: coach, coachPool: [], coachShown: new Set(), coachSwap: 0,
      mode: "ai", entry: "club", matchSeed: seed,
      /* الأحداث والنتيجة المسجّلة على السيرفر هي اللي بتتعرض، مش إعادة محاكاة محلية. */
      watchEvents: Array.isArray(p.events) ? p.events : null,
      watchMotm: p.motm || null
    };
    const opp = {
      name: theirs.club, names: (theirs.lineup || []).slice(), players: oppPlayers,
      formation: theirs.formation, slots: formationSlots(theirs.formation), coach: oppCoach,
      avg: Number(theirs.avg) || 75, baseAvg: Number(theirs.avg) || 75,
      seed: (seed ^ 0x9E3779B9) >>> 0, identity: seasonIdentity(theirs.club)
    };

    const back = {
      S: ggGlobal("typeof S === 'undefined' ? null : S"),
      OPP: ggGlobal("typeof OPP === 'undefined' ? null : OPP"),
      identity: window.loadTeamIdentity,
      record: window.recordGuestMatch
    };
    window.loadTeamIdentity = function () { return seasonIdentity(mine.club); };
    /* سجل المباريات بتاع اللعب الحر مش بتاع الموسم */
    window.recordGuestMatch = function () { };
    window.__ggwS = state; window.__ggwOPP = opp;
    ggGlobal("S = window.__ggwS; OPP = window.__ggwOPP;");

    /* المباشر: بنقدّم الساعة للدقيقة الحالية قبل ما الشاشة تبدأ تعدّ */
    const startMinute = win.mode === "live" ? Math.min(89, Math.max(0, win.minute)) : 0;
    const realSetInterval = window.setInterval;
    if (startMinute > 0) {
      window.setInterval = function (fn, ms) {
        if (ms === Math.round(30000 / 90)) {
          window.setInterval = realSetInterval;
          const id = realSetInterval(fn, ms);
          for (let i = 0; i < startMinute; i++) fn();
          return id;
        }
        return realSetInterval.apply(window, arguments);
      };
    }
    /* بناء الماتش من صف السيرفر ممكن يقع (بيانات ناقصة أو غير متوقعة). قبل كده كان
       الاستثناء بيطلع للهارب العام فيسيب المستخدم واقف على شاشة «ما قبل الماتش»
       بزرار «إعادة المباراة» وتوست عام. دلوقتي بنرجّعه للشاشة اللي جا منها ونسجل
       الاستثناء الحقيقي (بالستاك) في الكونسول عشان يتشخص. */
    try {
      endGame();
    } catch (e) {
      window.setInterval = realSetInterval;
      console.error("GG season watch failed:", e);
      stopWatch();
      toast("مشهد الماتش مش اتفتح — جرّب تاني");
      (opts.onExit || screenSeasonHub)();
      return;
    } finally {
      window.setInterval = realSetInterval;
    }

    const leave = () => { stopWatch(); (opts.onExit || screenSeasonHub)(); };
    const stripControls = () => {
      const skip = document.getElementById("skip-match");
      if (skip) skip.remove();
      const bar = document.getElementById("match-live");
      if (bar) bar.remove();
      const again = document.getElementById("again");
      const home = document.getElementById("hm");
      if (home) home.remove();
      if (again) {
        again.disabled = false;
        again.textContent = opts.endLabel || "رجوع";
        again.onclick = () => { if (opts.onEndButton) opts.onEndButton(); else leave(); };
      }
    };
    stripControls();
    const badge = document.createElement("div");
    badge.className = "ggw-badge " + (win.mode === "live" ? "live" : "replay");
    badge.textContent = win.mode === "live" ? "مشاهدة مباشر" : "إعادة";
    const host = document.getElementById("match");
    if (host && host.parentNode) host.parentNode.insertBefore(badge, host);

    WATCH = {
      timer: setInterval(function () {
        if (ggGlobal("gameLive") !== false) return;
        clearInterval(WATCH.timer);
        WATCH.timer = null;
        const done = typeof opts.onEnd === "function" ? opts.onEnd(p) : Promise.resolve(null);
        Promise.resolve(done).then(function (out) {
          if (!out) return;
          const note = document.createElement("div");
          note.className = "ggw-note" + (out.warn ? " warn" : "");
          note.textContent = out.note || "";
          const again = document.getElementById("again");
          if (again && again.parentNode) again.parentNode.insertBefore(note, again);
        }, function () { });
      }, 400),
      back: back
    };
  }

  function stopWatch() {
    if (WATCH) {
      if (WATCH.timer) clearInterval(WATCH.timer);
      const back = WATCH.back || {};
      if (back.identity) window.loadTeamIdentity = back.identity;
      if (back.record) window.recordGuestMatch = back.record;
      window.__ggwPrevS = back.S; window.__ggwPrevOPP = back.OPP;
      ggGlobal("S = window.__ggwPrevS; OPP = window.__ggwPrevOPP;");
      WATCH = null;
    }
  }

  /* ---------- ماتش الجولة من السيرفر ----------
     السيرفر بيحسب الماتش في ميعاد الجولة وبيخزنه (match_replay). بناخد منه
     البذرة والتشكيلة والاحتياطي والأحداث والنتيجة، وبنعرضهم زي ما هم.
     لو السيرفر مش راجع بحاجة (ضيف/أوفلاين) بنعيد نفس الجولة محليًا. */
  function fetchReplay(mode, extra) {
    const srv = window.ggSeasonServer;
    if (!srv || typeof srv.ready !== "function" || !srv.ready() || typeof srv.call !== "function") {
      return Promise.reject(new Error("no_server"));
    }
    const body = { mode: mode };
    if (extra) Object.keys(extra).forEach(k => { body[k] = extra[k]; });
    return srv.call("match_replay", body);
  }
  function pickRound(out, round) {
    const rows = (out && Array.isArray(out.rounds)) ? out.rounds : [];
    if (!rows.length) return null;
    if (round === undefined || round === null) return rows[rows.length - 1];
    const want = Number(round);
    return rows.find(r => Number(r.round) === want) || rows.find(r => Number(r.round) === want - 1) || null;
  }
  /* صف السيرفر → شكل شاشة المشاهدة */
  function replayPayload(row, info) {
    if (!row) return null;
    info = info || {};
    const setup = row.setup || {};
    /* السيرفر بيبعت ids؛ بنحوّلها لاسم من بطاقة اللاعب أو من تشكيلة الموسم */
    const nameOf = ref => {
      const found = findPlayer(ref);
      if (found) return found.n;
      const club = S ? EN.myClub(S) : null;
      const squad = (club && club.squad) || [];
      const hit = squad.find(p => p && (p.id === ref || p.n === ref));
      return hit ? hit.n : String(ref || "");
    };
    let lineup = (Array.isArray(setup.lineup) ? setup.lineup : []).map(nameOf).filter(Boolean).slice(0, 11);
    let bench = (Array.isArray(setup.bench) ? setup.bench : []).map(nameOf).filter(Boolean).slice(0, 9);
    const ratings = {};
    lineup.concat(bench).forEach(name => {
      const season = S ? EN.playerOf(S, "me", name) : null;
      ratings[name] = season ? EN.effectiveRating(S, season) : ((findPlayer(name) || {}).r || 70);
    });
    const roundIndex = Math.max(0, Number(row.round) - 1);
    let myClub = info.myClub || "فريقي", oppClub = info.oppClub || "الخصم", mineHome = true;
    if (S && !info.myClub) {
      const me = EN.myClub(S);
      if (me) myClub = me.club;
      const pairs = EN.roundFixtures(S, roundIndex) || [];
      const pair = pairs.find(p => p[0] === "me" || p[1] === "me");
      if (pair) {
        mineHome = pair[0] === "me";
        const other = S.clubs.find(c => c.id === (mineHome ? pair[1] : pair[0]));
        if (other) oppClub = other.club;
      }
    }
    /* صفوف قديمة (قبل المحرك الجديد) بتيجي بـsetup = null، فالتشكيلة بتفضل فاضية
       والشاشة كانت بتقع على فريق من غير لاعبين. بنكمّل من موسم اللاعب المحلي. */
    let formation = setup.formation || "", coachName = setup.coach || "";
    if (!lineup.length && S) {
      const me = EN.myClub(S);
      if (me) {
        lineup = EN.myXI(S).slice(0, 11);
        bench = me.squad.map(p => p.n).filter(n => lineup.indexOf(n) < 0).slice(0, 9);
        formation = formation || me.formation || "";
        const mineCoach = realCoachFor(me.club, me.rating);
        coachName = coachName || (mineCoach && mineCoach.n) || "";
      }
    }
    lineup.concat(bench).forEach(name => {
      if (ratings[name]) return;
      const season = S ? EN.playerOf(S, "me", name) : null;
      ratings[name] = season ? EN.effectiveRating(S, season) : ((findPlayer(name) || {}).r || 70);
    });
    /* الأحداث: بس اللي الشاشة بتعرضهم (هدف/إنذار/طرد/تبديل). الأنواع التانية
       زي act/pen مكانت بتتعرض كأنها تبديل، فبنستبعدها. */
    const SHOWN_EVENT = { goal: 1, yellow: 1, red: 1, sub: 1 };
    const events = (Array.isArray(row.events) ? row.events : []).map(event => ({
      m: Number(event.m !== undefined ? event.m : event.minute) || 0,
      type: String(event.type || event.kind || ""),
      mine: event.mine !== undefined ? !!event.mine : (event.me !== undefined ? !!event.me : (event.side === "me" || event.side === "home")),
      who: event.who || event.player || "",
      for: event.for || event.in || null,
      assist: event.assist || null,
      own: !!event.own, pen: !!event.pen, second: !!event.second
    })).filter(event => event.m > 0 && SHOWN_EVENT[event.type]).sort((a, b) => a.m - b.m);
    const opp = row.opp || {};
    /* نفس الحكاية للخصم: صف قديم = opp فاضي، بنجيب تشكيلة الخصم من الموسم. */
    let oppNames = (Array.isArray(opp.names) ? opp.names : []).slice(0, 11);
    let oppFormation = opp.formation || "", oppCoachName = opp.coach || "";
    let oppAvg = Number(opp.avg || opp.clubRating) || 0;
    if (!oppNames.length && S) {
      const club = (S.clubs || []).find(c => c.club === oppClub);
      if (club) {
        oppNames = (club.xi || []).slice(0, 11);
        oppFormation = oppFormation || club.formation || "";
        const oppCoach = realCoachFor(club.club, Math.max(60, (club.rating || 70) - 8));
        oppCoachName = oppCoachName || (oppCoach && oppCoach.n) || "";
        if (!oppAvg) {
          const rs = oppNames.map(n => {
            const p = (club.squad || []).find(x => x.n === n);
            return p ? EN.effectiveRating(S, p) : (club.rating || 75);
          });
          oppAvg = rs.length ? Math.round(rs.reduce((a, b) => a + b, 0) / rs.length) : (club.rating || 75);
        }
      }
    }
    /* kickoff_at ممكن ييجي ISO string (الصفوف الجديدة) أو رقم بالملي/بالثواني. */
    const msOf = value => {
      const asNumber = Number(value);
      if (Number.isFinite(asNumber) && asNumber > 0) return asNumber < 1e12 ? asNumber * 1000 : asNumber;
      const parsed = Date.parse(String(value || ""));
      return Number.isFinite(parsed) ? parsed : 0;
    };
    /* مدة العرض: لو السيرفر باعت رقم صغير جدًا (زي 2696ms) الماتش بيعدّي في لمح
       البصر، فبنحطه في حدود معقولة للمشاهدة. */
    const kickoffMs = msOf(row.kickoff_at);
    const shownDuration = Math.min(180000, Math.max(30000, Number(row.duration_ms) || WATCH_MS));
    const myAvg = lineup.length ? Math.round(lineup.reduce((sum, n) => sum + (ratings[n] || 75), 0) / lineup.length) : 75;
    return {
      v: 1, kind: info.kind || "season", round: Number(row.round) || 0,
      seed: Number(row.seed) || 0,
      kickoff: kickoffMs,
      ended: msOf(row.ended_at),
      duration: shownDuration,
      /* صف من غير توقيت (الصفوف القديمة) = ماتش خلص خلاص: بنعرضه إعادة من الدقيقة ٠
         بدل ما نستخدم موعد الجولة الحالية ونقول «مشاهدة مباشر». */
      window: kickoffMs ? null : { mode: "replay", kickoff: 0, duration: shownDuration, minute: 0 },
      meHome: mineHome,
      me: {
        club: myClub, score: Number.isFinite(row.gf) ? row.gf : events.filter(e => e.type === "goal" && e.mine).length,
        formation: formation, lineup: lineup, bench: bench, ratings: ratings,
        coach: coachName, avg: myAvg
      },
      opp: {
        club: oppClub, score: Number.isFinite(row.ga) ? row.ga : events.filter(e => e.type === "goal" && !e.mine).length,
        formation: oppFormation, lineup: oppNames, coach: oppCoachName,
        avg: oppAvg || 75
      },
      events: events, motm: row.motm || null, setup: row.setup || null
    };
  }
  function watchServerMatch(payload, opts) {
    watchCachePut(watchKey(payload.round), payload);
    const base = opts || {};
    screenSeasonWatch(payload, {
      onEnd: base.onEnd || (() => refreshSeasonState(payload)),
      onExit: base.onExit || screenSeasonHub
    });
  }
  /* النتيجة اتسجلت على السيرفر وقت الجولة: بنجيب الحالة الجديدة بس */
  function refreshSeasonState(payload) {
    const srv = window.ggSeasonServer;
    const local = () => ({ gf: payload.me.score, ga: payload.opp.score, note: seasonNote() });
    if (!srv || typeof srv.boot !== "function" || !srv.ready()) return Promise.resolve(local());
    return srv.boot().then(function (res) {
      if (res && res.state) { S = res.state; EN.save(S); }
      return { gf: payload.me.score, ga: payload.opp.score, note: seasonNote() };
    }, function () { return local(); });
  }
  function seasonNote() {
    const row = S ? EN.myRow(S) : null;
    return (row ? "المركز " + row.pos + " · " + row.pts + " نقطة" : "") +
      (S && S.done ? " · الموسم خلص" : " · الجولة الجاية بتفتح " + EN.timeLabel(S ? S.openAt : 0));
  }

  function finishSeasonWatch(payload) {
    if (window.ggSeasonServer && window.ggSeasonServer.ready()) {
      return window.ggSeasonServer.finish({ setup: payload.setup }).then(function (out) {
        if (out && out.state) { S = out.state; EN.save(S); }
        const sme = out && Number.isFinite(out.gf) ? out.gf : payload.me.score;
        const sop = out && Number.isFinite(out.ga) ? out.ga : payload.opp.score;
        return { gf: sme, ga: sop, note: seasonNote() };
      }, function () {
        return { gf: payload.me.score, ga: payload.opp.score, note: "النتيجة مش اتسجلت على السيرفر — الجولة مش محسوبة", warn: true };
      });
    }
    EN.applyPostMatch(S, {
      starters: payload.me.lineup,
      reds: (payload.events || []).filter(e => e.type === "red" && e.mine).map(e => e.who)
    });
    EN.resolveRound(S, { gf: payload.me.score, ga: payload.opp.score });
    EN.save(S);
    return Promise.resolve({ gf: payload.me.score, ga: payload.opp.score, note: seasonNote() });
  }
  /* إعادة جولة قديمة: السيرفر الأول، وبعدين الكاش بتاع الجهاز */
  function openSeasonReplay(round) {
    const open = payload => watchServerMatch(payload, {
      onEnd: () => Promise.resolve({ gf: payload.me.score, ga: payload.opp.score, note: seasonNote() }),
      onExit: screenSeasonHub
    });
    fetchReplay("season", { round: Number(round) }).then(function (out) {
      const payload = replayPayload(pickRound(out, round));
      if (payload) return open(payload);
      const cached = watchCacheGet(watchKey(round));
      if (cached) return open(cached);
      toast("إعادة الماتش ده مش متاحة");
    }, function () {
      const cached = watchCacheGet(watchKey(round));
      if (cached) return open(cached);
      toast("إعادة الماتش ده محتاجة نت");
    });
  }

  /* شكل أحداث السيرفر: بنقبله زي ما هو، ومعاه الشكل القديم بتاع feed وضع المدرب */
  function normalizeWatch(raw) {
    if (!raw || typeof raw !== "object") return null;
    const sideOf = event => {
      if (event.mine !== undefined) return !!event.mine;
      const side = event.side || event.team || "";
      return side === "me" || side === "home" ? true : side === "opp" || side === "away" ? false : !!event.mine;
    };
    const events = (Array.isArray(raw.events) ? raw.events : []).map(event => ({
      m: Number(event.m !== undefined ? event.m : event.minute) || 0,
      type: String(event.type || event.kind || ""),
      mine: sideOf(event),
      who: event.who || event.player || "",
      for: event.for || event.in || null,
      assist: event.assist || null,
      own: !!event.own, pen: !!event.pen, second: !!event.second
    })).filter(event => event.m > 0 && event.type);
    const me = raw.me || {}, opp = raw.opp || {};
    const goals = side => events.filter(e => e.type === "goal" && !!e.mine === side).length;
    return {
      v: 1, kind: raw.kind || "season", round: Number(raw.round) || 0,
      kickoff: Number(raw.kickoff || raw.kickoff_at) || 0, duration: Number(raw.duration || raw.duration_ms) || WATCH_MS,
      meHome: raw.meHome !== false,
      me: {
        club: me.club || "", score: Number.isFinite(me.score) ? me.score : goals(true),
        formation: me.formation || "", lineup: me.lineup || [], bench: me.bench || [],
        ratings: me.ratings || {}, coach: me.coach || ""
      },
      opp: {
        club: opp.club || "", score: Number.isFinite(opp.score) ? opp.score : goals(false),
        formation: opp.formation || "", lineup: opp.lineup || [], coach: opp.coach || ""
      },
      events: events, motm: raw.motm || null, setup: raw.setup || null
    };
  }

  /* شاشة المشاهدة متاحة للبطولات كمان (05d-events.js) */
  window.ggSeasonWatch = {
    open: function (payload, opts) { return screenSeasonWatch(payload, opts || {}); },
    window: watchWindow,
    normalize: normalizeWatch,
    fromReplay: replayPayload,
    pickRound: pickRound,
    fetch: fetchReplay,
    build: localSeasonPayload,
    fromTeams: teamsPayload,
    stop: stopWatch
  };

  /* ================= لوبي الموسم الأونلاين =================
     أول شاشة في المود بقت شاشة الليجات: كام لاعب، مين واخد أنهي فريق، واللي لسه في الانتظار.
     الاسم بيظهر هنا بس — الموسم والجداول والخصوم ما بيعرفوش مين اللاعب ورا الفريق.
     اللاعب بياخد فريق من أندية الدوري، وبعدها فترة انتظار بيجهّز فيها (تشكيلة/سوق/تدريب)،
     ولو الأماكن فضلت فاضية بتتحول CPU عند القفل. والانسحاب بيتأكد الأول. */

  let LEAGUE_ROWS = null;      /* آخر قايمة لوبيهات من السيرفر */
  let LOBBY = null;            /* اللوبي المفتوح على الشاشة */
  let LOBBY_LEAGUE = null;

  const LOBBY_ERR = {
    no_session: "محتاج تسجّل دخول الأول",
    bad_lobby: "اللوبي مش موجود",
    no_club: "اختار فريق الأول",
    club_taken: "الفريق ده اتاخد — اختار غيره",
    already_in_lobby: "انت في لوبي تاني لنفس الدوري — انسحب منه الأول",
    lobby_full: "الليج اتملى",
    prep_over: "فترة الانتظار خلصت — استنى الجولة الجاية",
    lobby_closed: "اللوبي اتقفل والموسم بدأ",
    lobby_live: "الليج بدأ — مش ينفع تنسحب دلوقتي",
    not_seated: "انت مش في اللوبي",
    prep_running: "لسه في وقت انتظار — صاحب اللوبي بس يقفل بدري",
    lobby_league_mismatch: "اللوبي ده مش تابع للدوري اللي بتفتحه — اختار فريق من نفس دوري اللوبي",
    /* v80 */
    lobby_required: "لازم تختار فريقك من اللوبي الأول",
    club_not_yours: "الفريق ده مش بتاعك",
    join_club_taken: "الفريق ده حد تاني شايله",
    network: "النت قطع — جرّب تاني",
    timeout: "السيرفر اتأخر — جرّب تاني"
  };
  function lobbyErr(err) {
    const code = err && (err.code || err.message) ? String(err.code || err.message) : "";
    const key = code.split(":")[0].replace(/^join_|^leave_|^close_|^lobby_/, "");
    /* 401 أو جلسة مرفوضة: «سجّل دخولك تاني»، مش «جرّب تاني». */
    if (/not_signed_in|needs_relogin|token_rejected|invalid_jwt|jwt_expired|PGRST301|401/i.test(code)) {
      return "الجلسة انتهت — سجّل دخولك تاني";
    }
    return LOBBY_ERR[code] || LOBBY_ERR[key] || "حصلت مشكلة — جرّب تاني";
  }
  /* الجلسة انتهت والسيرفر رافض التوكن: بوكس واحد واضح بدل «جرّب تاني» اللي مش هينفع.
     «تسجيل الدخول» بيفتح دخول تاني بتاع اللعبة (إيميل + باسورد) والتقدم على الجهاز زي ما هو. */
  let AUTH_LOST_AT = 0;
  function showSessionLost() {
    if (document.querySelector("[data-ss-authlost]")) return;
    if (Date.now() - AUTH_LOST_AT < 8000) return;
    AUTH_LOST_AT = Date.now();
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.setAttribute("data-ss-authlost", "");
    sheet.innerHTML = '<div class="ss-sheet-in ss-confirm">' +
      '<b>الجلسة انتهت</b>' +
      '<p>محتاج تسجّل دخولك تاني عشان تكمّل. تقدمك على الجهاز زي ما هو.</p>' +
      '<div class="ss-confirm-btns">' +
      '<button type="button" class="ss-btn" data-login="1">تسجيل الدخول</button>' +
      '<button type="button" class="ss-btn ghost" data-close="1">بعدين</button>' +
      '</div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("[data-close]").onclick = function () { sheet.remove(); };
    sheet.querySelector("[data-login]").onclick = function () {
      sheet.remove();
      try {
        if (window.ggCloud && typeof window.ggCloud.relogin === "function") return window.ggCloud.relogin();
        if (window.ggCloud && typeof window.ggCloud.open === "function") return window.ggCloud.open();
      } catch (e) { }
    };
  }
  /* 07c بينادي الدالة دي أول ما أي نداء سيرفر يرجّع 401. */
  window.__ggSeasonAuthLost = showSessionLost;
  function serverReady() {
    return !!(window.ggSeasonServer && typeof window.ggSeasonServer.ready === "function" && window.ggSeasonServer.ready());
  }
  function mySeasonDone() {
    const local = EN.load();
    if (!local || !LOBBY) return false;
    return !!(local.done && local.leagueId === LOBBY.league);
  }

  /* ---------- شاشة الليجات ---------- */
  /* هيدر صفحة بعنوان في النص وزرار «رجوع» بتاع اللعبة (نفس .btn g sm) على الشمال.
     الـspacer بيخلي النص في نص الشاشة بالظبط مش جنب الزرار.
     sub اختياري: سطر صغير تحت العنوان (كود الدوري في شاشة اللوبي). */
  function pageHeader(title, sub) {
    return '<div class="hdr ss-hdr-center"><span class="ss-hdr-sp" aria-hidden="true"></span>' +
      '<div class="l"><span class="pos">' + esc2(title) + '</span>' + (sub || '') + '</div>' +
      '<button class="btn g sm" id="bk" type="button">رجوع</button></div>';
  }
  function screenSeasonLeagues() {
    if (typeof _origPush === "function") _origPush(screenSeasonLeagues);
    if (!serverReady()) {
      toast("لوبي الموسم للسجّلة بس — سجّل دخول وجرّب تاني");
      return navRedirect(screenSeasonPick);
    }
    /* صفحة عادية بتسكرول مع الصفحة: هيدر اللعبة القياسي (نفس زرار «رجوع» بتاع باقي الشاشات)،
       وتحته سطر واحد، وتحتهم البوكسات التلاتة. مفيش سكرول جوه الشاشة. */
    paint('<main class="ss ss-leagues">' +
      pageHeader("الليجات") +
      '<div class="ss-tabs" id="ssTabs">' + LEAGUE_TABS.map(function (t) {
        return '<button type="button" data-lgtab="' + t.key + '"' +
          (LEAGUES_TAB === t.key ? ' class="on"' : '') + '>' + t.label + '</button>';
      }).join("") + '</div>' +
      '<div class="ss-lg-code-row"><button type="button" class="ss-btn ghost" id="ssHaveCode">عندك كود دوري؟</button></div>' +
      '<div class="ss-lg-wrap" id="ssLeaguesBody"><p class="ss-empty">بنجيب الليجات…</p></div></main>',
      () => {
        el("bk").onclick = () => navBack(() => { if (typeof screenModes === "function") screenModes(); else screenSeasonPick(); });
        const haveCode = el("ssHaveCode");
        if (haveCode) haveCode.onclick = openJoinByCodeSheet;
        root().querySelectorAll("#ssTabs [data-lgtab]").forEach(function (b) {
          b.onclick = function () {
            if (LEAGUES_TAB === b.dataset.lgtab) return;
            LEAGUES_TAB = b.dataset.lgtab;
            paintTabs();
            paintLeagues();
          };
        });
      });
    window.ggSeasonServer.lobbies().then(function (res) {
      LEAGUE_ROWS = (res && res.lobbies) || [];
      /* الفتح الافتراضي: موسم اللوبي اللي بيلعب فيه (أو المستني) بدل «أحدث موسم». */
      if (!ACTIVE_INSTANCE) { const pref = preferredInstance(); if (pref) ACTIVE_INSTANCE = pref; }
      /* شاشة الليجات بقت هي مدخل الموسم: مفيش قفز تلقائي للهب، دوريي في تبويب
         «دورياتي» والدخول عليه من كارت الدوري نفسه. */
      paintLeagues();
    }, function (err) {
      const box = el("ssLeaguesBody");
      if (box) box.innerHTML = '<p class="ss-empty">' + esc2(lobbyErr(err)) + '</p>';
    });
  }
  /* تبويبات شاشة الليجات: دورياتي / في حالة انتظار / بتلعب حاليا / انشاء دوري. */
  const LEAGUE_TABS = [
    { key: "mine", label: "دورياتي" },
    { key: "wait", label: "في حالة انتظار" },
    { key: "live", label: "بتلعب حاليا" },
    { key: "open", label: "انشاء دوري" }
  ];
  let LEAGUES_TAB = "mine";
  function paintTabs() {
    root().querySelectorAll("#ssTabs [data-lgtab]").forEach(function (b) {
      if (b.dataset.lgtab === LEAGUES_TAB) b.classList.add("on");
      else b.classList.remove("on");
    });
  }
  function lobbyOfLeague(leagueId) {
    const rows = LEAGUE_ROWS || [];
    return rows.find(l => l.league === leagueId && l.status === "wait") ||
      rows.find(l => l.league === leagueId) || null;
  }
  /* اللوبي اللي اللاعب قاعد فيه فعلًا (أي دوري) — عشان ما يبقاش تايه ومش عارف ينسحب.
     السيرفر بيحط mine على اللوبي بتاعك؛ لو مبعتهاش (لوبي لسه في الانتظار) بنشوف
     كرسيك جوه نفس الصف، وبعدها اللوبي المحفوظ على الجهاز. */
  /* كل اللوبيهات اللي أنا فيها (مش واحد بس): mine من السيرفر، أو كرسيي في الصف،
     أو اللوبي المحفوظ على الجهاز. الشغّال الأول وبعده المستني. */
  function myLobbyRows() {
    const rows = LEAGUE_ROWS || [];
    const out = [];
    const seen = Object.create(null);
    const add = function (row) {
      if (!row || row.id == null) return;
      const key = String(row.id);
      if (seen[key]) return;
      seen[key] = 1;
      out.push(row);
    };
    rows.forEach(function (l) { if (l && l.mine) add(l); });
    rows.forEach(function (l) {
      try { if (EN.lobbyMine(l)) add(l); } catch (e) { }
    });
    let local = null;
    try { local = EN.load(); } catch (e) { local = null; }
    const want = local && local.lobbyId;
    if (want) add(rows.find(function (l) { return String(l.id) === String(want); }));
    /* الشغّال الأول، وبعده المستني، وبعده أي حالة تانية — مع الحفاظ على ترتيب السيرفر. */
    const rank = function (r) { return r.status === "live" ? 0 : (r.status === "wait" ? 1 : 2); };
    return out.map(function (r, i) { return { r: r, i: i }; })
      .sort(function (a, b) { return (rank(a.r) - rank(b.r)) || (a.i - b.i); })
      .map(function (x) { return x.r; });
  }
  function myLobbyRow() { return myLobbyRows()[0] || null; }
  /* instance الموسم اللي اللوبي ده بيتلعب فيه: السيرفر مابيربطش اللوبي بموسمه في
     lobby_list، فبناخده من الموسم المحفوظ على الجهاز (اللي فيه نفس lobbyId).
     مفيش حفظ محلي (لعب من جهاز تاني) → فاضي، ونسيب السيرفر يرجّع الافتراضي. */
  function localInstanceForLobby(lobbyId) {
    const want = String(lobbyId || "");
    if (!want) return "";
    const prefix = (EN.KEY || "gg_season_v1") + ":";
    try {
      const keys = Object.keys(localStorage).filter(function (k) { return k.indexOf(prefix) === 0; });
      for (let i = 0; i < keys.length; i++) {
        try {
          const st = JSON.parse(localStorage.getItem(keys[i]) || "null");
          if (st && String(st.lobbyId || "") === want) {
            return String(st.instanceId || st.instance || keys[i].slice(prefix.length));
          }
        } catch (e) { }
      }
    } catch (e) { }
    return "";
  }
  /* الموسم الافتراضي لما اللاعب يفتح: موسم اللوبي اللي بيلعب فيه دلوقتي، وبعده اللي
     مستني — مش «أحدث موسم» اللي السيرفر بيرجّعه لما مفيش instance. */
  function preferredInstance() {
    const rows = myLobbyRows();
    const live = rows.find(function (r) { return r.status === "live"; });
    const pick = live || rows.find(function (r) { return r.status === "wait"; });
    return pick ? localInstanceForLobby(pick.id) : "";
  }
  /* boot دايمًا بـinstance الموسم المعروض: من غيره السيرفر بيرجّع «أحدث موسم»،
     فالنداء ممكن يبدّل الموسم اللي اللاعب شايفه في نص الشاشة. */
  function bootShown() {
    let inst = ACTIVE_INSTANCE;
    if (!inst) { try { inst = EN.seasonInstance(S) || ""; } catch (e) { inst = ""; } }
    return window.ggSeasonServer.boot(inst || undefined);
  }
  function leagueLabel(id) {
    const l = EN.leagueById(id);
    return l ? (l.ar || l.name) : id;
  }
  /* كل دوري بيظهر في بوكس واحد بس: انتظار ← بتلعب ← لسه ما بدأش */
  /* «دورياتي»/«في حالة انتظار»/«بتلعب حاليًا» كلهم من عضويتي أنا: كرسيي في اللوبي
     أو lobbyId محفوظ على الجهاز (myLobbyRows). «انشاء دوري» بس هو اللي بيعرض كل
     الدوريات عشان تبدأ واحد. */
  function leagueGroups() {
    const out = { wait: [], live: [], open: [] };
    const mine = myLobbyRows();
    (EN.leagues() || []).forEach(function (l) {
      out.open.push({ league: l, row: lobbyOfLeague(l.id) || null, counts: null });
      const row = mine.find(function (r) { return String(r.league) === String(l.id); });
      if (!row) return;
      const it = { league: l, row: row, counts: EN.lobbyCounts(row) };
      if (row.status === "live") out.live.push(it);
      else out.wait.push(it);
    });
    return out;
  }
  /* وقت أول جولة: السيرفر هو اللي بيحدده (prepUntil). لو مش باعته بنقول «لسه»
     بدل ما نعرض عدّاد بوقت مخمّن. */
  /* مصدر واحد للعدّاد في كل الشاشات: openAt بتاع الجولة من السيرفر.
     كارت الدوري والهب ووضع اختيار الفريق كلهم بيقروا نفس الرقم ده. */
  function openAtOf(src) {
    return Number(src && (src.openAt || src.open_at)) || 0;
  }
  function prepUntilOf(row) {
    return openAtOf(row) || Number(row && (row.prepUntil || row.prep_until)) || 0;
  }
  function leagueCard(l, counts, badgeHTML, shareHTML) {
    /* الكارت بيعرض عدد الأندية بس. أرقام اللاعبين والأماكن بقت في شاشة الموسم. */
    const sub = l.clubs.length + " نادي";
    /* div بدل button: جوه الكارت فيه زرار مشاركة، وزرار جوه زرار مش صح في HTML */
    return '<div class="ss-pick ss-lg" role="button" tabindex="0" data-lg="' + esc2(l.id) + '">' +
      '<img class="ss-pick-logo" src="./assets/leagues/' + esc2(l.logo) + '.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()">' +
      '<span class="ss-pick-txt"><b>' + esc2(l.ar || l.name) + '</b>' +
      '<small>' + esc2(sub) + '</small></span>' +
      badgeHTML + (shareHTML || '') + '</div>';
  }
  /* كارت الدوري في الجريد: البادچ فوق يمين، وزرار المشاركة لو اللوبي في الانتظار. */
  function leagueCell(it, badgeHTML, shareHTML, extra) {
    return '<div class="ss-lg-cell">' + leagueCard(it.league, it.counts, badgeHTML, shareHTML || '') +
      (extra || '') + '</div>';
  }
  function paintLeagues() {
    const box = el("ssLeaguesBody");
    if (!box) return;
    stopTick();
    const g = leagueGroups();
    const now = Date.now();
    const waitBadge = function (it) {
      const until = prepUntilOf(it.row);
      if (!until) return '<span class="ss-lg-chip wait">لسه</span>';
      if (until <= now) return '<span class="ss-lg-chip wait ss-lg-clock">بيبدأ دلوقتي</span>';
      return '<span class="ss-lg-chip wait ss-lg-clock" data-until="' + until + '">' + EN.countdown(until - now) + '</span>';
    };
    const liveBadge = function (it) {
      const total = Math.max(0, (it.league.clubs.length || 1) - 1);
      const played = Math.max(0, Math.min(total, Number(it.row && it.row.round) || 0));
      return '<span class="ss-lg-chip live" title="عدّى ' + played + ' جولة من ' + total + '">' + played + '/' + total + '</span>';
    };
    const openBadge = function () { return '<span class="ss-lg-chip open">ابدأ</span>'; };
    /* أيقونة المشاركة على كل كارت دوري في كل التبويبات (كود الليج ثابت طول الموسم) */
    /* زرار الشير على كل كارت، حتى لو مفيش لوبي لسه: الضغط بيعمل اللوبي الأول
       (نفس اللي بيحصل لما تدوس على الكارت) وبعدها بيفتح شيت المشاركة. */
    const shareOf = function (it) {
      return '<button type="button" class="ss-lg-share" data-share="' + esc2(it.league.id) +
        '" aria-label="شارك الدوري" title="شارك الدوري">' + icon("share") + '</button>';
    };
    /* تبويب «دورياتي»: كل لوبيهاتي، كل واحد في بوكسه ومعاه «انسحاب». */
    if (LEAGUES_TAB === "mine") {
      const rows = myLobbyRows();
      if (!rows.length) {
        box.innerHTML = '<p class="ss-empty">انت مش في دوري لسه — من تبويب «انشاء دوري» تختار دوري وتاخد فريق.</p>';
        return;
      }
      const cells = rows.map(function (row) {
        const league = EN.leagueById(row.league) || { id: row.league, ar: row.league, name: row.league, clubs: [], logo: "" };
        const it = { league: league, row: row, counts: EN.lobbyCounts(row) };
        const badge = row.status === "live" ? liveBadge(it) : waitBadge(it);
        const out = '<button type="button" class="ss-btn danger ss-lg-out" data-out="' + esc2(row.id) + '">انسحاب</button>';
        return leagueCell(it, badge, shareOf(it), out);
      }).join("");
      box.innerHTML = '<div class="ss-lg-grid ss-lg-grid-1">' + cells + '</div>';
      wireLeagues();
      if (rows.some(function (r) { return r.status !== "live"; })) tickTimer = setInterval(tickLeagueClocks, 1000);
      return;
    }
    const items = LEAGUES_TAB === "wait" ? g.wait : (LEAGUES_TAB === "live" ? g.live : g.open);
    if (!items.length) {
      box.innerHTML = '<p class="ss-empty">' + (LEAGUES_TAB === "wait" ? "مفيش دوري بتاعك مستني لاعبين — ابدأ واحد من «انشاء دوري»"
        : LEAGUES_TAB === "live" ? "مفيش دوري بتاعك بيلعب دلوقتي"
        : "اختار دوري وابدأ واحد") + '</p>';
      return;
    }
    const badgeOf = LEAGUES_TAB === "wait" ? waitBadge : (LEAGUES_TAB === "live" ? liveBadge : openBadge);
    box.innerHTML = '<div class="ss-lg-grid">' + items.map(function (it) {
      return leagueCell(it, badgeOf(it), shareOf(it));
    }).join("") + '</div>';
    wireLeagues();
    if (LEAGUES_TAB === "wait") tickTimer = setInterval(tickLeagueClocks, 1000);
  }
  /* العدّاد التنازلي بيتحدّث كل ثانية، وبيقف لوحده لما مفيش وقت باقي */
  /* القايمة بتتغير على السيرفر مع ٩ بالليل: لما عدّاد يخلص والشاشة مفتوحة بنسحب
     الليجات تاني ونعيد الرسم، بدل ما تفضل على صورة قديمة. */
  let LEAGUES_REFRESHING = false;
  function refreshLeaguesData() {
    return window.ggSeasonServer.lobbies().then(function (res) {
      LEAGUE_ROWS = (res && res.lobbies) || [];
      return LEAGUE_ROWS;
    });
  }
  function tickLeagueClocks() {
    let running = false;
    let hitZero = false;
    root().querySelectorAll("[data-until]").forEach(function (n) {
      const until = Number(n.dataset.until) || 0;
      if (!until) return;
      const ms = until - Date.now();
      if (ms <= 0) { n.textContent = "بيبدأ دلوقتي"; n.dataset.until = "0"; hitZero = true; return; }
      running = true;
      n.textContent = EN.countdown(ms);
    });
    if (hitZero && !LEAGUES_REFRESHING) {
      LEAGUES_REFRESHING = true;
      setTimeout(function () {
        LEAGUES_REFRESHING = false;
        if (LEAGUES_TAB !== "mine" && LEAGUES_TAB !== "wait") return;
        refreshLeaguesData().then(paintLeagues, function () { });
      }, 1500);
    }
    if (!running) stopTick();
  }
  /* توحيد النص للبحث: حروف صغيرة، من غير تشكيل، وأ/إ/آ = ا، ى = ي، ة = ه. */
  function normSearch(value) {
    return String(value || "").toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/\s+/g, " ")
      .trim();
  }
  /* الانسحاب من الدوري من شاشة الليجات: بناخد id الليج من الصف نفسه، مش من LOBBY. */
  function withdrawLeague(id) {
    if (!id) return;
    /* نفس زرار الانسحاب ونفس النص: أرشفة الموسم + تسييب المقعد مع بعض. */
    return askWithdraw(id, function () {
      refreshLeaguesData().then(paintLeagues, paintLeagues);
    });
  }
  function wireLeagues() {
    root().querySelectorAll("[data-out]").forEach(function (b) {
      b.onclick = function (ev) { ev.stopPropagation(); withdrawLeague(b.dataset.out); };
    });
    root().querySelectorAll("[data-lg]").forEach(function (b) {
      const open = function (ev) {
        if (ev && ev.target && ev.target.closest && ev.target.closest("[data-share]")) return;
        openLeagueLobby(b.dataset.lg);
      };
      b.onclick = open;
      /* الكارت بقى div: لازم Enter/Space يفتحوا زي الزرار */
      b.onkeydown = function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); }
      };
    });
    root().querySelectorAll("[data-share]").forEach(function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        openShareSheet(b.dataset.share);
      };
    });
  }

  /* ---------- كود مشاركة الدوري ----------
     الكود عمود lobby.code الفريد من السيرفر — مفيش توليد محلي خالص.
     لو اللوبي لسه من غير كود، بنعرض «لسه» بدل كود مخترع. */
  function seasonCode(row) {
    return (row && row.code) ? String(row.code).toUpperCase() : "";
  }
  function fallbackCopy(v) {
    try {
      const ta = document.createElement("textarea");
      ta.value = v;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand && document.execCommand("copy");
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }
  function copyText(text) {
    const v = String(text || "");
    if (!v) return;
    const fallback = function () {
      toast(fallbackCopy(v) ? "اتنسخ ✓" : "مش قادر أنسخ — علّم على الكود بإيدك");
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(v).then(function () { toast("اتنسخ ✓"); }, fallback);
        return;
      }
    } catch (e) { }
    fallback();
  }

  /* شيت المشاركة: الكود + انسخ + ابعت لصاحبك من قايمة أصحابك */
  function openShareSheet(leagueId) {
    const row = lobbyOfLeague(leagueId);
    if (!row || row.id == null) return ensureLobbyThenShare(leagueId);
    paintShareSheet(leagueId, row);
  }
  /* مفيش لوبي للدوري ده لسه: بنعمل واحد الأول وبعدها بنشير — الزرار موجود على كل
     كارت، فلازم يبقى مفيد حتى قبل ما اللوبي يتعمل. */
  function ensureLobbyThenShare(leagueId) {
    if (!serverReady()) return toast("لوبي الموسم للسجّلة بس");
    toast("بنجهز اللوبي…");
    window.ggSeasonServer.openLobby(leagueId).then(function (res) {
      const id = res && res.id;
      if (!id) return toast("مش قادر أجهّز اللوبي دلوقتي");
      const show = function (row) {
        paintShareSheet(leagueId, row);
        try { paintLeagues(); } catch (e) { }
      };
      return window.ggSeasonServer.lobbies().then(function (out) {
        LEAGUE_ROWS = (out && out.lobbies) || [];
        show(lobbyOfLeague(leagueId) || { id: id, league: leagueId, status: "wait", code: (res && res.code) || "" });
      }, function () {
        show({ id: id, league: leagueId, status: "wait", code: (res && res.code) || "" });
      });
    }, function () { toast("مش قادر أجهّز اللوبي دلوقتي"); });
  }
  function paintShareSheet(leagueId, row) {
    const code = seasonCode(row);
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-share">' +
      '<div class="ss-share-head"><b>شارك الدوري</b>' +
      '<button type="button" class="ss-share-x" data-x="1" aria-label="اقفل">✕</button></div>' +
      '<p class="ss-share-lead">ابعت الكود لصاحبك، وأول ما يدخله بيلاقي نفس اللوبي ويختار فريقه.</p>' +
      '<div class="ss-share-code"><span dir="ltr">' + esc2(code) + '</span>' +
      '<button type="button" class="ss-btn ghost ss-share-copy" data-copy="1">انسخ الكود</button></div>' +
      '<div class="ss-share-title">ابعت لصاحبك</div>' +
      '<div class="ss-share-list" id="ssShareList"><p class="ss-empty">بنجيب أصحابك…</p></div>' +
      '</div>';
    document.body.appendChild(sheet);
    const close = function () { sheet.remove(); };
    sheet.onclick = function (ev) { if (ev.target === sheet) close(); };
    sheet.querySelector("[data-x]").onclick = close;
    sheet.querySelector("[data-copy]").onclick = function () { copyText(code); };
    const list = sheet.querySelector("#ssShareList");
    if (!window.ggSeasonServer || typeof window.ggSeasonServer.friends !== "function") {
      list.innerHTML = '<p class="ss-empty">مش قادر أجيب أصحابك دلوقتي.</p>';
      return;
    }
    window.ggSeasonServer.friends().then(function (rows) {
      const list2 = sheet.querySelector("#ssShareList");
      if (!list2) return;
      const friends = Array.isArray(rows) ? rows : [];
      if (!friends.length) {
        list2.innerHTML = '<p class="ss-empty">مفيش أصحاب لسه — ضيف أصحاب من شاشة الأصحاب، وبعدها ابعت الكود.</p>';
        return;
      }
      list2.innerHTML = friends.map(function (f) {
        return '<button type="button" class="ss-share-fr" data-inv="' + esc2(f.user_id) + '">' +
          '<span dir="ltr">@' + esc2(f.username || "friend") + '</span><em>ابعت</em></button>';
      }).join("");
      list2.querySelectorAll("[data-inv]").forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.sent === "1") return;
          const em = b.querySelector("em");
          b.dataset.sent = "1";
          if (em) em.textContent = "…";
          window.ggSeasonServer.sendInvite(b.dataset.inv, { code: code, league: leagueId, name: leagueLabel(leagueId) })
            .then(function () {
              if (em) em.textContent = "اتبعتت ✓";
              toast("اتبعتت الدعوة");
            }, function () {
              b.dataset.sent = "";
              if (em) em.textContent = "ابعت";
              toast("الرسالة مبعتتش — جرّب تاني");
            });
        };
      });
    }, function () {
      const list2 = sheet.querySelector("#ssShareList");
      if (list2) list2.innerHTML = '<p class="ss-empty">مش قادر أجيب أصحابك — جرّب تاني.</p>';
    });
  }

  /* «عندك كود؟»: خانة كتابة الكود في شاشة الليجات، وبعدها joinByCode.
     الشيت بيفضل مفتوح لحد ما الدخول ينجح: أي رفض بيظهر سطر أحمر جوّه الشيت،
     والزرار بياخد حالة error — مفيش قفل بالسكوت ومفيش رسالة بتطير في ٢ ثانية. */
  function openJoinByCodeSheet() {
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-confirm">' +
      '<b>عندك كود دوري؟</b>' +
      '<p>اكتب الكود اللي وصلك من صاحبك، وهتدخل نفس اللوبي وتختار فريقك.</p>' +
      '<input class="ss-cg-search ss-code-in" id="ssCodeIn" type="text" dir="ltr" autocomplete="off" ' +
      'spellcheck="false" placeholder="GG-E1234" aria-label="كود الدوري">' +
      '<p class="ss-code-err" id="ssCodeErr" role="alert" hidden></p>' +
      '<div class="ss-confirm-btns">' +
      '<button type="button" class="ss-btn" id="ssCodeGo">انضم</button>' +
      '<button type="button" class="ss-btn ghost" data-x="1">إلغاء</button>' +
      '</div></div>';
    document.body.appendChild(sheet);
    const input = sheet.querySelector("#ssCodeIn");
    const errBox = sheet.querySelector("#ssCodeErr");
    const goBtn = sheet.querySelector("#ssCodeGo");
    const close = function () { sheet.remove(); };
    const clearErr = function () {
      if (errBox) { errBox.hidden = true; errBox.textContent = ""; }
      if (goBtn) { delete goBtn.dataset.state; goBtn.textContent = "انضم"; }
      if (input) delete input.dataset.error;
    };
    const fail = function (msg) {
      if (goBtn) { goBtn.dataset.state = "error"; goBtn.textContent = "جرّب تاني"; goBtn.disabled = false; }
      if (input) input.dataset.error = "1";
      if (errBox) { errBox.textContent = String(msg || "حصلت مشكلة — جرّب تاني"); errBox.hidden = false; }
      try { buzz(40); } catch (e) { }
    };
    const go = function () {
      const v = String((input && input.value) || "").trim();
      if (!v) { if (input) input.focus(); return fail("اكتب كود الدوري الأول"); }
      clearErr();
      if (goBtn) { goBtn.dataset.state = "busy"; goBtn.textContent = "بيدوّر…"; goBtn.disabled = true; }
      joinByCode(v, { onError: fail, onDone: close });
    };
    sheet.onclick = function (ev) { if (ev.target === sheet) close(); };
    sheet.querySelector("[data-x]").onclick = close;
    goBtn.onclick = go;
    if (input) {
      input.oninput = clearErr;
      input.onkeydown = function (ev) { if (ev.key === "Enter") { ev.preventDefault(); go(); } };
      setTimeout(function () { try { input.focus(); } catch (e) { } }, 80);
    }
  }
  /* الدخول بكود من رسالة صاحبك: بندوّر على اللوبي صاحب الكود ونفتحه.
     القرار كله من رد السيرفر: قايمة اللوبيهات (lobby_list) وحالة اللوبي (lobby_state).
     مفيش لوبي بالكود في رد السيرفر = الكود غلط، مش تخمين من الشاشة.
     opts: { onError(msg), onDone() } — الشيت بيستقبل الخطأ جوّه بدل ما يقفل بالسكوت. */
  function joinByCode(code, opts) {
    const fail = function (msg) {
      if (opts && typeof opts.onError === "function") return opts.onError(msg);
      toast(msg);
    };
    const done = function () { if (opts && typeof opts.onDone === "function") opts.onDone(); };
    let want = String(code || "").trim().toUpperCase().replace(/\s+/g, "");
    if (want && want.indexOf("GG-") !== 0 && /^[A-Z]{1,2}[0-9A-Z]{4}$/.test(want)) want = "GG-" + want;
    if (!want) return fail("اكتب كود الدوري الأول");
    /* الموسم أونلاين بس: الضيف بيتعرض عليه التسجيل والشيت بيفضل مكانه. */
    if (!serverReady()) { fail("الموسم محتاج حساب — سجّل دخولك الأول"); return guestSeasonGate(); }
    window.ggSeasonServer.lobbies().then(function (res) {
      LEAGUE_ROWS = (res && res.lobbies) || [];
      const coded = LEAGUE_ROWS.filter(function (r) { return !!seasonCode(r); });
      const hits = coded.filter(function (r) { return seasonCode(r) === want; });
      if (!hits.length) {
        /* السيرفر لسه مابيبعتش أكواد (نسخة قديمة): بنقولها صريح بدل «الكود غلط» على الفاضي */
        if (!coded.length) return fail("مش قادر أتحقق من الكود دلوقتي — جرّب تاني بعد شوية");
        return fail("الكود غلط — مفيش دوري بالكود " + want);
      }
      const row = hits.find(function (r) { return r.status === "wait"; }) || hits[0];
      const counts = EN.lobbyCounts(row);
      LOBBY_LEAGUE = row.league;
      window.ggSeasonServer.lobbyState(row.id).then(function (st) {
        /* قاعد فيه خلاص؟ على موسمه على طول — شاشة اللوبي للاختيار بس.
           ده بيتشيك قبل «الليج امتلا»، لأن اللاعب اللي في الدوري أصلاً كان
           بياخد رسالة «الليج بدأ وامتلا» بدل ما يتفتحله موسمه. */
        if (EN.lobbyMine(st)) {
          LOBBY = st;
          toast("انت في الدوري ده أصلاً — فتحتلك موسمك فيه");
          done();
          return openMySeasonInLeague(row.league, function (opened) { if (!opened) screenSeasonLeagues(); });
        }
        if (counts.free <= 0) {
          fail(row.status === "wait" ? "الليج اتملى — الأماكن كلها اتاخدت" : "الليج بدأ وامتلا — مفيش مكان فاضي");
          return;
        }
        LOBBY = st;
        done();
        openPickHub(row.league);
      }, function (err) { fail(lobbyErr(err)); });
    }, function (err) { fail(lobbyErr(err)); });
  }

  /* ---------- فتح لوبي الدوري ---------- */
  /* عنده موسم في الدوري ده؟ بنفتحه بدل اختيار فريق. done(true) لو اتفتح. */
  function openMySeasonInLeague(leagueId, done) {
    const mine = function (list) {
      return (list || []).find(function (it) {
        return String(it.league || it.leagueId || "") === String(leagueId) && !it.done;
      }) || null;
    };
    const open = function (hit) {
      const inst = hit ? String(hit.instance || hit.instanceId || "") : "";
      if (!inst) return false;
      ACTIVE_INSTANCE = inst;
      HUB_NO_CLUB = null; HUB_ROUND = 0; HUB_READY_KEY = ""; SERVER_STATE = null; S = null;
      screenSeasonHub();
      return true;
    };
    /* موسمي المحفوظ على الجهاز لنفس الدوري: أسرع وأضمن من قايمة السيرفر،
       والقايمة ساعات بتكون قديمة (بعد ما يمضي العقد على طول مثلًا). */
    const openLocal = function () {
      let local = null;
      try { local = EN.load(); } catch (e) { local = null; }
      if (!local || local.done) return false;
      if (String(local.leagueId || "") !== String(leagueId)) return false;
      const inst = String((typeof EN.seasonInstance === "function" ? EN.seasonInstance(local) : "") ||
        local.instanceId || local.instance || "");
      if (!inst) return false;
      return open({ instance: inst });
    };
    if (open(mine(SEASONS))) return done(true);
    if (openLocal()) return done(true);
    if (!serverReady()) return done(false);
    return window.ggSeasonServer.boot().then(function (res) {
      SEASONS = (res && Array.isArray(res.seasons)) ? res.seasons : (SEASONS || []);
      done(open(mine(SEASONS)));
    }, function () { done(false); });
  }
  function openLeagueLobby(leagueId) {
    if (!serverReady()) return toast("لوبي الموسم للسجّلة بس");
    LOBBY_LEAGUE = leagueId;
    /* نفس القاعدة لو دخل من كارت الدوري: موسمي بدأ → فريقي على طول. */
    try {
      const local = EN.load();
      const liveRow = (LEAGUE_ROWS || []).find(function (r) { return r.league === leagueId && r.status === "live"; });
      if (liveRow && local && String(local.lobbyId) === String(liveRow.id)) { S = local; return screenSeasonHub(); }
    } catch (e) { }
    const known = lobbyOfLeague(leagueId);
    const load = id => window.ggSeasonServer.lobbyState(id).then(function (st) {
      LOBBY = st;
      /* لسه مختارش فريق: بنروح الهب في وضع اختيار الفريق (من غير فلوس ولا شريط سفلي). */
      const local = (function () { try { return EN.load(); } catch (e) { return null; } })();
      if (!EN.lobbyMine(st)) {
        /* مش قاعد في اللوبي ده: لو عنده موسم في نفس الدوري (جهاز جديد/مسح بيانات)،
           بنفتح موسمه هو بدل ما نعرض عليه «اختار فريق» ويبدأ من الأول بالسكوت. */
        return openMySeasonInLeague(leagueId, function (opened) {
          if (opened) return;
          return openPickHub(leagueId);
        });
      }
      /* قاعد في اللوبي ده (وقّع عقده) → موسمه على طول، مش شاشة اللوبي. */
      return openMySeasonInLeague(leagueId, function (opened) { if (!opened) screenSeasonLeagues(); });
    }, function (err) { toast(lobbyErr(err)); });
    if (known && known.id) return load(known.id);
    window.ggSeasonServer.openLobby(leagueId).then(function (res) {
      if (!res || !res.id) return toast("مش قادر أفتح اللوبي دلوقتي");
      return load(res.id);
    }, function (err) { toast(lobbyErr(err)); });
  }

  /* ---------- شاشة اللوبي ---------- */
  /* أسماء كراسي الـCPU للعرض: الكرسي بياخد نادي حقيقي من أندية الليج اللي لسه محدش
     خدها، وكل نادي مرة واحدة، عشان يبان زي أي فريق تاني بدل «CPU 4» ولوحة رمادية. */
  function cpuSeatNames(leagueId, seats) {
    const map = {};
    const used = {};
    (seats || []).forEach(function (s) { if (!s.cpu) used[String(s.club || "").toLowerCase()] = 1; });
    const spare = (typeof EN.leagueClubs === "function" ? EN.leagueClubs(leagueId) : [])
      .filter(function (c) { return !used[String(c.club).toLowerCase()]; });
    let i = 0;
    (seats || []).forEach(function (s) {
      if (!s.cpu) return;
      while (i < spare.length && used[String(spare[i].club).toLowerCase()]) i++;
      if (i >= spare.length) return;
      map[String(s.club)] = spare[i].club;
      used[String(spare[i].club).toLowerCase()] = 1;
      i++;
    });
    return map;
  }
  function seatShownClub(leagueId, seat) {
    if (!seat) return "";
    if (!seat.cpu) return seat.club;
    const map = cpuSeatNames(leagueId, EN.lobbyTable(LOBBY));
    return map[String(seat.club)] || seat.club;
  }

  /* ---------- وضع اختيار الفريق = شاشة الموسم نفسها ----------
     قرار طارق: مفيش شاشة لوبي/انتظار منفصلة خالص. لو اللاعب لسه مالوش فريق في
     الدوري، شاشة الموسم بتعرض الفرق المتاحة بتقييمها والعدّاد، وأول ما يمضي
     العقد نفس الشاشة بتبقى موسمه (screenSeasonHub). */
  function loadPickLobby(leagueId, done) {
    LOBBY_LEAGUE = leagueId;
    if (!serverReady()) return done();
    const take = function (id) {
      if (!id) return done();
      window.ggSeasonServer.lobbyState(id).then(function (st) { LOBBY = st; done(); }, function () { done(); });
    };
    const known = lobbyOfLeague(leagueId);
    if (known && known.id) return take(known.id);
    window.ggSeasonServer.openLobby(leagueId).then(function (res) { take(res && res.id); }, function () { done(); });
  }
  /* فتح شاشة الموسم على وضع اختيار الفريق للدوري ده. */
  function openPickHub(leagueId) {
    if (!leagueId) return screenSeasonLeagues();
    HUB_NO_CLUB = leagueId;
    HUB_ROUND = 0;
    HUB_READY_KEY = "";
    SERVER_STATE = null;
    if (LOBBY && String(LOBBY.league || "") !== String(leagueId)) LOBBY = null;
    loadLeagueView(leagueId);
    return screenSeasonHub();
  }
  function paintPickHub() {
    if (typeof _origPush === "function") _origPush(paintPickHub);
    const leagueId = HUB_NO_CLUB;
    const league = EN.leagueById(leagueId) || { ar: leagueId, name: leagueId, clubs: [] };
    const all = EN.leagueClubs(leagueId);
    const counts = LOBBY ? EN.lobbyCounts(LOBBY)
      : { seats: all.length, humans: 0, free: all.length, taken: 0 };
    const st = LOBBY ? EN.lobbyStatus(LOBBY, mySeasonDone()) : { key: "wait", label: "في الانتظار" };
    const left = LOBBY ? EN.lobbyPrepLeft(LOBBY) : 0;
    const seats = LOBBY ? (EN.lobbyTable(LOBBY) || []) : [];
    const byClub = {};
    seats.forEach(function (s) { byClub[String(s.club || "").toLowerCase()] = s; });
    /* الاسم العربي من قاموس اللعبة (data/gg-ar-names.js) — Everton و«إيفرتون» يوصلوا لنفس النادي. */
    const arOf = function (name) {
      try { return (typeof window.GGArName === "function") ? window.GGArName("club", name) : name; }
      catch (e) { return name; }
    };
    const grid = all.map(function (c) {
      const seat = byClub[String(c.club).toLowerCase()];
      const owner = seat ? (seat.cpu ? "فريق متاخد" : (String(seat.name || "").trim() || "لاعب")) : "";
      return '<button type="button" class="ss-cg' + (seat ? ' off' : '') + '"' +
        (seat ? ' disabled' : ' data-take="' + esc2(c.club) + '"') +
        ' data-s="' + esc2(normSearch(c.club) + "|" + normSearch(arOf(c.club))) + '">' +
        crest(c.club, 30) + '<b>' + esc2(c.club) + '</b>' +
        '<small>' + (seat ? esc2(owner) : 'متاح · تقييم ' + c.rating) + '</small></button>';
    }).join("");
    const hero = '<section class="ss-hero ss-lobby-hero">' +
      '<span class="ss-venue">' + esc2(league.ar || league.name) + ' · ' + counts.seats + ' مكان</span>' +
      '<div class="ss-vs"><div class="ss-vs-txt"><b>اختار فريقك</b>' +
      '<small>لسه مختارتش فريق في الدوري ده</small>' +
      (left > 0
        ? '<em class="ss-clock" id="ssPickClock">' + EN.countdown(left) + '</em>'
        : '<em class="ss-open">' + esc2(st.label) + '</em>') +
      '</div><span class="ss-lobby-badge ' + st.key + '">' + esc2(st.label) + '</span></div>' +
      '<div class="ss-lobby-stats ss-lobby-stats-2">' +
      '<span><b>' + counts.humans + '</b>عدد اللاعبين</span>' +
      '<span><b>' + counts.free + '</b>أماكن متاحة</span>' +
      '</div></section>';
    paint('<main class="ss ss-hub ss-hub-pick">' +
      '<header class="ss-top ss-top-hub">' +
      '<span class="ss-coins-sp" aria-hidden="true"></span>' +
      '<h1>' + esc2(league.ar || league.name) + '</h1>' +
      '<button class="btn g sm" id="ssBack" type="button">رجوع</button>' +
      '</header>' +
      '<div class="ss-hub-scroll">' + hero +
      '<section class="ss-box"><div class="ss-box-head"><b>فرق متاحة</b><span>' + counts.free + '</span></div>' +
      '<div class="ss-cg-head"><input type="search" class="ss-cg-search" id="ssPickSearch" autocomplete="off" ' +
      'placeholder="دوّر على فريق" aria-label="بحث عن فريق"></div>' +
      '<div class="ss-club-grid" id="ssPickGrid">' + grid + '</div>' +
      '<p class="ss-empty" id="ssPickNone" hidden>مفيش فريق بالاسم ده</p></section>' +
      '<section class="ss-box ss-tablebox"><div class="ss-box-head"><b>الجدول</b><button type="button" id="ssTableBtn">الكل</button></div>' +
      '<div class="ss-table">' + tableRows(5) + '</div></section>' +
      '<section class="ss-box ss-fixbox"><div class="ss-box-head ss-round-head">' +
      '<span class="ss-round-count" dir="ltr">' + roundsTotal() + '/' + shownRound() + '</span>' +
      '<button type="button" class="ss-round-pick" id="ssRoundPick" aria-haspopup="listbox">الجولة ' + shownRound() + ' <i>▾</i></button>' +
      '</div><div class="ss-fixlist">' + fixturesHTML(shownRound()) + '</div></section></div></main>',
      function () {
        el("ssBack").onclick = function () { HUB_NO_CLUB = null; return navBack(screenSeasonLeagues); };
        const tableBtn = el("ssTableBtn");
        if (tableBtn) tableBtn.onclick = screenSeasonTable;
        const roundPick = el("ssRoundPick");
        if (roundPick) roundPick.onclick = openRoundPicker;
        /* البحث بيفلتر الفرق وهو بيكتب (عربي أو إنجليزي)، والمتاخد بيفضل ظاهر زي ما هو. */
        const search = el("ssPickSearch");
        const none = el("ssPickNone");
        if (search) search.oninput = function () {
          const q = normSearch(search.value);
          let shown = 0;
          root().querySelectorAll("#ssPickGrid .ss-cg").forEach(function (b) {
            const hit = !q || String(b.dataset.s || "").indexOf(q) >= 0;
            b.hidden = !hit;
            if (hit) shown++;
          });
          if (none) none.hidden = shown > 0;
        };
        root().querySelectorAll("#ssPickGrid [data-take]").forEach(function (b) {
          b.onclick = function () { screenSeasonClubPreview(leagueId, b.dataset.take, { back: screenSeasonHub }); };
        });
        /* العدّاد هنا هو عدّاد أول جولة (openAt) — لما يوصل صفر بنسأل السيرفر. */
        const clock = el("ssPickClock");
        if (clock) tickTimer = setInterval(function () {
          const ms = EN.lobbyPrepLeft(LOBBY);
          if (ms > 0) { clock.textContent = EN.countdown(ms); return; }
          stopTick();
          if (LOBBY && LOBBY.id && serverReady()) {
            window.ggSeasonServer.lobbyState(LOBBY.id).then(function (n) { LOBBY = n; screenSeasonHub(); }, function () { });
          }
        }, 1000);
      });
  }

  /* أزرار «جهّز فريقك / انسحاب» كانوا هنا جوه بوكس العدّاد. طارق طلب:
     الانسحاب بقى زرار صغير أحمر في صف فريقه في جدول الليج، و«جهّز فريقك»
     بقى جوه شاشة تشكيلة فريقه (شوف screenSeasonClubPreview). */

  /* ---------- معاينة فريق ----------
     تشكيلة الفريق اللي اتضغط عليه على الملعب. لو السيرفر باعت تشكيلة صاحبها
     (xi + formation جوه lobby_state) بنعرضها هي، ولو لسه مش باعتها بنعرض تشكيلة
     النادي الأصلية من الكتالوج. الشاشة بتسأل السيرفر كل ١٥ ثانية وانت واقف عليها. */
  const PREVIEW_POLL_MS = 15000;
  let PV_TIMER = null;
  function stopPreviewPoll() {
    if (PV_TIMER) { clearInterval(PV_TIMER); PV_TIMER = null; }
  }
  function seatOf(clubName) {
    const want = String(clubName || "").toLowerCase();
    return (EN.lobbyTable(LOBBY) || []).find(function (s) {
      return String(s.club || "").toLowerCase() === want;
    }) || null;
  }
  function seatXI(seat) {
    if (!seat) return null;
    const xi = Array.isArray(seat.xi) ? seat.xi.filter(Boolean)
      : (Array.isArray(seat.starters) ? seat.starters.filter(Boolean) : null);
    return xi && xi.length ? xi : null;
  }
  /* خطة الكرسي بتيجي من السيرفر بأكتر من شكل حسب نسخة الدالة؛ ولو الحقل مش
     موجود خالص بنقول إنها «خطة النادي» بدل ما نعرض خطة اللاعب غلط. */
  function seatFormationOf(seat) {
    if (!seat) return "";
    const raw = seat.formation || seat.xiFormation || seat.xi_formation ||
      (seat.xiData && seat.xiData.formation) || (seat.data && seat.data.formation) || "";
    return String(raw || "").trim();
  }
  function sameClub(a, b) {
    return String(a || "").toLowerCase() === String(b || "").toLowerCase();
  }
  /* الضغط على لاعب في معاينة فريق تاني بيفتح بوكس «قدم سعر» بتاع سوق الموسم
     (نفس التفاوض). بنجيب معرّف العرض من عروض السوق اللي على السيرفر. */
  /* كليك على أي لاعب في أي نادي: بوكس بسعره، وتحته «تفاوض» (و«شراء» لو اللاعب معروض). */
  function openOfferForPlayer(name, club) {
    if (!name) return;
    if (!serverReady()) return toast("سجّل دخول عشان تفاوض على لاعب");
    const srv = window.ggSeasonServer;
    const none = function () { return null; };
    const jobs = [
      (typeof srv.listings === "function") ? srv.listings(name).then(function (o) { return o; }, none) : Promise.resolve(null),
      (typeof srv.playerQuote === "function") ? srv.playerQuote(name, club).then(function (o) { return o; }, none) : Promise.resolve(null)
    ];
    toast("بنجيب سعر " + name + "…");
    Promise.all(jobs).then(function (res) {
      const rows = (res[0] && Array.isArray(res[0].listings)) ? res[0].listings : [];
      if (rows.length) MARKET.transfer = rows;
      const hit = rows.map(listingOf).filter(Boolean).find(function (l) { return l.n === name; }) || null;
      const quote = (res[1] && res[1].quote) || null;
      if (!hit && !quote) return toast("مش عارفين سعر " + name + " دلوقتي");
      const rating = hit ? hit.r : (Number(quote.r) || 0);
      const price = hit ? hit.price : (Number(quote.fair) || 0);
      const overlay = document.createElement("div");
      overlay.className = "ss-sheet ss-sheet-center";
      overlay.innerHTML = '<div class="ss-sheet-box">' +
        '<div class="ss-sheet-head"><div class="ss-sheet-card">' + cardFor(name, club || "", rating) + '</div>' +
        '<b>' + esc2(name) + '</b><button type="button" data-x="1">✕</button></div>' +
        '<div class="ss-sheet-stats"><span>التقييم <b>' + rating + '</b></span>' +
        '<span>السعر <b>' + price + '</b></span>' +
        (hit ? '' : '<span>مداك <b>' + quote.min + '–' + quote.max + '</b></span>') + '</div>' +
        '<div class="ss-offer-btns">' +
        (hit ? '<button type="button" class="ss-btn" data-buy="1">شراء</button>' : '') +
        '<button type="button" class="ss-btn' + (hit ? ' ghost' : '') + '" data-neg="1">تفاوض</button>' +
        '</div></div>';
      document.body.appendChild(overlay);
      const close = function () { overlay.remove(); };
      overlay.onclick = function (ev) { if (ev.target === overlay) close(); };
      overlay.querySelector("[data-x]").onclick = close;
      const neg = overlay.querySelector("[data-neg]");
      if (neg) neg.onclick = function () {
        close();
        if (hit) return openNegotiateDialog(hit.id);
        openNegotiateDialog("", "", 0, { n: name, club: club || "", r: rating, price: price,
          min: quote.min, max: quote.max });
      };
      const buy = overlay.querySelector("[data-buy]");
      if (buy) buy.onclick = function () { close(); openBuyNowDialog(hit.id); };
    });
  }
  function wirePreviewCards(container, allowOffer, club) {
    if (!container || !allowOffer) return;
    container.querySelectorAll(".fc").forEach(function (card) {
      const sr = card.querySelector(".sr");
      const name = sr ? String(sr.textContent || "").trim() : "";
      if (!name) return;
      card.classList.add("ss-pv-card-tap");
      card.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        openOfferForPlayer(name, club);
      });
    });
  }

  function screenSeasonClubPreview(leagueId, clubName, opts) {
    if (typeof _origPush === "function") _origPush(() => screenSeasonClubPreview(leagueId, clubName, opts),
      "season-preview-" + leagueId + "-" + clubName);
    const league = EN.leagueById(leagueId) || { ar: leagueId, name: leagueId, clubs: [] };
    const seat = seatOf(clubName);
    /* كرسي الـCPU بيتعرض باسم نادي حقيقي (نفس اللي في صف اللوبي)، والتشكيلة
       والخطة بتتجاب لنفس النادي. */
    const shownClub = seat ? seatShownClub(leagueId, seat) : clubName;
    const liveXI = seatXI(seat);
    let formation = "", xi = [], squadNames = [], clubSquad = null;
    /* source: server = الخطة اللي صاحب الفريق باعتها، local = موسمي أنا على
       الجهاز، club = خطة النادي الأصلية من الكتالوج. */
    let formationSource = "server";
    if (liveXI) {
      formation = seatFormationOf(seat);
      xi = liveXI.slice();
      squadNames = Array.isArray(seat.squad) ? seat.squad.slice() : xi.slice();
    } else {
      /* مفيش تشكيلة من السيرفر: تشكيلة النادي الأصلية من الكتالوج */
      const tmp = EN.newSeason(leagueId, shownClub);
      const club = tmp ? tmp.clubs.find(function (c) { return c.id === "me"; }) : null;
      if (!club) { toast("مش قادر أجيب تشكيلة الفريق"); return openPickHub(leagueId); }
      /* كرسي معاه خطة من السيرفر بس لسه من غير xi: بنعرض خطته هو، مش خطة النادي. */
      const seatFormation = seatFormationOf(seat);
      formation = seatFormation || club.formation;
      formationSource = seatFormation ? "server" : "club";
      xi = club.xi.slice();
      squadNames = club.squad.map(function (p) { return p.n; });
      clubSquad = club.squad;
    }
    /* تقييمات المعاينة من كتالوج النادي اللي بيتعاين، مش من موسم اللاعب:
       لو اللاعب عنده نفس اللاعب في موسمه (تدريب/جاهزية/بيع وشراء)، رقمه الموسمي مش
       بتاع النادي ده. الأرقام دي بتتستخدم في OVR وفي كروت الملعب. */
    const ratingOfShown = function (name) {
      if (clubSquad) {
        const p = clubSquad.find(function (x) { return x.n === name; });
        if (p && Number(p.r)) return Number(p.r);
      }
      const card = (typeof findPlayer === "function") ? findPlayer(name) : null;
      if (card && Number(card.r)) return Number(card.r);
      return ratingOf(name);
    };
    if (!formation) {
      /* السيرفر مبعتش خطة الكرسي: لفريقي أنا باخد خطتي من موسمي المحلي (هي
         اللي اخترتها فعلاً)، ولأي فريق تاني بنعرض خطة النادي. */
      const local = EN.load();
      const mineSeat = EN.lobbyMine(LOBBY);
      const isMine = (mineSeat && sameClub(mineSeat.club, clubName)) ||
        (local && sameClub(local.myClub, clubName) && String(local.leagueId || "") === String(leagueId) &&
          (!LOBBY || !local.lobbyId || local.lobbyId === LOBBY.id));
      const lm = (isMine && local) ? EN.myClub(local) : null;
      if (lm && lm.formation) { formation = lm.formation; formationSource = "local"; }
    }
    if (!formation) {
      try { formation = (typeof clubFormation === "function") ? clubFormation(clubName) : "4-4-2"; }
      catch (e) { formation = "4-4-2"; }
      formationSource = "club";
    }
    const bench = squadNames.filter(function (n) { return xi.indexOf(n) < 0; }).slice(0, 12);
    const ratings = xi.map(function (n) { return ratingOfShown(n); }).filter(function (r) { return r > 0; });
    const ovr = ratings.length ? ratings.reduce(function (a, b) { return a + b; }, 0) / ratings.length : 0;
    const benchHTML = !bench.length ? '' : '<div class="ss-pv-bench">' +
      '<div class="ss-sq-bench-head"><b>الاحتياطي</b><span>' + bench.length + ' لاعب</span></div>' +
      '<div class="bench-grid">' + bench.map(function (n) {
        const player = (typeof findPlayer === "function") ? findPlayer(n) : null;
        return '<div class="bench-slot owned-slot">' + (player ? cardHTML(player, "bench-player-card") : '') + '</div>';
      }).join("") + '</div></div>';
    /* نفس ترتيب شاشة التشكيلة بالظبط: تقييم + شعار النادي فوق، سطر الدوري والخطة
       تحتهم، والملعب يبدأ على طول تحت السطر */
    const metaHTML = '<div class="squad-topline ss-pv-topline">' +
        '<span aria-hidden="true"></span>' +
        '<div class="squad-overall" title="تقييم التشكيلة"><b>' + (ovr ? ovr.toFixed(1) : "—") + '</b><span>OVR</span></div>' +
        '<span class="gg-ti-chip" aria-disabled="true">' + seasonCrest(shownClub, 22) +
          '<span class="gg-ti-chip-name">' + esc2(shownClub) + '</span></span>' +
      '</div>' +
      '<div class="squad-substrip ss-pv-strip">' +
        '<span class="ss-pv-chip">' + esc2(league.ar || league.name) + '</span>' +
        '<span class="ss-pv-chip">' + (formationSource === "club" ? 'خطة النادي' : 'الخطة') + ' · <i dir="ltr">' + esc2(formation) + '</i></span>' +
      '</div>';
    const pitch = (typeof squadPitchHTML === "function")
      ? squadPitchHTML({ formation: formation, starters: xi, bench: [] }, metaHTML)
      : seasonPitch(xi, formation, ratingOfShown, clubName);
    /* زرار العقد بيظهر بس لفريق فاضي وانت لسه مش مأخد فريق في الليج ده.
       «جهّز فريقك» اتشال من هنا بقرار طارق. */
    const canSign = !seat && !EN.lobbyMine(LOBBY);
    const mineSeat = EN.lobbyMine(LOBBY);
    const isMyClub = !!(mineSeat && mineSeat.club &&
      String(mineSeat.club).toLowerCase() === String(clubName || "").toLowerCase());
    const footHTML = canSign ? '<button type="button" class="ss-btn ss-pv-sign" id="ssPvSign">امضي العقد</button>' : '';
    paint('<div class="squad-screen ss-pv-screen">' +
      pageHeader(shownClub) +
      pitch + benchHTML + footHTML +
      '</div>', function () {
      el("bk").onclick = function () {
        return navBack(function () {
          if (opts && typeof opts.back === "function") return opts.back();
          openPickHub(leagueId);
        });
      };
      /* كروت اللاعبين قابلة للضغط في فرق غير فريقي: بوكس «قدم سعر». */
      try { wirePreviewCards(root().querySelector(".ss-pv-screen"), !isMyClub, shownClub); } catch (e) { }
      const sign = el("ssPvSign");
      if (sign) sign.onclick = function () { joinSeat(clubName); };
      try {
        if (typeof window.ggFitCoordCards === "function") {
          const fit = function () { try { window.ggFitCoordCards(root()); } catch (e) { } fitPreviewLayer(); };
          fit();
          requestAnimationFrame(fit);
          setTimeout(fit, 300);
        }
      } catch (e) { }
    });
    /* لايف: بنقارن تشكيلة الكرسي اللي على الشاشة بآخر رد من السيرفر */
    if (!serverReady() || !LOBBY || !LOBBY.id) return;
    const keyOf = function (st) {
      const s2 = (EN.lobbyTable(st) || []).find(function (s) {
        return String(s.club || "").toLowerCase() === String(clubName || "").toLowerCase();
      });
      const x = seatXI(s2);
      return x ? (x.join(",") + "|" + seatFormationOf(s2)) : "";
    };
    const startKey = keyOf(LOBBY);
    const tick = function () {
      if (document.hidden) return;
      window.ggSeasonServer.lobbyState(LOBBY.id).then(function (st) {
        LOBBY = st;
        if (keyOf(st) !== startKey) screenSeasonClubPreview(leagueId, clubName, opts);
      }, function () { });
    };
    /* أول تحديث على طول وقت الدخول (بعد الرجوع من «جهّز فريقك») بدل ما نستنى
       الپولينج ١٥ ثانية، وبعدها نفس الپولينج زي الأول. */
    setTimeout(tick, 0);
    PV_TIMER = setInterval(tick, PREVIEW_POLL_MS);
  }

  /* طبقة الكروت ممدودة على الملعب كله (inset:0)، فالصف الأول كان بيطلع فوق سطر
     المعلومات. بنزحزح الطبقة جوه المساحة اللي تحت السطر وبس، ونصغّرها لو لازم
     عشان آخر صف ما يتقطعش. */
  function fitPreviewLayer() {
    /* مساحة الملعب في المعاينة: الصف الأول ما يدخلش في سطر الدوري/الخطة،
       وآخر صف ما يدخلش في بوكس الاحتياطي. بنقيسهم من الشاشة نفسها. */
    const scr = root().querySelector(".ss-pv-screen");
    const anyPitch = scr && scr.querySelector(".squad-pitch");
    if (anyPitch) {
      const pr0 = anyPitch.getBoundingClientRect();
      const strip0 = scr.querySelector(".squad-substrip");
      const bench0 = scr.querySelector(".ss-pv-bench");
      if (strip0) {
        const stripBottom = strip0.getBoundingClientRect().bottom;
        let top = Math.round(stripBottom - pr0.top + 8);
        if (top > 0) {
          anyPitch.style.setProperty("--ss-pv-top", top + "px");
          /* الصف الأول ممكن يطلع فوق صفه (الكارت أطول من الصف): بنقيس التداخل
             الحقيقي ونزوّد الحشو بمقداره */
          for (let pass = 0; pass < 3; pass++) {
            const firsts = Array.prototype.map.call(anyPitch.querySelectorAll(".pitch-row:first-of-type .squad-slot, .coord-slot"),
              function (s) { return s.getBoundingClientRect().top; });
            if (!firsts.length) break;
            const over = Math.ceil(stripBottom + 6 - Math.min.apply(null, firsts));
            if (over <= 0) break;
            top += over;
            anyPitch.style.setProperty("--ss-pv-top", top + "px");
          }
        }
      }
      if (bench0) {
        const bottom = Math.round(pr0.bottom - bench0.getBoundingClientRect().top + 10);
        if (bottom > 0 && Math.abs((parseFloat(anyPitch.style.getPropertyValue("--ss-pv-bottom")) || 0) - bottom) > 1) anyPitch.style.setProperty("--ss-pv-bottom", bottom + "px");
      }
    }
    const pitch = root().querySelector(".squad-pitch.coord-pitch");
    if (!pitch) return;
    const layer = pitch.querySelector(".coord-layer");
    const strip = root().querySelector(".squad-substrip");
    if (!layer || !strip) return;
    layer.style.transform = "";
    const slots = Array.prototype.slice.call(pitch.querySelectorAll(".coord-slot"));
    if (slots.length < 2) return;
    const pitchBox = pitch.getBoundingClientRect();
    const padB = parseFloat(getComputedStyle(pitch).paddingBottom) || 0;
    const bandTop = strip.getBoundingClientRect().bottom + 4;
    const bandBottom = pitchBox.bottom - padB - 4;
    if (bandBottom - bandTop < 60) return;
    const rects = slots.map(function (sl) { return sl.getBoundingClientRect(); });
    const contentTop = Math.min.apply(null, rects.map(function (r) { return r.top; }));
    const contentBottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
    if (contentBottom - contentTop < 10) return;
    const scale = Math.min(1, (bandBottom - bandTop) / (contentBottom - contentTop));
    const pitchCenter = pitchBox.top + pitchBox.height / 2;
    const contentCenter = (contentTop + contentBottom) / 2;
    const bandCenter = (bandTop + bandBottom) / 2;
    const shift = (bandCenter - pitchCenter - scale * (contentCenter - pitchCenter)) / scale;
    layer.style.transformOrigin = "center center";
    layer.style.transform = "scale(" + scale.toFixed(3) + ") translateY(" + shift.toFixed(1) + "px)";
  }

  /* ---------- الانضمام لفريق ---------- */
  /* كل المواسم الشغالة للاعب (من قايمة السيرفر) — عشان التحذير يبقى بالأسامي. */
  function runningSeasons() {
    const out = [];
    const seen = {};
    (SEASONS || []).forEach(function (it) {
      if (!it || it.done) return;
      const inst = String(it.instance || it.instanceId || "");
      if (!inst || seen[inst]) return;
      seen[inst] = 1;
      out.push({ instance: inst, club: String(it.club || ""), league: String(it.league || it.leagueId || "") });
    });
    return out;
  }
  /* قبل ما يبدأ موسم تاني: تحذير واضح بأسامي المواسم الشغالة وتأكيد.
     بيرجع true لو كمّل على طول (مفيش مواسم تانية)، وfalse لو عرض التحذير. */
  function askBeforeAnotherSeason(club, onYes) {
    const others = runningSeasons().filter(function (it) {
      return String(it.league) !== String(LOBBY_LEAGUE || "");
    });
    if (!others.length) { onYes(); return true; }
    const listHTML = '<span class="ss-ms-list">' + others.map(function (it) {
      const lg = it.league ? leagueLabel(it.league) : "";
      return '<span class="ss-ms-item">' + esc2(it.club || "موسم") + (lg ? (' · ' + esc2(lg)) : "") + '</span>';
    }).join("") + '</span>';
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-confirm">' +
      '<b>عندك موسم شغال</b>' +
      '<p>المواسم الشغالة عندك:' + listHTML +
      'لو كملت هتاخد فريق في ' + esc2(leagueLabel(LOBBY_LEAGUE || "")) + ' كمان، والمواسم دي هتفضل شغالة.</p>' +
      '<div class="ss-confirm-btns">' +
      '<button type="button" class="ss-btn" data-yes="1">تمام، كمّل</button>' +
      '<button type="button" class="ss-btn ghost" data-no="1">خلاص لا</button>' +
      '</div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("[data-no]").onclick = function () { sheet.remove(); };
    sheet.querySelector("[data-yes]").onclick = function () { sheet.remove(); onYes(); };
    return false;
  }
  function joinSeat(club, retried, confirmed) {
    if (!LOBBY || !LOBBY.id) return;
    if (!confirmed) {
      /* تحذير قبل موسم تاني — والأسامي من قايمة المواسم الشغالة. */
      const went = askBeforeAnotherSeason(club, function () { joinSeat(club, retried, true); });
      if (!went) return;
    }
    /* الفريق اللي حد تاني شايله محجوز: مفيش عقد عليه. */
    const held = seatOf(club);
    if (held && !held.me) return toast("الفريق ده محجوز — اختار فريق تاني");
    /* حماية تانية: لو اللاعب مأخد فريق خلاص في اللوبي ده، مفيش عقد تاني */
    const seated = EN.lobbyMine(LOBBY);
    if (seated && seated.club) {
      toast("انت مأخد " + seated.club + " في الليج ده بالفعل");
      return openMySeasonInLeague(LOBBY_LEAGUE, function (opened) { if (!opened) screenSeasonLeagues(); });
    }
    window.ggSeasonServer.joinLobby(LOBBY.id, club).then(function (res) {
      /* الدالة بترجّع {ok:false, error:"..."} في حالات كتير بدل ما ترمي — من غير
         الفحص ده الرسالة كانت بتتبلع والشاشة تعيد رسم نفسها كأن مفيش حاجة حصلت. */
      if (res && res.ok === false) {
        const err = new Error(res.error || "join_failed");
        err.code = res.error || "";
        err.payload = res;
        throw err;
      }
      window.__lastJoin = res || {};
      /* v79: الانضمام بيفتح الموسم على طول ويرجّع started (state + season + instance
         + openAt). مفيش نداء start بعده — النداء هيرجع already:true من غير أرشفة. */
      const started = res && res.started;
      if (started && started.state) return { started: started };
      return window.ggSeasonServer.lobbyState(LOBBY.id);
    }).then(function (st) {
      if (st && st.started) {
        const started = st.started;
        const state = started.state;
        const inst = started.instance || (state && (state.instanceId || state.instance)) || "";
        if (inst) ACTIVE_INSTANCE = String(inst);
        S = state;
        EN.save(S);
        HUB_NO_CLUB = null;
        HUB_SYNC = "";
        SERVER_STATE = state;
        /* الهب يعرض الحالة اللي جت مع started على طول بدل ما يعيد السؤال. */
        HUB_READY_KEY = hubReadyKey();
        /* الموسم الجديد يبقى في قايمة المواسم على طول، عشان كارت الدوري في
           «دورياتي» يفتحه من غير ما نستنى boot تاني. */
        const sEntry = {
          instance: String(ACTIVE_INSTANCE || ""),
          league: String((state && (state.leagueId || state.league)) || LOBBY_LEAGUE || ""),
          club: String((state && state.myClub) || club || ""),
          round: Number((state && state.round) || 0),
          done: false
        };
        if (sEntry.instance) {
          SEASONS = [sEntry].concat((SEASONS || []).filter(function (it) {
            return String(it.instance || it.instanceId || "") !== sEntry.instance;
          }));
        }
        const late = window.__lastJoin && window.__lastJoin.late;
        const round = Number((state && state.round) || 0);
        toast(late ? ("دخلت الليج — بتبدأ من الجولة " + (round + 1)) : ("خدت " + club));
        /* الليجات تتحدث عشان الدوري يبان في «دورياتي» فورًا، وبعدها شاشة الموسم. */
        return window.ggSeasonServer.lobbies().then(function (res) {
          LEAGUE_ROWS = (res && res.lobbies) || [];
        }, function () { }).then(function () { return screenSeasonHub(); });
      }
      LOBBY = st;
      const late = window.__lastJoin && window.__lastJoin.late;
      const round = Number((window.__lastJoin && window.__lastJoin.round) || st.round || 0);
      /* الدخول المتأخر: بيكمّل من جولة الليج الحالية (الجولات اللي فاتت اتحسبت CPU على السيرفر) */
      toast(late ? ("دخلت الليج — بتبدأ من الجولة " + (round + 1)) : ("خدت " + club));
      /* مفيش started من السيرفر: مفيش موسم من غير لوبي — بنسأل تاني بدل ما نبدأ بالسكوت. */
      return askRetryJoin(club);
    }, function (err) {
      const code = String((err && (err.code || err.message)) || "");
      /* قاعد في لوبي تاني: بنعرضهوله بالاسم ونسحبه منه ونكمّل، بدل ما يتقفل */
      if (!retried && code.indexOf("already_in_lobby") >= 0) {
        return window.ggSeasonServer.lobbies().then(function (res) {
          LEAGUE_ROWS = (res && res.lobbies) || [];
          const row = myLobbyRow();
          if (!row) return joinSeat(club, true);
          return offerLeaveOldLobby(row, function () { joinSeat(club, true); });
        }, function () { showJoinError(err, club); });
      }
      showJoinError(err, club);
    });
  }
  /* رسالة واضحة لكل خطأ انضمام + «جرّب تاني»، بدل توست بيختفي وخلاص. */
  function joinErrTitle(err) {
    const code = String((err && (err.code || err.message)) || "").toLowerCase();
    if (code.indexOf("already_in_lobby") >= 0) return "انت في لوبي تاني";
    if (code.indexOf("club_taken") >= 0 || code.indexOf("join_club_taken") >= 0) return "الفريق ده حد تاني شايله";
    if (code.indexOf("lobby_required") >= 0) return "لازم تختار فريقك من اللوبي الأول";
    if (code.indexOf("not_seated") >= 0) return "إنت مش في اللوبي";
    if (code.indexOf("club_not_yours") >= 0) return "الفريق ده مش بتاعك";
    if (code.indexOf("lobby_full") >= 0) return "الليج اتملى";
    return "مش قادر تاخد الفريق";
  }
  function showJoinError(err, club) {
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-confirm">' +
      '<b>' + esc2(joinErrTitle(err)) + '</b>' +
      '<p>' + esc2(lobbyErr(err)) + '</p>' +
      '<div class="ss-confirm-btns">' +
      '<button type="button" class="ss-btn" data-retry="1">جرّب تاني</button>' +
      '<button type="button" class="ss-btn ghost" data-close="1">إلغاء</button>' +
      '</div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("[data-close]").onclick = function () { sheet.remove(); };
    sheet.querySelector("[data-retry]").onclick = function () {
      sheet.remove();
      joinSeat(club, true);
    };
  }
  /* شيت: انت في لوبي تاني — انسحب وكمّل */
  function offerLeaveOldLobby(row, after) {
    const mine = (row.table || []).find(s => s.me);
    const sheet = document.createElement("div");
    sheet.className = "ss-sheet";
    sheet.innerHTML = '<div class="ss-sheet-in ss-confirm">' +
      '<b>انت في لوبي تاني</b>' +
      '<p>انت في لوبي ' + esc2(leagueLabel(row.league)) + (mine ? ' بفريق ' + esc2(mine.club) : '') +
      '. تنسحب منه — وفريقك هناك هيتساب فاضي — وتاخد فريقك هنا؟</p>' +
      '<div class="ss-confirm-btns">' +
      '<button type="button" class="ss-btn danger" data-yes="1">انسحاب وكمّل</button>' +
      '<button type="button" class="ss-btn ghost" data-no="1">خلاص لا</button>' +
      '</div></div>';
    document.body.appendChild(sheet);
    sheet.onclick = function (ev) { if (ev.target === sheet) sheet.remove(); };
    sheet.querySelector("[data-no]").onclick = function () { sheet.remove(); };
    sheet.querySelector("[data-yes]").onclick = function () {
      sheet.remove();
      window.ggSeasonServer.leaveLobby(row.id).then(function () {
        toast("انسحبت من لوبي " + leagueLabel(row.league));
        if (after) after();
      }, function (err) { toast(lobbyErr(err)); });
    };
  }

  /* ---------- تجهيز الفريق (نفس شاشات الموسم) ---------- */
  /* ---------- بعد توقيع العقد ----------
     شاشة الموسم على طول: مفيش شاشة لوبي/انتظار بعد العقد خالص. بنحدّث الليجات
     الأول عشان الدوري يبان في «دورياتي» فورًا. */
  function afterSignScreen() {
    const refreshRows = function () {
      return window.ggSeasonServer.lobbies().then(function (res) {
        LEAGUE_ROWS = (res && res.lobbies) || [];
      }, function () { });
    };
    return refreshRows().then(function () { screenSeasonHub(); }, function () { screenSeasonHub(); });
  }
  /* مفيش موسم من غير لوبي: العقد هو اللي بيفتح الموسم. لو السيرفر لسه ما فتحش
     الموسم، بنسأل تاني (مرتين) وبعدها رسالة واضحة — مش بنبدأ موسم من بره اللوبي. */
  let JOIN_RETRY = 0;
  function askRetryJoin(club) {
    if (JOIN_RETRY >= 2) {
      JOIN_RETRY = 0;
      return startErrorSheet("الليج لسه بيفتح الموسم",
        "موسمك في الليج ده لسه ما اتفتحش على السيرفر. استنى شوية، وافتح الدوري تاني من «دورياتي».");
    }
    JOIN_RETRY++;
    toast("الليج لسه بيفتح الموسم — بنسأل تاني");
    setTimeout(function () { joinSeat(club, true); }, 1500);
  }
  /* ---------- واجهة للشاشات التانية ----------
     أي شاشة (زي معاينة فريق في جدول الترتيب) تقدر تفتح بوكس «قدم سعر» للاعب معروض:
     GGSeasonMarket.offerBox(playerName, clubName, price) → Promise<boolean>
     بترجع true لو البوكس فتح، وfalse لو اللاعب مش معروض أو الحساب مش متصل. */
  function offerBox(playerName, clubName, price) {
    const name = String(playerName || "");
    if (!name) return Promise.resolve(false);
    if (!serverReady()) { toast("سجّل دخول عشان تفاوض على لاعب"); return Promise.resolve(false); }
    if (!window.ggSeasonServer) return Promise.resolve(false);
    /* معروض أو لأ: نفس البوكس — سعره وتحته «تفاوض» (و«شراء» لو معروض) */
    openOfferForPlayer(name, String(clubName || ""));
    return Promise.resolve(true);
  }
  window.GGSeasonMarket = { offerBox: offerBox };

  window.ggSeason = {
    open: open, hub: screenSeasonHub, pick: screenSeasonPick, squad: screenSeasonSquad,
    leagues: screenSeasonLeagues, lobby: openPickHub, joinByCode: joinByCode,
    report: screenSeasonReport, market: screenSeasonMarket, training: screenSeasonTraining,
    scout: screenSeasonMarket, transfer: screenSeasonMarket, listings: screenSeasonMarket,
    news: screenSeasonNews, end: screenSeasonEnd, play: playSeasonMatch,
    art: '<svg viewBox="0 0 120 120" aria-hidden="true"><defs>' +
      '<linearGradient id="ssGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff6d8"/><stop offset="45%" stop-color="#ffd873"/><stop offset="100%" stop-color="#a9741a"/></linearGradient>' +
      '<linearGradient id="ssDeep" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#123d2a"/><stop offset="100%" stop-color="#04170f"/></linearGradient></defs>' +
      '<rect x="18" y="14" width="84" height="92" rx="18" fill="url(#ssGold)"/>' +
      '<rect x="24" y="20" width="72" height="80" rx="14" fill="url(#ssDeep)"/>' +
      '<g stroke="#ffd873" stroke-width="4" stroke-linecap="round" opacity=".9">' +
      '<path d="M34 40h52"/><path d="M34 58h52"/><path d="M34 76h30"/></g>' +
      '<circle cx="84" cy="76" r="11" fill="url(#ssGold)"/><path d="M84 70l3.6 2.4-1.4 4.2h-4.4L80.4 72.4z" fill="#04170f"/>' +
      '</svg>'
  };
})();
