/* ================= كارت المدرب: النادي + الأسلوب ================= */
/* ملف مستقل: بيلف دالة coachCardHTML الأصلية ويضيف عليها، من غير أي تعديل في ملف تاني.
   - النادي تحت الاسم، ولو المدرب من غير نادي بيكتب «أسطورة».
   - الأسلوب ورقمه في بادج بارز فوق الاسم (استحواذ ٩٦).
   - السعر مش على الكارت (بيتكتب تحت الكارت زي الأصل). */
(function () {
  if (typeof window.coachCardHTML !== "function") return;
  var orig = window.coachCardHTML;

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* كتالوج COACHES في 01-data.js بياخد حقول مختارة، فبنجيب الأسلوب من الداتا الأصلية بالـid */
  function rawOf(coach) {
    if (!coach) return null;
    if (coach.style) return coach;
    var all = window.GG_COACHES || [];
    for (var i = 0; i < all.length; i++) if (all[i] && all[i].id === coach.id) return all[i];
    return coach;
  }
  /* البادج بقى فيه اسم الأسلوب بس؛ الرقم اتنقل لفوق جانب التقييم العام */
  function styleChip(coach) {
    coach = rawOf(coach);
    if (!coach || !coach.style || !coach.styleRating) return "";
    return '<span class="fc-coach-style"><em>' + esc(coach.style) + '</em></span>';
  }
  /* رقم الأسلوب في شريط التقييم فوق، تحت التقييم العام مباشرة */
  function styleNumber(coach) {
    coach = rawOf(coach);
    if (!coach || !coach.style || !coach.styleRating) return "";
    return '<span class="fc-coach-stylenum"><i>أسلوب</i><b>' + coach.styleRating + '</b></span>';
  }
  function clubLine(coach) {
    var legend = !(coach && coach.club);
    return '<span class="fc-coach-club' + (legend ? " legend" : "") + '">' +
      (legend ? 'أسطورة' : esc(coach.club)) + '</span>';
  }

  /* المدرب اللي ملوش صورة: مكانها لوجو اللعبة نفسه (assets/icon-512.png) بدل الحرف */
  var MONO = '<div class="fc-coach-mono" aria-hidden="true">م</div>';
  var LOGO = '<div class="fc-coach-logo" aria-hidden="true"><img src="./assets/icon-512.png" alt="" width="512" height="512" loading="lazy" decoding="async"></div>';

  window.coachCardHTML = function coachCardHTML(coach, cls) {
    var html = orig.apply(this, arguments);
    if (!coach || !html) return html;
    if (html.indexOf(MONO) >= 0) html = html.split(MONO).join(LOGO);
    /* النادي بعد الاسم */
    html = html.replace(/(<span class="fc-coach-name"[\s\S]*?<\/span>)/, "$1" + clubLine(coach));
    /* الأسلوب أول حاجة في البلاكة (فوق الاسم) */
    html = html.replace('<div class="fc-coach-plate">', '<div class="fc-coach-plate">' + styleChip(coach));
    /* رقم الأسلوب في الشريط الجانبي تحت التقييم العام */
    html = html.replace('<span class="fc-coach-rail" aria-hidden="true"></span>', '<span class="fc-coach-rail" aria-hidden="true"></span>' + styleNumber(coach));
    return html;
  };

  window.GGCoachCard = { styleChip: styleChip, clubLine: clubLine };
})();
