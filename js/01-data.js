/* ================= DATA ================= */
    /* A broken catalog used to leave a blank screen; show the reason instead. */
    function fatalStartup(message) {
      window.__GG_BOOT_ERROR = message;
      const target = document.getElementById("app");
      if (target) target.innerHTML = `<div class="rows"><div class="row"><span class="n">${message}</span></div></div>`;
      throw new Error(message);
    }
    if (!Array.isArray(window.GG_CUSTOM_PLAYERS) || !Array.isArray(window.GG_COACHES)) {
      fatalStartup("بيانات اللعبة الأساسية مش موجودة أو غير صالحة.");
    }
    const CUSTOM_POSITION_GROUP = {
      GK: "G", CB: "D", LB: "D", RB: "D",
      CDM: "M", CM: "M", CAM: "M", LM: "M", RM: "M",
      LW: "F", RW: "F", ST: "F"
    };
    /* كل اللاعبين من data/custom-players.js — ده المصدر الوحيد لبيانات اللاعبين. */
    const customPlayerRecords = window.GG_CUSTOM_PLAYERS;
    const playerCatalog = new Map();
    customPlayerRecords.forEach((player, index) => {
      const name = player && typeof player.n === "string" ? player.n.trim() : "";
      const role = player && typeof player.role === "string" ? player.role.toUpperCase() : "";
      const alt = player && Array.isArray(player.alt) ? player.alt.map(value =>
        typeof value === "string" ? value.toUpperCase() : "") : [];
      const art = player && typeof player.art === "string" ? player.art : "";
      const valid = !!name && name.length <= 32 && !!CUSTOM_POSITION_GROUP[role] &&
        Number.isInteger(player.r) && player.r >= 1 && player.r <= 99 &&
        Number.isSafeInteger(player.price) && player.price > 0 &&
        alt.every(value => !!CUSTOM_POSITION_GROUP[value] && value !== role) &&
        new Set(alt).size === alt.length &&
        /* الكارت الجديد بيترسم من الداتا، فمسموح اللاعب يبقى من غير ملف كارت قديم
           بشرط يكون له id ثابت (هوية الملكية) */
        /* الآرت بقى اختياري: الكارت بيترسم من الداتا، واللاعب اللي ملف آرته ناقص
           بيتعرض بصورته المقطوعة (وش الدرع) بدل ما يتشال من اللعبة خالص.
           لو فيه آرت لازم يكون مسار سليم جوه مجلد الكروت. */
        (!art || (art.startsWith("./assets/custom-cards/") && !art.includes("..") && /\.webp$/i.test(art)));
      if (!valid) {
        console.warn("Ignoring invalid custom player record:", index + 1);
        return;
      }
      const record = {
        ...player,
        n: name,
        p: CUSTOM_POSITION_GROUP[role],
        role,
        alt,
        nat: typeof player.nat === "string" ? player.nat : "Custom",
        club: typeof player.club === "string" ? player.club : "Custom",
        art,
        isCustom: true
      };
      /* المفتاح هو id الكارت (من اسم ملف الصورة) مش الاسم: نسختين لنفس اللاعب
         بيبقوا كرتين مختلفين بدل ما التانية تدوس على الأولى. لو مفيش صورة
         (مسار احتياطي مش بيوصل هنا لأن الصورة شرط في التحقق) الاسم هو المفتاح. */
      playerCatalog.set(cardIdFor(record), record);
    });
    const P = [...playerCatalog.values()].map(player => {
      const role = String(player.role || player.p || "").toUpperCase();
      return {
        n: player.n,
        id: player.id,
        p: String(player.p || "").toUpperCase(),
        role,
        alt: (Array.isArray(player.alt) ? player.alt : player.alt ? [player.alt] : [])
          .map(value => String(value).toUpperCase()).filter(value => value !== role),
        nat: player.nat,
        club: player.club,
        era: player.era,
        r: player.r,
        price: player.price,
        suggestedPrice: player.suggestedPrice,
        rarity: player.rarity,
        isIcon: player.isIcon,
        pop: Number.isFinite(player.pop) ? player.pop : undefined,
        art: player.art,
        stats: player.stats && typeof player.stats === "object" ? player.stats : null,
        statColor: typeof player.statColor === "string" ? player.statColor : "",
        isCustom: player.isCustom === true,
        noTop: player.noTop === true,
        /* الكروت الجديدة (إنييستا/تشافي/بوسكيتس) النص العلوي محروق في الصورة نفسها،
           ومالهاش وجود غير إنها محتوى الباك — مش بتتباع في السوق. */
        baked: player.baked === true,
        packOnly: player.packOnly === true,
        ar: typeof player.ar === "string" ? player.ar : "",
        person: typeof player.person === "string" ? player.person.trim().toLowerCase() : ""
      };
    });
    if (P.length === 0 || P.some(player => !Number.isInteger(player.r) || player.r < 1 || player.r > 99 || !player.p || !player.role)) {
      fatalStartup("بيانات اللاعبين غير مكتملة أو تقييماتهم غير صالحة.");
    }
    if (P.some(player => player.price === null &&
      (!Number.isSafeInteger(player.suggestedPrice) || player.suggestedPrice <= 0))) {
      fatalStartup("كل لاعب من غير سعر سوق لازم يكون له سعر مقترح.");
    }

    /* ===== نفس اللاعب بأي نسخة: كل النسخ ليها نفس personId =====
       لو الاسم مختلف (مثلا "LEO MESSI" و "Lionel Messi") الكود بيربطهم لو نفس اسم العيلة
       ونفس الجنسية وأول حرف من الاسم الأول واحد. ولو عايز تربط نسخ يدويًا حط في سجل اللاعب
       حقل "person" بنفس القيمة (مثلا person: "messi"). */
    const VERSION_WORDS = new Set(["st","cf","lw","rw","lm","rm","cm","cam","cdm","cb","lb","rb","gk","toty","tots","totw","icon","hero","base","rare","gold","legend","legendary","mvp","pro","fut","ucl","potm","sbc","captain","c"]);
    function nameParts(name) {
      const words = String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
        .replace(/\([^)]*\)/g, " ").split(/[^a-z\u0600-\u06ff]+/).filter(Boolean);
      while (words.length > 1 && VERSION_WORDS.has(words[words.length - 1])) words.pop();
      return { surname: words[words.length - 1] || "", first: words.length > 1 ? words[0] : "" };
    }
    const FIRST_NAME_ALIASES = { leo: "lionel", cris: "cristiano", cr: "cristiano", kun: "sergio", ney: "neymar", vini: "vinicius", mo: "mohamed", mohammed: "mohamed", mohammad: "mohamed", mohamad: "mohamed" };
    function firstNamesMatch(x, y) {
      x = FIRST_NAME_ALIASES[x] || x; y = FIRST_NAME_ALIASES[y] || y;
      if (x === y) return true;
      const [short, long] = x.length <= y.length ? [x, y] : [y, x];
      return short.length >= 4 && long.startsWith(short);
    }
    (function assignPersonIds() {
      const parent = P.map((_, i) => i);
      const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
      const union = (a, b) => { parent[find(a)] = find(b); };
      const parts = P.map(player => nameParts(player.n));
      const wild = player => !player.nat || String(player.nat).toLowerCase() === "custom";
      const byPerson = new Map();
      P.forEach((player, i) => {
        if (!player.person) return;
        if (byPerson.has(player.person)) union(i, byPerson.get(player.person)); else byPerson.set(player.person, i);
      });
      for (let i = 0; i < P.length; i++) {
        for (let j = i + 1; j < P.length; j++) {
          const a = parts[i], b = parts[j];
          if (!a.surname || a.surname !== b.surname) continue;
          /* لازم الاسم الأول يبقى موجود في الاتنين ومتقارب (نفسه، أو بداية الآخر، أو لقب معروف) */
          if (a.first && b.first) {
            if (!firstNamesMatch(a.first, b.first)) continue;
            if (P[i].nat !== P[j].nat && !wild(P[i]) && !wild(P[j])) continue;
          } else if (a.first || b.first) {
            /* اسم واحد بس (زي "Messi RW") مع اسم كامل: لازم نفس الجنسية ومكتوبة صراحة */
            if (P[i].nat !== P[j].nat || wild(P[i])) continue;
          } else continue;
          union(i, j);
        }
      }
      const rootName = new Map();
      P.forEach((player, i) => { const r = find(i); if (!rootName.has(r) || player.n < rootName.get(r)) rootName.set(r, player.n); });
      P.forEach((player, i) => { player.pid = "p:" + rootName.get(find(i)); });
    })();
    const PID_BY_NAME = new Map(P.map(player => [player.n, player.pid]));
    /* ref = id كارت أو اسم. الاسم المتكرر بيرجع لنفس اللاعب (نفس الـpid)،
       والـid بيرجع لصاحبه بالظبط مهما كان الاسم متكرر. */
    const pidOfName = ref => {
      const card = cardOf(ref);
      return (card && (card.person || card.pid)) || PID_BY_NAME.get(ref) || "n:" + ref;
    };
    const personUsed = (set, player) => !!player && !!set && (set.has(player.n) || set.has("#" + player.pid));
    function personMark(set, player) { if (set && player) { set.add(player.n); set.add("#" + player.pid); } return set; }

    /* ===== هوية الكارت (card id) =====
       الاسم بقى للعرض بس. كل كارت له id ثابت، والملكية (تشكيلة / أضافي / رستر / بطولات)
       بتتخزن بالـid مش بالاسم. الكارت اللي مفيش فيه id بياخده من ملف صورته
       (المسار مجمّد ومش بيتغير). */
    function cardIdFor(player) {
      const saved = player && typeof player.id === "string" ? player.id.trim() : "";
      if (saved) return saved;
      const art = player && typeof player.art === "string" ? player.art : "";
      const artSlug = art ? art.split("/").pop().replace(/\.(webp|png|jpe?g)$/i, "") : "";
      if (artSlug) return artSlug;
      return "c-" + String((player && player.n) || "").trim().toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06ff]+/g, "-").replace(/^-+|-+$/g, "");
    }
    P.forEach(player => {
      player.id = cardIdFor(player);
      player.person = player.person || player.pid;
    });
    const CARD_BY_ID = new Map();
    P.forEach(player => {
      /* id مكرر = كارت هيضيع من غير ما حد يحس، فبنقف هنا بدل ما نكمل */
      if (CARD_BY_ID.has(player.id)) fatalStartup("في كرتين بنفس الهوية: " + player.id);
      CARD_BY_ID.set(player.id, player);
    });
    /* الاسم بيتحل لكارت واحد: أول كارت بالاسم ده في الكتالوج. الاسم بقى ممكن
       يتكرر (نسخة الإضافي ونسخة الدهبي لنفس اللاعب)، والحفظة القديمة كان فيها
       الاسم لوحده، فبتتحل لنفس الكارت اللي كانت بتتحل له قبل ما الاسم يتكرر.
       أي حاجة بتفرّق بين النسختين لازم تمشي بالـid. */
    const CARD_ID_BY_NAME = new Map();
    const CARD_IDS_BY_NAME = new Map();
    P.forEach(player => {
      if (!CARD_ID_BY_NAME.has(player.n)) CARD_ID_BY_NAME.set(player.n, player.id);
      const ids = CARD_IDS_BY_NAME.get(player.n);
      if (ids) ids.push(player.id); else CARD_IDS_BY_NAME.set(player.n, [player.id]);
    });
    /* ref = id كارت (الشكل الجديد) أو اسم لاعب (حفظة قديمة). الاتنين بيرجعوا كارت. */
    function cardOf(ref) {
      if (typeof ref !== "string" || !ref) return null;
      const direct = CARD_BY_ID.get(ref);
      if (direct) return direct;
      const id = CARD_ID_BY_NAME.get(ref);
      return id ? CARD_BY_ID.get(id) || null : null;
    }
    const cardRef = card => (card && card.id) || null;
    /* مرجع محفوظ (اسم قديم أو id) → id كارت، أو "" لو مش معروف */
    /* كارت اتشال من الكاتالوج وبدلناه بكارت واحد: المرجع القديم بيتحوّل للكارت
       الباقي عشان ملكية اللاعب ما تضيعش. */
    const CARD_ID_ALIASES = {
      "custom-kylian-mbappe-n3jwym": "custom-kylian-mbapp-1li4fde"
    };
    function cardIdOfRef(ref) {
      if (typeof ref !== "string" || !ref) return "";
      if (CARD_ID_ALIASES[ref]) return CARD_ID_ALIASES[ref];
      if (CARD_BY_ID.has(ref)) return ref;
      const card = cardOf(ref);
      return card ? card.id : "";
    }
    function personOf(ref) {
      const card = typeof ref === "string" ? cardOf(ref) : ref;
      if (!card) return typeof ref === "string" ? "n:" + ref : "";
      return card.person || card.pid || "n:" + card.n;
    }
    /* التشكيلة (أساسي + احتياطي) فيها نسخة تانية لنفس اللاعب؟ ignoreRef = الكارت اللي بيتبدل.
       القيد على اللاعب (person) مش على الكارت: تملك كذا كارت له، بس واحد بس في التشكيلة. */
    function clubHasOtherVersion(club, player, ignoreRef) {
      if (!club || !player) return false;
      const person = personOf(player);
      return [...club.starters, ...club.bench].some(ref => {
        if (!ref || ref === ignoreRef) return false;
        return personOf(ref) === person;
      });
    }
    /* The catalog ships a tier per manager; the rating is the fallback. */
    const coachTierOf = coach => coach.tier === "legendary" || coach.tier === "regular" || coach.tier === "weak"
      ? coach.tier
      : coach.r >= 85 ? "legendary" : coach.r >= 79 ? "regular" : "weak";
    const COACHES = window.GG_COACHES.map(coach => ({
      id: coach.id,
      n: coach.n,
      tier: coachTierOf(coach),
      r: coach.r,
      quality: coach.quality,
      nation: coach.nat,
      league: coach.league,
      club: coach.club,
      price: coach.price,
      suggestedPrice: coach.suggestedPrice,
      /* ميزة المدرب الخاصة (زي مرونة أنشيلوتي التكتيكية) — الكارت والمحرك بيقروا منها */
      ability: coach.ability || null
    }));
    if (COACHES.length < 40) fatalStartup("بيانات المدربين غير مكتملة.");
    if (COACHES.some(coach => coach.price === null &&
      (!Number.isSafeInteger(coach.suggestedPrice) || coach.suggestedPrice <= 0))) {
      fatalStartup("كل مدرب من غير سعر سوق لازم يكون له سعر مقترح.");
    }

    /* ================= أسعار الكروت: المصدر الوحيد =================
       سعر أي كارت بيتحسب من تقييمه ومركزه وندره وشعبيته، مش رقم مكتوب بالإيد في الداتا.
       أي كارت جديد يدخل data/custom-players.js بياخد سعره لوحده من غير ما حد يلمسه.
       سعر اللاعب = أساس(التقييم) × الشعبية × المركز × مضاعف الأيقونة × السبشيال
       وسعر المدرب = أساس المدرب(التقييم) × معامل الأسطورة.
       كل الأرقام اللي تحت هي اللي اتفقنا عليها، وبتتظبط من هنا بس. */
    const PRICE_ANCHORS = {
      88: 290000, 89: 780000, 90: 1050000, 91: 1350000, 92: 1650000,
      93: 1950000, 94: 2050000, 95: 2150000, 96: 2200000, 97: 2250000, 98: 2300000
    };
    const PRICE_LOW_STEP = 1.13;      /* تحت 88: +13% لكل نقطة */
    const PRICE_TOP_STEP = 1.02;      /* فوق 98 */
    const PRICE_POSITION = { GK: 0.92, CB: 0.96, LB: 0.96, RB: 0.96, CDM: 1, CM: 1, LM: 1, RM: 1, CAM: 1.08, LW: 1.08, RW: 1.08, ST: 1.08 };
    const PRICE_POPULARITY_DEFAULT = 50;   /* الشعبية 0–100؛ لحد ما حقل الشعبية يدخل الداتا كله 50 */
    /* الشعبية 50 = محايد (×1.00)، 100 = ×1.25، 0 = ×0.75. الأساس مرفوع بـ1.10
       عشان الكارت اللي شغال بالافتراضي 50 يفضل بنفس السعر اللي اتفقنا عليه بالظبط. */
    const PRICE_POPULARITY_NEUTRAL = 1.10;
    const popularityFactor = pop => 1 + (pop - 50) / 100 * 0.5;
    const PRICE_SPECIAL_MULT = 1.10;
    const PRICE_ICON_BASE = 1.40;     /* مضاعف الأيقونة فوق 87 */
    const PRICE_ICON_STEP = 0.025;    /* +2.5% لكل نقطة فوق 87 */
    const PRICE_BIG_CLUBS = new Set([
      "Real Madrid", "Barcelona", "Manchester City", "Liverpool", "Bayern Munich",
      "Paris Saint-Germain", "Manchester United", "Arsenal", "Chelsea",
      "Juventus", "AC Milan", "Inter Milan"
    ]);
    /* المدرب: 80 ألف × 1.22^(التقييم−80) لحد 87، وبعدها نقاط مثبتة (سقف المدرب الكبير)،
       ومعامل الأسطورة 2.5 للستة الكبار. المدرب 90 = لاعب 90 بالظبط. */
    const COACH_PRICE_BASE = 80000, COACH_PRICE_STEP = 1.22, COACH_LEGEND_MULT = 2.5;
    const COACH_PRICE_ANCHORS = { 88: 550000, 89: 800000, 90: 1200000, 91: 1420000, 92: 1690000, 93: 2000000 };
    /* الستة الكبار بالاسم الكامل بالظبط (مش بحث بالجزء، عشان "Davide Ancelotti" ميبقاش أسطورة). */
    const COACH_LEGEND_NAMES = new Set([
      "pep guardiola", "zinedine zidane", "johan cruyff", "carlo ancelotti",
      "arsene wenger", "alex ferguson", "jurgen klopp"
    ]);
    const normalizeName = text => String(text || "").normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

    const isLegendCard = card => !!card &&
      (card.isIcon === true || card.era === "L" || card.rarity === "legendary");
    const roundCardPrice = value => {
      if (!Number.isFinite(value) || value <= 0) return 0;
      if (value >= 1000000) return Math.round(value / 50000) * 50000;
      if (value >= 100000) return Math.round(value / 5000) * 5000;
      if (value >= 10000) return Math.round(value / 1000) * 1000;
      return Math.max(500, Math.round(value / 500) * 500);
    };
    const basePlayerPrice = rating => {
      const r = Math.max(1, Math.min(120, Math.round(Number(rating) || 0)));
      if (PRICE_ANCHORS[r]) return PRICE_ANCHORS[r];
      if (r < 88) return PRICE_ANCHORS[88] * Math.pow(PRICE_LOW_STEP, r - 88);
      return PRICE_ANCHORS[98] * Math.pow(PRICE_TOP_STEP, r - 98);
    };
    const cardPopularity = card => {
      let pop = card && Number.isFinite(card.pop) ? card.pop : PRICE_POPULARITY_DEFAULT;
      if (card && card.rarity === "legendary") pop += 35;
      if (card && card.rarity === "special") pop += 20;
      if (card && PRICE_BIG_CLUBS.has(String(card.club || ""))) pop += 8;
      return Math.max(0, Math.min(100, pop));
    };
    const cardPriceFor = card => {
      if (!card) return 0;
      const rating = Math.round(Number(card.r) || 0);
      const role = String(card.role || card.p || "").toUpperCase();
      const legend = isLegendCard(card);
      let value = basePlayerPrice(rating) * PRICE_POPULARITY_NEUTRAL * popularityFactor(cardPopularity(card));
      value *= PRICE_POSITION[role] || 1;
      if (legend && rating > 87) value *= PRICE_ICON_BASE + PRICE_ICON_STEP * (rating - 87);
      else if (card.rarity === "special") value *= PRICE_SPECIAL_MULT;
      return roundCardPrice(value);
    };
    const coachBasePrice = rating => {
      if (COACH_PRICE_ANCHORS[rating]) return COACH_PRICE_ANCHORS[rating];
      if (rating < 88) return COACH_PRICE_BASE * Math.pow(COACH_PRICE_STEP, rating - 80);
      return COACH_PRICE_ANCHORS[93] * Math.pow(1.05, rating - 93);
    };
    const coachPriceFor = coach => {
      if (!coach) return 0;
      const rating = Math.max(60, Math.min(99, Math.round(Number(coach.r) || 0)));
      let value = coachBasePrice(rating);
      if (COACH_LEGEND_NAMES.has(normalizeName(coach.n))) value *= COACH_LEGEND_MULT;
      return roundCardPrice(value);
    };
    /* السعر بيتكتب على الكروت والمدربين مرة واحدة وقت التحميل، فكل الشاشات
       (السوق، تريد، التخلي 30%، الباكات، المدربين) بتقرا نفس الرقم من غير تعديل فيها. */
    P.forEach(player => { player.price = cardPriceFor(player); });
    COACHES.forEach(coach => { coach.price = coachPriceFor(coach); });
    /* كروت باكات الهدايا (packs/gg-packs.js) بتتحمّل قبل الملف ده، فبتتسعّر هنا
       بنفس المعادلة — مفيش كارت في اللعبة بسعر من بره المعادلة. */
    if (window.GG_PACKS) {
      Object.keys(window.GG_PACKS).forEach(id => {
        const pack = window.GG_PACKS[id];
        (pack && Array.isArray(pack.players) ? pack.players : []).forEach(player => {
          const price = cardPriceFor(player);
          if (Number.isSafeInteger(price) && price > 0) player.price = price;
        });
      });
    }
    window.ggCardPriceFor = cardPriceFor;
    window.ggCoachPriceFor = coachPriceFor;
    const COACH_TIER = {
      legendary: { name: "أسطوري", color: "var(--gold)" },
      regular: { name: "عادي", color: "var(--ac)" },
      weak: { name: "ضعيف", color: "var(--bad)" }
    };
    /* An 80-rated manager is the neutral benchmark; the catalog spans 75-90, so the
       squad power swings between -3% and +6%. */
    const COACH_NEUTRAL_RATING = 80;
    const COACH_RATING_WEIGHT = 0.003;
    const coachMultiplier = coach => 1 + (coach.r - COACH_NEUTRAL_RATING) * COACH_RATING_WEIGHT;
    const coachAdjustedPower = (base, coach) => Math.min(99, Math.max(1, Math.round(base * coachMultiplier(coach))));
    function mkCoachPool() {
      const pool = [
        shuffle(COACHES.filter(c => c.tier === "legendary"))[0],
        shuffle(COACHES.filter(c => c.tier === "regular"))[0],
        shuffle(COACHES.filter(c => c.tier === "weak"))[0]
      ].filter(Boolean);
      shuffle(COACHES).forEach(coach => {
        if (pool.length < 4 && !pool.some(existing => existing.n === coach.n)) pool.push(coach);
      });
      return shuffle(pool);
    }
    const FORMATIONS = [
      { id: "3-4-1-2", name: "صانع خلف مهاجمين", lines: [["F", 2], ["M", 1], ["M", 4], ["D", 3], ["G", 1]] },
      { id: "3-4-2-1", name: "ثلاثي خلف المهاجم", lines: [["F", 1], ["M", 2], ["M", 4], ["D", 3], ["G", 1]] },
      { id: "3-4-3", name: "ضغط هجومي", lines: [["F", 3], ["M", 4], ["D", 3], ["G", 1]] },
      { id: "3-1-4-2", name: "وسط مزدوج وارتكاز", lines: [["F", 2], ["M", 4], ["M", 1], ["D", 3], ["G", 1]] },
      { id: "4-1-2-1-2", name: "معين واسع", lines: [["F", 2], ["M", 1], ["M", 2], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-1-2-1-2 (2)", name: "معين ضيق", lines: [["F", 2], ["M", 1], ["M", 2], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-1-3-2", name: "ارتكاز وثلاثي وسط", lines: [["F", 2], ["M", 3], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-1-4-1", name: "ارتكاز وأجنحة", lines: [["F", 1], ["M", 4], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-2-1-3", name: "صانع وثلاثي هجوم", lines: [["F", 3], ["M", 1], ["M", 2], ["D", 4], ["G", 1]] },
      { id: "4-2-2-2", name: "ثنائي ارتكاز وثنائي صناعة", lines: [["F", 2], ["M", 2], ["M", 2], ["D", 4], ["G", 1]] },
      { id: "4-2-3-1", name: "وسط وصانع لعب", lines: [["F", 1], ["M", 3], ["M", 2], ["D", 4], ["G", 1]] },
      { id: "4-2-3-1 (2)", name: "أجنحة وصانع", lines: [["F", 1], ["M", 3], ["M", 2], ["D", 4], ["G", 1]] },
      { id: "4-2-4", name: "هجوم مفتوح", lines: [["F", 4], ["M", 2], ["D", 4], ["G", 1]] },
      { id: "4-3-1-2", name: "صانع خلف مهاجمين", lines: [["F", 2], ["M", 1], ["M", 2], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-3-2-1", name: "شجرة كريسماس", lines: [["F", 1], ["M", 2], ["M", 3], ["D", 4], ["G", 1]] },
      { id: "4-3-3", name: "هجوم متوازن", lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] },
      { id: "4-1-2-3", name: "وسطين ومحور ارتكاز", lines: [["F", 3], ["M", 2], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-3-3 (3)", name: "وسط وثنائي ارتكاز", lines: [["F", 3], ["M", 1], ["M", 2], ["D", 4], ["G", 1]] },
      { id: "4-3-3 (4)", name: "صانع لعب بين وسطين", lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] },
      { id: "4-3-3 DM", name: "ارتكاز في وسط الصف", lines: [["F", 3], ["M", 3], ["D", 4], ["G", 1]] },
      { id: "4-3-3 AM", name: "صانع متقدم ووسطين", lines: [["F", 3], ["M", 1], ["M", 2], ["D", 4], ["G", 1]] },
      { id: "4-3-3 CAM2", name: "جناحين وصانعين", lines: [["F", 3], ["M", 2], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-3-3 CDM2", name: "جناحين وارتكازين", lines: [["F", 3], ["M", 2], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-4-1-1", name: "مهاجم وخلفه صانع", lines: [["F", 1], ["M", 1], ["M", 4], ["D", 4], ["G", 1]] },
      { id: "4-4-2", name: "توازن كلاسيكي", lines: [["F", 2], ["M", 4], ["D", 4], ["G", 1]] },
      { id: "4-4-2 (2)", name: "ثنائي ارتكاز", lines: [["F", 2], ["M", 4], ["D", 4], ["G", 1]] },
      { id: "4-5-1", name: "أجنحة وصانعين وارتكاز", lines: [["F", 1], ["M", 4], ["M", 1], ["D", 4], ["G", 1]] },
      { id: "4-5-1 (2)", name: "خمسة وسط في صف", lines: [["F", 1], ["M", 5], ["D", 4], ["G", 1]] },
      { id: "5-2-1-2", name: "خمسة خلفيين وصانع", lines: [["F", 2], ["M", 1], ["M", 2], ["D", 5], ["G", 1]] },
      { id: "5-2-3", name: "دفاع بخمسة وهجوم ثلاثي", lines: [["F", 3], ["M", 2], ["D", 5], ["G", 1]] },
      { id: "5-3-2", name: "دفاع وهجمات مرتدة", lines: [["F", 2], ["M", 2], ["M", 1], ["D", 5], ["G", 1]] },
      { id: "5-4-1", name: "دفاع محكم", lines: [["F", 1], ["M", 4], ["D", 5], ["G", 1]] }
    ];
    /* جدول الإحداثيات المعتمد: [x, y] نسب من عرض الملعب وطوله (y من الهجوم للدفاع).
       الترتيب زي formationSlots: الحارس، الدفاع، الوسط، الهجوم.
       اللي مش موجود في الجدول بيتـرسم بالطريقة القديمة زي ما هو. */
    const FORMATION_COORDS = {
      "3-1-4-2": [[50, 87.75], [19.28, 69.13], [50, 69.13], [80.72, 69.13], [15.03, 40.59], [38.34, 40.59], [61.66, 40.59], [84.97, 40.59], [50, 54.5], [29.5, 25.15], [70.5, 25.15]],
      "4-3-3": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [19.24, 46.38], [50, 46.38], [80.76, 46.38], [15.03, 28.69], [50, 26.62], [84.97, 28.69]],
      "4-2-3-1": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [15.03, 38.5], [50, 38.5], [84.97, 38.5], [38.3, 52.5], [61.7, 52.5], [50, 25.15]],
      "3-4-1-2": [[50, 87.75], [19.28, 69.13], [50, 69.13], [80.72, 69.13], [50, 40], [15.03, 52.5], [38.34, 52.5], [61.66, 52.5], [84.97, 52.5], [29.5, 25.15], [70.5, 25.15]],
      "3-4-2-1": [[50, 87.75], [19.28, 69.13], [50, 69.13], [80.72, 69.13], [38.3, 40], [61.7, 40], [15.03, 52.5], [38.34, 52.5], [61.66, 52.5], [84.97, 52.5], [50, 25.15]],
      "4-1-2-1-2": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [50, 40], [15.03, 46.25], [84.97, 46.25], [50, 52.5], [29.5, 25.15], [70.5, 25.15]],
      "4-1-2-1-2 (2)": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [50, 40], [29.5, 46.25], [70.5, 46.25], [50, 52.5], [29.5, 25.15], [70.5, 25.15]],
      "4-1-3-2": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [15.03, 40], [50, 40], [84.97, 40], [50, 52.5], [29.5, 25.15], [70.5, 25.15]],
      "4-1-4-1": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [15.03, 40], [38.34, 40], [61.66, 40], [84.97, 40], [50, 52.5], [50, 25.15]],
      "4-2-1-3": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [50, 40], [38.3, 52.5], [61.7, 52.5], [15.03, 28.69], [50, 26.62], [84.97, 28.69]],
      "4-2-2-2": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [38.3, 40], [61.7, 40], [38.3, 52.5], [61.7, 52.5], [29.5, 25.15], [70.5, 25.15]],
      "4-2-3-1 (2)": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [15.03, 40], [50, 40], [84.97, 40], [38.3, 52.5], [61.7, 52.5], [50, 25.15]],
      "4-3-1-2": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [50, 40], [29.5, 46.25], [70.5, 46.25], [50, 52.5], [29.5, 25.15], [70.5, 25.15]],
      "4-3-2-1": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [38.3, 40], [61.7, 40], [19.24, 52.5], [50, 52.5], [80.76, 52.5], [50, 25.15]],
      "4-1-2-3": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [38.3, 40], [61.7, 40], [50, 52.5], [15.03, 28.69], [50, 26.62], [84.97, 28.69]],
      "4-3-3 (3)": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [50, 40], [38.3, 52.5], [61.7, 52.5], [15.03, 28.69], [50, 26.62], [84.97, 28.69]],
      "4-3-3 AM": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [50, 40], [38.3, 52.5], [61.7, 52.5], [15.03, 28.69], [50, 26.62], [84.97, 28.69]],
      "4-4-1-1": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [50, 40], [15.03, 52.5], [38.34, 52.5], [61.66, 52.5], [84.97, 52.5], [50, 25.15]],
      "4-5-1": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [15.03, 40], [38.34, 40], [61.66, 40], [84.97, 40], [50, 52.5], [50, 25.15]],
      "4-3-3 CAM2": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [38.3, 40], [61.7, 40], [50, 54.5], [15.03, 28.69], [50, 26.62], [84.97, 28.69]],
      "4-3-3 CDM2": [[50, 87.75], [15.03, 65.68], [38.34, 69.13], [61.66, 69.13], [84.97, 65.68], [38.3, 54.5], [61.7, 54.5], [50, 40], [15.03, 28.69], [50, 26.62], [84.97, 28.69]]
    };
    const coordThumbDots = coords => coords.map(([x, y]) => {
      const ty = 2 + (y / 100) * 60;
      const left = 20 - 18 * (ty - 2) / 60;
      const tx = left + (x / 100) * (100 - 2 * left);
      return `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="2.7"/>`;
    }).join("");
    /* Mini pitch with dots for the formation picker screens */
    const formationThumbHTML = formation => {
      const coords = FORMATION_COORDS[formation.id];
      if (coords) {
        return `<svg class="formation-thumb" viewBox="0 0 100 64" aria-hidden="true"><polygon class="tp" points="20,2 80,2 98,62 2,62"/><path class="tl" d="M50 2V62M12 32H88M38 62V54H62V62M42 12H58"/><circle class="tc" cx="50" cy="32" r="8"/>${coordThumbDots(coords)}</svg>`;
      }
      const rows = formation.lines.length;
      const slots = formationSlots(formation.id);
      const roles = formationRoleSlots(formation.id);
      const offsets = {
        G: 0,
        D: 1,
        M: 1 + slots.filter(position => position === "D").length,
        F: 1 + slots.filter(position => position === "D").length + slots.filter(position => position === "M").length
      };
      const used = { G: 0, D: 0, M: 0, F: 0 };
      const dots = formation.lines.map(([position, count], row) => {
        const start = offsets[position] + used[position];
        used[position] += count;
        const lineRoles = roles.slice(start, start + count);
        const leftRoles = ["LB", "LM", "LW", "LWB"];
        const rightRoles = ["RB", "RM", "RW", "RWB"];
        const innerRoles = lineRoles.filter(role => !leftRoles.includes(role) && !rightRoles.includes(role));
        const innerXs = position === "M" && innerRoles.length === 3 && innerRoles.every(role => role === "CAM")
          ? [20, 50, 80]
          : innerRoles.length === 1 ? [50]
            : innerRoles.length === 2 ? [38, 62]
              : innerRoles.length === 3 ? [28, 50, 72]
                : innerRoles.length === 4 ? [18, 39, 61, 82]
                  : innerRoles.map((_, index) => 12 + (76 * (index + 1)) / (innerRoles.length + 1));
        let innerIndex = 0;
        const baseY = 9 + row * (50 / Math.max(rows - 1, 1));
        return lineRoles.map(role => {
          const depth = role === "CAM" ? -3
            : role === "CDM" ? 3
              : role === "LW" || role === "RW" ? 2
                : role === "LB" || role === "RB" ? -2
                  : 0;
          const y = baseY + depth;
          const leftEdge = 20 - 18 * (y - 2) / 60;
          const x = leftRoles.includes(role) ? leftEdge + 5
            : rightRoles.includes(role) ? 95 - leftEdge
              : Math.min(95 - leftEdge, Math.max(leftEdge + 5, innerXs[innerIndex++]));
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.7"/>`;
        }).join("");
      }).join("");
      return `<svg class="formation-thumb" viewBox="0 0 100 64" aria-hidden="true"><polygon class="tp" points="20,2 80,2 98,62 2,62"/><path class="tl" d="M50 2V62M12 32H88M38 62V54H62V62M42 12H58"/><circle class="tc" cx="50" cy="32" r="8"/>${dots}</svg>`;
    };
    const DEFAULT_FORMATION = "4-3-3";
    let selectedFormation = DEFAULT_FORMATION;
    let opponentFormation = DEFAULT_FORMATION;
    /* خطة اتغيّر اسمها وباقية هي هي: «4-3-3 (2)» بقت «4-1-2-3» (نفس المراكز والرسمة).
       بنحوّل الاسم القديم في formationById عشان أي تشكيلة أو موسم محفوظ بالاسم القديم
       يفضل على نفس الخطة بدل ما يرجع للخطة الافتراضية. */
    const FORMATION_RENAMED = { "4-3-3 (2)": "4-1-2-3" };
    const formationById = id => {
      const key = FORMATION_RENAMED[id] || id;
      return FORMATIONS.find(f => f.id === key) || FORMATIONS.find(f => f.id === DEFAULT_FORMATION);
    };
    const PLAYER_BY_NAME = new Map(P.map(player => [player.n, player]));
    const COACH_BY_NAME = new Map(COACHES.map(coach => [coach.n, coach]));
    const formationSlots = id => {
      const counts = { G: 0, D: 0, M: 0, F: 0 };
      formationById(id).lines.forEach(([pos, count]) => { counts[pos] += count });
      return ["G", ...Array(counts.D).fill("D"), ...Array(counts.M).fill("M"), ...Array(counts.F).fill("F")];
    };
    const FORMATION_ROLE_LINES = {
      "3-4-1-2": { D: ["CB", "CB", "CB"], M: ["CAM", "LM", "CM", "CM", "RM"], F: ["ST", "ST"] },
      "3-4-2-1": { D: ["CB", "CB", "CB"], M: ["CAM", "CAM", "LM", "CM", "CM", "RM"], F: ["ST"] },
      "3-4-3": { D: ["CB", "CB", "CB"], M: ["LM", "CM", "CM", "RM"], F: ["LW", "ST", "RW"] },
      "3-1-4-2": { D: ["CB", "CB", "CB"], M: ["LM", "CM", "CM", "RM", "CDM"], F: ["ST", "ST"] },
      "4-1-2-1-2": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "LM", "RM", "CDM"], F: ["ST", "ST"] },
      "4-1-2-1-2 (2)": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "CM", "CM", "CDM"], F: ["ST", "ST"] },
      "4-1-3-2": { D: ["LB", "CB", "CB", "RB"], M: ["LM", "CM", "RM", "CDM"], F: ["ST", "ST"] },
      "4-1-4-1": { D: ["LB", "CB", "CB", "RB"], M: ["LM", "CM", "CM", "RM", "CDM"], F: ["ST"] },
      "4-2-1-3": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "CDM", "CDM"], F: ["LW", "ST", "RW"] },
      "4-2-2-2": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "CAM", "CDM", "CDM"], F: ["ST", "ST"] },
      "4-2-3-1": { D: ["LB", "CB", "CB", "RB"], M: ["LM", "CAM", "RM", "CDM", "CDM"], F: ["ST"] },
      "4-2-3-1 (2)": { D: ["LB", "CB", "CB", "RB"], M: ["LM", "CAM", "RM", "CDM", "CDM"], F: ["ST"] },
      "4-2-4": { D: ["LB", "CB", "CB", "RB"], M: ["CM", "CM"], F: ["LW", "ST", "ST", "RW"] },
      "4-3-1-2": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "CM", "CM", "CM"], F: ["ST", "ST"] },
      "4-3-2-1": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "CAM", "CM", "CM", "CM"], F: ["ST"] },
      "4-3-3": { D: ["LB", "CB", "CB", "RB"], M: ["CM", "CM", "CM"], F: ["LW", "ST", "RW"] },
      "4-1-2-3": { D: ["LB", "CB", "CB", "RB"], M: ["CM", "CM", "CDM"], F: ["LW", "ST", "RW"] },
      "4-3-3 (3)": { D: ["LB", "CB", "CB", "RB"], M: ["CM", "CDM", "CDM"], F: ["LW", "ST", "RW"] },
      "4-3-3 (4)": { D: ["LB", "CB", "CB", "RB"], M: ["CM", "CAM", "CM"], F: ["LW", "ST", "RW"] },
      "4-3-3 DM": { D: ["LB", "CB", "CB", "RB"], M: ["CM", "CDM", "CM"], F: ["LW", "ST", "RW"] },
      "4-3-3 CAM2": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "CAM", "CM"], F: ["LW", "ST", "RW"] },
      "4-3-3 CDM2": { D: ["LB", "CB", "CB", "RB"], M: ["CDM", "CDM", "CM"], F: ["LW", "ST", "RW"] },
      "4-3-3 AM": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "CM", "CM"], F: ["LW", "ST", "RW"] },
      "4-4-1-1": { D: ["LB", "CB", "CB", "RB"], M: ["CAM", "LM", "CM", "CM", "RM"], F: ["ST"] },
      "4-4-2": { D: ["LB", "CB", "CB", "RB"], M: ["LM", "CM", "CM", "RM"], F: ["ST", "ST"] },
      "4-4-2 (2)": { D: ["LB", "CB", "CB", "RB"], M: ["LM", "CDM", "CDM", "RM"], F: ["ST", "ST"] },
      "4-5-1": { D: ["LB", "CB", "CB", "RB"], M: ["LM", "CAM", "CAM", "RM", "CM"], F: ["ST"] },
      "4-5-1 (2)": { D: ["LB", "CB", "CB", "RB"], M: ["LM", "CM", "CM", "CM", "RM"], F: ["ST"] },
      "5-2-1-2": { D: ["LB", "CB", "CB", "CB", "RB"], M: ["CAM", "CM", "CM"], F: ["ST", "ST"] },
      "5-2-3": { D: ["LB", "CB", "CB", "CB", "RB"], M: ["CM", "CM"], F: ["LW", "ST", "RW"] },
      "5-3-2": { D: ["LB", "CB", "CB", "CB", "RB"], M: ["CM", "CM", "CDM"], F: ["ST", "ST"] },
      "5-4-1": { D: ["LB", "CB", "CB", "CB", "RB"], M: ["LM", "CM", "CM", "RM"], F: ["ST"] }
    };
    const POSITION_GROUP = {
      GK: "G", CB: "D", LB: "D", RB: "D",
      CDM: "M", CM: "M", CAM: "M", LM: "M", RM: "M",
      LW: "F", RW: "F", ST: "F"
    };
    const formationRoleSlots = id => {
      const roles = FORMATION_ROLE_LINES[formationById(id).id];
      return ["GK", ...roles.D, ...roles.M, ...roles.F];
    };
    const lineupBaseRating = (team, formationId) => {
      const players = Array.isArray(team) ? team : [];
      if (players.length !== 11 || players.some(player => !player)) return null;
      const roles = formationRoleSlots(formationId);
      const slots = formationSlots(formationId);
      const values = players.map((player, index) => {
        const role = roles[index];
        if (!role) return player.r;
        /* المراكز البديلة للكارت تتحسب زي المركز الأساسي: من غير خصم. */
        if (playsRole(player, role)) return player.r;
        if (playsGroup(player, POSITION_GROUP[role] || slots[index])) return player.r - 5;
        return player.r - 8;
      });
      return Math.round(values.reduce((sum, rating) => sum + rating, 0) / 11);
    };
    /* تقييم اللاعب الفعلي في مركز معيّن — نفس حساب تقييم الفريق بالظبط. */
    const slotEffectiveRating = (player, role, group) => {
      if (!player) return null;
      if (!role) return player.r;
      if (player.role === role) return player.r;
      if (playsRole(player, role)) return player.r;
      if (playsGroup(player, POSITION_GROUP[role] || group)) return player.r - 5;
      return player.r - 8;
    };
    /* اللاعب في مركزه الأساسي ولا مركز بديل ولا نفس الخط ولا خارج مركزه. */
    const slotRoleState = (player, role) => {
      if (!player || !role) return "";
      if (player.role === role) return "main";
      if (playsRole(player, role)) return "alt";
      return playsGroup(player, POSITION_GROUP[role]) ? "group" : "out";
    };
    /* Main role + optional extra roles ("alt" in custom-players.js). */
    const playerRoles = player => [player.role, ...(player.alt || [])];
    const playsRole = (player, role) => playerRoles(player).includes(role);
    const playerGroups = player => [...new Set(playerRoles(player).map(role => POSITION_GROUP[role]).filter(Boolean))];
    const playsGroup = (player, group) => !!group && playerGroups(player).includes(group);
    const alignTeamToFormation = (team, id) => {
      const roles = formationRoleSlots(id), groups = formationSlots(id), remaining = team.filter(Boolean);
      return roles.map((role, index) => {
        let playerIndex = remaining.findIndex(player => player.role === role);
        if (playerIndex < 0) playerIndex = remaining.findIndex(player => playsRole(player, role));
        if (playerIndex < 0) playerIndex = remaining.findIndex(player => playsGroup(player, groups[index]));
        return playerIndex < 0 ? null : remaining.splice(playerIndex, 1)[0];
      });
    };
    const POS_NAME = {
      G: "حارس مرمى", D: "مدافع", M: "لاعب وسط", F: "مهاجم",
      GK: "حارس مرمى", CB: "قلب دفاع", LB: "ظهير أيسر", RB: "ظهير أيمن",
      CDM: "وسط دفاعي", CM: "وسط", CAM: "وسط هجومي", LM: "وسط أيسر", RM: "وسط أيمن",
      LW: "جناح أيسر", RW: "جناح أيمن", ST: "مهاجم"
    };
    const POS_SHORT = {
      G: "GK", D: "DF", M: "MF", F: "FW",
      GK: "GK", CB: "CB", LB: "LB", RB: "RB",
      CDM: "CDM", CM: "CM", CAM: "CAM", LM: "LM", RM: "RM",
      LW: "LW", RW: "RW", ST: "ST"
    };
    const MATCH_REWARDS = { win: 20000, draw: 10000, loss: 5000 };
    /* Offline matches pay less than online matches, with a small loss reward. */
    const OFFLINE_MATCH_REWARDS = { win: 10000, draw: 5000, loss: 2500 };
    /* Results use an explicit win/draw/loss distribution. Equal teams start at a 45% draw chance;
       rating differences favor the stronger side while keeping upsets possible. */
    const MATCH_BASE_EXPECTED_GOALS = 1.25;
    const STARTING_COINS = 9000000;
    const FORMATION_PRICE = 100000;
    const SALE_PRICE_PERCENT = 30;
    /* تريد: عمولة 5٪ على البائع، وسعر العرض لازم يبقى قريب من قيمة الكارت
       (من 50٪ لـ150٪ من سعره). الأرقام دي مش بتظهر في الواجهة. */
    const TRADE_FEE_PERCENT = 5;
    const TRADE_BAND_MIN_PERCENT = 50;
    const TRADE_BAND_MAX_PERCENT = 150;
    const COMPUTER_DIFFICULTIES = [
      { id: "easy", name: "سهل", min: 80, max: 84, target: 82, coachTarget: 72 },
      { id: "normal", name: "متوسط", min: 85, max: 91, target: 88, coachTarget: 85 },
      { id: "hard", name: "صعب", min: 92, max: 98, target: 94, coachTarget: 92 }
    ];
    /* ===== عملة الشاشة: مكان واحد للتبديل =====
       symbol العلامة، position قبل الرقم ولا بعده، decimals كام خانة عشرية.
       عايز العملة تتغير في اللعبة كلها؟ غيّر السطرين دول وبس. */
    const GG_MONEY = { symbol: "€", position: "before", decimals: 0, name: "يورو" };
    const formatMoney = (amount, opts) => {
      const n = Number(amount) || 0;
      const txt = n.toLocaleString("en-US", { minimumFractionDigits: GG_MONEY.decimals, maximumFractionDigits: GG_MONEY.decimals });
      if (opts && opts.bare) return txt;   /* الرقم بس — للشاشات اللي بترسم أيقونة العملة بنفسها */
      return GG_MONEY.position === "before" ? GG_MONEY.symbol + txt : txt + " " + GG_MONEY.symbol;
    };
    const formatCoins = amount => amount.toLocaleString("en-US");
    const cardSalePrice = card => Number.isSafeInteger(card.price) && card.price > 0
      ? Math.floor(card.price * SALE_PRICE_PERCENT / 100)
      : null;
    const tradeBand = card => {
      const price = card && Number.isSafeInteger(card.price) && card.price > 0 ? card.price : null;
      if (!price) return null;
      return {
        min: Math.max(1, Math.floor(price * TRADE_BAND_MIN_PERCENT / 100)),
        max: Math.max(1, Math.floor(price * TRADE_BAND_MAX_PERCENT / 100))
      };
    };
    const tradePriceAllowed = (card, price) => {
      const band = tradeBand(card);
      return !!band && Number.isSafeInteger(price) && price >= band.min && price <= band.max;
    };
    const coachPrice = coach => coach.price;
    const BENCH_SLOT_POSITIONS = ["G", "D", "M", "F", ...Array(8).fill(null)];
