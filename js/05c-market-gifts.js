/* ================= MARKET PACKS | js/05c-market-gifts.js ================= */
/* ================= حزم المراكز (جديد) ================= */
    /* 1) هدايا البداية: 4 خانات (حراسة/دفاع/وسط/هجوم). كل خانة بتتكشف بحظ عشوائي لفئة (ضعيفة/متوسطة/عالية/أسطورية)،
          وبعدين تفتح الحزمة وتطلع لاعبين المركز ده بعدد خانات التشكيلة (4-3-3 = حارس + 4 دفاع + 3 وسط + 3 هجوم).
       2) حزمة خانة بفلوس: لاعب واحد لمركز، فئته بالحظ. تشتغل حتى لو التشكيلة كاملة (اللاعب بيروح احتياطي أو تستبدل/تبيع).
       قاعدة السحب: كل لاعب بيظهر مرة واحدة (اللي معاك بأي نسخة بيطلع من السحب). */
    const SlotPacks = (function () {
    /* --- الإعدادات: عدّل الأرقام من هنا بس --- */
    /* حدود الفئات بالتقييم: منخفضة 80-83 · متوسطة 84-86 · عالية 87-90 · أسطورية 91 وأكتر (الرقم الحدودي بيروح للفئة الأعلى) */
    const SP_TIERS = {
      low:    { name: "منخفضة", min: 80, max: 84,  cls: "sp-low" },
      mid:    { name: "متوسطة", min: 84, max: 87,  cls: "sp-mid" },
      high:   { name: "عالية",  min: 87, max: 91,  cls: "sp-high" },
      legend: { name: "أسطورية", min: 91, max: 100, cls: "sp-legend" }
    };
    const SP_ORDER = ["low", "mid", "high", "legend"];
    /* نسب الحظ لفئة الحزمة */
    const STARTER_ODDS   = { low: 0.55, mid: 0.30, high: 0.12, legend: 0.03 };
    const SP_GROUPS = {
      G: { name: "حراسة المرمى", icon: "🧤" },
      D: { name: "الدفاع", icon: "🛡️" },
      M: { name: "الوسط", icon: "🎯" },
      F: { name: "الهجوم", icon: "⚽" }
    };
    const SP_GROUP_ORDER = ["G", "D", "M", "F"];
    /* حزم التقييم: قاعدة واحدة بس 70/30 — 70% من الشريحة اللي على اسم الباك،
       و30% من باقي الكروت (كل الأنواع، من غير أيقونات فوق 87). مفيش أي نسب تانية. */
    const PACK_ICON_MAX = 87;      /* أيقونة فوق 87 ممنوعة من الباكات */
    const PACK_RATING_CAP = 94;    /* أي كارت 94 أو أعلى ممنوع، حتى لو مش أيقونة (للمستقبل) */
    const PACK_MAIN_SHARE = 0.70;
    const RATING_PACKS = [
      { id: "r80", label: "80+", min: 80, max: 84, price: 125000 },
      { id: "r82", label: "82+", min: 82, max: 84, price: 140000 },
      { id: "r85", label: "85+", min: 85, max: 89, price: 285000 },
      { id: "r90", label: "90+", min: 90, max: 92, price: 1150000 },
      /* باك اليورو بيسحب تقييم 92 بس — 93+ طريقه الكوينز، فمفيش أيقونة 93 تطلع من طريق اليورو
         (قرار طارق، 17 ديسمبر 2026). */
      { id: "r92", label: "92+", min: 92, max: 92, price: 3000000 }
    ];
    /* وصف واحد مشترك تحت كل باك (قرار طارق، 14 ديسمبر 2026): من غير تفاصيل تقنية
       ومن غير نسب. بيتغيّر من هنا بس، وبيسري على باكات اليورو وباكات العملة مع بعض. */
    const PACK_DESC = "كارت واحد من أي مركز… جرب حظك";
    const STARTER_KEY = "gg_starter_gifts_v1";
    /* باكة الأسبوع المميزة: مجانية، بتتفتح لما اللاعب يخلص 7 أيام دخول ورا بعض.
       بتطلع لاعب واحد (أي مركز) من المدى ده. عدّل المدى من هنا بس. */
    const PREMIUM_PACK = { label: "87+", min: 87, max: 90 };
    /* ----------------------------------------- */

    const tierOf = rating => SP_ORDER.find(id => rating < SP_TIERS[id].max) || "legend";

    function rollTier(odds) {
      let roll = Math.random() * SP_ORDER.reduce((s, id) => s + odds[id], 0);
      for (const id of SP_ORDER) { roll -= odds[id]; if (roll <= 0) return id; }
      return "low";
    }

    /* حالة هدايا البداية: { G: {tier|null, opened}, ... } أو null */
    function loadGifts() {
      try {
        const saved = JSON.parse(localStorage.getItem(STARTER_KEY) || "null");
        if (saved && SP_GROUP_ORDER.every(g => saved[g] && typeof saved[g].opened === "boolean" &&
          (saved[g].tier === null || SP_TIERS[saved[g].tier]))) {
          /* ترقية الحفظ القديم: اللي كشف فئة أو فتح هدية قبل ميزة الاستلام يتحسب مستلمها */
          SP_GROUP_ORDER.forEach(g => { if (typeof saved[g].claimed !== "boolean") saved[g].claimed = saved[g].tier !== null || saved[g].opened; });
          return saved;
        }
      } catch (_) { }
      return null;
    }
    function saveGifts(state) {
      try {
        if (state) localStorage.setItem(STARTER_KEY, JSON.stringify(state)); else localStorage.removeItem(STARTER_KEY);
        return true;
      } catch (_) { toast("تعذر حفظ التقدم على هذا الجهاز"); return false; }
    }
    /* الخطة اللي بتتحسب عليها خانات الهدايا: خطة التشكيلة لو موجودة، وإلا 4-3-3 الافتراضية */
    const giftFormation = () => (guestProgress.club && guestProgress.club.formation) || DEFAULT_FORMATION;

    /* هدايا البداية بقت تظهر أول ما تفتح اللعبة، من غير أي شرط: مش لازم تختار تشكيلة
       ولا تكون التشكيلة فاضية. بتفضل محفوظة لحد ما تفتح الأربعة، ولو مسحت البيانات بترجع من الأول. */
    function giftState() {
      const club = guestProgress.club;
      const saved = loadGifts();
      const allOpened = !!saved && SP_GROUP_ORDER.every(g => saved[g].opened);
      if (saved && !(allOpened && !club)) return saved;
      const fresh = Object.fromEntries(SP_GROUP_ORDER.map(g => [g, { tier: null, opened: false, claimed: false }]));
      return saveGifts(fresh) ? fresh : null;
    }

    /* خانات الأساسي: كام فاضية وكام إجمالي لمركز (بتشتغل حتى قبل اختيار التشكيلة) */
    function slotCounts(group) {
      const club = guestProgress.club;
      const positions = formationSlots(giftFormation());
      const starters = (club && club.starters) || [];
      let total = 0, empty = 0;
      positions.forEach((pos, i) => { if (pos === group) { total++; if (!starters[i]) empty++; } });
      return { total, empty };
    }

    /* هدايا البداية دايمًا على قد 4-3-3: حارس + 4 دفاع + 3 وسط + 3 هجوم، والوسط لاعبين CM بس.
       لو تشكيلتك الحالية 4-3-3 بنحسب الخانات الفاضية بس، ولو تشكيلة تانية بنعطيك العدد الكامل (الزيادة تروح الاحتياطي أو أضافي). */
    const GIFT_FORMATION = "4-3-3";
    function giftSlotCounts(group) {
      const club = guestProgress.club;
      const positions = formationSlots(GIFT_FORMATION), roles = formationRoleSlots(GIFT_FORMATION);
      const starters = club && club.formation === GIFT_FORMATION ? (club.starters || []) : [];
      let total = 0, empty = 0;
      const emptyRoles = [];
      positions.forEach((pos, i) => { if (pos === group) { total++; if (!starters[i]) { empty++; emptyRoles.push(roles[i]); } } });
      /* بديل زيادة لكل مركز: الحساب الجديد بياخد 11 أساسي + 4 بدلاء (حارس/مدافع/وسط/مهاجم)
         من أول لحظة. قبل كده كان بياخد 11 بس، فكان بيتقفل على شاشة التأكيد
         («كمّل البدلاء الأربعة») ومش قادر يلعب أي مود. الخانة اللي معاه بالفعل مش بتتكرر. */
      const bench = (club && Array.isArray(club.bench)) ? club.bench : [];
      const benchMissing = BENCH_SLOT_POSITIONS.some((pos, i) => pos === group && !bench[i]) ? 1 : 0;
      return { total, empty, roles: emptyRoles, benchMissing };
    }

    const spOwned = player => clubHasOtherVersion(guestProgress.club, player, null);

    /* عدد الهدايا المستلمة اللي لسه ماتفتحتش (ده اللي بيوهّج زرار السوق وتاب الحزم).
       بيرجع 0 لو مفيش حفظ لسه، عشان التوهج مايظهرش إلا بعد الاستلام. */
    function pendingCount() {
      const state = loadGifts();
      return state ? SP_GROUP_ORDER.filter(g => state[g].claimed && !state[g].opened).length : 0;
    }

    /* دعم تدفق الاستلام القديم؛ التدفق الحالي بيفتح هدايا البداية من نافذة الهدايا */

    /* سحب n لاعبين من فئة ومركز؛ لو الفئة خلصت ننزل/نطلع لأقرب فئة. كل لاعب مرة واحدة */
    function drawFromTier(group, tierId, count, roles) {
      const picked = [], used = new Set();
      const start = SP_ORDER.indexOf(tierId);
      const order = SP_ORDER.slice().sort((a, b) => Math.abs(SP_ORDER.indexOf(a) - start) - Math.abs(SP_ORDER.indexOf(b) - start) ||
        SP_ORDER.indexOf(a) - SP_ORDER.indexOf(b));
      for (let i = 0; i < count; i++) {
        const role = roles && roles[i];
        for (const id of order) {
          const list = P.filter(player => player.p === group && (!role || playsRole(player, role)) && tierOf(player.r) === id &&
            !used.has(player.pid) && !spOwned(player));
          if (!list.length) continue;
          const player = list[Math.floor(Math.random() * list.length)];
          used.add(player.pid); picked.push(player);
          break;
        }
      }
      return picked;
    }

    function ensureStyle() {
      if (document.getElementById("gg-sp-style")) return;
      const style = document.createElement("style");
      style.id = "gg-sp-style";
      style.textContent = `
.sp-tabs{display:flex;gap:8px;margin:4px 0 12px}
.sp-tab{flex:1;padding:10px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;font:inherit;font-weight:700;cursor:pointer}
.sp-tab.active{background:linear-gradient(135deg,#f5c542,#d89b00);color:#1a1200;border-color:transparent}
.sp-sec{margin:14px 0 6px}
.sp-note{font-size:12px;opacity:.75;margin:2px 0 8px;line-height:1.6}
.sp-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.sp-tile{display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;text-align:center;padding:14px 8px;min-height:104px;border-radius:14px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;font:inherit;cursor:pointer}
.sp-tile:disabled{opacity:.45;cursor:default}
.sp-tile .sp-ic{font-size:26px}
.sp-tile small{font-size:11px;opacity:.85;line-height:1.5}
.sp-tile .sp-price{font-weight:800;color:#f5c542}
.sp-low{border-color:#8d99a6!important}.sp-mid{border-color:#4aa3ff!important;background:rgba(74,163,255,.12)!important}
.sp-high{border-color:#b56bff!important;background:rgba(181,107,255,.16)!important}
.sp-legend{border-color:#ffc83d!important;background:linear-gradient(135deg,rgba(255,200,61,.28),rgba(255,120,30,.2))!important;box-shadow:0 0 14px rgba(255,200,61,.45)}
.sp-done{opacity:.5}
.sp-locked{opacity:.55}
.sp-overlay{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:14px;overflow:auto}
.sp-box{width:100%;max-width:420px;max-height:96vh;overflow:auto;background:#10161f;border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:16px;text-align:center}
.sp-title{font-weight:800;font-size:17px;margin-bottom:10px}
.sp-flip{width:118px;margin:12px auto;perspective:760px}
.sp-flip .fc.back{width:100%;cursor:default;animation:sp-turn .9s ease-in both}
@keyframes sp-turn{from{transform:rotateY(0)}to{transform:rotateY(88deg)}}
.sp-in{animation:sp-in .3s ease-out both}
@keyframes sp-in{from{transform:perspective(760px) rotateY(-88deg);opacity:.3}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.sp-flip .fc.back,.sp-in{animation:none}}
.sp-cards{display:grid;gap:8px;justify-items:center;margin:8px 0}.sp-cards>*{width:100%;max-width:150px}.sp-cards.n1>*{max-width:200px}
.bag-list{display:flex;flex-direction:column;gap:22px;margin-top:6px}
.bag-card{position:relative;display:flex;flex-direction:row-reverse;align-items:center;gap:12px;min-height:122px;padding:14px 14px 34px;border-radius:18px;border:1px solid rgba(46,224,138,.4);background:linear-gradient(135deg,#6a2bff 0%,#1d0f4d 55%,#0a0716 100%)}
.bag-text{flex:1;min-width:0}
.bag-title{display:block;font-size:20px;font-weight:900;color:#fff;margin-bottom:4px}
.bag-desc{margin:0;font-size:12.5px;line-height:1.5;color:rgba(255,255,255,.7)}
.bag-note{display:block;margin-top:4px;font-size:11px;color:#f5c542}
.bag-art{flex:0 0 62px;width:62px;cursor:default}
.bag-art span{font-size:19px!important;line-height:1}
.bag-card .fc.back:active{transform:none;filter:none}
.bag-price{position:absolute;bottom:-16px;left:50%;transform:translateX(-50%);min-width:130px;padding:9px 18px;border-radius:999px;border:2px solid #2ee08a;background:linear-gradient(180deg,#14304a,#08121f);color:#fff;font:inherit;font-size:16px;font-weight:900;cursor:pointer;white-space:nowrap}
.bag-price:active{transform:translateX(-50%) scale(.97)}
.bag-price:disabled{opacity:.45;cursor:default}
.bag-price-points{border-color:#f5c451;background:linear-gradient(180deg,#3a2c0a,#1a1405);color:#ffe9a8;display:inline-flex;align-items:center;justify-content:center;gap:7px}
.bag-price-points img{width:16px;height:16px;flex:none;border-radius:50%}
.bag-points-note{margin:10px 2px 0;font-size:11px;line-height:1.7;color:var(--mu);text-align:center}

/* ===== كارت الباك بالعرض (خلفية ستاد من موكاب طارق، 14 ديسمبر 2026) ===== */
.pkb-wrap{display:block}
.pkb{position:relative;width:100%;aspect-ratio:2.32/1;border-radius:16px;overflow:hidden;isolation:isolate;
  border:1.5px solid var(--pkbc,#5ea8ff);
  box-shadow:0 0 0 1px var(--pkbglow,rgba(60,140,255,.3)),0 10px 22px rgba(0,0,0,.55),0 0 22px var(--pkbglow,rgba(60,140,255,.3))}
.pkb-tier-green{--pkbc:#2ee08a;--pkbglow:rgba(46,224,138,.42);--ltx:#e0fff2;--lbc:rgba(46,224,138,.85)}
.pkb-tier-gold{--pkbc:#f5c451;--pkbglow:rgba(245,196,81,.45);--ltx:#ffeeb8;--lbc:rgba(245,196,81,.85);--ink:#0d0d0d;--halo:rgba(255,255,255,.55)}
.pkb-tier-spark{--pkbc:#ffd479;--pkbglow:rgba(255,212,121,.55);--ltx:#fff0c6;--lbc:rgba(255,224,150,.95)}
.pkb-tier-blue{--pkbc:#63e3ff;--pkbglow:rgba(99,227,255,.45);--ltx:#dcf7ff;--lbc:rgba(150,235,255,.9)}
.pkb-tier-purple{--pkbc:#c07bff;--pkbglow:rgba(176,110,255,.45);--ltx:#f0e2ff;--lbc:rgba(200,150,255,.9)}
.pkb-tier-bronze{--pkbc:#c98a55;--pkbglow:rgba(201,138,85,.42);--ltx:#ffe6cf;--lbc:rgba(214,156,101,.9);--ink:#0d0d0d;--halo:rgba(255,255,255,.5)}
.pkb-tier-silver{--pkbc:#cfd8e3;--pkbglow:rgba(207,216,227,.42);--ltx:#f2f7fc;--lbc:rgba(222,232,242,.92);--ink:#0d0d0d;--halo:rgba(255,255,255,.5)}
.pkb-tier-special{--pkbc:#2fd6b0;--pkbglow:rgba(47,214,176,.45);--ltx:#d8fff4;--lbc:rgba(110,240,208,.9);--ink:#fff1e0;--halo:rgba(0,0,0,.7)}
.pkb-tier-legendary{--pkbc:#b47bff;--pkbglow:rgba(180,123,255,.48);--ltx:#f2e6ff;--lbc:rgba(198,152,255,.92);--ink:#f7d97a;--halo:rgba(0,0,0,.7)}
.pkb-tier-icon{--pkbc:#fff0bd;--pkbglow:rgba(255,240,190,.6);--ltx:#fffaea;--lbc:rgba(255,244,208,.98);--ink:#f7d97a;--halo:rgba(0,0,0,.7)}
.pkb-shot{position:absolute;inset:0;background-size:cover;background-position:center;background-repeat:no-repeat;filter:brightness(1.06) saturate(1.06) contrast(1.03)}
.pkb-scrim{position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(180deg,rgba(4,8,14,.52) 0%,rgba(4,8,14,.24) 38%,rgba(4,8,14,.32) 62%,rgba(4,8,14,.76) 100%)}
.pkb-art{position:absolute;right:14px;top:50%;width:88px;height:124px;z-index:2;transform:translateY(-50%)}
.pkb-art .pk{position:absolute;left:50%;top:50%;margin:0;transform:translate(-50%,-50%) scale(.72)}
.pkb-txt{position:absolute;top:11px;right:112px;left:14px;z-index:3;text-align:right}
.pkb-title{display:block;font-size:18px;font-weight:900;color:#fff;line-height:1.25;text-shadow:0 2px 8px rgba(0,0,0,.85)}
.pkb-desc{margin:3px 0 0;font-size:11px;line-height:1.5;color:rgba(255,255,255,.8);text-shadow:0 1px 6px rgba(0,0,0,.8)}
.pkb-price{position:absolute;left:47%;bottom:12px;transform:translateX(-50%);z-index:3;
  display:flex;align-items:center;justify-content:center;gap:8px;width:46%;
  padding:8px 16px;border-radius:999px;border:1.5px solid rgba(226,238,255,.8);
  background:linear-gradient(180deg,rgba(22,32,52,.94),rgba(6,10,20,.96));color:#fff;font:inherit;
  font-size:16px;font-weight:900;cursor:pointer;white-space:nowrap;
  box-shadow:0 5px 14px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.2)}
.pkb-price:active{transform:translateX(-50%) scale(.97)}
.pkb-price:disabled{opacity:.5;cursor:default}
.pkb-price img{width:17px;height:17px;flex:none;border-radius:50%}
.pkb-price .pkb-coin{font-size:15px}
.pkb-points .pkb-price{border-color:rgba(245,196,81,.85);background:linear-gradient(180deg,rgba(58,44,10,.95),rgba(20,15,4,.96));color:#ffe9a8}
.pkb-note{display:block;margin-top:6px;font-size:10.5px;color:#f5c542;text-align:center}
.bag-tail{height:64px}

/* ===== شكل الباك: أصول حقيقية من صور طارق (شرائح شفافة) ===== */
.pkc{position:relative;height:100%;width:auto;display:flex;align-items:flex-end;justify-content:center;container-type:inline-size}
.pkc-img{height:100%;width:auto;max-width:100%;display:block;object-fit:contain;filter:drop-shadow(0 8px 14px rgba(0,0,0,.6))}
/* التقييم: نفس بادج كارت اللاعب بالظبط — رقم كبير بلون الفئة، أعلى شمال، بدون أي بليتة.
   9.7% من الشمال، 10% من فوق، 14% من عرض الكارت، وزن 900، letter-spacing عادي. */
/* رقم الباك: بلاطة سودا في نص الدرع بالظبط والرقم دهبي فوقها.
   البلاطة ليها حد دهبي رفيع وظل غامق عشان تبان على الجولد والليجنداري كمان. */
.pkc-label{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:3;margin:0;
  padding:.16em .46em .1em;border:0;border-radius:.26em;
  background:linear-gradient(180deg,rgba(4,6,5,.9) 0%,rgba(10,13,11,.82) 100%);
  box-shadow:0 1px 3px rgba(0,0,0,.75),0 0 0 1.5px rgba(255,214,120,.55),inset 0 1px 0 rgba(255,226,150,.28);
  color:#ffd873;font-family:inherit;font-weight:900;font-size:17cqw;line-height:1;letter-spacing:-.01em;
  text-align:center;direction:ltr;unicode-bidi:isolate;white-space:nowrap;
  text-shadow:0 1px 2px rgba(0,0,0,.9)}
.pk{position:relative;flex:0 0 124px;width:124px;height:178px;isolation:isolate;cursor:default;margin:4px 2px 8px}
.pk.r-silver{--c1:#ffffff;--c2:#e2ebf5;--c2b:#c2d2e2;--c3:#8ea2b8;--c4:#5b6d82;--gl:rgba(186,214,246,.55);--ptx:#f2f8ff;--line:rgba(255,255,255,.92);--line2:rgba(60,80,105,.45)}
.pk.r-gold{--c1:#fffdf3;--c2:#ffe9a6;--c2b:#f6c851;--c3:#d59a1f;--c4:#8a5a0b;--gl:rgba(247,207,99,.62);--ptx:#fff3cf;--line:rgba(255,247,214,.95);--line2:rgba(120,78,6,.45)}
.pk.r-black{--c1:#6e6e78;--c2:#3a3a42;--c2b:#242429;--c3:#111114;--c4:#040406;--gl:rgba(245,196,81,.45);--ptx:#ffd479;--line:rgba(245,196,81,.85);--line2:rgba(245,196,81,.4)}
.pk.r-green{--c1:#f2fff9;--c2:#a9f5d5;--c2b:#5fe0ab;--c3:#1f9c6b;--c4:#0a5238;--gl:rgba(46,224,138,.6);--ptx:#eafff6;--line:rgba(255,255,255,.92);--line2:rgba(10,90,60,.45)}
.pk-glow{position:absolute;inset:-18px;border-radius:30px;z-index:0;filter:blur(15px);opacity:.9;background:radial-gradient(ellipse at 50% 54%,var(--gl) 0%,transparent 68%)}
.pk-floor{position:absolute;left:4px;right:4px;bottom:-9px;height:13px;border-radius:50%;z-index:0;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,.7),transparent 72%);filter:blur(3px)}
.pk-body{position:absolute;inset:0;z-index:1}
.pk-crest{position:absolute;left:50%;top:20px;transform:translateX(-50%);width:38px;height:38px;border-radius:11px;z-index:4;box-shadow:0 3px 9px rgba(0,0,0,.55),0 0 12px rgba(255,255,255,.22)}
.pk-plate{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);z-index:4;min-width:66px;padding:2px 11px 3px;border-radius:10px;background:linear-gradient(180deg,rgba(4,8,12,.78),rgba(4,8,12,.55));box-shadow:inset 0 0 0 1px rgba(255,255,255,.4),inset 0 1px 0 rgba(255,255,255,.25),0 3px 9px rgba(0,0,0,.5);color:var(--ptx);font-size:24px;font-weight:900;letter-spacing:.5px;text-align:center;line-height:1.2;text-shadow:0 1px 2px rgba(0,0,0,.6)}
.pk-tag{position:absolute;left:0;right:0;top:11px;z-index:4;text-align:center;font-size:6.5px;font-weight:900;letter-spacing:2.8px;color:var(--ptx);opacity:.72;text-shadow:0 1px 2px rgba(0,0,0,.5)}
.pk-mono{position:absolute;left:50%;top:54%;transform:translate(-50%,-50%);font-size:54px;font-weight:900;letter-spacing:1px;color:rgba(255,255,255,.15);text-shadow:0 1px 0 rgba(255,255,255,.32),0 -1px 0 rgba(0,0,0,.2);z-index:2;pointer-events:none}
.pk-crimp,.pk-clasp,.pk-window,.pk-shine,.pk-facet,.pk-peek{display:none}

/* --- a: فويل مقفول من فوق وتحت --- */
.pk-a .pk-body{border-radius:16px 16px 12px 12px;background:
  linear-gradient(103deg,transparent 28%,rgba(255,255,255,.9) 43%,rgba(255,255,255,.2) 49%,transparent 61%),
  linear-gradient(88deg,rgba(0,0,0,.34) 0 5%,rgba(255,255,255,.2) 11%,rgba(255,255,255,0) 27% 73%,rgba(0,0,0,.3) 96%),
  linear-gradient(170deg,var(--c1) 0%,var(--c2) 30%,var(--c2b) 50%,var(--c3) 78%,var(--c4) 100%);
  box-shadow:inset 0 0 0 1.5px var(--line),inset 0 0 26px rgba(255,255,255,.2),inset 0 -44px 48px rgba(0,0,0,.38),0 14px 26px rgba(0,0,0,.6)}
.pk-a .pk-body::before{content:"";position:absolute;inset:9px;border-radius:10px;border:1px solid var(--line2);z-index:2;pointer-events:none}
.pk-a .pk-crimp{display:block;position:absolute;left:0;right:0;height:12px;z-index:5;background:repeating-linear-gradient(90deg,rgba(255,255,255,.75) 0 1.5px,rgba(0,0,0,.28) 1.5px 3.5px)}
.pk-a .pk-crimp.top{top:0;border-radius:16px 16px 0 0;box-shadow:inset 0 -1.5px 0 rgba(0,0,0,.45)}
.pk-a .pk-crimp.bot{bottom:0;border-radius:0 0 12px 12px;box-shadow:inset 0 1.5px 0 rgba(0,0,0,.45)}
.pk-a .pk-shine{display:block;position:absolute;inset:12px 0 12px;z-index:1;background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 26%)}
.pk-a .pk-crest{top:24px}
.pk-a .pk-tag{top:66px;opacity:.5;letter-spacing:3px}
.pk-a .pk-plate{bottom:26px}
.pk-a .pk-mono{top:50%;font-size:58px}

/* --- b: بليستر بعلاقة وبويندو فيه كروت --- */
.pk-b .pk-body{border-radius:16px;background:linear-gradient(158deg,#fdfeff 0%,#d5e1ec 24%,#a7b8c9 52%,#7b8ea4 78%,#54677c 100%);box-shadow:inset 0 0 0 2px rgba(255,255,255,.95),inset 0 -22px 28px rgba(0,0,0,.28),0 14px 26px rgba(0,0,0,.6)}
.pk-b .pk-body::before{content:"";position:absolute;inset:8px;border-radius:11px;border:1px solid rgba(255,255,255,.75);z-index:1;pointer-events:none}
.pk-b .pk-body::after{content:"";position:absolute;z-index:1;inset:14px 13px 58px;border-radius:10px;background:radial-gradient(ellipse at 50% 22%,rgba(46,224,138,.24),rgba(3,12,8,.97) 68%);box-shadow:inset 0 0 0 1px rgba(255,255,255,.5),inset 0 14px 24px rgba(0,0,0,.75)}
.pk-b .pk-crimp{display:block;position:absolute;z-index:6;left:50%;top:6px;transform:translateX(-50%);width:24px;height:8px;border-radius:999px;background:#08111a;box-shadow:inset 0 1px 3px rgba(0,0,0,.95),0 1px 0 rgba(255,255,255,.6)}
.pk-b .pk-window{display:flex;position:absolute;z-index:3;left:0;right:0;top:44px;height:76px;justify-content:center;align-items:flex-start}
.pk-b .pk-window s{display:block;text-decoration:none;width:36px;height:52px;border-radius:5px;background:linear-gradient(158deg,#1f5537 0%,#0b2114 55%,#050f09 100%);border:1px solid rgba(245,196,81,.85);box-shadow:0 5px 12px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.25);position:relative;overflow:hidden}
.pk-b .pk-window s::before{content:"";position:absolute;inset:4px;border-radius:3px;border:1px solid rgba(46,224,138,.35);background:radial-gradient(circle at 50% 30%,rgba(46,224,138,.35),transparent 62%)}
.pk-b .pk-window s::after{content:"";position:absolute;left:-40%;top:0;width:40%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.4),transparent);transform:skewX(-12deg)}
.pk-b .pk-window s:nth-child(1){transform:rotate(-15deg) translateX(10px) translateY(6px)}
.pk-b .pk-window s:nth-child(2){transform:translateY(0);z-index:2}
.pk-b .pk-window s:nth-child(3){transform:rotate(15deg) translateX(-10px) translateY(6px)}
.pk-b .pk-shine{display:block;position:absolute;z-index:4;inset:14px 13px 58px;border-radius:10px;background:linear-gradient(118deg,rgba(255,255,255,.4) 0 16%,rgba(255,255,255,.06) 16.5% 30%,transparent 30.5%),linear-gradient(0deg,rgba(255,255,255,.12),transparent 40%);pointer-events:none}
.pk-b .pk-crest{top:20px;width:32px;height:32px;z-index:5}
.pk-b .pk-plate{z-index:6;bottom:20px}
.pk-b .pk-tag{top:auto;bottom:8px;z-index:6;color:#eafff3;opacity:.75}
.pk-b .pk-mono{display:none}

/* --- c: كريستال بقطع مائل وقفل دهب --- */
.pk-c .pk-body{clip-path:polygon(50% 0,95% 12%,95% 88%,50% 100%,5% 88%,5% 12%);background:linear-gradient(163deg,var(--c1) 0%,var(--c2) 30%,var(--c2b) 52%,var(--c3) 78%,var(--c4) 100%);box-shadow:0 14px 26px rgba(0,0,0,.6)}
.pk-c .pk-body::before{content:"";position:absolute;inset:0;background:
  linear-gradient(203deg,rgba(255,255,255,.7) 0 19%,rgba(255,255,255,0) 19.5%),
  linear-gradient(343deg,rgba(0,0,0,.42) 0 15%,rgba(0,0,0,0) 15.5%),
  linear-gradient(90deg,rgba(0,0,0,.24) 0 6%,rgba(0,0,0,0) 6.5% 93.5%,rgba(0,0,0,.24) 94%),
  linear-gradient(20deg,rgba(255,255,255,.2) 0 11%,rgba(255,255,255,0) 11.5%),
  linear-gradient(-20deg,rgba(255,255,255,.14) 0 9%,rgba(255,255,255,0) 9.5%)}
.pk-c .pk-body::after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 44%,rgba(255,255,255,.55),rgba(255,255,255,0) 56%)}
.pk-c .pk-facet{display:block;position:absolute;inset:0;z-index:2;clip-path:polygon(50% 0,95% 12%,95% 88%,50% 100%,5% 88%,5% 12%);box-shadow:inset 0 0 0 2px var(--line)}
.pk-c .pk-facet::before{content:"";position:absolute;left:50%;top:0;bottom:0;width:1px;background:linear-gradient(180deg,transparent,rgba(255,255,255,.45),transparent)}
.pk-c .pk-facet::after{content:"";position:absolute;inset:0;background:linear-gradient(28deg,transparent 48.6%,rgba(255,255,255,.32) 49.4% 50%,transparent 50.8%),linear-gradient(-28deg,transparent 48.6%,rgba(255,255,255,.32) 49.4% 50%,transparent 50.8%)}
.pk-c .pk-clasp{display:block;position:absolute;z-index:5;left:50%;top:-1px;transform:translateX(-50%);width:40px;height:18px;border-radius:7px;background:linear-gradient(180deg,#fffdf3,#f7cf63 46%,#8a5a0b);box-shadow:0 3px 10px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.9)}
.pk-c .pk-crest{top:28px;width:36px;height:36px}
.pk-c .pk-plate{bottom:32px;background:linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,.32));box-shadow:inset 0 0 0 1px rgba(255,255,255,.34)}
.pk-c .pk-tag{top:auto;bottom:18px}
.pk-c .pk-mono{top:52%;font-size:46px;color:rgba(255,255,255,.2)}

.rp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.rp-tile{display:flex;flex-direction:column;gap:5px;align-items:center;justify-content:center;text-align:center;aspect-ratio:.72;padding:8px 4px;border-radius:12px;border:2px solid #f5c542;background:linear-gradient(160deg,#2a3a54,#0d1522);color:inherit;font:inherit;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.4)}
.rp-tile:disabled{opacity:.45;cursor:default}
.rp-tile .rp-label{font-size:30px;font-weight:900;color:#fff;text-shadow:0 0 12px rgba(245,197,66,.6)}
.rp-tile .sp-price{font-size:12px}
.rp-tile small{font-size:10px;opacity:.8}
.rp-r82{border-color:#4aa3ff}.rp-r85{border-color:#b56bff}
.rp-r90{border-color:#ffc83d;box-shadow:0 0 14px rgba(255,200,61,.45)}
.rp-r92{border-color:#ff7a1e;background:linear-gradient(160deg,#4a2a14,#150d08);box-shadow:0 0 18px rgba(255,120,30,.6)}
.sp-tier-big{font-size:26px;font-weight:900;padding:18px;border-radius:14px;border:2px solid;margin:8px 0}
`;
      document.head.appendChild(style);
    }

    function overlay(inner) {
      ensureStyle();
      document.getElementById("sp-overlay")?.remove();
      const el = document.createElement("div");
      el.id = "sp-overlay"; el.className = "sp-overlay";
      el.innerHTML = `<div class="sp-box" role="dialog" aria-modal="true">${inner}</div>`;
      document.body.appendChild(el);
      return el;
    }

    /* مستطيل الكشف: ظهر كارت اللعبة نفسه (زي كروت الباكات في السوق والدريفت) بيتقلب
       ويبان اللي تحته. قبل كده كان مستطيل فاضي فيه «؟». */
    function revealCardHTML(face) {
      return `<div class="sp-flip"><div class="fc back" aria-hidden="true"><span dir="ltr">${face || "GG"}</span></div></div>`;
    }
    /* كشف الفئة (هدية البداية): كارت بيتقلب ويظهر الفئة */
    function showTierReveal(group, tierId, done, btnLabel) {
      const tier = SP_TIERS[tierId];
      const el = overlay(`<div class="sp-title">${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}</div>${revealCardHTML()}`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}</div>
          <div class="sp-in"><div class="sp-tier-big ${tier.cls}">${tier.name}</div></div>
          <button class="btn w" id="sp-ok">${btnLabel || "تمام"}</button>`;
        $("sp-ok").onclick = () => { el.remove(); done(); };
      }, 900);
    }

    /* كشف اللاعبين */
    /* opts.hideTier: العنوان من غير شريحة الفئة (قرار طارق، 17 ديسمبر 2026).
       opts.hideNote: من غير سطر تحت الكارت خالص. */
    function showPlayersReveal(title, tierId, players, note, done, backLabel, opts) {
      const o = opts || {};
      /* كشف الكارت الجديد (١٠ ثواني) لما يكون كارت واحد — باكات الشراء والهدايا.
         الكشف القديم بيفضل شغال لأي كشف فيه أكتر من كارت، ولو ملف الكشف مش متحمّل. */
      if (players && players.length === 1 && !o.legacyReveal && typeof window.ggCardReveal === "function") {
        if (typeof window.ggRevealUnlock === "function") window.ggRevealUnlock();
        window.ggCardReveal(players[0], { title: title, role: o.role })
          .then(() => { if (typeof done === "function") done(); });
        return;
      }
      const tier = SP_TIERS[tierId];
      const head = `<div class="sp-title">${title}${o.hideTier ? "" : ` · <span class="${tier.cls}" style="padding:2px 8px;border-radius:8px;border:1px solid">${tier.name}</span>`}</div>`;
      const el = overlay(`${head}${revealCardHTML(backLabel)}`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `${head}
          <div class="sp-in"><div class="sp-cards n${players.length}" style="grid-template-columns:repeat(${players.length === 1 ? 1 : players.length <= 4 ? 2 : 3},1fr)">${players.map(p => cardHTML(p, "pack-player-card")).join("")}</div></div>
          ${o.hideNote || !note ? "" : `<p class="sp-note">${note}</p>`}<button class="btn w" id="sp-ok">تم</button>`;
        $("sp-ok").onclick = () => { el.remove(); done(); };
      }, 900);
    }

    /* خانة أساسية فاضية في نفس مجموعة المركز: الدور الأساسي ← دور إضافي ← أي خانة في المجموعة */
    function groupStarterIndex(player, group) {
      const club = guestProgress.club;
      const positions = formationSlots(club.formation), roles = formationRoleSlots(club.formation);
      const free = positions.map((pos, i) => (pos === group && club.starters[i] === null) ? i : -1).filter(i => i !== -1);
      return free.find(i => roles[i] === player.role) ??
        free.find(i => playsRole(player, roles[i])) ?? (free.length ? free[0] : -1);
    }

    /* بيحط اللاعب في خانة مركزه بالظبط (عشان التشكيلة تكمل صح)؛ لو مفيش خانة فاضية: احتياطي، ولو مفيش: "full" */
    function addPlayersToClub(players, group) {
      const club = guestProgress.club;
      const statuses = [];
      for (const player of players) {
        if (clubHasOtherVersion(club, player, null)) { statuses.push("already-owned"); continue; }
        const ref = cardRef(player);
        const index = groupStarterIndex(player, group);
        if (index !== -1) {
          club.starters[index] = ref;
          club.assetCosts.players[ref] = 0;
          statuses.push("added");
          continue;
        }
        const reserve = BENCH_SLOT_POSITIONS.findIndex((pos, i) =>
          club.bench[i] === null && (pos === null || playsGroup(player, pos)));
        if (reserve === -1) {
          /* التشكيلة كاملة: اللاعب بيتحفظ في أضافي اللاعبين بدل ما يضيع */
          statuses.push(addToClubStore(player) ? "storage" : "full");
          continue;
        }
        club.bench[reserve] = ref;
        club.assetCosts.players[ref] = 0;
        showBench = true;
        statuses.push("bench");
      }
      return statuses;
    }

    /* --- هدايا البداية --- */
    /* لو فتحت هدية قبل ما تختار تشكيلة، بنجهز تشكيلة 4-3-3 مجانية عشان اللاعبين ينزلوا في خاناتهم */
    function ensureGiftClub() {
      if (guestProgress.club) return true;
      const previous = snapshotClubProgress();
      const formation = DEFAULT_FORMATION;
      guestProgress.club = {
        formation,
        confirmed: false,
        ownedFormations: [formation],
        starters: Array(11).fill(null),
        bench: Array(12).fill(null),
        coaches: [],
        coach: null,
        assetCosts: { players: {}, coaches: {}, formations: { [formation]: 0 } }
      };
      try {
        if (typeof starKeeperPendingPlayers !== "undefined" && Array.isArray(starKeeperPendingPlayers) && starKeeperPendingPlayers.length) {
          starKeeperPendingPlayers.slice().forEach(name => {
            const player = findPlayer(name);
            const slot = player && findPlayerSlot(player, null);
            if (!slot) return;
            guestProgress.club[slot.key][slot.index] = name;
            guestProgress.club.assetCosts.players[name] = 0;
            starKeeperPendingPlayers = starKeeperPendingPlayers.filter(pending => pending !== name);
          });
          if (typeof saveStarKeeperPlayerClaims === "function") saveStarKeeperPlayerClaims();
        }
      } catch (_) { }
      if (!commitClubProgress(previous)) return false;
      toast(`جهزتلك تشكيلة ${formation}`);
      return true;
    }

    function revealGift(group, after, btnLabel) {
      const done = typeof after === "function" ? after : screenMarket;
      const state = giftState();
      if (!state || !state[group].claimed || state[group].tier || state[group].opened) return;
      const tier = rollTier(STARTER_ODDS);
      state[group].tier = tier;
      if (!saveGifts(state)) { state[group].tier = null; return; }
      ggBell(`حزمة ${SP_GROUPS[group].name}: الفئة ${SP_TIERS[tier].name}`);
      showTierReveal(group, tier, done, btnLabel);
    }

    function openGift(group, after) {
      const done = typeof after === "function" ? after : screenMarket;
      const state = giftState();
      if (!state || !state[group].claimed || !state[group].tier || state[group].opened) return;
      if (!guestProgress.club && !ensureGiftClub()) return;
      const { empty, roles: giftRoles, benchMissing } = giftSlotCounts(group);
      const wanted = empty + benchMissing;
      /* الخانات كلها ممتلئة: الحزمة تفضل في الصندوق بفئتها المكشوفة لحد ما اللاعب يفضّي خانة،
         والتسلسل («استلام الكل») يكمّل اللي بعده بدل ما يقف هنا. */
      if (!wanted) {
        toast("خانات المركز ده كلها ممتلئة · الحزمة مستنياك في الصندوق");
        return done();
      }
      const tierId = state[group].tier;
      const players = drawFromTier(group, tierId, wanted, giftRoles);
      if (!players.length) {
        toast("مفيش لاعبين متاحين في الحزمة دي");
        return done();
      }
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      const statuses = addPlayersToClub(players, group);
      state[group].opened = true;
      const stateSaved = saveGifts(state);
      if (!stateSaved) {
        restoreClubProgress(previous);
        saveClubStore(previousStore);
        state[group].opened = false;
        return done();
      }
      if (!commitClubProgress(previous)) {
        saveClubStore(previousStore);
        state[group].opened = false;
        saveGifts(state);
        return done();
      }
      const stored = statuses.filter(s => s === "storage").length;
      ggBell(`اتفتحت حزمة ${SP_GROUPS[group].name} · ${players.length} لاعب انضموا${stored ? ` (${stored} في أضافي)` : ""}`);
      showPlayersReveal(`${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}`, tierId, players,
        stored ? `${stored} لاعب اتحفظوا في أضافي اللاعبين.`
          : statuses.every(s => s === "added") ? "كلهم اتضافوا لتشكيلتك مجانًا." : "اتضافوا لتشكيلتك مجانًا.", done);
    }

    /* --- نافذة الهدايا (علامة الهدية في هيدر الشاشة الرئيسية) --- */
    /* استلام هدية البداية يكشف فئتها ثم يفتحها ويضيف لاعبيها بنفس تدفق فتح الحزم */
    function claimAndReveal(group, after, btnLabel) {
      const done = typeof after === "function" ? after : screenHome;
      const state = giftState();
      if (!state || state[group].opened) return;
      if (!state[group].claimed) {
        state[group].claimed = true;
        if (!saveGifts(state)) return;
      }
      const openClaimedGift = () => openGift(group, done);
      if (state[group].tier) return openClaimedGift();
      revealGift(group, openClaimedGift, btnLabel);
    }

    /* شاشة تسليم هدية واحدة: بتتعرض لوحدها، ووقت "استلام الكل" بتتعرض بالترتيب ورا بعضها */
    function showDelivery(opts, done) {
      const el = overlay(`<div class="sp-title">${opts.icon} ${opts.title}</div>${revealCardHTML()}`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${opts.icon} ${opts.title}</div>
          <div class="sp-in"><div class="sp-tier-big">${opts.big}</div></div>
          ${opts.note ? `<p class="sp-note">${opts.note}</p>` : ""}
          <button class="btn w" id="sp-ok">${opts.btn || "تمام"}</button>`;
        $("sp-ok").onclick = () => { el.remove(); if (typeof done === "function") done(); };
      }, 700);
    }

    /* --- حزم التقييم --- */
    /* الممنوع من الباكات: أي أيقونة/أسطورة فوق 87 (طريقها السوق)، وأي كارت 94 أو أعلى. */
    const isPackExcluded = card => !!card && (
      card.r >= PACK_RATING_CAP ||
      (card.r > PACK_ICON_MAX && (card.isIcon === true || card.era === "L" || card.rarity === "legendary")));
    /* النسخ المكررة مسموحة، فالحوض مش بيقفل ومفيش فلتر "الكارت مش مملوك". */
    const packBandPool = band => P.filter(p => p.r >= band.min && p.r <= band.max && !isPackExcluded(p));
    /* 70/30 بس: الشريحة اللي على اسم الباك + باقي الكروت. لو حوض شريحة فضيت، نسبتها تروح للتانية. */
    function ratingPackBands(pack) {
      const mainPool = packBandPool({ min: pack.min, max: pack.max });
      const restPool = packBandPool({ min: 1, max: 99 })
        .filter(p => p.r < pack.min || p.r > pack.max);
      const bands = [
        { label: pack.min + "–" + pack.max, share: PACK_MAIN_SHARE, pool: mainPool },
        { label: "أي كارت تاني", share: 1 - PACK_MAIN_SHARE, pool: restPool }
      ];
      bands.forEach((band, index) => {
        if (band.pool.length) return;
        const other = bands[1 - index];
        if (other && other.pool.length) { other.share += band.share; band.share = 0; }
      });
      return bands.filter(band => band.share > 0 && band.pool.length);
    }
    function ratingPackPool(pack) {
      return ratingPackBands(pack).reduce((all, band) => all.concat(band.pool), []);
    }
    function ratingPackOddsText(pack) {
      return ratingPackBands(pack)
        .map(band => Math.round(band.share * 1000) / 10 + "% " + band.label)
        .join(" · ");
    }
    function drawRatingPackPlayer(pack) {
      const bands = ratingPackBands(pack);
      if (!bands.length) return null;
      const total = bands.reduce((sum, band) => sum + band.share, 0);
      let roll = Math.random() * total;
      for (const band of bands) {
        if (roll < band.share) return band.pool[Math.floor(Math.random() * band.pool.length)];
        roll -= band.share;
      }
      const last = bands[bands.length - 1];
      return last.pool[Math.floor(Math.random() * last.pool.length)];
    }
    function buyRatingPack(id) {
      const pack = RATING_PACKS.find(x => x.id === id);
      const club = guestProgress.club;
      if (!pack) return;
      if (!club) return toast("اختار تشكيلتك الأول");
      if (guestProgress.coins < pack.price) return toast("رصيد الكوينز غير كافٍ");
      const player = drawRatingPackPlayer(pack);
      if (!player) return toast("مفيش كروت متاحة في الحزمة دي");
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      ggCoinTag("spend", "pack_rating");
      guestProgress.coins -= pack.price;
      const status = addPlayersToClub([player], player.p)[0];
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      ggBell(`حزمة ${pack.label} · كسبت ${player.n} · تقييم ${player.r}`);
      /* رقمين واضحين: قيمة الكارت في السوق، وسعر التخلي الحقيقي (30٪) */
      const releasePrice = cardSalePrice(player);
      const addedNote = `اتضاف لخانة في التشكيلة · سعره في السوق ${formatCoins(playerMarketValue(player))} 🪙` +
        (releasePrice ? ` · بيتخلى عنه بـ ${formatCoins(releasePrice)} 🪙` : "");
      showPlayersReveal(`🃏 حزمة ${pack.label}`, tierOf(player.r), [player],
        status === "added" ? addedNote
          : status === "bench" ? "الأساسي ممتلئ في المركز ده، اتضاف للاحتياطي."
            : status === "storage" ? "تشكيلتك كاملة · اتحفظ في أضافي اللاعبين."
              : "تشكيلتك ممتلئة · اختار تستبدل لاعب أو تتخلى عن الجديد.",
        () => status === "full" ? openPackWinChoice({ player, allowLater: false, onDone: () => screenMarket() })
          : status === "storage" ? screenClubStore() : screenMarket(), pack.label);
    }

    /* هل الباكة دي فيها كارت يتسلّم دلوقتي؟ نفس فلتر مسار الفتح بالظبط.
       الباس بيسأل قبل ما يسجّل الاستلام، عشان اللاعب مايخسرش جايزة باك فاضي. */
    function canDeliverPack(pack) {
      return !!pack && P.some(p => p.r >= pack.min && p.r <= pack.max && !spOwned(p) && !packExcluded(pack, p));
    }

    /* استبعاد الكارت من الباك: القاعدة العامة (أيقونة فوق 87 ممنوعة + سقف 94+)
       ماعدا الباكات اللي طارق سمح فيها بالأيقونات (باك 93+، 17 ديسمبر 2026):
       ساعتها سقف 94+ هو اللي بيمنع بس. */
    function packExcluded(pack, card) {
      if (pack && pack.allowIcons) return !!card && card.r >= PACK_RATING_CAP;
      return isPackExcluded(card);
    }

    /* مسار واحد لفتح باكة بالنقاط: بيتنادى بالشراء (خصم) أو كجايزة جاهزة من الباس (من غير خصم).
       باكات أقل من 90 بتفضل باليورو في السوق. */
    function deliverPointsPack(pack, opts) {
      const free = !!(opts && opts.free);
      const done = opts && opts.done;
      const after = () => (typeof done === "function" ? done() : screenMarket());
      const club = guestProgress.club;
      if (!club) { toast("اختار تشكيلتك الأول"); return false; }
      const pool = P.filter(p => p.r >= pack.min && p.r <= pack.max && !spOwned(p) && !packExcluded(pack, p));
      if (!pool.length) { toast("مفيش كروت متاحة في الباكة دي"); return false; }
      const player = pool[Math.floor(Math.random() * pool.length)];
      if (!free) {
        if (!window.GGPoints) { toast("الرصيد مش متاح"); return false; }
        if (window.GGPoints.balance() < pack.cost) { toast("الرصيد مش كافي"); return false; }
        if (!window.GGPoints.spend(pack.cost, "pack_" + pack.id)) { toast("الرصيد مش كافي"); return false; }
      }
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      const status = addPlayersToClub([player], player.p)[0];
      if (!commitClubProgress(previous)) {
        saveClubStore(previousStore);
        if (!free) window.GGPoints.add(pack.cost, "refund_" + pack.id);
        return false;
      }
      ggBell(`باكة ${pack.label} · كسبت ${player.n} · تقييم ${player.r}`);
      /* العنوان «باكة 93+» بس، من غير شريحة الفئة ومن غير سطر البيانات تحت الكارت
         (قرار طارق، 17 ديسمبر 2026). رسايل الحالة اللي بتحتاج تصرّف بتفضل زي ما هي. */
      const title = free
        ? `🎁 باكة ${pack.label}`
        : `🃏 باكة ${pack.label} · ${pack.cost} ${(window.GG_CURRENCY || {}).unit || "GG Coins"}`;
      showPlayersReveal(title, tierOf(player.r), [player],
        status === "added" ? ""
          : status === "bench" ? "الأساسي ممتلئ في المركز ده، اتضاف للاحتياطي."
            : status === "storage" ? "تشكيلتك كاملة · اتحفظ في أضافي اللاعبين."
              : "تشكيلتك ممتلئة · اختار تستبدل لاعب أو تتخلى عن الجديد.",
        () => status === "full" ? openPackWinChoice({ player, allowLater: false, onDone: after })
          : status === "storage" ? screenClubStore() : after(), pack.label, { hideTier: true });
      return true;
    }
    function buyPointsPack(pack) { return deliverPointsPack(pack, {}); }
    /* جايزة باكة مجانية (الباس): نفس المسار بالظبط، من غير أي خصم. */
    function grantPack(pack, done) { return deliverPointsPack(pack, { free: true, done }); }

    /* التشكيلة ممتلئة وأضافي مليان كمان: نفس مسار "كسبت لاعب" الوحيد في js/05d-packs.js
       (استبدال بـ 30٪ أو تخلي عن اللاعب الفائز) عشان مفيش نسخة تالتة تختلف في السعر. */

    /* --- باكة الأسبوع المميزة --- */
    function premiumPackPool() {
      /* كل مسار بياخد كارت للباك بيعدي على isPackExcluded — من غير استثناء. */
      const allowed = p => !spOwned(p) && !isPackExcluded(p);
      const pool = P.filter(p => p.r >= PREMIUM_PACK.min && p.r <= PREMIUM_PACK.max && allowed(p));
      /* لو معاه كل اللي في المدى: بنوسّع لفوق بدل ما الباكت تبقى فاضية (بنفس الاستبعاد) */
      return pool.length ? pool : P.filter(p => p.r >= PREMIUM_PACK.min && allowed(p));
    }
    function openPremiumPack(done) {
      const club = guestProgress.club;
      if (!club) { toast("اختار تشكيلتك الأول"); return false; }
      const pool = premiumPackPool();
      if (!pool.length) { toast("جمعت كل اللاعبين، مفيش حد يطلع في الباكت"); return false; }
      const player = pool[Math.floor(Math.random() * pool.length)];
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      const status = addPlayersToClub([player], player.p)[0];
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return false; }
      ggBell(`باكة الأسبوع · كسبت ${player.n} · تقييم ${player.r}`);
      const releasePrice = cardSalePrice(player);
      const addedNote = `اتضاف لخانة في التشكيلة · سعره في السوق ${formatCoins(playerMarketValue(player))} 🪙` +
        (releasePrice ? ` · بيتخلى عنه بـ ${formatCoins(releasePrice)} 🪙` : "");
      showPlayersReveal(`🏅 باكة الأسبوع ${PREMIUM_PACK.label}`, tierOf(player.r), [player],
        status === "added" ? addedNote
          : status === "bench" ? "الأساسي ممتلئ في المركز ده، اتضاف للاحتياطي."
            : status === "storage" ? "تشكيلتك كاملة · اتحفظ في أضافي اللاعبين."
              : "تشكيلتك ممتلئة · اختار تستبدل لاعب أو تتخلى عن الجديد.",
        () => status === "full" ? openPackWinChoice({ player, allowLater: false, onDone: () => screenMarket() })
          : typeof done === "function" ? done() : screenHome(), PREMIUM_PACK.label);
      return true;
    }

    /* --- الواجهة --- */
    function render() {
      ensureStyle();
      const state = giftState();
      const unopenedGifts = state ? SP_GROUP_ORDER.filter(g => !state[g].opened) : [];
      let html = "";
      if (unopenedGifts.length) {
        html += `<div class="sp-sec"><div class="sec-title">🎁 هدايا البداية · ${unopenedGifts.length} حزم مجانية</div>
          <div class="sp-grid">${unopenedGifts.map(g => {
            const s = state[g], cfg = SP_GROUPS[g], { empty } = giftSlotCounts(g);
            if (!s.claimed) return `<button class="sp-tile sp-locked" disabled><span class="sp-ic">🎁</span><b>${cfg.name}</b><small>استلمها من علامة 🎁 في الرئيسية الأول</small></button>`;
            if (!s.tier) return `<button class="sp-tile" data-sp-reveal="${g}"><span class="sp-ic">🎁</span><b>${cfg.name}</b><small>اضغط لكشف الحزمة</small></button>`;
            return `<button class="sp-tile ${SP_TIERS[s.tier].cls}" data-sp-open="${g}" ${empty ? "" : "disabled"}><span class="sp-ic">${cfg.icon}</span><b>${cfg.name} · ${SP_TIERS[s.tier].name}</b><small>${empty ? `فتح الحزمة · ${empty} لاعب` : "الخانات ممتلئة"}</small></button>`;
          }).join("")}</div></div>`;
      }
      return html;
    }

    function renderBags() {
      ensureStyle();
      const club = guestProgress.club;
      return `<div class="sp-sec"><div class="sec-title">🃏 باكات التقييم</div>
        <div class="bag-list">${RATING_PACKS.map(pk => {
          const n = ratingPackPool(pk).length;
          const off = !club || guestProgress.coins < pk.price || !n;
          const note = !club ? "اختار تشكيلتك الأول" : !n ? "مفيش كروت متاحة" : guestProgress.coins < pk.price ? "رصيد غير كافٍ" : "";
          return `<div class="pkb-wrap">
            <div class="pkb ${PACK_STADIUM_TIER[pk.id] || "pkb-tier-bronze"}">
              <i class="pkb-shot" style="background-image:url(${PACK_STADIUM_ART[pk.id] || PACK_STADIUM_ART.r80})"></i>
              <i class="pkb-scrim"></i>
              <div class="pkb-txt"><b class="pkb-title">باك ${pk.label}</b><p class="pkb-desc">${PACK_DESC}</p></div>
              <div class="pkb-art">${packCard(pk)}</div>
              <button type="button" class="pkb-price" data-rp-buy="${pk.id}" ${off ? "disabled" : ""}><span class="pkb-coin" aria-hidden="true">🪙</span>${formatCoins(pk.price)}</button>
            </div>
            ${note ? `<small class="pkb-note">${note}</small>` : ""}
          </div>`;
        }).join("")}</div></div>` + pointsPacksSection() + `<div class="bag-tail"></div>`;
    }

    /* ===== عروض العملة: كارت لاعب بعينه، أو فتحات على باك معيّن =====
       الخصم من الرصيد بيحصل في js/05k-points.js (صاحب العملة)، وهنا بننفّذ الجايزة بس.
       لو التنفيذ فشل، الشاشة بترجّع النقاط. */
    /* باك عروض فيه كروت لاعبين بعينهم (أسماء من بيانات اللعبة). */
    function offerPlayerCards(names) {
      const wanted = Array.isArray(names) ? names : [names];
      const list = wanted.map(name => P.find(p => p.n === name)).filter(Boolean);
      if (!list.length) return { ok: false, why: "الكروت مش موجودة" };
      if (!guestProgress.club) return { ok: false, why: "اختار تشكيلتك الأول" };
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      const added = [];
      for (const player of list) {
        const status = addPlayersToClub([player], player.p)[0];
        if (status === "already-owned") continue;
        added.push(player);
      }
      if (!added.length) { saveClubStore(previousStore); return { ok: false, why: "الكروت دي معاك بالفعل" }; }
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return { ok: false, why: "مش قادر أحفظ التغيير" }; }
      showPlayersReveal("⭐ باك العروض", tierOf(added[0].r), added,
        "الكروت بقت في تشكيلتك أو في أضافي اللاعبين.", () => screenMarket(), "عرض");
      return { ok: true, count: added.length };
    }

    /* العروض على باكات الجواهر، فبنتسلم المدى والاسم من شاشة العملة بدل ما نربطها بباكات اليورو. */
    function offerPackOpenings(range, count) {
      const pack = range && Number.isFinite(range.min) && Number.isFinite(range.max) ? range : null;
      if (!pack) return { ok: false, why: "الباك مش موجود" };
      if (!guestProgress.club) return { ok: false, why: "اختار تشكيلتك الأول" };
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      const drawn = [];
      for (let i = 0; i < count; i += 1) {
        const pool = P.filter(p => p.r >= pack.min && p.r <= pack.max && !spOwned(p) && !isPackExcluded(p) && drawn.indexOf(p) === -1);
        if (!pool.length) break;
        const player = pool[Math.floor(Math.random() * pool.length)];
        drawn.push(player);
        addPlayersToClub([player], player.p);
      }
      if (!drawn.length) return { ok: false, why: "مفيش كروت متاحة" };
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return { ok: false, why: "مش قادر أحفظ التغيير" }; }
      showPlayersReveal(`🎁 عرض · باك ${pack.label}`, tierOf(drawn[0].r), drawn,
        `الكروت بقت في تشكيلتك أو في أضافي اللاعبين · ${drawn.length} من ${count}`, () => screenMarket(), pack.label);
      return { ok: true, count: drawn.length };
    }

    /* باكات العملة: مكانها هنا في تاب الباكات تحت باكات اليورو.
       القايمة نفسها جاية من js/05k-points.js (window.GGPointsPacks) عشان الأرقام في مكان واحد. */

    /* أشكال الباك: الشكل بيتحدد من localStorage وقت التجربة، وبعد اختيار طارق
       بيتثبّت على winner في PACK_ART_FINAL. */
    const PACK_ART_FINAL = null;                       /* a | b | c — بعد ما طارق يختار */
    const PACK_ART_LABEL = { g90: "90", g91: "91+", g93: "93+" };
    const PACK_ART_RARITY = { g90: "silver", g91: "gold", g93: "black" };
    /* خلفيات بانرات الباكات: صور الستاد مقصوصة من موكاب طارق (assets/pack-stadium) */
    const PACK_STADIUM_ART = { r80:"assets/pack-stadium/stadium-plain.webp", r82:"assets/pack-stadium/stadium-plain.webp", r85:"assets/pack-stadium/stadium-plain.webp",
      r90:"assets/pack-stadium/stadium-neon.webp", r92:"assets/pack-stadium/stadium-neon.webp",
      g90:"assets/pack-stadium/stadium-plain.webp", g91:"assets/pack-stadium/stadium-plain.webp", g93:"assets/pack-stadium/stadium-neon.webp" };
    const PACK_STADIUM_TIER = { r80:"pkb-tier-silver", r82:"pkb-tier-silver", r85:"pkb-tier-gold",
      r90:"pkb-tier-special", r92:"pkb-tier-legendary",
      g90:"pkb-tier-special", g91:"pkb-tier-legendary", g93:"pkb-tier-icon" };
    function packArtVariant() {
      if (PACK_ART_FINAL) return PACK_ART_FINAL;
      try { const v = localStorage.getItem("gg_pack_variant"); if (v === "a" || v === "b" || v === "c") return v; } catch (_) {}
      return "a";
    }
    function packArt(p) {
      const v = packArtVariant();
      const rar = PACK_ART_RARITY[p.id] || (String(p.id).charAt(0) === "r" ? "green" : "silver");
      const label = PACK_ART_LABEL[p.id] || p.label;
      return `<div class="pk pk-${v} r-${rar}" aria-hidden="true">
          <i class="pk-glow"></i>
          <i class="pk-floor"></i>
          <div class="pk-body">
            <i class="pk-shine"></i>
            <i class="pk-facet"></i>
            <i class="pk-crimp top"></i>
            <i class="pk-crimp"></i>
            <i class="pk-window"><s></s><s></s><s></s></i>
            <i class="pk-mono">GG</i>
            <img class="pk-crest" src="assets/icon-512.png" alt="">
            <i class="pk-clasp"></i>
            <b class="pk-plate">${label}</b>
            <i class="pk-tag">GG PACK</i>
            <i class="pk-crimp bot"></i>
          </div>
        </div>`;
    }

    /* كارت الباك: صورة الأصل الحقيقي من طارق (شفافة) + الرقم مطبوع عليها */
    /* دروع طارق الستة (14 ديسمبر 2026): برونز ← سيلفر ← جولد ← سبيشال ← ليجنداري ← أيقون.
       الباكات بتاخد الدرع حسب فئتها: 80+ و 82+ سيلفر · 85+ جولد · 90/90+ سبيشال ·
       91+/92+ ليجنداري · 93+ أيقون. البرونز لسه موجود كملف لكن مش مستخدم في الباكات. */
    const PACK_ART_ASSET = { r80:"assets/pack-art/pack-shield-silver.webp", r82:"assets/pack-art/pack-shield-silver.webp",
      r85:"assets/pack-art/pack-shield-gold.webp", r90:"assets/pack-art/pack-shield-special.webp", r92:"assets/pack-art/pack-shield-legendary.webp",
      g90:"assets/pack-art/pack-shield-special.webp", g91:"assets/pack-art/pack-shield-legendary.webp", g93:"assets/pack-art/pack-shield-icon.webp" };
    function packCard(p) {
      const src = PACK_ART_ASSET[p.id] || "assets/pack-art/pack-shield-silver.webp";
      const label = PACK_ART_LABEL[p.id] || p.label;
      const tier = (PACK_STADIUM_TIER[p.id] || "pkb-tier-bronze").replace("pkb-tier-", "");
      return `<div class="pkc" aria-hidden="true">
          <img class="pkc-img" src="${src}" alt="">
          <b class="pkc-label">${label}</b>
        </div>`;
    }

    function pointsPacksSection() {
      const src = window.GGPointsPacks;
      if (!src || !Array.isArray(src.list) || !src.list.length) return "";
      const money = window.GG_CURRENCY || {};
      const unit = money.unit || "GG Coins";
      const curName = money.name || "GG Coins";
      const bal = window.GGPoints ? window.GGPoints.balance() : 0;
      return `<div class="sp-sec"><div class="sec-title">💎 باكات ${curName}</div>
        <div class="bag-list">${src.list.map(p => {
          const can = bal >= p.cost;
          return `<div class="pkb-wrap">
            <div class="pkb pkb-points ${PACK_STADIUM_TIER[p.id] || "pkb-tier-gold"}">
              <i class="pkb-shot" style="background-image:url(${PACK_STADIUM_ART[p.id] || PACK_STADIUM_ART.g93})"></i>
              <i class="pkb-scrim"></i>
              <div class="pkb-txt"><b class="pkb-title">باك ${p.label}</b><p class="pkb-desc">${PACK_DESC}</p></div>
              <div class="pkb-art">${packCard(p)}</div>
              <button type="button" class="pkb-price" data-pp-buy="${p.id}" ${can ? "" : "disabled"}><img src="assets/home/gg-coin-96.png" alt="" aria-hidden="true">${formatCoins(p.cost)}</button>
            </div>
            ${can ? "" : `<small class="pkb-note">الرصيد مش كافي · <bdi dir="ltr">${bal} ${unit}</bdi></small>`}
          </div>`;
        }).join("")}</div></div>`;
    }

    function bind() {
      app.querySelectorAll("[data-sp-reveal]").forEach(b => b.onclick = () => {
        const group = b.dataset.spReveal;
        revealGift(group, () => openGift(group));
      });
      app.querySelectorAll("[data-sp-open]").forEach(b => b.onclick = () => openGift(b.dataset.spOpen));
      app.querySelectorAll("[data-rp-buy]").forEach(b => b.onclick = () => buyRatingPack(b.dataset.rpBuy));
      app.querySelectorAll("[data-pp-buy]").forEach(b => b.onclick = () => {
        const src = window.GGPointsPacks;
        const pack = src && Array.isArray(src.list) ? src.list.find(x => x.id === b.dataset.ppBuy) : null;
        if (!pack) return toast("الباكة مش متاحة دلوقتي");
        if (window.GGPoints && window.GGPoints.balance() < pack.cost) return toast("الرصيد مش كافي");
        buyPointsPack(pack);
      });
    }
    /* --- هدايا البداية على الشاشة الرئيسية ---
       الاستلام والكشف بقوا من علامة الهدية في الهيدر (وحدة الجرز والهدايا في آخر الملف).
       هنا بنحافظ بس على توهج زرار السوق وعدّاد الحزم المستلمة اللي لسه ماتفتحتش. */
    function ensureHomeGiftStyle() {
      if (document.getElementById("gg-home-gifts-style")) return;
      const style = document.createElement("style");
      style.id = "gg-home-gifts-style";
      style.textContent = `
.gift-claim-bar{border-color:rgba(245,197,66,.4);background:linear-gradient(160deg,rgba(245,197,66,.1),var(--card))}
.start-shortcut.gift-glow{border-color:rgba(245,197,66,.7);box-shadow:0 0 10px rgba(245,197,66,.5),0 0 22px rgba(245,197,66,.2);animation:gg-gift-glow 1.6s ease-in-out infinite}
.gift-count-badge{position:absolute;top:-7px;left:-7px;z-index:2;min-width:19px;height:19px;padding:0 5px;border-radius:999px;background:linear-gradient(135deg,#f5c542,#d89b00);color:#1a1200;font-size:11px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35)}
@keyframes gg-gift-glow{0%,100%{box-shadow:0 0 8px rgba(245,197,66,.35)}50%{box-shadow:0 0 16px rgba(245,197,66,.7),0 0 26px rgba(245,197,66,.28)}}
`;
      document.head.appendChild(style);
    }

    /* توهج زرار السوق في الشاشة الرئيسية + شارة بعدد الهدايا المستلمة اللي لسه ماتفتحتش */
    function glowHomeMarketButton(pending) {
      const btn = document.getElementById("home-market");
      if (!btn) return;
      btn.classList.toggle("gift-glow", pending > 0);
      btn.querySelector(".gift-count-badge")?.remove();
      if (pending > 0) {
        btn.style.position = "relative";
        btn.insertAdjacentHTML("beforeend", `<span class="gift-count-badge">${pending}</span>`);
      }
    }

    function mountHomeGifts() {
      const home = app.querySelector(".start-screen");
      if (!home) return;
      ensureHomeGiftStyle();
      const state = giftState();
      if (!state) return;
      const pending = SP_GROUP_ORDER.filter(g => state[g].claimed && !state[g].opened).length;
      glowHomeMarketButton(pending);
    }

    /* packCard كمان بره: الباس بيرسم نفس شكل الباك الحقيقي اللي في السوق (مصدر واحد للشكل والأصل).
       ensureStyle كمان: ستايل .pkc/.pkc-label متعرّف هنا، فأي شاشة بتعرض الباك لازم تتأكد إنه محمّل. */
    return { render, renderBags, bind, buyPointsPack, grantPack, packCard, ensureStyle, canDeliverPack, RATING_PACKS, offerPlayerCards, offerPackOpenings, PACK_DESC, mountHomeGifts, pendingCount, giftState, claimAndReveal, showDelivery, openPremiumPack, premiumReady: () => premiumPackPool().length, PREMIUM_PACK, SP_GROUP_ORDER, SP_GROUPS, SP_TIERS, _t: { add: addPlayersToClub, drawFromTier, tierOf, rollTier, giftState, slotCounts, STARTER_ODDS } };
    })();
    window.SlotPacks = SlotPacks;
