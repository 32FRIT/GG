/* Offline shell for the GG static app. */
/* SHELL_VERSION بيتحدّث لوحده من: node tools/build-manifest.mjs
   الكود (shell) بيتبدّل مع كل نسخة. الصور في كاش منفصل عمره طويل ومبيتمسحش. */
/* إشعارات الدفع: ملف منفصل عشان سكربت البناء مايلمسوش. لو فشل تحميله اللعبة بتشتغل عادي. */
try { importScripts("./push-sw.js"); } catch (e) { }
const SHELL_VERSION = "3e5e571b";
const CACHE = "gg-shell-" + SHELL_VERSION;
const IMAGE_CACHE = "gg-images-v1";
const LEGACY_IMAGE_CACHE = "gg-app-v1"; /* بيتنقل لـ gg-images-v1 من assetManager وبعدين يتمسح */
const KEEP = [CACHE, IMAGE_CACHE, LEGACY_IMAGE_CACHE];
const SHELL = [
  "./",
  "./index.html",
  "./download",
  "./download.html",
  "./Background.jpg",
  "./Icon.png",
  "./assets/icon-512.png",
  "./manifest.webmanifest",
  "./css/app.css",
  "./data/custom-players.js",
  "./data/players-ar.js",
  "./data/gg-ar-names.js",
  "./data/coaches.js",
  "./data/coach-art.js",
  "./packs/gg-packs.js",
  "./js/00-cloud.js",
  "./js/01-data.js",
  "./js/01b-tournaments.js",
  "./js/01c-search.js",
  "./js/01d-club-history.js",
  "./js/02-helpers.js",
  "./js/02b-wallet.js",
  "./js/02c-audit.js",
  "./js/02d-pack-storage.js",
  "./js/02e-virtual-list.js",
  "./js/03-state.js",
  "./js/04-card-render.js",
  "./js/05a-home.js",
  "./js/05b-club-lineup.js",
  "./js/05b-club-store.js",
  "./js/05b-club.js",
  "./js/05b-league.js",
  "./js/05c-gift-hub.js",
  "./js/05c-market-gifts.js",
  "./js/05c-market.js",
  "./js/05c-owner-gifts.js",
  "./js/05c-trades.js",
  "./js/05d-card-reveal (5).js",
  "./js/05d-card-reveal.js",
  "./js/05d-events.js",
  "./js/05d-packs.js",
  "./js/05e-events.js",
  "./js/05f-pass.js",
  "./js/05g-games-fit.js",
  "./js/05g-games.js",
  "./js/05h-friends.js",
  "./js/05i-quick.js",
  "./js/05j-news.js",
  "./js/05k-points.js",
  "./js/05l-euro.js",
  "./js/05m-points-wallet.js",
  "./js/06-game-flow.js",
  "./js/06a-choice-draft.js",
  "./js/06b-coach.js",
  "./js/06c-engines.js",
  "./js/06d-league-season.js",
  "./js/06f-guess-engine.js",
  "./js/06g-guess.js",
  "./js/06h-coach-card.js",
  "./js/07-game-end.js",
  "./js/07a-season-engine.js",
  "./js/07b-season-ui.js",
  "./js/07c-season-server.js",
  "./js/07d-division-server.js",
  "./js/07e-tournament-server.js",
  "./js/08-simulation.js",
  "./js/09-ai-opponent.js",
  "./js/10-network.js",
  "./js/11-navigation-boot.js",
  "./js/12-assets.js",
  "./js/13-team-identity.js",
  "./js/14-tabbar.js",
  "./js/15a-myleague-engine.js",
  "./js/15b-myleague.js",
  "./js/98-market-design.js",
  "./assets/icons/icon-180.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => !KEEP.includes(key)).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function cacheKey(request) {
  const url = new URL(request.url);
  return url.origin === self.location.origin ? new Request(url.origin + url.pathname) : request;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      try { await cache.put(cacheKey(request), response.clone()) } catch (_) { }
    }
    return response;
  } catch (error) {
    /* ننظر في الكاش بنفس الـ query كمان، مش بس ignoreSearch — عشان مترجعش
       سكريبت بنسخة قديمة (?v= قديمة) وهو النسخة الجديدة لسه ما اتحملتش. */
    const cached = await caches.match(request);
    if (cached) return cached;
    const stale = await caches.match(request, { ignoreSearch: true });
    if (stale) return stale;
    throw error;
  }
}

async function navigation(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("navigation timeout")), 5000))
    ]);
    if (response && response.ok) {
      try { await cache.put(cacheKey(request), response.clone()) } catch (_) { }
    }
    return response;
  } catch (error) {
    /* الصفحة المطلوبة نفسها الأول (صفحة التحميل مثلًا)، وبعدها شل اللعبة */
    const direct = (await cache.match(cacheKey(request))) || (await cache.match(request, { ignoreSearch: true }));
    if (direct) return direct;
    return (await cache.match("./index.html")) || (await cache.match("./")) || Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  try {
    const cached = await caches.match(request);
    if (cached) return cached;
  } catch (_) { }
  const response = await fetch(request);
  if (response && (response.ok || response.type === "opaque")) {
    try {
      const cache = await caches.open(cacheName || CACHE);
      await cache.put(request, response.clone());
    } catch (_) { }
  }
  return response;
}

self.addEventListener("message", event => {
  if (event.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate") {
    event.respondWith(navigation(request));
    return;
  }
  if (url.origin === self.location.origin) {
    const isImage = request.destination === "image" || /\.(?:png|jpe?g|webp|gif|svg|ico)$/i.test(url.pathname);
    /* السكريبتات بتاتي بعلامة نسخة ?v= بتتغير كل ساعة، فنتعامل معها كـ network-first
       عشان الكاش ميعرضش نسخة قديمة من الكود عند تحديث اللعبة. */
    event.respondWith(isImage ? cacheFirst(request, IMAGE_CACHE) : networkFirst(request));
    return;
  }
  /* الخطوط وPeerJS من الـ CDN بس: بتتحفظ بعد أول مرة. أي طلب تاني بره الدومين (Supabase: الرسايل
     والتحديات والأصحاب) لازم يروح للشبكة كل مرة، ومايتحفظش أبدًا، وإلا هيرجع نفس الرد القديم. */
  const CACHEABLE_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net"];
  if (CACHEABLE_HOSTS.indexOf(url.hostname) !== -1) event.respondWith(cacheFirst(request));
});
