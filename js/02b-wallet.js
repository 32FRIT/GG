/* ================= WALLET · js/02b-wallet.js ================= */
/* محفظة الكوينز: قراءة/كتابة محلية، طابور التغييرات، والمزامنة مع السيرفر
   (gg_coins_apply). بيتحمّل بعد 02-helpers لأنه بيستخدم ggAuditLastSync. */

    const GG_WALLET_KEY = "gg_wallet_v1";
    /* مصدر كل حركة كوينز. السيرفر بيسجّل المصدر مع كل حركة، وأي حركة من غير
       مصدر معروف تتحسب "من غير مصدر" وبتظهر في استعلام المراجعة. الوسم بيفضل
       شغال لحد ما حاجة تانية تعلّمه، عشان حركة بترجع (rollback) تاخد نفس مصدرها. */
    /* owner_gift / purchase / market_* بقت مصادر سيرفر: gg_coins_apply بيرفضها من
       الكلاينت (source_server_only)، فمفيش لزوم نعلّمها هنا. */
    const GG_COIN_SOURCES = { earn: 1, spend: 1, refund: 1, release: 1 };
    function ggCoinTag(source, ref) {
      if (!GG_COIN_SOURCES[source]) return;
      window.__ggCoinReason = source;
      window.__ggCoinRef = ref === undefined ? "" : String(ref);
    }
    window.ggCoinTag = ggCoinTag;
    let ggWalletServer = null;      /* الرصيد المتوقع بعد كل التغييرات اللي في الطابور · null = لسه بنسأل */
    let ggWalletConfirmed = null;   /* آخر رقم قاله السيرفر نفسه (بنرجعله لو رفض) */
    let ggWalletQueue = [];         /* تغييرات لسه ماوصلتش للسيرفر */
    let ggWalletBusy = false, ggWalletTimer = null, ggWalletAdopt = false;
    let ggWalletSyncAt = null;
    /* أي تغييرات لسه في الطابور من آخر مرة اللعبة كانت مفتوحة */
    (function () { const s = ggWalletRead(); ggWalletServer = s.coins; ggWalletConfirmed = s.coins; ggWalletQueue = s.q; })();

    function ggWalletSignedIn() {
      try { return !!(window.ggCloud && window.ggCloud.session && window.ggCloud.session()); } catch (_) { return false; }
    }
    function ggWalletRead() {
      try {
        const s = JSON.parse(localStorage.getItem(GG_WALLET_KEY) || "null");
        if (s && Array.isArray(s.q)) return { coins: Number.isSafeInteger(s.coins) ? s.coins : null, q: s.q.filter(e => e && Number.isSafeInteger(e.d)) };
      } catch (_) { }
      return { coins: null, q: [] };
    }
    function ggWalletWrite() {
      try { localStorage.setItem(GG_WALLET_KEY, JSON.stringify({ coins: ggWalletConfirmed, q: ggWalletQueue })); } catch (_) { }
    }
    /* الكوينز معروضة في أكتر من مكان: بنحدّث اللي ظاهر على الشاشة من غير ما نعيد رسمها */
    function ggRefreshCoinsUI() {
      try {
        /* كل مكان بيعرض الرصيد: بادج السوق، وشاشة البداية (القديمة والجديدة). */
        document.querySelectorAll("#market-wallet b, .brand-wallet b, .hp4-cur b").forEach(el => {
          if (el && typeof formatCoins === "function") el.textContent = formatCoins(guestProgress.coins);
        });
      } catch (_) { }
    }
    function ggWalletSumQ() { let s = 0; for (const e of ggWalletQueue) s += e.d; return s; }
    /* الرصيد اللي بنتوقعه على السيرفر من غير اللي في الطابور.
       أول مرة (مش عارفين رقم السيرفر) بنستنتجه: الرصيد المحلي ناقص الطابور. */
    function ggWalletBase(coins) {
      if (ggWalletServer === null) ggWalletServer = coins - ggWalletSumQ();
      return ggWalletServer;
    }
    /* بنعرض رقم السيرفر + اللي لسه في الطابور. لو عرضنا رقم السيرفر لوحده
       كان الطابور بيختفي من قدام اللاعب وتبان الكوينز ناقصة. */
    function ggWalletAdoptCoins(base) {
      if (!Number.isFinite(base)) return;
      ggWalletAdopt = true;
      guestProgress.coins = base + ggWalletSumQ();
      saveGuestProgress();
      ggWalletAdopt = false;
      ggRefreshCoinsUI();
    }
    function ggWalletPull() {
      if (!ggWalletSignedIn() || !window.ggCloud || typeof window.ggCloud.rpc !== "function") return;
      window.ggCloud.rpc("gg_coins_get", {}).then(res => {
        const n = Number(res);
        if (!Number.isFinite(n) || n < 0) return;
        ggWalletServer = n;                       /* أساس السيرفر (من غير الطابور) */
        ggWalletConfirmed = n;
        ggWalletSyncAt = ggAuditLastSync();
        if (ggWalletQueue.length) {
          ggWalletSchedule(400);                  /* في تغييرات لسه ماوصلتش: بنبعتها زي ما هي */
        } else {
          ggWalletAdoptCoins(n);                  /* مفيش حاجة مستنية: رقم السيرفر هو الصح */
        }
        ggWalletWrite();
      }).catch(() => { /* مفيش نت: بنكمل باللي عندنا ونجرب تاني */ });
    }
    /* السيرفر رجّع الرصيد بعد حركة عملها هو نفسه (تريد): بنعتمده فورًا، من غير
       نداء تاني ولا حساب على الموبايل. */
    function ggWalletAdoptServer(n) {
      const value = Number(n);
      if (!Number.isFinite(value) || value < 0) return false;
      ggWalletServer = value;
      ggWalletConfirmed = value;
      ggWalletSyncAt = ggAuditLastSync();
      ggWalletAdoptCoins(value);
      ggWalletWrite();
      return true;
    }
    window.ggWalletAdoptServer = ggWalletAdoptServer;
    function ggWalletSchedule(ms) {
      if (ggWalletTimer || !ggWalletQueue.length) return;
      ggWalletTimer = setTimeout(() => { ggWalletTimer = null; ggWalletFlush(); }, ms);
    }
    function ggWalletFlush() {
      if (ggWalletBusy || !ggWalletQueue.length || !ggWalletSignedIn()) return;
      if (!window.ggCloud || typeof window.ggCloud.rpc !== "function") return;
      const item = ggWalletQueue[0];
      ggWalletBusy = true;
      window.ggCloud.rpc("gg_coins_apply", { p_delta: item.d, p_reason: item.r || "", p_ref: item.ref || "" }).then(res => {
        const n = Number(res && res.coins);
        ggWalletQueue.shift();
        if (Number.isFinite(n) && n >= 0) {
          ggWalletServer = n;
          ggWalletConfirmed = n;
          ggWalletAdoptCoins(n);                  /* رقم السيرفر + اللي لسه في الطابور */
        }
        ggWalletWrite();
      }).catch(err => {
        const msg = String((err && (err.message || err)) || "");
        /* رفض من السيرفر: بناخده فورًا بدل ما نعيد المحاولة. كل أكواد الرفض
           لازم تكون هنا، وإلا الحركة بتتحسب مشكلة نت وتتكرر. */
        if (/insufficient|client_earn_forbidden|earn_too_big|earn_daily_cap|spend_too_big|release_too_big|release_daily_cap|refund_too_big|owner_gift_too_big|owner_gift_daily_cap|market_sale_too_big|market_purchase_too_big|untagged_too_big|untagged_daily_cap|bad_delta|bad_source|source_not_allowed|source_server_only|market_source_server_only|no_session/.test(msg)) {
          ggWalletQueue.shift();                     /* السيرفر رفض: بناخد رقمه هو */
          ggWalletServer = ggWalletConfirmed;
          if (ggWalletConfirmed !== null) ggWalletAdoptCoins(ggWalletConfirmed);
          if (/insufficient/.test(msg)) { try { toast("الرصيد مش كفاية"); } catch (_) { } }
          else if (/daily_cap|too_big/.test(msg)) { try { toast("وصلت الحد اليومي للكوينز"); } catch (_) { } }
        } else {
          item.tries = (item.tries || 0) + 1;        /* مشكلة نت: بنجرب تاني بعد شوية */
          if (item.tries > 6) ggWalletQueue.shift();
        }
        ggWalletWrite();
      }).then(() => {
        ggWalletBusy = false;
        if (ggWalletQueue.length) ggWalletSchedule(600);
      });
    }
    /* بيتنادى بعد كل حفظ: بنحوّل فرق الرصيد لطلب واحد للسيرفر */
    function ggWalletAfterSave() {
      if (ggWalletAdopt) return;                     /* الرقم ده جاي من السيرفر نفسه */
      /* بادج الرصيد (الرئيسية/السوق) لازم يتابع أي تغيير في الكوينز في نفس اللحظة.
         قبل كده كان بيفضل على الرقم القديم بعد استلام هدية أو شراء لحد ما تروح
         شاشة تانية أو تعمل refresh، فالإشعار كان بيبان قبل ما الرصيد ينقص. */
      try { ggRefreshCoinsUI(); } catch (_) { /* العرض مش بيوقف الحفظ أبدًا */ }
      if (!ggWalletSignedIn()) return;               /* ضيف: الرصيد محلي زي الأول */
      const coins = Number(guestProgress.coins);
      if (!Number.isSafeInteger(coins)) return;
      /* الفرق عن (رقم السيرفر + اللي لسه في الطابور). بنحسبه ونحطه في الطابور الأول،
         وبعد كده بنسأل السيرفر لو حصلت مزامنة. المزامنة مابتلمسش الطابور ولا بترجّع
         الرصيد لورا، عشان أي زيادة اللاعب خدها في اللعبة ماتضيعش. */
      const delta = coins - (ggWalletBase(coins) + ggWalletSumQ());
      if (delta) {
        ggWalletQueue.push({ d: delta, r: window.__ggCoinReason || "", ref: window.__ggCoinRef || "", tries: 0 });
        if (ggWalletQueue.length > 60) ggWalletQueue.splice(0, ggWalletQueue.length - 60);
        ggWalletWrite();
      }
      const sync = ggAuditLastSync();
      if (sync !== ggWalletSyncAt) {                 /* مزامنة سحابة: بنسأل السيرفر من جديد */
        ggWalletSyncAt = sync;
        ggWalletPull();
      }
      ggWalletSchedule(delta ? 300 : 600);
    }

    /* زيادة جاية من لوحة المالك (marker gg_owner_edit_v1): السيرفر بقى هو اللي بيسجّل
       الشحن نفسه (trigger على gg_profiles) وبيحط الكوينز في المحفظة بمصدر owner_gift،
       فمفيش حركة بتتبعت من الموبايل. بنسحب رصيد السيرفر ونعتمده. */
    function ggWalletOwnerGrant(newCoins) {
      if (!Number.isSafeInteger(newCoins) || newCoins < 0) return;
      ggWalletPull();
    }
    window.ggWalletOwnerGrant = ggWalletOwnerGrant;

    /* رصيد السيرفر: بنسأل أول ما اللعبة تفتح وبعد ما تسجيل الدخول يبقى جاهز.
       الجلسة بتترجع بعد التحميل بشوية، فمحاولتين وبس كانوا بيعدّوا قبل ما
       يكون فيه جلسة، والرصيد كان بيفضل 0 في الهيدر لحد ما اللاعب يعمل refresh. */
    (function walletBootPull() {
      let tries = 0;
      const tick = () => {
        if (ggWalletSignedIn() && window.ggCloud && typeof window.ggCloud.rpc === "function") {
          ggWalletPull();
          return;
        }
        tries++;
        if (tries < 30) setTimeout(tick, 2000);
      };
      setTimeout(tick, 1200);
    })();
    window.addEventListener("online", () => { setTimeout(ggWalletPull, 2500); });
