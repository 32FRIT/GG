/* Offline shell for the GG static app. */
/* SHELL_VERSION بيتحدّث لوحده من: node tools/build-manifest.mjs
   الكود (shell) بيتبدّل مع كل نسخة. الصور في كاش منفصل عمره طويل ومبيتمسحش. */
<<<<<<< HEAD
const SHELL_VERSION = "449c717f";
=======
<<<<<<< HEAD
const SHELL_VERSION = "33391f3f";
=======
const SHELL_VERSION = "3fa08480";
>>>>>>> fbe05138993062e098e2a86ae4b647f7e7780610
>>>>>>> d0d4281f087ad7a3f9f770c3651eb79f7200a5da
const CACHE = "gg-shell-" + SHELL_VERSION;
const IMAGE_CACHE = "gg-images-v1";
const LEGACY_IMAGE_CACHE = "gg-app-v1"; /* بيتنقل لـ gg-images-v1 من assetManager وبعدين يتمسح */
const KEEP = [CACHE, IMAGE_CACHE, LEGACY_IMAGE_CACHE];
const SHELL = [
  "./",
  "./index.html",
  "./Background.jpg",
  "./Icon.png",
  "./manifest.webmanifest",
  "./css/app.css",
  "./data/fut-data.js",
  "./data/custom-players.js",
  "./data/coach-art.js",
  "./data/hi-cards.js",
  "./packs/gg-packs.js",
  "./js/00-cloud.js",
  "./js/01-data.js",
  "./js/02-helpers.js",
  "./js/03-state.js",
  "./js/04-card-render.js",
  "./js/05a-home.js",
  "./js/05b-club.js",
  "./js/05b-club-store.js",
  "./js/05b-club-lineup.js",
  "./js/05c-market.js",
  "./js/05c-market-gifts.js",
  "./js/05c-gift-hub.js",
  "./js/05c-owner-gifts.js",
  "./js/05f-pass.js",
  "./js/05g-games.js",
  "./js/05h-friends.js",
  "./js/05d-packs.js",
  "./js/05e-events.js",
  "./js/06-game-flow.js",
  "./js/06a-choice-draft.js",
  "./js/07-game-end.js",
  "./js/08-simulation.js",
  "./js/06b-coach.js",
  "./js/09-ai-opponent.js",
  "./js/10-network.js",
  "./js/11-navigation-boot.js",
  "./js/12-assets.js",
  "./js/13-team-identity.js",
  "./js/14-tabbar.js",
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
  /* Fonts and the PeerJS CDN: cached after first use, not required offline. */
  event.respondWith(cacheFirst(request));
});
