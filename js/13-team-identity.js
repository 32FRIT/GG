/* ================= TEAM IDENTITY · 13-team-identity.js ================= */
/* هوية الفريق: كل مستخدم يسمّي فريقه ويختار شعار نادي من قائمة (assets/clubs،
   182 نادي مع بحث). مفيش تصميم شعار. لو ما اختارش نادي بيظهر درع محايد بأول
   حروف الاسم. الهوية بتتحفظ محليًا في مفتاح مستقل gg_team_identity_v1 (اسم +
   اختصار + نادي) من غير أي تعديل في ملفات اللعبة الحالية: الملف ده بيلف حوالين
   screenClubFormations / screenMyTeam / screenHome / resetGameData بعد
   ما يتحمل. الهويات القديمة اللي فيها فريم/ألوان بتتحمل عادي بالدرع المحايد.
   التحميل: يتضاف "js/13-team-identity.js" في قائمة السكريبتات في
   index.html بعد "js/12-assets.js"، ويتحط "./js/13-team-identity.js"
   في قائمة SHELL في sw.js. */

const TEAM_IDENTITY_KEY = "gg_team_identity_v1";
const TEAM_NAME_MAX = 24;

/* الشعار الافتراضي (لحد ما يختار نادي): درع محايد بأول حروف الاسم */
const TI_SHIELD = "M50 4 L86 16 V49 C86 71 70 87 50 94 C30 87 14 71 14 49 V16 Z";
const TI_NEUTRAL = { frameColor: "#16305e", bg: "#d4af37" };

/* أندية بشعارات حقيقية (assets/clubs/<اسم-الملف>.webp). اسم الملف = الاسم بحروف صغيرة وشرطات من غير تشكيل */
const TI_CLUBS = ["Arsenal", "Aston Villa", "Bournemouth", "Brentford", "Brighton", "Chelsea", "Coventry City", "Crystal Palace", "Everton", "Fulham", "Hull City", "Ipswich Town", "Leeds United", "Liverpool", "Manchester City", "Manchester United", "Newcastle United", "Nottingham Forest", "Sunderland", "Tottenham Hotspur", "Alavés", "Athletic Club", "Atlético Madrid", "Barcelona", "Celta Vigo", "Deportivo La Coruña", "Elche", "Espanyol", "Getafe", "Levante", "Málaga", "Osasuna", "Racing Santander", "Rayo Vallecano", "Real Betis", "Real Madrid", "Real Sociedad", "Sevilla", "Valencia", "Villarreal", "Augsburg", "Bayer Leverkusen", "Bayern Munich", "Borussia Dortmund", "Borussia Mönchengladbach", "Eintracht Frankfurt", "Elversberg", "FC Köln", "Freiburg", "Hamburg", "Hoffenheim", "Mainz 05", "Paderborn", "RB Leipzig", "Schalke 04", "Union Berlin", "VfB Stuttgart", "Werder Bremen", "AC Milan", "AS Roma", "Atalanta", "Bologna", "Cagliari", "Como", "Fiorentina", "Frosinone", "Genoa", "Inter Milan", "Juventus", "Lazio", "Lecce", "Monza", "Napoli", "Parma", "Sassuolo", "Torino", "Udinese", "Venezia", "Angers", "Auxerre", "Brest", "Le Havre", "Le Mans", "Lens", "Lille", "Lorient", "Lyon", "Marseille", "Monaco", "Nice", "Paris FC", "Paris Saint-Germain", "Rennes", "Strasbourg", "Toulouse", "Troyes", "Abha", "Al Ahli", "Al Ettifaq", "Al Faisaly", "Al Fateh", "Al Fayha", "Al Hazem", "Al Hilal", "Al Ittihad", "Al Khaleej", "Al Kholood", "Al Nassr", "Al Qadsiah", "Al Riyadh", "Al Shabab", "Al Taawoun", "Diriyah Club", "Neom", "Atlanta United", "Austin FC", "CF Montréal", "Charlotte FC", "Chicago Fire", "Colorado Rapids", "Columbus Crew", "D.C. United", "FC Cincinnati", "FC Dallas", "Houston Dynamo", "Inter Miami", "LA Galaxy", "Los Angeles FC", "Minnesota United", "Nashville SC", "New England Revolution", "New York City FC", "New York Red Bulls", "Orlando City SC", "Philadelphia Union", "Portland Timbers", "Real Salt Lake", "San Diego FC", "San Jose Earthquakes", "Seattle Sounders", "Sporting Kansas City", "St. Louis City SC", "Toronto FC", "Vancouver Whitecaps", "Athletico Paranaense", "Atlético Mineiro", "Bahia", "Botafogo", "Bragantino", "Chapecoense", "Corinthians", "Coritiba", "Cruzeiro", "Flamengo", "Fluminense", "Grêmio", "Internacional", "Mirassol", "Palmeiras", "Remo", "Santos", "São Paulo", "Vasco da Gama", "Vitória", "Alanyaspor", "Amed", "Başakşehir", "Beşiktaş", "Erzurumspor", "Eyüpspor", "Fenerbahçe", "Galatasaray", "Gaziantep", "Gençlerbirliği", "Göztepe", "Kasımpaşa", "Kocaelispor", "Konyaspor", "Samsunspor", "Trabzonspor", "Çaykur Rizespor", "Çorum", "AEK Athens", "Abha Club", "Ajax", "Al Diriyah", "Benfica", "Boca Juniors", "Borussia Monchengladbach", "Deportivo La Coruna", "Excelsior", "FC Twente", "FC Utrecht", "Feyenoord", "Fortuna Sittard", "Go Ahead Eagles", "Hamburger SV", "Metz", "N.E.C. Nijmegen", "Olympiacos", "PSV Eindhoven", "Panathinaikos", "Porto", "SC Telstar", "Sporting CP", "Willem II", "Braga", "Nacional", "Santa Clara", "AFC Bournemouth", "Deportivo Alaves", "Elche CF", "FC Augsburg", "Getafe CF", "Inter", "Levante UD", "Malaga CF", "PSV", "RC Lens", "Roma", "TSG Hoffenheim", "Valencia CF", "West Ham United", "AZ Alkmaar", "Al Ahly", "Al Shamal", "Club Brugge", "Hellas Verona", "Pisa", "Rosario Central", "LASK", "RSC Anderlecht", "Royal Antwerp FC", "Cercle Brugge", "KAA Gent", "KRC Genk", "Lommel SK", "STVV", "Union Saint-Gilloise", "KVC Westerlo", "Al Sadd", "Pyramids", "Palermo", "Girona", "Al Wasl", "Sint-Truiden", "Aris", "SC Heerenveen", "Sparta Rotterdam", "Zamalek", "Al Ain", "ZED", "Celtic", "Nordsjaelland", "Levadiakos", "Sha Tin"];
/* شعارات غامقة بنحط لها حد أبيض رفيع عشان تبان على الخلفية الغامقة */
const TI_DARK_CLUBS = ["Bournemouth", "Everton", "Nottingham Forest", "Tottenham Hotspur", "Celta Vigo", "Levante", "Borussia Mönchengladbach", "Freiburg", "AC Milan", "Genoa", "Inter Milan", "Juventus", "Lecce", "Sassuolo", "Le Havre", "Le Mans", "Paris FC", "Paris Saint-Germain", "Al Faisaly", "Al Hilal", "Al Kholood", "Al Nassr", "Al Qadsiah", "Austin FC", "CF Montréal", "D.C. United", "FC Dallas", "Houston Dynamo", "Inter Miami", "Los Angeles FC", "Philadelphia Union", "Real Salt Lake", "San Jose Earthquakes", "Athletico Paranaense", "Atlético Mineiro", "Botafogo", "Flamengo", "Remo", "Kasımpaşa", "Çorum", "Braga", "Club Brugge", "Cercle Brugge", "KAA Gent", "Lommel SK", "RSC Anderlecht"];
function tiClubSlug(name) {
  return String(name).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function tiClubAbbr(name) {
  const words = String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
  const raw = words.length > 1 ? words.map(w => w[0]).join("") : (words[0] || "");
  return raw.slice(0, TEAM_ABBR_MAX).toUpperCase();
}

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

/* الهوية: اسم + اختصار + نادي (اختياري). أي بيانات شعار مصمم قديمة (فريم/ألوان/رمز) بتتجاهل */
function sanitizeTeamIdentity(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = normalizeTeamName(raw.name);
  if (name.length < 2) return null;
  return {
    v: 2,
    name,
    abbr: sanitizeTeamAbbr(raw.abbr, name),
    club: TI_CLUBS.includes(raw.club) ? raw.club : ""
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

/* اسم النادي من الاسم المكتوب: فريق اسمه اسم نادي معروف بياخد شعاره من غير ما يختاره تاني */
function tiClubFromName(name) {
  const slug = tiClubSlug(name);
  if (!slug) return "";
  return TI_CLUBS.find(club => tiClubSlug(club) === slug) || "";
}

/* رسم الشعار: شعار النادي لو اختار، وإلا درع محايد بأول حروف الاسم */
function tiCrestSVG(raw, size) {
  const id = { ...raw, name: normalizeTeamName(raw && raw.name) || "فريقي" };
  const px = Number.isSafeInteger(size) && size >= 16 && size <= 512 ? size : 96;
  const club = id.club && TI_CLUBS.includes(id.club) ? id.club : tiClubFromName(id.name);
  if (club) {
    return `<img class="gg-ti-logo${TI_DARK_CLUBS.includes(club) ? " gg-ti-logo-dark" : ""}" src="./assets/clubs/${tiClubSlug(club)}.webp" width="${px}" height="${px}" alt="شعار ${esc(club)}" decoding="async">`;
  }
  const text = tiInitials(id.name);
  const textColor = tiContrastText(TI_NEUTRAL.bg);
  const fontSize = text.length > 1 ? 24 : 30;
  const innerField = 'transform="translate(50 50) scale(0.72) translate(-50 -50)"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${px}" height="${px}" role="img" aria-label="شعار ${esc(id.name)}"><path d="${TI_SHIELD}" fill="${TI_NEUTRAL.frameColor}"/><path d="${TI_SHIELD}" fill="${TI_NEUTRAL.bg}" ${innerField}/><text x="50" y="54" text-anchor="middle" dominant-baseline="central" fill="${textColor}" font-size="${fontSize}" font-weight="900" font-family="Cairo, sans-serif">${esc(text)}</text></svg>`;
}

/* شعار الفريق كـ SVG كامل. size بالبكسل */
function crestSVG(identity, size) {
  const clean = sanitizeTeamIdentity(identity);
  return clean ? tiCrestSVG(clean, size) : "";
}

/* شاشة تسمية الفريق واختيار شعار نادي. returnTo شاشة الرجوع/الاستمرار */
function screenTeamIdentity(returnTo, options) {
  const firstRun = !!(options && options.firstRun);
  const back = typeof returnTo === "function" ? returnTo : screenHome;
  _origPush(screenTeamIdentity);
  const draft = loadTeamIdentity() || { name: "", abbr: "", club: "" };

  const clubRow = TI_CLUBS.map(name =>
    `<button type="button" class="gg-ti-club ${name === draft.club ? "selected" : ""}" data-ti-club="${esc(name)}" data-ti-key="${esc(tiClubSlug(name))}"
      aria-label="${esc(name)}" title="${esc(name)}"><img src="./assets/clubs/${tiClubSlug(name)}.webp" alt="" width="40" height="40" loading="lazy" decoding="async" class="${TI_DARK_CLUBS.includes(name) ? "gg-ti-logo-dark" : ""}"></button>`).join("");

  app.innerHTML = `
  <div class="hdr"><div class="l"><span class="pos">هوية فريقك</span></div>
  <button class="btn g sm" id="ti-back">رجوع</button></div>
  <div class="gg-ti-preview" id="ti-preview"></div>
  <div class="gg-ti-field">
    <label class="gg-ti-label" for="ti-name">اسم الفريق</label>
    <input class="gg-ti-input" id="ti-name" type="text" maxlength="${TEAM_NAME_MAX}" dir="rtl"
      placeholder="Barcelona" value="${esc(draft.name)}" autocomplete="off">
  </div>
  <div class="gg-ti-field">
    <label class="gg-ti-label" for="ti-abbr">اختصار الفريق (${TEAM_ABBR_MAX} حروف)</label>
    <input class="gg-ti-input gg-ti-abbr" id="ti-abbr" type="text" maxlength="${TEAM_ABBR_MAX}" dir="ltr"
      placeholder="FCB" value="${esc(draft.abbr || (draft.name ? tiAbbrFromName(draft.name) : ""))}" autocomplete="off" autocapitalize="characters" spellcheck="false">
  </div>
  <div class="gg-ti-field">
    <label class="gg-ti-label" for="ti-club-search">شعار الفريق · اختار نادي (بيملّي الاسم وتقدر تعدّله)</label>
    <input class="gg-ti-input" id="ti-club-search" type="search" dir="ltr" placeholder="ابحث: Real, Arsenal, Al..." autocomplete="off" spellcheck="false">
    <div class="gg-ti-clubs" id="ti-clubs">${clubRow}</div>
  </div>
  <button class="btn w mt" id="ti-save">${firstRun ? "حفظ وبدء اختيار الفريق" : "حفظ هوية الفريق"}</button>
  ${firstRun ? `<button class="btn g w mt" id="ti-skip">تخطي دلوقتي</button>` : ""}`;

  const preview = () => {
    const box = $("ti-preview");
    const identity = sanitizeTeamIdentity(draft);
    box.innerHTML = identity
      ? `${crestSVG(identity, 120)}<b class="gg-ti-preview-name">${esc(identity.name)}</b><span class="gg-ti-preview-abbr" dir="ltr">${esc(identity.abbr)}</span>`
      : (normalizeTeamName(draft.name) ? `<div class="gg-ti-preview-empty">الاسم لسه قصير</div>` : "");
  };
  preview();

  /* الرجوع بيرجع للصفحة اللي فتحت الشاشة دي، وأول مرة (مفيش صفحة قبلها) للرئيسية */
  $("ti-back").onclick = function () { return navBack(firstRun ? screenHome : back); };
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
  $("ti-club-search").addEventListener("input", event => {
    const q = tiClubSlug(event.target.value);
    $("ti-clubs").querySelectorAll("[data-ti-club]").forEach(b => { b.hidden = !!q && !b.dataset.tiKey.includes(q); });
  });
  $("ti-clubs").querySelectorAll("[data-ti-club]").forEach(button => button.onclick = () => {
    const club = button.dataset.tiClub;
    draft.club = club;
    /* اسم النادي بيتحط في خانة الاسم، وتقدر تكتب فوقه */
    draft.name = normalizeTeamName(club);
    $("ti-name").value = draft.name;
    const abbrInput = $("ti-abbr");
    if (abbrInput && !abbrInput.dataset.touched) { abbrInput.value = tiClubAbbr(club); draft.abbr = abbrInput.value; }
    $("ti-clubs").querySelectorAll("[data-ti-club]").forEach(b => b.classList.toggle("selected", b === button));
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
.gg-ti-preview:empty{display:none}
.gg-ti-preview-empty{color:#9fb3a8;font-size:14px;padding:12px 0;text-align:center}
#app .note:empty{display:none}
.gg-ti-preview-abbr{display:inline-block;direction:ltr;font:900 12px Cairo,sans-serif;letter-spacing:1px;color:#04130b;background:#2fbf71;border-radius:8px;padding:2px 8px}
.gg-ti-input.gg-ti-abbr{text-align:center;letter-spacing:3px;font-weight:900;text-transform:uppercase}
.gg-ti-field{margin-top:14px}
.gg-ti-label{display:block;font-size:13px;color:#9fb3a8;margin-bottom:6px}
.gg-ti-input{width:100%;box-sizing:border-box;background:#0f3a26;border:1px solid #2fbf71;border-radius:12px;color:#fff;padding:10px 12px;font:600 16px Cairo,sans-serif}
.gg-ti-input:focus{outline:2px solid #2fbf71}
.gg-ti-chip{display:flex;align-items:center;gap:6px;background:rgba(15,58,38,.85);border:1px solid #2fbf71;border-radius:999px;padding:3px 10px 3px 6px;color:#fff;font:600 13px Cairo,sans-serif;cursor:pointer;max-width:44%}
.gg-ti-chip svg,.gg-ti-chip img{display:block;flex:none}
.gg-ti-logo{display:block;object-fit:contain}
.gg-ti-logo-dark{filter:drop-shadow(0 0 .6px #fff) drop-shadow(0 0 .6px #fff)}
.gg-ti-clubs{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;max-height:210px;overflow-y:auto;margin-top:8px;padding:2px;-webkit-overflow-scrolling:touch}
.gg-ti-club{background:#0f3a26;border:2px solid #1d5c3c;border-radius:10px;padding:4px;cursor:pointer;line-height:0;display:flex;justify-content:center}
.gg-ti-club[hidden]{display:none!important}
.gg-ti-club.selected{border-color:#2fbf71}
.gg-ti-club img{object-fit:contain}
.gg-ti-chip-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gg-ti-home-crest{display:inline-flex;flex:none}
.gg-ti-home-crest svg,.gg-ti-home-crest img{display:block}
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
