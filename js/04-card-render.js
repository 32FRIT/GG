/* ================= CARD RENDER ================= */
    /* تهريب آمن لمسار الصورة لما يتحط جوه خاصية HTML: نفس تهريب esc وبيتهرب
       كمان من علامة التنصيص المفردة، وjsStr بتهرّب الشرطة المايلة والتنصيص
       عشان المسار يبقى سليم جوه onerror اللي بيتنفّذ كـ JS. */
    const escAttr = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const jsStr = s => String(s == null ? "" : s).replace(/[\\'\r\n]/g, c => ({ "\\": "\\\\", "'": "\\'", "\r": "\\r", "\n": "\\n" }[c]));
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
    function detectPosLayout(ctx, W, H, altCount, frame) {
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
        /* المنطقة كلها نسبة من إطار الكارت المقاس من الشفافية — مش من حدود الصورة،
           عشان إطار الكارت أو ظلّه مايدخلش في القياس على أي تصميم. */
        const fx0 = frame ? frame.x0 : 0, fy0 = frame ? frame.y0 : 0;
        const fw = frame ? frame.x1 - frame.x0 : W, fh = frame ? frame.y1 - frame.y0 : H;
        const x0 = Math.round(fx0 + fw * 0.05), x1 = Math.round(fx0 + fw * 0.30);
        const y0 = Math.round(fy0 + fh * 0.03), y1 = Math.round(fy0 + fh * 0.45);
        const bg = med(x0, y0, x1, y1);
        const runs = runsOf(x0, y0, x1, y1, bg, 2, 3).filter(r => r.y1 - r.y0 >= fh * 0.012);
        /* رقم التقييم = أطول سطر في أول 30% من الكارت */
        let t = 0; runs.forEach((r, i) => { if (r.y0 < fy0 + fh * 0.3 && r.y1 - r.y0 > runs[t].y1 - runs[t].y0) t = i });
        /* سطر المركز = أول سطر بعد الرقم بفجوة سطرية واضحة، وارتفاعه بين ٢٥٪ و٦٥٪ من ارتفاع الرقم */
        const rateH = runs.length ? runs[t].y1 - runs[t].y0 + 1 : 0;
        let posRun = null;
        if (rateH) {
          for (let i = t + 1; i < runs.length; i++) {
            const gapPx = runs[i].y0 - runs[t].y1;
            const hh = runs[i].y1 - runs[i].y0 + 1;
            if (gapPx < rateH * 0.15) continue;
            if (hh < rateH * 0.22 || hh > rateH * 0.75) continue;
            posRun = runs[i]; break;
          }
        }
        const r = posRun;
        if (runs.length && r) {
          const bb = bboxOf(x0, r.y0, Math.min(x1, Math.round(fx0 + fw * 0.24)), r.y1 + 1, bg);
          /* نص المركز قصير وضيق: لو الحبر طلع عريض (صورة اللاعب دخلت في المنطقة) مانرسمش
             المركز خالص — أسلم من إننا نطلع بقعة أو نمسح جزء من الصورة. */
          if (bb && (bb.x1 - bb.x0) > fw * 0.20) { /* اتحقق تحت */ }
          if (bb && (bb.x1 - bb.x0) <= fw * 0.20) {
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
      if (!x) return null;
      /* baseRating: الرقم اللي محروق في صورة الكارت. الموسم بيعدي اللاعب بتقييمه
         بعد التقوية (r) ومعاه الرقم الأصلي (baseRating)، فالكارت بيتعاد رسمه بالجديد. */
      const base = typeof x.baseRating === "number" ? x.baseRating : x.r;
      if (!role || typeof slotEffectiveRating !== "function") return x.r !== base ? x.r : null;
      const eff = slotEffectiveRating(x, role);
      return eff !== null && eff !== base ? eff : null;
    }
    /* المركز اللي بيتطبع على الكارت في الملعب = مركز الخانة اللي اللاعب نازل فيها،
       مش مركزه الأصلي (طارق، ١٧ ديسمبر ٢٠٢٦). لو الخانة من مراكزه البديلة، مركزه الأصلي
       بينزل مكانها في عمود البدائل عشان يفضل باين. من غير role (السوق/الباك/البروفايل)
       بنرجع null فالكارت بيفضل على مركزه الأصلي. */
    function slotCardPositions(x, role) {
      if (!x || !role) return null;
      const own = x.role || "";
      if (!own || role === own) return null;
      const alts = Array.isArray(x.alt) ? x.alt.slice() : [];
      if (alts.includes(role)) return { main: role, alts: alts.map(value => value === role ? own : value) };
      return { main: role, alts: alts };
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
      /* بنضم كل أجزاء الرقم اللي في نفس الشريط الأفقي. الرقم بيتقسم لمكوّن لكل خانة،
         والخانات مش دايمًا بنفس الارتفاع، فمعيار «تقاطع رأسي 50%» لوحده كان بيسيب خانة
         بره الصندوق — والنتيجة إن الرقم القديم ما يتمسحش كله (مثال: "90" تتحول "85 0"). */
      const mergePass = () => {
        let grew = false;
        comps.slice(1).forEach(c => {
          if (c.used) return;
          const overlapY = Math.min(band.y1, c.y1) - Math.max(band.y0, c.y0) + 1;
          const bandH = band.y1 - band.y0 + 1, compH = c.y1 - c.y0 + 1;
          const minH = Math.min(bandH, compH), maxH = Math.max(bandH, compH);
          const gapX = Math.max(0, Math.max(band.x0 - c.x1, c.x0 - band.x1));
          if (overlapY < minH * 0.35) return;
          if (c.area < main.area * 0.08) return;
          if (gapX > maxH * 0.9) return;
          c.used = true; grew = true;
          band.x0 = Math.min(band.x0, c.x0); band.x1 = Math.max(band.x1, c.x1);
          band.y0 = Math.min(band.y0, c.y0); band.y1 = Math.max(band.y1, c.y1);
        });
        return grew;
      };
      for (let pass = 0; pass < 3 && mergePass(); pass++) { }
      const bw = band.x1 - band.x0 + 1, bh = band.y1 - band.y0 + 1;
      if (bh < H * 0.04 || bw < W * 0.05) return null;
      /* حماية قبل أي مسح: لازم اللي اتكشف يبقى شكل رقم فعلاً — مش صورة لاعب ولا جزء من التصميم.
         لو الشكل مش مضمون، بنسيب الكارت زي ما هو بدل ما نطلع مستطيل غامق. */
      if (bh > H * 0.22 || bw > W * 0.32) return null;
      if (bw / bh < 0.28 || bw / bh > 3.2) return null;
      const cr = [], cg = [], cb = [];
      for (let y = band.y0; y <= band.y1; y++) for (let x = band.x0; x <= band.x1; x++) {
        if (!inkAt(x, y)) continue;
        const o = (y * w + x) * 4;
        cr.push(d[o]); cg.push(d[o + 1]); cb.push(d[o + 2]);
      }
      if (!cr.length || cr.length < bw * bh * 0.06) return null;
      /* الرقم لونه واحد: بناخد «قلب» الحبر — البكسلات اللي قريبة من اللون السائد — وبنقيس
         انتشار اللون عليهم بس (الحواف الناعمة بتختلف طبيعي). لو القلب صغير أو مفرود،
         يبقى ده مش رقم (صورة أو زخرفة) ومانلمسش الكارت. */
      const core = [];
      const mr = med(cr), mg = med(cg), mb = med(cb);
      for (let i = 0; i < cr.length; i++) {
        if (Math.abs(cr[i] - mr) + Math.abs(cg[i] - mg) + Math.abs(cb[i] - mb) <= 80) core.push(i);
      }
      if (core.length < cr.length * 0.45) return null;
      let sr = 0, sg = 0, sb = 0;
      core.forEach(i => { sr += Math.abs(cr[i] - mr); sg += Math.abs(cg[i] - mg); sb += Math.abs(cb[i] - mb) });
      sr /= core.length; sg /= core.length; sb /= core.length;
      if (sr > 22 || sg > 22 || sb > 22) return null;
      const ink = `rgb(${mr},${mg},${mb})`;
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
    /* إطار الكارت الحقيقي (من شفافية الصورة) — كل الرسم بيتقص عليه بدل حدود الكانفس،
       عشان أي كارت جديد يبقى محسوب من صورته نفسها من غير جدول إحداثيات. */
    function cardFrame(ctx, W, H) {
      try {
        const img = ctx.getImageData(0, 0, W, H), d = img.data;
        let x0 = W, y0 = H, x1 = -1, y1 = -1;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (d[(y * W + x) * 4 + 3] <= 20) continue;
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (x1 < x0 || y1 < y0) return { x0: 0, y0: 0, x1: W, y1: H };
        return { x0, y0, x1: x1 + 1, y1: y1 + 1 };
      } catch (error) { return { x0: 0, y0: 0, x1: W, y1: H } }
    }
    function paintRating(ctx, W, H, value, frame, detected) {
      /* صندوق الرقم بيتكشف مرة واحدة على الصورة الأصلية قبل أي رسم تاني (شارة المركز مثلاً).
         إعادة الكشف بعد رسم شارة المركز بتخلي الدالة تلقط نص المركز الجديد بدل الرقم القديم،
         فالرقم القديم يفضل باين ويطلع رقمين فوق بعض. */
      const box = detected || detectRatingBox(ctx, W, H);
      if (!box) return false;
      const ink = (box.color.match(/\d+/g) || [255, 238, 222]).map(Number);
      const fr = frame || { x0: 0, y0: 0, x1: W, y1: H };
      /* كل المسافات نسبية لمقاس الصورة (مرجع كارت 700×854) عشان نفس النتيجة على أي مقاس. */
      const unit = Math.min(W, H) / 700;
      const PAD = Math.max(3, Math.round(12 * unit));  /* سمك حلقة الخلفية حوالين الرقم */
      const M = Math.max(2, Math.round(3 * unit));     /* توسيع صندوق الرقم وقت المسح */
      const bx = Math.round(box.box.x), by = Math.round(box.box.y);
      const bw = Math.round(box.box.w), bh = Math.round(box.box.h);
      ctx.save();
      ctx.beginPath(); ctx.rect(fr.x0, fr.y0, fr.x1 - fr.x0, fr.y1 - fr.y0); ctx.clip();
      /* مستطيل القراءة: صندوق الرقم + PAD، والقناع جواه بس (مش على الشعر اللي بره) */
      const cx0 = Math.round(box.cover[0]), cy0 = Math.round(box.cover[1]);
      const cx1 = cx0 + Math.round(box.cover[2]), cy1 = cy0 + Math.round(box.cover[3]);
      /* لو الرقم القديم مكوّن منه لازق في زخرفة الفريم (فيتشال من الكشف) بنمسح كمان أي
         بكسل بلون حبر الرقم في نفس الشريط — بلون الحبر بس، عشان الشعر ما يتمسحش. */
      const inkBright = ink[0] + ink[1] + ink[2] >= 330;
      const ext = inkBright ? Math.round(bh * 1.4) : 0;
      const rx = Math.max(fr.x0, cx0 - PAD - ext), ry = Math.max(fr.y0, cy0 - PAD);
      const rw = Math.min(fr.x1, cx1 + PAD + ext) - rx, rh = Math.min(fr.y1, cy1 + PAD) - ry;
      if (rw > 6 && rh > 6) {
        const img = ctx.getImageData(rx, ry, rw, rh), d = img.data;
        const at = (x, y) => (y * rw + x) * 4;
        const inCover = (x, y) => { const gx = rx + x, gy = ry + y; return gx >= cx0 - M && gx <= cx1 + M && gy >= cy0 - M && gy <= cy1 + M };
        /* خلفية الرقم بتتاخد من حلقة رقيقة لازقة في صندوق الرقم نفسه (مش من حدود مستطيل
           واسع)، لأن الشعر أو الكتف أو خطوط الفريم اللي بعيد عن الرقم بتغيّر اللون. */
        const ring = [];
        const padRing = Math.max(2, Math.round(6 * unit));
        for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
          const gx = rx + x, gy = ry + y;
          const nearBox = gx >= bx - M - padRing && gx <= bx + bw + M + padRing && gy >= by - M - padRing && gy <= by + bh + M + padRing;
          if (!nearBox) continue;
          const o = at(x, y);
          if (d[o + 3] > 120) ring.push([d[o], d[o + 1], d[o + 2]]);
        }
        const ringMed = i => ring.length ? ring.map(p => p[i]).sort((a, b) => a - b)[ring.length >> 1] : ink[i];
        const bgc = [ringMed(0), ringMed(1), ringMed(2)];
        /* القناع = أي بكسل مختلف عن خلفيته اللازمة جوه مستطيل الرقم (بيغطي أي جزء من الرقم
           القديم حتى لو الكشف قصّر الصندوق)، مش «قريب من لون الحبر». */
        const inRowBand = (x, y) => { const gx = rx + x, gy = ry + y; return gx >= cx0 - M && gx <= cx1 + M && gy >= cy0 - M && gy <= cy1 + M };
        let mask = new Uint8Array(rw * rh);
        for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
          const o = at(x, y);
          if (d[o + 3] <= 120) continue;
          const dInk = Math.abs(d[o] - ink[0]) + Math.abs(d[o + 1] - ink[1]) + Math.abs(d[o + 2] - ink[2]);
          if (inRowBand(x, y)) {
            /* جوه مستطيل الرقم: أي حاجة مش لون الخلفية */
            if (Math.abs(d[o] - bgc[0]) + Math.abs(d[o + 1] - bgc[1]) + Math.abs(d[o + 2] - bgc[2]) > 90) mask[y * rw + x] = 1;
          } else if (inkBright && dInk < 80) {
            /* بره المستطيل: بلون حبر الرقم بس (بقايا خانة اتشالت من الكشف) */
            mask[y * rw + x] = 1;
          }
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
        /* بنملا بكسلات الرقم القديم بلون أقرب بكسل حوالينها (inpainting) بدل تدرّج من حواف
           المنطقة — كده خلفية الكارت بتفضل زي ما هي على أي تصميم، ومفيش مستطيل غامق. */
        let remaining = 0;
        for (let i2 = 0; i2 < mask.length; i2++) if (mask[i2]) remaining++;
        let guard = 0;
        while (remaining > 0 && guard++ < 500) {
          const next = mask.slice();
          let changed = 0;
          for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
            if (!mask[y * rw + x]) continue;
            let r = 0, g = 0, b = 0, n = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || nx >= rw || ny < 0 || ny >= rh) continue;
              if (mask[ny * rw + nx]) continue;
              const o = at(nx, ny); r += d[o]; g += d[o + 1]; b += d[o + 2]; n++;
            }
            if (!n) continue;
            const o = at(x, y);
            d[o] = Math.round(r / n); d[o + 1] = Math.round(g / n); d[o + 2] = Math.round(b / n);
            d[o + 3] = 255;
            next[y * rw + x] = 0; changed++;
          }
          mask = next; remaining -= changed;
          if (!changed) break;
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
      if (ix1 < ix0 || iy1 < iy0) { ctx.restore(); return false; }
      octx.globalCompositeOperation = "source-in";
      octx.fillStyle = box.color;
      octx.fillRect(0, 0, off.width, off.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(off, ix0, iy0, ix1 - ix0 + 1, iy1 - iy0 + 1,
        box.box.x, box.box.y, box.box.w, box.box.h);
      ctx.restore();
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
            const frame = cardFrame(ctx, canvas.width, canvas.height);
            /* كشف صندوق الرقم على الصورة الأصلية قبل رسم شارة المركز */
            const ratingBox = rating !== null ? detectRatingBox(ctx, canvas.width, canvas.height) : null;
            const layout = pos ? detectPosLayout(ctx, canvas.width, canvas.height, pos.alts.length, frame) : null;
            const k = 1;
            const origAlts = Array.isArray(x.alt) ? x.alt : [];
            const items = pos ? [[layout.main, pos.main, pos.main === x.role],
              ...pos.alts.map((text, i) => [layout.alts[i], text, text === origAlts[i]])] : [];
            if (pos && !items.some(([box]) => box)) throw new Error("no position boxes found");
            /* كل الرسم بيتقص على حدود الكارت نفسه — أي إحداثيات بره الكارت بتتقص مش بتطلع مقطوعة */
            ctx.save();
            ctx.beginPath(); ctx.rect(frame.x0, frame.y0, frame.x1 - frame.x0, frame.y1 - frame.y0); ctx.clip();
            items.forEach(([box, text, clean], itemIndex) => {
              /* بنلمس بس الشارة اللي نصها بيتغير — الباقي بيفضل زي ما هو في صورة الكارت */
              if (!box || !text || clean) return;
              /* بنوسّع المستطيل شوية حوالين النص القديم عشان أي حرف أعرض من النص الجديد
                 يتمسح بالكامل (مش يفضل جزء منه لازق على الجنب) — ومحدود بإطار الكارت. */
              const [bx, by, bw0, bh0] = box.cover.map(v => Math.round(v * k));
              /* من غير أي كشف حبر: بنمسح شريط أفقي كامل على ارتفاع سطر المركز، من إطار الكارت
                 لغاية أول عمود شرايط البدائل (أو أول عمود مايتوافقش مع تدرّج رأسي)، وبنرجّع
                 الخلفية بتدرّج بين الصف اللي فوق الشريط والصف اللي تحته في نفس العمود.
                 كده عرض المركز القديم (CAM / RWB / أي حاجة) مش مهم، ومفيش بوابة معقولية
                 تتكسر على كروت webp المحفوظة. */
              if (bh0 < 6 || bh0 > canvas.height * 0.09) return;
              const y0 = Math.max(frame.y0 + 1, by - 2), y1 = Math.min(frame.y1 - 2, by + bh0 + 1);
              const slabY = y0 - 1, slabH = (y1 + 1) - slabY + 1;
              let xr = frame.x1 - 2;
              const altBoxes = (layout && layout.alts ? layout.alts : []).filter(Boolean);
              if (altBoxes.length) xr = Math.min(xr, Math.round(altBoxes[0].cover[0] * k) - 8);
              const slabX = frame.x0 + 1, slabW = Math.max(8, xr - slabX + 1);
              const slab = ctx.getImageData(slabX, slabY, slabW, slabH), sd = slab.data, srow = slabW;
              const at3 = (x, y) => (y * srow + x) * 4;
              let stopX = slabW - 1;
              for (let x = 0; x < slabW; x++) {
                const oA = at3(x, 0), oB = at3(x, slabH - 1);
                if (sd[oA + 3] < 100 || sd[oB + 3] < 100) { stopX = x - 1; break; }
                const dAB = Math.abs(sd[oA] - sd[oB]) + Math.abs(sd[oA + 1] - sd[oB + 1]) + Math.abs(sd[oA + 2] - sd[oB + 2]);
                if (dAB > 165) { stopX = x - 1; break; }
              }
              if (stopX < 4) return;
              /* لون حبر المركز القديم: من بكسلات صندوق المركز اللي بتبعد عن الخلفية المتدرّجة —
                 ده لون المركز على التصميم ده بالظبط (مش لون ثابت). */
              const iR = [], iG = [], iB = [];
              const bxA = Math.max(0, bx - slabX), bxB = Math.min(stopX, bx + bw0 - slabX);
              for (let x = bxA; x <= bxB; x++) {
                const oA = at3(x, 0), oB = at3(x, slabH - 1);
                for (let y = 1; y < slabH - 1; y++) {
                  const t = y / (slabH - 1), o = at3(x, y);
                  if (sd[o + 3] < 120) continue;
                  const bR = sd[oA] + (sd[oB] - sd[oA]) * t;
                  const bG = sd[oA + 1] + (sd[oB + 1] - sd[oA + 1]) * t;
                  const bB = sd[oA + 2] + (sd[oB + 2] - sd[oA + 2]) * t;
                  if (Math.abs(sd[o] - bR) + Math.abs(sd[o + 1] - bG) + Math.abs(sd[o + 2] - bB) > 95) {
                    iR.push(sd[o]); iG.push(sd[o + 1]); iB.push(sd[o + 2]);
                  }
                }
              }
              const med3 = a => a.length ? a.slice().sort((u, v) => u - v)[a.length >> 1] : 0;
              for (let x = 0; x <= stopX; x++) {
                const oA = at3(x, 0), oB = at3(x, slabH - 1);
                for (let y = 1; y < slabH - 1; y++) {
                  const t = y / (slabH - 1), o = at3(x, y);
                  sd[o] = Math.round(sd[oA] + (sd[oB] - sd[oA]) * t);
                  sd[o + 1] = Math.round(sd[oA + 1] + (sd[oB + 1] - sd[oA + 1]) * t);
                  sd[o + 2] = Math.round(sd[oA + 2] + (sd[oB + 2] - sd[oA + 2]) * t);
                  sd[o + 3] = 255;
                }
              }
              ctx.putImageData(slab, slabX, slabY);
              /* المركز الجديد في نفس مكان القديم (نص الصندوق) وبنفس ارتفاع سطره */
              const centerX = bx + bw0 / 2, centerY = by + bh0 / 2;
              let size = (bh0 * 0.92) / 0.716;
              const family = '"Montserrat","Segoe UI","Arial Black",Arial,sans-serif';
              ctx.font = `800 ${size}px ${family}`;
              const maxW = Math.min(bh0 * 4, Math.max(6, 2 * Math.min(centerX - frame.x0, frame.x1 - centerX) * 0.96));
              const wide = ctx.measureText(text).width;
              if (wide > maxW) { size *= maxW / wide; ctx.font = `800 ${size}px ${family}`; }
              /* لون الحبر: من البكسلات الأغمق/الأبرز اللي كانت في صندوق المركز قبل المسح */
              const inkFill = iR.length ? `rgb(${med3(iR)},${med3(iG)},${med3(iB)})` : ((box.color && /^rgb/.test(box.color)) ? box.color : (layout && layout.color) || "#f7d97a");
              ctx.fillStyle = inkFill; ctx.textAlign = "center"; ctx.textBaseline = "middle";
              ctx.strokeStyle = inkFill; ctx.lineJoin = "round"; ctx.lineWidth = Math.max(0.5, size * 0.07);
              ctx.strokeText(text, centerX, centerY);
              ctx.fillText(text, centerX, centerY);
            });
            ctx.restore();
            if (rating !== null && !paintRating(ctx, canvas.width, canvas.height, rating, frame, ratingBox)) {
              console.warn("GG card: rating box not detected, number left as is", rating);
            }
            resolve(canvas.toDataURL("image/webp", 0.92));
          } catch (error) { reject(error) }
        };
        img.onerror = () => reject(new Error("card image failed"));
        img.src = x.art;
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

    /* ===== مصغّرات الكروت (tools/build-thumbs.mjs) =====
       السوق بيرسم كارت صغير (~١١٠px)، فبيستخدم مصغرة ٢٠٠px بدل الصورة الكاملة ٥٦٠×٦٨٣.
       لو المصغرة مش موجودة في assets/thumbs-manifest.json بنرجع للأصل زي ما هو. */
    let THUMB_MAP = null;
    function thumbArt(path) {
      if (!path || !THUMB_MAP) return path;
      const key = String(path).replace(/^\.\//, "");
      const thumb = THUMB_MAP[key];
      return thumb ? "./" + thumb : path;
    }
    (function loadThumbManifest() {
      if (typeof fetch !== "function") return;
      fetch("./assets/thumbs-manifest.json", { cache: "force-cache" })
        .then(response => response.ok ? response.json() : null)
        .then(json => {
          if (json && json.files && typeof json.files === "object") THUMB_MAP = json.files;
        })
        .catch(() => { });
    })();
    function tier(x) {
      if (x.era === "L") return "t-icon";
      if (x.r >= 90) return "t-elite";
      if (x.r >= 80) return "t-gold";
      if (x.r >= 70) return "t-silver";
      return "t-bronze";
    }

    /* ===== كارت الدرع =====
       الإطار + كريست GG + التقييم + الاسم + المركز + المراكز البديلة + لوجو النادي والمنتخب:
       كلهم من الكود والداتا. الأصل الوحيد من صورة هو صورة اللاعب الشفافة.
       كارت الأيقون: صورة اللاعب بس أبيض وأسود، والباقي بألوانه. */
    const SHIELD_PHOTO = {
      /* لاوتارو: الصورة القديمة كانت مقصوصة من فوق وعلى الكتف، دي النسخة الجديدة (١٧ ديسمبر ٢٠٢٦). */
      "Lautaro Martínez": "assets/custom-cards/photo/lautaro-martinez-v2.webp",
      /* كروت السبيشال الـ28: الصور المقطوعة اللي على وش السبيشال (نفس ملفات
         تصميم الصبح، 15 ديسمبر 2026) — الاسم هنا احتياطي لأي كارت مالوش id */
      "Kylian Mbappé": "assets/custom-cards/photo/kylian-mbappe.webp",
      "Erling Haaland": "assets/custom-cards/photo/erling-haaland.webp",
      "Enzo Fernández": "assets/custom-cards/photo/enzo-fernandez.webp",
      "Lamine Yamal": "assets/custom-cards/photo/lamine-yamal.webp",
      "Jude Bellingham": "assets/custom-cards/photo/jude-bellingham.webp",
      "Michael Olise": "assets/custom-cards/photo/michael-olise.webp",
      "Mohamed Salah": "assets/custom-cards/photo/mohamed-salah.webp",
      "Ousmane Dembélé": "assets/custom-cards/photo/ousmane-dembele.webp",
      "Pau Cubarsí": "assets/custom-cards/photo/pau-cubarsi.webp",
      "Pedri": "assets/custom-cards/photo/pedri.webp",
      "Rodri": "assets/custom-cards/photo/rodri.webp",
      "Thibaut Courtois": "assets/custom-cards/photo/thibaut-courtois.webp",
      "Manuel Neuer": "assets/custom-cards/photo/manuel-neuer.webp",
      "Harry Kane": "assets/custom-cards/photo/harry-kane.webp",
      "Joan García": "assets/custom-cards/photo/joan-garcia.webp",
      "Luka Modrić": "assets/custom-cards/photo/luka-modric.webp",
      "Vitinha": "assets/custom-cards/photo/vitinha.webp",
      "Virgil Van Dijk": "assets/custom-cards/photo/virgil-van-dijk.webp",
      "Achraf Hakimi": "assets/custom-cards/photo/achraf-hakimi.webp",
      "Alisson": "assets/custom-cards/photo/alisson-becker.webp",
      "Vini Jr": "assets/custom-cards/photo/vinicius-junior.webp",
      "Gianluigi Donnarumma": "assets/custom-cards/photo/gianluigi-donnarumma.webp",
      "Federico Valverde": "assets/custom-cards/photo/federico-valverde.webp",
      "Florian Wirtz": "assets/custom-cards/photo/florian-wirtz.webp",
      "Raphinha": "assets/custom-cards/photo/raphinha.webp",
      "Khvicha Kvaratskhelia": "assets/custom-cards/photo/khvicha-kvaratskhelia.webp",
      "Joshua Kimmich": "assets/custom-cards/photo/joshua-kimmich.webp",
      "Nuno Mendes": "assets/custom-cards/photo/nuno-mendes.webp",
      "Alisson": "assets/custom-cards/photo/alisson-becker.webp",
      "Vini Jr": "assets/custom-cards/photo/vinicius-junior.webp",
      "custom-cristiano-ronaldo-1falv0e": "assets/custom-cards/photo/cristiano-ronaldo.webp",
      "custom-leo-messi-119h7h0": "assets/custom-cards/photo/messi.webp",
      "custom-neymar-1e8cthh": "assets/custom-cards/photo/neymar.webp",
      "Diego Armando Maradona": "assets/custom-cards/photo/diego-armando-maradona.webp",
      "Garrincha": "assets/custom-cards/photo/garrincha.webp",
      "Johan Cruyff": "assets/custom-cards/photo/johan-cruyff.webp",
      "Gianluigi Buffon": "assets/custom-cards/photo/gianluigi-buffon.webp",
      "Iniesta": "assets/custom-cards/photo/iniesta.webp",
      "Paolo Maldini": "assets/custom-cards/photo/paolo-maldini.webp",
      "Sergio Busquets": "assets/custom-cards/photo/sergio-busquets.webp",
      "Xavi Hernández": "assets/custom-cards/photo/xavi-hernandez.webp",
      "Alfredo Di Stéfano": "assets/custom-cards/photo/alfredo-di-stefano.webp",
      "Ferenc Puskás": "assets/custom-cards/photo/ferenc-puskas.webp",
      "Rivaldo": "assets/custom-cards/photo/rivaldo.webp",
      "Pelé": "assets/custom-cards/photo/pele.webp",
      "Ronaldinho": "assets/custom-cards/photo/ronaldinho.webp",
      "Ronaldo": "assets/custom-cards/photo/ronaldo.webp",
      "Zinedine Zidane": "assets/custom-cards/photo/zinedine-zidane.webp",
      "Alessandro Nesta": "assets/custom-cards/photo/alessandro-nesta.webp",
      "Franz Beckenbauer": "assets/custom-cards/photo/franz-beckenbauer.webp",
      "Bukayo Saka": "assets/custom-cards/photo/bukayo-saka.webp",
      "Bruno Fernandes": "assets/custom-cards/photo/bruno-fernandes.webp",
      "custom-iniesta-jqrefwa": "assets/custom-cards/photo/iniesta.webp",
      "custom-iniesta-jqrefwa-pack": "assets/custom-cards/photo/iniesta-pack.webp",
      "custom-sergio-busquets-1b6owk6": "assets/custom-cards/photo/sergio-busquets.webp",
      "custom-sergio-busquets-1b6owk6-pack": "assets/custom-cards/photo/sergio-busquets-pack.webp",
      "custom-xavi-hernandez-8dwr8wa": "assets/custom-cards/photo/xavi-hernandez.webp",
      "custom-xavi-hernandez-8dwr8wa-pack": "assets/custom-cards/photo/xavi-hernandez-pack.webp",
      "Ashley Cole": "assets/custom-cards/photo/ashley-cole-v2.webp",
      "Bobby Charlton": "assets/custom-cards/photo/bobby-charlton-v3.webp",
      "Gerd Müller": "assets/custom-cards/photo/gerd-muller-v2.webp",
      "Cafu": "assets/custom-cards/photo/cafu-v14.webp",
      "Carlos Alberto": "assets/custom-cards/photo/carlos-alberto.webp",
      "Franco Baresi": "assets/custom-cards/photo/franco-baresi.webp",
      "Marco van Basten": "assets/custom-cards/photo/marco-van-basten.webp",
      "Oliver Kahn": "assets/custom-cards/photo/oliver-kahn.webp",
      "Sergio Ramos": "assets/custom-cards/photo/sergio-ramos.webp",
      "Roberto Baggio": "assets/custom-cards/photo/roberto-baggio-v2.webp",
      "Cha Bum Kun": "assets/custom-cards/photo/cha-bum-kun.webp",
      "Pepe": "assets/custom-cards/photo/pepe.webp",
      "Roberto Carlos": "assets/custom-cards/photo/roberto-carlos.webp",
      "Ruud Gullit": "assets/custom-cards/photo/ruud-gullit.webp",
      "Zico": "assets/custom-cards/photo/zico.webp",
      "Zlatan Ibrahimović": "assets/custom-cards/photo/zlatan-ibrahimovic.webp",
      "Alessandro Del Piero": "assets/custom-cards/photo/alessandro-del-piero.webp",
      "Andrea Pirlo": "assets/custom-cards/photo/andrea-pirlo.webp",
      "Bobby Moore": "assets/custom-cards/photo/bobby-moore.webp",
      "Iker Casillas": "assets/custom-cards/photo/iker-casillas-v2.webp",
      "Dennis Bergkamp": "assets/custom-cards/photo/dennis-bergkamp-v3.webp",
      "George Best": "assets/custom-cards/photo/george-best.webp",
      "Ricardo Kaká": "assets/custom-cards/photo/ricardo-kaka.webp",
      "Kenny Dalglish": "assets/custom-cards/photo/kenny-dalglish.webp",
      "Karl-Heinz Rummenigge": "assets/custom-cards/photo/karl-heinz-rummenigge.webp",
      "Lothar Matthäus": "assets/custom-cards/photo/lothar-matthaus.webp",
      "Luís Figo": "assets/custom-cards/photo/luis-figo.webp",
      "Raúl": "assets/custom-cards/photo/raul.webp",
      "Rivellino": "assets/custom-cards/photo/rivellino.webp",
      "Toni Kroos": "assets/custom-cards/photo/toni-kroos.webp",
      "Wayne Rooney": "assets/custom-cards/photo/wayne-rooney.webp",
      "Alan Shearer": "assets/custom-cards/photo/alan-shearer-v3.webp",
      "Andriy Shevchenko": "assets/custom-cards/photo/andriy-shevchenko.webp",
      "Fabio Cannavaro": "assets/custom-cards/photo/fabio-cannavaro.webp",
      "Carles Puyol": "assets/custom-cards/photo/carles-puyol.webp",
      "Didier Drogba": "assets/custom-cards/photo/didier-drogba.webp",
      "Emilio Butragueño": "assets/custom-cards/photo/emilio-butragueno.webp",
      "Eric Cantona": "assets/custom-cards/photo/eric-cantona.webp",
      "Francesco Totti": "assets/custom-cards/photo/francesco-totti.webp",
      "Frank Lampard": "assets/custom-cards/photo/frank-lampard.webp",
      "Gabriel Batistuta": "assets/custom-cards/photo/gabriel-batistuta.webp",
      "Hristo Stoichkov": "assets/custom-cards/photo/hristo-stoichkov.webp",
      "Hugo Sánchez": "assets/custom-cards/photo/hugo-sanchez.webp",
      "Jairzinho": "assets/custom-cards/photo/jairzinho.webp",
      "Javier Zanetti": "assets/custom-cards/photo/javier-zanetti.webp",
      "Jean-Pierre Papin": "assets/custom-cards/photo/jean-pierre-papin.webp",
      "Lilian Thuram": "assets/custom-cards/photo/lilian-thuram.webp",
      "Lúcio": "assets/custom-cards/photo/lucio.webp",
      "Marcelo": "assets/custom-cards/photo/marcelo.webp",
      "Marcel Desailly": "assets/custom-cards/photo/marcel-desailly.webp",
      "Peter Schmeichel": "assets/custom-cards/photo/peter-schmeichel.webp",
      "Paul Scholes": "assets/custom-cards/photo/paul-scholes.webp",
      "Pavel Nedvěd": "assets/custom-cards/photo/pavel-nedved.webp",
      "Philipp Lahm": "assets/custom-cards/photo/philipp-lahm.webp",
      "Ruud van Nistelrooy": "assets/custom-cards/photo/ruud-van-nistelrooy.webp",
      "Samuel Eto'o": "assets/custom-cards/photo/samuel-eto-o.webp",
      "Sergio Agüero": "assets/custom-cards/photo/sergio-aguero.webp",
      "Sócrates": "assets/custom-cards/photo/socrates.webp",
      "Rio Ferdinand": "assets/custom-cards/photo/rio-ferdinand.webp",
      "Schweinsteiger": "assets/custom-cards/photo/schweinsteiger.webp",
      "Ronald Koeman": "assets/custom-cards/photo/ronald-koeman.webp",
      "Roy Keane": "assets/custom-cards/photo/roy-keane.webp",
      "David Beckham": "assets/custom-cards/photo/david-beckham.webp",
      "Edwin van der Sar": "assets/custom-cards/photo/edwin-van-der-sar.webp",
      "Fernando Hierro": "assets/custom-cards/photo/fernando-hierro.webp",
      "Franck Ribéry": "assets/custom-cards/photo/franck-ribery.webp",
      "Gareth Bale": "assets/custom-cards/photo/gareth-bale.webp",
      "Geoff Hurst": "assets/custom-cards/photo/geoff-hurst.webp",
      "Gheorghe Hagi": "assets/custom-cards/photo/gheorghe-hagi.webp",
      "Thierry Henry": "assets/custom-cards/photo/thierry-henry.webp",
      "Giorgio Chiellini": "assets/custom-cards/photo/giorgio-chiellini.webp",
      "Juan Román Riquelme": "assets/custom-cards/photo/juan-roman-riquelme.webp",
      "Laurent Blanc": "assets/custom-cards/photo/laurent-blanc.webp",
      "Maicon": "assets/custom-cards/photo/maicon.webp",
      "Mario Kempes": "assets/custom-cards/photo/mario-kempes.webp",
      "Michael Laudrup": "assets/custom-cards/photo/michael-laudrup.webp",
      "Michael Owen": "assets/custom-cards/photo/michael-owen.webp",
      "Miroslav Klose": "assets/custom-cards/photo/miroslav-klose.webp",
      "Patrick Vieira": "assets/custom-cards/photo/patrick-vieira.webp",
      "Petr Čech": "assets/custom-cards/photo/petr-cech.webp",
      "Raphaël Varane": "assets/custom-cards/photo/raphael-varane.webp",
      "Robin van Persie": "assets/custom-cards/photo/robin-van-persie.webp",
      "Steven Gerrard": "assets/custom-cards/photo/steven-gerrard-v2.webp",
      "Claude Makélélé": "assets/custom-cards/photo/claude-madelele.webp",
      "Fernando Torres": "assets/custom-cards/photo/fernando-torres.webp",
      "Ian Rush": "assets/custom-cards/photo/ian-rush.webp",
      "Robert Pirès": "assets/custom-cards/photo/robert-pires-v2.webp",
      "Gennaro Gattuso": "assets/custom-cards/photo/gennaro-gattuso.webp",
      "Michaël Essien": "assets/custom-cards/photo/michael-essien.webp",
      "Dunga": "assets/custom-cards/photo/dunga.webp",
      "Emmanuel Petit": "assets/custom-cards/photo/emmanuel-petit.webp",
      "Frank Rijkaard": "assets/custom-cards/photo/frank-rijkaard.webp",
      "Xabi Alonso": "assets/custom-cards/photo/xabi-alonso.webp",
      "Yaya Touré": "assets/custom-cards/photo/yaya-toure.webp",
      "Nemanja Vidić": "assets/custom-cards/photo/nemanja-vidic.webp",
      "Sol Campbell": "assets/custom-cards/photo/sol-campbell.webp",
      "Gianluca Zambrotta": "assets/custom-cards/photo/gianluca-zambrotta.webp",
      "John Barnes": "assets/custom-cards/photo/john-barnes.webp",
      "Hernán Crespo": "assets/custom-cards/photo/hernan-crespo.webp",
      "Ian Wright": "assets/custom-cards/photo/ian-wright.webp",
      "Cesc Fàbregas": "assets/custom-cards/photo/cesc-fabregas.webp",
      "Arjen Robben": "assets/custom-cards/photo/arjen-robben-v3.webp",
      "Davor Šuker": "assets/custom-cards/photo/davor-suker.webp",
      "Ahmed Hassan": "assets/custom-cards/photo/ahmed-hassan.webp",
      "David Silva": "assets/custom-cards/photo/david-silva.webp",
      "Gerard Piqué": "assets/custom-cards/photo/gerard-pique.webp",
      "Eusébio": "assets/custom-cards/photo/eusebio.webp",
      "Jordi Alba": "assets/custom-cards/photo/jordi-alba.webp",
      "George Weah": "assets/custom-cards/photo/george-weah.webp",
      "Hossam Hassan": "assets/custom-cards/photo/hossam-hassan.webp",
      "Lev Yashin": "assets/custom-cards/photo/lev-yashin.webp",
      "Mohamed Barakat": "assets/custom-cards/photo/mohamed-barakat.webp",
      "Romário": "assets/custom-cards/photo/romario.webp",
      "Víctor Valdés": "assets/custom-cards/photo/victor-valdes.webp",
      "Patrick Kluivert": "assets/custom-cards/photo/patrick-kluivert.webp",
      "Pedro Rodríguez": "assets/custom-cards/photo/pedro-rodriguez.webp",
      "Wesley Sneijder": "assets/custom-cards/photo/wesley-sneijder.webp",
      "Mohamed Aboutrika": "assets/custom-cards/photo/mohamed-aboutrika.webp",
      "Michel Platini": "assets/custom-cards/photo/michel-platini.webp",
      "Mesut Özil": "assets/custom-cards/photo/mesut-ozil.webp",
      "Jay-Jay Okocha": "assets/custom-cards/photo/jay-jay-okocha.webp",
      "Javier Mascherano": "assets/custom-cards/photo/javier-mascherano.webp",
      "Ivan Rakitić": "assets/custom-cards/photo/ivan-rakitic.webp",
      "Essam El Hadary": "assets/custom-cards/photo/essam-el-hadary.webp",
      "Dani Alves": "assets/custom-cards/photo/dani-alves.webp",
      "David Villa": "assets/custom-cards/photo/david-villa.webp",
      "Mohamed Elneny": "assets/custom-cards/photo/mohamed-elneny.webp",
      "Karim Benzema": "assets/custom-cards/photo/karim-benzema.webp",
      "Eden Hazard": "assets/custom-cards/photo/eden-hazard.webp",
      "John Terry": "assets/custom-cards/photo/john-terry.webp",
      "Gonzalo Higuaín": "assets/custom-cards/photo/gonzalo-higuain.webp",
      "Michael Ballack": "assets/custom-cards/photo/michael-ballack.webp",
      "Jürgen Klinsmann": "assets/custom-cards/photo/jurgen-klinsmann.webp",
      "Adriano": "assets/custom-cards/photo/adriano.webp",
      "Edgar Davids": "assets/custom-cards/photo/edgar-davids.webp",
      "Clarence Seedorf": "assets/custom-cards/photo/clarence-seedorf.webp",
      "Deco": "assets/custom-cards/photo/deco.webp",
      "Carlos Tévez": "assets/custom-cards/photo/carlos-tevez.webp",
      "custom-lamine-yamal-fcb27": "assets/custom-cards/photo/lamine-yamal.webp",
    };
    /* صور اللاعبين مش مرفوعة مع الريبو، فمبنطلبش ملف صورة إلا لو اسمه موجود في
       assets/custom-cards/photo/manifest.json. المانيفست فاضي = كل الكروت بترجع لشكلها
       القديم بالكامل، ومفيش أي طلب لصورة ناقصة يعني مفيش 404 في الكونسول. */
    /* مش كل الصور نص-جسم: بعضها لقطة كاملة، فكل صورة ليها قصّة (إزاحة وتكبير) عشان الراس
       تطلع بنفس الحجم في كل الكروت. القيم بنسبة من مربع الصورة. */
    /* قصّة كروت الأيقونة: الراس تبدأ على 355px من أول كارت 700x854 (تحت المركز اللي على
       الملعب)، وعرضها 110px، فبتطلع بنفس الحجم في كل الكروت. بتتحسب من صندوق الراس
       في الصورة بقناة الشفافية (أداة _render/iconfit.py)، واللي صندوقه غلط بيتظبط بإيد. */
    /* قميص فاتح تحت الوش بيلوح كلوح أبيض على الملعب الغامق: تظليل بسيط للصدر */
    const SHIELD_PHOTO_DIM = new Set(["Pelé"]);
    /* صور خلفيتها مش شفافة (استاد/أرضية): بنلاشي الحواف عشان ما يبانش مستطيل الصورة */
    const SHIELD_PHOTO_EDGE = new Set(["Garrincha", "Ashley Cole", "Alessandro Nesta", "Bobby Moore", "George Best", "Didier Drogba", "Emilio Butragueño", "Gabriel Batistuta", "Marcel Desailly", "Franck Ribéry", "Juan Román Riquelme", "Maicon", "Emmanuel Petit", "Sol Campbell", "George Weah", "Wesley Sneijder", "Jay-Jay Okocha", "Jürgen Klinsmann"]);
    /* صور فيها حاجة زيادة على الحافة (قميص/جوانتي) بنقطعها ببيضاوي ناعم في الكورنر */
    const SHIELD_PHOTO_SOFT = new Set(["Kenny Dalglish"]);
    /* ===== خريطة قصّ صورة كارت الأيقونة — قالب طارق (16 ديسمبر 2026) =====
       شباك الصورة في القالب بقى بعرض الكارت تقريبًا (6.35% لـ93.85% أفقيًا،
       4.2% لـ83.8% رأسيًا)، فكل القيم دي محسوبة من ملفات الصور نفسها على الشباك الجديد:
       أعلى نقطة في صورة كل لاعب بتقع على 5.5% من ارتفاع الكارت — يعني مفيش راس بتتقص
       من فوق ومفيش لاعب راسه طالعة واطية أو نازلة — والعرض = نسبة الكادر القديمة ×2.15
       عشان أحجام الرؤوس تفضل زي ما هي متساوية بين كل الـ158 أيقونة. */
    const SHIELD_PHOTO_FIT_ICON = {
      "Diego Armando Maradona": { left: "-2.17%", top: "1.63%", width: "104.42%" },
      "Pelé": { left: "-50.75%", top: "-51.19%", width: "183.26%" },
      "Ronaldo": { left: "-12.13%", top: "1.63%", width: "123.79%" },
      "Zinedine Zidane": { left: "-128.66%", top: "1.63%", width: "254.51%" },
      "Ronaldinho": { left: "-112.41%", top: "1.63%", width: "282.61%" },
      "Franz Beckenbauer": { left: "5.99%", top: "1.63%", width: "104.65%" },
      "Garrincha": { left: "-4.58%", top: "-12.97%", width: "157.37%" },
      "Johan Cruyff": { left: "-14.49%", top: "-9.64%", width: "125.72%" },
      "Paolo Maldini": { left: "-7.78%", top: "-8.26%", width: "115.57%" },
      "Ashley Cole": { left: "-22.91%", top: "-9.5%", width: "141.15%" },
      "Bobby Charlton": { left: "4.37%", top: "-8.83%", width: "122.94%" },
      "Ferenc Puskás": { left: "16.84%", top: "-7.04%", width: "66.3%" },
      "Gerd Müller": { left: "-6.22%", top: "-7.47%", width: "111.84%" },
      "Gianluigi Buffon": { left: "-63.72%", top: "-16.36%", width: "207.51%" },
      "Iniesta": { left: "-30.62%", top: "-11.41%", width: "164.93%" },
      "Iniesta": { left: "-30.62%", top: "-11.41%", width: "164.93%" },
      "Cafu": { left: "-17.98%", top: "-10.52%", width: "133.84%" },
      "Carlos Alberto": { left: "-23.23%", top: "-11.21%", width: "144.55%" },
      "Franco Baresi": { left: "-17.75%", top: "-9.3%", width: "137.05%" },
      "Marco van Basten": { left: "-36.37%", top: "-12.52%", width: "175.85%" },
      "Alessandro Nesta": { left: "-21.62%", top: "1.63%", width: "141.05%" },
      "Oliver Kahn": { left: "-16.39%", top: "-8.48%", width: "133.7%" },
      "Sergio Busquets": { left: "-49.66%", top: "-14.55%", width: "197.22%" },
      "Sergio Busquets": { left: "-49.66%", top: "-14.55%", width: "197.22%" },
      "Sergio Ramos": { left: "-27.44%", top: "-11.64%", width: "170.63%" },
      "Roberto Baggio": { left: "-0.16%", top: "-6.88%", width: "99.82%" },
      "Cha Bum Kun": { left: "-18.22%", top: "-9.2%", width: "138.58%" },
      "Pepe": { left: "2.46%", top: "-7%", width: "93.29%" },
      "Roberto Carlos": { left: "-9.24%", top: "-8.89%", width: "120.9%" },
      "Ruud Gullit": { left: "-8.93%", top: "-7.56%", width: "117.78%" },
      "Xavi Hernández": { left: "-39.09%", top: "-11.88%", width: "152.99%" },
      "Zico": { left: "-0.19%", top: "-6.86%", width: "101.47%" },
      "Zlatan Ibrahimović": { left: "-19.68%", top: "-10.52%", width: "139.92%" },
      "Alessandro Del Piero": { left: "2.28%", top: "-7.53%", width: "98.83%" },
      "Andrea Pirlo": { left: "-15.13%", top: "-9.4%", width: "131.46%" },
      "Bobby Moore": { left: "-17.31%", top: "-11.05%", width: "134.59%" },
      "Iker Casillas": { left: "-2.74%", top: "-7.43%", width: "116.61%" },
      "Dennis Bergkamp": { left: "-1.31%", top: "-6.67%", width: "105.09%" },
      "George Best": { left: "-2.63%", top: "-7.39%", width: "102.12%" },
      "Ricardo Kaká": { left: "-29.74%", top: "-10.26%", width: "153.83%" },
      "Kenny Dalglish": { left: "-13.24%", top: "1.63%", width: "123.24%" },
      "Karl-Heinz Rummenigge": { left: "-1.13%", top: "-7.89%", width: "103.35%" },
      "Lothar Matthäus": { left: "-1.32%", top: "-7.57%", width: "98.81%" },
      "Luís Figo": { left: "-32.59%", top: "-11.79%", width: "166.8%" },
      "Raúl": { left: "-32.81%", top: "-9.92%", width: "154.21%" },
      "Rivaldo": { left: "-2.02%", top: "-7.88%", width: "113.32%" },
      "Rivellino": { left: "-0.4%", top: "-9.33%", width: "133.46%" },
      "Toni Kroos": { left: "-22.53%", top: "-10.3%", width: "142.02%" },
      "Wayne Rooney": { left: "-33.69%", top: "-11.6%", width: "169.84%" },
      "Alan Shearer": { left: "-9.8%", top: "-10.01%", width: "130.72%" },
      "Andriy Shevchenko": { left: "-32.11%", top: "-10.16%", width: "144.86%" },
      "Fabio Cannavaro": { left: "-15.1%", top: "-9.97%", width: "130.33%" },
      "Carles Puyol": { left: "0.96%", top: "-7.35%", width: "114.47%" },
      "Didier Drogba": { left: "-10.85%", top: "-8.26%", width: "121.22%" },
      "Emilio Butragueño": { left: "-17.86%", top: "-10.42%", width: "137.09%" },
      "Eric Cantona": { left: "-13.02%", top: "-9.11%", width: "126.33%" },
      "Francesco Totti": { left: "-15.56%", top: "-10.01%", width: "130.9%" },
      "Frank Lampard": { left: "-18.98%", top: "-10.6%", width: "137.53%" },
      "Gabriel Batistuta": { left: "-9.62%", top: "-6.63%", width: "99.49%" },
      "Hristo Stoichkov": { left: "-18.01%", top: "-10.5%", width: "137.96%" },
      "Hugo Sánchez": { left: "-5.03%", top: "-6.9%", width: "108.58%" },
      "Jairzinho": { left: "-5.18%", top: "-7.59%", width: "112.09%" },
      "Javier Zanetti": { left: "-16.36%", top: "-10.58%", width: "138.84%" },
      "Jean-Pierre Papin": { left: "-24.51%", top: "-8.7%", width: "117.46%" },
      "Lilian Thuram": { left: "-3.05%", top: "-10.16%", width: "126.97%" },
      "Lúcio": { left: "-16.87%", top: "-8.13%", width: "128.9%" },
      "Marcelo": { left: "8.26%", top: "-6.72%", width: "98.11%" },
      "Marcel Desailly": { left: "-15.06%", top: "-9.69%", width: "131.69%" },
      "Peter Schmeichel": { left: "-16.07%", top: "-10.16%", width: "134.13%" },
      "Paul Scholes": { left: "-11.14%", top: "-9.04%", width: "121.39%" },
      "Pavel Nedvěd": { left: "-2.62%", top: "-8.37%", width: "108.42%" },
      "Philipp Lahm": { left: "0.68%", top: "-8.69%", width: "109.41%" },
      "Ruud van Nistelrooy": { left: "-7.15%", top: "-8.54%", width: "112.65%" },
      "Samuel Eto'o": { left: "-0.16%", top: "-7.5%", width: "97.49%" },
      "Sergio Agüero": { left: "-8.95%", top: "-9.01%", width: "119.72%" },
      "Sócrates": { left: "-0.95%", top: "-7.34%", width: "111.62%" },
      "Rio Ferdinand": { left: "-16.48%", top: "-10.11%", width: "132.09%" },
      "Schweinsteiger": { left: "-13.42%", top: "-9.51%", width: "126.69%" },
      "Ronald Koeman": { left: "-9.13%", top: "-8.87%", width: "119.38%" },
      "Roy Keane": { left: "-10.94%", top: "-9.07%", width: "121.72%" },
      "David Beckham": { left: "-18.23%", top: "-10.27%", width: "135.39%" },
      "Edwin van der Sar": { left: "-2.35%", top: "-30.86%", width: "120.21%" },
      "Fernando Hierro": { left: "-10.23%", top: "-9.47%", width: "119.41%" },
      "Franck Ribéry": { left: "-18.09%", top: "-10.48%", width: "136.23%" },
      "Gareth Bale": { left: "-22.64%", top: "-11.32%", width: "145.35%" },
      "Geoff Hurst": { left: "-16.51%", top: "-10.18%", width: "132.2%" },
      "Gheorghe Hagi": { left: "-12.94%", top: "-9.6%", width: "126.33%" },
      "Thierry Henry": { left: "-38.82%", top: "-11.45%", width: "148.62%" },
      "Giorgio Chiellini": { left: "-2.34%", top: "-7.57%", width: "103.92%" },
      "Juan Román Riquelme": { left: "-13.39%", top: "-8.54%", width: "124.82%" },
      "Laurent Blanc": { left: "-9.15%", top: "-9.21%", width: "118.33%" },
      "Maicon": { left: "-19.57%", top: "-10.62%", width: "139.29%" },
      "Mario Kempes": { left: "-1.93%", top: "-7.62%", width: "101.03%" },
      "Michael Laudrup": { left: "-0.78%", top: "-6.44%", width: "100.85%" },
      "Michael Owen": { left: "-12.88%", top: "-9.6%", width: "126.33%" },
      "Miroslav Klose": { left: "-18.05%", top: "-10.56%", width: "137.09%" },
      "Patrick Vieira": { left: "-5.82%", top: "-8.92%", width: "114.53%" },
      "Petr Čech": { left: "-10.77%", top: "-9.01%", width: "121.06%" },
      "Raphaël Varane": { left: "-17.65%", top: "-10.31%", width: "135.81%" },
      "Robin van Persie": { left: "-10.76%", top: "-8.84%", width: "120.38%" },
      "Steven Gerrard": { left: "-73.99%", top: "-18.48%", width: "254.29%" },
      "Claude Makélélé": { left: "-13.52%", top: "-9.53%", width: "126.97%" },
      "Fernando Torres": { left: "-22.33%", top: "-9.71%", width: "128.27%" },
      "Ian Rush": { left: "-2.41%", top: "-8.29%", width: "103.29%" },
      "Robert Pirès": { left: "-3.57%", top: "-8.86%", width: "116.72%" },
      "Gennaro Gattuso": { left: "-11.83%", top: "-8.17%", width: "94.16%" },
      "Michaël Essien": { left: "-10.02%", top: "-9.01%", width: "121.06%" },
      "Dunga": { left: "-12.5%", top: "-9.44%", width: "124.52%" },
      "Emmanuel Petit": { left: "-23.97%", top: "-11.64%", width: "146.46%" },
      "Frank Rijkaard": { left: "-4.77%", top: "-8.45%", width: "110.23%" },
      "Xabi Alonso": { left: "-13%", top: "-9.41%", width: "125.6%" },
      "Yaya Touré": { left: "-12.99%", top: "-9.63%", width: "126.69%" },
      "Nemanja Vidić": { left: "-10.95%", top: "-9.28%", width: "122.59%" },
      "Sol Campbell": { left: "-12.96%", top: "-12.41%", width: "167.14%" },
      "Gianluca Zambrotta": { left: "-12.42%", top: "-9.44%", width: "124.52%" },
      "John Barnes": { left: "-15.81%", top: "-9.91%", width: "131.29%" },
      "Hernán Crespo": { left: "-18.11%", top: "-10.31%", width: "135.81%" },
      "Ian Wright": { left: "-10.31%", top: "-8.26%", width: "122.33%" },
      "Cesc Fàbregas": { left: "-8.83%", top: "-8.81%", width: "118.74%" },
      "Arjen Robben": { left: "-28.97%", top: "-11.02%", width: "143.9%" },
      "Davor Šuker": { left: "-5.12%", top: "-8.69%", width: "112%" },
      "Ahmed Hassan": { left: "-14.66%", top: "-9.8%", width: "128.57%" },
      "Alfredo Di Stéfano": { left: "-23.52%", top: "-10.56%", width: "135.46%" },
      "David Silva": { left: "-9.82%", top: "-9.22%", width: "122.07%" },
      "Gerard Piqué": { left: "13.01%", top: "-9.7%", width: "127.44%" },
      "Eusébio": { left: "-12.95%", top: "-9.54%", width: "127.07%" },
      "Jordi Alba": { left: "-17.84%", top: "-11.97%", width: "153.01%" },
      "George Weah": { left: "-21.2%", top: "-10.58%", width: "138.84%" },
      "Hossam Hassan": { left: "-17.62%", top: "-9.36%", width: "135.89%" },
      "Lev Yashin": { left: "-7.74%", top: "-10.5%", width: "119.02%" },
      "Mohamed Barakat": { left: "3.51%", top: "-7.03%", width: "94.98%" },
      "Romário": { left: "-11.41%", top: "-9.16%", width: "122.76%" },
      "Víctor Valdés": { left: "17.27%", top: "-9.57%", width: "112.32%" },
      "Patrick Kluivert": { left: "-11.69%", top: "-9.5%", width: "125.23%" },
      "Pedro Rodríguez": { left: "-8.96%", top: "-8.72%", width: "117.77%" },
      "Wesley Sneijder": { left: "-22.53%", top: "-11.19%", width: "145.83%" },
      "Mohamed Aboutrika": { left: "-2.28%", top: "-9.57%", width: "127.44%" },
      "Michel Platini": { left: "-11.96%", top: "-9.35%", width: "124.88%" },
      "Mesut Özil": { left: "-16.24%", top: "-12.73%", width: "161.55%" },
      "Jay-Jay Okocha": { left: "-35.13%", top: "-16.11%", width: "206.34%" },
      "Javier Mascherano": { left: "-21.47%", top: "-10.86%", width: "142.02%" },
      "Ivan Rakitić": { left: "-32.49%", top: "-9.04%", width: "121.39%" },
      "Essam El Hadary": { left: "-14.01%", top: "-9.57%", width: "127.61%" },
      "Dani Alves": { left: "-18.07%", top: "-10.05%", width: "132.9%" },
      "David Villa": { left: "-19.3%", top: "-9.73%", width: "127.82%" },
      "Mohamed Elneny": { left: "-12.96%", top: "-9.54%", width: "127.07%" },
      "Karim Benzema": { left: "-19.23%", top: "-10.69%", width: "140.37%" },
      "Eden Hazard": { left: "-10.94%", top: "-9.07%", width: "121.72%" },
      "John Terry": { left: "-11.19%", top: "-9.22%", width: "121.9%" },
      "Gonzalo Higuaín": { left: "-25.71%", top: "-11.69%", width: "150.05%" },
      "Michael Ballack": { left: "-16.34%", top: "-9.91%", width: "131.29%" },
      "Jürgen Klinsmann": { left: "-3.27%", top: "-9.38%", width: "123.81%" },
      "Adriano": { left: "-46.85%", top: "-15.28%", width: "192.29%" },
      "Edgar Davids": { left: "-12.69%", top: "-9.5%", width: "125.23%" },
      "Clarence Seedorf": { left: "-13.61%", top: "-9.67%", width: "128.57%" },
      "Deco": { left: "-6.14%", top: "-8.62%", width: "113.91%" },
      "Carlos Tévez": { left: "-17.36%", top: "-10.02%", width: "132.49%" },
    };
    const SHIELD_PHOTO_FIT = {
      /* كروت السبيشال: نفس قاعدة اللجندري (الراس 30.7% من ارتفاع الكارت)،
         محوّلة لشباك صورة السبيشال على وشه. */
      "Kylian Mbappé": { left: "4.23%", top: "9.55%", width: "83.99%" },
      "Erling Haaland": { left: "-35.11%", top: "9.55%", width: "161.85%" },
      "Enzo Fernández": { left: "-6.72%", top: "9.55%", width: "104.25%" },
      "Lamine Yamal": { left: "26.3%", top: "11%", width: "58.1%" },
      "Jude Bellingham": { left: "16.68%", top: "9.55%", width: "82.75%" },
      "Michael Olise": { left: "-17.51%", top: "9.55%", width: "131.39%" },
      "Mohamed Salah": { left: "13.78%", top: "9.55%", width: "72.37%" },
      "Ousmane Dembélé": { left: "13.1%", top: "12.1%", width: "70.4%" },
      "Pau Cubarsí": { left: "0.33%", top: "6.00%", width: "101.51%" },
      "Pedri": { left: "10.04%", top: "9.55%", width: "79.76%" },
      "Rodri": { left: "-9.88%", top: "7.27%", width: "136.62%" },
      "Thibaut Courtois": { left: "-26.39%", top: "9.55%", width: "119.60%" },
      "Manuel Neuer": { left: "10.54%", top: "9.55%", width: "79.18%" },
      "Harry Kane": { left: "-11.20%", top: "9.55%", width: "90.72%" },
      "Joan García": { left: "18.51%", top: "9.55%", width: "98.52%" },
      "Luka Modrić": { left: "-11.04%", top: "9.55%", width: "93.04%" },
      "Vitinha": { left: "-27.97%", top: "8.09%", width: "141.68%" },
      "Virgil Van Dijk": { left: "5.48%", top: "9.55%", width: "102.34%" },
      "Achraf Hakimi": { left: "15.4%", top: "12.1%", width: "67.8%" },
      "Gianluigi Donnarumma": { left: "11.87%", top: "9.55%", width: "107.32%" },
      "Federico Valverde": { left: "-11.29%", top: "9.55%", width: "137.11%" },
      "Florian Wirtz": { left: "-14.61%", top: "9.55%", width: "117.44%" },
      "Raphinha": { left: "6.81%", top: "9.55%", width: "83.08%" },
      "Khvicha Kvaratskhelia": { left: "2.49%", top: "9.55%", width: "97.94%" },
      "Joshua Kimmich": { left: "6.64%", top: "9.55%", width: "82.25%" },
      "Nuno Mendes": { left: "-2.90%", top: "9.55%", width: "100.84%" },
      "Alisson": { left: "21.2%", top: "11.4%", width: "56.9%" },
      "Vini Jr": { left: "12.6%", top: "11.7%", width: "68.5%" },
      /* كارت اللجندري: الصورة بتتوسّع شوية عن شباك الصورة عشان الجسم يلمس الحدين */
      "Cristiano Ronaldo": { left: "-19.9%", top: "-0.4%", width: "140.1%" },
      "Lionel Messi": { left: "-29.9%", top: "-3.5%", width: "160.1%" },
      "Neymar": { left: "15%", top: "1%", width: "72%" },
      "Diego Armando Maradona": { left: "8%", top: "3%", width: "84%" },
      "Pelé": { left: "-41%", top: "-70%", width: "176%" },
      "Ferenc Puskás": { left: "17.5%", top: "2%", width: "65%" },
      "Ronaldinho": { left: "-73%", top: "-2%", width: "242%" },
      "Zinedine Zidane": { left: "-80%", top: "2%", width: "186%" }
    };
    const SHIELD_PHOTO_MANIFEST = "assets/custom-cards/photo/manifest.json";
    const SHIELD_PHOTO_OK = {};
    let shieldPhotoManifestLoaded = false;
    let shieldPhotoManifestProbe = null;
    /* الصورة بتتحدد بالـid الأول (عشان اللاعب الواحد ممكن يكون له أكتر من كارت،
       زي كارت السوق وكارت الباك)، وبعدين بالاسم كاحتياطي. */
    function shieldPhotoOf(x) {
      if (!x) return "";
      const direct = SHIELD_PHOTO[x.id] || SHIELD_PHOTO[x.n];
      if (direct) return direct;
      /* أي صورة جديدة بتتسمى باسم اللاعب (slug) وبتتسجل في manifest.json، فمش محتاجة
         سطر في الخريطة فوق. المانيفست هو اللي بيأكد إن الملف موجود فعلًا. */
      const slug = shieldSlug(x.n);
      return slug ? ("assets/custom-cards/photo/" + slug + ".webp") : "";
    }
    /* المانيفست بيتطلب بدري مع تحميل الملف، عشان كروت التشكيلة تلحق تترندر بالوش
       الجديد من أول رسمة مش بعد ما الشاشة تتعرض. */
    function ensureShieldPhotoManifest() {
      if (shieldPhotoManifestProbe || typeof fetch !== "function") return;
      shieldPhotoManifestProbe = fetch(SHIELD_PHOTO_MANIFEST, { cache: "no-cache" })
        .then(res => res && res.ok ? res.json() : null)
        .then(list => { (Array.isArray(list) ? list : []).forEach(f => { SHIELD_PHOTO_OK[String(f).split("/").pop()] = true; }); })
        .catch(() => { })
        .then(() => {
          shieldPhotoManifestLoaded = true;
          try { window.dispatchEvent(new Event("gg-shield-photos-ready")); } catch (e) { }
        });
    }
    function shieldPhotoAvailable(x) {
      const photo = shieldPhotoOf(x);
      if (!photo) return false;
      if (!shieldPhotoManifestLoaded) { ensureShieldPhotoManifest(); return false; }
      return SHIELD_PHOTO_OK[photo.split("/").pop()] === true;
    }
    /* أول رسم لأي شاشة بيحصل قبل ما قائمة صور الكروت توصل، فكانت كروت الأيقون
       بتطلع دروع فاضية لحد ما اللاعب يفتح السوق (اللي كان الشاشة الوحيدة اللي
       بتترسم تاني). بنسأل بدري، وأي شاشة فيها كروت بتترسم تاني لما القائمة توصل. */
    (function shieldPhotosWarm() {
      try { shieldPhotoAvailable({ n: "Pelé" }); } catch (e) { }
    })();
    function shieldRepaintCurrent() {
      try {
        if (document.querySelector(".market-item.player-market-card") && typeof window.screenMarket === "function") return window.screenMarket();
        if (document.querySelector(".ss-squad-screen") && typeof window.screenSeasonSquad === "function") return window.screenSeasonSquad();
        if (document.querySelector(".squad-screen") && typeof window.screenMyTeam === "function") return window.screenMyTeam();
        if (document.querySelector(".wallet-badge") && typeof window.screenClubStore === "function") return window.screenClubStore();
      } catch (e) { }
    }
    window.addEventListener("gg-shield-photos-ready", () => {
      try {
        shieldRepaintCurrent();
      } catch (e) { }
      /* أي كارت في أي شاشة اتـرندر قبل ما الصور توصل بيتصلح في مكانه */
      shieldRepaintPendingCards();
      /* التشكيلة بترندر قبل ما المانيفست يوصل، فبنعيد رسمها بعد ما يوصل
         عشان كروت الجولد اللي ليها صورة تتحوّل للوش الجديد. */
      try {
        if (typeof window.screenMyTeam === "function" && document.querySelector(".squad-screen")) window.screenMyTeam();
      } catch (e) { }
    });
    try { ensureShieldPhotoManifest(); } catch (e) { }
    /* أسماء دوريات مكتوبة بشكل مختصر في الداتا ومش طالعة نفس اسم ملف الشعار */
    const LEAGUE_ALIAS = { seriea: "serie-a", ligue1: "ligue-1", saudi: "saudi-pro-league" };
    /* كل منتخب ليه ملف علم في assets/flags — اللي مالوش ملف بيتساب من غير علم
       (مفيش علم مخترع). */
    const SHIELD_LOGO_H = {"uy.webp":4.842,"za.webp":4.797,"no.webp":5.001,"ie.webp":4.142,"at.webp":4.782,"hr.webp":4.159,"kr.webp":4.797,"wls.webp":4.142,"xk.webp":4.958,"sco.webp":4.142,"eg.webp":4.797,"pt.webp":4.797,"hu.webp":4.797,"sr.webp":4.782,"tr.webp":4.797,"dk.webp":5.101,"fr.webp":4.797,"gr.webp":4.782,"es.webp":4.797,"lr.webp":4.797,"br.webp":5.016,"it.webp":4.782,"mx.webp":4.441,"eng.webp":4.142,"ch.webp":5.857,"dz.webp":4.782,"ge.webp":4.797,"gh.webp":4.797,"ci.webp":4.797,"rs.webp":4.176,"ec.webp":4.244,"ua.webp":4.797,"gb.webp":4.142,"nz.webp":4.159,"il.webp":5.001,"jp.webp":4.797,"jm.webp":4.142,"ca.webp":4.159,"sn.webp":4.797,"ro.webp":4.797,"pl.webp":4.63,"ru.webp":4.797,"sk.webp":4.797,"gn.webp":4.797,"am.webp":4.142,"nl.webp":4.797,"ma.webp":4.797,"ve.webp":4.782,"cm.webp":4.797,"cl.webp":4.782,"co.webp":4.797,"ng.webp":4.159,"se.webp":4.661,"mz.webp":4.782,"be.webp":5.466,"cd.webp":5.072,"bf.webp":4.782,"bg.webp":4.797,"us.webp":4.261,"th.webp":4.797,"si.webp":4.159,"cz.webp":4.797,"ar.webp":4.797,"de.webp":4.6,"romanian-superliga.webp":5.857,"chilean-primera-division.webp":5.857,"botola-pro.webp":5.857,"v-league-1.webp":5.857,"scottish-premiership.webp":5.857,"eredivisie.webp":5.857,"laliga-2.webp":5.857,"bolivian-primera-division.webp":5.857,"brasileirao-serie-a.webp":5.857,"saudi-pro-league.webp":5.857,"bundesliga.webp":5.857,"a-league.webp":5.857,"liga-portugal.webp":5.857,"egyptian-premier-league.webp":5.857,"israeli-premier-league.webp":5.857,"cypriot-first-division.webp":5.857,"2-bundesliga.webp":5.857,"swiss-super-league.webp":5.857,"mls.webp":5.857,"serie-a.webp":5.857,"russian-premier-league.webp":5.857,"uae-pro-league.webp":5.857,"ecuadorian-ligapro.webp":5.857,"super-league-greece.webp":5.857,"persian-gulf-pro-league.webp":5.857,"liga-mx.webp":5.857,"serbian-superliga.webp":5.857,"super-lig.webp":5.857,"laliga.webp":5.857,"uruguayan-primera-division.webp":5.857,"chinese-super-league.webp":5.857,"efl-championship.webp":5.857,"premier-league.webp":5.857,"allsvenskan.webp":5.857,"thai-league-1.webp":5.857,"indian-super-league.webp":5.857,"venezuelan-primera-division.webp":5.857,"algerian-ligue-1.webp":5.857,"czech-first-league.webp":5.857,"austrian-bundesliga.webp":5.857,"eliteserien.webp":5.857,"hungarian-nb-i.webp":5.857,"ekstraklasa.webp":5.857,"indonesian-liga-1.webp":5.857,"premier-soccer-league.webp":5.857,"liga-betplay.webp":5.857,"ukrainian-premier-league.webp":5.857,"tunisian-ligue-1.webp":5.857,"danish-superliga.webp":5.857,"k-league-1.webp":5.857,"ligue-2.webp":5.857,"paraguayan-primera-division.webp":5.857,"j1-league.webp":5.857,"croatian-football-league.webp":5.857,"bulgarian-first-league.webp":5.857,"qatar-stars-league.webp":5.857,"ligue-1.webp":5.857,"peruvian-liga-1.webp":5.857,"1a-pro-league.webp":5.857,"liga-profesional-de-futbol.webp":5.857,"serie-b.webp":5.857,"abha-club.webp":5.857,"abha.webp":5.857,"ac-milan.webp":5.857,"aek-athens.webp":5.857,"afc-bournemouth.webp":5.857,"ajax.webp":5.857,"al-ahli.webp":5.857,"al-ahly.webp":5.857,"al-diriyah.webp":5.857,"al-ettifaq.webp":5.857,"al-faisaly.webp":5.857,"al-fateh.webp":5.857,"al-fayha.webp":5.857,"al-hazem.webp":5.857,"al-hilal.webp":5.857,"al-ittihad.webp":5.857,"al-khaleej.webp":5.857,"al-kholood.webp":5.857,"al-nassr.webp":5.857,"al-qadsiah.webp":5.857,"al-riyadh.webp":5.857,"al-shabab.webp":5.857,"al-shamal.webp":5.857,"al-taawoun.webp":5.857,"alanyaspor.webp":5.857,"alaves.webp":5.857,"amed.webp":5.857,"angers.webp":5.857,"arsenal.webp":5.857,"as-roma.webp":5.857,"aston-villa.webp":5.857,"atalanta.webp":5.857,"athletic-club.webp":5.857,"athletico-paranaense.webp":5.857,"atlanta-united.webp":5.857,"atletico-madrid.webp":5.857,"atletico-mineiro.webp":5.857,"augsburg.webp":5.857,"austin-fc.webp":5.857,"auxerre.webp":5.857,"az-alkmaar.webp":5.857,"bahia.webp":5.857,"barcelona.webp":5.857,"basaksehir.webp":5.857,"bayer-leverkusen.webp":5.857,"bayern-munich.webp":5.857,"benfica.webp":5.857,"besiktas.webp":5.857,"boca-juniors.webp":5.857,"bologna.webp":5.857,"borussia-dortmund.webp":5.857,"borussia-monchengladbach.webp":5.857,"botafogo.webp":5.857,"bournemouth.webp":5.857,"braga.webp":5.857,"bragantino.webp":5.857,"brentford.webp":5.857,"brest.webp":5.857,"brighton.webp":5.857,"cagliari.webp":5.857,"caykur-rizespor.webp":5.857,"celta-vigo.webp":5.857,"cercle-brugge.webp":5.857,"cf-montreal.webp":5.857,"chapecoense.webp":5.857,"charlotte-fc.webp":5.857,"chelsea.webp":5.857,"chicago-fire.webp":5.857,"club-brugge.webp":5.857,"colorado-rapids.webp":5.857,"columbus-crew.webp":5.857,"como.webp":5.857,"corinthians.webp":5.857,"coritiba.webp":5.857,"corum.webp":5.857,"coventry-city.webp":5.857,"cruzeiro.webp":5.857,"crystal-palace.webp":5.857,"d-c-united.webp":5.857,"deportivo-alaves.webp":5.857,"deportivo-la-coruna.webp":5.857,"diriyah-club.webp":5.857,"eintracht-frankfurt.webp":5.857,"elche-cf.webp":5.857,"elche.webp":5.857,"elversberg.webp":5.857,"erzurumspor.webp":5.857,"espanyol.webp":5.857,"everton.webp":5.857,"excelsior.webp":5.857,"eyupspor.webp":5.857,"fc-augsburg.webp":5.857,"fc-cincinnati.webp":5.857,"fc-dallas.webp":5.857,"fc-koln.webp":5.857,"fc-twente.webp":5.857,"fc-utrecht.webp":5.857,"fenerbahce.webp":5.857,"feyenoord.webp":5.857,"fiorentina.webp":5.857,"flamengo.webp":5.857,"fluminense.webp":5.857,"fortuna-sittard.webp":5.857,"freiburg.webp":5.857,"frosinone.webp":5.857,"fulham.webp":5.857,"galatasaray.webp":5.857,"gaziantep.webp":5.857,"genclerbirligi.webp":5.857,"genoa.webp":5.857,"getafe-cf.webp":5.857,"getafe.webp":5.857,"go-ahead-eagles.webp":5.857,"goztepe.webp":5.857,"gremio.webp":5.857,"hamburg.webp":5.857,"hamburger-sv.webp":5.857,"hellas-verona.webp":5.857,"hoffenheim.webp":5.857,"houston-dynamo.webp":5.857,"hull-city.webp":5.857,"inter-miami.webp":5.857,"inter-milan.webp":5.857,"inter.webp":5.857,"internacional.webp":5.857,"ipswich-town.webp":5.857,"juventus.webp":5.857,"kaa-gent.webp":5.857,"kas-mpasa.webp":5.857,"kocaelispor.webp":5.857,"konyaspor.webp":5.857,"krc-genk.webp":5.857,"kvc-westerlo.webp":5.857,"la-galaxy.webp":5.857,"lask.webp":5.857,"lazio.webp":5.857,"le-havre.webp":5.857,"le-mans.webp":5.857,"lecce.webp":5.857,"leeds-united.webp":5.857,"lens.webp":5.857,"levante-ud.webp":5.857,"levante.webp":5.857,"lille.webp":5.857,"liverpool.webp":5.857,"lommel-sk.webp":5.857,"lorient.webp":5.857,"los-angeles-fc.webp":5.857,"lyon.webp":5.857,"mainz-05.webp":5.857,"malaga-cf.webp":5.857,"malaga.webp":5.857,"manchester-city.webp":5.857,"manchester-united.webp":5.857,"marseille.webp":5.857,"metz.webp":5.857,"minnesota-united.webp":5.857,"mirassol.webp":5.857,"monaco.webp":5.857,"monza.webp":5.857,"n-e-c-nijmegen.webp":5.857,"nacional.webp":5.857,"napoli.webp":5.857,"nashville-sc.webp":5.857,"neom.webp":5.857,"new-england-revolution.webp":5.857,"new-york-city-fc.webp":5.857,"new-york-red-bulls.webp":5.857,"newcastle-united.webp":5.857,"nice.webp":5.857,"nottingham-forest.webp":5.857,"olympiacos.webp":5.857,"orlando-city-sc.webp":5.857,"osasuna.webp":5.857,"paderborn.webp":5.857,"palmeiras.webp":5.857,"panathinaikos.webp":5.857,"paris-fc.webp":5.857,"paris-saint-germain.webp":5.857,"parma.webp":5.857,"philadelphia-union.webp":5.857,"pisa.webp":5.857,"portland-timbers.webp":5.857,"porto.webp":5.857,"psv-eindhoven.webp":5.857,"psv.webp":5.857,"racing-santander.webp":5.857,"rayo-vallecano.webp":5.857,"rb-leipzig.webp":5.857,"rc-lens.webp":5.857,"real-betis.webp":5.857,"real-madrid.webp":5.857,"real-salt-lake.webp":5.857,"real-sociedad.webp":5.857,"remo.webp":5.857,"rennes.webp":5.857,"roma.webp":5.857,"rosario-central.webp":5.857,"royal-antwerp-fc.webp":5.857,"rsc-anderlecht.webp":5.857,"samsunspor.webp":5.857,"san-diego-fc.webp":5.857,"san-jose-earthquakes.webp":5.857,"santa-clara.webp":5.857,"santos.webp":5.857,"sao-paulo.webp":5.857,"sassuolo.webp":5.857,"sc-telstar.webp":5.857,"schalke-04.webp":5.857,"seattle-sounders.webp":5.857,"sevilla.webp":5.857,"sporting-cp.webp":5.857,"sporting-kansas-city.webp":5.857,"st-louis-city-sc.webp":5.857,"strasbourg.webp":5.857,"stvv.webp":5.857,"sunderland.webp":5.857,"torino.webp":5.857,"toronto-fc.webp":5.857,"tottenham-hotspur.webp":5.857,"toulouse.webp":5.857,"trabzonspor.webp":5.857,"troyes.webp":5.857,"tsg-hoffenheim.webp":5.857,"udinese.webp":5.857,"union-berlin.webp":5.857,"union-saint-gilloise.webp":5.857,"valencia-cf.webp":5.857,"valencia.webp":5.857,"vancouver-whitecaps.webp":5.857,"vasco-da-gama.webp":5.857,"venezia.webp":5.857,"vfb-stuttgart.webp":5.857,"villarreal.webp":5.857,"vitoria.webp":5.857,"werder-bremen.webp":5.857,"west-ham-united.webp":5.857,"west-ham.webp":5.857,"willem-ii.webp":5.857};
    function logoH(src){ const b = String(src).split("/").pop(); const v = SHIELD_LOGO_H[b]; return v ? ("height:" + v + "cqw") : ""; }
    const SHIELD_FLAG = { "Algeria": "dz", "Argentina": "ar", "Armenia": "am", "Austria": "at", "Belgium": "be", "Brazil": "br", "Bulgaria": "bg", "Burkina Faso": "bf", "Cameroon": "cm", "Canada": "ca", "Chile": "cl", "Colombia": "co", "Congo DR": "cd", "Croatia": "hr", "Czech Republic": "cz", "Czechia": "cz", "Côte d'Ivoire": "ci", "DR Congo": "cd", "Denmark": "dk", "Ecuador": "ec", "Egypt": "eg", "England": "eng", "France": "fr", "Georgia": "ge", "Germany": "de", "Ghana": "gh", "Greece": "gr", "Guinea": "gn", "Holland": "nl", "Hungary": "hu", "Ireland": "ie", "Israel": "il", "Italy": "it", "Ivory Coast": "ci", "Jamaica": "jm", "Japan": "jp", "Korea Republic": "kr", "Kosovo": "xk", "Liberia": "lr", "Mexico": "mx", "Morocco": "ma", "Mozambique": "mz", "Netherlands": "nl", "New Zealand": "nz", "Nigeria": "ng", "Norway": "no", "Poland": "pl", "Portugal": "pt", "Republic of Ireland": "ie", "Romania": "ro", "Russia": "ru", "Scotland": "sco", "Senegal": "sn", "Serbia": "rs", "Slovakia": "sk", "Slovenia": "si", "South Africa": "za", "Spain": "es", "Suriname": "sr", "Sweden": "se", "Switzerland": "ch", "Thailand": "th", "The Netherlands": "nl", "Turkey": "tr", "Türkiye": "tr", "Ukraine": "ua", "United States": "us", "Uruguay": "uy", "Venezuela": "ve", "Wales": "wls" , "Uzbekistan": "uz", "Mali": "ml", "Paraguay": "py", "Gambia": "gm", "Bosnia and Herzegovina": "ba", "Saudi Arabia": "sa", "Indonesia": "id", "Albania": "al", "Northern Ireland": "nir", "Australia": "au", "Montenegro": "me", "Finland": "fi", "Iceland": "is", "Gabon": "ga", "Dominican Republic": "do", "Guinea-Bissau": "gw", "North Macedonia": "mk", "Haiti": "ht", "Zambia": "zm", "Central African Republic": "cf", "Luxembourg": "lu", "Tunisia": "tn", "Iran": "ir", "Cape Verde Islands": "cv", "Togo": "tg", "Lithuania": "lt", "Angola": "ao", "Costa Rica": "cr", "Mauritania": "mr", "Estonia": "ee", "Benin": "bj", "Curaçao": "cw", "Honduras": "hn", "Panama": "pa", "Guatemala": "gt", "Iraq": "iq", "Kenya": "ke", "Malaysia": "my", "Burundi": "bi", "Niger": "ne"};
    const SHIELD_TIERS = [
      { min: 93, c1: "#fff3c9", c2: "#a9741a", line: "#ffeeb0", ink: "#f7d97a" },
      { min: 91, c1: "#d6b4ff", c2: "#4a1f7a", line: "#c79bff", ink: "#f7d97a" },
      { min: 90, c1: "#7ff0d6", c2: "#0a5c4c", line: "#6df0d0", ink: "#fff1e0" },
      { min: 85, c1: "#ffe08a", c2: "#8a5a0b", line: "#ffd97a", ink: "#302004" },
      { min: 82, c1: "#eef4fb", c2: "#6b7885", line: "#dbe6f2", ink: "#1d2429" },
      { min: 0,  c1: "#e8b183", c2: "#6b3f1e", line: "#e0a878", ink: "#2a1608" }
    ];
    /* قصّة صورة كارت الآرت على مسار الجولد والفضي: الراس تحت الحد العلوي بـ30px ومتمركزة أفقياً،
       لكل لاعب على حدة لأن صور الكروت متقاربة بدرجات مختلفة. */
    const SHIELD_ART_FIT_RAW = "Nico González|-39.74|0|180.0;Iliman Ndiaye|-42.06|-4.62|180.0;Jack Grealish|-64.94|-8.52|180.0;João Neves|-36.32|0|144.56;Leon Goretzka|-45.99|-0.12|161.9;Marcus Thuram|-48.96|-2.95|164.54;N'Golo Kanté|-46.94|-9.51|180.0;Nico Schlotterbeck|-36.73|0|158.11;Patrik Schick|-16.93|0|138.62;Phil Foden|-43.09|-0.28|180.0;Péter Gulácsi|-30.31|-0.3|160.62;Rodrygo|-37.94|-8.19|180.0;Ryan Gravenberch|-29.45|0|149.91;Scott McTominay|-40.22|0|174.47;Theo Hernández|-35.79|0|165.89;Unai Simón|-39.14|0|168.65;Youri Tielemans|-20.89|0|138.62;Alexander Sørloth|-45.19|0|155.68;Alphonso Davies|-27.93|0|134.03;Aurélien Tchouaméni|-38.46|-10.42|180.0;Bernardo Silva|-39.49|-5.5|180.0;Christian Pulisic|-26.11|0|148.81;Cody Gakpo|-45.0|0|152.17;Jordan Pickford|-28.28|0|155.68;João Cancelo|-41.03|0|180.0;Joško Gvardiol|-36.73|0|149.91;Rúben Neves|-23.36|0|137.67;Sancet|-17.73|0|141.53;Sergej Milinković-Savić|-34.18|0|148.81;Willi Orbán|-52.34|0|180.0;Wojciech Szczęsny|-41.54|-3.39|180.0;Xavi Simons|-39.47|0|159.36;Álex Baena|-30.17|0|143.53;Angelo Stiller|-24.56|0|133.15;Anthony Gordon|-40.0|-1.98|180.0;Balde|-40.0|-5.62|180.0;Benjamin White|-22.7|0|148.81;Boubacar Kamara|-44.44|0|149.91;Dejan Kulusevski|-42.82|-0.14|177.53;Dávid Hancko|-47.25|-0.42|167.26;Eberechi Eze|-46.85|0|168.65;Ferran Torres|-38.97|-1.51|180.0;Gianluca Mancini|-21.85|0|121.19;Henrikh Mkhitaryan|-37.55|0|143.53;Jarrod Bowen|-38.2|-16.14|180.0;Julian Brandt|-34.22|-67.97|175.98;Kingsley Coman|-45.81|0|167.26;Leandro Trossard|-43.64|0|151.03;Lucas Torreira|-42.9|0|165.89;Matheus Cunha|-53.37|-60.37|180.0;Matz Sels|-44.8|0|156.88;Mikel Merino|-28.94|0|143.53;Oliver Baumann|-44.64|-2.44|172.98;Piero Hincapié|-48.88|0|170.07;Sadio Mané|-39.49|-19.57|180.0;Zubimendi|-35.43|0|152.17;Álex Remiro|-26.15|0|132.28;Alessandro Buongiorno|-31.37|0|144.56;Ante Budimir|-41.8|-6.11|180.0;Aymeric Laporte|-39.8|-4.01|179.1;Brahim|-40.0|-0.4|180.0;Charles De Ketelaere|-31.59|0|149.91;Chris Wood|-44.2|-2.05|163.21;Cristian Romero|-36.73|0|137.67;David Raum|-48.11|-0.07|165.89;Dean Huijsen|-37.69|-5.18|180.0;Denis Zakaria|-21.54|0|147.72;Emre Can|-26.85|0|128.09;Ezri Konsa|-39.82|0|154.49;Fabinho|-30.95|0|155.68;Felix Nmecha|-46.62|-2.44|172.98;Kai Havertz|-42.11|0|156.88;Marc Guéhi|-32.91|0|148.81;Mason Greenwood|-29.96|0|139.57;Maximilian Mittelstädt|-42.04|0|168.65;Micky van de Ven|-36.26|0|167.26;Milos Kerkez|-44.78|-8.94|175.98;Morgan Rogers|-41.78|0|160.62;Pedro Porro|-33.86|0|143.53;Sven Botman|-42.57|-5.03|180.0;Waldemar Anton|-36.73|0|164.54;Yassine Bounou|-24.92|0|147.72;Ángel Di María|-22.38|0|143.53;Andrej Kramarić|-37.13|0|137.67;Corentin Tolisso|-19.14|0|146.65;Evan Ndicka|-30.15|-0.27|164.54;Giuliano|-38.18|0|168.65;Ivan Perišić|-35.79|0|165.89;Ivan Toney|-39.1|0|165.89;Karim Adeyemi|-42.83|-19.95|180.0;Brice Samba|-29.65|0|137.67;Deniz Undav|-23.27|0|138.62;Harry Maguire|-37.22|0|171.51;Marcel Sabitzer|-22.07|0|146.65;Leandro Paredes|-38.76|0|177.53;Dominik Szoboszlai|-43.6|0|171.51;Fermín|-41.29|0|180.0;Bryan Mbeumo|-29.85|0|160.62;Lisandro Martínez|-46.91|-6.44|161.9;Dayot Upamecano|-19.08|0|154.49;Luis Díaz|-43.39|0|179.1;Mateo Kovačić|-57.49|-10.72|180.0;James Maddison|-38.75|-13.53|175.98;Sandro Tonali|-40.79|-10.55|177.53;Éder Militão|-40.26|-5.94|180.0;Arda Güler|-39.23|-7.23|180.0;Eduardo Camavinga|-41.29|-3.12|180.0;Trent Alexander-Arnold|-37.76|0|179.1;Denzel Dumfries|-40.0|-8.72|180.0;Hugo Ekitiké|-41.54|-18.63|180.0;Jeremie Frimpong|-41.54|-15.7|180.0;Giorgi Mamardashvili|-38.97|-13.88|180.0;Frenkie de Jong|-42.06|-7.14|180.0;Gavi|-40.0|-4.27|180.0;Bremer|-66.23|-17.69|180.0;Matthijs de Ligt|-41.54|-13.94|180.0;Jurriën Timber|-27.42|-9.88|171.51;Isco|-35.37|-8.02|180.0;Diogo Costa|-43.84|0|177.53;De Gea|-38.97|-6.26|180.0;Adrien Rabiot|-26.89|-29.39|180.0;Dean Henderson|-35.63|0|180.0;Jean-Philippe Mateta|-40.77|0|180.0;Konstantinos Fortounis|-41.03|0|180.0;Remo Freuler|-39.49|0|180.0;Jonathan Burkardt|-40.26|0|180.0;Riccardo Orsolini|-41.54|0|180.0;Son Heung Min|-45.14|0|180.0;Kaoru Mitoma|-40.0|-5.26|180.0;Konrad Laimer|-35.63|0|180.0;Kim Min Jae|-37.94|0|180.0;Rodrigo De Paul|-56.71|0|180.0;Mattia Zaccagni|-46.43|0|180.0;Mikel Oyarzabal|-53.11|0|180.0;Marc-André ter Stegen|-40.26|-8.81|180.0;Antony|-28.13|0|167.26;Murillo|-41.54|-3.86|180.0;Trincão|-35.89|0|180.0;Gerard Moreno|-36.24|-3.56|172.98;Galeno|-40.26|0|180.0;Danilo Pereira|-39.74|0|180.0;Koen Casteels|-40.77|0|180.0;Mateo Retegui|-41.29|0|180.0;Mohamed Simakan|-38.2|-5.41|180.0;Yannick Carrasco|-41.03|0|180.0;Ibañez|11.0|0|73.59;Nacho Fernández|-40.51|0|180.0;Iago Aspas|-4.4|0|108.81;Vangelis Pavlidis|-40.0|0|180.0;Matthias Ginter|-37.69|0|180.0;Edmond Tapsoba|-33.31|0|180.0;Aleix García|-31.83|0|171.51;Grimaldo|-46.43|0|180.0;Morten Hjulmand|-38.97|0|180.0;Pablo Barrios|-41.8|0|180.0;Koke|-34.34|0|180.0;Robin Le Normand|-40.77|0|180.0;Amir Rrahmani|-39.49|0|180.0;Stanislav Lobotka|-50.29|0|180.0;Ivan Provedel|-46.94|0|180.0;Manuel Akanji|-43.34|0|180.0;John Stones|-48.23|0|180.0;André-Franck Zambo Anguissa|-40.26|0|180.0;Alex Meret|-35.89|0|180.0;Manuel Locatelli|-40.77|0|180.0;Mattéo Guendouzi|-18.1|0|167.26;Marco Carnesecchi|-58.0|0|180.0;Rui Silva|-39.49|0|180.0;Stefan de Vrij|-40.77|0|180.0;Vivian|-40.51|0|180.0;Mile Svilar|-41.03|0|180.0;Orkun Kökçü|-29.66|0|145.6;Dušan Vlahović|-37.19|0|160.62;Alexander Nübel|-19.19|0|139.57;Wladimiro Falcone|-28.29|0|147.72;Domenico Berardi|-34.98|0|153.32;David Neres|-26.26|0|159.36;Florian Thauvin|-29.91|0|159.36;Morgan Gibbs-White|-21.97|0|143.53;Kalidou Koulibaly|-38.97|0|180.0;Hakan Çalhanoğlu|-33.09|0|159.36;Federico Dimarco|-39.49|0|160.62;Giovanni Di Lorenzo|-18.47|0|133.15;Khéphren Thuram|-43.0|0|168.65;Marcos Llorente|-28.87|0|161.9;Tijjani Reijnders|-32.5|0|164.54;Kamil Grabara|-37.75|-0.72|177.53;Romelu Lukaku|-40.29|0|177.53;Dominik Livaković|-41.8|-5.35|180.0;Xavi Espart|-39.23|-4.65|180.0;Andreas Christensen|-41.8|0|180.0;Gerard Martín|-40.26|-4.59|180.0;Eric García|-41.29|-2.71|180.0;Brian Fariñas|-39.49|-6.38|180.0;Marc Bernal|-39.23|-1.95|180.0;Gabriel Jesus|-39.49|-4.97|180.0;Roony Bardghji|-41.03|-5.09|180.0;Jesse Bisiwu|-40.51|-17.87|180.0;Hamza Abdelkarim|-41.03|-5.97|180.0;Ronald Araújo|-48.23|-4.68|180.0;Álvaro Valles|-35.26|0|171.51;Diego Conde|-39.74|-1.83|180.0;Héctor Bellerín|-40.0|-8.72|180.0;Diego Llorente|-38.97|-2.16|180.0;Natan|-38.71|-2.01|180.0;Marc Bartra|-38.71|-5.88|180.0;Fran García|-39.74|-12.68|180.0;Ángel Ortiz|-41.29|-15.08|180.0;Valentín Gómez|-36.24|0|174.47;Junior Firpo|-38.97|-8.02|180.0;Facundo Bernal|-40.77|-1.31|180.0;Pablo Fornals|-39.49|-6.9|180.0;Iker Losada|-40.26|-0.08|180.0;Álvaro Fidalgo|-40.0|-8.9|180.0;Nelson Deossa|-39.78|-1.87|177.53;Marc Roca|-31.43|-1.87|168.65;Cucho Hernández|-39.49|-3.92|180.0;Abde Ezzalzouli|-42.06|-17.34|180.0;Rodrigo Riquelme|-41.54|-8.37|180.0;Troy Parrott|-41.03|-5.26|180.0;Aitor Ruibal|-40.0|-2.33|180.0;Lee Kang-in|-38.71|-14.67|180.0;Jonathan David|-46.43|-14.09|180.0;Marc Pubill|-39.74|-3.94|180.0;Jon Aramburu|-40.77|-6.93|180.0;Igor Zubeldia|-39.74|-5.47|180.0;Jon Gorrotxategi|-40.51|-4.62|180.0;Mamadou Sarr|-38.75|-14.1|175.98;Héctor Fort|-43.34|-4.12|180.0;Orri Óskarsson|-28.43|-11.57|180.0;Ander Barrenetxea|-36.73|0|164.54;Kike Salas|-39.27|0|177.53;José Ángel Carmona|-30.77|0|160.62;Peque Fernández|-40.29|0|177.53;Giorgi Kochorashvili|-38.75|0|175.98;Isaac Romero|-33.36|0|168.65;Fábio Cardoso|-32.0|-0.07|165.89;Jon Guridi|-41.8|0|180.0;Lucien Agoumé|-37.94|-30.53|180.0;Youssouf Fofana|-48.23|0|180.0;Mohamed El Shenawy|-40.51|-7.73|180.0;Luis Suárez|-37.74|0|175.98;Marc Casadó|-47.71|-3.39|180.0;Ansu Fati|-39.74|0|180.0;Emam Ashour|-38.76|0|177.53;Zizo|-35.28|0|170.07;Hussein El Shahat|-40.77|-2.01|180.0;Trézéguet|-39.23|0|180.0;Mostafa Mohamed|-39.8|0|179.1;Thomas Müller|-40.26|0|180.0;Riyad Mahrez|-42.57|-1.57|180.0;Dani Carvajal|-38.71|0|180.0;Casemiro|-37.75|0|177.53;Iñaki Williams|-26.11|-40.08|180.0;Yuri Berchiche|-39.23|0|180.0;Berenguer|-40.77|-0.13|180.0;Guruzeta|-34.31|0|170.07;Robert Navarro|-34.31|-4.46|170.07;Hugo Rincón|-36.73|0|177.53;Peio Canales|-33.42|0|165.89;Maroan|-41.03|-1.75|180.0;Álex Padilla|-37.75|0|177.53;Johaneko|-6.69|0|113.06;Guido Rodríguez|-40.26|-4.24|180.0;Stole Dimitrievski|-39.74|-73.35|180.0;Umar Sadiq|-41.03|-8.19|180.0;Moleiro|-35.74|0|174.47;Nicolas Pépé|-50.8|-13.7|180.0;Carlos Romero|-43.34|0|180.0;Pape Gueye|20.94|-97.85|180.0;Ayoze|-39.23|-13.15|180.0;Sergi Cardona|-43.86|-10.16|180.0;Santi Comesaña|-37.69|0|180.0;Georges Mikautadze|-38.2|0|180.0;Juan Foyth|-44.92|-12.18|179.1;Renato Veiga|-42.06|-20.15|180.0;Santiago Mouriño|-1.5|0|105.41;Luiz Júnior|-42.06|0|180.0;Tajon Buchanan|-46.43|-22.18|180.0;Logan Costa|-68.8|-129.71|180.0;Ilias Akhomach|-38.26|-2.45|177.53;Pau Navarro|-42.31|0|180.0;Alex Freeman|-5.17|0|109.4;Tani Oluwaseyi|-12.59|-26.38|111.2;David Soria|-40.0|-6.49|180.0;Martín Satriano|-41.03|0|180.0;Dakonam Djené|-40.26|-11.45|180.0;Zaid Romero|-34.34|-0.16|180.0;Borja Mayoral|-42.31|0|180.0;Orel Mangala|-41.8|-9.87|180.0;Terrats|-40.77|-12.5|180.0;Kiko Femenía|-41.85|-4.6|179.1;Davinchi|-40.26|-8.05|180.0;Álvaro García|-31.69|0|160.62;Andrei Rațiu|-39.23|-14.44|180.0;Augusto Batalla|-40.26|0|180.0;Florian Lejeune|-40.83|0|179.1;Pathé Ciss|34.83|-136.01|180.0;Luiz Felipe|-38.97|-2.22|180.0;Iván Balliu|-40.77|-6.64|180.0;Sergio Camello|-40.0|-3.33|180.0;Giorgi Tsitaishvili|-38.71|-3.77|180.0;Borja Iglesias|-39.74|-0.31|180.0;Ilaix Moriba|-10.42|0|121.19;Carl Starfelt|-35.75|0|172.98;Javi Rueda|-41.03|-7.67|180.0;Javi Rodríguez|-40.0|-5.03|180.0;Ferran Jutglà|-33.39|0|167.26;Elliot Anderson|-52.86|-11.42|180.0;Jérémy Doku|-39.49|-8.08|180.0;Nico O'Reilly|-39.49|-14.76|180.0;Matheus Nunes|-40.26|-6.47|180.0;Abdukodir Khusanov|-40.26|-6.82|180.0;Gerónimo Rulli|-42.83|-8.22|180.0;Rico Lewis|-42.31|-7.11|180.0;Vitor Reis|-41.03|-3.04|180.0;Marcus Bettinelli|-40.77|-1.01|180.0;Igor Thiago|-17.46|0|132.28;Mamadou Sangaré|-6.55|0|111.2;Michael Kayode|-41.54|-12.59|180.0;Caoimhín Kelleher|-42.83|-8.11|180.0;Mathias Jensen|-39.74|-12.5|180.0;Mikkel Damsgaard|-42.57|-11.95|180.0;Dango Ouattara|-9.68|0|118.35;Kevin Schade|-43.6|-0.57|180.0;Nathan Collins|-40.51|-9.84|180.0;Vitaly Janelt|-42.06|-2.68|180.0;Sepp van den Berg|-42.31|-4.0|180.0;Keane Lewis-Potter|-41.03|-12.71|180.0;Kristoffer Ajer|-41.8|-11.62|180.0;Rico Henry|-16.22|0|130.57;Jaidon Anthony|-40.51|-32.4|180.0;Callum Wilson|-39.23|-4.47|180.0;Aaron Hickey|-42.36|0|179.1;Fábio Carvalho|-39.74|-10.63|180.0;Antoni Milambo|-40.77|-11.57|180.0;Josh Dasilva|-14.33|0|126.49;Hákon Valdimarsson|-41.8|-4.65|180.0;Jannik Schuster|-42.06|-4.27|180.0;Kaye Furo|-39.49|-14.76|180.0;Kim Ji Soo|-40.51|-2.22|180.0;Benjamin Fredrick|-40.0|-6.49|180.0;Alex Scott|-40.77|-11.92|180.0;Adrien Truffert|-43.34|-6.35|180.0;Eli Junior Kroupi|-41.8|-4.53|180.0;Marcus Tavernier|-43.34|-1.83|180.0;Tyler Adams|-41.29|-14.79|180.0;Đorđe Petrović|-40.77|0|180.0;Justin Kluivert|-42.31|-8.17|180.0;Bafodé Diakité|-39.74|-10.45|180.0;Ryan Christie|-39.74|-11.33|180.0;Lewis Cook|-42.57|-1.92|180.0;James Hill|-40.51|-2.39|180.0;Amine Adli|-40.51|-3.56|180.0;António Silva|-40.77|-6.99|180.0;Juanlu Sánchez|-40.51|-10.72|180.0;David Brooks|-40.26|-5.82|180.0;Álvaro Rodríguez|-38.97|-5.26|180.0;Julián Araujo|-39.74|-6.29|180.0;Alex Tóth|-40.77|-11.86|180.0;Ben Gannon-Doak|-42.31|-11.21|180.0;Fraser Forster|-41.8|-12.85|180.0;Max Aarons|-42.57|-14.64|180.0;Julio Soler|-41.8|-15.43|180.0;Daniel Jebbison|-40.77|-6.23|180.0;Antonee Robinson|-23.03|0|149.91;Alex Iwobi|-41.54|-6.73|180.0;Bernd Leno|-42.31|-11.68|180.0;Sander Berge|-42.83|-7.4|180.0;Joachim Andersen|-42.31|-16.31|180.0;Kenny Tete|-41.29|-0.31|180.0;Calvin Bassey|-41.03|-18.04|180.0;Ryan Sessegnon|-40.0|-17.16|180.0;Emile Smith Rowe|-39.74|-7.52|180.0;Rodrigo Muniz|-38.97|-6.44|180.0;Oscar Bobb|-4.28|0|103.26;Jorge Cuenca|-42.83|-3.36|180.0;Timothy Castagne|-37.69|-5.59|180.0;Josh King|-40.51|-8.37|180.0;Tom Cairney|-39.49|-15.05|180.0;Shea Charles|-41.03|-6.38|180.0;Benjamin Lecomte|-41.54|-5.62|180.0;Harrison Reed|-39.49|-11.54|180.0;César Palacios|-41.03|-15.52|180.0;Jonah Kusi-Asare|-41.29|-8.46|180.0;Daizen Maeda|-39.74|-7.99|180.0;Saša Lukić|-40.51|-8.55|180.0;Kjell Scherpen|-42.06|-5.32|180.0;Jaden Philogene|-39.23|-14.32|180.0;Leif Davis|-42.57|-2.8|180.0;Abdul Fatawu|-40.26|-9.75|180.0;Jack Clarke|-38.97|-4.21|180.0;Dara O'Shea|-42.83|-3.18|180.0;Issa Diop|-40.26|-6.29|180.0;Emersonn|-4.71|0|103.79;Jacob Greaves|-42.06|-9.6|180.0;Cédric Kipré|-38.97|-9.95|180.0;Marcelino Núñez|-40.77|-7.87|180.0;Christian Walton|-40.51|-9.48|180.0;Darnell Furlong|-42.57|-15.46|180.0;Abdoul Ouattara|-40.0|-12.42|180.0;Jack Taylor|-41.03|0|180.0;Anis Mehmeti|-42.31|-8.46|180.0;Kasey McAteer|-40.51|-9.72|180.0;Alex Palmer|-40.26|-6.99|180.0;Chuba Akpom|-15.0|0|128.91;Sindre Walle Egeli|-40.0|-20.15|180.0;Ousmane Diomande|-41.03|-1.22|180.0;Neco Williams|-40.0|-10.07|180.0;Ola Aina|-10.73|0|119.75;Xaver Schlager|-41.8|-10.28|180.0;Nicolás Domínguez|-39.23|-0.19|180.0;Ibrahim Sangaré|-40.0|-16.93|180.0;Callum Hudson-Odoi|-41.29|-9.87|180.0;Arnaud Kalimuendo|-39.23|-6.76|180.0;Dan Ndoye|-1.24|0|100.19;Igor Jesus|-39.78|-9.97|177.53;Nicolò Savona|-41.03|-10.19|180.0;Ryan Yates|-41.54|-11.59|180.0;Jair Cunha|-41.29|-0.66|180.0;Luca Netz|-38.97|-7.84|180.0;James McAtee|-40.0|-7.26|180.0;John Victor|-40.26|-6.29|180.0;Steven Benda|-41.03|-2.33|180.0;Harry Wilson|-38.97|-6.67|180.0;Anton Stach|-41.03|-19.74|180.0;Ethan Ampadu|-41.29|-5.82|180.0;James Trafford|-39.23|-12.97|180.0;Dominic Calvert-Lewin|-42.83|-2.66|180.0;Gabriel Gudmundsson|-42.57|-2.22|180.0;Noah Okafor|-42.31|-10.74|180.0;Jaka Bijol|-42.31|-11.57|180.0;Joe Rodon|-40.26|-14.09|180.0;Ao Tanaka|-40.51|-13.18|180.0;Brenden Aaronson|-41.54|-13.41|180.0;Jayden Bogle|-40.51|-13.94|180.0;James Justin|-13.03|0|125.7;Sean Longstaff|-40.51|-5.03|180.0;Lukas Nmecha|-40.26|-8.34|180.0;Daniel James|-42.57|-8.31|180.0;Ilia Gruev|-41.54|-5.26|180.0;Tarik Muharemović|-44.11|-13.76|180.0;Jayden Lienou|-41.54|-15.87|180.0;Konstantinos Tzolakis|-39.23|-6.23|180.0;Hidemasa Morita|-42.31|-6.99|180.0;Nobel Mendy|-39.49|-14.99|180.0;Oli McBurnie|-41.03|-8.6|180.0;Elliot Stroud|-40.51|-6.55|180.0;Joe Gelhardt|-41.29|-10.74|180.0;Mohamed Belloumi|-43.09|-12.71|180.0;Ryan Giles|-45.66|-10.66|180.0;Regan Slater|-39.23|-18.83|180.0;Paddy McNair|-43.09|-9.13|180.0;Matt Targett|-41.29|-9.45|180.0;John Egan|-44.37|-8.58|180.0;Matt Crooks|-42.83|-6.41|180.0;Lucas Gourna-Douath|-40.0|-13.59|180.0;Óscar Zambrano|-39.23|-8.34|180.0;Lewie Coyle|-43.09|-2.39|180.0;Semi Ajayi|-40.77|-5.35|180.0;Abdülkadir Ömür|-40.0|-3.09|180.0;Jens Hjertø-Dahl|-41.54|-7.84|180.0;Kieran Dowell|-43.34|-14.09|180.0;Lucas Herrington|-43.09|-15.81|180.0;Carl Rushworth|-42.31|-18.95|180.0;Matt Grimes|-40.77|-6.35|180.0;Frank Onyeka|-40.77|-7.23|180.0;Jack Rudoni|-42.06|-10.89|180.0;Milan van Ewijk|-40.77|-13.73|180.0;Ephron Mason-Clark|-41.8|-10.86|180.0;Tatsuhiro Sakamoto|-39.23|-14.91|180.0;Bobby Thomas|-41.29|-6.29|180.0;Aurèle Amenda|-41.54|-4.27|180.0;Victor Torp|-43.34|-16.78|180.0;Brandon Thomas-Asante|-39.74|-21.59|180.0;Jay Dasilva|-6.71|0|111.81;Loum Tchaouna|-41.8|-17.49|180.0;Kaine Kesler-Hayden|-41.54|-9.07|180.0;Ellis Simms|-41.54|-13.88|180.0;Joel Latibeaudiere|-7.02|0|113.06;Adam Wharton|-39.74|-6.35|180.0;Ismaïla Sarr|-39.23|-8.63|180.0;Chris Richards|-40.51|-26.31|180.0;Daichi Kamada|-40.26|-17.78|180.0;Tyrick Mitchell|-19.19|0|139.57;Yeremy Pino|-39.49|-4.27|180.0;Anan Khalaili|-41.29|-0.84|180.0;Walter Benítez|-12.97|0|124.16;Evann Guessand|-40.0|-7.55|180.0;Jørgen Strand Larsen|-40.51|-7.84|180.0;Will Hughes|-40.77|-12.5|180.0;Jefferson Lerma|-7.99|0|115.65;Dwight McNeil|-40.26|-8.05|180.0;Cheick Doucouré|-39.49|-5.09|180.0;Takehiro Tomiyasu|-39.49|-12.71|180.0;Jaydee Canvot|-40.77|-24.81|180.0;Eddie Nketiah|-41.54|-13.24|180.0;Chadi Riad|-39.74|-9.51|180.0;Kiernan Dewsbury-Hall|-42.31|-12.39|180.0;James Tarkowski|-41.54|-13.53|180.0;Christian Nørgaard|-42.57|-18.04|180.0;Jarrad Branthwaite|-39.49|-9.25|180.0;Hayden Hackney|-39.49|-11.77|180.0;Vitaliy Mykolenko|-42.06|-3.8|180.0;Jake O'Brien|-42.57|-5.38|180.0;Thierno Barry|5.0|-111.28|180.0;Michael Keane|-40.51|-5.5|180.0;Merlin Röhl|-40.51|-17.87|180.0;Tyler Dibling|-38.2|-19.54|180.0;Harrison Armstrong|-41.54|-12.06|180.0;Mark Travers|-42.57|0|180.0;Tyrique George|-40.0|-17.22|180.0;Tom King|-41.54|-4.44|180.0;Robin Roefs|-41.03|-12.47|180.0;Nordi Mukiele|-39.23|-9.63|180.0;Omar Alderete|-38.46|-9.02|180.0;Noah Sadiki|-41.8|-2.42|180.0;Enzo Le Fée|-41.29|-3.3|180.0;Thomas Meunier|-41.03|-10.83|180.0;Trai Hume|-42.06|-3.09|180.0;Brian Brobbey|-42.57|-5.73|180.0;Habib Diarra|-11.2|-130.3|180.0;Chemsdine Talbi|-41.8|-11.68|180.0;Wilson Isidor|-40.77|-4.59|180.0;Chris Rigg|-42.57|-8.37|180.0;Luke O'Nien|-40.77|-11.15|180.0;Nilson Angulo|-39.49|-25.31|180.0;Alan Browne|-40.0|-9.25|180.0;Jocelin Ta Bi|-41.54|-9.66|180.0;Lewis Hall|-38.97|-12.88|180.0;Tino Livramento|-39.49|-7.14|180.0;Malick Thiaw|-40.77|-5.59|180.0;Joelinton|-40.77|-15.61|180.0;Harvey Barnes|-42.57|-10.89|180.0;Yoane Wissa|-40.77|-19.24|180.0;Anthony Elanga|-17.07|0|134.92;Dan Burn|-38.46|-8.96|180.0;Jacob Ramsey|-41.03|-4.97|180.0;Nick Pope|-42.57|-10.13|180.0;Bazoumana Touré|-40.26|-4.41|180.0;Lewis Miley|-41.03|-8.14|180.0;Lukáš Horníček|-7.66|0|111.81;Amar Dedić|-41.54|-11.3|180.0;Joe Willock|-39.49|-9.37|180.0;William Osula|-39.74|-11.86|180.0;Sean Steur|-42.57|-11.13|180.0;Aladji Bamba|-17.2|0|136.74;Ewen Jaouen|-43.09|-2.1|180.0;John McGinn|-41.03|-4.21|180.0;Matty Cash|-40.26|-3.48|180.0;Pau Torres|-40.32|0|179.1;Johan Manzambi|-43.86|-6.17|180.0;Emiliano Buendía|-40.51|-2.98|180.0;Ian Maatsen|-43.6|-9.02|180.0;Matteo Ruggeri|-40.0|-4.38|180.0;João Gomes|-41.03|-8.37|180.0;Aaron Wan-Bissaka|-42.06|0|180.0;Marco Bizot|-43.09|-7.14|180.0;Ross Barkley|-42.31|-8.28|180.0;Alejandro Garnacho|-41.03|-12.42|180.0;Tammy Abraham|-41.29|-8.99|180.0;Victor Lindelöf|-42.83|-13.27|180.0;Tyrone Mings|-49.26|-8.66|180.0;Zion Suzuki|-39.49|-19.16|180.0;Lamare Bogarde|-12.55|0|122.66;Alysson|-42.06|-5.97|180.0;Modou Kéba Cissé|-39.49|-26.01|180.0;George Hemmings|-42.06|-8.96|180.0;Brian Madjo|-40.51|-13.76|180.0;Bart Verbruggen|-41.54|-10.6|180.0;Luka Vušković|-43.09|-7.84|180.0;Ferdi Kadıoğlu|-40.51|-15.35|180.0;Yankuba Minteh|-38.97|-12.71|180.0;Yasin Ayari|-40.0|-13.0|180.0;Mats Wieffer|-41.54|-10.3|180.0;Pascal Groß|-41.03|-13.35|180.0;Maxim De Cuyper|-40.26|-15.2|180.0;Diego Gómez|-41.29|-7.34|180.0;Olivier Boscagli|-41.8|-10.33|180.0;Georginio Rutter|-39.49|-14.47|180.0;Matt O'Riley|-42.06|-15.7|180.0;Lewis Dunk|-41.54|-2.39|180.0;Pascal Struijk|-41.29|-12.15|180.0;Evan Ferguson|-39.49|-11.95|180.0;Jason Steele|-44.37|-5.12|180.0;Ibrahim Osman|-41.29|-18.36|180.0;Malick Yalcouyé|-38.71|-1.01|180.0;Mark O'Mahony|-42.06|-15.7|180.0;Tom McGill|-40.0|-5.91|180.0;Riccardo Calafiori|-41.54|-6.2|180.0;Christos Tzolis|-41.8|-7.52|180.0;Noni Madueke|-40.77|0|180.0;Kepa|-41.03|-1.16|180.0;Myles Lewis-Skelly|-39.23|-5.7|180.0;Cristhian Mosquera|-39.23|0|180.0;Illan Meslier|-40.77|-11.68|180.0;João Pedro|-39.49|0|180.0;Maxence Lacroix|-40.26|0|180.0;Pedro Neto|4.5|0|87.99;Levi Colwill|-41.03|-5.91|180.0;Danny Welbeck|-13.61|0|126.49;Pep Chavarría|-41.03|-5.38|180.0;Malo Gusto|-40.0|-2.27|180.0;Valentín Barco|-41.8|-13.68|180.0;Wesley Fofana|-39.74|-8.11|180.0;Marco Palestra|-38.71|-46.15|180.0;Jordan Henderson|-42.06|-5.32|180.0;Mike Penders|-41.29|-11.04|180.0;Jorrel Hato|-40.51|-6.55|180.0;Roméo Lavia|-40.0|-13.7|180.0;Emanuel Emegha|0.71|0|96.37;Jamie Gittens|-40.0|-10.77|180.0;Geovany Quenda|-14.64|0|128.91;Josh Acheampong|-40.26|-5.12|180.0;Aarón Anselmino|-42.06|-6.26|180.0;Gabriel Slonina|-37.43|-5.38|180.0;Teddy Sharman-Lowe|-43.86|-13.38|180.0;Federico Chiesa|-41.29|-6.23|180.0;Ronald Araújo|-48.23|-4.68|180.0;Conor Bradley|-41.29|-8.87|180.0;Víctor Muñoz|-40.51|-6.73|180.0;Joe Gomez|-41.03|-11.42|180.0;Wataru Endo|-41.8|-15.14|180.0;Jérémy Jacquet|-38.97|-9.07|180.0;Kostas Tsimikas|-38.2|-2.07|180.0;Rio Ngumoha|-38.97|-9.25|180.0;Freddie Woodman|-44.11|-5.85|180.0;Giovanni Leoni|-42.31|-3.24|180.0;Lewis Koumas|-39.49|-13.88|180.0;James McConnell|-49.77|-11.3|180.0;Trey Nyoni|-40.26|-16.61|180.0;Harvey Davies|-39.49|-6.2|180.0;Senne Lammens|-41.54|-19.86|180.0;Marcus Rashford|-39.27|-34.25|177.53;Benjamin Šeško|-40.51|-6.61|180.0;Kobbie Mainoo|-41.54|-8.6|180.0;Andrey Santos|-46.69|-17.1|180.0;Noussair Mazraoui|-49.0|0|180.0;Luke Shaw|-40.51|-6.9|180.0;Amad|-41.54|-18.16|180.0;Patrick Dorgu|-41.29|-6.58|180.0;Diogo Dalot|-42.06|-4.33|180.0;Mason Mount|-40.26|-5.64|180.0;Leny Yoro|-23.75|0|146.65;Manuel Ugarte|-40.0|-5.32|180.0;Joshua Zirkzee|-41.03|-18.57|180.0;Karl Darlow|-40.51|-10.77|180.0;Ayden Heaven|-42.31|-17.13|180.0;Harry Amass|-46.88|0|177.53;Tom Heaton|-40.51|-14.76|180.0;Tyler Fletcher|-46.69|-13.06|180.0;Shea Lacey|-42.31|-11.27|180.0;Jack Fletcher|-37.94|-11.48|180.0;Marcos Senesi|-39.23|-8.52|180.0;Mohammed Kudus|-36.14|-25.69|180.0;Jan Paul van Hecke|-42.57|-7.67|180.0;Mateus Fernandes|-40.51|-10.83|180.0;Andrew Robertson|-41.03|-5.56|180.0;Destiny Udogie|-37.94|-3.09|180.0;Rodrigo Bentancur|-41.8|-7.4|180.0;Dominic Solanke|-38.71|-12.44|180.0;Conor Gallagher|-41.03|-9.19|180.0;Lucas Bergvall|-43.34|-5.82|180.0;Richarlison|-41.8|-9.98|180.0;Mathys Tel|-39.23|-10.63|180.0;Wilson Odobert|-8.99|0|116.98;Martin Dúbravka|-38.97|-10.95|180.0;Antonín Kinský|-43.09|-12.65|180.0;Archie Gray|-41.29|-11.04|180.0;Ben Davies|-42.31|-1.6|180.0;Brandon Austin|-41.8|-11.27|180.0;Alfonso Herrero|-32.91|0|167.26;Adrián Niño|-40.51|-6.96|180.0;Haitam Abaida|-33.39|0|167.26;Toni Martínez|-38.97|0|180.0;Lucas Boyé|-40.26|-0.66|180.0;Denis Suárez|-36.24|0|174.47;Ángel Pérez|-40.0|-4.97|180.0;Hugo Novoa|-40.51|-3.92|180.0;Facundo Buonanotte|-40.26|-5.47|180.0;Gonzalo Villar|-38.71|-1.37|180.0;Fer Niño|-39.49|0|180.0;Lucas Cepeda|-31.56|0|164.54;Buba Sangaré|-40.26|-13.27|180.0;Quilindschy Hartman|-40.77|-8.93|180.0;Omar El Hilali|-42.06|-4.68|180.0;Tyrhys Dolan|-39.74|-0.31|180.0;Gabriel Moscardo|-40.0|-1.16|180.0;Marcos Fernández|-41.54|-2.68|180.0;Thiago Fernández|-40.51|0|180.0;Mario Gila|-37.71|-0.94|171.51;Alexis Saelemaekers|-41.03|0|180.0;Gonçalo Ramos|-46.43|-3.65|180.0;Fikayo Tomori|-42.83|-0.25|180.0;Matteo Gabbia|-44.11|-2.86|180.0;Ruben Loftus-Cheek|-47.71|0|180.0;Diego Moreira|-41.54|-5.97|180.0;Pervis Estupiñán|-42.83|0|180.0;Strahinja Pavlović|-46.94|-3.24|180.0;Samuel Chukwueze|-46.17|-23.2|180.0;Ardon Jashari|-40.69|-3.0|172.98;Pietro Terracciano|-48.3|0|175.98;Koni De Winter|-44.89|-3.53|180.0;Davide Bartesaghi|-46.43|-3.77|180.0;Yunus Musah|-48.49|-8.87|180.0;Filippo Terracciano|-42.06|0|180.0;Sankhoun Diawara|-42.83|-6.47|180.0;Alphadjo Cissè|-7.33|0|114.34;Francesco Camarda|-39.12|0|167.26;Christian Comotto|-38.71|-7.17|180.0;Lorenzo Torriani|-43.86|-7.11|180.0;Kenan Yıldız|-46.43|-8.99|180.0;Pierre Kalulu|-50.29|0|180.0;Weston McKennie|-43.09|-9.72|180.0;Andrea Cambiaso|-44.11|0|180.0;Guglielmo Vicario|-49.77|-6.38|180.0;Francisco Conceição|-37.7|0|168.65;Zeki Çelik|-44.63|-1.45|180.0;Federico Gatti|-41.29|-5.64|180.0;Teun Koopmeiners|-43.34|-5.41|180.0;Douglas Luiz|-42.31|-12.03|180.0;Jérémie Boga|-42.83|0|180.0;Edon Zhegrova|-42.57|0|180.0;Lloyd Kelly|-41.54|-0.28|180.0;Randal Kolo Muani|-44.89|-0.96|180.0;Arkadiusz Milik|-37.21|-2.06|167.26;Daniele Rugani|-44.11|-7.43|180.0;Kerim Alajbegović|-44.89|-15.02|180.0;Carlo Pinsoglio|-43.21|0|174.47;Jeff Ekhator|-48.4|-3.61|177.53;Leonardo Spinazzola|-45.91|0|180.0;Vanja Milinković-Savić|-41.29|-6.64|180.0;Matteo Politano|-46.69|0|180.0;Noa Lang|-39.23|-6.35|180.0;Rasmus Højlund|-41.54|-1.81|180.0;Mathías Olivera|-48.23|-4.85|180.0;Benoît Badiashile|-47.71|-13.76|180.0;Rafa Marín|-39.23|-4.36|180.0;Billy Gilmour|-36.28|0|160.62;Lorenzo Lucca|-38.63|0|165.89;Alisson Santos|-36.14|-1.37|180.0;Giovane|-41.3|0|177.53;Antonio Vergara|-36.66|-17.95|180.0;Costantino Favasuli|-41.8|-4.53|180.0;Donyell Malen|-40.0|-2.33|180.0;Bryan Cristante|-41.03|0|180.0;Mario Hermoso|-53.37|-6.44|180.0;Matías Soulé|-36.26|0|164.54;Lorenzo Pellegrini|-34.84|0|165.89;Nahuel Molina|-48.49|0|180.0;Santiago Castro|-46.69|-0.93|180.0;Rodrigo Mora|-41.54|-11.89|180.0;Konstantinos Koulierakis|-51.57|-1.31|180.0;Devyne Rensch|0.55|0|94.57;Niccolò Pisilli|-40.32|-1.1|179.1;Pierluigi Gollini|-43.09|-8.96|180.0;Daniele Ghilardi|-43.09|-11.77|180.0;Antonio Arena|-40.51|-13.18|180.0;Davide Frattesi|-43.77|0|175.98;Danilho Doekhi|-43.9|-1.1|179.1;Kenneth Taylor|-44.37|-6.05|180.0;Nuno Tavares|-52.09|-6.76|180.0;Gustav Isaksen|-49.51|-8.4|180.0;Josip Šutalo|-39.7|0|172.98;Fisayo Dele-Bashiru|-43.0|0|168.65;Matteo Cancellieri|-45.14|-5.2|180.0;Tijjani Noslin|-42.83|-22.88|180.0;Christos Mandas|-42.83|-6.7|180.0;Oliver Provstgaard|-40.26|-5.59|180.0;Reda Belahyane|-46.94|-6.11|180.0;Piotr Zieliński|-44.63|-7.08|180.0;Carlos Augusto|-42.06|-1.28|180.0;Curtis Jones|-45.66|-11.59|180.0;Benjamin Pavard|-50.03|-8.22|180.0;Djed Spence|-42.62|0|171.51;Luis Henrique|-41.03|-6.96|180.0;Andy Diouf|-48.49|-5.7|180.0;Aleksandar Stanković|-43.34|-17.43|180.0;Josep Martínez|-42.06|-5.85|180.0;Raffaele Di Gennaro|-45.91|-11.45|180.0;Taty Castellanos|-36.4|0|180.0;Konstantinos Mavropanos|-41.03|-3.97|180.0;Kyle Walker-Peters|-40.77|-5.0|180.0;Jean-Clair Todibo|-39.23|-12.74|180.0;Tomáš Souček|-40.51|-5.85|180.0;Alphonse Areola|-41.03|-10.66|180.0;Mads Hermansen|-35.37|-10.72|180.0;Maximilian Kilman|-40.77|-4.3|180.0;Soungoutou Magassa|-18.72|0|146.65;Lewis Orford|-41.03|-8.19|180.0;Davide Zappacosta|-44.85|0|177.53;Mario Pašalić|-44.89|-3.53|180.0;Giorgio Scalvini|-44.63|-12.71|180.0;Raoul Bellanova|-49.26|-7.67|180.0;Nicola Zalewski|-41.8|-7.17|180.0;Sead Kolašinac|-41.22|0|174.47;Lazar Samardžić|-46.17|-6.61|180.0;Giacomo Raspadori|-41.03|-5.79|180.0;Gianluca Scamacca|-44.78|-2.64|175.98;Eljif Elmas|-38.76|-1.87|177.53;Nikola Krstović|-43.6|-3.04|180.0;Kamaldeen Sulemana|-29.2|-6.26|180.0;Álex Jiménez|-40.22|-0.55|174.47;Franco Mastantuono|-48.49|-10.45|180.0;Arthur Atta|-41.29|-4.59|180.0;Nicolò Fagioli|-38.26|-2.45|177.53;Radu Drăgușin|-32.18|-20.21|159.36;Cher Ndour|-43.86|-1.48|180.0;Mateo Pellegrino|-33.42|0|165.89;Víctor Valdepeñas|-45.66|-11.71|180.0;Artem Dovbyk|-42.72|0|174.47;Lewis Ferguson|-37.69|0|167.26;Juan Miranda|-44.63|-6.26|180.0;Nicolò Cambiaghi|-39.75|0|175.98;Federico Bernardeschi|-45.14|0|180.0;Torbjørn Heggem|-45.91|-12.15|180.0;Tommaso Pobega|-43.09|-2.86|180.0;Massimo Pessina|-48.23|-7.67|180.0;Nikola Vlašić|-46.43|-3.53|180.0;Duván Zapata|-31.71|0|175.98;Ché Adams|-43.86|-2.48|180.0;Giovanni Simeone|-46.17|0|180.0;Cesare Casadei|-45.4|0|180.0;Zakaria Aboukhlal|-47.71|-10.25|180.0;Gvidas Gineitis|-41.8|-7.75|180.0;Kian Fitz-Jim|-43.34|0|180.0;Pietro Pellegri|-33.44|0|164.54;Alessio Cacciamani|-35.79|0|165.89;Oumar Solet|-44.11|-3.92|180.0;Nicolò Zaniolo|-40.51|-2.86|180.0;Mërgim Vojvoda|-46.17|-4.09|180.0;Maduka Okoye|-51.31|-9.95|180.0;Keinan Davis|-44.11|-11.89|180.0;Jesper Karlström|-48.49|-7.58|180.0;Giorgi Chakvetadze|-49.0|-3.65|180.0;Lennon Miller|-48.23|-6.44|180.0;James Abankwah|-47.2|-9.48|180.0;Nico Paz|-40.51|-13.29|180.0;Luis Milla|-40.0|-4.97|180.0;Trevoh Chalobah|-39.74|-3.18|180.0;Martin Baturina|-38.97|-20.09|180.0;Jean Butez|-45.86|-9.97|177.53;Lucas Da Cunha|-45.91|0|180.0;Maxence Caqueret|-45.43|0|179.1;Máximo Perrone|-42.57|-15.35|180.0;Yan Couto|-46.17|-8.84|180.0;Assane Diao|-45.91|-11.51|180.0;Marc-Oliver Kempf|-41.68|0|172.98;Jesús Rodríguez|-47.46|-9.28|180.0;Jacobo Ramón|-42.57|-7.61|180.0;Álex Valle|-40.77|-6.82|180.0;Ivan Smolčić|-44.37|-6.0|180.0;Alberto Dossena|-43.6|-3.51|180.0;Edoardo Goldaniga|-41.8|-0.08|180.0;Jayden Addai|-45.4|-18.6|180.0;Mattia Liberali|-47.97|-11.86|180.0;Adrian Lahdo|-40.26|-3.3|180.0;Djibril Sow|-25.65|0|138.62;Leo Østigård|-34.35|0|167.26;Justin Bijlow|-41.03|-0.4|180.0;Johan Vásquez|-41.26|0|175.98;Junior Messias|-40.51|-5.62|180.0;Samuel Wiafe|-36.29|0|155.68;Elia Caprile|-46.17|0|180.0;Yerry Mina|-42.27|-8.37|175.98;Daniel Maldini|-41.29|-3.12|180.0;Harry Winks|-34.31|0|170.07;Alessandro Romano|-42.57|-4.44|180.0;Paul Mendy|-39.49|-5.5|180.0;Mandela Keita|-15.61|0|129.73;El Bilal Touré|-43.86|-7.29|180.0;Benjamin Cremaschi|-44.63|-9.72|180.0;Giovanni Daffara|-41.29|-6.58|180.0;Nemanja Matić|-41.8|-0.37|180.0;Ismaël Koné|-42.31|-8.75|180.0;Jay Idzes|-42.83|-2.66|180.0;Arijanet Murić|-41.8|0|180.0;Josh Doig|-43.34|-16.55|180.0;Cristian Volpato|-24.49|0|147.72;Vasilije Adžić|-32.88|0|168.65;Kieron Bowie|-47.2|-7.67|180.0;Darryl Bakola|-31.0|-112.04|180.0;Willem Geubbels|-41.29|-4.53|180.0;Christopher Nkunku|-39.23|-1.54|180.0;Samuele Ricci|-42.57|0|180.0;Santiago Giménez|-46.69|-6.49|180.0;Matías Dituro|-39.25|0|175.98;David Affengruber|-34.35|0|167.26;Federico Redondo|-35.76|0|170.07;Grady Diangana|-36.73|-2.24|170.07;Daniel Muñoz|-41.54|0|180.0;Justin Devenny|-40.51|-5.97|180.0;Borna Sosa|-37.69|0|180.0;Romain Esse|-39.74|-11.8|180.0;Tim Iroegbunam|-9.17|0|117.66;Nathan Patterson|-40.77|-9.51|180.0;Michele Di Gregorio|-46.69|-2.68|180.0;Mattia Perin|-51.83|-7.96|180.0;Fabio Miretti|-43.34|0|180.0;Alessio Romagnoli|-30.46|-0.34|156.88;Boulaye Dia|-45.21|0|174.47;Samuel Gigot|-39.63|-1.32|168.65;Petar Ratkov|-45.4|-1.83|180.0;Mathew Ryan|-39.49|-0.52|180.0;Carlos Álvarez|-40.26|-6.7|180.0;Iván Romero|-41.54|-6.2|180.0;Alemão|-39.49|-0.28|180.0;Raúl De Tomás|-23.89|-31.69|160.62;Etienne Eto'o|-37.24|0|175.98;Omari Hutchinson|-45.14|0|180.0;Dilane Bakwa|-38.2|-10.86|180.0;Zach Abbott|-39.23|-7.4|180.0;Marten de Roon|-40.77|-8.11|180.0;Honest Ahanor|-49.0|-18.25|180.0;Mitchel Bakker|-42.83|-12.8|180.0;Moise Kean|-48.23|-9.95|180.0;Albert Guðmundsson|-45.66|-9.84|180.0;Rolando Mandragora|-42.08|0|170.07;Javi Galán|-38.46|-4.74|180.0;Carles Pérez|-40.0|-6.49|180.0;Lucas Perri|-45.4|0|180.0;Wilfried Gnonto|-8.32|0|115.65;Neil El Aynaoui|-45.66|-3.86|180.0;Robinio Vaz|-50.54|-22.41|180.0;Nicolas Kühn|-48.74|-13.41|180.0;Noel Törnqvist|-40.77|0|180.0;Brooke Norton-Cuffy|-43.09|0|180.0;Aarón Martín|-46.94|-8.93|180.0;Ximo Navarro|-26.66|-0.88|153.32;Marko Dmitrović|-37.73|0|174.47;Chiedozie Ogbene|-41.03|-4.68|180.0;Kristjan Asllani|-44.11|-4.74|180.0;Jonathan Rowe|-42.57|-19.86|180.0;Alieu Njie|-48.23|-7.61|180.0;Sebastiano Esposito|-47.2|-7.43|180.0;Rafik Belghali|-46.17|-1.51|180.0;Lameck Banda|-37.94|-4.15|180.0;Oliver Sørensen|-42.12|-2.06|171.51;Andrea Pinamonti|-45.91|-18.07|180.0;Henrik Meister|-37.7|0|168.65;Warren Zaïre-Emery|-44.89|-11.98|180.0;Matvey Safonov|-45.14|0|180.0;Maghnes Akliouche|-39.23|-13.5|180.0;Lucas Chevalier|-49.0|0|180.0;Lucas Digne|-39.49|-7.9|180.0;Illia Zabarnyi|-32.03|-9.81|180.0;Senny Mayulu|-41.03|-10.77|180.0;Lucas Beraldo|2.69|-92.84|180.0;Mika Godts|-44.63|0|180.0;Dro Fernández|-37.94|-17.22|180.0;Quentin Ndjantou|-40.0|-6.61|180.0;Alessandro Longoni|-40.26|-2.71|180.0;Amine Gouiri|-41.54|-0.52|180.0;Pierre-Emile Højbjerg|-41.03|-4.56|180.0;Nayef Aguerd|-41.54|-2.8|180.0;Igor Paixão|-39.49|-1.92|180.0;Timothy Weah|-21.04|0|144.56;Emerson Palmieri|-40.77|0|180.0;Geoffrey Kondogbia|-30.26|0|161.9;Angel Gomes|-40.0|0|180.0;Himad Abdelli|-39.27|0|177.53;Bamo Meïté|-39.74|0|180.0;Jeffrey de Lange|-40.51|0|180.0;Amine Harit|-41.03|0|180.0;Neal Maupay|-41.8|0|180.0;Derek Cornelius|-37.23|0|172.98;Ulisses Garcia|-38.75|-3.78|175.98;Tochukwu Nnadi|-38.97|-0.4|180.0;Keyliane Abdallah|-20.21|0|144.56;Tadjidine Mmadi|-41.29|0|180.0;Nouhoum Kamissoko|-13.38|0|129.73;Lamine Camara|-37.43|-31.17|180.0;Folarin Balogun|-33.25|-1.12|174.47;Lukáš Hrádecký|-40.0|-10.25|180.0;Jordan Teze|-10.32|0|124.93;Takumi Minamino|-38.71|-11.51|180.0;Eric Dier|-41.54|-6.49|180.0;Matthis Abline|-33.36|0|168.65;Mika Biereth|-26.66|0|153.32;Mohammed Salisu|-11.24|0|125.7;Christian Mawissa|-38.26|-4.19|177.53;Mamadou Coulibaly|-40.51|-7.43|180.0;Mathys Detourbet|-40.0|-4.5|180.0;Sadibou Sané|-37.94|-7.32|180.0;Edan Diop|-38.71|-18.89|180.0;Stanis Idumbo|-40.51|-10.48|180.0;Paris Brunner|-41.29|-11.33|180.0;Dominik Greif|-33.0|-1.52|163.21;Moussa Niakhaté|-42.83|-3.01|180.0;Loïs Openda|-0.35|-85.21|174.47;Tyler Morton|-37.69|-9.4|180.0;Pavel Šulc|-40.26|-22.06|180.0;Nicolás Tagliafico|-37.73|-3.96|174.47;Clinton Mata|-39.74|-2.36|180.0;Abner Vinícius|-40.0|-3.33|180.0;Tanner Tessmann|-42.57|-7.14|180.0;Rémy Descamps|-38.46|-11.71|180.0;Ruben Kluivert|-41.29|-4.77|180.0;Ernest Nuamah|-8.59|-94.42|179.1;Mads Bidstrup|-42.06|-2.39|180.0;Khalis Merah|-38.76|-10.55|177.53;Julien Duranville|-40.51|-7.49|180.0;Felix Bacher|-37.22|-3.74|171.51;Noah Nartey|-32.15|0|160.62;Kaïl Boudache|-41.8|-11.92|180.0;Rémi Himbert|-40.51|-8.14|180.0;Mohamed Ouédraogo|-6.99|0|116.98;Zachary Athekame|-39.74|-7.46|180.0;Noham Kamara|-39.49|-2.86|180.0;Adil Hamdani|-42.06|-10.77|180.0;Benjamin André|-41.03|-0.98|180.0;Romain Perraud|-30.74|-10.3|180.0;Nabil Bentaleb|-40.77|-0.13|180.0;Nathan Ngoy|-40.0|-6.67|180.0;Olivier Giroud|-39.8|-8.1|179.1;Hamza Igamane|-31.56|-6.16|164.54;Gaëtan Perrin|-39.49|-1.04|180.0;Tanguy Nianzou|-37.94|0|180.0;Jonathan Clauss|-40.89|-50.28|121.19;Sofiane Diop|-39.23|-13.73|180.0;Gauthier Hein|-29.23|0|154.49;Axel Witsel|-38.97|-13.82|180.0;Hicham Boudaoui|-39.74|-10.16|180.0;Morgan Sanson|-32.88|0|168.65;Matthieu Udol|-35.26|0|171.51;Robin Risser|-40.0|-10.72|180.0;Odsonne Édouard|-43.09|-11.24|180.0;Saud Abdulhamid|-41.54|-5.97|180.0;Ismaëlo Ganiou|-40.77|-4.82|180.0;Ruben Aguilar|-25.08|0|151.03;Amadou Haidara|-41.8|-13.97|180.0;Thorgan Hazard|-34.79|0|170.07;Franjo Ivanović|-40.0|-1.75|180.0;Florian Sotoca|-33.36|0|168.65;Abdallah Sima|-39.25|0|175.98;Yacine Titraoui|-35.26|0|171.51;Michaël Cuisance|-40.83|-11.59|179.1;Michał Skóraś|-38.97|-4.62|180.0;Kyllian Antonio|-40.77|-10.92|180.0;Filip Jörgensen|-33.84|-3.52|168.65;Martial Godo|-4.29|0|112.43;Samir El Mourabet|-40.0|-8.9|180.0;Sebastian Nanasi|-38.97|-9.78|180.0;Gessime Yassine|-30.67|-3.11|163.21;Karim Coulibaly|-41.54|-7.67|180.0;Maxi Oyedele|-40.77|-14.55|180.0;Sékou Mara|-40.0|-11.42|180.0;Jeyland Mitchell|-38.73|-4.53|174.47;Omari Kellyman|-40.51|-13.06|180.0;Jacobo Ortega|-36.73|-2.62|171.51;Guillaume Restes|-42.06|-2.22|180.0;David Odogu|-40.0|-8.37|180.0;Romain Faivre|-39.74|-1.78|180.0;Danny Namaso|-38.71|-8.63|180.0;Ludovic Ajorque|-39.49|-4.27|180.0;Romain Del Castillo|-38.97|-1.86|180.0;Kenny Lala|-41.29|-3.59|180.0;Bradley Locko|-40.51|-54.44|180.0;Kamory Doumbia|-22.17|0|145.6;Mama Baldé|-37.73|0|174.47;Lucas Tousart|-37.74|-1.49|175.98;Egil Selvik|-29.85|-0.3|160.62;Raphaël Le Guen|-36.73|-3.0|172.98;Mory Diaw|-40.0|-36.68|180.0;Amir Richardson|-41.03|-6.2|180.0;Jordan Lefort|-40.0|-8.72|180.0;Anthony Lopes|-27.47|0|154.49;Branco van den Boomen|-40.77|-54.18|180.0;Amine Sbaï|-39.27|-1.3|177.53;Jacques Ekomié|-38.97|-11.95|180.0;Amine El Ouazzani|-32.5|0|164.54;Joseph Kalulu|-20.33|0|143.53;Yvon Mvogo|-41.29|-18.72|180.0;Isaak Touré|-41.29|0|180.0;Noah Mbamba|-15.83|-93.66|180.0;Kevin Trapp|-37.43|-16.28|180.0;Pierre Lees-Melou|-39.78|-8.23|177.53;Lassine Sinayoko|-39.75|0|175.98;Ilan Kebbal|-40.0|-15.4|180.0;Moses Simon|-7.33|0|115.65;Pablo Pagis|-30.77|0|160.62;Hamari Traoré|-12.61|0|124.16;Maxime Lopez|-40.77|-3.77|180.0;Jonathan Ikoné|-38.71|-6.17|180.0;Diego Coppola|-37.24|0|175.98;Rudy Matondo|-40.0|-5.26|180.0;Jean-Philippe Krasso|-40.26|-6.47|180.0;Luca Koleosho|-39.49|-6.2|180.0;Patrick Zabi|-41.54|-14.76|180.0;Samir Chergui|-35.75|0|171.51;Habib Diallo|-24.07|0|147.72;Bouna Sarr|-6.67|0|115.65;Ismael Saibari|-37.17|-2.07|180.0;Aleksandar Pavlović|-37.43|-7.96|180.0;Serge Gnabry|-33.31|-10.72|180.0;Nathaniel Brown|-45.14|-7.55|180.0;Josip Stanišić|-36.91|-4.5|180.0;Tom Bischof|-34.6|-9.81|180.0;Hiroki Ito|-33.57|-11.15|180.0;Lennart Karl|-38.71|-8.63|180.0;Sacha Boey|-31.51|-9.92|180.0;Sven Ulreich|-39.23|-4.77|180.0;Julian Ryerson|-4.02|-19.51|133.15;Joey Veerman|-44.37|-8.93|180.0;Maximilian Beier|-41.29|-2.01|180.0;Ramy Bensebaini|-28.69|-1.1|180.0;Giannis Konstantelias|-35.63|-17.31|180.0;Carney Chukwuemeka|-46.17|-1.34|180.0;Fábio Silva|-41.54|-12.53|180.0;Jobe Bellingham|-32.29|-7.49|180.0;Konstantinos Karetsas|-34.09|-1.89|180.0;Samuele Inácio|-27.66|-5.38|180.0;Joane Gadou|-33.06|-9.75|180.0;Kauã Prates|-46.43|-10.16|180.0;Luca Reggiani|-33.57|-4.77|180.0;Justin Lerma|-34.86|-11.89|180.0;Mathis Albert|-46.69|-19.39|180.0;Filippo Mané|-36.66|-9.45|180.0;Enzo dos Santos|-32.29|-15.4|180.0;Miguel Gutiérrez|-35.37|-8.84|180.0;Ibrahim Maza|-37.17|-8.93|180.0;Malik Tillman|-33.57|-6.17|180.0;Facundo Medina|-29.06|0|179.1;Robert Andrich|-38.2|-8.69|180.0;Afonso Moreira|-31.51|-9.51|180.0;Nathan Tella|-33.06|-16.55|180.0;Mark Flekken|-40.51|-7.61|180.0;Jarell Quansah|-36.22|-5.18|179.1;Martin Terrier|-30.49|-9.98|180.0;Christian Kofane|-31.77|-4.09|180.0;Loïc Badé|-27.91|0|171.51;Jonas Hofmann|-35.63|-9.75|180.0;Victor Boniface|-33.57|-6.82|180.0;Lucas Vázquez|-34.86|-2.16|180.0;Eliesse Ben Seghir|-32.03|-17.6|180.0;Kennet Eichhorn|-40.0|-1.57|180.0;Ritsu Doan|-35.63|-9.81|180.0;Robin Koch|-36.4|-6.38|180.0;Raphael Onyedika|-36.91|-4.74|180.0;Can Uzun|-35.63|-11.62|180.0;Mario Götze|-35.72|0|177.53;Farès Chaïbi|-31.0|-2.36|180.0;Oscar Højlund|-32.03|-5.53|180.0;Younes Ebnoutalib|-37.74|0|175.98;Ermedin Demirović|-45.4|-3.07|180.0;Jamie Leweling|-36.22|0|179.1;Chris Führich|-31.25|-3.96|174.47;Bilal El Khannouss|-35.37|-1.63|180.0;Josha Vagnoman|-35.63|-5.59|180.0;Dženan Pejčinović|-31.71|0|175.98;Finn Jeltsch|-36.4|-0.46|180.0;Leo Sauer|-31.77|-9.6|180.0;Dan-Axel Zagadou|-29.87|0|171.51;Dennis Seimen|-39.49|-3.86|180.0;Vladimír Coufal|-39.23|-7.93|180.0;Fisnik Asllani|-32.68|-3.03|177.53;Ozan Kabak|-47.97|-12.91|180.0;Adam Hložek|-39.23|-13.21|180.0;Adam Daghim|-30.9|-0.03|170.07;Nathan De Cat|-32.8|-10.83|180.0;Bambasé Conté|-36.66|-5.88|180.0;Luis Engelns|-37.17|-1.31|180.0;Kaishū Sano|-33.57|-17.31|180.0;Nadiem Amiri|-38.46|-3.21|180.0;Lee Jae Sung|-35.11|-19.01|180.0;Rani Khedira|-35.89|-3.39|180.0;Oliver Burke|-32.8|-14.0|180.0;Emmanuel Latte Lath|-29.97|-12.27|180.0;Niclas Füllkrug|-36.14|-11.57|180.0;Karl Hein|-37.94|-3.45|180.0;Cedric Itten|-33.31|-4.5|180.0;Finn Dahmen|-35.2|-2.85|179.1;Michael Gregoritsch|-37.94|-6.49|180.0;Hennes Behrens|-35.89|-7.73|180.0;Noahkai Banks|-35.89|-15.87|180.0;Steve Mounié|-27.18|0|175.98;Kevin Diks|-31.79|-1.87|172.98;Ko Itakura|-38.97|-14.94|180.0;Jens Castrop|-35.37|-6.49|180.0;Joe Scally|-34.6|-2.54|180.0;Wael Mohya|-32.8|-10.13|180.0;Albert Sambi Lokonga|-34.86|-7.55|180.0;Bilal Nadir|-29.97|-8.81|180.0;Terem Moffi|-34.09|-12.39|180.0;Yussuf Poulsen|-27.18|0|167.26;Patson Daka|-34.34|-12.94|180.0;Youri Baas|0.19|-25.47|100.19;Marcos Leonardo|0.04|-21.28|98.24;Caio Henrique|1.64|-13.66|91.99;Kasper Dolberg|-6.23|-10.81|111.2;Oscar Gloukh|-0.78|-25.81|100.69;Davy Klaassen|-2.67|-22.21|100.19;Steven Berghuis|-4.23|-20.89|100.69;Daley Blind|-0.63|-15.8|95.01;Tolu Arokodare|-41.54|-1.98|180.0;Owen Wijndal|-38.2|-9.81|180.0;Jorthy Mokio|-40.0|-8.84|180.0;Maarten Paes|-40.0|-14.17|180.0;Rayane Bounida|-38.09|-35.69|158.11;Aaron Bouwman|-39.74|-6.52|180.0;Abdellah Ouazane|-35.21|-0.14|177.53;Jofre Torrents|1.26|-19.07|97.77;Mauro Júnior|-48.74|0|180.0;Jerdy Schouten|-40.25|-3.21|175.98;Sergiño Dest|-29.23|0|154.49;Guus Til|-32.17|-2.45|177.53;Lutsharel Geertruida|-50.29|-1.51|180.0;Ricardo Pepi|-41.8|-14.61|180.0;Filip Kostić|-24.98|-0.27|164.54;Dennis Man|-35.31|-1.15|165.89;Kodai Sano|-38.46|-18.69|180.0;Alassane Pléa|-39.23|-7.99|180.0;Sven Mijnans|-43.09|-7.78|180.0;Matěj Kovář|-40.59|0|168.65;Paul Wanner|-33.31|-7.73|180.0;Esmir Bajraktarević|-34.34|-9.78|180.0;Ruben van Bommel|-47.2|0|180.0;Armando Obispo|-44.21|0|174.47;Tsuyoshi Watanabe|-64.69|-98.23|180.0;Luciano Valente|-42.31|-5.47|180.0;Sem Steijn|-57.74|-112.98|180.0;Anis Hadj Moussa|-38.46|-15.17|180.0;Jordan Bos|-39.23|-8.17|180.0;Givairo Read|-40.77|-12.27|180.0;Oussama Targhalline|-41.8|-2.77|180.0;Mika Mármol|-41.54|-7.61|180.0;Gjivai Zechiël|-47.97|-19.77|180.0;Javi López|-36.66|-6.93|180.0;Nacho Ferri|-40.77|-9.28|180.0;Shaqueel van Persie|-46.17|-57.9|180.0;Jordy Clasie|-33.42|-1.69|165.89;Kees Smit|-39.74|-10.28|180.0;Peer Koopmeiners|-37.73|0|174.47;Mexx Meerdink|-41.8|-7.17|180.0;Jari De Busser|-40.26|-6.7|180.0;Mateo Chávez|-40.26|-3.07|180.0;Mohamed Ihattaren|-40.51|-10.77|180.0;Édouard Michut|-41.03|-6.67|180.0;Ole Romeny|-40.51|-1.04|180.0;Justin Hubner|-35.29|-63.39|168.65;Artem Stepanov|-39.49|-0.34|180.0;Miliano Jonathans|-39.49|-5.15|180.0;Wout Weghorst|-42.83|-10.69|180.0;Ruud Nijstad|-40.0|-9.25|180.0;Marko Pjaca|-39.23|-5.29|180.0;Dušan Tadić|-37.94|-3.27|180.0;Tjaronn Chery|6.63|0|90.35;Emre Mor|-31.0|-0.84|180.0;Alireza Jahanbakhsh|-42.06|-2.51|180.0;Dean James|-41.8|-7.99|180.0;Nathan Tjoe-A-On|-35.63|-7.46|180.0;Ronald Koeman Jr.|-41.29|-19.19|180.0;Salem Al Dawsari|-24.65|0|151.03;Crysencio Summerville|-38.71|-8.11|180.0;Saïmon Bouabré|-42.06|-1.16|180.0;Yusuf Akçiçek|-38.71|-7.58|180.0;Youssef En-Nesyri|-41.54|-5.91|180.0;Houssem Aouar|-40.26|-8.52|180.0;Steven Bergwijn|-38.97|-5.73|180.0;Predrag Rajković|-40.29|-56.29|155.68;Roger Fernandes|-39.49|-8.43|180.0;George Ilenikhena|-39.49|-0.28|180.0;Jan-Carlo Simić|-40.0|0|180.0;Mukhtar Ali|5.15|0|89.95;João Félix|-39.74|-15.67|180.0;Iñigo Martínez|-40.0|-10.95|180.0;Bento|-39.49|-6.9|180.0;Samú Costa|-40.29|-6.5|177.53;Abdullah Al Hamdan|-40.77|-7.52|180.0;Édouard Mendy|-17.08|0|132.28;Merih Demiral|-40.77|-0.6|180.0;Artem Bondarenko|-40.51|-0.05|180.0;Valentin Atangana|-16.46|0|131.42;Eduard Spertsyan|19.08|0|70.27;Matheus Gonçalves|-38.2|-6.76|180.0;Thomas Partey|-48.23|-75.61|180.0;Roger Martínez|-42.06|-4.03|180.0;Yacine Adli|-39.23|-19.77|180.0;Daniel Podence|-39.23|-8.11|180.0;Josh Brownhill|-38.46|-3.56|180.0;Hammam Al Hammami|-40.0|0|180.0;Malang Sarr|-38.71|-15.67|180.0;Saïd Benrahma|-37.73|0|174.47;Marcin Bułka|-41.54|-4.62|180.0;Alexandre Lacazette|-41.29|-0.9|180.0;Georgios Masouras|-40.26|0|180.0;Nathan Zézé|-41.29|-25.4|180.0;Amadou Koné|-39.74|-15.38|180.0;Idrissa Gueye|-35.63|0|180.0;Berat Djimsiti|-37.94|-8.02|180.0;Gaëtan Laborde|-40.0|0|180.0;Darwin Núñez|-38.46|-2.33|180.0;Enzo Millot|-38.46|-0.05|180.0;Nikola Vasilj|-39.23|-11.1|180.0;Chancel Mbemba|-39.23|-11.62|180.0;Jack Hendry|-40.26|-9.34|180.0;Bersant Celina|-39.74|-6.23|180.0;Moussa Dembélé|-38.71|-7.81|180.0;Rayane Messi|-39.75|0|175.98;Julián Quiñones|-38.2|-6.23|180.0;Julian Weigl|-39.49|-8.31|180.0;Nahitan Nández|-40.51|-2.92|180.0;Abderrazak Hamdallah|-39.74|-0.13|180.0;Nedim Bajrami|-39.49|-4.74|180.0;Joshua King|-42.83|-9.28|180.0;John Buckley|-41.29|-5.47|180.0;Afimico Pululu|-40.0|-5.38|180.0;Théo Bongonda|-38.97|-4.91|180.0;Christian Bassogog|-40.26|-7.99|180.0;Nabil Fekir|-41.03|0|180.0;Michy Batshuayi|-41.03|-9.54|180.0;Abdou Diallo|-1.51|0|102.73;Fredrik Aursnes|-39.74|0|180.0;Anatoliy Trubin|-40.26|0|180.0;Dodi Lukébakio|-16.95|0|133.15;Andreas Schjelderup|-40.77|-8.75|180.0;Alexander Bah|-40.77|-9.1|180.0;Jhon Durán|-38.46|-10.07|180.0;Tomás Araújo|-41.54|-6.67|180.0;Leandro Barreiro|-40.51|-4.79|180.0;Jakub Kamiński|-38.46|-9.02|180.0;Enzo Barrenechea|-41.29|-9.04|180.0;Clément Lenglet|-41.03|-6.32|180.0;Samuel Dahl|-40.0|-7.02|180.0;Gianluca Prestianni|-41.03|-6.55|180.0;Alessandro Circati|-41.8|-3.89|180.0;Samuel Soares|-38.2|0|180.0;Victor Froholdt|-40.0|-12.0|180.0;Jakub Kiwior|-41.29|-7.29|180.0;Jan Bednarek|-40.0|-2.68|180.0;Gabri Veiga|-44.89|-6.0|180.0;Alan Varela|-40.77|0|180.0;Alberto Costa|-40.51|-3.39|180.0;Pablo Rosario|-5.43|0|111.81;André Silva|-48.49|-2.36|180.0;William Gomes|2.62|0|93.69;Borja Sainz|-41.29|-6.17|180.0;Hwang In Beom|-39.49|-10.19|180.0;Nehuén Pérez|-42.57|-5.26|180.0;Oskar Pietuszewski|-41.8|-6.05|180.0;Barış Alper Yılmaz|-38.97|-5.38|180.0;Gabriel Sara|-39.23|-15.79|180.0;Uğurcan Çakır|-45.91|-6.17|180.0;Davinson Sánchez|-40.0|-80.3|180.0;Leroy Sané|-43.6|-7.9|180.0;Yunus Akgün|-39.49|-2.57|180.0;Abdülkerim Bardakcı|-38.2|-9.51|180.0;Mario Lemina|-17.63|-105.71|180.0;Roland Sallai|-39.74|-8.05|180.0;Wilfried Singo|-36.91|-6.26|180.0;İlkay Gündoğan|-41.03|-2.8|180.0;Lesley Ugochukwu|-44.37|-8.34|180.0;Ismail Jakobs|2.61|0|92.41;Marco Asensio|-42.57|-4.56|180.0;Vedat Muriqi|-39.74|-10.33|180.0;Nathan Aké|-45.66|-5.09|180.0;Kerem Aktürkoğlu|-40.0|-3.51|180.0;Nélson Semedo|-40.0|-13.06|180.0;Dorgeles Nene|-52.86|-106.56|180.0;Oğuz Aydın|-40.26|0|180.0;İrfan Can Kahveci|-46.43|0|180.0;Archie Brown|-30.74|-7.96|180.0;Thomas Strakosha|-44.41|-4.01|179.1;Luka Jović|-41.54|-2.16|180.0;Barnabás Varga|-18.66|-12.91|180.0;Răzvan Marin|-40.26|-7.87|180.0;Lovro Majer|-44.11|-9.89|180.0;Kervin Arriaga|-41.29|-9.75|180.0;Domagoj Vida|-39.74|-20.71|180.0;Stavros Pilios|-28.17|-13.76|180.0;Ayoub El Kaabi|-38.97|-0.22|180.0;Santiago Hezze|-22.26|-6.29|180.0;Gelson Martins|-41.29|-10.16|180.0;Panagiotis Retsos|-40.77|-4.94|180.0;Rodinei|-41.03|-1.39|180.0;Mehdi Taremi|-48.49|-6.47|180.0;Rodrigo Zalazar|-41.8|-4.12|180.0;Maximiliano Araújo|-40.26|-17.6|180.0;Gonçalo Inácio|-40.25|-7.22|175.98;Zeno Debast|-39.23|-5.88|180.0;Eduardo Quaresma|-42.06|-10.3|180.0;Fotis Ioannidis|-43.86|-5.53|180.0;Georgios Vagiannidis|-38.97|0|180.0;Silas Andersen|-40.51|-7.67|180.0;Issa Doumbia|-53.63|-12.21|180.0;Luis Guilherme|-36.91|-9.54|180.0;Nestory Irankunda|-39.74|-12.21|180.0;Jesse Derry|-41.29|-0.6|180.0;Flávio Gonçalves|-37.94|-20.33|180.0;João Moutinho|-41.8|-4.3|180.0;Pau Víctor|-41.54|-6.14|180.0;Jonas Wind|-39.74|-3.71|180.0;Gonçalo Paciência|-41.03|-4.03|180.0;Renato Marin|-41.54|-0.4|180.0;Odysseas Vlachodimos|-33.36|0|168.65;Rubén Vargas|-38.26|0|177.53;Chidera Ejuke|-41.03|-14.99|180.0;Juan Iglesias|-38.75|0|175.98;Arouna Sangante|-26.63|-32.29|180.0;Marcão|-27.02|0|154.49;Andrés Castrín|-31.61|-0.99|163.21;Robbie Ure|-40.32|0|179.1;Manu Bueno|-37.74|0|175.98;Miguel Sierra|-40.77|-4.18|180.0;Yan Diomande|-40.0|0|180.0;Álvaro Carreras|-50.03|-20.42|180.0;Andriy Lunin|-38.63|0|165.89;Endrick|-46.43|-10.16|180.0;Carlos Espí|-40.51|-10.72|180.0;Thiago Pitarch|-46.69|-16.11|180.0;Daniel Yáñez|-45.14|-10.01|180.0;Sergio Mestre|-39.23|-5.66|174.47;Takefusa Kubo|-36.24|0|172.98;Carlos Soler|-41.29|-0.84|180.0;Yangel Herrera|-39.49|-0.16|180.0;Sergio Gómez|-37.73|0|174.47;Jon Martín|-33.42|0|165.89;Luka Sučić|-32.94|0|165.89;Arsen Zakharyan|-38.76|-1.87|177.53;Juan Musso|-36.66|-11.51|180.0;Johnny Cardoso|-50.8|-14.7|180.0;Lee Kang-in|-38.71|-14.67|180.0;Álvaro Cortés|-36.73|0|172.98;Giovani Lo Celso|-40.77|-5.41|180.0;Romano Schmid|-40.51|-1.51|180.0;Farès Ghedjemis|-41.3|0|177.53;Antonio Raimondo|-38.23|-3.96|174.47;Luis Hasa|-46.69|0|180.0;Giorgi Kvernadze|-41.03|-3.56|180.0;Lorenzo Palmisani|-42.06|-0.87|180.0;Seydou Fini|-46.43|-6.88|180.0;Patrick Cutrone|-42.83|-8.4|180.0;Gustavo Varela|-39.74|-5.76|180.0;Jay Robinson|-42.31|-3.12|180.0;Omari Forson|-42.31|-5.06|180.0;Eddy Kouadio|-41.8|-2.42|180.0;Albion Rrahmani|-41.29|-3.71|180.0;Gianluca Busio|-40.0|-8.49|180.0;Filip Stanković|-41.54|0|180.0;John Yeboah|-18.86|0|133.15;Redouane Halhal|-40.25|0|175.98;Kouadio Manu Koné|-46.17|-10.77|180.0;Djibril Sidibé|-40.0|-0.34|180.0;Billal Brahimi|-32.91|-0.97|167.26;Louis Mafouta|-40.51|-15.05|180.0;Adil Bourabaa|-40.0|-5.67|180.0;Jean Vercruysse|-36.24|0|172.98;Renaud Ripart|-34.87|-1.52|163.21;Robin Gosens|-37.94|-2.27|180.0;Edin Džeko|-40.0|-6.96|180.0;Loris Karius|-31.0|-7.23|180.0;Soufiane El-Faouzi|-33.83|-9.54|180.0;Maximilian Wöber|-34.34|-0.87|180.0;Adil Aouchiche|-37.17|-0.19|180.0;Nikola Katić|-29.32|0|172.98;Junior Adamu|-36.4|-7.32|180.0;Satoshi Tanaka|-36.4|-9.54|180.0;Tomáš Kalas|-36.14|-5.94|180.0;Emil Højlund|-32.75|0|174.47;Saïd El Mala|-38.2|-5.0|180.0;Ellyes Skhiri|-29.32|0|172.98;Thijs Dallinga|-26.7|0|167.26;Ron-Robert Zieler|-33.83|-3.92|180.0;Jahmai Simpson-Pusey|-33.83|-14.82|180.0;Paul Okon-Engstler|-33.57|0|180.0;Reigan Heskey|-26.44|0|171.51;Lukas Petkov|-32.54|-1.83|180.0;Francis Onyeka|-33.06|-14.79|180.0;Maurice Krattenmacher|-36.4|-13.18|180.0;Noah Darvich|-33.57|-17.78|180.0;Cole Campbell|-37.43|-12.53|180.0;Nicholas Mickelson|-36.66|-7.7|180.0;Mio Backhaus|-35.89|-5.15|180.0;Santiago Castañeda|-33.57|-5.41|180.0;Hans Vanaken|-40.51|-4.21|180.0;Brandon Mechele|-40.26|-2.48|180.0;Jan Virgili|-40.0|-8.6|180.0;Joel Ordoñez|-38.97|-0.46|180.0;Carlos Forbs|-38.71|-4.13|172.98;Nicolò Tresoldi|-39.49|-11.42|180.0;Joaquin Seys|-60.31|-18.31|180.0;Félix Lemaréchal|-29.97|-19.6|180.0;Freddie Potts|-41.54|-6.08|180.0;Romeo Vermant|-89.37|-41.02|180.0;Kyriani Sabbe|-40.26|-10.98|180.0;Lee Han Beom|-39.74|-15.79|180.0;Hugo Vetlesen|-42.57|-14.7|180.0;Cheveyo Tsawa|-43.86|-12.39|180.0;Tian Nai Koren|-53.63|-14.5|180.0;Oliver Antman|-41.54|-6.38|180.0;Danylo Sikan|-40.51|-8.6|180.0;Mihajlo Cvetković|-38.2|0|180.0;Ali Maamar|-40.26|-11.1|180.0;Jules Ahoka|-25.83|-0.61|165.89;Junya Ito|-38.23|0|174.47;Lucca Brughmans|-39.74|-7.75|180.0;Christian Burgess|-40.26|-3.01|180.0;Max Dean|-39.23|-0.96|180.0;Leo Kokubo|-20.89|0|138.62;Samed Baždar|-40.0|-4.68|180.0;Norman Bassette|-40.26|-6.82|180.0;Tayo Adaramola|-39.23|-9.22|180.0;Hervé Koffi|-39.49|-6.49|180.0;Adem Zorgane|-38.71|-10.33|180.0;Kevin Mac Allister|-40.77|-6.0|180.0;Besfort Zeneli|-37.17|-63.97|180.0;Relebohile Mofokeng|-39.74|-8.46|180.0;Nikki Havenaar|-38.2|-9.81|180.0;Sverre Nypan|-41.29|-15.73|180.0;Joey Pelupessy|-40.51|-6.38|180.0;Sascha Horvath|-41.54|-9.54|180.0;Robert Ljubičić|-38.2|-18.36|180.0;Moses Usor|-41.03|-8.02|180.0;Andrés Andrade|-42.06|-14.23|180.0;Xavier Mbuyamba|-40.0|-7.43|180.0;George Bello|-42.57|-14.47|180.0;Melayro Bogarde|-46.69|-3.33|180.0;Samuel Adeniran|-41.8|-5.59|180.0;Christoph Lang|-37.69|-7.23|180.0;Miguel Freckleton|-40.0|-14.94|180.0;Yvan Dibango|-38.46|-7.96|180.0;Bruma|-39.23|-3.18|180.0;Pepê|-30.23|-9.31|180.0;Pedro Gonçalves|-41.54|-5.85|180.0;Daniel Bragança|-38.71|-11.33|180.0;João Virgínia|-41.03|-5.67|180.0;Jayden Oosterwolde|-36.4|-16.52|180.0;Germán Berterame|-34.35|0|167.26;Dayne St. Clair|-39.23|-7.7|180.0;Telasco Segovia|-39.49|0|180.0;Tadeo Allende|-39.8|0|179.1;Yannick Bright|-40.84|-39.05|119.75;David Ayala|-39.74|0|180.0;Maximiliano Falcón|-39.74|-18.25|180.0;Mateo Silvetti|-38.2|0|171.51;Rocco Ríos Novo|-39.74|-6.64|180.0;Fricio Caicedo|-38.71|0|180.0;Denis Bouanga|-40.77|-5.29|180.0;Hugo Lloris|-39.78|-11.12|177.53;Timothy Tillman|-40.51|-9.37|180.0;Jacob Shaffelburg|-42.83|-15.32|180.0;Riquelme Fillipi|-39.25|0|175.98;Noah Allen|-40.51|0|180.0;Brian White|-41.8|0|180.0;Chris Brady|-40.51|0|180.0;Jack Elliott|-41.29|0|180.0;Mbekezeli Mbokazi|-37.22|0|171.51;Philip Zinckernagel|-39.74|0|180.0;Jonathan Bamba|-40.77|0|180.0;Leo Walta|-33.89|0|165.89;Igor Jesus Lima|-38.24|0|175.98;Sergio Roberto Carnicer|-39.49|0|180.0;Marco Reus|-39.21|0|172.98;Robert Taylor|-41.8|0|180.0;Hirving Lozano|-32.47|0|165.89;Maya Yoshida|-38.75|0|175.98;Matt Freese|-34.35|0|167.26;Nicolás Fernández|-31.61|0|163.21;Matt Miazga|-38.26|0|177.53;Richie Laryea|-37.73|0|174.47;Theo Corbeanu|-42.31|0|180.0;Josh Sargent|-40.26|0|180.0;Lewis Morgan|-40.0|0|180.0;Maxime Crépeau|-40.51|0|180.0;Marco Pašalić|-39.74|0|180.0;Martín Ojeda|-36.73|0|170.07;Justin Ellis|-40.77|-6.05|180.0;Daryl Dike|-29.2|-12.47|180.0;Brais Méndez Portela|-37.22|0|171.51;Gonzalo Tapia|-41.29|0|180.0;Santiago Rodríguez|-32.07|0|163.21;Josef Martínez|-36.73|0|174.47;André Gomes|-31.18|0|161.9;Eric Bailly|-41.03|0|180.0;Evander|-41.54|0|180.0;Miles Robinson|-40.0|0|180.0;Brian Schwake|-41.54|0|180.0;Cristian Espinoza|-29.45|0|159.36;Hany Mukhtar|-34.38|0|164.54;Sam Surridge|-5.6|0|111.2;Alex Muyl|-37.72|0|172.98;Ashley Westwood|-38.23|0|174.47;Liel Abada|-33.82|0|170.07;Tim Ream|-38.71|0|172.98;Cristian Roldan|-38.24|0|175.98;Jordan Morris|-37.74|0|175.98;Dejan Joveljić|-36.24|0|172.98;Héctor Herrera|-32.97|0|164.54;Matt Turner|-39.27|0|177.53;Carles Gil Pareja|-39.23|0|180.0;Dor Turgeman|-40.22|0|174.47;Peyton Miller|5.39|0|91.58;Luca Langoni|-38.26|0|177.53;Jack Harrison|-42.57|0|180.0;Leonardo Campana|-41.03|0|180.0;Paulo Díaz|-39.8|0|179.1;Júnior Alonso|-33.89|0|165.89;Giuliano Galoppo|-38.75|0|175.98;Fafà Picault|-39.75|0|175.98;Miguel Almirón|-24.49|0|147.72;Steven Alzate|-42.06|0|180.0;Vincent Janssen|-38.76|0|177.53;Antony Alves Santos|-39.8|0|179.1;Nectarios Triantis|-40.79|0|177.53;DeAndre Yedlin|-37.24|0|177.53;Luc De Fougerolles|-39.49|0|180.0;Angus Gunn|-34.82|0|167.26;Timo Werner|-39.74|0|180.0;Ronaldo Vieira|-41.29|-2.71|180.0;Petar Musa|-36.24|0|171.51;Facundo Torres|-38.97|0|180.0;Myrto Uzuni|-37.71|0|171.51;Tai Baribo|-30.26|0|161.9;Roman Bürki|-39.29|0|179.1;Carlo Holse|-40.26|0|180.0;Rafael Navarro Leal|-39.23|0|180.0;Damion Downs|-40.77|0|180.0;Cédric Bakambu|-42.06|0|180.0;Cavan Sullivan|-40.0|0|180.0;Milan Iloski|-37.23|0|174.47;Quinn Sullivan|-39.74|0|180.0;Rob Holding|-39.49|0|180.0;Morgan Whittaker|-40.77|0|180.0;Zack Steffen|-39.74|0|180.0;Cade Cowell|-39.23|-0.6|180.0;Jorge Ruvalcaba|-37.24|0|177.53;Eric Maxim Choupo-Moting|-36.24|0|174.47;Sekou Koné|-41.29|0|180.0;Thomas Gillier|-40.22|0|174.47;Matty Longstaff|-35.32|0|164.54;Prince Owusu|-39.27|0|177.53;Alexis Sánchez|-18.66|-111.51|180.0;Olger Escobar|-39.23|-3.3|180.0;Thilo Kehrer|-41.03|0|180.0;Sofyan Amrabat|-3.65|-22.43|108.23;Simon Adingra|-40.77|0|180.0;Yarek Gąsiorowski|-49.77|0|180.0;Mikkel Bro Hansen|-35.37|-1.45|180.0;Mika Mármol Medina|-41.29|0|180.0;Javier López Carballo|-36.14|0|180.0;Reiss Nelson|-38.97|0|180.0;Wesley Hoedt|-38.2|0|180.0;Mees Hilgers|-39.49|0|180.0;Andrej Kostić|-40.0|0|180.0;Chido Obi|-37.23|0|172.98;Gabriel Martinelli|-40.77|0|180.0;Hayder Abdulkareem|-41.54|0|180.0;Georginio Wijnaldum|20.12|-90.85|168.65;Jordan Larsson|-41.03|0|180.0;Diego Kochen|-39.49|0|180.0;Áron Yaakobishvili|-40.51|0|180.0;Ferland Mendy|-35.37|0|180.0;Adama Boiro|-32.29|0|180.0;Willy Kambwala|-40.77|0|180.0;Job Ochieng|-39.74|-0.02|180.0;Sebastián Cáceres|-41.8|0|180.0;Couhaib Driouech|-35.2|0|179.1;Emil Audero|-39.49|0|180.0;Jonathan Dubasin|-39.78|0|177.53;Arnaut Danjuma|-40.0|0|180.0;Kayne van Oevelen|-39.49|0|180.0;Mouctar Diakhaby|-36.73|0|175.98;Lucas Stassin|-39.23|0|180.0;Nemanja Gudelj|-39.74|0|180.0;Enes Ünal|-39.74|0|180.0;Christantus Uche|-33.39|0|167.26;Facundo Garcés|-40.77|0|180.0;Adrián De La Fuente|-32.18|0|159.36;Tommy Setford|-40.51|0|180.0;Ryan McAidoo|-40.0|-0.52|180.0;Max Alleyne|-41.29|0|180.0;Vítězslav Jaroš|-40.51|0|180.0;Kieran Morrison|-41.8|0|180.0;Ármin Pécsi|-42.06|0|180.0;Mikey Moore|-40.77|0|180.0;Altay Bayındır|-43.09|0|180.0;André Onana|-44.11|-13.35|180.0;Jacob Murphy|-41.29|0|180.0;Alex Murphy|-41.8|0|180.0;Harrison Ashby|-41.76|0|175.98;Sean Neave|-40.26|0|180.0;Leo Shahar|-42.06|0|180.0;James Wright|-41.8|-1.01|180.0;Romelle Donovan|-39.49|0|180.0;Ben Chilwell|-40.0|0|180.0;Ben Johnson|-41.03|0|180.0;Sammie Szmodics|-39.74|0|180.0;Leonardo Balerdi|-42.31|0|180.0;Emanuele Lulli|-38.71|0|180.0;Giorgio De Marzi|-41.54|-1.28|180.0;Relja Obrić|-43.34|0|180.0;Bruno Galassi|-42.31|0|180.0;Arthur Theate|-38.2|0|180.0;Samuel Mbangula|-42.31|0|180.0;Matteo Darmian|-41.54|0|180.0;Marco Libra|-40.77|0|180.0;Jay Enem|-41.54|0|180.0;Ricardo Rodríguez|-42.83|0|180.0;Nick Woltemade|-43.09|0|180.0;Pape Matar Sarr|-40.77|0|180.0;CJ Egan-Riley|-43.09|0|180.0;Keito Nakamura|-40.26|0|180.0;A. Gomes Rodríguez|-39.49|0|180.0;Orlando Gill|-39.23|0|180.0;Niels Nkounkou|-42.06|0|180.0;Elye Wahi|-40.0|0|180.0;Melvin Bard|-43.86|0|180.0;Mezian Mesloub|-37.94|0|180.0;Junior Kadile|-38.97|0|180.0;Rayan Fofana|-38.71|0|180.0;Arijon Ibrahimović|-21.83|0|158.11;Ethan Nwaneri|-50.29|0|180.0;Maarten Vandevoordt|-43.9|0|179.1;Ridle Baku|-42.57|-3.04|180.0;Castello Lukeba|-52.34|-7.14|180.0;Rocco Reitz|-43.09|0|180.0;Ezechiel Banzuzi|-40.08|0|167.26;Brajan Gruda|-37.43|0|180.0;Antonio Nusa|-45.4|-1.54|180.0;Christoph Baumgartner|-31.0|0|180.0;Tidiam Gomis|-43.34|0|180.0;Maxime Estève|-42.83|0|180.0;Ørjan Nyland|-44.37|0|180.0;Andrija Maksimović|-40.77|0|180.0;Johan Bakayoko|-44.37|0|180.0;Lukas Klostermann|-38.24|0|175.98;Assan Ouédraogo|-29.2|0|180.0;Arthur Vermeeren|-31.51|0|180.0;El Chadaille Bitshiabu|-33.31|0|180.0;Moussa Diaby|-35.11|0|180.0;Guéla Doué|-27.48|0|161.9;Jeanuël Belocian|-28.54|0|159.36;Ernest Poku|-31.0|0|180.0;Noah Atubolu|-38.97|0|180.0;Lilian Brassier|-32.54|0|180.0;Jean-Mattéo Bahoya|-40.77|0|180.0;Hugo Larsson|-38.24|0|175.98;Badredine Bouanani|-33.31|0|180.0;Zakaria El Ouahdi|-37.69|-68.51|167.26;David Møller Wolfe|-38.6|-65.83|163.21;Pierre-Emerick Aubameyang|-40.77|0|180.0;Raheem Sterling|-96.57|-79.18|180.0;Mostafa Shobeir|-40.0|0|180.0;El Mahdy Soliman|-45.4|0|180.0;Ramy Rabia|-39.49|0|180.0;Mohamed Abdelmonem|-39.78|0|177.53;Mohamed Hany|-40.51|0|180.0;Karim Hafez|-38.97|0|180.0;Tarek Alaa|-40.76|0|175.98;Marwan Attia|-36.73|0|174.47;Mohanad Lasheen|-38.97|0|180.0;Haissem Hassan|-40.26|0|180.0;Ibrahim Adel|-41.54|0|180.0;Mahmoud Saber|-38.46|0|180.0;Mahmoud Marei|-39.23|0|180.0;Sergio Martínez Montero|-39.74|0|180.0;Alexis Ciria Flores|-41.29|0|180.0;Arnau Ortiz Sánchez|-33.87|0|167.26;Obed Vargas|-32.54|0|163.21;Daniel Martinez Moreno|-39.23|0|174.47;Ayyoub Bouaddi|-37.94|0|180.0;Kaden Braithwaite|-50.03|0|180.0;Floyd Samba|-45.66|0|180.0;Tosin Adarabioyo|-38.24|0|175.98;Luca Williams-Barnett|-41.8|0|180.0;Allan Andrade Elias|-39.23|0|180.0;Sávio Moreira de Oliveira|-37.71|0|171.51;Mykhailo Mudryk|-39.23|0|180.0;Exequiel Palacios|-40.51|0|180.0;James Garner|-41.29|0|180.0;Carlos Baleba|-40.77|0|180.0;Estêvão Willian Almeida|-42.31|0|180.0;Yehor Yarmoliuk|-41.54|0|180.0;El Hadji Malick Diouf|-41.54|0|180.0;Nico Elvedi|-32.97|0|164.54;Julio César Enciso|-40.77|0|180.0;Brennan Johnson|-40.51|0|180.0;Hugo Larsson|-38.24|0|175.98;Yann Gboho|-39.23|0|180.0;Thomas Lemar|-38.97|0|180.0;Iñigo Ruiz de Galarreta|-37.23|0|174.47;Pierre-Emerick Aubameyang|-40.77|0|180.0;Daniel Ballard|-42.57|0|180.0;Kevin Danso|-41.29|0|180.0;Marcos Alonso Mendoza|-38.2|-1.19|180.0;Aleix Febas Pérez|-31.09|0|164.54;Jack Hinshelwood|-40.0|0|180.0;Malick Fofana|-40.26|-7.99|180.0;Sergio Carreira Vilariño|-38.24|0|175.98;Leo Román Riquelme|-39.49|0|180.0;Yeremay Hernández Cubas|-41.54|0|180.0;Nahuel Tenaglia|-40.79|0|177.53;Andrés Martín García|-30.31|0|160.62;Iñigo Vicente Elorduy|-34.36|0|165.89;Abel Bretones Cruz|-38.71|0|180.0;Moisés Gómez Bordonado|-41.03|0|180.0;José Luis García Vayá|-35.75|0|171.51;Luis Rioja González|-41.54|0|180.0;Hugo Duro Perales|-39.74|0|180.0;Michael Zetterer|-40.77|0|180.0;Charalampos Kostoulas|-40.26|0|180.0;Dayann Methalie|-41.54|0|180.0;Azor Matusiwa|-40.26|0|180.0;Gustavo Hamer|-38.2|0|180.0;Sorba Thomas|-40.26|0|180.0;Javier Hernández Coarasa|-32.0|0|165.89;Pedro Bigas Rigo|-43.09|0|180.0;Pablo Martínez Andrés|-39.49|0|180.0;David Larrubia Romano|-40.0|0|180.0;Wesley Vinícius França Lima|-40.26|0|180.0;Julian Chabot|-35.76|0|170.07;Nicolas Seiwald|-38.23|0|174.47;Berke Özer|-37.23|0|174.47;Franck Yannick Kessié|-40.77|0|180.0;Isak Hien|-41.8|0|180.0;Jonas Urbig|-41.29|0|180.0;Daniel Svensson|-37.23|0|174.47;Hákon Arnar Haraldsson|-40.77|0|180.0;Viktor Tsygankov|-28.69|0|175.98;Danilo Cataldi|-35.73|0|175.98;Adam Marušić|-42.31|0|180.0;Norberto Gomes Betuncal|-36.4|0|180.0;Łukasz Skorupski|-38.46|0|180.0;Ardian Ismajli|-40.77|0|180.0;Ezequiel Fernández|-24.92|0|147.72;Ramon Hendriks|-41.03|0|180.0;Yehvann Diouf|-39.74|0|180.0;Jonathan Gradit|-39.49|0|180.0;Ângelo Gabriel|-46.94|0|180.0;Charles Vanhoutte|-38.23|0|174.47;Calvin Stengs|-39.49|-1.34|180.0;Atakan Karazor|-38.22|0|172.98;Ngal'ayel Mukau|-39.74|0|180.0;Ethan Mbappé|-40.83|0|179.1;Tiago Carvalho Santos|-39.23|0|180.0;Youssouf Ndayishimiye|-38.71|0|180.0;Ryan Flamingo|-40.51|0|180.0;Nick Olij|-30.21|0|163.21;Diego Villares Yáñez|-41.29|0|180.0;Sebastián Boselli|-39.49|0|180.0;Carles Aleñá Castillo|-40.0|0|180.0;Jeremy Toljan|-40.77|0|180.0;Jon Ander Olasagasti Imizcoz|-36.73|0|172.98;Víctor Chust García|-38.97|0|180.0;Marc Aguado Pallarés|-39.25|0|175.98;Roberto Piccoli|-40.76|0|175.98;Alexander Meyer|-37.74|0|175.98;Janis Blaswich|-39.74|0|180.0;Noël Aséko|-38.26|0|177.53;Nnamdi Collins|-40.77|0|180.0;Lorenz Assignon|-36.24|0|174.47;Nikolas Nartey|-27.77|0|156.88;Stefanos Tzimas|-40.51|0|180.0;Caleb Yirenkyi|-50.29|0|180.0;Christos Mouzakitis|-41.81|0|177.53;Ilyas Ansah|6.63|-47.55|123.4;Yoel Lago Amil|-41.54|0|180.0;Abde Rebbach|-33.36|0|168.65;Nicolás Valentini|-38.97|0|180.0;Oriol Rey Erenas|-32.94|0|165.89;Enzo Bardeli|-34.86|0|180.0;Jens-Lys Cajuste|1.4|-68.25|180.0;Marin Pongračić|-42.06|0|180.0;Andrija Bulatović|-39.49|0|180.0;Abdulelah Al Amri|-44.37|0|180.0;Dion Lopy|-47.2|-4.44|180.0;Gijs Smal|-43.09|0|180.0;Denso Kasius|-39.49|0|180.0;Couhaib Driouech|-35.2|0|179.1;Stefan Bajcetic Maquieira|-43.09|-5.15|180.0;Dimitri Foulquier|-41.54|0|180.0;Zakaria Eddahchouri|-40.51|0|180.0;Ricardo Rodríguez Gil|-39.74|0|180.0;Francho Serrano Gracia|-39.49|0|180.0;Ville Koski|-38.46|0|180.0;Mariano Díaz Mejía|-38.76|0|177.53;Yassir Zabiri|-38.12|-38.45|121.19;Carlos Puga Medina|-41.29|0|180.0;Daniel Lorenzo Guerrero|-39.49|0|180.0;Devis Vásquez|-40.26|0|180.0;Marco Brescianini|-47.2|0|180.0;Christ Ravynel Inao Oulaï|-28.94|0|180.0;Mohamed Kader Meïté|-33.84|0|168.65;Tin Jedvaj|-38.97|0|180.0;Sam Lammers|-37.43|0|180.0;Kiliann Sildillia|-39.8|0|179.1;Tjark Ernst|-32.57|0|161.9;Mats Deijl|-32.97|-50.63|164.54;Florian Kastenmeier|-28.6|0|158.11;Thomas Beelen|-32.19|-18.29|113.7;Bart Nieuwkoop|-24.02|0|105.96;Jesús Vázquez Alcalde|-40.77|0|180.0;Ryunosuke Sato|-39.23|0|180.0;Vanja Drkušić|-40.51|0|180.0;Bil Nsongo|-41.03|0|180.0;Daniel Barcia Rama|-42.06|0|180.0;Juan Miguel Jiménez López|-40.26|0|180.0;Daniel Requena Sánchez|-38.97|0|180.0;Romano Floriani Mussolini|-43.86|0|180.0;Oliver Christensen|-41.29|0|180.0;Rahim Alhassane|-41.03|0|180.0;Sandro Kulenović|-41.29|0|180.0;Patrick Drewes|-37.74|0|175.98;Marc Guiu Paz|-41.54|0|180.0;Kauã Morais|-40.26|0|180.0;Leonidas Stergiou|-40.51|0|180.0;Ameen Al Dakhil|-39.74|0|180.0;Ali Majrashi|-41.03|0|180.0;Anton Gaaei|-31.77|0|180.0;Oliver Edvardsen|-35.11|0|180.0;Elijah Dijkstra|-40.26|0|180.0;Dave Kwakman|-38.71|0|180.0;Iván Azón Monzón|-39.23|0|180.0;Youssef Enríquez Lekhedim|-37.73|0|174.47;Yago de Santiago Alonso|-38.22|0|172.98;Pedro Felipe de Jesus Gomes|-39.8|0|179.1;Juan Carlos Arana Gómez|-30.72|0|161.9;Mathieu Gorgelin|-28.17|0|180.0;Maik Nawrocki|-29.96|0|158.11;Sultan Mandash|-42.27|0|175.98;Mohammed Al Owais|-42.57|0|180.0;Ayman Yahya|-45.14|0|180.0;Abdullah Al Khaibari|-39.1|-35.79|118.35;Hassan Kadesh|-40.51|0|180.0;Dies Janse|-37.43|0|180.0;Adam Smith|-26.95|0|155.68;Veljko Milosavljević|-27.1|0|160.62;Rayan|-25.35|0|153.32;Evanilson|-27.77|0|156.88;Álvaro Ferllo|-42.36|-1.68|179.1;Germán Parreño|-38.2|-8.2|171.51;Bright Ede|-38.22|0|172.98;Lucas Noubi|-39.74|-1.95|180.0;Arnau Comas|-39.78|-9.39|177.53;Giacomo Quagliata|-38.22|0|172.98;Angeliño|-42.57|0|180.0;Adrià Altimira|-42.06|0|180.0;Miguel Loureiro|-41.8|-4.94|180.0;Lorenzo Amatucci|-40.0|-1.81|180.0;Jonathan Asp Jensen|-41.29|-17.84|180.0;Mario Soriano|-40.26|-11.15|180.0;David Mella|-36.73|0|171.51;Luismi Cruz|-35.29|-7.92|168.65;Alex Borto|-34.86|0|180.0;Manuel Ángel|-23.03|0|180.0;Gonzalo García|-26.04|-0.03|170.07;Kevin|-6.57|0|180.0;Melvin Bard|-43.86|0|180.0;Jean-Mattéo Bahoya|-40.77|0|180.0;Mateo Joseph|15.03|0|180.0;Ángel Fortuño|-39.49|0|180.0;Andoni Gorosabel|-44.11|-6.96|180.0;Clemens Riedel|-39.74|0|180.0;Leandro Cabrera|-40.51|0|180.0;Unai Núñez|-40.26|0|180.0;Roger Hinojo|-40.51|0|180.0;Urko González de Zárate|-37.94|0|180.0;Edu Expósito|-39.23|0|180.0;Pol Lozano|-38.46|0|180.0;Álex Calatrava|-38.97|0|180.0;Rafel Bauzà|-36.91|0|180.0;Javi Puado|-44.11|0|180.0;Roberto Fernández|-43.09|0|180.0;Pere Milla|-37.43|0|180.0;Bryan Zaragoza|-38.97|0|180.0;Jofre Carreras|-36.4|0|180.0;Kike García|-42.06|0|180.0;Michael Svoboda|-35.37|-7.2|180.0;Costinha|-50.59|0|167.26;Jaouen Hadjam|-40.51|-1.16|180.0;Chema Andrés|-43.34|-7.64|180.0;Zadok Yohanna|-42.06|0|180.0;Femi Azeez|-40.51|0|180.0;Promise David|-27.4|-17.43|180.0;Simon Moore|1.66|-5.73|180.0;Melker Ellborg|-18.66|-11.21|180.0;Reinildo|-53.89|-3.56|180.0;Jules Ahoka|-25.83|-0.61|165.89;Romaine Mundle|-0.36|0|163.21;Ainsley Maitland-Niles|-35.89|0|180.0;Charly Alcaraz|-28.81|0|163.21;Julen Agirrezabala|-46.17|-3.27|180.0;Facundo González|-34.6|0|180.0;Manu Hernando|-16.86|-10.77|180.0;Pablo Ramón|-22.51|-20.39|180.0;Jorge Salinas|25.31|-63.59|180.0;Álvaro Mantilla|-41.54|-13.35|180.0;Maguette Gueye|-43.6|-94.31|180.0;Íñigo Sainz-Maza|-45.6|-25.29|147.72;Sergio Canales|-39.67|-19.37|171.51;Giorgi Guliashvili|-73.12|-59.07|174.47;Iván Martín|-20.96|0|141.53;Jeanuël Belocian|-28.54|0|159.36;Matteo Prati|-16.34|-6.03|180.0;André Almeida|-31.0|0|180.0;Iker Luque|-33.47|0|163.21;Pablo García|-37.23|0|172.98;Asier Villalibre|-47.71|0|180.0;Sergio Herrera|-44.11|0|180.0;Aitor Fernández|-39.74|0|180.0;Jorge Herrando|-41.03|0|180.0;Diego Rico|-36.4|0|180.0;Valentin Rosier|-38.97|0|180.0;Enzo Boyomo|-41.03|-5.32|180.0;Alejandro Catena|-39.74|0|180.0;Iñigo Arguibide|-44.11|0|180.0;Rockson Yeboah|-45.66|0|180.0;Lucas Torró|-39.49|0|180.0;Jon Moncayola|-34.6|0|180.0;Iker Muñoz|-40.26|0|180.0;Aimar Oroz|-38.71|-0.49|180.0;Rubén García|-43.34|0|180.0;Mauro Echegoyen|-41.8|0|180.0;Asier Osambela|-40.77|0|180.0;Raúl García|-39.49|0|180.0;Kike Barja|-39.23|0|180.0;Raúl Moro|-41.03|0|180.0;Carlos López|-23.23|0|147.72;Fernando Calero|-32.18|0|159.36;Diego Murillo|-34.81|0|168.65;Juan Berrocal|-38.46|0|180.0;Ángel Recio|-38.22|0|172.98;Einar Galilea|-28.27|0|164.54;Álex Pastor|-17.46|0|146.65;Adam Aznou|-38.46|0|180.0;José Salinas|-31.96|0|167.26;Rafita Garrido|-33.74|0|174.47;Izan Merino|-37.22|0|168.65;Carlos Dotor|-31.65|0|161.9;Ramón Enríquez|-28.35|0|154.49;Rafa Rodríguez|-31.18|0|161.9;Joaquín Muñoz|-37.23|0|172.98;Juan Cruz|-30.36|0|159.36;Chupe|-29.33|0|161.9;Eneko Jauregi|-30.31|0|160.62;Remi Matthews|-41.03|0|180.0;Axel Disasi|-50.8|0|180.0;Honest Ahanor|-49.0|-18.25|180.0;Óscar Mingueza|-42.31|0|180.0;Quinten Timber|-38.46|0|180.0;Zavier Gozo|-41.03|0|180.0;Darío Osorio|-23.29|0|180.0;Finlay Herrick|-20.71|-0.08|180.0;Morato|-15.57|0|180.0;Adama Boiro|-32.29|0|180.0;Ollie Scarles|-9.14|0|180.0;Joël Veltman|-15.83|0|180.0;Airidas Golambeckis|-42.31|-0.25|180.0;Ezra Mayers|-22.0|0|180.0;Edson Álvarez|-20.71|0|180.0;Arne Engels|-37.43|0|180.0;Divine Mukasa|-24.57|0|180.0;Mohamadou Kanté|-68.54|-65.85|180.0;Keiber Lamadrid|-18.66|0|180.0;Joël Piroe|-12.49|0|180.0;Manor Solomon|-8.11|0|180.0;Pablo|-20.97|0|180.0;Maxwel Cornet|-41.54|0|180.0;Edvin Austbø|-28.17|0|180.0;Joshua Ajala|-26.11|-0.4|180.0;Ben Wilson|-36.91|-8.84|180.0;Dan Bentley|-46.69|0|180.0;Ethan Pinnock|-42.57|-12.12|180.0;Stephen Mfuni|-46.43|0|180.0;Jake Bidwell|-58.51|-102.92|180.0;Luke Woolfenden|-15.83|0|180.0;Josh Eccles|-42.83|0|180.0;Haji Wright|-9.14|0|114.99;Taiwo Awoniyi|-27.74|0|149.91;Sidiki Cherif|-34.86|0|180.0;Lionel Messi|-40.51|-0.63|180.0";
    const SHIELD_ART_FIT = (()=>{const m={};String(SHIELD_ART_FIT_RAW).split(";").forEach(e=>{const p=e.split("|");
      if(p.length===4&&p[0])m[p[0]]={left:p[1]+"%",top:p[2]+"%",width:p[3]+"%"};});return m;})();
    /* كروت الجولد اللي ليها صورة مقطوعة: الشباك الافتراضي كان بيقص الراس من فوق
       (الصورة كانت بتتحط بعرض الشباك وملزوقة في أوله). الخريطة دي فيها موضع/مقاس
       لكل لاعب: عرض الراس ثابت ~185px على كارت 700، والراس تحت حد الشباك بـ9%. */
    const SHIELD_GOLD_FIT_RAW = "Bruno Fernandes|-19.62|9.0|146.83;Gabriel|-29.42|3.48|157.78;Alexander Isak|-21.46|9.0|146.83;Bukayo Saka|5.85|9.0|120.13;Marc Cucurella|-4.88|6.71|110.5;Emiliano Martínez|-15.90|9.0|138.49;Jamal Musiala|-14.17|9.0|123.4;Jan Oblak|-27.37|9.0|153.21;Lautaro Martínez|-1.0|5.6|102.0;Robert Lewandowski|-23.13|9.0|144.81;Alessandro Bastoni|-17.37|9.0|141.58;Alexis Mac Allister|-10.68|9.0|126.86;Bradley Barcola|-15.86|9.0|128.92;Cole Palmer|-12.10|9.0|128.92;David Alaba|13.71|9.0|108.61;Antoine Semenyo|23.65|9.0|96.99;Ricardo Horta|-12.73|9.0|127.37;Rayan Cherki|-24.00|9.0|151.02;Rayan Aït-Nouri|-13.95|9.0|130.51;Milan Škriniar|-22.33|9.0|151.74;Lucas Hernández|-20.48|9.0|96.99;Reece James|10.94|9.0|115.75;David Raya|-26.53|9.0|150.3;Declan Rice|-18.83|9.0|137.89;Jonathan Tah|-18.3|9.0|144.81;José María Giménez|-29.42|9.0|156.23;Jules Koundé|-24.62|9.0|143.5;Julián Alvarez|-16.84|9.0|132.14;Kevin De Bruyne|-6.69|9.0|107.14;Marquinhos|-9.10|9.0|115.32;Martin Ødegaard|-16.52|9.0|118.78;Mike Maignan|-24.02|9.0|143.5;Moisés Caicedo|-29.29|8.49|160.99;Nicolò Barella|-22.56|9.0|136.7;Omar Marmoush|-7.75|9.0|124.86;Serhou Guirassy|-33.36|9.0|168.69;Victor Osimhen|-28.88|8.22|163.48;Viktor Gyökeres|-19.14|9.0|133.82;William Saliba|-29.81|9.0|157.0;Yann Sommer|-23.53|9.0|100.05;Antonio Rüdiger|-27.57|9.0|158.57;Bruno Guimarães|-14.96|9.0|133.25;Gregor Kobel|-23.53|9.0|100.05;Ibrahima Konaté|-22.4|9.0|150.3;Nico Williams|-9.59|9.0|122.45;Ollie Watkins|-1.41|9.0|108.61;Paulo Dybala|-1.03|9.0|109.36;Rafael Leão|-27.10|9.0|153.95;Rúben Dias|-14.65|9.0|131.05;Willian Pacho|-11.38|9.0|148.2;Antoine Griezmann|-20.36|9.0|139.1;Dani Olmo|-23.43|9.0|149.6;Désiré Doué|-25.59|9.0|126.86;Ederson|-9.18|9.0|113.27;Fabián Ruiz|-17.43|9.0|130.51;Granit Xhaka|-12.35|9.0|129.45;Éderson|-9.18|9.0|113.27;Joan García|1.76|9.0|157.7;Pau Cubarsí|-9.81|9.0|123.52;Pedri|-8.12|9.0|117.81;Rodri|-31.01|9.0|183.91;Lamine Yamal|-20.6|9.0|146.83;Raphinha|-28.33|9.0|153.09;Thibaut Courtois|-63.69|9.0|177.87;Jude Bellingham|-2.86|9.0|133.34;Federico Valverde|-29.99|9.0|184.16;Kylian Mbappé|-27.37|9.0|144.06;Cristiano Ronaldo|-24.49|8.79|155.67;Neymar|15.49|8.87|94.16;Erling Haaland|-76.42|9.0|243.73;Luka Modrić|-36.33|9.0|132.32;Virgil Van Dijk|-17.45|9.0|151.81;Michael Olise|-19.56|9.0|115.81;Mohamed Salah|-4.1|9.0|108.54;Ousmane Dembélé|-19.91|9.0|139.51;Harry Kane|-36.52|9.0|134.06;Vitinha|-34.08|9.0|150.7;Enzo Fernández|6.31|9.0|80.71;Manuel Neuer|-11.88|9.0|119.58;Achraf Hakimi|-24.72|9.0|154.96;Gianluigi Donnarumma|-12.60|9.0|174.52;Florian Wirtz|-44.41|9.0|179.04;Khvicha Kvaratskhelia|-17.65|9.0|137.76;Joshua Kimmich|-15.14|9.0|124.86;Nuno Mendes|-25.1|9.0|147.31;Iliman Ndiaye|6.48|5.96|127.37;Jack Grealish|-22.0|3.58|148.2;João Neves|-20.52|3.73|144.16;Leon Goretzka|-21.92|3.7|144.81;Marcus Thuram|-9.06|3.87|140.33;N'Golo Kanté|-23.45|3.55|148.89;Nico Schlotterbeck|-29.7|2.92|166.04;Patrik Schick|-32.73|2.96|165.18;Phil Foden|-30.19|3.34|154.7;Péter Gulácsi|-22.98|3.68|145.48;Rodrygo|-10.42|4.32|127.88;Ryan Gravenberch|-37.06|3.6|169.6;Scott McTominay|-14.66|4.06|134.95;Theo Hernández|-26.03|3.28|156.23;Unai Simón|-33.34|7.4|167.8;Youri Tielemans|-31.1|3.66|167.8;Alexander Sørloth|-18.01|3.84|140.95;Alphonso Davies|-20.96|3.7|144.81;Aurélien Tchouaméni|2.49|4.21|131.05;Bernardo Silva|-28.62|2.95|158.57;Christian Pulisic|-21.32|3.7|144.81;Cody Gakpo|-29.42|6.17|161.81;Jordan Pickford|-4.26|4.6|120.13;João Cancelo|-22.84|3.45|151.74;Joško Gvardiol|9.85|6.06|80.29;Rúben Neves|-31.89|2.99|164.32;Sancet|-29.42|3.02|163.48;Sergej Milinković-Savić|-29.15|3.2|158.57;Willi Orbán|-10.84|4.26|129.45;Wojciech Szczęsny|-29.15|4.53|165.18;Xavi Simons|-21.82|5.96|146.83;Álex Baena|-18.6|4.06|134.95;Angelo Stiller|-13.92|4.14|132.7;Anthony Gordon|-5.39|4.89|112.46;Balde|-34.18|3.39|167.8;Benjamin White|-29.96|3.05|162.64;Boubacar Kamara|-28.14|3.39|153.21;Dejan Kulusevski|-37.85|2.62|174.25;Dávid Hancko|-28.05|2.96|165.18;Eberechi Eze|-21.68|2.1|149.6;Ferran Torres|-24.98|8.3|147.51;Gianluca Mancini|-26.57|8.01|155.46;Henrikh Mkhitaryan|-23.19|3.42|152.47;Jarrod Bowen|-32.98|4.56|164.32;Julian Brandt|8.89|5.93|83.9;Kingsley Coman|-22.13|3.68|145.48;Leandro Trossard|-33.26|3.25|164.32;Lucas Torreira|-16.58|4.02|136.11;Matheus Cunha|-28.36|3.17|159.37;Matz Sels|-39.01|2.62|174.25;Mikel Merino|-26.32|8.26|154.7;Oliver Baumann|-29.41|3.5|150.3;Piero Hincapié|-30.97|3.31|155.46;Sadio Mané|-24.63|5.4|151.02;Zubimendi|-28.25|6.76|156.23;Álex Remiro|-18.23|3.89|139.71;Alessandro Buongiorno|-24.97|3.26|157.0;Ante Budimir|-16.43|3.82|141.58;Aymeric Laporte|-23.18|3.53|149.6;Brahim|-28.37|7.01|156.23;Charles De Ketelaere|-13.08|3.96|137.89;Chris Wood|-37.27|6.78|174.25;Cristian Romero|-31.08|6.64|165.18;David Raum|-31.08|2.96|165.18;Dean Huijsen|-24.55|3.53|149.6;Denis Zakaria|-30.22|3.14|160.17;Emre Can|-27.51|7.7|163.48;Ezri Konsa|-31.86|6.41|162.64;Fabian Schär|-12.95|4.19|131.59;Fabinho|-32.29|1.01|157.0;Felix Nmecha|-21.92|3.7|144.81;Kai Havertz|-27.03|3.17|159.37;Marc Guéhi|-25.65|3.5|150.3;Mason Greenwood|-17.36|3.6|147.51;Maximilian Mittelstädt|-18.97|3.91|139.1;Micky van de Ven|-27.09|3.34|154.7;Milos Kerkez|-9.76|4.26|129.45;Morgan Rogers|-23.82|3.42|152.47;Pedro Porro|-35.36|4.41|169.6;Sven Botman|-29.95|6.72|159.37;Waldemar Anton|-33.83|2.96|165.18;Yassine Bounou|-16.8|4.06|134.95;Ángel Di María|-39.09|5.47|170.51;Andrej Kramarić|-31.13|3.6|147.51;Corentin Tolisso|-42.73|-0.74|185.46;Evan Ndicka|-21.75|8.32|143.5;Giuliano|-25.86|3.42|152.47;Ivan Perišić|-29.92|3.42|152.47;Ivan Toney|-21.86|7.32|151.02;Karim Adeyemi|4.97|5.6|93.0;Brice Samba|-23.56|3.65|146.15;Deniz Undav|-32.21|2.89|166.92;Harry Maguire|-20.05|3.87|140.33;Marcel Sabitzer|-33.28|4.8|165.18;Leandro Paredes|-39.89|5.29|179.18;Dominik Szoboszlai|-1.89|4.75|116.17;Fermín|-1.83|4.5|122.92;Bryan Mbeumo|0.64|6.63|135.53;Lisandro Martínez|-27.4|3.47|151.02;Dayot Upamecano|-28.61|8.23|160.99;Luis Díaz|-22.56|3.82|141.58;Mateo Kovačić|-34.74|3.68|145.48;James Maddison|-31.0|6.48|158.57;Sandro Tonali|-19.77|7.21|140.95;Éder Militão|-13.28|4.28|128.92;Arda Güler|-17.66|3.84|140.95;Eduardo Camavinga|-22.34|8.07|146.15;Trent Alexander-Arnold|-20.73|3.47|151.02;Denzel Dumfries|-23.84|3.17|159.37;Hugo Ekitiké|-20.4|3.8|142.22;Jeremie Frimpong|-7.0|4.87|112.86;Giorgi Mamardashvili|-21.41|3.68|145.48;Frenkie de Jong|-19.68|3.73|144.16;Gavi|-14.98|3.98|137.29;Bremer|-22.91|3.28|156.23;Matthijs de Ligt|-16.12|4.38|126.35;Jurriën Timber|-11.99|4.34|127.37;Isco|-19.66|3.65|146.15;Diogo Costa|-30.83|2.83|168.69;De Gea|-21.32|3.45|151.74;Adrien Rabiot|-33.53|5.08|164.32;Dean Henderson|-26.39|3.47|151.02;Jean-Philippe Mateta|-27.3|6.98|158.57;Remo Freuler|-15.8|3.14|160.17;Jonathan Burkardt|-20.98|3.87|140.33;Riccardo Orsolini|-23.90|3.37|153.95;Son Heung Min|-27.58|3.23|157.78;Kaoru Mitoma|-13.69|4.14|132.7;Konrad Laimer|-23.62|6.84|151.02;Kim Min Jae|-21.75|3.75|143.5;Rodrigo De Paul|-28.38|7.52|155.46;Mattia Zaccagni|-20.76|3.73|144.16;Mikel Oyarzabal|-24.67|3.53|149.6;Marc-André ter Stegen|-26.38|3.45|151.74;Antony|-19.92|3.34|142.22;Murillo|-36.29|7.36|171.43;Trincão|-14.26|4.45|124.37;Gerard Moreno|-11.52|4.24|129.98;Galeno|-28.13|3.34|154.7;Danilo Pereira|-31.0|7.75|157.78;Koen Casteels|-25.05|3.37|153.95;Mateo Retegui|-19.9|3.91|139.1;Mohamed Simakan|-26.45|6.8|125.85;Yannick Carrasco|-37.07|7.32|176.19;Ibañez|-25.92|3.53|149.6;Nacho Fernández|-25.07|3.39|153.21;Iago Aspas|-38.34|4.18|178.17;Vangelis Pavlidis|-30.48|6.72|159.37;Matthias Ginter|-25.75|3.26|157.0;Edmond Tapsoba|-7.9|4.9|112.06;Aleix García|-29.15|3.11|160.99;Grimaldo|-19.02|8.1|141.58;Ademola Lookman|-17.91|6.59|137.89;Morten Hjulmand|-20.48|3.84|140.95;Pablo Barrios|-20.48|3.84|140.95;Koke|-31.68|6.85|168.69;Robin Le Normand|-17.16|4.21|131.05;Amir Rrahmani|-14.53|4.17|132.14;Stanislav Lobotka|-14.73|3.89|139.71;Ivan Provedel|-9.34|3.63|146.83;Manuel Akanji|-14.26|7.49|135.53;John Stones|-18.13|3.84|140.95;Alex Meret|-21.30|3.6|147.51;Manuel Locatelli|-15.47|8.16|131.59;Mattéo Guendouzi|2.09|5.12|106.07;Marco Carnesecchi|-18.48|3.84|140.95;Rui Silva|-38.33|7.08|172.36;Stefan de Vrij|-19.44|3.73|144.16;Vivian|-18.19|3.98|137.29;Mile Svilar|-14.46|3.96|137.89;Orkun Kökçü|-19.41|3.58|148.2;Dušan Vlahović|-14.65|3.82|141.58;Alexander Nübel|-25.07|3.55|148.89;Domenico Berardi|-13.06|3.91|139.1;David Neres|-14.64|4.17|132.14;Florian Thauvin|-30.81|2.92|166.04;Morgan Gibbs-White|-21.13|3.65|146.15;Kalidou Koulibaly|-37.49|1.57|166.92;Hakan Çalhanoğlu|-32.88|6.81|172.36;Federico Dimarco|-20.36|3.91|139.1;Giovanni Di Lorenzo|-28.88|3.05|162.64;Khéphren Thuram|2.76|3.52|143.5;Marcos Llorente|-25.57|3.37|153.95;Tijjani Reijnders|-26.35|3.15|153.21;Kamil Grabara|-24.54|3.37|153.95;Romelu Lukaku|-7.88|3.75|143.5;Xavi Espart|-19.56|6.16|137.29;Eric García|-27.84|6.74|157.78;Brian Fariñas|-19.44|3.73|144.16;Ronald Araújo|-16.07|3.96|137.89;Pablo Fornals|-23.86|3.7|144.81;Abde Ezzalzouli|-11.95|4.36|126.86;Lee Kang-in|-26.39|3.47|151.02;Jonathan David|-23.43|4.43|143.5;Youssouf Fofana|-36.29|5.73|171.43;Thomas Müller|-28.01|3.39|153.21;Riyad Mahrez|-26.22|7.98|160.17;Dani Carvajal|-23.03|3.39|153.21;Casemiro|-38.24|2.55|176.19;Iñaki Williams|-31.82|3.14|160.17;Moleiro|-27.31|6.74|157.78;Nicolas Pépé|7.25|4.38|126.35;Carlos Romero|-22.21|1.42|148.89;Pape Gueye|-39.27|2.83|168.69;Ayoze|-23.34|3.45|151.74;David Soria|-32.19|2.92|166.04;Álvaro García|-34.6|2.69|172.36;Andrei Rațiu|-28.35|3.14|160.17;Borja Iglesias|-34.86|4.64|171.43;Elliot Anderson|-23.93|8.52|149.6;Jérémy Doku|-15.7|4.3|128.4;Nico O'Reilly|-13.35|4.49|123.4;Matheus Nunes|-24.67|3.53|149.6;Abdukodir Khusanov|-23.15|7.57|150.3;Gerónimo Rulli|-33.69|2.57|155.46;Igor Thiago|-38.62|4.06|172.36;Mamadou Sangaré|-33.32|2.1|166.92;Michael Kayode|-35.75|7.08|172.36;Caoimhín Kelleher|-26.82|3.31|155.46;Mathias Jensen|-19.69|4.04|135.53;Mikkel Damsgaard|-21.37|3.65|146.15;Alex Scott|-21.03|6.49|143.5;Adrien Truffert|-26.51|5.72|158.57;Eli Junior Kroupi|-21.51|6.41|148.2;Antonee Robinson|-16.56|4.22|130.51;Alex Iwobi|-25.75|5.75|157.0;Ousmane Diomande|-21.57|4.41|151.74;Neco Williams|-18.64|3.87|140.33;Harry Wilson|-26.4|7.09|150.3;Anton Stach|-22.8|3.63|146.83;Ethan Ampadu|-16.8|8.79|134.95;Adam Wharton|-29.68|5.49|157.78;Ismaïla Sarr|-24.49|3.6|147.51;Chris Richards|-2.35|5.32|100.68;Kiernan Dewsbury-Hall|-30.23|7.2|161.81;James Tarkowski|-27.4|3.47|151.02;Robin Roefs|-21.16|3.34|154.7;Nordi Mukiele|-31.04|4.11|161.81;Omar Alderete|-34.38|4.53|165.18;Noah Sadiki|-26.5|1.14|159.37;Enzo Le Fée|-26.12|6.34|151.74;Lewis Hall|-27.85|6.76|156.23;Tino Livramento|-20.44|3.82|141.58;Malick Thiaw|-29.15|7.75|157.0;Joelinton|-24.99|3.28|156.23;Harvey Barnes|-24.88|3.47|151.02;Yoane Wissa|-39.42|8.16|176.19;John McGinn|-32.1|5.41|160.99;Amadou Onana|-35.46|4.61|172.36;Matty Cash|-32.02|4.03|156.23;Pau Torres|-16.29|5.61|133.25;Johan Manzambi|-13.98|5.22|132.14;Emiliano Buendía|-35.14|4.91|171.43;Bart Verbruggen|-28.09|3.17|159.37;Luka Vušković|-25.55|6.79|154.7;Ferdi Kadıoğlu|-10.48|4.54|121.98;Yankuba Minteh|-32.57|7.24|157.78;Riccardo Calafiori|-22.62|5.3|145.48;Christos Tzolis|-19.3|3.84|140.95;Noni Madueke|-37.47|7.35|172.36;João Pedro|-33.24|3.54|163.48;Maxence Lacroix|-33.89|1.72|157.78;Pedro Neto|-26.2|1.93|148.2;Levi Colwill|-20.73|4.19|131.59;Danny Welbeck|-29.96|6.18|160.99;Federico Chiesa|-19.72|3.75|143.5;Senne Lammens|-18.42|4.08|134.38;Marcus Rashford|-23.6|3.45|151.74;Benjamin Šeško|-31.33|5.62|163.48;Kobbie Mainoo|-16.35|4.06|134.95;Andrey Santos|-26.89|3.47|151.02;Noussair Mazraoui|-17.53|5.53|145.48;Marcos Senesi|-31.28|3.17|159.37;Mohammed Kudus|-16.48|4.5|122.92;Jan Paul van Hecke|-26.39|3.47|151.02;Mateus Fernandes|-27.89|6.82|152.47;Andrew Robertson|-34.51|5.22|169.6;Mario Gila|-23.84|3.17|159.37;Alexis Saelemaekers|-17.5|3.98|137.29;Gonçalo Ramos|-15.14|3.87|140.33;Fikayo Tomori|-23.82|7.51|156.23;Matteo Gabbia|-17.50|3.77|142.86;Kenan Yıldız|-11.92|4.21|131.05;Pierre Kalulu|-8.74|3.73|144.16;Weston McKennie|-6.47|4.72|117.03;Andrea Cambiaso|-18.74|3.55|148.89;Guglielmo Vicario|-11.96|4.24|129.98;Francisco Conceição|-23.38|3.37|153.95;Leonardo Spinazzola|-14.35|3.39|153.21;Vanja Milinković-Savić|-24.56|6.08|153.21;Matteo Politano|-34.63|2.83|168.69;Donyell Malen|-30.29|4.61|172.36;Bryan Cristante|-23.85|6.83|151.74;Mario Hermoso|-4.49|4.78|115.32;Matías Soulé|-21.81|3.53|149.6;Davide Frattesi|-30.11|8.47|166.04;Piotr Zieliński|-12.74|4.12|133.25;Carlos Augusto|-20.14|3.5|150.3;Curtis Jones|-9.22|4.64|119.23;Benjamin Pavard|-15.73|3.96|137.89;Djed Spence|-19.12|3.75|143.5;Nikola Vlašić|-21.48|3.47|151.02;Nico Paz|-12.43|4.22|130.51;Luis Milla|-21.14|3.82|141.58;Trevoh Chalobah|-16.61|5.43|160.17;Elia Caprile|-25.07|3.39|153.21;Christopher Nkunku|-23.83|4.14|145.48;Daniel Muñoz|-27.89|3.45|151.74;Michele Di Gregorio|-23.01|3.14|160.17;Alessio Romagnoli|-28.88|3.05|162.64;Marten de Roon|-16.36|3.89|139.71;Moise Kean|-11.11|7.94|133.82;Warren Zaïre-Emery|-31.83|5.41|160.99;Matvey Safonov|-18.51|3.91|139.1;Maghnes Akliouche|-10.91|4.69|117.9;Lucas Chevalier|-39.36|2.59|175.22;Lucas Digne|-43.83|1.24|187.66;Illia Zabarnyi|-21.55|7.86|142.86;Amine Gouiri|-34.95|1.79|174.25;Pierre-Emile Højbjerg|-28.1|3.23|157.78;Nayef Aguerd|-19.66|3.65|146.15;Lamine Camara|-29.95|3.14|160.17;Folarin Balogun|-36.38|2.89|166.92;Dominik Greif|-31.96|2.83|168.69;Moussa Niakhaté|-44.23|4.8|188.78;Loïs Openda|-25.01|1.58|155.46;Benjamin André|-36.53|6.29|170.51;Matthieu Udol|-42.81|1.88|186.55;Robin Risser|-30.8|6.64|165.18;Ismael Saibari|-28.35|8.24|160.17;Aleksandar Pavlović|-21.51|3.75|143.5;Serge Gnabry|-6.09|4.94|110.89;Nathaniel Brown|-10.17|4.41|125.35;Josip Stanišić|-29.97|3.02|163.48;Julian Ryerson|-29.69|3.11|160.99;Joey Veerman|-28.65|3.45|151.74;Maximilian Beier|-21.37|3.65|146.15;Miguel Gutiérrez|-18.22|4.04|135.53;Ibrahim Maza|-22.44|3.73|144.16;Ritsu Doan|-18.06|4.02|136.11;Ermedin Demirović|-33.3|7.68|166.04;Vladimír Coufal|-30.45|3.31|155.46;Kaishū Sano|-14.21|4.47|123.88;Nadiem Amiri|-32.64|3.11|160.99;Mauro Júnior|-7.68|3.96|137.89;Jerdy Schouten|-21.51|3.58|148.2;Salem Al Dawsari|-37.61|2.59|175.22;Youssef En-Nesyri|-30.81|2.92|166.04;João Félix|-7.46|4.7|117.46;Iñigo Martínez|-16.75|4.04|135.53;Bento|-32.36|3.14|160.17;Édouard Mendy|-30.46|3.26|157.0;Merih Demiral|-28.35|3.14|160.17;Julián Quiñones|-14.97|4.41|125.35;Fredrik Aursnes|-24.61|4.9|151.74;Anatoliy Trubin|-22.74|7.78|153.95;Dodi Lukébakio|-39.95|7.28|180.19;Andreas Schjelderup|-11.77|4.5|122.92;Victor Froholdt|-23.26|3.6|147.51;Jakub Kiwior|-19.62|3.63|146.83;Jan Bednarek|-26.05|3.31|155.46;Gabri Veiga|-18.74|3.8|142.22;Alan Varela|-23.77|3.37|153.95;Barış Alper Yılmaz|-27.63|3.42|152.47;Gabriel Sara|-24.14|3.75|143.5;Uğurcan Çakır|-13.86|4.02|136.11;Davinson Sánchez|-27.59|3.28|156.23;Leroy Sané|-20.56|8.77|147.51;Marco Asensio|-24.49|8.75|155.46;Vedat Muriqi|-20.95|3.84|140.95;Nathan Aké|-10.52|4.06|129.45;Ayoub El Kaabi|-31.0|1.72|157.78;Rodrigo Zalazar|-33.85|2.92|166.04;Maximiliano Araújo|-22.17|3.7|144.81;Gonçalo Inácio|-33.74|2.69|172.36;Yan Diomande|-22.76|4.3|128.4;Álvaro Carreras|-1.83|4.89|112.46;Andriy Lunin|-30.52|2.99|164.32;Takefusa Kubo|-11.7|4.43|124.86;Juan Musso|-26.09|3.6|147.51;Johnny Cardoso|-23.05|3.63|146.83;Giovani Lo Celso|-29.71|2.76|170.51;Hans Vanaken|-27.86|8.51|155.46;Pedro Gonçalves|-14.07|4.12|133.25;Gabriel Martinelli|-31.09|2.63|166.92;Nick Woltemade|-4.55|4.64|119.23;Castello Lukeba|-23.37|3.7|144.81;Antonio Nusa|-23.48|3.58|148.2;Christoph Baumgartner|-33.78|3.02|163.48;Moussa Diaby|-36.52|6.88|166.92;Ayyoub Bouaddi|-1.80|5.16|105.01;Sávio Moreira de Oliveira|21.12|6.97|55.44;Exequiel Palacios|-34.39|2.34|160.99;Carlos Baleba|-23.35|3.68|145.48;Wesley Vinícius França Lima|-16.88|3.91|139.1;Reinildo|-32.44|2.99|164.32;Óscar Mingueza|-28.35|6.2|160.17;Lionel Messi|-27.57|3.2|158.57;Kouadio Manu Koné|3.53|6.93|99.65;André-Franck Zambo Anguissa|-34.2|8.24|169.2;Nick Pope|6.31|8.72|93.35;Federico Gatti|-6.70|4.15|113.74;Conor Bradley|0.00|7.49|102.03;Endrick|-47.27|2.38|178.81";
    const SHIELD_GOLD_FIT = (()=>{const m={};String(SHIELD_GOLD_FIT_RAW).split(";").forEach(e=>{const p=e.split("|");
      if(p.length===4&&p[0])m[p[0]]={left:p[1]+"%",top:p[2]+"%",width:p[3]+"%"};});return m;})();
    let shieldUid = 0;
    const shieldSlug = v => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    function shieldTierOf(r) { return SHIELD_TIERS.find(t => r >= t.min) || SHIELD_TIERS[SHIELD_TIERS.length - 1]; }
    /* ===== وش الكارت =====
       وش الكارت هو درع الباك بتاع نفس فئة التقييم: نفس أصول دروع طارق الستة
       (assets/pack-art) بعد ما اتصدّرت بمقاس أصل الكارت 700×854.
       الصورة الشفافة للاعب جوّه الدرع، والباقي كله من الكود والداتا:
       التقييم، المركز، المراكز البديلة، الاسم، لوجو النادي والمنتخب.
       كارت الأيقون: صورة اللاعب بس أبيض وأسود. */
    /* ١٨ ديسمبر ٢٠٢٦ (قرار طارق): كارت الجولد المطبوع من الكارت ميكر (٧٠٠×٩٤٥) — الاسم والتقييم
       والأرقام والصور والنادي والعلم كلهم جوّه الصورة. الصورة بتحل محل الطبقات الحيّة، بس
       الكلاس بيتحط بعد ما الصورة تتحمّل فعلاً (onload) عشان لو الملف مش موجود الكارت مايفضاش. */
    const GOLD_ART_RAW = "Bruno Fernandes|assets/custom-cards/gold-art-v2/bruno-fernandes.webp;Gabriel|assets/custom-cards/gold-art-v2/gabriel.webp;Alexander Isak|assets/custom-cards/gold-art-v2/alexander-isak.webp;Bukayo Saka|assets/custom-cards/gold-art-v2/bukayo-saka.webp;Marc Cucurella|assets/custom-cards/gold-art-v2/marc-cucurella.webp;Emiliano Martínez|assets/custom-cards/gold-art-v2/emiliano-martinez.webp;Jamal Musiala|assets/custom-cards/gold-art-v2/jamal-musiala.webp;Jan Oblak|assets/custom-cards/gold-art-v2/jan-oblak.webp;Lautaro Martínez|assets/custom-cards/gold-art-v2/lautaro-martinez.webp;Robert Lewandowski|assets/custom-cards/gold-art-v2/robert-lewandowski.webp;Alessandro Bastoni|assets/custom-cards/gold-art-v2/alessandro-bastoni.webp;Alexis Mac Allister|assets/custom-cards/gold-art-v2/alexis-mac-allister.webp;Bradley Barcola|assets/custom-cards/gold-art-v2/bradley-barcola.webp;Cole Palmer|assets/custom-cards/gold-art-v2/cole-palmer.webp;David Alaba|assets/custom-cards/gold-art-v2/david-alaba.webp;Antoine Semenyo|assets/custom-cards/gold-art-v2/antoine-semenyo.webp;Ricardo Horta|assets/custom-cards/gold-art-v2/ricardo-horta.webp;Rayan Cherki|assets/custom-cards/gold-art-v2/rayan-cherki.webp;Rayan Aït-Nouri|assets/custom-cards/gold-art-v2/rayan-ait-nouri.webp;Milan Škriniar|assets/custom-cards/gold-art-v2/milan-skriniar.webp;Lucas Hernández|assets/custom-cards/gold-art-v2/lucas-hernandez.webp;Reece James|assets/custom-cards/gold-art-v2/reece-james.webp;David Raya|assets/custom-cards/gold-art-v2/david-raya.webp;Declan Rice|assets/custom-cards/gold-art-v2/declan-rice.webp;Jonathan Tah|assets/custom-cards/gold-art-v2/jonathan-tah.webp;José María Giménez|assets/custom-cards/gold-art-v2/jose-maria-gimenez.webp;Jules Koundé|assets/custom-cards/gold-art-v2/jules-kounde.webp;Julián Alvarez|assets/custom-cards/gold-art-v2/julian-alvarez.webp;Kevin De Bruyne|assets/custom-cards/gold-art-v2/kevin-de-bruyne.webp;Marquinhos|assets/custom-cards/gold-art-v2/marquinhos.webp;Martin Ødegaard|assets/custom-cards/gold-art-v2/martin-degaard.webp;Mike Maignan|assets/custom-cards/gold-art-v2/mike-maignan.webp;Moisés Caicedo|assets/custom-cards/gold-art-v2/moises-caicedo.webp;Nicolò Barella|assets/custom-cards/gold-art-v2/nicolo-barella.webp;Omar Marmoush|assets/custom-cards/gold-art-v2/omar-marmoush.webp;Serhou Guirassy|assets/custom-cards/gold-art-v2/serhou-guirassy.webp;Victor Osimhen|assets/custom-cards/gold-art-v2/victor-osimhen.webp;Viktor Gyökeres|assets/custom-cards/gold-art-v2/viktor-gyokeres.webp;William Saliba|assets/custom-cards/gold-art-v2/william-saliba.webp;Yann Sommer|assets/custom-cards/gold-art-v2/yann-sommer.webp;Antonio Rüdiger|assets/custom-cards/gold-art-v2/antonio-rudiger.webp;Bruno Guimarães|assets/custom-cards/gold-art-v2/bruno-guimaraes.webp;Gregor Kobel|assets/custom-cards/gold-art-v2/gregor-kobel.webp;Ibrahima Konaté|assets/custom-cards/gold-art-v2/ibrahima-konate.webp;Nico Williams|assets/custom-cards/gold-art-v2/nico-williams.webp;Ollie Watkins|assets/custom-cards/gold-art-v2/ollie-watkins.webp;Paulo Dybala|assets/custom-cards/gold-art-v2/paulo-dybala.webp;Rafael Leão|assets/custom-cards/gold-art-v2/rafael-leao.webp;Rúben Dias|assets/custom-cards/gold-art-v2/ruben-dias.webp;Willian Pacho|assets/custom-cards/gold-art-v2/willian-pacho.webp;Antoine Griezmann|assets/custom-cards/gold-art-v2/antoine-griezmann.webp;Dani Olmo|assets/custom-cards/gold-art-v2/dani-olmo.webp;Désiré Doué|assets/custom-cards/gold-art-v2/desire-doue.webp;Ederson|assets/custom-cards/gold-art-v2/ederson.webp;Fabián Ruiz|assets/custom-cards/gold-art-v2/fabian-ruiz.webp;Granit Xhaka|assets/custom-cards/gold-art-v2/granit-xhaka.webp;Iliman Ndiaye|assets/custom-cards/gold-art-v2/iliman-ndiaye.webp;Jack Grealish|assets/custom-cards/gold-art-v2/jack-grealish.webp;João Neves|assets/custom-cards/gold-art-v2/joao-neves.webp;Leon Goretzka|assets/custom-cards/gold-art-v2/leon-goretzka.webp;Marcus Thuram|assets/custom-cards/gold-art-v2/marcus-thuram.webp;N'Golo Kanté|assets/custom-cards/gold-art-v2/n-golo-kante.webp;Nico Schlotterbeck|assets/custom-cards/gold-art-v2/nico-schlotterbeck.webp;Patrik Schick|assets/custom-cards/gold-art-v2/patrik-schick.webp;Phil Foden|assets/custom-cards/gold-art-v2/phil-foden.webp;Péter Gulácsi|assets/custom-cards/gold-art-v2/peter-gulacsi.webp;Rodrygo|assets/custom-cards/gold-art-v2/rodrygo.webp;Ryan Gravenberch|assets/custom-cards/gold-art-v2/ryan-gravenberch.webp;Scott McTominay|assets/custom-cards/gold-art-v2/scott-mctominay.webp;Theo Hernández|assets/custom-cards/gold-art-v2/theo-hernandez.webp;Unai Simón|assets/custom-cards/gold-art-v2/unai-simon.webp;Youri Tielemans|assets/custom-cards/gold-art-v2/youri-tielemans.webp;Alexander Sørloth|assets/custom-cards/gold-art-v2/alexander-srloth.webp;Alphonso Davies|assets/custom-cards/gold-art-v2/alphonso-davies.webp;Aurélien Tchouaméni|assets/custom-cards/gold-art-v2/aurelien-tchouameni.webp;Bernardo Silva|assets/custom-cards/gold-art-v2/bernardo-silva.webp;Christian Pulisic|assets/custom-cards/gold-art-v2/christian-pulisic.webp;Cody Gakpo|assets/custom-cards/gold-art-v2/cody-gakpo.webp;Jordan Pickford|assets/custom-cards/gold-art-v2/jordan-pickford.webp;João Cancelo|assets/custom-cards/gold-art-v2/joao-cancelo.webp;Joško Gvardiol|assets/custom-cards/gold-art-v2/josko-gvardiol.webp;Rúben Neves|assets/custom-cards/gold-art-v2/ruben-neves.webp;Sancet|assets/custom-cards/gold-art-v2/sancet.webp;Sergej Milinković-Savić|assets/custom-cards/gold-art-v2/sergej-milinkovic-savic.webp;Willi Orbán|assets/custom-cards/gold-art-v2/willi-orban.webp;Wojciech Szczęsny|assets/custom-cards/gold-art-v2/wojciech-szczesny.webp;Xavi Simons|assets/custom-cards/gold-art-v2/xavi-simons.webp;Álex Baena|assets/custom-cards/gold-art-v2/alex-baena.webp;Angelo Stiller|assets/custom-cards/gold-art-v2/angelo-stiller.webp;Anthony Gordon|assets/custom-cards/gold-art-v2/anthony-gordon.webp;Balde|assets/custom-cards/gold-art-v2/balde.webp;Benjamin White|assets/custom-cards/gold-art-v2/benjamin-white.webp;Boubacar Kamara|assets/custom-cards/gold-art-v2/boubacar-kamara.webp;Dejan Kulusevski|assets/custom-cards/gold-art-v2/dejan-kulusevski.webp;Dávid Hancko|assets/custom-cards/gold-art-v2/david-hancko.webp;Eberechi Eze|assets/custom-cards/gold-art-v2/eberechi-eze.webp;Ferran Torres|assets/custom-cards/gold-art-v2/ferran-torres.webp;Gianluca Mancini|assets/custom-cards/gold-art-v2/gianluca-mancini.webp;Henrikh Mkhitaryan|assets/custom-cards/gold-art-v2/henrikh-mkhitaryan.webp;Jarrod Bowen|assets/custom-cards/gold-art-v2/jarrod-bowen.webp;Julian Brandt|assets/custom-cards/gold-art-v2/julian-brandt.webp;Kingsley Coman|assets/custom-cards/gold-art-v2/kingsley-coman.webp;Leandro Trossard|assets/custom-cards/gold-art-v2/leandro-trossard.webp;Lucas Torreira|assets/custom-cards/gold-art-v2/lucas-torreira.webp;Matheus Cunha|assets/custom-cards/gold-art-v2/matheus-cunha.webp;Matz Sels|assets/custom-cards/gold-art-v2/matz-sels.webp;Mikel Merino|assets/custom-cards/gold-art-v2/mikel-merino.webp;Oliver Baumann|assets/custom-cards/gold-art-v2/oliver-baumann.webp;Piero Hincapié|assets/custom-cards/gold-art-v2/piero-hincapie.webp;Sadio Mané|assets/custom-cards/gold-art-v2/sadio-mane.webp;Zubimendi|assets/custom-cards/gold-art-v2/zubimendi.webp;Álex Remiro|assets/custom-cards/gold-art-v2/alex-remiro.webp;Alessandro Buongiorno|assets/custom-cards/gold-art-v2/alessandro-buongiorno.webp;Ante Budimir|assets/custom-cards/gold-art-v2/ante-budimir.webp;Aymeric Laporte|assets/custom-cards/gold-art-v2/aymeric-laporte.webp;Brahim|assets/custom-cards/gold-art-v2/brahim.webp;Charles De Ketelaere|assets/custom-cards/gold-art-v2/charles-de-ketelaere.webp;Chris Wood|assets/custom-cards/gold-art-v2/chris-wood.webp;Cristian Romero|assets/custom-cards/gold-art-v2/cristian-romero.webp;David Raum|assets/custom-cards/gold-art-v2/david-raum.webp;Dean Huijsen|assets/custom-cards/gold-art-v2/dean-huijsen.webp;Denis Zakaria|assets/custom-cards/gold-art-v2/denis-zakaria.webp;Emre Can|assets/custom-cards/gold-art-v2/emre-can.webp;Ezri Konsa|assets/custom-cards/gold-art-v2/ezri-konsa.webp;Fabian Schär|assets/custom-cards/gold-art-v2/fabian-schar.webp;Fabinho|assets/custom-cards/gold-art-v2/fabinho.webp;Felix Nmecha|assets/custom-cards/gold-art-v2/felix-nmecha.webp;Kai Havertz|assets/custom-cards/gold-art-v2/kai-havertz.webp;Marc Guéhi|assets/custom-cards/gold-art-v2/marc-guehi.webp;Mason Greenwood|assets/custom-cards/gold-art-v2/mason-greenwood.webp;Maximilian Mittelstädt|assets/custom-cards/gold-art-v2/maximilian-mittelstadt.webp;Micky van de Ven|assets/custom-cards/gold-art-v2/micky-van-de-ven.webp;Milos Kerkez|assets/custom-cards/gold-art-v2/milos-kerkez.webp;Morgan Rogers|assets/custom-cards/gold-art-v2/morgan-rogers.webp;Pedro Porro|assets/custom-cards/gold-art-v2/pedro-porro.webp;Sven Botman|assets/custom-cards/gold-art-v2/sven-botman.webp;Waldemar Anton|assets/custom-cards/gold-art-v2/waldemar-anton.webp;Yassine Bounou|assets/custom-cards/gold-art-v2/yassine-bounou.webp;Ángel Di María|assets/custom-cards/gold-art-v2/angel-di-maria.webp;Andrej Kramarić|assets/custom-cards/gold-art-v2/andrej-kramaric.webp;Corentin Tolisso|assets/custom-cards/gold-art-v2/corentin-tolisso.webp;Evan Ndicka|assets/custom-cards/gold-art-v2/evan-ndicka.webp;Giuliano|assets/custom-cards/gold-art-v2/giuliano.webp;Ivan Perišić|assets/custom-cards/gold-art-v2/ivan-perisic.webp;Ivan Toney|assets/custom-cards/gold-art-v2/ivan-toney.webp;Karim Adeyemi|assets/custom-cards/gold-art-v2/karim-adeyemi.webp;Brice Samba|assets/custom-cards/gold-art-v2/brice-samba.webp;Deniz Undav|assets/custom-cards/gold-art-v2/deniz-undav.webp;Harry Maguire|assets/custom-cards/gold-art-v2/harry-maguire.webp;Marcel Sabitzer|assets/custom-cards/gold-art-v2/marcel-sabitzer.webp;Leandro Paredes|assets/custom-cards/gold-art-v2/leandro-paredes.webp;Dominik Szoboszlai|assets/custom-cards/gold-art-v2/dominik-szoboszlai.webp;Fermín|assets/custom-cards/gold-art-v2/fermin.webp;Bryan Mbeumo|assets/custom-cards/gold-art-v2/bryan-mbeumo.webp;Lisandro Martínez|assets/custom-cards/gold-art-v2/lisandro-martinez.webp;Dayot Upamecano|assets/custom-cards/gold-art-v2/dayot-upamecano.webp;Luis Díaz|assets/custom-cards/gold-art-v2/luis-diaz.webp;Mateo Kovačić|assets/custom-cards/gold-art-v2/mateo-kovacic.webp;James Maddison|assets/custom-cards/gold-art-v2/james-maddison.webp;Sandro Tonali|assets/custom-cards/gold-art-v2/sandro-tonali.webp;Éder Militão|assets/custom-cards/gold-art-v2/eder-militao.webp;Arda Güler|assets/custom-cards/gold-art-v2/arda-guler.webp;Eduardo Camavinga|assets/custom-cards/gold-art-v2/eduardo-camavinga.webp;Trent Alexander-Arnold|assets/custom-cards/gold-art-v2/trent-alexander-arnold.webp;Denzel Dumfries|assets/custom-cards/gold-art-v2/denzel-dumfries.webp;Hugo Ekitiké|assets/custom-cards/gold-art-v2/hugo-ekitike.webp;Jeremie Frimpong|assets/custom-cards/gold-art-v2/jeremie-frimpong.webp;Giorgi Mamardashvili|assets/custom-cards/gold-art-v2/giorgi-mamardashvili.webp;Frenkie de Jong|assets/custom-cards/gold-art-v2/frenkie-de-jong.webp;Gavi|assets/custom-cards/gold-art-v2/gavi.webp;Bremer|assets/custom-cards/gold-art-v2/bremer.webp;Matthijs de Ligt|assets/custom-cards/gold-art-v2/matthijs-de-ligt.webp;Jurriën Timber|assets/custom-cards/gold-art-v2/jurrien-timber.webp;Isco|assets/custom-cards/gold-art-v2/isco.webp;Diogo Costa|assets/custom-cards/gold-art-v2/diogo-costa.webp;De Gea|assets/custom-cards/gold-art-v2/de-gea.webp;Adrien Rabiot|assets/custom-cards/gold-art-v2/adrien-rabiot.webp;Dean Henderson|assets/custom-cards/gold-art-v2/dean-henderson.webp;Jean-Philippe Mateta|assets/custom-cards/gold-art-v2/jean-philippe-mateta.webp;Konstantinos Fortounis|assets/custom-cards/gold-art-v2/konstantinos-fortounis.webp;Remo Freuler|assets/custom-cards/gold-art-v2/remo-freuler.webp;Jonathan Burkardt|assets/custom-cards/gold-art-v2/jonathan-burkardt.webp;Riccardo Orsolini|assets/custom-cards/gold-art-v2/riccardo-orsolini.webp;Son Heung Min|assets/custom-cards/gold-art-v2/son-heung-min.webp;Kaoru Mitoma|assets/custom-cards/gold-art-v2/kaoru-mitoma.webp;Konrad Laimer|assets/custom-cards/gold-art-v2/konrad-laimer.webp;Kim Min Jae|assets/custom-cards/gold-art-v2/kim-min-jae.webp;Rodrigo De Paul|assets/custom-cards/gold-art-v2/rodrigo-de-paul.webp;Mattia Zaccagni|assets/custom-cards/gold-art-v2/mattia-zaccagni.webp;Mikel Oyarzabal|assets/custom-cards/gold-art-v2/mikel-oyarzabal.webp;Marc-André ter Stegen|assets/custom-cards/gold-art-v2/marc-andre-ter-stegen.webp;Antony|assets/custom-cards/gold-art-v2/antony.webp;Murillo|assets/custom-cards/gold-art-v2/murillo.webp;Trincão|assets/custom-cards/gold-art-v2/trincao.webp;Gerard Moreno|assets/custom-cards/gold-art-v2/gerard-moreno.webp;Galeno|assets/custom-cards/gold-art-v2/galeno.webp;Danilo Pereira|assets/custom-cards/gold-art-v2/danilo-pereira.webp;Koen Casteels|assets/custom-cards/gold-art-v2/koen-casteels.webp;Mateo Retegui|assets/custom-cards/gold-art-v2/mateo-retegui.webp;Mohamed Simakan|assets/custom-cards/gold-art-v2/mohamed-simakan.webp;Yannick Carrasco|assets/custom-cards/gold-art-v2/yannick-carrasco.webp;Ibañez|assets/custom-cards/gold-art-v2/ibanez.webp;Nacho Fernández|assets/custom-cards/gold-art-v2/nacho-fernandez.webp;Vangelis Pavlidis|assets/custom-cards/gold-art-v2/vangelis-pavlidis.webp;Matthias Ginter|assets/custom-cards/gold-art-v2/matthias-ginter.webp;Edmond Tapsoba|assets/custom-cards/gold-art-v2/edmond-tapsoba.webp;Aleix García|assets/custom-cards/gold-art-v2/aleix-garcia.webp;Grimaldo|assets/custom-cards/gold-art-v2/grimaldo.webp;Ademola Lookman|assets/custom-cards/gold-art-v2/ademola-lookman.webp;Morten Hjulmand|assets/custom-cards/gold-art-v2/morten-hjulmand.webp;Pablo Barrios|assets/custom-cards/gold-art-v2/pablo-barrios.webp;Koke|assets/custom-cards/gold-art-v2/koke.webp;Robin Le Normand|assets/custom-cards/gold-art-v2/robin-le-normand.webp;Amir Rrahmani|assets/custom-cards/gold-art-v2/amir-rrahmani.webp;Stanislav Lobotka|assets/custom-cards/gold-art-v2/stanislav-lobotka.webp;Ivan Provedel|assets/custom-cards/gold-art-v2/ivan-provedel.webp;Manuel Akanji|assets/custom-cards/gold-art-v2/manuel-akanji.webp;John Stones|assets/custom-cards/gold-art-v2/john-stones.webp;André-Franck Zambo Anguissa|assets/custom-cards/gold-art-v2/andre-franck-zambo-anguissa.webp;Alex Meret|assets/custom-cards/gold-art-v2/alex-meret.webp;Manuel Locatelli|assets/custom-cards/gold-art-v2/manuel-locatelli.webp;Mattéo Guendouzi|assets/custom-cards/gold-art-v2/matteo-guendouzi.webp;Marco Carnesecchi|assets/custom-cards/gold-art-v2/marco-carnesecchi.webp;Rui Silva|assets/custom-cards/gold-art-v2/rui-silva.webp;Stefan de Vrij|assets/custom-cards/gold-art-v2/stefan-de-vrij.webp;Vivian|assets/custom-cards/gold-art-v2/vivian.webp;Mile Svilar|assets/custom-cards/gold-art-v2/mile-svilar.webp;Orkun Kökçü|assets/custom-cards/gold-art-v2/orkun-kokcu.webp;Dušan Vlahović|assets/custom-cards/gold-art-v2/dusan-vlahovic.webp;Alexander Nübel|assets/custom-cards/gold-art-v2/alexander-nubel.webp;Wladimiro Falcone|assets/custom-cards/gold-art-v2/wladimiro-falcone.webp;Domenico Berardi|assets/custom-cards/gold-art-v2/domenico-berardi.webp;David Neres|assets/custom-cards/gold-art-v2/david-neres.webp;Florian Thauvin|assets/custom-cards/gold-art-v2/florian-thauvin.webp;Éderson|assets/custom-cards/gold-art-v2/ederson.webp;Morgan Gibbs-White|assets/custom-cards/gold-art-v2/morgan-gibbs-white.webp;Kalidou Koulibaly|assets/custom-cards/gold-art-v2/kalidou-koulibaly.webp;Hakan Çalhanoğlu|assets/custom-cards/gold-art-v2/hakan-calhanoglu.webp;Federico Dimarco|assets/custom-cards/gold-art-v2/federico-dimarco.webp;Giovanni Di Lorenzo|assets/custom-cards/gold-art-v2/giovanni-di-lorenzo.webp;Khéphren Thuram|assets/custom-cards/gold-art-v2/khephren-thuram.webp;Marcos Llorente|assets/custom-cards/gold-art-v2/marcos-llorente.webp;Tijjani Reijnders|assets/custom-cards/gold-art-v2/tijjani-reijnders.webp;Kamil Grabara|assets/custom-cards/gold-art-v2/kamil-grabara.webp;Romelu Lukaku|assets/custom-cards/gold-art-v2/romelu-lukaku.webp;Xavi Espart|assets/custom-cards/gold-art-v2/xavi-espart.webp;Eric García|assets/custom-cards/gold-art-v2/eric-garcia.webp;Brian Fariñas|assets/custom-cards/gold-art-v2/brian-farinas.webp;Ronald Araújo|assets/custom-cards/gold-art-v2/ronald-araujo.webp;Joan García|assets/custom-cards/gold-art-v2/joan-garcia.webp;Pau Cubarsí|assets/custom-cards/gold-art-v2/pau-cubarsi.webp;Pedri|assets/custom-cards/gold-art-v2/pedri.webp;Rodri|assets/custom-cards/gold-art-v2/rodri.webp;Lamine Yamal|assets/custom-cards/gold-art-v2/lamine-yamal.webp;Raphinha|assets/custom-cards/gold-art-v2/raphinha.webp;Thibaut Courtois|assets/custom-cards/gold-art-v2/thibaut-courtois.webp;Jude Bellingham|assets/custom-cards/gold-art-v2/jude-bellingham.webp;Federico Valverde|assets/custom-cards/gold-art-v2/federico-valverde.webp;Kylian Mbappé|assets/custom-cards/gold-art-v2/kylian-mbappe.webp;Pablo Fornals|assets/custom-cards/gold-art-v2/pablo-fornals.webp;Abde Ezzalzouli|assets/custom-cards/gold-art-v2/abde-ezzalzouli.webp;Lee Kang-in|assets/custom-cards/gold-art-v2/lee-kang-in.webp;Jonathan David|assets/custom-cards/gold-art-v2/jonathan-david.webp;Youssouf Fofana|assets/custom-cards/gold-art-v2/youssouf-fofana.webp;David Silva|assets/custom-cards/gold-art-v2/david-silva.webp;Mohamed Elneny|assets/custom-cards/gold-art-v2/mohamed-elneny.webp;Thomas Müller|assets/custom-cards/gold-art-v2/thomas-muller.webp;Riyad Mahrez|assets/custom-cards/gold-art-v2/riyad-mahrez.webp;Dani Carvajal|assets/custom-cards/gold-art-v2/dani-carvajal.webp;Casemiro|assets/custom-cards/gold-art-v2/casemiro.webp;Iñaki Williams|assets/custom-cards/gold-art-v2/inaki-williams.webp;Moleiro|assets/custom-cards/gold-art-v2/moleiro.webp;Nicolas Pépé|assets/custom-cards/gold-art-v2/nicolas-pepe.webp;Carlos Romero|assets/custom-cards/gold-art-v2/carlos-romero.webp;Pape Gueye|assets/custom-cards/gold-art-v2/pape-gueye.webp;Ayoze|assets/custom-cards/gold-art-v2/ayoze.webp;David Soria|assets/custom-cards/gold-art-v2/david-soria.webp;Álvaro García|assets/custom-cards/gold-art-v2/alvaro-garcia.webp;Andrei Rațiu|assets/custom-cards/gold-art-v2/andrei-ratiu.webp;Borja Iglesias|assets/custom-cards/gold-art-v2/borja-iglesias.webp;Elliot Anderson|assets/custom-cards/gold-art-v2/elliot-anderson.webp;Jérémy Doku|assets/custom-cards/gold-art-v2/jeremy-doku.webp;Nico O'Reilly|assets/custom-cards/gold-art-v2/nico-o-reilly.webp;Matheus Nunes|assets/custom-cards/gold-art-v2/matheus-nunes.webp;Abdukodir Khusanov|assets/custom-cards/gold-art-v2/abdukodir-khusanov.webp;Gerónimo Rulli|assets/custom-cards/gold-art-v2/geronimo-rulli.webp;Igor Thiago|assets/custom-cards/gold-art-v2/igor-thiago.webp;Mamadou Sangaré|assets/custom-cards/gold-art-v2/mamadou-sangare.webp;Michael Kayode|assets/custom-cards/gold-art-v2/michael-kayode.webp;Caoimhín Kelleher|assets/custom-cards/gold-art-v2/caoimhin-kelleher.webp;Mathias Jensen|assets/custom-cards/gold-art-v2/mathias-jensen.webp;Mikkel Damsgaard|assets/custom-cards/gold-art-v2/mikkel-damsgaard.webp;Alex Scott|assets/custom-cards/gold-art-v2/alex-scott.webp;Adrien Truffert|assets/custom-cards/gold-art-v2/adrien-truffert.webp;Eli Junior Kroupi|assets/custom-cards/gold-art-v2/eli-junior-kroupi.webp;Antonee Robinson|assets/custom-cards/gold-art-v2/antonee-robinson.webp;Alex Iwobi|assets/custom-cards/gold-art-v2/alex-iwobi.webp;Ousmane Diomande|assets/custom-cards/gold-art-v2/ousmane-diomande.webp;Neco Williams|assets/custom-cards/gold-art-v2/neco-williams.webp;Harry Wilson|assets/custom-cards/gold-art-v2/harry-wilson.webp;Anton Stach|assets/custom-cards/gold-art-v2/anton-stach.webp;Ethan Ampadu|assets/custom-cards/gold-art-v2/ethan-ampadu.webp;Adam Wharton|assets/custom-cards/gold-art-v2/adam-wharton.webp;Ismaïla Sarr|assets/custom-cards/gold-art-v2/ismaila-sarr.webp;Chris Richards|assets/custom-cards/gold-art-v2/chris-richards.webp;Kiernan Dewsbury-Hall|assets/custom-cards/gold-art-v2/kiernan-dewsbury-hall.webp;James Tarkowski|assets/custom-cards/gold-art-v2/james-tarkowski.webp;Robin Roefs|assets/custom-cards/gold-art-v2/robin-roefs.webp;Nordi Mukiele|assets/custom-cards/gold-art-v2/nordi-mukiele.webp;Omar Alderete|assets/custom-cards/gold-art-v2/omar-alderete.webp;Noah Sadiki|assets/custom-cards/gold-art-v2/noah-sadiki.webp;Enzo Le Fée|assets/custom-cards/gold-art-v2/enzo-le-fee.webp;Lewis Hall|assets/custom-cards/gold-art-v2/lewis-hall.webp;Tino Livramento|assets/custom-cards/gold-art-v2/tino-livramento.webp;Malick Thiaw|assets/custom-cards/gold-art-v2/malick-thiaw.webp;Joelinton|assets/custom-cards/gold-art-v2/joelinton.webp;Harvey Barnes|assets/custom-cards/gold-art-v2/harvey-barnes.webp;Yoane Wissa|assets/custom-cards/gold-art-v2/yoane-wissa.webp;John McGinn|assets/custom-cards/gold-art-v2/john-mcginn.webp;Amadou Onana|assets/custom-cards/gold-art-v2/amadou-onana.webp;Matty Cash|assets/custom-cards/gold-art-v2/matty-cash.webp;Pau Torres|assets/custom-cards/gold-art-v2/pau-torres.webp;Johan Manzambi|assets/custom-cards/gold-art-v2/johan-manzambi.webp;Emiliano Buendía|assets/custom-cards/gold-art-v2/emiliano-buendia.webp;Bart Verbruggen|assets/custom-cards/gold-art-v2/bart-verbruggen.webp;Luka Vušković|assets/custom-cards/gold-art-v2/luka-vuskovic.webp;Ferdi Kadıoğlu|assets/custom-cards/gold-art-v2/ferdi-kadoglu.webp;Yankuba Minteh|assets/custom-cards/gold-art-v2/yankuba-minteh.webp;Riccardo Calafiori|assets/custom-cards/gold-art-v2/riccardo-calafiori.webp;Christos Tzolis|assets/custom-cards/gold-art-v2/christos-tzolis.webp;Noni Madueke|assets/custom-cards/gold-art-v2/noni-madueke.webp;João Pedro|assets/custom-cards/gold-art-v2/joao-pedro.webp;Maxence Lacroix|assets/custom-cards/gold-art-v2/maxence-lacroix.webp;Pedro Neto|assets/custom-cards/gold-art-v2/pedro-neto.webp;Levi Colwill|assets/custom-cards/gold-art-v2/levi-colwill.webp;Danny Welbeck|assets/custom-cards/gold-art-v2/danny-welbeck.webp;Federico Chiesa|assets/custom-cards/gold-art-v2/federico-chiesa.webp;Ronald Araújo|assets/custom-cards/gold-art-v2/ronald-araujo.webp;Senne Lammens|assets/custom-cards/gold-art-v2/senne-lammens.webp;Marcus Rashford|assets/custom-cards/gold-art-v2/marcus-rashford.webp;Benjamin Šeško|assets/custom-cards/gold-art-v2/benjamin-sesko.webp;Kobbie Mainoo|assets/custom-cards/gold-art-v2/kobbie-mainoo.webp;Andrey Santos|assets/custom-cards/gold-art-v2/andrey-santos.webp;Noussair Mazraoui|assets/custom-cards/gold-art-v2/noussair-mazraoui.webp;Marcos Senesi|assets/custom-cards/gold-art-v2/marcos-senesi.webp;Mohammed Kudus|assets/custom-cards/gold-art-v2/mohammed-kudus.webp;Jan Paul van Hecke|assets/custom-cards/gold-art-v2/jan-paul-van-hecke.webp;Mateus Fernandes|assets/custom-cards/gold-art-v2/mateus-fernandes.webp;Andrew Robertson|assets/custom-cards/gold-art-v2/andrew-robertson.webp;Mario Gila|assets/custom-cards/gold-art-v2/mario-gila.webp;Alexis Saelemaekers|assets/custom-cards/gold-art-v2/alexis-saelemaekers.webp;Gonçalo Ramos|assets/custom-cards/gold-art-v2/goncalo-ramos.webp;Fikayo Tomori|assets/custom-cards/gold-art-v2/fikayo-tomori.webp;Matteo Gabbia|assets/custom-cards/gold-art-v2/matteo-gabbia.webp;Kenan Yıldız|assets/custom-cards/gold-art-v2/kenan-yldz.webp;Pierre Kalulu|assets/custom-cards/gold-art-v2/pierre-kalulu.webp;Weston McKennie|assets/custom-cards/gold-art-v2/weston-mckennie.webp;Andrea Cambiaso|assets/custom-cards/gold-art-v2/andrea-cambiaso.webp;Guglielmo Vicario|assets/custom-cards/gold-art-v2/guglielmo-vicario.webp;Francisco Conceição|assets/custom-cards/gold-art-v2/francisco-conceicao.webp;Leonardo Spinazzola|assets/custom-cards/gold-art-v2/leonardo-spinazzola.webp;Vanja Milinković-Savić|assets/custom-cards/gold-art-v2/vanja-milinkovic-savic.webp;Matteo Politano|assets/custom-cards/gold-art-v2/matteo-politano.webp;Donyell Malen|assets/custom-cards/gold-art-v2/donyell-malen.webp;Bryan Cristante|assets/custom-cards/gold-art-v2/bryan-cristante.webp;Mario Hermoso|assets/custom-cards/gold-art-v2/mario-hermoso.webp;Matías Soulé|assets/custom-cards/gold-art-v2/matias-soule.webp;Davide Frattesi|assets/custom-cards/gold-art-v2/davide-frattesi.webp;Piotr Zieliński|assets/custom-cards/gold-art-v2/piotr-zielinski.webp;Carlos Augusto|assets/custom-cards/gold-art-v2/carlos-augusto.webp;Curtis Jones|assets/custom-cards/gold-art-v2/curtis-jones.webp;Benjamin Pavard|assets/custom-cards/gold-art-v2/benjamin-pavard.webp;Djed Spence|assets/custom-cards/gold-art-v2/djed-spence.webp;Nikola Vlašić|assets/custom-cards/gold-art-v2/nikola-vlasic.webp;Nico Paz|assets/custom-cards/gold-art-v2/nico-paz.webp;Luis Milla|assets/custom-cards/gold-art-v2/luis-milla.webp;Trevoh Chalobah|assets/custom-cards/gold-art-v2/trevoh-chalobah.webp;Elia Caprile|assets/custom-cards/gold-art-v2/elia-caprile.webp;Christopher Nkunku|assets/custom-cards/gold-art-v2/christopher-nkunku.webp;Daniel Muñoz|assets/custom-cards/gold-art-v2/daniel-munoz.webp;Michele Di Gregorio|assets/custom-cards/gold-art-v2/michele-di-gregorio.webp;Alessio Romagnoli|assets/custom-cards/gold-art-v2/alessio-romagnoli.webp;Marten de Roon|assets/custom-cards/gold-art-v2/marten-de-roon.webp;Moise Kean|assets/custom-cards/gold-art-v2/moise-kean.webp;Warren Zaïre-Emery|assets/custom-cards/gold-art-v2/warren-zaire-emery.webp;Matvey Safonov|assets/custom-cards/gold-art-v2/matvey-safonov.webp;Maghnes Akliouche|assets/custom-cards/gold-art-v2/maghnes-akliouche.webp;Lucas Chevalier|assets/custom-cards/gold-art-v2/lucas-chevalier.webp;Lucas Digne|assets/custom-cards/gold-art-v2/lucas-digne.webp;Illia Zabarnyi|assets/custom-cards/gold-art-v2/illia-zabarnyi.webp;Amine Gouiri|assets/custom-cards/gold-art-v2/amine-gouiri.webp;Pierre-Emile Højbjerg|assets/custom-cards/gold-art-v2/pierre-emile-hjbjerg.webp;Nayef Aguerd|assets/custom-cards/gold-art-v2/nayef-aguerd.webp;Lamine Camara|assets/custom-cards/gold-art-v2/lamine-camara.webp;Folarin Balogun|assets/custom-cards/gold-art-v2/folarin-balogun.webp;Dominik Greif|assets/custom-cards/gold-art-v2/dominik-greif.webp;Moussa Niakhaté|assets/custom-cards/gold-art-v2/moussa-niakhate.webp;Loïs Openda|assets/custom-cards/gold-art-v2/lois-openda.webp;Benjamin André|assets/custom-cards/gold-art-v2/benjamin-andre.webp;Matthieu Udol|assets/custom-cards/gold-art-v2/matthieu-udol.webp;Robin Risser|assets/custom-cards/gold-art-v2/robin-risser.webp;Ismael Saibari|assets/custom-cards/gold-art-v2/ismael-saibari.webp;Aleksandar Pavlović|assets/custom-cards/gold-art-v2/aleksandar-pavlovic.webp;Serge Gnabry|assets/custom-cards/gold-art-v2/serge-gnabry.webp;Nathaniel Brown|assets/custom-cards/gold-art-v2/nathaniel-brown.webp;Josip Stanišić|assets/custom-cards/gold-art-v2/josip-stanisic.webp;Julian Ryerson|assets/custom-cards/gold-art-v2/julian-ryerson.webp;Joey Veerman|assets/custom-cards/gold-art-v2/joey-veerman.webp;Maximilian Beier|assets/custom-cards/gold-art-v2/maximilian-beier.webp;Miguel Gutiérrez|assets/custom-cards/gold-art-v2/miguel-gutierrez.webp;Ibrahim Maza|assets/custom-cards/gold-art-v2/ibrahim-maza.webp;Ritsu Doan|assets/custom-cards/gold-art-v2/ritsu-doan.webp;Ermedin Demirović|assets/custom-cards/gold-art-v2/ermedin-demirovic.webp;Vladimír Coufal|assets/custom-cards/gold-art-v2/vladimir-coufal.webp;Kaishū Sano|assets/custom-cards/gold-art-v2/kaishu-sano.webp;Nadiem Amiri|assets/custom-cards/gold-art-v2/nadiem-amiri.webp;Mauro Júnior|assets/custom-cards/gold-art-v2/mauro-junior.webp;Jerdy Schouten|assets/custom-cards/gold-art-v2/jerdy-schouten.webp;Salem Al Dawsari|assets/custom-cards/gold-art-v2/salem-al-dawsari.webp;Youssef En-Nesyri|assets/custom-cards/gold-art-v2/youssef-en-nesyri.webp;João Félix|assets/custom-cards/gold-art-v2/joao-felix.webp;Iñigo Martínez|assets/custom-cards/gold-art-v2/inigo-martinez.webp;Bento|assets/custom-cards/gold-art-v2/bento.webp;Édouard Mendy|assets/custom-cards/gold-art-v2/edouard-mendy.webp;Merih Demiral|assets/custom-cards/gold-art-v2/merih-demiral.webp;Julián Quiñones|assets/custom-cards/gold-art-v2/julian-quinones.webp;Fredrik Aursnes|assets/custom-cards/gold-art-v2/fredrik-aursnes.webp;Anatoliy Trubin|assets/custom-cards/gold-art-v2/anatoliy-trubin.webp;Dodi Lukébakio|assets/custom-cards/gold-art-v2/dodi-lukebakio.webp;Andreas Schjelderup|assets/custom-cards/gold-art-v2/andreas-schjelderup.webp;Victor Froholdt|assets/custom-cards/gold-art-v2/victor-froholdt.webp;Jakub Kiwior|assets/custom-cards/gold-art-v2/jakub-kiwior.webp;Jan Bednarek|assets/custom-cards/gold-art-v2/jan-bednarek.webp;Gabri Veiga|assets/custom-cards/gold-art-v2/gabri-veiga.webp;Alan Varela|assets/custom-cards/gold-art-v2/alan-varela.webp;Barış Alper Yılmaz|assets/custom-cards/gold-art-v2/bars-alper-ylmaz.webp;Gabriel Sara|assets/custom-cards/gold-art-v2/gabriel-sara.webp;Uğurcan Çakır|assets/custom-cards/gold-art-v2/ugurcan-cakr.webp;Davinson Sánchez|assets/custom-cards/gold-art-v2/davinson-sanchez.webp;Leroy Sané|assets/custom-cards/gold-art-v2/leroy-sane.webp;Marco Asensio|assets/custom-cards/gold-art-v2/marco-asensio.webp;Vedat Muriqi|assets/custom-cards/gold-art-v2/vedat-muriqi.webp;Nathan Aké|assets/custom-cards/gold-art-v2/nathan-ake.webp;Ayoub El Kaabi|assets/custom-cards/gold-art-v2/ayoub-el-kaabi.webp;Rodrigo Zalazar|assets/custom-cards/gold-art-v2/rodrigo-zalazar.webp;Maximiliano Araújo|assets/custom-cards/gold-art-v2/maximiliano-araujo.webp;Gonçalo Inácio|assets/custom-cards/gold-art-v2/goncalo-inacio.webp;Yan Diomande|assets/custom-cards/gold-art-v2/yan-diomande.webp;Álvaro Carreras|assets/custom-cards/gold-art-v2/alvaro-carreras.webp;Andriy Lunin|assets/custom-cards/gold-art-v2/andriy-lunin.webp;Takefusa Kubo|assets/custom-cards/gold-art-v2/takefusa-kubo.webp;Juan Musso|assets/custom-cards/gold-art-v2/juan-musso.webp;Johnny Cardoso|assets/custom-cards/gold-art-v2/johnny-cardoso.webp;Lee Kang-in|assets/custom-cards/gold-art-v2/lee-kang-in.webp;Giovani Lo Celso|assets/custom-cards/gold-art-v2/giovani-lo-celso.webp;Kouadio Manu Koné|assets/custom-cards/gold-art-v2/kouadio-manu-kone.webp;Hans Vanaken|assets/custom-cards/gold-art-v2/hans-vanaken.webp;Pedro Gonçalves|assets/custom-cards/gold-art-v2/pedro-goncalves.webp;Gabriel Martinelli|assets/custom-cards/gold-art-v2/gabriel-martinelli.webp;Nick Woltemade|assets/custom-cards/gold-art-v2/nick-woltemade.webp;Castello Lukeba|assets/custom-cards/gold-art-v2/castello-lukeba.webp;Antonio Nusa|assets/custom-cards/gold-art-v2/antonio-nusa.webp;Christoph Baumgartner|assets/custom-cards/gold-art-v2/christoph-baumgartner.webp;Moussa Diaby|assets/custom-cards/gold-art-v2/moussa-diaby.webp;Ayyoub Bouaddi|assets/custom-cards/gold-art-v2/ayyoub-bouaddi.webp;Sávio Moreira de Oliveira|assets/custom-cards/gold-art-v2/savio-moreira-de-oliveira.webp;Exequiel Palacios|assets/custom-cards/gold-art-v2/exequiel-palacios.webp;James Garner|assets/custom-cards/gold-art-v2/james-garner.webp;Carlos Baleba|assets/custom-cards/gold-art-v2/carlos-baleba.webp;Estêvão Willian Almeida|assets/custom-cards/gold-art-v2/estevao-willian-almeida.webp;Wesley Vinícius França Lima|assets/custom-cards/gold-art-v2/wesley-vinicius-franca-lima.webp;Julian Chabot|assets/custom-cards/gold-art-v2/julian-chabot.webp;Nicolas Seiwald|assets/custom-cards/gold-art-v2/nicolas-seiwald.webp;Berke Özer|assets/custom-cards/gold-art-v2/berke-ozer.webp;Reinildo|assets/custom-cards/gold-art-v2/reinildo.webp;Óscar Mingueza|assets/custom-cards/gold-art-v2/oscar-mingueza.webp;Lionel Messi|assets/custom-cards/gold-art-v2/lionel-messi.webp;Cristiano Ronaldo|assets/custom-cards/gold-art-v2/cristiano-ronaldo.webp;Neymar|assets/custom-cards/gold-art-v2/neymar.webp;Erling Haaland|assets/custom-cards/gold-art-v2/erling-haaland.webp;Luka Modrić|assets/custom-cards/gold-art-v2/luka-modric.webp;Virgil Van Dijk|assets/custom-cards/gold-art-v2/virgil-van-dijk.webp;Michael Olise|assets/custom-cards/gold-art-v2/michael-olise.webp;Mohamed Salah|assets/custom-cards/gold-art-v2/mohamed-salah.webp;Ousmane Dembélé|assets/custom-cards/gold-art-v2/ousmane-dembele.webp;Harry Kane|assets/custom-cards/gold-art-v2/harry-kane.webp;Vitinha|assets/custom-cards/gold-art-v2/vitinha.webp;Enzo Fernández|assets/custom-cards/gold-art-v2/enzo-fernandez.webp;Manuel Neuer|assets/custom-cards/gold-art-v2/manuel-neuer.webp;Achraf Hakimi|assets/custom-cards/gold-art-v2/achraf-hakimi.webp;Gianluigi Donnarumma|assets/custom-cards/gold-art-v2/gianluigi-donnarumma.webp;Florian Wirtz|assets/custom-cards/gold-art-v2/florian-wirtz.webp;Khvicha Kvaratskhelia|assets/custom-cards/gold-art-v2/khvicha-kvaratskhelia.webp;Joshua Kimmich|assets/custom-cards/gold-art-v2/joshua-kimmich.webp;Nuno Mendes|assets/custom-cards/gold-art-v2/nuno-mendes.webp";
    const GOLD_ART = (()=>{const o={};String(GOLD_ART_RAW).split(";").forEach(t=>{const i=t.lastIndexOf("|");if(i>0)o[t.slice(0,i)]=t.slice(i+1)});return o})();

    const SHIELD_FACE = {
      hero: "assets/card-faces/face-hero.webp",
      bronze: "assets/card-faces/face-bronze.webp",
      silver: "assets/card-faces/face-silver-v2.webp",
      gold: "assets/card-faces/face-gold-v2.webp",
      special: "assets/card-faces/face-special-v2.webp",
      legendary: "assets/card-faces/face-legendary-v2.webp",
      icon: "assets/card-faces/face-icon-v27-945.webp"
    };
    /* طبقة الفريم العلوية لكارت الجولد: الحدود + اللوجو + شريط «جولد» + الصفيحة،
       ووسطها شفاف عشان صورة اللاعب تعدّي ورا الشريط والصفيحة. */
    const SHIELD_FACE_TOP = {
      gold: "assets/card-faces/face-gold-v2-top.webp",
      /* الفضي على نفس قالب الجولد بالحرف (١٨ ديسمبر ٢٠٢٦): نفس الفريم ونفس صفيحة الاسم،
         فمحتاج نفس الطبقة العلوية اللي الصورة بتعدّي وراها. */
      silver: "assets/card-faces/face-silver-v2-top.webp"
    };
    /* نفس تقسيم دروع الباكات: 93+ أيقون · 91+ ليجنداري · 90+ سبيشال · 85+ جولد · 82+ سيلفر · 80+ برونز */
    function shieldFaceTier(r) {
      /* درع الأيقون بأجنحته للباكات بس — بلاطته صغيرة على كارت لاعب */
      if (r >= 91) return "legendary";
      if (r >= 90) return "special";
      if (r >= 85) return "gold";
      if (r >= 82) return "silver";
      return "bronze";
    }
    /* نفس حبر الرقم اللي على درع الباك */
    const SHIELD_FACE_INK = { bronze: "#0d0d0d", silver: "#0d0d0d", gold: "#0d0d0d", special: "#fff1e0", legendary: "#f7d97a", icon: "#f7d97a" };
    /* شعارات الأندية: بنرسم اللوجو بس لو النادي ليه ملف شعار فعلاً (قائمة TI_CLUBS في 13-team-identity)،
       عشان الكروت اللي ناديها مش من غير شعار متعملش طلب 404 في الكونسول. */
    let CLUB_LOGO_SLUGS = null;
    function clubLogoAvailable(name) {
      const slug = shieldSlug(name);
      if (!slug) return false;
      if (!CLUB_LOGO_SLUGS) {
        CLUB_LOGO_SLUGS = new Set();
        try { (typeof TI_CLUBS !== "undefined" ? TI_CLUBS : []).forEach(c => CLUB_LOGO_SLUGS.add(shieldSlug(c))); } catch (e) { }
      }
      return CLUB_LOGO_SLUGS.has(slug);
    }
    let CUSTOM_BY_NAME = null;
    function customPlayerRecord(name) {
      if (!CUSTOM_BY_NAME) {
        CUSTOM_BY_NAME = new Map();
        try { (window.GG_CUSTOM_PLAYERS || []).forEach(p => { if (p && p.n) CUSTOM_BY_NAME.set(p.n, p); }); } catch (e) { }
      }
      return CUSTOM_BY_NAME.get(name) || {};
    }
    function shieldCSS() {
      if (document.getElementById("gg-shield-card-css")) return;
      const st = document.createElement("style");
      st.id = "gg-shield-card-css";
      st.textContent = `
/* ===== كارت الدرع الجديد: نفس مرجع طارق بالحرف =====
   الأصل الوحيد من صورة هو وش الكارت (أجنحة + تاج + كريست + رخام + استاد + شريط الاسم + النجمة).
   التقييم والمركز والمراكز البديلة والاسم والأرقام والعلم بيتحرّكوا من الداتا فوق الوش. */
.fc.shield-card{background:transparent;border:0;box-shadow:none;padding:0;overflow:hidden;
  clip-path:none;border-radius:0;container-type:inline-size;position:relative}
.fc.shield-card::after{display:none}
.fc.shield-card .shf-face{position:absolute;inset:0;width:100%;height:100%;display:block;
  object-fit:fill;pointer-events:none;z-index:0}
/* اللاعب طالع من الاستاد من صدره لفوق، وبيتقطع عند أول شريط الاسم */
.fc.shield-card .shf-photo{position:absolute;left:25%;width:50%;top:20%;height:47.4%;z-index:2;
  overflow:hidden}
/* كارت الأيقونة على قالب طارق (16 ديسمبر 2026): شباك الصورة بعرض الكارت تقريبًا،
   وحوافه السفلية مقطوعة بنفس شكل شريط الاسم المحروق في القالب (وسط أعلى وأكتاف مايلة). */
.fc.shield-card.r-icon{border-radius:6.14% / 4.1%}
.fc.shield-card.r-icon .shf-photo{left:40.5% !important;width:43% !important;top:6% !important;height:63% !important;
  overflow:hidden !important;z-index:4;background:none !important;box-shadow:none !important;border:0 !important;
  -webkit-mask-image:linear-gradient(to right,transparent 0,#000 13%,#000 74%,transparent 97%),linear-gradient(to bottom,transparent 0,#000 9%,#000 70%,rgba(0,0,0,.45) 86%,transparent 100%) !important;
  -webkit-mask-composite:source-in !important;
  mask-image:linear-gradient(to right,transparent 0,#000 13%,#000 74%,transparent 97%),linear-gradient(to bottom,transparent 0,#000 9%,#000 70%,rgba(0,0,0,.45) 86%,transparent 100%) !important;
  mask-composite:intersect !important;
  -webkit-mask-repeat:no-repeat !important;mask-repeat:no-repeat !important;
  -webkit-mask-size:100% 100% !important;mask-size:100% 100% !important}
/* صور من غير خلفية شفافة: تلاشي بيضاوي على الحواف بدل مستطيل باين */
.fc.shield-card.r-icon .shf-photo.pe-edge{-webkit-mask-image:radial-gradient(ellipse 80% 94% at 50% 38%,#000 60%,transparent 100%),linear-gradient(to bottom,#000 0 96%,transparent 100%);
  mask-image:radial-gradient(ellipse 80% 94% at 50% 38%,#000 60%,transparent 100%),linear-gradient(to bottom,#000 0 96%,transparent 100%);
  -webkit-mask-composite:source-in;mask-composite:intersect}
.fc.shield-card.r-icon .shf-photo.pe-soft{-webkit-mask-image:linear-gradient(to right,transparent 0 5%,#000 14% 86%,transparent 95% 100%),linear-gradient(to bottom,transparent 0 3%,#000 11% 94%,transparent 100%);
  mask-image:linear-gradient(to right,transparent 0 5%,#000 14% 86%,transparent 95% 100%),linear-gradient(to bottom,transparent 0 3%,#000 11% 94%,transparent 100%);
  -webkit-mask-composite:source-in;mask-composite:intersect}
/* صور اللاعبين أبيض وأسود — على كارت الأيقون بس (طارق، ١٧ ديسمبر ٢٠٢٦).
   الجولد واللجندري والسبيشال سايبين ألوانهم ووشوشهم زي ما هم. */
.fc.shield-card.r-icon .shf-photo img{filter:grayscale(1) contrast(1.04)}
/* اللاعبين اللي قميصهم فاتح: تظليل ناعم على الصدر عشان ما يطلعش لوح أبيض */
.fc.shield-card.r-icon .shf-photo.pe-dim::after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;
  background:linear-gradient(to bottom,transparent 45%,rgba(10,14,12,.8) 100%)}
.fc.shield-card .shf-photo img{position:absolute;width:100%;height:auto;left:0;top:0;display:block}
.fc.shield-card .shf-photo.is-bw img{filter:grayscale(1) contrast(1.05)}
/* الكارت المطبوع هو الكارت كله. :has() بيتأكد إن عنصر الصورة موجود فعلًا قبل ما نخفي أي حاجة. */
.fc.shield-card .shf-gold-art{position:absolute;left:0;top:0;width:100%;height:100%;z-index:8;pointer-events:none;display:block}
.fc.shield-card.has-gold-art:has(> .shf-gold-art) > *:not(.shf-gold-art){display:none !important}
.fc.shield-card.has-gold-art:has(> .shf-gold-art){background:transparent !important}

/* كروت الجولد المطبوعة (gold-art): الصورة فيها الرقم والمركز محروقين. لو اللاعب نزل في غير مركزه
   أو تقييمه اتغيّر (خصم/تقوية)، بنغطّي المطبوع ببقعة من لون الشريط ونكتب المحسوبين مكانه —
   بنفس خط ولون الجولد، من غير ما يبان رقمين فوق بعض (طارق، ١٨ ديسمبر ٢٠٢٦). */
/* صندوق التقييم/المركز على كارت الجولد المطبوع: بقى نص بس من غير خلفية ولا ماسك —
   الصور الجديدة (gold-art-v4) مفيهاش رقم ولا مركز مطبوعين، فالصندوق مش محتاج يغطّي حاجة. */
.fc.shield-card.has-gold-art:has(> .shf-gold-art) > .shf-patch{display:block !important;z-index:9;
  position:absolute;left:19.6%;top:15.4%;width:21.2%;height:20.6%;
  background:none;border-radius:0;pointer-events:none}
.fc.shield-card .shf-patch{display:none}
/* الرقم والمركز في نص الصندوق: المركز بيقعد تحت نص الرقم بالظبط (طارق، ١٨ ديسمبر ٢٠٢٦) */
.fc.shield-card .shf-patch > b{position:absolute;left:0;right:0;top:-1.5%;text-align:center;font-size:14.6cqw;line-height:1;
  font-weight:900;color:#3c2a08;letter-spacing:-.02em;direction:ltr;font-family:inherit}
.fc.shield-card .shf-patch > i{position:absolute;left:0;right:0;top:64%;text-align:center;font-size:6.9cqw;line-height:1;
  font-weight:800;color:#4a3410;font-style:normal;direction:ltr;font-family:inherit}

.fc.shield-card .shf-rating{position:absolute;left:20.4%;top:25.6%;z-index:3;margin:0;
  font-family:inherit;font-size:10.6cqw;font-weight:900;line-height:1;letter-spacing:-.02em;
  direction:ltr;unicode-bidi:isolate;
  background:linear-gradient(180deg,#c19a45 0%,#a67f2c 45%,#6f5115 100%);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent}
.fc.shield-card .shf-pos{position:absolute;left:22%;top:35.4%;z-index:3;
  font-family:inherit;font-size:4.4cqw;font-weight:800;line-height:1;direction:ltr;
  color:#8a6a2a;letter-spacing:.01em}
/* شارة المركز البديل: كبسولة دهبي غامق زي المرجع */
.fc.shield-card .shf-alts{position:absolute;right:12.2%;top:26.6%;z-index:3;display:flex;
  flex-direction:column;align-items:flex-end;gap:1.1cqw;direction:ltr}
.fc.shield-card .shf-alts span{display:flex;align-items:center;justify-content:center;
  width:12.1cqw;height:5.3cqw;border-radius:2.65cqw;
  background:linear-gradient(180deg,#4c3818 0%,#33240c 55%,#241905 100%);
  border:.28cqw solid #c3a35c;color:#efdcae;font-family:inherit;font-size:2.9cqw;font-weight:800;
  line-height:1;letter-spacing:.04em;
  box-shadow:0 1px 3px rgba(0,0,0,.45),inset 0 1px 2px rgba(255,255,255,.18)}
.fc.shield-card .shf-name{position:absolute;left:8%;right:8%;top:70.8%;z-index:3;text-align:center;
  font-family:inherit;font-size:7cqw;font-weight:800;line-height:1.06;direction:ltr;
  color:#5d4114;letter-spacing:0;
  /* مفيش طبقة ورا الاسم خلاص: النص بيقف على وش الكارت لوحده، فبنفصله بهالة فاتحة خفيفة على الحروف */
  text-shadow:0 .1cqw .16cqw rgba(255,255,255,.95),0 .3cqw .55cqw rgba(255,252,240,.75);
  display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
.fc.shield-card .shf-name.len-2{font-size:6cqw}
.fc.shield-card .shf-name.len-3{font-size:5cqw}
.fc.shield-card .shf-stats{position:absolute;inset:0;z-index:3;font-family:inherit;direction:ltr}
.fc.shield-card .shf-stats .st{position:absolute;top:73.6%;transform:translateX(-50%);
  display:flex;flex-direction:column;align-items:center;line-height:1}
.fc.shield-card .shf-stats .st b{font-family:inherit;font-size:5.3cqw;font-weight:900;line-height:1;color:#573f14}
.fc.shield-card .shf-stats .st i{font-style:normal;font-family:inherit;font-size:1.95cqw;font-weight:700;
  line-height:1;color:#56431c;margin-top:.55cqw;letter-spacing:.06em}
.fc.shield-card .shf-stats .sep{position:absolute;top:74.2%;height:4.1%;width:1px;transform:translateX(-50%);
  background:linear-gradient(180deg,rgba(176,138,58,.25),rgba(176,138,58,.85),rgba(176,138,58,.25))}
/* العلم: بادج صغير بحدود دهبي جنب النجمة اللي في الوش */
.fc.shield-card .shf-logos{position:absolute;left:44.3%;top:79.4%;z-index:3;display:flex;align-items:center;gap:1.2cqw}
.fc.shield-card .shf-logos img{height:4.6cqw;width:5cqw;object-fit:cover;border-radius:.9cqw;
  border:.22cqw solid #c8a95f;box-shadow:0 1px 3px rgba(0,0,0,.35)}
/* ===== كارت اللجندري =====
   نفس وش كارت نيمار المعتمد: إطار بنفسجي/ذهبي، استاد وألعاب نارية، صورة ملونة،
   شعار النادي + العلم، ونفس أماكن التقييم والمراكز والاسم والأرقام. */
.fc.shield-card.r-legendary .shf-photo{left:18.9%;width:62%;top:27%;height:47.4%;
  -webkit-mask-image:linear-gradient(180deg,#000 0%,#000 86%,rgba(0,0,0,0) 100%);
  mask-image:linear-gradient(180deg,#000 0%,#000 86%,rgba(0,0,0,0) 100%)}
.fc.shield-card.r-legendary .shf-rating{
  left:21%;top:24.3%;font-size:13.6cqw;
  background-image:linear-gradient(180deg,#fffbe6 0%,#ffeeb2 36%,#ecca6d 70%,#b8912f 100%);
  filter:drop-shadow(0 0 .08cqw rgba(40,20,0,.95)) drop-shadow(0 .35cqw .4cqw rgba(15,8,0,.65))}
.fc.shield-card.r-legendary .shf-pos{left:28.3%;top:35.3%;transform:translateX(-50%);text-align:center;white-space:nowrap;font-size:6.6cqw;color:#ffeeb8;
  background-image:linear-gradient(180deg,#fffdf0 0%,#ffefb6 40%,#f2d183 74%,#dfae4c 100%);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
  filter:drop-shadow(0 .08cqw .1cqw rgba(28,14,0,.95)) drop-shadow(0 .26cqw .42cqw rgba(12,6,0,.8))}
/* بادج المركز البديل على كارت اللجندري: مستطيل كحلي غامق ونص أبيض عريض زي كارت نيمار */
.fc.shield-card.r-legendary .shf-alts span{
  background:linear-gradient(180deg,#1a2338 0%,#111827 60%,#0b1020 100%);
  border:.24cqw solid rgba(232,238,255,.85);color:#fff;
  box-shadow:0 .2cqw .5cqw rgba(0,0,0,.55)}
.fc.shield-card.r-legendary .shf-name{top:64.6%;color:#ffeeb8;
  background-image:linear-gradient(180deg,#fffdf0 0%,#ffefb6 38%,#f2d183 72%,#dfae4c 100%);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
  /* على الوش البنفسجي الغامق: ظل أقوى على الحروف نفسها بدل أي طبقة على الكارت */
  filter:drop-shadow(0 .1cqw .12cqw rgba(24,10,0,.98)) drop-shadow(0 .34cqw .55cqw rgba(10,4,0,.92)) drop-shadow(0 0 .55cqw rgba(0,0,0,.72))}
.fc.shield-card.r-legendary .shf-stats .st{top:72.17%}
.fc.shield-card.r-legendary .shf-stats .st b{color:#f7d97a;text-shadow:0 1px 2px rgba(0,0,0,.55)}
.fc.shield-card.r-legendary .shf-stats .st i{color:#e8d6a6}
.fc.shield-card.r-legendary .shf-stats .sep{top:71.3%;height:13.2%;
  background:linear-gradient(180deg,rgba(214,175,90,.2),rgba(236,206,134,.9),rgba(214,175,90,.2))}
/* ===== كارت الأيقون على قالب طارق: كل اللي تحت بيتحط من الداتا فوق الوش المحروق =====
   الوش نفسه فيه الإطار الفضي المزدوج وزخرفة الأركان والنافذة بشواطها المنحنية وشعار GG
   والنوتش. الكود بيرسم: التقييم والمركز فوق شمال جوه الإطار، تاب «أيقون» في النوتش،
   الاسم تحته، و٤ أرقام تحت بفواصل رأسية — بنفس أماكن مرجع طارق بالمليمتر. */
/* المراكز البديلة (لحد ٣): شيبس صغيرة جنب بعض تحت المركز على الشمال —
   نفس لغة الكارت: خلفية غامقة وحد فضي رفيع ونص أبيض، ومش بتلمس التقييم ولا الصورة */
/* المراكز البديلة (لحد ٣): عمود على اليمين — كل مركز في بوكس أسود والنص في نص البوكس،
   وحد البوكسات على خط الإطار الفضي (94.1% من عرض الكارت).
   أول بوكس من فوق واقف على آخر كيرف من كيرفات زخرفة الركن اليمين فوق: الكيرفات التلاتة
   بتخلص عند 22.8% (قبلها الشعار بيخلص 14.8%)، فالعمود كله بيبدأ من هناك. */
.fc.shield-card.r-icon .shf-alts{left:auto;right:6.3%;top:22.8%;flex-direction:column;align-items:flex-end;
  gap:.9cqw;direction:ltr;white-space:nowrap}
.fc.shield-card.r-icon .shf-alts span{width:13.2cqw;height:5.8cqw;min-width:0;padding:0;border-radius:1cqw;
  background:rgba(5,7,10,.88);border:.2cqw solid rgba(219,225,236,.6);box-shadow:0 .18cqw .5cqw rgba(0,0,0,.55);
  color:#fff;font-size:4.3cqw;font-weight:800;line-height:1;letter-spacing:.03em;text-align:center;
  display:flex;align-items:center;justify-content:center;text-shadow:0 .1cqw .16cqw rgba(0,0,0,.6)}
/* مفيش شرطة بين المراكز على كارت الأيقون: كل واحد في بوكسه */
.fc.shield-card.r-icon .shf-alts span+span::before{content:none;display:none}
.fc.shield-card.r-icon .shf-rating{left:7.8%;top:16.9%;font-size:17cqw;
  background:none;color:#fff;-webkit-text-fill-color:#fff;
  text-shadow:0 .1cqw .18cqw rgba(0,0,0,.55),0 .45cqw .9cqw rgba(0,0,0,.5)}
.fc.shield-card.r-icon .shf-pos{left:16.85%;top:32%;transform:translateX(-50%);text-align:center;white-space:nowrap;font-size:9.2cqw;color:#fff;
  text-shadow:0 .1cqw .16cqw rgba(0,0,0,.55),0 .35cqw .7cqw rgba(0,0,0,.5)}
.fc.shield-card .shf-pos-w{position:relative;display:inline-block}
/* اللاعب اللي في خانة مش مركزه ومش من مراكزه البديلة: المركز نفسه بيتكتب أحمر بدل أي علامة (طارق، ١٧ ديسمبر ٢٠٢٦) */
.fc.shield-card .shf-pos.is-wrong{color:#ff2f3a !important}
.fc.shield-card .shf-tab{display:none}
/* تاب النوتش: كلمة «أيقون» والشرطتين مقصوصين من مرجع طارق نفسه (PNG شفاف) — مش نص بخطنا،
   وبنفس مكانهم ومقاسهم اللي اتقاسوا في مرجعه. */
.fc.shield-card.r-icon .shf-tab{display:block;position:absolute;left:25.96%;top:81.09%;width:47.48%;height:3.37%;z-index:3}
.fc.shield-card.r-icon .shf-tab img{display:block;width:100%;height:100%}
.fc.shield-card.r-icon .shf-name{top:85.6%;left:13%;right:13%;font-size:6.6cqw;font-weight:900;color:#fff;
  text-shadow:0 .12cqw .2cqw rgba(0,0,0,.6),0 .4cqw .85cqw rgba(0,0,0,.55)}
.fc.shield-card.r-icon .shf-name.len-2{font-size:6.0cqw}
.fc.shield-card.r-icon .shf-name.len-3{font-size:5.0cqw}
/* الأرقام في مرجع طارق على سطر واحد: التسمية قبل الرقم (DEF 45) مش فوقه */
.fc.shield-card.r-icon .shf-stats .st{top:91.9%;flex-direction:row-reverse;align-items:baseline;gap:1.1cqw}
.fc.shield-card.r-icon .shf-stats .st b{font-size:4.6cqw;color:#fff;text-shadow:0 .1cqw .16cqw rgba(0,0,0,.55)}
.fc.shield-card.r-icon .shf-stats .st i{font-size:4.1cqw;color:#efefea;margin-top:0;letter-spacing:.01em;
  text-shadow:0 .1cqw .16cqw rgba(0,0,0,.5)}
.fc.shield-card .shf-stats::before{content:"";position:absolute;left:7%;right:7%;top:71.3%;height:1px;pointer-events:none;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.42) 16%,rgba(255,255,255,.42) 84%,rgba(255,255,255,0));box-shadow:0 1px 0 rgba(0,0,0,.28)}
/* فاصل رفيع هادي بين الاسم وصف الأرقام — على كل وش */
.fc.shield-card.r-icon .shf-stats::before{top:90.3%}
.fc.shield-card.r-gold .shf-stats::before,.fc.shield-card.r-silver .shf-stats::before{top:78.5%}
.fc.shield-card.r-legendary .shf-stats::before,.fc.shield-card.r-special .shf-stats::before{top:71.3%}
.fc.shield-card.r-icon .shf-stats .sep{top:90.3%;height:6.6%;
  background:linear-gradient(180deg,rgba(255,255,255,.2),rgba(255,255,255,.85),rgba(255,255,255,.2))}
.fc.shield-card.r-icon .shf-logos{left:84.4%;top:77%;gap:0}
.fc.shield-card.r-icon .shf-logos .shf-flag{width:10.6cqw;height:6.6cqw;border-radius:.7cqw;
  border:.2cqw solid rgba(255,255,255,.85);box-shadow:0 .2cqw .5cqw rgba(0,0,0,.45)}
/* شارة الأيقون (قرار طاريك، ١٧ ديسمبر ٢٠٢٦): درع ذهبي بكلمة Icon، في مكان شعار النادي
   على العمود الشمال تحت المركز — نفس المقاس والموضع اللي اتوافق عليه في العرض. */
.fc.shield-card.r-icon .shf-iconic{position:absolute;left:15%;top:37.797%;width:15.864cqw;
  transform:translateX(-50%);z-index:9;pointer-events:none;display:block}
/* ===== كارت الأيقون الجديد (تصميم طاريك، ١٧ ديسمبر ٢٠٢٦) =====
   درع عاجي بتشققات دهبية وحدود دهبية، الصورة طالعة فوق الحد شوية، التقييم والمركز
   والشارة والعلم على عمود شمال، والمراكز البديلة شرايط غامقة يمين. */
.fc.shield-card.r-icon{background:transparent;border:0;overflow:visible;border-radius:0}
.fc.shield-card.r-icon .shf-face{width:100%;height:auto;display:block}
.fc.shield-card.r-icon .shf-photo{left:19%;width:66%;top:-1.5%;height:66%;overflow:visible}
.fc.shield-card.r-icon .shf-photo img{filter:grayscale(1) contrast(1.03)}
.fc.shield-card.r-icon .shf-rating{left:13%;top:11%;font-size:15.5cqw;color:#4a3a12;font-weight:900;
  text-shadow:none;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
.fc.shield-card.r-icon .shf-pos{left:15.5%;top:26.5%;font-size:8.6cqw;color:#4a3a12;font-weight:800;
  transform:translateX(-50%);text-align:center;text-shadow:none;background:none;border:0;padding:0}
.fc.shield-card.r-icon .shf-iconic{left:15.5%;top:33%;width:18%;transform:translateX(-50%);z-index:6}
.fc.shield-card.r-icon .shf-logos{left:15.5%;top:50.5%;transform:translateX(-50%);gap:0;z-index:5}
.fc.shield-card.r-icon .shf-logos .shf-flag{width:16cqw;height:10.4cqw;border-radius:.6cqw;
  border:.28cqw solid #fff;box-shadow:0 .2cqw .5cqw rgba(0,0,0,.22);object-fit:cover}
.fc.shield-card.r-icon .shf-alts{left:auto;right:6.5%;top:19%;flex-direction:column;align-items:flex-end;gap:1.1cqw}
.fc.shield-card.r-icon .shf-alts span{width:14.6cqw;height:6.2cqw;min-width:0;padding:0;border-radius:1cqw;
  background:#16241b;color:#f6ecd2;font-size:4.4cqw;font-weight:800;display:flex;align-items:center;
  justify-content:center;box-shadow:0 .2cqw .4cqw rgba(0,0,0,.28)}
.fc.shield-card.r-icon .shf-alts span+span::before{content:none;display:none}
.fc.shield-card.r-icon .shf-name{top:63.5%;left:11%;right:11%;font-size:8.4cqw;font-weight:900;
  color:#4a3a12;text-transform:uppercase;letter-spacing:.01em;text-shadow:none;
  font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
.fc.shield-card.r-icon .shf-name.len-2{font-size:7.6cqw}
.fc.shield-card.r-icon .shf-name.len-3{font-size:6.4cqw}
.fc.shield-card.r-icon .shf-stats .st{top:71.5%;flex-direction:column;align-items:center;gap:.2cqw}
.fc.shield-card.r-icon .shf-stats .st b{font-size:8.6cqw;color:#4a3a12;font-weight:800;text-shadow:none;
  font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
.fc.shield-card.r-icon .shf-stats .st i{font-size:5.2cqw;color:#6b5c34;order:-1;letter-spacing:.02em;
  text-shadow:none;font-weight:700}
.fc.shield-card.r-icon .shf-stats::before{display:none}
.fc.shield-card.r-icon .shf-stats .sep{display:none}
.fc.shield-card.r-icon .shf-tab{display:none}
.fc.shield-card.r-icon .shf-band{display:none !important}
/* ضبط تاني بعد أول رندر: الصورة على يمين الكارت، التقييم غامق ومش متغطي،
   والاسم والصف الأرقام جوه حدود الدرع. */
.fc.shield-card.r-icon .shf-photo{left:32%;width:56%;top:3%;height:61%}
.fc.shield-card.r-icon .shf-rating{left:12.5% !important;top:11% !important;font-size:15.4cqw !important;z-index:8;
  background:linear-gradient(180deg,#6f5828 0%,#45341b 55%,#2b2111 100%) !important;
  -webkit-background-clip:text !important;background-clip:text !important;
  -webkit-text-fill-color:transparent !important;color:transparent !important}
.fc.shield-card.r-icon .shf-pos{left:17% !important;top:26.6% !important;font-size:7.2cqw !important;z-index:8}
.fc.shield-card.r-icon .shf-iconic{left:15.5% !important;top:33.5% !important;width:17% !important;z-index:7}
.fc.shield-card.r-icon .shf-logos{left:15.5% !important;top:50.5% !important;z-index:6}
.fc.shield-card.r-icon .shf-name{top:66.5% !important;left:14% !important;right:14% !important;
  font-size:9.4cqw !important;z-index:8}
.fc.shield-card.r-icon .shf-stats{left:13% !important;right:13% !important;z-index:8}
.fc.shield-card.r-icon .shf-stats .st{top:75% !important}
.fc.shield-card.r-icon .shf-stats .st b{font-size:8cqw !important}
.fc.shield-card.r-icon .shf-stats .st i{font-size:5cqw !important}
.fc.shield-card.r-icon .shf-alts{top:17% !important;right:7% !important;z-index:8}
/* التصميم الجديد: قالب تاريك نفسه كخلفية كاملة (926×1120)، وكل موضع تحت ده مقيس
   من صورته image-8ccecc18.png كنسبة من أبعاد الكارت — مش بالتقدير. */
.fc.shield-card.r-icon{aspect-ratio:3/4.05;height:auto !important;overflow:visible !important}
.fc.shield-card.r-icon .shf-photo.pe-dim::after{display:none !important}
.fc.shield-card.r-icon .shf-photo{left:40.5% !important;width:43% !important;top:6% !important;height:63% !important;
  overflow:hidden !important;z-index:4;background:none !important;box-shadow:none !important;border:0 !important;
  -webkit-mask-image:linear-gradient(to right,transparent 0,#000 13%,#000 74%,transparent 97%),linear-gradient(to bottom,transparent 0,#000 9%,#000 70%,rgba(0,0,0,.45) 86%,transparent 100%) !important;
  -webkit-mask-composite:source-in !important;
  mask-image:linear-gradient(to right,transparent 0,#000 13%,#000 74%,transparent 97%),linear-gradient(to bottom,transparent 0,#000 9%,#000 70%,rgba(0,0,0,.45) 86%,transparent 100%) !important;
  mask-composite:intersect !important;
  -webkit-mask-repeat:no-repeat !important;mask-repeat:no-repeat !important;
  -webkit-mask-size:100% 100% !important;mask-size:100% 100% !important}
.fc.shield-card.r-icon .shf-photo.pe-wide{
  -webkit-mask-image:linear-gradient(to right,transparent 0,#000 4%,#000 96%,transparent 100%),linear-gradient(to bottom,transparent 0,#000 9%,#000 70%,rgba(0,0,0,.45) 86%,transparent 100%) !important;
  -webkit-mask-composite:source-in !important;
  mask-image:linear-gradient(to right,transparent 0,#000 4%,#000 96%,transparent 100%),linear-gradient(to bottom,transparent 0,#000 9%,#000 70%,rgba(0,0,0,.45) 86%,transparent 100%) !important;
  mask-composite:intersect !important;
  -webkit-mask-size:100% 100% !important;mask-size:100% 100% !important}
.fc.shield-card.r-icon .shf-photo img{width:100% !important;height:auto !important;left:0 !important;top:0 !important;
  filter:grayscale(1) contrast(1.2) brightness(1.06) !important;mix-blend-mode:normal !important;opacity:1 !important;
  transform-origin:0 0 !important;transform:translate(var(--tx,0%),var(--ty,0%)) scale(var(--s,1)) !important}
.fc.shield-card.r-icon .shf-rating{left:15.5% !important;top:13.9% !important;font-size:12.4cqw !important;line-height:1 !important;z-index:6;
  background:linear-gradient(180deg,#7a6229 0%,#4a3a17 55%,#2c2311 100%) !important;
  -webkit-background-clip:text !important;background-clip:text !important;
  -webkit-text-fill-color:transparent !important;color:transparent !important}
.fc.shield-card.r-icon .shf-pos{left:15.5% !important;top:22.6% !important;font-size:7.6cqw !important;z-index:6;
  color:#4a3a12 !important;text-align:left !important;transform:none !important}
.fc.shield-card.r-icon .shf-iconic-img{display:block;position:absolute;left:19.87%;top:33.75%;width:15.77%;z-index:9;pointer-events:none}
.fc.shield-card.r-icon .shf-iconic{display:block !important;position:absolute;left:13% !important;top:33% !important;
  width:13.5cqw !important;transform:none !important;z-index:9 !important}
/* العلم: مقاسه ونسبته من تصميمه 146×97 بكسل = 15.8cqw × 10.5cqw، عند 19.7% / 51.7% */
.fc.shield-card.r-icon .shf-logos{left:19.52% !important;top:52.86% !important;transform:none !important;z-index:5}
.fc.shield-card.r-icon .shf-logos .shf-flag{width:15.72cqw !important;height:9.05cqw !important;border-radius:.35cqw !important;
  border:0 !important;box-shadow:none !important;object-fit:cover}
/* الاسم على شريط الاسم الفاتح (y 0.545–0.629 في تصميمه) */
.fc.shield-card.r-icon .shf-name{top:61.5% !important;left:12% !important;right:12% !important;font-size:8.2cqw !important;z-index:6;
  color:#3f3315 !important;text-shadow:none !important}
/* الأرقام: مراكز الأعمدة في تصميمه 0.294 / 0.450 / 0.601 / 0.735 من العرض */
.fc.shield-card.r-icon .shf-stats{left:22.05% !important;right:19.15% !important;z-index:6}
/* الاسم الطويل: تصغير تدريجي بدل ما يطلع بره الشريط */
/* المراكز البديلة: العمود يتظبط لوحده لما يبقى فيه مراكز كتير (١ + N) */
.fc.shield-card.r-icon .shf-alts{gap:min(1.6cqw,calc(9cqw / var(--an,2))) !important}
.fc.shield-card.r-icon .shf-alts span{height:min(6.5cqw,calc(40cqw / var(--an,2))) !important;
  font-size:min(3.8cqw,calc(23cqw / var(--an,2))) !important}
/* حجم خط الاسم: مقيس لكل اسم على حدة من عرض النص الحقيقي (٨٨٪ من خانته) */
.fc.shield-card.r-icon .shf-name{font-size:var(--nfs,9.24cqw) !important}
.fc.shield-card.r-icon .shf-stats .st{top:78.5% !important;height:auto !important;width:25% !important;display:flex !important;
  flex-direction:column !important;align-items:center !important;gap:1.5cqw !important;text-align:center !important}
.fc.shield-card.r-icon .shf-stats .st i{order:1 !important}
.fc.shield-card.r-icon .shf-stats .st b{order:2 !important}
.fc.shield-card.r-icon .shf-stats .st:nth-of-type(1){left:0 !important}
.fc.shield-card.r-icon .shf-stats .st:nth-of-type(2){left:25% !important}
.fc.shield-card.r-icon .shf-stats .st:nth-of-type(3){left:50% !important}
.fc.shield-card.r-icon .shf-stats .st:nth-of-type(4){left:75% !important}
.fc.shield-card.r-icon .shf-stats .st b{font-size:7cqw !important;color:#4a3a17 !important}
.fc.shield-card.r-icon .shf-stats .st i{display:block !important;font-size:4.5cqw !important;font-weight:800 !important;
  color:#6a5526 !important;letter-spacing:.02em !important;font-style:normal !important;line-height:1 !important}
/* المراكز البديلة: مربعات 98×60 و99×61 و101×63 بكسل، مسافة 15–16 بكسل */
.fc.shield-card.r-icon .shf-alts{top:22.7% !important;right:auto !important;left:80.5% !important;
  flex-direction:column;align-items:flex-start;gap:1.6cqw;z-index:7}
.fc.shield-card.r-icon .shf-alts span{width:10.6cqw !important;height:6.5cqw !important;min-width:0;padding:0;border-radius:1cqw;
  background:#12100c;color:#f4e7c6;font-size:3.8cqw;font-weight:800;display:flex;align-items:center;justify-content:center;
  border:.15cqw solid rgba(210,170,80,.55);box-shadow:0 .2cqw .4cqw rgba(0,0,0,.35)}
.fc.shield-card.r-icon .shf-alts span+span::before{content:none;display:none}
/* ضبط المقاسات من قياس الإنك في صورته: ارتفاع حبر الاسم 0.063 من الطول،
   التسميات 0.036، الأرقام 0.046، وأعمدة الأرقام على 0.295 / 0.450 / 0.603 / 0.737 */
.fc.shield-card.r-icon .shf-name{top:64.0% !important;font-size:9.24cqw !important}
.fc.shield-card.r-icon .shf-stats .st b{font-size:7.41cqw !important}
.fc.shield-card.r-icon .shf-stats .st i{display:none !important}
.fc.shield-card.r-icon .shf-stats .st:nth-of-type(1){left:12.96% !important}
.fc.shield-card.r-icon .shf-stats .st:nth-of-type(2){left:38.84% !important}
.fc.shield-card.r-icon .shf-stats .st:nth-of-type(3){left:63.64% !important}
.fc.shield-card.r-icon .shf-stats .st:nth-of-type(4){left:86.96% !important}
.fc.shield-card.r-icon .shf-logos{left:19.5% !important;top:52.9% !important}
/* خط تصميمه مضغوط: بنضغط عرض النص بدل ما نكبّر الخط عشان يفضل بنفس ارتفاعه ومش يطلع برة الدرع */
.fc.shield-card.r-icon .shf-name{font-size:8.6cqw !important;transform:scaleX(.82) !important;transform-origin:50% 50% !important;white-space:nowrap !important}
.fc.shield-card.r-icon .shf-rating{left:19.9% !important;top:15.8% !important;font-size:14.9cqw !important;
  transform:scaleX(.86) !important;transform-origin:left center !important}
.fc.shield-card.r-icon .shf-pos{left:19.5% !important;top:26.2% !important;font-size:9.7cqw !important;width:15.4cqw !important;
  transform:scaleX(.8) !important;transform-origin:center center !important;text-align:center !important}
.fc.shield-card.r-icon .shf-photo img{-webkit-mask-image:linear-gradient(to bottom,#000 0 76%,rgba(0,0,0,.55) 90%,transparent 100%) !important;
  mask-image:linear-gradient(to bottom,#000 0 76%,rgba(0,0,0,.55) 90%,transparent 100%) !important}
.fc.shield-card.r-legendary .shf-logos{left:0;right:0;top:78.8%;justify-content:center;gap:.9cqw;align-items:center}
.fc.shield-card.r-legendary .shf-logos img{height:4.0cqw;width:4.4cqw;object-fit:contain;
  background:#eef2f7;border:.16cqw solid #c8a95f;border-radius:.9cqw;padding:.35cqw;
  box-shadow:0 .1cqw .3cqw rgba(0,0,0,.45)}
.fc.shield-card.r-legendary .shf-logos .shf-flag{height:4.0cqw;width:4.4cqw;object-fit:cover;border-radius:.9cqw;padding:0}
/* ===== كارت الجولد الجديد (تصميم طارق، 15 ديسمبر 2026) =====
   وش الدرع الدهبي: إطار بزوايا مدببة وشرايط لمعان قطرية، كريست GG فوق في النص،
   استاد بعرض الكارت، وصورة اللاعب في النص بتغطي جزء من الاستاد. شريط الاسم
   والأرقام والبادجات كلهم من الداتا فوق الوش — مفيش صورة لاعب جوّا الوش. */
/* كارت الدرع نسبة 3/4.05 (0.7407) والكارت المطبوخ 700/854 (0.8197)، فبنفس العرض كارت
   الدرع بيطلع أطول من اللي جنبه في الصف. 90.36% من العرض بتخلي ارتفاعه يساويه بالظبط. */
.fut-pitch .pitch-player.has-player-card > .fc.shield-card{width:calc(var(--card-w) * .9036)}
.match-pitch .pitch-player.has-player-card > .fc.shield-card{width:calc(var(--card-w) * .9036)}
.bench-slot .fc.shield-card{width:81.3%}
.choice-card .fc.shield-card{width:90.4%}
.fcwrap > .fc.shield-card{width:90.4%}
/* ===== كارت السبيشال =====
   نفس قواعد اللجندري على وش الدرع التركواز/الذهبي: نفس مقاس الراس
   (30.7% من ارتفاع الكارت)، الرقم والمركز بعيدين عن الإطار والمركز في النص
   تحت الرقم، والصف اللي تحت علم | دوري | نادي من غير أي بلاطة أو بوردر.
   ده تصميم الصبح المعتمد (فرع icon-cards-two، كوميت 2054fbb). */
.fc.shield-card .shf-band{display:none}
.fc.shield-card.r-special .shf-band{display:block;position:absolute;left:6%;right:6%;top:61%;height:14%;z-index:3;pointer-events:none;
  background:linear-gradient(180deg,rgba(6,8,16,0) 0%,rgba(6,8,16,.52) 34%,rgba(6,8,16,.62) 72%,rgba(6,8,16,0) 100%);
  -webkit-mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0%,#000 10%,#000 90%,rgba(0,0,0,0) 100%);
  mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0%,#000 10%,#000 90%,rgba(0,0,0,0) 100%)}
.fc.shield-card.r-special .shf-photo{left:5%;width:90%;top:20.5%;height:58%;
  -webkit-mask-image:linear-gradient(180deg,#000 0%,#000 74%,rgba(0,0,0,0) 98%);
  mask-image:linear-gradient(180deg,#000 0%,#000 74%,rgba(0,0,0,0) 98%)}
.fc.shield-card.r-special .shf-rating{left:18.6%;top:21.7%;font-size:13.6cqw;
  background-image:linear-gradient(180deg,#fffbe6 0%,#ffeeb2 36%,#ecca6d 70%,#b8912f 100%);
  filter:drop-shadow(0 0 .08cqw rgba(40,20,0,.95)) drop-shadow(0 .35cqw .4cqw rgba(15,8,0,.65))}
.fc.shield-card.r-special .shf-pos{left:25.9%;top:32.7%;transform:translateX(-50%);text-align:center;white-space:nowrap;
  font-size:6.6cqw;color:#ffeeb8;
  background-image:linear-gradient(180deg,#fffdf0 0%,#ffefb6 40%,#f2d183 74%,#dfae4c 100%);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
  filter:drop-shadow(0 .08cqw .1cqw rgba(28,14,0,.95)) drop-shadow(0 .26cqw .42cqw rgba(12,6,0,.8))}
.fc.shield-card.r-special .shf-alts{right:14.5%;top:22.5%}
.fc.shield-card.r-special .shf-alts span{
  background:linear-gradient(180deg,#1a2338 0%,#111827 60%,#0b1020 100%);
  border:.24cqw solid rgba(232,238,255,.85);color:#fff;
  box-shadow:0 .2cqw .5cqw rgba(0,0,0,.55)}
.fc.shield-card.r-special .shf-name{top:64.4%;color:#ffeeb8;text-shadow:none;
  background-image:linear-gradient(180deg,#fffdf0 0%,#ffefb6 38%,#f2d183 72%,#dfae4c 100%);
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
  filter:drop-shadow(0 .1cqw .12cqw rgba(28,14,0,.95)) drop-shadow(0 .34cqw .55cqw rgba(12,6,0,.85))}
.fc.shield-card.r-special .shf-stats .st{top:72.9%}
.fc.shield-card.r-special .shf-stats .st b{color:#f7d97a;text-shadow:0 1px 2px rgba(0,0,0,.55)}
.fc.shield-card.r-special .shf-stats .st i{color:#e8d6a6}
.fc.shield-card.r-special .shf-stats .sep{top:71.3%;height:14.7%;
  background:linear-gradient(180deg,rgba(214,175,90,.2),rgba(236,206,134,.9),rgba(214,175,90,.2))}
.fc.shield-card.r-special .shf-logos{left:0;right:0;top:80.3%;justify-content:center;gap:1.2cqw;align-items:center}
.fc.shield-card.r-special .shf-logos img{height:4.6cqw;width:5cqw;object-fit:contain;
  border:0;border-radius:0;box-shadow:none;background:none}
.fc.shield-card.r-special .shf-logos .shf-flag{height:4.6cqw;width:5cqw;object-fit:cover;border-radius:.9cqw}
.fc.shield-card.r-gold .shf-band,.fc.shield-card.r-silver .shf-band{display:none}
/* تصميم الجولد مفيهوش مكان لشارات المراكز البديلة (مش موجودة في مرجع طارق) */
.fc.shield-card.r-gold .shf-alts,.fc.shield-card.r-silver .shf-alts{display:flex;right:auto;left:13.45%;top:8.4%;transform:none;flex-direction:row;justify-content:flex-start;gap:1cqw}
.fc.shield-card.r-gold .shf-alts span,.fc.shield-card.r-silver .shf-alts span{width:auto;height:auto;border:0;border-radius:1.5cqw;background:rgba(16,22,30,.66);color:#fff;font-size:3.3cqw;font-weight:900;opacity:1;padding:.5cqw 1.25cqw;line-height:1.15}
.fc.shield-card.r-gold .shf-photo,.fc.shield-card.r-silver .shf-photo{left:8%;width:84%;top:17.16%;height:54.59%;overflow:hidden}
.fc.shield-card.r-gold .shf-photo img,.fc.shield-card.r-silver .shf-photo img{width:108.7%;height:auto;left:-4.35%;top:4%;-webkit-mask-image:linear-gradient(180deg,rgba(0,0,0,0) 0,rgba(0,0,0,.85) 3.2%,#000 6%);mask-image:linear-gradient(180deg,rgba(0,0,0,0) 0,rgba(0,0,0,.85) 3.2%,#000 6%)}
/* وش من كارت الصورة لما مفيش صورة مقطوعة: نفس شباك الصورة، مقصوصة على الوش،
   وحواف ناعمة عشان خلفية الكارت ما تبانش كمستطيل جوّا الدرع. */
.fc.shield-card .shf-photo.is-art{overflow:hidden;
  -webkit-mask-image:radial-gradient(ellipse 78% 82% at 50% 44%,#000 58%,rgba(0,0,0,0) 100%);
  mask-image:radial-gradient(ellipse 78% 82% at 50% 44%,#000 58%,rgba(0,0,0,0) 100%)}
.fc.shield-card .shf-photo.is-art img{position:absolute;width:320%;height:auto;left:-110%;top:-45%}
.fc.shield-card.r-gold .shf-photo.is-art img,.fc.shield-card.r-silver .shf-photo.is-art img{width:180%;left:-40%;top:-18%}
.fc.shield-card.r-legendary .shf-photo.is-art img{width:200%;left:-60%;top:-28%}
.fc.shield-card.r-special .shf-photo.is-art img{width:200%;left:-60%;top:-28%}
.fc.shield-card.r-gold .shf-rating,.fc.shield-card.r-silver .shf-rating{left:13.45%;top:16.35%;font-size:14.35cqw;letter-spacing:.01em;
  background:none;-webkit-text-fill-color:#2c1b00;color:#2c1b00}
.fc.shield-card.r-gold .shf-pos,.fc.shield-card.r-silver .shf-pos{left:22.4%;top:28.45%;transform:translateX(-50%);text-align:center;
  white-space:nowrap;font-size:5.6cqw;font-weight:900;color:#2c1b00;letter-spacing:.01em}
.fc.shield-card.r-gold .shf-name,.fc.shield-card.r-silver .shf-name{top:72.78%;font-size:6.5cqw;font-weight:900;color:#fff8d7;
  text-shadow:0 .16cqw .4cqw rgba(64,38,0,.45)}
.fc.shield-card.r-gold .shf-name.len-2,.fc.shield-card.r-silver .shf-name.len-2{font-size:6.2cqw}
.fc.shield-card.r-gold .shf-name.len-3,.fc.shield-card.r-silver .shf-name.len-3{font-size:5.2cqw}
.fc.shield-card.r-gold .shf-stats .st,.fc.shield-card.r-silver .shf-stats .st{top:80.0%}
.fc.shield-card.r-gold .shf-stats .st b,.fc.shield-card.r-silver .shf-stats .st b{font-size:4.85cqw;color:#fff9c9}
.fc.shield-card.r-gold .shf-stats .st i,.fc.shield-card.r-silver .shf-stats .st i{font-size:2.05cqw;color:#fff4ac;margin-top:.5cqw;letter-spacing:.05em}
.fc.shield-card.r-gold .shf-stats .sep,.fc.shield-card.r-silver .shf-stats .sep{top:78.5%;height:13.5%;
  background:linear-gradient(180deg,rgba(255,247,205,.25),rgba(255,247,205,.9),rgba(255,247,205,.25))}
.fc.shield-card.r-gold .shf-logos,.fc.shield-card.r-silver .shf-logos{left:0;right:0;top:87.0%;justify-content:center;gap:2.4cqw}
.fc.shield-card.r-gold .shf-logos img,.fc.shield-card.r-silver .shf-logos img{height:5cqw;width:auto;object-fit:contain;
  border:0;border-radius:0;box-shadow:none;background:none}
.fc.shield-card.r-gold .shf-logos .shf-flag,.fc.shield-card.r-silver .shf-logos .shf-flag{height:5cqw;width:auto;object-fit:contain;border-radius:.3cqw}
/* الفضي: نفس هندسة الجولد بالحرف، بحبر فضي/أبيض بدل الدهبي */
.fc.shield-card.r-silver .shf-rating{background:linear-gradient(180deg,#7d8a97 0%,#3b4652 42%,#10161d 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent}
.fc.shield-card.r-silver .shf-name{color:#1b2530;text-shadow:0 .16cqw .45cqw rgba(255,255,255,.55)}
.fc.shield-card.r-silver .shf-stats .st b{color:#f2f7fd}
.fc.shield-card.r-silver .shf-stats .st i{color:#dde7f2}
.fc.shield-card.r-silver .shf-pos{color:#26313d}
.fc.shield-card.r-gold .shf-alts span,.fc.shield-card.r-silver .shf-alts span{background:#141c26;color:#fff;-webkit-text-fill-color:#fff;opacity:1;border-radius:1.5cqw;padding:.5cqw 1.25cqw;font-size:3.3cqw;font-weight:900;box-shadow:0 .2cqw .5cqw rgba(0,0,0,.5);line-height:1.15}
/* ===== كارت الجولد الجديد (قالب طارق، ١٧ ديسمبر ٢٠٢٦) =====
   الفريم والصفيحة وشريط «جولد» من الأصل face-gold-v2.webp (مقاس الكارت 700×945 وزوايا شفافة).
   الاسم والأرقام جوه الصفيحة، والحبر بنّي غامق #4b2d11 زي المثال. القواعد دي للجولد بس — الفضي زي ما هو. */
/* التقييم والمركز الأساسي: بنّي زي ملف تصميمه (#503010 / #4b2d11) + هالة كريمي خفيفة حوالين
   حدود الحرف (مش تعبئة جواه) عشان يبان على الصور الغامقة (طارق، ١٧ ديسمبر ٢٠٢٦). */
/* التقييم والمركز الأساسي على نفس محور واحد (مركزهم 15% من عرض الكارت زي تصميمه):
   بنّي #4b2d11 + هالة كريمي متوهجة حوالين الحرف نفسه (طارق، ١٧ ديسمبر ٢٠٢٦). */
.fc.shield-card.r-gold .shf-rating{left:15%;transform:translateX(-50%);top:17.6%;font-size:17.8cqw;line-height:.92;
  color:#4b2d11;-webkit-text-fill-color:#4b2d11;background:none;text-align:center;white-space:nowrap;
  text-shadow:0 0 .5cqw rgba(245,216,172,1),0 0 1.35cqw rgba(245,216,172,.92),
    0 0 2.7cqw rgba(245,216,172,.72),0 0 4.2cqw rgba(245,216,172,.42),
    0 .1cqw .25cqw rgba(56,30,0,.35)}
.fc.shield-card.r-gold .shf-pos{left:15%;transform:translateX(-50%);top:30.8%;font-size:6.9cqw;font-weight:900;
  color:#4b2d11;-webkit-text-fill-color:#4b2d11;text-align:center;white-space:nowrap;
  text-shadow:0 0 .45cqw rgba(245,216,172,1),0 0 1.15cqw rgba(245,216,172,.85),
    0 0 2.2cqw rgba(245,216,172,.6),0 0 3.4cqw rgba(245,216,172,.35)}
/* المركز الغلط بيفضل أحمر، والهالة حوله غامقة بدل الكريمي عشان الأحمر يفضل نضيف */
.fc.shield-card.r-gold .shf-pos.is-wrong{text-shadow:0 0 .3cqw rgba(0,0,0,.45),0 .1cqw .2cqw rgba(0,0,0,.4)}
.fc.shield-card.r-gold .shf-photo{left:0;width:100%;top:0;height:100%;z-index:1;
  border-radius:6.14% / 4.1%;overflow:hidden;
  /* الصورة بتمشي لحد أول خط في شريط الاسم (٨٠.٣٪ من ارتفاع الكارت — نفس مكان الحد في
     تصميم طارق) وبعد كده الشريط والخطين بتوعه، فمفيش قميص تحت الكريست ولا العلم. */
  -webkit-mask-image:linear-gradient(180deg,#000 0%,#000 84.9%,rgba(0,0,0,0) 85.4%);
  mask-image:linear-gradient(180deg,#000 0%,#000 84.9%,rgba(0,0,0,0) 85.4%)}
.fc.shield-card.r-gold .shf-photo img{width:98%;left:1%;top:7.5%;
  /* فيد خفيف على آخر ٧٪ من حافة الصورة تحت وعلى اليمين — الحافتين الحادين بيقفلوا الصورة
     ويبانوا كخط على الذهبي (طارق، ١٧ ديسمبر ٢٠٢٦). مفيش أي جزء من الصورة بيتشال، بيتلاشى بس. */
  -webkit-mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0,#000 11%,#000 89%,rgba(0,0,0,0) 100%),linear-gradient(180deg,#000 0,#000 88%,rgba(0,0,0,0) 100%);
  mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0,#000 11%,#000 89%,rgba(0,0,0,0) 100%),linear-gradient(180deg,#000 0,#000 88%,rgba(0,0,0,0) 100%);
  -webkit-mask-composite:source-in;mask-composite:intersect}
.fc.shield-card.r-gold .shf-face-top{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none}
/* المراكز البديلة على الجولد في نفس مكان كارت الأيقون بالظبط: عمود على اليمين تحت لوجو GG،
   حدّه اليمين على خط اللوجو (93.7% من العرض)، وكل مركز في بوكس لوحده (طارق، ١٧ ديسمبر ٢٠٢٦).
   التقييم والمركز الأساسي فضلوا فوق شمال زي ما هما. */
.fc.shield-card.r-gold .shf-alts{left:auto;right:6.3%;top:22.8%;transform:none;
  flex-direction:column;align-items:flex-end;justify-content:flex-start;gap:.9cqw;white-space:nowrap}
.fc.shield-card.r-gold .shf-alts span{width:13.2cqw;height:5.8cqw;min-width:0;padding:0;
  border-radius:1cqw;background:rgba(5,7,10,.88);border:.2cqw solid rgba(233,204,136,.6);
  color:#fff;-webkit-text-fill-color:#fff;opacity:1;
  font-size:4.3cqw;font-weight:800;line-height:1;letter-spacing:.03em;
  box-shadow:0 .18cqw .5cqw rgba(0,0,0,.55);
  display:flex;align-items:center;justify-content:center;text-shadow:0 .1cqw .16cqw rgba(0,0,0,.6)}
.fc.shield-card.r-gold .shf-alts span+span::before{content:none;display:none}
.fc.shield-card.r-gold .shf-name{top:86.5%;left:6%;right:6%;font-size:8.6cqw;line-height:1.05;
  color:#4b2d11;text-transform:uppercase;letter-spacing:.005em;
  text-shadow:0 .12cqw .3cqw rgba(255,242,196,.55)}
.fc.shield-card.r-gold .shf-name.len-2{font-size:7.3cqw}
.fc.shield-card.r-gold .shf-name.len-3{font-size:5.8cqw}
.fc.shield-card.r-gold .shf-stats .st{top:92.9%;flex-direction:row-reverse;align-items:baseline;gap:1.2cqw}
.fc.shield-card.r-gold .shf-stats .st b{font-size:5.0cqw;color:#4b2d11}
.fc.shield-card.r-gold .shf-stats .st i{font-size:4.3cqw;color:#4b2d11;margin-top:0;letter-spacing:.02em}
.fc.shield-card.r-gold .shf-stats::before{display:none}
.fc.shield-card.r-gold .shf-stats .sep{top:92.4%;height:6.2%;
  background:linear-gradient(180deg,rgba(75,45,17,.12),rgba(75,45,17,.8),rgba(75,45,17,.12))}
/* عمود واحد على شمال الكارت: الرقم، وتحته المركز، وتحته شعار النادي، وتحته العلم — كله على
   محور واحد (١٥٪ من عرض الكارت) زي صورة المرجع اللي بعتها طارق (١٧ ديسمبر ٢٠٢٦).
   المقاسات من المرجع نفسه بالنسبة لارتفاع الرقم: النادي ١.٣ × ارتفاع الرقم، والعلم ١.٤٩ ×،
   والمسافة من المركز للنادي ٠.٢٩ ×، ومن النادي للعلم ٠.٤٥ ×.
   النادي على ١٥.٨٦cqw (١١١ بكسل على كارت ٧٠٠)، والعلم أقصى عرض ١٨.١cqw وأقصى ارتفاع ٨.٤٪
   من طول الكارت عشان الأعلام المربعة (سويسرا) ما تبقاش أتخن من النادي.
   الرقم والمركز متلمسوش: هما اللي العمود بيتبني عليهم. صف الشعارات القديم بيتشال على الجولد. */
.fc.shield-card.r-gold .shf-logos{display:none}
.fc.shield-card.r-gold .shf-crest-g{position:absolute;left:15%;transform:translateX(-50%);top:37.797%;
  bottom:auto;right:auto;width:15.864cqw;height:auto;z-index:3;object-fit:contain;filter:none}
/* العلم شفاف ١٠٠٪ (طارق، ١٧ ديسمبر ٢٠٢٦): مفيش خلفية ولا بادينج ولا بوردر ولا زوايا مدورة ولا ظل
   ولا قص — الصورة نفسها بس، فمفيش أي مستطيل بيقطع اللي وراه. */
.fc.shield-card.r-gold .shf-flag-g{position:absolute;left:15%;transform:translateX(-50%);top:53.586%;
  bottom:auto;right:auto;width:auto;height:auto;max-width:18.108cqw;max-height:8.4%;z-index:3;
  background:none;border:0;border-radius:0;box-shadow:none;padding:0;outline:0;
  clip-path:none;-webkit-mask-image:none;mask-image:none;object-fit:contain}
/* ===== مكان سطر الأرقام (ATK/MID/DEF/GK) — من مكان واحد لكل وش بيقعد على صفيحة تحت =====
   كان كل وش بيحدد مكان السطر برقم top خاص بيه، والجولد طلع السطر قاعد على الخط الداخلي
   للإطار وأعمدة الفصل بتعدّيه ١٢ بكسل (طارق، ١٧ ديسمبر ٢٠٢٦).
   القاعدة دي بتثبّت السطر من تحت خالص (bottom) على وش الجولد والأيقون، فالمسافة بينه وبين
   الخط الداخلي بقت واحدة في النوعين (~٢.٣٪ من طول الكارت) وأعمدة الفصل بتخلص فوق الخط.
   مفيش أي وش ليه رقم مخصوص تاني، والاسم وباقي الكارت زي ما هم. */
.fc.shield-card.r-gold .shf-stats .st,
.fc.shield-card.r-icon .shf-stats .st{top:auto;bottom:4.4%}
.fc.shield-card.r-gold .shf-stats .sep,
.fc.shield-card.r-icon .shf-stats .sep{top:auto;bottom:5.2%;height:5.6%}
/* حجم خط الاسم: مقيس لكل اسم على حدة من عرض النص الحقيقي (٨٨٪ من خانته) — آخر قاعدة عشان تكسب */
.fc.shield-card.r-icon .shf-name{font-size:var(--nfs,9.24cqw) !important}
/* ===== كارت الفضي الجديد (١٨ ديسمبر ٢٠٢٦) =====
   الفضي بقى على قالب الجولد بالحرف: نفس الفريم، نفس صفيحة الاسم، نفس مكان الرقم
   والمركز والاسم وصف الأرقام. اللي بيتغيّر: الحبر فضي/كحلي بدل الدهبي، وعلم اللاعب
   قاعد في خلفية الصفيحة نفسها بدل ما يبقى في العمود الشمال. */
.fc.shield-card.r-silver .shf-rating{left:15%;transform:translateX(-50%);top:17.6%;font-size:17.8cqw;line-height:.92;
  color:#1b2530;-webkit-text-fill-color:#1b2530;background:none;text-align:center;white-space:nowrap;
  text-shadow:0 0 .3cqw rgba(240,246,252,.9),0 0 .9cqw rgba(240,246,252,.7),0 0 1.9cqw rgba(240,246,252,.35),
    0 .1cqw .25cqw rgba(8,14,22,.4)}
.fc.shield-card.r-silver .shf-pos{left:15%;transform:translateX(-50%);top:30.8%;font-size:6.9cqw;font-weight:900;
  color:#1b2530;-webkit-text-fill-color:#1b2530;text-align:center;white-space:nowrap;
  text-shadow:0 0 .3cqw rgba(240,246,252,.9),0 0 .85cqw rgba(240,246,252,.6),0 .1cqw .22cqw rgba(8,14,22,.35)}
.fc.shield-card.r-silver .shf-pos.is-wrong{text-shadow:0 0 .3cqw rgba(0,0,0,.45),0 .1cqw .2cqw rgba(0,0,0,.4)}
.fc.shield-card.r-silver .shf-photo{left:0;width:100%;top:0;height:100%;z-index:1;
  border-radius:6.14% / 4.1%;overflow:hidden;
  -webkit-mask-image:linear-gradient(180deg,#000 0%,#000 84.9%,rgba(0,0,0,0) 85.4%);
  mask-image:linear-gradient(180deg,#000 0%,#000 84.9%,rgba(0,0,0,0) 85.4%)}
/* اللاعب مرفوع لفوق شوية في الكادر: الجولد بيبدأ الصورة عند ٧.٥٪ والفضي عند ٢.٦٪ */
.fc.shield-card.r-silver .shf-photo img{width:98%;height:auto;left:1%;top:2.6%;
  -webkit-mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0,#000 11%,#000 89%,rgba(0,0,0,0) 100%),linear-gradient(180deg,#000 0,#000 88%,rgba(0,0,0,0) 100%);
  mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0,#000 11%,#000 89%,rgba(0,0,0,0) 100%),linear-gradient(180deg,#000 0,#000 88%,rgba(0,0,0,0) 100%);
  -webkit-mask-composite:source-in;mask-composite:intersect}
.fc.shield-card.r-silver .shf-photo.is-art img{width:98%;left:1%;top:2.6%}
.fc.shield-card.r-silver .shf-face-top{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none}
.fc.shield-card.r-silver .shf-alts{display:flex;left:auto;right:6.3%;top:22.8%;transform:none;
  flex-direction:column;align-items:flex-end;justify-content:flex-start;gap:.9cqw;white-space:nowrap}
.fc.shield-card.r-silver .shf-alts span{width:13.2cqw;height:5.8cqw;min-width:0;padding:0;
  border-radius:1cqw;background:rgba(8,12,18,.88);border:.2cqw solid rgba(226,236,246,.65);
  color:#fff;-webkit-text-fill-color:#fff;opacity:1;
  font-size:4.3cqw;font-weight:800;line-height:1;letter-spacing:.03em;
  box-shadow:0 .18cqw .5cqw rgba(0,0,0,.55);
  display:flex;align-items:center;justify-content:center;text-shadow:0 .1cqw .16cqw rgba(0,0,0,.6)}
.fc.shield-card.r-silver .shf-alts span+span::before{content:none;display:none}
.fc.shield-card.r-silver .shf-name{top:86.9%;left:6%;right:6%;font-size:8.4cqw;line-height:1.05;
  color:#1b2530;-webkit-text-fill-color:#1b2530;text-transform:uppercase;letter-spacing:.005em;
  text-shadow:0 .12cqw .3cqw rgba(255,255,255,.6)}
.fc.shield-card.r-silver .shf-name.len-2{font-size:7.2cqw}
.fc.shield-card.r-silver .shf-name.len-3{font-size:5.8cqw}
.fc.shield-card.r-silver .shf-stats .st{top:auto;bottom:4.4%;flex-direction:row-reverse;align-items:baseline;gap:1.2cqw}
.fc.shield-card.r-silver .shf-stats .st b{font-size:5.0cqw;color:#1b2530}
.fc.shield-card.r-silver .shf-stats .st i{font-size:4.3cqw;color:#1b2530;margin-top:0;letter-spacing:.02em}
.fc.shield-card.r-silver .shf-stats::before{display:none}
.fc.shield-card.r-silver .shf-stats .sep{top:auto;bottom:5.2%;height:5.6%;
  background:linear-gradient(180deg,rgba(27,37,48,.12),rgba(27,37,48,.8),rgba(27,37,48,.12))}
.fc.shield-card.r-silver .shf-band{display:none}
.fc.shield-card.r-silver .shf-logos{display:none}
.fc.shield-card.r-silver .shf-crest-g{position:absolute;left:15%;transform:translateX(-50%);top:37.797%;
  bottom:auto;right:auto;width:15.864cqw;height:auto;z-index:3;object-fit:contain;filter:none}
/* علم اللاعب في خلفية الصفيحة، تحت الاسم وصف الأرقام (طارق، ١٨ ديسمبر ٢٠٢٦).
   حافة ناعمة من الجهات الأربعة عشان يبقى خلفية صفيحة مش مستطيل علم. */
.fc.shield-card.r-silver .shf-plate-flag{position:absolute;left:4.5%;right:4.5%;top:85.9%;height:11.6%;
  width:91%;object-fit:cover;z-index:2;opacity:.20;border-radius:1.6cqw;pointer-events:none;
  -webkit-mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0,#000 18%,#000 82%,rgba(0,0,0,0) 100%),linear-gradient(180deg,rgba(0,0,0,0) 0,#000 30%,#000 80%,rgba(0,0,0,0) 100%);
  mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0,#000 18%,#000 82%,rgba(0,0,0,0) 100%),linear-gradient(180deg,rgba(0,0,0,0) 0,#000 30%,#000 80%,rgba(0,0,0,0) 100%);
  -webkit-mask-composite:source-in;mask-composite:intersect}
/* ===== كارت الأيقونة: الاسم والأرقام جوه الفريم (١٨ ديسمبر ٢٠٢٦) =====
   الاسم كان على ٦٤٪ فوق صف التسميات المحروق في الوش (ATK MID DF GK) فكان بيقرأ
   "AMARADONAGK"، والأرقام كانت على ٧٨.٥٪ فبتطلع تحت حرف الدرع. الاسم بقى على
   شريط العلم (٥٢٪) وبعد شباك العلم (٣٧٪) عشان العلم ما يغطّيش أول حرف، والأرقام
   تحت التسميات مباشرة (٧٠.٥٪) — كله جوه الفريم. مقاسات الخط في ICON_NAME_FIT
   اتعادت على الخانة الجديدة. */
.fc.shield-card.r-icon .shf-name{top:52% !important;left:37% !important;right:11% !important}
.fc.shield-card.r-icon .shf-stats .st{top:70.5% !important;bottom:auto !important}
/* ===== حبر موحّد على كل الكروت (١٨ ديسمبر ٢٠٢٦): الاسم والمركز والتقييم أسود
   بولد بحد كريمي متوهج حواليهم. الأسود بيتحط كـ text-fill عشان الكروت اللي
   بتستخدم background-clip:text (اللجندري والسبيشيال) ما تفضلش ملوّنة.
   كارت الصورة (الفضي/الذهبي القديم، .fc-ph-*) ليه كلاس اسم لوحده فمتغطّي هنا. ===== */
.fc .fc-ph-name,
.fc.shield-card .shf-name,
.fc.shield-card .shf-pos,
.fc.shield-card .shf-rating,
.fc.shield-card .shf-patch b,
.fc.shield-card .shf-patch i{color:#0d0b08 !important;
  -webkit-text-fill-color:#0d0b08 !important;
  -webkit-text-stroke:.042em #f7edd8 !important;
  paint-order:stroke fill !important;
  text-shadow:0 0 .10em rgba(247,237,216,.9),0 0 .26em rgba(247,237,216,.45) !important}
/* مقاس واحد لكل الأنواع — السيلكتورز بتكرر اسم الريريتي عشان تغلب قواعد كل وش
   اللي جاية قبلها بنفس الـ!important. */
.fc.shield-card.r-icon .shf-name,
.fc.shield-card.r-legendary .shf-name,
.fc.shield-card.r-special .shf-name,
.fc.shield-card.r-gold .shf-name,
.fc.shield-card.r-silver .shf-name{font-weight:900 !important;font-size:9.2cqw !important;
  transform:scaleX(var(--sx,1)) !important;transform-origin:50% 50% !important;white-space:nowrap !important}
.fc.shield-card.r-icon .shf-pos,
.fc.shield-card.r-legendary .shf-pos,
.fc.shield-card.r-special .shf-pos,
.fc.shield-card.r-gold .shf-pos,
.fc.shield-card.r-silver .shf-pos{font-size:9.7cqw !important}
.fc.shield-card.r-icon .shf-rating,
.fc.shield-card.r-legendary .shf-rating,
.fc.shield-card.r-special .shf-rating,
.fc.shield-card.r-gold .shf-rating,
.fc.shield-card.r-silver .shf-rating{font-size:17.8cqw !important}
/* ===== ضبط نهائي (١٨ ديسمبر ٢٠٢٦): الحبر الأسود بيتكرر لكل ريريتي عشان يغلب قواعد
   الوش اللي بتحدد لون بني/كريمي بنفس الـ!important، واسم الأيقونة بقى متمركز على
   شريط العلم بعرضه الطبيعي وبينضغط أفقي بس لما يعدّي الشريط. ===== */
.fc .fc-ph-name,
.fc.shield-card.r-icon .shf-name,.fc.shield-card.r-legendary .shf-name,
.fc.shield-card.r-special .shf-name,.fc.shield-card.r-gold .shf-name,
.fc.shield-card.r-silver .shf-name,
.fc.shield-card.r-icon .shf-pos,.fc.shield-card.r-legendary .shf-pos,
.fc.shield-card.r-special .shf-pos,.fc.shield-card.r-gold .shf-pos,
.fc.shield-card.r-silver .shf-pos,
.fc.shield-card.r-icon .shf-rating,.fc.shield-card.r-legendary .shf-rating,
.fc.shield-card.r-special .shf-rating,.fc.shield-card.r-gold .shf-rating,
.fc.shield-card.r-silver .shf-rating{color:#0d0b08 !important;
  -webkit-text-fill-color:#0d0b08 !important;
  -webkit-text-stroke:.042em #f7edd8 !important;
  paint-order:stroke fill !important;
  text-shadow:0 0 .10em rgba(247,237,216,.9),0 0 .26em rgba(247,237,216,.45) !important;
  background:none !important}
/* اسم وتقييم ومركز الأيقونة بنفس عيلة الخط وحالة الحروف والمقاس بتاع باقي الأنواع */
.fc.shield-card.r-icon .shf-rating{font-size:13.5cqw !important;transform:none !important}
.fc.shield-card.r-icon .shf-pos{font-size:6.4cqw !important;transform:none !important}

.fc.shield-card.r-icon .shf-name,.fc.shield-card.r-icon .shf-rating,.fc.shield-card.r-icon .shf-pos{
  font-family:inherit !important;text-transform:none !important;letter-spacing:0 !important}
.fc.shield-card.r-icon .shf-name{top:52% !important;left:63% !important;right:auto !important;
  width:max-content !important;max-width:none !important;display:block !important;
  -webkit-line-clamp:unset !important;-webkit-box-orient:horizontal !important;overflow:visible !important;
  transform:translateX(-50%) scaleX(var(--sx,1)) !important;transform-origin:50% 50% !important}
/* ===== الوش الجديد للجندري والسبيشيال (١٨ ديسمبر ٢٠٢٦، تصميم طارق) =====
   الوش ٧٠٠×٩٠٩ للجندري (فيه بانر LEGENDARY) و٧٠٠×٩٣٦ للسبيشيال (بدون بانر).
   النافذة جوه الإطار، الاسم فوق الصفيحة، التقييم والمركز تحت البانر على الشمال،
   والأرقام الأربعة تحت تسميات ATK/MID/DF/GK المحروقة، ومفيش خطوط فاصلة. */
.fc.shield-card.r-legendary,.fc.shield-card.r-special{aspect-ratio:700/945;height:auto !important}
.fc.shield-card.r-legendary .shf-photo,.fc.shield-card.r-special .shf-photo{left:14% !important;width:72% !important;top:11.5% !important;height:49% !important;overflow:hidden !important;-webkit-mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0,#000 7%,#000 93%,rgba(0,0,0,0) 100%) !important;mask-image:linear-gradient(90deg,rgba(0,0,0,0) 0,rgba(0,0,0,0) 5%,#000 13%,#000 93%,rgba(0,0,0,0) 100%) !important}
.fc.shield-card.r-legendary .shf-photo img,.fc.shield-card.r-special .shf-photo img{width:100% !important;height:auto !important;left:0 !important;top:0 !important}
.fc.shield-card.r-legendary .shf-name,.fc.shield-card.r-special .shf-name{top:65.4% !important;left:6% !important;right:6% !important;font-size:9.2cqw !important}
.fc.shield-card.r-legendary .shf-rating,.fc.shield-card.r-special .shf-rating{left:13.45% !important;top:16.35% !important;font-size:14.35cqw !important;transform:none !important;text-align:left !important}
.fc.shield-card.r-legendary .shf-pos,.fc.shield-card.r-special .shf-pos{left:22.4% !important;top:28.45% !important;font-size:5.6cqw !important;transform:translateX(-50%) !important;text-align:center !important;white-space:nowrap !important}
.fc.shield-card.r-legendary .shf-stats .st,.fc.shield-card.r-special .shf-stats .st{top:80.6% !important;width:auto !important;transform:translateX(-50%) !important;text-align:center !important;align-items:center !important}
.fc.shield-card.r-legendary .shf-stats .st b,.fc.shield-card.r-special .shf-stats .st b{font-size:4.85cqw !important}
/* التسميات محروقة كبيرة في الوش، فبنشيل التسمية الصغيرة المكرّرة جوه الأرقام */
.fc.shield-card.r-legendary .shf-stats .st i,.fc.shield-card.r-special .shf-stats .st i{display:none !important}
.fc.shield-card.r-legendary .shf-stats .st:nth-of-type(1),.fc.shield-card.r-special .shf-stats .st:nth-of-type(1){left:30% !important}
.fc.shield-card.r-legendary .shf-stats .st:nth-of-type(2),.fc.shield-card.r-special .shf-stats .st:nth-of-type(2){left:46.7% !important}
.fc.shield-card.r-legendary .shf-stats .st:nth-of-type(3),.fc.shield-card.r-special .shf-stats .st:nth-of-type(3){left:63% !important}
.fc.shield-card.r-legendary .shf-stats .st:nth-of-type(4),.fc.shield-card.r-special .shf-stats .st:nth-of-type(4){left:78.3% !important}
.fc.shield-card.r-legendary .shf-stats .sep,.fc.shield-card.r-special .shf-stats .sep{display:none !important}
.fc.shield-card.r-legendary .shf-stats::before,.fc.shield-card.r-special .shf-stats::before{display:none !important}
/* اللوجوهات (النادي + العلم) في الفراغ الشمال جوه الصفيحة، تحت التسميات */
.fc.shield-card.r-legendary .shf-logos,.fc.shield-card.r-special .shf-logos{left:0 !important;right:0 !important;top:84.3% !important;
  justify-content:center !important;gap:2cqw !important;flex-direction:row !important;align-items:center !important}
.fc.shield-card.r-special .shf-logos{top:84.3% !important}
.fc.shield-card.r-legendary .shf-photo img,.fc.shield-card.r-special .shf-photo img{left:6% !important;width:100% !important;height:auto !important;top:0 !important}
/* المراكز البديلة على اللجندري والسبيشيال: نفس شيبس كارت الأيقونة بالحرف
   (بوكس غامق #12100c، حد دهبي رفيع، نص كريمي 3.8cqw، مقاس 10.6×6.5cqw، مسافة 1.6cqw، والحرف على 1cqw) */
.fc.shield-card.r-legendary .shf-alts,.fc.shield-card.r-special .shf-alts{
  left:auto !important;right:12.2% !important;flex-direction:column !important;
  align-items:flex-end !important;gap:1.6cqw !important;direction:ltr !important;white-space:nowrap !important;z-index:7 !important}
.fc.shield-card.r-legendary .shf-alts span,.fc.shield-card.r-special .shf-alts span{
  width:10.6cqw !important;height:6.5cqw !important;min-width:0 !important;padding:0 !important;
  border-radius:1cqw !important;background:#12100c !important;background-image:none !important;
  color:#f4e7c6 !important;font-size:3.8cqw !important;font-weight:800 !important;line-height:1 !important;
  letter-spacing:.03em !important;display:flex !important;align-items:center !important;justify-content:center !important;
  text-align:center !important;border:.15cqw solid rgba(210,170,80,.55) !important;
  box-shadow:0 .2cqw .4cqw rgba(0,0,0,.35) !important;
  text-shadow:0 .1cqw .16cqw rgba(0,0,0,.6) !important}
.fc.shield-card.r-legendary .shf-alts span+span::before,.fc.shield-card.r-special .shf-alts span+span::before{content:none !important;display:none !important}
/* المراكز البديلة ملزوقة في حد الإطار الداخلي زي كارت الأيقونة:
   حد الشيبس اليمين على 91.8% من عرض الكارت للجندري و92.8% للسبيشيال
   (خط الإطار الداخلي المقيس على الوش: 90.9% للجندري و92.0% للسبيشيال، والشيبس بيركب عليه ~1%). */
/* المراكز البديلة = نفس شيبس الأيقونة بالحرف (مقاس/خط/مسافة/لون/سماكة حد)،
   وعمودها على نفس ارتفاع الأيقونة (25.53%)، وحد البوكس اليمين على حد الرسم نفسه:
   الأيقونة 91.0% (وش الأيقونة بيخلص هناك)، اللجندري 96.0%، السبيشيال 97.3%
   — يعني مفيش شريط إطار ظاهر على يمين البوكسات، زي الأيقونة بالظبط. */
.fc.shield-card.r-legendary .shf-alts,.fc.shield-card.r-special .shf-alts{
  left:auto !important;right:4.0% !important;top:25.53% !important;
  align-items:flex-end !important;flex-direction:column !important}
.fc.shield-card.r-special .shf-alts{right:2.7% !important}
/* المراكز البديلة على السبيشيال = قيم كارت الجولد بالحرف (طارق، ١٩ ديسمبر ٢٠٢٦):
   بوكس 13.2×5.8cqw، خلفية rgba(5,7,10,.88)، حد .2cqw دهبي rgba(233,204,136,.6)،
   حرف 1cqw، نص أبيض 4.3cqw/800، مسافة .9cqw، ظل 0 .18cqw .5cqw rgba(0,0,0,.55).
   المكان زي ما هو (right 2.7% / top 25.53%) — مفيش أي حاجة تانية اتغيرت. */
.fc.shield-card.r-special .shf-alts{gap:.9cqw !important}
.fc.shield-card.r-special .shf-alts span{
  width:13.2cqw !important;height:5.8cqw !important;min-width:0 !important;padding:0 !important;
  border-radius:1cqw !important;background:rgba(5,7,10,.88) !important;background-image:none !important;
  border:.2cqw solid rgba(233,204,136,.6) !important;
  color:#fff !important;-webkit-text-fill-color:#fff !important;
  font-size:4.3cqw !important;font-weight:800 !important;line-height:1 !important;letter-spacing:.03em !important;
  display:flex !important;align-items:center !important;justify-content:center !important;text-align:center !important;
  box-shadow:0 .18cqw .5cqw rgba(0,0,0,.55) !important;
  text-shadow:0 .1cqw .16cqw rgba(0,0,0,.6) !important}
/* المراكز البديلة على اللجندري كمان = قيم كارت الجولد بالحرف (طارق، ١٩ ديسمبر ٢٠٢٦):
   بوكس 13.2×5.8cqw، خلفية rgba(5,7,10,.88)، حد .2cqw دهبي rgba(233,204,136,.6)،
   حرف 1cqw، نص أبيض 4.3cqw/800، مسافة .9cqw، ظل 0 .18cqw .5cqw rgba(0,0,0,.55).
   المكان زي ما هو (right 4.0% / top 25.53%) — مفيش أي حاجة تانية اتغيرت. */
.fc.shield-card.r-legendary .shf-alts{gap:.9cqw !important}
.fc.shield-card.r-legendary .shf-alts span{
  width:13.2cqw !important;height:5.8cqw !important;min-width:0 !important;padding:0 !important;
  border-radius:1cqw !important;background:rgba(5,7,10,.88) !important;background-image:none !important;
  border:.2cqw solid rgba(233,204,136,.6) !important;
  color:#fff !important;-webkit-text-fill-color:#fff !important;
  font-size:4.3cqw !important;font-weight:800 !important;line-height:1 !important;letter-spacing:.03em !important;
  display:flex !important;align-items:center !important;justify-content:center !important;text-align:center !important;
  box-shadow:0 .18cqw .5cqw rgba(0,0,0,.55) !important;
  text-shadow:0 .1cqw .16cqw rgba(0,0,0,.6) !important}
.fc.shield-card.r-legendary .shf-logos img,.fc.shield-card.r-special .shf-logos img,
.fc.shield-card.r-legendary .shf-logos .shf-flag,.fc.shield-card.r-special .shf-logos .shf-flag{
  width:4.8cqw !important;height:4.8cqw !important;object-fit:contain !important;border-radius:.7cqw !important;padding:0 !important}
/* أرقام الإحصائيات بنفس البني الغامق بتاع باقي الكروت عشان تبان على الصفيحة الفاتحة */
.fc.shield-card.r-legendary .shf-stats .st b,.fc.shield-card.r-special .shf-stats .st b{color:#573f14 !important;text-shadow:none !important}
.fc.shield-card.r-legendary .shf-stats .st i,.fc.shield-card.r-special .shf-stats .st i{color:#56431c !important}
/* ===== الأيقونة بنفس مقاس الجولد بالحرف =====
   وش الأيقونة بقى 700×945 زي الجولد (نفس الرسم، بس حواليه 49px شفاف فوق وتحت)،
   فكل عناصر الريندرر اتنقلت بنسبة (y×847+49)/945 عشان تفضل في مكانها على الرسم. */
.fc.shield-card.r-icon .shf-rating{top:19.34% !important}
.fc.shield-card.r-icon .shf-pos{top:28.67% !important}
.fc.shield-card.r-icon .shf-name{top:62.55% !important;left:50% !important;right:auto !important;transform:translateX(-50%) scaleX(var(--sx,1)) !important}
.fc.shield-card.r-icon .shf-stats .st{top:75.55% !important}
.fc.shield-card.r-icon .shf-logos{top:52.6% !important}
.fc.shield-card.r-icon .shf-alts{top:25.53% !important}
.fc.shield-card.r-icon .shf-photo{top:10.56% !important;height:56.47% !important}
.fc.shield-card.r-icon .shf-iconic{top:34.76% !important}
.fc.shield-card.r-icon .shf-iconic-img{top:35.4% !important}
.fc.shield-card.r-icon .shf-tab{top:77.86% !important;height:3.02% !important}
.fc.shield-card.r-icon .shf-stats::before{top:86.12% !important}
.fc.shield-card.r-icon .shf-stats .sep{top:86.12% !important;height:5.91% !important}

/* ===== السبيشيال: العلم جوّه الفريم المربع المطبوع في الوش، وفوقه النادي والمركز والتقييم =====
   الفريم المطبوع في الوش (face-special-v2.webp، ٧٠٠×٩٣٦) اتقاس بالبكسل على خط الدهبي:
   شمال x=123، يمين x=251، فوق y=505، تحت y=582 → 17.57٪..35.86٪ أفقي و53.95٪..62.18٪ رأسي
   من مقاس الكارت (٧٠٠×٩٤٥)، والداخل 124×73px، ومحوره الرأسي على 26.72٪.
   الفريم ده للعلم بس (طارق، ١٨ ديسمبر ٢٠٢٦)، فالعلم بيتحط جوّاه متمركز على المحور،
   وفوقه النادي، وفوقه المركز، وفوقه التقييم — بنفس ترتيب الجولد ومقاساته (التقييم 17.8cqw،
   المركز 6.9cqw، النادي 15.864cqw، العلم 18.108cqw/8.4٪ مصغّر لحد ما يقعد جوّه الفريم)
   ونفس التوسيط على المحور. مفيش صفيحة ولا خلفية وراهم. */
.fc.shield-card.r-special .shf-logos{position:absolute !important;left:0 !important;top:0 !important;
  width:100% !important;height:100% !important;display:block !important;z-index:5 !important;
  margin:0 !important;padding:0 !important;gap:0 !important;justify-content:flex-start !important}
.fc.shield-card.r-special .shf-rating{left:26.72% !important;top:17.6% !important;
  transform:translateX(-50%) !important;font-size:17.8cqw !important;line-height:.92 !important;
  text-align:center !important;z-index:6 !important;background:none !important}
.fc.shield-card.r-special .shf-pos{left:26.72% !important;top:30.8% !important;
  transform:translateX(-50%) !important;font-size:6.9cqw !important;font-weight:900 !important;
  text-align:center !important;white-space:nowrap !important;z-index:6 !important;background:none !important}
.fc.shield-card.r-special .shf-logos .shf-club{position:absolute !important;
  left:26.72% !important;top:37.797% !important;transform:translateX(-50%) !important;
  width:15.864cqw !important;height:auto !important;max-width:none !important;max-height:none !important;
  object-fit:contain !important;border:0 !important;border-radius:0 !important;background:none !important;
  box-shadow:none !important;z-index:6 !important}
.fc.shield-card.r-special .shf-logos .shf-flag{position:absolute !important;
  left:26.72% !important;top:54.3% !important;transform:translateX(-50%) !important;
  width:auto !important;height:auto !important;max-width:17.4cqw !important;max-height:7.5% !important;
  object-fit:contain !important;border:0 !important;border-radius:.3cqw !important;background:none !important;
  box-shadow:none !important;z-index:6 !important}
.fc.shield-card.r-special .shf-logos .shf-league{position:absolute !important;
  left:50% !important;top:84.3% !important;transform:translateX(-50%) !important;
  width:auto !important;height:auto !important;max-width:9cqw !important;max-height:4.8% !important;
  object-fit:contain !important;border:0 !important;border-radius:0 !important;background:none !important;
  box-shadow:none !important;z-index:4 !important}
/* ===== اللجندري: نفس ترتيب الجولد بالحرف — العلم جوّه الفريم المطبوع، وفوقه النادي والمركز والتقييم =====
   الفريم المطبوع في وش اللجندري (face-legendary-v2.webp، ٧٠٠×٩٠٩) اتقاس بالبكسل على خط الدهبي:
   شمال x=136، يمين x=255، فوق y=487، تحت y=557 → 19.43٪..36.43٪ أفقي و53.58٪..61.27٪ رأسي
   من مقاس الكارت (٧٠٠×٩٤٥)، الداخل 119×70px، ومحوره الرأسي على 27.93٪.
   المقاسات كلها من كارت الجولد بالحرف: التقييم 17.8cqw، المركز 6.9cqw، النادي 15.864cqw،
   والعلم 18.108cqw/8.4٪ مصغّر لحد ما يقعد جوّه الفريم. مفيش صفيحة ولا خلفية وراهم. */
.fc.shield-card.r-legendary .shf-logos{position:absolute !important;left:0 !important;top:0 !important;
  width:100% !important;height:100% !important;display:block !important;z-index:5 !important;
  margin:0 !important;padding:0 !important;gap:0 !important;justify-content:flex-start !important}
.fc.shield-card.r-legendary .shf-rating{left:27.93% !important;top:17.6% !important;
  transform:translateX(-50%) !important;font-size:17.8cqw !important;line-height:.92 !important;
  text-align:center !important;z-index:6 !important;background:none !important}
.fc.shield-card.r-legendary .shf-pos{left:27.93% !important;top:30.8% !important;
  transform:translateX(-50%) !important;font-size:6.9cqw !important;font-weight:900 !important;
  text-align:center !important;white-space:nowrap !important;z-index:6 !important;background:none !important}
.fc.shield-card.r-legendary .shf-logos .shf-club{position:absolute !important;
  left:27.93% !important;top:37.797% !important;transform:translateX(-50%) !important;
  width:15.864cqw !important;height:auto !important;max-width:none !important;max-height:none !important;
  object-fit:contain !important;border:0 !important;border-radius:0 !important;background:none !important;
  box-shadow:none !important;z-index:6 !important}
.fc.shield-card.r-legendary .shf-logos .shf-flag{position:absolute !important;
  left:27.93% !important;top:53.8% !important;transform:translateX(-50%) !important;
  width:auto !important;height:auto !important;max-width:17cqw !important;max-height:7.4% !important;
  object-fit:contain !important;border:0 !important;border-radius:.3cqw !important;background:none !important;
  box-shadow:none !important;z-index:6 !important}
.fc.shield-card.r-legendary .shf-logos .shf-league{position:absolute !important;
  left:50% !important;top:84.3% !important;transform:translateX(-50%) !important;
  width:auto !important;height:auto !important;max-width:9cqw !important;max-height:4.8% !important;
  object-fit:contain !important;border:0 !important;border-radius:0 !important;background:none !important;
  box-shadow:none !important;z-index:4 !important}
/* ===== البرونز: الوش الجديد بتاع طارق (١٩ ديسمبر ٢٠٢٦) بنفس قواعد الجولد بالحرف =====
   الفريم المطبوع في الوش (face-bronze.webp، ٧٠٠×٩٤٥) اتقاس بالبكسل على خط الدهبي:
   شمال x=132، يمين x=245، فوق y=492، تحت y=562 → 18.86٪..35.0٪ أفقي و52.06٪..59.47٪ رأسي،
   الداخل 113×70px، ومحوره الرأسي على 26.93٪.
   التقييم 17.8cqw، المركز 6.9cqw/900، النادي 15.864cqw، والعلم جوّه الفريم مصغّر لحد ما يقعد جواه،
   وشيبس المراكز البديلة بقيم الجولد بالحرف. مفيش صفيحة ولا خلفية وراهم ومفيش شعار دوري. */
.fc.shield-card.r-bronze .shf-logos{position:absolute !important;left:0 !important;top:0 !important;
  width:100% !important;height:100% !important;display:block !important;z-index:5 !important;
  margin:0 !important;padding:0 !important;gap:0 !important;justify-content:flex-start !important}
.fc.shield-card.r-bronze .shf-rating{left:26.93% !important;top:17.6% !important;
  transform:translateX(-50%) !important;font-size:17.8cqw !important;line-height:.92 !important;
  text-align:center !important;z-index:6 !important;background:none !important}
.fc.shield-card.r-bronze .shf-pos{left:26.93% !important;top:30.8% !important;
  transform:translateX(-50%) !important;font-size:6.9cqw !important;font-weight:900 !important;
  text-align:center !important;white-space:nowrap !important;z-index:6 !important;background:none !important}
.fc.shield-card.r-bronze .shf-logos .shf-club{position:absolute !important;
  left:26.93% !important;top:37.797% !important;transform:translateX(-50%) !important;
  width:15.864cqw !important;height:auto !important;max-width:none !important;max-height:none !important;
  object-fit:contain !important;border:0 !important;border-radius:0 !important;background:none !important;
  box-shadow:none !important;z-index:6 !important}
.fc.shield-card.r-bronze .shf-logos .shf-flag{position:absolute !important;
  left:26.93% !important;top:52.8% !important;transform:translateX(-50%) !important;
  width:auto !important;height:auto !important;max-width:15.4cqw !important;max-height:5.9% !important;
  object-fit:contain !important;border:0 !important;border-radius:.3cqw !important;background:none !important;
  box-shadow:none !important;z-index:6 !important}
.fc.shield-card.r-bronze .shf-logos .shf-league{display:none !important}
/* الشيبس: وش البرونز أضيق من الجولد (حد الوش المطبوع عند ٨٩٪ من العرض مش ١٠٠٪)،
   فنفس هامش الجولد البصري (٢٨px على ٧٠٠ = ٤٪) بيتقاس من حد الوش المطبوع: ٦٢٣ − ٢٨ = ٥٩٥ → right 15.0٪. */
.fc.shield-card.r-bronze .shf-alts{left:auto !important;right:15.0% !important;top:25.53% !important;
  align-items:flex-end !important;flex-direction:column !important;gap:.9cqw !important;z-index:7 !important}
.fc.shield-card.r-bronze .shf-alts span{
  width:13.2cqw !important;height:5.8cqw !important;min-width:0 !important;padding:0 !important;
  border-radius:1cqw !important;background:rgba(5,7,10,.88) !important;background-image:none !important;
  border:.2cqw solid rgba(233,204,136,.6) !important;
  color:#fff !important;-webkit-text-fill-color:#fff !important;
  font-size:4.3cqw !important;font-weight:800 !important;line-height:1 !important;letter-spacing:.03em !important;
  display:flex !important;align-items:center !important;justify-content:center !important;text-align:center !important;
  box-shadow:0 .18cqw .5cqw rgba(0,0,0,.55) !important;
  text-shadow:0 .1cqw .16cqw rgba(0,0,0,.6) !important}
/* الاسم والأرقام على الوش الجديد: صفيحة البرونز المطبوعة أعلى من الجولد،
   فالاسم بيتطلع فوقها، والأرقام بتقعد تحت التسميات المطبوعة (ATK/MID/DF/GK)
   على نفس محاورها، والتسميات الصغيرة المكرّرة والفاصل بيتشالوا. */
.fc.shield-card.r-bronze .shf-name{top:60.0% !important;left:6% !important;right:6% !important;
  font-size:9.2cqw !important;color:#fff6d8 !important;
  text-shadow:0 .2cqw .5cqw rgba(40,20,8,.55) !important}
.fc.shield-card.r-bronze .shf-stats .st{top:76.4% !important;width:auto !important;
  transform:translateX(-50%) !important;text-align:center !important;align-items:center !important}
.fc.shield-card.r-bronze .shf-stats .st b{font-size:4.2cqw !important;color:#4a3210 !important;text-shadow:none !important}
.fc.shield-card.r-bronze .shf-stats .st i{display:none !important}
.fc.shield-card.r-bronze .shf-stats .st:nth-of-type(1){left:29.5% !important}
.fc.shield-card.r-bronze .shf-stats .st:nth-of-type(2){left:44.9% !important}
.fc.shield-card.r-bronze .shf-stats .st:nth-of-type(3){left:59.5% !important}
.fc.shield-card.r-bronze .shf-stats .st:nth-of-type(4){left:73.1% !important}
.fc.shield-card.r-bronze .shf-stats .sep{display:none !important}
.fc.shield-card.r-bronze .shf-stats::before{display:none !important}
`;
      document.head.appendChild(st);
    }
    /* كارت الجولد: ريريتي جولد صريحة، أو الكارت القديم اللي مالوش ريريتي وتقييمه 85–89.
       الأيقون واللجندري ليهم وشهم الخاص، فمش داخلين هنا. */
    function isGoldFaceCard(x) {
      if (!x) return false;
      const bw = x.rarity === "icon" || x.isIcon;
      const legend = x.rarity === "legendary" && !x.isIcon;
      return !legend && !bw && (x.rarity === "gold" || (!x.rarity && x.r >= 85 && x.r < 90));
    }
    /* الفضي على نفس مسار الجولد بالحرف (وش 700×945 ونفس توزيع الاسم والأرقام والشعارات)
       والفرق الوحيد إن الوش وش الفضي. */
    function isSilverFaceCard(x) {
      if (!x) return false;
      const bw = x.rarity === "icon" || x.isIcon;
      const legend = x.rarity === "legendary" && !x.isIcon;
      const special = x.rarity === "special" && !x.isIcon;
      return !legend && !special && !bw && (x.rarity === "silver" || (!x.rarity && x.r >= 82 && x.r < 85));
    }
    /* كارت البرونز (طارق، ١٩ ديسمبر ٢٠٢٦): نفس تقسيم دروع الباكات — أي كارت مش
       سيلفر/جولد/سبيشيال/لجند/أيقون وتقييمه أقل من ٨٢ هو برونز. */
    function isBronzeFaceCard(x) {
      if (!x) return false;
      const bw = x.rarity === "icon" || x.isIcon;
      const legend = x.rarity === "legendary" && !x.isIcon;
      const special = x.rarity === "special" && !x.isIcon;
      if (legend || special || bw) return false;
      if (x.rarity === "silver" || x.rarity === "gold") return false;
      return x.rarity === "bronze" || (!x.rarity && Number(x.r) < 82);
    }
    /* عيّنة الفضي على قالب الجولد الجديد (١٨ ديسمبر ٢٠٢٦): أربع كروت حقيقية بس،
       لحد ما طارق يشوف العيّنة ويوافق. بعد الموافقة القائمة بتتفضّى والباقي بيتحوّل. */
    const SILVER_FACE_PILOT = new Set([]); /* رجعنا الأربع كروت السيلفر لآرتهم العادي — مفيش وش جديد لايف قبل موافقة طارق (١٨ ديسمبر ٢٠٢٦) */
    /* شارة الأيقون: درع ذهبي بكلمة Icon مكان النجمة (تصميم A اللي اختاره طاريك).
       SVG مباشرة عشان تفضل حادة في كل المقاسات، ومفيش أي ملف جديد للتحميل. */
    /* شارة الأيقون الجديدة (تصميم طاريك، ١٧ ديسمبر ٢٠٢٦): درع فضي-ذهبي فيه ٣ نجوم
       وكلمة ICON وإكليل غار. SVG عشان تفضل حادة في كل المقاسات. */
    /* كارت الأيقون بيعرض اسم العيلة بس (زي التصميم: MARADONA)، وباقي الأنواع بالاسم الكامل. */
    function iconDisplayName(full) {
      const parts = String(full || "").trim().split(/\s+/);
      return parts.length > 1 ? parts[parts.length - 1] : String(full || "");
    }
    /* شارة الأيقون (تصميم طاريك، ١٧ ديسمبر ٢٠٢٦): درع فيه ٣ نجوم + كلمة ICON
       + إكليل غار على الجانبين. SVG عشان تفضل حادة في كل المقاسات. */
    const SHIELD_ICONIC_BADGE = `<svg class="shf-iconic" viewBox="0 0 160 200" aria-hidden="true">
  <defs>
    <linearGradient id="icb" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fefdf9"/><stop offset="45%" stop-color="#efe8d7"/>
      <stop offset="100%" stop-color="#cdc2a6"/>
    </linearGradient>
    <linearGradient id="icg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e8d59a"/><stop offset="100%" stop-color="#b99a4e"/>
    </linearGradient>
  </defs>
  <path d="M30 12 H130 V118 Q130 156 80 178 Q30 156 30 118 Z" fill="url(#icb)" stroke="url(#icg)" stroke-width="7"/>
  <path d="M40 22 H120 V116 Q120 148 80 166 Q40 148 40 116 Z" fill="none" stroke="#cfc4a9" stroke-width="2.5"/>
  <g fill="#8b805f">
    <path d="M80 30 l5 11 12 1.5 -8.5 8.5 2.5 12 -11 -6 -11 6 2.5 -12 -8.5 -8.5 12 -1.5z"/>
    <path d="M58 48 l4 8 9 1 -6.5 6.5 2 9 -8.5 -4.5 -8.5 4.5 2 -9 -6.5 -6.5 9 -1z"/>
    <path d="M102 48 l4 8 9 1 -6.5 6.5 2 9 -8.5 -4.5 -8.5 4.5 2 -9 -6.5 -6.5 9 -1z"/>
  </g>
  <text x="80" y="126" text-anchor="middle" font-family="system-ui,-apple-system,'Segoe UI',sans-serif"
    font-size="34" font-weight="800" letter-spacing="0.5" fill="#6f6549">ICON</text>
  <g stroke="#7d7256" stroke-width="4.5" fill="none" stroke-linecap="round">
    <path d="M30 132 q-16 14 -12 34 q14 -4 22 -18"/>
    <path d="M130 132 q16 14 12 34 q-14 -4 -22 -18"/>
  </g>
  <g fill="#7d7256">
    <ellipse cx="22" cy="140" rx="7" ry="4.5" transform="rotate(-35 22 140)"/>
    <ellipse cx="18" cy="154" rx="7" ry="4.5" transform="rotate(-20 18 154)"/>
    <ellipse cx="24" cy="166" rx="6.5" ry="4.2" transform="rotate(-5 24 166)"/>
    <ellipse cx="138" cy="140" rx="7" ry="4.5" transform="rotate(35 138 140)"/>
    <ellipse cx="142" cy="154" rx="7" ry="4.5" transform="rotate(20 142 154)"/>
    <ellipse cx="136" cy="166" rx="6.5" ry="4.2" transform="rotate(5 136 166)"/>
  </g>
</svg>`;
    /* وش الكارت من نفس الداتا اللي الرسم بيستخدمها، عشان التحميل المسبق يطلب نفس الملف اللي الكارت هيرسمه. */
    function shieldFaceSrcOf(x) {
      if (!x) return SHIELD_FACE.hero;
      const legend = x.rarity === "legendary" && !x.isIcon;
      const special = x.rarity === "special" && !x.isIcon;
      return legend ? SHIELD_FACE.legendary : special ? SHIELD_FACE.special
        : isSilverFaceCard(x) ? SHIELD_FACE.silver
        : isGoldFaceCard(x) ? SHIELD_FACE.gold
        : isBronzeFaceCard(x) ? SHIELD_FACE.bronze : SHIELD_FACE.hero;
    }
    /* تحميل مسبق لكروت الملعب: وش الكارت وصورة اللاعب بيبدأوا التحميل بدري، فالماتش ما يفتحش بكروت لسه بتجيب صورها. */
    function preloadCardFaces(players) {
      if (typeof Image !== "function") return;
      const seen = {};
      (Array.isArray(players) ? players : []).forEach(x => {
        if (!x) return;
        [shieldFaceSrcOf(x), shieldPhotoOf(x)].forEach(src => {
          if (!src || seen[src]) return;
          seen[src] = 1;
          try { const img = new Image(); img.decoding = "async"; img.src = src; } catch (e) { }
        });
      });
    }
    window.ggPreloadCards = preloadCardFaces;
    /* كروت اتـرندرت قبل ما قائمة الصور توصل (أول تحميل بارد) بتفضل على الشكل القديم.
       بنستبدل الكارت القديم بكارت الدرع الصح في مكانه، بدل إعادة رسم الشاشة كلها. */
    function shieldRepaintPendingCards() {
      try {
        Array.from(document.querySelectorAll(".fc[data-gg-card]")).forEach(el => {
          if (el.classList.contains("shield-card")) return;
          /* كروت الملاعب بس (التشكيلة وأضافي والماتش والمشاهدة): هي اللي كانت بتطلع سيليوت،
             وباقي الأنواع ليها كلاسات مقاسات مختلفة مش صح نرسمها بكلاس الملعب. */
          if (!el.classList.contains("formation-player-card")) return;
          const name = el.getAttribute("data-gg-card");
          const rec = name ? customPlayerRecord(name) : null;
          if (!rec || !rec.n || !shieldPhotoAvailable(rec)) return;
          const host = el.closest("[data-role]");
          const holder = document.createElement("div");
          holder.innerHTML = cardHTML(rec, "formation-player-card", "", host ? host.getAttribute("data-role") : null);
          const fresh = holder.firstElementChild;
          /* بنستبدل بس لو الرسم الجديد طلع كارت درع فعلًا. كارت صورة (المسي/رونالدو)
             بيفضل كارت صورة زي ما هو، فمش بنعيد إنشاءه ونخلي صورته تعيد التحميل. */
          if (fresh && fresh.classList.contains("shield-card")) el.replaceWith(fresh);
        });
      } catch (e) { }
    }
    function shieldCardHTML(x, cls, extra, role) {
      shieldCSS();
      /* الرقم المطبوع = التقييم اللي المحاكي بيستخدمه في الخانة دي بالظبط (slotEffectiveRating)،
         فاللاعب بره مركزه بيظهر على كارت الملعب بالرقم المخفّض. السوق/الباك/البروفايل بيفضلوا
         على التقييم الأساسي لأنهم بينادوا من غير role. */
      const slotRatingShown = slotCardRating(x, role);
      /* والمركز كمان: مركز الخانة اللي اللاعب فيها، بنفس منطق slotEffectiveRating.
         ولو اللاعب بره مركزه (نفس الخط أو خط تاني) بنحط «!» جنب المركز المطبوع — نفس علامة
         شاشة الماتش ونفس كلامها (مركز غير مناسب). */
      const slotPos = slotCardPositions(x, role);
      const slotState = (slotPos && typeof slotRoleState === "function") ? slotRoleState(x, role) : "";
      const slotWarn = slotState === "group" || slotState === "out";
      /* الأحمر بس للحالة اللي مش مركزه ومش من بدائله — نفس الخط أو خط تاني (طارق، ١٧ ديسمبر ٢٠٢٦). */
      const slotWrong = slotState === "group" || slotState === "out";
      /* shieldPhotoOf بيرجع مسار لكل لاعب، واللي بيأكد إن الصورة المقطوعة موجودة فعلًا
         هو المانيفست (shieldPhotoAvailable). مش موجودة؟ بنستخدم كارت الصورة نفسه. */
      const cutPhoto = shieldPhotoAvailable(x);
      const photo = cutPhoto ? shieldPhotoOf(x) : "";
      /* مفيش صورة مقطوعة للاعب؟ بناخد كارت الصورة نفسه كطبقة وش جوّا الدرع،
         بدل ما الدرع يطلع بشريط الاستاد من غير وش. */
      const artPhoto = (!photo && x && x.art) ? x.art : "";
      /* كروت الملعب بتتحمّل فورًا مش كسول: الملعب بيتفتح مرة واحدة والكارت لازم يكون جاهز. */
      const eager = /formation-player-card|pitch|market-player-card|pack-player-card/.test(String(cls || ""));
      /* الجولد والفضي: قصّة الصورة من الخريطة (راس تحت الحد بـ30px ومتمركزة) بدل قصّة CSS الموحّدة */
      const _af = SHIELD_ART_FIT[x.n];
      const artFitCSS = (_af && (x.rarity === "gold" || x.rarity === "silver")) ? `left:${_af.left};top:${_af.top};width:${_af.width}` : "";
      /* القصّة بتاعت الصورة بتتطبّق على اللجندري والسبيشال بس: كل واحد له شباك صورة
         مختلف، والجولد له قواعد صورته في الـCSS. */
      const faceLegend = x.rarity === "legendary" && !x.isIcon;
      const faceSpecial = x.rarity === "special" && !x.isIcon;
      /* كروت الأيقونة ليها خريطة قصّة منفصلة: شباكها أوسع والراس لازم تبدأ تحت المركز
         وتطلع بنفس الحجم في كل الكروت. لو اللاعب مش في الخريطة بنرجع للخريطة العامة. */
      const fit = (x.rarity === "icon" || x.isIcon)
        ? (SHIELD_PHOTO_FIT_ICON[x.n] || SHIELD_PHOTO_FIT[x.n] || null)
        : (faceLegend || faceSpecial) ? SHIELD_PHOTO_FIT[x.n]
        : (isGoldFaceCard(x) || isSilverFaceCard(x)) ? SHIELD_GOLD_FIT[x.n] : null;
      const fitCSS = fit ? `left:${fit.left};top:${fit.top};width:${fit.width}` : "";
      /* الأيقونات بس هي اللي أبيض وأسود — اللجندري صورة ملونة زي كارت نيمار المعتمد */
      const bw = x.rarity === "icon" || x.isIcon;
      /* كارت الأيقون = الوش الجديد (قالب طارق). نفس علم bw بالظبط، بس باسم واضح في اللي جاي. */
      const iconFace = bw;
      /* كروت السوق بتبعت جزء من الداتا بس، فبنكمّل باقي الحقول من سجل اللاعب الأصلي
         (الدوري مش موجود في سجل اللعبة، فبناخده من ملف الكستوم بلايرز) */
      const rec = Object.assign({}, customPlayerRecord(x.n),
        (typeof PLAYER_BY_NAME !== "undefined" && PLAYER_BY_NAME.get(x.n)) || {});
      const natName = x.nat || rec.nat || "";
      const flag = SHIELD_FLAG[natName] || "";
      /* شعار النادي جنب العلم (كروت الأيقون: علم بس) */
      const clubName = x.club || rec.club || "";
      const clubFile = (!bw && clubName && clubLogoAvailable(clubName)) ? `assets/clubs/${shieldSlug(clubName)}.webp` : "";
      const mainPos = slotPos ? slotPos.main : (x.role || rec.role || x.p || "");
      /* كارت اللجندري بيعرض 3 بادجات دايماً زي كارت نيمار المعتمد: لو البدائل أقل من 3
         بندخل المركز الأساسي معاهم عشان العمود يبقى كامل. */
      const altsRaw = slotPos ? slotPos.alts : (Array.isArray(x.alt) ? x.alt : (Array.isArray(rec.alt) ? rec.alt : []));
      /* البادج فوق يمين = أول مركز بديل (زي شيت طارق: مبابي ST تحت التقييم و LW في البادج)،
         والنص تحت التقييم = المركز الأساسي. الاتنين مقصودين يختلفوا، مش باج. */
      /* كارت الأيقون بيعرض كل المراكز البديلة في عمود واحد تحت اللوجو (طارق، ١٧ ديسمبر ٢٠٢٦)؛
         باقي الكروت زي ما هي — ٣ بالكتير. */
      /* كارت الأيقون: العمود يبدأ بالمركز الأساسي وبعده البدائل (قرار طارق، ٤:٥٠ م)
         — عدد المربعات = ١ + عدد البدائل. */
      const altList = iconFace ? [mainPos].concat(altsRaw.filter(a => a && a !== mainPos)) : altsRaw.slice(0, 3);
      /* وش الكارت: اللجندري وشه البنفسجي/الذهبي، والجولد وشه الدهبي الجديد (تصميم طارق،
         15 ديسمبر 2026: زوايا مدببة وشرايط لمعان واستاد بعرض الكارت)، والباقي وش الهيرو. */
      const legend = x.rarity === "legendary" && !x.isIcon;
      const special = x.rarity === "special" && !x.isIcon;
      const goldFace = isGoldFaceCard(x);
      const goldArt = goldFace ? (GOLD_ART[x.n] || "") : "";
      const silverFace = isSilverFaceCard(x);
      const bronzeFace = !iconFace && isBronzeFaceCard(x);
      const goldPath = goldFace || silverFace;
      /* الترتيب: لجندري → سبيشال → فضي → جولد → الهيرو العادي */
      const faceSrc = iconFace ? SHIELD_FACE.icon
        : legend ? SHIELD_FACE.legendary : special ? SHIELD_FACE.special
        : silverFace ? SHIELD_FACE.silver
        : goldFace ? SHIELD_FACE.gold
        : bronzeFace ? SHIELD_FACE.bronze : SHIELD_FACE.hero;
      /* وشوف الجولد والسبيشال 700x945 (نفس نسبة كارت الدرع)، والهيرو 700x854 زي ما كان،
         ووش الأيقونة (قالب طارق) 700x1050 بنسبة 2:3 زي كارت اللاعب. */
      const faceH = iconFace ? 945 : legend ? 945 : special ? 945 : goldPath ? 945 : bronzeFace ? 945 : 854;
      /* الطبقة العلوية (الفريم + الصفيحة) للجولد والفضي — الصورة بتعدّي ورا الصفيحة. */
      const faceTop = goldFace ? SHIELD_FACE_TOP.gold : silverFace ? SHIELD_FACE_TOP.silver : "";
      /* نفس الأرقام الأربعة اللي كانت على الكارت القديم، بنفس القيم من الداتا */
      const st0 = cardStatsOf(x);
      /* الأرقام الأربعة بترتيب ATK · MID · DEF · GK على كل الأوشة (طارق، ١٧ ديسمبر ٢٠٢٦).
         الترتيب جاي من cardStatsOf (atk,mid,def,gk) فمفيش أي إعادة ترتيب هنا. */
      const st = st0;
      const stLabels = iconFace ? ["ATK", "MID", "DF", "GK"] : ["ATK", "MID", "DEF", "GK"];
      /* هندسة صف الأرقام: أربع خانات متساوية العرض، والشرطات التلاتة على حدود الخانات بالظبط،
         ومركز كل «رقم + تسمية» في نص خانته. mid = منتصف الصف، cell = عرض الخانة، لكل وش قيمه. */
      /* الفضي بقى على نفس صفيحة الجولد، فصف الأرقام بياخد نفس هندسة الجولد بالحرف. */
      const stGeom = iconFace ? { mid: 51, cell: 22.2 }
        : (goldFace || silverFace) ? { mid: 50, cell: 21 } : goldPath ? { mid: 51.22, cell: 14.46 } : { mid: 50.1, cell: 11.4 };
      const sepVals = [stGeom.mid - stGeom.cell, stGeom.mid, stGeom.mid + stGeom.cell];
      const stVals = [sepVals[0] - stGeom.cell / 2, (sepVals[0] + sepVals[1]) / 2,
        (sepVals[1] + sepVals[2]) / 2, sepVals[2] + stGeom.cell / 2];
      const pc = v => (Math.round(v * 100) / 100).toFixed(2) + "%";
      const stLeft = stVals.map(pc);
      const seps = sepVals.map(pc);
      const statsHTML = st ? `<div class="shf-stats">${st.map((v, i) =>
        `<span class="st" style="left:${stLeft[i]}"><b>${v}</b><i>${stLabels[i]}</i></span>`).join("")}${
        seps.map(l => `<span class="sep" style="left:${l}"></span>`).join("")}</div>` : "";
      /* شعار الدوري من حقل league، بترتيب كارت نيمار المعتمد: علم | دوري | نادي (لجندري وجولد) */
      const lgName = x.league || rec.league || "";
      const lgSlug = lgName ? (LEAGUE_ALIAS[shieldSlug(lgName)] || shieldSlug(lgName)) : "";
      const leagueFile = (!bw && (legend || goldPath || special) && lgSlug) ? `assets/leagues/${lgSlug}.webp` : "";
      /* كارت الجولد المطبوع: بقعة بالرقم والمركز المحسوبين لما يختلفوا عن المطبوع */
      const goldPrintedPos = x.role || rec.role || "";
      const goldPatchRating = slotRatingShown !== null ? slotRatingShown : (typeof x.baseRating === "number" ? x.baseRating : x.r);
      const goldPatchPos = slotPos ? slotPos.main : goldPrintedPos;
      const goldPatch = false; /* الجولد زي ما هو: الريندرر مش بيكتب أي حاجة فوق المطبوع */
      const goldPatchHTML = goldPatch ? `<div class="shf-patch"><b>${goldPatchRating}</b><i>${esc(goldPatchPos)}</i></div>` : "";
      return `<div class="fc shield-card t-elite ${legend ? "r-legendary" : ""} ${special ? "r-special" : ""} ${bw ? "r-icon" : ""} ${goldFace ? "r-gold" : ""} ${silverFace ? "r-silver" : ""} ${bronzeFace ? "r-bronze" : ""} ${cls || ""} ${extra || ""}" data-gg-card="${escAttr(x.n)}">
  <img class="shf-face" src="${faceSrc}" alt="" loading="${eager ? "eager" : "lazy"}"${/market-player-card|pack-player-card/.test(String(cls || "")) ? ` fetchpriority="high"` : ""} decoding="async" width="700" height="${faceH}">
  ${photo ? `<div class="shf-photo${(x.rarity === "icon" || x.isIcon) && SHIELD_PHOTO_DIM.has(x.n) ? " pe-dim" : ""}${(x.rarity === "icon" || x.isIcon) && SHIELD_PHOTO_EDGE.has(x.n) ? " pe-edge" : ""}${(x.rarity === "icon" || x.isIcon) && SHIELD_PHOTO_SOFT.has(x.n) ? " pe-soft" : ""}${(x.rarity === "icon" || x.isIcon) && SHIELD_PHOTO_WIDE.has(x.n) ? " pe-wide" : ""}"${iconFitStyle(x)}><img src="${photo}" alt="" loading="eager" decoding="async" style="${fitCSS}" onerror="this.parentNode.remove()"></div>` : artPhoto ? `<div class="shf-photo is-art${bw ? " is-bw" : ""}"><img src="${escAttr(artPhoto)}" alt="" loading="eager" decoding="async" style="${artFitCSS}" onerror="this.parentNode.remove()"></div>` : ""}
  ${goldArt ? `<img class="shf-gold-art" src="${goldArt}" alt="" loading="eager" decoding="async" onload="this.parentNode&&this.parentNode.classList.add('has-gold-art')" onerror="var p=this.parentNode;this.remove();if(p)p.classList.remove('has-gold-art')">` : ""}
  ${goldPatchHTML}
  ${faceTop ? `<img class="shf-face-top" src="${faceTop}" alt="" loading="${eager ? "eager" : "lazy"}" decoding="async" width="700" height="945">` : ""}
  <b class="shf-rating">${slotRatingShown === null ? x.r : slotRatingShown}</b>
  <div class="shf-pos${slotWrong ? " is-wrong" : ""}"${slotWarn ? ` aria-label="${escAttr(mainPos)} · مركز غير مناسب"` : ""}><span class="shf-pos-w">${esc(mainPos)}</span></div>
  ${altList.length ? `<div class="shf-alts" style="--an:${altList.length}">${altList.map(a => `<span>${esc(a)}</span>`).join("")}</div>` : ""}
  <div class="shf-band"></div>
  ${iconFace ? `<div class="shf-tab"><img src="assets/card-faces/notch-word.png" alt=""></div>` : ""}
  <div class="shf-name${(iconFace ? iconDisplayName(x.n) : x.n).length > 19 ? " len-3" : (iconFace ? iconDisplayName(x.n) : x.n).length > 14 ? " len-2" : ""}"${iconFace ? iconNameFit(x.n) : ""} style="--sx:${shieldNameSqueeze(iconFace ? iconDisplayName(x.n) : x.n, iconFace ? 52 : (goldFace || silverFace ? 88 : 84), iconFace || goldFace)}">${esc(iconFace ? iconDisplayName(x.n) : x.n)}</div>
  ${statsHTML}
  ${iconFace ? "" : (bw ? SHIELD_ICONIC_BADGE : "")}
  ${goldFace ? `${clubFile ? `<img class="shf-crest-g" src="${clubFile}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}${flag ? `<img class="shf-flag-g" src="assets/flags-badge/${flag}.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}` : silverFace ? `${clubFile ? `<img class="shf-crest-g" src="${clubFile}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}${flag ? `<img class="shf-plate-flag" src="assets/flags-badge/${flag}.webp" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}` : `<div class="shf-logos">${flag ? `<img class="shf-flag" src="assets/flags/${flag}.webp"${legend ? ` style="${logoH(`assets/flags/${flag}.webp`)}"` : ""} alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}${leagueFile ? `<img class="shf-league" src="${leagueFile}" style="${logoH(leagueFile)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}${clubFile ? `<img class="shf-club" src="${clubFile}"${legend ? ` style="${logoH(clubFile)}"` : ""} alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}</div>`}
</div>`;
    }

const SHIELD_PHOTO_WIDE = new Set(["Carles Puyol", "Andrea Pirlo", "Ashley Cole", "Gabriel Batistuta", "Gerd Müller", "Iker Casillas", "Kenny Dalglish", "Mario Kempes", "Robert Pirès", "Roberto Baggio", "Ruud Gullit", "Sergio Ramos", "Steven Gerrard"]);
const ICON_PHOTO_FIT = {"Adriano": {"s": 1.738, "tx": -43.4, "ty": 28.0}, "Ahmed Hassan": {"s": 1.404, "tx": -25.4, "ty": 14.0}, "Alan Shearer": {"s": 1.524, "tx": -29.7, "ty": -1.3}, "Alessandro Del Piero": {"s": 0.926, "tx": -1.6, "ty": 24.7}, "Alessandro Nesta": {"s": 1.378, "tx": -24.5, "ty": 38.4}, "Alfredo Di Stéfano": {"s": 1.323, "tx": -25.1, "ty": 21.7}, "Andrea Pirlo": {"s": 1.322, "tx": -15.2, "ty": 29.4}, "Andriy Shevchenko": {"s": 1.632, "tx": -52.2, "ty": 20.1}, "Arjen Robben": {"s": 1.121, "tx": 14.9, "ty": 19.2}, "Ashley Cole": {"s": 1.32, "tx": -0.8, "ty": 22.7}, "Bobby Charlton": {"s": 1.615, "tx": -34.9, "ty": 21.2}, "Bobby Moore": {"s": 1.444, "tx": -23.5, "ty": 18.8}, "Cafu": {"s": 0.88, "tx": -8.3, "ty": 22.0}, "Carles Puyol": {"s": 1.739, "tx": -18.3, "ty": 15.0}, "Carlos Alberto": {"s": 1.393, "tx": -24.1, "ty": 21.7}, "Carlos Tévez": {"s": 1.301, "tx": -8.1, "ty": 30.2}, "Cesc Fàbregas": {"s": 1.233, "tx": -17.1, "ty": 24.7}, "Cha Bum Kun": {"s": 1.574, "tx": -24.1, "ty": 26.1}, "Clarence Seedorf": {"s": 1.185, "tx": -8.8, "ty": 35.3}, "Claude Makélélé": {"s": 1.154, "tx": -12.4, "ty": 37.9}, "Dani Alves": {"s": 1.132, "tx": -9.7, "ty": 29.7}, "David Beckham": {"s": 1.341, "tx": -19.0, "ty": 18.5}, "David Villa": {"s": 1.272, "tx": -27.7, "ty": 18.0}, "Davor Šuker": {"s": 1.254, "tx": -18.8, "ty": 22.3}, "Deco": {"s": 1.078, "tx": -4.7, "ty": 25.6}, "Dennis Bergkamp": {"s": 0.899, "tx": 6.8, "ty": 27.7}, "Didier Drogba": {"s": 1.179, "tx": -13.5, "ty": 24.3}, "Diego Armando Maradona": {"s": 0.947, "tx": -1.6, "ty": 37.0}, "Dunga": {"s": 1.175, "tx": -13.6, "ty": 23.9}, "Eden Hazard": {"s": 1.139, "tx": -2.8, "ty": 27.0}, "Edgar Davids": {"s": 1.089, "tx": -8.1, "ty": 30.1}, "Edwin van der Sar": {"s": 1.472, "tx": -13.3, "ty": -5.0}, "Emilio Butragueño": {"s": 1.217, "tx": -10.1, "ty": 18.6}, "Emmanuel Petit": {"s": 1.413, "tx": -27.4, "ty": 24.9}, "Eric Cantona": {"s": 1.278, "tx": -25.4, "ty": 29.9}, "Essam El Hadary": {"s": 1.241, "tx": -18.9, "ty": 13.6}, "Eusébio": {"s": 1.141, "tx": -8.8, "ty": 33.1}, "Fabio Cannavaro": {"s": 1.201, "tx": -13.1, "ty": 33.3}, "Ferenc Puskás": {"s": 0.631, "tx": 20.0, "ty": 17.5}, "Fernando Hierro": {"s": 1.007, "tx": -1.1, "ty": 28.0}, "Fernando Torres": {"s": 1.341, "tx": -37.8, "ty": 14.7}, "Francesco Totti": {"s": 1.351, "tx": -23.6, "ty": 26.6}, "Franck Ribéry": {"s": 1.146, "tx": -8.7, "ty": 26.3}, "Franco Baresi": {"s": 1.461, "tx": -19.8, "ty": 17.4}, "Frank Lampard": {"s": 1.276, "tx": -14.2, "ty": 28.4}, "Frank Rijkaard": {"s": 1.366, "tx": -20.0, "ty": 11.0}, "Franz Beckenbauer": {"s": 1.1, "tx": -4.1, "ty": 31.6}, "Gabriel Batistuta": {"s": 1.456, "tx": -7.6, "ty": 11.7}, "Gareth Bale": {"s": 1.208, "tx": -12.9, "ty": 13.0}, "Garrincha": {"s": 1.799, "tx": -11.5, "ty": 10.6}, "Gennaro Gattuso": {"s": 0.932, "tx": -21.5, "ty": 18.9}, "Geoff Hurst": {"s": 1.315, "tx": -19.4, "ty": 12.5}, "George Best": {"s": 0.902, "tx": -3.2, "ty": 26.6}, "George Weah": {"s": 1.14, "tx": -12.8, "ty": 22.5}, "Gerard Piqué": {"s": 1.247, "tx": 11.7, "ty": 17.9}, "Gerd Müller": {"s": 1.195, "tx": -11.9, "ty": 22.1}, "Gheorghe Hagi": {"s": 1.146, "tx": -10.7, "ty": 30.4}, "Gianluca Zambrotta": {"s": 1.246, "tx": -13.8, "ty": 30.5}, "Gianluigi Buffon": {"s": 2.053, "tx": -67.1, "ty": 22.9}, "Giorgio Chiellini": {"s": 1.058, "tx": -2.0, "ty": 23.0}, "Gonzalo Higuaín": {"s": 1.108, "tx": -9.6, "ty": 34.0}, "Hernán Crespo": {"s": 1.326, "tx": -19.2, "ty": 24.6}, "Hossam Hassan": {"s": 1.05, "tx": -4.9, "ty": 33.9}, "Hristo Stoichkov": {"s": 1.344, "tx": -27.3, "ty": 33.1}, "Hugo Lloris": {"s": 1.019, "tx": -5.2, "ty": 39.5}, "Hugo Sánchez": {"s": 1.135, "tx": -7.3, "ty": 23.5}, "Iago Aspas": {"s": 1.72, "tx": -38.8, "ty": 51.6}, "Ian Rush": {"s": 0.957, "tx": -5.6, "ty": 20.1}, "Ian Wright": {"s": 0.955, "tx": -0.2, "ty": 28.5}, "Iker Casillas": {"s": 1.14, "tx": -9.0, "ty": 14.1}, "Iniesta": {"s": 1.563, "tx": -29.1, "ty": 31.6}, "Ivan Rakitić": {"s": 1.189, "tx": -39.7, "ty": 18.1}, "Jairzinho": {"s": 1.342, "tx": -17.5, "ty": 20.9}, "Javier Mascherano": {"s": 1.252, "tx": -17.1, "ty": 34.9}, "Javier Zanetti": {"s": 1.43, "tx": -31.9, "ty": 27.6}, "Jay-Jay Okocha": {"s": 1.605, "tx": -20.0, "ty": 19.4}, "Jean-Pierre Papin": {"s": 1.226, "tx": -23.4, "ty": 22.1}, "Johan Cruyff": {"s": 1.134, "tx": -10.3, "ty": 27.9}, "John Barnes": {"s": 1.153, "tx": -8.6, "ty": 34.2}, "John Terry": {"s": 1.212, "tx": -16.8, "ty": 25.2}, "Jordi Alba": {"s": 1.365, "tx": -11.6, "ty": 20.0}, "Juan Román Riquelme": {"s": 1.202, "tx": -17.9, "ty": 37.3}, "Jürgen Klinsmann": {"s": 1.417, "tx": -19.9, "ty": 25.1}, "Karim Benzema": {"s": 1.176, "tx": -6.1, "ty": 28.9}, "Karl-Heinz Rummenigge": {"s": 1.157, "tx": -4.2, "ty": 14.1}, "Kenny Dalglish": {"s": 1.305, "tx": -31.8, "ty": 23.4}, "Laurent Blanc": {"s": 0.981, "tx": -3.3, "ty": 22.9}, "Lev Yashin": {"s": 1.033, "tx": -4.0, "ty": 27.8}, "Lilian Thuram": {"s": 1.152, "tx": 2.0, "ty": 25.4}, "Lothar Matthäus": {"s": 0.95, "tx": -3.6, "ty": 22.0}, "Luís Figo": {"s": 1.787, "tx": -37.3, "ty": 21.4}, "Lúcio": {"s": 1.117, "tx": -5.6, "ty": 44.7}, "Maicon": {"s": 1.169, "tx": -9.7, "ty": 36.1}, "Marcel Desailly": {"s": 1.163, "tx": -5.8, "ty": 26.2}, "Marcelo": {"s": 1.276, "tx": 3.6, "ty": 15.3}, "Marco van Basten": {"s": 1.749, "tx": -36.2, "ty": 22.6}, "Mario Kempes": {"s": 1.154, "tx": -14.7, "ty": 26.1}, "Mesut Özil": {"s": 1.145, "tx": -0.5, "ty": 23.0}, "Michael Ballack": {"s": 1.212, "tx": -17.1, "ty": 27.7}, "Michael Laudrup": {"s": 1.273, "tx": -13.0, "ty": 16.8}, "Michael Owen": {"s": 1.265, "tx": -9.7, "ty": 26.1}, "Michaël Essien": {"s": 1.18, "tx": -14.8, "ty": 25.8}, "Michel Platini": {"s": 1.539, "tx": -23.4, "ty": 15.8}, "Miroslav Klose": {"s": 1.354, "tx": -13.4, "ty": 26.1}, "Mohamed Aboutrika": {"s": 1.28, "tx": -15.3, "ty": 24.8}, "Mohamed Barakat": {"s": 1.114, "tx": 0.7, "ty": 19.5}, "Nemanja Vidić": {"s": 1.147, "tx": -13.1, "ty": 26.2}, "Oliver Kahn": {"s": 1.339, "tx": -21.3, "ty": 34.1}, "Paolo Maldini": {"s": 1.097, "tx": -8.2, "ty": 22.0}, "Patrick Kluivert": {"s": 1.17, "tx": -15.5, "ty": 24.4}, "Patrick Vieira": {"s": 1.093, "tx": 0.4, "ty": 27.7}, "Paul Scholes": {"s": 1.299, "tx": -17.4, "ty": 28.0}, "Pavel Nedvěd": {"s": 1.109, "tx": -1.3, "ty": 21.0}, "Pedro Rodríguez": {"s": 1.19, "tx": -15.5, "ty": 26.3}, "Pelé": {"s": 2.244, "tx": -82.7, "ty": -20.2}, "Pepe": {"s": 0.942, "tx": 1.1, "ty": 25.3}, "Peter Schmeichel": {"s": 1.229, "tx": -9.9, "ty": 17.0}, "Petr Čech": {"s": 1.565, "tx": -17.5, "ty": 18.9}, "Philipp Lahm": {"s": 1.086, "tx": 2.5, "ty": 26.4}, "Raphaël Varane": {"s": 1.143, "tx": -11.3, "ty": 21.9}, "Raúl": {"s": 1.46, "tx": -28.3, "ty": 23.4}, "Raúl García": {"s": 0.81, "tx": 3.4, "ty": 51.0}, "Ricardo Kaká": {"s": 2.007, "tx": -52.2, "ty": 9.7}, "Rio Ferdinand": {"s": 1.188, "tx": -6.9, "ty": 35.0}, "Rivaldo": {"s": 1.216, "tx": -19.3, "ty": 31.3}, "Rivellino": {"s": 1.697, "tx": -11.6, "ty": 14.6}, "Robert Pirès": {"s": 1.054, "tx": -4.5, "ty": 18.8}, "Roberto Baggio": {"s": 1.006, "tx": 4.0, "ty": 22.2}, "Roberto Carlos": {"s": 1.002, "tx": -3.3, "ty": 32.8}, "Robin van Persie": {"s": 1.183, "tx": -15.2, "ty": 25.9}, "Romário": {"s": 1.23, "tx": -7.8, "ty": 29.7}, "Ronald Koeman": {"s": 1.307, "tx": -11.1, "ty": 15.6}, "Ronaldinho": {"s": 3.991, "tx": -161.2, "ty": 18.2}, "Ronaldo": {"s": 1.061, "tx": -4.8, "ty": 49.4}, "Roy Keane": {"s": 1.175, "tx": -8.3, "ty": 27.3}, "Ruud Gullit": {"s": 1.309, "tx": -13.4, "ty": 29.6}, "Ruud van Nistelrooy": {"s": 1.14, "tx": -10.5, "ty": 22.1}, "Samuel Eto'o": {"s": 0.852, "tx": 7.0, "ty": 33.6}, "Schweinsteiger": {"s": 1.176, "tx": -6.0, "ty": 29.6}, "Sergio Agüero": {"s": 1.384, "tx": -32.5, "ty": 19.6}, "Sergio Busquets": {"s": 2.237, "tx": -77.7, "ty": 16.1}, "Sergio Ramos": {"s": 1.748, "tx": -34.3, "ty": 24.8}, "Sol Campbell": {"s": 1.477, "tx": 3.4, "ty": 31.9}, "Steven Gerrard": {"s": 1.959, "tx": -4.5, "ty": 18.9}, "Sócrates": {"s": 1.272, "tx": -10.4, "ty": 18.6}, "Thierry Henry": {"s": 1.355, "tx": -32.4, "ty": 30.5}, "Tim Ream": {"s": 1.011, "tx": -4.3, "ty": 47.7}, "Toni Kroos": {"s": 1.371, "tx": -31.5, "ty": 33.2}, "Víctor Valdés": {"s": 1.026, "tx": 22.9, "ty": 21.1}, "Wayne Rooney": {"s": 1.643, "tx": -29.4, "ty": 28.6}, "Wesley Sneijder": {"s": 1.218, "tx": -16.4, "ty": 32.4}, "Xabi Alonso": {"s": 1.249, "tx": -14.9, "ty": 26.6}, "Xavi Hernández": {"s": 1.672, "tx": -54.1, "ty": 20.7}, "Yaya Touré": {"s": 1.228, "tx": -8.7, "ty": 28.9}, "Zico": {"s": 1.126, "tx": -5.4, "ty": 28.9}, "Zinedine Zidane": {"s": 2.758, "tx": -153.3, "ty": 24.9}, "Zlatan Ibrahimović": {"s": 1.241, "tx": -13.9, "ty": 24.8},"custom-iniesta-jqrefwa": {"s": 1.399, "tx": -24.7, "ty": 32.7},"custom-iniesta-jqrefwa-pack": {"s": 2.196, "tx": -54.8, "ty": 19.7},"custom-xavi-hernandez-8dwr8wa": {"s": 1.546, "tx": -50.1, "ty": 23.4},"custom-xavi-hernandez-8dwr8wa-pack": {"s": 1.041, "tx": -21.7, "ty": 27.7},"custom-sergio-busquets-1b6owk6": {"s": 1.942, "tx": -64.8, "ty": 23.5},"custom-sergio-busquets-1b6owk6-pack": {"s": 1.442, "tx": -32.8, "ty": 23.9}};
    function iconFitStyle(p){const k=(p&&p.id)||p;const f=ICON_PHOTO_FIT[k]||ICON_PHOTO_FIT[(p&&p.n)||k];return f?` style="--s:${f.s};--tx:${f.tx}%;--ty:${f.ty}%"`:"";}
const ICON_NAME_FIT = {"Adriano":8.69,"Ahmed Hassan":8.69,"Alan Shearer":8.69,"Alessandro Del Piero":8.69,"Alessandro Nesta":8.69,"Alfredo Di Stéfano":8.69,"Andrea Pirlo":8.69,"Andriy Shevchenko":7.33,"Arjen Robben":8.69,"Ashley Cole":8.69,"Bobby Charlton":8.69,"Bobby Moore":8.69,"Cafu":8.69,"Carles Puyol":8.69,"Carlos Alberto":8.69,"Carlos Tévez":8.69,"Cesc Fàbregas":8.69,"Cha Bum Kun":8.69,"Clarence Seedorf":8.69,"Claude Makélélé":8.69,"Dani Alves":8.69,"David Beckham":8.69,"David Villa":8.69,"Davor Šuker":8.69,"Deco":8.69,"Dennis Bergkamp":8.69,"Didier Drogba":8.69,"Diego Armando Maradona":8.07,"Dunga":8.69,"Eden Hazard":8.69,"Edgar Davids":8.69,"Edwin van der Sar":8.69,"Emilio Butragueño":7.11,"Emmanuel Petit":8.69,"Eric Cantona":8.69,"Essam El Hadary":8.69,"Eusébio":8.69,"Fabio Cannavaro":7.72,"Ferenc Puskás":8.69,"Fernando Hierro":8.69,"Fernando Torres":8.69,"Francesco Totti":8.69,"Franck Ribéry":8.69,"Franco Baresi":8.69,"Frank Lampard":8.69,"Frank Rijkaard":8.69,"Franz Beckenbauer":6.9,"Gabriel Batistuta":8.69,"Gareth Bale":8.69,"Garrincha":8.18,"Gennaro Gattuso":8.69,"Geoff Hurst":8.69,"George Best":8.69,"George Weah":8.69,"Gerard Piqué":8.69,"Gerd Müller":8.69,"Gheorghe Hagi":8.69,"Gianluca Zambrotta":7.94,"Gianluigi Buffon":8.69,"Giorgio Chiellini":8.69,"Gonzalo Higuaín":8.69,"Hernán Crespo":8.69,"Hristo Stoichkov":8.61,"Hugo Lloris":8.69,"Hugo Sánchez":8.69,"Iago Aspas":8.69,"Ian Rush":8.69,"Ian Wright":8.69,"Iker Casillas":8.69,"Iniesta":8.69,"Ivan Rakitić":8.69,"Jairzinho":8.69,"Javier Mascherano":6.87,"Javier Zanetti":8.69,"Jay-Jay Okocha":8.69,"Jean-Pierre Papin":8.69,"Johan Cruyff":8.69,"John Barnes":8.69,"John Terry":8.69,"Jordi Alba":8.69,"Juan Román Riquelme":8.69,"Jürgen Klinsmann":7.97,"Karim Benzema":8.69,"Karl-Heinz Rummenigge":7.03,"Kenny Dalglish":8.69,"Laurent Blanc":8.69,"Lev Yashin":8.69,"Lilian Thuram":8.69,"Lothar Matthäus":8.69,"Luís Figo":8.69,"Lúcio":8.69,"Maicon":8.69,"Marcel Desailly":8.69,"Marcelo":8.69,"Marco van Basten":8.69,"Mario Kempes":8.69,"Mesut Özil":8.69,"Michael Ballack":8.69,"Michael Laudrup":8.69,"Michael Owen":8.69,"Michaël Essien":8.69,"Michel Platini":8.69,"Miroslav Klose":8.69,"Mohamed Aboutrika":8.43,"Mohamed Barakat":8.69,"Nemanja Vidić":8.69,"Oliver Kahn":8.69,"Paolo Maldini":8.69,"Patrick Kluivert":8.69,"Patrick Vieira":8.69,"Paul Scholes":8.69,"Pavel Nedvěd":8.69,"Pedro Rodríguez":8.51,"Pelé":8.69,"Pepe":8.69,"Peter Schmeichel":7.81,"Petr Čech":8.69,"Philipp Lahm":8.69,"Raphaël Varane":8.69,"Raúl":8.69,"Raúl García":8.69,"Ricardo Kaká":8.69,"Rio Ferdinand":8.38,"Rivaldo":8.69,"Rivellino":8.69,"Robert Pirès":8.69,"Roberto Baggio":8.69,"Roberto Carlos":8.69,"Robin van Persie":8.69,"Romário":8.69,"Ronald Koeman":8.69,"Ronaldinho":7.14,"Ronaldo":8.69,"Roy Keane":8.69,"Ruud Gullit":8.69,"Ruud van Nistelrooy":8.0,"Samuel Eto'o":8.69,"Schweinsteiger":5.7,"Sergio Agüero":8.69,"Sergio Busquets":8.69,"Sergio Ramos":8.69,"Sol Campbell":8.69,"Steven Gerrard":8.69,"Sócrates":8.69,"Thierry Henry":8.69,"Tim Ream":8.69,"Toni Kroos":8.69,"Víctor Valdés":8.69,"Wayne Rooney":8.69,"Wesley Sneijder":8.69,"Xabi Alonso":8.69,"Xavi Hernández":7.92,"Yaya Touré":8.69,"Zico":8.69,"Zinedine Zidane":8.69,"Zlatan Ibrahimović":7.2};

    /* قياس عرض الاسم بعنصر حقيقي في الصفحة (مش كانفس): الكانفس بيقيس أقل من الحقيقي
       بحوالي ٢٥٪ فالأسماء كانت بتتقطع. بنقيس بنفس الخط والوزن وبحروف كبيرة لو الكارت
       بيعرضها كبيرة. */
    let NAME_MEASURE_EL = null;
    const NAME_W_CACHE = new Map();
    function nameWidthEm(text, upper) {
      const t = String(text || "");
      if (!t) return 0;
      const ck = (upper ? "U|" : "L|") + t;
      if (NAME_W_CACHE.has(ck)) return NAME_W_CACHE.get(ck);
      let w;
      try {
        if (!NAME_MEASURE_EL) {
          NAME_MEASURE_EL = document.createElement("span");
          NAME_MEASURE_EL.style.cssText = "position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font-weight:900;font-size:100px;letter-spacing:.01em;font-family:system-ui,-apple-system,'Segoe UI',sans-serif";
          (document.body || document.documentElement).appendChild(NAME_MEASURE_EL);
        }
        NAME_MEASURE_EL.textContent = upper ? t.toUpperCase() : t;
        w = NAME_MEASURE_EL.getBoundingClientRect().width / 100;
      } catch (e) { w = t.length * (upper ? 0.78 : 0.7); }
      NAME_W_CACHE.set(ck, w);
      return w;
    }
    /* الاسم على ٩.٢cqw على كل الكروت؛ لو عرضه أكبر من شريطه بنقصّه أفقي (scaleX) مش بنصغّره */
    function shieldNameSqueeze(text, bandCqw, upper) {
      const natural = nameWidthEm(text, upper) * 9.2;
      const limit = bandCqw * 0.88;
      if (!(natural > 0) || natural <= limit) return 1;
      return Math.max(0.5, +(limit / natural).toFixed(3));
    }
    function iconNameFit(n){const f=ICON_NAME_FIT[n];return f?` style="--nfs:${f}cqw"`:"";}
    function cardHTML(x, cls, extra, role) {
      /* كل داتا الكارت من الكستوم بلايرز: الصورة والمركز والتقييم زي ما هما في بيانات اللاعب.
         لو اللاعب نزل في خانة مش خانته، الكارت بيتعاد رسمه بنفس طريقة الكارت ميكر:
         المركز بيتغيّر للمركز اللي بيلعب فيه، والرقم بيبقى تقييمه في الخانة - من غير شارة زيادة. */
      const slotRating = slotCardRating(x, role);
      let cardArt = x.art, swapAttr = "";
      /* كروت السوق بتاخد المصغرة؛ التشكيلة وفتح الكارت بيفضلوا على الصورة الأصلية. */
      const marketThumb = !!(cls && /market-player-card/.test(cls));
      /* كروت الدرع: إطار/اسم/تقييم/لوجوهات من الداتا + صورة اللاعب الشفافة.
         قبل كده كان السوق والباك بس، فكروت الأيقونات (اللي مالهاش صورة كارت) كانت
         بتطلع درع فاضي في التشكيلة والبنش وأضافي وفي البنش جوه الماتش.
         دلوقتي: السوق/الباك زي ما هما + أي كارت من غير صورة أصلية وله صورة شفافة. */
      const marketOrPack = !!(cls && /market-player-card|pack-player-card/.test(cls));
      /* كارت الجولد الجديد (تصميم طارق) بياخد مكان الكارت المطبوخ في كل اللعبة:
         التشكيلة، البنش، أضافي، الماتش، السوق، الباكسات، الدرافت، المشاهدة.
         اللي لسه من غير صورة مقصوصة بيفضل على الكارت القديم لحد ما القص يخلص. */
      const goldFaceCard = isGoldFaceCard(x);
      /* صف «أخطر ٣ لاعبين» في تقرير الخصم: كل الكروت بنفس شكل الدرع حتى اللي
         ملهاش صورة لاعب، عشان ما يبقاش كارت أطول من التاني ويتقص اسمه. */
      const keysRowCard = /ss-keys-card|ss-force-shield/.test(String(cls || ""));
      /* اللجندري كمان بياخد وشه (البنفسجي) في كل الشاشات، مش السوق والباك بس. */
      const legendFaceCard = x.rarity === "legendary" && !x.isIcon;
      /* والسبيشال كمان: كارت الصورة المطبوخ بتاعه اتشال من assets/custom-cards،
         فلازم ياخد وش السبيشال في التشكيلة والبنش والماتش زي السوق بالظبط. */
      const specialFaceCard = x.rarity === "special" && !x.isIcon;
      /* السيلفر مش وش صورة: مفيش له layout صورة في وش الدرع (الراس بتتقص والاسم
         بيركب على الأرقام)، فبيفضل على الآرت بتاعه في كل شاشة زي التشكيلة بالظبط.
         لو مفيش آرت أصلًا، بيرجع لوش الصورة زي أي كارت تاني. */
      /* عيّنة الفضي (١٨ ديسمبر ٢٠٢٦): الوش الجديد بيتفعّل على أربع كروت بس لحد ما طارق يشوف
         العيّنة ويوافق. بعد الموافقة بتتشال القائمة دي فيبقى كل كروت الفضي عليها. */
      const silverArtCard = x.rarity === "silver" && !x.isIcon && !!cardArt && !SILVER_FACE_PILOT.has(x.n);
      /* كارت من غير ملف آرت لازم ياخد وش الدرع حتى لو مفيش صورة مقطوعة — أحسن من كارت فاضي */
      /* كارت الأيقونة اللي لسه معاه صورة الكارت القديمة: لو له صورة لاعب مقطوعة، الوش الجديد بياخد مكانه
         في كل الشاشات (مش السوق والباك بس) — طارق، ١٧ ديسمبر ٢٠٢٦. اللي مالهوش صورة مقطوعة بيفضل على القديم. */
      /* الكارت اللي آرته مطبوخ (baked) بيتعرض بصورته زي ما هي في كل الشاشات، مش وش الدرع */
      const bakedArt = !!(cardArt && x.isCustom && x.baked);
      const iconPhotoFace = (x.rarity === "icon" || x.isIcon) && !bakedArt && shieldPhotoAvailable(x);
      const shieldFace = keysRowCard || (((marketOrPack && !silverArtCard && !bakedArt) || !cardArt || goldFaceCard || legendFaceCard || specialFaceCard || iconPhotoFace) && (shieldPhotoAvailable(x) || !cardArt));
      if (shieldFace) return shieldCardHTML(x, cls, extra, role);
      /* الكروت اللي نصها العلوي مش محروق في الصورة (noTop): النص بيترسم فوق الصورة من الداتا،
         فمفيش داعي لإعادة رسم الكارت في كانفس لما اللاعب ينزل في خانة تانية. */
      const topFromData = !!(cardArt && x.isCustom && x.noTop);
      /* كارت نصه العلوي محروق في الصورة (baked): مفيش نص بيترسم فوقه، ومفيش إعادة رسم
         في كانفس — الكارت بيتعرض زي ما هو. */
      const bakedTop = !!(cardArt && x.isCustom && x.baked);
      if (cardArt && !topFromData && !bakedTop && (swappedPositions(x, role) || slotRating !== null)) {
        const key = slotCardKey(x, role, slotRating);
        if (swappedCardCache.has(key)) cardArt = swappedCardCache.get(key);
        else { swapAttr = ` data-swap-key="${escAttr(key)}"`; requestSwappedCard(x, role) }
      }
      /* لو المصغرة نفسها مش موجودة على السيرفر (404) بنرجع للأصل على طول. */
      const thumbSrc = marketThumb ? thumbArt(cardArt) : cardArt;
      /* لو الصورة مش راجعة: بنجرب الأصل مرة، وبعدها بنسيب الـplaceholder (اسم + ظل)
         يبان بدل مربع أسود. */
      const fallbackJs = thumbSrc !== cardArt
        ? `if(!this.dataset.fb){this.dataset.fb='1';this.src='${escAttr(jsStr(cardArt))}';}else{this.classList.add('is-broken');}`
        : `this.classList.add('is-broken');`;
      const thumbFallback = ` onerror="${escAttr(fallbackJs)}"`;
      /* الـplaceholder بيتحط تحت الصورة: اسم اللاعب وظله بيبانوا لحد ما الصورة تحمّل،
         ولو الصورة فشلت بيفضلوا هما. */
      const artPlaceholder = `<span class="fc-art-ph" aria-hidden="true"><span class="fc-player-silhouette"></span><b class="fc-ph-name">${esc(x.n)}</b></span>`;
      const cardContent = cardArt
        ? artPlaceholder + `<img class="fc-card-art" ${swapAttr} src="${escAttr(thumbSrc)}"${thumbFallback} alt="كارت ${esc(x.n)}" loading="${marketThumb ? "eager" : "lazy"}"${marketThumb ? ` fetchpriority="high"` : ""} decoding="async" width="560" height="683"><span class="sr">${esc(x.n)}</span>`
        : `
    <div class="fc-top"><b>${slotRating === null ? x.r : slotRating}</b><i>${POS_SHORT[role || x.role] || POS_SHORT[x.p] || ""}</i></div>
    <div class="fc-era">${x.era === "L" ? "ICON" : esc(x.era)}</div>
    <div class="fc-mono">${esc(x.n.charAt(0))}</div>
    <div class="fc-player-silhouette" aria-hidden="true"></div>
    <div class="fc-name">${esc(x.n)}</div>
    <div class="fc-rule"></div>
    <div class="fc-meta">${esc(x.nat)}<br>${esc(x.club)}</div>`;
      return `<div class="fc ${tier(x)} ${cls || ""} ${cardArt ? "has-card-art" : ""} ${x.baked ? "baked-card" : ""} ${x.isCustom ? "custom-player-card" : ""} ${x.rarity === "special" && !x.isIcon && cardArt ? "special-art" : ""}" data-gg-card="${escAttr(x.n)}" ${extra || ""}>
    ${cardContent}${cardArt && x.isCustom && !x.baked ? statsOverlayHTML(x) : ""}${topFromData && !x.baked ? topOverlayHTML(x, role, slotRating) : ""}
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
    /* الكارت كان بيبان مربع أسود فاضي لحد ما صورة اللاعب تحمّل. بدل السواد بنحط
       خلفية متدرجة بلمعة خفيفة، وبتقف أول ما الصورة ترسم (is-loaded). */
    (function injectCardSkeletonCss() {
      if (typeof document === "undefined" || document.getElementById("gg-card-skeleton-style")) return;
      const st = document.createElement("style");
      st.id = "gg-card-skeleton-style";
      st.textContent = `
.fc-card-art{background:linear-gradient(100deg,#0f2419 0%,#1c3d2c 38%,#27543c 50%,#1c3d2c 62%,#0f2419 100%);background-size:240% 100%;animation:gg-card-skel 1.5s ease-in-out infinite}
.fc-card-art.is-loaded{animation:none;background:none}
@keyframes gg-card-skel{0%{background-position:130% 0}100%{background-position:-30% 0}}
@media (prefers-reduced-motion: reduce){.fc-card-art{animation:none}}`;
      document.head.appendChild(st);
    })();
    /* load مابيفقّش للفوق، فبنسمعه في مرحلة الالتقاط عشان نوقف اللمعة أول ما الصورة توصل */
    document.addEventListener("load", event => {
      const img = event.target;
      if (img && img.classList && img.classList.contains("fc-card-art")) img.classList.add("is-loaded");
    }, true);
    /* الصورة اللي بترجع 404 أو مش بتحمّل: بنشيلها من الرسمة عشان الـplaceholder يبان */
    document.addEventListener("error", event => {
      const img = event.target;
      if (img && img.classList && img.classList.contains("fc-card-art") && img.dataset && img.dataset.fb === "1") {
        img.classList.add("is-broken");
      }
    }, true);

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

    /* ===== النص العلوي (التقييم + المركز + شارات المراكز البديلة) فوق صورة الكارت =====
       الصورة نفسها من غير النص العلوي، والنص بيترسم من بيانات اللاعب بنفس إحداثيات
       الكارت ميكر (شبكة 600×732) وبنفس اللون والخط، فالكارت بيتكبر ويصغر من غير صور جديدة. */
    const TOP_INK = { icon: "#f7d97a", legendary: "#f7d97a", special: "#fff1e0", gold: "#302004", silver: "#1d2429", bronze: "#2a1608" };
    const TOP_FRAME = { icon: "#c9a227", legendary: "#8ab4f8", special: "#e87722", gold: "#f0d575", silver: "#d0dce8", bronze: "#e6b88c" };
    let topMeasureCtx = null;
    function ratingTextWidth(text) {
      try {
        if (!topMeasureCtx) topMeasureCtx = document.createElement("canvas").getContext("2d");
        topMeasureCtx.font = "900 84px system-ui, sans-serif";
        return topMeasureCtx.measureText(text).width;
      } catch (error) { return String(text).length * 46; }
    }
    function topOverlayHTML(x, role, slotRating) {
      const inkRaw = x.statColor || "";
      const ink = /^#[0-9a-f]{6}$/i.test(inkRaw) ? inkRaw : (TOP_INK[x.rarity] || TOP_INK.gold);
      const frame = TOP_FRAME[x.rarity] || TOP_FRAME.gold;
      const swapped = swappedPositions(x, role);
      const main = swapped ? swapped.main : (x.role || x.p || "");
      const alts = swapped ? swapped.alts : (Array.isArray(x.alt) ? x.alt : []);
      const rating = slotRating === null || slotRating === undefined ? x.r : slotRating;
      const ratingText = String(rating);
      const center = (58 + ratingTextWidth(ratingText) / 2).toFixed(1);
      let g = `<text class="ft-r" x="58" y="152">${esc(ratingText)}</text>`;
      g += `<text class="ft-p" x="${center}" y="207">${esc(POS_SHORT[main] || main)}</text>`;
      alts.slice(0, 6).forEach((p, i) => {
        const y = 100 + i * 42;
        g += `<g class="ft-badge"><rect x="498" y="${y}" width="76" height="34" rx="9"></rect><text class="ft-b" x="536" y="${y + 18}">${esc(p)}</text></g>`;
      });
      return `<span class="fc-toptext" aria-hidden="true"><svg viewBox="0 0 600 732" preserveAspectRatio="none" style="--ti:${ink};--tf:${frame}">${g}</svg></span>`;
    }
    (function injectTopCss() {
      if (typeof document === "undefined" || document.getElementById("gg-card-top-style")) return;
      const st = document.createElement("style");
      st.id = "gg-card-top-style";
      st.textContent = `
.fc.has-card-art > span.fc-toptext{display:block;position:absolute;inset:0;pointer-events:none;z-index:2}
.fc-toptext svg{display:block;width:100%;height:100%;overflow:visible}
.fc-toptext text{fill:var(--ti);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-weight:900;stroke:none}
.fc-toptext .ft-r{font-size:84px;text-anchor:start}
.fc-toptext .ft-p{font-size:34px;text-anchor:middle}
.fc-toptext .ft-b{font-size:19px;text-anchor:middle;dominant-baseline:central;fill:#fff}
.fc-toptext rect{fill:rgba(6,10,8,.82);stroke:var(--tf);stroke-width:2.5}`;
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
