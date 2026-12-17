/* ================= بحث موحّد: عربي + لاتيني + احتواء ================= */
/* كل شاشات البحث في اللعبة بتستخدم الملف ده:
   - norm: تطبيع (تشيل التشكيل، أ/إ/آ→ا، ى→ي، ة→ه، ئ→ي، ؤ→و، حروف صغيرة).
   - ar: الاسم العربي للاعب من حقل ar جوه data/custom-players.js.
   - blob: نص البحث الكامل (الاسم اللاتيني + العربي + النادي + الدوري + الجنسية).
   - hit: احتواء substring (مش بداية اسم) بعد التطبيع. */
(function () {
  if (window.GGSearch) return;
  /* الاسم العربي بقى جوه الكارت نفسه (data/custom-players.js → ar). الخريطة دي
     بتتبني من الكتالوج عشان كل الأماكن اللي بتنادي GGSearch.ar(name) تفضل شغالة. */
  const MAP = {};
  (window.GG_CUSTOM_PLAYERS || []).forEach(p => {
    if (p && typeof p.n === "string" && typeof p.ar === "string" && p.ar) MAP[p.n] = p.ar;
  });
  const TASHKEEL = /[\u064B-\u0652\u0670\u0640]/g;
  function norm(value) {
    return String(value == null ? "" : value).toLowerCase()
      .replace(TASHKEEL, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي").replace(/ئ/g, "ي").replace(/ؤ/g, "و")
      .replace(/ة/g, "ه")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ").trim();
  }
  function ar(name) { return MAP[name] || ""; }
  function blob(player) {
    if (!player) return "";
    return norm([player.n, ar(player.n), player.club, player.league, player.nat].filter(Boolean).join(" "));
  }
  /* إدخال البحث بيتقبل بالشكلين: «مبابي» و«إمبابي» */
  const INPUT_FIX = [[/(^|[^ا])مبابي/g, "$1امبابي"]];
  function fixInput(value) {
    let q = norm(value);
    for (let i = 0; i < INPUT_FIX.length; i++) q = q.replace(INPUT_FIX[i][0], INPUT_FIX[i][1]);
    return q;
  }
  function hit(haystack, query) {
    const q = fixInput(query);
    return !q || norm(haystack).indexOf(q) >= 0;
  }
  function attach() {
    const list = window.GG_CUSTOM_PLAYERS || [];
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p && typeof p.n === "string" && !p.nameAr) p.nameAr = ar(p.n);
    }
  }
  attach();
  window.GGSearch = { norm, ar, blob, hit, attach, fixInput };
})();
