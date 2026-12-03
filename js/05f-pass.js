/* ================= GG PASS + TOP-UP · 05f-pass.js ================= */
/* اتقسم من 05c-market.js: الهدية اليومية، باس GG (المستويات + المسار الذهبي ⁦GG plus+⁩)،
   وشحن الكوينز (كود حساب اللاعب + أكواد التفعيل + لوحة مالك اللعبة).
   كل حاجة هنا محلية على الجهاز زي الأول، ومفيش أي سيرفر. */

/* ================= هدية يومية + GG + شحن الكوينز (محلي، من غير سيرفر) ================= */
    /* كله متخزن على الجهاز. التاريخ بيتاخد من ساعة الموبايل، فمش محمي من تغيير الساعة.
       الترتيب الحقيقي بين اللاعبين محتاج سيرفر. */
    (function () {
      const DAILY_KEY = "gg_daily_v1";
      const SEASON_KEY = "gg_season_v1";
      const PLAYER_ID_KEY = "gg_player_id";
      const REDEEMED_KEY = "gg_redeemed_v1";

      /* ================= إعدادات الشحن (عدّل من هنا بس) ================= */
      const TOPUP_WALLET = "01122841726";          /* رقم المحفظة اللي اللاعب بيحوّل عليها الفلوس */
      const TOPUP_WHATSAPP = "201122841726";       /* رقم الواتساب اللي بتوصله طلبات الشحن (بكود الدولة من غير +) */
      const OWNER_PIN = "01153220901";                    /* الرقم السري لدخول لوحة مالك اللعبة — غيّره لرقم تعرفه */
      const OWNER_SECRET = "gg-2026-owner-secret"; /* كلمة بتدخل في توليد أكواد التفعيل — غيّرها لأي كلام طويل */
      const SEASON_PRO_PRICE = "75 ج.م";           /* سعر ⁦GG plus+⁩ للموسم */
      const TOPUP_PACKS = [                        /* باقات الكوينز: عدّل الأرقام والأسعار براحتك */
        { id: "coins_100k", coins: 100000, price: "25 ج.م" },
        { id: "coins_300k", coins: 300000, price: "60 ج.م", badge: "الأكثر شعبية" },
        { id: "coins_750k", coins: 750000, price: "120 ج.م" },
        { id: "coins_2m", coins: 2000000, price: "250 ج.م", badge: "أفضل قيمة" }
      ];
      const PRO_PACK = { id: "season_pro", name: "⁦GG plus+⁩", price: SEASON_PRO_PRICE };
      /* ================================================================== */

      /* GG: 20 مستوى، كل مستوى 8 نقط (فوز 3 · تعادل 1 · خسارة 0)، والموسم 30 يوم وبيتجدد لوحده.
         free = جايزة المسار المجاني، pro = جايزة المسار الذهبي. packs = فرص فتح حزم مجانية. */
      const SEASON_DAYS = 30;
      const SEASON_EPOCH = new Date(2026, 11, 1).getTime(); /* أول موسم يبدأ 1 ديسمبر 2026 */
      const SEASON_TIERS = [
        { pts: 8,   free: { coins: 25000 },            pro: { coins: 75000 } },
        { pts: 16,  free: { coins: 30000 },            pro: { coins: 90000 } },
        { pts: 24,  free: { coins: 35000 },            pro: { coins: 105000 } },
        { pts: 32,  free: { coins: 40000 },            pro: { coins: 120000 } },
        { pts: 40,  free: { coins: 50000, packs: 1 },  pro: { coins: 150000, packs: 1 } },
        { pts: 48,  free: { coins: 60000 },            pro: { coins: 180000 } },
        { pts: 56,  free: { coins: 70000 },            pro: { coins: 210000 } },
        { pts: 64,  free: { coins: 80000 },            pro: { coins: 240000 } },
        { pts: 72,  free: { coins: 90000 },            pro: { coins: 270000 } },
        { pts: 80,  free: { coins: 100000, packs: 1 }, pro: { coins: 300000, packs: 2 } },
        { pts: 88,  free: { coins: 110000 },           pro: { coins: 330000 } },
        { pts: 96,  free: { coins: 120000 },           pro: { coins: 360000 } },
        { pts: 104, free: { coins: 130000 },           pro: { coins: 390000 } },
        { pts: 112, free: { coins: 140000 },           pro: { coins: 420000 } },
        { pts: 120, free: { coins: 150000, packs: 1 }, pro: { coins: 450000, packs: 2 } },
        { pts: 128, free: { coins: 175000 },           pro: { coins: 525000 } },
        { pts: 136, free: { coins: 200000 },           pro: { coins: 600000 } },
        { pts: 144, free: { coins: 250000 },           pro: { coins: 750000 } },
        { pts: 152, free: { coins: 300000 },           pro: { coins: 900000 } },
        { pts: 160, free: { coins: 500000, packs: 2 }, pro: { coins: 1500000, packs: 3 } }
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
      const safeList = v => Array.isArray(v) ? v.filter(Number.isSafeInteger) : [];

      /* ---------- الهدية اليومية ---------- */
      const DAILY_REWARDS = [20000, 30000, 40000, 50000, 60000, 80000, 250000];
      function dailyState() {
        const s = readJSON(DAILY_KEY, { last: "", streak: 0 });
        return { last: typeof s.last === "string" ? s.last : "", streak: Number.isSafeInteger(s.streak) && s.streak >= 0 ? s.streak : 0 };
      }
      function dailyInfo() {
        const s = dailyState();
        const canClaim = s.last !== today();
        const nextStreak = canClaim ? (s.last === yesterday() ? (s.streak % 7) + 1 : 1) : s.streak;
        return { canClaim, nextStreak, reward: DAILY_REWARDS[nextStreak - 1], state: s };
      }
      function claimDaily(after) {
        const info = dailyInfo();
        if (!info.canClaim) return toast("استلمت هدية النهاردة، تعالى بكرة");
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - info.reward) return toast("رصيدك وصل للحد الأقصى للكوينز");
        const before = guestProgress.coins;
        guestProgress.coins += info.reward;
        if (!saveGuestProgress()) { guestProgress.coins = before; return; }
        writeJSON(DAILY_KEY, { last: today(), streak: info.nextStreak });
        toast(`هدية اليوم ${info.nextStreak}: +${formatCoins(info.reward)} 🪙`);
        ggBell(`هدية اليوم ${info.nextStreak}: +${formatCoins(info.reward)} 🪙`);
        (typeof after === "function" ? after : screenHome)();
      }
      /* لنافذة الهدايا في الهيدر: الهدية اليومية بتتستلم من هناك */
      window.GGDaily = { info: dailyInfo, claim: claimDaily };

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
        const s = readJSON(SEASON_KEY, null);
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
          guestProgress.coins += coins;
          if (!saveGuestProgress()) { guestProgress.coins -= coins; return false; }
        }
        if (packs) { freePackChances += packs; savePackChances(); }
        if (typeof window.ggRefreshHeaderBadges === "function") window.ggRefreshHeaderBadges();
        return true;
      }
      function claimSeasonTier(track, index) {
        const s = seasonState();
        const tier = SEASON_TIERS[index];
        if (!tier || s.points < tier.pts) return;
        if (track === "pro" && !s.pro) return;
        const claimed = track === "pro" ? s.claimedPro : s.claimedFree;
        if (claimed.includes(index)) return;
        const reward = track === "pro" ? tier.pro : tier.free;
        if (!grantReward(reward)) return;
        claimed.push(index);
        writeJSON(SEASON_KEY, s);
        toast(`جايزة المستوى ${index + 1}: ${rewardText(reward)}`);
        ggBell(`GG PASS · المستوى ${index + 1}: ${rewardText(reward)}`);
        screenSeason();
      }

      /* كل مباراة (عادية أو أونلاين) بتضيف نقط للباس: فوز 3، تعادل 1، خسارة 0 */
      const baseRecord = typeof recordGuestMatch === "function" ? recordGuestMatch : null;
      if (baseRecord) {
        recordGuestMatch = function (match, goalsFor, goalsAgainst) {
          const result = baseRecord.apply(this, arguments);
          try {
            if (match && (match.mode === "ai" || match.mode === "online")) {
              const s = seasonState();
              const before = claimableCount(s);
              s.played += 1;
              if (goalsFor > goalsAgainst) { s.wins += 1; s.points += 3; }
              else if (goalsFor === goalsAgainst) s.points += 1;
              writeJSON(SEASON_KEY, s);
              if (claimableCount(s) > before) ggBell("GG PASS: مستوى جديد اتفتح، استلم جايزتك ⭐");
            }
          } catch (error) { console.error("GG season:", error); }
          return result;
        };
      }

      /* ---------- كود حساب اللاعب + أكواد التفعيل ---------- */
      /* مفيش حسابات في اللعبة، فكل موبايل بيولّد لنفسه كود ثابت (GG-XXXX-XXXX).
         اللاعب يبعته مع طلب الشحن، ومالك اللعبة يولّد منه كود تفعيل مخصوص للجهاز ده بس. */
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
      const normalizeCode = value => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      function fnv1a(str, seed) {
        let h = seed >>> 0;
        for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
        return h >>> 0;
      }
      /* كود التفعيل: 10 حروف = رقم الشراء (01-99) + 8 حروف بتتولّد من كود اللاعب + الباقة + رقم الشراء + كلمة السر.
         رقم الشراء بيخلي كل عملية شراء ليها كود مختلف، حتى لو نفس اللاعب اشترى نفس الباقة مرتين.
         أي جهاز يقدر يتحقق من الكود لوحده. */
      function activationCode(playerCode, packId, serial) {
        const norm = normalizeCode(playerCode);
        const s = String(serial).padStart(2, "0").slice(-2);
        const h1 = fnv1a(`GG1|${norm}|${packId}|${s}|${OWNER_SECRET}`, 2166136261);
        const h2 = fnv1a(`GG2|${packId}|${s}|${norm}|${OWNER_SECRET}`, 4025233613);
        let out = "";
        for (let i = 0; i < 8; i++) {
          const byte = (i < 4 ? h1 >>> (i * 8) : h2 >>> ((i - 4) * 8)) & 255;
          out += CODE_ALPHABET[byte % CODE_ALPHABET.length];
        }
        return s + out;
      }
      /* 0123456789 → 01-2345-6789 */
      const fmtActivation = c => `${c.slice(0, 2)}-${c.slice(2, 6)}-${c.slice(6)}`;
      const topupItems = () => TOPUP_PACKS.concat([PRO_PACK]);
      const readRedeemed = () => {
        try { const v = JSON.parse(localStorage.getItem(REDEEMED_KEY) || "[]"); return Array.isArray(v) ? v.filter(x => typeof x === "string") : []; }
        catch (_) { return []; }
      };

      /* ---------- شاشة GG ---------- */
      function screenSeason() {
        _origPush(screenSeason);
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
  <div class="gg-pass-next">${done
    ? `<b>خلّصت كل مستويات الباس 🎉</b><small>استنى الموسم الجديد</small>`
    : `<b>المستوى ${nextIndex + 1}</b><small>${s.points - prevPts}/${nextTier.pts - prevPts} نقط للمستوى الجاي</small>`}</div>
  <div class="gg-progress"><i style="width:${barPct}%"></i></div>
  ${s.pro
    ? `<div class="gg-pass-hero owned"><span class="gg-pass-hero-icon" aria-hidden="true">👑</span><div><b>⁦GG plus+⁩ مفعّل</b><small>جوايز المسار الذهبي مفتوحة ليك الموسم ده</small></div></div>`
    : `<div class="gg-pass-hero"><span class="gg-pass-hero-icon" aria-hidden="true">👑</span><div><b>⁦GG plus+⁩</b><small>جوايز أكبر في كل مستوى + فرص فتح حزم إضافية</small></div><button class="gg-pass-hero-btn" id="season-pro-buy">${SEASON_PRO_PRICE}</button></div>`}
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
      <div class="gg-pass-tier-head"><b>المستوى ${i + 1}</b><span>${t.pts} نقطة</span></div>
      <div class="gg-pass-cells">
        <div class="gg-pass-cell"><small>مجاني</small><span class="gg-pass-reward">${rewardText(t.free)}</span>
        <button type="button" class="btn ${freeReady ? "gg-claim" : "g"} sm" data-season-claim="free:${i}" ${freeReady ? "" : "disabled"}>${freeDone ? "اتستلمت" : freeReady ? "استلم" : "مقفول"}</button></div>
        <div class="gg-pass-cell pro"><small>👑 ذهبي</small><span class="gg-pass-reward">${rewardText(t.pro)}</span>
        <button type="button" class="btn ${proReady ? "gg-claim gold" : "g"} sm" data-season-claim="pro:${i}" ${proReady ? "" : "disabled"}>${proDone ? "اتستلمت" : s.pro ? (proReady ? "استلم" : "مقفول") : "🔒 ذهبي"}</button></div>
      </div>
    </div>
  </div>`;
        }).join("")}</div>
  ${s.prevPoints ? `<p class="note">نقط الموسم اللي فات: ${s.prevPoints}</p>` : ""}
  <button class="btn w mt" id="season-play">العب مباراة</button>`;
        $("bk").onclick = screenHome;
        $("season-play").onclick = screenModes;
        const proBuy = $("season-pro-buy");
        if (proBuy) proBuy.onclick = () => showTopupDialog(PRO_PACK);
        app.querySelectorAll("[data-season-claim]").forEach(b => b.onclick = () => {
          const parts = b.dataset.seasonClaim.split(":");
          claimSeasonTier(parts[0], Number(parts[1]));
        });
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
        <div class="gg-topup-step"><span>3</span><p>بعد ما نتأكد من التحويل هيوصلك <b>كود تفعيل</b>، تدخله في شاشة الشحن ويوصلك الشحن فورًا</p></div>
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

      function grantTopupItem(item) {
        if (item.id === PRO_PACK.id) {
          const s = seasonState();
          if (s.pro) { toast("⁦GG plus+⁩ مفعّل أصلاً للموسم ده"); return false; }
          s.pro = true;
          writeJSON(SEASON_KEY, s);
          toast("مبروك! ⁦GG plus+⁩ اتفعّل 👑");
          ggBell("⁦GG plus+⁩ اتفعّل 👑 · جوايز المسار الذهبي مفتوحة");
          return true;
        }
        if (guestProgress.coins > Number.MAX_SAFE_INTEGER - item.coins) { toast("رصيدك وصل للحد الأقصى للكوينز"); return false; }
        const before = guestProgress.coins;
        guestProgress.coins += item.coins;
        if (!saveGuestProgress()) { guestProgress.coins = before; return false; }
        toast(`اتشحن حسابك: +${formatCoins(item.coins)} 🪙`);
        ggBell(`شحن كوينز: +${formatCoins(item.coins)} 🪙`);
        return true;
      }

      function redeemTopupCode(raw) {
        let code = normalizeCode(raw);
        if (code.length === 9) code = "0" + code; /* لو رقم الشراء اتكتب خانة واحدة: 1-XXXX-XXXX */
        if (code.length !== 10) return toast("الكود مش صحيح، تأكد من الأرقام والحروف");
        const redeemed = readRedeemed();
        if (redeemed.includes(code)) return toast("الكود ده اتستخدم قبل كده");
        const id = playerId();
        const serial = code.slice(0, 2);
        const item = topupItems().find(it => activationCode(id, it.id, serial) === code);
        if (!item) return toast("الكود مش صحيح لحسابك");
        if (!grantTopupItem(item)) return;
        redeemed.push(code);
        writeJSON(REDEEMED_KEY, redeemed);
        screenTopup();
      }

      /* لوحة مالك اللعبة: بعد ما يتأكد من تحويل اللاعب، يولّد من هنا كود التفعيل ويبعته له */
      function openOwnerConsole() {
        ensureStyle();
        document.getElementById("gg-topup-overlay")?.remove();
        const overlay = document.createElement("div");
        overlay.id = "gg-topup-overlay";
        overlay.className = "pick-overlay sale-overlay";
        overlay.innerHTML = `<div class="pick-dialog gg-topup-dialog" role="dialog" aria-modal="true">
      <h2 class="gg-topup-title">🔐 لوحة مالك اللعبة</h2>
      <div class="gg-owner-pin">
        <input id="gg-owner-pin-input" type="password" inputmode="numeric" dir="ltr" placeholder="الرقم السري" autocomplete="off">
        <button class="btn" id="gg-owner-enter" type="button">دخول</button>
      </div>
      <div class="gg-owner-box" id="gg-owner-box" hidden>
        <label class="gg-owner-label">كود حساب اللاعب</label>
        <input id="gg-owner-player" dir="ltr" placeholder="GG-XXXX-XXXX" autocomplete="off">
        <label class="gg-owner-label">رقم الشراء (01 · 02 · 03 ...)</label>
        <input id="gg-owner-serial" dir="ltr" inputmode="numeric" maxlength="2" placeholder="01" autocomplete="off">
        <label class="gg-owner-label">الباقة</label>
        <select id="gg-owner-pack">${topupItems().map(it => `<option value="${esc(it.id)}">${esc(it.name || formatCoins(it.coins) + " 🪙")} · ${esc(it.price)}</option>`).join("")}</select>
        <button class="btn w" id="gg-owner-gen" type="button">توليد كود التفعيل</button>
        <div class="gg-owner-result" id="gg-owner-result" hidden>
          <small>ابعت الكود ده للاعب · كل شراء جديد بياخد رقم أعلى</small>
          <b dir="ltr" id="gg-owner-code"></b>
          <button class="btn g sm" id="gg-owner-copy" type="button">نسخ الكود</button>
        </div>
      </div>
      <div class="pick-actions"><button class="btn g w" id="gg-topup-close" type="button">إغلاق</button></div>
    </div>`;
        overlay.addEventListener("click", e => { if (e.target === overlay) overlay.remove(); });
        document.body.appendChild(overlay);
        overlay.querySelector("#gg-topup-close").onclick = () => overlay.remove();
        overlay.querySelector("#gg-owner-enter").onclick = () => {
          const pin = overlay.querySelector("#gg-owner-pin-input").value.trim();
          if (pin !== OWNER_PIN) return toast("الرقم السري غلط");
          overlay.querySelector(".gg-owner-pin").hidden = true;
          overlay.querySelector("#gg-owner-box").hidden = false;
        };
        overlay.querySelector("#gg-owner-gen").onclick = () => {
          const code = normalizeCode(overlay.querySelector("#gg-owner-player").value);
          if (!/^GG[A-Z0-9]{8}$/.test(code)) return toast("اكتب كود اللاعب صح: GG-XXXX-XXXX");
          const serialBox = overlay.querySelector("#gg-owner-serial");
          const serialRaw = normalizeCode(serialBox.value || "01");
          if (!/^[0-9]{1,2}$/.test(serialRaw)) return toast("رقم الشراء أرقام بس، من 1 لـ 99");
          const serial = parseInt(serialRaw, 10);
          if (serial < 1 || serial > 99) return toast("رقم الشراء من 1 لـ 99");
          const packId = overlay.querySelector("#gg-owner-pack").value;
          const activation = activationCode(code, packId, serial);
          const shown = fmtActivation(activation);
          const result = overlay.querySelector("#gg-owner-result");
          result.hidden = false;
          overlay.querySelector("#gg-owner-code").textContent = shown;
          overlay.querySelector("#gg-owner-copy").onclick = () => copyText(shown, "كود التفعيل اتنسخ ✓");
          if (serial < 99) serialBox.value = String(serial + 1).padStart(2, "0");
        };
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
  <div class="sec-title">عندك كود تفعيل؟</div>
  <div class="gg-redeem"><input id="redeem-input" dir="ltr" placeholder="00-XXXX-XXXX" autocomplete="off" autocapitalize="characters" maxlength="14"><button class="btn" id="redeem-btn" type="button">تفعيل</button></div>
  <p class="note">الشحن يدوي: بتحوّل على المحفظة وتبعت طلبك واتساب، وبعد التأكيد بيوصلك كود تفعيل تدخله هنا.</p>
  <button class="gg-owner-link" id="topup-owner" type="button">🔐 مالك اللعبة</button>`;
        $("bk").onclick = screenHome;
        $("topup-copy-id").onclick = () => copyText(id, "كود حسابك اتنسخ ✓");
        app.querySelectorAll("[data-topup-pack]").forEach(b => b.onclick = () => {
          const pack = TOPUP_PACKS.find(p => p.id === b.dataset.topupPack);
          if (pack) showTopupDialog(pack);
        });
        $("topup-pass").onclick = () => showTopupDialog(PRO_PACK);
        $("redeem-btn").onclick = () => redeemTopupCode($("redeem-input").value);
        $("redeem-input").addEventListener("keydown", e => { if (e.key === "Enter") redeemTopupCode($("redeem-input").value); });
        $("topup-owner").onclick = openOwnerConsole;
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
.gg-pass-track{display:flex;flex-direction:column;position:relative}
.gg-pass-track{padding-top:26px}
.gg-pass-tier{display:flex;gap:10px;align-items:flex-start;padding:7px 0;position:relative}
.gg-pass-link{position:absolute;inset-inline-start:16px;top:-24px;bottom:24px;width:3px;border-radius:2px;background:rgba(255,255,255,.09);z-index:0;pointer-events:none;overflow:hidden}
.gg-pass-link i{position:absolute;inset-inline:0;top:0;height:var(--fill,0%);border-radius:2px;background:linear-gradient(180deg,#5eeaa0,#1db866);box-shadow:0 0 8px rgba(46,224,138,.35);transition:height .45s ease}
.gg-pass-node{flex:none;width:35px;height:35px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:900;color:var(--mu);background:var(--card);border:2px solid rgba(255,255,255,.12);position:relative;z-index:1}
.gg-pass-tier.reached .gg-pass-node{color:#04150d;background:linear-gradient(135deg,#5eeaa0,#1db866);border-color:transparent;box-shadow:0 0 12px rgba(46,224,138,.4)}
.gg-pass-body{flex:1;min-width:0;border:1px solid var(--line);border-radius:16px;background:var(--card);padding:10px 12px;transition:border-color .2s ease}
.gg-pass-tier.reached .gg-pass-body{border-color:rgba(46,224,138,.3)}
.gg-pass-tier-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.gg-pass-tier-head b{font-size:13px;font-weight:900}
.gg-pass-tier-head span{font-size:11px;color:var(--mu);font-weight:700}
.gg-pass-cells{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.gg-pass-cell{display:flex;flex-direction:column;gap:5px;padding:8px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}
.gg-pass-cell>small{font-size:10px;color:var(--mu);font-weight:800}
.gg-pass-cell.pro{background:rgba(245,197,66,.07);border-color:rgba(245,197,66,.22)}
.gg-pass-cell.pro>small{color:#f0d48a}
.gg-pass-reward{font-size:11.5px;font-weight:800;line-height:1.5;min-height:17px}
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
.gg-redeem{display:flex;gap:8px;margin:6px 0 10px}
.gg-redeem input{flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:inherit;font-size:14px;font-weight:900;letter-spacing:2px;text-align:center}
.gg-redeem input:focus{outline:none;border-color:var(--ac)}
.gg-owner-link{display:block;margin:14px auto 4px;background:none;border:none;color:var(--mu);font:inherit;font-size:11px;cursor:pointer;opacity:.7}
.gg-topup-dialog{max-width:360px;max-height:92vh;overflow:auto}
.gg-topup-dialog [hidden]{display:none!important}
.gg-topup-title{font-size:16px;font-weight:900;margin:0 0 10px;text-align:center}
.gg-topup-steps{display:flex;flex-direction:column;gap:10px;margin:4px 0 12px}
.gg-topup-step{display:flex;gap:10px;align-items:flex-start}
.gg-topup-step span{flex:none;width:24px;height:24px;border-radius:50%;background:rgba(46,224,138,.15);color:var(--ac);font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center}
.gg-topup-step p{margin:0;font-size:12.5px;line-height:1.8;color:var(--tx)}
.gg-owner-pin{display:flex;gap:8px;margin:8px 0}
.gg-owner-pin input{flex:1;min-width:0;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:inherit;text-align:center;letter-spacing:3px}
.gg-owner-box{display:flex;flex-direction:column;gap:8px;margin:6px 0}
.gg-owner-label{font-size:11px;color:var(--mu);font-weight:800}
.gg-owner-box input,.gg-owner-box select{padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:inherit}
.gg-owner-box input{text-align:center;letter-spacing:2px;font-weight:900}
.gg-owner-result{display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px;border:1px dashed rgba(46,224,138,.4);border-radius:14px;background:rgba(46,224,138,.05)}
.gg-owner-result small{font-size:11px;color:var(--mu)}
.gg-owner-result b{font-size:20px;font-weight:900;letter-spacing:2px;color:var(--ac)}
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

