/* ================= TEAM IDENTITY · 13-team-identity.js ================= */
/* هوية الفريق: كل مستخدم يسمّي فريقه ويصمّم شعاره بنفسه في بداية اختيار
   الفريق، فمفيش أسماء أو شعارات أندية حقيقية جوه اللعبة. الشعار SVG
   متولّد بالكود (من غير أي صور): 20 فريم، شكل جواه (مثلث، دايرة...)،
   وألوان لكل جزء. بيتحفظ محليًا في مفتاح مستقل gg_team_identity_v1 من
   غير أي تعديل في ملفات اللعبة الحالية: الملف ده بيلف حوالين
   screenClubFormations / screenMyTeam / screenHome / resetGameData بعد
   ما يتحمل.
   التحميل: يتضاف "js/13-team-identity.js" في قائمة السكريبتات في
   index.html بعد "js/12-assets.js"، ويتحط "./js/13-team-identity.js"
   في قائمة SHELL في sw.js. */

const TEAM_IDENTITY_KEY = "gg_team_identity_v1";
const TEAM_NAME_MAX = 24;

/* 20 فريم للشعار — كلها أشكال هندسية عامة، مش شعارات أندية */
const TI_FRAMES = [
  { id: "shield", label: "درع", d: "M50 4 L86 16 V49 C86 71 70 87 50 94 C30 87 14 71 14 49 V16 Z" },
  { id: "shield2", label: "درع مقوس", d: "M50 4 C64 12 76 14 88 14 V48 C88 72 70 88 50 96 C30 88 12 72 12 48 V14 C24 14 36 12 50 4 Z" },
  { id: "circle", label: "دايرة", d: "M50 4 A46 46 0 1 0 50 96 A46 46 0 1 0 50 4 Z" },
  { id: "oval", label: "بيضاوي", d: "M50 6 A38 44 0 1 0 50 94 A38 44 0 1 0 50 6 Z" },
  { id: "hex", label: "سداسي", d: "M50 4 L88 26 L88 72 L50 94 L12 72 L12 26 Z" },
  { id: "pentagon", label: "خماسي", d: "M50 4 L95 37 L78 92 L22 92 L5 37 Z" },
  { id: "octagon", label: "ثماني", d: "M32 6 L68 6 L94 32 L94 68 L68 94 L32 94 L6 68 L6 32 Z" },
  { id: "square", label: "مربع", d: "M8 8 H92 V92 H8 Z" },
  { id: "rounded", label: "مربع مستدير", d: "M22 8 H78 Q92 8 92 22 V78 Q92 92 78 92 H22 Q8 92 8 78 V22 Q8 8 22 8 Z" },
  { id: "diamond", label: "معين", d: "M50 4 L92 50 L50 96 L8 50 Z" },
  { id: "triangle", label: "مثلث", d: "M50 6 L94 90 L6 90 Z" },
  { id: "triangle-down", label: "مثلث مقلوب", d: "M6 10 L94 10 L50 94 Z" },
  { id: "star", label: "نجمة", d: "M50 5 L61 38 L96 38 L68 59 L79 93 L50 72 L21 93 L32 59 L4 38 L39 38 Z" },
  { id: "banner", label: "لافتة", d: "M10 8 H90 V70 L50 94 L10 70 Z" },
  { id: "chevron-down", label: "شيفرون", d: "M8 18 L50 48 L92 18 L92 54 L50 86 L8 54 Z" },
  { id: "chevron-up", label: "شيفرون لفوق", d: "M8 82 L50 52 L92 82 L92 46 L50 14 L8 46 Z" },
  { id: "plus", label: "زائد", d: "M38 8 H62 V38 H92 V62 H62 V92 H38 V62 H8 V38 H38 Z" },
  { id: "bolt", label: "برق", d: "M55 4 L25 55 H45 L40 96 L75 42 H54 Z" },
  { id: "drop", label: "قطرة", d: "M50 4 C50 4 16 44 16 64 A34 34 0 0 0 84 64 C84 44 50 4 50 4 Z" },
  { id: "crown", label: "تاج", d: "M14 74 L20 32 L38 52 L50 26 L62 52 L80 32 L86 74 Z" }
];

/* شكل جوه الفريم (اختياري) */
const TI_INNERS = [
  { id: "none", label: "بدون" },
  { id: "circle", label: "دايرة", svg: '<circle cx="50" cy="52" r="16" fill="__C__"/>' },
  { id: "ring", label: "حلقة", svg: '<circle cx="50" cy="52" r="15" fill="none" stroke="__C__" stroke-width="6"/>' },
  { id: "triangle", label: "مثلث", svg: '<path d="M50 36 L68 66 L32 66 Z" fill="__C__"/>' },
  { id: "triangle-down", label: "مثلث مقلوب", svg: '<path d="M32 40 L68 40 L50 68 Z" fill="__C__"/>' },
  { id: "square", label: "مربع", svg: '<rect x="36" y="38" width="28" height="28" fill="__C__"/>' },
  { id: "diamond", label: "معين", svg: '<path d="M50 34 L66 52 L50 70 L34 52 Z" fill="__C__"/>' },
  { id: "star", label: "نجمة", svg: '<path d="M50 34 L55 47 L69 47 L58 56 L62 70 L50 61 L38 70 L42 56 L31 47 L45 47 Z" fill="__C__"/>' },
  { id: "stripes", label: "خطوط", svg: '<rect x="34" y="36" width="8" height="32" fill="__C__"/><rect x="46" y="36" width="8" height="32" fill="__C__"/><rect x="58" y="36" width="8" height="32" fill="__C__"/>' },
  { id: "plus", label: "زائد", svg: '<path d="M46 36 H54 V48 H66 V56 H54 V68 H46 V56 H34 V48 H46 Z" fill="__C__"/>' }
];

const TI_COLORS = [
  "#16305e", "#b3122f", "#0b6b3a", "#101418", "#5b21b6",
  "#c77700", "#0e8fa8", "#d4af37", "#c2185b", "#f5f5f5"
];
const TI_SYMBOLS = ["", "⚽", "🦅", "⭐", "🦁", "👑", "🔥", "⚡"];
const TI_FRAME_DEFAULT = { frame: "shield", frameColor: "#16305e", bg: "#d4af37", inner: "none", innerColor: "#b3122f" };

function normalizeTeamName(name) {
  return String(name || "").replace(/\s+/g, " ").trim().slice(0, TEAM_NAME_MAX);
}

/* اختصار الفريق اللي بيظهر جنب النتيجة (3 حروف، زي FCB) */
const TEAM_ABBR_MAX = 3;

function tiAbbrFromName(name) {
  const words = normalizeTeamName(name).split(" ").filter(Boolean);
  const initials = words.map(word => Array.from(word)[0]).join("");
  return (initials || normalizeTeamName(name)).slice(0, TEAM_ABBR_MAX).toUpperCase();
}

function sanitizeTeamAbbr(value, name) {
  const raw = String(value || "").replace(/[^\p{L}\p{N}]/gu, "").toUpperCase();
  if (raw.length >= 2) return raw.slice(0, TEAM_ABBR_MAX);
  return tiAbbrFromName(name);
}

function tiHexOk(value) {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

function sanitizeTeamIdentity(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = normalizeTeamName(raw.name);
  if (name.length < 2) return null;
  return {
    v: 1,
    name,
    abbr: sanitizeTeamAbbr(raw.abbr, name),
    frame: TI_FRAMES.some(f => f.id === raw.frame) ? raw.frame : TI_FRAME_DEFAULT.frame,
    frameColor: tiHexOk(raw.frameColor) ? raw.frameColor : TI_FRAME_DEFAULT.frameColor,
    bg: tiHexOk(raw.bg) ? raw.bg : TI_FRAME_DEFAULT.bg,
    inner: TI_INNERS.some(i => i.id === raw.inner) ? raw.inner : "none",
    innerColor: tiHexOk(raw.innerColor) ? raw.innerColor : TI_FRAME_DEFAULT.innerColor,
    symbol: TI_SYMBOLS.includes(raw.symbol) ? raw.symbol : ""
  };
}

function loadTeamIdentity() {
  try {
    const raw = localStorage.getItem(TEAM_IDENTITY_KEY);
    return raw ? sanitizeTeamIdentity(JSON.parse(raw)) : null;
  } catch (_) {
    return null;
  }
}

function saveTeamIdentity(identity) {
  const clean = sanitizeTeamIdentity(identity);
  if (!clean) return false;
  try {
    localStorage.setItem(TEAM_IDENTITY_KEY, JSON.stringify(clean));
    return true;
  } catch (_) {
    toast("تعذر حفظ هوية الفريق على هذا الجهاز");
    return false;
  }
}

/* لون النص فوق أي خلفية: أبيض على الغامق، غامق على الفاتح */
function tiContrastText(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? "#101418" : "#ffffff";
}

function tiInitials(name) {
  const words = normalizeTeamName(name).split(" ").filter(Boolean);
  return words.slice(0, 2).map(word => word[0]).join("");
}

/* رسم الشعار (داخلي، من غير تحقق عشان معاينة الفريمات) */
function tiCrestSVG(raw, size) {
  const id = { ...TI_FRAME_DEFAULT, ...raw, name: normalizeTeamName(raw && raw.name) || "فريقي" };
  const px = Number.isSafeInteger(size) && size >= 16 && size <= 512 ? size : 96;
  const frame = TI_FRAMES.find(f => f.id === id.frame) || TI_FRAMES[0];
  const inner = TI_INNERS.find(i => i.id === id.inner) || TI_INNERS[0];
  const text = id.symbol || tiInitials(id.name);
  const onColor = inner.id === "none" ? id.bg : id.innerColor;
  const textColor = tiContrastText(onColor);
  const fontSize = id.symbol ? 30 : text.length > 1 ? 24 : 30;
  const innerField = 'transform="translate(50 50) scale(0.72) translate(-50 -50)"';
  const innerSvg = inner.svg ? inner.svg.split("__C__").join(id.innerColor) : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${px}" height="${px}" role="img" aria-label="شعار ${esc(id.name)}"><path d="${frame.d}" fill="${id.frameColor}"/><path d="${frame.d}" fill="${id.bg}" ${innerField}/>${innerSvg}<text x="50" y="54" text-anchor="middle" dominant-baseline="central" fill="${textColor}" font-size="${fontSize}" font-weight="900" font-family="Cairo, sans-serif">${esc(text)}</text></svg>`;
}

/* شعار الفريق كـ SVG كامل. size بالبكسل */
function crestSVG(identity, size) {
  const clean = sanitizeTeamIdentity(identity);
  return clean ? tiCrestSVG(clean, size) : "";
}

/* شاشة تسمية الفريق وتصميم الشعار. returnTo شاشة الرجوع/الاستمرار */
function screenTeamIdentity(returnTo, options) {
  const firstRun = !!(options && options.firstRun);
  const back = typeof returnTo === "function" ? returnTo : screenHome;
  _origPush(screenTeamIdentity);
  const draft = loadTeamIdentity() || { name: "", ...TI_FRAME_DEFAULT, symbol: "" };

  const swatchRow = (group, current) => TI_COLORS.map(color =>
    `<button type="button" class="gg-ti-swatch ${color === current ? "selected" : ""}" data-ti-${group}="${color}"
      style="background:${color}" aria-label="لون ${color}"></button>`).join("");
  const frameRow = TI_FRAMES.map(frame =>
    `<button type="button" class="gg-ti-frame ${frame.id === draft.frame ? "selected" : ""}" data-ti-frame="${frame.id}"
      aria-label="${frame.label}" title="${frame.label}">${tiCrestSVG({ ...draft, frame: frame.id }, 46)}</button>`).join("");
  const innerRow = TI_INNERS.map(inner =>
    `<button type="button" class="gg-ti-inner ${inner.id === draft.inner ? "selected" : ""}" data-ti-inner="${inner.id}"
      aria-label="${inner.label}" title="${inner.label}">${inner.svg
        ? `<svg viewBox="20 22 60 60" width="34" height="34">${inner.svg.split("__C__").join(draft.innerColor)}</svg>`
        : `<span class="gg-ti-none">✕</span>`}</button>`).join("");
  const symbolRow = TI_SYMBOLS.map(symbol =>
    `<button type="button" class="btn g sm gg-ti-symbol ${symbol === draft.symbol ? "gg-ti-on" : ""}" data-ti-symbol="${symbol}">${symbol || "أول حرف"}</button>`).join("");

  app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">هوية فريقك</span><span class="cnt">اسم وشعار من تصميمك</span></div>
  <button class="btn g sm" id="ti-back">رجوع</button></div>
  ${firstRun ? `<p class="note">قبل ما تختار تشكيلتك: سمّي فريقك وصمّم شعاره. الاسم والشعار بتوعك أنت، مش أندية حقيقية.</p>` : ""}
  <div class="gg-ti-preview" id="ti-preview"></div>
  <div class="gg-ti-field">
    <label class="gg-ti-label" for="ti-name">اسم الفريق</label>
    <input class="gg-ti-input" id="ti-name" type="text" maxlength="${TEAM_NAME_MAX}" dir="rtl"
      placeholder="مثال: صقور الجونة" value="${esc(draft.name)}" autocomplete="off">
  </div>
  <div class="gg-ti-field">
    <label class="gg-ti-label" for="ti-abbr">اختصار الفريق (${TEAM_ABBR_MAX} حروف)</label>
    <input class="gg-ti-input gg-ti-abbr" id="ti-abbr" type="text" maxlength="${TEAM_ABBR_MAX}" dir="ltr"
      placeholder="FCB" value="${esc(draft.abbr || (draft.name ? tiAbbrFromName(draft.name) : ""))}" autocomplete="off" autocapitalize="characters" spellcheck="false">
    <small class="gg-ti-hint">بيظهر جنب النتيجة في المباراة، ومعاه شعارك.</small>
  </div>
  <div class="gg-ti-field"><span class="gg-ti-label">فريم الشعار · ${TI_FRAMES.length} شكل</span><div class="gg-ti-frames" id="ti-frames">${frameRow}</div></div>
  <div class="gg-ti-field"><span class="gg-ti-label">شكل جوه الشعار</span><div class="gg-ti-row" id="ti-inners">${innerRow}</div></div>
  <div class="gg-ti-field"><span class="gg-ti-label">لون الفريم</span><div class="gg-ti-row">${swatchRow("framecolor", draft.frameColor)}</div></div>
  <div class="gg-ti-field"><span class="gg-ti-label">لون الخلفية جواه</span><div class="gg-ti-row">${swatchRow("bg", draft.bg)}</div></div>
  <div class="gg-ti-field"><span class="gg-ti-label">لون الشكل اللي جواه</span><div class="gg-ti-row">${swatchRow("innercolor", draft.innerColor)}</div></div>
  <div class="gg-ti-field"><span class="gg-ti-label">الرمز فوق الشكل</span><div class="gg-ti-row">${symbolRow}</div></div>
  <button class="btn w mt" id="ti-save">${firstRun ? "حفظ وبدء اختيار الفريق" : "حفظ هوية الفريق"}</button>
  ${firstRun ? `<button class="btn g w mt" id="ti-skip">تخطي دلوقتي</button>` : ""}`;

  const refreshFrames = () => {
    $("ti-frames").querySelectorAll("[data-ti-frame]").forEach(button => {
      button.innerHTML = tiCrestSVG({ ...draft, frame: button.dataset.tiFrame }, 46);
      button.classList.toggle("selected", button.dataset.tiFrame === draft.frame);
    });
  };
  const refreshInners = () => {
    $("ti-inners").querySelectorAll("[data-ti-inner]").forEach(button => {
      const inner = TI_INNERS.find(i => i.id === button.dataset.tiInner);
      if (inner && inner.svg) {
        button.querySelector("svg").innerHTML = inner.svg.split("__C__").join(draft.innerColor);
      }
      button.classList.toggle("selected", button.dataset.tiInner === draft.inner);
    });
  };
  const preview = () => {
    const box = $("ti-preview");
    const identity = sanitizeTeamIdentity(draft);
    box.innerHTML = identity
      ? `${crestSVG(identity, 120)}<b class="gg-ti-preview-name">${esc(identity.name)}</b><span class="gg-ti-preview-abbr" dir="ltr">${esc(identity.abbr)}</span>`
      : `<div class="gg-ti-preview-empty">${normalizeTeamName(draft.name) ? "الاسم لسه قصير" : "اكتب اسم فريقك وشوف الشعار هنا"}</div>`;
  };
  preview();

  $("ti-back").onclick = firstRun ? screenHome : back;
  if ($("ti-skip")) $("ti-skip").onclick = back;
  $("ti-name").addEventListener("input", event => {
    draft.name = event.target.value;
    const abbrInput = $("ti-abbr");
    /* طول ما هو ما كتبش اختصار بنفسه، بنقترح واحد من أول حروف الاسم */
    if (abbrInput && !abbrInput.dataset.touched) abbrInput.value = tiAbbrFromName(draft.name);
    preview();
  });
  if ($("ti-abbr")) $("ti-abbr").addEventListener("input", event => {
    event.target.dataset.touched = "1";
    draft.abbr = event.target.value;
    preview();
  });
  $("ti-frames").querySelectorAll("[data-ti-frame]").forEach(button => button.onclick = () => {
    draft.frame = button.dataset.tiFrame;
    refreshFrames();
    preview();
  });
  $("ti-inners").querySelectorAll("[data-ti-inner]").forEach(button => button.onclick = () => {
    draft.inner = button.dataset.tiInner;
    refreshInners();
    preview();
  });
  const bindSwatches = (group, apply) => {
    app.querySelectorAll(`[data-ti-${group}]`).forEach(button => button.onclick = () => {
      apply(button.dataset[`ti${group[0].toUpperCase() + group.slice(1)}`]);
      app.querySelectorAll(`[data-ti-${group}]`).forEach(b => b.classList.toggle("selected", b === button));
      refreshFrames();
      refreshInners();
      preview();
    });
  };
  bindSwatches("framecolor", color => { draft.frameColor = color; });
  bindSwatches("bg", color => { draft.bg = color; });
  bindSwatches("innercolor", color => { draft.innerColor = color; });
  app.querySelectorAll("[data-ti-symbol]").forEach(button => button.onclick = () => {
    draft.symbol = button.dataset.tiSymbol;
    app.querySelectorAll("[data-ti-symbol]").forEach(b => b.classList.toggle("gg-ti-on", b === button));
    preview();
  });
  $("ti-save").onclick = () => {
    draft.name = normalizeTeamName(draft.name);
    if (draft.name.length < 2) return toast("اكتب اسم فريق من حرفين على الأقل");
    draft.abbr = sanitizeTeamAbbr(draft.abbr, draft.name);
    if (!saveTeamIdentity(draft)) return;
    buzz(8);
    toast("تم حفظ هوية فريقك");
    back();
  };
}

/* شريحة الهوية فوق ملعب التشكيلة (شعار + اسم، وتفتح شاشة التعديل) */
function injectSquadIdentityChip() {
  const topline = app.querySelector(".squad-topline");
  if (!topline || topline.querySelector(".gg-ti-chip")) return;
  const spacer = topline.querySelector("span[aria-hidden]");
  if (!spacer) return;
  const identity = loadTeamIdentity();
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "gg-ti-chip";
  chip.id = "team-identity-chip";
  chip.setAttribute("aria-label", "هوية الفريق");
  chip.innerHTML = identity
    ? `${crestSVG(identity, 26)}<span class="gg-ti-chip-name">${esc(identity.name)}</span>`
    : `<span aria-hidden="true">🛡️</span><span class="gg-ti-chip-name">سمّي فريقك</span>`;
  chip.onclick = () => screenTeamIdentity(() => screenMyTeam());
  spacer.replaceWith(chip);
}

/* شعار صغير واسم الفريق في كارت التشكيلة على الشاشة الرئيسية */
function injectHomeIdentityChip() {
  const identity = loadTeamIdentity();
  if (!identity) return;
  const summary = document.getElementById("home-team-summary");
  if (!summary || summary.querySelector(".gg-ti-home-crest")) return;
  const title = summary.querySelector(".start-summary-title");
  const b = title && title.querySelector("b");
  const small = title && title.querySelector("small");
  if (!title || !b || !small) return;
  b.textContent = identity.name;
  const col = document.createElement("span");
  col.className = "gg-ti-home-col";
  title.insertBefore(col, b);
  col.appendChild(b);
  col.appendChild(small);
  const crest = document.createElement("span");
  crest.className = "gg-ti-home-crest";
  crest.innerHTML = crestSVG(identity, 34);
  title.prepend(crest);
}

/* ---------- لف الشاشات الحالية من غير تعديل ملفاتها ---------- */

const _origClubFormationsTI = screenClubFormations;
screenClubFormations = function () {
  /* بداية اختيار الفريق: أول مرة يبني تشكيلة لازم يسمّي فريقه الأول */
  if (!guestProgress.club && !loadTeamIdentity()) {
    return screenTeamIdentity(() => _origClubFormationsTI(), { firstRun: true });
  }
  return _origClubFormationsTI.apply(this, arguments);
};

const _origMyTeamTI = screenMyTeam;
screenMyTeam = function () {
  const out = _origMyTeamTI.apply(this, arguments);
  injectSquadIdentityChip();
  return out;
};

const _origHomeTI = screenHome;
screenHome = function () {
  const out = _origHomeTI.apply(this, arguments);
  injectHomeIdentityChip();
  return out;
};

/* مسح بيانات اللعبة يمسح الهوية معاها */
const _origResetGameDataTI = resetGameData;
resetGameData = function () {
  let confirmed = false;
  const origConfirm = window.confirm;
  window.confirm = function (msg) { confirmed = origConfirm(msg); return confirmed; };
  try { _origResetGameDataTI.apply(this, arguments); } finally { window.confirm = origConfirm; }
  if (confirmed) {
    try { localStorage.removeItem(TEAM_IDENTITY_KEY); } catch (_) { }
  }
};

/* تنسيقات شاشة الهوية والشرائح (في الملف نفسه عشان app.css يفضل زي ما هو) */
(function injectTeamIdentityStyles() {
  const style = document.createElement("style");
  style.id = "gg-team-identity-styles";
  style.textContent = `
.gg-ti-preview{display:flex;flex-direction:column;align-items:center;gap:8px;margin:14px 0 4px}
.gg-ti-preview-name{font-size:18px}
.gg-ti-preview-empty{color:#9fb3a8;font-size:14px;padding:40px 0;text-align:center}
.gg-ti-preview-abbr{display:inline-block;direction:ltr;font:900 12px Cairo,sans-serif;letter-spacing:1px;color:#04130b;background:#2fbf71;border-radius:8px;padding:2px 8px}
.gg-ti-input.gg-ti-abbr{text-align:center;letter-spacing:3px;font-weight:900;text-transform:uppercase}
.gg-ti-hint{display:block;margin-top:6px;font-size:11.5px;color:#9fb3a8}
.gg-ti-field{margin-top:14px}
.gg-ti-label{display:block;font-size:13px;color:#9fb3a8;margin-bottom:6px}
.gg-ti-input{width:100%;box-sizing:border-box;background:#0f3a26;border:1px solid #2fbf71;border-radius:12px;color:#fff;padding:10px 12px;font:600 16px Cairo,sans-serif}
.gg-ti-input:focus{outline:2px solid #2fbf71}
.gg-ti-row{display:flex;flex-wrap:wrap;gap:8px}
.gg-ti-frames{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.gg-ti-frame{background:#0f3a26;border:2px solid #1d5c3c;border-radius:10px;padding:4px;cursor:pointer;line-height:0}
.gg-ti-frame.selected{border-color:#2fbf71}
.gg-ti-inner{background:#0f3a26;border:2px solid #1d5c3c;border-radius:10px;padding:3px;cursor:pointer;line-height:0;color:#9fb3a8}
.gg-ti-inner.selected{border-color:#2fbf71}
.gg-ti-none{font-size:18px;line-height:34px;display:inline-block;width:34px;text-align:center}
.gg-ti-swatch{width:34px;height:34px;border-radius:50%;border:2px solid #1d5c3c;cursor:pointer;padding:0}
.gg-ti-swatch.selected{border-color:#fff;box-shadow:0 0 0 2px #2fbf71}
.gg-ti-symbol.gg-ti-on{outline:2px solid #2fbf71}
.gg-ti-chip{display:flex;align-items:center;gap:6px;background:rgba(15,58,38,.85);border:1px solid #2fbf71;border-radius:999px;padding:3px 10px 3px 6px;color:#fff;font:600 13px Cairo,sans-serif;cursor:pointer;max-width:44%}
.gg-ti-chip svg{display:block;flex:none}
.gg-ti-chip-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gg-ti-home-crest{display:inline-flex;flex:none}
.gg-ti-home-crest svg{display:block}
#home-team-summary .start-summary-title{display:flex;align-items:center;gap:8px}
.gg-ti-home-col{display:flex;flex-direction:column;min-width:0}
.gg-ti-home-col b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`;
  document.head.appendChild(style);
})();

/* واجهة عامة لأي كود تاني (مثلاً شاشة الأصدقاء أو المزامنة لاحقًا) */
window.GGTeamIdentity = {
  key: TEAM_IDENTITY_KEY,
  load: loadTeamIdentity,
  save: saveTeamIdentity,
  crestSVG,
  sanitize: sanitizeTeamIdentity,
  abbr: sanitizeTeamAbbr,
  open: screenTeamIdentity
};

/* أول تحميل: الشاشة الرئيسية اتعرضت قبل الملف ده، فنعيد رسمها عشان الشعار يظهر */
if (document.querySelector(".start-screen")) screenHome();
