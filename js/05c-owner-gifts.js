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

  /* ---------- قراءة الهدايا المستنية ---------- */
  function refresh() {
    if (!token() || cache.loading) return Promise.resolve(cache.list);
    cache.loading = true;
    return rpc("gg_my_gifts").then(function (rows) {
      cache.list = Array.isArray(rows) ? rows.filter(function (g) { return g && g.id; }) : [];
      cache.error = "";
      cache.lastAt = Date.now();
      cache.loading = false;
      paintBadges();
      return cache.list;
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

  function squadNames(club) {
    return club.starters.concat(club.bench).filter(function (n) { return !!n; });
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
    var out = { coins: 0, players: [], blocked: "", notes: [] };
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
      if (!player) { out.notes.push("لاعب مش معروف: " + ((card && card.n) || "?")); return; }
      if (taken.indexOf(player.n) >= 0) { out.notes.push(player.n + " عندك بالفعل"); return; }
      var slot = freeSlot(starters, bench, groups, player);
      if (!slot) {
        if (!out.blocked) out.blocked = "مفيش خانة فاضية تناسب " + player.n + ". بع لاعب من الدكة أو غيّر الخطة واستلم الهدية بعد كده.";
        return;
      }
      if (slot.area === "starters") starters[slot.index] = player.n; else bench[slot.index] = player.n;
      taken.push(player.n);
      out.players.push({ name: player.n, area: slot.area, index: slot.index });
    });
    return out;
  }

  /* ---------- الاستلام ---------- */
  function claim(id) {
    var gift = null;
    for (var i = 0; i < cache.list.length; i++) if (cache.list[i].id === id) gift = cache.list[i];
    if (!gift) return Promise.resolve(null);
    var before = typeof snapshotClubProgress === "function" ? snapshotClubProgress() : null;
    var p = plan(gift);
    if (p.blocked) { toast(p.blocked); return Promise.resolve(null); }
    /* الخطة حجزت الخانات في التشكيلة فعلاً — نكمل عليها */
    return rpc("gg_claim_gift", { p_id: id }).then(function (rows) {
      var row = Array.isArray(rows) && rows[0] ? rows[0] : null;
      if (!row) {
        if (before && typeof restoreClubProgress === "function") restoreClubProgress(before);
        toast("الهدية دي اتستلمت قبل كده");
        cache.list = cache.list.filter(function (g) { return g.id !== id; });
        paintBadges();
        return null;
      }
      var coins = Number(row.coins) || 0;
      if (coins > 0) {
        guestProgress.coins = Math.min(Number.MAX_SAFE_INTEGER, (Number(guestProgress.coins) || 0) + Math.round(coins));
      }
      p.players.forEach(function (item) {
        if (guestProgress.club[item.area][item.index] !== null) return;
        guestProgress.club[item.area][item.index] = item.name;
        guestProgress.club.assetCosts.players[item.name] = 0;
      });
      var ok = true;
      if (before && typeof commitClubProgress === "function") ok = commitClubProgress(before);
      else if (typeof saveGuestProgress === "function") ok = saveGuestProgress();
      if (!ok) {
        if (before && typeof restoreClubProgress === "function") restoreClubProgress(before);
        toast("مش قادر أحفظ على الجهاز");
        return null;
      }
      cache.list = cache.list.filter(function (g) { return g.id !== id; });
      paintBadges();
      try { if (window.ggCloud && typeof window.ggCloud.sync === "function") window.ggCloud.sync(); } catch (e) { }
      reveal(row, p);
      return row;
    }).catch(function (err) {
      if (before && typeof restoreClubProgress === "function") restoreClubProgress(before);
      toast("مش قادر أستلم الهدية: " + String((err && err.message) || err || ""));
      return null;
    });
  }

  function reveal(row, p) {
    var big = [];
    if (p.coins > 0) big.push("+" + (typeof formatCoins === "function" ? formatCoins(p.coins) : p.coins) + " 🪙");
    p.players.forEach(function (item) { big.push("+" + item.name); });
    var text = big.length ? big.join(" · ") : "هدية";
    var title = (row && row.title) || "هدية من الإدارة";
    try {
      if (typeof SlotPacks !== "undefined" && SlotPacks && typeof SlotPacks.showDelivery === "function") {
        SlotPacks.showDelivery({ icon: "🎁", title: title, big: text, btn: "تمام" }, function () { });
        return;
      }
    } catch (e) { }
    toast(title + " · " + text);
  }

  /* ---------- التشغيل ---------- */
  function tick() {
    if (document.hidden) return;
    refresh();
  }
  function start() {
    if (cache.timer) return;
    cache.timer = setInterval(tick, POLL_MS);
    refresh();
  }

  window.GGOwnerGifts = {
    list: list,
    count: count,
    refresh: refresh,
    claim: claim,
    hasSession: function () { return !!token(); },
    error: function () { return cache.error; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
