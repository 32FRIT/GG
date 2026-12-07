/* ================= AUDIT · js/02c-audit.js ================= */
/* بيتحمّل بعد 02-helpers (بيقرأ guestProgress وloadClubStore) وقبل 02b-wallet
   (المحفظة بتنادي ggAuditLastSync). */
    /* ---- تقرير الشراء والبيع (للمراجعة فقط · مابيمنعش حاجة) ----
       بعد كل حفظ بنقارن الرصيد والكروت بآخر حالة اتبلغ عنها، ونبعت الفرق للسيرفر في الخلفية.
       لو النت أو السيرفر واقع: بنحتفظ بالتقارير ونبعتها بعدين واللعبة بتكمل زي ما هي. */
    const GG_AUDIT_KEY = "gg_audit_v1";
    let ggAuditState = null, ggAuditTimer = null, ggAuditSending = false, ggAuditSyncAt = null;

    function ggAuditItems() {
      const out = [];
      const club = guestProgress && guestProgress.club;
      if (club) {
        for (const name of [].concat(club.starters || [], club.bench || [])) if (name) out.push(String(name));
        for (const name of club.coaches || []) out.push("coach:" + name);
        for (const id of club.ownedFormations || []) out.push("form:" + id);
      }
      try { if (typeof loadClubStore === "function") for (const name of loadClubStore()) out.push(String(name)); } catch (_) { }
      return out.sort();
    }
    function ggAuditDiff(before, after) {
      const count = list => { const m = new Map(); for (const x of list) m.set(x, (m.get(x) || 0) + 1); return m; };
      const a = count(before), b = count(after), gained = [], lost = [];
      for (const [k, n] of b) for (let i = (a.get(k) || 0); i < n; i++) gained.push(k);
      for (const [k, n] of a) for (let i = (b.get(k) || 0); i < n; i++) lost.push(k);
      return { gained, lost };
    }
    function ggAuditRead() {
      try {
        const s = JSON.parse(localStorage.getItem(GG_AUDIT_KEY) || "null");
        if (s && typeof s.device === "string" && Number.isSafeInteger(s.seq) && Array.isArray(s.q)) return s;
      } catch (_) { }
      const rnd = (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
      return { device: "d" + rnd.replace(/-/g, "").slice(0, 24), seq: 0, coins: null, items: null, q: [] };
    }
    function ggAuditWrite() { try { localStorage.setItem(GG_AUDIT_KEY, JSON.stringify(ggAuditState)); } catch (_) { } }
    function ggAuditSignedIn() { try { return !!(window.ggCloud && window.ggCloud.session && window.ggCloud.session()); } catch (_) { return false; } }
    function ggAuditLastSync() { try { return window.ggCloud && window.ggCloud.status().lastSyncAt || null; } catch (_) { return null; } }

    /* tag: "" · "gift" · "sync" (بعد مزامنة السحابة) · "between_sessions" (التغيير حصل والتطبيق مقفول) */
    function ggAuditCapture(tag) {
      if (!ggAuditState) ggAuditState = ggAuditRead();
      const st = ggAuditState;
      const coins = Number.isSafeInteger(guestProgress.coins) ? guestProgress.coins : 0;
      const items = ggAuditItems();
      if (st.coins === null || st.items === null) { st.coins = coins; st.items = items; ggAuditWrite(); ggAuditSyncAt = ggAuditLastSync(); return; }
      const diff = ggAuditDiff(st.items, items);
      if (coins === st.coins && !diff.gained.length && !diff.lost.length) return;
      const nowSync = ggAuditLastSync();
      if (!tag && nowSync !== ggAuditSyncAt) tag = "sync";
      ggAuditSyncAt = nowSync;
      if (ggAuditSignedIn()) {
        st.seq += 1;
        st.q.push({ seq: st.seq, at: new Date().toISOString(), before: st.coins, after: coins, in: diff.gained.slice(0, 60), out: diff.lost.slice(0, 60), tag: tag || "" });
        if (st.q.length > 100) st.q.splice(0, st.q.length - 100);
      }
      st.coins = coins; st.items = items;
      ggAuditWrite();
    }
    function ggAuditAfterSave() { const tag = window.__ggAuditNextTag || ""; window.__ggAuditNextTag = ""; ggAuditCapture(tag); ggAuditSchedule(2500); }
    function ggAuditSchedule(ms) {
      if (ggAuditTimer || !ggAuditState || !ggAuditState.q.length) return;
      ggAuditTimer = setTimeout(() => { ggAuditTimer = null; ggAuditFlush(); }, ms);
    }
    function ggAuditFlush() {
      try {
        if (ggAuditSending || !ggAuditState || !ggAuditState.q.length || !ggAuditSignedIn()) return;
        if (!window.ggCloud || typeof window.ggCloud.rpc !== "function") return;
        const batch = ggAuditState.q.slice(0, 40);
        ggAuditSending = true;
        window.ggCloud.rpc("gg_audit_report", { p_device: ggAuditState.device, p_events: batch }).then(() => {
          const sent = new Set(batch.map(e => e.seq));
          ggAuditState.q = ggAuditState.q.filter(e => !sent.has(e.seq));
          ggAuditWrite();
        }).catch(() => { /* السيرفر بطيء أو واقع: هنجرب تاني بعدين، واللعبة مكملة عادي */ })
          .then(() => { ggAuditSending = false; if (ggAuditState.q.length) ggAuditSchedule(60000); });
      } catch (_) { ggAuditSending = false; }
    }
    /* عند فتح اللعبة: أي تغيير حصل بين المرتين بيتسجل بعلامة، وبنبعت اللي متأخر */
    window.addEventListener("load", () => {
      try {
        ggAuditState = ggAuditRead();
        ggAuditSyncAt = ggAuditLastSync();
        ggAuditCapture("between_sessions");
        ggAuditSchedule(8000);
      } catch (_) { }
    });
    window.addEventListener("online", () => { try { ggAuditSchedule(3000); } catch (_) { } });
