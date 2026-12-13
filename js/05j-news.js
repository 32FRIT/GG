/* ================= GG NEWS · js/05j-news.js ================= */
/* فيد «الأخبار» جوه اللعبة: تايم لاين زي إكس، البوستات مولّدة من أحداث اللعبة.
   الميديا على الشمال (كارت اللاعب / لوجو الفريقين / لوجو نادي) والنص على اليمين،
   وفوق كل بوست سطر الناشر: لوجو GG + اسم اللعبة + وقت الخبر، وشيب نوع الخبر.
   زرارين بس: لايك (بيتحول أخضر) وشير (بيطلع صورة 1080×1080 للبوست).
   مفيش كومنت، ومفيش أي كتابة بتحصل من الكلاينت: الفيد بيتقرا من gg_news
   واللايك بيروح لـ gg_news_like. لو مفيش سيرفر/إنترنت الشاشة بتعرض فيد تجريبي
   من نفس الشكل عشان ماتبقاش فاضية.
   التحميل: "js/05j-news.js" في قائمة السكريبتات في index.html بعد 05h-friends.js
   و"./js/05j-news.js" في SHELL في sw.js، وscreenNews في RELATED في 14-tabbar.js. */
(function () {
    "use strict";
    if (window.screenNews) return;

   /* نفس مشروع اللعبة (المفتاح العام، مش سر) */
   var CFG = {
         url: "https://mprpjjfqmhfxrpgrsqai.supabase.co",
         key: "sb_publishable_5p3wbH0gcfU8qXVwETOlDw_AHzqhegH"
   };

   var STYLE_ID = "ggn-style";
    var PAGE = 20;

   var state = {
         posts: [],
         loading: false,
         error: "",
