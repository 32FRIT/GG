/* ================= مين اللاعب؟ — المحرك ================= */
/* ملف مستقل فيه منطق المود بس (من غير شاشات ولا DOM):
   قايمة الأسئلة، سحب الجولة، الفلترة، واختيار الكمبيوتر لسؤاله.
   كل الأسئلة مبنية على حقول موجودة فعلاً في data/custom-players.js:
   p / role / alt / nat / club / league / era / rarity / r — مفيش عمر ولا طول ولا قدم
   لأنهم مش في الداتا (مش بنخترع حقل).
   الشاشات في js/06g-guess.js. */
(function () {
  "use strict";
  if (window.GGGuessEngine) return;

  /* ---------- الأرقام كلها هنا وبس ---------- */
  /* عدد اللاعبين المحتملين في الجولة — قايمة قابلة للتوسعة. 0 = كل اللاعبين. */
  const POOL_SIZES = [8, 16, 24, 32, 0];
  const DEFAULT_POOL_SIZE = 16;
  /* عدد الأسئلة لكل اختيار عدد لاعبين */
  const QUESTION_PLANS = { 8: 24, 16: 32, 24: 40, 32: 48, 0: 60 };
  const GUESSES_PER_ROUND = 3;

  const BIG5 = ["Premier League", "LaLiga", "Serie A", "Bundesliga", "Ligue 1"];
  const BIG5_AR = {
    "Premier League": "إنجلترا", "LaLiga": "إسبانيا", "Serie A": "إيطاليا",
    "Bundesliga": "ألمانيا", "Ligue 1": "فرنسا"
  };

  function questionsFor(size) {
    const k = Number(size) || 0;
    return QUESTION_PLANS[k] != null ? QUESTION_PLANS[k] : QUESTION_PLANS[0];
  }

  /* ---------- الداتا: كارت واحد لكل اسم (كل المراكز، الحراس معاهم) ---------- */
  let cache = null;
  function players() {
    if (cache) return cache;
    const byName = new Map();
    (window.GG_CUSTOM_PLAYERS || []).forEach(p => {
      if (!p || typeof p.n !== "string" || !p.n) return;
      if (!["G", "D", "M", "F"].includes(p.p)) return;
      const prev = byName.get(p.n);
      const better = !prev || (!prev.art && p.art) || (!!prev.art === !!p.art && p.r > prev.r);
      if (better) byName.set(p.n, p);
    });
    cache = [...byName.values()];
    return cache;
  }
  function player(name) {
    return players().find(p => p.n === name) || null;
  }

  /* ---------- الأسئلة الأساسية (حقول مضمونة في الداتا) ---------- */
  function baseQuestions() {
    const rate = n => ({ id: "top" + n, text: "تقييمه " + n + " أو أكتر؟", test: p => p.r >= n });
    const low = n => ({ id: "low" + n, text: "تقييمه أقل من " + n + "؟", test: p => p.r < n });
    return [
      { id: "pos_f", text: "هل هو مهاجم؟", test: p => p.p === "F" },
      { id: "pos_m", text: "هل مركزه وسط؟", test: p => p.p === "M" },
      { id: "pos_d", text: "هل هو مدافع؟", test: p => p.p === "D" },
      { id: "pos_g", text: "هل هو حارس مرمى؟", test: p => p.p === "G" || p.role === "GK" },
      { id: "out", text: "هل بيلعب برّه أوروبا؟", test: p => !!p.league && !BIG5.includes(p.league) },
      { id: "icon", text: "هو أيقونة معتزلة؟", test: p => p.era === "L" },
      { id: "multi", text: "بيلعب في أكتر من مركز؟", test: p => Array.isArray(p.alt) && p.alt.length > 0 },
      rate(95), rate(92), rate(90), rate(88), rate(86), rate(84), rate(82), rate(80), rate(78), rate(75), rate(72),
      low(92), low(88), low(85), low(82), low(80), low(78), low(75),
      { id: "rar_silver", text: "هو كارت فضي؟", test: p => p.rarity === "silver" },
      { id: "rar_gold", text: "هو كارت دهبي؟", test: p => p.rarity === "gold" },
      { id: "rar_icon", text: "هو كارت أيقونة؟", test: p => p.rarity === "icon" || p.isIcon === true },
      { id: "rar_special", text: "هو كارت سبيشيال؟", test: p => p.rarity === "special" || p.rarity === "legendary" }
    ];
  }

  /* ---------- أسئلة من البول نفسه: دوري / جنسية / نادي ---------- */
  function poolQuestions(pool) {
    const ps = pool.map(player).filter(Boolean);
    const top = arr => {
      const m = new Map();
      arr.forEach(v => { if (!v) return; m.set(v, (m.get(v) || 0) + 1); });
      return [...m.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
    };
    const qs = [];
    top(ps.map(p => p.league)).slice(0, 24).forEach(lg => {
      const ar = BIG5_AR[lg];
      qs.push({ id: "lg:" + lg, text: ar ? "هل بيلعب في " + ar + "؟" : "هل بيلعب في دوري " + lg + "؟", test: p => p.league === lg });
    });
    top(ps.map(p => p.nat)).slice(0, 60).forEach(nt => {
      qs.push({ id: "nat:" + nt, text: "هل جنسيته " + nt + "؟", test: p => p.nat === nt });
    });
    top(ps.map(p => p.club)).slice(0, 80).forEach(cl => {
      qs.push({ id: "club:" + cl, text: "هل بيلعب في " + cl + "؟", test: p => p.club === cl });
    });
    return qs;
  }

  /* ---------- بناء قايمة أسئلة الجولة ----------
     - بيسيب الأسئلة اللي بتفرّق البول فعلًا (فيها نعم ولا).
     - بيرتّب كل نوع لوحده بالأحسن، وبعدين ياخد بالتناوب بين الأنواع (تنويع).
     - مفيش سؤال متكرر في نفس الجولة.
     - العدد النهائي questionsFor(size). */
  function buildQuestions(pool, size) {
    const ps = pool.map(player).filter(Boolean);
    const want = questionsFor(size || pool.length);
    const all = baseQuestions().concat(poolQuestions(pool));
    const groups = new Map();
    const seen = new Set();
    all.forEach(q => {
      if (seen.has(q.id)) return;
      seen.add(q.id);
      const yes = ps.filter(q.test).length;
      if (!yes || yes === ps.length) return;
      const key = q.id.startsWith("pos_") ? "pos"
        : q.id.startsWith("rar_") ? "rar"
        : (q.id.startsWith("top") || q.id.startsWith("low")) ? "rate"
        : q.id.split(":")[0];
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ q, score: Math.min(yes, ps.length - yes) });
    });
    groups.forEach(list => list.sort((a, b) => b.score - a.score));
    const keys = [...groups.keys()];
    const out = [];
    let guard = 0;
    while (out.length < want && keys.some(k => groups.get(k).length) && guard++ < 500) {
      keys.forEach(k => {
        const list = groups.get(k);
        if (out.length < want && list.length) out.push(list.shift().q);
      });
    }
    return out;
  }

  /* ---------- الأسئلة النشطة للجولة الحالية ---------- */
  let ACTIVE_LIST = baseQuestions();
  let ACTIVE = new Map(ACTIVE_LIST.map(q => [q.id, q]));
  function setQuestions(list) {
    if (!Array.isArray(list) || !list.length) return;
    ACTIVE_LIST = list;
    ACTIVE = new Map(list.map(q => [q.id, q]));
  }
  function questions() { return ACTIVE_LIST; }
  function questionText(id) { return (ACTIVE.get(id) || {}).text || ""; }

  function answerFor(questionId, playerName) {
    const q = ACTIVE.get(questionId);
    const p = player(playerName);
    if (!q || !p) return false;
    return !!q.test(p);
  }

  /* ---------- أدوات عشوائية ---------- */
  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  const rnd = () => Math.random();

  /* ---------- الجولة: هدف مخفي + بول بالحجم المختار ---------- */
  function makeRound(size, rand, targetName) {
    if (typeof size === "function") { rand = size; size = DEFAULT_POOL_SIZE; }
    const random = typeof rand === "function" ? rand : rnd;
    const all = players();
    /* targetName: الكارت اللي اللاعب اختاره بنفسه — البول بيتبني حواليه */
    const forced = targetName ? all.find(p => p.n === targetName) : null;
    const target = forced || all[Math.floor(random() * all.length)];
    const want = Number(size) > 0 ? Math.min(Number(size), all.length) : all.length;
    let names;
    if (want >= all.length) {
      names = shuffle(all.map(p => p.n), random);
    } else {
      const others = all.filter(p => p.n !== target.n);
      const nearCount = Math.max(0, Math.min(want - 1, Math.round((want - 1) * 0.6)));
      const near = shuffle(others.filter(p =>
        p.league === target.league || p.p === target.p || Math.abs(p.r - target.r) <= 6
      ), random).slice(0, nearCount);
      const nearNames = new Set(near.map(p => p.n));
      const rest = shuffle(others.filter(p => !nearNames.has(p.n)), random).slice(0, want - 1 - near.length);
      names = shuffle([target, ...near, ...rest], random).map(p => p.n);
    }
    setQuestions(buildQuestions(names, want));
    return { pool: names, target: target.n, questions: ACTIVE_LIST };
  }

  /* المرشحين الباقيين بعد الإجابات اللي اتقالت */
  function remaining(pool, answers) {
    const known = (answers || []).filter(a => ACTIVE.has(a.id));
    return pool.filter(name => known.every(a => answerFor(a.id, name) === !!a.ok));
  }

  /* أحسن سؤال بيفرّق المرشحين لنصين قريبين */
  function bestQuestion(pool, askedIds) {
    const asked = new Set(askedIds || []);
    let best = null;
    ACTIVE_LIST.forEach(q => {
      if (asked.has(q.id)) return;
      const yes = pool.filter(name => answerFor(q.id, name)).length;
      const no = pool.length - yes;
      if (!yes || !no) return;
      const score = Math.min(yes, no);
      if (!best || score > best.score) best = { id: q.id, score };
    });
    return best ? best.id : null;
  }

  /* الكمبيوتر: بيختار سؤال أو يخمّن. easy بيغلط أكتر، hard بياخد أحسن سؤال دايماً */
  function cpuMove(pool, askedIds, guessesLeft, rand) {
    const random = typeof rand === "function" ? rand : rnd;
    const live = pool.length;
    if (live <= 2 || guessesLeft <= 0) {
      const pick = pool[Math.floor(random() * pool.length)] || null;
      return pick ? { type: "guess", name: pick } : { type: "ask", id: bestQuestion(pool, askedIds) };
    }
    const id = bestQuestion(pool, askedIds);
    if (!id) {
      const pick = pool[Math.floor(random() * pool.length)] || null;
      return { type: "guess", name: pick || null };
    }
    return { type: "ask", id };
  }

  window.GGGuessEngine = {
    POOL_SIZES,
    DEFAULT_POOL_SIZE,
    QUESTION_PLANS,
    GUESSES_PER_ROUND,
    questionsFor,
    players,
    player,
    answerFor,
    makeRound,
    remaining,
    bestQuestion,
    cpuMove,
    buildQuestions,
    setQuestions,
    questions,
    questionText,
    shuffle
  };
})();
