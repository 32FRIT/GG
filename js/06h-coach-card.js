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
  function styleChip(coach) {
    coach = rawOf(coach);
    if (!coach || !coach.style || !coach.styleRating) return "";
    return '<span class="fc-coach-style"><em>' + esc(coach.style) + '</em><b>' + coach.styleRating + '</b></span>';
  }
  function clubLine(coach) {
    var legend = !(coach && coach.club);
    return '<span class="fc-coach-club' + (legend ? " legend" : "") + '">' +
      (legend ? 'أسطورة' : esc(coach.club)) + '</span>';
  }

  window.coachCardHTML = function coachCardHTML(coach, cls) {
    var html = orig.apply(this, arguments);
    if (!coach || !html) return html;
    /* النادي بعد الاسم */
    html = html.replace(/(<span class="fc-coach-name"[\s\S]*?<\/span>)/, "$1" + clubLine(coach));
    /* الأسلوب أول حاجة في البلاكة (فوق الاسم) */
    html = html.replace('<div class="fc-coach-plate">', '<div class="fc-coach-plate">' + styleChip(coach));
    return html;
  };

  window.GGCoachCard = { styleChip: styleChip, clubLine: clubLine };
})();
