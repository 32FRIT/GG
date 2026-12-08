/* محلي فقط — أدوات مسح النص العلوي من كروت GG (rating / position / alt badges).
   بتتنادى من سكربت خارجي في /tmp/work/ggtop.mjs. مش جزء من اللعبة. */
(function () {
  const el = id => document.getElementById(id);
  const fire = (n, t) => n.dispatchEvent(new Event(t, { bubbles: true }));
  const setV = (id, v, t) => { const n = el(id); if (!n) return; n.value = v; fire(n, t || "input"); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ensure = (id, val) => { const s = el(id); if (s && val !== undefined && val !== null && ![...s.options].some(o => o.value === val)) s.appendChild(new Option(val, val)); };
  const preview = () => document.getElementById("card-preview");

  async function uploadPhoto(url) {
    const res = await fetch(url, { cache: "no-store" });
    const blob = await res.blob();
    const ext = (blob.type || "image/png").split("/")[1] || "png";
    const file = new File([blob], "p." + ext, { type: blob.type || "image/png" });
    const dt = new DataTransfer(); dt.items.add(file);
    const inp = el("player-image"); inp.files = dt.files; fire(inp, "change");
    for (let i = 0; i < 60; i++) { await sleep(60); if (el("status").textContent.includes("الصورة")) break; }
  }

  async function setup(spec, photoUrl) {
    if (photoUrl) await uploadPhoto(photoUrl);
    setV("player-name", spec.name || "X");
    setV("player-ovr", spec.ovr);
    setV("player-price", 1);
    setV("player-position", spec.role, "change");
    setV("card-type", spec.rarity || "gold", "change");
    ensure("nation-name", spec.nat || "Custom"); setV("nation-name", spec.nat || "Custom", "change");
    for (let i = 0; i < 40; i++) { await sleep(60); if (/علم .* جاهز|مفيش علم/.test(el("status").textContent)) break; }
    if ((spec.rarity || "") !== "icon" && spec.club) {
      ensure("club-name", spec.club); setV("club-name", spec.club, "change");
      if (spec.league) { ensure("league-name", spec.league); setV("league-name", spec.league, "change"); }
    }
    document.querySelectorAll("#alternate-positions input[type=checkbox]").forEach(cb => {
      const want = (spec.alt || []).includes(cb.value);
      if (cb.checked !== want) { cb.checked = want; cb.dispatchEvent(new Event("change", { bubbles: true })); }
    });
    const s = spec.stats || {};
    if (s.atk !== undefined) setV("stat-atk", s.atk);
    if (s.mid !== undefined) setV("stat-mid", s.mid);
    if (s.def !== undefined) setV("stat-def", s.def);
    if (s.gk !== undefined) setV("stat-gk", s.gk);
    if (spec.frame) {
      setV("photo-zoom", spec.frame.zoom, "input");
      setV("photo-x", spec.frame.photoX, "input");
      setV("photo-y", spec.frame.photoY, "input");
    }
    if (spec.textColor) setV("text-color", spec.textColor); else el("text-color-auto").click();
    await sleep(650);
  }

  /* خلفية الكارت بس: من غير صورة اللاعب ومن غير النص العلوي — لوحة مرجعية لكل تير */
  window.GG_PLATE = async function (tier) {
    window.__GG_SKIP_PHOTO = true;
    window.__GG_SKIP_TOP = true;
    await setup({ name: "PLATE", ovr: 80, role: "CM", rarity: tier, nat: "Egypt", club: "", alt: [] }, null);
    const url = preview().toDataURL("image/png");
    window.__GG_SKIP_PHOTO = false;
    window.__GG_SKIP_TOP = false;
    return url;
  };

  /* الكارت كامل من غير النص العلوي — الحقيقة المرجعية (بس للكروت اللي ليها صورة مصدر) */
  window.GG_TRUTH = async function (spec, photoUrl) {
    window.__GG_SKIP_PHOTO = false;
    window.__GG_SKIP_TOP = true;
    await setup(spec, photoUrl);
    const url = preview().toDataURL("image/png");
    window.__GG_SKIP_TOP = false;
    return url;
  };

  /* قناع شارات المراكز البديلة (هندستها ثابتة في الكارت ميكر) + صندوق النص التحليلي */
  window.GG_MASK = function (spec) {
    const c = document.createElement("canvas");
    c.width = 700; c.height = 854;
    const ctx = c.getContext("2d");
    ctx.save();
    ctx.scale(700 / 600, 854 / 732);
    ctx.fillStyle = "rgb(255,0,0)";
    (spec.alt || []).forEach((position, index) => {
      const pad = 8;
      const x = 498 - pad, y = 100 + index * 42 - pad, w = 76 + pad * 2, h = 34 + pad * 2, r = 9 + pad;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
      ctx.fill();
    });
    /* صندوق النص: نرسم الرقم والمركز بنفس كود الكارت ميكر ونقيس حدودهم */
    const t = document.createElement("canvas");
    t.width = 700; t.height = 854;
    const tc = t.getContext("2d", { willReadFrequently: true });
    tc.save();
    tc.scale(700 / 600, 854 / 732);
    tc.fillStyle = "#fff";
    tc.textAlign = "left";
    const ovrText = spec.ovr ? String(Number(spec.ovr)) : "";
    let blockCenter = 58;
    tc.font = "900 84px system-ui, sans-serif";
    if (ovrText) { tc.fillText(ovrText, 58, 152); blockCenter = 58 + tc.measureText(ovrText).width / 2; }
    tc.font = "900 34px system-ui, sans-serif";
    tc.textAlign = "center";
    tc.fillText(spec.role || "POS", blockCenter, 207);
    tc.restore();
    const td = tc.getImageData(0, 0, 700, 854).data;
    let bx0 = 700, by0 = 854, bx1 = -1, by1 = -1;
    for (let y = 0; y < 854; y++) for (let x = 0; x < 700; x++) {
      if (td[(y * 700 + x) * 4 + 3] > 8) {
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      }
    }
    ctx.restore();
    const tm = document.createElement("canvas"); tm.width = 700; tm.height = 854;
    tm.getContext("2d").drawImage(t, 0, 0);
    return JSON.stringify({ badges: c.toDataURL("image/png"), text: tm.toDataURL("image/png"), bbox: [bx0, by0, bx1, by1] });
  };

  function loadImg(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("img: " + src)); i.src = src; });
  }
  function canvasOf(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

  /* المسح: كشف الحبر باللون (لون الحبر معروف من التير) جوه صندوق النص، + شارات البدائل بهندستها.
     كل بكسل وراه خلفية كارت بياخد لون لوحة الخلفية بالظبط؛ البكسل اللي وراه صورة اللاعب
     بيتملا من أقرب بكسل حواليه وبيتحسب في التقرير. */
  window.GG_ERASE = async function (cardUrl, plateUrl, maskInfo, inkHex) {
    const info = typeof maskInfo === "string" ? JSON.parse(maskInfo) : maskInfo;
    const [ci, pi, mi] = await Promise.all([loadImg(cardUrl), loadImg(plateUrl), loadImg(info.badges)]);
    const W = ci.naturalWidth, H = ci.naturalHeight;
    const cv = canvasOf(W, H), cx = cv.getContext("2d", { willReadFrequently: true });
    cx.drawImage(ci, 0, 0);
    const img = cx.getImageData(0, 0, W, H), d = img.data;
    const pv = canvasOf(W, H), px = pv.getContext("2d", { willReadFrequently: true });
    px.drawImage(pi, 0, 0, W, H);
    const pd = px.getImageData(0, 0, W, H).data;
    const mv = canvasOf(W, H), mx = mv.getContext("2d", { willReadFrequently: true });
    mx.drawImage(mi, 0, 0, W, H);
    const md = mx.getImageData(0, 0, W, H).data;

    const N = W * H;
    const u = Math.min(W, H) / 700;
    const ink = (inkHex || "#ffffff").replace("#", "").match(/../g).map(h => parseInt(h, 16));

    const photo = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      photo[i] = Math.max(Math.abs(d[o] - pd[o]), Math.abs(d[o + 1] - pd[o + 1]), Math.abs(d[o + 2] - pd[o + 2])) > 30 ? 1 : 0;
    }
    /* خريطة لون الحبر: بكسلات قريبة من لون الحبر (لمطابقة مكان النص بس) */
    const inkMap = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      const di = Math.abs(d[o] - ink[0]) + Math.abs(d[o + 1] - ink[1]) + Math.abs(d[o + 2] - ink[2]);
      inkMap[i] = di < 60 ? 1 : 0;
    }
    /* مطابقة مكان النص: نزحّق قناع الحروف لحد أفضل تطابق مع بكسلات لون الحبر */
    const ti = await loadImg(info.text);
    const tv = canvasOf(W, H), tx2 = tv.getContext("2d", { willReadFrequently: true });
    tx2.drawImage(ti, 0, 0, W, H);
    const td = tx2.getImageData(0, 0, W, H).data;
    const textPts = [];
    for (let i = 0; i < N; i++) if (td[i * 4 + 3] > 8) textPts.push(i);
    let bestDx = 0, bestDy = 0, bestScore = -1;
    const score = (dx, dy) => {
      let hit = 0;
      for (const i of textPts) {
        const x = i % W, y = (i - x) / W;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
        hit += inkMap[ny * W + nx];
      }
      return hit;
    };
    for (let pass = 0; pass < 2; pass++) {
      const range = pass === 0 ? 22 : 2, step = pass === 0 ? 2 : 1;
      const cdx = bestDx, cdy = bestDy;
      for (let dy = cdy - range; dy <= cdy + range; dy += step) {
        for (let dx = cdx - range; dx <= cdx + range; dx += step) {
          const sc = score(dx, dy);
          if (sc > bestScore) { bestScore = sc; bestDx = dx; bestDy = dy; }
        }
      }
    }
    let raw = new Uint8Array(N);
    for (const i of textPts) {
      const x = i % W, y = (i - x) / W;
      const nx = x + bestDx, ny = y + bestDy;
      if (nx >= 0 && nx < W && ny >= 0 && ny < H) raw[ny * W + nx] = 1;
    }
    /* ضم أي بكسل بلون الحبر جوه صندوق النص (±١٢) — بيمسك الأجزاء اللي الإزاحة التحليلية فاتتها */
    const bb = info.bbox || [40, 80, 340, 300];
    const pad2 = Math.round(12 * u);
    for (let y = Math.max(0, bb[1] - pad2); y <= Math.min(H - 1, bb[3] + pad2); y++) {
      for (let x = Math.max(0, bb[0] - pad2); x <= Math.min(W - 1, bb[2] + pad2); x++) {
        const i = y * W + x, o = i * 4;
        if (!photo[i]) continue;
        const di = Math.abs(d[o] - ink[0]) + Math.abs(d[o + 1] - ink[1]) + Math.abs(d[o + 2] - ink[2]);
        if (di < 70) raw[i] = 1;
      }
    }
    for (let i = 0; i < N; i++) { const o = i * 4; if (md[o] > 140 && md[o + 1] < 100) raw[i] = 1; }
    /* 3) المكوّنات الصغيرة (لمعة أو ظل) بتتشال */
    const keep = new Uint8Array(N);
    const seen = new Uint8Array(N);
    const stack = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      if (!raw[i] || seen[i]) continue;
      let sp = 0; stack[sp++] = i; seen[i] = 1;
      const cells = [];
      while (sp > 0) {
        const j = stack[--sp]; cells.push(j);
        const x = j % W, y = (j - x) / W;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const k = ny * W + nx;
          if (raw[k] && !seen[k]) { seen[k] = 1; stack[sp++] = k; }
        }
      }
      if (cells.length >= 120) for (const j of cells) keep[j] = 1;
    }
    /* 5) قفل الثقوب + توسيع 2 بكسل */
    let mask = keep;
    for (let pass = 0; pass < 2; pass++) {
      const n = mask.slice();
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (mask[i]) continue;
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (mask[i + dy * W + dx]) c++;
        if (c >= 5) n[i] = 1;
      }
      mask = n;
    }
    for (let pass = 0; pass < 2; pass++) {
      const n = mask.slice();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!mask[y * W + x]) continue;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H) n[ny * W + nx] = 1;
        }
      }
      mask = n;
    }
    let maskPx = 0, bx0 = W, by0 = H, bx1 = -1, by1 = -1;
    for (let i = 0; i < N; i++) if (mask[i]) {
      maskPx++;
      const x = i % W, y = (i - x) / W;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    if (!maskPx || maskPx > N * 0.12) return { maskPx, photoPx: 0, plateOk: 1, bbox: [bx0, by0, bx1, by1], skipped: true, dataUrl: null };

    let ringTotal = 0, ringMatch = 0;
    const R0 = 10;
    for (let y = Math.max(0, by0 - R0); y <= Math.min(H - 1, by1 + R0); y++) for (let x = Math.max(0, bx0 - R0); x <= Math.min(W - 1, bx1 + R0); x++) {
      const i = y * W + x;
      if (mask[i]) continue;
      ringTotal++; if (!photo[i]) ringMatch++;
    }
    const plateOk = ringTotal ? ringMatch / ringTotal : 0;

    /* تصنيف: البكسل اللي حواليه صورة لاعب ولا خلفية */
    const photoFill = new Uint8Array(N);
    let photoPx = 0;
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!mask[i]) continue;
      let seen = 0, hit = 0;
      for (const [dx, dy] of DIRS) {
        for (let r = 1; r <= 10; r++) {
          const nx = x + dx * r, ny = y + dy * r;
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) break;
          const j = ny * W + nx;
          if (mask[j]) continue;
          seen++; if (photo[j]) hit++;
          break;
        }
      }
      if (seen && hit / seen > 0.6) { photoFill[i] = 1; photoPx++; }
    }

    for (let i = 0; i < N; i++) {
      if (!mask[i] || photoFill[i]) continue;
      const o = i * 4;
      d[o] = pd[o]; d[o + 1] = pd[o + 1]; d[o + 2] = pd[o + 2]; d[o + 3] = 255;
    }
    let remaining = photoPx, guard = 0, todo = photoFill;
    while (remaining > 0 && guard++ < 600) {
      const next = todo.slice();
      let changed = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!todo[i]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const j = ny * W + nx;
          if (todo[j]) continue;
          const o = j * 4; r += d[o]; g += d[o + 1]; b += d[o + 2]; n++;
        }
        if (!n) continue;
        const o = i * 4;
        d[o] = Math.round(r / n); d[o + 1] = Math.round(g / n); d[o + 2] = Math.round(b / n); d[o + 3] = 255;
        next[i] = 0; changed++;
      }
      todo = next; remaining -= changed;
      if (!changed) break;
    }
    cx.putImageData(img, 0, 0);
    /* خريطة البكسلات اللي كانت فوق صورة اللاعب (لتحسين التعبئة بره المتصفح) */
    let pmUrl = null;
    if (photoPx > 0) {
      const pc2 = canvasOf(W, H), pctx2 = pc2.getContext("2d");
      const id2 = pctx2.createImageData(W, H);
      for (let i = 0; i < N; i++) {
        const o = i * 4;
        id2.data[o] = id2.data[o + 1] = id2.data[o + 2] = 255;
        id2.data[o + 3] = photoFill[i] ? 255 : 0;
      }
      pctx2.putImageData(id2, 0, 0);
      pmUrl = pc2.toDataURL("image/png");
    }
    return { align: [bestDx, bestDy], photoMaskUrl: pmUrl, maskPx, photoPx, plateOk: Math.round(plateOk * 1000) / 1000, bbox: [bx0, by0, bx1, by1], skipped: false, dataUrl: cv.toDataURL("image/webp", 0.92) };
  };

  /* مقارنة بكسلات بين صورتين (مقياس جودة مقابل الحقيقة المرجعية) */
  window.GG_DIFF = async function (aUrl, bUrl, box) {
    const [a, b] = await Promise.all([loadImg(aUrl), loadImg(bUrl)]);
    const W = a.naturalWidth, H = a.naturalHeight;
    const A = canvasOf(W, H), ax = A.getContext("2d", { willReadFrequently: true }); ax.drawImage(a, 0, 0);
    const ad = ax.getImageData(0, 0, W, H).data;
    const B = canvasOf(W, H), bx = B.getContext("2d", { willReadFrequently: true }); bx.drawImage(b, 0, 0, W, H);
    const bd = bx.getImageData(0, 0, W, H).data;
    let sum = 0, max = 0, n = 0, over20 = 0;
    const [x0, y0, x1, y1] = box || [0, 0, W - 1, H - 1];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const o = (y * W + x) * 4;
      const e = Math.max(Math.abs(ad[o] - bd[o]), Math.abs(ad[o + 1] - bd[o + 1]), Math.abs(ad[o + 2] - bd[o + 2]));
      sum += e; n++; if (e > max) max = e; if (e > 20) over20++;
    }
    return { mean: Math.round((sum / n) * 100) / 100, max, over20, n };
  };
})();
