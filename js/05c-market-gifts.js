/* ================= MARKET PACKS | js/05c-market-gifts.js ================= */
/* ================= حزم المراكز (جديد) ================= */
    /* 1) هدايا البداية: 4 خانات (حراسة/دفاع/وسط/هجوم). كل خانة بتتكشف بحظ عشوائي لفئة (ضعيفة/متوسطة/عالية/أسطورية)،
          وبعدين تفتح الحزمة وتطلع لاعبين المركز ده بعدد خانات التشكيلة (4-3-3 = حارس + 4 دفاع + 3 وسط + 3 هجوم).
       2) حزمة خانة بفلوس: لاعب واحد لمركز، فئته بالحظ. تشتغل حتى لو التشكيلة كاملة (اللاعب بيروح احتياطي أو تستبدل/تبيع).
       قاعدة السحب: كل لاعب بيظهر مرة واحدة (اللي معاك بأي نسخة بيطلع من السحب). */
    const SlotPacks = (function () {
    /* --- الإعدادات: عدّل الأرقام من هنا بس --- */
    const SLOT_PACK_PRICE = 1200000;           /* سعر حزمة الخانة الواحدة */
    /* حدود الفئات بالتقييم: منخفضة 80-83 · متوسطة 84-86 · عالية 87-90 · أسطورية 91 وأكتر (الرقم الحدودي بيروح للفئة الأعلى) */
    const SP_TIERS = {
      low:    { name: "منخفضة", min: 0,  max: 84,  cls: "sp-low" },
      mid:    { name: "متوسطة", min: 84, max: 87,  cls: "sp-mid" },
      high:   { name: "عالية",  min: 87, max: 91,  cls: "sp-high" },
      legend: { name: "أسطورية", min: 91, max: 100, cls: "sp-legend" }
    };
    const SP_ORDER = ["low", "mid", "high", "legend"];
    /* نسب الحظ لفئة الحزمة */
    const STARTER_ODDS   = { low: 0.55, mid: 0.30, high: 0.12, legend: 0.03 };
    const SLOT_PACK_ODDS = { low: 0.40, mid: 0.40, high: 0.17, legend: 0.03 };
    const SP_GROUPS = {
      G: { name: "حراسة المرمى", icon: "🧤" },
      D: { name: "الدفاع", icon: "🛡️" },
      M: { name: "الوسط", icon: "🎯" },
      F: { name: "الهجوم", icon: "⚽" }
    };
    const SP_GROUP_ORDER = ["G", "D", "M", "F"];
    /* حزم التقييم: كارت مقلوب عليه التقييم، بتطلع لاعب عشوائي (أي مركز) في المدى ده. عدّل الأسعار والمدى من هنا */
    const RATING_PACKS = [
      { id: "r80", label: "80+", min: 80, max: 82, price: 50000 },
      { id: "r82", label: "82+", min: 82, max: 85, price: 150000 },
      { id: "r85", label: "85+", min: 85, max: 88, price: 500000 },
      { id: "r90", label: "90+", min: 90, max: 91, price: 3000000 },
      { id: "r92", label: "92+", min: 92, max: 93, price: 5000000 }
    ];
    const STARTER_KEY = "gg_starter_gifts_v1";
    /* ----------------------------------------- */

    const tierOf = rating => SP_ORDER.find(id => rating < SP_TIERS[id].max) || "legend";
    const oddsText = odds => SP_ORDER.slice().reverse().map(id => `${SP_TIERS[id].name} ${Math.round(odds[id] * 100)}٪`).join(" · ");
    const rangeText = () => `منخفضة 80-83 · متوسطة 84-86 · عالية 87-90 · أسطورية 91+`;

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
    const clubIsEmpty = club => ![...club.starters, ...club.bench].some(Boolean);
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
      return { total, empty, roles: emptyRoles };
    }

    const spOwned = player => clubHasOtherVersion(guestProgress.club, player, null);

    /* عدد الهدايا المستلمة اللي لسه ماتفتحتش (ده اللي بيوهّج زرار السوق وتاب الحزم).
       بيرجع 0 لو مفيش حفظ لسه، عشان التوهج مايظهرش إلا بعد الاستلام. */
    function pendingCount() {
      const state = loadGifts();
      return state ? SP_GROUP_ORDER.filter(g => state[g].claimed && !state[g].opened).length : 0;
    }

    /* الاستلام من الشاشة الرئيسية: بيحوّل الهدايا لحزم مستنية الفتح في السوق، من غير كشف ولا فتح */
    function claimAllGifts(after) {
      const state = giftState();
      if (!state) return;
      let changed = false;
      SP_GROUP_ORDER.forEach(g => { if (!state[g].claimed && !state[g].opened) { state[g].claimed = true; changed = true; } });
      if (changed && !saveGifts(state)) return;
      if (changed) ggBell("استلمت هدايا البداية 🎁 · افتحها من السوق، تاب الحزم");
      if (changed) toast("استلمت هداياك 🎁");
      (typeof after === "function" ? after : screenHome)();
    }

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
.sp-back{width:96px;height:132px;margin:8px auto;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:800;background:linear-gradient(135deg,#243247,#0d1522);border:2px solid #f5c542;animation:sp-flip .9s ease-in-out infinite alternate}
@keyframes sp-flip{from{transform:rotateY(0)}to{transform:rotateY(180deg)}}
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
.rp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.rp-tile{display:flex;flex-direction:column;gap:5px;align-items:center;justify-content:center;text-align:center;aspect-ratio:.72;padding:8px 4px;border-radius:12px;border:2px solid #f5c542;background:linear-gradient(160deg,#2a3a54,#0d1522);color:inherit;font:inherit;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.4)}
.rp-tile:disabled{opacity:.45;cursor:default}
.rp-tile .rp-label{font-size:30px;font-weight:900;color:#fff;text-shadow:0 0 12px rgba(245,197,66,.6)}
.rp-tile .sp-price{font-size:12px}
.rp-tile small{font-size:10px;opacity:.8}
.rp-r82{border-color:#4aa3ff}.rp-r85{border-color:#b56bff}
.rp-r90{border-color:#ffc83d;box-shadow:0 0 14px rgba(255,200,61,.45)}
.rp-r92{border-color:#ff7a1e;background:linear-gradient(160deg,#4a2a14,#150d08);box-shadow:0 0 18px rgba(255,120,30,.6)}
.sp-back{padding:0 4px;text-align:center}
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

    /* كشف الفئة (هدية البداية): كارت بيتقلب ويظهر الفئة */
    function showTierReveal(group, tierId, done, btnLabel) {
      const tier = SP_TIERS[tierId];
      const el = overlay(`<div class="sp-title">${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}</div><div class="sp-back">؟</div>`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}</div>
          <div class="sp-tier-big ${tier.cls}">${tier.name}</div>
          <button class="btn w" id="sp-ok">${btnLabel || "تمام"}</button>`;
        $("sp-ok").onclick = () => { el.remove(); done(); };
      }, 900);
    }

    /* كشف اللاعبين */
    function showPlayersReveal(title, tierId, players, note, done, backLabel) {
      const tier = SP_TIERS[tierId];
      const el = overlay(`<div class="sp-title">${title}</div><div class="sp-back" dir="ltr">${backLabel || "؟"}</div>`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${title} · <span class="${tier.cls}" style="padding:2px 8px;border-radius:8px;border:1px solid">${tier.name}</span></div>
          <div class="sp-cards n${players.length}" style="grid-template-columns:repeat(${players.length === 1 ? 1 : players.length <= 4 ? 2 : 3},1fr)">${players.map(p => cardHTML(p, "pack-player-card")).join("")}</div>
          <p class="sp-note">${note}</p><button class="btn w" id="sp-ok">تم</button>`;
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
        const index = groupStarterIndex(player, group);
        if (index !== -1) {
          club.starters[index] = player.n;
          club.assetCosts.players[player.n] = 0;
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
        club.bench[reserve] = player.n;
        club.assetCosts.players[player.n] = 0;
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
      const { empty, roles: giftRoles } = giftSlotCounts(group);
      if (!empty) return toast("خانات المركز ده كلها ممتلئة");
      const tierId = state[group].tier;
      const players = drawFromTier(group, tierId, empty, giftRoles);
      if (!players.length) return toast("مفيش لاعبين متاحين في الحزمة دي");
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
    /* استلام هدية واحدة من النافذة: استلام + كشف فئتها على طول؛ الفتح يدويًا من تبويب الحزم في السوق */
    function claimAndReveal(group, after, btnLabel) {
      const done = typeof after === "function" ? after : screenHome;
      const state = giftState();
      if (!state || state[group].opened) return;
      if (!state[group].claimed) {
        state[group].claimed = true;
        if (!saveGifts(state)) return;
      }
      if (state[group].tier) return done();
      revealGift(group, done, btnLabel);
    }

    /* شاشة تسليم هدية واحدة: بتتعرض لوحدها، ووقت "استلام الكل" بتتعرض بالترتيب ورا بعضها */
    function showDelivery(opts, done) {
      const el = overlay(`<div class="sp-title">${opts.icon} ${opts.title}</div><div class="sp-back">؟</div>`);
      setTimeout(() => {
        el.querySelector(".sp-box").innerHTML = `<div class="sp-title">${opts.icon} ${opts.title}</div>
          <div class="sp-tier-big">${opts.big}</div>
          ${opts.note ? `<p class="sp-note">${opts.note}</p>` : ""}
          <button class="btn w" id="sp-ok">${opts.btn || "تمام"}</button>`;
        $("sp-ok").onclick = () => { el.remove(); if (typeof done === "function") done(); };
      }, 700);
    }

    /* --- حزم التقييم --- */
    function ratingPackPool(pack) {
      return P.filter(p => p.r >= pack.min && p.r <= pack.max && !spOwned(p));
    }
    function buyRatingPack(id) {
      const pack = RATING_PACKS.find(x => x.id === id);
      const club = guestProgress.club;
      if (!pack) return;
      if (!club) return toast("اختار تشكيلتك الأول");
      if (guestProgress.coins < pack.price) return toast("رصيد الكوينز غير كافٍ");
      const pool = ratingPackPool(pack);
      if (!pool.length) return toast("خلاص جمعت كل لاعبين الحزمة دي");
      const player = pool[Math.floor(Math.random() * pool.length)];
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      guestProgress.coins -= pack.price;
      const status = addPlayersToClub([player], player.p)[0];
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      ggBell(`حزمة ${pack.label} · كسبت ${player.n} · تقييم ${player.r}`);
      showPlayersReveal(`🃏 حزمة <bdi dir="ltr">${pack.label}</bdi>`, tierOf(player.r), [player],
        status === "added" ? `اتضاف لخانة في التشكيلة · سعره في السوق ${formatCoins(playerMarketValue(player))} 🪙`
          : status === "bench" ? "الأساسي ممتلئ في المركز ده، اتضاف للاحتياطي."
            : status === "storage" ? "تشكيلتك كاملة · اتحفظ في أضافي اللاعبين."
              : "تشكيلتك ممتلئة · اختار تستبدل لاعب أو تبيع الجديد.",
        () => status === "full" ? showPackFullChoice(player)
          : status === "storage" ? screenClubStore() : screenMarket(), pack.label);
    }

    /* --- حزمة خانة بفلوس --- */
    function buySlotPack(group) {
      const club = guestProgress.club;
      if (!club) return toast("اختار تشكيلتك الأول");
      if (guestProgress.coins < SLOT_PACK_PRICE) return toast("رصيد الكوينز غير كافٍ");
      const tierId = rollTier(SLOT_PACK_ODDS);
      const draw = drawFromTier(group, tierId, 1);
      if (!draw.length) return toast("خلاص جمعت كل لاعبي المركز ده");
      const player = draw[0];
      const previous = snapshotClubProgress();
      const previousStore = loadClubStore();
      guestProgress.coins -= SLOT_PACK_PRICE;
      const status = addPlayersToClub([player], group)[0];
      if (!commitClubProgress(previous)) { saveClubStore(previousStore); return; }
      const actual = tierOf(player.r);
      ggBell(`حزمة ${SP_GROUPS[group].name}: كسبت ${player.n} · تقييم ${player.r}`);
      showPlayersReveal(`${SP_GROUPS[group].icon} حزمة ${SP_GROUPS[group].name}`, actual, [player],
        status === "added" ? `اتضاف لخانة في التشكيلة · سعره في السوق ${formatCoins(playerMarketValue(player))} 🪙`
          : status === "bench" ? "الأساسي ممتلئ في المركز ده، اتضاف للاحتياطي."
            : status === "storage" ? "تشكيلتك كاملة · اتحفظ في أضافي اللاعبين."
              : "تشكيلتك ممتلئة · اختار تستبدل لاعب أو تبيع الجديد.",
        () => status === "full" ? showPackFullChoice(player)
          : status === "storage" ? screenClubStore() : screenMarket());
    }

    /* التشكيلة ممتلئة وأضافي اتحفظ فيه اللاعب ميكانيكيًا فشل: استبدال لاعب (القديم يتباع بـ 70٪) أو بيع المكشوف */
    function showPackFullChoice(player) {
      document.getElementById("pack-full-choice")?.remove();
      const overlay = document.createElement("div");
      overlay.id = "pack-full-choice";
      overlay.className = "pick-overlay sale-overlay";
      const sellPrice = cardSalePrice(player);
      overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true">
        <div class="pick-dialog-title">كسبت ${esc(player.n)} · ${player.r}</div>
        <p class="note">تشكيلتك ممتلئة. القديم يتباع بـ 70٪ من سعره.</p>
        <button class="btn w" id="pack-replace-open">استبدال لاعب من التشكيلة</button>
        <button class="btn g w mt-s" id="pack-sell-won">بيع ${esc(player.n)} · ${formatCoins(sellPrice)} 🪙</button>
      </div>`;
      document.body.appendChild(overlay);
      $("pack-replace-open").onclick = () => showPackReplacementList(player, overlay);
      $("pack-sell-won").onclick = () => {
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - sellPrice) return toast("رصيدك وصل للحد الأقصى للكوينز");
        guestProgress.coins += sellPrice;
        if (!saveGuestProgress()) { guestProgress.coins -= sellPrice; return }
        overlay.remove();
        toast(`تم بيع ${player.n} · +${formatCoins(sellPrice)} 🪙`);
        screenMarket();
      };
    }

    function showPackReplacementList(player, overlay) {
      const club = guestProgress.club;
      const slots = [...club.starters.map((name, index) => ({ name, area: "starter", index })),
        ...club.bench.map((name, index) => ({ name, area: "bench", index }))]
        .filter(slot => slot.name).map(slot => ({ ...slot, player: findPlayer(slot.name) }))
        .filter(slot => slot.player && cardSalePrice(slot.player) > 0 && canPlayerUseSlot(player.n, slot));
      overlay.querySelector(".pick-dialog").innerHTML = `
        <div class="pick-dialog-title">اختار لاعبًا للاستبدال</div>
        <p class="note">اللاعب القديم هيتباع بـ 70٪ من سعره.</p>
        ${slots.length ? "" : `<p class="note">مفيش خانة مناسبة للاستبدال؛ بِع اللاعب الجديد.</p>`}
        <div class="rows">${slots.map(slot => `<button class="row" data-pack-area="${slot.area}" data-pack-index="${slot.index}"><span class="n">${esc(slot.player.n)} · ${slot.player.r}</span><span class="v">بيع ${formatCoins(cardSalePrice(slot.player))} 🪙</span></button>`).join("")}</div>
        <button class="btn g w mt" id="pack-replace-back">رجوع</button>`;
      $("pack-replace-back").onclick = () => { overlay.remove(); showPackFullChoice(player); };
      overlay.querySelectorAll("[data-pack-area]").forEach(button => button.onclick = () =>
        packReplacePlayer(player, button.dataset.packArea, Number(button.dataset.packIndex), overlay));
    }

    function packReplacePlayer(player, area, index, overlay) {
      const club = guestProgress.club;
      const key = area === "starter" ? "starters" : "bench";
      const oldName = club && club[key][index];
      const oldPlayer = oldName && findPlayer(oldName);
      if (!club || !oldPlayer || !canPlayerUseSlot(player.n, { area, index })) return toast("اختار مكانًا مناسبًا");
      const salePrice = cardSalePrice(oldPlayer);
      if (!salePrice) return toast("سعر بيع اللاعب المحدد غير متاح");
      if (guestProgress.coins > Number.MAX_SAFE_INTEGER - salePrice) return toast("رصيدك وصل للحد الأقصى للكوينز");
      const previous = snapshotClubProgress();
      guestProgress.coins += salePrice;
      delete club.assetCosts.players[oldName];
      club[key][index] = player.n;
      club.assetCosts.players[player.n] = 0;
      if (!commitClubProgress(previous)) return;
      overlay.remove();
      toast(`اتضاف ${player.n} واتباع ${oldName} · +${formatCoins(salePrice)} 🪙`);
      screenMarket();
    }

    /* --- الواجهة --- */
    function render() {
      ensureStyle();
      const club = guestProgress.club;
      const state = giftState();
      let html = "";
      if (state && !SP_GROUP_ORDER.every(g => state[g].opened)) {
        html += `<div class="sp-sec"><div class="sec-title">🎁 هدايا البداية · 4 حزم مجانية</div>
          <div class="sp-grid">${SP_GROUP_ORDER.map(g => {
            const s = state[g], cfg = SP_GROUPS[g], { empty } = giftSlotCounts(g);
            if (s.opened) return `<button class="sp-tile sp-done" disabled><span class="sp-ic">${cfg.icon}</span><b>${cfg.name}</b><small>اتفتحت ✓</small></button>`;
            if (!s.claimed) return `<button class="sp-tile sp-locked" disabled><span class="sp-ic">🎁</span><b>${cfg.name}</b><small>استلمها من علامة 🎁 في الرئيسية الأول</small></button>`;
            if (!s.tier) return `<button class="sp-tile" data-sp-reveal="${g}"><span class="sp-ic">🎁</span><b>${cfg.name}</b><small>اضغط لكشف الحزمة</small></button>`;
            return `<button class="sp-tile ${SP_TIERS[s.tier].cls}" data-sp-open="${g}" ${empty ? "" : "disabled"}><span class="sp-ic">${cfg.icon}</span><b>${cfg.name} · ${SP_TIERS[s.tier].name}</b><small>${empty ? `فتح الحزمة · ${empty} لاعب` : "الخانات ممتلئة"}</small></button>`;
          }).join("")}</div></div>`;
      }
      html += `<div class="sp-sec"><div class="sec-title">⚡ حزمة خانة · ${formatCoins(SLOT_PACK_PRICE)} 🪙</div>
        <p class="sp-note">${oddsText(SLOT_PACK_ODDS)}.<br>${rangeText()}.</p>
        <div class="sp-grid">${SP_GROUP_ORDER.map(g => {
          const cfg = SP_GROUPS[g];
          const counts = club ? slotCounts(g) : null;
          const owned = club ? P.filter(p => p.p === g && !spOwned(p)).length : 0;
          const off = !club || guestProgress.coins < SLOT_PACK_PRICE || !owned;
          const note = !club ? "اختار تشكيلتك الأول" : !owned ? "جمعت كل لاعبي المركز" : guestProgress.coins < SLOT_PACK_PRICE ? "رصيد غير كافٍ" : `خانات فاضية ${counts.empty}/${counts.total}`;
          return `<button class="sp-tile" data-sp-buy="${g}" ${off ? "disabled" : ""}><span class="sp-ic">${cfg.icon}</span><b>${cfg.name}</b><span class="sp-price">${formatCoins(SLOT_PACK_PRICE)} 🪙</span><small>${note}</small></button>`;
        }).join("")}</div></div>`;
      return html;
    }

    function renderBags() {
      ensureStyle();
      const club = guestProgress.club;
      return `<div class="sp-sec"><div class="sec-title">🃏 باكات التقييم</div>
        <div class="bag-list">${RATING_PACKS.map(pk => {
          const n = ratingPackPool(pk).length;
          const off = !club || guestProgress.coins < pk.price || !n;
          const note = !club ? "اختار تشكيلتك الأول" : !n ? "جمعت الكل" : guestProgress.coins < pk.price ? "رصيد غير كافٍ" : "";
          return `<div class="bag-card bag-${pk.id}"><div class="bag-text"><b class="bag-title">باك <span style="display:inline-flex;flex-direction:row;direction:ltr;unicode-bidi:isolate">${pk.min === pk.max ? "" : ""}${pk.label.replace("+","")}<span>+</span></span></b><p class="bag-desc">لاعب واحد تقييمه من ${pk.min} لـ ${pk.max}، من أي مركز.</p>${note ? `<small class="bag-note">${note}</small>` : ""}</div><div class="fc back bag-art" aria-hidden="true"><span dir="ltr">${pk.label}</span></div><button type="button" class="bag-price" data-rp-buy="${pk.id}" ${off ? "disabled" : ""}>🪙 ${formatCoins(pk.price)}</button></div>`;
        }).join("")}</div></div>`;
    }

    function bind() {
      app.querySelectorAll("[data-sp-reveal]").forEach(b => b.onclick = () => revealGift(b.dataset.spReveal));
      app.querySelectorAll("[data-sp-open]").forEach(b => b.onclick = () => openGift(b.dataset.spOpen));
      app.querySelectorAll("[data-sp-buy]").forEach(b => b.onclick = () => buySlotPack(b.dataset.spBuy));
      app.querySelectorAll("[data-rp-buy]").forEach(b => b.onclick = () => buyRatingPack(b.dataset.rpBuy));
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

    return { render, renderBags, bind, mountHomeGifts, pendingCount, giftState, claimAndReveal, showDelivery, SP_GROUP_ORDER, SP_GROUPS, SP_TIERS, _t: { add: addPlayersToClub, drawFromTier, tierOf, rollTier, giftState, slotCounts, STARTER_ODDS, SLOT_PACK_ODDS } };
    })();
