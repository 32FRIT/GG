/* ================= GG PASS + TOP-UP · 05f-pass.js ================= */
/* اتقسم من 05c-market.js: الهدية اليومية، باس GG (المستويات + المسار الذهبي ⁦GG plus+⁩)،
   وشحن الكوينز (كود حساب اللاعب + أكواد التفعيل + لوحة مالك اللعبة).
   كل حاجة هنا محلية على الجهاز زي الأول، ومفيش أي سيرفر. */

/* ================= هدية يومية + GG + شحن الكوينز (محلي، من غير سيرفر) ================= */
    /* كله متخزن على الجهاز. التاريخ بيتاخد من ساعة الموبايل، فمش محمي من تغيير الساعة.
       الترتيب الحقيقي بين اللاعبين محتاج سيرفر. */
    (function () {
      const DAILY_KEY = "gg_daily_v1";
      /* حالة GG PASS ليها مفتاحها: كانت متخزنة في gg_season_v1 اللي هو نفسه مفتاح
         موسم اللعبة (07a)، والاتنين كانوا بيدوسوا على بعض. المفتاح القديم بيتقرا مرة
         وبيتنقل، ومش بنمسحه عشان ممكن يكون فيه موسم. */
      const PASS_KEY = "gg_pass_season_v1";
      const LEGACY_PASS_KEY = "gg_season_v1";
      const PLAYER_ID_KEY = "gg_player_id";

      /* ================= إعدادات الشحن (عدّل من هنا بس) ================= */
      const TOPUP_WALLET = "01122841726";          /* رقم المحفظة اللي اللاعب بيحوّل عليها الفلوس */
      const TOPUP_WHATSAPP = "201122841726";       /* رقم الواتساب اللي بتوصله طلبات الشحن (بكود الدولة من غير +) */
      const SEASON_PRO_PRICE = "75 ج.م";           /* سعر ⁦GG plus+⁩ للموسم */
      const TOPUP_PACKS = [                        /* باقات الكوينز: عدّل الأرقام والأسعار براحتك */
        { id: "coins_100k", coins: 100000, price: "25 ج.م" },
        { id: "coins_300k", coins: 300000, price: "60 ج.م", badge: "الأكثر شعبية" },
        { id: "coins_750k", coins: 750000, price: "120 ج.م" },
        { id: "coins_2m", coins: 2000000, price: "250 ج.م", badge: "أفضل قيمة" }
      ];
      const PRO_PACK = { id: "season_pro", name: "⁦GG plus+⁩", price: SEASON_PRO_PRICE };
      /* المسار الذهبي (GG Pass Plus) بيتفتح بعملة النقاط، ومش بيتباع بفلوس.
         نقاط البلص بتتستلم جوه كارت المستوى نفسه مع الكوينز وفرص الفتح (مفيش شريط محطات منفصل):
         كل 5 مستويات (5·10·15·20·25·30) بيرجّع 200 نقطة → 6 × 200 = 1,200 = تمن البلص
         بالظبط، يعني البلص بلص بيمول نفسه (قرار طارق، 14 ديسمبر 2026). */
      const PASS_PLUS_COST = 1200;
      const SEASON_ROUNDS = 30;        /* الموسم 30 جولة = شهر */
      const PASS_POINTS_EVERY = 5;     /* نقاط البلص كل 5 مستويات */
      const PASS_POINTS_STEP = 200;    /* اللي البلص بياخده في كل مرة */
      /* اسم العملة من مكان واحد بس (js/05k-points.js → window.GG_CURRENCY). */
      const curU = () => (window.GG_CURRENCY || {}).unit || "GG Points";
      const curP = () => (window.GG_CURRENCY || {}).plural || "GG Points";
      /* ================================================================== */

      /* GG: 30 مستوى (قرار طارق)، كل مستوى 8 نقط (فوز 3 · تعادل 1 · خسارة 0)، والموسم 30 يوم وبيتجدد لوحده.
         free = جايزة المسار المجاني، pro = جايزة المسار الذهبي. packs = فرص فتح حزم مجانية. */
      const SEASON_DAYS = 30;
      const SEASON_EPOCH = new Date(2026, 11, 1).getTime(); /* أول موسم يبدأ 1 ديسمبر 2026 */
      const SEASON_TIERS = [
        { pts: 8,   free: { coins: 25000 },                            pro: { coins: 75000 } },
        { pts: 16,  free: { coins: 30000 },                            pro: { coins: 90000 } },
        { pts: 24,  free: { coins: 35000 },                            pro: { coins: 105000 } },
        { pts: 32,  free: { coins: 40000 },                            pro: { coins: 120000 } },
        { pts: 40,  free: { coins: 50000, packs: 1 },                  pro: { coins: 150000, packs: 1, points: PASS_POINTS_STEP } },
        { pts: 48,  free: { coins: 60000 },                            pro: { coins: 180000 } },
        { pts: 56,  free: { coins: 70000 },                            pro: { coins: 210000 } },
        { pts: 64,  free: { coins: 80000 },                            pro: { coins: 240000 } },
        { pts: 72,  free: { coins: 90000 },                            pro: { coins: 270000 } },
        { pts: 80,  free: { coins: 100000, packs: 1 },                 pro: { coins: 300000, packs: 2, points: PASS_POINTS_STEP } },
        { pts: 88,  free: { coins: 110000 },                           pro: { coins: 330000 } },
        { pts: 96,  free: { coins: 120000 },                           pro: { coins: 360000 } },
        { pts: 104, free: { coins: 130000 },                           pro: { coins: 390000 } },
        { pts: 112, free: { coins: 140000 },                           pro: { coins: 420000 } },
        { pts: 120, free: { coins: 150000, packs: 1 },                 pro: { coins: 450000, packs: 2, points: PASS_POINTS_STEP } },
        { pts: 128, free: { coins: 175000 },                           pro: { coins: 525000 } },
        { pts: 136, free: { coins: 200000 },                           pro: { coins: 600000 } },
        { pts: 144, free: { coins: 250000 },                           pro: { coins: 750000 } },
        { pts: 152, free: { coins: 300000 },                           pro: { coins: 900000 } },
        { pts: 160, free: { coins: 500000, packs: 2 },                 pro: { coins: 1500000, packs: 3, points: PASS_POINTS_STEP } },
        { pts: 168, free: { coins: 550000 },                           pro: { coins: 1650000 } },
        { pts: 176, free: { coins: 600000 },                           pro: { coins: 1800000 } },
        { pts: 184, free: { coins: 650000 },                           pro: { coins: 1950000 } },
        { pts: 192, free: { coins: 700000 },                           pro: { coins: 2100000 } },
        { pts: 200, free: { coins: 750000, packs: 1 },                 pro: { coins: 2250000, packs: 2, points: PASS_POINTS_STEP } },
        { pts: 208, free: { coins: 800000 },                           pro: { coins: 2400000 } },
        { pts: 216, free: { coins: 850000 },                           pro: { coins: 2550000 } },
        { pts: 224, free: { coins: 900000 },                           pro: { coins: 2700000 } },
        { pts: 232, free: { coins: 950000 },                           pro: { coins: 2850000 } },
        { pts: 240, free: { coins: 1000000, packs: 2 },                pro: { coins: 3000000, packs: 3, points: PASS_POINTS_STEP } }
      ];

      const pad = n => String(n).padStart(2, "0");
      const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const today = () => dayKey(new Date());
      const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
      const readJSON = (key, fallback) => {
        try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v && typeof v === "object" ? v : fallback; }
        catch (_) { return fallback; }
      };
      const writeJSON = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } };
      const safeInt = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
      /* قراءة حالة الـPASS: الجديد الأول، وبعدين ترقية من المفتاح القديم لو كان
         فيه حالة PASS (مش موسم — الموسم شكله مختلف وفيه v=1 وclubs). */
      function readPass() {
        const fresh = readJSON(PASS_KEY, null);
        if (fresh) return fresh;
        const old = readJSON(LEGACY_PASS_KEY, null);
        if (old && !old.v && !old.clubs && Number.isSafeInteger(old.points)) {
          writeJSON(PASS_KEY, old);
          return old;
        }
        return null;
      }
      const safeList = v => Array.isArray(v) ? v.filter(Number.isSafeInteger) : [];

      /* ---------- السيرفر (لو اللاعب مسجّل دخول) ----------
         الهدية اليومية ونقط GG والمكافآت اليومية بيقررها السيرفر. اللاعب الضيف بيفضل محلي زي ما هو. */
      const srv = () => {
        try {
          const c = window.ggCloud;
          if (!c || typeof c.rpc !== "function" || typeof c.session !== "function" || !c.session()) return null;
          if (typeof c.status === "function" && c.status().needsRelogin) return null;
          return c;
        } catch (_) { return null; }
      };
      const srvDown = () => toast("تعذر الاتصال بالسيرفر، جرّب تاني");
      function applySeasonFromServer(st) {
        if (!st || !Number.isSafeInteger(st.season)) return;
        const prev = seasonState();
        writeJSON(PASS_KEY, {
          season: st.season, points: safeInt(st.points), played: safeInt(st.played), wins: safeInt(st.wins),
          claimedFree: safeList(st.claimedFree), claimedPro: safeList(st.claimedPro), pro: st.pro === true,
          prevPoints: prev.season === st.season ? prev.prevPoints : prev.points
        });
      }
      const refreshBadges = () => { if (typeof window.ggRefreshHeaderBadges === "function") window.ggRefreshHeaderBadges(); };

      /* ---------- الهدية اليومية ---------- */
      const DAILY_REWARDS = [20000, 30000, 40000, 50000, 60000, 80000, 250000];
      /* باكة الأسبوع المميزة: يوم 7 في السلسلة بيدّي باكة واحدة تفتح.
         للمسجل السيرفر هو اللي بيعدّها (gg_daily)، وللضيف بنعدّها على الجهاز زي باقي حاجاته. */
      const WEEK_KEY = "gg_week_v1";
      /* آخر حالة جاية من السيرفر: اليوم والسلسلة محسوبين بساعة السيرفر، مش ساعة الموبايل.
         gg_daily_state بترجع: today · last · streak · day · claimed · reward · premium · next_in */
      const DAILY_SRV_KEY = "gg_daily_srv_v1";
      let dailySrv = readJSON(DAILY_SRV_KEY, null);
      const dailyUser = () => window.ggCloud?.session?.()?.user_id || "";
      const ownDaily = () => dailySrv && dailyUser() && dailySrv.user_id === dailyUser() ? dailySrv : null;
      let dailySrvBusy = false;
      let dailySrvAt = 0;
      let dailyRevision = 0;
      function dailyState() {
        const s = readJSON(DAILY_KEY, { last: "", streak: 0 });
        return { last: typeof s.last === "string" ? s.last : "", streak: Number.isSafeInteger(s.streak) && s.streak >= 0 ? s.streak : 0 };
      }
      function localWeek() {
        const w = readJSON(WEEK_KEY, { pending: 0 });
        return { pending: Number.isSafeInteger(w.pending) && w.pending > 0 ? w.pending : 0 };
      }
      /* كام باكة مميزة مستنية للفتح دلوقتي */
      function weekPending() {
        if (srv()) return Math.max(0, Number(ownDaily()?.premium) || 0);
        return localWeek().pending;
      }
      function dailyInfo() {
        /* المسجل: السيرفر هو المرجع. الضيف: ساعة الجهاز زي الأول. */
        const current = ownDaily();
        if (srv() && current && Number.isSafeInteger(current.day)) {
          const elapsed = Math.max(0, Math.floor((Date.now() - (Number(current.at) || Date.now())) / 1000));
          const nextIn = Math.max(0, (Number(current.next_in) || 0) - elapsed);
          return {
            /* عدّى نص الليل بتوقيت السيرفر: يوم جديد حتى لو الحالة القديمة لسه مقلوبة على الجهاز */
            canClaim: current.claimed !== true || (current.next_in > 0 && nextIn === 0),
            nextStreak: current.day,
            reward: current.reward,
            premium: weekPending(),
            nextIn,
            source: "server",
            state: { last: String(current.last || ""), streak: Number(current.streak) || 0 }
          };
        }
        if (srv()) return { canClaim: true, pending: true, nextStreak: 1, reward: DAILY_REWARDS[0], premium: 0 };
        const s = dailyState();
        const canClaim = s.last !== today();
        const nextStreak = canClaim ? (s.last === yesterday() ? (s.streak % 7) + 1 : 1) : s.streak;
        return { canClaim, nextStreak, reward: DAILY_REWARDS[nextStreak - 1], premium: localWeek().pending, nextIn: 0, source: "local", state: s };
      }
      /* بنسأل السيرفر عن حالة اليوم. الشاشة بترسم من الكاش فورًا وبعدها بتتظبط بالحقيقة. */
      function refreshDaily(cb, force) {
        const c = srv();
        if (!c) { if (typeof cb === "function") cb(); return; }
        const user = dailyUser();
        if (dailySrvBusy === user) return;
        /* مش بنسأل السيرفر كل ما الرئيسية تترسم: مرة كل 20 ثانية كفاية، إلا لو مستعجلين بعد استلام */
        if (!force && ownDaily() && dailySrvAt && Date.now() - dailySrvAt < 20000) { if (typeof cb === "function") cb(); return; }
        dailySrvBusy = user;
        const revision = dailyRevision;
        dailySrvAt = Date.now();
        c.rpc("gg_daily_state", {}).then(st => {
          if (dailySrvBusy === user) dailySrvBusy = false;
          if (dailyUser() !== user || revision !== dailyRevision || !st || !Number.isSafeInteger(st.day)) return;
          const before = JSON.stringify(dailySrv);
          dailySrv = {
            user_id: user, today: String(st.today || ""), last: String(st.last || ""), streak: Number(st.streak) || 0,
            day: st.day, claimed: st.claimed === true, reward: Number(st.reward) || 0,
            premium: Math.max(0, Number(st.premium) || 0), next_in: Math.max(0, Number(st.next_in) || 0), at: Date.now()
          };
          writeJSON(DAILY_SRV_KEY, dailySrv);
          if (JSON.stringify(dailySrv) !== before) refreshBadges();
          if (typeof cb === "function") cb();
        }).catch(() => {
          if (dailySrvBusy === user) dailySrvBusy = false;
          if (dailyUser() !== user || revision !== dailyRevision) return;
          /* السيرفر ماردش (نت مقطوع أو الدالة لسه مش موجودة): بنرجع لساعة الجهاز
             بدل ما نعلّق اللاعب على حالة قديمة. الاستلام نفسه السيرفر لسه بيراجعه. */
          if (dailySrv) { dailySrv = null; writeJSON(DAILY_SRV_KEY, null); refreshBadges(); }
          if (typeof cb === "function") cb();
        });
      }
      /* بعد أي استلام بنحدّث الحالة فورًا من غير ما نستنى رد السيرفر */
      function markDailyClaimed(streak, last, reward) {
        dailyRevision++;
        dailySrvBusy = false;
        dailySrv = ownDaily() || { user_id: dailyUser(), reward: Number(reward) || DAILY_REWARDS[safeInt(streak) - 1] || 0 };
        dailySrv.claimed = true;
        dailySrv.streak = safeInt(streak);
        dailySrv.day = safeInt(streak);
        dailySrv.last = String(last || "");
        dailySrv.at = Date.now();
        writeJSON(DAILY_SRV_KEY, dailySrv);
        refreshBadges();
      }
      let dailyBusy = false;
      function claimDailyServer(c, after) {
        if (dailyBusy) return;
        dailyBusy = true;
        const user = dailyUser();
        c.rpc("gg_claim_daily", {}).then(r => {
          dailyBusy = false;
          if (dailyUser() !== user) return;
          if (!r) return srvDown();
          if (!r.ok) {
            if (r.reason === "already") {
              writeJSON(DAILY_KEY, { last: String(r.last || ""), streak: safeInt(r.streak) });
              markDailyClaimed(r.streak, r.last, r.reward);
              if (Number.isFinite(Number(r.coins)) && typeof ggWalletAdoptServer === "function") ggWalletAdoptServer(Number(r.coins));
              toast("استلمت هدية النهاردة، تعالى بكرة"); refreshBadges(); refreshDaily(null, true);
            }
            return;
          }
          /* الكوينز بقت من السيرفر: بناخد رصيده هو، مش بنزوّد على الموبايل */
          if (Number.isFinite(Number(r.coins)) && typeof ggWalletAdoptServer === "function") ggWalletAdoptServer(Number(r.coins));
          writeJSON(DAILY_KEY, { last: String(r.last), streak: r.streak });
          markDailyClaimed(r.streak, r.last, r.reward);
          toast(`هدية اليوم ${r.streak}: +${formatCoins(r.reward)} 🪙`);
          ggBell(`هدية اليوم ${r.streak}: +${formatCoins(r.reward)} 🪙`);
          /* يوم 7: السيرفر بيدّي باكة الأسبوع المميزة. بنقرا الحالة تاني عشان الباكت تبان في الهدايا. */
          if (safeInt(r.streak) === 7) ggBell("خلصت الأسبوع · باكة الأسبوع المميزة فتحت 🏅");
          refreshDaily(null, true);
          (typeof after === "function" ? after : screenHome)();
        }).catch(() => { dailyBusy = false; srvDown(); });
      }
      function claimDaily(after) {
        const info = dailyInfo();
        if (!info.canClaim) return toast("استلمت هدية النهاردة، تعالى بكرة");
        const c = srv();
        if (c) return claimDailyServer(c, after);
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - info.reward) return toast("رصيدك وصل للحد الأقصى للكوينز");
        const before = guestProgress.coins;
        ggCoinTag("earn", "daily_gift_local");
        guestProgress.coins += info.reward;
        if (!saveGuestProgress()) { guestProgress.coins = before; return; }
        writeJSON(DAILY_KEY, { last: today(), streak: info.nextStreak });
        toast(`هدية اليوم ${info.nextStreak}: +${formatCoins(info.reward)} 🪙`);
        ggBell(`هدية اليوم ${info.nextStreak}: +${formatCoins(info.reward)} 🪙`);
        /* الضيف: الباكة المميزة بتتحسب على الجهاز، يوم 7 بيدّي باكة */
        if (info.nextStreak === 7) {
          const w = localWeek();
          if (writeJSON(WEEK_KEY, { pending: w.pending + 1 })) ggBell("خلصت الأسبوع · باكة الأسبوع المميزة فتحت 🏅");
        }
        (typeof after === "function" ? after : screenHome)();
      }
      /* ---------- باكة الأسبوع المميزة ---------- */
      let weekBusy = false;
      /* أي خروج من غير فتح: بنقول السبب ونكمّل أي تسلسل كان شغّال (استلام الكل) */
      function weekBail(msg, after) {
        toast(msg);
        if (typeof after === "function") after();
      }
      function claimWeek(after) {
        if (weekBusy) return;
        if (!guestProgress.club) return weekBail("اختار تشكيلتك الأول", after);
        if (!window.SlotPacks || typeof SlotPacks.openPremiumPack !== "function") return weekBail("تعذر فتح الباكت، حدّث الصفحة", after);
        if (typeof SlotPacks.premiumReady === "function" && SlotPacks.premiumReady() === 0) return weekBail("جمعت كل اللاعبين، مفيش حد يطلع في الباكت", after);
        if (weekPending() <= 0) return weekBail("مفيش باكة مميزة مستنية، كمّل 7 أيام", after);
        const c = srv();
        if (!c) {
          const w = localWeek();
          if (w.pending <= 0) return weekBail("مفيش باكة مميزة مستنية، كمّل 7 أيام", after);
          writeJSON(WEEK_KEY, { pending: w.pending - 1 });
          refreshBadges();
          return SlotPacks.openPremiumPack(after);
        }
        weekBusy = true;
        c.rpc("gg_claim_week", {}).then(r => {
          weekBusy = false;
          if (!r) { srvDown(); if (typeof after === "function") after(); return; }
          if (!r.ok) { refreshDaily(null, true); return weekBail("مفيش باكة مميزة مستنية، كمّل 7 أيام", after); }
          if (ownDaily()) { dailySrv.premium = Math.max(0, Number(r.left) || 0); writeJSON(DAILY_SRV_KEY, dailySrv); }
          refreshBadges();
          SlotPacks.openPremiumPack(after);
        }).catch(() => { weekBusy = false; srvDown(); if (typeof after === "function") after(); });
      }
      /* لنافذة الهدايا في الهيدر: الهدية اليومية بتتستلم من هناك */
      window.GGDaily = { info: dailyInfo, claim: claimDaily, refresh: refreshDaily, premium: weekPending, claimWeek: claimWeek };

      /* ---------- GG ---------- */
      const DAY_MS = 86400000;
      function seasonInfo() {
        const now = Date.now();
        const period = SEASON_DAYS * DAY_MS;
        const index = Math.max(0, Math.floor((now - SEASON_EPOCH) / period));
        const start = SEASON_EPOCH + index * period;
        const daysLeft = Math.max(0, Math.min(SEASON_DAYS, Math.ceil((start + period - now) / DAY_MS)));
        return { index, number: index + 1, start, end: start + period, daysLeft };
      }
      function seasonState() {
        const info = seasonInfo();
        const s = readPass();
        if (!s || s.season !== info.index) {
          return { season: info.index, points: 0, played: 0, wins: 0, claimedFree: [], claimedPro: [], pro: false,
                   prevPoints: s && Number.isSafeInteger(s.points) ? s.points : 0 };
        }
        return {
          season: info.index,
          points: safeInt(s.points), played: safeInt(s.played), wins: safeInt(s.wins),
          claimedFree: safeList(s.claimedFree), claimedPro: safeList(s.claimedPro),
          pro: s.pro === true, prevPoints: safeInt(s.prevPoints)
        };
      }
      const rewardText = r => [
        r.coins ? `${formatCoins(r.coins)} 🪙` : "",
        r.packs ? (r.packs === 1 ? "فرصة فتح 🎁" : r.packs === 2 ? "فرصتين فتح 🎁" : `${r.packs} فرص فتح 🎁`) : ""
      ].filter(Boolean).join(" + ");
      /* نفس الجايزة بس مقطّعة أجزاء ما تتكسرش في نص السطر جوه كارت المستوى */
      const rewardHTML = r => [
        r.coins ? `<span class="gg-rw">${formatCoins(r.coins)} 🪙</span>` : "",
        r.packs ? `<span class="gg-rw">${r.packs === 1 ? "فرصة فتح" : r.packs === 2 ? "فرصتين فتح" : `${r.packs} فرص فتح`} 🎁</span>` : ""
      ].filter(Boolean).join('<i class="gg-rw-plus">+</i>');
      /* نقاط المسار الذهبي بتتعرض في شريحة لوحدها جوه الخانة، عشان الأرقام العربية
         والإنجليزية ما يتلخبطوش مع بعض في نفس السطر. */
      /* نقاط البلص بقت بتتدفع على محطات الجولات (كل 5 جولات 200 نقطة)، مش على المستويات،
         عشان مايتدفعش مرتين. */
      const tierPoints = r => (r.points ? `+${r.points} ${curU()}` : "");
      function claimableCount(s) {
        let count = 0;
        SEASON_TIERS.forEach((t, i) => {
          if (s.points >= t.pts && !s.claimedFree.includes(i)) count++;
          if (s.pro && s.points >= t.pts && !s.claimedPro.includes(i)) count++;
        });
        return count;
      }
      function grantReward(r) {
        const coins = r.coins || 0, packs = r.packs || 0;
        if (coins) {
          if (guestProgress.coins > Number.MAX_SAFE_INTEGER - coins) { toast("رصيدك وصل للحد الأقصى للكوينز"); return false; }
          ggCoinTag("earn", "pass_tier");
          guestProgress.coins += coins;
          if (!saveGuestProgress()) { guestProgress.coins -= coins; return false; }
        }
        if (packs) { freePackChances += packs; savePackChances(); }
        if (r.points && window.GGPoints) window.GGPoints.add(r.points, "pass_tier");
        if (typeof window.ggRefreshHeaderBadges === "function") window.ggRefreshHeaderBadges();
        return true;
      }
      let tierBusy = false;
      function claimSeasonTierServer(c, track, index) {
        if (tierBusy) return;
        tierBusy = true;
        c.rpc("gg_claim_tier", { p_track: track, p_idx: index }).then(r => {
          tierBusy = false;
          if (!r) return srvDown();
          if (r.state) applySeasonFromServer(r.state);
          if (!r.ok) {
            const why = { not_reached: "لسه ماوصلتش المستوى ده", not_pro: "الجايزة دي لـ GG plus+", already: "الجايزة اتستلمت قبل كده" }[r.reason];
            if (why) toast(why);
            return screenSeason(true);
          }
          const reward = track === "pro" ? SEASON_TIERS[index].pro : SEASON_TIERS[index].free;
          /* كوينز الجايزة بقت من السيرفر (r.balance)، والموبايل بياخد الباكات بس */
          if (Number.isFinite(Number(r.balance)) && typeof ggWalletAdoptServer === "function") ggWalletAdoptServer(Number(r.balance));
          if (!grantReward({ coins: 0, packs: r.packs || 0, points: reward.points || 0 })) return;
          toast(`جايزة المستوى ${index + 1}: ${rewardText(reward)}${tierPoints(reward) ? " + " + tierPoints(reward) : ""}`);
          ggBell(`GG PASS · المستوى ${index + 1}: ${rewardText(reward)}${tierPoints(reward) ? " + " + tierPoints(reward) : ""}`);
          screenSeason(true);
        }).catch(() => { tierBusy = false; srvDown(); });
      }
      function claimSeasonTier(track, index) {
        const c = srv();
        if (c) return claimSeasonTierServer(c, track, index);
        const s = seasonState();
        const tier = SEASON_TIERS[index];
        if (!tier || s.points < tier.pts) return;
        if (track === "pro" && !s.pro) return;
        const claimed = track === "pro" ? s.claimedPro : s.claimedFree;
        if (claimed.includes(index)) return;
        const reward = track === "pro" ? tier.pro : tier.free;
        if (!grantReward(reward)) return;
        claimed.push(index);
        writeJSON(PASS_KEY, s);
        toast(`جايزة المستوى ${index + 1}: ${rewardText(reward)}`);
        ggBell(`GG PASS · المستوى ${index + 1}: ${rewardText(reward)}`);
        screenSeason();
      }

      /* كل مباراة (عادية أو أونلاين) بتضيف نقط للباس: فوز 3، تعادل 1، خسارة 0 */
      const baseRecord = typeof recordGuestMatch === "function" ? recordGuestMatch : null;
      function addLocalSeasonPoints(goalsFor, goalsAgainst) {
        const s = seasonState();
        const before = claimableCount(s);
        s.played += 1;
        if (goalsFor > goalsAgainst) { s.wins += 1; s.points += 3; }
        else if (goalsFor === goalsAgainst) s.points += 1;
        writeJSON(PASS_KEY, s);
        if (claimableCount(s) > before) ggBell("GG PASS: مستوى جديد اتفتح، استلم جايزتك ⭐");
      }
      if (baseRecord) {
        recordGuestMatch = function (match, goalsFor, goalsAgainst) {
          const counts = !!(match && (match.mode === "ai" || match.mode === "online"));
          const c = counts ? srv() : null;
          const coinsBefore = guestProgress.coins;
          const result = baseRecord.apply(this, arguments);
          try {
            if (!counts) return result;
            if (!c) { addLocalSeasonPoints(goalsFor, goalsAgainst); return result; }
            /* اللاعب مسجّل دخول: المكافأة ونقط الباس بيعتمدها السيرفر (حد يومي). بنشيل المكافأة المحلية ونستنى رده. */
            const localReward = guestProgress.coins - coinsBefore;
            if (localReward > 0) { ggCoinTag("earn", "match_reward_adjust"); guestProgress.coins = coinsBefore; saveGuestProgress(); }
            const outcome = goalsFor > goalsAgainst ? "win" : goalsFor === goalsAgainst ? "draw" : "loss";
            /* بنبعت السكور، والسيرفر هو اللي يستنتج النتيجة ويدفع المكافأة.
               مفيش مكافأة بتتضاف من الموبايل للاعب المسجّل، حتى لو السيرفر ماردش. */
            const ticket = (window.__ggMatchTicket && window.__ggMatchTicket.mode === match.mode) ? window.__ggMatchTicket.id : null;
            window.__ggMatchTicket = null;
            c.rpc("gg_report_match", {
              p_mode: match.mode, p_result: outcome, p_ticket: ticket,
              p_goals_for: goalsFor, p_goals_against: goalsAgainst
            }).then(r => {
              if (!r || !r.ok) throw new Error(String((r && r.reason) || "report_failed"));
              if (r.state) applySeasonFromServer(r.state);
              if (Number.isFinite(Number(r.coins)) && typeof ggWalletAdoptServer === "function") ggWalletAdoptServer(Number(r.coins));
              if (r.reward > 0) toast(`مكافأة الماتش: +${r.reward.toLocaleString("en-US")} 🪙`);
              refreshBadges();
            }).catch(err => {
              const why = String((err && err.message) || "");
              if (why === "too_fast") toast("ماتشين ورا بعض أوي، الماتش ده ماتحسبش");
              else if (why === "lineup_not_owned") toast("في كروت في التشكيلة مش بتاعتك، الماتش ماتحسبش");
              else toast("الماتش ماتسجّلش، اتأكد من النت");
              refreshBadges();
            });
          } catch (error) { console.error("GG season:", error); }
          return result;
        };
      }

      /* ---------- كود حساب اللاعب + أكواد التفعيل ---------- */
      /* مفيش حسابات في اللعبة، فكل موبايل بيولّد لنفسه كود ثابت (GG-XXXX-XXXX).
         اللاعب يبعته مع طلب الشحن، والمالك بيضيف الرصيد يدويًا بس. */
      const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      function playerId() {
        let id = null;
        try { id = localStorage.getItem(PLAYER_ID_KEY); } catch (_) { }
        if (typeof id === "string" && /^GG-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(id)) return id;
        const rand = () => Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
        id = `GG-${rand()}-${rand()}`;
        try { localStorage.setItem(PLAYER_ID_KEY, id); } catch (_) { }
        return id;
      }
      /* ---------- شاشة GG ---------- */
      function screenSeason(noPush) {
        if (noPush !== true) _origPush(screenSeason);
        ensureStyle();
        const s = seasonState();
        const info = seasonInfo();
        const nextIndex = SEASON_TIERS.findIndex(t => s.points < t.pts);
        const done = nextIndex === -1;
        const prevPts = done ? 0 : (nextIndex === 0 ? 0 : SEASON_TIERS[nextIndex - 1].pts);
        const nextTier = done ? null : SEASON_TIERS[nextIndex];
        const barPct = done ? 100 : Math.min(100, Math.round((s.points - prevPts) / (nextTier.pts - prevPts) * 100));
        app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">GG PASS</span><span class="cnt">الموسم ${info.number} · باقي ${info.daysLeft} يوم</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="gp-hero">
    <i class="gp-hero-bg" aria-hidden="true"></i>
    <i class="gp-hero-scrim" aria-hidden="true"></i>
    <div class="gp-hero-txt">
      <b>GG Pass · الموسم ${info.number}</b>
      <small>${done ? "خلّصت كل مستويات الباس 🎉 · استنى الموسم الجديد" : `المستوى ${nextIndex + 1} · <bdi dir="ltr">${s.points - prevPts}/${nextTier.pts - prevPts} ${curU()}</bdi> للمستوى الجاي`}</small>
      <div class="gp-hero-bar"><i style="width:${barPct}%"></i><span dir="ltr">${barPct}%</span></div>
    </div>
    <button type="button" class="gp-hero-chip" id="pass-points-chip">
      <img src="assets/home/gg-coin-96.png" alt="" aria-hidden="true">
      <bdi dir="ltr"><b>${formatCoins(window.GGPoints ? window.GGPoints.balance() : 0)}</b><small>${curU()}</small></bdi>
      <span>شحن</span>
    </button>
  </div>
  <div class="gp-plus ${s.pro ? "owned" : ""}">
    <i class="gp-plus-bg" aria-hidden="true"></i>
    <i class="gp-plus-scrim" aria-hidden="true"></i>
    <div class="gp-plus-txt">
      <b>${s.pro ? "GG Pass Plus · مفعّل" : "GG Pass Plus"}</b>
      <p>المسار الذهبي ${s.pro ? "مفتوح" : "كامل"} · نقاطه جوه كروت المستويات</p>
    </div>
    <div class="gp-plus-art" aria-hidden="true">
      <img src="assets/pack-art/pack-spark.webp" alt="">
    </div>
    ${s.pro
      ? `<span class="gp-plus-price owned">✓ مفتوح</span>`
      : `<button class="gp-plus-price" id="season-pro-buy"><bdi dir="ltr">${formatCoins(PASS_PLUS_COST)} ${curU()}</bdi></button>`}
  </div>
  <div class="gp-plus-note">كل ${PASS_POINTS_EVERY} مستويات ترجّع <bdi dir="ltr">${formatCoins(PASS_POINTS_STEP)} ${curU()}</bdi> جوه كارت المستوى، مع الكوينز وفرص الفتح</div>
  ${s.pro ? "" : `<div class="gp-plus-note">${(window.GGPoints ? window.GGPoints.balance() : 0) >= PASS_PLUS_COST
    ? "رصيدك كافي · اضغط الزرار وتفتح المسار الذهبي"
    : `محتاج <bdi dir="ltr">${formatCoins(PASS_PLUS_COST - (window.GGPoints ? window.GGPoints.balance() : 0))} ${curU()}</bdi> كمان · اشحن من الشريط اللي فوق`}</div>`}
  <div class="gg-pass-track-head"><b>مستويات الموسم</b><small><bdi dir="ltr">${SEASON_TIERS.length}</bdi> مستوى</small></div>
  <div class="gg-pass-track">${SEASON_TIERS.map((t, i) => {
          const reached = s.points >= t.pts;
          const freeDone = s.claimedFree.includes(i);
          const proDone = s.claimedPro.includes(i);
          const freeReady = reached && !freeDone;
          const proReady = reached && s.pro && !proDone;
          /* العمود اللي فوق كل مستوى بيمتلئ بنسبة التقدم ناحية المستوى ده نفسه:
             لو فاضل 3 نقط من 8 يبقى العمود أخضر 62%، والمستويات اللي عدّت أخضر كامل. */
          const fromPts = i === 0 ? 0 : SEASON_TIERS[i - 1].pts;
          const linkFill = s.points >= t.pts ? 100
            : s.points <= fromPts ? 0
              : Math.max(0, Math.min(100, Math.round((s.points - fromPts) / (t.pts - fromPts) * 100)));
          return `<div class="gg-pass-tier ${reached ? "reached" : ""}">
    <i class="gg-pass-link" aria-hidden="true"><i style="--fill:${linkFill}%"></i></i>
    <span class="gg-pass-node" aria-hidden="true">${reached ? "✓" : i + 1}</span>
    <div class="gg-pass-body">
      <div class="gg-pass-tier-head"><b>المستوى ${i + 1}</b><span><bdi dir="ltr">${t.pts} ${curU()}</bdi></span></div>
      <div class="gg-pass-cells">
        <div class="gg-pass-cell"><small>مجاني</small><span class="gg-pass-reward">${rewardHTML(t.free)}</span>
        <button type="button" class="btn ${freeReady ? "gg-claim" : "g"} sm" data-season-claim="free:${i}" ${freeReady ? "" : "disabled"}>${freeDone ? "اتستلمت" : freeReady ? "استلم" : "مقفول"}</button></div>
        <div class="gg-pass-cell pro"><small>👑 ذهبي</small><span class="gg-pass-reward">${rewardHTML(t.pro)}</span>
        ${t.pro.points ? `<span class="gg-pass-pts"><bdi dir="ltr">+${formatCoins(t.pro.points)} ${curU()}</bdi></span>` : ""}
        <button type="button" class="btn ${proReady ? "gg-claim gold" : "g"} sm" data-season-claim="pro:${i}" ${proReady ? "" : "disabled"}>${proDone ? "اتستلمت" : s.pro ? (proReady ? "استلم" : "مقفول") : "🔒 ذهبي"}</button></div>
      </div>
    </div>
  </div>`;
        }).join("")}</div>
  ${s.prevPoints ? `<p class="note">${curU()} الموسم اللي فات: <bdi dir="ltr">${s.prevPoints}</bdi></p>` : ""}
  <div class="gg-season-prizes">
    <div class="gg-sp-head"><b>جوايز الموسم · ${SEASON_ROUNDS} جولة</b></div>
    <div class="gg-sp-row"><span>كل جولة</span><div><i>الأساسي · يورو + <bdi dir="ltr">10 ${curP()}</bdi></i></div></div>
    <div class="gg-sp-row"><span>مستويات <bdi dir="ltr">5 · 10 · 15 · 20 · 25 · 30</bdi></span><div><i class="gold">البلص · <bdi dir="ltr">+${formatCoins(PASS_POINTS_STEP)} ${curU()}</bdi></i><i>جوه كارت المستوى مع الكوينز وفرص الفتح</i></div></div>
    <div class="gg-sp-row"><span>جولة 25</span><div><i class="gold">البلص · باك <bdi dir="ltr">90</bdi></i><i>الأساسي · باك <bdi dir="ltr">85</bdi></i></div></div>
    <div class="gg-sp-row"><span>جولة 30</span><div><i class="gold">البلص · باك <bdi dir="ltr">93+</bdi></i><i>الأساسي · باك <bdi dir="ltr">90</bdi></i></div></div>
    <p class="gg-sp-foot">الموسم = شهر · ${SEASON_ROUNDS} جولة</p>
  </div>
  <button class="btn w mt" id="season-play">العب مباراة</button>`;
        $("bk").onclick = screenHome;
        $("season-play").onclick = screenModes;
        const passChip = $("pass-points-chip");
        if (passChip) passChip.onclick = () => {
          if (typeof window.screenGGPoints === "function") window.screenGGPoints("topup");
        };
        const proBuy = $("season-pro-buy");
        if (proBuy) proBuy.onclick = () => {
          const have = window.GGPoints ? window.GGPoints.balance() : 0;
          if (have < PASS_PLUS_COST) {
            toast(`محتاج ${formatCoins(PASS_PLUS_COST - have)} ${curU()} كمان`);
            if (typeof window.screenGGPoints === "function") window.screenGGPoints("topup");
            return;
          }
          if (!confirm(`تفتح GG Pass Plus بـ ${formatCoins(PASS_PLUS_COST)} ${curU()}؟`)) return;
          if (!window.GGPoints.spend(PASS_PLUS_COST, "pass_plus")) return toast("الرصيد مش كافي");
          const cur = seasonState();
          cur.pro = true;
          writeJSON(PASS_KEY, cur);
          toast("GG Pass Plus اتفتح ✓");
          screenSeason(true);
        };
        app.querySelectorAll("[data-season-claim]").forEach(b => b.onclick = () => {
          const parts = b.dataset.seasonClaim.split(":");
          claimSeasonTier(parts[0], Number(parts[1]));
        });
        if (noPush !== true) {
          const c = srv();
          if (c) c.rpc("gg_season_state", {}).then(st => {
            if (!st) return;
            const before = JSON.stringify(seasonState());
            applySeasonFromServer(st);
            if (JSON.stringify(seasonState()) !== before && $("season-play")) screenSeason(true);
          }).catch(() => { });
        }
      }
      window.screenSeason = screenSeason;

      /* ---------- شحن الكوينز (يدوي: تحويل محفظة + كود تفعيل) ---------- */
      function copyText(text, okMsg) {
        const done = () => toast(okMsg || "اتنسخ ✓");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, () => toast(text));
        } else {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand("copy"); done(); } catch (_) { toast(text); }
          ta.remove();
        }
      }

      /* نافذة خطوات الشحن لأي باقة: تحويل على المحفظة، إرسال الطلب واتساب، واستلام كود التفعيل */
      function showTopupDialog(item) {
        ensureStyle();
        document.getElementById("gg-topup-overlay")?.remove();
        const id = playerId();
        const name = item.name || `${formatCoins(item.coins)} 🪙`;
        const requestText = `طلب شحن في لعبة GG\nالباقة: ${name}\nالسعر: ${item.price}\nكود حسابي: ${id}\nرقم عملية التحويل: `;
        const waUrl = `https://wa.me/${TOPUP_WHATSAPP}?text=${encodeURIComponent(requestText)}`;
        const overlay = document.createElement("div");
        overlay.id = "gg-topup-overlay";
        overlay.className = "pick-overlay sale-overlay";
        overlay.innerHTML = `<div class="pick-dialog gg-topup-dialog" role="dialog" aria-modal="true">
      <h2 class="gg-topup-title">شحن ${esc(name)}</h2>
      <div class="gg-topup-steps">
        <div class="gg-topup-step"><span>1</span><p>حوّل <b>${esc(item.price)}</b> على رقم المحفظة <b dir="ltr">${esc(TOPUP_WALLET)}</b></p></div>
        <div class="gg-topup-step"><span>2</span><p>ابعت طلبك على واتساب مع صورة التحويل. كود حسابك: <b dir="ltr">${id}</b></p></div>
        <div class="gg-topup-step"><span>3</span><p>بعد ما نتأكد من التحويل بنضيف الرصيد لحسابك وهيوصلك إشعار</p></div>
      </div>
      <div class="pick-actions">
        <button class="btn w" id="gg-topup-wa" type="button">إرسال الطلب واتساب 💬</button>
        <button class="btn g w" id="gg-topup-copy" type="button">نسخ كود حسابي</button>
        <button class="btn g w" id="gg-topup-close" type="button">إغلاق</button>
      </div>
    </div>`;
        overlay.addEventListener("click", e => { if (e.target === overlay) overlay.remove(); });
        document.body.appendChild(overlay);
        overlay.querySelector("#gg-topup-close").onclick = () => overlay.remove();
        overlay.querySelector("#gg-topup-copy").onclick = () => copyText(id, "كود حسابك اتنسخ ✓");
        overlay.querySelector("#gg-topup-wa").onclick = () => window.open(waUrl, "_blank");
      }

      function screenTopup() {
        _origPush(screenTopup);
        ensureStyle();
        const id = playerId();
        app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">شحن الكوينز</span></div>
  <button class="btn g sm" id="bk">رجوع</button></div>
  <div class="wallet-badge">🪙 <b>${formatCoins(guestProgress.coins)}</b></div>
  <div class="gg-account"><small>كود حسابك · هتحتاجه في أي طلب شحن</small><b dir="ltr">${id}</b><button class="btn g sm" id="topup-copy-id" type="button">نسخ</button></div>
  <div class="sec-title">باقات الكوينز</div>
  <div class="gg-topup-grid">${TOPUP_PACKS.map(p => `<button type="button" class="gg-topup-pack" data-topup-pack="${esc(p.id)}">${p.badge ? `<span class="gg-topup-badge">${esc(p.badge)}</span>` : ""}<span class="gg-topup-coins">🪙</span><b>${formatCoins(p.coins)}</b><span class="gg-topup-price">${esc(p.price)}</span></button>`).join("")}</div>
  <button type="button" class="gg-topup-pass" id="topup-pass"><span class="gg-pass-hero-icon" aria-hidden="true">👑</span><div><b>⁦GG plus+⁩</b><small>جوايز أكبر في GG PASS · موسم كامل</small></div><span class="gg-topup-price">${esc(SEASON_PRO_PRICE)}</span></button>
  <p class="note">الشحن يدوي: بتحوّل على المحفظة وتبعت طلبك واتساب، وبعد ما نتأكد من التحويل بنضيف الرصيد لحسابك. الشحن بالأكواد اتقفل مؤقتًا لحد ما ننقله على السيرفر.</p>`;
        $("bk").onclick = screenHome;
        $("topup-copy-id").onclick = () => copyText(id, "كود حسابك اتنسخ ✓");
        app.querySelectorAll("[data-topup-pack]").forEach(b => b.onclick = () => {
          const pack = TOPUP_PACKS.find(p => p.id === b.dataset.topupPack);
          if (pack) showTopupDialog(pack);
        });
        $("topup-pass").onclick = () => showTopupDialog(PRO_PACK);
      }
      window.screenTopup = screenTopup;

      /* ---------- ستايل GG والشحن ---------- */
      function ensureStyle() {
        if (document.getElementById("gg-daily-style")) return;
        const st = document.createElement("style");
        st.id = "gg-daily-style";
        st.textContent = `
.daily-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin:8px 0}
.daily-btn{display:flex;flex-direction:column;gap:3px;padding:9px 10px;border:1px solid rgba(255,200,60,.3);border-radius:14px;background:linear-gradient(140deg,rgba(60,48,12,.9),rgba(24,20,8,.95));color:var(--tx);font:inherit;text-align:right;cursor:pointer;min-width:0}
.daily-btn b{font-size:12.5px;font-weight:900}
.daily-btn small{font-size:10px;color:var(--mu);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.daily-btn.ready{box-shadow:0 0 0 1px rgba(255,200,60,.6),0 0 14px rgba(255,200,60,.25)}
.daily-btn:active{transform:scale(.98)}
.gg-wallet-topup{cursor:pointer;transition:transform .15s ease}
.gg-wallet-topup:active{transform:scale(.97)}
.gg-wallet-plus{font-size:10px;font-weight:900;color:#04150d;background:var(--ac);border-radius:999px;padding:2px 7px;margin-inline-start:6px}
.gg-progress{height:12px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;margin:8px 0 12px;box-shadow:inset 0 1px 3px rgba(0,0,0,.35)}
.gg-progress i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#1db866,#5eeaa0);box-shadow:0 0 10px rgba(46,224,138,.35);transition:width .5s ease}
.gg-pass-next{display:flex;flex-direction:column;gap:2px;align-items:center;text-align:center;margin:4px 0 2px}
.gg-pass-next b{font-size:15px;font-weight:900}
.gg-pass-next small{font-size:11.5px;color:var(--mu)}
.gg-pass-hero{display:flex;align-items:center;gap:10px;padding:12px 14px;margin:6px 0 14px;border-radius:18px;border:1px solid rgba(245,197,66,.45);background:linear-gradient(135deg,rgba(90,66,10,.85),rgba(40,30,8,.92));box-shadow:0 8px 22px rgba(245,197,66,.12);position:relative;overflow:hidden}
.gg-pass-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,rgba(255,235,170,.14) 45%,transparent 60%);animation:gg-shine 3.2s ease-in-out infinite;pointer-events:none}
@keyframes gg-shine{0%{transform:translateX(120%)}60%,100%{transform:translateX(-120%)}}
.gg-pass-hero.owned{border-color:rgba(46,224,138,.4);background:linear-gradient(135deg,rgba(16,70,44,.85),rgba(8,30,20,.92));box-shadow:0 8px 22px rgba(46,224,138,.1)}
.gg-pass-hero.owned::after{display:none}
.gg-pass-hero-icon{font-size:26px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))}
.gg-pass-hero>div{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.gg-pass-hero b{font-size:14px;font-weight:900;color:#ffe9a8}
.gg-pass-hero.owned b{color:#9df0c4}
.gg-pass-hero small{font-size:11px;color:rgba(255,244,214,.75);line-height:1.6}
.gg-pass-hero.owned small{color:rgba(210,245,226,.75)}
.gg-pass-hero-btn{flex:none;border:none;border-radius:999px;padding:9px 16px;font:inherit;font-size:12.5px;font-weight:900;color:#3a2a00;background:linear-gradient(135deg,#ffe08a,#f0b72e);box-shadow:0 4px 12px rgba(240,183,46,.35);cursor:pointer;transition:transform .15s ease}
.gg-pass-hero-btn:active{transform:scale(.95)}
.gg-season-prizes{position:relative;margin:14px 0 2px;padding:12px 13px;border-radius:18px;border:1.5px solid rgba(245,196,81,.75);overflow:hidden;
  background:linear-gradient(180deg,rgba(6,10,16,.86),rgba(6,10,16,.94)),url(assets/pack-stadium/stadium-neon.webp) center top/cover no-repeat;
  box-shadow:0 8px 20px rgba(0,0,0,.45),0 0 18px rgba(245,196,81,.16)}
.gg-sp-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.gg-sp-head b{font-size:13.5px;font-weight:900;color:#ffe9a8;text-shadow:0 1px 6px rgba(0,0,0,.85)}
.gg-sp-head em{font-size:9.5px;font-weight:900;font-style:normal;color:#3a2a00;background:linear-gradient(135deg,#ffe08a,#f0b72e);border-radius:999px;padding:2px 8px;white-space:nowrap}
.gg-sp-row{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid rgba(255,255,255,.06)}
.gg-sp-row:first-of-type{border-top:none;padding-top:2px}
.gg-sp-row>span{flex:none;width:92px;font-size:11px;font-weight:900;color:var(--mu);line-height:1.5}
.gg-sp-row>span small{display:block;font-size:9.5px;font-weight:800;color:rgba(255,255,255,.35)}
.gg-sp-row>div{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.gg-sp-row i{font-style:normal;font-size:11px;font-weight:800;color:var(--tx);line-height:1.55;display:block}
.gg-sp-row i.gold{color:#f0d48a}
.gg-sp-foot{margin:8px 0 0;font-size:10px;color:var(--mu);text-align:center}
.gg-pass-track{display:flex;flex-direction:column;position:relative}
.gg-pass-track{padding-top:26px}
.gg-pass-tier{display:flex;gap:10px;align-items:flex-start;padding:7px 0;position:relative}
.gg-pass-link{position:absolute;inset-inline-start:16px;top:-24px;bottom:24px;width:3px;border-radius:2px;background:rgba(255,255,255,.09);z-index:0;pointer-events:none;overflow:hidden}
.gg-pass-link i{position:absolute;inset-inline:0;top:0;height:var(--fill,0%);border-radius:2px;background:linear-gradient(180deg,#5eeaa0,#1db866);box-shadow:0 0 8px rgba(46,224,138,.35);transition:height .45s ease}
.gg-pass-node{flex:none;width:35px;height:35px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:900;color:var(--mu);background:var(--card);border:2px solid rgba(255,255,255,.12);position:relative;z-index:1}
.gg-pass-tier.reached .gg-pass-node{color:#04150d;background:linear-gradient(135deg,#5eeaa0,#1db866);border-color:transparent;box-shadow:0 0 12px rgba(46,224,138,.4)}
.gg-pass-body{flex:1;min-width:0;border:1.5px solid rgba(255,255,255,.14);border-radius:16px;padding:10px 12px;transition:border-color .2s ease,box-shadow .2s ease;
  background:linear-gradient(180deg,rgba(6,12,18,.9),rgba(6,12,18,.97)),url(assets/pack-stadium/stadium-plain.webp) center top/cover no-repeat;overflow:hidden}
.gg-pass-tier.reached .gg-pass-body{border-color:rgba(46,224,138,.75);box-shadow:0 0 16px rgba(46,224,138,.18)}
.gg-pass-tier-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.gg-pass-tier-head b{font-size:13px;font-weight:900}
.gg-pass-tier-head span{font-size:11px;color:var(--mu);font-weight:700}
.gg-pass-cells{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.gg-pass-cell{display:flex;flex-direction:column;gap:5px;padding:8px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}
.gg-pass-cell>small{font-size:10px;color:var(--mu);font-weight:800}
.gg-pass-cell.pro{background:linear-gradient(180deg,rgba(245,197,66,.14),rgba(245,197,66,.05));border-color:rgba(245,197,66,.45)}
.gg-pass-cell.pro>small{color:#f0d48a}
.gg-pass-reward{font-size:11.5px;font-weight:800;line-height:1.5;min-height:17px;display:flex;flex-wrap:wrap;align-items:center;gap:2px 4px}
.gg-rw{white-space:nowrap}
.gg-rw-plus{font-style:normal;opacity:.75}
.gg-claim{animation:gg-claim-pulse 1.8s ease-in-out infinite}
.gg-claim.gold{background:linear-gradient(135deg,#f0c544,#d89b00);color:#3a2a00;border-color:transparent}
@keyframes gg-claim-pulse{0%,100%{box-shadow:0 0 0 0 rgba(46,224,138,.35)}50%{box-shadow:0 0 0 5px rgba(46,224,138,0)}}
.gg-account{display:flex;align-items:center;gap:8px;padding:10px 12px;margin:8px 0 4px;border:1px dashed rgba(46,224,138,.4);border-radius:14px;background:rgba(46,224,138,.05)}
.gg-account small{flex:1;min-width:0;font-size:10.5px;color:var(--mu);line-height:1.5}
.gg-account b{font-size:14px;font-weight:900;letter-spacing:1px}
.gg-topup-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:6px 0 12px}
.gg-topup-pack{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:16px 10px 12px;border:1px solid var(--line);border-radius:18px;background:linear-gradient(160deg,var(--card2),var(--card));color:var(--tx);font:inherit;cursor:pointer;transition:transform .15s ease,border-color .2s ease,box-shadow .2s ease}
.gg-topup-pack:active{transform:scale(.97)}
.gg-topup-pack:hover{border-color:rgba(46,224,138,.45);box-shadow:0 8px 20px rgba(46,224,138,.12)}
.gg-topup-coins{font-size:26px}
.gg-topup-pack b{font-size:15px;font-weight:900}
.gg-topup-badge{position:absolute;top:-8px;inset-inline-start:10px;font-size:9.5px;font-weight:900;color:#3a2a00;background:linear-gradient(135deg,#ffe08a,#f0b72e);border-radius:999px;padding:2px 8px;box-shadow:0 2px 6px rgba(0,0,0,.3)}
.gg-topup-price{font-size:12px;font-weight:900;color:var(--ac);background:rgba(46,224,138,.1);border-radius:999px;padding:3px 12px;margin-top:3px}
.gg-topup-pass{display:flex;align-items:center;gap:10px;width:100%;padding:12px 14px;margin:0 0 12px;border-radius:18px;border:1px solid rgba(245,197,66,.45);background:linear-gradient(135deg,rgba(90,66,10,.85),rgba(40,30,8,.92));color:var(--tx);font:inherit;text-align:right;cursor:pointer;position:relative;overflow:hidden;transition:transform .15s ease}
.gg-topup-pass:active{transform:scale(.98)}
.gg-topup-pass::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 30%,rgba(255,235,170,.14) 45%,transparent 60%);animation:gg-shine 3.2s ease-in-out infinite;pointer-events:none}
.gg-topup-pass>div{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.gg-topup-pass b{font-size:14px;font-weight:900;color:#ffe9a8}
.gg-topup-pass small{font-size:11px;color:rgba(255,244,214,.75)}
.gg-topup-pass .gg-topup-price{color:#3a2a00;background:linear-gradient(135deg,#ffe08a,#f0b72e)}
.gg-topup-dialog{max-width:360px;max-height:92vh;overflow:auto}
.gg-topup-dialog [hidden]{display:none!important}
.gg-topup-title{font-size:16px;font-weight:900;margin:0 0 10px;text-align:center}
.gg-topup-steps{display:flex;flex-direction:column;gap:10px;margin:4px 0 12px}
.gg-topup-step{display:flex;gap:10px;align-items:flex-start}
.gg-topup-step span{flex:none;width:24px;height:24px;border-radius:50%;background:rgba(46,224,138,.15);color:var(--ac);font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center}
.gg-topup-step p{margin:0;font-size:12.5px;line-height:1.8;color:var(--tx)}

/* ===== شاشة الباس بالتصميم الجديد: بانرات ستاد + أصول الباك ===== */
.gp-hero{position:relative;width:100%;aspect-ratio:2.05/1;border-radius:16px;overflow:hidden;isolation:isolate;margin:6px 0 12px;
  border:1.5px solid #2ee08a;box-shadow:0 0 0 1px rgba(46,224,138,.35),0 10px 22px rgba(0,0,0,.55),0 0 22px rgba(46,224,138,.28)}
.gp-hero-bg{position:absolute;inset:0;background:url(assets/pack-stadium/stadium-neon.webp) center/cover no-repeat;filter:brightness(.82) saturate(.95) contrast(1.06)}
.gp-hero-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,8,14,.74) 0%,rgba(4,8,14,.42) 40%,rgba(4,8,14,.55) 64%,rgba(4,8,14,.9) 100%)}
.gp-hero-txt{position:absolute;top:11px;right:14px;left:14px;z-index:2;text-align:right}
.gp-hero-txt b{display:block;font-size:19px;font-weight:900;color:#fff;line-height:1.25;text-shadow:0 2px 8px rgba(0,0,0,.85)}
.gp-hero-txt small{display:block;margin-top:4px;font-size:11.5px;line-height:1.6;color:rgba(255,255,255,.84);text-shadow:0 1px 6px rgba(0,0,0,.8)}
.gp-hero-days{font-size:10.5px!important;color:rgba(255,255,255,.62)!important}
.gp-hero-bar{position:relative;height:11px;margin:9px 0 6px;border-radius:999px;background:rgba(8,14,22,.72);overflow:hidden;box-shadow:inset 0 1px 3px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.12)}
.gp-hero-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#1db866,#5eeaa0);box-shadow:0 0 10px rgba(46,224,138,.5);transition:width .5s ease}
.gp-hero-bar span{position:absolute;inset-inline-end:6px;top:50%;transform:translateY(-50%);font-size:8.5px;font-weight:900;color:#eafff4;text-shadow:0 1px 3px rgba(0,0,0,.8)}
.gp-hero-chip{position:absolute;z-index:3;bottom:12px;inset-inline-start:14px;display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;
  border:1.5px solid rgba(245,196,81,.85);background:linear-gradient(180deg,rgba(58,44,10,.95),rgba(20,15,4,.96));color:#ffe9a8;font:inherit;font-size:12px;font-weight:900;cursor:pointer;
  box-shadow:0 5px 14px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.18)}
.gp-hero-chip img{width:16px;height:16px;border-radius:50%}
.gp-hero-chip b{font-size:12.5px}
.gp-hero-chip small{font-size:9.5px;opacity:.8;margin-inline-start:3px}
.gp-hero-chip>span{font-size:10px;font-weight:900;color:#04150d;background:var(--ac);border-radius:999px;padding:2px 7px}
.gp-hero-chip:active{transform:scale(.97)}

.gp-plus{position:relative;width:100%;aspect-ratio:2.32/1;border-radius:16px;overflow:hidden;isolation:isolate;margin:0 0 8px;
  border:1.5px solid #ffd479;box-shadow:0 0 0 1px rgba(255,212,121,.35),0 10px 22px rgba(0,0,0,.55),0 0 22px rgba(255,212,121,.3)}
.gp-plus.owned{border-color:#2ee08a;box-shadow:0 0 0 1px rgba(46,224,138,.35),0 10px 22px rgba(0,0,0,.5),0 0 20px rgba(46,224,138,.25)}
.gp-plus-bg{position:absolute;inset:0;background:url(assets/pack-stadium/stadium-plain.webp) center/cover no-repeat;filter:brightness(.8) saturate(.95) contrast(1.06)}
.gp-plus-scrim{position:absolute;inset:0;z-index:1;background:linear-gradient(180deg,rgba(4,8,14,.72) 0%,rgba(4,8,14,.42) 38%,rgba(4,8,14,.5) 62%,rgba(4,8,14,.88) 100%)}
.gp-plus-txt{position:absolute;top:11px;right:114px;left:14px;z-index:2;text-align:right}
.gp-plus-txt b{display:block;font-size:17px;font-weight:900;color:#fff;line-height:1.25;text-shadow:0 2px 8px rgba(0,0,0,.85)}
.gp-plus-txt p{margin:3px 0 0;font-size:11px;line-height:1.5;color:rgba(255,255,255,.8);text-shadow:0 1px 6px rgba(0,0,0,.8)}
.gp-plus-art{position:absolute;right:11px;top:50%;width:88px;height:124px;z-index:2;transform:translateY(-50%)}
.gp-plus-art img{width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 8px 14px rgba(0,0,0,.6))}
.gp-plus-art-label{position:absolute;left:50%;bottom:17%;transform:translateX(-50%);min-width:60%;padding:2px 8px 3px;border-radius:8px;
  background:linear-gradient(180deg,rgba(3,7,12,.9),rgba(3,7,12,.58));box-shadow:inset 0 0 0 1px rgba(255,224,150,.9),0 2px 8px rgba(0,0,0,.6);
  color:#fff0c6;font-size:13px;font-weight:900;line-height:1.3;text-align:center;text-shadow:0 1px 3px rgba(0,0,0,.85)}
.gp-plus-price{position:absolute;left:44%;bottom:12px;transform:translateX(-50%);z-index:3;display:inline-flex;align-items:center;justify-content:center;gap:8px;
  min-width:46%;padding:8px 16px;border-radius:999px;border:1.5px solid rgba(245,196,81,.9);background:linear-gradient(180deg,rgba(58,44,10,.95),rgba(20,15,4,.96));
  color:#ffe9a8;font:inherit;font-size:16px;font-weight:900;cursor:pointer;white-space:nowrap;box-shadow:0 5px 14px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.2)}
.gp-plus-price:active{transform:translateX(-50%) scale(.97)}
.gp-plus-price.owned{cursor:default;border-color:rgba(46,224,138,.85);background:linear-gradient(180deg,rgba(12,58,36,.95),rgba(6,26,16,.96));color:#9df0c4}
.gp-plus-note{margin:0 2px 10px;font-size:10.5px;line-height:1.7;color:var(--mu);text-align:center}

.gg-pass-track-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 2px 7px}
.gg-pass-track-head b{font-size:13.5px;font-weight:900;color:#ffe9a8}
.gg-pass-track-head small{font-size:10px;color:var(--mu);font-weight:700}
.gg-pass-pts{display:inline-flex;align-items:center;justify-content:center;align-self:flex-start;margin-top:1px;padding:2px 7px;border-radius:8px;
  background:linear-gradient(180deg,rgba(58,44,10,.95),rgba(20,15,4,.95));box-shadow:inset 0 0 0 1px rgba(255,224,150,.85);
  color:#ffe9a8;font-size:10.5px;font-weight:900;white-space:nowrap}
`;
        document.head.appendChild(st);
      }

      /* زرار GG PASS في الرئيسية (جنب زرار ابدأ اللعب) + رصيد الكوينز بيفتح شاشة الشحن */
      const baseHome = typeof window.screenHome === "function" ? window.screenHome : null;
      if (baseHome) {
        window.screenHome = function screenHome() {
          baseHome();
          try {
            const home = app.querySelector(".start-screen");
            if (!home) return;
            ensureStyle();
            const passBtn = home.querySelector("#home-season");
            if (passBtn) {
              passBtn.classList.toggle("ready", claimableCount(seasonState()) > 0);
              passBtn.onclick = screenSeason;
            }
            /* حالة اليوم من السيرفر أول ما الرئيسية تترسم */
            refreshDaily();
            const wallet = home.querySelector(".brand-wallet");
            if (wallet && !wallet.dataset.topupBound) {
              wallet.dataset.topupBound = "1";
              wallet.classList.add("gg-wallet-topup");
              wallet.setAttribute("role", "button");
              wallet.title = "شحن الكوينز";
              wallet.onclick = () => screenTopup();
            }
          } catch (error) { console.error("GG season home:", error); }
        };
      }
    })();


