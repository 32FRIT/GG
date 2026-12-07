/* ================= CARD RENDER ================= */
    const CARD_ART = {
      ...(typeof HI_CARD_ART !== "undefined" ? HI_CARD_ART : {})
    };


    const swappedCardCache = new Map();
    const swappedCardPending = new Set();
    function swappedPositions(x, role) {
      if (!x || !x.isCustom || !role || role === x.role) return null;
      const alts = Array.isArray(x.alt) ? x.alt.slice() : [];
      /* المركز اللي على الكارت لازم يبقى مركز الخانة اللي اللاعب نازل فيها، سواء الخانة
         من مراكزه البديلة أو لأ. لو الخانة من مراكزه، المركز الأصلي بينزل مكانها في القائمة. */
      if (alts.includes(role)) return { main: role, alts: alts.map(value => value === role ? x.role : value) };
      return { main: role, alts: alts };
    }

    /* ---- كشف أماكن المراكز تلقائيا على الكروت الجديدة (أي كارت من card-maker، من غير إحداثيات يدوية) ---- */
    function detectPosLayout(ctx, W, H, altCount) {
      let THR = 80;
      const img = ctx.getImageData(0, 0, W, H), d = img.data;
      const med = (x0, y0, x1, y1) => {
        const rs = [], gs = [], bs = [], stepX = Math.max(1, (x1 - x0) >> 5), stepY = Math.max(1, (y1 - y0) >> 5);
        for (let y = y0; y < y1; y += stepY) for (let x = x0; x < x1; x += stepX) { const o = (y * W + x) * 4; rs.push(d[o]); gs.push(d[o + 1]); bs.push(d[o + 2]) }
        const m = a => a.sort((p, q) => p - q)[a.length >> 1];
        return [m(rs), m(gs), m(bs)];
      };
      const diffAt = (x, y, bg) => { const o = (y * W + x) * 4; return Math.abs(d[o] - bg[0]) + Math.abs(d[o + 1] - bg[1]) + Math.abs(d[o + 2] - bg[2]) };
      const runsOf = (x0, y0, x1, y1, bg, minPx, gap) => {
        const runs = []; let cur = null, miss = 0;
        for (let y = y0; y < y1; y++) {
          let n = 0; for (let x = x0; x < x1; x++) if (diffAt(x, y, bg) > THR) n++;
          if (n >= minPx) { if (!cur) { cur = { y0: y, y1: y }; runs.push(cur) } cur.y1 = y; miss = 0 }
          else if (cur && ++miss > gap) cur = null;
        }
        return runs;
      };
      const bboxOf = (x0, y0, x1, y1, bg) => {
        let a = 1e9, b = 1e9, c = -1, e = -1, best = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const df = diffAt(x, y, bg);
          if (df > 80) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; if (df > best) best = df }
        }
        if (c < 0) return null;
        const rs = [], gs = [], bl = [];
        for (let y = b; y <= e; y++) for (let x = a; x <= c; x++) if (diffAt(x, y, bg) >= best * 0.75) { const o = (y * W + x) * 4; rs.push(d[o]); gs.push(d[o + 1]); bl.push(d[o + 2]) }
        const m = q => q.sort((u, v) => u - v)[q.length >> 1];
        return { x0: a, y0: b, x1: c + 1, y1: e + 1, color: `rgb(${m(rs)},${m(gs)},${m(bl)})` };
      };
      const out = { w: W, h: H, main: null, alts: [] };
      // المركز الأساسي: السطر اللي تحت رقم التقييم الكبير في العمود الشمال
      try {
        const x0 = Math.round(W * 0.06), x1 = Math.round(W * 0.24), y0 = Math.round(H * 0.04), y1 = Math.round(H * 0.45);
        const bg = med(x0, y0, x1, y1);
        const runs = runsOf(x0, y0, x1, y1, bg, 2, 3).filter(r => r.y1 - r.y0 >= H * 0.012);
        /* رقم التقييم هو أطول سطر في أول 30% من الكارت: ذراع/جسم اللاعب ممكن يدخل المنطقة تحت ويطلع أطول من الرقم */
        let t = 0; runs.forEach((r, i) => { if (r.y0 < H * 0.3 && r.y1 - r.y0 > runs[t].y1 - runs[t].y0) t = i });
        const r = runs[t + 1];
        if (runs.length && r) {
          const bb = bboxOf(x0, r.y0, x1, r.y1 + 1, bg);
          if (bb) {
            const pad = Math.max(4, Math.round((bb.y1 - bb.y0) * 0.25));
            out.main = {
              cx: (bb.x0 + bb.x1) / 2, cy: (bb.y0 + bb.y1) / 2, cap: bb.y1 - bb.y0, color: bb.color, maxW: W * 0.2,
              cover: [bb.x0 - pad, bb.y0 - pad, bb.x1 - bb.x0 + pad * 2, bb.y1 - bb.y0 + pad * 2]
            };
          }
        }
      } catch (e) { console.warn("main position detect failed", e) }
      // المراكز البديلة: المربعات الصغيرة فوق يمين. بنلاقي خطوط الإطار الأفقية (فوق وتحت كل مربع)
      try {
        if (altCount) {
          const x0 = Math.round(W * 0.76), x1 = Math.round(W * 0.98), y0 = Math.round(H * 0.09), y1 = Math.round(H * 0.45);
          const bg = med(x0, y0, x1, y1), minLine = Math.round(W * 0.045);
          /* الشكل الغامق بيتكشف بحساسية عالية؛ الشكل الفاتح (إطار خفيف) بيحتاج حساسية أقل */
          let found = [];
          for (const thr of [80, 48, 30, 20]) {
            THR = thr;
            found = findAlts();
            if (found.length === altCount) break;
          }
          THR = 80;
          function findAlts() {
          const lines = []; let cur = null;
          for (let y = y0; y < y1; y++) {
            let best = 0, run = 0, rs = 0, bs = 0, be = 0;
            for (let x = x0; x < x1; x++) {
              if (diffAt(x, y, bg) > THR) { if (!run) rs = x; run++; if (run > best) { best = run; bs = rs; be = x + 1 } }
              else run = 0;
            }
            if (best >= minLine) {
              if (cur && y - cur.y1 <= 1) { cur.y1 = y; if (best > cur.len) { cur.len = best; cur.x0 = bs; cur.x1 = be } }
              else { cur = { y0: y, y1: y, len: best, x0: bs, x1: be }; lines.push(cur) }
            }
          }
          const pairs = [];
          for (let i = 0; i < lines.length && pairs.length < altCount; i++) {
            const j = lines.findIndex((l, n) => n > i && l.y0 - lines[i].y0 >= H * 0.025 && l.y0 - lines[i].y0 <= H * 0.075 &&
              Math.abs(l.x0 - lines[i].x0) <= 3 && Math.abs(l.len - lines[i].len) <= 4);
            if (j > i) { pairs.push([lines[i], lines[j]]); i = j }
          }
          /* بادج مليان (من غير إطار رفيع): الخط الأفقي بيطلع سطر واحد طويل، فبنعتبره المربع كله */
          if (pairs.length < altCount) {
            const boxes = lines.filter(l => { const h = l.y1 - l.y0 + 1; return h >= H * 0.025 && h <= H * 0.075 && l.len <= W * 0.2 });
            if (boxes.length >= altCount) {
              pairs.length = 0;
              boxes.slice(0, altCount).forEach(l => pairs.push([{ ...l, y1: l.y0 + 1 }, { ...l, y0: l.y1 - 1 }]));
            }
          }
          const found = [];
          for (let i = 0; i < altCount; i++) {
            const top = pairs[i] && pairs[i][0], bot = pairs[i] && pairs[i][1];
            if (!top || !bot) { found.length = 0; break }
            const bh = bot.y1 - top.y0 + 1;
            if (bh < H * 0.025 || bh > H * 0.075) { found.length = 0; break }
            const m = Math.max(4, Math.round(bh * 0.2));
            const ix0 = top.x0 + m, iy0 = top.y1 + 2, ix1 = top.x1 - m, iy1 = bot.y0 - 1;
            if (ix1 - ix0 < 8 || iy1 - iy0 < 6) { found.length = 0; break }
            const fill = med(ix0, iy0, ix1, iy1), tb = bboxOf(ix0, iy0, ix1, iy1, fill);
            if (!tb) { found.length = 0; break }
            const pad = 3, cx0 = Math.max(ix0, tb.x0 - pad), cy0 = Math.max(iy0, tb.y0 - pad), cx1 = Math.min(ix1, tb.x1 + pad), cy1 = Math.min(iy1, tb.y1 + pad);
            found.push({
              cx: (tb.x0 + tb.x1) / 2, cy: (tb.y0 + tb.y1) / 2, cap: tb.y1 - tb.y0, color: tb.color, maxW: (ix1 - ix0) * 0.9,
              cover: [cx0, cy0, cx1 - cx0, cy1 - cy0]
            });
          }
          return found;
          }
          out.alts = found;
        }
      } catch (e) { console.warn("alt positions detect failed", e) }
      /* لو الكشف التلقائي فشل (صورة زحمة ورا المربعات): نستخدم مكان القالب الثابت للكارت */
      try {
        const sx = W / 700, sy = H / 854, ink = "rgb(255,238,222)";
        if (!out.main) out.main = { cx: 124 * sx, cy: 227 * sy, cap: 28 * sy, color: ink, maxW: W * 0.2, cover: [90 * sx, 209 * sy, 70 * sx, 38 * sy] };
        if (altCount && out.alts.length < altCount) {
          out.alts = [];
          for (let i = 0; i < altCount; i++) out.alts.push({ cx: 625 * sx, cy: (136 + 49 * i) * sy, cap: 16 * sy, color: ink, maxW: 76 * sx, cover: [591 * sx, (124 + 49 * i) * sy, 68 * sx, 24 * sy] });
        }
      } catch (e) { console.warn("fallback layout failed", e) }
      return out;
    }
    /* ===== رقم التقييم في الخانة: بيتكتب على الكارت بنفس خط ولون الكارت ميكر =====
       بنلاقي مكان الرقم الكبير على صورة الكارت، نمسحه وندي اللون اللي وراه، وبعدين نكتب
       الرقم الجديد بنفس الحجم واللون - زي ما الكارت نفسه متعمول، من غير أي شارة زيادة. */
    function slotCardRating(x, role) {
      if (!x || !role || typeof slotEffectiveRating !== "function") return null;
      const eff = slotEffectiveRating(x, role);
      return eff !== null && eff !== x.r ? eff : null;
    }
    function slotCardKey(x, role, rating) {
      return (x.art || "") + "|" + (role || "") + "|" + (rating === null || rating === undefined ? "" : rating);
    }
    function detectRatingBox(ctx, W, H) {
      /* المنطقة: عمود شمال فوق خانة المركز، من غير حدود الكارت */
      const x0 = Math.round(W * 0.055), x1 = Math.round(W * 0.34), y0 = Math.round(H * 0.03), y1 = Math.round(H * 0.30);
      const w = x1 - x0, h = y1 - y0;
      if (w < 12 || h < 12) return null;
      const img = ctx.getImageData(x0, y0, w, h), d = img.data;
      const med = arr => arr.sort((p, q) => p - q)[arr.length >> 1];
      const bgR = [], bgG = [], bgB = [];
      for (let i = 0; i < w * h; i += 3) { const o = i * 4; if (d[o + 3] > 200) { bgR.push(d[o]); bgG.push(d[o + 1]); bgB.push(d[o + 2]) } }
      if (!bgR.length) return null;
      const bg = [med(bgR), med(bgG), med(bgB)];
      const inkAt = (x, y) => {
        const o = (y * w + x) * 4;
        if (d[o + 3] <= 200) return false;
        return Math.abs(d[o] - bg[0]) + Math.abs(d[o + 1] - bg[1]) + Math.abs(d[o + 2] - bg[2]) > 90;
      };
      /* أجزاء الحبر المتصلة: أكبر كتلة هي الرقم، وبنضم ليها أرقامه التانية اللي في نفس السطر */
      const seen = new Uint8Array(w * h), comps = [];
      for (let sy = 0; sy < h; sy++) for (let sx = 0; sx < w; sx++) {
        const idx = sy * w + sx;
        if (seen[idx] || !inkAt(sx, sy)) continue;
        const stack = [idx]; seen[idx] = 1;
        let area = 0, bx0 = sx, bx1 = sx, by0 = sy, by1 = sy;
        while (stack.length) {
          const cur = stack.pop(), cy2 = (cur / w) | 0, cx2 = cur - cy2 * w;
          area++;
          if (cx2 < bx0) bx0 = cx2; if (cx2 > bx1) bx1 = cx2;
          if (cy2 < by0) by0 = cy2; if (cy2 > by1) by1 = cy2;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = cx2 + dx, ny = cy2 + dy;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const ni = ny * w + nx;
            if (seen[ni] || !inkAt(nx, ny)) continue;
            seen[ni] = 1; stack.push(ni);
          }
        }
        /* حدود الكارت وخطوطه الزينة بتبقى كتلة واحدة لازقة في حرف المنطقة أو عريضة جدا — بنطنّشها */
        if (area < 80) continue;
        if (bx0 <= 2 || by0 <= 2 || bx1 >= w - 3) continue;
        if ((bx1 - bx0) > w * 0.75) continue;
        comps.push({ area, x0: bx0, x1: bx1, y0: by0, y1: by1 });
      }
      if (!comps.length) return null;
      comps.sort((a, b) => b.area - a.area);
      const main = comps[0];
      let band = { x0: main.x0, x1: main.x1, y0: main.y0, y1: main.y1 };
      comps.slice(1).forEach(c => {
        const ov = Math.min(band.y1, c.y1) - Math.max(band.y0, c.y0);
        const shortSide = Math.min(band.y1 - band.y0, c.y1 - c.y0) + 1;
        if (ov > shortSide * 0.5 && c.area > main.area * 0.1) {
          band.x0 = Math.min(band.x0, c.x0); band.x1 = Math.max(band.x1, c.x1);
          band.y0 = Math.min(band.y0, c.y0); band.y1 = Math.max(band.y1, c.y1);
        }
      });
      const bw = band.x1 - band.x0 + 1, bh = band.y1 - band.y0 + 1;
      if (bh < H * 0.04 || bw < W * 0.05) return null;
      const cr = [], cg = [], cb = [];
      for (let y = band.y0; y <= band.y1; y++) for (let x = band.x0; x <= band.x1; x++) {
        if (!inkAt(x, y)) continue;
        const o = (y * w + x) * 4;
        cr.push(d[o]); cg.push(d[o + 1]); cb.push(d[o + 2]);
      }
      const ink = cr.length ? `rgb(${med(cr)},${med(cg)},${med(cb)})` : "rgb(255,238,222)";
      const pad = Math.max(4, Math.round(H * 0.006));
      return {
        color: ink,
        box: { x: x0 + band.x0, y: y0 + band.y0, w: bw, h: bh },
        cover: [x0 + band.x0 - pad, y0 + band.y0 - pad, bw + pad * 2, bh + pad * 2]
      };
    }
    /* نمسح الرقم القديم من غير ما نغطي حاجة تانية: بكسلات الرقم نفسه بس، وبنملاها
       بتدرّج من لون الحيطة حواليها. وبعدين نكتب الرقم الجديد بنفس مقاس القديم بالظبط
       (بنقيس حبر الرقم القديم ونظبط حجم الخط لحد ما يطابقه) ونفس لونه. */
    function paintRating(ctx, W, H, value) {
      const box = detectRatingBox(ctx, W, H);
      if (!box) return false;
      const ink = (box.color.match(/\d+/g) || [255, 238, 222]).map(Number);
      const PAD = 12;
      const rx = Math.max(0, Math.round(box.cover[0]) - PAD), ry = Math.max(0, Math.round(box.cover[1]) - PAD);
      const rw = Math.min(W - rx, Math.round(box.cover[2]) + PAD * 2), rh = Math.min(H - ry, Math.round(box.cover[3]) + PAD * 2);
      if (rw > 6 && rh > 6) {
        const img = ctx.getImageData(rx, ry, rw, rh), d = img.data;
        const at = (x, y) => (y * rw + x) * 4;
        const dist = (x, y) => { const o = at(x, y); return Math.abs(d[o] - ink[0]) + Math.abs(d[o + 1] - ink[1]) + Math.abs(d[o + 2] - ink[2]) };
        let mask = new Uint8Array(rw * rh);
        for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
          const o = at(x, y);
          if (d[o + 3] > 120 && dist(x, y) < 340) mask[y * rw + x] = 1;
        }
        for (let pass = 0; pass < 2; pass++) {
          const next = mask.slice();
          for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
            if (!mask[y * rw + x]) continue;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx >= 0 && nx < rw && ny >= 0 && ny < rh) next[ny * rw + nx] = 1;
            }
          }
          mask = next;
        }
        const med = arr => arr.sort((p, q) => p - q)[arr.length >> 1];
        const edge = (fixed, horizontal) => {
          const r = [], g = [], b = [];
          for (let i = 0; i < (horizontal ? rw : rh); i++) {
            const x = horizontal ? i : fixed, y = horizontal ? fixed : i;
            if (mask[y * rw + x]) continue;
            const o = at(x, y);
            if (d[o + 3] <= 120) continue;
            r.push(d[o]); g.push(d[o + 1]); b.push(d[o + 2]);
          }
          return r.length ? [med(r), med(g), med(b)] : null;
        };
        const top = edge(0, true), bottom = edge(rh - 1, true), left = edge(0, false), right = edge(rw - 1, false);
        const fb = top || bottom || left || right || ink;
        const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
          if (!mask[y * rw + x]) continue;
          const tx = x / Math.max(1, rw - 1), ty = y / Math.max(1, rh - 1);
          const hMix = mix(left || fb, right || fb, tx), vMix = mix(top || fb, bottom || fb, ty);
          const o = at(x, y);
          for (let c = 0; c < 3; c++) d[o + c] = Math.round((hMix[c] + vMix[c]) / 2);
          d[o + 3] = 255;
        }
        ctx.putImageData(img, rx, ry);
      }
      const family = '"Montserrat","Segoe UI","Arial Black",Arial,sans-serif';
      const text = String(value);
      const measure = size => {
        ctx.font = `800 ${size}px ${family}`;
        const m = ctx.measureText(text);
        const hh = (m.actualBoundingBoxAscent || size * 0.72) + (m.actualBoundingBoxDescent || 0);
        const ww = (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || m.width || size * 0.6);
        return { h: hh, w: ww, asc: m.actualBoundingBoxAscent || size * 0.72 };
      };
      let size = box.box.h / 0.72;
      for (let pass = 0; pass < 5; pass++) {
        const m = measure(size);
        if (!m.h) break;
        const ratio = box.box.h / m.h;
        if (Math.abs(ratio - 1) < 0.003) break;
        size *= ratio;
      }
      let m = measure(size);
      if (m.w > box.box.w * 1.02) { size *= box.box.w / m.w; m = measure(size) }
      /* الرقم الجديد لازم يطلع بنفس حبر الرقم القديم بالظبط: بنرسمه في كانفس لوحده،
         بنقيس حبره، وبعدين بنحطه على الكارت بمقاس يطابق حدود القديم بالمللي. */
      const lineW = Math.max(0.5, size * 0.03);
      const pad = Math.ceil(size * 0.5) + Math.ceil(lineW) + 4;
      const off = document.createElement("canvas");
      off.width = Math.max(8, Math.ceil(m.w) + pad * 2);
      off.height = Math.max(8, Math.ceil(m.h) + pad * 2);
      const octx = off.getContext("2d", { willReadFrequently: true });
      octx.font = `800 ${size}px ${family}`;
      octx.textAlign = "center"; octx.textBaseline = "alphabetic";
      octx.fillStyle = "#fff"; octx.strokeStyle = "#fff";
      octx.lineJoin = "round"; octx.lineWidth = lineW;
      octx.strokeText(text, off.width / 2, pad + m.asc);
      octx.fillText(text, off.width / 2, pad + m.asc);
      const od = octx.getImageData(0, 0, off.width, off.height);
      const op = od.data;
      let ix0 = 1e9, iy0 = 1e9, ix1 = -1, iy1 = -1;
      for (let y = 0; y < off.height; y++) for (let x = 0; x < off.width; x++) {
        if (op[(y * off.width + x) * 4 + 3] > 32) {
          if (x < ix0) ix0 = x; if (x > ix1) ix1 = x;
          if (y < iy0) iy0 = y; if (y > iy1) iy1 = y;
        }
      }
      if (ix1 < ix0 || iy1 < iy0) return false;
      octx.globalCompositeOperation = "source-in";
      octx.fillStyle = box.color;
      octx.fillRect(0, 0, off.width, off.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(off, ix0, iy0, ix1 - ix0 + 1, iy1 - iy0 + 1,
        box.box.x, box.box.y, box.box.w, box.box.h);
      return true;
    }
    function renderSlotCard(x, role) {
      const pos = swappedPositions(x, role);
      const rating = slotCardRating(x, role);
      if (!pos && rating === null) return Promise.resolve(null);
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(img, 0, 0);
            const layout = pos ? detectPosLayout(ctx, canvas.width, canvas.height, pos.alts.length) : null;
            const k = 1;
            const items = pos ? [[layout.main, pos.main], ...pos.alts.map((text, i) => [layout.alts[i], text])] : [];
            if (pos && !items.some(([box]) => box)) throw new Error("no position boxes found");
            items.forEach(([box, text]) => {
              if (!box || !text) return;
              const [cx, cy, cw, ch] = box.cover.map(v => Math.round(v * k));
              const data = ctx.getImageData(cx - 2, cy, cw + 4, ch), d = data.data, row = cw + 4;
              for (let yy = 0; yy < ch; yy++) {
                const l = (yy * row + 1) * 4, r = (yy * row + row - 2) * 4;
                for (let xx = 2; xx < row - 2; xx++) {
                  const t = (xx - 2) / Math.max(1, cw - 1), o = (yy * row + xx) * 4;
                  for (let c = 0; c < 3; c++) d[o + c] = d[l + c] + (d[r + c] - d[l + c]) * t;
                  d[o + 3] = 255;
                }
              }
              ctx.putImageData(data, cx - 2, cy);
              let size = box.cap * k / 0.716;
              const family = '"Montserrat","Segoe UI","Arial Black",Arial,sans-serif';
              ctx.font = `800 ${size}px ${family}`;
              const maxW = Math.max(cw * 0.92, (box.maxW || 0) * k);
              const wide = ctx.measureText(text).width;
              if (wide > maxW) { size *= maxW / wide; ctx.font = `800 ${size}px ${family}`; }
              const ink = box.color || layout.color;
              ctx.fillStyle = ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
              ctx.strokeStyle = ink; ctx.lineJoin = "round"; ctx.lineWidth = size * 0.07;
              ctx.strokeText(text, box.cx * k, box.cy * k + size * 0.04);
              ctx.fillText(text, box.cx * k, box.cy * k + size * 0.04);
            });
            if (rating !== null) paintRating(ctx, canvas.width, canvas.height, rating);
            resolve(canvas.toDataURL("image/webp", 0.92));
          } catch (error) { reject(error) }
        };
        img.onerror = () => reject(new Error("card image failed"));
        img.src = x.art || CARD_ART[x.eaId];
      });
    }
    /* رسم الكروت بمركز متغير: طابور واحد بدل ما نرسم كل كروت اللعبة مرة واحدة.
       المحاولة الفاشلة بتتشال من الطابور عشان الكارت يتحاول تاني لما يظهر على الشاشة،
       وبعد محاولتين بنسيبها عشان ما نفضلش نعيد نفس المحاولة كل رسمة. */
    const swappedCardAttempts = new Map();
    const redrawQueue = [];
    let redrawBusy = false;
    function requestSwappedCard(x, role) {
      const key = slotCardKey(x, role, slotCardRating(x, role));
      if (swappedCardCache.has(key) || swappedCardPending.has(key)) return;
      if ((swappedCardAttempts.get(key) || 0) >= 2) return;
      swappedCardPending.add(key);
      swappedCardAttempts.set(key, (swappedCardAttempts.get(key) || 0) + 1);
      redrawQueue.push({ key: key, x: x, role: role });
      pumpRedrawQueue();
    }
    function pumpRedrawQueue() {
      if (redrawBusy) return;
      const job = redrawQueue.shift();
      if (!job) return;
      redrawBusy = true;
      renderSlotCard(job.x, job.role).then(url => {
        if (!url) throw new Error("nothing to redraw");
        swappedCardCache.set(job.key, url);
        document.querySelectorAll("img[data-swap-key]").forEach(el => {
          if (el.dataset.swapKey === job.key) { el.src = url; el.removeAttribute("data-swap-key") }
        });
      }).catch(error => {
        console.warn("Could not redraw card position.", error);
      }).then(() => {
        swappedCardPending.delete(job.key);
        redrawBusy = false;
        pumpRedrawQueue();
      });
    }

    function tier(x) {
      if (x.era === "L") return "t-icon";
      if (x.r >= 90) return "t-elite";
      if (x.r >= 78) return "t-gold";
      if (x.r >= 70) return "t-silver";
      return "t-bronze";
    }
    function cardHTML(x, cls, extra, role) {
      /* كل داتا الكارت من الكستوم بلايرز: الصورة والمركز والتقييم زي ما هما في بيانات اللاعب.
         لو اللاعب نزل في خانة مش خانته، الكارت بيتعاد رسمه بنفس طريقة الكارت ميكر:
         المركز بيتغيّر للمركز اللي بيلعب فيه، والرقم بيبقى تقييمه في الخانة - من غير شارة زيادة. */
      const slotRating = slotCardRating(x, role);
      let cardArt = x.art || CARD_ART[x.eaId], swapAttr = "";
      if (cardArt && (swappedPositions(x, role) || slotRating !== null)) {
        const key = slotCardKey(x, role, slotRating);
        if (swappedCardCache.has(key)) cardArt = swappedCardCache.get(key);
        else { swapAttr = ` data-swap-key="${key}"`; requestSwappedCard(x, role) }
      }
      const cardContent = cardArt
        ? `<img class="fc-card-art" ${swapAttr} src="${cardArt}" alt="كارت ${esc(x.n)}" loading="eager" decoding="async"><span class="sr">${esc(x.n)}</span>`
        : `
    <div class="fc-top"><b>${slotRating === null ? x.r : slotRating}</b><i>${POS_SHORT[role || x.role] || POS_SHORT[x.p] || ""}</i></div>
    <div class="fc-era">${x.era === "L" ? "ICON" : esc(x.era)}</div>
    <div class="fc-mono">${esc(x.n.charAt(0))}</div>
    <div class="fc-player-silhouette" aria-hidden="true"></div>
    <div class="fc-name">${esc(x.n)}</div>
    <div class="fc-rule"></div>
    <div class="fc-meta">${esc(x.nat)}<br>${esc(x.club)}</div>`;
      return `<div class="fc ${tier(x)} ${cls || ""} ${cardArt ? "has-card-art" : ""} ${x.isCustom ? "custom-player-card" : ""}" ${extra || ""}>
    ${cardContent}${cardArt && x.isCustom ? statsOverlayHTML(x) : ""}
  </div>`;
    }
    /* ===== إحصائيات الكارت (ATK/MID/DEF/GK): بتترسم فوق صورة الكارت من بيانات custom-players.js =====
       الصورة نفسها من غير أرقام، فأي تعديل في "stats" بيظهر على طول من غير صور جديدة.
       الإحداثيات على شبكة الكارت 600x732 (نفس شبكة card-maker) فبتتكبر وتصغر مع الكارت.
       الصف بيظهر على كل الأحجام (على الكروت الصغيرة بيبقى صغير جدا بس موجود). */
    const STAT_INK = { icon: "#f7d97a", legendary: "#f7d97a", special: "#fff1e0", gold: "#fbf0c2", silver: "#f5fbfd", bronze: "#ffe1bf" };
    function cardStatsOf(x) {
      let s = x && x.stats;
      if (!s && x && typeof PLAYER_BY_NAME !== "undefined") { const p = PLAYER_BY_NAME.get(x.n); s = p && p.stats }
      if (!s || typeof s !== "object") return null;
      const out = [];
      for (const k of ["atk", "mid", "def", "gk"]) {
        const v = Math.round(Number(s[k]));
        if (!Number.isFinite(v)) return null;
        out.push(Math.max(1, Math.min(99, v)));
      }
      return out;
    }
    function statsOverlayHTML(x) {
      const v = cardStatsOf(x);
      if (!v) return "";
      const inkRaw = (x.statColor || (typeof PLAYER_BY_NAME !== "undefined" && PLAYER_BY_NAME.get(x.n) || {}).statColor || "");
      const ink = /^#[0-9a-f]{6}$/i.test(inkRaw) ? inkRaw : (STAT_INK[x.rarity] || STAT_INK.gold);
      const labels = ["ATK", "MID", "DEF", "GK"];
      let g = "";
      v.forEach((n, i) => {
        const cx = 300 + (i - 1.5) * 92;
        g += `<text x="${cx}" y="598" class="fs-n">${n}</text><text x="${cx}" y="618" class="fs-l">${labels[i]}</text>`;
        if (i) g += `<line x1="${300 + (i - 2) * 92}" y1="575" x2="${300 + (i - 2) * 92}" y2="622"/>`;
      });
      return `<span class="fc-stats" aria-hidden="true"><svg viewBox="0 0 600 732" preserveAspectRatio="none" style="--si:${ink}">${g}</svg></span>`;
    }
    (function injectStatsCss() {
      if (typeof document === "undefined" || document.getElementById("gg-card-stats-style")) return;
      const st = document.createElement("style");
      st.id = "gg-card-stats-style";
      st.textContent = `
.fc.has-card-art > span.fc-stats{display:block;position:absolute;inset:0;pointer-events:none;z-index:2}
.fc-stats svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.65))}
.fc-stats text{fill:var(--si);text-anchor:middle;font-family:Lato,Carlito,"Segoe UI",Cairo,system-ui,sans-serif}
.fc-stats .fs-n{font-size:31px;font-weight:900;stroke:var(--si);stroke-width:1}
.fc-stats .fs-l{font-size:13px;font-weight:700;opacity:.85}
.fc-stats line{stroke:var(--si);stroke-opacity:.4;stroke-width:1}`;
      document.head.appendChild(st);
    })();

    function backHTML(k, used) {
      return `<button class="fc back ${used ? "used" : ""}" data-k="${k}" aria-label="كارت مخفي ${k + 1}">
    <span>${used ? "✕" : "GG"}</span></button>`;
    }
    function emptySlotCardHTML(role) {
      const short = POS_SHORT[role] || POS_SHORT[POSITION_GROUP[role]] || "—";
      const name = POS_NAME[role] || "مركز فارغ";
      return `<div class="empty-slot-card" aria-hidden="true">
        <span class="empty-slot-rating">—</span>
        <span class="empty-slot-position" dir="ltr">${esc(short)}</span>
        <span class="empty-slot-plus">＋</span>
        <span class="empty-slot-name">${esc(name)}</span>
        <span class="empty-slot-diamond">◆</span>
      </div>`;
    }


