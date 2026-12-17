/* ================= كارت المدرب: النادي + الأسلوب + الميزة ================= */
/* ملف مستقل: بيلف دالة coachCardHTML الأصلية ويضيف عليها، من غير أي تعديل في ملف تاني.
   - النادي تحت الاسم، ولو المدرب من غير نادي بيكتب «بدون فريق».
   - المدرب اللي ملوش فريق مايتسماش «أسطورة»: سطر التير بيتشال، ومكانه ميزته الخاصة لو ليه ميزة.
   - الأسلوب في بادج بارز فوق الاسم (اسم الأسلوب بس — الرقم بقى رقم المدرب نفسه).
   - السعر مش على الكارت (بيتكتب تحت الكارت زي الأصل). */
(function () {
  if (typeof window.coachCardHTML !== "function") return;
  var orig = window.coachCardHTML;

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  /* كتالوج COACHES في 01-data.js بياخد حقول مختارة، فبنجيب الأسلوب والميزة من الداتا الأصلية بالـid */
  function rawOf(coach) {
    if (!coach) return null;
    var all = window.GG_COACHES || [];
    for (var i = 0; i < all.length; i++) {
      if (all[i] && (all[i].id === coach.id || all[i].n === coach.n)) return all[i];
    }
    return coach;
  }
  /* البادج فيه اسم الأسلوب بس؛ الرقم اتنقل لفوق جانب التقييم العام */
  function styleChip(coach) {
    if (!coach || !coach.style || !coach.styleRating) return "";
    return '<span class="fc-coach-style"><em>' + esc(coach.style) + '</em></span>';
  }
  function clubLine(coach) {
    var noClub = !(coach && coach.club);
    return '<span class="fc-coach-club' + (noClub ? " legend" : "") + '">' +
      (noClub ? 'بدون فريق' : esc(coach.club)) + '</span>';
  }
  /* ميزة المدرب: شيب ذهبي مكان سطر التير. النص الطويل للكروت الكبيرة والقصير للصغيرة */
  var ABILITY_TEXT = {
    "counter-killer": { long: "المرتدة القاتلة", short: "مرتدة" }
  };
  function abilityChip(coach) {
    var key = coach && coach.ability;
    var text = key ? ABILITY_TEXT[key] : null;
    if (!text) return "";
    return '<span class="fc-coach-ability" title="' + esc(text.long) + '"><i aria-hidden="true">★</i>' +
      '<b class="long">' + esc(text.long) + '</b><b class="short">' + esc(text.short) + '</b></span>';
  }

  /* المدرب اللي ملوش صورة: مكانها لوجو اللعبة نفسه (assets/icon-512.png) بدل الحرف */
  var MONO = '<div class="fc-coach-mono" aria-hidden="true">م</div>';
  var LOGO = '<div class="fc-coach-logo" aria-hidden="true"><img src="./assets/icon-512.png" alt="" width="512" height="512" loading="lazy" decoding="async"></div>';

  window.coachCardHTML = function coachCardHTML(coach, cls) {
    var html = orig.apply(this, arguments);
    if (!coach || !html) return html;
    var full = rawOf(coach);
    if (html.indexOf(MONO) >= 0) html = html.split(MONO).join(LOGO);
    /* النادي بعد الاسم */
    html = html.replace(/(<span class="fc-coach-name"[\s\S]*?<\/span>)/, "$1" + clubLine(full));
    /* سطر التير: ميزة المدرب لو ليه ميزة، وإلا بيتشال للمدرب اللي ملوش فريق */
    var ability = abilityChip(full);
    if (ability) {
      html = html.replace(/<span class="fc-coach-tier">[\s\S]*?<\/span>/, ability);
    } else if (!(full && full.club)) {
      html = html.replace(/<span class="fc-coach-tier">[\s\S]*?<\/span>/, "");
    }
    /* الأسلوب أول حاجة في البلاكة (فوق الاسم) */
    html = html.replace('<div class="fc-coach-plate">', '<div class="fc-coach-plate">' + styleChip(full));
    return html;
  };

  window.GGCoachCard = { styleChip: styleChip, clubLine: clubLine, abilityChip: abilityChip };
})();
