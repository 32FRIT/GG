/* ================= مود الموسم · المحرك (js/07a-season-engine.js) =================
   منطق صافي من غير DOM: كتالوج الأندية الحقيقية من كتالوج اللاعبين، جدول الجولات،
   الترتيب، محاكاة نتايج باقي الأندية، الجاهزية والإيقاف، التدريب، سوق الموسم، الأخبار،
   والمكافآت. الشاشات كلها في 07b-season-ui.js.
   مفيش أي اعتماد على ملف تاني غير قراءة: window.GGMyLeagueEngine.catalog() للكتالوج،
   و formationRoleSlots() من 01-data.js لترتيب الخانات. */
(function () {
  "use strict";

  const KEY = "gg_season_v1";
  const ROUND_HOUR = 21;          /* الجولة بتفتح ٩ بالليل بتوقيت القاهرة */
  const cairoParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  });
  function cairoFields(timestamp) {
    return Object.fromEntries(cairoParts.formatToParts(timestamp).filter(p => p.type !== "literal")
      .map(p => [p.type, Number(p.value)]));
  }
  function fieldsAsUTC(p) {
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  function cairoAtNine(year, month, day) {
    const target = Date.UTC(year, month - 1, day, ROUND_HOUR);
    // The offset is taken at the date in question, including summer time.
    // 21:00 in Cairo is outside the clock's skipped/repeated hours.
    const adjust = stamp => stamp + target - fieldsAsUTC(cairoFields(stamp));
    return adjust(adjust(target));
  }
  const CLUB_COUNT = 10;          /* احتياطي لو الدوري أصغر من كده */
  const ROUNDS = 9;               /* احتياطي: عدد الجولات = عدد أندية الدوري - ١ */
  const START_BUDGET = 6000;
  const TRAIN_MAX = 3;            /* أقصى تقوية للاعب الواحد في الموسم */
  /* الكشافه والترانزيفر: الأرقام دي مشتركة بين اللعبة وبين دالة السيرفر `gg-season`
     (الملف ده بيتحمّل هناك زي ما بيتحمّل هنا)، فالحساب واحد بالحرف على الجهتين. */
  const SCOUT_FEE = 300;          /* رسوم الكشف الواحد، بتتخصم من ميزانية الموسم */
  const SCOUT_ROLLS = 3;          /* عدد الكشوفات في الجولة */
  const SCOUT_CARDS = 3;          /* كروت في الكشف الواحد */
  const SCOUT_MULT = [0.8, 1, 1.25];   /* مضاعف السعر: أحيانًا صفقة وأحيانًا غالية */
  const LIST_BAND_MIN = 50, LIST_BAND_MAX = 150;   /* سعر العرض من ٥٠٪ لـ١٥٠٪ من السعر العادل */
  const SQUAD_MAX = 20;
  const FORMATION_POOL = ["4-3-3", "4-2-3-1", "4-4-2", "3-4-3", "4-1-2-3"];

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const now = () => Date.now();

  function hashStr(text) {
    let h = 2166136261;
    const s = String(text);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function poisson(lambda, rand) {
    const L = Math.exp(-clamp(lambda, 0.08, 5.5));
    let k = 0, p = 1;
    do { k++; p *= rand(); } while (p > L && k < 10);
    return k - 1;
  }

  /* ---------- المجموعات: حارس / دفاع / وسط / هجوم ---------- */
  function groupOf(role) {
    const r = String(role || "").toUpperCase();
    if (r === "GK" || r === "G") return "G";
    if (/^(CB|LB|RB|LWB|RWB|SW|DF)$/.test(r)) return "D";
    if (/^(ST|CF|LW|RW|FW)$/.test(r)) return "F";
    return "M";
  }
  const GROUP_AR = { G: "حارس", D: "دفاع", M: "وسط", F: "هجوم" };

  /* ---------- الكتالوج ---------- */
  function leagues() {
    const EN = window.GGMyLeagueEngine;
    if (!EN || typeof EN.catalog !== "function") return [];
    try { return EN.catalog().filter(l => l.playable && l.clubs && l.clubs.length >= 6); }
    catch (e) { return []; }
  }
  function leagueById(id) {
    return leagues().find(l => l.id === id) || null;
  }
  function clubFormation(club) {
    return FORMATION_POOL[hashStr("form|" + club) % FORMATION_POOL.length];
  }
  function squadEntry(p) {
    /* alt: المراكز البديلة اللي البطاقة بتلعبها. قوائم الأندية بتخزن الاسم والمركز والتقييم بس،
       فبنكمّل من بطاقة اللاعب نفسها عشان اختيار التشكيلة يعرف يوظّف البديل في مركزه. */
    let role = p.role || "";
    let alt = Array.isArray(p.alt) ? p.alt : [];
    let rating = Number(p.r) || 0;
    if (!role || !alt.length || rating >= 90) {
      try {
        const card = seasonCardOf(p.n) || (typeof findPlayer === "function" ? findPlayer(p.n) : null);
        if (card) {
          if (!role && card.role) role = card.role;
          if (!alt.length && Array.isArray(card.alt)) alt = card.alt;
          /* تقييم قائمة الدوري ممكن يكون جاي من نسخة أعلى (أسطوري/سبيشيال)؛ في الموسم
             بنلعب ونعرض بكارت الجولد أو الأقل، فبناخد تقييمه. */
          if (rating >= 90 && Number(card.r)) rating = Number(card.r);
        }
      } catch (e) { }
    }
    alt = alt.filter(x => typeof x === "string").slice(0, 6);
    return { n: p.n, role: role, alt: alt, r: rating };
  }

  /* بعض أندية الكتالوج عندها أقل من ١١ كارت، والمحرك بيربط التشكيلة بمعرّفات الكروت، فمحتاج ١١
     لاعب حقيقي مش أسماء مخترعة. بنكمّل من لاعيبة الدوري نفسه اللي مش في الموسم، ولو مش كفاية
     من أي دوري تاني، بترتيب التقييم (والاسم للفصل عند التساوي) عشان التكميل يطلع نفسه كل مرة. */
  const FILL_SHAPE = { G: 1, D: 4, M: 4, F: 2 };
  /* ---------- كارت الموسم: جولد وأقل بس ----------
     الأعلى من جولد (إيليت ٩٠+، أيقونة era=L، سبيشيال/أسطوري) مش بيدخل الموسم.
     الجولد (٨٠–٨٩) والسيلفر والبرونز مسموحين. */
  function cardTierOf(src) {
    const s = src || {};
    const rarity = String(s.rarity || "").toLowerCase();
    if (s.era === "L" || s.isIcon === true) return 2;
    if (rarity === "special" || rarity === "icon" || rarity === "legendary" || rarity === "elite") return 2;
    if ((Number(s.r) || 0) >= 90) return 2;
    return 1;
  }
  /* كل كروت اللاعب في الكاتالوج بنفس الاسم (ممكن يكون عنده نسخة أسطوري/سبيشيال ونسخة جولد). */
  function cardsOfName(name) {
    const list = (typeof window !== "undefined" && window.GG_CUSTOM_PLAYERS) || [];
    const out = [];
    for (let i = 0; i < list.length; i++) { const c = list[i]; if (c && c.n === name) out.push(c); }
    return out;
  }
  /* كارت اللاعب في الموسم = الجولد أو الأقل. لو عنده أكتر من نسخة، بنختار المؤهلة للموسم
     (وأعلى تقييم بين المؤهلات)، مش أول نسخة في الكاتالوج. */
  function seasonCardOf(name) {
    if (!name) return null;
    const cards = cardsOfName(name);
    if (!cards.length) return null;
    let best = null, bestTier = 3;
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i], t = cardTierOf(c);
      if (t < bestTier || (t === bestTier && Number(c.r || 0) > Number((best && best.r) || 0))) { best = c; bestTier = t; }
    }
    return best;
  }
  /* هوية اللاعب في الموسم: اللعبة بتحسب pid لكل كارت (اسم العائلة + الاسم الأول + الجنسية)،
     فـ«LEO MESSI» و«Lionel Messi» نفس اللاعب. الموسم بيعتمد على الهوية دي عشان اللاعب
     يظهر مرة واحدة بس مهما كان في الكاتالوج أكتر من سطر بنفس اللاعب. */
  function personKeyOf(name) {
    let card = null;
    try { card = seasonCardOf(name); } catch (e) { card = null; }
    if (!card) { try { card = typeof findPlayer === "function" ? findPlayer(name) : null; } catch (e) { card = null; } }
    const norm = v => String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z\u0600-\u06ff\s]/g, " ").replace(/\s+/g, " ").trim();
    const words = norm((card && card.n) || name).split(" ").filter(Boolean);
    const surname = words.length ? words[words.length - 1] : "";
    const nat = norm(card && card.nat);
    /* «LEO MESSI» و«Lionel Messi» → messi|argentina، فبيتعاملوا كأنهم لاعب واحد في الموسم. */
    if (surname) return surname + "|" + nat;
    return norm((card && card.n) || name);
  }
  function cardRankOf(p) {
    let card = null;
    try { card = seasonCardOf(p && p.n) || ((p && p.n && typeof findPlayer === "function") ? findPlayer(p.n) : null); } catch (e) { card = null; }
    return cardTierOf(card || p);
  }
  function seasonEligible(p) { return !!p && cardRankOf(p) < 2; }

  function fillThinSquads(season) {
    if (!season || !Array.isArray(season.clubs)) return 0;
    const league = leagueById(season.leagueId);
    const inSeason = {};
    season.clubs.forEach(c => (c.squad || []).forEach(p => { if (p && p.n) inSeason[p.n] = 1; }));
    const pool = [];
    const add = (entry, same) => {
      if (!entry || !entry.n || inSeason[entry.n]) return;
      if (!seasonEligible(entry)) return;
      inSeason[entry.n] = 1;
      entry.same = !!same;
      pool.push(entry);
    };
    ((league && league.clubs) || []).forEach(c => (c.squad || []).forEach(p => add(squadEntry(p), true)));
    try {
      ((typeof window !== "undefined" && window.P) || []).forEach(p => add(squadEntry(p), false));
    } catch (e) { }
    let filled = 0;
    season.clubs.forEach(c => {
      if (!c || !Array.isArray(c.squad)) return;
      if (!Array.isArray(c.xi)) c.xi = [];
      const count = { G: 0, D: 0, M: 0, F: 0 };
      c.squad.forEach(p => {
        const g = (typeof POSITION_GROUP !== "undefined" && POSITION_GROUP[(p && p.role) || ""]) || "M";
        count[g] = (count[g] || 0) + 1;
      });
      const groupOf = p => (typeof POSITION_GROUP !== "undefined" && POSITION_GROUP[(p && p.role) || ""]) || "M";
      const target = (Number(c.rating) || 70) - 2;
      let guard = 0;
      while (c.squad.length < 11 && pool.length && guard++ < 40) {
        let cands = pool.filter(p => (count[groupOf(p)] || 0) < FILL_SHAPE[groupOf(p)]);
        if (!cands.length) cands = pool.slice();
        /* الأقرب لتقييم النادي، وبعدين من نفس الدوري، وبعدين الاسم: عشان التكميل ما يقوّيش
           النادي ولا يضعّفه، ويطلع نفسه على أي جهاز. */
        cands.sort((a, b) => Math.abs((Number(a.r) || 0) - target) - Math.abs((Number(b.r) || 0) - target)
          || (b.same ? 1 : 0) - (a.same ? 1 : 0) || String(a.n).localeCompare(String(b.n)));
        const pick = cands[0];
        pool.splice(pool.indexOf(pick), 1);
        count[groupOf(pick)] = (count[groupOf(pick)] || 0) + 1;
        c.squad.push(pick);
        if (season.cond && typeof season.cond === "object" && !(pick.n in season.cond)) season.cond[pick.n] = 100;
        filled++;
      }
      if (c.xi.length < 11) {
        const extra = c.squad.map(p => (p && p.n) || "").filter(n => n && c.xi.indexOf(n) < 0);
        c.xi = c.xi.concat(extra).slice(0, 11);
      }
    });
    return filled;
  }

  /* نفس خوارزمية زرار «أفضل تشكيلة» في شاشة «تشكيلتي» (js/05b-club.js):
     أعلى تقييم فعلي لكل خانة بـslotEffectiveRating (اللي المحاكي نفسه بيستخدمه)،
     وإسناد واحد-لواحد أمثل (Hungarian). نفس الترتيب بالحرف على نفس الفريق. */
  function maximumWeightAssignment(weights) {
    const rowCount = weights.length;
    if (!rowCount) return [];
    const candidateCount = Math.max(...weights.map(row => row.length));
    const columnCount = Math.max(rowCount, candidateCount);
    const rowPotential = Array(rowCount + 1).fill(0);
    const columnPotential = Array(columnCount + 1).fill(0);
    const matchedRow = Array(columnCount + 1).fill(0);
    const previousColumn = Array(columnCount + 1).fill(0);
    for (let row = 1; row <= rowCount; row++) {
      matchedRow[0] = row;
      let currentColumn = 0;
      const bestCost = Array(columnCount + 1).fill(Infinity);
      const visited = Array(columnCount + 1).fill(false);
      do {
        visited[currentColumn] = true;
        const currentRow = matchedRow[currentColumn];
        let delta = Infinity;
        let nextColumn = 0;
        for (let column = 1; column <= columnCount; column++) {
          if (visited[column]) continue;
          const weight = column <= candidateCount ? (weights[currentRow - 1][column - 1] || 0) : 0;
          const cost = 100 - weight - rowPotential[currentRow] - columnPotential[column];
          if (cost < bestCost[column]) { bestCost[column] = cost; previousColumn[column] = currentColumn; }
          if (bestCost[column] < delta) { delta = bestCost[column]; nextColumn = column; }
        }
        for (let column = 0; column <= columnCount; column++) {
          if (visited[column]) { rowPotential[matchedRow[column]] += delta; columnPotential[column] -= delta; }
          else bestCost[column] -= delta;
        }
        currentColumn = nextColumn;
      } while (matchedRow[currentColumn] !== 0);
      do {
        const nextColumn = previousColumn[currentColumn];
        matchedRow[currentColumn] = matchedRow[nextColumn];
        currentColumn = nextColumn;
      } while (currentColumn !== 0);
    }
    const assignment = Array(rowCount).fill(-1);
    for (let column = 1; column <= candidateCount; column++) {
      if (matchedRow[column]) assignment[matchedRow[column] - 1] = column - 1;
    }
    return assignment;
  }
  function pickXI(squad, formationId, season) {
    let roles = [], groups = [];
    try { roles = formationRoleSlots(formationId) || []; groups = formationSlots(formationId) || []; } catch (e) { roles = []; groups = []; }
    if (!roles.length) roles = ["GK", "LB", "CB", "CB", "RB", "CM", "CM", "CM", "LW", "ST", "RW"];
    /* اسم واحد مرة واحدة: بعض قوائم الأندية فيها نفس اللاعب مكرر بتقييمين، والتكرار بيمنع
       ملء الخانات. بنسيب أعلى تقييم. */
    const byName = {};
    (squad || []).forEach(p => {
      if (!p || !p.n) return;
      const k = personKeyOf(p.n);
      const prev = byName[k];
      if (!prev || Number(p.r) > Number(prev.r)) byName[k] = p;
    });
    const pool = Object.keys(byName).map(n => byName[n]);
    if (!pool.length) return [];
    /* الاختيار بالتقييم الفعلي (تقوية التدريب + جزاء الجاهزية) زي ما المحاكي بيلعب
       بيه، مش بالرقم الأصلي: بنمرّر نسخة من اللاعب بتقييمها الفعلي وملاءمة المركز
       بتتحسب زي ما هي. من غير تقوية ولا جزاء النسخة بتفضل هي نفس اللاعب. */
    let seasonNow = season || null;
    if (!seasonNow) { try { seasonNow = load(); } catch (e) { seasonNow = null; } }
    const ratedPool = pool.map(p => {
      let eff = Number(p.r) || 0;
      if (seasonNow) { try { eff = effectiveRating(seasonNow, p); } catch (e) { eff = Number(p.r) || 0; } }
      return (isFinite(eff) && eff !== Number(p.r)) ? Object.assign({}, p, { r: eff }) : p;
    });
    const score = (player, role, group) => {
      try {
        if (typeof slotEffectiveRating === "function") {
          const value = slotEffectiveRating(player, role, group);
          if (typeof value === "number" && isFinite(value)) return value;
        }
      } catch (e) { }
      if (player.role === role) return Number(player.r) || 0;
      if (Array.isArray(player.alt) && player.alt.indexOf(role) >= 0) return (Number(player.r) || 0) - 2;
      return (Number(player.r) || 0) - 8;
    };
    const weights = roles.map((role, index) => ratedPool.map(p => score(p, role, groups[index])));
    const assignment = maximumWeightAssignment(weights);
    const out = [];
    assignment.forEach(candidateIndex => {
      if (candidateIndex < 0 || !ratedPool[candidateIndex]) return;
      out.push(ratedPool[candidateIndex].n);
    });
    return out;
  }
  /* ---------- الجدولات: طريقة الدايرة ---------- */
  function fixturesFor(ids) {
    const teams = ids.slice();
    /* عدد أندية فردي: BYE بينحط في مكان مش قصاد نادي اللاعب، عشان ماياخدش راحة أول جولة */
    if (teams.length % 2) teams.splice(1, 0, "BYE");
    const n = teams.length, rounds = [];
    let order = teams.slice();
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) {
        const a = order[i], b = order[n - 1 - i];
        if (a !== "BYE" && b !== "BYE") pairs.push(r % 2 ? [b, a] : [a, b]);
      }
      rounds.push(pairs);
      order = [order[0]].concat(order.slice(-1), order.slice(1, -1));
    }
    return rounds;
  }
  function roundsOf(season) {
    const n = season && season.fixtures ? season.fixtures.length : 0;
    return n || ROUNDS;
  }
  function blankRow() { return { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; }

  /* ---------- بداية الموسم ---------- */
  function newSeason(leagueId, clubName, seed) {
    const league = leagueById(leagueId);
    if (!league) return null;
    const all = league.clubs.slice();
    const mine = all.find(c => c.club === clubName);
    if (!mine) return null;
    /* كل أندية الدوري بتلعب الموسم — الجدول بيبقى جدول الدوري كامل،
       وعدد الجولات بيتحسب من عدد الأندية (دوري من ٢١ نادي = ٢٠ جولة). */
    const picked = all.filter(c => c.club !== clubName)
      .sort((a, b) => b.rating - a.rating);
    const clubs = [{ id: "me", club: mine.club, rating: mine.rating, mine: true }]
      .concat(picked.map((c, i) => ({ id: "c" + (i + 1), club: c.club, rating: c.rating })));
    const squadByName = {};
    all.forEach(c => { squadByName[c.club] = c.squad; });
    /* كل لاعب مرة واحدة بس جوه الموسم: لو اسمه اتاخد لنادي قبل كده بيتشال من التاني. */
    const usedNames = Object.create(null);
    clubs.forEach(c => {
      /* كل لاعب كارتة أعلى من جولد بيتشال من الموسم، والفراغ بيتكمّل من جولد بنفس المركز. */
      const squad = (squadByName[c.club] || []).filter(seasonEligible).filter(function (p) {
        const k = personKeyOf(p && p.n);
        if (!k || usedNames[k]) return false;
        usedNames[k] = 1;
        return true;
      }).map(squadEntry);
      c.formation = clubFormation(c.club);
      c.squad = squad;
      /* موسم جديد: مفيش تقوية ولا جزاء لسه، فالتقييم الفعلي = الأصلي. بنمرّر موسم
         فاضي بدل ما pickXI يقرا الموسم القديم المحفوظ. */
      c.xi = pickXI(squad, c.formation, { boosts: {}, cond: {} });
    });
    const season = {
      v: 1,
      /* البذرة ثابتة لكل (دوري + نادي): نفس الموسم لازم يطلع نفس النتايج على أي جهاز. */
      seed: Number.isFinite(seed) ? seed : (hashStr("season|" + league.id + "|" + clubName) >>> 0),
      leagueId: league.id, leagueName: league.ar || league.name, leagueLogo: league.logo,
      myClub: mine.club, round: 0, done: false,
      clubs: clubs,
      fixtures: fixturesFor(clubs.map(c => c.id)),
      rows: {}, history: [], news: [], cond: {}, boosts: {}, bans: {},
      budget: START_BUDGET, trainedOn: null, trainedAt: null,
      openAt: now(), startedAt: now(), rewards: null
    };
    clubs.forEach(c => { season.rows[c.id] = blankRow(); });
    clubs.forEach(c => c.squad.forEach(p => { season.cond[p.n] = 100; }));
    /* أندية الكتالوج الناقصة بتتكمّل من لاعيبة حقيقية عشان المحرك يقبل تشكيلتها */
    try { fillThinSquads(season); } catch (e) { }
    newsPush(season, "start", "بدأ الموسم مع " + mine.club + " في " + (league.ar || league.name));
    newsPush(season, "round", roundKickoffText(season, 1), 1);
    return season;
  }

  /* ---------- قراءة/حفظ ---------- */
  /* كل موسم (instance) ليه مفتاحه: لاعب عنده موسمين في نفس الدوري مايدوسوش على بعض.
     المفتاح القديم KEY بيفضل للموسم الواحد (توافق مع النسخ اللي قبله)،
     وKEY_ACTIVE بيفتكر أي موسم كان مفتوح آخر مرة. */
  const KEY_ACTIVE = "gg_season_active_v1";
  function seasonInstance(season) {
    if (!season) return "";
    const id = season.instanceId || season.instance;
    return id ? String(id) : "";
  }
  function instanceKey(id) { return KEY + ":" + String(id); }
  function activeInstance() { try { return String(localStorage.getItem(KEY_ACTIVE) || ""); } catch (e) { return ""; } }
  function load(instance) {
    try {
      const want = instance ? String(instance) : activeInstance();
      if (want) {
        const raw = localStorage.getItem(instanceKey(want));
        if (raw) {
          const data = JSON.parse(raw);
          if (data && data.v === 1) {
            try { fillThinSquads(data); } catch (e) { }
            return data;
          }
        }
      }
      /* مفيش نسخة للـinstance ده (أول مرة بعد التحديث): الموسم القديم لو بتاعه */
      const legacy = localStorage.getItem(KEY);
      if (!legacy) return null;
      const data = JSON.parse(legacy);
      if (!data || data.v !== 1) return null;
      const own = seasonInstance(data);
      if (want && own && own !== want) return null;
      /* مواسم اتبنت قبل التكميل: بنكمّل أي نادي تشكيلته أقل من ١١ من لاعيبة حقيقية. */
      try { fillThinSquads(data); } catch (e) { }
      return data;
    } catch (e) { return null; }
  }
  function save(season) {
    try {
      const id = seasonInstance(season);
      if (!id) { localStorage.setItem(KEY, JSON.stringify(season)); return true; }
      localStorage.setItem(instanceKey(id), JSON.stringify(season));
      localStorage.setItem(KEY_ACTIVE, id);
      return true;
    } catch (e) { return false; }
  }
  function clear(instance) {
    try {
      const id = instance ? String(instance) : activeInstance();
      if (id) localStorage.removeItem(instanceKey(id));
      localStorage.removeItem(KEY);
      localStorage.removeItem(KEY_ACTIVE);
    } catch (e) { }
  }

  /* ---------- الأخبار ---------- */
  function newsPush(season, icon, text, round) {
    const item = { t: now(), icon: icon || "•", text: text };
    if (Number(round) > 0) item.round = Number(round);
    season.news = (season.news || []).concat([item]).slice(-40);
    season.unread = Math.min(99, (Number(season.unread) || 0) + 1);
  }
  function markNewsRead(season) { season.unread = 0; }

  /* ---------- الترتيب ---------- */
  function table(season) {
    const rows = season.clubs.map(c => {
      const r = season.rows[c.id] || blankRow();
      return {
        id: c.id, club: c.club, rating: c.rating, isMe: !!c.mine,
        p: r.p, w: r.w, d: r.d, l: r.l, gf: r.gf, ga: r.ga, gd: r.gf - r.ga, pts: r.pts
      };
    });
    rows.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.club.localeCompare(b.club));
    rows.forEach((r, i) => { r.pos = i + 1; });
    return rows;
  }
  function myRow(season) { return table(season).find(r => r.isMe); }

  /* ---------- الجولة الحالية ---------- */
  function roundFixtures(season, round) {
    return (season.fixtures || [])[round || 0] || [];
  }
  function myMatch(season) {
    if (season.done) return null;
    const pairs = roundFixtures(season, season.round);
    const pair = pairs.find(p => p[0] === "me" || p[1] === "me");
    if (!pair) return null;
    const homeId = pair[0], awayId = pair[1];
    const clubOf = id => season.clubs.find(c => c.id === id);
    return { homeId, awayId, home: clubOf(homeId), away: clubOf(awayId), opp: clubOf(homeId === "me" ? awayId : homeId), mineHome: homeId === "me" };
  }
  function nextOpenAt(from) {
    const stamp = Number(from) || now();
    const d = cairoFields(stamp);
    const target = cairoAtNine(d.year, d.month, d.day);
    return target > stamp ? target : cairoAtNine(d.year, d.month, d.day + 1);
  }
  function roundOpen(season, at) { return (Number(season.openAt) || 0) <= (at || now()); }

  /* ---------- الجاهزية والإيقاف ---------- */
  function condOf(season, name) {
    const v = season.cond && season.cond[name];
    return Number.isFinite(v) ? v : 100;
  }
  /* جزاء الجاهزية بنفس صيغة السيرفر بالحرف: التقييم كله (الأساسي + التقوية) بيتضرب في
     (0.80 + 0.20 × الجاهزية/100) — جاهزية ١٠٠ = مفيش خصم، ٥٠ = ١٠٪، ٢٥ = ١٥٪.
     condPenalty بترجّع نسبة الخصم (٠ لـ٠.٢) عشان الصيغة تفضل في مكان واحد. */
  function condPenalty(value) {
    const cond = clamp(Number.isFinite(Number(value)) ? Number(value) : 100, 0, 100);
    return 0.20 * (100 - cond) / 100;
  }
  function boostOf(season, name) { return Number((season.boosts || {})[name]) || 0; }
  function banOf(season, name) { return Number((season.bans || {})[name]) || 0; }
  /* التقييم اللي بيلعب بيه اللاعب فعلًا: (الأساسي + التقوية) × معامل الجاهزية */
  function effectiveRating(season, player) {
    const raw = (Number(player.r) || 0) + boostOf(season, player.n);
    return clamp(Math.round(raw * (1 - condPenalty(condOf(season, player.n)))), 30, 99);
  }
  function squadOf(season, clubId) {
    const c = season.clubs.find(x => x.id === clubId);
    return c ? c.squad : [];
  }
  function playerOf(season, clubId, name) {
    return squadOf(season, clubId).find(p => p.n === name) || null;
  }
  function myXI(season) {
    const c = season.clubs.find(x => x.id === "me");
    return (c && c.xi) ? c.xi.slice() : [];
  }
  function setMyXI(season, xi) {
    const c = season.clubs.find(x => x.id === "me");
    if (c) c.xi = xi.slice();
  }

  /* ---------- محاكاة ماتش الكمبيوتر ---------- */
  function attackOf(season, club) {
    const xi = club.xi && club.xi.length ? club.xi : pickXI(club.squad, club.formation, season);
    const ratings = xi.map(n => {
      const p = club.squad.find(x => x.n === n);
      return p ? effectiveRating(season, p) : club.rating;
    });
    if (!ratings.length) return club.rating;
    return ratings.reduce((a, b) => a + b, 0) / ratings.length;
  }
  function simScore(season, homeClub, awayClub, seedText) {
    const rand = rng(hashStr("sim|" + season.seed + "|" + seedText + "|" + homeClub.club + "|" + awayClub.club));
    const h = attackOf(season, homeClub), a = attackOf(season, awayClub);
    const gap = (h - a) / 10;
    const homeGoals = poisson(1.35 + gap * 0.55 + 0.12, rand);
    const awayGoals = poisson(1.18 - gap * 0.5, rand);
    return { gh: clamp(homeGoals, 0, 7), ga: clamp(awayGoals, 0, 7) };
  }
  function recordRow(season, id, gf, ga) {
    const r = season.rows[id] || (season.rows[id] = blankRow());
    r.p++; r.gf += gf; r.ga += ga;
    if (gf > ga) { r.w++; r.pts += 3; } else if (gf === ga) { r.d++; r.pts += 1; } else { r.l++; }
  }

  /* ---------- استكمال الجولة ---------- */
  /* result: {gf, ga} لنتيجة ماتش اللاعب، أو null لو الماتش هيتحسب أوتوماتيك (فات الجولة) */
  function resolveRound(season, result) {
    if (season.done) return season;
    const round = season.round;
    const pairs = roundFixtures(season, round);
    const clubOf = id => season.clubs.find(c => c.id === id);
    const auto = [];
    const scores = [];
    pairs.forEach(pair => {
      const homeId = pair[0], awayId = pair[1];
      const isMine = homeId === "me" || awayId === "me";
      let gh, ga, mine = false;
      if (isMine) {
        mine = true;
        if (result && Number.isFinite(result.gf) && Number.isFinite(result.ga)) {
          const myGoals = clamp(Math.round(result.gf), 0, 9), oppGoals = clamp(Math.round(result.ga), 0, 9);
          gh = homeId === "me" ? myGoals : oppGoals;
          ga = homeId === "me" ? oppGoals : myGoals;
        } else {
          const sim = simScore(season, clubOf(homeId), clubOf(awayId), "auto|" + round);
          gh = sim.gh; ga = sim.ga;
          auto.push({ round: round + 1, opp: clubOf(homeId === "me" ? awayId : homeId).club, gf: homeId === "me" ? gh : ga, ga: homeId === "me" ? ga : gh });
        }
      } else {
        const sim = simScore(season, clubOf(homeId), clubOf(awayId), "r" + round);
        gh = sim.gh; ga = sim.ga;
      }
      recordRow(season, homeId, gh, ga);
      recordRow(season, awayId, ga, gh);
      scores.push({ home: homeId, away: awayId, gh: gh, ga: ga });
    });
    season.results = (season.results || []).concat([{ round: round + 1, scores: scores }]).slice(-20);
    season.history = (season.history || []).concat([{ round: round + 1, mine: result || null, auto: auto }]).slice(-30);
    season.round = round + 1;
    if (season.round >= (season.fixtures || []).length) {
      season.done = true;
      season.rewards = rewardsFor(season);
      newsPush(season, "cup", "خلص الموسم. مركزك " + myRow(season).pos + " — مكافآتك جاهزة.");
    } else {
      season.openAt = nextOpenAt(now());
      newsPush(season, "next", roundKickoffText(season, season.round + 1), season.round + 1);
    }
    return season;
  }

  /* لو اللاعب قفل اللعبة أكتر من يوم: الجولات اللي فاتت بتتحسب بتشكيلته المحفوظة */
  function catchUp(season, at) {
    const stamp = at || now();
    let missed = 0;
    while (!season.done && (Number(season.openAt) || 0) + 24 * 3600 * 1000 < stamp) {
      resolveRound(season, null);
      missed++;
      if (missed > 12) break;
    }
    if (missed) newsPush(season, "late", "فاتك " + missed + " جولة، اتحسبوا بتشكيلتك المحفوظة.");
    return missed;
  }

  /* ---------- التدريب ---------- */
  function train(season, name) {
    const today = new Date(now()).toDateString();
    if (season.trainedOn === today) return { ok: false, reason: "استخدمت تدريب النهاردة" };
    const player = playerOf(season, "me", name);
    if (!player) return { ok: false, reason: "اللاعب مش في فريقك" };
    if (boostOf(season, name) >= TRAIN_MAX) return { ok: false, reason: "اللاعب وصل أقصى تقوية" };
    season.boosts[name] = boostOf(season, name) + 1;
    season.trainedOn = today;
    season.trainedAt = now();
    newsPush(season, "train", name + " اتقوّى +" + season.boosts[name] + " في التدريب.");
    return { ok: true };
  }
  function canTrain(season) {
    return season.trainedOn !== new Date(now()).toDateString();
  }

  /* ---------- السوق ---------- */
  function priceOf(rating) {
    const r = Number(rating) || 0;
    if (r >= 88) return 5000;
    if (r >= 85) return 1800;
    if (r >= 80) return 600;
    return 250;
  }
  /* سوق أندية الدوري (ضم لاعب بسعر ثابت) والبيع السريع (٦٠٪) اتشالوا بقرار طارق:
     اللاعيبة بتيجي من الكشافه أو من التفاوض على لاعبين حقيقيين، والبيع بقى عرض في السوق.
     priceOf لسه مستخدم في الكشافه ومدى أسعار العروض. */
  function scoutRollsLeft(season) {
    const sc = season && season.scout;
    if (!sc || Number(sc.round) !== Number(season.round)) return SCOUT_ROLLS;
    return Math.max(0, SCOUT_ROLLS - (Number(sc.used) || 0));
  }
  function scoutRollOf(season) {
    const sc = season && season.scout;
    if (!sc || Number(sc.round) !== Number(season.round)) return null;
    return sc.roll || null;
  }
  function scoutPool(season) {
    const me = season && season.clubs ? season.clubs.find(c => c.id === "me") : null;
    const have = new Set(((me && me.squad) || []).map(p => p.n));
    const raw = Array.isArray(window.GG_CUSTOM_PLAYERS) ? window.GG_CUSTOM_PLAYERS : [];
    const seen = Object.create(null);
    const out = [];
    raw.forEach(p => {
      const name = p && typeof p.n === "string" ? p.n : "";
      if (!name || have.has(name) || seen[name]) return;
      seen[name] = 1;
      out.push({ n: name, role: p.role || "" });
    });
    /* احتياطي: لو الكتالوج مش محمّل (نداء مبكر) بنسحب من أندية الدوري */
    if (!out.length && season && Array.isArray(season.clubs)) {
      season.clubs.forEach(c => (c.squad || []).forEach(p => {
        if (!p || !p.n || have.has(p.n) || seen[p.n]) return;
        seen[p.n] = 1; out.push({ n: p.n, role: p.role || "" });
      }));
    }
    return out;
  }
  function scoutRating(rand) {
    const roll = rand();
    if (roll < 0.20) return 75 + Math.floor(rand() * 5);      /* ٧٥–٧٩ */
    if (roll < 0.60) return 80 + Math.floor(rand() * 5);      /* ٨٠–٨٤ */
    if (roll < 0.90) return 85 + Math.floor(rand() * 3);      /* ٨٥–٨٧ */
    return 88 + Math.floor(rand() * 6);                        /* ٨٨–٩٣ */
  }
  function scoutPrice(rating, rand) {
    const mult = SCOUT_MULT[Math.floor(rand() * SCOUT_MULT.length)] || 1;
    return Math.max(50, Math.round(priceOf(rating) * mult / 50) * 50);
  }
  function scoutRoll(season) {
    if (!season || season.done) return { ok: false, reason: "الموسم خلص" };
    const left = scoutRollsLeft(season);
    if (left <= 0) return { ok: false, reason: "الكشافه بترجع مع الجولة الجاية" };
    if ((Number(season.budget) || 0) < SCOUT_FEE) return { ok: false, reason: "ميزانية الموسم مش كفاية للكشف" };
    const used = (season.scout && Number(season.scout.round) === Number(season.round)) ? (Number(season.scout.used) || 0) : 0;
    const pool = scoutPool(season);
    if (!pool.length) return { ok: false, reason: "مفيش لاعيبة متاحة للكشف" };
    const rand = rng(hashStr("scout|" + season.seed + "|" + season.round + "|" + used));
    const seen = Object.create(null);
    const candidates = [];
    for (let i = 0; i < SCOUT_CARDS; i++) {
      let idx = Math.floor(rand() * pool.length);
      let guard = 0;
      while (seen[pool[idx].n] && guard++ < 60) idx = Math.floor(rand() * pool.length);
      const base = pool[idx];
      if (!base || seen[base.n]) continue;
      seen[base.n] = 1;
      const r = scoutRating(rand);
      candidates.push({ n: base.n, role: base.role, r: r, price: scoutPrice(r, rand) });
    }
    if (!candidates.length) return { ok: false, reason: "مفيش لاعيبة متاحة للكشف" };
    season.budget = Number(season.budget) - SCOUT_FEE;
    season.scout = { round: season.round, used: used + 1, roll: { i: used + 1, at: now(), candidates: candidates, signed: null } };
    newsPush(season, "scout", "كشفت " + candidates.length + " لاعيبة بـ" + SCOUT_FEE + " من الميزانية.");
    return { ok: true, candidates: candidates, rollsLeft: scoutRollsLeft(season), fee: SCOUT_FEE };
  }
  function scoutSign(season, name) {
    const roll = scoutRollOf(season);
    if (!roll || roll.signed) return { ok: false, reason: "مفيش كشف مفتوح" };
    const item = (roll.candidates || []).find(p => p.n === name);
    if (!item) return { ok: false, reason: "اللاعب مش في الكشف ده" };
    const res = addPlayer(season, { n: item.n, role: item.role, r: item.r }, item.price);
    if (!res.ok) return res;
    roll.signed = item.n;
    newsPush(season, "scout", "ضميت " + item.n + " من الكشافه بتقييم " + item.r + " بـ" + item.price + ".");
    return { ok: true, item: item };
  }

  /* ---------- الترانزيفر: ملكية اللاعب وخروجه من الفريق ---------- */
  function listBand(rating) {
    const fair = priceOf(rating);
    return {
      fair: fair,
      min: Math.max(50, Math.round(fair * LIST_BAND_MIN / 100 / 50) * 50),
      max: Math.max(100, Math.round(fair * LIST_BAND_MAX / 100 / 50) * 50)
    };
  }
  function listPriceAllowed(rating, price) {
    const band = listBand(rating);
    return Number.isFinite(Number(price)) && Number(price) >= band.min && Number(price) <= band.max;
  }
  /* اللاعب الجديد بينزل الدكة دائمًا، والتكرار ممنوع لأن الجاهزية والتقوية متخزنين بالاسم */
  function addPlayer(season, player, cost) {
    const me = myClub(season);
    if (!me) return { ok: false, reason: "مفيش موسم" };
    if (!player || !player.n) return { ok: false, reason: "لاعب غير صالح" };
    if ((me.squad || []).length >= SQUAD_MAX) return { ok: false, reason: "الفريق كامل (٢٠ لاعب)" };
    if ((me.squad || []).some(p => p.n === player.n)) return { ok: false, reason: "اللاعب عندك بالفعل" };
    const price = Math.max(0, Math.round(Number(cost) || 0));
    if ((Number(season.budget) || 0) < price) return { ok: false, reason: "ميزانية الموسم مش كفاية" };
    season.budget = Number(season.budget) - price;
    me.squad.push({ n: player.n, role: player.role || "", r: Number(player.r) || 70 });
    season.cond[player.n] = 100;
    return { ok: true, player: player, price: price };
  }
  /* الأساسي اللي بيخرج من التشكيلة بيتغطى بأحسن بديل من نفس المركز، ولو مفيش فأحسن متاح */
  function fillXISlot(season, outName) {
    const me = myClub(season);
    if (!me) return;
    const xi = (me.xi || []).slice();
    const at = xi.indexOf(outName);
    if (at < 0) return;
    const gone = (me.squad || []).find(p => p.n === outName);
    const group = gone ? groupOf(gone.role) : "";
    const bench = (me.squad || []).filter(p => p.n !== outName && xi.indexOf(p.n) < 0);
    const best = list => list.slice().sort((a, b) => effectiveRating(season, b) - effectiveRating(season, a))[0];
    const pick = best(bench.filter(p => groupOf(p.role) === group)) || best(bench);
    if (pick) xi[at] = pick.n; else xi.splice(at, 1);
    setMyXI(season, xi);
  }
  function takeFromSquad(season, name) {
    const me = myClub(season);
    if (!me) return null;
    const i = (me.squad || []).findIndex(p => p.n === name);
    if (i < 0) return null;
    const player = me.squad[i];
    me.squad.splice(i, 1);
    fillXISlot(season, name);
    return player;
  }
  /* عرض اللاعب: بيخرج من الفريق على طول (قرار طارق)، والسيرفر هو اللي بيسجّل العرض */
  function listPlayer(season, name, price) {
    const me = myClub(season);
    if (!me) return { ok: false, reason: "مفيش موسم" };
    const player = (me.squad || []).find(p => p.n === name);
    if (!player) return { ok: false, reason: "اللاعب مش في فريقك" };
    const value = Math.round(Number(price) || 0);
    if (!listPriceAllowed(player.r, value)) return { ok: false, reason: "السعر بعيد عن قيمة اللاعب" };
    const out = takeFromSquad(season, name);
    if (!out) return { ok: false, reason: "اللاعب مش في فريقك" };
    newsPush(season, "list", "عرضت " + out.n + " في السوق بـ" + value + ".");
    return { ok: true, player: { n: out.n, role: out.role || "", r: out.r }, price: value };
  }
  /* إلغاء العرض: اللاعب بيرجع للدكة (مش للأساسي) */
  function cancelListing(season, listing) {
    if (!listing || !listing.n) return { ok: false, reason: "عرض غير صالح" };
    const res = addPlayer(season, { n: listing.n, role: listing.role || "", r: Number(listing.r) || 70 }, 0);
    if (!res.ok) return res;
    newsPush(season, "list", "رجعت " + listing.n + " من السوق.");
    return { ok: true };
  }
  /* شراء لاعب من عرض لاعب تاني: الميزانية بتتحول من المشتري للبائع (من غير عمولة) */
  function buyListing(season, listing) {
    if (!listing || !listing.n) return { ok: false, reason: "عرض غير صالح" };
    const price = Math.max(0, Math.round(Number(listing.price) || 0));
    const res = addPlayer(season, { n: listing.n, role: listing.role || "", r: Number(listing.r) || 70 }, price);
    if (!res.ok) return res;
    newsPush(season, "sold", "ضميت " + listing.n + " من السوق بـ" + price + ".");
    return { ok: true, price: price };
  }

  function swapXI(season, outName, inName) {
    const xi = myXI(season);
    const i = xi.indexOf(outName);
    if (i < 0) return { ok: false, reason: "اللاعب مش أساسي" };
    if (xi.indexOf(inName) >= 0) return { ok: false, reason: "اللاعب أساسي بالفعل" };
    xi[i] = inName;
    setMyXI(season, xi);
    return { ok: true };
  }

  /* ---------- بعد الماتش: جاهزية وإيقاف ---------- */
  /* starters: أسماء الـ11 اللي لعبوا، reds: اللي أخدوا أحمر في الماتش ده */
  function applyPostMatch(season, info) {
    const starters = (info && Array.isArray(info.starters)) ? info.starters : [];
    const reds = (info && Array.isArray(info.reds)) ? info.reds : [];
    /* الإيقافات القديمة اتقضت في الماتش ده */
    Object.keys(season.bans || {}).forEach(name => {
      const left = Number(season.bans[name]) || 0;
      if (left <= 1) delete season.bans[name]; else season.bans[name] = left - 1;
    });
    /* إجهاد: الأساسيين بينزلوا، والباقي بيرتاحوا */
    const club = myClub(season);
    /* الجاهزية: الماتش بياخد ربع جاهزية اللي بيلعب، واللي ما لعبش يرجع ١٠٠٪ (نفس قاعدة السيرفر) */
    (club.squad || []).forEach(p => {
      const isStarter = starters.indexOf(p.n) >= 0;
      const before = condOf(season, p.n);
      const after = isStarter ? Math.max(25, Math.round(before * 0.75)) : 100;
      season.cond[p.n] = after;
    });
    reds.forEach(name => { if (name) season.bans[name] = 1; });
    if (reds.length) newsPush(season, "red", reds.join("، ") + " موقوف الجولة الجاية.");
    return season;
  }

  /* ---------- المكافآت ---------- */
  function rewardsFor(season) {
    const row = myRow(season);
    const pos = row ? row.pos : 10;
    const coins = pos === 1 ? 3000 : pos === 2 ? 1800 : pos === 3 ? 1200 : 600;
    return { pos: pos, pts: row ? row.pts : 0, coins: coins, budget: Math.round((Number(season.budget) || 0) * 0.5) };
  }

  /* ---------- مساعدات عرض ---------- */
  function timeLabel(ts) {
    const d = new Date(Number(ts) || 0);
    const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
    return hh + ":" + mm;
  }
  function dateLabel(ts) {
    const d = new Date(Number(ts) || 0);
    return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
  }
  /* نص خبر الجولة بيتحسب من openAt نفسه. قبل كده كان نص ثابت "٩ بالليل"
     وده كان بيتناقض مع العدّاد اللي بيقرا الموعد الحقيقي من السيرفر. */
  function roundKickoffText(season, round, at) {
    const r = Number(round) || ((Number(season && season.round) || 0) + 1);
    const when = Number(season && season.openAt) || 0;
    if (!when) return "الجولة " + r + ": جهّز تشكيلتك والخطة قبلها.";
    if (when <= (at || now())) return "الجولة " + r + " مفتوحة دلوقتي. جهّز تشكيلتك والخطة.";
    return "الجولة " + r + " بتتلعب " + timeLabel(when) + " يوم " + dateLabel(when) + ".";
  }
  function countdown(ms) {
    const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }
  /* نوع الخصم المتوقع من شكل تشكيلته: هجومي / متوازن / دفاعي */
  function styleOf(club) {
    let d = 0, m = 0, f = 0;
    (club.xi || []).forEach(n => {
      const p = (club.squad || []).find(x => x.n === n);
      if (!p) return;
      const g = groupOf(p.role);
      if (g === "D") d++; else if (g === "M") m++; else if (g === "F") f++;
    });
    if (f >= 3 && d <= 4) return { key: "attack", label: "هجومي", hint: "خط دفاعه مكشوف — الكرات الطويلة والمرتدات بتوجعه" };
    if (d >= 5) return { key: "defence", label: "دفاعي", hint: "بيستنى ويرتد — متسيبش الخطوط بعيدة" };
    return { key: "balance", label: "متوازن", hint: "مفيش ثغرة واضحة — العب على وسط الملعب" };
  }
  function keyPlayers(season, club) {
    return (club.xi || []).map(n => (club.squad || []).find(p => p.n === n)).filter(Boolean)
      .sort((a, b) => b.r - a.r).slice(0, 3);
  }
  /* نادي اللاعب الحالي */
  function myClub(season) { return season.clubs.find(c => c.id === "me"); }

  /* ---------- لوبي الموسم الأونلاين ----------
     قواعد اللوبي عايشة هنا زي باقي منطق الموسم: عدد الأماكن، الفرق المتاحة،
     معنى الحالة (انتظار/شغال/خلص)، والوقت الباقي من فترة الانتظار.
     السيرفر بيخزّن الأماكن بس، والشاشات بتقرأ من الدوال دي. */
  function leagueSeats(leagueId) {
    const l = leagueById(leagueId);
    return l ? l.clubs.length : 0;
  }
  function leagueClubs(leagueId) {
    const l = leagueById(leagueId);
    if (!l) return [];
    return l.clubs.map(c => ({ club: c.club, rating: c.rating, depth: c.depth }));
  }
  function lobbyTable(lobby) {
    return (lobby && Array.isArray(lobby.table)) ? lobby.table : [];
  }
  /* الأرقام اللي شاشة الليجات بتعرضها: كام لاعب، كام CPU، كام مكان لسه فاضي */
  function lobbyCounts(lobby) {
    const seats = Number(lobby && lobby.seats) || 0;
    const table = lobbyTable(lobby);
    /* السيرفر بيبعت العدادات جاهزة؛ لو مش موجودة بنحسبها من الأماكن */
    /* الأرقام بتتحسب من كراسي اللوبي نفسها لما تكون موجودة، عشان «مكان فاضي»
       يساوي المقاعد الفاضية الحقيقية ومفيش رقمين مختلفين على نفس الشاشة. */
    const humans = table.length ? table.filter(s => !s.cpu).length
      : (Number.isFinite(Number(lobby && lobby.humans)) ? Number(lobby.humans) : 0);
    const cpu = table.length ? table.filter(s => s.cpu).length
      : (Number.isFinite(Number(lobby && lobby.cpu)) ? Number(lobby.cpu) : 0);
    const taken = table.length || (humans + cpu);
    /* الليج مش بيقفل: الأماكن اللي محدش خدها تفضل فاضية وتقدر تدخلها في أي وقت */
    const free = Math.max(0, seats - taken);
    return { seats: seats, humans: humans, cpu: cpu, taken: Math.min(seats || taken, taken), free: free };
  }
  function lobbyMine(lobby) {
    return lobbyTable(lobby).find(s => s.me) || null;
  }
  /* انتظار / شغال / خلص.
     «خلص» بتتحدد من موسم اللاعب نفسه، لأن السيرفر عنده انتظار وشغال بس. */
  function lobbyStatus(lobby, mySeasonDone) {
    const live = !!(lobby && lobby.status === "live");
    if (live) {
      if (mySeasonDone) return { key: "done", label: "خلص", hint: "موسمك في الليج ده خلص" };
      const seated = lobbyTable(lobby).some(s => s.me);
      return { key: "live", label: "شغال",
        hint: seated ? "الليج بدأ والأماكن الفاضية بقت CPU" : "الليج بدأ — تقدر تدخل بأي فريق لسه فاضي" };
    }
    return { key: "wait", label: "انتظار", hint: "الكل بيجهّز فريقه" };
  }
  function lobbyPrepLeft(lobby, at) {
    /* v79: موعد أول جولة بقى openAt؛ الـprep_until القديم بيفضل fallback. */
    const until = Number(lobby && (lobby.openAt || lobby.open_at || lobby.prepUntil || lobby.prep_until)) || 0;
    return Math.max(0, until - (at || now()));
  }
  /* الفرق اللي لسه فاضية: أندية الدوري ناقص اللي اتاخدوا */
  function lobbyFreeClubs(leagueId, lobby) {
    /* كراسي الـCPU بتشيل أسماء أندية حقيقية للعرض بس؛ النادي يبقى «متاخد» لو حد بشري واخده */
    const taken = new Set(lobbyTable(lobby).filter(s => !s.cpu).map(s => String(s.club || "").toLowerCase()));
    return leagueClubs(leagueId).filter(c => !taken.has(String(c.club).toLowerCase()));
  }

  window.GGSeasonEngine = {
    KEY: KEY, ROUND_HOUR: ROUND_HOUR, ROUNDS: ROUNDS, CLUB_COUNT: CLUB_COUNT, TRAIN_MAX: TRAIN_MAX,
    roundsOf: roundsOf,
    leagues, leagueById, newSeason, load, save, clear,
    seasonInstance, instanceKey, activeInstance,
    table, myRow, myMatch, roundFixtures, fixturesFor, roundOpen, nextOpenAt, catchUp, resolveRound,
    condOf, condPenalty, boostOf, banOf, effectiveRating, myXI, setMyXI, squadOf, playerOf,
    train, canTrain, swapXI, priceOf,
    SCOUT_FEE, SCOUT_ROLLS, SCOUT_CARDS, SQUAD_MAX, LIST_BAND_MIN, LIST_BAND_MAX,
    scoutRollsLeft, scoutRollOf, scoutPool, scoutRoll, scoutSign,
    listBand, listPriceAllowed, addPlayer, takeFromSquad, listPlayer, cancelListing, buyListing,
    rewardsFor, newsPush, markNewsRead, timeLabel, dateLabel, roundKickoffText, countdown, styleOf, keyPlayers, myClub, applyPostMatch,
    groupOf, GROUP_AR, pickXI, attackOf, seasonCardOf, cardTierOf, personKeyOf,
    leagueSeats, leagueClubs, lobbyTable, lobbyCounts, lobbyMine, lobbyStatus, lobbyPrepLeft, lobbyFreeClubs,
    seasonEligible, cardRankOf
  };
})();
