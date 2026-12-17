/* ================= شاشة "ابدأ اللعب" — كل أوضاع اللعب ================= */
/* ملف مستقل بيملك شاشة اختيار طريقة اللعب بس (الأوضاع نفسها في ملفاتها):
   ديفيجن · مباراة سريعة · الدوري الخاص بي · الموسم · وضع المدرب · دريفت الكروت · تحديات · الأحداث والبطولات.
   الشكل مبني على تصميم تاريك (11 ديسمبر 2026): خلفية ملعب مضاء، كروت جراديينت أخضر زجاجي،
   كروت ذهبية للحاجات المميزة، بادجات (تنافسي / سريع / جديد / موسمي)، وأيقونات مرسومة هنا.
   الاسم العام screenModes() لسه شغال زي ما هو لأن ملفات تانية بتناديه،
   والوحدة نفسها متاحة كـ window.GGGames. */
    /* ---------- أيقونات الشاشة ----------
       صور 3D بخلفية شفافة في assets/play/ (اتولّدت بموديل صور، اتقصّت من خلفية ماجنتا،
       320×320 شفافة). المصدر والترخيص في assets/play/CREDITS.txt. */
    const PM_ICON = (name) => `<img src="./assets/play/${name}.png" alt="" width="320" height="320" decoding="async">`;
    const PM_ART = {
      stadium: PM_ICON("stadium"),
      ball: PM_ICON("ball"),
      shield: PM_ICON("shield"),
      calendar: PM_ICON("calendar"),
      cards: PM_ICON("cards"),
      clipboard: PM_ICON("clipboard"),
      quiz: PM_ICON("quiz"),
      trophy: PM_ICON("trophy")
    };

    function injectPlayStyle() {
      if (document.getElementById("pm-style")) return;
      const st = document.createElement("style");
      st.id = "pm-style";
      st.textContent = `
/* ---------- خلفية الشاشة: صورة ملعب مضاء + طبقة تعتيم ---------- */
/* الصورة: assets/play/bg.jpg — Pexels (مجانية الاستخدام). المصدر في assets/play/CREDITS.txt.
   فوقها طبقة تعتيم وحدّ أخضر خفيف عشان النص والكروت يبانوا. */
body:has(.play-menu.pm){background:#000}
#app:has(.play-menu.pm){background:transparent !important}
.play-menu.pm{position:relative;isolation:isolate}
.play-menu.pm::before{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;
  background-image:
    linear-gradient(180deg,rgba(3,18,14,.20) 0%,rgba(3,18,14,.24) 18%,rgba(3,18,14,.30) 32%,rgba(2,15,11,.52) 42%,rgba(1,11,8,.72) 50%,rgba(0,8,6,.86) 55%,rgba(0,6,4,.92) 60%,rgba(0,4,3,.97) 70%,#000 82%),
    radial-gradient(90% 18% at 50% 9%,rgba(52,200,140,.16),rgba(52,200,140,0) 76%),
    var(--pm-bg-img,url("./assets/play/bg.jpg"));
  background-size:cover,cover,100% auto;
  background-position:center center,center center,center top;
  background-color:#000;
  background-repeat:no-repeat}
.play-menu.pm::after{content:"";position:fixed;left:-30%;right:-30%;top:-40%;height:120%;z-index:-1;pointer-events:none;
  background:repeating-conic-gradient(from 0deg at 50% 22%,rgba(198,255,226,.10) 0 4deg,transparent 4deg 17deg);
  -webkit-mask-image:radial-gradient(54% 40% at 50% 24%,#000 0%,transparent 74%);
  mask-image:radial-gradient(54% 40% at 50% 24%,#000 0%,transparent 74%);filter:blur(3px)}

/* ---------- العنوان ---------- */
.pm-head{display:flex;align-items:center;justify-content:flex-start;gap:8px;padding:0 2px 2px}
.pm-head h1{margin:0;font-size:clamp(19px,2.95dvh,26px);font-weight:900;letter-spacing:-.2px;color:#fff;
  text-shadow:0 0 16px rgba(120,255,200,.55),0 2px 0 rgba(3,40,26,.55),0 6px 16px rgba(0,0,0,.4)}
.pm-back{flex:0 0 auto;margin-inline-start:auto;padding:6px 12px;border-radius:999px;border:2px solid #04301f;
  background:linear-gradient(180deg,#a9ffd4,#2ee08a 55%,#0f9c63);color:#04301f;font:inherit;font-size:11.5px;font-weight:900;cursor:pointer;
  box-shadow:0 3px 0 #04301f,inset 0 2px 0 rgba(255,255,255,.6)}

/* ---------- الكارت الأخضر الزجاجي ---------- */
.pm-card{position:relative;display:flex;align-items:center;gap:10px;width:100%;padding:0 12px 0 92px;border-radius:20px;
  border:1.5px solid rgba(150,255,206,.42);overflow:hidden;cursor:pointer;text-align:right;
  background:
    radial-gradient(90% 130% at 88% -18%,rgba(146,255,208,.22),rgba(146,255,208,0) 58%),
    radial-gradient(70% 120% at 4% -10%,rgba(255,255,255,.12),rgba(255,255,255,0) 60%),
    linear-gradient(178deg,#164237 0%,#0d3129 44%,#051a15 100%);
  background-color:#0d3129;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.30),inset 0 -12px 20px -14px rgba(0,0,0,.95),0 10px 20px -12px rgba(0,0,0,.85)}
.pm-card::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(104deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,0) 34%)}
.pm-card b{display:block;font-size:clamp(14.5px,2.05dvh,17.5px);font-weight:800;color:#fff;letter-spacing:-.2px;
  text-shadow:0 2px 5px rgba(2,26,17,.85)}
.pm-card small{display:block;margin-top:2px;font-size:clamp(10.5px,1.5dvh,12.5px);font-weight:700;color:#dff8ec;
  text-shadow:0 1px 3px rgba(2,26,17,.7)}
.pm-txt{flex:1 1 auto;min-width:0;overflow:hidden}
.pm-card small,.pm-gold small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pm-card b,.pm-gold b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pm-art{flex:0 0 auto;display:grid;place-items:center;filter:drop-shadow(0 8px 12px rgba(0,0,0,.55))}
.pm-art svg{display:block;width:100%;height:100%}
.pm-art img{display:block;width:auto;height:auto;max-width:100%}
.pm-card .pm-art{width:70px;height:100%;max-height:70px}
.pm-card .pm-art img{height:52px;width:auto}
.pm-gold .pm-art{width:64px;height:100%;max-height:64px}
.pm-gold .pm-art img{height:50px;width:auto}

/* ---------- بادجات ---------- */
.pm-badge{position:absolute;left:14px;top:50%;transform:translateY(-50%);z-index:2;
  padding:4.5px 11px;border-radius:999px;font-size:clamp(9.5px,1.3dvh,10.5px);font-weight:900;line-height:1.25;white-space:nowrap}
.pm-badge.gold{background:linear-gradient(180deg,#fff5d2,#e9c169);color:#3a2603;border:1.5px solid #7a5a1a;
  box-shadow:0 2px 0 #5c400f,inset 0 2px 0 rgba(255,255,255,.8)}
.pm-badge.orange{background:linear-gradient(180deg,#ffb877,#e8791f);color:#3a1a00;border:1.5px solid #8a3f0a;
  box-shadow:0 2px 0 #6b3108,inset 0 2px 0 rgba(255,255,255,.65)}
.pm-badge.cream{background:linear-gradient(180deg,#fffdf3,#eedcae);color:#4a3708;border:1.5px solid #8a6b30;
  box-shadow:0 2px 0 #6b5222,inset 0 2px 0 rgba(255,255,255,.85)}
.pm-badge.mint{background:linear-gradient(180deg,#e9fff4,#63e3a8);color:#06301f;border:1.5px solid #0d6b46;
  box-shadow:0 2px 0 #075236,inset 0 2px 0 rgba(255,255,255,.8)}

/* ---------- الكارت الذهبي ---------- */
.pm-gold{position:relative;display:flex;align-items:center;gap:10px;width:100%;padding:0 12px 0 92px;border-radius:20px;overflow:hidden;cursor:pointer;text-align:right;
  border:1.5px solid rgba(255,240,198,.85);
  background:
    radial-gradient(110% 150% at 82% -26%,rgba(255,255,255,.60),rgba(255,255,255,0) 56%),
    radial-gradient(70% 120% at 6% -8%,rgba(255,255,255,.28),rgba(255,255,255,0) 58%),
    linear-gradient(176deg,#fdf2d6 0%,#f1d99e 22%,#d3ab5c 50%,#9c7534 80%,#5f481f 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 -12px 20px -14px rgba(60,40,4,.85),0 10px 20px -12px rgba(0,0,0,.85)}
.pm-gold::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(104deg,rgba(255,255,255,.34) 0%,rgba(255,255,255,0) 40%)}
.pm-gold b{display:block;font-size:clamp(14.5px,2.05dvh,17.5px);font-weight:800;color:#fff;letter-spacing:-.2px;
  text-shadow:0 2px 0 rgba(92,56,6,.85),0 4px 10px rgba(60,36,2,.5)}
.pm-gold small{display:block;margin-top:2px;font-size:clamp(10.5px,1.5dvh,12.5px);font-weight:700;color:#fff8e4;
  text-shadow:0 1px 3px rgba(92,56,6,.75)}

/* ---------- كارت ديفيجن الكبير ---------- */
.pm-hero{position:relative;display:flex;align-items:center;gap:6px;width:100%;padding:0 14px;border-radius:22px;overflow:hidden;cursor:pointer;text-align:right;
  border:2px solid rgba(168,255,214,.62);
  background:
    radial-gradient(90% 120% at 22% 0%,rgba(80,255,170,.28),rgba(80,255,170,0) 60%),
    radial-gradient(70% 90% at 88% 110%,rgba(255,214,120,.22),rgba(255,214,120,0) 70%),
    linear-gradient(178deg,#2a8b63 0%,#1a6849 22%,#0d4030 58%,#05251b 100%);
  background-color:#0d4030;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.42),inset 0 -16px 26px -16px rgba(0,0,0,.9),0 14px 26px -14px rgba(0,0,0,.9),0 0 22px -6px rgba(46,224,138,.45)}
.pm-hero::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(102deg,rgba(255,255,255,.22) 0%,rgba(255,255,255,0) 38%)}
.pm-hero .pm-art{width:122px;height:100%;align-self:center;margin-bottom:-2px}
.pm-hero .pm-art img{height:96px;width:auto}
.pm-hero .pm-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;justify-content:center}
.pm-hero b{font-size:clamp(24px,4.1dvh,33px);font-weight:900;letter-spacing:-.8px;color:#fff;
  text-shadow:0 0 14px rgba(120,255,200,.5),0 2px 0 rgba(3,48,30,.55),0 8px 18px rgba(0,0,0,.4)}
.pm-hero small{margin-top:3px;font-size:clamp(11px,1.55dvh,13px);font-weight:700;color:#eafff5;
  text-shadow:0 1px 4px rgba(3,40,26,.8)}
.pm-hero .pm-badge{top:14px;transform:none}

/* ---------- صف الكارتين المربعين ---------- */
.pm-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;direction:rtl}
.pm-tile{position:relative;display:grid;grid-template-rows:minmax(0,1fr) auto auto;place-items:center;gap:1px;padding:4px 6px 6px;border-radius:20px;overflow:hidden;cursor:pointer;text-align:center;
  border:1.5px solid rgba(150,255,206,.40);
  background:
    radial-gradient(110% 120% at 50% -10%,rgba(126,255,198,.18),rgba(126,255,198,0) 62%),
    linear-gradient(178deg,#17453a 0%,#0f352c 44%,#071f1a 100%);
  background-color:#0f352c;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.30),inset 0 -12px 20px -14px rgba(0,0,0,.95),0 10px 20px -12px rgba(0,0,0,.85)}
.pm-tile::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(104deg,rgba(255,255,255,.15) 0%,rgba(255,255,255,0) 36%)}
.pm-tile .pm-art{width:100%;height:100%;min-height:0;padding:1px 0 3px}
.pm-tile .pm-art svg{transform:scale(1.08)}
.pm-tile .pm-art img{height:56px;width:auto;transform:scale(1.02)}
.pm-tile .pm-art svg{width:100%;height:100%}
.pm-tile b{font-size:clamp(13px,1.85dvh,16px);line-height:1.2;font-weight:800;color:#fff;letter-spacing:-.2px;
  text-shadow:0 2px 4px rgba(2,26,17,.75),0 0 12px rgba(120,255,200,.3)}
.pm-tile small{margin-top:1px;font-size:clamp(9.5px,1.25dvh,11px);line-height:1.2;font-weight:700;color:#dff8ec;
  text-shadow:0 1px 3px rgba(2,26,17,.7)}

.pm-hero:active,.pm-card:active,.pm-gold:active,.pm-tile:active{transform:scale(.988);filter:brightness(1.05)}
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
    <header class="pm-head"><h1>اختار طريقة اللعب</h1><button class="pm-back" id="bk" type="button">رجوع</button></header>
    <button class="pm-hero" id="mClub" type="button">
      <span class="pm-badge gold">تنافسي</span>
      <span class="pm-art">${PM_ART.stadium}</span>
      <span class="pm-txt"><b>ديفيجن</b><small>نافس وارتقِ في الترتيب</small></span>
    </button>
    <button class="pm-card" id="mQuick" type="button">
      <span class="pm-badge orange">سريع</span>
      <span class="pm-art">${PM_ART.ball}</span>
      <span class="pm-txt"><b>مباراة سريعة</b><small>ماتش واحد بتشكيلتك</small></span>
    </button>
    <button class="pm-gold" id="mLeague" type="button">
      <span class="pm-badge cream">جديد</span>
      <span class="pm-art">${PM_ART.shield}</span>
      <span class="pm-txt"><b>الدوري الخاص بي</b><small>دوريك بـ20 نادي</small></span>
    </button>
    <button class="pm-card" id="mSeason" type="button">
      <span class="pm-badge cream">جديد</span>
      <span class="pm-art">${PM_ART.calendar}</span>
      <span class="pm-txt"><b>الموسم</b><small>دُر موسم كامل بنادي حقيقي</small></span>
    </button>
    <div class="pm-row">
      <button class="pm-tile" id="mCoach" type="button">
        <span class="pm-art">${PM_ART.clipboard}</span>
        <b>وضع المدرب</b><small>خطط وأدر فريقك</small>
      </button>
      <button class="pm-tile" id="mDraft" type="button">
        <span class="pm-art">${PM_ART.cards}</span>
        <b>دريفت الكروت</b><small>كوّن تشكيلتك</small>
      </button>
    </div>
    <button class="pm-card" id="mInfo" type="button">
      <span class="pm-badge mint">جديد</span>
      <span class="pm-art">${PM_ART.quiz}</span>
      <span class="pm-txt"><b>تحديات</b><small>أسئلة وتحديات كورة</small></span>
    </button>
    <button class="pm-gold" id="mEvents" type="button">
      <span class="pm-badge cream">موسمي</span>
      <span class="pm-art">${PM_ART.trophy}</span>
      <span class="pm-txt"><b>الأحداث والبطولات</b><small>جوائز ومنافسات خاصة</small></span>
    </button>
  </main>`;
      $("bk").onclick = () => navBack(screenHome);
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
