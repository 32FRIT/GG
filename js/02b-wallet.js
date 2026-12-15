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
          else if (/no_session|jwt/.test(msg)) { try { toast("محتاج تسجّل دخول تاني عشان الكوينز تتحدّث"); } catch (_) { } }
          /* أي رفض تاني (زي client_earn_forbidden) كان بيعدي في صمت، واللاعب
             يشوف الرصيد رجع من غير ما يعرف ليه. دلوقتي بيقول له إيه اللي حصل. */
          else { try { toast("السيرفر رفض الحركة — الرصيد رجع زي ما كان"); } catch (_) { } }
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

    /* ================= بيع الكارت: السيرفر هو اللي بيدفع ================= */
    /* كل مسارات التخلي (تشكيلة / أضافي / مدرب / تبديل باك / باك) بتمر من هنا:
       1) بنطلب من السيرفر يقفل الكارت ويزود الرصيد (gg_card_release).
       2) لو السيرفر وافق: بنشيل الكارت من الجهاز ونعتمد رصيده.
       3) لو رفض أو مفيش نت: مفيش أي تغيير محلي، والكارت بيفضل مع اللاعب.
       قبل كده الكارت كان بيتشال الأول والكوينز بتتحط محليًا، والسيرفر يرفض
       الإضافة (client_earn_forbidden) فالكارت يضيع والفلوس ماتوصلش. */
    const GG_COIN_ERROR_TEXT = [
      [/not_owned|card_not_owned|no_card|card_missing/i, "الكارت مش موجود في حسابك على السيرفر — اعمل reload وجرّب تاني"],
      [/^listed$|\blisted\b/i, "الكارت معروض في تريد — الغي العرض الأول وبعدين اتخلى عنه"],
      [/no_price/i, "سعر التخلي غير متاح للكارت ده"],
      [/unknown_card/i, "الكارت مش في كتالوج السيرفر"],
      [/pack_only/i, "الكارت ده بيتفتح من الباكس بس ومش بيتباع في السوق"],
      [/bad_card/i, "الكارت غير معروف"],
      [/permission denied/i, "خدمة المدربين محتاجة تفعيل على السيرفر — المدرب فضل معاك"],
      [/PGRST202|could not find|does not exist|not found|404/i, "خدمة البيع محتاجة تحديث على السيرفر — الكارت فضل معاك"],
      [/no_session|jwt expired|token/i, "محتاج تسجّل دخول تاني عشان تبيع"],
      [/not_owned|card_not_owned|no_card|card_missing/i, "الكارت مش موجود في حسابك على السيرفر — الكارت فضل معاك"],
      [/insufficient/i, "الرصيد مش كفاية"],
      [/daily_cap|too_big/i, "الحركة فوق الحد المسموح"],
      [/client_earn_forbidden|source_not_allowed|source_server_only|bad_source|bad_delta/i, "السيرفر رفض إضافة الكوينز — الكارت فضل معاك"],
      [/no_cloud|network|fetch|timeout|offline/i, "مفيش نت — الكارت فضل معاك، جرّب تاني"]
    ];
    function ggCoinErrorText(code, fallback) {
      const raw = String(code || "");
      for (const [re, text] of GG_COIN_ERROR_TEXT) if (re.test(raw)) return text;
      return fallback || "تعذر تنفيذ العملية — الكارت فضل معاك، جرّب تاني";
    }
    let ggReleaseBusy = false;
    /* بترجع {ok:true, price, coins, local} أو {ok:false, message}. */
    function ggCardReleaseRemote(ref, kind, localPrice) {
      const card = String(ref || "");
      const fallback = Number(localPrice) || 0;
      if (!card) return Promise.resolve({ ok: false, message: "الكارت غير معروف" });
      if (!ggWalletSignedIn() || !window.ggCloud || typeof window.ggCloud.rpc !== "function") {
        /* ضيف: مفيش سيرفر، الرصيد محلي زي الأول */
        return Promise.resolve({ ok: true, local: true, price: fallback, coins: null });
      }
      if (ggReleaseBusy) return Promise.resolve({ ok: false, message: "في عملية بيع شغالة، استنى ثانية" });
      ggReleaseBusy = true;
      /* البيع عند السيرفر: gg_card_sell للاعبين و gg_coach_sell للمدربين.
         السيرفر بيشيّك الملكية في المخزون، بيحسب ٣٠٪ من سعر الكتالوج، وبيشيل الكارت،
         وبيرجّع {status:'ok', coins: المبلغ, balance: الرصيد الجديد}. */
      /* المدربين لازم مخزونهم يطلع للسيرفر الأول، وإلا gg_coach_sell يرجّع not_owned. */
      const call = kind === "club_coach"
        ? (typeof tradeCoachSync === "function" ? tradeCoachSync(true).catch(() => false) : Promise.resolve(false))
          .then(() => window.ggCloud.rpc("gg_coach_sell", { p_coach: card }))
        : window.ggCloud.rpc("gg_card_sell", { p_card: card });
      return call
        .then(res => {
          const status = res && res.status != null ? String(res.status) : "ok";
          if (status !== "ok") {
            const bal = Number(res && res.balance);
            if (Number.isFinite(bal) && bal >= 0) ggWalletAdoptServer(bal);
            /* كارت السوق مش في كتالوج السيرفر (408 كارت بس): بنكمّل بالشراء
               المحلي زي الأول بدل ما نمنع الشراء. ملكيته على السيرفر لسه مش
               متسجلة، فالتخلي عنه هيرجع not_owned لحد ما الكتالوج يتوسّع. */
            if (status === "unknown_card" || status === "bad_card") {
              return { ok: true, local: true, balance: null, price: fallback, uncatalogued: true };
            }
            return { ok: false, message: ggCoinErrorText(status) };
          }
          const coins = Number(res && res.coins);
          const balance = Number(res && (res.balance != null ? res.balance : res.coins));
          if (!Number.isFinite(balance) || balance < 0) {
            return { ok: false, message: "رد السيرفر ناقص — الكارت فضل معاك، جرّب تاني" };
          }
          ggWalletAdoptServer(balance);
          return { ok: true, coins: balance, price: Number.isFinite(coins) && coins > 0 ? coins : fallback };
        })
        .catch(error => {
          const msg = String((error && (error.message || error)) || "");
          /* الدالة بترمي استثناء لـunknown_card (مش status)، فبنكمّل محلي */
          if (/unknown_card|bad_card/i.test(msg)) {
            return { ok: true, local: true, balance: null, price: fallback, uncatalogued: true };
          }
          return { ok: false, message: ggCoinErrorText(msg) };
        })
        .then(out => { ggReleaseBusy = false; return out; });
    }
    /* مسار واحد لكل تخلي: السيرفر الأول، وبعدين apply(السعر, محلي؟) اللي بيشيل الكارت. */
    function ggReleaseThen(ref, kind, localPrice, apply) {
      return ggCardReleaseRemote(ref, kind, localPrice).then(result => {
        if (!result || !result.ok) {
          try { toast((result && result.message) || "تعذر التخلي — الكارت فضل معاك"); } catch (_) { }
          return false;
        }
        try { apply(Number(result.price) || localPrice, !!result.local); }
        catch (error) {
          console.error("GG release apply:", error);
          try { toast("الكوينز وصلت بس التشكيلة محتاجة تحديث — اعمل reload"); } catch (_) { }
          return false;
        }
        return true;
      });
    }
    /* ================= شراء الكارت: السيرفر هو اللي بيدفع ويسجّل ================= */
    /* السوق كان بيخصم الكوينز محليًا وبيحط الكارت على الجهاز بس، فمفيش صف
       في gg_inventory، والتخلي بعدها بيرجع not_owned. دلوقتي الشراء بيتم
       على السيرفر (خصم + كتابة المخزون في نفس الترانزاكشن). */
    function ggCardBuyRemote(ref, localPrice, kind) {
      const card = String(ref || "");
      const price = Number(localPrice) || 0;
      if (!card) return Promise.resolve({ ok: false, message: "الكارت غير معروف" });
      if (!ggWalletSignedIn() || !window.ggCloud || typeof window.ggCloud.rpc !== "function") {
        return Promise.resolve({ ok: true, local: true, balance: null, price: price });
      }
      if (ggReleaseBusy) return Promise.resolve({ ok: false, message: "في عملية شغالة على الكروت، استنى ثانية" });
      ggReleaseBusy = true;
      const rpc = kind === "coach" ? "gg_coach_buy" : "gg_card_buy";
      const params = kind === "coach" ? { p_coach: card } : { p_card: card };
      return window.ggCloud.rpc(rpc, params)
        .then(res => {
          const status = res && res.status != null ? String(res.status) : "ok";
          if (status !== "ok") {
            const bal = Number(res && res.balance);
            if (Number.isFinite(bal) && bal >= 0) ggWalletAdoptServer(bal);
            /* كارت السوق مش في كتالوج السيرفر (408 كارت بس): بنكمّل بالشراء المحلي */
            if (/unknown_card|bad_card/i.test(status)) {
              return { ok: true, local: true, balance: null, price: price, uncatalogued: true };
            }
            return { ok: false, message: ggCoinErrorText(status) };
          }
          const balance = Number(res && res.balance);
          if (!Number.isFinite(balance) || balance < 0) {
            return { ok: false, message: "رد السيرفر ناقص — الكارت مااتسجلش" };
          }
          ggWalletAdoptServer(balance);
          return { ok: true, balance: balance, price: Number(res && res.coins) || price };
        })
        .catch(error => {
          const msg = String((error && (error.message || error)) || "");
          /* الدالة بترمي استثناء لـunknown_card (مش status)، فبنكمّل بالشراء المحلي */
          if (/unknown_card|bad_card/i.test(msg)) {
            return { ok: true, local: true, balance: null, price: price, uncatalogued: true };
          }
          return { ok: false, message: ggCoinErrorText(msg) };
        })
        .then(out => { ggReleaseBusy = false; return out; });
    }
    /* مسار الشراء: السيرفر الأول، وبعدين apply(balance) اللي بيحفظ الكارت محليًا. */
    function ggBuyThen(ref, localPrice, apply, kind) {
      return ggCardBuyRemote(ref, localPrice, kind).then(result => {
        if (!result || !result.ok) {
          try { toast((result && result.message) || "تعذر الشراء — الكارت مااتسجلش"); } catch (_) { }
          return false;
        }
        try { return apply(result.local ? null : Number(result.balance), !!result.local); }
        catch (error) {
          console.error("GG buy apply:", error);
          try { toast("الكارت اتسجل على السيرفر — اعمل reload عشان يظهر"); } catch (_) { }
          return false;
        }
      });
    }
    window.ggCardBuyRemote = ggCardBuyRemote;
    window.ggBuyThen = ggBuyThen;
    window.ggCoinErrorText = ggCoinErrorText;
    window.ggCardReleaseRemote = ggCardReleaseRemote;
    window.ggReleaseThen = ggReleaseThen;
