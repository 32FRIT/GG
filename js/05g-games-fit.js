/* ================= شاشة «اختار طريقة اللعب» · المقاس · 05g-games-fit.js ================= */
/* ملف مستقل بيملك مقاس شاشة اختيار طريقة اللعب بس، والشاشة نفسها لسه في 05g-games.js.
   المشكلة: الخمسة (ديفيجن · وضع المدرب · دريفت الكروت · تحديات · الأحداث والبطولات)
   أطول من الشاشة، فالكارت الأخير بيتخبى ورا شريط التبويبات والشاشة بتعمل سكرول.
   الحل: الشاشة بتاخد قد الشاشة بالظبط (100dvh، والبادينج السفلي بتاعها فيه ارتفاع
   شريط التبويبات + المسافة الآمنة)، والخمسة بيتقاسموها بنفس نسبهم الأصلية
   (216 / 204 / 104 / 108)، فمفيش سكرول ومفيش حاجة مستخبية ورا الشريط على أي ارتفاع.
   مفيش تغيير في الشكل: نفس الكروت ونفس الألوان ونفس الرسومات، بس بتصغر مع الشاشة.
   الشاشات التانية اللي بتستخدم .play-menu (الأحداث والبطولات، دريفت الكروت) مش متأثرة،
   لأن كل القواعد هنا متقفلة على .play-menu.pm.
   التحميل: يتضاف "js/05g-games-fit.js" في قائمة السكريبتات في index.html بعد "js/05g-games.js"،
   وsw.js بياخد ليستة js/ لوحده من tools/build-manifest.mjs. */
(function () {
  "use strict";
  if (document.getElementById("pm-fit-style")) return;

  var CSS = [
    /* الشاشة بالظبط قد الشاشة، ومفيش سكرول جواها */
    "#app:has(.play-menu.pm){height:100dvh;min-height:0;overflow:hidden}",
    ".play-menu.pm{min-height:0;overflow:hidden;gap:clamp(6px,1.5dvh,12px);padding:2px 0 0}",
    ".play-menu .pm-head{flex:0 0 auto}",
    ".play-menu .pm-head h1{font-size:clamp(17px,2.6dvh,22px)}",

    /* ديفيجن: الرسمة والنص جنب بعض جوه نفس الكارت بدل ما يكونوا ملزوقين بإحداثيات ثابتة */
    ".play-menu .pm-hero{flex:216 1 216px;max-height:240px;min-height:0;height:auto;display:flex;align-items:center;justify-content:flex-start;gap:2%;padding:10px 14px 10px 4px}",
    ".play-menu .pm-hero-art{position:static;inset:auto;height:77%;width:auto;aspect-ratio:200/168;flex:0 0 auto;align-self:flex-end;margin-bottom:-10px}",
    ".play-menu .pm-hero-txt{position:static;inset:auto;flex:1 1 auto;min-width:0;text-align:right}",
    ".play-menu .pm-hero-txt b{font-size:clamp(19px,3.7dvh,31px)}",
    ".play-menu .pm-hero-txt small{font-size:clamp(10.5px,1.5dvh,12.5px);margin-top:clamp(2px,.8dvh,7px)}",

    /* وضع المدرب + دريفت الكروت */
    ".play-menu .pm-row{flex:204 1 204px;max-height:226px;min-height:0;height:auto;grid-template-columns:1fr 1fr}",
    ".play-menu .pm-row .pm-card{min-height:0;height:100%;padding:12px 10px 10px;gap:clamp(1px,.4dvh,4px);justify-content:center}",
    ".play-menu .pm-row .pm-card-art{flex:1 1 0;min-height:0;width:100%}",
    ".play-menu .pm-row .pm-card-art svg{width:auto;height:100%;max-height:120px;max-width:100%}",
    ".play-menu .pm-card b{font-size:clamp(13px,2.1dvh,17px)}",
    ".play-menu .pm-card small{font-size:clamp(10px,1.45dvh,12px)}",

    /* تحديات */
    ".play-menu .pm-info-card{flex:104 1 104px;max-height:116px;min-height:0!important;height:auto;padding:10px 14px;gap:12px}",
    /* مباراة سريعة: كارت سادس بنفس عيلة كارت «تحديات»، بس أقصر شوية عشان السبعة يفضلوا جوه الشاشة */
    ".play-menu .pm-info-card.pm-quick{flex:92 1 92px;max-height:104px}",
    ".play-menu .pm-info-card .pm-card-art{flex:0 0 auto;width:auto;height:min(78px,80%);aspect-ratio:1}",
    ".play-menu .pm-info-card .pm-card-art svg{width:100%;height:100%}",
    ".play-menu .pm-info-txt b{font-size:clamp(13px,2.1dvh,17px)}",
    ".play-menu .pm-info-txt small{font-size:clamp(10px,1.45dvh,12px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",

    /* الأحداث والبطولات: الكأس والنص جنب بعض */
    ".play-menu .pm-gold{flex:108 1 108px;max-height:120px;min-height:0;height:auto;display:flex;align-items:center;justify-content:flex-start;gap:10px;padding:10px 16px 10px 4px}",
    ".play-menu .pm-gold-art{position:static;inset:auto;height:88%;width:auto;aspect-ratio:1;flex:0 0 auto;align-self:center;margin-bottom:-4px}",
    ".play-menu .pm-gold-txt{position:static;inset:auto;flex:1 1 auto;min-width:0;text-align:right;transform:none}",
    ".play-menu .pm-gold-txt b{font-size:clamp(14px,2.2dvh,18px)}",
    ".play-menu .pm-gold-txt small{font-size:clamp(10px,1.45dvh,12px)}",

    /* موبايل بالعرض (ارتفاع أقل من 480): نرجع للتمرير بدل ما نحشر الخمسة في مسافة مش كفاية */
    "@media (max-height:480px){",
    "#app:has(.play-menu.pm){height:auto;min-height:100dvh;overflow:visible}",
    ".play-menu.pm{overflow:visible;padding-bottom:8px}",
    ".play-menu .pm-hero{flex:0 0 auto;min-height:170px;max-height:none}",
    ".play-menu .pm-row{flex:0 0 auto;min-height:160px;max-height:none}",
    ".play-menu .pm-info-card{flex:0 0 auto;min-height:96px!important;max-height:none}",
    ".play-menu .pm-gold{flex:0 0 auto;min-height:96px;max-height:none}",
    "}"
  ].join("\n");

  var style = document.createElement("style");
  style.id = "pm-fit-style";
  style.textContent = CSS;
  document.head.appendChild(style);
})();
