/* ================= POINTS WALLET · js/05m-points-wallet.js ================= */
/* محفظة GG Coins على السيرفر — نفس فكرة محفظة الكوينز في js/02b-wallet.js:
   السيرفر هو المصدر، والجهاز بيحتفظ بطابور بالتغييرات اللي لسه ماوصلتش.

   ⚠️ الملف ده بيسكت خالص لحد ما دوال السيرفر تتحط (sql/gg-points-wallet.sql):
   gg_points_get و gg_points_apply. لو الدوال مش موجودة، أول نداء بيرجع خطأ
   "function not found" فبنوقف النداءات للجلسة دي وبنسيب اللعبة على السلوك
   المحلي زي ما هو — يعني مفيش أي تغيير في اللعبة قبل ما الـSQL يتنفّذ. */
(function () {
  "use strict";

  const KEY = "gg_points_wallet_v1";       /* {points, q, migrated} */
  const MIGRATED_KEY = "gg_points_migrated_v1";

  const store = () => window.GGPoints || null;
  const signedIn = () => {
    try { return !!(window.ggCloud && window.ggCloud.session && window.ggCloud.session()); } catch (_) { return false; }
  };
  const rpc = (name, body) => {
    if (!window.ggCloud || typeof window.ggCloud.rpc !== "function") return Promise.reject(new Error("no_cloud"));
    return window.ggCloud.rpc(name, body || {});
  };

  let serverPoints = null;   /* آخر رقم قاله السيرفر */
  let queue = [];            /* تغييرات لسه ماوصلتش: {d, r, ref, tries} */
  let busy = false, timer = null, adopting = false, serverMissing = false, syncAt = null;

  function read() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && Array.isArray(s.q)) {
        return { points: Number.isSafeInteger(s.points) ? s.points : null, q: s.q.filter(e => e && Number.isSafeInteger(e.d)) };
      }
    } catch (_) { }
    return { points: null, q: [] };
  }
  function write() {
    try { localStorage.setItem(KEY, JSON.stringify({ points: serverPoints, q: queue })); } catch (_) { }
  }
  (function boot() { const s = read(); serverPoints = s.points; queue = s.q; })();

  const sumQ = () => queue.reduce((a, e) => a + e.d, 0);
  const migrated = () => { try { return localStorage.getItem(MIGRATED_KEY) === "1"; } catch (_) { return true; } };
  const markMigrated = () => { try { localStorage.setItem(MIGRATED_KEY, "1"); } catch (_) { } };

  function localBalance() {
    const s = store();
    if (!s) return 0;
    const n = Number(s.balance());
    return Number.isFinite(n) ? n : 0;
  }

  /* بنعرض رقم السيرفر + اللي لسه في الطابور، عشان الرصيد مايقلّش قدام اللاعب */
  function adopt(base) {
    const s = store();
    if (!s || typeof s.set !== "function" || !Number.isFinite(base)) return;
    adopting = true;
    try { s.set(base + sumQ(), "server_sync"); } catch (_) { }
    adopting = false;
    try { if (typeof window.ggRefreshPointsUI === "function") window.ggRefreshPointsUI(); } catch (_) { }
  }

  function pull() {
    if (serverMissing || !signedIn()) return;
    rpc("gg_points_get").then(res => {
      const n = Number(res);
      if (!Number.isFinite(n) || n < 0) return;
      serverPoints = n;
      if (!queue.length) adopt(n);
      /* أول مرة: السيرفر فاضي والجهاز فيه كوينز — بنرفع رصيد الجهاز مرة واحدة بس
         عشان محدش يخسر كوينزه. بعد كده السيرفر هو المصدر. */
      if (!migrated()) {
        const local = localBalance();
        if (n === 0 && local > 0) {
          queue.push({ d: local, r: "device_migrate", ref: "", tries: 0 });
          write();
        }
        markMigrated();
      }
      write();
      if (queue.length) schedule(300);
    }).catch(err => {
      if (missingServer(err)) serverMissing = true;
    });
  }

  function missingServer(err) {
    const msg = String((err && (err.message || err)) || "");
    return /PGRST202|could not find|does not exist|not found|404|schema cache/i.test(msg);
  }

  function schedule(ms) {
    if (timer || !queue.length) return;
    timer = setTimeout(() => { timer = null; flush(); }, ms);
  }

  function flush() {
    if (busy || !queue.length || serverMissing || !signedIn()) return;
    const item = queue[0];
    busy = true;
    rpc("gg_points_apply", { p_delta: item.d, p_reason: item.r || "", p_ref: item.ref || "" })
      .then(res => {
        const n = Number(res && res.points);
        queue.shift();
        if (Number.isFinite(n) && n >= 0) { serverPoints = n; adopt(n); }
        write();
      })
      .catch(err => {
        if (missingServer(err)) { serverMissing = true; write(); return; }
        const msg = String((err && (err.message || err)) || "");
        if (/insufficient|bad_delta|bad_source|source_not_allowed|no_session|jwt|daily_cap|too_big/.test(msg)) {
          queue.shift();                       /* السيرفر رفض: بناخد رقمه هو */
          if (serverPoints !== null) adopt(serverPoints);
        } else {
          item.tries = (item.tries || 0) + 1;  /* مشكلة نت: بنجرب تاني */
          if (item.tries > 6) queue.shift();
        }
        write();
      })
      .then(() => {
        busy = false;
        if (queue.length) schedule(600);
      });
  }

  /* بيتنادى بعد أي تغيير محلي في الرصيد: بنحوّل الفرق لطلب واحد للسيرفر */
  function afterChange() {
    if (adopting || serverMissing || !signedIn()) return;
    const local = localBalance();
    if (serverPoints === null) { pull(); return; }
    const delta = local - (serverPoints + sumQ());
    if (delta) {
      /* السيرفر بيقبل مصادر محددة بس، وأي رفض بيرجّع الرصيد لقيمة السيرفر — يعني
         ممكن يلغي شراء اللاعب. فبنبعت النوع الصح من الإشارة، والسبب الحقيقي في ref. */
      queue.push({ d: delta, r: delta < 0 ? "spend" : "earn", ref: window.__ggPointsReason || "", tries: 0 });
      if (queue.length > 60) queue.splice(0, queue.length - 60);
      write();
    }
    const sync = (typeof ggAuditLastSync === "function") ? ggAuditLastSync() : null;
    if (sync !== null && sync !== syncAt) { syncAt = sync; pull(); }
    schedule(delta ? 300 : 600);
  }

  /* بنلف add/spend بتوع مخزن النقاط عشان أي حركة تمر من هنا */
  function hook() {
    const s = store();
    if (!s || s.__walletHooked) return;
    const add = s.add, spend = s.spend;
    if (typeof add === "function") {
      s.add = function () { const r = add.apply(s, arguments); try { afterChange(); } catch (_) { } return r; };
    }
    if (typeof spend === "function") {
      s.spend = function () { const r = spend.apply(s, arguments); try { afterChange(); } catch (_) { } return r; };
    }
    s.__walletHooked = true;
  }
  hook();

  /* أول سحب: الجلسة بتترجع بعد التحميل بشوية، فبنحاول كذا مرة زي محفظة الكوينز */
  (function bootPull() {
    let tries = 0;
    const tick = () => {
      if (signedIn()) { pull(); return; }
      tries++;
      if (tries < 30) setTimeout(tick, 2000);
    };
    setTimeout(tick, 1500);
  })();
  window.addEventListener("online", () => { setTimeout(pull, 2500); });
  /* اللاعب سايب اللعبة مفتوحة والمالك وافق من عنده: أول ما يرجع للتاب بنسحب الرصيدين */
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    try { pull(); } catch (_) { }
    try { if (typeof window.ggWalletOwnerGrant === "function") window.ggWalletOwnerGrant(0); } catch (_) { }
  });

  window.ggPointsWallet = { pull: pull, sync: afterChange, state: () => ({ server: serverPoints, queue: queue.slice(), missing: serverMissing }) };
})();
