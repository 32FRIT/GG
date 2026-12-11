/* ================= شاشة «اختار طريقة اللعب» · المقاس · 05g-games-fit.js ================= */
/* ملف مستقل بيملك مقاس شاشة اختيار طريقة اللعب بس، والشكل نفسه في 05g-games.js.
   التصميم اللي تاريك بعته (11 ديسمبر 2026) مقاسه 390×844، وفيه 7 كتل فوق بعض:
   ديفيجن 117 · كارت صغير 59.5 × 4 · صف المربعين 104، بينهم مسافة 12.5.
   القواعد هنا بتخلي الشاشة تاخد قد الشاشة بالظبط (100dvh، والبادينج السفلي بتاعها فيه
   ارتفاع شريط التبويبات + المسافة الآمنة)، والكتل بتقف على نفس مقاسات التصميم، ولو الشاشة
   أقصر بتنضغط بنفس النسب (flex-shrink) من غير سكرول ومفيش حاجة مستخبية ورا الشريط.
   الشاشات التانية اللي بتستخدم .play-menu (الأحداث والبطولات، دريفت الكروت) مش متأثرة،
   لأن كل القواعد هنا متقفلة على .play-menu.pm.
   التحميل: يتضاف "js/05g-games-fit.js" في قائمة السكريبتات في index.html بعد "js/05g-games.js"،
   وsw.js بياخد ليستة js/ لوحده من tools/build-manifest.mjs. */
(function () {
  "use strict";
  if (document.getElementById("pm-fit-style")) return;

  var CSS = [
    /* الشاشة بالظبط قد الشاشة، ومفيش سكرول جواها، ومسافة الجنب زي التصميم (12) */
    "#app:has(.play-menu.pm){height:100dvh;min-height:0;overflow:hidden;padding-left:calc(12px + var(--sal));padding-right:calc(12px + var(--sar))}",
    ".play-menu.pm{min-height:0;overflow:hidden;gap:clamp(6px,1.45dvh,12.5px);padding:0}",
    ".play-menu .pm-head{flex:0 0 auto}",

    /* مقاسات الكتل زي التصميم بالظبط على 390×844 */
    ".play-menu .pm-hero{flex:0 1 117px;height:117px;min-height:0}",
    ".play-menu .pm-card{flex:0 1 59.5px;height:59.5px;min-height:0}",
    ".play-menu .pm-gold{flex:0 1 59.5px;height:59.5px;min-height:0}",
    ".play-menu .pm-row{flex:0 1 104px;height:104px;min-height:0}",
    ".play-menu .pm-row .pm-tile{min-height:0;height:100%}",

    /* على الشاشات الأقصر: نفس النسب بس بحد أدنى معقول للنص */
    "@media (max-height:760px){",
    ".play-menu .pm-hero{flex:0 1 104px;height:104px}",
    ".play-menu .pm-card{flex:0 1 54px;height:54px}",
    ".play-menu .pm-gold{flex:0 1 54px;height:54px}",
    ".play-menu .pm-row{flex:0 1 92px;height:92px}",
    "}",

    /* موبايل بالعرض (ارتفاع أقل من 560): نرجع للتمرير بدل ما نحشر السبعة في مسافة مش كفاية */
    "@media (max-height:560px){",
    "#app:has(.play-menu.pm){height:auto;min-height:100dvh;overflow:visible}",
    ".play-menu.pm{overflow:visible;padding-bottom:8px}",
    ".play-menu .pm-hero{flex:0 0 auto;height:104px}",
    ".play-menu .pm-card,.play-menu .pm-gold{flex:0 0 auto;height:54px}",
    ".play-menu .pm-row{flex:0 0 auto;height:92px}",
    "}"
  ].join("\n");

  var style = document.createElement("style");
  style.id = "pm-fit-style";
  style.textContent = CSS;
  document.head.appendChild(style);
})();
