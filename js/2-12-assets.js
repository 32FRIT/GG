/* ================= صور اللعبة: تحميل عند الطلب + كاش ================= */
/* مفيش تحميل كامل للصور قبل اللعب. كل صورة بتتحمل أول ما تظهر على الشاشة
   (كل كروت اللعبة عليها loading="lazy")، وsw.js بيحفظها في كاش الصور (gg-images-v1)
   أول ما تتحمل، فأي فتحة بعد كده بتفتحها من الكاش على طول.
   assets-manifest.json بيفضل بيستخدم عشان نعرف الصور اللي اتغيرت على السيرفر:
   بنشيلها من الكاش وبنعيد تحميلها في الخلفية، من غير ما نمنع اللعب. */
const ASSET_CACHE_NAME = "gg-images-v1"; // نفس الكاش اللي sw.js بيحفظ فيه الصور
const LEGACY_CACHE_NAME = "gg-app-v1"; // كاش قديم بيتنقل لـ gg-images-v1 وبعدين يتمسح
const HASH_KEY = "gg_asset_hashes_v1";
/* داخل تطبيق الأندرويد (APK) الصور جوه التطبيق نفسه: مفيش تحميل ولا تحديث صور،
   التحديث بيجي بنسخة APK جديدة. */
const BUNDLED = !!(window.Capacitor || window.cordova) || !/^https?:$/.test(location.protocol);
/* أقصى عدد صور بنعيد تحميلها في الخلفية بعد ما تتغير. لو التغيير أكبر من كده،
   الباقي بيتشال من الكاش وبيتحمّل لما يظهر على الشاشة. */
const ASSET_REFRESH_LIMIT = 200;
const assetManager = (() => {
  /* كل صور الكروت والمدربين والشعارات: ليستة كاملة للاختبارات (smoke). */
  const urls = [...new Set([
    ...Object.values(typeof COACH_ART !== "undefined" ? COACH_ART : {}),
    ...P.map(player => player.art),
    "./Background.jpg"
  ].filter(path => typeof path === "string" && path.length))]
    .map(path => new URL(path, document.baseURI).href);

  /* state.blocking فاضلة بقيمتها القديمة عشان أي كود لسه بيسأل عليها،
     بس مفيش حاجة بتوقف اللعب مستنية صور. */
  const state = { ready: false, blocking: false, running: false };
  let manifest = null;
  let hashes = readHashes();
  let saveTimer = null;
  /* صور اتشالت من الكاش ومستنية تتحمل من جديد: مانسجّلش بصمتها من الشاشة
     وهي لسه بتتحمل، وإلا ممكن نسجّل البصمة الجديدة على صورة قديمة. */
  const pending = new Set();

  function readHashes() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HASH_KEY) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (error) { return {}; }
  }
  /* الحفظ مجمّع: الصور بتتحمل ورا بعض، ومش عايزين نكتب في localStorage مع كل صورة. */
  function saveHashes() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try { localStorage.setItem(HASH_KEY, JSON.stringify(hashes)) } catch (_) { }
    }, 1200);
  }
  window.addEventListener("pagehide", () => {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    try { localStorage.setItem(HASH_KEY, JSON.stringify(hashes)) } catch (_) { }
  });

  function relPath(url) {
    const base = new URL("./", document.baseURI).pathname;
    const path = new URL(url, document.baseURI).pathname;
    return path.startsWith(base) ? path.slice(base.length) : path.replace(/^\//, "");
  }

  async function loadManifest() {
    try {
      const response = await fetch("./assets-manifest.json", { cache: "no-cache" });
      if (!response.ok) return;
      const json = await response.json();
      if (json && json.files && typeof json.files === "object") manifest = json.files;
    } catch (_) { }
  }

  async function openCache() {
    if (location.protocol === "file:" || typeof caches === "undefined") return null;
    try { return await caches.open(ASSET_CACHE_NAME) }
    catch (error) { return null }
  }

  /* ينقل الصور من الكاش القديم (gg-app-v1) للكاش الدائم بدل ما تتحمل تاني. */
  async function migrateLegacy() {
    if (typeof caches === "undefined") return;
    try {
      if (!(await caches.has(LEGACY_CACHE_NAME))) return;
      const from = await caches.open(LEGACY_CACHE_NAME);
      const to = await caches.open(ASSET_CACHE_NAME);
      for (const request of await from.keys()) {
        if (!/\.(?:png|jpe?g|webp|gif|svg)$/i.test(new URL(request.url).pathname)) continue;
        if (await to.match(request)) continue;
        const hit = await from.match(request);
        if (hit) await to.put(request, hit);
      }
      await caches.delete(LEGACY_CACHE_NAME);
    } catch (_) { }
  }

  function addUrls(paths) {
    (paths || []).forEach(path => {
      if (typeof path !== "string" || !path) return;
      try {
        const absolute = new URL(path, document.baseURI).href;
        if (!urls.includes(absolute)) urls.push(absolute);
      } catch (_) { }
    });
  }

  /* شعارات الأندية والدوريات (assets/clubs و assets/leagues) بتتضاف من assets-manifest.json
     عشان أي شعار جديد يتحط في الفولدر يتحمّل لوحده من غير تعديل هنا. */
  function addLogoArt() {
    if (!manifest) return;
    addUrls(Object.keys(manifest).filter(key => /^assets\/(?:clubs|leagues)\//.test(key)));
  }

  function packArtUrls() {
    const packs = window.GG_PACKS;
    if (!packs || typeof packs !== "object") return [];
    return Object.values(packs).flatMap(pack =>
      pack && Array.isArray(pack.players) ? pack.players.map(player => player && player.art) : []
    ).filter(path => typeof path === "string" && path.length);
  }

  function addPackArt() {
    addUrls(packArtUrls());
  }

  /* بنشيل من كاش الصور: كل صورة بصمتها اتغيّرت على السيرفر (هتتحمّل من جديد لما تظهر)،
     وكل صورة اتشالت من الريبو. اللي بيتشال بيرجع في الليستة عشان نعيد تحميله في الخلفية. */
  async function pruneCache() {
    if (!manifest) return [];
    const cache = await openCache();
    if (!cache) return [];
    const stale = [];
    try {
      for (const request of await cache.keys()) {
        const key = relPath(request.url);
        if (!key.startsWith("assets/")) continue;
        if (!(key in manifest)) { await cache.delete(request); delete hashes[key]; continue; }
        if (hashes[key] && hashes[key] !== manifest[key]) {
          await cache.delete(request);
          delete hashes[key];
          pending.add(key);
          stale.push(key);
        }
      }
    } catch (_) { }
    saveHashes();
    return stale;
  }

  /* الصور اللي اتغيرت بتتحمل في الخلفية واللعبة شغالة عادي. بنستخدم cache:"reload"
     عشان نتخطى كاش المتصفح، وإلا ممكن ترجع النسخة القديمة تاني. */
  async function refreshStale(keys) {
    const cache = await openCache();
    for (const key of keys.slice(0, ASSET_REFRESH_LIMIT)) {
      try {
        const url = new URL("./" + key, document.baseURI).href;
        const response = await fetch(url, { cache: "reload" });
        if (response && response.ok) {
          if (cache) await cache.put(url, response.clone());
          hashes[key] = manifest[key];
        }
      } catch (_) { }
    }
    /* اللي ماتحملش (فوق الحد أو الشبكة وقعت) بيتحمل لما يظهر على الشاشة */
    keys.forEach(key => pending.delete(key));
    saveHashes();
  }

  /* لو الـ sw.js لسه مش ماسك الصفحة (أول زيارة)، الصور اللي اتحملت مش بتتحفظ لوحدها،
     فبنحفظها إحنا في كاش الصور. بعد كده sw.js هو اللي بيحفظ أي صورة بتتحمل. */
  const fillQueue = [];
  let filling = false;
  function fillCache(url) {
    if (fillQueue.includes(url) || fillQueue.length >= 60) return;
    fillQueue.push(url);
    if (filling) return;
    filling = true;
    (async () => {
      while (fillQueue.length) {
        const next = fillQueue.shift();
        try {
          const cache = await openCache();
          if (cache && !(await cache.match(next))) {
            const response = await fetch(next, { cache: "force-cache" });
            if (response && response.ok) await cache.put(next, response.clone());
          }
        } catch (_) { }
      }
      filling = false;
    })();
  }

  /* أي صورة ظهرت على الشاشة: بنسجّل بصمتها (عشان نعرف بعدين لو اتغيرت على السيرفر)،
     وبنحفظها في الكاش لو الـ service worker لسه مش شغال. */
  function noteLoaded(src) {
    if (!state.ready || BUNDLED || !manifest || !src) return;
    let url;
    try { url = new URL(src, document.baseURI) } catch (_) { return }
    if (url.origin !== location.origin) return;
    const key = relPath(url.href);
    if (!(key in manifest) || pending.has(key)) return;
    if (hashes[key] !== manifest[key]) { hashes[key] = manifest[key]; saveHashes(); }
    if (navigator.serviceWorker && navigator.serviceWorker.controller) return;
    fillCache(url.href);
  }

  document.addEventListener("load", event => {
    const image = event.target;
    if (image && image.tagName === "IMG") noteLoaded(image.currentSrc || image.src);
  }, true);

  /* مفيش شاشة تحميل صور تاني: الصور بتتحمل وهي بتظهر. الدالة فاضلة عشان
     الشاشات اللي بتنادي عليها (الرئيسية) ماتقعش. */
  function renderPanel() {
    const slot = document.getElementById("asset-slot");
    if (slot) slot.innerHTML = "";
  }

  async function boot() {
    if (BUNDLED) { state.ready = true; return; }
    migrateLegacy();
    await loadManifest();
    if (!window.GG_PACKS && typeof loadPacks === "function") {
      try { await loadPacks() } catch (_) { }
    }
    addPackArt();
    addLogoArt();
    const stale = await pruneCache();
    state.ready = true;
    /* صور كانت اترسمت على الشاشة قبل ما المانيفست يوصل: بنسجّل بصمتها
       وبنحفظها في الكاش دلوقتي، عشان ماتضيعش من غير ما تتحفظ. */
    Array.prototype.forEach.call(document.images || [], image => noteLoaded(image.currentSrc || image.src));
    /* الصور اللي اتغيرت بتتحمل في الخلفية — مش بنستناها ومش بنمنع اللعب. */
    if (stale.length) refreshStale(stale);
  }

  return { urls, state, boot, renderPanel, addPackArt, addUrls, done: () => true };
})();
window.assetManager = assetManager;
window.renderAssetPanel = assetManager.renderPanel;
if (!/[?&]smoke=/.test(location.search)) {
  assetManager.boot().catch(error => console.warn("Asset sync boot failed.", error));
}
