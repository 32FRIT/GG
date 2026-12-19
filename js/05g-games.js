/* ================= شاشة "ابدأ اللعب" — كل أوضاع اللعب ================= */
/* ملف مستقل بيملك شاشة اختيار طريقة اللعب بس (الأوضاع نفسها في ملفاتها):
   ديفيجن · مباراة سريعة · الدوري الخاص بي · الموسم · دريفت الكروت · وضع المدرب · تحديات · الأحداث والبطولات.
   الشكل مبني على أصول تاريك النهائية (19 ديسمبر 2026) — كل كارت صورة لوحده بخلفية شفافة
   في assets/play/، مفيش رسم بالكود ولا نص متولّد: الصور نفسها هي اللي فيها العنوان والبادجات.
   كل المقاسات نسبية (عرض الشاشة) فالشاشة بتتظبط على أي موبايل من غير سكرول.
   من غير تاب بار على الشاشة دي (14-tabbar.js بيسيبها من غير شريط).
   الاسم العام screenModes() لسه شغال زي ما هو لأن ملفات تانية بتناديه،
   والوحدة نفسها متاحة كـ window.GGGames. */

    /* ---------- أصول الشاشة ----------
       كل مفتاح هنا = كارت واحد في الشاشة. تبديل صورة كارت جديد = تغيير المسار ده وبس،
       من غير أي لمس للـ HTML أو الـ CSS. المصدر والترخيص في assets/play/CREDITS.txt. */
    const PM_SRC = {
      title: "./assets/play/title.webp",
      division: "./assets/play/mode-division.webp",
      quick: "./assets/play/mode-quick.webp",
      league: "./assets/play/mode-league.webp",
      season: "./assets/play/mode-tile-1.webp",
      draft: "./assets/play/mode-tile-2.webp",
      coach: "./assets/play/mode-tile-3.webp",
      challenges: "./assets/play/mode-row-1.webp",
      events: "./assets/play/mode-row-2.webp"
    };
    const PM_IMG = (key, alt) => `<img src="${PM_SRC[key]}" alt="${alt}" decoding="async">`;

    function injectPlayStyle() {
      if (document.getElementById("pm-style")) return;
      const st = document.createElement("style");
      st.id = "pm-style";
      st.textContent = `
/* ---------- خلفية الشاشة: نفس خلفية السوق بالظبط ---------- */
/* نفس ملف assets/market-kit/stadium.png بنفس المعالجة اللي في js/98-market-design.js
   (html.mkd-market body::before): قاعدة #04101a + الصورة center top/cover، من غير أي
   طبقة تعتيم زيادة. أي تغيير في خلفية السوق لازم يتعمل هنا كمان عشان الشكل يفضل واحد. */
html:has(.play-menu.pm){background:#04101a}
body:has(.play-menu.pm){background:transparent}
body:has(.play-menu.pm)::before{background:#04101a url("./assets/market-kit/stadium.png") center top/cover no-repeat}
#app:has(.play-menu.pm){background:transparent !important}
.play-menu.pm{position:relative;direction:rtl}

/* ---------- الكروت: كلها صور ---------- */
.pm-block{border:0;background:none;padding:0;margin:0;display:grid;place-items:center;cursor:pointer;
  -webkit-tap-highlight-color:transparent;touch-action:manipulation;min-width:0}
.pm-block img{display:block;width:100%;height:auto;
  filter:drop-shadow(0 8px 16px rgba(0,0,0,.5))}
.pm-block:active{transform:scale(.985)}
.pm-title{display:grid;place-items:center}
.pm-title img{display:block;width:min(54%,212px);height:auto;margin:0 auto;
  filter:drop-shadow(0 6px 14px rgba(0,0,0,.55))}

/* ---------- الصفوف ---------- */
/* صف الاتنين: الأصلين مايلين، فالفراغ بينهم بيتقاس على الحرف الظاهر مش على الصندوق.
   الصندوقين بيتداخلوا 5.33vw عشان المسافة الظاهرة تطلع 2.4% من العرض زي الموكاب،
   والكروت بتوسّع لنفس العرض عشان تفضل على نفس هوامش الموكاب. */
.pm-duo{position:relative;display:block;direction:ltr}
/* الكارتين بنفس الطول بالظبط وبيبدأوا من نفس الخط، وكل واحد بعرضه الطبيعي (مفيش قص ولا تمديد):
   نسبة «مباراة سريعة» 898/722 و«الدوري الخاص بي» 904/789، فعند نفس الطول بيبقى الأول أعرض شوية.
   عرض الاتنين مع بعض أكبر من عرض الصف، فالصندوقين بيتداخلوا في النص — ده اللي بيخلي
   المسافة اللي العين شايفاها زي الموكاب، مع إن الحرف الخارجي لسه على هوامش التصميم. */
.pm-duo .pm-block{display:block}
.pm-duo #mQuick{position:relative;width:54.48%}
.pm-duo #mLeague{position:absolute;top:0;right:0;width:50.19%}
.pm-trio{display:grid;grid-template-columns:1fr 1fr 1fr;gap:2.36vw;align-items:end;direction:ltr}
.pm-wide{display:block;width:100%}
`;
      document.head.appendChild(st);
    }

    function screenModes() {
      gameLive = false;
      cancelGameTimers(); killNet();
      _origPush(screenModes);
      injectPlayStyle();
      app.innerHTML = `
  <main class="pm play-menu">
    <div class="pm-title">${PM_IMG("title", "اختار طريقة اللعب")}</div>
    <button class="pm-block pm-hero" id="mClub" type="button">${PM_IMG("division", "ديفيجن — نافس وارتقي في الترتيب")}</button>
    <div class="pm-duo">
      <button class="pm-block" id="mQuick" type="button">${PM_IMG("quick", "مباراة سريعة — ماتش واحد بتشكيلتك")}</button>
      <button class="pm-block" id="mLeague" type="button">${PM_IMG("league", "الدوري الخاص بي — دوريك بـ20 نادي")}</button>
    </div>
    <div class="pm-trio">
      <button class="pm-block" id="mSeason" type="button">${PM_IMG("season", "الموسم — عيش موسم كامل بنادي حقيقي")}</button>
      <button class="pm-block" id="mDraft" type="button">${PM_IMG("draft", "دريفت الكروت — كوّن تشكيلتك")}</button>
      <button class="pm-block" id="mCoach" type="button">${PM_IMG("coach", "وضع المدرب — خطط وأدر فريقك")}</button>
    </div>
    <button class="pm-block pm-wide" id="mInfo" type="button">${PM_IMG("challenges", "تحديات — أسئلة وتحديات كورة")}</button>
    <button class="pm-block pm-wide" id="mEvents" type="button">${PM_IMG("events", "الأحداث والبطولات — جوائز ومنافسات خاصة")}</button>
  </main>`;
      $("mClub").onclick = () => { if (window.ggLeague) window.ggLeague.open("off"); else screenModes(); };
      /* «مباراة سريعة»: ماتش واحد بتشكيلتك — الشاشة نفسها في js/05i-quick.js */
      $("mQuick").onclick = () => {
        if (window.ggQuick && typeof window.ggQuick.open === "function") window.ggQuick.open();
        else toast("مباراة سريعة مش جاهزة");
      };
      $("mCoach").onclick = () => {
        if (window.ggCoach && typeof window.ggCoach.open === "function") window.ggCoach.open();
      };
      $("mLeague").onclick = () => {
        const ml = window.ggMyLeague;
        if (ml && typeof ml.open === "function") return ml.open();
        screenModes();
      };
      $("mSeason").onclick = () => {
        if (window.ggSeason && typeof window.ggSeason.open === "function") window.ggSeason.open();
        else toast("مود الموسم مش جاهز");
      };
      $("mDraft").onclick = screenDraftModes;
      $("mEvents").onclick = screenEvents;
      $("mInfo").onclick = () => {
        if (window.GGGuess && typeof window.GGGuess.info === "function") window.GGGuess.info();
        else if (window.GGGuess) window.GGGuess.open();
      };
    }

    /* الوحدة: نفس الشاشة من مكان واحد واضح */
    window.GGGames = {
      screen: screenModes,
      art: PM_SRC,
      modes: [
        { id: "club", label: "ديفيجن" },
        { id: "quick", label: "مباراة سريعة" },
        { id: "league", label: "الدوري الخاص بي" },
        { id: "season", label: "الموسم" },
        { id: "coach", label: "وضع المدرب" },
        { id: "draft", label: "دريفت الكروت" },
        { id: "guess", label: "تحديات" },
        { id: "events", label: "الأحداث والبطولات" }
      ]
    };
