/* ================= ADMIN GIFTS | js/05c-owner-gifts.js =================
   Independent owner-gifts integration. */
/* هدايا الإدارة: المالك بيبعت من لوحة التحكم كوينز و/أو لاعيبة ورسالة،
   والهدية بتنزل في صندوق الهدايا جوه اللعبة، واللاعب بيستلمها بنفسه.
   الملف ده مش بيلمس أي حاجة في اللعبة غير لما يكون فيه هدايا مستنية،
   ولو مفيش إنترنت أو مفيش تسجيل دخول بيسكت خالص. */
(function () {
  "use strict";

  /* نفس إعدادات المشروع اللي في 00-cloud.js (مش أسرار) */
  var CFG = {
    url: "https://mprpjjfqmhfxrpgrsqai.supabase.co",
    key: "sb_publishable_5p3wbH0gcfU8qXVwETOlDw_AHzqhegH"
  };
  var POLL_MS = 60000;

  var cache = { list: [], loading: false, error: "", timer: null, lastAt: 0 };

  function session() {
    try { return window.ggCloud && typeof window.ggCloud.session === "function" ? window.ggCloud.session() : null; }
    catch (e) { return null; }
  }
  function token() {
    var s = session();
    return s && s.access_token ? s.access_token : "";
  }

  /* ---------- نداء دالة في سوبابيس بتوكن اللاعب ---------- */
  function rpc(name, body) {
    var t = token();
    if (!t) return Promise.reject(new Error("no-session"));
    return fetch(CFG.url + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: CFG.key,
        Authorization: "Bearer " + t,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = null; }
        if (!res.ok) {
          var msg = (data && (data.message || data.hint)) || ("HTTP " + res.status);
          throw new Error(msg);
        }
        return data;
      });
    });
  }

  /* ---------- هدية الترحيب ----------
     حساب جديد بيفتح بمحفظة صفر، و٩ مليون كوينز بياخدهم من صندوق الهدايا مرة واحدة.
     السيرفر هو اللي بيدفع، واللعبة مابتحسبش ولا بتضيف حاجة على الجهاز. */
  var WELCOME_ID = "welcome";
  function welcomeProbe() {
    return rpc("gg_welcome_gift", { p_claim: false }).then(function (res) {
      var row = Array.isArray(res) ? res[0] : res;
      if (!row || String(row.status || "") !== "available") return null;
      return {
        id: WELCOME_ID,
        origin: "owner",
        welcome: true,
        title: "هدية الترحيب",
        coins: Number(row.coins) || 9000000,
        message: "مرة واحدة لكل حساب جديد"
      };
    }).catch(function () { return null; });
  }
  function claimWelcome() {
    return rpc("gg_welcome_gift", { p_claim: true }).then(function (res) {
      var row = Array.isArray(res) ? res[0] : res;
      var status = String((row && row.status) || "");
      cache.list = cache.list.filter(function (g) { return g.id !== WELCOME_ID; });
      paintBadges();
      if (status === "granted") {
        var coins = Number(row.coins) || 0;
        var balance = Number(row.balance);
        /* الرصيد اللي رجع هو رقم السيرفر بعد الهدية — بنعتمده زي ما هو */
        if (Number.isFinite(balance) && typeof window.ggWalletAdoptServer === "function") window.ggWalletAdoptServer(balance);
        else if (typeof ggWalletPull === "function") ggWalletPull();
        toast("هدية الترحيب: +" + formatCoins(coins) + " 🪙");
        try { ggBell("هدية الترحيب · " + formatCoins(coins) + " 🪙"); } catch (e) { }
        return row;
      }
      if (status === "claimed") { toast("استلمت هدية الترحيب قبل كده"); return null; }
      toast("هدية الترحيب للحسابات الجديدة بس");
      return null;
    }).catch(function (err) {
      toast("مش قادر أستلم الهدية: " + String((err && err.message) || err || ""));
      return null;
    });
  }

  /* ---------- قراءة الهدايا المستنية ---------- */
  function refresh() {
    if (!token() || cache.loading) return Promise.resolve(cache.list);
    cache.loading = true;
    return rpc("gg_my_gifts").then(function (rows) {
      /* origin: 'owner' (هدية من المالك) أو 'earned' (كسب). الصفوف القديمة اللي
         جاية قبل تشغيل سكريبت العمود مالهاش origin، فبنعتبرها 'owner' لأن
         الكتاب الوحيد على الجدول هو لوحة المالك. */
      var list = Array.isArray(rows) ? rows.filter(function (g) { return g && g.id; }).map(function (g) {
        var origin = String(g.origin || "").toLowerCase();
        g.origin = origin === "earned" ? "earned" : "owner";
        return g;
      }) : [];
      /* هدية الترحيب أول الصندوق لو السيرفر لسه بيقول إنها متاحة */
      return welcomeProbe().then(function (welcome) {
        cache.list = welcome ? [welcome].concat(list) : list;
        cache.error = "";
        cache.lastAt = Date.now();
        cache.loading = false;
        paintBadges();
        return cache.list;
      });
    }).catch(function (err) {
      cache.loading = false;
      cache.error = String((err && err.message) || err || "");
      return cache.list;
    });
  }

  function paintBadges() {
    try { if (typeof window.ggRefreshHeaderBadges === "function") window.ggRefreshHeaderBadges(); } catch (e) { }
  }

  function count() { return cache.list.length; }
  function list() { return cache.list.slice(); }
  /* تقسيم صندوق الهدايا: هدايا المالك مقابل الكسب (للواجهة) */
  function ownerList() { return cache.list.filter(function (g) { return g.origin !== "earned"; }); }
  function earnedList() { return cache.list.filter(function (g) { return g.origin === "earned"; }); }
  function countOwner() { return ownerList().length; }
  function countEarned() { return earnedList().length; }

  /* ---------- تجهيز اللاعب من كارته ---------- */
  function resolvePlayer(card) {
    if (!card || typeof card.n !== "string" || !card.n) return null;
    var known = typeof findPlayer === "function" ? findPlayer(card.n) : null;
    if (known) return known;
    /* لاعب مخصوص (مش من كتالوج اللعبة): نتحقق منه ونضيفه لكارتات اللاعب */
    if (typeof validPackPlayer === "function" && typeof packRoster === "object" && typeof savePackRoster === "function") {
      try {
        if (validPackPlayer(card, card.n)) {
          packRoster[card.n] = card;
          savePackRoster();
          return card;
        }
      } catch (e) { }
    }
    return null;
  }

  function squadNames(club) {
    return club.starters.concat(club.bench).filter(function (n) { return !!n; });
  }

  /* اللاعب موجود في أضافي اللاعبين على الجهاز؟ (نفس مفتاح اللعبة) */
  function inStore(name) {
    if (!name) return false;
    try { if (typeof loadClubStore === "function") return loadClubStore().indexOf(name) >= 0; } catch (e) { }
    try {
      var arr = JSON.parse(localStorage.getItem("gg_club_store_v1") || "[]");
      return Array.isArray(arr) && arr.indexOf(name) >= 0;
    } catch (e) { return false; }
  }

  /* أول خانة فاضية تناسب اللاعب في نسخة من التشكيلة (من غير ما نلمس اللعبة) */
  function freeSlot(starters, bench, groups, player) {
    var i;
    for (i = 0; i < starters.length && i < groups.length; i++) {
      if (starters[i] === null && playsGroup(player, groups[i])) return { area: "starters", index: i };
    }
    for (i = 0; i < bench.length; i++) {
      if (bench[i] !== null) continue;
      var need = typeof BENCH_SLOT_POSITIONS !== "undefined" ? BENCH_SLOT_POSITIONS[i] : null;
      if (!need || playsGroup(player, need)) return { area: "bench", index: i };
    }
    return null;
  }

  /* ---------- خطة الاستلام: بنحسب كل حاجة الأول، ولو حاجة مش هتنفع مبنستهلكش الهدية ---------- */
  function plan(gift) {
    var out = { coins: 0, players: [], store: [], blocked: "", notes: [], dups: [], extra: [], unknown: [] };
    var coins = Number(gift && gift.coins);
    out.coins = isFinite(coins) && coins > 0 ? Math.round(coins) : 0;
    var cards = gift && Array.isArray(gift.cards) ? gift.cards : [];
    if (!cards.length) return out;
    if (!guestProgress || !guestProgress.club) {
      out.blocked = "الهدية فيها لاعيبة، ولسه معملتش تشكيلتك. كوّن تشكيلتك الأول واستلمها بعد كده.";
      return out;
    }
    var club = guestProgress.club;
    if (!Array.isArray(club.starters) || !Array.isArray(club.bench) ||
      !club.assetCosts || !club.assetCosts.players) {
      out.blocked = "تشكيلتك مش مكتملة. افتح شاشة تشكيلتي مرة واحدة وارجع استلم الهدية.";
      return out;
    }
    var groups = typeof formationSlots === "function" ? formationSlots(club.formation) : null;
    if (!groups) { out.blocked = "خطة اللعب مش معروفة. افتح شاشة تشكيلتي واختار خطة."; return out; }
    var starters = club.starters.slice();
    var bench = club.bench.slice();
    var taken = squadNames(club);
    cards.forEach(function (card) {
      var player = resolvePlayer(card);
      if (!player) { out.unknown.push((card && card.n) || "?"); return; }
      /* عنده نسخة من اللاعب في التشكيلة (نفس الشخص بأي نسخة)؟ يبقى الزيادة بتروح أضافي */
      var ref = cardRef(player);
      var inSquad = taken.indexOf(ref) >= 0 ||
        (typeof clubHasOtherVersion === "function" && clubHasOtherVersion(club, player, null));
      var slot = inSquad ? null : freeSlot(starters, bench, groups, player);
      if (slot) {
        if (slot.area === "starters") starters[slot.index] = ref; else bench[slot.index] = ref;
        taken.push(ref);
        out.players.push({ name: ref, area: slot.area, index: slot.index });
        return;
      }
      /* التشكيلة كاملة أو عنده نسخة بالفعل: بتتحفظ في أضافي اللاعبين كنسخة زيادة (زي اللعبة) */
      out.store.push(ref);
      if (inSquad) out.dups.push(ref);
      else if (inStore(ref)) out.extra.push(ref);
    });
    return out;
  }

  /* ---------- الاستلام ---------- */
  function claim(id) {
    if (id === WELCOME_ID) return claimWelcome();
    var gift = null;
    for (var i = 0; i < cache.list.length; i++) if (cache.list[i].id === id) gift = cache.list[i];
    if (!gift) return Promise.resolve(null);
    var before = typeof snapshotClubProgress === "function" ? snapshotClubProgress() : null;
    var p = plan(gift);
    if (p.blocked) { toast(p.blocked); return Promise.resolve(null); }
    /* نسخ أضافي اللاعبين بتتحفظ الأول (محلية وقابلة للتراجع) قبل ما نستهلك الهدية على السيرفر */
    var storeBefore = typeof loadClubStore === "function" ? loadClubStore() : null;
    if (p.store.length) {
      if (storeBefore === null || typeof saveClubStore !== "function") {
        toast("مش قادر أوصل لأضافي اللاعبين على الجهاز");
        return Promise.resolve(null);
      }
      if (!saveClubStore(storeBefore.concat(p.store))) {
        toast("مش قادر أحفظ على الجهاز");
        return Promise.resolve(null);
      }
    }
    var rollbackStore = function () {
      if (p.store.length && storeBefore !== null && typeof saveClubStore === "function") saveClubStore(storeBefore);
    };
    /* الخطة حجزت الخانات في التشكيلة فعلاً — نكمل عليها */
    return rpc("gg_claim_gift", { p_id: id }).then(function (rows) {
      var row = Array.isArray(rows) && rows[0] ? rows[0] : null;
      if (!row) {
        rollbackStore();
        if (before && typeof restoreClubProgress === "function") restoreClubProgress(before);
        toast("الهدية دي اتستلمت قبل كده");
        cache.list = cache.list.filter(function (g) { return g.id !== id; });
        paintBadges();
        return null;
      }
      var coins = Number(row.coins) || 0;
      /* كروت الهدية ملك اللاعب: لو اتشالت من التشكيلة قبل التأكيد ترجع لأضافي */
      p.players.forEach(function (item) { if (typeof ggMarkOwned === "function") ggMarkOwned(item.name); });
      (p.store || []).forEach(function (ref) { if (typeof ggMarkOwned === "function") ggMarkOwned(ref); });
      /* كوينز الهدية بقى السيرفر هو اللي بيحوّلها (مصدر owner_gift) وبيرجّع الرصيد
         الجديد في balance، فمفيش إضافة محلية ومفيش دفع من الموبايل. */
      var newBalance = row.balance === null || row.balance === undefined ? null : Number(row.balance);
      if (newBalance !== null && isFinite(newBalance) && typeof window.ggWalletAdoptServer === "function") {
        window.ggWalletAdoptServer(newBalance);
      }
      p.players.forEach(function (item) {
        if (guestProgress.club[item.area][item.index] !== null) return;
        guestProgress.club[item.area][item.index] = item.name;
        guestProgress.club.assetCosts.players[item.name] = 0;
      });
      window.__ggAuditNextTag = "gift"; /* علامة للتقرير فقط */
      var ok = true;
      if (before && typeof commitClubProgress === "function") ok = commitClubProgress(before);
      else if (typeof saveGuestProgress === "function") ok = saveGuestProgress();
      if (!ok) {
        rollbackStore();
        if (before && typeof restoreClubProgress === "function") restoreClubProgress(before);
        toast("مش قادر أحفظ على الجهاز");
        return null;
      }
      cache.list = cache.list.filter(function (g) { return g.id !== id; });
      paintBadges();
      try { if (window.ggCloud && typeof window.ggCloud.sync === "function") window.ggCloud.sync(); } catch (e) { }
      /* كارت لكل لاعب بنفس أنيميشن فتح الحزمة، وبعد آخر كارت: ملخص الهدية.
         الـ promise مبيخلصش غير لما المستخدم يقفل الملخص: نافذة الهدايا في اللعبة
         بتستناه وبعدها بتفتح نفسها تاني، ولو خلصناه بدري النافذة بتترسم فوق الكارت. */
      return new Promise(function (resolve) {
        var finished = false;
        var finish = function () { if (finished) return; finished = true; resolve(row); };
        try {
          revealCards(row, p, function (shown) {
            /* الكروت اتعرضت خلاص، مفيش صندوق ملخص بعدها. الصندوق البسيط للحالات اللي مفيش فيها كارت. */
            if (shown) finish(); else reveal(row, p, finish);
          });
        } catch (e) { finish(); }
      });
    }).catch(function (err) {
      rollbackStore();
      if (before && typeof restoreClubProgress === "function") restoreClubProgress(before);
      toast("مش قادر أستلم الهدية: " + String((err && err.message) || err || ""));
      return null;
    });
  }

  function escNote(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  /* كشف كل لاعب في الهدية بكارت زي فتح الحزمة في اللعبة:
     بنستخدم صندوق التسليم بتاع اللعبة نفسه (علامة استفهام بتلف وبعدها الكارت)
     وكارت اللعبة الحقيقي cardHTML، كارت واحد لكل لاعب. مفيش صندوق ملخص بعد الكروت:
     أي كلام زيادة (مكان اللاعب، النسخة الزيادة، الكوينز) بيتكتب تحت الكارت نفسه. */
  var REVEAL_STYLE = "<style>" +
    ".sp-tier-big{border:0!important;padding:0!important;font-size:0!important;margin:0!important;background:none!important}" +
    ".gg-card-note{margin:12px 0 2px;font-size:12.5px;font-weight:700;line-height:1.8;color:#d6efe0;text-align:center}" +
    "</style>";

  function revealCards(row, p, done) {
    var packs = typeof SlotPacks !== "undefined" ? SlotPacks : null;
    var canCard = !!(packs && typeof packs.showDelivery === "function" && typeof cardHTML === "function" && typeof findPlayer === "function");
    if (!canCard) { done(false); return; }
    var dups = p.dups || [], extra = p.extra || [], unknown = (p.unknown || []).map(escNote);
    var items = [];
    p.players.forEach(function (item) {
      items.push({ name: item.name, note: item.area === "starters" ? "اتضاف للأساسي · خانة " + (item.index + 1) : "اتضاف للدكة" });
    });
    (p.store || []).forEach(function (name) {
      var inSquad = dups.indexOf(name) >= 0, inStore = extra.indexOf(name) >= 0;
      items.push({ name: name, note: inSquad ? "عندك نسخة منه في التشكيلة · اتضافت نسخة زيادة في أضافي اللاعبين"
        : inStore ? "عندك نسخة في أضافي اللاعبين · اتضافت نسخة زيادة"
          : "اتحفظ في أضافي اللاعبين" });
    });
    /* بنفلتر الأول علشان آخر كارت حقيقي هو اللي ياخد زرار "تم" */
    var cards = [];
    items.forEach(function (item) {
      var player = null;
      try { player = findPlayer(item.name); } catch (e) { player = null; }
      if (player) cards.push({ item: item, player: player });
    });
    if (!cards.length) { done(false); return; }
    var coinLine = p.coins > 0 ? "+" + (typeof formatCoins === "function" ? formatCoins(p.coins) : p.coins) + " 🪙" : "";
    var k = 0;
    function step() {
      if (k >= cards.length) { done(true); return; }
      var c = cards[k++], last = k >= cards.length, lines = [];
      if (k === 1 && coinLine) lines.push(coinLine);
      if (c.item.note) lines.push(c.item.note);
      if (last && unknown.length) lines.push("مش في بيانات اللعبة: " + unknown.join(" · "));
      var noteHTML = lines.length ? '<p class="gg-card-note">' + lines.join("<br>") + "</p>" : "";
      var tierName = "";
      try {
        var tierId = packs._t && typeof packs._t.tierOf === "function" ? packs._t.tierOf(Number(c.player.r) || 0) : "";
        tierName = tierId && packs.SP_TIERS && packs.SP_TIERS[tierId] ? packs.SP_TIERS[tierId].name : "";
      } catch (e) { }
      var card = "";
      try { card = cardHTML(c.player, "pack-player-card"); } catch (e) { card = ""; }
      var big = REVEAL_STYLE + (card ? '<div class="sp-cards n1">' + card + '</div>' : "") + noteHTML;
      var title = ((row && row.title) || "هدية من الإدارة") + (tierName ? " · " + tierName : "");
      try {
        packs.showDelivery({ icon: "🎁", title: title, big: big, btn: last ? "تم" : "التالي" }, function () { step(); });
      } catch (e) { done(true); }
    }
    step();
  }

  function reveal(row, p, done) {
    var big = [];
    if (p.coins > 0) big.push("+" + (typeof formatCoins === "function" ? formatCoins(p.coins) : p.coins) + " 🪙");
    p.players.forEach(function (item) {
      big.push("+" + item.name + (item.area === "starters" ? " · الأساسي" : " · الدكة"));
    });
    (p.store || []).forEach(function (name) { big.push("+" + name + " · أضافي"); });
    var dups = (p.dups || []).map(escNote), extra = (p.extra || []).map(escNote), unknown = (p.unknown || []).map(escNote), lines = [];
    if (dups.length) lines.push("عندك نسخة من " + dups.join(" · ") + " في التشكيلة، فالنسخة الجديدة اتحفظت في أضافي اللاعبين كنسخة زيادة.");
    if (extra.length) lines.push("عندك نسخة من " + extra.join(" · ") + " في أضافي اللاعبين، والنسخة الجديدة اتضافت جنبها كنسخة زيادة.");
    if (unknown.length) lines.push("لاعب مش في بيانات اللعبة: " + unknown.join(" · "));
    if (!big.length) {
      if (!unknown.length) lines.push("الهدية دي مافيهاش حاجة تتضاف.");
    }
    var text = big.length ? big.join(" · ") : "هدية";
    var note = lines.join("<br>");
    var title = (row && row.title) || "هدية من الإدارة";
    try {
      if (typeof SlotPacks !== "undefined" && SlotPacks && typeof SlotPacks.showDelivery === "function") {
        SlotPacks.showDelivery({ icon: "🎁", title: title, big: text, note: note || null, btn: "تمام" }, function () {
          if (typeof done === "function") done();
        });
        return;
      }
    } catch (e) { }
    toast(title + " · " + text + (note ? " — " + note.replace(/<br>/g, " ") : ""));
    if (typeof done === "function") done();
  }

  /* ---------- التشغيل ---------- */
  function tick() {
    if (document.hidden) return;
    refresh();
  }
  /* نافذة الهدايا في اللعبة ونافذة الكشف بنفس الـ z-index (9999)، فبنرفع الكشف فوقها
     علشان لو أي نافذة اتفتحت وهو بيكشف، الكارت يفضل ظاهر. */
  function ensureTopStyle() {
    try {
      if (document.getElementById("gg-owner-gifts-top")) return;
      var st = document.createElement("style");
      st.id = "gg-owner-gifts-top";
      st.textContent = "#sp-overlay{z-index:10050!important}";
      (document.head || document.body).appendChild(st);
    } catch (e) { }
  }

  function start() {
    ensureTopStyle();
    if (cache.timer) return;
    cache.timer = setInterval(tick, POLL_MS);
    refresh();
  }

  window.GGOwnerGifts = {
    list: list,
    ownerList: ownerList,
    earnedList: earnedList,
    countOwner: countOwner,
    countEarned: countEarned,
    count: count,
    refresh: refresh,
    claim: claim,
    hasSession: function () { return !!token(); },
    error: function () { return cache.error; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
