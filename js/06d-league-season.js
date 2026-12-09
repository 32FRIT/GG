/* ================= LEAGUE SEASON ENGINE · js/06d-league-season.js ================= */
/* المنطق المشترك بتاع موسم الليج، برّه ملف الشاشة (05b-league.js):
   - ساعة الموسم: 30 يوم، وبعدها مكافأة وبداية موسم جديد.
   - كاست الديفيجن: 10 منافسين بأسماء أندية حقيقية وريتينج، بيتولّدوا من بذرة ثابتة.
   - جدول الديفيجن: 11 فريق (أنت + 10)، كل واحد بيلعب 10 ماتشات (جولة راحة لكل فريق).
   - محاكاة نتايج المنافسين في نفس الجولة (بذرة ثابتة، مش عشوائي كل تحديث).
   - مكافآت نهاية الموسم بالكوينز.
   كله دوال صافية من غير DOM، عشان تتختبر لوحدها ويتحسب نفسها على السيرفر بعدين. */
(function () {
  "use strict";

  const CFG = {
    SEASON_DAYS: 30,
    TEAMS: 11,                 /* أنت + 10 منافسين */
    MIN_MATCHES_FOR_REWARD: 1,
    /* مكافأة نهاية الموسم حسب أحسن ديفيجن وصله اللاعب. أرقام صغيرة عن قصد:
       الكوينز بتتصرف من السيرفر على نتيجة الكلاينت، فالسقف اليومي هو الحماية. */
    DIVISION_REWARD: { 10: 12000, 9: 16000, 8: 22000, 7: 28000, 6: 36000, 5: 45000, 4: 55000, 3: 70000, 2: 85000, 1: 100000 },
    /* بونص الترتيب في جدول الديفيجن (أول 3 بس) */
    POSITION_BONUS: { 1: 20000, 2: 12000, 3: 6000 },
    /* أسماء الأندية: كلها ليها شعار في assets/clubs، مقسومة بالتقييم */
    POOLS: {
      top: ["Real Madrid", "Barcelona", "Manchester City", "Liverpool", "Bayern Munich", "Paris Saint-Germain", "Inter Milan", "AC Milan", "Arsenal", "Chelsea", "Juventus", "Atlético Madrid", "Borussia Dortmund", "Napoli", "Manchester United", "Tottenham Hotspur"],
      strong: ["Sevilla", "Valencia", "Villarreal", "Real Betis", "Real Sociedad", "Athletic Club", "Lazio", "AS Roma", "Atalanta", "Fiorentina", "Bayer Leverkusen", "RB Leipzig", "Eintracht Frankfurt", "VfB Stuttgart", "Lyon", "Marseille", "Monaco", "Lille", "Newcastle United", "Aston Villa"],
      mid: ["Freiburg", "Werder Bremen", "Union Berlin", "Hoffenheim", "Mainz 05", "Torino", "Bologna", "Udinese", "Genoa", "Cagliari", "Getafe", "Osasuna", "Rayo Vallecano", "Espanyol", "Rennes", "Nice", "Lens", "Strasbourg", "Toulouse", "Brest"],
      lower: ["Augsburg", "Paderborn", "Elversberg", "Schalke 04", "Hamburg", "FC Köln", "Lecce", "Sassuolo", "Parma", "Como", "Monza", "Venezia", "Alavés", "Elche", "Levante", "Málaga", "Angers", "Auxerre", "Le Havre", "Lorient", "Troyes", "Le Mans", "Paris FC", "Coventry City", "Hull City", "Ipswich Town"]
    },
    /* فرق الريتينج جوانا لاعب الديفيجن: الديفيجن 10 بيبدأ من 1000، وكل ديفيجن فوقه +55 */
    DIVISION_STEP: 55
  };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- بذرة ثابتة: نفس المدخل = نفس الجدول ---------- */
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
  function shuffle(list, rand) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  /* ---------- أسماء وريتينج ---------- */
  function poolForDivision(division) {
    const d = clamp(Math.round(division) || 10, 1, 10);
    if (d >= 8) return CFG.POOLS.lower.concat(CFG.POOLS.mid);
    if (d >= 5) return CFG.POOLS.mid.concat(CFG.POOLS.strong);
    if (d >= 2) return CFG.POOLS.strong.concat(CFG.POOLS.top);
    return CFG.POOLS.top.concat(CFG.POOLS.strong);
  }
  function divisionRating(division) {
    return 1000 + (10 - clamp(Math.round(division) || 10, 1, 10)) * CFG.DIVISION_STEP;
  }
  /* الكاست: 10 منافسين، ريتينجهم حوالين اللاعب ومستوى ديفيجنه */
  function castFor(division, playerRating, seed) {
    const d = clamp(Math.round(division) || 10, 1, 10);
    const rating = Number.isFinite(playerRating) ? playerRating : divisionRating(d);
    const center = Math.round(divisionRating(d) * 0.6 + rating * 0.4);
    const rand = rng(hashStr("cast|" + seed + "|" + d));
    const offsets = shuffle([-105, -72, -48, -26, -9, 11, 30, 54, 80, 112], rand);
    const names = shuffle(poolForDivision(d), rand).slice(0, CFG.TEAMS - 1);
    return names.map((club, i) => {
      const r = clamp(center + offsets[i], 700, 2400);
      return { id: "r" + (i + 1), club: club, rating: r, strength: teamTarget(r) };
    }).sort((a, b) => b.rating - a.rating).map((rival, i) => Object.assign(rival, { id: "r" + (i + 1), pos0: i + 1 }));
  }
  /* ريتينج الليج (1000+) → قوة فريق (76..96) زي نفس سلم الكمبيوتر في الديفيجن */
  function teamTarget(rating) {
    return clamp(Math.round(76 + (Number(rating || 1000) - 1000) * 0.04), 68, 97);
  }
  function coachTarget(strength) {
    return clamp(Math.round(68 + (Number(strength || 76) - 76) * 1.3), 60, 95);
  }
  /* المستوى اللي بيتحط في COMPUTER_DIFFICULTIES (وضع المدرب بيقراه زي ما هو) */
  function opponentLevel(rival) {
    const target = clamp(Math.round(rival && rival.strength ? rival.strength : teamTarget(rival && rival.rating)), 68, 97);
    return {
      id: "league", name: (rival && rival.club) || "منافس",
      min: Math.max(60, target - 2), max: Math.min(99, target + 3), target: target,
      coachTarget: coachTarget(target)
    };
  }

  /* ---------- جدول الديفيجن ---------- */
  /* طريقة الدايرة: 12 فريق (11 + راحة) = 11 جولة، كل فريق بيلعب 10 ماتشات */
  function fixturesFor(ids) {
    const teams = ids.concat(["BYE"]);
    const n = teams.length;
    const rounds = [];
    let order = teams.slice();
    for (let round = 0; round < n - 1; round++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) {
        const a = order[i], b = order[n - 1 - i];
        if (a !== "BYE" && b !== "BYE") pairs.push(round % 2 ? [b, a] : [a, b]);
      }
      rounds.push(pairs);
      order = [order[0]].concat(order.slice(-1), order.slice(1, -1));
    }
    return rounds;
  }

  function blankRow() { return { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; }
  /* جولات اللاعب: أول جولة لازم تكون فيها ماتش ليه (مفيش "راحة" في أول شاشة)،
     وجولة الراحة بتتساب في الآخر وبتتحاك بالكامل لوحدها. */
  function playerRounds(ids) {
    const rounds = fixturesFor(ids);
    const hasMe = round => (round || []).some(pair => pair.indexOf("me") >= 0);
    const first = rounds.findIndex(hasMe);
    return first > 0 ? rounds.slice(first).concat(rounds.slice(0, first)) : rounds;
  }
  function newTable(division, playerRating, seed) {
    const d = clamp(Math.round(division) || 10, 1, 10);
    const cast = castFor(d, playerRating, seed);
    const ids = ["me"].concat(cast.map(r => r.id));
    const rows = {};
    ids.forEach(id => { rows[id] = blankRow(); });
    return {
      v: 1, seed: seed, division: d, round: 0, done: false,
      cast: cast, fixtures: playerRounds(ids), rows: rows,
      history: []
    };
  }

  function castOf(table, id) {
    if (id === "me") return { id: "me", club: "", rating: 0 };
    return (table.cast || []).find(r => r.id === id) || { id: id, club: "منافس", rating: 1000 };
  }
  /* خصم الجولة الحالية */
  function opponentOf(table) {
    if (!table || table.done) return null;
    const round = (table.fixtures || [])[table.round] || [];
    const pair = round.find(p => p.indexOf("me") >= 0);
    if (!pair) return null;
    const other = pair[0] === "me" ? pair[1] : pair[0];
    return castOf(table, other);
  }

  /* محاكاة ماتش من الريتينج: أهداف متوقعة أقل/أكتر حسب الفرق */
  function poisson(lambda, rand) {
    const L = Math.exp(-lambda);
    let k = 0, p = 1;
    do { k++; p *= rand(); } while (p > L && k < 12);
    return k - 1;
  }
  function simulateGoals(ratingA, ratingB, rand) {
    const diff = clamp((Number(ratingA) - Number(ratingB)) / 400, -1.6, 1.6);
    const a = clamp(1.35 * Math.exp(diff * 0.85), 0.25, 4.2);
    const b = clamp(1.35 * Math.exp(-diff * 0.85), 0.25, 4.2);
    return [poisson(a, rand), poisson(b, rand)];
  }

  function record(rows, id, gf, ga) {
    const row = rows[id] || (rows[id] = blankRow());
    row.p += 1; row.gf += gf; row.ga += ga;
    if (gf > ga) { row.w += 1; row.pts += 3; }
    else if (gf === ga) { row.d += 1; row.pts += 1; }
    else { row.l += 1; }
  }

  /* جولة من غير اللاعب (جولة الراحة بتاعته): بتتحاك بالكامل */
  function simulateRound(table, seed) {
    const round = (table.fixtures || [])[table.round] || [];
    const rand = rng(hashStr("sim|" + seed + "|" + table.round));
    const others = [];
    round.forEach(pair => {
      const a = castOf(table, pair[0]), b = castOf(table, pair[1]);
      const score = simulateGoals(a.rating, b.rating, rand);
      record(table.rows, pair[0], score[0], score[1]);
      record(table.rows, pair[1], score[1], score[0]);
      others.push({ a: a.id, b: b.id, ga: score[0], gb: score[1] });
    });
    table.round = table.round + 1;
    if (table.round >= (table.fixtures || []).length) table.done = true;
    return others;
  }

  /* نتيجة ماتش اللاعب: بيثبت نتيجته، ويحاكي باقي ماتشات الجولة، وبيقدّم الجولة */
  function applyMatch(table, gf, ga, seed) {
    const next = JSON.parse(JSON.stringify(table));
    if (next.done) return next;
    const round = (next.fixtures || [])[next.round] || [];
    const myPair = round.find(p => p.indexOf("me") >= 0) || [];
    const oppId = myPair[0] === "me" ? myPair[1] : myPair[0];
    const rand = rng(hashStr("sim|" + seed + "|" + next.round));
    const others = [];
    round.forEach(pair => {
      if (pair.indexOf("me") >= 0) {
        record(next.rows, "me", gf, ga);
        record(next.rows, oppId, ga, gf);
        return;
      }
      const a = castOf(next, pair[0]), b = castOf(next, pair[1]);
      const score = simulateGoals(a.rating, b.rating, rand);
      record(next.rows, pair[0], score[0], score[1]);
      record(next.rows, pair[1], score[1], score[0]);
      others.push({ a: a.id, b: b.id, ga: score[0], gb: score[1] });
    });
    next.history = (next.history || []).concat([{ round: next.round, opp: oppId, gf: gf, ga: ga, others: others }]).slice(-24);
    next.round = next.round + 1;
    if (next.round >= (next.fixtures || []).length) next.done = true;
    /* جولة الراحة بتاعة اللاعب (آخر جولة) بتتلعب لوحدها عشان كل الفرق توصل 10 ماتشات */
    while (!next.done && !((next.fixtures[next.round] || []).some(pair => pair.indexOf("me") >= 0))) {
      simulateRound(next, seed);
    }
    return next;
  }

  /* الترتيب: نقاط، فرق أهداف، أهداف مسجلة، الاسم */
  function standings(table) {
    const rows = (table && table.rows) || {};
    const list = Object.keys(rows).map(id => {
      const row = rows[id];
      const who = castOf(table, id);
      return {
        id: id, isMe: id === "me", club: who.club, rating: who.rating,
        p: row.p, w: row.w, d: row.d, l: row.l, gf: row.gf, ga: row.ga, pts: row.pts,
        gd: row.gf - row.ga
      };
    });
    list.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || String(a.club).localeCompare(String(b.club)));
    list.forEach((row, i) => { row.pos = i + 1; });
    return list;
  }
  function myPosition(table) {
    const me = standings(table).find(row => row.isMe);
    return me ? me.pos : 0;
  }

  /* ---------- الموسم ---------- */
  function newSeason(now, index, bestDivision) {
    return { v: 1, start: Number(now) || 0, index: Math.max(1, Math.round(index) || 1), bestDiv: clamp(Math.round(bestDivision) || 10, 1, 10), claimed: false, last: null };
  }
  function seasonInfo(season, now) {
    /* مفيش موسم محفوظ: بنعتبره بدأ دلوقتي (أول مرة اللاعب يفتح النسخة دي) */
    const start = Number(season && season.start) || (Number(now) || 0);
    const total = CFG.SEASON_DAYS * 86400000;
    const endsAt = start + total;
    const t = Number(now) || 0;
    const msLeft = endsAt - t;
    const daysLeft = Math.max(0, Math.ceil(msLeft / 86400000));
    return {
      index: Math.max(1, Math.round((season && season.index) || 1)),
      start: start, endsAt: endsAt, over: msLeft <= 0,
      daysLeft: daysLeft, day: clamp(CFG.SEASON_DAYS - daysLeft + 1, 1, CFG.SEASON_DAYS),
      totalDays: CFG.SEASON_DAYS
    };
  }

  /* مكافأة نهاية الموسم: ديفيجن + بونص مركز */
  function rewardFor(division, position, played) {
    if (!Number.isFinite(played) || played < CFG.MIN_MATCHES_FOR_REWARD) return 0;
    const d = clamp(Math.round(division) || 10, 1, 10);
    const base = CFG.DIVISION_REWARD[d] || 0;
    const bonus = CFG.POSITION_BONUS[clamp(Math.round(position) || 99, 1, 10)] || 0;
    return base + bonus;
  }

  const API = {
    CFG, hashStr, rng, shuffle, castFor, divisionRating, teamTarget, opponentLevel,
    fixturesFor, playerRounds, newTable, opponentOf, applyMatch, simulateRound, standings, myPosition,
    newSeason, seasonInfo, rewardFor, simulateGoals, blankRow
  };
  if (typeof window !== "undefined") window.GGLeagueSeason = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})();
