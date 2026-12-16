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
      "Ashley Cole": "assets/custom-cards/photo/ashley-cole.webp",
      "Bobby Charlton": "assets/custom-cards/photo/bobby-charlton.webp",
      "Gerd Müller": "assets/custom-cards/photo/gerd-muller.webp",
      "Cafu": "assets/custom-cards/photo/cafu.webp",
      "Carlos Alberto": "assets/custom-cards/photo/carlos-alberto.webp",
      "Franco Baresi": "assets/custom-cards/photo/franco-baresi.webp",
      "Marco van Basten": "assets/custom-cards/photo/marco-van-basten.webp",
      "Oliver Kahn": "assets/custom-cards/photo/oliver-kahn.webp",
      "Sergio Ramos": "assets/custom-cards/photo/sergio-ramos.webp",
      "Roberto Baggio": "assets/custom-cards/photo/roberto-baggio.webp",
      "Cha Bum Kun": "assets/custom-cards/photo/cha-bum-kun.webp",
      "Pepe": "assets/custom-cards/photo/pepe.webp",
      "Roberto Carlos": "assets/custom-cards/photo/roberto-carlos.webp",
      "Ruud Gullit": "assets/custom-cards/photo/ruud-gullit.webp",
      "Zico": "assets/custom-cards/photo/zico.webp",
      "Zlatan Ibrahimović": "assets/custom-cards/photo/zlatan-ibrahimovic.webp",
      "Alessandro Del Piero": "assets/custom-cards/photo/alessandro-del-piero.webp",
      "Andrea Pirlo": "assets/custom-cards/photo/andrea-pirlo.webp",
      "Bobby Moore": "assets/custom-cards/photo/bobby-moore.webp",
      "Iker Casillas": "assets/custom-cards/photo/iker-casillas.webp",
      "Dennis Bergkamp": "assets/custom-cards/photo/dennis-bergkamp.webp",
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
      "Alan Shearer": "assets/custom-cards/photo/alan-shearer.webp",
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
      "Steven Gerrard": "assets/custom-cards/photo/steven-gerrard.webp",
      "Claude Makélélé": "assets/custom-cards/photo/claude-madelele.webp",
      "Fernando Torres": "assets/custom-cards/photo/fernando-torres.webp",
      "Ian Rush": "assets/custom-cards/photo/ian-rush.webp",
      "Robert Pirès": "assets/custom-cards/photo/robert-pires.webp",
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
      "Arjen Robben": "assets/custom-cards/photo/arjen-robben.webp",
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
    const SHIELD_PHOTO_FIT_ICON = {
      "Diego Armando Maradona": { left: "12.80%", top: "33.43%", width: "76.97%" },
      "Pelé": { left: "-83.53%", top: "-68.58%", width: "245.51%" },
      "Ronaldo": { left: "10.85%", top: "33.43%", width: "78.10%" },
      "Zinedine Zidane": { left: "-75.90%", top: "33.43%", width: "179.47%" },
      "Ronaldinho": { left: "-30.76%", top: "33.24%", width: "130.88%" },
      "Franz Beckenbauer": { left: "11.32%", top: "33.43%", width: "96.70%" },
      "Garrincha": { left: "7.55%", top: "17.36%", width: "120.10%" },
      "Johan Cruyff": { left: "11.56%", top: "23.77%", width: "73.84%" },
      "Paolo Maldini": { left: "5.48%", top: "22.36%", width: "89.80%" },
      "Ashley Cole": { left: "10.19%", top: "24.77%", width: "76.10%" },
      "Bobby Charlton": { left: "13.34%", top: "21.86%", width: "93.17%" },
      "Ferenc Puskás": { left: "25.34%", top: "23.74%", width: "52.38%" },
      "Gerd Müller": { left: "-0.04%", top: "22.07%", width: "99.25%" },
      "Gianluigi Buffon": { left: "-30.40%", top: "15.05%", width: "147.05%" },
      "Iniesta": { left: "-2.28%", top: "20.78%", width: "109.64%" },
      "Cafu": { left: "5.58%", top: "21.86%", width: "87.31%" },
      "Carlos Alberto": { left: "2.66%", top: "21.78%", width: "90.92%" },
      "Franco Baresi": { left: "8.39%", top: "23.63%", width: "85.16%" },
      "Marco van Basten": { left: "-12.18%", top: "18.47%", width: "127.45%" },
      "Alessandro Nesta": { left: "7.09%", top: "33.43%", width: "86.88%" },
      "Oliver Kahn": { left: "2.62%", top: "23.03%", width: "95.33%" },
      "Sergio Busquets": { left: "-22.62%", top: "16.40%", width: "142.25%" },
      "Sergio Ramos": { left: "1.26%", top: "20.40%", width: "114.83%" },
      "Roberto Baggio": { left: "6.79%", top: "22.86%", width: "85.71%" },
      "Cha Bum Kun": { left: "5.65%", top: "23.20%", width: "90.72%" },
      "Pepe": { left: "11.62%", top: "23.86%", width: "70.87%" },
      "Roberto Carlos": { left: "14.99%", top: "24.26%", width: "73.04%" },
      "Ruud Gullit": { left: "-9.19%", top: "19.04%", width: "125.71%" },
      "Xavi Hernández": { left: "-16.52%", top: "18.34%", width: "117.09%" },
      "Zico": { left: "7.18%", top: "21.81%", width: "94.29%" },
      "Zlatan Ibrahimović": { left: "8.42%", top: "22.87%", width: "83.38%" },
      "Alessandro Del Piero": { left: "11.04%", top: "23.05%", width: "78.57%" },
      "Andrea Pirlo": { left: "12.37%", top: "24.26%", width: "75.76%" },
      "Bobby Moore": { left: "1.26%", top: "20.40%", width: "95.91%" },
      "Iker Casillas": { left: "-0.38%", top: "20.73%", width: "110.92%" },
      "Dennis Bergkamp": { left: "14.18%", top: "24.55%", width: "78.00%" },
      "George Best": { left: "12.83%", top: "24.49%", width: "72.53%" },
      "Ricardo Kaká": { left: "-17.15%", top: "19.93%", width: "121.09%" },
      "Kenny Dalglish": { left: "3.70%", top: "21.80%", width: "82.30%" },
      "Karl-Heinz Rummenigge": { left: "11.87%", top: "23.71%", width: "72.30%" },
      "Lothar Matthäus": { left: "15.26%", top: "24.69%", width: "66.17%" },
      "Luís Figo": { left: "-10.74%", top: "19.15%", width: "123.04%" },
      "Raúl": { left: "1.12%", top: "23.11%", width: "94.40%" },
      "Rivaldo": { left: "14.53%", top: "24.28%", width: "75.58%" },
      "Rivellino": { left: "19.13%", top: "24.35%", width: "76.62%" },
      "Toni Kroos": { left: "-0.59%", top: "21.79%", width: "96.06%" },
      "Wayne Rooney": { left: "-3.05%", top: "21.31%", width: "106.62%" },
      "Alan Shearer": { left: "8.21%", top: "21.45%", width: "93.30%" },
      "Andriy Shevchenko": { left: "-8.04%", top: "21.03%", width: "105.59%" },
      "Fabio Cannavaro": { left: "6.57%", top: "22.05%", width: "87.68%" },
      "Carles Puyol": { left: "18.38%", top: "25.23%", width: "72.44%" },
      "Didier Drogba": { left: "8.61%", top: "23.68%", width: "82.79%" },
      "Emilio Butragueño": { left: "7.82%", top: "22.45%", width: "86.56%" },
      "Eric Cantona": { left: "8.70%", top: "23.25%", width: "83.04%" },
      "Francesco Totti": { left: "7.50%", top: "22.52%", width: "85.12%" },
      "Frank Lampard": { left: "6.07%", top: "22.15%", width: "87.05%" },
      "Gabriel Batistuta": { left: "-0.18%", top: "21.19%", width: "99.58%" },
      "Hristo Stoichkov": { left: "-7.97%", top: "18.58%", width: "115.64%" },
      "Hugo Sánchez": { left: "9.87%", top: "25.66%", width: "68.55%" },
      "Jairzinho": { left: "15.63%", top: "25.08%", width: "69.55%" },
      "Javier Zanetti": { left: "10.35%", top: "22.52%", width: "86.08%" },
      "Jean-Pierre Papin": { left: "-2.60%", top: "22.92%", width: "81.93%" },
      "Lilian Thuram": { left: "16.84%", top: "23.04%", width: "77.56%" },
      "Lúcio": { left: "8.04%", top: "24.71%", width: "79.80%" },
      "Marcelo": { left: "6.00%", top: "20.15%", width: "107.76%" },
      "Marcel Desailly": { left: "4.84%", top: "21.67%", width: "94.87%" },
      "Peter Schmeichel": { left: "6.25%", top: "22.52%", width: "85.12%" },
      "Paul Scholes": { left: "5.12%", top: "21.87%", width: "90.13%" },
      "Pavel Nedvěd": { left: "7.07%", top: "21.28%", width: "91.99%" },
      "Philipp Lahm": { left: "15.51%", top: "23.48%", width: "72.30%" },
      "Ruud van Nistelrooy": { left: "14.98%", top: "24.33%", width: "69.05%" },
      "Samuel Eto'o": { left: "9.21%", top: "22.83%", width: "80.24%" },
      "Sergio Agüero": { left: "6.78%", top: "22.21%", width: "86.56%" },
      "Sócrates": { left: "9.07%", top: "23.39%", width: "87.71%" },
      "Rio Ferdinand": { left: "6.43%", top: "22.43%", width: "84.88%" },
      "Schweinsteiger": { left: "8.53%", top: "22.87%", width: "83.27%" },
      "Ronald Koeman": { left: "7.20%", top: "22.55%", width: "85.83%" },
      "Roy Keane": { left: "6.62%", top: "22.64%", width: "84.18%" },
      "David Beckham": { left: "7.04%", top: "22.52%", width: "85.12%" },
      "Edwin van der Sar": { left: "7.82%", top: "1.09%", width: "82.71%" },
      "Fernando Hierro": { left: "11.52%", top: "23.39%", width: "74.87%" },
      "Franck Ribéry": { left: "7.45%", top: "22.43%", width: "84.88%" },
      "Gareth Bale": { left: "14.52%", top: "24.04%", width: "73.03%" },
      "Geoff Hurst": { left: "8.62%", top: "22.94%", width: "81.37%" },
      "Gheorghe Hagi": { left: "9.09%", top: "22.92%", width: "81.93%" },
      "Thierry Henry": { left: "-11.49%", top: "20.25%", width: "102.69%" },
      "Giorgio Chiellini": { left: "12.59%", top: "24.22%", width: "72.18%" },
      "Juan Román Riquelme": { left: "8.98%", top: "23.75%", width: "82.35%" },
      "Laurent Blanc": { left: "13.96%", top: "24.23%", width: "69.63%" },
      "Maicon": { left: "3.32%", top: "21.51%", width: "94.00%" },
      "Mario Kempes": { left: "5.48%", top: "21.57%", width: "89.80%" },
      "Michael Laudrup": { left: "6.64%", top: "24.15%", width: "79.47%" },
      "Michael Owen": { left: "7.28%", top: "22.34%", width: "84.65%" },
      "Miroslav Klose": { left: "8.70%", top: "22.84%", width: "82.60%" },
      "Patrick Vieira": { left: "0.12%", top: "19.99%", width: "100.95%" },
      "Petr Čech": { left: "-8.91%", top: "18.41%", width: "116.90%" },
      "Raphaël Varane": { left: "9.90%", top: "23.06%", width: "80.85%" },
      "Robin van Persie": { left: "8.08%", top: "22.75%", width: "84.18%" },
      "Steven Gerrard": { left: "-19.51%", top: "16.63%", width: "147.34%" },
      "Claude Makélélé": { left: "6.05%", top: "22.10%", width: "89.34%" },
      "Fernando Torres": { left: "0.83%", top: "22.17%", width: "87.33%" },
      "Ian Rush": { left: "14.05%", top: "23.41%", width: "71.47%" },
      "Robert Pirès": { left: "0.02%", top: "19.86%", width: "104.43%" },
      "Gennaro Gattuso": { left: "-5.55%", top: "20.30%", width: "87.71%" },
      "Michaël Essien": { left: "8.65%", top: "22.81%", width: "82.82%" },
      "Dunga": { left: "8.92%", top: "22.90%", width: "82.15%" },
      "Emmanuel Petit": { left: "-0.57%", top: "20.46%", width: "98.17%" },
      "Frank Rijkaard": { left: "11.74%", top: "23.06%", width: "78.60%" },
      "Xabi Alonso": { left: "7.36%", top: "22.52%", width: "86.08%" },
      "Yaya Touré": { left: "8.25%", top: "22.72%", width: "83.50%" },
      "Nemanja Vidić": { left: "10.68%", top: "22.90%", width: "82.04%" },
      "Sol Campbell": { left: "18.12%", top: "22.97%", width: "86.32%" },
      "Gianluca Zambrotta": { left: "8.81%", top: "22.90%", width: "82.15%" },
      "John Barnes": { left: "5.91%", top: "22.26%", width: "88.05%" },
      "Hernán Crespo": { left: "-7.67%", top: "18.74%", width: "115.64%" },
      "Ian Wright": { left: "17.56%", top: "25.66%", width: "66.59%" },
      "Cesc Fàbregas": { left: "5.99%", top: "22.39%", width: "86.08%" },
      "Arjen Robben": { left: "-16.09%", top: "17.58%", width: "124.71%" },
      "Davor Šuker": { left: "13.66%", top: "22.79%", width: "80.09%" },
      "Ahmed Hassan": { left: "1.91%", top: "20.67%", width: "99.49%" },
      "Alfredo Di Stéfano": { left: "0.75%", top: "21.07%", width: "95.20%" },
      "David Silva": { left: "8.48%", top: "22.72%", width: "82.60%" },
      "Gerard Piqué": { left: "23.81%", top: "22.55%", width: "83.95%" },
      "Eusébio": { left: "8.81%", top: "22.73%", width: "84.42%" },
      "Jordi Alba": { left: "5.02%", top: "20.49%", width: "99.81%" },
      "George Weah": { left: "4.71%", top: "22.04%", width: "89.86%" },
      "Hossam Hassan": { left: "7.86%", top: "23.57%", width: "84.50%" },
      "Lev Yashin": { left: "-1.73%", top: "17.22%", width: "108.85%" },
      "Mohamed Barakat": { left: "14.32%", top: "24.09%", width: "71.04%" },
      "Romário": { left: "7.84%", top: "22.70%", width: "84.65%" },
      "Víctor Valdés": { left: "29.07%", top: "22.64%", width: "74.19%" },
      "Patrick Kluivert": { left: "-7.51%", top: "18.34%", width: "115.01%" },
      "Pedro Rodríguez": { left: "7.64%", top: "22.81%", width: "83.72%" },
      "Wesley Sneijder": { left: "8.35%", top: "22.73%", width: "84.42%" },
      "Mohamed Aboutrika": { left: "12.55%", top: "22.45%", width: "86.56%" },
      "Michel Platini": { left: "-12.02%", top: "17.34%", width: "122.57%" },
      "Mesut Özil": { left: "-3.30%", top: "18.69%", width: "114.70%" },
      "Jay-Jay Okocha": { left: "-4.73%", top: "17.96%", width: "124.78%" },
      "Javier Mascherano": { left: "8.98%", top: "23.04%", width: "81.93%" },
      "Ivan Rakitić": { left: "-4.44%", top: "22.90%", width: "82.15%" },
      "Essam El Hadary": { left: "2.44%", top: "21.49%", width: "93.26%" },
      "Dani Alves": { left: "8.44%", top: "22.30%", width: "87.80%" },
      "David Villa": { left: "7.51%", top: "22.84%", width: "81.71%" },
      "Mohamed Elneny": { left: "9.20%", top: "22.87%", width: "82.37%" },
      "Karim Benzema": { left: "8.04%", top: "22.90%", width: "83.15%" },
      "Eden Hazard": { left: "8.98%", top: "22.92%", width: "81.93%" },
      "John Terry": { left: "8.70%", top: "22.84%", width: "82.49%" },
      "Gonzalo Higuaín": { left: "5.38%", top: "21.98%", width: "88.43%" },
      "Michael Ballack": { left: "7.90%", top: "22.73%", width: "84.42%" },
      "Jürgen Klinsmann": { left: "-11.50%", top: "17.78%", width: "121.87%" },
      "Adriano": { left: "-19.84%", top: "15.93%", width: "138.03%" },
      "Edgar Davids": { left: "-11.32%", top: "17.69%", width: "121.18%" },
      "Clarence Seedorf": { left: "6.85%", top: "22.26%", width: "88.05%" },
      "Deco": { left: "12.74%", top: "23.66%", width: "74.40%" },
      "Carlos Tévez": { left: "8.81%", top: "22.72%", width: "82.60%" },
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
    const SHIELD_FLAG = { "Algeria": "dz", "Argentina": "ar", "Armenia": "am", "Austria": "at", "Belgium": "be", "Brazil": "br", "Bulgaria": "bg", "Burkina Faso": "bf", "Cameroon": "cm", "Canada": "ca", "Chile": "cl", "Colombia": "co", "Congo DR": "cd", "Croatia": "hr", "Czech Republic": "cz", "Czechia": "cz", "Côte d'Ivoire": "ci", "DR Congo": "cd", "Denmark": "dk", "Ecuador": "ec", "Egypt": "eg", "England": "eng", "France": "fr", "Georgia": "ge", "Germany": "de", "Ghana": "gh", "Greece": "gr", "Guinea": "gn", "Holland": "nl", "Hungary": "hu", "Ireland": "ie", "Israel": "il", "Italy": "it", "Ivory Coast": "ci", "Jamaica": "jm", "Japan": "jp", "Korea Republic": "kr", "Kosovo": "xk", "Liberia": "lr", "Mexico": "mx", "Morocco": "ma", "Mozambique": "mz", "Netherlands": "nl", "New Zealand": "nz", "Nigeria": "ng", "Norway": "no", "Poland": "pl", "Portugal": "pt", "Republic of Ireland": "ie", "Romania": "ro", "Russia": "ru", "Scotland": "sco", "Senegal": "sn", "Serbia": "rs", "Slovakia": "sk", "Slovenia": "si", "South Africa": "za", "Spain": "es", "Suriname": "sr", "Sweden": "se", "Switzerland": "ch", "Thailand": "th", "The Netherlands": "nl", "Turkey": "tr", "Türkiye": "tr", "Ukraine": "ua", "United States": "us", "Uruguay": "uy", "Venezuela": "ve", "Wales": "wls" };
    const SHIELD_TIERS = [
      { min: 93, c1: "#fff3c9", c2: "#a9741a", line: "#ffeeb0", ink: "#f7d97a" },
      { min: 91, c1: "#d6b4ff", c2: "#4a1f7a", line: "#c79bff", ink: "#f7d97a" },
      { min: 90, c1: "#7ff0d6", c2: "#0a5c4c", line: "#6df0d0", ink: "#fff1e0" },
      { min: 85, c1: "#ffe08a", c2: "#8a5a0b", line: "#ffd97a", ink: "#302004" },
      { min: 82, c1: "#eef4fb", c2: "#6b7885", line: "#dbe6f2", ink: "#1d2429" },
      { min: 0,  c1: "#e8b183", c2: "#6b3f1e", line: "#e0a878", ink: "#2a1608" }
    ];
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
    const SHIELD_FACE = {
      hero: "assets/card-faces/face-hero.webp",
      bronze: "assets/card-faces/face-bronze.webp",
      silver: "assets/card-faces/face-silver.webp",
      gold: "assets/card-faces/face-gold.webp",
      special: "assets/card-faces/face-special.webp",
      legendary: "assets/card-faces/face-legendary.webp",
      icon: "assets/card-faces/face-icon.webp"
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
.fc.shield-card .shf-photo{position:absolute;left:25%;width:50%;top:28.6%;height:38.8%;z-index:2;
  overflow:hidden}
.fc.shield-card .shf-photo img{position:absolute;width:100%;height:auto;left:0;top:0;display:block}
.fc.shield-card .shf-photo.is-bw img{filter:grayscale(1) contrast(1.05)}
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
.fc.shield-card .shf-stats .sep{position:absolute;top:74.2%;height:4.1%;width:1px;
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
.fc.shield-card.r-legendary .shf-stats .st{top:72.6%}
.fc.shield-card.r-legendary .shf-stats .st b{color:#f7d97a;text-shadow:0 1px 2px rgba(0,0,0,.55)}
.fc.shield-card.r-legendary .shf-stats .st i{color:#e8d6a6}
.fc.shield-card.r-legendary .shf-stats .sep{top:73.2%;
  background:linear-gradient(180deg,rgba(214,175,90,.2),rgba(236,206,134,.9),rgba(214,175,90,.2))}
/* كارت الأيقون: العلم هو العنصر الوحيد اللي بيتحط من الداتا في الصف اللي تحت،
   وجنبه ميدالية محروقة في وش الهيرو (مركزها 357.5..395 افقيا و780.5 راسيا بمقاس 700x945).
   فالعلم بيتحاذى معاها بالظبط: 40x28، مسافة 17.5، نفس الارتفاع. */
/* كارت الأيقون: العلم هو العنصر الوحيد اللي بيتحط من الداتا في الصف اللي تحت،
   وجنبه ميدالية محروقة في وش الهيرو (مركزها 357.5..395 افقيا و780.5 راسيا بمقاس 700x945).
   فالعلم بيتحاذى معاها بالظبط: 40x28، مسافة 17.5، نفس الارتفاع. */
.fc.shield-card.r-icon .shf-logos{left:42.9%;top:81.1%;gap:2.4cqw}
.fc.shield-card.r-icon .shf-logos .shf-flag{width:5.7cqw;height:4cqw}
/* كارت الأيقون: لوحة الاسم المحروقة في الوش من 67.4% لـ81.5%، وفاصلها عند 72.7%.
   الاسم في الجزء العلوي من اللوحة والأرقام في الجزء السفلي، بمسافة واضحة بينهم. */
.fc.shield-card.r-icon .shf-name{top:67.6%;left:15%;right:15%;font-size:5.8cqw}
.fc.shield-card.r-icon .shf-name.len-2{font-size:5.0cqw}
.fc.shield-card.r-icon .shf-name.len-3{font-size:3.9cqw}
.fc.shield-card.r-icon .shf-stats .st{top:74.6%}
.fc.shield-card.r-icon .shf-stats .st b{font-size:5.1cqw}
.fc.shield-card.r-icon .shf-stats .st i{font-size:1.9cqw;margin-top:.5cqw}
.fc.shield-card.r-icon .shf-stats .sep{top:75.1%;height:4.4%}
/* الأيقونة: الموضع تحت التقييم لازم يبقى على مساحة فاضية، والصورة تبدأ بعده */
.fc.shield-card.r-icon .shf-pos{top:34.6%}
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
.fc.shield-card.r-special .shf-stats .st{top:72.6%}
.fc.shield-card.r-special .shf-stats .st b{color:#f7d97a;text-shadow:0 1px 2px rgba(0,0,0,.55)}
.fc.shield-card.r-special .shf-stats .st i{color:#e8d6a6}
.fc.shield-card.r-special .shf-stats .sep{top:73.2%;
  background:linear-gradient(180deg,rgba(214,175,90,.2),rgba(236,206,134,.9),rgba(214,175,90,.2))}
.fc.shield-card.r-special .shf-logos{left:0;right:0;top:80.3%;justify-content:center;gap:1.2cqw;align-items:center}
.fc.shield-card.r-special .shf-logos img{height:4.6cqw;width:5cqw;object-fit:contain;
  border:0;border-radius:0;box-shadow:none;background:none}
.fc.shield-card.r-special .shf-logos .shf-flag{height:4.6cqw;width:5cqw;object-fit:cover;border-radius:.9cqw}
.fc.shield-card.r-gold .shf-band{display:none}
/* تصميم الجولد مفيهوش مكان لشارات المراكز البديلة (مش موجودة في مرجع طارق) */
.fc.shield-card.r-gold .shf-alts{display:flex;right:auto;left:20%;top:34.2%;transform:translateX(-50%);flex-direction:row;justify-content:center;gap:1.2cqw}
.fc.shield-card.r-gold .shf-alts span{width:auto;height:auto;border:0;border-radius:0;background:none;color:#2c1b00;font-size:4.1cqw;font-weight:900;opacity:.62;padding:0}
.fc.shield-card.r-gold .shf-photo{left:8%;width:84%;top:17.16%;height:54.59%;overflow:hidden}
.fc.shield-card.r-gold .shf-photo img{width:108.7%;height:auto;left:-4.35%;top:0}
/* وش من كارت الصورة لما مفيش صورة مقطوعة: نفس شباك الصورة، مقصوصة على الوش،
   وحواف ناعمة عشان خلفية الكارت ما تبانش كمستطيل جوّا الدرع. */
.fc.shield-card .shf-photo.is-art{overflow:hidden;
  -webkit-mask-image:radial-gradient(ellipse 78% 82% at 50% 44%,#000 58%,rgba(0,0,0,0) 100%);
  mask-image:radial-gradient(ellipse 78% 82% at 50% 44%,#000 58%,rgba(0,0,0,0) 100%)}
.fc.shield-card .shf-photo.is-art img{position:absolute;width:320%;height:auto;left:-110%;top:-45%}
.fc.shield-card.r-gold .shf-photo.is-art img{width:180%;left:-40%;top:-18%}
.fc.shield-card.r-legendary .shf-photo.is-art img{width:200%;left:-60%;top:-28%}
.fc.shield-card.r-special .shf-photo.is-art img{width:200%;left:-60%;top:-28%}
.fc.shield-card.r-gold .shf-rating{left:13.45%;top:16.35%;font-size:14.35cqw;letter-spacing:.01em;
  background:none;-webkit-text-fill-color:#2c1b00;color:#2c1b00}
.fc.shield-card.r-gold .shf-pos{left:22.4%;top:28.45%;transform:translateX(-50%);text-align:center;
  white-space:nowrap;font-size:5.6cqw;font-weight:900;color:#2c1b00;letter-spacing:.01em}
.fc.shield-card.r-gold .shf-name{top:72.3%;font-size:6.5cqw;font-weight:900;color:#fff8d7;
  text-shadow:0 .16cqw .4cqw rgba(64,38,0,.45)}
.fc.shield-card.r-gold .shf-name.len-2{font-size:6.2cqw}
.fc.shield-card.r-gold .shf-name.len-3{font-size:5.2cqw}
.fc.shield-card.r-gold .shf-stats .st{top:80.1%}
.fc.shield-card.r-gold .shf-stats .st b{font-size:4.85cqw;color:#fff9c9}
.fc.shield-card.r-gold .shf-stats .st i{font-size:2.05cqw;color:#fff4ac;margin-top:.5cqw;letter-spacing:.05em}
.fc.shield-card.r-gold .shf-stats .sep{top:79.8%;height:5.66%;
  background:linear-gradient(180deg,rgba(255,247,205,.25),rgba(255,247,205,.9),rgba(255,247,205,.25))}
.fc.shield-card.r-gold .shf-logos{left:0;right:0;top:87.0%;justify-content:center;gap:2.4cqw}
.fc.shield-card.r-gold .shf-logos img{height:5cqw;width:auto;object-fit:contain;
  border:0;border-radius:0;box-shadow:none;background:none}
.fc.shield-card.r-gold .shf-logos .shf-flag{height:5cqw;width:auto;object-fit:contain;border-radius:.3cqw}`;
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
    /* وش الكارت من نفس الداتا اللي الرسم بيستخدمها، عشان التحميل المسبق يطلب نفس الملف اللي الكارت هيرسمه. */
    function shieldFaceSrcOf(x) {
      if (!x) return SHIELD_FACE.hero;
      const legend = x.rarity === "legendary" && !x.isIcon;
      const special = x.rarity === "special" && !x.isIcon;
      return legend ? SHIELD_FACE.legendary : special ? SHIELD_FACE.special
        : isGoldFaceCard(x) ? SHIELD_FACE.gold : SHIELD_FACE.hero;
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
    function shieldCardHTML(x, cls, extra) {
      shieldCSS();
      /* shieldPhotoOf بيرجع مسار لكل لاعب، واللي بيأكد إن الصورة المقطوعة موجودة فعلًا
         هو المانيفست (shieldPhotoAvailable). مش موجودة؟ بنستخدم كارت الصورة نفسه. */
      const cutPhoto = shieldPhotoAvailable(x);
      const photo = cutPhoto ? shieldPhotoOf(x) : "";
      /* مفيش صورة مقطوعة للاعب؟ بناخد كارت الصورة نفسه كطبقة وش جوّا الدرع،
         بدل ما الدرع يطلع بشريط الاستاد من غير وش. */
      const artPhoto = (!photo && x && x.art) ? x.art : "";
      /* كروت الملعب بتتحمّل فورًا مش كسول: الملعب بيتفتح مرة واحدة والكارت لازم يكون جاهز. */
      const eager = /formation-player-card|pitch/.test(String(cls || ""));
      /* القصّة بتاعت الصورة بتتطبّق على اللجندري والسبيشال بس: كل واحد له شباك صورة
         مختلف، والجولد له قواعد صورته في الـCSS. */
      const faceLegend = x.rarity === "legendary" && !x.isIcon;
      const faceSpecial = x.rarity === "special" && !x.isIcon;
      /* كروت الأيقونة ليها خريطة قصّة منفصلة: شباكها أوسع والراس لازم تبدأ تحت المركز
         وتطلع بنفس الحجم في كل الكروت. لو اللاعب مش في الخريطة بنرجع للخريطة العامة. */
      const fit = (x.rarity === "icon" || x.isIcon)
        ? (SHIELD_PHOTO_FIT_ICON[x.n] || SHIELD_PHOTO_FIT[x.n] || null)
        : (faceLegend || faceSpecial) ? SHIELD_PHOTO_FIT[x.n] : null;
      const fitCSS = fit ? `left:${fit.left};top:${fit.top};width:${fit.width}` : "";
      /* الأيقونات بس هي اللي أبيض وأسود — اللجندري صورة ملونة زي كارت نيمار المعتمد */
      const bw = x.rarity === "icon" || x.isIcon;
      /* كروت السوق بتبعت جزء من الداتا بس، فبنكمّل باقي الحقول من سجل اللاعب الأصلي
         (الدوري مش موجود في سجل اللعبة، فبناخده من ملف الكستوم بلايرز) */
      const rec = Object.assign({}, customPlayerRecord(x.n),
        (typeof PLAYER_BY_NAME !== "undefined" && PLAYER_BY_NAME.get(x.n)) || {});
      const natName = x.nat || rec.nat || "";
      const flag = SHIELD_FLAG[natName] || "";
      /* شعار النادي جنب العلم (كروت الأيقون: علم بس) */
      const clubName = x.club || rec.club || "";
      const clubFile = (!bw && clubName && clubLogoAvailable(clubName)) ? `assets/clubs/${shieldSlug(clubName)}.webp` : "";
      const mainPos = x.role || rec.role || x.p || "";
      /* كارت اللجندري بيعرض 3 بادجات دايماً زي كارت نيمار المعتمد: لو البدائل أقل من 3
         بندخل المركز الأساسي معاهم عشان العمود يبقى كامل. */
      const altsRaw = (Array.isArray(x.alt) ? x.alt : (Array.isArray(rec.alt) ? rec.alt : []));
      /* البادج فوق يمين = أول مركز بديل (زي شيت طارق: مبابي ST تحت التقييم و LW في البادج)،
         والنص تحت التقييم = المركز الأساسي. الاتنين مقصودين يختلفوا، مش باج. */
      const altList = altsRaw.slice(0, 3);
      /* وش الكارت: اللجندري وشه البنفسجي/الذهبي، والجولد وشه الدهبي الجديد (تصميم طارق،
         15 ديسمبر 2026: زوايا مدببة وشرايط لمعان واستاد بعرض الكارت)، والباقي وش الهيرو. */
      const legend = x.rarity === "legendary" && !x.isIcon;
      const special = x.rarity === "special" && !x.isIcon;
      const goldFace = isGoldFaceCard(x);
      /* الترتيب: لجندري → سبيشال → جولد → الهيرو العادي */
      const faceSrc = legend ? SHIELD_FACE.legendary : special ? SHIELD_FACE.special
        : goldFace ? SHIELD_FACE.gold : SHIELD_FACE.hero;
      /* وشوف الجولد والسبيشال 700x945 (نفس نسبة كارت الدرع)، والهيرو 700x854 زي ما كان */
      const faceH = (goldFace || special) ? 945 : 854;
      /* نفس الأرقام الأربعة اللي كانت على الكارت القديم، بنفس القيم من الداتا */
      const st = cardStatsOf(x);
      const stLabels = ["ATK", "MID", "DEF", "GK"];
      const stLeft = goldFace ? ["29.6%", "44.1%", "58.4%", "73.1%"] : ["33%", "44.5%", "55.8%", "67%"];
      const seps = goldFace ? ["36.76%", "51.22%", "65.68%"] : ["38.7%", "50.1%", "61.5%"];
      const statsHTML = st ? `<div class="shf-stats">${st.map((v, i) =>
        `<span class="st" style="left:${stLeft[i]}"><b>${v}</b><i>${stLabels[i]}</i></span>`).join("")}${
        seps.map(l => `<span class="sep" style="left:${l}"></span>`).join("")}</div>` : "";
      /* شعار الدوري من حقل league، بترتيب كارت نيمار المعتمد: علم | دوري | نادي (لجندري وجولد) */
      const lgName = x.league || rec.league || "";
      const lgSlug = lgName ? (LEAGUE_ALIAS[shieldSlug(lgName)] || shieldSlug(lgName)) : "";
      const leagueFile = (!bw && (legend || goldFace || special) && lgSlug) ? `assets/leagues/${lgSlug}.webp` : "";
      return `<div class="fc shield-card t-elite ${legend ? "r-legendary" : ""} ${special ? "r-special" : ""} ${bw ? "r-icon" : ""} ${goldFace ? "r-gold" : ""} ${cls || ""} ${extra || ""}" data-gg-card="${escAttr(x.n)}">
  <img class="shf-face" src="${faceSrc}" alt="" loading="${eager ? "eager" : "lazy"}" decoding="async" width="700" height="${faceH}">
  ${photo ? `<div class="shf-photo${bw ? " is-bw" : ""}"><img src="${photo}" alt="" loading="eager" decoding="async" style="${fitCSS}" onerror="this.parentNode.remove()"></div>` : artPhoto ? `<div class="shf-photo is-art${bw ? " is-bw" : ""}"><img src="${escAttr(artPhoto)}" alt="" loading="eager" decoding="async" onerror="this.parentNode.remove()"></div>` : ""}
  <b class="shf-rating">${x.r}</b>
  <div class="shf-pos">${esc(mainPos)}</div>
  ${altList.length ? `<div class="shf-alts">${altList.map(a => `<span>${esc(a)}</span>`).join("")}</div>` : ""}
  <div class="shf-band"></div>
  <div class="shf-name${x.n.length > 19 ? " len-3" : x.n.length > 14 ? " len-2" : ""}">${esc(x.n)}</div>
  ${statsHTML}
  <div class="shf-logos">${flag ? `<img class="shf-flag" src="assets/flags/${flag}.webp"${legend ? ` style="${logoH(`assets/flags/${flag}.webp`)}"` : ""} alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}${leagueFile ? `<img class="shf-league" src="${leagueFile}" style="${logoH(leagueFile)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}${clubFile ? `<img class="shf-club" src="${clubFile}"${legend ? ` style="${logoH(clubFile)}"` : ""} alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ""}</div>
</div>`;
    }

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
      const shieldFace = keysRowCard || ((marketOrPack || !cardArt || goldFaceCard || legendFaceCard || specialFaceCard) && shieldPhotoAvailable(x));
      if (shieldFace) return shieldCardHTML(x, cls, extra);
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
        ? artPlaceholder + `<img class="fc-card-art" ${swapAttr} src="${escAttr(thumbSrc)}"${thumbFallback} alt="كارت ${esc(x.n)}" loading="lazy" decoding="async" width="560" height="683"><span class="sr">${esc(x.n)}</span>`
        : `
    <div class="fc-top"><b>${slotRating === null ? x.r : slotRating}</b><i>${POS_SHORT[role || x.role] || POS_SHORT[x.p] || ""}</i></div>
    <div class="fc-era">${x.era === "L" ? "ICON" : esc(x.era)}</div>
    <div class="fc-mono">${esc(x.n.charAt(0))}</div>
    <div class="fc-player-silhouette" aria-hidden="true"></div>
    <div class="fc-name">${esc(x.n)}</div>
    <div class="fc-rule"></div>
    <div class="fc-meta">${esc(x.nat)}<br>${esc(x.club)}</div>`;
      return `<div class="fc ${tier(x)} ${cls || ""} ${cardArt ? "has-card-art" : ""} ${x.baked ? "baked-card" : ""} ${x.isCustom ? "custom-player-card" : ""}" data-gg-card="${escAttr(x.n)}" ${extra || ""}>
    ${cardContent}${cardArt && x.isCustom && !x.baked ? statsOverlayHTML(x) : ""}${topFromData ? topOverlayHTML(x, role, slotRating) : ""}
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


