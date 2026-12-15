# حالة كروت السبيشال — 16 ديسمبر 2026

## المعتمد
- المرجع الوحيد: شيت الصبح spc-final10.png. يامال هو الموديل.
- مفيش push ومفيش لمس للريبو قبل معاينة + موافقة طارق. (التعديلات محلية بس)
- صور اللاعبين بقت من شيت الـ٢٨ (image-efdb38a7.png) مش من الريبو.

## الملفات
- قص الصور: `_render/cut3.py` → `_render/photos/<slug>.png` (٢٨ صورة، 480px، alpha، unsharp).
  - الطريقة: خلفية الشيت (16,20,18) + threshold d>10 + close 3 + ترشيح المكونات + trim_spikes (بيشيل العمود اللي فوق الراس) + hole fill (بحد 600px).
- الهرنس: `_render/make2.py <photo> <left> <top> <width> <out>` (700×945 @2x). `_render/shield.css` مستخرج من الـjs.
- باتش التعديلات: `/downloads/gg-special-sheet.patch` (js/04-card-render.js، 13 سطر).

## تعديلات الكود الحالية (js/04-card-render.js)
- `.r-special .shf-photo`: left 5% / width 90% / top 20.5% / height 58%، mask 74%→98%.
- `SHIELD_PHOTO_FIT["Lamine Yamal"] = {left:"26.3%", top:"11%", width:"58.1%"}` (الراس في نص الكارت، طلب طارق 01:01).
- شباك السبيشال بيتحسب نسبياً على عرض الشباك (630px) وارتفاعه (548px) — مش على الكارت.

## المعاينة اللي اتبعتت
- `/downloads/gg-yamal-special-new-preview.png` (1400×1890) + `...-compare.png` (شيت | جديد).
- اتبعتت للـmain الساعة 00:57. مستني موافقة طارق.

## شغل باقي
1. ضبط موضع الـ٢٧ الباقيين: `_render/fits.json` فيه محاولة أوتوماتيك، بس كشف الراس بيغلط في الصور اللي الجسم فيها كامل (صلاح، ديمبيلي، حكيمي، هالاند، إنزو) لأنه بيقيس عرض الكتفين. محتاج يقيس العرض عند ٦٪ من ارتفاع الصورة بدل أقصى عرض في أول ٢٥٪.
2. فينيسيوس: خليته فيها شريط رمادي تحت الصدر (الصورة نفسها مقطوعة عند الصدر وخلفيتها فاتحة). محتاج قص يدوي للخلية (1023..1187 × 783..1006).
3. بعد الموافقة: أطبّق الـfits على كل الكروت + أعمل معاينة كارت تاني للتأكيد.

## تحديث 01:02 (تعديلين طارق)
- الصورة رجعت في النص: left 33% → 26.3% (مركز الراس عند 350 بدل 392).
- اللوجوهات: صندوق واحد للكل 5cqw × 4.6cqw، العلم object-fit:cover براديوس .9cqw (زي الكارت القديم)، النادي والدوري contain. صف واحد في نفس المكان (top 80.3%، gap 1.2cqw).
- معاينة v2: /downloads/gg-yamal-special-v2.png + gg-yamal-v2-sheet-vs-new.png
- الباتش متصدّر تاني: /downloads/gg-special-sheet.patch (67 سطر).

## تحديث 01:14 — الدفعة كلها (٢٨)
- قص جديد: `_render/cut5.py` (فلود فيل من حدود الخلية بـ d<=13 بدل بوابة d>28) + feather 14px + تنضيف ألفا (alpha<44 → 0). بيحفظ `_render/photos/_meta.json` (bx,by,bw,h).
- تموضع تلقائي: `_render/photos/_fits.json` — left من مركز الراس (هدف cardX 338.9 زي يامال v3)، top/width من مقياس خلية الشيت (B=366/126, C=248.2, A=200.7).
- رندر: `_render/make3.py <photo> <left> <top> <width> <name> <out>` (1x، 700×945).
- معاينة: `/downloads/gg-special-all28-preview.png` (٤×٧) + `/downloads/gg-yamal-approved-vs-batch.png`.
- لسه: توحيد حجم الراس (اختياري)، فينيسيوس (شريط رمادي)، الخلية التانية مبابي مكرر، وكروت اللجينداري.

## تحديث 01:18 — الشيت الحقيقي
- بيانات اللاعبين من `data/custom-players.js` (window.GG_CUSTOM_PLAYERS، rarity==='special'، ٢٨ سجل) → `/tmp/r/special_data.json`. العلم من SHIELD_FLAG، النادي/الدوري خرائط صغيرة للأندية الثمانية.
- حجم الراس موحّد: عرض الراس في أعلى ١٠٪ من الصورة، الهدف ١٤٥px على الكارت (مقاس يامال)، مع كلامب ٤٢٪–٨٦٪ من عرض الشباك.
- رندر: `_render/make4.py <photo> <left> <top> <width> <name> <rating> <role> <alt> <atk> <mid> <def> <gk> <flag> <league> <club> <out>`.
- فينيسيوس وأليسون من footylogos.com/player-pngs/<slug> (٢٠٤٨×٢٠٤٨ شفاف) → `_render/photos/`. footyrenders.com محجوب بـ Cloudflare.
- الشيت النهائي: `/downloads/gg-special-final28.png` (٤×٧ بترتيب الداتا).
- لسه: كروت اللجينداري (نفس تعديل الصورة في النص + اللوجوهات في صف واحد).
