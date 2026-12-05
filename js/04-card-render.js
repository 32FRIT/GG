/* ================= CARD RENDER ================= */
    const CARD_ART = {
      ...(typeof HI_CARD_ART !== "undefined" ? HI_CARD_ART : {})
    };


    const swappedCardCache = new Map();
    const swappedCardPending = new Set();
    function swappedPositions(x, role) {
      if (!x || !x.isCustom || !role || role === x.role || !Array.isArray(x.alt) || !x.alt.includes(role)) return null;
      return { main: role, alts: x.alt.map(value => value === role ? x.role : value) };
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
    function renderSwappedCard(x, role) {
      const pos = swappedPositions(x, role);
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(img, 0, 0);
            const layout = detectPosLayout(ctx, canvas.width, canvas.height, pos.alts.length);
            const k = 1;
            const items = [[layout.main, pos.main], ...pos.alts.map((text, i) => [layout.alts[i], text])];
            if (!items.some(([box]) => box)) throw new Error("no position boxes found");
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
      const key = x.art + "|" + role;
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
      renderSwappedCard(job.x, job.role).then(url => {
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
      let cardArt = x.art || CARD_ART[x.eaId], swapAttr = "";
      if (cardArt && swappedPositions(x, role) && x.art) {
        const key = x.art + "|" + role;
        if (swappedCardCache.has(key)) cardArt = swappedCardCache.get(key);
        else { swapAttr = `data-swap-key="${key}"`; requestSwappedCard(x, role) }
      }
      const cardContent = cardArt
        ? `<img class="fc-card-art" ${swapAttr} src="${cardArt}" alt="كارت ${esc(x.n)}" loading="lazy" decoding="async" fetchpriority="low"><span class="sr">${esc(x.n)}</span>`
        : `
    <div class="fc-top"><b>${x.r}</b><i>${POS_SHORT[role || x.role] || POS_SHORT[x.p] || ""}</i></div>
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


