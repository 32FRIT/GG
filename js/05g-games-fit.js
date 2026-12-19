/* ================= شاشة «اختار طريقة اللعب» · المقاس · 05g-games-fit.js ================= */
/* ملف مستقل بيملك مقاس شاشة اختيار طريقة اللعب بس، والشكل نفسه في 05g-games.js.
   الشاشة كلها صور أصول (assets/play/) وعرضها نسبة من عرض الشاشة، فمفيش أي مقاس ثابت
   بالبكسل: الصور بتصغر وتكبر مع الشاشة وبتفضل بنفس النسب على أي موبايل.
   المسافات بين الكروت ماخوذة من تصميم طارق نفسه كنسبة من عرض الشاشة
   (جنب 4.86% · بين الصفوف 2.5% · بين كروت الصف الواحد 2.36% · الديفيجن 321:309)، والكروت بتتقسم على قد الشاشة
   بالظبط (100dvh، مفيش سكرول)، والمحتوى مترصّ من فوق والفراغ الزايد تحت زي الموكاب.
   من غير تاب بار على الشاشة دي (14-tabbar.js).
   التحميل: يتضاف "js/05g-games-fit.js" في قائمة السكريبتات في game.html بعد "js/05g-games.js"،
   وsw.js بياخد ليستة js/ لوحده من tools/build-manifest.mjs. */
(function () {
  "use strict";
  if (document.getElementById("pm-fit-style")) return;

  var CSS = [
    /* الشاشة بالظبط قد الشاشة، مفيش سكرول جواها، ومسافة الجنب نسبة من العرض */
    "#app:has(.play-menu.pm){height:100dvh;min-height:0;overflow:hidden;padding:calc(4.5dvh + var(--sat)) calc(4.86vw + var(--sar)) calc(6px + var(--sab)) calc(4.86vw + var(--sal))}",

    /* مسافات التصميم: 3% من العرض بين الصفوف. المحتوى مترصّ من فوق والفراغ الزايد تحت، زي الموكاب */
    ".play-menu.pm{min-height:0;height:100%;overflow:hidden;padding:0;display:flex;flex-direction:column;justify-content:flex-start;row-gap:0;column-gap:2.4vw}",

    /* المسافة الرأسية لكل صف مقاسة لوحدها من الموكاب (px عند عرض 720 → نسبة من العرض) */
    ".play-menu.pm .pm-hero{margin-top:2.5vw}",
    ".play-menu.pm .pm-duo{margin-top:2.08vw}",
    ".play-menu.pm .pm-trio{margin-top:2.64vw}",
    ".play-menu.pm #mInfo{margin-top:2.36vw}",
    ".play-menu.pm #mEvents{margin-top:2.5vw}",
    ".play-menu.pm .pm-title,.play-menu.pm .pm-block{flex:0 0 auto;min-height:0}",
    ".play-menu.pm .pm-hero,.play-menu.pm .pm-duo,.play-menu.pm .pm-trio,.play-menu.pm .pm-wide{flex:0 0 auto}",

    /* على الشاشات القصيرة: العنوان والمسافات يصغروا شوية عشان مفيش حاجة تقطع */
    "@media (max-height:700px){",
    "#app:has(.play-menu.pm){padding-top:calc(0.9dvh + var(--sat))}",
    ".play-menu.pm .pm-hero,.play-menu.pm .pm-duo,.play-menu.pm .pm-trio,.play-menu.pm #mInfo,.play-menu.pm #mEvents{margin-top:1.1vw}",
    ".play-menu.pm .pm-title img{width:min(34%,132px)}",
    "}",
    "@media (max-height:600px){",
    "#app:has(.play-menu.pm){padding-top:calc(0.6dvh + var(--sat))}",
    ".play-menu.pm .pm-hero,.play-menu.pm .pm-duo,.play-menu.pm .pm-trio,.play-menu.pm #mInfo,.play-menu.pm #mEvents{margin-top:1vw}",
    ".play-menu.pm .pm-title img{width:min(28%,110px)}",
    "}"
  ].join("\n");

  var style = document.createElement("style");
  style.id = "pm-fit-style";
  style.textContent = CSS;
  document.head.appendChild(style);
})();
