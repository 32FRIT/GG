/* ================= GG CARD ART — رسم الكارت من الداتا =================
   مصدر واحد لشكل الكارت: اللعبة والكارت ميكر بيستخدموا الملف ده.
   الصورة بتبقى صورة اللاعب لوحدها (شفافة)، وكل حاجة تانية بتترسم هنا:
   التقييم، المركز، المراكز البديلة، الاسم، صف ATK/MID/DEF/GK، العلم،
   شعار الدوري والنادي، والفريم حسب المستوى.

   الشبكة 600×732 (نفس شبكة card-maker) — أي مقاس كارت في اللعبة بيكبّرها.
   المستويات: ٩٣+ ليجنداري، ٩٠–٩٢ سبشيال، ٨٥–٨٩ جولد، ٨٠–٨٤ سيلفر،
   أقل من ٨٠ برونزي. الأيقونات بره النظام وبتفضل على كروتها المحفوظة. */
window.GG_CARD_ART = (function () {
  const W = 600, H = 732;

  /* ألوان المستويات — نفس قيم cardStyles في card-maker، مفيش نسخة تانية */
  const STYLES = {
    icon:      { g1: "#1a1206", g2: "#4a3409", c1: "#f7d97a", frame: "#c9a227", metal: ["#1a1206", "#4a3409", "#c9a227"], ink: "#f7d97a", panel: "rgba(10,6,2,.96)", infoColor: "#1f1503", patternColor: "#c9a227", pattern: "icon" },
    legendary: { g1: "#08182f", g2: "#1d4f8c", c1: "#f7d97a", frame: "#8ab4f8", metal: ["#08182f", "#1d4f8c", "#8ab4f8"], ink: "#f7d97a", panel: "rgba(6,16,36,.96)", infoColor: "#040c18", patternColor: "#8ab4f8", pattern: "legendary" },
    special:   { g1: "#5b0e0e", g2: "#c73e3e", c1: "#fff1e0", frame: "#e87722", metal: ["#3d0a0a", "#8b2500", "#e87722"], ink: "#fff1e0", panel: "rgba(40,10,8,.94)", infoColor: "#2d0808", patternColor: "#e87722", pattern: "special" },
    gold:      { g1: "#9e771d", g2: "#f5d76e", c1: "#302004", frame: "#f0d575", metal: ["#543e09", "#ba9228", "#fbe28c"], ink: "#fbf0c2", panel: "rgba(31,20,4,.93)", infoColor: "#362405", patternColor: "#e6b947", pattern: "gold" },
    silver:    { g1: "#78838b", g2: "#e2eaef", c1: "#1d2429", frame: "#d0dce8", metal: ["#2f3337", "#5c6670", "#d0dce8"], ink: "#1d2429", panel: "rgba(30,38,44,.94)", infoColor: "#161c21", patternColor: "#ffffff", pattern: "silver", flat: true },
    bronze:    { g1: "#74441f", g2: "#d99a63", c1: "#2a1608", frame: "#e6b88c", metal: ["#3d2712", "#64351f", "#e6b88c"], ink: "#ffe1bf", panel: "rgba(48,25,17,.94)", infoColor: "#492611", patternColor: "#ffe1bf", pattern: "bronze" }
  };

  /* شكل كارت اللعبة (نفس مسار card-maker) */
  const SHIELD = "M300 18 L552 54 Q576 58 576 82 L576 620 Q574 644 548 658 L300 716 L52 658 Q26 644 24 620 L24 82 Q24 58 48 54 Z";
  const INNER = "M300 28 L542 62 Q566 66 566 88 L566 614 Q564 634 540 648 L300 702 L60 648 Q36 634 34 614 L34 88 Q34 66 58 62 Z";

  const FLAG_CODE = {
    Algeria: "dz", Argentina: "ar", Armenia: "am", Austria: "at", Belgium: "be", Brazil: "br", Bulgaria: "bg",
    "Burkina Faso": "bf", Cameroon: "cm", Canada: "ca", Colombia: "co", Croatia: "hr", "Czech Republic": "cz",
    Denmark: "dk", Ecuador: "ec", Egypt: "eg", England: "gb", France: "fr", Georgia: "ge", Germany: "de",
    Ghana: "gh", Greece: "gr", Guinea: "gn", Hungary: "hu", Italy: "it", "Ivory Coast": "ci", Japan: "jp",
    "Korea Republic": "kr", Kosovo: "xk", Mexico: "mx", Morocco: "ma", Netherlands: "nl", "New Zealand": "nz",
    Nigeria: "ng", "Northern Ireland": "gb", Norway: "no", Poland: "pl", Portugal: "pt",
    "Republic of Ireland": "ie", Romania: "ro", Scotland: "gb", Senegal: "sn", Serbia: "rs", Slovakia: "sk",
    Slovenia: "si", Spain: "es", Sweden: "se", Switzerland: "ch", "Türkiye": "tr", Ukraine: "ua",
    "United States": "us", Uruguay: "uy", Wales: "gb"
  };

  function tierOf(rating, isIcon) {
    if (isIcon) return "icon";
    const r = Number(rating);
    if (!Number.isFinite(r)) return "gold";
    if (r >= 93) return "legendary";
    if (r >= 90) return "special";
    if (r >= 85) return "gold";
    if (r >= 80) return "silver";
    return "bronze";
  }

  function slug(name) {
    return String(name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function initials(name) {
    return String(name || "").split(/\s+/).map(w => w[0]).join("").slice(0, 3).toUpperCase();
  }

  /* ---------- صور اللاعبين الشفافة ---------- */
  /* assets/player-art/<نفس اسم ملف الكارت>.webp — القائمة بتتولد مع assets-manifest */
  const ART_SET = new Set(Array.isArray(window.GG_PLAYER_ART) ? window.GG_PLAYER_ART : []);
  function artFile(p) {
    if (p && p.artSrc) return p.artSrc;   /* معاينة أو كارت مخصص: رابط مباشر */
    const src = (p && p.art) || "";
    const base = src.split("/").pop();
    if (!base) return null;
    return ART_SET.has(base) ? "./assets/player-art/" + base : null;
  }
  function hasArt(p) { return !!artFile(p); }

  /* ---------- الزخرفة ---------- */
  function pattern(st) {
    const col = st.frame, op = 0.14;
    let out = "";
    if (st.pattern === "icon") {
      [70, 105, 140, 175].forEach(r => { out += `<circle cx="350" cy="345" r="${r}" fill="none" stroke="${col}" stroke-width="3"/>` });
    } else if (st.pattern === "legendary") {
      for (let x = -100; x < 700; x += 125) out += `<polygon points="${x},30 ${x + 78},30 ${x + 238},570 ${x + 160},570" fill="${col}"/>`;
      out += `<path d="M300 58 L335 98 L370 58 L405 98 L440 58" fill="none" stroke="${col}" stroke-width="3"/>`;
    } else if (st.pattern === "special") {
      out += `<g transform="translate(300 400) rotate(-29.8)">`;
      for (let x = -650; x < 650; x += 135) out += `<rect x="${x}" y="-500" width="48" height="1000" fill="${col}"/>`;
      out += `</g>`;
      for (let y = 110; y < 570; y += 92) out += `<path d="M38 ${y} L83 ${y - 22} L125 ${y}" fill="none" stroke="${col}" stroke-width="3"/>`;
    } else if (st.pattern === "gold") {
      for (let x = 20; x < 620; x += 52) out += `<line x1="${x}" y1="30" x2="${x - 100}" y2="565" stroke="${col}" stroke-width="3"/>`;
    } else if (st.pattern === "silver") {
      for (let x = -190; x < 620; x += 170) out += `<polygon points="${x},28 ${x + 95},28 ${x + 265},585 ${x + 170},585" fill="none" stroke="${col}" stroke-width="2"/>`;
    } else {
      for (let x = -450; x < 650; x += 70) out += `<line x1="${x}" y1="24" x2="${x + 235}" y2="590" stroke="${col}" stroke-width="3"/>`;
    }
    return `<g opacity="${op}" stroke-linecap="round" stroke-linejoin="round">${out}</g>`;
  }

  function nameSize(name) {
    let s = 44;
    while (name.length * s * 0.62 > 480 && s > 20) s -= 2;
    return s;
  }

  /* ---------- الكارت ---------- */
  /* o = { role, rating } — الدور والتقييم في الخانة (لو اللاعب نازل في مركز مش مركزه) */
  function svg(p, o) {
    o = o || {};
    const role = o.role || p.role;
    const rating = o.rating === null || o.rating === undefined ? p.r : o.rating;
    const tier = tierOf(rating, p.era === "L" && !p.isCustom);
    const st = STYLES[tier] || STYLES.gold;
    const art = artFile(p);
    const uid = "ggc" + Math.abs((p.n + "|" + role + "|" + rating).split("").reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)).toString(36);

    const alts = (p.alt || []).filter(a => a !== role);
    if (role !== p.role && !alts.includes(p.role)) alts.unshift(p.role);

    const ovr = String(rating);
    const blockCenter = 58 + (ovr.length * 47) / 2;

    /* الشعارات: علم + دوري + نادي، وأي ملف ناقص بيتحول لشعار مؤقت بحروف الاسم */
    const logoItems = [];
    const fc = FLAG_CODE[p.nat];
    if (fc) logoItems.push({ kind: "flag", src: "./assets/flags/" + fc + ".webp" });
    const LEAGUES = new Set((window.GG_CARD_LOGOS && window.GG_CARD_LOGOS.leagues) || []);
    const CLUBS = new Set((window.GG_CARD_LOGOS && window.GG_CARD_LOGOS.clubs) || []);
    if (p.league) { const f = slug(p.league) + ".webp"; logoItems.push(LEAGUES.has(f) ? { kind: "logo", src: "./assets/leagues/" + f } : { kind: "ph", label: initials(p.league) }) }
    if (p.club) { const f = slug(p.club) + ".webp"; logoItems.push(CLUBS.has(f) ? { kind: "logo", src: "./assets/clubs/" + f } : { kind: "ph", label: initials(p.club) }) }
    const items = logoItems.filter(Boolean);
    const rowY = 664, gap = 58, size = 34;
    const first = 300 - (items.length - 1) * gap / 2;
    let logos = "";
    items.forEach((it, i) => {
      const cx = first + i * gap;
      if (it.kind === "flag") logos += `<image href="${it.src}" x="${cx - 24}" y="${rowY - 15}" width="48" height="30" preserveAspectRatio="xMidYMid meet"/>`;
      else if (it.kind === "logo") logos += `<image href="${it.src}" x="${cx - size / 2}" y="${rowY - size / 2}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"/>`;
      else logos += `<g><circle cx="${cx}" cy="${rowY}" r="16" fill="#2b3440" stroke="#8a96a6" stroke-width="1.6"/><text x="${cx}" y="${rowY + 1}" text-anchor="middle" dominant-baseline="middle" font-weight="900" font-size="12.5" fill="#e8edf3">${it.label}</text></g>`;
    });

    const altBadges = alts.slice(0, 3).map((a, i) => {
      const y = 100 + i * 42;
      return `<g><rect x="498" y="${y}" width="76" height="34" rx="9" fill="rgba(6,10,8,.82)" stroke="${st.frame}" stroke-width="2.5"/>
        <text x="536" y="${y + 18}" text-anchor="middle" dominant-baseline="middle" font-weight="900" font-size="19" fill="#fff">${a}</text></g>`;
    }).join("");

    const statVals = p.stats && typeof p.stats === "object" ? p.stats : null;
    let stats = "";
    if (statVals) {
      ["atk", "mid", "def", "gk"].forEach((k, i) => {
        const cx = 300 + (i - 1.5) * 92;
        const v = Math.max(1, Math.min(99, Math.round(Number(statVals[k]) || 0)));
        stats += `<text x="${cx}" y="598" text-anchor="middle" font-weight="900" font-size="31" fill="${st.ink}" stroke="${st.ink}" stroke-width="1"${st.flat ? "" : ` filter="url(#${uid}s)"`}>${v}</text>`;
        if (i) stats += "";
      });
      ["ATK", "MID", "DEF", "GK"].forEach((label, i) => {
        const cx = 300 + (i - 1.5) * 92;
        stats += `<text x="${cx}" y="618" text-anchor="middle" font-weight="700" font-size="13" fill="${st.ink}" opacity=".85"${st.flat ? "" : ` filter="url(#${uid}s)"`}>${label}</text>`;
        if (i) stats += `<line x1="${300 + (i - 2) * 92}" y1="575" x2="${300 + (i - 2) * 92}" y2="622" stroke="${st.ink}" stroke-width="1" opacity=".4"/>`;
      });
    }

    const nameFilter = st.flat ? "" : ` filter="url(#${uid}n)"`;
    const artEl = art
      ? `<image href="${art}" x="0" y="0" width="600" height="530" preserveAspectRatio="none" mask="url(#${uid}m)"/>`
      : "";

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" direction="ltr" class="fc-card-art gg-card-svg" role="img" aria-label="${esc(p.n)}">
<defs>
<linearGradient id="${uid}b" x1="0" y1="0" x2="-563.8" y2="205.2" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="${st.g1}"/><stop offset=".52" stop-color="${st.g2}"/><stop offset="1" stop-color="${st.g1}"/></linearGradient>
<linearGradient id="${uid}f" x1="0" y1="0" x2="600" y2="0" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="${st.metal[2]}"/><stop offset=".12" stop-color="${st.metal[1]}"/><stop offset=".3" stop-color="${st.metal[2]}"/>
<stop offset=".52" stop-color="${st.metal[0]}"/><stop offset=".72" stop-color="${st.metal[1]}"/><stop offset=".88" stop-color="${st.metal[0]}"/>
<stop offset="1" stop-color="${st.metal[2]}"/></linearGradient>
<linearGradient id="${uid}g" x1="0" y1="455" x2="0" y2="530" gradientUnits="userSpaceOnUse">
<stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
<mask id="${uid}m"><rect x="0" y="0" width="600" height="732" fill="url(#${uid}g)"/></mask>
<clipPath id="${uid}c"><path d="${SHIELD}"/></clipPath>
<filter id="${uid}n" x="-20%" y="-30%" width="140%" height="180%"><feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="#000" flood-opacity=".72"/></filter>
<filter id="${uid}s" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="1" stdDeviation=".9" flood-color="#000" flood-opacity=".65"/></filter>
</defs>
<g clip-path="url(#${uid}c)">
<rect x="0" y="0" width="600" height="732" fill="url(#${uid}b)"/>
${pattern(st)}
${artEl}
<rect x="0" y="0" width="600" height="732" fill="#fff" opacity=".001"/>
</g>
<g fill="none" stroke-linejoin="round" stroke-linecap="round">
<path d="${SHIELD}" stroke="${st.metal[0]}" stroke-width="10" opacity=".95"/>
<path d="${SHIELD}" stroke="url(#${uid}f)" stroke-width="6"/>
<path d="${SHIELD}" stroke="#fff" stroke-width="2" opacity=".86"/>
<path d="${SHIELD}" stroke="${st.frame}" stroke-width="1"/>
<path d="${INNER}" stroke="${st.metal[2]}" stroke-width="1.5" opacity=".55"/>
</g>
<text x="58" y="152" font-weight="900" font-size="84" fill="${st.c1}" letter-spacing="-2">${ovr}</text>
<text x="${blockCenter}" y="207" text-anchor="middle" font-weight="900" font-size="34" fill="${st.c1}">${role || ""}</text>
${altBadges}
<text x="300" y="548" text-anchor="middle" font-weight="900" font-size="${nameSize(p.n)}" fill="${st.ink}"${nameFilter}>${esc(p.n)}</text>
${stats}
${logos}
</svg>`;
  }

  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  /* كاش: نفس اللاعب في نفس المركز بنفس التقييم = نفس الـSVG */
  const cache = new Map();
  function html(p, o) {
    if (!p || !hasArt(p)) return null;
    const key = p.n + "|" + ((o && o.role) || p.role) + "|" + (o && o.rating !== undefined && o.rating !== null ? o.rating : p.r);
    let out = cache.get(key);
    if (!out) { out = svg(p, o); cache.set(key, out) }
    return out;
  }

  return { tierOf: tierOf, html: html, svg: svg, hasArt: hasArt, artFile: artFile, STYLES: STYLES, slug: slug };
})();
