/* ================= ASSET DOWNLOAD ================= */
    const ASSET_CACHE_NAME = "gg-images-v1"; // كاش الصور الدائم (الـ sw.js مبيمسحوش)
    const LEGACY_CACHE_NAME = "gg-app-v1";
    const HASH_KEY = "gg_asset_hashes_v1";
    /* داخل تطبيق الأندرويد (APK) الصور جوه التطبيق نفسه: مفيش تحميل ولا تحديث صور،
       التحديث بيجي بنسخة APK جديدة. */
    const BUNDLED = !!(window.Capacitor || window.cordova) || !/^https?:$/.test(location.protocol);
    const ASSET_STATE_KEY = "gg_assets_v1";
    const ASSET_SIZE_LABEL = "حوالي 100 ميجا";
    /* كل نصوص شاشة التحديث هنا في مكان واحد عشان تتغير بسهولة. */
    const ASSET_TEXT = {
      /* اسم الشاشة «تحديث» */
      title: "تحديث",
      failTitle: "التحميل لم يكتمل",
      failNet: "تعذر تحميل بعض الصور. تأكد من اتصال الإنترنت وجرّب تاني.",
      failSpace: "مساحة الجهاز مش كافية لتخزين كل الصور.",
      retry: "حاول تاني",
      enterAnyway: "ادخل بردو"
    };
    const assetManager = (() => {
      /* نسخة بيانات الصور: كانت بتاخد تاريخ fut-data.snapshot، والقيمة دي محفوظة زي ما هي
         عشان الأجهزة اللي حمّلت الصور قبل كده ما تعيدش التحميل. */
      const version = "2026-11-14";
      const urls = [...new Set([
        ...Object.values(typeof COACH_ART !== "undefined" ? COACH_ART : {}),
        ...P.map(player => player.art),
        "./Background.jpg"
      ].filter(path => typeof path === "string" && path.length))]
        .map(path => new URL(path, document.baseURI).href);

      const state = { bytesDone: 0, bytesTotal: 0, running: false, mode: null, done: 0, failed: [], missing: [], uncached: 0, refresh: false, cache: null, blocking: false, strict: false };
      /* بصمة SHA-1 (أول 10 حروف) لمحتوى الصورة، نفس اللي assets-manifest.json بيسجلها */
      async function sha10(buffer) {
        if (!(window.crypto && crypto.subtle && crypto.subtle.digest)) return "";
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", buffer));
        let hex = "";
        for (let i = 0; i < 5; i++) hex += digest[i].toString(16).padStart(2, "0");
        return hex;
      }
      let stored = readState();
      let done = stored.version === version && !!stored.done;
      /* No saved version means this is the first run of the downloader; keep
         whatever the browser already cached instead of refetching all of it. */
      const versionChanged = false; // بقى التحديث بالبصمات (assets-manifest.json) مش بإعادة تحميل الكل
      let renderTimer = null;
      let promptBox = null;
      let overlay = null;
      let pill = null;
      let booted = false;
      let manifest = null;
      let sizes = {};
      const mb = n => (n / 1048576).toFixed(n >= 10485760 ? 0 : 1);
      let hashes = readHashes();

      function readHashes() {
        try {
          const parsed = JSON.parse(localStorage.getItem(HASH_KEY) || "{}");
          return parsed && typeof parsed === "object" ? parsed : {};
        } catch (error) { return {}; }
      }
      function writeHashes() {
        try { localStorage.setItem(HASH_KEY, JSON.stringify(hashes)) } catch (_) { }
      }
      function relPath(url) {
        const base = new URL("./", document.baseURI).pathname;
        const path = new URL(url).pathname;
        return path.startsWith(base) ? path.slice(base.length) : path.replace(/^\//, "");
      }
      async function loadManifest() {
        try {
          const response = await fetch("./assets-manifest.json", { cache: "no-cache" });
          if (!response.ok) return;
          const json = await response.json();
          if (json && json.files && typeof json.files === "object") { manifest = json.files; sizes = json.sizes || {}; }
        } catch (_) { }
      }
      function staleUrls() {
        if (!manifest) return [];
        return urls.filter(url => { const key = relPath(url); return manifest[key] && hashes[key] !== manifest[key]; });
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
      /* أول مرة بعد التحديث ده: اللي نزّل الصور قبل كده نعتبرها حديثة ونسجّل بصماتها. */
      async function adoptExisting() {
        if (!manifest || stored.hashesInit) return;
        if (stored.done) {
          const cache = await openCache();
          for (const url of urls) {
            const key = relPath(url);
            if (manifest[key] && cache && await cache.match(url).catch(() => null)) hashes[key] = manifest[key];
          }
          writeHashes();
        }
        writeState({ hashesInit: true });
      }
      async function pruneRemoved() {
        if (!manifest || !state.cache) return;
        try {
          for (const request of await state.cache.keys()) {
            const key = relPath(request.url);
            if (key.startsWith("assets/") && !(key in manifest)) { await state.cache.delete(request); delete hashes[key]; }
          }
        } catch (_) { }
      }

      function readState() {
        try {
          const parsed = JSON.parse(localStorage.getItem(ASSET_STATE_KEY) || "{}");
          return parsed && typeof parsed === "object" ? parsed : {};
        } catch (error) {
          return {};
        }
      }

      function writeState(patch) {
        stored = { ...stored, ...patch };
        try { localStorage.setItem(ASSET_STATE_KEY, JSON.stringify(stored)) }
        catch (error) { console.warn("Could not save asset state.", error) }
      }

      function percent() {
        if (state.bytesTotal > 0) return Math.min(100, Math.round(state.bytesDone / state.bytesTotal * 100));
        const settled = state.done + state.failed.length;
        return urls.length ? Math.round(settled / urls.length * 100) : 100;
      }

      function addUrls(paths) {
        let added = 0;
        (paths || []).forEach(path => {
          if (typeof path !== "string" || !path) return;
          try {
            const absolute = new URL(path, document.baseURI).href;
            if (!urls.includes(absolute)) { urls.push(absolute); added++; }
          } catch (_) { }
        });
        return added;
      }

      /* شعارات الأندية والدوريات (assets/clubs و assets/leagues): بتتضاف من assets-manifest.json
         عشان أي شعار جديد يتحط في الفولدر يتحمّل لوحده من غير تعديل هنا. */
      function addLogoArt() {
        if (!manifest) return 0;
        const added = addUrls(Object.keys(manifest).filter(key => /^assets\/(?:clubs|leagues)\//.test(key)));
        if (added) refreshDoneState();
        return added;
      }

      function urlsSignature() {
        let hash = 2166136261;
        const joined = urls.slice().sort().join("|");
        for (let index = 0; index < joined.length; index++) {
          hash ^= joined.charCodeAt(index);
          hash = Math.imul(hash, 16777619);
        }
        return (hash >>> 0).toString(36);
      }

      let holdRefresh = false; // أثناء الإقلاع بنضيف كل الروابط الأول وبعدين نقارن البصمة مرة واحدة
      function refreshDoneState() {
        if (!done || holdRefresh) return false;
        const signature = urlsSignature();
        const covered = stored.signature
          ? stored.signature === signature
          : Number.isSafeInteger(stored.count) && stored.count >= urls.length;
        if (!covered) {
          done = false;
          writeState({ done: false });
          return true;
        }
        return false;
      }

      function packArtUrls() {
        const packs = window.GG_PACKS;
        if (!packs || typeof packs !== "object") return [];
        return Object.values(packs).flatMap(pack =>
          pack && Array.isArray(pack.players) ? pack.players.map(player => player && player.art) : []
        ).filter(path => typeof path === "string" && path.length);
      }

      function addPackArt() {
        if (!booted) return 0;
        const added = addUrls(packArtUrls());
        refreshDoneState();
        if (added) renderPanel();
        return added;
      }

      async function openCache() {
        if (location.protocol === "file:" || typeof caches === "undefined") return null;
        try { return await caches.open(ASSET_CACHE_NAME) }
        catch (error) { return null }
      }

      async function verifyStoredDone() {
        if (!done) return;
        if (location.protocol === "file:") return;
        if (typeof caches === "undefined") { done = false; return }
        const cache = await openCache();
        if (!cache) { done = false; return }
        /* الملفات الناقصة من السيرفر (مش في الـ manifest) مستحيل تكون محفوظة، فمنعتمدش عليها في العينة */
        const pool = manifest ? urls.filter(u => manifest[relPath(u)]) : urls;
        const samples = pool.length
          ? [pool[0], pool[Math.floor(pool.length / 2)], pool[pool.length - 1]]
          : [];
        const hits = await Promise.all(samples.map(url => cache.match(url).catch(() => null)));
        if (hits.some(hit => !hit)) {
          done = false;
          writeState({ done: false });
        }
      }

      async function fetchAsset(url, force) {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 30000) : null;
        try {
          const response = await fetch(url, {
            ...(force ? { cache: "reload" } : {}),
            ...(controller ? { signal: controller.signal } : {})
          });
          if (!response.ok) { const err = new Error("HTTP " + response.status); err.status = response.status; throw err; }
          return response;
        } finally {
          if (timer) clearTimeout(timer);
        }
      }

      function preloadImage(url) {
        return new Promise((resolve, reject) => {
          const image = new Image();
          const timer = setTimeout(() => { image.src = ""; reject(new Error("Image timeout")) }, 20000);
          image.onload = () => { clearTimeout(timer); resolve() };
          image.onerror = () => { clearTimeout(timer); reject(new Error("Image failed")) };
          image.src = url;
        });
      }

      function useFetchGate() { return location.protocol !== "file:"; }

      function removePrompt() {
        if (promptBox) { promptBox.remove(); promptBox = null }
      }

      function showPrompt() {
        if (promptBox || done || state.running) return;
        if (!document.querySelector(".start-screen")) return;
        if (typeof gameInProgress === "function" && gameInProgress()) return;
        if (document.querySelector("[data-welcome-guide]")) {
          setTimeout(showPrompt, 1000);
          return;
        }
        promptBox = document.createElement("div");
        promptBox.className = "pick-overlay sale-overlay";
        promptBox.setAttribute("data-asset-prompt", "");
        promptBox.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true" aria-labelledby="asset-title">
      <div class="asset-dialog-title" id="asset-title">تحميل صور اللعبة</div>
      <p class="note">حمّل صور اللعبة (${ASSET_SIZE_LABEL})</p>
      <div class="pick-actions">
        <button class="btn w" id="asset-yes" type="button">حمّل الآن (واي فاي يفضّل)</button>
        <button class="btn g w" id="asset-no" type="button">مش دلوقتي</button>
      </div>
    </div>`;
        document.body.appendChild(promptBox);
        promptBox.querySelector("#asset-yes").onclick = () => {
          removePrompt();
          start("foreground");
        };
        promptBox.querySelector("#asset-no").onclick = () => {
          removePrompt();
          writeState({ version, done: false, declined: true, askAfter: Date.now() + 3 * 86400000 });
          toast("تمام، الصور هتتحمّل لحظة ما تحتاجها، وتقدر تحمّلها من الرئيسية");
        };
      }

      function renderPanel() {
        const slot = document.getElementById("asset-slot");
        if (!slot) return;
        if (done) {
          slot.innerHTML = "";
          return;
        }
        const running = state.running;
        const failed = state.failed.length + state.uncached;
        const pct = percent();
        const imageUpdates = stored.at && manifest ? staleUrls().length : 0;
        const hasImageUpdate = imageUpdates > 0 && !running;
        const title = hasImageUpdate ? "تحديث صور اللاعبين" : "صور اللعبة";
        const meta = running
          ? `بنجهز الصور… ${pct}%`
          : failed
            ? "التحميل لم يكتمل"
            : hasImageUpdate
              ? `فيه ${imageUpdates} صورة محتاجة تحديث`
              : `لسه مش متحملة · ${ASSET_SIZE_LABEL}`;
        slot.innerHTML = `<div class="asset-card">
      <div class="asset-row">
        <span><b class="asset-title">${title}</b><span class="asset-meta">${meta}</span></span>
        ${running ? "" : `<button class="btn g sm" id="asset-go" type="button">${failed ? "كمّل التحميل" : hasImageUpdate ? "تحديث الصور" : "تحميل الأصول"}</button>`}
      </div>
      ${running ? `<div class="asset-track"><i id="asset-panel-bar" style="width:${pct}%"></i></div>` : ""}
    </div>`;
        const go = document.getElementById("asset-go");
        if (go) go.onclick = () => start("foreground");
      }

      function renderPill() {
        const show = state.running && state.mode === "background" && !document.querySelector(".start-screen");
        if (!show) {
          if (pill) { pill.remove(); pill = null }
          return;
        }
        if (!pill) {
          pill = document.createElement("div");
          pill.className = "asset-pill";
          pill.setAttribute("aria-live", "polite");
          pill.innerHTML = `<div class="asset-pill-text" id="asset-pill-text"></div><div class="asset-track"><i id="asset-pill-bar"></i></div>`;
          document.body.appendChild(pill);
        }
        const pct = percent();
        pill.querySelector("#asset-pill-text").textContent = `تحميل الصور ${pct}%` + (state.bytesTotal ? ` · ${mb(state.bytesDone)}/${mb(state.bytesTotal)} MB` : "");
        pill.querySelector("#asset-pill-bar").style.width = pct + "%";
      }

      function hideOverlay() {
        if (overlay) { overlay.remove(); overlay = null }
      }

      function renderOverlay() {
        if (!overlay || !state.running) return;
        const pct = percent();
        const text = overlay.querySelector("#asset-progress-text");
        const bar = overlay.querySelector("#asset-progress-bar");
        /* مؤشر التحميل وبس: النسبة، وقد إيه اتحمّل من الإجمالي، وقد إيه فاضل */
        if (text) {
          const left = mb(Math.max(0, state.bytesTotal - state.bytesDone));
          text.innerHTML = `<b dir="ltr">${pct}%</b>` + (state.bytesTotal
            ? `<small>فاضل ${left} ميجا</small>`
            : "");
        }
        if (bar) bar.style.width = pct + "%";
      }

      function showOverlay() {
        if (overlay) { renderOverlay(); return }
        overlay = document.createElement("div");
        overlay.className = "pick-overlay sale-overlay";
        overlay.setAttribute("data-asset-progress", "");
        if (state.blocking) {
          overlay.style.zIndex = "99990";
          overlay.style.pointerEvents = "auto";
          overlay.style.touchAction = "none";
          overlay.tabIndex = -1;
        }
        overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true" aria-live="polite" aria-label="${ASSET_TEXT.title}">
      <div class="asset-dialog-title">${ASSET_TEXT.title}</div>
      <p class="asset-progress-text" id="asset-progress-text"></p>
      <div class="asset-track"><i id="asset-progress-bar"></i></div>
      ${state.blocking ? "" : `<div class="pick-actions"><button class="btn g w" id="asset-background" type="button">كمّل في الخلفية</button></div>`}
    </div>`;
        document.body.appendChild(overlay);
        const bg = overlay.querySelector("#asset-background");
        if (bg) bg.onclick = () => {
          state.mode = "background";
          hideOverlay();
          renderAll();
        };
        renderOverlay();
      }

      function showError() {
        if (!overlay) return;
        overlay.innerHTML = `<div class="pick-dialog" role="dialog" aria-modal="true" aria-label="التحميل لم يكتمل">
      <div class="asset-dialog-title">${ASSET_TEXT.failTitle}</div>
      <p class="note">${state.uncached ? ASSET_TEXT.failSpace : ASSET_TEXT.failNet}</p>
      <div class="pick-actions">
        <button class="btn w" id="asset-retry" type="button">${ASSET_TEXT.retry}</button>
        ${!state.blocking ? `<button class="btn g w" id="asset-close" type="button">إغلاق</button>` : (state.uncached ? `<button class="btn g w" id="asset-close" type="button">${ASSET_TEXT.enterAnyway}</button>` : "")}
      </div>
    </div>`;
        if (state.blocking) overlay.style.zIndex = "99990";
        overlay.querySelector("#asset-retry").onclick = () => { hideOverlay(); start("foreground") };
        const closeBtn = overlay.querySelector("#asset-close");
        if (closeBtn) closeBtn.onclick = () => { state.blocking = false; hideOverlay(); };
      }

      function renderAll() {
        renderPanel();
        renderPill();
        renderOverlay();
      }

      function scheduleRender() {
        if (renderTimer) return;
        renderTimer = setTimeout(() => {
          renderTimer = null;
          if (state.running) renderAll();
        }, 150);
      }

      function finish() {
        state.running = false;
        writeHashes();
        if (state.missing.length) console.warn("Skipped missing images:", state.missing);
        if (!state.failed.length && !state.uncached) {
          done = true;
          state.blocking = false;
          pruneRemoved().then(writeHashes);
          writeState({ version, done: true, declined: false, count: urls.length, signature: urlsSignature(), at: Date.now(), ...(state.strict && manifest ? { verifiedV2: true } : {}) });
          hideOverlay();
          renderAll();
          toast("تم تحميل كل صور اللعبة ✓");
          return;
        }
        writeState({ version, done: false });
        renderPanel();
        renderPill();
        if (state.blocking) { showOverlay(); showError(); }
        else if (overlay) showError();
        else toast("تعذر تحميل بعض الصور — جرّب تاني من الرئيسية");
      }

      async function run() {
        state.done = 0;
        state.bytesDone = 0;
        state.bytesTotal = urls.reduce((sum, u) => sum + (sizes[relPath(u)] || 0), 0);
        state.failed = [];
        state.missing = [];
        state.uncached = 0;
        state.strict = !stored.verifiedV2;
        state.refresh = versionChanged;
        if (state.mode === "foreground") showOverlay(); else renderAll();
        state.cache = await openCache();
        /* مفيش كاش على الجهاز (وضع خاص مثلاً): الصور هتتحمل وقت الاستخدام، مفيش داعي نقفل اللعبة */
        if (!state.cache && useFetchGate()) { state.running = false; state.blocking = false; hideOverlay(); renderAll(); return; }
        if (navigator.storage && typeof navigator.storage.persist === "function") {
          navigator.storage.persist().catch(() => { });
        }
        let cursor = 0;
        const useFetch = location.protocol !== "file:";
        const worker = async () => {
          while (cursor < urls.length) {
            const url = urls[cursor++];
            let loaded = false;
            try {
              const key = relPath(url);
              const want = manifest && manifest[key];
              /* ملف مش موجود على السيرفر أصلاً (مش في الـ manifest): بنعدّي عليه، مش خطأ */
              if (manifest && !want) { state.missing.push(url); state.done++; scheduleRender(); continue; }
              const cached = state.cache ? await state.cache.match(url).catch(() => null) : null;
              let fresh = !!cached && (!want || (hashes[key] === want && !state.strict));
              /* بنراجع محتوى الصورة المحفوظة فعلاً ببصمتها: لو طابقت نعتبرها حديثة، ولو لأ بتتحمل من جديد */
              if (cached && !fresh && want) {
                try {
                  const got = await sha10(await cached.clone().arrayBuffer());
                  if (got && got === want) { hashes[key] = want; fresh = true; }
                  else if (!got && hashes[key] === want) fresh = true;
                } catch (_) { }
              }
              if (fresh) {
                loaded = true;
              } else {
                if (useFetch) {
                  let notFound = false;
                  /* الـ sw.js بيرجّع الصورة المحفوظة لأي طلب صورة، حتى مع cache:"reload". فلازم نشيل النسخة القديمة الأول وإلا التحديث بيرجع نفس القديمة. */
                  let backup = null;
                  if (cached && state.cache) { backup = cached.clone(); try { await state.cache.delete(url) } catch (_) { } }
                  for (let attempt = 0; attempt < 3 && !loaded && !notFound; attempt++) {
                    try {
                      const response = await fetchAsset(url, !!want);
                      if (state.cache) {
                        try { await state.cache.put(url, response.clone()) }
                        catch (error) {
                          const stored = await state.cache.match(url).catch(() => null);
                          if (!stored) state.uncached++;
                        }
                      }
                      const got = want ? await sha10(await response.arrayBuffer()) : "";
                      if (want && got && got !== want && attempt < 2) throw new Error("stale copy");
                      /* لو النسخة لسه قديمة على السيرفر (النشر بياخد دقايق): بنكمل، وبنعيد المراجعة في الفتحة الجاية */
                      if (want && got && got !== want) console.warn("Image still differs from manifest after retries, accepting:", key);
                      if (want) hashes[key] = want;
                      if (!want) await response.blob();
                      loaded = true;
                    } catch (error) {
                      if (error && (error.status === 404 || error.status === 410)) { notFound = true; break; }
                      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 300 + attempt * 600));
                    }
                  }
                  /* لو التحميل فشل، نرجّع النسخة القديمة بدل ما نسيب الصورة فاضية */
                  if (!loaded && backup && state.cache) { try { await state.cache.put(url, backup) } catch (_) { } }
                  if (notFound) { state.missing.push(url); state.done++; scheduleRender(); continue; }
                }
                if (!loaded) {
                  try { await preloadImage(url); loaded = true } catch (_) { }
                }
              }
            } catch (error) { }
            if (loaded) { state.done++; state.bytesDone += sizes[relPath(url)] || 0; if (state.done % 40 === 0) writeHashes(); }
            else state.failed.push(url);
            scheduleRender();
            if (state.mode === "background") {
              await new Promise(resolve => setTimeout(resolve, 55));
            }
          }
        };
        await Promise.all(Array.from({ length: state.mode === "foreground" ? 4 : 2 }, worker));
        finish();
      }

      function start(mode) {
        if (state.running) {
          state.mode = mode;
          if (mode === "foreground") showOverlay();
          else hideOverlay();
          renderAll();
          return;
        }
        removePrompt();
        state.running = true;
        state.mode = mode;
        renderAll();
        run().catch(error => {
          console.error("Asset download failed.", error);
          state.running = false;
          writeState({ version, done: false });
          renderAll();
          if (state.blocking) { showOverlay(); showError(); }
          else toast("تعذر تحميل الصور — جرّب تاني");
        });
      }

      async function boot() {
        booted = true;
        /* أثناء مراجعة manifest والكاش ما نسمحش بدخول اللعب؛ نرفع الحجب قبل أي انتظار ونشيله فقط لما نثبت إن الأصول جاهزة. */
        state.blocking = true;
        /* من أول الإقلاع لحد ما كل الروابط (الباكات والشعارات) تتضاف، منقارنش البصمة: المقارنة بروابط ناقصة كانت بتقلب "تم التحميل" لـ "لسه" في كل فتحة. */
        holdRefresh = true;
        if (BUNDLED) { holdRefresh = false; done = true; state.blocking = false; renderPanel(); return; }
        await migrateLegacy();
        await loadManifest();
        if (!window.GG_PACKS && typeof loadPacks === "function") {
          try { await loadPacks() } catch (_) { }
        }
        addPackArt();
        addLogoArt();
        holdRefresh = false;
        refreshDoneState();
        await verifyStoredDone();
        /* adoptExisting كانت بتعتبر أي صورة محفوظة حديثة من غير ما تراجعها. دلوقتي الفتحة الأولى بتراجع كل صورة بمحتواها. */
        if (stored.verifiedV2) await adoptExisting();
        else writeState({ hashesInit: true });
        if (done && !stored.signature) writeState({ signature: urlsSignature(), count: urls.length });
        /* A new data snapshot means every portrait may have changed, so never
           carry the previous version's "downloaded" flag into this one. */
        if (versionChanged) writeState({ version, done: false, declined: false });
        if (done && staleUrls().length) { done = false; writeState({ done: false }); }
        /* مراجعة المحتوى لمرة واحدة بعد التحديث ده، بس لو قدرنا نقرا الـ manifest */
        if (done && !stored.verifiedV2 && manifest) { done = false; writeState({ done: false }); }
        renderPanel();
        /* كل حاجة محدّثة: ندخل على طول من غير أي شاشة */
        if (done) { state.blocking = false; return }
        /* مفيش manifest (أوفلاين) والصور اتحملت قبل كده: مش هنقدر نراجع، فبنفتح اللعبة */
        if (!manifest && stored.at) { state.blocking = false; return }
        /* غير كده: شاشة تحميل إجبارية لحد ما الصور تخلص */
        state.blocking = true;
        start("foreground");
      }

      return { urls, state, boot, start, renderPanel, done: () => done, addPackArt };
    })();
    /* بوابة الأصول: امنع شاشات اللعب عند نقطة دخولها قبل أي تغيير في الشاشة أو حالة المباراة. */
    function guardAssetEntrypoint(name, fn) {
      if (typeof fn !== "function" || fn.__ggAssetGuarded) return fn;
      const guarded = function (...args) {
        if (assetManager.state.blocking) return false;
        return fn.apply(this, args);
      };
      guarded.__ggAssetGuarded = true;
      guarded.__ggAssetOriginal = fn;
      /* اسم الدالة لازم يفضل زي الأصل: شريط التابات بيعرف الشاشة من الاسم
         (screenModes)، ولو الاسم اتغيّر لـ"guarded" الشريط بيختفي. */
      try { Object.defineProperty(guarded, "name", { value: name || fn.name || "guarded", configurable: true }) } catch (_) { }
      return guarded;
    }
    if (window.GGGames && typeof window.GGGames.screen === "function") {
      window.GGGames.screen = guardAssetEntrypoint("screenModes", window.GGGames.screen);
    }
    [
      "screenModes", "screenDraftModes", "screenClubDifficulties", "screenFormations",
      "screenRoom", "screenWait", "screenEvents", "screenTournamentBracket",
      "screenTable", "startAIGame", "startClubMatch", "startGame", "startChoiceDraft",
      "startTournamentMatch"
    ].forEach(name => {
      if (typeof window[name] === "function") window[name] = guardAssetEntrypoint(name, window[name]);
    });
    if (window.ggLeague) {
      ["open", "play", "table"].forEach(key => {
        if (typeof window.ggLeague[key] === "function") window.ggLeague[key] = guardAssetEntrypoint("league." + key, window.ggLeague[key]);
      });
    }
    if (window.ggCoach) {
      ["open", "home", "start", "lobby", "linked"].forEach(key => {
        if (typeof window.ggCoach[key] === "function") window.ggCoach[key] = guardAssetEntrypoint("coach." + key, window.ggCoach[key]);
      });
    }
    ["pointerdown", "pointerup", "click", "touchstart", "touchend", "keydown", "submit", "change", "contextmenu"].forEach(type => {
      document.addEventListener(type, event => {
        if (!assetManager.state.blocking) return;
        const modal = document.querySelector('[data-asset-progress] .pick-dialog');
        if (modal && modal.contains(event.target)) return;
        /* شاشة تحديث اللعبة (gg-update-bar في index.html) فوق البوابة: زرارها لازم يشتغل */
        if (event.target && event.target.closest && event.target.closest("#gg-update-bar")) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      }, true);
    });
    window.assetManager = assetManager;
    window.renderAssetPanel = assetManager.renderPanel;
    if (!/[?&]smoke=/.test(location.search)) {
      assetManager.boot().catch(error => console.warn("Asset sync boot failed.", error));
    }

