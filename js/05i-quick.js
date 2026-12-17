/* ================= «مباراة سريعة» · 05i-quick.js ================= */
/* مباراة واحدة بتشكيلتك: أوفلاين ضد الكمبيوتر، أو أونلاين ضد خصم عشوائي.
   مفيش محرك جديد هنا: الشاشة بتنادي startClubMatch (في 05e-events.js) اللي بيبني
   الماتش من تشكيلتك ومدربك وخطتك، وبيكمّل في endGame و08-simulation.js — نفس ماتش
   «مباريات تشكيلتي» القديم. مش بتلمس الديفيجن (05b-league.js) ولا الأصدقاء
   (05h-friends.js) ولا وضع المدرب (06b-coach.js)، ومفيش أي تغيير في الكروت.
   التحميل: "js/05i-quick.js" في قائمة السكريبتات في index.html بعد 05h-friends.js. */
(function () {
  "use strict";

  const STYLE_ID = "ggq-style";

  /* رسمتين 3D على نفس روح كروت شاشة «اختار طريقة اللعب»: تدرّجات ولمعة وظل */
  const ART = {
    cpu: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="qcBody" x1=".2" y1="0" x2=".8" y2="1">
            <stop offset="0%" stop-color="#f4fffa"/><stop offset="42%" stop-color="#a9f3cd"/><stop offset="100%" stop-color="#2b7a58"/>
          </linearGradient>
          <linearGradient id="qcFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0f3b28"/><stop offset="100%" stop-color="#04170e"/>
          </linearGradient>
          <linearGradient id="qcEye" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#b6ffe0"/><stop offset="100%" stop-color="#18c07a"/>
          </linearGradient>
          <filter id="qcGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
        </defs>
        <ellipse cx="60" cy="110" rx="27" ry="5" fill="#000" opacity=".38" filter="url(#qcGlow)"/>
        <path d="M60 20 v8" stroke="#c8ffe4" stroke-width="5" stroke-linecap="round"/>
        <circle cx="60" cy="15" r="6" fill="url(#qcEye)"/>
        <rect x="16" y="52" width="9" height="20" rx="4.5" fill="#7cffc4"/>
        <rect x="95" y="52" width="9" height="20" rx="4.5" fill="#7cffc4"/>
        <rect x="20" y="28" width="80" height="68" rx="22" fill="url(#qcBody)" stroke="#04301f" stroke-width="3"/>
        <rect x="29" y="38" width="62" height="42" rx="15" fill="url(#qcFace)"/>
        <circle cx="46" cy="59" r="7.4" fill="url(#qcEye)"/>
        <circle cx="74" cy="59" r="7.4" fill="url(#qcEye)"/>
        <path d="M50 71 h20" stroke="#8dffcb" stroke-width="4" stroke-linecap="round" opacity=".85"/>
        <ellipse cx="41" cy="38" rx="14" ry="6" fill="#fff" opacity=".38" transform="rotate(-18 41 38)"/>
      </svg>`,
    online: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <radialGradient id="qoBall" cx="36%" cy="28%" r="74%">
            <stop offset="0%" stop-color="#f4fffa"/><stop offset="42%" stop-color="#6fdcab"/><stop offset="100%" stop-color="#0a5438"/>
          </radialGradient>
          <linearGradient id="qoRing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fffbe8"/><stop offset="46%" stop-color="#ffd873"/><stop offset="100%" stop-color="#a9701a"/>
          </linearGradient>
          <filter id="qoGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.4"/></filter>
        </defs>
        <circle cx="60" cy="58" r="42" fill="#7cffc4" opacity=".16" filter="url(#qoGlow)"/>
        <ellipse cx="60" cy="110" rx="26" ry="5" fill="#000" opacity=".34" filter="url(#qoGlow)"/>
        <circle cx="60" cy="56" r="33" fill="url(#qoBall)" stroke="#04301f" stroke-width="3"/>
        <g fill="none" stroke="#eafff5" stroke-opacity=".72" stroke-width="2.4">
          <path d="M27 56 h66"/>
          <ellipse cx="60" cy="56" rx="33" ry="13"/>
          <ellipse cx="60" cy="56" rx="14" ry="33"/>
        </g>
        <ellipse cx="60" cy="56" rx="45" ry="15" fill="none" stroke="url(#qoRing)" stroke-width="6" transform="rotate(-18 60 56)"/>
        <ellipse cx="45" cy="38" rx="12" ry="5.4" fill="#fff" opacity=".5" transform="rotate(-28 45 38)"/>
      </svg>`
  };

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = [
      ".ggq{flex:1;display:flex;flex-direction:column;justify-content:space-between;gap:14px;padding:2px 0 6px}",
      "#app:has(> .ggq){display:flex;flex-direction:column;min-height:100dvh}",
      ".ggq.levels{justify-content:flex-start;gap:12px}",
      ".ggq-mid{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:12px}",
      ".ggq-hero{display:grid;place-items:center;padding:4px 0 2px}",
      ".ggq-hero svg{width:122px;height:122px;display:block;filter:drop-shadow(0 16px 22px rgba(0,0,0,.5))}",
      /* هيدر: نفس عنوان باقي الشاشات + زرار رجوع 3D */
      ".ggq-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 2px}",
      ".ggq-head h1{margin:0;font-size:21px;font-weight:900;letter-spacing:-.2px;color:#fff;text-shadow:0 2px 0 rgba(3,50,32,.45),0 6px 16px rgba(0,0,0,.32)}",
      ".ggq-back{flex:0 0 auto;padding:8px 16px;border-radius:999px;border:2px solid #04301f;background:linear-gradient(180deg,#a9ffd4,#2ee08a 55%,#0f9c63);color:#04301f;font:inherit;font-size:12.5px;font-weight:900;cursor:pointer;box-shadow:0 4px 0 #04301f,inset 0 2px 0 rgba(255,255,255,.6);transition:transform .08s,box-shadow .08s}",
      ".ggq-back:active{transform:translateY(3px);box-shadow:0 1px 0 #04301f,inset 0 2px 0 rgba(255,255,255,.5)}",
      /* كارت الفريق: بلاكة 3D لامعة */
      ".ggq-club{position:relative;display:flex;align-items:center;gap:14px;min-height:150px;padding:18px 16px;border-radius:28px;overflow:hidden;border:3px solid #04301f;",
      "background:linear-gradient(180deg,#7cf6b7 0%,#33d98c 24%,#14ab6d 54%,#077a4c 100%);",
      "box-shadow:inset 0 4px 0 rgba(255,255,255,.55),inset 0 -14px 0 rgba(0,0,0,.13),0 8px 0 #04281a,0 18px 26px -10px rgba(0,0,0,.5)}",
      ".ggq-club::before{content:\"\";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.32),transparent 38%);pointer-events:none}",
      ".ggq-club::after{content:\"\";position:absolute;top:-42%;left:-18%;width:50%;height:176%;transform:rotate(14deg);filter:blur(6px);background:linear-gradient(90deg,transparent,rgba(255,255,255,.34),transparent);pointer-events:none}",
      ".ggq-crest{position:relative;flex:0 0 auto;width:78px;height:78px;border-radius:22px;display:grid;place-items:center;",
      "background:radial-gradient(circle at 50% 26%,#fffbe8,#f7cf63 54%,#b87c1d);border:3px solid #4a3006;box-shadow:0 6px 0 #4a3006,inset 0 3px 0 rgba(255,255,255,.72)}",
      ".ggq-crest svg{width:52px;height:52px;display:block}",
      ".ggq-copy{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;gap:7px}",
      ".ggq-copy b{font-size:21px;font-weight:900;line-height:1.15;color:#fff;-webkit-text-stroke:.4px rgba(3,48,31,.4);text-shadow:0 2px 0 rgba(3,48,31,.6),0 5px 12px rgba(0,0,0,.32);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".ggq-chips{display:flex;flex-wrap:wrap;gap:6px}",
      ".ggq-chip{padding:4px 10px;border-radius:999px;background:rgba(3,42,25,.34);border:1px solid rgba(233,255,245,.45);color:#f2fff9;font-size:11px;font-weight:900;line-height:1.3;white-space:nowrap;box-shadow:inset 0 1px 0 rgba(255,255,255,.28)}",
      ".ggq-ovr{position:relative;flex:0 0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-width:64px;padding:8px 10px;border-radius:20px;",
      "background:linear-gradient(180deg,#fffaf0,#f7cf63 58%,#d59a22);border:2px solid #6b4a0e;box-shadow:0 5px 0 #6b4a0e,inset 0 2px 0 rgba(255,255,255,.75)}",
      ".ggq-ovr b{font-size:26px;font-weight:900;line-height:1;color:#3a2603}",
      ".ggq-ovr span{font-size:9px;font-weight:900;letter-spacing:.6px;color:#5c3b06}",
      /* اختيارين 3D جنب بعض */
      ".ggq-pick{height:clamp(286px,40dvh,346px);display:grid;grid-template-columns:1fr 1fr;gap:13px;direction:rtl}",
      ".ggq-opt{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:18px 10px 20px;border-radius:26px;overflow:hidden;cursor:pointer;border:3px solid #04301f;",
      "background:linear-gradient(180deg,#7cf6b7 0%,#33d98c 22%,#14ab6d 52%,#077a4c 100%);",
      "box-shadow:inset 0 4px 0 rgba(255,255,255,.55),inset 0 -14px 0 rgba(0,0,0,.13),0 9px 0 #04281a,0 20px 26px -10px rgba(0,0,0,.5);",
      "transition:transform .08s,box-shadow .08s,filter .12s;-webkit-tap-highlight-color:transparent}",
      ".ggq-opt::before{content:\"\";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.3),transparent 36%);pointer-events:none}",
      ".ggq-opt::after{content:\"\";position:absolute;top:-42%;left:-18%;width:54%;height:176%;transform:rotate(14deg);filter:blur(6px);background:linear-gradient(90deg,transparent,rgba(255,255,255,.32),transparent);pointer-events:none}",
      ".ggq-opt.gold{border-color:#4a3006;background:linear-gradient(180deg,#ffeeb8 0%,#f6c65a 26%,#cf8f26 56%,#7d4c07 100%);box-shadow:inset 0 4px 0 rgba(255,255,255,.6),inset 0 -14px 0 rgba(0,0,0,.14),0 9px 0 #4a3006,0 20px 26px -10px rgba(0,0,0,.5)}",
      ".ggq-opt:active{transform:translateY(6px);box-shadow:inset 0 4px 0 rgba(255,255,255,.45),inset 0 -8px 0 rgba(0,0,0,.16),0 3px 0 #04281a}",
      ".ggq-opt.gold:active{box-shadow:inset 0 4px 0 rgba(255,255,255,.5),inset 0 -8px 0 rgba(0,0,0,.18),0 3px 0 #4a3006}",
      ".ggq-opt:focus-visible{outline:3px solid #eafff5;outline-offset:3px}",
      ".ggq-opt[disabled]{opacity:.55;filter:grayscale(.25);cursor:not-allowed;transform:none}",
      ".ggq-art{position:relative;flex:1 1 auto;display:grid;place-items:center;width:100%;min-height:0;padding:4px 0 6px;border-radius:50%;background:radial-gradient(circle at 50% 52%,rgba(2,24,15,.42),rgba(2,24,15,.12) 56%,rgba(2,24,15,0) 76%);filter:drop-shadow(0 16px 22px rgba(0,0,0,.5))}",
      ".ggq-art svg{width:100%;max-width:150px;height:auto;aspect-ratio:1;display:block}",
      ".ggq-opt b{position:relative;font-size:17px;font-weight:900;letter-spacing:-.2px;color:#fff;-webkit-text-stroke:.4px rgba(3,48,31,.4);text-shadow:0 2px 0 rgba(3,48,31,.6),0 5px 12px rgba(0,0,0,.32);text-align:center}",
      ".ggq-opt small{position:relative;font-size:11.5px;font-weight:800;color:#f2fff9;text-shadow:0 1px 3px rgba(3,48,31,.5);text-align:center;line-height:1.4}",
      ".ggq-opt.gold b{-webkit-text-stroke:.5px rgba(92,56,6,.45);text-shadow:0 2px 0 rgba(92,56,6,.85),0 5px 12px rgba(0,0,0,.35)}",
      ".ggq-opt.gold small{color:#fff8e4;text-shadow:0 1px 3px rgba(92,56,6,.6)}",
      ".ggq-note{text-align:center;font-size:12px;font-weight:800;color:#cfeee0;line-height:1.7;text-shadow:0 1px 6px rgba(0,0,0,.5)}",
      /* شاشة المستوى: نفس الكروت 3D بالطول */
      ".ggq-levels{display:flex;flex-direction:column;gap:12px}",
      ".ggq-level{position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:92px;padding:16px 18px;border-radius:22px;cursor:pointer;overflow:hidden;border:3px solid #04301f;text-align:right;",
      "background:linear-gradient(180deg,#7cf6b7 0%,#33d98c 26%,#14ab6d 58%,#077a4c 100%);",
      "box-shadow:inset 0 4px 0 rgba(255,255,255,.55),inset 0 -12px 0 rgba(0,0,0,.13),0 7px 0 #04281a,0 16px 22px -10px rgba(0,0,0,.45);transition:transform .08s,box-shadow .08s}",
      ".ggq-level::before{content:\"\";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.3),transparent 40%);pointer-events:none}",
      ".ggq-level:active{transform:translateY(5px);box-shadow:inset 0 4px 0 rgba(255,255,255,.45),inset 0 -8px 0 rgba(0,0,0,.16),0 2px 0 #04281a}",
      ".ggq-level:focus-visible{outline:3px solid #eafff5;outline-offset:3px}",
      ".ggq-level b{position:relative;font-size:18px;font-weight:900;color:#fff;-webkit-text-stroke:.4px rgba(3,48,31,.4);text-shadow:0 2px 0 rgba(3,48,31,.6),0 5px 12px rgba(0,0,0,.3)}",
      ".ggq-level small{position:relative;display:block;margin-top:4px;font-size:11.5px;font-weight:800;color:#f2fff9;text-shadow:0 1px 3px rgba(3,48,31,.5)}",
      ".ggq-stars{position:relative;display:flex;gap:4px;flex:0 0 auto}",
      ".ggq-stars i{width:14px;height:14px;display:block;background:linear-gradient(180deg,#fffbe8,#ffd873 55%,#c98d1e);clip-path:polygon(50% 0%,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%);filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}",
      ".ggq-stars i.off{background:rgba(3,42,25,.35);filter:none}",
      "@media (max-height:700px){",
      ".ggq{gap:10px}",
      ".ggq-club{min-height:112px;padding:12px 14px;border-radius:22px}",
      ".ggq-crest{width:58px;height:58px;border-radius:17px}.ggq-crest svg{width:38px;height:38px}",
      ".ggq-copy b{font-size:18px}.ggq-ovr b{font-size:21px}.ggq-ovr{min-width:56px;padding:6px 8px}",
      ".ggq-pick{height:clamp(230px,38dvh,300px)}",
      ".ggq-opt{padding:12px 8px 14px}.ggq-art svg{max-width:104px}",
      "}"
    ].join("\n");
    document.head.appendChild(st);
  }

  function myTeam() {
    const club = (typeof guestProgress !== "undefined" && guestProgress) ? guestProgress.club : null;
    const identity = (window.GGTeamIdentity && window.GGTeamIdentity.load) ? window.GGTeamIdentity.load() : null;
    let formation = "";
    try {
      if (club && typeof formationById === "function") formation = formationById(club.formation).id;
    } catch (e) { formation = ""; }
    return {
      club,
      identity,
      name: (identity && identity.name) || "فريقي",
      formation,
      coach: (club && club.coach) || "",
      ovr: clubRating(club)
    };
  }

  /* نفس حساب تقييم الفريق اللي شاشة الماتش بتعرضه (endGame) */
  function clubRating(club) {
    try {
      if (!club || !Array.isArray(club.starters)) return null;
      const team = club.starters.map(ref => (typeof findPlayer === "function" ? findPlayer(ref) : null)).filter(Boolean);
      if (!team.length) return null;
      const base = (typeof lineupBaseRating === "function") ? lineupBaseRating(team, club.formation) : null;
      const coach = (typeof COACHES !== "undefined" && Array.isArray(COACHES)) ? COACHES.find(item => item.n === club.coach) : null;
      const avg = base === null || base === undefined
        ? Math.round(team.reduce((sum, player) => sum + player.r, 0) / team.length)
        : (typeof coachAdjustedPower === "function" ? coachAdjustedPower(base, coach) : base);
      return Number.isFinite(avg) ? Math.round(avg) : null;
    } catch (e) { return null; }
  }

  function clubCardHTML(team) {
    const crest = (team.identity && window.GGTeamIdentity && window.GGTeamIdentity.crestSVG)
      ? window.GGTeamIdentity.crestSVG(team.identity, 52)
      : '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="#0d3a28" opacity=".9"/><path d="M24 13.6 l8.4 6.2 -3.2 9.6 h-10.4 l-3.2 -9.6 z" fill="#ffd873"/><g stroke="#ffd873" stroke-width="2.6" stroke-linecap="round" fill="none"><path d="M11.6 19.6 l7.2 4.6"/><path d="M36.4 19.6 l-7.2 4.6"/><path d="M17.8 38.4 l3.4 -7.2"/><path d="M30.2 38.4 l-3.4 -7.2"/></g></svg>';
    const chips = team.club
      ? [team.formation, team.coach].filter(Boolean).map(txt => '<span class="ggq-chip">' + esc(txt) + '</span>').join("")
      : '<span class="ggq-chip">لسه مفيش تشكيلة</span>';
    const ovr = team.ovr === null ? "" : '<span class="ggq-ovr"><b>' + team.ovr + '</b><span>OVR</span></span>';
    return '<div class="ggq-club">' +
      '<span class="ggq-crest">' + crest + '</span>' +
      '<span class="ggq-copy"><b>' + esc(team.name) + '</b><span class="ggq-chips">' + chips + '</span></span>' +
      ovr +
      '</div>';
  }

  function screenQuickMatch() {
    gameLive = false;
    cancelGameTimers();
    killNet();
    _origPush(screenQuickMatch);
    injectStyle();
    app.innerHTML = `
  <main class="ggq">
    <header class="ggq-head"><h1>مباراة سريعة</h1><button class="ggq-back" id="bk" type="button">رجوع</button></header>
    ${clubCardHTML(myTeam())}
    <div class="ggq-pick">
      <button class="ggq-opt" id="qOff" type="button">
        <span class="ggq-art">${ART.cpu}</span>
        <b>ضد الكمبيوتر</b><small>اختار المستوى</small>
      </button>
      <button class="ggq-opt gold" id="qOn" type="button">
        <span class="ggq-art">${ART.online}</span>
        <b>أونلاين</b><small>خصم عشوائي</small>
      </button>
    </div>
    <div class="ggq-note">بتشكيلتك وخطتك · مش بيتحسب في الديفيجن</div>
  </main>`;
    $("bk").onclick = () => navBack(screenModes);
    $("qOff").onclick = () => { if (getClubMatchSetup()) screenQuickDifficulty(); };
    $("qOn").onclick = () => {
      if (!getClubMatchSetup()) return;
      if (typeof Peer === "undefined") return toast("مكتبة الاتصال لسه بتحمّل، جرّب تاني");
      hostRoom("lobby", true, "club");
    };
  }

  function screenQuickDifficulty() {
    _origPush(screenQuickDifficulty);
    injectStyle();
    const levels = (typeof COMPUTER_DIFFICULTIES !== "undefined" && Array.isArray(COMPUTER_DIFFICULTIES))
      ? COMPUTER_DIFFICULTIES
      : [];
    app.innerHTML = `
  <main class="ggq levels">
    <header class="ggq-head"><h1>مستوى الكمبيوتر</h1><button class="ggq-back" id="bk" type="button">رجوع</button></header>
    <div class="ggq-mid">
      <div class="ggq-hero">${ART.cpu}</div>
      <div class="ggq-levels">
        ${levels.map((level, index) => `<button class="ggq-level" type="button" data-ggq-level="${esc(level.id)}">
          <span><b>${esc(level.name)}</b><small>تقييم اللاعبين <span dir="ltr">${level.min}–${level.max}</span></small></span>
          <span class="ggq-stars" aria-hidden="true">${[0, 1, 2].map(step => `<i class="${step <= index ? "" : "off"}"></i>`).join("")}</span>
        </button>`).join("")}
      </div>
    </div>
    <div class="ggq-note">نفس تشكيلتك في كل المستويات</div>
  </main>`;
    $("bk").onclick = () => navBack(screenQuickMatch);
    app.querySelectorAll("[data-ggq-level]").forEach(button => {
      button.onclick = () => startClubMatch("ai", button.dataset.ggqLevel);
    });
  }

  window.ggQuick = { open: screenQuickMatch, difficulty: screenQuickDifficulty };
})();
