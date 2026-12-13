/* ============================================================================
   engines — محرك الماتش المشترك (js/06c-engines.js)
   كل حسابات اللعب هنا وبس: التكتيك وتأثيره، توليد الأحداث، الأهداف والجزاءات،
   التعب والتبديلات، تقييمات اللاعبين، إحصائيات المباراة، قرارات مدرب الخصم،
   وقواعد النقاط/الريتينج بتاعة الليج.

   الملف ده مابيلمسش الشاشة ولا الـ DOM: بياخد حالة الماتش (CG) من بره، وبيرجّع
   أرقام وأحداث. وضع المدرب (06b) والليج (05b) بيستخدموا نفس المحرك، ومحدش
   فيهم بيعدّل فيه.

     const E = window.ggEngine.create({ CG: CG, sig: SIG, consts: { MAX_SUBS, MAX_TAC } });
     E.recompute(minute); E.buildActions(...); E.teamStats(true); ...
   ========================================================================== */
(function () {
  "use strict";
  if (typeof window === "undefined") return;

  function create(deps) {
    deps = deps || {};
    const CG = deps.CG;                                   /* حالة الماتش الحية */
    const SIG = deps.sig || { v: "" };                     /* بصمة آخر عرض اتبعت للخصم */
    const { MAX_SUBS, MAX_TAC } = deps.consts || {};
const HALF_MS = 30000;

const HALF_MINUTES = 45;

const CHANGE_LEAD = 5;

const XG_SPREAD = 14;

const LEVEL_SPREAD = 8.5;

const XG_MIN = 0.15, XG_MAX = 5;

const RED_ATT = 4.5, RED_DEF = 5.5;

const PEN_CHANCE = 0.34;

const PEN_BASE = 0.76;

const intKey = (g, v) => g + ":" + v;

const scOf = i => { i = Number.isFinite(i) ? i : 50; return i <= 50 ? i / 50 : 1 + (i - 50) / 50 * 0.85; };

const intK = (t, g) => scOf(t && t.int && t.int[intKey(g, t[g])] !== undefined ? t.int[intKey(g, t[g])] : 50);

const WIDE_CODES = { LB: 1, RB: 1, LM: 1, RM: 1, LW: 1, RW: 1 };

const CENTRAL_CODES = { CM: 1, CAM: 1, CDM: 1, ST: 1 };

const PRESS_LEVEL = { high: 1, mid: 0, low: -1 };

const TEMPO_LEVEL = { fast: 1, mid: 0, slow: -1 };

const WIDTH_LEVEL = { wide: 1, mid: 0, narrow: -1 };

const BAL = {
  "build:short": { a: 0, d: -0.434, m: 0.861 },
  "build:direct": { a: 0.421, d: 0.087, m: 0.2 },
  "build:wings": { a: -0.03, d: -0.164, m: 0.888 },
  "press:high": { a: -0.066, d: -0.166, m: 0.818 },
  "press:low": { a: 0.071, d: 0.189, m: 0.828 },
  "tempo:slow": { a: -0.257, d: 0.221, m: 1.147 },
  "tempo:fast": { a: 0.199, d: -0.049, m: 2.763 },
  "width:narrow": { a: -0.357, d: -0.05, m: 0.269 },
  "width:wide": { a: 0.349, d: -0.202, m: 0.759 },
  "trap:on": { a: 0.075, d: 0.187, m: 1.316 },
  "counter:on": { a: 0.541, d: 0.064, m: 0.443 },
  "cpress:on": { a: 0.063, d: -0.153, m: 2.014 },
  "final:cross": { a: -0.054, d: -0.076, m: 0.811 },
  "final:through": { a: -0.145, d: 0.111, m: 0.982 },
  "shoot:long": { a: 0.183, d: 0.111, m: 1.032 },
  "shoot:patient": { a: 0.367, d: -0.309, m: 3 },
  "aggr:soft": { a: 0.01, d: 0.123, m: 1.072 },
  "aggr:hard": { a: -0.154, d: -0.095, m: 1.687 },
  "sweeper:on": { a: -0.477, d: 0.094, m: 1.278 },
  "setpiece:att": { a: -0.184, d: 0.063, m: 0.429 },
  "setpiece:def": { a: 0.02, d: -0.139, m: 1.001 },
  "fbrole:attack": { a: -0.208, d: 0.235, m: 1.208 },
  "fbrole:defend": { a: 0.12, d: -0.14, m: 1.208 },
  "playmaker:on": { a: -0.098, d: 0.285, m: 0.498 },
  "target:on": { a: 0.433, d: 0.164, m: 0.581 },
  "compact:spread": { a: 0.218, d: -0.223, m: 2.562 },
  "compact:compact": { a: -0.238, d: -0.23, m: 0.509 }
  };

const FADE = { att: 3.313, def: 2.543, wT: 0.701, wP: 1.444, wL: 0.2, wC: 0.918 };

const LINE_W = { att: 0.55, def: 0.45 };

/* الخط: تأثير أساسي في كل ماتش، مش بس ضد الكرات المباشرة.
   خط عالي = هجوم وضغط وسيطرة أكتر ومساحة أكبر ورا الظهر، وخط واطي = العكس.
   risk بيزيد لو المدافعين مش مناسبين للارتفاع اللي بتلعبه. */
const LINE_BASE = { att: 0.90, def: 1.10, defHigh: 0.35, risk: 0.10, attack: 0.08, pass: 0.06, intercept: 0.12, oppAcc: 0.015 };

/* وزن ملاءمة الخط في المحرك: fitAtt = 0.5×0.45×curve و fitDef = 0.5×0.80×curve،
   فالصافي على (هجوم + دفاع) ÷ 2 = 0.3125 × curve. رقم القوة بيستخدم نفس الوزن. */
const LINE_FIT_W = 0.3125;

/* جودة الكرات الثابتة: مين مسدد الركنيات والضربات الحرة، مقارنة بمتوسط فريقه.
   +1 = متخصص، 0 = متوسط، -1 = أضعف واحد في الفريق. */
const SETPIECE_XG = 0.45;

const balOf = (g, v) => BAL[g + ":" + v] || null;

const TACTIC_WEIGHT = 1.6;

const fitQ = (a, b) => clampNum((a - b) / 3, -1, 1);

const TACTIC_GROUPS = ["build", "press", "tempo", "width", "trap", "counter", "cpress", "final", "shoot", "aggr", "sweeper", "setpiece", "fbrole", "playmaker", "target", "compact"];

const NEUTRAL_FOR = { build: "none", press: "mid", tempo: "mid", width: "mid", trap: "off", counter: "off", cpress: "off", final: "mid", shoot: "mid", aggr: "mid", sweeper: "off", setpiece: "mid", fbrole: "mid", playmaker: "off", target: "off", compact: "mid" };

const FX_ADD = ["att", "def", "acc", "ontarget", "tackleWin", "offsideAdd", "oppAtt", "oppAcc", "trapQ"];

const FX_MUL = ["attackMul", "passMul", "shotMul", "tackleMul", "crossMul", "interceptMul"];

let SHAPE_AXES = null;

const SHAPE_CYC = 0.08;

const SHAPE_CACHE = {};

const SP_KEYS = ["captain", "pen", "fk", "corner"];

const TIRE_ONSET = 50, TIRE_SPAN = 40;

const tireSide = mine => (mine !== !!CG.guest) ? "H" : "G";

const tireHash = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 9000; };

const tireGroup = role => /^(GK|G)$/.test(role) ? "G" : /B$/.test(role) ? "D" : /^(ST|CF|SS|LW|RW|F)$/.test(role) ? "F" : "M";

const tireAt = (rate, minutesOn) => clampNum(rate * (minutesOn - TIRE_ONSET) / TIRE_SPAN, 0, 1);

const SCORE_ROLE = { st: 1.3, w: 1.05, cf: 0.85, cam: 1.25, cm: 1, cdm: 0.55, cb: 0.8, fb: 0.9, afb: 1.8 };

const ASSIST_ROLE = { st: 0.8, w: 1.5, cf: 1.3, cam: 1.6, cm: 1.1, cdm: 0.8, cb: 0.6, fb: 1.0, afb: 1.7 };

const THROUGH_ROLE = { cam: 1.7, cf: 1.3, cm: 1.0, cdm: 0.8, w: 0.9, st: 0.7, afb: 0.8, fb: 0.6, cb: 0.5 };

const FOCUS_SCORE = { att: 1.2, bal: 1, def: 0.75 };

const PEN_REASONS = [
    { name: "عرقلة", weight: 30 },
    { name: "لمسة يد", weight: 22 },
    { name: "دفع", weight: 16 },
    { name: "إعاقة", weight: 14 },
    { name: "تدخل متأخر", weight: 12 }
  ];

const CARD_REASONS = [
    { name: "عرقلة", weight: 34 },
    { name: "دفع", weight: 20 },
    { name: "إعاقة", weight: 18 },
    { name: "تدخل متأخر", weight: 16 },
    { name: "لمسة يد", weight: 12 }
  ];

const RED_REASONS = [
    { name: "تدخل عنيف", weight: 46 },
    { name: "إعاقة واضحة", weight: 24 },
    { name: "لمسة يد متعمدة", weight: 18 },
    { name: "إهانة الحكم", weight: 12 }
  ];

const initialOf = name => (String(name || "?").trim().charAt(0) || "?");
/* شعار الفريق في شاشة المباراة والإحصائيات: شعار النادي الحقيقي من هوية الفريق لو موجود، وإلا أول حرف من الاسم */
function matchCrestHTML(identity, name, opp) {
  const cls = "ggm-crest" + (opp ? " opp" : "");
  try {
    if (window.GGTeamIdentity && typeof window.GGTeamIdentity.crestSVG === "function") {
      /* الهوية لو موجودة، وإلا اسم الفريق نفسه لو هو اسم نادي معروف */
      const crest = window.GGTeamIdentity.crestSVG(identity || { name }, 34);
      if (crest) return `<div class="${cls} ggm-crest-img">${crest}</div>`;
    }
  } catch (e) { }
  return `<div class="${cls}">${esc(initialOf(name))}</div>`;
}

const STAT_ROWS = [
    { key: "poss", label: "الاستحواذ", suffix: "%" },
    { key: "shots", label: "التسديدات" },
    { key: "onTarget", label: "التسديدات على المرمى" },
    { key: "fouls", label: "الأخطاء" },
    { key: "offsides", label: "التسلل" },
    { key: "corners", label: "الركنيات" },
    { key: "freeKicks", label: "الركلات الحرة" },
    { key: "passes", label: "التمريرات" },
    { key: "passesOk", label: "التمريرات الناجحة" },
    { key: "crosses", label: "العرضيات" },
    { key: "interceptions", label: "الاعتراضات" },
    { key: "tackles", label: "التدخلات" },
    { key: "saves", label: "التصديات" }
  ];

const PITCH_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18"/><circle cx="12" cy="12" r="3.2"/></svg>`;

const usedName = name => CG.used.indexOf(name) >= 0;

const offInfo = (name, mine) => (name && CG.off ? CG.off[sk(mine !== false, name)] : null);

const isOff = (name, mine, minute) => {
    const info = offInfo(name, mine);
    if (!info) return false;
    return minute === undefined ? true : minute >= info.m;
  };

const AI_SUB_GAP = 4;

const inMatchOpts = g => { const m = GROUP_META[g]; return m ? (m.opts || (m.toggle ? TRAP_OPTIONS : null)) : null; };

const TAC_LIVE = ["press", "build", "tempo", "width", "final", "shoot", "compact", "aggr", "fbrole", "setpiece", "counter", "trap", "cpress", "playmaker", "target", "sweeper"];

const ACTION_RATE = {
    passes:  { G: 0.10, D: 0.55, M: 0.80, F: 0.34 },
    tackles: { G: 0.00, D: 0.032, M: 0.025, F: 0.009 },
    key:     { G: 0.00, D: 0.020, M: 0.045, F: 0.050 },
    shots:   { G: 0.00, D: 0.005, M: 0.020, F: 0.045 }
  };

const ATTACK_RATE = 0.45, SHOT_RATE = 0.30, PASS_BASE = 450;

const OWN_GOAL_BASE = 0.008;

const VOL_BASE_XG = 1.3, VOL_EXP = 0.85, VOL_MIN = 0.3, VOL_MAX = 1.5;

const sk = (mine, name) => (mine ? "m:" : "o:") + name;

const evMine = event => (typeof event.mine === "boolean" ? event.mine : !!event.me);

const THROUGH_PASSER = { M: 7.4, F: 2.0, D: 0.6, G: 0 };

const THROUGH_TARGET = {
    M: { F: 7.0, M: 2.6, D: 0.4, G: 0 },
    F: { F: 5.5, M: 4.2, D: 0.3, G: 0 },
    D: { M: 6.0, F: 3.4, D: 0.6, G: 0 }
  };

let lastPreviewSig = "";

const TACTIC_ROLES = {
    G: [["gk", "حارس مرمى"], ["sweeper", "حارس متقدم"]],
    D: [["cb", "قلب دفاع"], ["fb", "ظهير"], ["afb", "ظهير هجومي"]],
    M: [["cdm", "ارتكاز"], ["cm", "وسط"], ["cam", "صانع لعب"]],
    F: [["st", "مهاجم"], ["w", "جناح"], ["cf", "مهاجم متراجع"]]
  };

const TACTIC_ROLE_MATCH = {
    gk: ["GK"], sweeper: ["GK"], cb: ["CB"], fb: ["LB", "RB"], afb: ["LB", "RB"],
    cdm: ["CDM"], cm: ["CM"], cam: ["CAM"], st: ["ST"], w: ["LW", "RW", "LM", "RM"], cf: ["ST", "CAM"]
  };

const BUILD_OPTIONS = [["short", "من الخلف"], ["direct", "مباشر"], ["wings", "على الأطراف"]];

const PRESS_OPTIONS = [["high", "ضغط عالي"], ["mid", "متوسط"], ["low", "دفاع منخفض"]];

const FOCUS_OPTIONS = [["att", "هجوم"], ["bal", "توازن"], ["def", "دفاع"]];

const TEMPO_OPTIONS = [["slow", "بطيء"], ["mid", "متوازن"], ["fast", "سريع"]];

const WIDTH_OPTIONS = [["narrow", "ضيّق"], ["mid", "متوازن"], ["wide", "عريض"]];

const TRAP_OPTIONS = [["off", "إيقاف"], ["on", "تشغيل"]];

const FINAL_OPTIONS = [["cross", "عرضيات"], ["mid", "متوازن"], ["through", "كرات بينية"]];

const SHOOT_OPTIONS = [["long", "من بعيد"], ["mid", "متوازن"], ["patient", "بصبر"]];

const AGGR_OPTIONS = [["soft", "ناعم"], ["mid", "متوازن"], ["hard", "عنيف"]];

const SETPIECE_OPTIONS = [["att", "هجومية"], ["mid", "متوازنة"], ["def", "دفاعية"]];

const FBROLE_OPTIONS = [["attack", "متقدمون"], ["mid", "متوازن"], ["defend", "ثابتون"]];

const COMPACT_OPTIONS = [["spread", "مفتوح"], ["mid", "متوازن"], ["compact", "متراص"]];

const GROUP_META = {
    build: { title: "أسلوب البناء", opts: BUILD_OPTIONS },
    tempo: { title: "إيقاع اللعب", opts: TEMPO_OPTIONS },
    width: { title: "عرض الهجوم", opts: WIDTH_OPTIONS },
    final: { title: "الكرة الأخيرة", opts: FINAL_OPTIONS },
    shoot: { title: "سياسة التسديد", opts: SHOOT_OPTIONS },
    counter: { title: "هجمة مرتدة", toggle: true },
    press: { title: "الأسلوب الدفاعي", opts: PRESS_OPTIONS },
    trap: { title: "مصيدة التسلل", toggle: true },
    cpress: { title: "الضغط بعد فقدان الكرة", toggle: true },
    aggr: { title: "عنف المدافعين", opts: AGGR_OPTIONS },
    compact: { title: "تراصّ الخطوط", opts: COMPACT_OPTIONS },
    playmaker: { title: "التركيز على صانع الألعاب", toggle: true },
    target: { title: "رأس حربة صريح", toggle: true },
    fbrole: { title: "دور الأظهرة", opts: FBROLE_OPTIONS },
    sweeper: { title: "حارس مرمى مكنّس", toggle: true },
    setpiece: { title: "الكرات الثابتة", opts: SETPIECE_OPTIONS }
  };

const NEUTRAL_TACTICS = { build: "short", press: "mid", line: 50, tempo: "mid", width: "mid", trap: "off", counter: "off", cpress: "off", final: "mid", shoot: "mid", aggr: "mid", sweeper: "off", setpiece: "mid", fbrole: "mid", playmaker: "off", target: "off", compact: "mid", int: {} };

const ROLE_LABEL = {};

Object.keys(TACTIC_ROLES).forEach(group => TACTIC_ROLES[group].forEach(pair => { ROLE_LABEL[pair[0]] = pair[1]; }));

const clampNum = (value, min, max) => Math.min(max, Math.max(min, value));

const labelOf = (pairs, id) => (pairs.find(pair => pair[0] === id) || pairs[0])[1];

const ROLE_CODE_LINE = { gk: "G", sweeper: "G", cb: "D", fb: "D", afb: "D", cdm: "M", cm: "M", cam: "M", st: "F", w: "F", cf: "F" };

const NATURAL_LINE = { GK: "G", CB: "D", LB: "D", RB: "D", CDM: "M", CM: "M", CAM: "M", LM: "M", RM: "M", LW: "F", RW: "F", ST: "F", CF: "F" };

const allowedLines = player => {
    const roles = [player.role, ...(player.alt || [])];
    const lines = roles.map(role => NATURAL_LINE[role]).filter(Boolean);
    return Array.from(new Set(lines));
  };

const shortName = name => {
    const parts = String(name || "").trim().split(/\s+/);
    return parts.length > 1 ? parts[parts.length - 1] : (parts[0] || "");
  };

const LINE_BAND = { G: [80, 96], D: [56, 80], M: [30, 56], F: [8, 30] };

const ZONE_CELLS = [
    { code: "LW", x: 20, y: 12 }, { code: "ST", x: 50, y: 12 }, { code: "RW", x: 80, y: 12 },
    { code: "LM", x: 15, y: 31 }, { code: "CAM", x: 50, y: 30 }, { code: "RM", x: 85, y: 31 },
    { code: "CM", x: 50, y: 45 },
    { code: "CDM", x: 50, y: 57 },
    { code: "LB", x: 15, y: 70 }, { code: "CB", x: 50, y: 70 }, { code: "RB", x: 85, y: 70 },
    { code: "GK", x: 50, y: 88 }
  ];

const lineOfSlot = index => {
    const slot = CG.slots[index];
    return (typeof slot === "string" ? slot : (slot && slot.group)) || "M";
  };

function cm(mine) { return CG.guest ? !mine : !!mine; }

function oppPlayers() {
    const o = CG.opp || {};
    if (CG.online && Array.isArray(o.players) && o.players.length && o.players.every(Boolean)) return o.players.slice();
    return (o.names || []).map(name => findPlayer(name));
  }

/* بشتّت بذرة واحدة لستريمين مستقلين: واحد لكل فريق. */
function mixSeed(seed, tag) {
    let h = (seed ^ Math.imul(tag, 0x9E3779B1)) | 0;
    h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B);
    h ^= h >>> 13;
    h = Math.imul(h, 0xC2B2AE35);
    h ^= h >>> 16;
    return h >>> 0;
  }

function hashRoll(seed, minute, salt) {
    let h = (seed ^ Math.imul(minute + 1, 0x9E3779B1) ^ Math.imul(salt, 0x85EBCA6B)) | 0;
    h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D);
    h ^= h >>> 12;
    h = Math.imul(h, 0x297A2D39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

/* ===== إحصائيات الكارت (ATK/MID/DEF/GK) في المحاكاة =====
   كل لاعب بيدخل حساب قوة فريقه بالإحصائية اللي بتخص المركز اللي بيلعب فيه:
   مهاجم → ATK، وسط → MID، مدافع → DEF، حارس → GK.
   اللي بيتحرك هو الفرق بين إحصائية اللاعب ومتوسط نفس الإحصائية لنفس مركزه في الكتالوج،
   مش الإحصائية نفسها: الكارت اللي إحصائياته زي باقي مركزه بيفضل زي ما هو فالتوازن ما بيتكسرش،
   والكارت اللي إحصائياته معدّلة (زي نجوم تاريك) بيفرق فعلًا.
   الكروت اللي مش من الكارت ميكر (مفيش عندها stats) بتاخد صفر، يعني نفس اللعب القديم بالظبط. */
const STAT_KEY_BY_GROUP = { F: "atk", M: "mid", D: "def", G: "gk" };
const STAT_W = 0.5;        /* وزن فرق الإحصائية عن متوسط مركزها */
const STAT_CAP = 6;        /* أقصى فرق (بالزيادة أو النقص) على تقييم اللاعب في الخط */
const STAT_GOAL_W = 0.015; /* تأثير ATK على مين بيسجل جوه الفريق */
let STAT_MEAN = null;

/* متوسط (إحصائية - تقييم) لكل مركز ولكل إحصائية، بيتحسب من الكتالوج نفسه مرة واحدة */
function statMeans() {
    if (STAT_MEAN) return STAT_MEAN;
    const acc = {};
    (typeof P !== "undefined" && Array.isArray(P) ? P : []).forEach(player => {
      if (!player || !player.stats || !Number.isFinite(player.r)) return;
      const group = player.p || "M";
      ["atk", "mid", "def", "gk"].forEach(key => {
        const value = Number(player.stats[key]);
        if (!Number.isFinite(value)) return;
        const id = group + ":" + key;
        (acc[id] || (acc[id] = [])).push(value - player.r);
      });
    });
    STAT_MEAN = {};
    Object.keys(acc).forEach(id => {
      const list = acc[id];
      STAT_MEAN[id] = list.reduce((sum, value) => sum + value, 0) / list.length;
    });
    return STAT_MEAN;
  }

/* فرق إحصائية معيّنة للاعب عن متوسط نفس الإحصائية لمركزه الأصلي */
function statGap(player, key) {
    const stats = player && player.stats;
    if (!key || !stats || !Number.isFinite(player.r)) return 0;
    const value = Number(stats[key]);
    if (!Number.isFinite(value)) return 0;
    const mean = statMeans()[(player.p || "M") + ":" + key];
    if (!Number.isFinite(mean)) return 0;
    return clampNum(value, 1, 99) - (player.r + mean);
  }

/* تقييم اللاعب في الخط اللي بيلعبه، معدّل بفرق إحصائية المركز ده */
function statRating(player, group, rating) {
    const base = Number.isFinite(rating) ? rating : (player && player.r);
    if (!player || !Number.isFinite(base)) return base;
    const key = STAT_KEY_BY_GROUP[group] || STAT_KEY_BY_GROUP[player.p] || null;
    return base + clampNum(statGap(player, key) * STAT_W, -STAT_CAP, STAT_CAP);
  }

/* مين بيسجل: صاحب ATK أعلى من متوسط مركزه بياخد نصيب أكبر من أهداف فريقه */
function statGoalMul(player) {
    if (!player) return 1;
    return clampNum(1 + statGap(player, "atk") * STAT_GOAL_W, 0.9, 1.12);
  }

function lineAverages(players, slots, roles) {
    const acc = { G: [], D: [], M: [], F: [] };
    (players || []).forEach((player, index) => {
      if (!player) return;
      const group = slots[index] || player.p || "M";
      const role = roles ? roles[index] : null;
      const value = typeof slotEffectiveRating === "function" ? slotEffectiveRating(player, role, group) : player.r;
      const rating = statRating(player, group, Number.isFinite(value) ? value : player.r);
      (acc[group] || (acc[group] = [])).push(rating);
    });
    const mean = list => list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null;
    const blended = weights => {
      let sum = 0, weight = 0;
      Object.keys(weights).forEach(group => {
        const value = mean(acc[group] || []);
        if (value === null) return;
        sum += value * weights[group];
        weight += weights[group];
      });
      return weight ? sum / weight : 0;
    };
    return { att: blended({ F: 1, M: 0.6, D: 0.12 }), def: blended({ G: 0.35, D: 1, M: 0.5 }) };
  }

function tacticSplit(breakdown, tactics) {
    const height = (tactics.line - 50) / 50;
    const kb = intK(tactics, "build"), kp = intK(tactics, "press");
    const gain = Math.pow(kb, 0.9), gp = Math.pow(kp, 0.9);
    const shapeAtt = (tactics.build === "direct" ? 0.8 * gain : tactics.build === "wings" ? 0.6 * gain : tactics.build === "short" ? -0.3 * gain : 0)
      + (tactics.press === "high" ? 1.0 * gp : tactics.press === "low" ? -0.9 * gp : 0)
      + LINE_W.att * height;
    const shapeDef = (tactics.build === "short" ? 0.3 * gain : tactics.build === "wings" ? -0.1 * gain : tactics.build === "direct" ? -0.2 * gain : 0)
      + (tactics.press === "low" ? 1.0 * gp : tactics.press === "high" ? -0.8 * Math.pow(kp, 1.25) : 0)
      - LINE_W.def * height;
    const fitAtt = 0.5 * (0.75 * breakdown.build + 0.45 * breakdown.press + 0.45 * breakdown.line);
    const fitDef = 0.5 * (0.30 * breakdown.press + 0.80 * breakdown.line);
    const att = shapeAtt + fitAtt + (breakdown.playersAtt || 0);
    const def = shapeDef + fitDef + (breakdown.playersDef || 0);
    return { att: clampNum(att, -3, 3), def: clampNum(def, -3, 3) };
  }

function tacticMid(t) {
    const k = g => Math.pow(intK(t, g), 0.9);
    let m = 0;
    if (t.build === "short") m += 0.5 * k("build"); else if (t.build === "direct") m -= 0.5 * k("build");
    if (t.press === "high") m += 0.3 * k("press");
    if (t.cpress === "on") m += 0.4 * k("cpress");
    if (t.playmaker === "on") m += 0.8 * k("playmaker");
    if (t.target === "on") m -= 0.2 * k("target");
    if (t.compact === "compact") m += 0.4 * k("compact"); else if (t.compact === "spread") m -= 0.4 * k("compact");
    if (t.width === "narrow") m += 0.3 * k("width"); else if (t.width === "wide") m -= 0.3 * k("width");
    if (t.fbrole === "attack") m -= 0.3 * k("fbrole"); else if (t.fbrole === "defend") m += 0.2 * k("fbrole");
    return m;
  }

function sideProfile(players, slots, roles) {
    const all = [], wide = [], central = [], back = [], front = [], keeper = [], midl = [], pm = [], st = [];
    (players || []).forEach((player, index) => {
      if (!player) return;
      const group = (slots && slots[index]) || player.p || "M";
      const role = roles ? roles[index] : null;
      const value = typeof slotEffectiveRating === "function" ? slotEffectiveRating(player, role, group) : player.r;
      const rating = statRating(player, group, Number.isFinite(value) ? value : player.r);
      all.push(rating);
      if (WIDE_CODES[role]) wide.push(rating);
      if (CENTRAL_CODES[role]) central.push(rating);
      if (group === "D" || group === "G") back.push(rating);
      if (group === "F") front.push(rating);
      if (group === "G") keeper.push(rating);
      if (group === "M") midl.push(rating);
      if (role === "CM" || role === "CAM" || role === "CDM") pm.push(rating);
      if (role === "ST" || role === "CF" || group === "F") st.push(rating);
    });
    const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;
    const team = all.length ? mean(all) : 0;
    return {
      team: team,
      wide: wide.length ? mean(wide) : team,
      central: central.length ? mean(central) : team,
      back: back.length ? mean(back) : team,
      front: front.length ? mean(front) : team,
      gk: keeper.length ? mean(keeper) : team,
      mid: midl.length ? mean(midl) : team,
      playmaker: pm.length ? Math.max.apply(null, pm) : team,
      striker: st.length ? Math.max.apply(null, st) : team,
      wideShare: wide.length / Math.max(1, all.length - 1)
    };
  }

function oppTacticsFor(seed) {
    const pick = (salt, list) => list[Math.floor(hashRoll(seed, 0, salt) * list.length)];
    const t = {
      build: pick(901, ["short", "direct", "wings"]),
      press: pick(902, ["high", "mid", "mid", "low"]),
      line: Math.round(35 + hashRoll(seed, 0, 903) * 35),
      tempo: pick(904, ["slow", "mid", "mid", "fast"]),
      width: pick(905, ["narrow", "mid", "mid", "wide"]),
      trap: hashRoll(seed, 0, 906) < 0.3 ? "on" : "off",
      counter: hashRoll(seed, 0, 907) < 0.25 ? "on" : "off",
      cpress: hashRoll(seed, 0, 908) < 0.3 ? "on" : "off",
      final: pick(909, ["cross", "mid", "mid", "through"]),
      shoot: pick(910, ["long", "mid", "mid", "patient"]),
      aggr: pick(911, ["soft", "mid", "mid", "hard"]),
      sweeper: hashRoll(seed, 0, 912) < 0.2 ? "on" : "off",
      setpiece: pick(913, ["att", "mid", "mid", "def"]),
      fbrole: pick(914, ["attack", "mid", "mid", "defend"]),
      playmaker: hashRoll(seed, 0, 915) < 0.3 ? "on" : "off",
      target: hashRoll(seed, 0, 916) < 0.25 ? "on" : "off",
      compact: pick(917, ["spread", "mid", "mid", "compact"])
    };
    const intn = {};
    TACTIC_GROUPS.forEach((g, n) => { if (t[g] !== NEUTRAL_FOR[g]) intn[intKey(g, t[g])] = Math.round(35 + hashRoll(seed, 0, 930 + n) * 50); });
    t.int = intn;
    t.roles = {}; t.focus = {}; t.spots = {};
    return t;
  }

/* ارتفاع الخط: معادلة واحدة للمحرك ولرقم القوة اللي على الشاشة.
   L = مقدار الارتفاع (-1 واطي … +1 عالي)، fit = قد إيه الخط مناسب لمدافعينك،
   k = شدة التكتيك بنفس منطق باقي التكتيكات (intK). */
function lineModel(tactics, teamAvg, defAvg) {
    const line = clampNum(Number(tactics && tactics.line !== undefined ? tactics.line : 50), 0, 100);
    const optimal = clampNum(50 + ((defAvg || 0) - (teamAvg || 0)) * 8, 20, 80);
    const L = (line - 50) / 50;
    const fit = clampNum(1 - Math.abs(line - optimal) / 50, -1, 1);
    const bad = clampNum(1 - fit, 0, 1.2);
    const k = intK(tactics || {}, "line");
    const dAtt = LINE_BASE.att * L * k;
    const dDef = -(LINE_BASE.def * Math.min(L, 0) * k) - (LINE_BASE.defHigh + LINE_BASE.risk * bad) * Math.max(L, 0) * k;
    return { line: line, L: L, optimal: optimal, fit: fit, bad: bad, k: k, dAtt: dAtt, dDef: dDef };
  }

function trapQuality(t, o, P, Q) {
    const L = (t.line - 50) / 50, oT = TEMPO_LEVEL[o.tempo] || 0;
    return clampNum(0.3 + 0.8 * L + 0.7 * clampNum((P.back - Q.front) / 4, -1, 1)
      - 0.35 * (o.build === "direct" ? 1 : 0) + 0.2 * (o.build === "short" ? 1 : 0) - 0.2 * Math.max(oT, 0), -1, 1);
  }

function tacticFxRaw(t, o, P, Q) {
    const pr = PRESS_LEVEL[t.press] || 0, opr = PRESS_LEVEL[o.press] || 0;
    const T = TEMPO_LEVEL[t.tempo] || 0, oT = TEMPO_LEVEL[o.tempo] || 0;
    const W = WIDTH_LEVEL[t.width] || 0;
    const L = (t.line - 50) / 50, oL = (o.line - 50) / 50;
    const wideQ = fitQ(P.wide, P.team), cenQ = fitQ(P.central, P.team), fwdQ = fitQ(P.front, P.team), backQ = fitQ(P.back, P.team);
    const fx = { att: 0, def: 0, attackMul: 1, passMul: 1, acc: 0, shotMul: 1, ontarget: 0, tackleMul: 1, tackleWin: 0, offsideAdd: 0, oppAtt: 0, oppAcc: 0, trapQ: 0, crossMul: 1, interceptMul: 1 };
    /* أسلوب البناء: بيتقابل مع ضغط الخصم */
    if (t.build === "short") {
      fx.att += 0.55 * cenQ - 0.7 * opr; fx.def += 0.3;
      fx.attackMul *= 0.94; fx.passMul *= 1.3; fx.acc += 0.04; fx.ontarget += 0.03;
    } else if (t.build === "direct") {
      fx.att += 0.55 * fwdQ + 0.7 * opr - 1.0; fx.def -= 0.7;
      fx.attackMul *= 1.08; fx.passMul *= 0.6; fx.acc -= 0.06; fx.shotMul *= 1.12; fx.ontarget -= 0.03;
    } else if (t.build === "wings") {
      fx.att += 0.45 * wideQ + 0.35 * W - 0.4; fx.passMul *= 0.9; fx.acc -= 0.01;
    }
    /* الإيقاع: السريع بيفتح المباراة وبيزوّد الهجمات، ودقته أقل وبيتعب */
    fx.att += 0.9 * T; fx.def -= 0.7 * T;
    fx.attackMul *= 1 + 0.14 * T; fx.passMul *= 1 + 0.10 * T; fx.acc -= 0.03 * T; fx.shotMul *= 1 + 0.05 * T;
    /* العرض: العريض أحسن ضد خصم ضيّق، والضيّق أحسن ضد خصم كتير أطراف */
    const cover = clampNum((Q.wideShare - 0.4) * 4, -1.5, 1.5);
    if (W > 0) { fx.att += 0.7 + 0.8 * wideQ - 1.0 * cover; fx.def -= 0.8 - 0.3 * backQ; fx.shotMul *= 1.05; fx.ontarget -= 0.03; }
    else if (W < 0) { fx.att += 0.0 + 0.8 * cenQ + 1.0 * cover; fx.def += 0.3; fx.ontarget += 0.03; }
    /* الضغط: بيزوّد التدخلات وبيخرّب دقة تمرير الخصم، وبيتعب */
    fx.tackleMul *= 1 + 0.3 * pr;
    /* ضغط عالي بيسرق الكرة من اللي بيبني من الخلف، وبيتكشف قدام الكرات المباشرة */
    if (pr > 0) { fx.att += o.build === "short" ? 0.7 : 0; fx.def -= o.build === "direct" ? 0.6 : 0; }
    fx.oppAcc += -0.04 * Math.max(pr, 0) + 0.01 * Math.max(-pr, 0);
    /* ارتفاع الخط: بيأثر في كل ماتش. خط عالي = هجوم وضغط وسيطرة أكتر،
       ومساحة أكبر ورا الظهر. خط واطي = العكس. */
    const lm = lineModel(t, P.team, P.back);
    if (Math.abs(lm.L) > 1e-9) {
      fx.att += lm.dAtt;
      fx.def += lm.dDef;
      fx.attackMul *= 1 + LINE_BASE.attack * lm.L * lm.k;
      fx.passMul *= 1 + LINE_BASE.pass * lm.L * lm.k;
      fx.interceptMul *= 1 + LINE_BASE.intercept * lm.L * lm.k;
      fx.oppAcc += LINE_BASE.oppAcc * lm.L * lm.k;
      fx.oppAtt += -0.40 * lm.L * lm.k;
    }
    /* والخط العالي كمان مكشوف قدّام الكرات المباشرة والإيقاع السريع */
    fx.def -= 0.70 * L * (o.build === "direct" ? 1 : 0) + 0.30 * L * Math.max(oT, 0);
    /* مصيدة التسلل: بتنجح بخط عالي ومدافعين أقوى من مهاجمي الخصم، وبتفشل بخط واطي أو ضد الكرات المباشرة */
    if (t.trap === "on") {
      const q = trapQuality(t, o, P, Q);
      fx.trapQ = q; fx.def -= 0.5;
      fx.oppAtt += q >= 0 ? -1.3 * q : -1.7 * q;
    }
    /* ---------- الدفعة الثانية ---------- */
    const oL1 = Math.max(oL, 0), oLow = Math.max(-oL, 0), oprHi = Math.max(opr, 0), oprLo = Math.max(-opr, 0);
    const oTrapQ = o.trap === "on" ? trapQuality(o, t, Q, P) : 0;
    const oBackQ = clampNum((Q.back - P.front) / 4, -1, 1);
    const gkQ = fitQ(Q.gk, Q.team);
    /* هجمة مرتدة: بتنجح ضد فريق خطه عالي أو بيضغط، وبتفشل ضد دفاع منخفض */
    if (t.counter === "on") {
      fx.att += (1.4 * oL1 + 0.6 * oprHi) * (1 + 0.4 * fwdQ) - 0.9 * oLow - 0.4 * oprLo - 0.4 * Math.max(-T, 0) - 1.1;
      fx.def += 0.3; fx.attackMul *= 0.88; fx.passMul *= 0.85; fx.ontarget += 0.04; fx.shotMul *= 0.95;
    }
    /* المنافس بيعمل هجمة مرتدة: خطك العالي وضغطك بيتحاسبوا */
    if (o.counter === "on") {
      fx.def -= (0.9 * Math.max(L, 0) + 0.5 * Math.max(pr, 0) + 0.3 * Math.max(T, 0)) * (1 - 0.3 * backQ);
    }
    /* الضغط بعد فقدان الكرة: بيسترد الكرة بسرعة بس بيسيب فراغات وبيتعب */
    if (t.cpress === "on") {
      fx.att += 0.8 + (o.build === "short" ? 0.4 : 0); fx.tackleMul *= 1.15; fx.oppAcc -= 0.02;
      fx.def -= 0.4 + (o.counter === "on" ? 0.8 : 0);
    }
    /* الكرة الأخيرة: العرضيات بتتخطى المصيدة، والبينيات بتقع فيها */
    if (t.final === "cross") {
      fx.att += 0.5 * wideQ + 0.4 * Math.max(W, 0) - 0.5 * Math.max(-W, 0) - 0.7 * Math.max(oBackQ, 0) + 0.4 * Math.max(-oBackQ, 0) + 0.5 * Math.max(oTrapQ, 0);
      fx.shotMul *= 1.1; fx.ontarget -= 0.04; fx.offsideAdd -= 0.02;
    } else if (t.final === "through") {
      fx.att += -0.4 + 0.6 * fwdQ + 0.3 * cenQ + 0.4 * oL1 + 0.2 * Math.max(-W, 0) - 1.1 * Math.max(oTrapQ, 0) + 0.8 * Math.max(-oTrapQ, 0);
      fx.shotMul *= 0.92; fx.ontarget += 0.04; fx.passMul *= 1.05; fx.acc -= 0.02; fx.offsideAdd += 0.04;
    }
    /* سياسة التسديد: من بعيد بتنفع ضد دفاع منخفض وحارس ضعيف، والصبر بيحتاج مهاجمين أقوياء */
    if (t.shoot === "long") {
      fx.att += -0.4 - 0.7 * gkQ + 0.8 * oLow + 0.4 * oprLo;
      fx.shotMul *= 1.35; fx.ontarget -= 0.07;
    } else if (t.shoot === "patient") {
      fx.att += -0.4 + 0.4 * fwdQ - 0.7 * oLow + 0.3 * oL1;
      fx.shotMul *= 0.8; fx.ontarget += 0.05;
    }
    /* عنف المدافعين: أقوى في الدفاع وأكتر كروت، والأعنف بيدي الخصم ضربات حرة */
    const A = t.aggr === "hard" ? 1 : t.aggr === "soft" ? -1 : 0;
    if (A !== 0) {
      fx.tackleMul *= 1 + 0.25 * A; fx.tackleWin += 0.05 * A;
      fx.def += 0.5 * A; if (A < 0) fx.att += 0.25;
      fx.oppAtt += 0.4 * Math.max(A, 0);
      fx.oppAcc -= 0.02 * Math.max(A, 0) * (o.build === "short" ? 1 : 0);
    }
    /* العرضيات والاعتراضات: أرقام حقيقية بتتعد في المحاكاة */
    if (t.final === "cross") fx.crossMul *= 2.0; else if (t.final === "through") fx.crossMul *= 0.6;
    if (t.build === "wings") fx.crossMul *= 1.6; else if (t.build === "short") fx.crossMul *= 0.8; else if (t.build === "direct") fx.crossMul *= 0.85;
    if (t.width === "wide") fx.crossMul *= 1.35; else if (t.width === "narrow") fx.crossMul *= 0.7;
    if (t.fbrole === "attack") fx.crossMul *= 1.4; else if (t.fbrole === "defend") fx.crossMul *= 0.8;
    if (t.target === "on") fx.crossMul *= 1.2;
    if (t.press === "high") fx.interceptMul *= 1.25; else if (t.press === "low") fx.interceptMul *= 0.85;
    if (t.compact === "compact") fx.interceptMul *= 1.2; else if (t.compact === "spread") fx.interceptMul *= 0.85;
    if (t.sweeper === "on") fx.interceptMul *= 1.1;
    if (t.cpress === "on") fx.interceptMul *= 1.15;
    if (t.aggr === "hard") fx.interceptMul *= 1.1;
    /* ---------- الدفعة الثالثة ---------- */
    const strongBack = clampNum((Q.back - P.striker) / 4, -1, 1);
    const pmQ = clampNum((P.playmaker - P.team) / 4, -1, 1);
    if (t.sweeper === "on") {
      fx.def += 0.5 + 0.8 * fitQ(P.gk, P.team) + 0.5 * (o.build === "direct" ? 1 : 0) + 0.3 * (o.final === "through" ? 1 : 0) + 0.3 * Math.max(L, 0);
      fx.def -= 0.5 * (o.shoot === "long" ? 1 : 0);
      fx.att -= 0.15; fx.passMul *= 1.03;
    }
    if (t.setpiece === "att") { fx.att += 0.3 + 0.4 * fwdQ; fx.def -= 0.5; fx.shotMul *= 1.04; }
    else if (t.setpiece === "def") { fx.def += 0.4 + 0.3 * backQ; fx.att -= 0.4; }
    if (t.fbrole === "attack") {
      fx.att += 0.45 + 0.5 * wideQ + 0.3 * Math.max(W, 0);
      fx.def -= 0.6 + (o.counter === "on" ? 0.8 : 0) - 0.3 * backQ;
    } else if (t.fbrole === "defend") { fx.def += 0.45 + 0.2 * backQ; fx.att -= 0.4; }
    if (t.playmaker === "on") {
      fx.att += -0.05 + 0.7 * pmQ - 0.7 * oprHi + 0.3 * oprLo; fx.def -= 0.3; fx.passMul *= 1.1;
    }
    if (t.target === "on") {
      fx.att += -0.9 + 0.3 * (t.build === "direct" ? 1 : 0) + 0.3 * (t.final === "cross" ? 1 : 0) + 0.3 * fwdQ - 0.7 * Math.max(strongBack, 0) + 0.4 * Math.max(-strongBack, 0);
      fx.def -= 0.2; fx.shotMul *= 1.05; fx.ontarget += 0.02; fx.passMul *= 0.97;
    }
    if (t.compact === "compact") {
      fx.def += 0.6 + 0.6 * (o.final === "through" ? 1 : 0) + 0.4 * (o.width === "narrow" ? 1 : 0) - 0.7 * (o.width === "wide" ? 1 : 0) - 0.7 * (o.final === "cross" ? 1 : 0);
      fx.att -= 0.3;
    } else if (t.compact === "spread") {
      fx.def += -0.4 + 0.7 * (o.width === "wide" ? 1 : 0) + 0.7 * (o.final === "cross" ? 1 : 0) - 0.6 * (o.final === "through" ? 1 : 0);
      fx.att += 0.3; fx.tackleMul *= 1.05;
    }
    /* الإرهاق: بعد الدقيقة ٥٠ بيزيد الحمل (سريع/ضغط عالي/خط عالي) وبينقص الهجوم والدفاع.
       الفريق الأضعف بيتعب أسرع. الإيقاع البطيء والدفاع المنخفض بيحافظوا على الطاقة. */
    const load = FADE.wT * Math.max(T, 0) + FADE.wP * Math.max(pr, 0) + FADE.wL * Math.max(L, 0) + (t.cpress === "on" ? FADE.wC : 0);
    const fresh = -(Math.min(T, 0) + Math.min(pr, 0)) + (t.counter === "on" ? 0.4 : 0);
    const stamina = clampNum(1.25 - (P.team - 75) / 40, 0.7, 1.4);
    fx.fade = minute => {
      const r = clampNum((minute - 50) / 40, 0, 1);
      return { att: -FADE.att * r * load * stamina + 0.4 * r * fresh, def: -FADE.def * r * load * stamina + 0.3 * r * fresh };
    };
    return fx;
  }

function tacticFx(t, o, P, Q) {
    const full = tacticFxRaw(t, o, P, Q);
    const res = Object.assign({}, full);
    const fades = [];
    const apply = (k, g, w, own) => {
      FX_ADD.forEach(key => {
        const d = full[key] - w[key];
        if (!d) return;
        let scale = k;
        if (own && (key === "att" || key === "def" || key === "oppAtt")) {
          const good = key === "oppAtt" ? d < 0 : d > 0;
          scale = Math.pow(k, good ? 0.9 : 1.25);
        }
        res[key] += (scale - 1) * d;
      });
      FX_MUL.forEach(key => {
        const ratio = full[key] / w[key];
        if (ratio > 0 && ratio !== 1) res[key] *= Math.pow(ratio, k - 1);
      });
      fades.push({ k: k, w: w.fade });
    };
    /* أثر تكتيكك أنت (بيتكبّر أو بيتصغّر بشدتك) */
    TACTIC_GROUPS.forEach(g => {
      if (t[g] === NEUTRAL_FOR[g] || t[g] === undefined) return;
      const k = intK(t, g);
      const b = balOf(g, t[g]);
      if (Math.abs(k - 1) < 1e-6 && !b) return;
      const w = tacticFxRaw(Object.assign({}, t, { [g]: NEUTRAL_FOR[g] }), o, P, Q);
      if (Math.abs(k - 1) >= 1e-6) apply(k, g, w, true);
      if (b) {
        const f0 = tacticFxRaw(t, NEUTRAL_TACTICS, P, P), w0 = tacticFxRaw(Object.assign({}, t, { [g]: NEUTRAL_FOR[g] }), NEUTRAL_TACTICS, P, P);
        ["att", "def"].forEach(key => { res[key] += (b.m - 1) * ((full[key] - w[key]) - (f0[key] - w0[key])) + (key === "att" ? b.a : b.d) * k; });
      }
    });
    /* أثر تكتيك المنافس عليك (بيتكبّر أو بيتصغّر بشدة المنافس نفسه) */
    TACTIC_GROUPS.forEach(g => {
      if (o[g] === NEUTRAL_FOR[g] || o[g] === undefined) return;
      const k = intK(o, g);
      const b = balOf(g, o[g]);
      if (Math.abs(k - 1) < 1e-6 && !b) return;
      const ow = Object.assign({}, o, { [g]: NEUTRAL_FOR[g] });
      const w = tacticFxRaw(t, ow, P, Q);
      if (Math.abs(k - 1) >= 1e-6) apply(Math.min(k, 1.25), g, w, false);
      if (b) {
        const f0 = tacticFxRaw(NEUTRAL_TACTICS, o, P, Q), w0 = tacticFxRaw(NEUTRAL_TACTICS, ow, P, Q);
        ["att", "def"].forEach(key => { res[key] += (b.m - 1) * ((full[key] - w[key]) - (f0[key] - w0[key])); });
      }
    });
    res.fade = minute => {
      const b = full.fade(minute), out = { att: b.att, def: b.def };
      fades.forEach(f => { const x = f.w(minute); out.att += (f.k - 1) * (b.att - x.att); out.def += (f.k - 1) * (b.def - x.def); });
      return out;
    };
    /* سيطرة الوسط: فرق تقييم الوسط (مع أثر التكتيك) بتأثر على عدد الهجمات والتمرير بس */
    const e = (P.mid + tacticMid(t)) - (Q.mid + tacticMid(o));
    res.attackMul *= clampNum(1 + 0.012 * e, 0.85, 1.15);
    res.passMul *= clampNum(1 + 0.02 * e, 0.8, 1.2);
    return res;
  }

function mixFx(own, other) {
    const out = Object.assign({}, own);
    out.att = own.att + other.oppAtt;
    out.acc = own.acc + other.oppAcc;
    out.offsideRate = Math.max(0.02, 0.06 + 0.09 * Math.max(0, other.trapQ) + own.offsideAdd);
    out.shotMul = own.shotMul * (other.trapQ < 0 ? 1 - 0.25 * other.trapQ : 1);
    out.att = clampNum(out.att * TACTIC_WEIGHT, -5, 5);
    out.def = clampNum(out.def * TACTIC_WEIGHT, -5, 5);
    return out;
  }

function aggressionIncidents(incidents, result) {
    const seed = CG.seed;
    const letterOf = mine => (mine ? (result.mine ? "A" : "B") : (result.mine ? "B" : "A"));
    let out = incidents.slice();
    (CG.guest ? [false, true] : [true, false]).forEach(mine => {
      const tactics = mine ? CG.tactics : CG.oppTactics;
      const level = tactics && tactics.aggr === "hard" ? 1 : tactics && tactics.aggr === "soft" ? -1 : 0;
      if (!level) return;
      const kA = intK(tactics, "aggr");
      const salt = cm(mine) ? 0 : 50;
      const letter = letterOf(mine);
      if (level < 0) {
        out = out.filter(event => !(event.type === "yellow" && event.s === letter && hashRoll(seed, event.m, 950 + salt) < Math.min(0.8, 0.4 * kA)));
        return;
      }
      const players = mine ? CG.players : oppPlayers();
      const slots = mine ? CG.slots : ((CG.opp && CG.opp.slots) || formationSlots(CG.opp && CG.opp.formation));
      const yellowed = new Set(out.filter(event => event.type === "yellow" && event.s === letter).map(event => event.who));
      const gone = new Set(out.filter(event => event.type === "red" && event.s === letter).map(event => event.who));
      const eligible = () => (players || []).map((player, index) => player ? { n: player.n, g: slots[index] || player.p || "M" } : null)
        .filter(entry => entry && entry.g !== "G" && !gone.has(entry.n));
      for (let minute = 10; minute <= 88; minute++) {
        const yellowRoll = hashRoll(seed, minute, 960 + salt), redRoll = hashRoll(seed, minute, 970 + salt);
        if (yellowRoll >= 0.0165 * kA && redRoll >= 0.0008 * kA * kA) continue;
        const list = eligible();
        if (!list.length) break;
        const weigh = entry => (entry.g === "D" ? 3 : entry.g === "M" ? 2 : 0.5);
        const pickWho = pool => {
          const total = pool.reduce((sum, entry) => sum + weigh(entry), 0);
          let roll = hashRoll(seed, minute, 980 + salt) * total;
          for (const entry of pool) { roll -= weigh(entry); if (roll <= 0) return entry.n; }
          return pool[pool.length - 1].n;
        };
        if (redRoll < 0.0008 * kA * kA) {
          const who = pickWho(list);
          out.push({ m: minute, s: letter, type: "red", who: who });
          gone.add(who);
          continue;
        }
        const carded = list.filter(entry => yellowed.has(entry.n));
        if (carded.length && hashRoll(seed, minute, 990 + salt) < 0.2) {
          const who = pickWho(carded);
          out.push({ m: minute, s: letter, type: "red", who: who, secondYellow: true });
          gone.add(who);
        } else {
          const fresh = list.filter(entry => !yellowed.has(entry.n));
          if (!fresh.length) continue;
          const who = pickWho(fresh);
          out.push({ m: minute, s: letter, type: "yellow", who: who });
          yellowed.add(who);
        }
      }
    });
    /* نسبة الإنذارات بتقل للاعب الأعلى تقييمًا: التقييم بيحدد احتمال إن الكارت يفضل.
       السحب من نفس الـseed والاسم، فالجهازين بيشوفوا نفس الكروت. */
    const eventMine = event => (event.s === "A") === result.mine;
    const ratingOfEvent = event => {
      const list = eventMine(event) ? (CG.players || []) : (oppPlayers() || []);
      const found = list.find(player => player && player.n === event.who);
      return found ? (found.r || 80) : 80;
    };
    out = out.filter(event => {
      if (event.type !== "yellow" && event.type !== "red") return true;
      /* الإيقاع العالي والضغط العالي بيزوّدوا الأخطاء والكروت */
      const tempoSide = ev => {
        const tactics = eventMine(ev) ? (CG.tactics || {}) : (CG.oppTactics || {});
        const aggr = tactics.aggr === "hard" ? 0.28 : tactics.aggr === "soft" ? -0.22 : 0;
        const press = tactics.press === "high" ? 0.18 : tactics.press === "low" ? -0.12 : 0;
        const line = Number(tactics.line) > 70 ? 0.08 : 0;
        return clampNum(1 + aggr + press + line, 0.55, 1.7);
      };
      const keep = clampNum((1.12 - (ratingOfEvent(event) - 70) * 0.018) * tempoSide(event), 0.45, 1.35);
      return hashRoll(seed, event.m, "cardrate" + (event.who || "") + (event.s || "")) < keep;
    });
    /* سبب الكارت بيتحسب مع الحدث نفسه عشان يظهر في المباشر والسجل */
    out = out.map(event => (event.type === "yellow" || event.type === "red")
      ? Object.assign({}, event, { reason: cardReason(event.m, event.who, event.type) })
      : event);
    return out;
  }

function shapeCounts(formation) {
    const c = { cb: 0, wb: 0, cm: 0, wm: 0, wa: 0, st: 0 };
    formationRoleSlots(formation).forEach(role => {
      if (role === "CB") c.cb++;
      else if (/^(LB|RB|LWB|RWB)$/.test(role)) c.wb++;
      else if (/^(CM|CDM|CAM)$/.test(role)) c.cm++;
      else if (/^(LM|RM)$/.test(role)) c.wm++;
      else if (/^(LW|RW)$/.test(role)) c.wa++;
      else if (/^(ST|CF)$/.test(role)) c.st++;
    });
    return c;
  }

function shapeAxes(c) { return [c.wa + c.wm + 0.5 * c.wb, c.cm, c.cb + 0.5 * c.wb]; }

function shapeVec(formation) {
    if (!SHAPE_AXES) {
      const raw = FORMATIONS.map(f => shapeAxes(shapeCounts(f.id)));
      const mean = [0, 1, 2].map(k => raw.reduce((s, v) => s + v[k], 0) / raw.length);
      const sd = [0, 1, 2].map(k => Math.sqrt(raw.reduce((s, v) => s + (v[k] - mean[k]) * (v[k] - mean[k]), 0) / raw.length) || 1);
      SHAPE_AXES = { mean: mean, sd: sd };
    }
    const v = shapeAxes(shapeCounts(formation));
    return v.map((x, k) => (x - SHAPE_AXES.mean[k]) / SHAPE_AXES.sd[k]);
  }

function shapeRaw(x, y, fx, fy) {
    const mid = 0.06 * (x.cm - y.cm);
    const xAtt = x.st + 0.6 * x.wa + 0.4 * x.wm, yAtt = y.st + 0.6 * y.wa + 0.4 * y.wm;
    const xDef = x.cb + 0.5 * x.wb, yDef = y.cb + 0.5 * y.wb;
    const a = fx, b = fy;
    const cyc = SHAPE_CYC * ((a[0] * b[1] - a[1] * b[0]) + (a[1] * b[2] - a[2] * b[1]) + (a[2] * b[0] - a[0] * b[2])) / 2;
    return { att: mid + 0.15 * (xAtt - 0.8 * yDef) + cyc, def: mid + 0.15 * (xDef - 0.8 * yAtt) + cyc };
  }

function shapeBias(formation) {
    if (SHAPE_CACHE[formation]) return SHAPE_CACHE[formation];
    const x = shapeCounts(formation);
    let a = 0, d = 0;
    const vx = shapeVec(formation);
    FORMATIONS.forEach(f => { const r = shapeRaw(x, shapeCounts(f.id), vx, shapeVec(f.id)); a += r.att; d += r.def; });
    const n = FORMATIONS.length;
    return (SHAPE_CACHE[formation] = (a + d) / (2 * n));
  }

function shapeFx(formation, oppFormation) {
    if (!formation || !oppFormation) return { att: 0, def: 0 };
    const r = shapeRaw(shapeCounts(formation), shapeCounts(oppFormation), shapeVec(formation), shapeVec(oppFormation)), m = shapeBias(formation);
    return { att: clampNum(r.att - m, -1.5, 1.5), def: clampNum(r.def - m, -1.5, 1.5) };
  }

function spScore(key, player, group, role) {
    const r = player.r;
    if (group === "G") return r - 30;
    if (key === "captain") return r + (group === "D" ? 1.5 : group === "M" ? 1 : 0.3);
    if (key === "pen") return r + (group === "F" ? 4 : group === "M" ? 1.5 : 0);
    if (key === "fk") return r + (group === "M" ? 3 : group === "F" ? 1 : -2);
    return r + (/^(LM|RM|LW|RW|CAM|CM)$/.test(role || "") ? 3 : group === "M" ? 2 : group === "F" ? 0.5 : -1);
  }

function spRanked(key, players, slots, roles) {
    return (players || []).map((player, index) => {
      if (!player) return null;
      const raw = slots && slots[index];
      const group = (typeof raw === "string" ? raw : (raw && raw.group)) || player.p || "M";
      return { player: player, score: spScore(key, player, group, roles && roles[index]), index: index };
    }).filter(Boolean).sort((a, b) => b.score - a.score || a.index - b.index);
  }

function spPick(key, tactics, players, slots, roles) {
    const list = spRanked(key, players, slots, roles);
    if (!list.length) return null;
    const want = tactics && typeof tactics[key] === "string" ? tactics[key] : "";
    const chosen = want ? list.find(item => item.player.n === want) : null;
    return { player: (chosen || list[0]).player, auto: !chosen };
  }

function spFx(tactics, players, slots, roles) {
    const fx = { att: 0, def: 0, shotMul: 1, ontarget: 0 };
    const list = (players || []).filter(Boolean);
    if (!list.length) return fx;
    const avg = list.reduce((sum, player) => sum + player.r, 0) / list.length;
    const groupOf = player => { const i = players.indexOf(player); const raw = slots && slots[i]; return (typeof raw === "string" ? raw : (raw && raw.group)) || player.p || "M"; };
    const cap = spPick("captain", tactics, players, slots, roles);
    if (cap) {
      /* حضور الكابتن: الأقوى من متوسط الفريق بيدي أكتر. مدافع/حارس بيقوّي الدفاع، مهاجم بيقوّي الهجوم، والتمن إن الجهة التانية بتخسر شوية. الوسط متوازن وأضعف */
      const q = clampNum((cap.player.r - avg) / 6, -1, 1);
      const b = 0.3 + 0.3 * q, g = groupOf(cap.player);
      if (g === "F") { fx.att += b; fx.def -= 0.25 * b; }
      else if (g === "M") { fx.att += 0.4 * b; fx.def += 0.4 * b; }
      else { fx.def += b; fx.att -= 0.25 * b; }
    }
    /* الكرات الثابتة بتتضاعف مع خطة الكرات الثابتة الهجومية وبتقل مع الدفاعية */
    const mult = tactics && tactics.setpiece === "att" ? 1.5 : tactics && tactics.setpiece === "def" ? 0.6 : 1;
    const fk = spPick("fk", tactics, players, slots, roles);
    if (fk) { const q = clampNum((fk.player.r - avg) / 4, -1, 1) * mult; fx.shotMul *= 1 + 0.10 * q; fx.ontarget += 0.03 * q; }
    const ck = spPick("corner", tactics, players, slots, roles);
    if (ck) { const q = clampNum((ck.player.r - avg) / 4, -1, 1) * mult; fx.att += 0.35 * q; }
    return fx;
  }

function setPieceQuality(tactics, players, slots, roles) {
    const list = (players || []).filter(Boolean);
    if (!list.length || !tactics) return 0;
    const avg = list.reduce((sum, player) => sum + player.r, 0) / list.length;
    const q = key => { const pick = spPick(key, tactics, players, slots, roles); return pick ? clampNum((pick.player.r - avg) / 4, -1, 1) : 0; };
    return { q: clampNum((q("corner") + q("fk")) / 2, -1, 1), ck: q("corner"), fk: q("fk") };
  }

function spAdd(own, add) { own.att += add.att; own.def += add.def; own.shotMul *= add.shotMul; own.ontarget += add.ontarget; }

function spBadgesHTML(name) {
    if (!CG.tactics || !CG.players) return "";
    const roles = formationRoleSlots(CG.formation);
    const tags = [["captain", "C"], ["pen", "P"], ["fk", "FK"], ["corner", "CK"]].filter(pair => { const pick = spPick(pair[0], CG.tactics, CG.players, CG.slots, roles); return pick && pick.player.n === name; });
    return tags.length ? `<span class="ggm-sp-b" dir="ltr" aria-hidden="true">${tags.map(pair => `<i class="${pair[0]}">${pair[1]}</i>`).join("")}</span>` : "";
  }

function matchFx() {
    const mineProfile = sideProfile(CG.players, CG.slots, formationRoleSlots(CG.formation));
    const hasOpp = !!(CG.opp && CG.opp.names && CG.opp.names.length && CG.oppTactics);
    const oppTactics = hasOpp ? CG.oppTactics : NEUTRAL_TACTICS;
    const oppProfile = hasOpp
      ? sideProfile(oppPlayers(), CG.opp.slots || formationSlots(CG.opp.formation), formationRoleSlots(CG.opp.formation))
      : mineProfile;
    const mine = tacticFx(CG.tactics || NEUTRAL_TACTICS, oppTactics, mineProfile, oppProfile);
    const opp = tacticFx(oppTactics, CG.tactics || NEUTRAL_TACTICS, oppProfile, mineProfile);

    spAdd(mine, spFx(CG.tactics || NEUTRAL_TACTICS, CG.players, CG.slots, formationRoleSlots(CG.formation)));
    if (hasOpp) spAdd(opp, spFx(oppTactics, oppPlayers(), CG.opp.slots || formationSlots(CG.opp.formation), formationRoleSlots(CG.opp.formation)));
    const me = mixFx(mine, opp), op = mixFx(opp, mine);
    if (hasOpp) {
      const a = shapeFx(CG.formation, CG.opp.formation), b = shapeFx(CG.opp.formation, CG.formation);
      me.att += a.att; me.def += a.def; op.att += b.att; op.def += b.def;
    }
    return { me: me, opp: op };
  }

function tireRate(player, role, mine) {
    const group = tireGroup(role || "");
    const base = { G: 0.45, D: 0.9, M: 1.1, F: 1 }[group];
    const wide = /^(LB|RB|LWB|RWB|LM|RM|LW|RW)$/.test(role || "") ? 1.1 : 1;
    const jitter = 0.85 + 0.3 * hashRoll(CG.seed || 1, 0, 7000 + tireHash(tireSide(mine) + "|" + player.n));
    return base * wide * jitter;
  }

function tireEnter(name, mine) {
    let at = 0;
    (CG.feed || []).forEach(event => {
      if (event.type !== "sub" || event.for !== name) return;
      const evMineFlag = typeof event.mine === "boolean" ? event.mine : !!event.me;
      if (evMineFlag === mine && event.m > at) at = event.m;
    });
    return at;
  }

function tiredPct(player, mine, minute) {
    if (!player) return 0;
    const players = mine ? CG.players : oppPlayers();
    const index = (players || []).findIndex(p => p && p.n === player.n);
    const formation = mine ? CG.formation : (CG.opp || {}).formation;
    const role = index >= 0 ? formationRoleSlots(formation)[index] : player.role;
    return Math.round(100 * tireAt(tireRate(player, role, mine), (minute === undefined ? CG.minute : minute) - tireEnter(player.n, mine)));
  }

function playerFade(baseFade, players, formation, mine) {
    if (typeof baseFade !== "function" || mine === undefined) return baseFade;
    const roles = formationRoleSlots(formation);
    const WA = { F: 1, M: 0.6, D: 0.15, G: 0 }, WD = { D: 1, M: 0.6, F: 0.15, G: 0.3 };
    const rows = [];
    players.forEach((player, index) => {
      if (!player) return;
      const role = roles[index] || player.role;
      const g = tireGroup(role || "");
      rows.push({ rate: tireRate(player, role, mine), enter: tireEnter(player.n, mine), wa: WA[g], wd: WD[g] });
    });
    if (!rows.some(row => row.enter > 0)) return baseFade;
    return minute => {
      const b = baseFade(minute);
      let na = 0, da = 0, nd = 0, dd = 0;
      rows.forEach(row => {
        const now = tireAt(row.rate, minute - row.enter), start = tireAt(row.rate, minute);
        na += row.wa * now; da += row.wa * start; nd += row.wd * now; dd += row.wd * start;
      });
      return { att: b.att * (da > 1e-9 ? na / da : 1), def: b.def * (dd > 1e-9 ? nd / dd : 1) };
    };
  }

/* ===== أسلوب المدرب: التأثير في نتيجة الماتش =====
   رقم الأسلوب (60–96) بيتحوّل لقوة هجوم/دفاع/وسط بتتضاف على تقييم الفريق في splitOf.
   أقصى تأثير ~٢ نقطة تقييم — بيبان في الماتش من غير ما يقلب النتيجة لوحده. */
const COACH_STYLE_FLOOR = 68;
const COACH_STYLE_SPAN = 24;
const COACH_STYLE_FX = {
  "استحواذ": { att: 1.35, def: 1.65, mid: 1.40 },
  "مرتدات سريعة": { att: 1.60, def: 0.75, mid: 0.35 },
  "كرات طويلة": { att: 1.70, def: 0.65, mid: -0.50 },
  "عرضيات": { att: 1.60, def: 0.85, mid: 0.85 }
};
const COACH_COUNTER_BONUS = 1.15;

function coachStyleOf(coach) {
  if (!coach) return null;
  let style = coach.style, rating = coach.r;
  if (!style) {
    const full = Array.isArray(window.GG_COACHES)
      ? window.GG_COACHES.find(item => item && (item.id === coach.id || item.n === coach.n))
      : null;
    if (full) style = full.style;
  }
  if (!Number.isFinite(rating)) {
    const full = Array.isArray(window.GG_COACHES)
      ? window.GG_COACHES.find(item => item && (item.id === coach.id || item.n === coach.n))
      : null;
    if (full) rating = full.r;
  }
  /* قوة الأسلوب بقت من رقم المدرب نفسه (التقييم العام) مش من رقم أسلوب منفصل */
  if (!style || !COACH_STYLE_FX[style] || !Number.isFinite(rating)) return null;
  return { style: style, strength: Math.max(0, Math.min(1, (rating - COACH_STYLE_FLOOR) / COACH_STYLE_SPAN)) };
}

function coachStyleFx(coach, oppCoach) {
  const zero = { att: 0, def: 0, mid: 0 };
  const me = coachStyleOf(coach);
  if (!me || me.strength <= 0) return zero;
  const table = COACH_STYLE_FX[me.style];
  const s = me.strength;
  const fx = { att: table.att * s, def: table.def * s, mid: table.mid * s };
  const opp = coachStyleOf(oppCoach);
  /* المرتدات بتزيد لما الخصم بيلعب استحواذ ويسيب مساحات */
  if (me.style === "مرتدات سريعة" && opp && opp.style === "استحواذ") {
    fx.att += COACH_COUNTER_BONUS * s * opp.strength;
  }
  /* ميزة أنشيلوتي: المرتدة القاتلة — المرتدة سلاح دائم ضد أي خصم،
     ولما الخصم يستحوذ الدفاع بيقفل المساحة ورا الكورة */
  if (me.style === "مرتدات سريعة" && coachAbilityOf(coach) === "counter-killer") {
    fx.att += COACH_KILLER_ATT * s;
    if (opp && opp.style === "استحواذ") fx.def += COACH_KILLER_DEF * s * opp.strength;
  }
  return fx;
}

/* ===== ميزة المدرب الخاصة =====
   المدرب اللي ليه ability بياخد تأثير زيادة على أسلوبه، والكارت بيعرض اسم الميزة.
   الميزة الحالية: counter-killer (المرتدة القاتلة) — مرتدة أنشيلوتي.
   أسلوبه أصلاً «مرتدات سريعة»، فالميزة مش بتكرر الأسلوب: الأسلوب بيدي مرتدة ضد الاستحواذ،
   والميزة بتخلي المرتدة سلاح دائم ضد أي خصم + بتقفل المساحة ورا الكورة لما الخصم يستحوذ.
   الميزة بتتقرا من الكارت نفسه (coach.ability) أو من الكتالوج بالـid/الاسم. */
const COACH_ABILITY_TEXT = {
  "counter-killer": { long: "المرتدة القاتلة", short: "مرتدة" }
};
const COACH_KILLER_ATT = 0.75;   /* من نفس وزن بونص المرتدة، بس دايماً مش ضد الاستحواذ بس */
const COACH_KILLER_DEF = 0.5;    /* دفاع أعمق لما الخصم يستحوذ */

function coachAbilityOf(coach) {
  if (!coach) return "";
  if (coach.ability) return coach.ability;
  const full = Array.isArray(window.GG_COACHES)
    ? window.GG_COACHES.find(item => item && (item.id === coach.id || item.n === coach.n))
    : null;
  return (full && full.ability) || "";
}

function coachAbilityText(coach) {
  const key = coachAbilityOf(coach);
  return key ? (COACH_ABILITY_TEXT[key] || null) : null;
}

function withCoachStyle(split, coach, oppCoach) {
  if (!split) return split;
  const fx = coachStyleFx(coach, oppCoach);
  if (!fx.att && !fx.def && !fx.mid) return split;
  split.att += fx.att;
  split.def += fx.def;
  if (Number.isFinite(split.mid)) split.mid += fx.mid;
  return split;
}

function homeBonus(mine) {
    /* +١ قوة لصاحب الأرض (اتفاق اللعبة). العميل والسيرفر بيقروا نفس العلم (CG.home / CG.oppHome)
       من نفس المحرك المشترك، فأي فرق في مين صاحب الأرض بيبان كفرق سكور. */
    return (mine ? CG.home : CG.oppHome) ? 1 : 0;
  }

function splitOf(players, slots, formation, coach, tactics, fx, mine) {
    const roles = formationRoleSlots(formation);
    const lines = lineAverages(players, slots, roles);
    const baseRating = lineupBaseRating(players, formation);
    const base = baseRating === null ? Math.round(players.reduce((sum, player) => sum + player.r, 0) / 11) : baseRating;
    const coachBonus = coachAdjustedPower(base, coach) - base;
    const breakdown = tacticsBreakdown(players, slots, tactics);
    const parts = tacticSplit(breakdown, tactics);
    const spots = (tactics && tactics.spots) || {};
    /* البقعة الافتراضية بتتحسب من خطة الفريق نفسه (formation) مش من خطتي أنا،
       وإلا كل جهاز كان بيحسب فريق الخصم بخطة مختلفة والنتيجة تفترق أونلاين. */
    const spotY = index => { const saved = spots[index]; return saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) ? saved.y : defaultSpot(index, formation).y; };
    const avgSpot = players.reduce((sum, player, index) => sum + (player ? spotY(index) : 45), 0) / Math.max(1, players.length);
    const baseSpot = players.reduce((sum, player, index) => sum + defaultSpot(index, formation).y, 0) / Math.max(1, players.length);
    const advance = clampNum((baseSpot - avgSpot) * 0.25, -2, 2);
    const midBase = sideProfile(players, slots, roles).mid;
    const midDelta = tacticMid(tactics);
    return {
      att: lines.att + coachBonus + parts.att + advance + fx.att + homeBonus(mine),
      def: lines.def + coachBonus + parts.def - advance + fx.def + homeBonus(mine),
      fade: playerFade(fx.fade, players, formation, mine),
      mid: midBase + coachBonus + midDelta + homeBonus(mine), midDelta: midDelta, fxAtt: fx.att, fxDef: fx.def,
      advance: advance,
      lineAtt: lines.att, lineDef: lines.def, coachBonus: coachBonus, homeBonus: homeBonus(mine),
      parts: parts, breakdown: breakdown
    };
  }

function teamSplit() {
    const split = splitOf(CG.players, CG.slots, CG.formation, CG.coach, CG.tactics, matchFx().me, true);
    return withCoachStyle(split, CG.coach, (CG.opp || {}).coach);
  }

function oppSplit() {
    const opp = CG.opp || {};
    if (CG.oppTactics && CG.oppTactics.roles) {
      const split = splitOf(oppPlayers(), opp.slots || formationSlots(opp.formation), opp.formation, opp.coach, CG.oppTactics, matchFx().opp, false);
      return withCoachStyle(split, opp.coach, CG.coach);
    }
    const slots = opp.slots || formationSlots(opp.formation);
    const roles = formationRoleSlots(opp.formation);
    const players = oppPlayers();
    const lines = lineAverages(players, slots, roles);
    const coachBonus = Number.isFinite(opp.avg) && Number.isFinite(opp.baseAvg) ? opp.avg - opp.baseAvg : 0;
    const fx = matchFx().opp;
    const shape = CG.oppTactics
      ? tacticSplit({ build: 0, press: 0, line: 0, playersAtt: 0, playersDef: 0 }, CG.oppTactics)
      : { att: 0, def: 0 };
    return withCoachStyle({ att: lines.att + coachBonus + shape.att + fx.att, def: lines.def + coachBonus + shape.def + fx.def, fade: playerFade(fx.fade, players, opp.formation, false), lineAtt: lines.att, lineDef: lines.def }, opp.coach, CG.coach);
  }

function expectedGoals(attMe, defMe, attOpp, defOpp) {
    const avgMe = (attMe + defMe) / 2, avgOpp = (attOpp + defOpp) / 2;
    const level = (avgMe - avgOpp) / LEVEL_SPREAD;
    const open = (((attMe - defMe) + (attOpp - defOpp)) / 2) / XG_SPREAD;
    const xgMe = clampNum(MATCH_BASE_EXPECTED_GOALS * Math.exp(open + level), XG_MIN, XG_MAX);
    const xgOpp = clampNum(MATCH_BASE_EXPECTED_GOALS * Math.exp(open - level), XG_MIN, XG_MAX);
    return { xgMe: xgMe, xgOpp: xgOpp, level: level, open: open };
  }

function roleMul(table, tactics, name) {
    const role = tactics && tactics.roles && tactics.roles[name];
    return (role && table[role]) || 1;
  }

function focusMul(tactics, name) {
    const focus = tactics && tactics.focus && tactics.focus[name];
    return FOCUS_SCORE[focus] || 1;
  }

function goalPool(mine, sentOff) {
    const tactics = mine ? CG.tactics : CG.oppTactics;
    const players = mine ? CG.players : oppPlayers();
    const slots = mine ? CG.slots : ((CG.opp && CG.opp.slots) || formationSlots(CG.opp && CG.opp.formation));
    return (players || []).map((player, index) => {
      if (!player || sentOff.has(player.n)) return null;
      const group = slots[index] || player.p || "M";
      const weight = group === "F" ? 10 : group === "M" ? 3.2 : group === "D" ? 0.35 : 0;
      if (weight <= 0) return null;
      const base = weight * (player.r / 90) * statGoalMul(player);
      return { name: player.n, weight: base * roleMul(SCORE_ROLE, tactics, player.n) * focusMul(tactics, player.n), assistWeight: base * roleMul(ASSIST_ROLE, tactics, player.n) };
    }).filter(Boolean);
  }

function goalAt(minute, mine, seed, sentOff, sp) {
    /* هدف عكسي (طلب تارق): نادر جدًا، وبيزيد كل ما حارس الفريق اللي بيتلغي عليه الهدف أضعف */
    const keeper = keeperRating(!mine);
    const ownChance = clampNum(OWN_GOAL_BASE * (1 + (88 - keeper) / 25), 0.003, 0.02);
    if (hashRoll(seed, minute, cm(mine) ? 707 : 808) < ownChance) {
      const ownPool = ownGoalPool(!mine, sentOff);
      if (ownPool.length) {
        const ownTotal = ownPool.reduce((sum, entry) => sum + entry.weight, 0);
        let ownRoll = hashRoll(seed, minute, cm(mine) ? 717 : 818) * ownTotal;
        let ownScorer = ownPool[ownPool.length - 1];
        for (let index = 0; index < ownPool.length; index++) {
          ownRoll -= ownPool[index].weight;
          if (ownRoll <= 0) { ownScorer = ownPool[index]; break; }
        }
        return { m: minute, type: "goal", who: ownScorer.name, own: true, me: mine };
      }
    }
    const pool = goalPool(mine, sentOff);
    if (!pool.length) return { m: minute, type: "goal", who: mine ? CG.myName : CG.oppName, me: mine, sp: sp || null };
    const total = pool.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = hashRoll(seed, minute, cm(mine) ? 101 : 202) * total;
    let scorer = pool[pool.length - 1];
    for (let index = 0; index < pool.length; index++) {
      roll -= pool[index].weight;
      if (roll <= 0) { scorer = pool[index]; break; }
    }
    let assist = null;
    if (hashRoll(seed, minute, cm(mine) ? 303 : 404) < 0.66) {
      const others = pool.filter(entry => entry.name !== scorer.name);
      const rest = others.reduce((sum, entry) => sum + (entry.assistWeight || entry.weight), 0);
      if (rest > 0) {
        let roll2 = hashRoll(seed, minute, cm(mine) ? 505 : 606) * rest;
        for (let index = 0; index < others.length; index++) {
          roll2 -= (others[index].assistWeight || others[index].weight);
          if (roll2 <= 0) { assist = others[index].name; break; }
        }
      }
    }
    return { m: minute, type: "goal", who: scorer.name, assist: assist, me: mine, sp: sp || null };
  }

function goalEvents(splitMe, splitOpp, events, result) {
    const seed = CG.seed;
    /* كل فريق بيقرا من ستريم مستقل مشتق من نفس البذرة (نفس الفريق = نفس الستريم على الجهازين).
       قبل كده الفريقين كانوا بيقروا من نفس البذرة بقناتين متجاورتين، فلما البذور تبقى مترابطة
       القناتين كانوا يترابطوا: التعادل بيقل ونسبة الفوز بتميل لجهة واحدة. */
    const seedFirst = mixSeed(seed, 1);
    const seedSecond = mixSeed(seed, 2);
    const mySeed = CG.guest ? seedSecond : seedFirst;
    const oppSeed = CG.guest ? seedFirst : seedSecond;
    const mineOf = event => (event.s === "A") === result.mine;
    const out = [];
    /* الكرات الثابتة: مسدد الركنيات/الحرة بيصنع فرق حقيقي في عدد الأهداف من الكرات الثابتة.
       متخصص (+1) بيضيف لحد 0.45 هدف في المباراة، وأضعف واحد في الفريق مالوش إضافة. */
    const spMe = setPieceQuality(CG.tactics, CG.players, CG.slots, formationRoleSlots(CG.formation));
    const oppSlots = (CG.opp && CG.opp.slots) || formationSlots(CG.opp && CG.opp.formation);
    const spOpp = setPieceQuality(CG.oppTactics, oppPlayers(), oppSlots, formationRoleSlots(CG.opp && CG.opp.formation));
    const spRate = q => SETPIECE_XG * Math.max(q, 0) / 90;
    for (let minute = 1; minute <= 90; minute++) {
      const before = events.filter(event => event.type === "red" && event.m < minute);
      const redsMe = before.filter(mineOf).length;
      const redsOpp = before.filter(event => !mineOf(event)).length;
      const decay = (90 - minute) / 90;
      const fadeMe = splitMe.fade ? splitMe.fade(minute) : { att: 0, def: 0 };
      const fadeOpp = splitOpp.fade ? splitOpp.fade(minute) : { att: 0, def: 0 };
      const xg = expectedGoals(
        splitMe.att + fadeMe.att - RED_ATT * redsMe * decay, splitMe.def + fadeMe.def - RED_DEF * redsMe * decay,
        splitOpp.att + fadeOpp.att - RED_ATT * redsOpp * decay, splitOpp.def + fadeOpp.def - RED_DEF * redsOpp * decay
      );
      const goalMe = hashRoll(mySeed, minute, 11) < xg.xgMe / 90;
      const goalOpp = hashRoll(oppSeed, minute, 23) < xg.xgOpp / 90;
      const spMeGoal = hashRoll(mySeed, minute, 15) < spRate(spMe.q);
      const spOppGoal = hashRoll(oppSeed, minute, 35) < spRate(spOpp.q);
      const spKind = (quality) => (quality.ck >= quality.fk ? "ck" : "fk");
      const addMe = () => {
        if (goalMe) out.push(goalAt(minute, true, mySeed, new Set(before.filter(mineOf).map(event => event.who))));
        if (spMeGoal) out.push(goalAt(minute, true, mySeed, new Set(before.filter(mineOf).map(event => event.who)), spKind(spMe)));
      };
      const addOpp = () => {
        if (goalOpp) out.push(goalAt(minute, false, oppSeed, new Set(before.filter(event => !mineOf(event)).map(event => event.who))));
        if (spOppGoal) out.push(goalAt(minute, false, oppSeed, new Set(before.filter(event => !mineOf(event)).map(event => event.who)), spKind(spOpp)));
      };
      if (CG.guest) { addOpp(); addMe(); } else { addMe(); addOpp(); }
    }
    return out;
  }

function myPayload() {
    const baseRating = lineupBaseRating(CG.players, CG.formation);
    const base = baseRating === null ? Math.round(CG.players.reduce((a, p) => a + p.r, 0) / 11) : baseRating;
    const coachPower = coachAdjustedPower(base, CG.coach);
    CG.tacticsBreakdown = CG.tactics
      ? tacticsBreakdown(CG.players, CG.slots, CG.tactics)
      : { build: 0, press: 0, line: 0, players: 0, total: 0 };
    const power = Math.min(99, Math.max(1, Math.round(coachPower + CG.tacticsBreakdown.total + homeBonus(true))));
    return {
      avg: power,
      baseAvg: base,
      names: CG.names.slice(),
      /* مقاعد البدلاء مش بتروح للسيمولاتور: في وضع المدرب التبديل قرار المدرب،
         مش تبديل أوتوماتيك زي المباراة العادي. */
      benchNames: null,
      benchPlayers: null,
      players: CG.players.slice(),
      formation: CG.formation,
      slots: CG.slots,
      coach: CG.coach,
      /* أونلاين: المحاكي بيرتّب الفريقين بمفتاح فيه الـseed. لو الفريقين متطابقين (نفس اللاعبين) كل جهاز كان بيعتبر نفسه الأول فبيشوفوا نفس النتيجة. فالضيف seed بتاعه +1 عشان الترتيب يبقى ثابت عند الاتنين. */
      seed: CG.online && CG.guest ? ((CG.seed + 1) >>> 0) : CG.seed
    };
  }

function recompute(fromMinute) {
    const result = simulate(myPayload(), CG.opp);
    CG.mine = result.mine;
    CG.fx = matchFx();
    CG.split = teamSplit();
    CG.oppSplit = oppSplit();
    /* المحاكي بيستخدم للإنذارات والطرد بس؛ الأهداف بتيجي من موديل الهجوم/الدفاع فوق */
    /* الحارس مبياخدش إنذار ولا طرد (ولا بيجيب ركلة جزاء بخطأ): أي كارت على حارس بيتشال هنا كمان،
       لو حارس بديل دخل. الحارس = مركزه الأساسي G في تشكيلة الفريق ده. */
    const keeperNames = new Set();
    [CG.players || [], oppPlayers() || []].forEach(list => list.forEach(player => { if (player && player.p === "G") keeperNames.add(player.n); }));
    const incidents = aggressionIncidents(result.ev.filter(event => event.type !== "goal"), result)
      .filter(event => !((event.type === "yellow" || event.type === "red") && keeperNames.has(event.who)));
    /* خروج اللاعبين (طرد/تبديل) بيتحدد قبل حساب الأفعال، عشان إحصائياته تقف عند الخروج.
       المفتاح فريق + اسم، فنيمار عندي غير نيمار عند الخصم */
    CG.offAt = {};
    const incMine = event => (event.s === "A") === result.mine;
    const noteStatOff = (name, mine, minute) => {
      if (!name) return;
      const key = sk(mine, name);
      if (CG.offAt[key] === undefined || CG.offAt[key] > minute) CG.offAt[key] = minute;
    };
    CG.feed.forEach(event => {
      if ((event.type === "red" || event.type === "sub") && event.who) noteStatOff(event.who, evMine(event), event.m);
    });
    const yellowSeen = {};
    incidents.slice().sort((a, b) => a.m - b.m).forEach(event => {
      if (!event.who) return;
      const mineSide = incMine(event);
      if (event.type === "red") noteStatOff(event.who, mineSide, event.m);
      if (event.type === "yellow") {
        const key = sk(mineSide, event.who);
        yellowSeen[key] = (yellowSeen[key] || 0) + 1;
        if (yellowSeen[key] >= 2) noteStatOff(event.who, mineSide, event.m);
      }
    });
    const goals = goalEvents(CG.split, CG.oppSplit, incidents, result);
    const extra = buildActions(goals);
    if (extra && extra.length) Array.prototype.push.apply(goals, extra);
    CG.future = incidents.concat(goals, newsOnly(CG.commentary || []))
      .filter(event => event.m > fromMinute)
      .sort((a, b) => a.m - b.m)
      .map(event => {
        const out = Object.assign({}, event, {
          me: typeof event.me === "boolean" ? event.me : (event.s === "A") === result.mine
        });
        /* المحاكي بيحط الداخل في who والخارج في for — بنوحّدهم على اتفاق الملف (who = الخارج) */
        if (out.type === "sub") { const incoming = out.who, outgoing = out.for; out.who = outgoing; out.for = incoming; }
        return out;
      });
    /* اللاعب اللي خرج من الملعب (طرد أو تبديل) مينفعش يظهر في أي حدث بعد خروجه،
       ومينفعش يتطرد مرتين، ومينفعش يرجع تاني. المفتاح فريق + اسم. */
    CG.off = {};
    const noteOff = (map, name, mine, minute, why) => {
      if (!name) return;
      const key = sk(mine, name);
      const info = map[key];
      if (!info || info.m > minute) map[key] = { m: minute, why: why };
    };
    CG.feed.forEach(event => {
      if ((event.type === "red" || event.type === "sub") && event.who) noteOff(CG.off, event.who, evMine(event), event.m, event.type);
    });
    const futureOff = Object.assign({}, CG.off);
    /* التبديل والطرد المنتظرين في الطابور بيقفلوا اللاعب من دقيقتهم */
    CG.future.forEach(event => {
      if ((event.type === "red" || event.type === "sub") && event.who) noteOff(futureOff, event.who, evMine(event), event.m, event.type);
    });
    /* إنذارين لنفس اللاعب (في نفس الفريق بس) = خروج عند التاني */
    const yellowCount = {};
    CG.feed.forEach(event => { if (event.type === "yellow" && event.who) { const key = sk(evMine(event), event.who); yellowCount[key] = (yellowCount[key] || 0) + 1; } });
    CG.future.slice().sort((a, b) => a.m - b.m).forEach(event => {
      if (event.type !== "yellow" || !event.who) return;
      const key = sk(evMine(event), event.who);
      yellowCount[key] = (yellowCount[key] || 0) + 1;
      if (yellowCount[key] >= 2) noteOff(futureOff, event.who, evMine(event), event.m, "red");
    });
    CG.future = CG.future.filter(event => {
      if (event.type === "sub") return true;
      if (event.type === "red") {
        const info = futureOff[sk(evMine(event), event.who)];
        return !info || event.m <= info.m;              /* طرد تاني لنفس اللاعب يتشال */
      }
      return !evPairs(event).some(pair => { const info = futureOff[sk(pair[1], pair[0])]; return info && event.m > info.m; });
    });
    Object.keys(CG.off).forEach(key => { CG.offAt[key] = CG.off[key].m; });
    Object.keys(futureOff).forEach(key => { if (CG.offAt[key] === undefined) CG.offAt[key] = futureOff[key].m; });
    CG.sentOff = Object.keys(CG.off).filter(key => key.indexOf("m:") === 0 && CG.off[key].why === "red").map(key => key.slice(2));
  }

function newsOnly(list) {
    return list.filter(event => hashRoll(CG.seed, event.m, "news" + (event.who || "") + (event.kind || "")) < 0.16);
  }

function minuteNow() {
    const perMinute = HALF_MS / HALF_MINUTES;
    const base = CG.half === 1 ? 0 : 45;
    return base + Math.max(1, Math.min(HALF_MINUTES, Math.floor(CG.elapsed / perMinute) + 1));
  }

function cardReason(minute, who, type) {
    const table = type === "red" ? RED_REASONS : CARD_REASONS;
    const total = table.reduce((sum, item) => sum + item.weight, 0);
    let roll = hashRoll(CG.seed, minute, "cardreason" + (who || "") + type) * total;
    for (let index = 0; index < table.length; index++) {
      roll -= table[index].weight;
      if (roll <= 0) return table[index].name;
    }
    return table[table.length - 1].name;
  }

function penaltyReason(minute, who, type) {
    const table = type === "red" ? PEN_REASONS.filter(r => r.name !== "لمسة يد") : PEN_REASONS;
    const total = table.reduce((sum, item) => sum + item.weight, 0);
    let roll = hashRoll(CG.seed, minute, "penreason" + (who || "")) * total;
    for (let index = 0; index < table.length; index++) {
      roll -= table[index].weight;
      if (roll <= 0) return table[index].name;
    }
    return table[table.length - 1].name;
  }

function penaltyFromFoul(event, mine) {
    if (!(event.type === "yellow" || event.type === "red")) return false;
    {
      const keepers = (mine ? (CG.players || []) : oppPlayers()).filter(p => p && p.p === "G");
      if (keepers.some(p => p.n === event.who)) return false;
    }
    const fouler = CG.online ? ((mine ? (CG.players || []) : oppPlayers()).find(p => p && p.n === event.who) || null) : (mine ? findPlayer(event.who) : null);
    const group = fouler && fouler.p ? fouler.p : "M";
    let chance = PEN_CHANCE;
    if (group === "D") chance += 0.1;
    else if (group === "M") chance += 0.03;
    else chance -= 0.12;
    if (!mine) {
      const myAtt = (CG.split && CG.split.att) || 90;
      const theirDef = (CG.oppSplit && CG.oppSplit.def) || 90;
      chance += (myAtt - theirDef) * 0.006;
    } else {
      const theirAtt = (CG.oppSplit && CG.oppSplit.att) || 90;
      const myDef = (CG.split && CG.split.def) || 90;
      chance += (theirAtt - myDef) * 0.006;
    }
    chance = clampNum(chance, 0.12, 0.6);
    return hashRoll(CG.seed, event.m, "pencheck" + (event.who || "") + (cm(mine) ? "m" : "o")) < chance;
  }

function penTakers(mine) {
    const players = mine ? CG.players.slice() : oppPlayers().filter(Boolean);
    const slotGroups = mine ? CG.slots : (((CG.opp || {}).slots) || formationSlots((CG.opp || {}).formation));
    const ranked = players
      .map((player, index) => {
        const slot = slotGroups[index];
        const group = (typeof slot === "string" ? slot : (slot && slot.group)) || player.p || "M";
        const bonus = group === "F" ? 4 : group === "M" ? 1.5 : group === "G" ? -20 : 0;
        return { player: player, score: player.r + bonus };
      })
      .filter(item => !!item.player)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    /* اللي اتحدد لركلات الجزاء بيبقى الأول، وبعده الباقي بالترتيب التلقائي */
    const pick = spPick("pen", mine ? CG.tactics : CG.oppTactics, players, slotGroups, formationRoleSlots(mine ? CG.formation : (CG.opp || {}).formation));
    if (!pick || pick.auto) return ranked;
    return [{ player: pick.player, score: 999 }].concat(ranked.filter(item => item.player.n !== pick.player.n)).slice(0, 5);
  }

function keeperName(mine) {
    const gk = (mine ? CG.players : oppPlayers()).filter(player => player && player.p === "G");
    return gk.length ? gk[0].n : "";
  }

function ownGoalPool(mine, sentOff) {
    const players = mine ? CG.players : oppPlayers();
    const slots = mine ? CG.slots : ((CG.opp && CG.opp.slots) || formationSlots(CG.opp && CG.opp.formation));
    return (players || []).map((player, index) => {
      if (!player || (sentOff && sentOff.has(player.n))) return null;
      const raw = slots && slots[index];
      const group = typeof raw === "string" ? raw : (raw && raw.group) || player.p || "M";
      const weight = group === "D" ? 5 : group === "M" ? 2 : group === "F" ? 0.4 : 0;
      return weight > 0 ? { name: player.n, weight: weight } : null;
    }).filter(Boolean);
  }

function keeperRating(mine) {
    const gk = (mine ? CG.players : oppPlayers()).filter(player => player && player.p === "G");
    if (gk.length) return statRating(gk[0], "G", gk[0].r);
    return 88;
  }

function penaltyGoalChance(taker, mine) {
    const keeper = keeperRating(!mine);
    const p = PEN_BASE + (taker.r - keeper) * 0.02;
    return clampNum(p, 0.5, 0.93);
  }

function textOf(event) {
    if (event.type === "goal" && event.own) return `${esc(event.who)} · هدف عكسي`;
    if (event.type === "goal") return `${esc(event.who)}${event.pen ? " · ركلة جزاء" + (event.reason ? " (" + esc(event.reason) + ")" : "") : (!event.sp ? "" : event.sp === "ck" ? " · من ركنية" : " · من ضربة حرة")}${event.assist ? " · تمريرة حاسمة " + esc(event.assist) : ""}`;
    if (event.type === "pen") return `ركلة جزاء · ${esc(event.reason || "")} · ${esc(event.who)}`;
    if (event.type === "penmiss") return `إهدار ركلة جزاء · ${esc(event.who)}`;
    if (event.type === "sub") return `${esc(event.for)} ↑ · ${esc(event.who)} ↓`;
    if (event.type === "swap") return `تبديل مركز · ${esc(event.who)} ↔ ${esc(event.for)}`;
    if (event.type === "formation") return `تغيير الخطة إلى ${esc(event.who)}`;
    if (event.type === "yellow") return `إنذار · ${esc(event.who)}${event.reason ? " · " + esc(event.reason) : ""}`;
    if (event.type === "red") return `طرد · ${esc(event.who)}${event.second ? " (إنذارين)" : ""}${event.reason ? " · " + esc(event.reason) : ""}`;
    if (event.type === "act") {
      if (event.kind === "tackle") return `${event.how === "cut" ? "قطع تمريرة" : event.how === "regain" ? "استرجاع الكرة" : "تدخل ناجح"} · ${esc(event.who)}`;
      if (event.kind === "keypass") return `تمريرة مفتاحية ضائعة · ${esc(event.who)}`;
      if (event.kind === "save") return event.pen ? `تصدي ركلة جزاء · ${esc(event.who)}` : `تصدٍّ · ${esc(event.who)}`;
      if (event.kind === "error") return `خطأ في التمرير · ${esc(event.who)}`;
      if (event.kind === "combo") return `${esc(event.who)} ➜ ${esc(event.to)} · تمريرة بين الخطوط`;
    }
    return esc(event.who || "");
  }

function newsTitle(event) {
    if (event.type === "goal") return event.own ? "هدف عكسي" : event.pen ? "هدف من ركلة جزاء" : "هدف";
    if (event.type === "pen") return "ركلة جزاء";
    if (event.type === "penmiss") return "إهدار ركلة جزاء";
    if (event.type === "yellow") return "إنذار";
    if (event.type === "red") return "طرد";
    if (event.type === "sub") return "تبديل";
    if (event.type === "act") {
      if (event.kind === "tackle") return event.how === "cut" ? "قطع تمريرة" : event.how === "regain" ? "استرجاع الكرة" : "تدخل ناجح";
      if (event.kind === "save") return event.pen ? "تصدي ركلة جزاء" : "تصدٍّ";
      if (event.kind === "keypass") return "تمريرة مفتاحية";
      if (event.kind === "error") return "خطأ في التمرير";
      if (event.kind === "combo") return "تمريرة بين الخطوط";
    }
    return "حدث";
  }

function newsSub(event) {
    if (event.type === "sub") return `${esc(event.for || "")} ↑ · ${esc(event.who || "")} ↓`;
    if (event.type === "act" && event.kind === "combo") return `${esc(event.who)} ➜ ${esc(event.to)}`;
    if (event.type === "act" && event.kind === "tackle" && event.with) return event.how === "cut" ? `${esc(event.who)} قطع تمريرة ${esc(event.with)}` : event.how === "regain" ? `${esc(event.who)} استرجع الكرة من ${esc(event.with)}` : `${esc(event.who)} تدخّل على ${esc(event.with)}`;
    if (event.type === "act" && event.kind === "save" && event.by && event.pen) return `ركلة جزاء ${esc(event.by)} · تصدّى لها ${esc(event.who)}`;
    if (event.type === "act" && event.kind === "save" && event.by) return `تسديدة ${esc(event.by)} · تصدّى لها ${esc(event.who)}`;
    if (event.type === "act" && event.kind === "keypass" && event.with) return `${esc(event.who)} ➜ ${esc(event.with)}`;
    if (event.type === "yellow") return `${esc(event.who)}${event.reason ? " · " + esc(event.reason) : ""}`;
    if (event.type === "red") return `${esc(event.who)}${event.second ? " · إنذارين" : ""}${event.reason ? " · " + esc(event.reason) : ""}`;
    if (event.type === "pen") return `${esc(event.who)} · ${esc(event.reason || "")} داخل المنطقة`;
    if (event.type === "goal" && event.own) return `${esc(event.who)} · هدف عكسي`;
    if (event.type === "goal") return `${esc(event.who)}${event.pen ? " · ركلة جزاء" + (event.reason ? " (" + esc(event.reason) + ")" : "") : (!event.sp ? "" : event.sp === "ck" ? " · من ركنية" : " · من ضربة حرة")}${event.assist ? " · تمريرة حاسمة " + esc(event.assist) : ""}`;
    return esc(event.who || "");
  }

function newsPair(event) {
    if (event.type === "goal" && event.assist) return [event.who, event.assist, "هدف", "أسيست"];
    if (event.type === "act" && event.kind === "combo" && event.to) return [event.who, event.to, "تمريرة", "استلام"];
    if (event.type === "act" && event.kind === "tackle" && event.with) return [event.who, event.with, event.how === "cut" ? "قطع" : event.how === "regain" ? "استرجاع" : "تدخل", "فقد الكرة"];
    if (event.type === "act" && event.kind === "save" && event.by && event.pen) return [event.by, event.who, "ركلة جزاء", "تصدٍّ"];
    if (event.type === "act" && event.kind === "save" && event.by) return [event.by, event.who, "تسديدة", "تصدٍّ"];
    if (event.type === "act" && event.kind === "keypass" && event.with) return [event.who, event.with, "تمريرة مفتاحية", "تسديدة"];
    return null;
  }

function liveTable(names, mine) {
    const rows = new Map();
    names.forEach(name => {
      if (!name) return;
      const stat = CG.stats && CG.stats.get(sk(mine, name));
      rows.set(name, {
        name: name,
        group: stat ? stat.group : "M",
        stats: statsUpTo(stat, CG.minute),
        goals: 0, assists: 0, yellow: 0, red: 0
      });
    });
    CG.feed.forEach(event => {
      /* اللاعب صاحب الحدث بيتحدد بفريقه: الهدف العكسي وخطأ الجزاء لاعبهم من الفريق التاني */
      const whoMine = (event.type === "goal" && event.own) || event.type === "pen" ? !evMine(event) : evMine(event);
      if (whoMine !== mine) return;
      const row = rows.get(event.who);
      if (!row) return;
      if (event.type === "goal" && !event.own) {
        row.goals++;
        row.stats.goals = (row.stats.goals || 0) + 1;
        if (event.assist && rows.has(event.assist)) {
          rows.get(event.assist).assists++;
          rows.get(event.assist).stats.assists = (rows.get(event.assist).stats.assists || 0) + 1;
        }
      }
      if (event.type === "yellow") row.yellow++;
      if (event.type === "red") row.red++;
    });
    return [...rows.values()].map(row => Object.assign(row, { rating: ratingOf(row) }))
      .sort((a, b) => b.rating - a.rating || b.goals - a.goals);
  }

function possession() {
    const mine = CG.split, opp = CG.oppSplit;
    if (!mine || !opp) return 50;
    /* الاستحواذ من التمريرات اللي حصلت فعلًا لحد الدقيقة دي (مش رقم ثابت من التقييم) */
    const a = teamStats(true).passes, b = teamStats(false).passes;
    if (a + b >= 20) return Math.max(30, Math.min(70, Math.round(a / (a + b) * 100)));
    const gap = (mine.att + mine.def) - (opp.att + opp.def);
    return Math.max(28, Math.min(72, Math.round(50 + gap * 2.2)));
  }

function momentum() {
    const mine = CG.split, opp = CG.oppSplit;
    let value = 50;
    if (mine && opp) value += ((mine.att + mine.def) - (opp.att + opp.def)) * 1.6;
    CG.feed.filter(event => event.m > CG.minute - 12).forEach(event => {
      if (event.type === "goal") value += event.mine ? 14 : -14;
      else if (event.type === "red") value += event.mine ? -10 : 10;
      else if (event.type === "yellow") value += event.mine ? -3 : 3;
    });
    return Math.max(4, Math.min(96, Math.round(value)));
  }

function fieldRows() {
    const rows = { G: [], D: [], M: [], F: [] };
    CG.players.forEach((player, index) => {
      const slot = CG.slots[index];
      const group = (typeof slot === "string" ? slot : (slot && slot.group)) || "M";
      (rows[group] || rows.M).push(index);
    });
    return rows;
  }

function zoneText() {
    const mom = momentum();
    if (mom >= 62) return "الكرة في منتصف ملعبهم";
    if (mom <= 38) return "الكرة في منتصف ملعبك";
    return "الكرة في المنتصف";
  }

function popupInfo(event) {
    const playerOf = name => (name ? findPlayer(name) : null);
    const cardOf = (player, arrow) => {
      if (!player) return "";
      return `<div class="ggm-pop-card">${cardHTML(player, "pick")}${arrow ? `<span class="ggm-pop-arrow ${arrow}">${arrow === "up" ? "▲" : "▼"}</span>` : ""}</div>`;
    };
    if (event.type === "goal") {
      return {
        cls: "goal", ico: "⚽", title: "هدف",
        text: `${event.mine ? esc(CG.myName) : esc(CG.oppName)} · ${esc(event.who)}${event.assist ? " · تمريرة حاسمة " + esc(event.assist) : ""}`,
        cards: cardOf(playerOf(event.who))
      };
    }
    if (event.type === "penmiss") {
      return { cls: "red", ico: "🎯", title: "إهدار ركلة جزاء", text: `${esc(event.who)} أهدر ركلة الجزاء`, cards: cardOf(playerOf(event.who)) };
    }
    if (event.type === "yellow") {
      return { cls: "yellow", ico: '<i class="yc"></i>', title: "إنذار", text: `${esc(event.who)} حصل على إنذار`, cards: cardOf(playerOf(event.who)) };
    }
    if (event.type === "red") {
      return { cls: "red", ico: '<i class="rc"></i>', title: "طرد", text: `${esc(event.who)} حصل على بطاقة حمراء`, cards: cardOf(playerOf(event.who)) };
    }
    return {
      cls: "sub", ico: "⇄", title: "تبديل",
      text: `${esc(event.for || event.in || "لاعب")} دخل بدلًا من ${esc(event.who || event.out || "لاعب")}`,
      cards: cardOf(playerOf(event.for || event.in), "up") + cardOf(playerOf(event.who || event.out), "down")
    };
  }

function teamStats(mine) {
    const names = mine ? CG.names : ((CG.opp && CG.opp.names) || []);
    const rows = (names || []).map(name => statsUpTo(CG.stats && CG.stats.get(sk(mine, name)), CG.minute));
    const sum = key => rows.reduce((total, row) => total + (row[key] || 0), 0);
    const rawTotals = (CG.teamTotals && (mine ? CG.teamTotals.mine : CG.teamTotals.opp)) || {};
    const totals = { attacks: 0, dangerous: 0, blocks: 0, offsides: 0, corners: 0 };
    const buckets = rawTotals.minutes || {};
    for (let minute = 1; minute <= Math.max(0, Math.min(90, CG.minute)); minute++) {
      const bucket = buckets[minute];
      if (!bucket) continue;
      totals.attacks += bucket.attacks || 0;
      totals.dangerous += bucket.dangerous || 0;
      totals.blocks += bucket.blocks || 0;
      totals.offsides += bucket.offsides || 0;
      totals.corners += bucket.corners || 0;
    }
    const mineEvents = CG.feed.filter(event => !!event.mine === mine);
    const goals = mineEvents.filter(event => event.type === "goal").length;
    const yellow = mineEvents.filter(event => event.type === "yellow").length;
    const red = mineEvents.filter(event => event.type === "red").length;
    const passes = Math.round(sum("passes"));
    const passesOk = Math.min(passes, Math.round(sum("passesOk")));
    const shots = Math.round(sum("shots"));
    const saves = Math.round(sum("saves"));                 /* تصديات حارسنا */
    /* على المرمى = التسديدات اللي اتصدت (حارس الخصم) + الأهداف، وكلها من نفس التسديدات */
    const onTarget = Math.min(shots, Math.round(sum("onTarget")) + goals);
    const blocks = Math.round(totals.blocks || 0);
    const corners = Math.round(totals.corners || 0);          /* ركنيات من تسديدات متبلوكة/متصدية وعرضيات وضغط */
    const tackles = Math.round(sum("tacklesWon"));
    const foulsOf = side => {
      const rs = ((side ? CG.names : ((CG.opp && CG.opp.names) || [])) || []).map(name => statsUpTo(CG.stats && CG.stats.get(sk(side, name)), CG.minute));
      const tk = Math.round(rs.reduce((t, row) => t + (row.tacklesWon || 0), 0));
      const cards = CG.feed.filter(event => !!event.mine === side && (event.type === "yellow" || event.type === "red")).length;
      return cards + Math.round(tk * 0.5);
    };
    return {
      crosses: Math.round(sum("crosses")), interceptions: Math.round(sum("interceptions")),
      freeKicks: foulsOf(!mine),
      passes: passes, passesOk: passesOk,
      accuracy: passes ? Math.round((passesOk / passes) * 100) : 0,
      shots: shots, onTarget: onTarget, goals: goals, saves: saves,
      blocks: blocks, keyPasses: Math.round(sum("keyPasses")),
      tackles: tackles, errors: Math.round(sum("errors")),
      attacks: Math.round(totals.attacks || 0),
      offsides: Math.round(totals.offsides || 0),
      dangerous: Math.round(totals.dangerous || 0),
      /* الأخطاء: كل كارت تقريبًا بيجي بعد ٣-٤ أخطاء، والجزاء بيضيف خطأ */
      corners: corners, fouls: Math.round(yellow * 3.4 + red * 4.2),
      yellow: yellow, red: red
    };
  }

function statsBodyHTML(label) {
    const mine = teamStats(true), opp = teamStats(false);
    const pm = possession();
    mine.poss = pm; opp.poss = 100 - pm;
    return `<div class="ggm-st-head">
        <div class="ggm-st-team">${matchCrestHTML(CG.myIdentity, CG.myName, false)}<small>${esc(CG.myName)}</small></div>
        <div class="ggm-st-score"><b dir="rtl" class="ggm-st-sc"><em>${CG.scoreMe}</em><i>-</i><em>${CG.scoreOpp}</em></b><span>${label}</span></div>
        <div class="ggm-st-team">${matchCrestHTML(CG.oppIdentity, CG.oppName, true)}<small>${esc(CG.oppName)}</small></div>
      </div>
      <div class="ggm-stats ggm-stats-c">${STAT_ROWS.map(row => {
        const a = mine[row.key] || 0, b = opp[row.key] || 0, suffix = row.suffix || "";
        return `<div class="ggm-st-row"><b dir="ltr" class="${a > b ? "hi" : ""}">${a}${suffix}</b><span>${row.label}</span><b dir="ltr" class="${b > a ? "hi opp" : ""}">${b}${suffix}</b></div>`;
      }).join("")}</div>`;
  }

function fitTight(sheet) {
    const box = sheet && sheet.querySelector(".ggm-sheet-in");
    if (!box) return;
    box.style.maxHeight = "calc(100dvh - 6px)";
    for (let level = 0; level <= 3; level++) {
      box.classList.remove("t1", "t2", "t3");
      if (level) box.classList.add("t" + level);
      if (box.scrollHeight <= box.clientHeight + 1) break;
    }
  }

function lineupRowsHTML() {
    const formation = (typeof formationById === "function" ? formationById(CG.formation) : null) || { lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] };
    const slots = formationSlots(CG.formation);
    const roleSlots = (typeof formationRoleSlots === "function" ? formationRoleSlots(CG.formation) : []) || [];
    const table = new Map(liveTable(CG.names, true).map(row => [row.name, row]));
    const offsets = { G: 0, D: 1, M: 1 + slots.filter(position => position === "D").length, F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length };
    const used = { G: 0, D: 0, M: 0, F: 0 };
    return formation.lines.map(([position, count]) => {
      const cells = Array.from({ length: count }, () => {
        const index = offsets[position] + used[position]++;
        const player = CG.players[index];
        if (!player) return `<div class="pitch-player squad-slot empty"></div>`;
        const row = table.get(player.n);
        const frozen = CG.finalRatings ? CG.finalRatings.get(player.n) : null;
        const rating = frozen != null ? frozen : (row ? row.rating : 6);
        const cls = rating >= 7.2 ? "" : rating >= 6.2 ? "mid" : "low";
        const role = roleSlots[index] || slots[index] || "";
        const short = (typeof POS_SHORT !== "undefined" && POS_SHORT[role]) || role;
        return `<div class="pitch-player squad-slot has-player-card" data-role="${role}">
          <span class="ggm-rt-badge ${cls}" dir="ltr">${rating.toFixed(1)}</span>
          ${cardBadgeHTML(player.n)}
          ${cardHTML(player, "squad-player-card", "", role)}
          ${spBadgesHTML(player.n)}
          <span class="match-role-tag" dir="ltr"><i>${short}</i><b>◆</b></span>
        </div>`;
      }).join("");
      return `<div class="pitch-row" data-line="${position}" data-count="${count}">${cells}</div>`;
    }).join("");
  }

function ratingsObject(rows) {
    const map = {};
    (rows || []).forEach(row => { if (row && row.name) map[row.name] = row.rating; });
    return map;
  }

function lineupPitchHTML(team, formation, ratings, mvpName, isMine, subs) {
    const shape = (typeof formationById === "function" ? formationById(formation) : null) || { id: formation || "4-3-3", lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] };
    const rows = Math.max(1, shape.lines.length);
    const cols = Math.max.apply(null, shape.lines.map(line => line[1]));
    if (typeof matchFormationRows === "function" && team && team.length) {
      return `<div class="match-pitch single fut-pitch" style="--match-pitch-max:${rows * 150}px;--match-row-count:${rows};--cols:${cols}">${matchFormationRows(team, shape.id, ratings || {}, mvpName || null, false, true, isMine !== false, subs || null)}</div>`;
    }
    return `<div class="pitch squad-pitch fut-pitch ggm-lineup" style="--rows:${rows};--cols:${cols}">${lineupRowsHTML()}</div>`;
  }

function ovrBadge(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "";
    return `<span class="ggm-ovr" title="التقييم العام للتشكيلة"><small>OVR</small><b dir="ltr">${Math.round(Number(value))}</b></span>`;
  }

function lineupTabsHTML(mine, opp) {
    return `<div class="match-lineup" data-view="mine">
      <div class="match-lineup-view" data-lineup="mine">
        <div class="match-formation-label">${mine.label} · <b dir="ltr">${esc(mine.formation)}</b>${ovrBadge(mine.ovr)}</div>
        ${lineupPitchHTML(mine.team, mine.formation, mine.ratings, mine.mvp, true, mine.subs)}
      </div>
      <div class="match-lineup-view" data-lineup="opp" hidden>
        <div class="match-formation-label">${opp.label} · <b dir="ltr">${esc(opp.formation)}</b>${ovrBadge(opp.ovr)}</div>
        ${lineupPitchHTML(opp.team, opp.formation, opp.ratings, opp.mvp, false, opp.subs)}
      </div>
      <div class="match-pitch-tools" dir="ltr">
        <button type="button" class="match-view-btn active" data-match-view="mine" aria-pressed="true" aria-label="تشكيلتي" title="تشكيلتي">${PITCH_ICON}</button>
        <button type="button" class="match-view-btn" data-match-view="opp" aria-pressed="false" aria-label="تشكيلة الخصم" title="تشكيلة الخصم">${PITCH_ICON}</button>
      </div>
    </div>`;
  }

function wireLineupTabs(root) {
    if (!root) return;
    root.querySelectorAll("[data-match-view]").forEach(button => {
      button.onclick = () => {
        const view = button.dataset.matchView;
        const lineup = root.querySelector(".match-lineup");
        if (!lineup) return;
        lineup.dataset.view = view;
        lineup.querySelectorAll("[data-lineup]").forEach(panel => { panel.hidden = panel.dataset.lineup !== view; });
        root.querySelectorAll("[data-match-view]").forEach(item => {
          const active = item.dataset.matchView === view;
          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });
      };
    });
  }

function oppTeam() {
    return oppPlayers().filter(Boolean);
  }

function cardsOf(name, mine) {
    const side = mine !== false;
    const events = (CG.feed || []).filter(event => event.who === name && evMine(event) === side && (event.type === "yellow" || event.type === "red"));
    const yellows = events.filter(event => event.type === "yellow").length;
    const red = events.some(event => event.type === "red");
    return { yellows: yellows, red: red || yellows >= 2 };
  }

function cardBadgeHTML(name, mine) {
    const cards = cardsOf(name, mine);
    if (!cards.yellows && !cards.red) return "";
    return `<span class="ggm-cards" aria-hidden="true">${cards.yellows ? `<i class="yc"></i>` : ""}${cards.red ? `<i class="rc"></i>` : ""}</span>`;
  }

function luBenchHTML(pick) {
    const cells = CG.benchSlots.map((player, index) => {
      if (!player) return "";
      const blocked = usedName(player.n) || isOff(player.n, true) || CG.pendIn.indexOf(player.n) >= 0;
      const role = player.role || player.p || "";
      return `<button type="button" class="ggm-bn${pick === index ? " lu-sel" : ""}${blocked ? " used" : ""}" data-lu-bench="${index}" data-ggm-slot="bench" data-index="${index}" aria-label="${esc(player.n)}">
        ${cardHTML(player, "squad-player-card", "", role)}
        <small>${esc(role)} · ${player.r}</small>
      </button>`;
    }).join("");
    return cells || `<span class="ggm-sheet-note">لا يوجد بدلاء</span>`;
  }

function tireBarHTML(player) {
    const pct = tiredPct(player, true);
    if (pct < 10) return "";
    const level = pct >= 70 ? "hi" : pct >= 40 ? "mid" : "lo";
    return `<span class="ggm-tire ${level}" style="--t:${pct}" title="تعب ${pct}%" aria-label="تعب ${pct}%"></span>`;
  }

function luPitchHTML() {
    const shape = (typeof formationById === "function" ? formationById(CG.formation) : null) || { lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] };
    const slots = formationSlots(CG.formation);
    const roleSlots = (typeof formationRoleSlots === "function" ? formationRoleSlots(CG.formation) : []) || [];
    const table = new Map(liveTable(CG.names, true).map(row => [row.name, row]));
    const offsets = { G: 0, D: 1, M: 1 + slots.filter(position => position === "D").length, F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length };
    const used = { G: 0, D: 0, M: 0, F: 0 };
    return shape.lines.map(([position, count]) => {
      const cells = Array.from({ length: count }, () => {
        const index = offsets[position] + used[position]++;
        const player = CG.players[index];
        if (!player) return `<div class="pitch-player squad-slot empty"></div>`;
        const row = table.get(player.n);
        const rating = row ? row.rating : 6;
        const cls = rating >= 7.2 ? "" : rating >= 6.2 ? "mid" : "low";
        const role = roleSlots[index] || slots[index] || "";
        const short = (typeof POS_SHORT !== "undefined" && POS_SHORT[role]) || role;
        return `<button type="button" class="pitch-player squad-slot has-player-card lu-card${CG.swapPick === index ? " lu-sel" : ""}" data-lu-index="${index}" data-ggm-slot="starter" data-index="${index}" aria-label="${esc(player.n)}">
          <span class="ggm-rt-badge ${cls}" dir="ltr">${rating.toFixed(1)}</span>
          ${cardBadgeHTML(player.n, true)}
          ${cardHTML(player, "squad-player-card", "", role)}
          ${spBadgesHTML(player.n)}
          <span class="match-role-tag" dir="ltr"><i>${short}</i><b>◆</b></span>
          ${tireBarHTML(player)}
        </button>`;
      }).join("");
      return `<div class="pitch-row" data-line="${position}" data-count="${count}">${cells}</div>`;
    }).join("");
  }

function oppBenchCellsHTML(list, usedNames) {
    const used = new Set(usedNames || []);
    const cells = (list || []).filter(Boolean).map(player => {
      const role = player.role || player.p || "";
      return `<div class="ggm-bn${used.has(player.n) ? " used" : ""}" aria-label="${esc(player.n)}">
        ${cardHTML(player, "squad-player-card", "", role)}
        <small>${esc(role)} · ${player.r}</small>
      </div>`;
    }).join("");
    return cells || `<span class="ggm-sheet-note">لا يوجد بدلاء</span>`;
  }

function liveOppBenchHTML() {
    const o = CG.opp || {};
    if (Array.isArray(o.shownBench)) return oppBenchCellsHTML(o.shownBench, o.usedBench);
    return `<span class="ggm-sheet-note">لا يوجد بدلاء</span>`;
  }

function benchOptions() {
    return CG.benchSlots
      .map((player, index) => ({ player: player, index: index }))
      .filter(item => !!item.player && !usedName(item.player.n) && !isOff(item.player.n, true) && CG.pendIn.indexOf(item.player.n) < 0);
  }

function slotGroup(index) {
    return CG.slots[index] || (CG.players[index] ? CG.players[index].p : "M");
  }

function canDropAt(incoming) {
    return !!incoming;
  }

function oppRecalc() {
    const o = CG.opp;
    const list = oppPlayers();
    const base0 = lineupBaseRating(list, o.formation);
    const base = base0 === null ? Math.round(list.reduce((sum, player) => sum + player.r, 0) / 11) : base0;
    o.baseAvg = base;
    o.avg = Math.min(99, Math.max(1, Math.round(coachAdjustedPower(base, o.coach) + tacticsBreakdown(list, o.slots || formationSlots(o.formation), CG.oppTactics).total + homeBonus(false))));
  }

function aiBenchFor(o) {
    if (!o || o.aiBench || CG.online) return;
    o.aiBench = true;
    const catalog = typeof P !== "undefined" && Array.isArray(P) ? P : [];
    const taken = new Set([].concat(o.names || [], CG.names || [], CG.benchNames || []).filter(Boolean));
    const want = { G: 1, D: 2, M: 2, F: 2 };
    const base = o.baseAvg || 72;
    const bench = [];
    /* الدكة بتتولد من البذرة مش من Math.random: السيرفر بيعيد الماتش بنفس البذرة،
       فلازم يطلع نفس الدكة بالظبط. نفس الترتيب ونفس المرشحين، والاختيار بس بقى محسوب. */
    let benchRoll = 0;
    Object.keys(want).forEach(group => {
      const pool = catalog.filter(player => player && player.p === group && !taken.has(player.n) && player.r >= base - 8 && player.r <= base + 2);
      const wide = pool.length >= want[group] ? pool : catalog.filter(player => player && player.p === group && !taken.has(player.n))
        .sort((a, b) => Math.abs(a.r - base) - Math.abs(b.r - base)).slice(0, 12);
      for (let k = 0; k < want[group] && wide.length; k++) {
        const pick = wide.splice(Math.floor(hashRoll(CG.seed || 1, benchRoll++, 0x51ED) * wide.length), 1)[0];
        taken.add(pick.n);
        bench.push(pick);
      }
    });
    o.bench = bench;
    o.shownBench = bench.slice();
    o.usedBench = [];
  }

/* ترتيب الدكة: أول اسم في الدكة هو أول بديل بينزل.
     لو أساسي خلص طاقته (تعب ٦٠٪ أو أكتر) في الشوط التاني، أول بديل متاح بيلعب نفس المركز بينزل مكانه،
     مرة واحدة في المباراة وبس لو لسه فيه تبديلات. أونلاين ممنوع (الجهازين لازم يتفقوا على نفس التبديل). */
  function benchAutoSub(minute) {
    if (minute < 62) { CG.autoSubAt = 0; return; }
    if (CG.online || !CG.live || CG.halftime || CG.autoSubAt || CG.subsLeft <= 0) return;
    if (minute > 86) return;
    const tired = [];
    CG.players.forEach((player, index) => {
      if (!player || isOff(player.n, true)) return;
      const group = slotGroupOf(CG.slots, index);
      if (group === "G") return;
      const t = tiredPct(player, true, minute);
      if (t >= 60) tired.push({ player: player, group: group, t: t });
    });
    if (!tired.length) return;
    tired.sort((a, b) => b.t - a.t);
    const outgoing = tired[0];
    /* أول اسم في ترتيب الدكة: نفس الخط الأول، وبعده الخط الملاصق بس (دفاع↔وسط↔هجوم).
       مفيش حارس بيدخل مكان لاعب ملعب، ومفيش دفاع بيدخل مكان مهاجم. */
    const LINE = { G: 0, D: 1, M: 2, F: 3 };
    const order = (CG.benchSlots || []).map((player, index) => ({ player: player, index: index }))
      .filter(item => item.player && !usedName(item.player.n) && !isOff(item.player.n, true) && CG.pendIn.indexOf(item.player.n) < 0);
    const groupOf = item => item.player.p || "M";
    const near = item => groupOf(item) !== "G" && Math.abs(LINE[groupOf(item)] - LINE[outgoing.group]) <= 1;
    const pick = order.find(item => groupOf(item) === outgoing.group) || order.find(near);
    if (!pick) return;
    CG.autoSubAt = minute;
    CG.used.push(outgoing.player.n);
    CG.subsLeft--;
    CG.pendIn.push(pick.player.n);
    queueChange({ E: Math.min(minute + 1, 90), host: !CG.guest, seq: ++CG.seq, own: true, k: "sub", out: outgoing.player.n,
      inn: JSON.parse(JSON.stringify(Object.assign({}, pick.player, { alt: Array.isArray(pick.player.alt) ? pick.player.alt.slice() : [] }))) });
  }

  function aiCoachTick(minute) {
    benchAutoSub(minute);
    const o = CG.opp;
    if (CG.online || !CG.live || !o || !o.bench || CG.halftime || minute < 55 || minute > 88) return;
    if (CG.aiLastMin === minute) return;
    CG.aiLastMin = minute;
    const seed = CG.seed || 1;
    const goals = CG.feed.filter(e => e.type === "goal");
    let mineG = 0, oppG = 0;
    goals.forEach(e => { if (evMine(e)) mineG++; else oppG++; });
    const diff = oppG - mineG;
    /* الضغط */
    if (!o.aiPressAt || minute - o.aiPressAt >= 10) {
      const press = CG.oppTactics && CG.oppTactics.press;
      const want = diff < 0 && minute >= 60 ? "high" : (diff >= 1 && minute >= 75 ? "low" : null);
      if (want && press !== want && hashRoll(seed, minute, 9300) < 0.5) {
        o.aiPressAt = minute;
        queueChange({ E: minute, host: !CG.guest, seq: ++CG.seq, own: false, k: "tac", g: "press", v: want });
      }
    }
    /* التبديل */
    const done = CG.feed.filter(e => e.type === "sub" && e.mine === false).length;
    if (done >= MAX_SUBS || (o.aiSubAt && minute - o.aiSubAt < AI_SUB_GAP)) return;
    if (hashRoll(seed, minute, 9100) > 0.45) return;
    const players = oppPlayers();
    const roles = formationRoleSlots(o.formation);
    let best = null;
    players.forEach((player, index) => {
      if (!player || isOff(player.n, false)) return;
      const role = roles[index] || player.role;
      if (tireGroup(role) === "G") return;
      const t = tiredPct(player, false, minute);
      const limit = 35 + 20 * hashRoll(seed, 0, 9200 + index);
      if (t >= limit && (!best || t > best.t)) best = { player, index, t, group: tireGroup(role) };
    });
    if (!best) return;
    const avail = (o.shownBench || []).filter(b => b && !(o.usedBench || []).includes(b.n) && b.p === best.group);
    if (!avail.length) return;
    avail.sort((a, b) => b.r - a.r);
    const pick = diff < 0 ? avail[0] : (diff > 0 && minute >= 70 ? avail[avail.length - 1] : avail[Math.min(avail.length - 1, hashRoll(seed, minute, 9400) < 0.5 ? 0 : 1)]);
    o.aiSubAt = minute;
    queueChange({ E: minute, host: !CG.guest, seq: ++CG.seq, own: false, k: "sub", out: best.player.n, inn: Object.assign({}, pick, { alt: Array.isArray(pick.alt) ? pick.alt.slice() : [] }) });
  }

function slotGroupOf(slots, index) {
    const slot = slots && slots[index];
    return (typeof slot === "string" ? slot : (slot && slot.group)) || "M";
  }

function fitsSlotIn(slots, player) {
    return !!player;
  }

function canSwapPitch(a, b) {
    if (a === b) return false;
    const pa = CG.players[a], pb = CG.players[b];
    if (!pa || !pb) return false;
    return fitsSlotIn(CG.slots, pa, b) && fitsSlotIn(CG.slots, pb, a);
  }

function halfEndMinute() { return CG.half === 1 ? 45 : 90; }

function queueChange(change) {
    CG.pending.push(change);
    CG.pending.sort((a, b) => a.E - b.E || (a.host === b.host ? a.seq - b.seq : (a.host ? -1 : 1)));
  }

function requestChange(body) {
    const change = Object.assign({ E: Math.min(CG.minute + CHANGE_LEAD, halfEndMinute()), host: !CG.guest, seq: ++CG.seq, own: true }, body);
    queueChange(change);
    onlineSend({ t: "coach-chg", c: Object.assign({}, body, { E: change.E, seq: change.seq }) });
  }

function onlineOnChange(raw) {
    if (!CG.live || !raw || typeof raw !== "object") return;
    const E = clampNum(Number.isFinite(raw.E) ? Math.round(raw.E) : CG.minute, CG.minute, halfEndMinute());
    const seq = Number.isSafeInteger(raw.seq) ? raw.seq : 0;
    const base = { E: E, host: !!CG.guest, seq: seq, own: false };
    if (raw.k === "tac" && SP_KEYS.indexOf(raw.g) >= 0) {
      /* الكابتن والكرات الثابتة: اسم لاعب في تشكيلة الخصم أو فاضي للتلقائي، ومش بيستهلك من تغييرات التكتيك */
      if (typeof raw.v !== "string" || (raw.v && (CG.opp.names || []).indexOf(raw.v) < 0)) return;
      return queueChange(Object.assign(base, { k: "tac", g: raw.g, v: raw.v }));
    }
    if (raw.k === "tac") {
      const g = typeof raw.g === "string" ? raw.g : "press";
      const opts = TAC_LIVE.indexOf(g) >= 0 ? inMatchOpts(g) : null;
      if (!opts || !opts.some(pair => pair[0] === raw.v)) return;
      if (CG.oppTacReq >= MAX_TAC) return;
      CG.oppTacReq++;
      return queueChange(Object.assign(base, { k: "tac", g: g, v: raw.v }));
    }
    if (raw.k === "sub") {
      const o = CG.opp;
      const inn = raw.inn;
      if (typeof raw.out !== "string" || !inn || !validNetworkPlayer(inn)) return;
      if (CG.oppSubsReq >= MAX_SUBS) return;
      const index = o.names.indexOf(raw.out);
      if (index < 0 || o.names.indexOf(inn.n) >= 0) return;
      if (!inn) return;
      CG.oppSubsReq++;
      return queueChange(Object.assign(base, { k: "sub", out: raw.out, inn: Object.assign({}, inn, { alt: Array.isArray(inn.alt) ? inn.alt.slice() : [] }) }));
    }
    if (raw.k === "swap") {
      const o = CG.opp;
      if (typeof raw.a !== "string" || typeof raw.b !== "string" || raw.a === raw.b) return;
      const i = (o.names || []).indexOf(raw.a), j = (o.names || []).indexOf(raw.b);
      if (i < 0 || j < 0) return;
      if (!fitsSlotIn(o.slots, o.players[i], j) || !fitsSlotIn(o.slots, o.players[j], i)) return;
      return queueChange(Object.assign(base, { k: "swap", a: raw.a, b: raw.b }));
    }
    if (raw.k === "fm") return;
  }

function finalStatsRowsHTML() {
    const mine = teamStats(true), opp = teamStats(false);
    const rows = [["تسديدات", mine.shots, opp.shots], ["على المرمى", mine.onTarget, opp.onTarget], ["تمريرات", mine.passes, opp.passes], ["دقة التمرير", mine.accuracy + "%", opp.accuracy + "%"], ["تصديات", mine.saves, opp.saves], ["تسلل", mine.offsides, opp.offsides]];
    return rows.map(([label, a, b]) => {
      const na = parseFloat(a) || 0, nb = parseFloat(b) || 0;
      const total = na + nb || 1;
      return `<div class="ggm-stat-row"><b dir="ltr">${a}</b><div class="ggm-stat-mid"><span>${label}</span><div class="ggm-stat-bar"><i style="width:${Math.round(na / total * 100)}%"></i><i class="opp" style="width:${Math.round(nb / total * 100)}%"></i></div></div><b dir="ltr">${b}</b></div>`;
    }).join("");
  }

function finalTable() {
    const mine = liveTable(CG.names, true);
    const opp = liveTable((CG.opp && CG.opp.names) || [], false);
    const win = CG.scoreMe > CG.scoreOpp, draw = CG.scoreMe === CG.scoreOpp;
    const bonus = win ? 0.3 : draw ? 0.1 : 0;
    return {
      mine: mine.map(row => Object.assign({}, row, { rating: Math.round(Math.min(10, row.rating + bonus) * 10) / 10, side: "mine" })),
      opp: opp.map(row => Object.assign({}, row, { rating: Math.round(Math.min(10, row.rating - bonus) * 10) / 10, side: "opp" }))
    };
  }

function evPairs(event) {
    const base = evMine(event);
    const out = [];
    const add = (name, mine) => { if (name) out.push([name, mine]); };
    const crossTeamWho = (event.type === "goal" && event.own) || event.type === "pen";
    add(event.who, crossTeamWho ? !base : base);
    if (event.with) add(event.with, typeof event.wm === "boolean" ? event.wm : (event.type === "act" && event.kind === "tackle" ? !base : base));
    add(event.to, base);
    add(event.assist, base);
    add(event.for, base);
    if (event.by) add(event.by, !base);
    return out;
  }

function emptyStats() {
    return { mins: {}, passes: 0, passesOk: 0, tackles: 0, tacklesWon: 0, errors: 0, saves: 0, blocks: 0,
             shots: 0, onTarget: 0, keyPasses: 0, keyMissed: 0, goals: 0, assists: 0, crosses: 0, interceptions: 0 };
  }

function addStat(row, minute, key, amount) {
    if (!row) return;
    /* اللاعب اللي خرج (طرد/تبديل) مابيتسجلوش أي فعل بعد دقيقة خروجه */
    const off = (row.name && CG.offAt) ? CG.offAt[sk(!!row.mine, row.name)] : undefined;
    if (off !== undefined && minute >= off) return;
    const bucket = row.mins[minute] || (row.mins[minute] = {});
    bucket[key] = (bucket[key] || 0) + (amount || 1);
    row[key] = (row[key] || 0) + (amount || 1);
  }

function statsUpTo(row, upto) {
    const out = emptyStats();
    if (!row) return out;
    const limit = Math.max(0, Math.min(90, upto || 0));
    for (let minute = 1; minute <= limit; minute++) {
      const bucket = row.mins[minute];
      if (!bucket) continue;
      Object.keys(bucket).forEach(key => { out[key] = (out[key] || 0) + bucket[key]; });
    }
    return out;
  }

function sidePlayers(mine) {
    if (mine) {
      return (CG.players || []).map((player, index) => {
        if (!player) return null;
        const roles = formationRoleSlots(CG.formation);
        return { name: player.n, group: CG.slots[index] || player.p || "M", r: player.r, role: roles[index] || (CG.slots[index] || "M") };
      });
    }
    const names = (CG.opp && CG.opp.names) || [];
    const slots = (CG.opp && CG.opp.slots) || [];
    const oppList = oppPlayers();
    const oppSpots = (CG.opp && CG.opp.spots) || {};
    const formation = (CG.opp && CG.opp.formation) || CG.formation;
    return names.map((name, index) => {
      if (!name) return null;
      const player = oppList[index];
      const roles = formationRoleSlots(formation);
      return { name: name, group: slots[index] || "M", r: player ? player.r : 80, role: roles[index] || (slots[index] || "M") };
    });
  }

function throughBall(list, seed, minute, salt, tactics) {
    const pickWeighted = (weights, roll, skip) => {
      const entries = list
        .filter(player => player && player !== skip && player.group !== "G")
        .map(player => ({ player: player, weight: (weights[player.group] || 0) * roleMul(THROUGH_ROLE, tactics, player.name) }))
        .filter(entry => entry.weight > 0);
      const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
      if (!total) return null;
      let rest = roll * total;
      for (let index = 0; index < entries.length; index++) {
        rest -= entries[index].weight;
        if (rest <= 0) return entries[index].player;
      }
      return entries[entries.length - 1].player;
    };
    const passer = pickWeighted(THROUGH_PASSER, hashRoll(seed, minute, salt), null);
    if (!passer) return null;
    const target = pickWeighted(THROUGH_TARGET[passer.group] || THROUGH_TARGET.M, hashRoll(seed, minute, salt + 9), passer);
    if (!target) return null;
    return { who: passer.name, to: target.name };
  }

function passTarget(list, fromIndex, seed, minute, salt) {
    const from = list[fromIndex];
    if (!from) return null;
    const lineOf = group => (group === "G" ? 0 : group === "D" ? 1 : group === "M" ? 2 : 3);
    const base = lineOf(from.group);
    const options = list
      .map((player, index) => ({ player: player, index: index }))
      .filter(entry => entry.player && entry.index !== fromIndex && entry.player.group !== "G")
      .map(entry => {
        const gap = Math.abs(lineOf(entry.player.group) - base);
        const weight = gap === 0 ? 4 : gap === 1 ? 2.2 : 0.35;
        return { name: entry.player.name, weight: weight };
      });
    const total = options.reduce((sum, entry) => sum + entry.weight, 0);
    if (!total) return null;
    let roll = hashRoll(seed, minute, salt) * total;
    for (let index = 0; index < options.length; index++) {
      roll -= options[index].weight;
      if (roll <= 0) return options[index].name;
    }
    return options[options.length - 1].name;
  }

function buildActions(goals) {
    const seed = CG.seed;
    /* أهداف مش من موديل الأهداف المتوقعة: هدف عكسي أو هدية من تمريرة مدافع خاطئة */
    const extraGoals = [];
    const stats = new Map();
    const commentary = [];
    const sides = [
      { mine: true, list: sidePlayers(true), salt: cm(true) ? 0 : 500, fx: (CG.fx || matchFx()).me },
      { mine: false, list: sidePlayers(false), salt: cm(false) ? 0 : 500, fx: (CG.fx || matchFx()).opp }
    ];
    if (CG.guest) sides.reverse();
    const sideOf = {};
    sides.forEach(side => {
      sideOf[side.mine ? "mine" : "opp"] = side;
      side.list.forEach(player => {
        if (player) stats.set(sk(side.mine, player.name), Object.assign({ name: player.name, group: player.group, mine: side.mine }, emptyStats()));
      });
    });
    const keeperOf = side => {
      const keeper = side.list.find(player => player && player.group === "G");
      return keeper ? stats.get(sk(side.mine, keeper.name)) : null;
    };
    /* الأهداف اللي اتولدت فوق هي تسديدات اتحولت لهدف، مش رقم لوحده */
    const goalMinutes = { mine: {}, opp: {} };
    (goals || []).forEach(event => {
      const key = event.me ? "mine" : "opp";
      goalMinutes[key][event.m] = (goalMinutes[key][event.m] || 0) + 1;
    });

    const pickPlayer = (side, roll, weightOf) => {
      const entries = side.list
        .filter(player => player)
        .map(player => ({ name: player.name, weight: weightOf(player) }))
        .filter(entry => entry.weight > 0);
      const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
      if (!total) return null;
      let rest = roll * total;
      for (let index = 0; index < entries.length; index++) {
        rest -= entries[index].weight;
        if (rest <= 0) return entries[index].name;
      }
      return entries[entries.length - 1].name;
    };
    /* الحارس مش بيمرر ومش بيستقبل تمرير: وزنه صفر في التمرير والاستلام (طلب تارق) */
    const passWeight = player => (player.group === "G" ? 0 : player.group === "D" ? 2.2 : player.group === "M" ? 3.2 : 1.4);
    const shotWeight = player => (player.group === "F" ? 4.5 : player.group === "M" ? 1.6 : player.group === "D" ? 0.35 : 0);
    const crossWeight = player => (player.group === "D" ? 1.2 : player.group === "F" ? 1.6 : player.group === "M" ? 1.0 : 0);
    /* الحارس مش بيدخل ولا بيعترض — بيصد بس */
    const interceptWeight = player => (player.group === "D" ? 3 : player.group === "M" ? 2.5 : player.group === "F" ? 0.8 : 0);
    const skillOf = player => Math.max(0.55, Math.min(0.97, 0.62 + ((player.r || 80) - 70) * 0.012));
    const playerByName = (side, name) => side.list.find(player => player && player.name === name) || null;

    /* حجم الهجمات والتسديدات بيتبع قوة الفريق قصاد دفاع الخصم (نفس موديل الأهداف المتوقعة):
       فريق أقوى بفرق واضح بيهاجم ويسدد أكتر بكتير، والأضعف نادرًا يعدّي ١٠-١٢ تسديدة. */
    let volMine = 1, volOpp = 1;
    if (CG.split && CG.oppSplit) {
      const xgAll = expectedGoals(CG.split.att, CG.split.def, CG.oppSplit.att, CG.oppSplit.def);
      volMine = clampNum(Math.pow(xgAll.xgMe / VOL_BASE_XG, VOL_EXP), VOL_MIN, VOL_MAX);
      volOpp = clampNum(Math.pow(xgAll.xgOpp / VOL_BASE_XG, VOL_EXP), VOL_MIN, VOL_MAX);
    }
    sides.forEach(side => { side.vol = side.mine ? volMine : volOpp; });
    /* التمريرات: مجموع واقعي (~٣٠٠-٦٠٠ للفريق). الاستحواذ بيتحدد من تقسيمها، وبيتأثر بوسط الملعب (من تكتيك الأسلوب وفرق الوسط)
       وبفرق القوة بشكل محدود، فمفيش ٩٠٠ قصاد ١١٠. */
    if (CG.split && CG.oppSplit) {
      const gapAll = (CG.split.att + CG.split.def) - (CG.oppSplit.att + CG.oppSplit.def);
      const dom = clampNum(0.2 * gapAll, -12, 12) / 40;
      sides.forEach(side => {
        const tf = Math.pow(clampNum(side.fx.passMul, 0.7, 1.3), 0.6);
        side.passTarget = clampNum(PASS_BASE * (1 + (side.mine ? dom : -dom)) * tf, 250, 650);
      });
    } else sides.forEach(side => { side.passTarget = PASS_BASE; });
    CG.teamTotals = {};
    sides.forEach(side => {
      const key = side.mine ? "mine" : "opp";
      const rival = sideOf[side.mine ? "opp" : "mine"];
      const rivalKeeper = keeperOf(rival);
      const totals = { attacks: 0, dangerous: 0, blocks: 0, offsides: 0 };
      const attackers = side.list.filter(Boolean);
      const fx = side.fx;
      const defenders = side.list.filter(player => player && (player.group === "D" || player.group === "M"));

      /* التدخلات: فعل دفاعي محسوب دقيقة بدقيقة (ناجح أو فاشل) */
      side.list.forEach(player => {
        if (!player) return;
        const row = stats.get(sk(side.mine, player.name));
        const rate = ACTION_RATE.tackles[player.group] || 0;
        const skill = skillOf(player);
        const salt = side.salt + player.name.length * 3;
        const tackleRate = rate * side.fx.tackleMul;
        for (let minute = 1; minute <= 90; minute++) {
          if (hashRoll(seed, minute, 300 + salt) > tackleRate) continue;
          addStat(row, minute, "tackles", 1);
          if (hashRoll(seed, minute, 310 + salt) < skill - 0.05 + side.fx.tackleWin) addStat(row, minute, "tacklesWon", 1);
        }
      });

      let chainPasses = 0;
      const addCorner = minute => {
        totals.corners = (totals.corners || 0) + 1;
        totals.minutes = totals.minutes || {};
        { const c = (totals.minutes[minute] || (totals.minutes[minute] = {})); c.corners = (c.corners || 0) + 1; }
      };
      /* تمريرة واحدة: ناجحة أو لا، والفاشلة ممكن تبقى اعتراض من الخصم، والعرضية تمريرة من لاعب طرف */
      const makePass = (minute, idx) => {
        let passerName = pickPlayer(side, hashRoll(seed, minute, 120 + side.salt + idx * 13), passWeight);
        if (!passerName) return null;
        const isCross = hashRoll(seed, minute, 400 + side.salt + idx * 19) < 0.012 * fx.crossMul;
        if (isCross) passerName = pickPlayer(side, hashRoll(seed, minute, 410 + side.salt + idx * 23), crossWeight) || passerName;
        const row = stats.get(sk(side.mine, passerName));
        addStat(row, minute, "passes", 1);
        if (isCross) {
          addStat(row, minute, "crosses", 1);
          if (hashRoll(seed, minute, 440 + side.salt + idx * 5) < 0.22) addCorner(minute);
        }
        const ok = hashRoll(seed, minute, 130 + side.salt + idx * 17) < clampNum(skillOf(playerByName(side, passerName)) + fx.acc, 0.4, 0.98);
        if (ok) { addStat(row, minute, "passesOk", 1); return { name: passerName, ok: true }; }
        addStat(row, minute, "errors", 1);
        /* تمريرة المدافع الخاطئة (طلب تارق): يا مدافع تاني يقطعها ويسترجع،
           يا هجمة خطيرة والحارس يتصدى، أو نادرًا جدًا هدف للخصم. */
        const passerPlayer = playerByName(side, passerName);
        if (passerPlayer && passerPlayer.group === "D") {
          const chain = hashRoll(seed, minute, 620 + side.salt + idx * 37);
          if (chain < 0.004 && !goalMinutes[key][minute] && (totals.chainGoals || 0) < 1) {
            const taker = pickPlayer(rival, hashRoll(seed, minute, 630 + side.salt + idx * 41), shotWeight);
            if (taker) {
              goalMinutes[key][minute] = (goalMinutes[key][minute] || 0) + 1;
              totals.chainGoals = (totals.chainGoals || 0) + 1;
              extraGoals.push({ m: minute, type: "goal", who: taker, me: !side.mine, fromError: passerName });
            }
          } else if (chain < 0.34) {
            /* تدخل الخصم على المدافع اللي ضيّع التمريرة. المدخل لازم يكون من الفريق التاني
               (طلب تارق): قبل كده كان بيتسحب من نفس الفريق فكان بيطلع "لاعب بيدخل على زميله". */
            const recover = pickPlayer(rival, hashRoll(seed, minute, 640 + side.salt + idx * 43),
              player => interceptWeight(player) * Math.max(0.15, duelFit(player, passerPlayer)));
            const rrow = recover ? stats.get(sk(!side.mine, recover)) : null;
            if (rrow) { addStat(rrow, minute, "tackles", 1); addStat(rrow, minute, "tacklesWon", 1); }
            if (recover) commentary.push({ m: minute, type: "act", kind: "tackle", how: "cut", who: recover, with: passerName, me: !side.mine, wm: side.mine });
          } else if (chain < 0.68) {
            const keeper = keeperOf(side);
            const taker = pickPlayer(rival, hashRoll(seed, minute, 650 + side.salt + idx * 47), shotWeight);
            if (keeper && taker) {
              const takerRow = stats.get(sk(!side.mine, taker));
              if (takerRow) { addStat(takerRow, minute, "shots", 1); addStat(takerRow, minute, "onTarget", 1); }
              addStat(keeper, minute, "saves", 1);
              commentary.push({ m: minute, type: "act", kind: "save", who: keeper.name, by: taker, me: side.mine });
            }
          }
        }
        if (hashRoll(seed, minute, 420 + side.salt + idx * 29) < clampNum(0.15 * rival.fx.interceptMul, 0.06, 0.4)) {
          const passerSpot = playerByName(side, passerName);
          const picker = pickPlayer(rival, hashRoll(seed, minute, 430 + side.salt + idx * 31),
            player => interceptWeight(player) * duelFit(player, passerSpot));
          const irow = picker ? stats.get(sk(!side.mine, picker)) : null;
          if (irow) addStat(irow, minute, "interceptions", 1);
        }
        return { name: passerName, ok: false };
      };

      /* ===== الهجمة بقت سلسلة مترابطة زي الكورة الحقيقية =====
         استلام من الدفاع → تمريرات بتعدّي الخطوط → تدخل أو تسديدة → تصدي أو هدف.
         كل خطوة بتختار اللاعب من مركزه في الخطة، والتكتيك (بناء اللعب/الضغط/العرض/الأسلوب)
         بيغيّر احتمال كل خطوة، والحارس مش داخل في أي تمريرة. */
      const lineRank = group => (group === "G" ? 0 : group === "D" ? 1 : group === "M" ? 2 : 3);
      const rivalPress = clampNum((rival.fx && rival.fx.interceptMul) || 1, 0.85, 1.3);
      const buildTactic = clampNum(fx.passMul || 1, 0.7, 1.3);
      const weightPick = (list, weightOf, roll) => {
        const entries = (list || []).filter(Boolean).map(player => ({ player: player, weight: weightOf(player) })).filter(entry => entry.weight > 0);
        const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
        if (!total) return null;
        let rest = roll * total;
        for (let index = 0; index < entries.length; index++) {
          rest -= entries[index].weight;
          if (rest <= 0) return entries[index].player;
        }
        return entries[entries.length - 1].player;
      };
      /* مين يقدر يدخل على مين: التقابل بالمركز والجهة.
         الظهير على الجناح في جهته، قلبي الدفاع على المهاجم، الوسط على الوسط،
         والمهاجم بيدخل على المدافعين وقت الضغط. الحارس مش بيدخل خالص. */
      const WIDE_ROLES = /^(LB|RB|LWB|RWB|LM|RM|LW|RW)$/;
      const WIDE_DEF = /^(LB|RB|LWB|RWB)$/;
      const CENTER_BACK = /^(CB|SW)$/;
      const MID_ROLES = /^(CM|CDM|CAM)$/;
      const WIDE_ATT = /^(LM|RM|LW|RW)$/;
      const CENTER_ATT = /^(ST|CF)$/;
      const wingSide = role => (/^(RB|RWB|RM|RW)$/.test(role) ? "R" : /^(LB|LWB|LM|LW)$/.test(role) ? "L" : "");
      /* مين يقدر يدخل على مين: التقابل بالمركز والجهة.
         الظهير/الجناح على الجناح في نفس الجهة، قلبي الدفاع على المهاجم، الوسط على الوسط،
         والمدافع اللي طالع بالكرة بيتضغط من مهاجم/وسط الخصم. الحارس مش بيدخل خالص. */
      const duelFit = (defender, attacker) => {
        if (!defender || !attacker || defender.group === "G" || attacker.group === "G") return 0;
        const dr = defender.role || "", ar = attacker.role || "";
        const defWide = WIDE_ROLES.test(dr), defCB = CENTER_BACK.test(dr), defMid = MID_ROLES.test(dr), defAtt = defender.group === "F";
        const attCB = CENTER_BACK.test(ar), attFB = WIDE_DEF.test(ar), attWide = WIDE_ATT.test(ar), attMid = MID_ROLES.test(ar), attST = CENTER_ATT.test(ar);
        const sameSide = wingSide(dr) && wingSide(dr) === wingSide(ar);
        /* الكرة مع مدافع (بناء لعب): الضغط بييجي من مهاجم/جناح، وبعده الوسط */
        if (attCB || attFB) {
          if (attFB && sameSide) return 1;
          if (defAtt) return 0.9;
          if (defMid) return 0.85;
          if (defWide) return 0.3;
          return 0.05;
        }
        if (attST) return defCB ? 1 : defMid ? 0.7 : defWide ? 0.4 : 0.2;
        if (attWide) {
          if (defWide) return sameSide ? 1 : 0.55;
          if (defMid) return 0.8;
          if (defCB) return 0.3;
          return 0.2;
        }
        if (attMid) {
          if (defMid) return 1;
          if (defAtt) return 0.5;
          if (defCB) return 0.45;
          if (defWide) return 0.3;
          return 0.3;
        }
        return 0.3;
      };
      const addMinute = (bucketName, minute) => { totals.minutes = totals.minutes || {}; const b = (totals.minutes[minute] || (totals.minutes[minute] = {})); b[bucketName] = (b[bucketName] || 0) + 1; };

      /* هجمة واحدة كاملة */
      /* هجمة واحدة كاملة. بترجع تتنادى تاني كمرتدة أو استرجاع بعد التدخل،
         فالكرة مش بتوقف عند أول قطع. */
      const playChain = (minute, wantGoal, curSide, oppSide, startCarrier, depth) => {
        const cur = curSide || side, opp = oppSide || rival;
        const level = depth || 0;
        const salt = 300 + cur.salt + level * 31;
        const press = clampNum((opp.fx && opp.fx.interceptMul) || 1, 0.85, 1.3);
        const ownFx = cur.fx || fx;
        const oppKeeper = keeperOf(opp);
        const homeTeam = cur.mine === side.mine;
        /* ١) البداية: من الدفاع في الهجمة العادية، أو من اللاعب اللي قطع الكرة في المرتدة */
        let carrier = startCarrier || weightPick(cur.list.filter(player => player && player.group === "D"), player => 1 + Math.max(0, player.r - 80) * 0.02, hashRoll(seed, minute, salt));
        if (!carrier) return;
        if (homeTeam) { totals.attacks++; addMinute("attacks", minute); }
        let lastPasser = null;
        const steps = (level ? 2 : 3) + Math.floor(hashRoll(seed, minute, salt + 1) * (level ? 3 : 5) * buildTactic);
        for (let step = 0; step < steps; step++) {
          const from = carrier;
          const fromRank = lineRank(from.group);
          /* ٢) التمريرة: مستقبل قدامه في نفس الخط أو الخط اللي بعده، والحارس مش مستقبل */
          const receiver = weightPick(cur.list, player => {
            if (!player || player === from || player.group === "G") return 0;
            const gap = lineRank(player.group) - fromRank;
            const base = gap === 0 ? 3 : gap === 1 ? 5 : gap === 2 ? 1.2 : 0.15;
            return base * (1 + Math.max(0, player.r - 80) * 0.01);
          }, hashRoll(seed, minute, salt + 10 + step * 7));
          if (!receiver) break;
          addStat(stats.get(sk(cur.mine, from.name)), minute, "passes", 1);
          if (homeTeam) chainPasses++;
          const passOk = hashRoll(seed, minute, salt + 20 + step * 11) < clampNum(skillOf(from) + ownFx.acc + 0.12 - (press - 1) * 0.4, 0.6, 0.97);
          if (!passOk) {
            addStat(stats.get(sk(cur.mine, from.name)), minute, "errors", 1);
            /* الكرة اتدوّرت: اعتراض أو تدخل من الخصم في نفس المنطقة */
            let winner = null;
            if (hashRoll(seed, minute, salt + 30 + step * 13) < 0.55) {
              const interceptor = weightPick(opp.list, player => (player.group === "D" ? 3 : player.group === "M" ? 2.4 : player.group === "F" ? 0.8 : 0) * duelFit(player, from), hashRoll(seed, minute, salt + 40 + step * 17));
              const irow = interceptor ? stats.get(sk(!cur.mine, interceptor.name)) : null;
              if (irow) addStat(irow, minute, "interceptions", 1);
              winner = interceptor;
            } else {
              const tackler = weightPick(opp.list, player => (player.group === "D" ? 3.2 : player.group === "M" ? 2.6 : player.group === "F" ? 0.6 : 0) * duelFit(player, from), hashRoll(seed, minute, salt + 60 + step * 19));
              const trow = tackler ? stats.get(sk(!cur.mine, tackler.name)) : null;
              if (trow) { addStat(trow, minute, "tackles", 1); addStat(trow, minute, "tacklesWon", 1); }
              if (tackler && hashRoll(seed, minute, salt + 65) < 0.35) commentary.push({ m: minute, type: "act", kind: "tackle", who: tackler.name, with: from.name, me: !cur.mine });
              winner = tackler;
            }
            /* الهدف المحسوب لازم يتم: الكرة بترتد لفريقنا بدل ما الهجمة تضيع */
            if (wantGoal) {
              const recoverer = weightPick(cur.list, player => (!player || player === from ? 0 : (player.group === "M" ? 2.4 : player.group === "F" ? 1.8 : 1.4)), hashRoll(seed, minute, salt + 67 + step * 13));
              if (!recoverer) return;
              const rrow = stats.get(sk(cur.mine, recoverer.name));
              if (rrow) { addStat(rrow, minute, "tackles", 1); addStat(rrow, minute, "tacklesWon", 1); }
              carrier = recoverer;
              continue;
            }
            /* بعد التدخل الكرة بتكمل: مرتدة من اللي قطع، أو استرجاع فوري، أو الهجمة تضيع */
            const cont = hashRoll(seed, minute, salt + 69 + step * 29);
            if (!winner || level >= 2 || cont >= 0.7) return;
            if (cont < 0.4) {
              playChain(minute, false, opp, cur, winner, level + 1);       /* مرتدة: فريقه بيهجم من مكان القطع */
            } else {
              const recoverer = weightPick(cur.list, player => (!player || player === from ? 0 : (player.group === "M" ? 2.4 : player.group === "F" ? 2 : player.group === "D" ? 1.6 : 0) * duelFit(player, winner)), hashRoll(seed, minute, salt + 71 + step * 17));
              if (!recoverer) return;
              const rrow = stats.get(sk(cur.mine, recoverer.name));
              if (rrow) { addStat(rrow, minute, "tackles", 1); addStat(rrow, minute, "tacklesWon", 1); }
              commentary.push({ m: minute, type: "act", kind: "tackle", how: "regain", who: recoverer.name, with: winner.name, me: cur.mine });
              playChain(minute, false, cur, opp, recoverer, level + 1);    /* استرجاع: نفس الهجمة تكمل من اللاعب التاني */
            }
            return;
          }
          addStat(stats.get(sk(cur.mine, from.name)), minute, "passesOk", 1);
          lastPasser = from.name;
          carrier = receiver;
          if (lineRank(receiver.group) === 3) break;  /* وصل لخط الهجوم */
        }
        /* ٣) القرار النهائي: تسديدة أو عرضية أو تمريرة بين الخطوط */
        const carrierRank = lineRank(carrier.group);
        const counterBoost = level ? 1.7 : 1;          /* المرتدة أخطر من الهجمة العادية */
        const shotChance = clampNum((carrierRank === 3 ? 0.3 : carrierRank === 2 ? 0.12 : 0.04) * ownFx.shotMul * counterBoost * (wantGoal ? 5 : 1), 0.04, 0.8);
        if (wantGoal || hashRoll(seed, minute, salt + 70) < shotChance) {
          const shooter = carrierRank >= 2 ? carrier : (weightPick(cur.list, player => (player.group === "F" ? 4 : player.group === "M" ? 2 : 0.3), hashRoll(seed, minute, salt + 80)) || carrier);
          if (homeTeam) { totals.dangerous++; addMinute("dangerous", minute); }
          addStat(stats.get(sk(cur.mine, shooter.name)), minute, "shots", 1);
          if (wantGoal) { goalMinutes[key][minute] = Math.max(0, (goalMinutes[key][minute] || 0) - 1); return; }
          const outcome = hashRoll(seed, minute, salt + 90);
          if (outcome < 0.34 + ownFx.ontarget) {
            addStat(stats.get(sk(cur.mine, shooter.name)), minute, "onTarget", 1);
            if (oppKeeper) addStat(oppKeeper, minute, "saves", 1);
            if (lastPasser && lastPasser !== shooter.name) { const creator = stats.get(sk(cur.mine, lastPasser)); if (creator) addStat(creator, minute, "keyPasses", 1); }
            if (oppKeeper && hashRoll(seed, minute, salt + 95) < 0.3) commentary.push({ m: minute, type: "act", kind: "save", who: oppKeeper.name, by: shooter.name, me: !cur.mine });
          } else if (outcome < 0.55 + ownFx.ontarget) {
            if (homeTeam) { totals.blocks += 1; addMinute("blocks", minute); }
            if (homeTeam && hashRoll(seed, minute, salt + 96) < 0.4) addCorner(minute);
            const blocker = weightPick(opp.list, player => (player.group === "D" ? 3 : player.group === "M" ? 1.2 : 0.2), hashRoll(seed, minute, salt + 97));
            if (blocker) { const brow = stats.get(sk(!cur.mine, blocker.name)); if (brow) addStat(brow, minute, "blocks", 1); }
          } else if (lastPasser && lastPasser !== shooter.name) {
            const creator = stats.get(sk(cur.mine, lastPasser));
            if (creator) addStat(creator, minute, "keyMissed", 1);
            commentary.push({ m: minute, type: "act", kind: "keypass", who: lastPasser, with: shooter.name, me: cur.mine });
          }
          return;
        }
        if (hashRoll(seed, minute, salt + 100) < 0.4 * (ownFx.crossMul || 1)) {
          addStat(stats.get(sk(cur.mine, carrier.name)), minute, "passes", 1);
          addStat(stats.get(sk(cur.mine, carrier.name)), minute, "crosses", 1);
          if (homeTeam) { chainPasses++; if (hashRoll(seed, minute, salt + 110) < 0.28) addCorner(minute); }
        } else if (hashRoll(seed, minute, salt + 120) < 0.5) {
          const ball = throughBall(cur.list, seed, minute, salt + 130, cur.mine ? CG.tactics : CG.oppTactics);
          if (ball) commentary.push({ m: minute, type: "act", kind: "combo", who: ball.who, to: ball.to, me: cur.mine });
        }
      };

      /* مين اللي بيملك الكرة الدقيقة دي: بيتبع نصيب الاستحواذ والتكتيك */
      const possShare = clampNum(side.passTarget / Math.max(1, side.passTarget + rival.passTarget), 0.3, 0.7);
      for (let minute = 1; minute <= 90; minute++) {
        const goalsHere = goalMinutes[key][minute] || 0;
        const hasBall = goalsHere > 0 || hashRoll(seed, minute, 100 + side.salt) < ATTACK_RATE * Math.min(fx.attackMul, 1.3) * Math.sqrt(side.vol) * (possShare / 0.5);
        if (!hasBall) continue;
        /* التسلل: بيلغي الهجمة قبل التسديدة (إلا لو هي هدف محسوب) */
        if (goalsHere === 0 && hashRoll(seed, minute, 190 + side.salt) < fx.offsideRate) {
          totals.offsides++;
          addMinute("offsides", minute);
          continue;
        }
        playChain(minute, goalsHere > 0);
      }

      /* تمريرات التدوير: بتكمّل إجمالي التمريرات للنسبة الواقعية */
      {
        const extra = Math.max(0, Math.round(side.passTarget - chainPasses));
        const basePerMin = Math.floor(extra / 90), frac = extra / 90 - basePerMin;
        for (let minute = 1; minute <= 90; minute++) {
          const n = basePerMin + (hashRoll(seed, minute, 460 + side.salt) < frac ? 1 : 0);
          for (let k = 0; k < n; k++) makePass(minute, 50 + k);
        }
      }

      CG.teamTotals[key] = totals;
    });
    CG.stats = stats;
    /* حماية أخيرة: أي تدخل لازم يكون من فريقين مختلفين. لو اتولد بالغلط من نفس الفريق
       بنشيل اسم اللاعب التاني والحدث يفضل تدخل فردي بدل ما يطلع زميل بيدخل على زميله. */
    /* مفيش تدخلين متتاليين في نفس الدقيقة، ومفيش "فقد الكرة" وبعدها "استرجعها" في نفس اللحظة
       (نفس اللاعب يظهر مرتين: مرة بيقطع ومرة بيتقطع منه)، ولا نفس الزوج في دقيقتين ورا بعض. */
    const seenTackleMin = {};
    const lastPair = {};
    const dedupedCommentary = commentary.slice().sort((a, b) => a.m - b.m).filter(event => {
      if (!event.who) return false;
      if (event.type !== "act" || event.kind !== "tackle") return true;
      if (seenTackleMin[event.m]) return false;
      const pairKey = event.who + "|" + (event.with || "");
      const prevMin = lastPair[pairKey];
      if (prevMin !== undefined && event.m - prevMin <= 2) return false;
      lastPair[pairKey] = event.m;
      seenTackleMin[event.m] = true;
      return true;
    });
    CG.commentary = dedupedCommentary.map(event => {
      if (event.type !== "act" || event.kind !== "tackle" || !event.with) return event;
      const withMine = typeof event.wm === "boolean" ? event.wm : !event.me;
      if (event.with === event.who || !!withMine === !!event.me) {
        const solo = Object.assign({}, event);
        delete solo.with;
        delete solo.wm;
        return solo;
      }
      return event;
    });
    return extraGoals;
  }

function statLine(row) {
    if (!row) return "";
    const s = row.stats || {};
    const passes = Math.round(s.passesOk || 0);
    const tackles = Math.round(s.tacklesWon || 0);
    const errors = Math.round(s.errors || 0);
    if (row.group === "G") return `تصدٍّ ${Math.round(s.saves || 0)} · تمريرات ${passes}`;
    return `تمريرات ${passes} · تدخلات ${tackles} · أخطاء ${errors}`;
  }

function ratingOf(row) {
    if (!row) return 6;
    const s = row.stats || {};
    let raw = 6;
    raw += (s.goals || 0) * 1.15 + (s.assists || 0) * 0.7;
    raw += (s.passesOk || 0) * 0.006 + (s.keyPasses || 0) * 0.06;
    raw -= (s.errors || 0) * 0.12;
    raw += (s.tacklesWon || 0) * 0.24 - ((s.tackles || 0) - (s.tacklesWon || 0)) * 0.12;
    raw += (s.saves || 0) * 0.18 + (s.onTarget || 0) * 0.12 + (s.blocks || 0) * 0.10;
    raw -= (row.yellow || 0) * 0.25 + (row.red || 0) * 1.1;
    return Math.round(Math.max(4, Math.min(10, raw)) * 10) / 10;
  }

function formationFits(team, formationId) {
    if (typeof alignTeamToFormation !== "function") return false;
    try {
      const aligned = alignTeamToFormation(team.slice(), formationId);
      return Array.isArray(aligned) && aligned.length === team.length && aligned.every(Boolean);
    } catch (error) {
      return false;
    }
  }

function pickedFormationFor(setup) {
    /* الخطة بتتغيّر من شاشة تشكيلتي (زرار الخطة فوق) — وضع المدرب بيمشي على نفس الخطة،
       مفيش اختيار خطة هنا قبل المباراة. */
    return setup.club.formation;
  }

function teamOverall(team, formation, coach) {
    const list = (team || []).filter(Boolean);
    if (list.length !== 11) return null;
    try {
      const base = (typeof lineupBaseRating === "function") ? lineupBaseRating(list, formation) : null;
      if (base === null || base === undefined) return null;
      const useCoach = coach === undefined ? CG.coach : coach;
      return (typeof coachAdjustedPower === "function" && useCoach) ? coachAdjustedPower(base, useCoach) : base;
    } catch (error) {
      return null;
    }
  }

function playersForFormation(setup, formationId) {
    if (formationId === setup.club.formation) return setup.team.slice();
    return formationFits(setup.team, formationId) ? alignTeamToFormation(setup.team.slice(), formationId) : setup.team.slice();
  }

function onlineSend(obj) {
    try { if (conn && conn.open) { conn.send(obj); return true; } } catch (error) { /* الاتصال اتقفل */ }
    return false;
  }

function onlineStopTimers() {
    clearInterval(CG.onlineTimer);
    CG.onlineTimer = null;
    clearTimeout(CG.lobbyTimer);
    CG.lobbyTimer = null;
  }

function onlineBenchPayload() {
    return (CG.benchSlots || []).filter(Boolean).slice(0, 12).map(player => Object.assign({}, player, { alt: Array.isArray(player.alt) ? player.alt.slice() : [] }));
  }

function cleanOppBench(raw, taken) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set(taken || []);
    const out = [];
    raw.slice(0, 12).forEach(player => {
      if (!validNetworkPlayer(player) || seen.has(player.n)) return;
      seen.add(player.n);
      out.push(Object.assign({}, player, { alt: Array.isArray(player.alt) ? player.alt.slice() : [] }));
    });
    return out;
  }

function onlineSendPreview(force) {
    if (!CG.online || CG.onlineReady || CG.onlineStarted) return;
    const players = (CG.players || []).map(player => player ? Object.assign({}, player, { alt: Array.isArray(player.alt) ? player.alt.slice() : [] }) : null);
    const bench = onlineBenchPayload();
    const sig = CG.formation + "|" + players.map(player => player ? player.n : "-").join(",") + "|" + bench.map(player => player.n).join(",");
    if (!force && sig === SIG.v) return;
    if (onlineSend({ t: "coach-view", v: { formation: CG.formation, players: players, bench: bench } })) SIG.v = sig;
  }

function onlineValidPreview(raw) {
    try {
      if (!raw || typeof raw !== "object") return null;
      const formation = FORMATIONS.find(item => item.id === raw.formation);
      if (!formation || !Array.isArray(raw.players) || raw.players.length !== 11) return null;
      if (!raw.players.every(player => player === null || validNetworkPlayer(player))) return null;
      const players = raw.players.map(player => player ? Object.assign({}, player, { alt: Array.isArray(player.alt) ? player.alt.slice() : [] }) : null);
      const bench = cleanOppBench(raw.bench, players.filter(Boolean).map(player => player.n));
      return { formation: formation.id, players: players, bench: bench };
    } catch (error) {
      return null;
    }
  }

function onlineTeamPayload() {
    const pay = myPayload();
    const identity = typeof loadTeamIdentity === "function" ? loadTeamIdentity() : null;
    return {
      names: CG.names.slice(),
      players: CG.players.map(player => Object.assign({}, player, { alt: Array.isArray(player.alt) ? player.alt.slice() : [] })),
      formation: CG.formation,
      coachName: CG.coach && CG.coach.n,
      bench: onlineBenchPayload(),
      tactics: JSON.parse(JSON.stringify(CG.tactics)),
      avg: pay.avg,
      baseAvg: pay.baseAvg,
      identity: identity || null
    };
  }

function onlineValidTeam(raw) {
    try {
      if (!raw || typeof raw !== "object") return null;
      const coach = COACHES.find(item => item.n === raw.coachName);
      const formation = FORMATIONS.find(item => item.id === raw.formation);
      if (!coach || !formation) return null;
      const players = Array.isArray(raw.players) ? raw.players : null;
      if (!players || players.length !== 11 || !players.every(validNetworkPlayer)) return null;
      if (new Set(players.map(player => player.n)).size !== 11) return null;
      const slots = formationSlots(formation.id);
      const team = players.map(player => ({ ...player, alt: Array.isArray(player.alt) ? player.alt.slice() : [] }));
      const input = raw.tactics && typeof raw.tactics === "object" ? raw.tactics : {};
      const spots = {};
      if (input.spots && typeof input.spots === "object") {
        for (let index = 0; index < 11; index++) {
          const spot = input.spots[index];
          if (spot && Number.isFinite(spot.x) && Number.isFinite(spot.y)) spots[index] = { x: clampNum(spot.x, 0, 100), y: clampNum(spot.y, 0, 100) };
        }
      }
      const tactics = normalizeTactics(Object.assign({}, input, { spots: spots }), team, slots);
      const baseRating = lineupBaseRating(team, formation.id);
      const base = baseRating === null ? Math.round(team.reduce((sum, player) => sum + player.r, 0) / 11) : baseRating;
      const power = Math.min(99, Math.max(1, Math.round(coachAdjustedPower(base, coach) + tacticsBreakdown(team, slots, tactics).total)));
      const identity = typeof sanitizeTeamIdentity === "function" ? sanitizeTeamIdentity(raw.identity) : null;
      return {
        names: team.map(player => player.n), players: team, formation: formation.id, slots: slots, coach: coach,
        tactics: tactics, avg: power, baseAvg: base, name: identity && identity.name ? identity.name : "الخصم", identity: identity || null,
        bench: cleanOppBench(raw.bench, team.map(player => player.n))
      };
    } catch (error) {
      return null;
    }
  }

function naturalRoleId(player, group) {
    const map = {
      GK: "gk", CB: "cb", LB: "fb", RB: "fb", CDM: "cdm", CM: "cm",
      CAM: "cam", LW: "w", RW: "w", LM: "w", RM: "w", ST: "st"
    };
    return map[player.role] || (group === "G" ? "gk" : group === "D" ? "cb" : group === "M" ? "cm" : "st");
  }

function sanitizeInt(raw) {
    const out = {};
    if (raw && typeof raw === "object") {
      Object.keys(raw).forEach(key => {
        const v = Number(raw[key]);
        if (Number.isFinite(v) && key.indexOf(":") > 0) out[key] = clampNum(Math.round(v / 5) * 5, 0, 100);
      });
    }
    return out;
  }

function normalizeTactics(input, players, slots) {
    const base = input || { build: "short", press: "mid", line: 50, tempo: "mid", width: "mid", trap: "off", counter: "off", cpress: "off", final: "mid", shoot: "mid", aggr: "mid", sweeper: "off", setpiece: "mid", fbrole: "mid", playmaker: "off", target: "off", compact: "mid", int: {}, roles: {}, focus: {}, spots: {} };
    if (!base.spots) base.spots = {};
    const roles = {}, focus = {};
    const baseRoles = base.roles && typeof base.roles === "object" ? base.roles : {};
    const baseFocus = base.focus && typeof base.focus === "object" ? base.focus : {};
    players.forEach((player, index) => {
      const group = slots[index] || (player ? player.p : "M");
      const roleId = baseRoles[player.n];
      roles[player.n] = ROLE_LABEL[roleId] ? roleId : naturalRoleId(player, group);
      focus[player.n] = ["att", "bal", "def"].includes(baseFocus[player.n]) ? baseFocus[player.n] : "bal";
    });
    const spNames = new Set(players.filter(Boolean).map(player => player.n));
    const sp = {};
    SP_KEYS.forEach(key => { sp[key] = typeof base[key] === "string" && spNames.has(base[key]) ? base[key] : ""; });
    return Object.assign(sp, {
      build: BUILD_OPTIONS.some(pair => pair[0] === base.build) ? base.build : "short",
      press: PRESS_OPTIONS.some(pair => pair[0] === base.press) ? base.press : "mid",
      line: Number.isFinite(base.line) ? clampNum(Math.round(base.line), 0, 100) : 50,
      tempo: TEMPO_OPTIONS.some(pair => pair[0] === base.tempo) ? base.tempo : "mid",
      width: WIDTH_OPTIONS.some(pair => pair[0] === base.width) ? base.width : "mid",
      trap: TRAP_OPTIONS.some(pair => pair[0] === base.trap) ? base.trap : "off",
      counter: TRAP_OPTIONS.some(pair => pair[0] === base.counter) ? base.counter : "off",
      cpress: TRAP_OPTIONS.some(pair => pair[0] === base.cpress) ? base.cpress : "off",
      final: FINAL_OPTIONS.some(pair => pair[0] === base.final) ? base.final : "mid",
      shoot: SHOOT_OPTIONS.some(pair => pair[0] === base.shoot) ? base.shoot : "mid",
      aggr: AGGR_OPTIONS.some(pair => pair[0] === base.aggr) ? base.aggr : "mid",
      sweeper: TRAP_OPTIONS.some(pair => pair[0] === base.sweeper) ? base.sweeper : "off",
      setpiece: SETPIECE_OPTIONS.some(pair => pair[0] === base.setpiece) ? base.setpiece : "mid",
      fbrole: FBROLE_OPTIONS.some(pair => pair[0] === base.fbrole) ? base.fbrole : "mid",
      playmaker: TRAP_OPTIONS.some(pair => pair[0] === base.playmaker) ? base.playmaker : "off",
      target: TRAP_OPTIONS.some(pair => pair[0] === base.target) ? base.target : "off",
      compact: COMPACT_OPTIONS.some(pair => pair[0] === base.compact) ? base.compact : "mid",
      int: sanitizeInt(base.int),
      roles: roles,
      focus: focus,
      spots: base.spots || {}
    });
  }

function ensureTactics() {
    CG.tactics = normalizeTactics(CG.tactics, CG.players, CG.slots);
  }

function groupAvg(players, slots, groups) {
    const list = players.filter((player, index) => groups.includes(slots[index] || player.p));
    return list.length ? list.reduce((sum, player) => sum + player.r, 0) / list.length : 0;
  }

function tacticsBreakdown(players, slots, tactics) {
    const teamAvg = players.length ? players.reduce((sum, player) => sum + player.r, 0) / players.length : 0;
    const defAvg = groupAvg(players, slots, ["D", "G"]);
    const midAvg = groupAvg(players, slots, ["M"]);
    const attAvg = groupAvg(players, slots, ["F"]);
    const fit = avg => clampNum((avg - teamAvg) / 3, -1, 1);
    const build = Math.pow(intK(tactics, "build"), 0.9) * (tactics.build === "short" ? 1.5 * fit(defAvg)
      : tactics.build === "direct" ? 1.5 * fit(attAvg)
        : tactics.build === "wings" ? 1.5 * fit(midAvg) : 0);
    const press = Math.pow(intK(tactics, "press"), 0.9) * (tactics.press === "high" ? 1.5 * fit(midAvg)
      : tactics.press === "low" ? 1.5 * fit(defAvg)
        : 0);
    /* الخط العالي محتاج مدافعين أقوى من متوسط فريقك: أمثل ارتفاع = 50 + الفرق × 8 */
    const optimal = clampNum(50 + (defAvg - teamAvg) * 8, 20, 80);
    const line = 0.9 - 1.4 * Math.abs(tactics.line - optimal) / 60;
    /* كل نقطة بتتكتب على الهجوم أو الدفاع (أو نصها هنا ونصها هنا) */
    let playersAtt = 0, playersDef = 0;
    players.forEach((player, index) => {
      const group = slots[index] || player.p;
      const roleId = tactics.roles[player.n] || naturalRoleId(player, group);
      const wanted = TACTIC_ROLE_MATCH[roleId] || [];
      const natural = wanted.includes(player.role) || (player.alt || []).some(role => wanted.includes(role));
      if (!natural) {
        if (group === "F") playersAtt -= 0.12;
        else if (group === "D" || group === "G") playersDef -= 0.12;
        else { playersAtt -= 0.06; playersDef -= 0.06; }
      }
      const focus = tactics.focus[player.n] || "bal";
      /* التركيز له تمن: هجوم بيزوّد الهجوم ويضعف الدفاع، ودفاع العكس */
      if (focus === "att" && (group === "F" || group === "M")) { playersAtt += 0.06; playersDef -= 0.045; }
      else if (focus === "def" && (group === "D" || group === "M")) { playersDef += 0.06; playersAtt -= 0.045; }
    });
    const playersDelta = playersAtt + playersDef;
    /* رقم القوة لازم يطابق اللي بيحصل في الملعب: صافي تأثير الخط على
       (هجوم + دفاع) ÷ 2 = ملاءمة المدافعين (بنفس وزن المحرك) + شكل الخط + تأثير المحرك الجديد. */
    const lm = lineModel(tactics, teamAvg, defAvg);
    const lineNet = (1 - LINE_FIT_W) * (0.9 - line) + (LINE_W.att - LINE_W.def) / 2 * lm.L + (lm.dAtt + lm.dDef) / 2;
    const total = clampNum(build + press + line + playersDelta + lineNet, -3, 3);
    return {
      build: build, press: press, line: line, players: playersDelta,
      playersAtt: playersAtt, playersDef: playersDef, total: total, optimal: optimal,
      lineL: lm.L, lineFit: lm.fit, lineFxAtt: lm.dAtt, lineFxDef: lm.dDef, lineNet: lineNet
    };
  }

function teamPower() {
    const baseRating = lineupBaseRating(CG.players, CG.formation);
    const base = baseRating === null ? Math.round(CG.players.reduce((a, p) => a + p.r, 0) / 11) : baseRating;
    const coachPower = coachAdjustedPower(base, CG.coach);
    const breakdown = tacticsBreakdown(CG.players, CG.slots, CG.tactics);
    /* الرقم الدقيق من غير تقريب مرتين: كل لاعب بتقييمه في مكانه (نفس slotEffectiveRating اللي المحاكي بيستخدمه)،
       والتقريب بيحصل مرة واحدة في الآخر، وخصم اللي برّه مركزه بيتحسب لوحده عشان يبان. */
    let exact = null, oopCost = 0;
    const list = CG.players || [];
    if (list.length === 11 && list.every(Boolean) && CG.coach) {
      const roles = formationRoleSlots(CG.formation);
      const eff = list.reduce((sum, player, index) => sum + slotEffectiveRating(player, roles[index], CG.slots[index]), 0) / 11;
      const nat = list.reduce((sum, player) => sum + player.r, 0) / 11;
      const mult = coachMultiplier(CG.coach);
      exact = eff * mult + breakdown.total;
      oopCost = Math.max(0, (nat - eff) * mult);
    }
    const raw = exact === null ? coachPower + breakdown.total : Math.min(99, Math.max(1, exact));
    return { coachPower: coachPower, breakdown: breakdown, raw: raw, oopCost: oopCost, power: Math.min(99, Math.max(1, Math.round(raw))) };
  }

function chipHTML(group, id, label, active) {
    return `<button type="button" class="ggm-chip${active ? " on" : ""}" data-tactic-group="${group}" data-tactic-value="${id}">${label}</button>`;
  }

function coachFormationRowsHTML() {
    const formation = formationById(CG.formation);
    const slots = formationSlots(CG.formation);
    const roles = formationRoleSlots(CG.formation);
    const offsets = {
      G: 0,
      D: 1,
      M: 1 + slots.filter(position => position === "D").length,
      F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length
    };
    const used = { G: 0, D: 0, M: 0, F: 0 };
    return formation.lines.map(([position, count]) => {
      const players = Array.from({ length: count }, () => {
        const index = offsets[position] + used[position]++;
        const player = CG.players[index];
        if (!player) return `<div class="pitch-player squad-slot empty" data-role="${esc(roles[index] || "")}">${emptySlotCardHTML(roles[index] || position)}</div>`;
        const role = roles[index] || player.role;
        const roleState = slotRoleState(player, role);
        return `<button type="button" class="pitch-player squad-slot has-player-card" data-role="${esc(role)}" data-ggt-lineup-player="${index}" data-ggm-slot="starter" data-index="${index}" aria-label="تكتيكات ${esc(player.n)}">
          ${cardHTML(player, "squad-player-card", "", role)}
          ${spBadgesHTML(player.n)}
          ${matchRoleTag(role, roleState === "group" || roleState === "out", roleState === "alt")}
        </button>`;
      }).join("");
      return `<div class="pitch-row" data-line="${position}" data-count="${count}">${players}</div>`;
    }).join("");
  }

function tacticRowsHTML(group) {
    const meta = GROUP_META[group], tactics = CG.tactics;
    const row = (value, label, neutral) => {
      const on = tactics[group] === value;
      const iv = tactics.int[intKey(group, value)];
      const v = iv === undefined ? 50 : iv;
      return `<div class="ggm-opt${on ? " on" : ""}" data-opt-row="${group}:${value}">
        ${chipHTML(group, value, label, on)}
        ${neutral ? '<span class="ggm-std">قياسي</span>' : `<input type="range" min="0" max="100" step="5" value="${v}" class="ggm-range" data-int-group="${group}" data-int-value="${value}" aria-label="${esc(label)}"><b class="ggm-iv" data-iv="${group}:${value}">${v}</b>`}
      </div>`;
    };
    if (group === "line") {
      return `<div class="ggm-opt on"><span class="ggm-lbl">ارتفاع الخط</span><input type="range" min="0" max="100" step="5" value="${tactics.line}" id="ggm-line" class="ggm-range" aria-label="ارتفاع الخط"><b id="ggm-line-val">${tactics.line}</b></div>`;
    }
    if (meta.toggle) return `<div class="ggm-grp">${row("on", meta.title, false)}</div>`;
    return `<div class="ggm-grp"><div class="ggm-card-title">${meta.title}</div>${meta.opts.map(pair => row(pair[0], pair[1], pair[0] === NEUTRAL_FOR[group])).join("")}</div>`;
  }

function tacticSectionHTML(sec) {
    if (!CG.tacticOpen) CG.tacticOpen = { s1: true, s2: false, s3: false };
    const open = !!CG.tacticOpen[sec.id];
    return `<div class="ggm-sec"><button type="button" class="ggm-sec-h${open ? " open" : ""}" data-sec="${sec.id}"><span>${sec.title}</span><em data-sec-count="${sec.id}"></em><i>›</i></button>
      <div class="ggm-sec-b" data-sec-body="${sec.id}"${open ? "" : " hidden"}>${sec.groups.map(tacticRowsHTML).join("")}</div></div>`;
  }

function bandFor(player) {
    const lines = allowedLines(player);
    const bands = lines.map(line => LINE_BAND[line]).filter(Boolean);
    if (!bands.length) return LINE_BAND.M;
    return { min: Math.min(...bands.map(band => band[0])), max: Math.max(...bands.map(band => band[1])) };
  }

function zoneCodeAt(x, y) {
    let best = ZONE_CELLS[0], bestGap = Infinity;
    ZONE_CELLS.forEach(cell => {
      const gap = Math.pow((x - cell.x) * 0.85, 2) + Math.pow(y - cell.y, 2);
      if (gap < bestGap) { bestGap = gap; best = cell; }
    });
    return best.code;
  }

function playerCodes(player) {
    return [player.role, ...(player.alt || [])].filter(Boolean);
  }

function positionTag(player, x, y) {
    return zoneCodeAt(x, y);
  }

function cardForSlot(item) {
    /* لازم نبعت اللاعب الأصلي زي ما هو: نسخة بمركز متغير بتخلي رسمة الكارت
       ما تتحدثش (الكود بيفتكر إن المركز مش متغير)، فبنبعت المركز لوحده. */
    return item.player;
  }

function slotRoleFor(index, player, x, y, moved) {
    if (!moved) {
      const roles = formationRoleSlots(CG.formation);
      return roles[index] || player.role;
    }
    const zone = zoneCodeAt(x, y);
    return playerCodes(player).indexOf(zone) >= 0 ? zone : player.role;
  }

function tagFor(index, player, x, y, moved) {
    if (!moved) {
      const roles = formationRoleSlots(CG.formation);
      const role = roles[index];
      if (role) return (typeof POS_SHORT !== "undefined" && POS_SHORT[role]) || role;
    }
    return positionTag(player, x, y);
  }

function formationLabel() {
    const spots = (CG.tactics && CG.tactics.spots) || {};
    if (!Object.keys(spots).length) return CG.formation || "4-3-3";
    const count = { D: 0, M: 0, F: 0 };
    layoutPlayers().forEach(item => {
      if (item.y >= 80) return;
      if (item.y >= 56) count.D++;
      else if (item.y >= 30) count.M++;
      else count.F++;
    });
    return `${count.D}-${count.M}-${count.F}`;
  }

function formationRows() {
    const formation = formationById(CG.formation);
    const lines = formation.lines || [["F", 3], ["M", 3], ["D", 4], ["G", 1]];
    const slots = formationSlots(CG.formation);
    const offsets = {
      G: 0,
      D: 1,
      M: 1 + slots.filter(position => position === "D").length,
      F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length
    };
    const used = { G: 0, D: 0, M: 0, F: 0 };
    const byIndex = {};
    lines.forEach(([position, count], row) => {
      for (let i = 0; i < count; i++) {
        const index = offsets[position] + used[position]++;
        byIndex[index] = { row: row, position: i, count: count, rows: lines.length };
      }
    });
    return byIndex;
  }

function defaultSpot(index, formationId) {
    const roles = formationRoleSlots(formationId || CG.formation);
    const code = roles[index] || "CM";
    const cell = ZONE_CELLS.find(item => item.code === code) || { x: 50, y: 45 };
    const same = roles.filter(role => role === code).length;
    const place = roles.slice(0, index).filter(role => role === code).length;
    const step = same <= 1 ? 0 : Math.min(24, 76 / same);
    const x = cell.x + (place - (same - 1) / 2) * step;
    return { x: Math.max(10, Math.min(90, x)), y: cell.y };
  }

function spotOf(player, index) {
    /* البقعة ملك المركز (index) مش ملك اللاعب: لما اللاعيبة تتبدل، اللي جاي بياخد
       مكان اللي مشي. قبل كده كانت بالاسم، فاللاعب اللي اتسحب كان بيفضل واقف في
       مكانه القديم بعد أي تبديل أو تغيير خطة، وبعض الكروت ما كانتش بتتحرك. */
    const spots = (CG.tactics && CG.tactics.spots) || {};
    const saved = spots[index];
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return saved;
    return defaultSpot(index);
  }

function displayRoleOf(player) {
    const tactics = CG.tactics;
    const stored = tactics.roles[player.n];
    const natural = naturalRoleId(player, NATURAL_LINE[player.role] || "M");
    if (!stored) return natural;
    const group = ROLE_CODE_LINE[stored] || "M";
    const options = TACTIC_ROLES[group] || TACTIC_ROLES.M;
    return options.some(pair => pair[0] === stored) ? stored : natural;
  }

function layoutPlayers() {
    const placed = [];
    CG.players.forEach((player, index) => {
      if (!player) return;
      const spot = spotOf(player, index);
      const base = defaultSpot(index);
      const moved = Math.abs(spot.x - base.x) > 1.5 || Math.abs(spot.y - base.y) > 1.5;
      placed.push({ index: index, player: player, code: displayRoleOf(player), x: spot.x, y: spot.y, moved: moved });
    });
    return placed;
  }

function pitchCardsHTML() {
    const tactics = CG.tactics;
    return layoutPlayers().map(item => {
      const player = item.player;
      const group = ROLE_CODE_LINE[item.code] || "M";
      const roleOptions = TACTIC_ROLES[group] || TACTIC_ROLES.M;
      const focusId = tactics.focus[player.n] || "bal";
      const slotRole = slotRoleFor(item.index, player, item.x, item.y, item.moved);
      const roleState = (typeof slotRoleState === "function" && slotRole) ? slotRoleState(player, slotRole) : "";
      const roleTag = (typeof matchRoleTag === "function" && slotRole)
        ? matchRoleTag(slotRole, roleState === "group" || roleState === "out", roleState === "alt")
        : "";
      return `<div class="ggt-slot${CG.openCard === item.index ? " open" : ""}" data-tactic-player="${item.index}" data-slot-role="${slotRole || ""}" style="left:${item.x}%;top:${item.y}%">
        ${roleTag}
        <div class="ggt-flip">
          <div class="ggt-face">${cardHTML(cardForSlot(item), "pick", "", slotRole)}</div>
          <div class="ggt-back">
            <b>${esc(shortName(player.n))}</b>
            <div class="lbl">الدور</div>
            ${roleOptions.map(pair => `<button type="button" class="ggt-opt${item.code === pair[0] ? " on" : ""}" data-role="${pair[0]}" data-index="${item.index}">${esc(pair[1])}</button>`).join("")}
            <div class="lbl">التركيز</div>
            <div style="display:flex;gap:2px">${FOCUS_OPTIONS.map(pair => `<button type="button" class="ggt-opt${focusId === pair[0] ? " on" : ""}" data-focus="${pair[0]}" data-index="${item.index}" style="flex:1">${esc(pair[1])}</button>`).join("")}</div>
          </div>
        </div>
      </div>`;
    }).join("");
  }

function benchRowHTML() {
    const positions = (typeof BENCH_SLOT_POSITIONS !== "undefined" && BENCH_SLOT_POSITIONS.length)
      ? BENCH_SLOT_POSITIONS
      : CG.benchSlots.map(() => null);
    const total = Math.max(positions.length, CG.benchSlots.length);
    let html = "";
    for (let index = 0; index < total; index++) {
      const position = positions[index] || null;
      const player = CG.benchSlots[index];
      html += `<button class="bench-slot ${player ? "owned-slot" : ""} ${CG.benchPick === index ? "selected" : ""}" data-bench="${index}" data-ggm-slot="bench" data-index="${index}" data-position="${position || "ANY"}" type="button" aria-label="${esc(player ? player.n : "خانة فاضية")}">
        ${player ? `<small>${esc(position ? "بديل " + (POS_NAME[position] || "") : "احتياطي مرن")}</small>${cardHTML(player, "bench-player-card")}` : emptySlotCardHTML(position || "M")}
      </button>`;
    }
    return `<div class="bench-grid ggt-bench-grid">${html}</div>`;
  }

function coachName() {
    const coach = CG.coach && typeof CG.coach === "object" ? CG.coach.n : CG.coach;
    return coach ? String(coach) : "＋ إضافة مدرب";
  }

function canPlace(kind, from, to) {
    const player = kind === "bench" ? CG.benchSlots[from] : CG.players[from];
    return !!player;
  }

function coachLineupSlot(element) {
    if (!element || !element.dataset) return null;
    const area = element.dataset.ggmSlot;
    const index = Number(element.dataset.index);
    if (!["starter", "bench"].includes(area) || !Number.isInteger(index)) return null;
    return { area, index };
  }

function coachLineupPlayer(slot) {
    if (!slot) return null;
    return (slot.area === "starter" ? CG.players : CG.benchSlots)[slot.index] || null;
  }

function coachPlayerSuitsSlot(player, slot) {
    if (!player || !slot) return false;
    if (slot.area === "bench") {
      const position = BENCH_SLOT_POSITIONS[slot.index];
      return !position || playsGroup(player, position);
    }
    const role = formationRoleSlots(CG.formation)[slot.index];
    return role ? playsRole(player, role) : playsGroup(player, lineOfSlot(slot.index));
  }

function coachLineupCanDrop(source, target) {
    if (!source || !target || (source.area === target.area && source.index === target.index)) return false;
    return !!coachLineupPlayer(source);
  }

function coachLineupTone(source, target) {
    const roles = formationRoleSlots(CG.formation);
    const costs = (player, slot) => {
      if (!player || slot.area !== "starter") return false;
      const st = slotRoleState(player, roles[slot.index]);
      return st === "group" || st === "out";
    };
    return costs(coachLineupPlayer(source), target) || costs(coachLineupPlayer(target), source) ? "warn" : "ok";
  }

function tacticLineText() {
    if (!CG.tactics) return "";
    const tactics = CG.tactics;
    const split = CG.split || teamSplit();
    return `${labelOf(BUILD_OPTIONS, tactics.build)} · ${labelOf(PRESS_OPTIONS, tactics.press)} · خط ${tactics.line} · هجوم ${Math.round(split.att)} · دفاع ${Math.round(split.def)}`;
  }
    return {
      cm, oppPlayers, hashRoll, lineAverages, tacticSplit, tacticMid, sideProfile, oppTacticsFor, trapQuality, tacticFxRaw, tacticFx, mixFx, aggressionIncidents, shapeCounts, shapeAxes, shapeVec, shapeRaw, shapeBias, shapeFx, spScore, spRanked, spPick, spFx, spAdd, spBadgesHTML, matchFx, tireRate, tireEnter, tiredPct, playerFade, splitOf, teamSplit, oppSplit, expectedGoals, roleMul, focusMul, goalPool, goalAt, goalEvents, myPayload, recompute, newsOnly, minuteNow, cardReason, penaltyReason, penaltyFromFoul, penTakers, keeperName, ownGoalPool, keeperRating, penaltyGoalChance, textOf, newsTitle, newsSub, newsPair, liveTable, possession, momentum, fieldRows, zoneText, popupInfo, teamStats, statsBodyHTML, fitTight, lineupRowsHTML, ratingsObject, lineupPitchHTML, ovrBadge, lineupTabsHTML, wireLineupTabs, oppTeam, cardsOf, cardBadgeHTML, luBenchHTML, tireBarHTML, luPitchHTML, oppBenchCellsHTML, liveOppBenchHTML, benchOptions, slotGroup, canDropAt, oppRecalc, aiBenchFor, aiCoachTick, slotGroupOf, fitsSlotIn, canSwapPitch, halfEndMinute, queueChange, requestChange, onlineOnChange, finalStatsRowsHTML, finalTable, evPairs, emptyStats, addStat, statsUpTo, sidePlayers, throughBall, passTarget, buildActions, statLine, ratingOf, formationFits, pickedFormationFor, teamOverall, playersForFormation, onlineSend, onlineStopTimers, onlineBenchPayload, cleanOppBench, onlineSendPreview, onlineValidPreview, onlineTeamPayload, onlineValidTeam, naturalRoleId, sanitizeInt, normalizeTactics, ensureTactics, groupAvg, tacticsBreakdown, teamPower, chipHTML, coachFormationRowsHTML, tacticRowsHTML, tacticSectionHTML, bandFor, zoneCodeAt, playerCodes, positionTag, cardForSlot, slotRoleFor, tagFor, formationLabel, formationRows, defaultSpot, spotOf, displayRoleOf, layoutPlayers, pitchCardsHTML, benchRowHTML, coachName, canPlace, coachLineupSlot, coachLineupPlayer, coachPlayerSuitsSlot, coachLineupCanDrop, coachLineupTone, tacticLineText,
      __shared: { HALF_MS, CHANGE_LEAD, intKey, NEUTRAL_FOR, SP_KEYS, initialOf, matchCrestHTML, PITCH_ICON, usedName, isOff, inMatchOpts, TAC_LIVE, evMine, TACTIC_ROLES, PRESS_OPTIONS, FOCUS_OPTIONS, GROUP_META, clampNum, labelOf, shortName }
    };
  }


  /* ===== ماتش كامل من غير واجهة =====
     نفس محرك وضع المدرب (فرصة هدف كل دقيقة من قوة الهجوم قصاد الدفاع، التعب، الطرد،
     الكرات الثابتة)، لكن من غير شاشات ولا مؤقتات. ماتش بتشكيلتي والدرافت بيستخدموه
     بدل المحاكي القديم اللي كان بيقرر فوز/تعادل/خسارة الأول وبعدين يظبط الأهداف على القرار.
     المدخلات والمخرجات بنفس شكل simulate(): { mine, ev, ratings, motm }.
     الإنذارات والطرد والتبديلات بتتاخد من نفس المحاكي المشترك زي وضع المدرب بالظبط. */
  function playMatch(me, opp) {
    const base = simulate(me, opp);
    const mine = base.mine;
    const A = mine ? me : opp;
    const B = mine ? opp : me;

    const sideOf = team => {
      const players = (Array.isArray(team.players) && team.players.length
        ? team.players.slice()
        : (team.names || []).map(name => findPlayer(name)));
      const slots = team.slots || formationSlots(team.formation);
      return {
        players: players,
        slots: slots,
        names: (team.names || players.map(player => player && player.n)).slice(),
        formation: team.formation,
        coach: team.coach || null
      };
    };
    const a = sideOf(A), b = sideOf(B);

    const seedOf = team => Number.isSafeInteger(team.seed) && team.seed >= 0 && team.seed < 0x100000000 ? team.seed : null;
    const sa = seedOf(A), sb = seedOf(B);
    /* نفس المفتاح على الجهازين: ترتيب A/B جاي من المحاكي المشترك، فالاتنين بيحسبوا نفس الرقم */
    /* بذرة الماتش: لو أخذنا XOR مباشر، بذور مترابطة (زي k و k+7919) بتنهار لعدد صغير جدًا
       من القيم المختلفة، فالماتشات بتتكرر والقناتين بتترابطوا. التشتيت هنا بيخلي كل زوج بذور
       يطلع ماتش مختلف، ولسه متماثل: الاتنين بيحسبوا نفس الرقم مهما كان الترتيب. */
    const mixBits = (x, t) => {
      let h = (x ^ Math.imul(t, 0x9E3779B1)) | 0;
      h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B);
      h ^= h >>> 13;
      h = Math.imul(h, 0xC2B2AE35);
      h ^= h >>> 16;
      return h >>> 0;
    };
    const seed = sa !== null && sb !== null
      ? ((mixBits(sa, 11) ^ mixBits(sb, 23)) >>> 0)
      : (typeof hs === "function" ? hs(a.names.join(",") + "#" + b.names.join(",")) : 12345);

    const state = {
      players: a.players, names: a.names, slots: a.slots, formation: a.formation, coach: a.coach,
      tactics: null,
      opp: { players: b.players, names: b.names, slots: b.slots, formation: b.formation, coach: b.coach, avg: B.avg, baseAvg: B.baseAvg },
      oppTactics: null,
      online: true, guest: false, seed: seed,
      myName: "", oppName: "", minute: 90, feed: [], subs: [], openCard: -1
    };
    const E = create({ CG: state, sig: { v: "" }, consts: { MAX_SUBS: 5, MAX_TAC: 3 } });
    E.ensureTactics();
    state.oppTactics = E.normalizeTactics(null, b.players, b.slots);

    const incidents = base.ev
      .filter(event => event.type !== "goal")
      .map(event => ({ m: event.m, type: event.type, s: event.s, who: event.who, for: event.for, secondYellow: event.secondYellow, mine: (event.s === "A") === mine }));
    /* التبديلات بتغذّي حساب التعب: اللي داخل بيدخل من دقيقته */
    state.feed = incidents.slice();

    const goals = E.goalEvents(E.teamSplit(), E.oppSplit(), incidents, { mine: true })
      .map(event => ({ m: event.m, type: "goal", s: event.me ? "A" : "B", who: event.who, assist: event.assist || null, own: !!event.own, sp: event.sp || null }));

    const ev = incidents
      .map(event => ({ m: event.m, type: event.type, s: event.s, who: event.who, for: event.for, secondYellow: event.secondYellow }))
      .concat(goals)
      .sort((x, y) => x.m - y.m);

    const goalsA = goals.filter(event => event.s === "A").length;
    const goalsB = goals.filter(event => event.s === "B").length;
    const winner = goalsA > goalsB ? "A" : goalsB > goalsA ? "B" : "draw";

    const stats = new Map();
    const statsFor = (side, name) => {
      const id = side + "|" + name;
      if (!stats.has(id)) stats.set(id, { goals: 0, assists: 0, saves: 0 });
      return stats.get(id);
    };
    goals.forEach(event => {
      statsFor(event.s, event.who).goals++;
      if (event.assist) statsFor(event.s, event.assist).assists++;
    });

    const slotsOf = side => side === "A" ? a.slots : b.slots;
    const namesOf = side => side === "A" ? a.names : b.names;
    const playersOf = side => side === "A" ? a.players : b.players;
    const groupOf = (side, index) => {
      const slot = slotsOf(side)[index];
      return (typeof slot === "string" ? slot : (slot && slot.group)) || (playersOf(side)[index] && playersOf(side)[index].p) || "M";
    };
    const keeperOf = side => {
      const players = playersOf(side);
      const index = players.findIndex(player => player && player.p === "G");
      return (index >= 0 ? players[index].n : namesOf(side)[0]) || "";
    };

    /* حراس المرمى: التصديات = الكرات اللي على المرمى ناقص الأهداف (نفس قاعدة المحاكي القديم) */
    ["A", "B"].forEach(side => {
      const conceded = side === "A" ? goalsB : goalsA;
      const shots = conceded + 1 + Math.floor(E.hashRoll(seed, 1, side === "A" ? 4201 : 4202) * 7);
      const keeper = keeperOf(side);
      if (keeper) statsFor(side, keeper).saves = Math.max(0, shots - conceded);
    });

    const ratings = { A: {}, B: {} };
    const participants = { A: new Map(), B: new Map() };
    ["A", "B"].forEach(side => {
      namesOf(side).forEach((name, index) => { if (name) participants[side].set(name, groupOf(side, index)); });
      ev.filter(event => event.s === side && event.type === "sub" && event.for).forEach(event => {
        const player = findPlayer(event.for);
        participants[side].set(event.for, (player && (POSITION_GROUP[player.role] || player.p)) || "M");
      });
    });
    ["A", "B"].forEach(side => {
      const conceded = side === "A" ? goalsB : goalsA;
      const won = winner === side, drew = winner === "draw";
      participants[side].forEach((slot, name) => {
        const playerStats = stats.get(side + "|" + name) || { goals: 0, assists: 0, saves: 0 };
        const yellowCount = ev.filter(event => event.s === side && event.type === "yellow" && event.who === name).length;
        const redCount = ev.filter(event => event.s === side && event.type === "red" && event.who === name).length;
        let rating = 6 + playerStats.goals * 1.15 + playerStats.assists * 0.7 - yellowCount * 0.25 - redCount * 1.1;
        if (slot === "G") rating += playerStats.saves * 0.12 - conceded * 0.3;
        else if (slot === "D") rating += conceded === 0 ? 0.35 : -conceded * 0.08;
        if (won) rating += 0.25;
        else if (drew) rating += 0.1;
        ratings[side][name] = Math.round(Math.max(4, Math.min(10, rating)) * 10) / 10;
      });
    });

    const candidates = ["A", "B"].flatMap(side => Object.keys(ratings[side]).map(who => ({
      s: side, who,
      ...(stats.get(side + "|" + who) || { goals: 0, assists: 0, saves: 0 }),
      rating: ratings[side][who]
    })));
    const ratingOfName = who => {
      const player = findPlayer(who);
      return player ? player.r : 0;
    };
    candidates.sort((x, y) =>
      y.rating - x.rating || y.goals - x.goals || y.assists - x.assists || y.saves - x.saves || ratingOfName(y.who) - ratingOfName(x.who));
    const best = candidates[0];
    const parts = [];
    if (best && best.assists) parts.push(best.assists + (best.assists === 1 ? " ASSIST" : " ASSISTS"));
    if (best && best.goals) parts.push(best.goals + (best.goals === 1 ? " GOAL" : " GOALS"));
    const concededByBest = best ? (best.s === "A" ? goalsB : goalsA) : 0;
    const scoredByBest = best ? (best.s === "A" ? goalsA : goalsB) : 0;
    const reason = best && best.saves >= 5 && best.goals === 0 && best.assists === 0 && concededByBest <= 2 && scoredByBest >= concededByBest
      ? best.saves + " SAVES"
      : parts.join(" · ") || (best && best.saves >= 3 ? best.saves + " SAVES" : "MATCH RATING " + (best ? best.rating.toFixed(1) : "6.0"));

    return {
      mine: mine,
      ev: ev,
      ratings: ratings,
      motm: best ? { s: best.s, who: best.who, reason: reason } : { s: "A", who: "", reason: reason }
    };
  }

  window.ggEngine = { create: create, playMatch: playMatch, version: 2 };
})();
