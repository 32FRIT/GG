/* ================= شاشة "ابدأ اللعب" — كل أوضاع اللعب ================= */
/* ملف مستقل بيملك شاشة اختيار طريقة اللعب بس (الأوضاع نفسها في ملفاتها):
   مباريات تشكيلتي · وضع المدرب · دريفت الكروت · الأحداث والبطولات.
   الاسم العام screenModes() لسه شغال زي ما هو لأن ملفات تانية بتناديه،
   والوحدة نفسها متاحة كـ window.GGGames. */
    /* ---------- رسومات الشاشة (SVG متجهة، مرسومة هنا — مفيش صور خارجية) ---------- */
    const PM_ART = {
      /* استاد 3D: منصة لامعة + بولة بمدرجات + ملعب أخضر + كشافات */
      stadium: `<svg viewBox="0 0 200 168" aria-hidden="true">
        <defs>
          <linearGradient id="pmRim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#e8f7f0"/><stop offset="30%" stop-color="#93aa9f"/><stop offset="70%" stop-color="#3c4f46"/><stop offset="100%" stop-color="#131f1a"/>
          </linearGradient>
          <linearGradient id="pmTier" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#5d7a6c"/><stop offset="100%" stop-color="#1b2a23"/>
          </linearGradient>
          <linearGradient id="pmPitch" x1=".15" y1="0" x2=".85" y2="1">
            <stop offset="0%" stop-color="#9affd0"/><stop offset="45%" stop-color="#2fd98a"/><stop offset="100%" stop-color="#0a5f3c"/>
          </linearGradient>
          <linearGradient id="pmBase" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2a3a32"/><stop offset="100%" stop-color="#070d0a"/>
          </linearGradient>
          <linearGradient id="pmSheen" x1=".1" y1="0" x2=".7" y2="1">
            <stop offset="0%" stop-color="#fff" stop-opacity=".55"/><stop offset="60%" stop-color="#fff" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="pmLamp" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#dcffee" stop-opacity=".85"/><stop offset="100%" stop-color="#dcffee" stop-opacity="0"/>
          </radialGradient>
          <filter id="pmSoft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.4"/></filter>
        </defs>
        <ellipse cx="100" cy="140" rx="66" ry="10" fill="#000" opacity=".5" filter="url(#pmSoft)"/>
        <path d="M64 132 h72 a10 10 0 0 1 0 16 h-72 a10 10 0 0 1 0 -16 z" fill="url(#pmBase)"/>
        <ellipse cx="100" cy="132" rx="36" ry="8" fill="#3b4f45" opacity=".9"/>
        <ellipse cx="100" cy="100" rx="86" ry="46" fill="url(#pmRim)"/>
        <ellipse cx="100" cy="96" rx="78" ry="41" fill="url(#pmTier)"/>
        <ellipse cx="100" cy="92" rx="67" ry="33" fill="#0e1813"/>
        <ellipse cx="100" cy="92" rx="59" ry="27" fill="url(#pmPitch)"/>
        <path d="M41 92 a59 27 0 0 0 118 0" fill="#03271a" opacity=".18"/>
        <g stroke="#f4fffa" stroke-opacity=".92" fill="none" stroke-width="1.5">
          <ellipse cx="100" cy="92" rx="59" ry="27"/>
          <path d="M100 65 L100 119"/>
          <ellipse cx="100" cy="92" rx="11" ry="5"/>
          <path d="M52 78 C60 72 70 68 78 66"/>
          <path d="M52 106 C60 112 70 116 78 118"/>
          <path d="M148 78 C140 72 130 68 122 66"/>
          <path d="M148 106 C140 112 130 116 122 118"/>
        </g>
        <path d="M14 96 a86 46 0 0 1 172 0" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.6"/>
        <g fill="#eafff5" opacity=".9">
          <circle cx="80" cy="82" r="1.7"/><circle cx="92" cy="102" r="1.7"/><circle cx="118" cy="80" r="1.7"/><circle cx="126" cy="100" r="1.7"/>
        </g>
        <ellipse cx="74" cy="74" rx="42" ry="17" fill="url(#pmSheen)" opacity=".4"/>
        <g>
          <rect x="30" y="54" width="3.4" height="30" rx="1.7" fill="#243029"/>
          <rect x="166" y="54" width="3.4" height="30" rx="1.7" fill="#243029"/>
          <circle cx="31.7" cy="52" r="13" fill="url(#pmLamp)" opacity=".75"/>
          <circle cx="167.7" cy="52" r="13" fill="url(#pmLamp)" opacity=".75"/>
          <rect x="24.5" y="47" width="14.4" height="6.4" rx="2.6" fill="#f7fffb"/>
          <rect x="161" y="47" width="14.4" height="6.4" rx="2.6" fill="#f7fffb"/>
        </g>
      </svg>`,
      /* لوحة تكتيك لامعة: هدف وسهم ونقاط */
      tactics: `<svg viewBox="0 0 132 132" aria-hidden="true">
        <defs>
          <linearGradient id="pmBoard" x1=".1" y1="0" x2=".9" y2="1">
            <stop offset="0%" stop-color="#2f7d59"/><stop offset="45%" stop-color="#15503a"/><stop offset="100%" stop-color="#082018"/>
          </linearGradient>
          <linearGradient id="pmBoardEdge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#a9ffd4" stop-opacity=".95"/><stop offset="55%" stop-color="#2ee08a" stop-opacity=".55"/><stop offset="100%" stop-color="#0d6b46" stop-opacity=".85"/>
          </linearGradient>
          <linearGradient id="pmMint" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#e6fff2"/><stop offset="100%" stop-color="#2ee08a"/>
          </linearGradient>
          <linearGradient id="pmSheen2" x1="0" y1="0" x2=".6" y2="1">
            <stop offset="0%" stop-color="#fff" stop-opacity=".4"/><stop offset="55%" stop-color="#fff" stop-opacity="0"/>
          </linearGradient>
          <filter id="pmGlow2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>
        </defs>
        <ellipse cx="66" cy="118" rx="42" ry="8" fill="#000" opacity=".45" filter="url(#pmGlow2)"/>
        <rect x="12" y="12" width="108" height="104" rx="20" fill="url(#pmBoard)"/>
        <rect x="12" y="12" width="108" height="104" rx="20" fill="none" stroke="url(#pmBoardEdge)" stroke-width="2.4"/>
        <rect x="15" y="15" width="102" height="98" rx="17" fill="url(#pmSheen2)"/>
        <g stroke="#c8ffe4" stroke-opacity=".3" stroke-width="1.4" fill="none">
          <rect x="26" y="28" width="80" height="72" rx="8"/>
          <path d="M26 64 H106"/><circle cx="66" cy="64" r="13"/>
        </g>
        <g stroke="#2ee08a" stroke-width="3.4" stroke-linecap="round" opacity=".55" filter="url(#pmGlow2)">
          <path d="M44 44 L56 88"/><path d="M56 88 L78 92"/>
        </g>
        <g stroke="url(#pmMint)" stroke-width="2.6" stroke-linecap="round">
          <path d="M44 44 L56 88"/><path d="M56 88 L78 92"/>
        </g>
        <g fill="#f2fff8">
          <circle cx="44" cy="44" r="4.4"/><circle cx="56" cy="88" r="4.4"/><circle cx="78" cy="92" r="4.4"/>
        </g>
        <g>
          <circle cx="88" cy="42" r="19" fill="#2ee08a" opacity=".18" filter="url(#pmGlow2)"/>
          <circle cx="88" cy="42" r="16" fill="none" stroke="url(#pmMint)" stroke-width="2.6"/>
          <circle cx="88" cy="42" r="9" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2.2"/>
          <circle cx="88" cy="42" r="3.6" fill="#ff8f70"/>
          <path d="M88 42 L70 60" stroke="#ff8f70" stroke-width="3" stroke-linecap="round"/>
          <path d="M70 60 l7.6 -1.8 l-1.8 7.6" fill="none" stroke="#ff8f70" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <g stroke="#ff8f70" stroke-width="3" stroke-linecap="round" opacity=".95">
          <path d="M34 100 l9 9"/><path d="M43 100 l-9 9"/>
        </g>
        <path d="M18 104 C30 66 66 20 114 20" stroke="#fff" stroke-opacity=".16" stroke-width="6" fill="none" stroke-linecap="round"/>
      </svg>`,
      /* كروت لامعة متداخلة */
      cards: `<svg viewBox="0 0 132 132" aria-hidden="true">
        <defs>
          <linearGradient id="pmCardA" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#9fe9c6"/><stop offset="100%" stop-color="#1d5c42"/></linearGradient>
          <linearGradient id="pmCardB" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f2fff8"/><stop offset="100%" stop-color="#5f7f72"/></linearGradient>
          <linearGradient id="pmCardC" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#26553d"/><stop offset="55%" stop-color="#0d2c1f"/><stop offset="100%" stop-color="#061410"/></linearGradient>
          <linearGradient id="pmCardEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#eafff5"/><stop offset="55%" stop-color="#5cf0a8"/><stop offset="100%" stop-color="#128a58"/></linearGradient>
          <linearGradient id="pmSheen3" x1="0" y1="0" x2=".4" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".38"/><stop offset="70%" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <filter id="pmGlow3" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="4"/></filter>
        </defs>
        <ellipse cx="66" cy="70" rx="44" ry="40" fill="#2ee08a" opacity=".16" filter="url(#pmGlow3)"/>
        <ellipse cx="66" cy="118" rx="36" ry="6" fill="#000" opacity=".38" filter="url(#pmGlow3)"/>
        <g transform="rotate(-17 66 70)">
          <rect x="25" y="24" width="47" height="69" rx="11" fill="url(#pmCardB)" opacity=".55"/>
          <rect x="25" y="24" width="47" height="69" rx="11" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/>
        </g>
        <g transform="rotate(15 66 70)">
          <rect x="61" y="24" width="47" height="69" rx="11" fill="url(#pmCardA)" opacity=".6"/>
          <rect x="61" y="24" width="47" height="69" rx="11" fill="none" stroke="#c8ffe4" stroke-opacity=".5" stroke-width="1.2"/>
        </g>
        <g>
          <rect x="43" y="20" width="50" height="74" rx="12" fill="url(#pmCardC)"/>
          <rect x="43" y="20" width="50" height="74" rx="12" fill="none" stroke="url(#pmCardEdge)" stroke-width="2.2"/>
          <rect x="46" y="23" width="44" height="68" rx="10" fill="url(#pmSheen3)"/>
          <path d="M68 33 l12.5 5.6 v11.4 c0 9.8 -6.9 16.4 -12.5 19.8 c-5.6 -3.4 -12.5 -10 -12.5 -19.8 v-11.4 z" fill="#2ee08a" opacity=".2" stroke="#d9ffec" stroke-width="1.5"/>
          <path d="M68 40 l7.2 3.2 v6.6 c0 5.8 -4 9.7 -7.2 11.8 c-3.2 -2.1 -7.2 -6 -7.2 -11.8 v-6.6 z" fill="#eafff5"/>
          <rect x="53" y="80" width="30" height="4.6" rx="2.3" fill="#c8ffe4" opacity=".5"/>
          <rect x="59" y="88" width="18" height="2.8" rx="1.4" fill="#c8ffe4" opacity=".32"/>
        </g>
      </svg>`,
      /* كرة بشرارة: مباراة واحدة وسريعة */
      quick: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <radialGradient id="pqGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#8dffcb" stop-opacity=".5"/><stop offset="100%" stop-color="#8dffcb" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="pqBall" x1=".18" y1="0" x2=".82" y2="1">
            <stop offset="0%" stop-color="#ffffff"/><stop offset="42%" stop-color="#c8f7e0"/><stop offset="100%" stop-color="#4f7f69"/>
          </linearGradient>
          <linearGradient id="pqBolt" x1=".1" y1="0" x2=".9" y2="1">
            <stop offset="0%" stop-color="#fffdf0"/><stop offset="40%" stop-color="#ffd873"/><stop offset="100%" stop-color="#d9931c"/>
          </linearGradient>
          <filter id="pqSoft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
        </defs>
        <circle cx="56" cy="62" r="46" fill="url(#pqGlow)"/>
        <ellipse cx="50" cy="104" rx="26" ry="5" fill="#000" opacity=".4" filter="url(#pqSoft)"/>
        <circle cx="48" cy="68" r="29" fill="url(#pqBall)" stroke="#0b3b27" stroke-width="2.6"/>
        <path d="M48 49 l12.2 8.9 -4.7 14.4 h-15 l-4.7 -14.4 z" fill="#0d3a28" opacity=".8"/>
        <g stroke="#0d3a28" stroke-opacity=".4" stroke-width="2.2" fill="none" stroke-linecap="round">
          <path d="M29 59 l7.2 6"/><path d="M67 59 l-7.2 6"/>
          <path d="M37 89 l4.2 -8.4"/><path d="M59 89 l-4.2 -8.4"/>
        </g>
        <ellipse cx="36" cy="53" rx="10" ry="5.4" fill="#fff" opacity=".55" transform="rotate(-30 36 53)"/>
        <path d="M86 10 L58 60 h15 l-6 44 30 -54 h-16 z" fill="url(#pqBolt)" stroke="#fff8e0" stroke-width="2.2" stroke-linejoin="round"/>
      </svg>`,
      /* كأس ذهبي لامع */
      league: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="lgGold" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#fff9dd"/><stop offset="32%" stop-color="#ffdc82"/><stop offset="68%" stop-color="#e0a93c"/><stop offset="100%" stop-color="#8f6118"/></linearGradient>
          <linearGradient id="lgSheen" x1="0" y1="0" x2=".7" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".8"/><stop offset="50%" stop-color="#fff" stop-opacity=".05"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <filter id="lgGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>
        </defs>
        <ellipse cx="60" cy="111" rx="25" ry="5" fill="#000" opacity=".42" filter="url(#lgGlow)"/>
        <path d="M60 9 L98 21 v26 c0 26 -16 45 -38 57 C38 92 22 73 22 47 V21 z" fill="url(#lgGold)"/>
        <path d="M60 15.5 L92 25.5 v22 c0 22 -13 37.5 -32 47.5 C41 85 28 69.5 28 47.5 v-22 z" fill="none" stroke="#fffbe8" stroke-opacity=".5" stroke-width="2.4"/>
        <path d="M34 23.5 c6 6 12 8 26 8 s20 -2 26 -8 v6 c-8 7 -18 9 -26 9 s-18 -2 -26 -9 z" fill="#fffbe8" opacity=".45"/>
        <path d="M60 35 l6.5 13.2 14.5 2.1 -10.5 10.2 2.5 14.4 -13 -6.8 -13 6.8 2.5 -14.4 -10.5 -10.2 14.5 -2.1 z" fill="#8a5c12" opacity=".9"/>
        <path d="M60 35 l6.5 13.2 14.5 2.1 -10.5 10.2 2.5 14.4 -13 -6.8 z" fill="#fff3c8" opacity=".34"/>
        <path d="M41 19.5 c-6 9 -4 22 4 28 c-10 -3 -16 -13 -14 -22 c1.4 -7 5 -11 10 -14 z" fill="url(#lgSheen)"/>
      </svg>`,
      trophy: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="pmGold" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#fff9dd"/><stop offset="32%" stop-color="#ffdc82"/><stop offset="68%" stop-color="#e0a93c"/><stop offset="100%" stop-color="#8f6118"/></linearGradient>
          <linearGradient id="pmGoldDeep" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f0c25e"/><stop offset="100%" stop-color="#7a5214"/></linearGradient>
          <linearGradient id="pmGoldSheen" x1="0" y1="0" x2=".8" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".85"/><stop offset="42%" stop-color="#fff" stop-opacity=".06"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <filter id="pmGlow4" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.2"/></filter>
        </defs>
        <ellipse cx="60" cy="60" rx="42" ry="38" fill="#ffd977" opacity=".18" filter="url(#pmGlow4)"/>
        <ellipse cx="60" cy="110" rx="26" ry="5" fill="#000" opacity=".42" filter="url(#pmGlow4)"/>
        <path d="M30 18 h60 v20 c0 19 -13 32 -30 36 c-17 -4 -30 -17 -30 -36 z" fill="url(#pmGold)"/>
        <path d="M33 20 c17 7 37 7 54 0 v7 c-17 7 -37 7 -54 0 z" fill="#fffbe8" opacity=".65"/>
        <path d="M38 22 c-7 9 -5 25 5 32 c-12 -3 -19 -14 -17 -25 c1.6 -8 6 -13 12 -16 z" fill="url(#pmGoldSheen)"/>
        <path d="M30 24 c-14 0 -19 10 -16 20 c3 9 11 13.5 19 13.5" fill="none" stroke="url(#pmGoldDeep)" stroke-width="6" stroke-linecap="round"/>
        <path d="M90 24 c14 0 19 10 16 20 c-3 9 -11 13.5 -19 13.5" fill="none" stroke="url(#pmGoldDeep)" stroke-width="6" stroke-linecap="round"/>
        <path d="M60 74 v12" stroke="url(#pmGoldDeep)" stroke-width="9" stroke-linecap="round"/>
        <path d="M40 86 h40 l5 12 h-50 z" fill="url(#pmGoldDeep)"/>
        <rect x="28" y="97" width="64" height="11" rx="5" fill="url(#pmGold)"/>
        <rect x="28" y="97" width="64" height="4.4" rx="2.2" fill="#fffbe8" opacity=".55"/>
        <path d="M60 26 l4 8.2 9 1.2 -6.5 6.3 1.5 9 -8 -4.2 -8 4.2 1.5 -9 -6.5 -6.3 9 -1.2 z" fill="#8a5c12" opacity=".92"/>
        <path d="M60 26 l4 8.2 9 1.2 -6.5 6.3 1.5 9 -8 -4.2 z" fill="#fff3c8" opacity=".4"/>
        <g fill="#fffbe8" opacity=".85">
          <circle cx="24" cy="16" r="1.9"/><circle cx="96" cy="18" r="1.5"/><circle cx="18" cy="58" r="1.3"/>
        </g>
      </svg>`
    };

    function injectPlayStyle() {
      if (document.getElementById("pm-style")) return;
      const st = document.createElement("style");
      st.id = "pm-style";
      st.textContent = `
.pm{position:relative;isolation:isolate;display:flex;flex-direction:column;gap:12px;padding:2px 0 8px}
/* خلفية الشاشة: أخضر غامق وأشعة طالعة من فوق */
#app:has(.play-menu.pm){background:radial-gradient(118% 46% at 50% -6%,#3ee79b 0%,#18b473 24%,#0b7f53 48%,#064c33 74%,#032a1d 100%) !important}
.play-menu.pm::before{content:"";position:absolute;left:-34%;right:-34%;top:-46%;height:120%;z-index:-1;pointer-events:none;
  background:repeating-conic-gradient(from 0deg at 50% 36%,rgba(198,255,226,.22) 0 5deg,transparent 5deg 17deg);
  -webkit-mask-image:radial-gradient(56% 44% at 50% 28%,#000 0%,transparent 76%);
  mask-image:radial-gradient(56% 44% at 50% 28%,#000 0%,transparent 76%);filter:blur(1.5px)}
.pm-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 2px}
.pm-head h1{margin:0;font-size:22px;font-weight:900;letter-spacing:-.2px;color:#fff;text-shadow:0 2px 0 rgba(3,50,32,.45),0 6px 16px rgba(0,0,0,.32)}
.pm-back{flex:0 0 auto;padding:7px 14px;border-radius:999px;border:2px solid #04301f;background:linear-gradient(180deg,#a9ffd4,#2ee08a 55%,#0f9c63);color:#04301f;font:inherit;font-size:12px;font-weight:900;cursor:pointer;box-shadow:0 4px 0 #04301f,inset 0 2px 0 rgba(255,255,255,.6)}
.pm-hero{position:relative;display:block;width:100%;min-height:216px;padding:0;border-radius:26px;overflow:hidden;cursor:pointer;text-align:right;border:3px solid #04301f;
  background:linear-gradient(180deg,#7cf6b7 0%,#33d98c 22%,#14ab6d 52%,#077a4c 100%);
  box-shadow:inset 0 4px 0 rgba(255,255,255,.55),inset 0 -14px 0 rgba(0,0,0,.13),0 8px 0 #04281a,0 18px 26px -10px rgba(0,0,0,.5)}
.pm-hero::before{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.32),transparent 34%);pointer-events:none}
.pm-hero::after{content:"";position:absolute;top:-42%;left:-18%;width:52%;height:172%;transform:rotate(14deg);filter:blur(6px);background:linear-gradient(90deg,transparent,rgba(255,255,255,.34),transparent);pointer-events:none}
.pm-hero-art{position:absolute;right:-12px;left:auto;bottom:-12px;width:198px;height:168px;border-radius:50%;background:radial-gradient(circle at 50% 56%,rgba(2,24,15,.42),rgba(2,24,15,.10) 56%,rgba(2,24,15,0) 74%);filter:drop-shadow(0 16px 22px rgba(0,0,0,.6))}
.pm-hero-art svg{width:100%;height:100%;display:block}
.pm-hero-txt{position:absolute;right:188px;top:70px;left:16px;text-align:right}
.pm-hero-txt b{display:block;font-size:31px;font-weight:900;line-height:1.05;letter-spacing:-.5px;color:#fff;-webkit-text-stroke:.5px rgba(3,48,31,.4);text-shadow:0 2px 0 rgba(3,48,31,.62),0 6px 14px rgba(0,0,0,.35)}
.pm-hero-txt small{display:block;margin-top:7px;font-size:12.5px;color:#f2fff9;font-weight:800;text-shadow:0 1px 3px rgba(3,48,31,.55)}
.pm-tag{position:absolute;top:14px;left:14px;padding:6px 13px;border-radius:999px;font-size:11.5px;font-weight:900;line-height:1;
  background:linear-gradient(180deg,#fffaf0,#f7cf63);color:#3a2603;border:2px solid #6b4a0e;box-shadow:0 3px 0 #6b4a0e,inset 0 2px 0 rgba(255,255,255,.7)}
.pm-tag.gold{background:linear-gradient(180deg,#ffffff,#ffd873);color:#3a2c08}
.pm-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;direction:rtl}
.pm-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;min-height:204px;padding:18px 10px 18px;border-radius:24px;overflow:hidden;cursor:pointer;text-align:center;
  border:3px solid #04301f;
  background:linear-gradient(180deg,#7cf6b7 0%,#33d98c 22%,#14ab6d 52%,#077a4c 100%);
  box-shadow:inset 0 4px 0 rgba(255,255,255,.55),inset 0 -14px 0 rgba(0,0,0,.13),0 8px 0 #04281a,0 18px 26px -10px rgba(0,0,0,.5)}
.pm-card::before{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.30),transparent 34%);pointer-events:none}
.pm-card b{font-size:17px;font-weight:900;letter-spacing:-.2px;color:#fff;-webkit-text-stroke:.4px rgba(3,48,31,.4);text-shadow:0 2px 0 rgba(3,48,31,.6),0 5px 12px rgba(0,0,0,.32)}
.pm-card small{font-size:12px;color:#f2fff9;font-weight:800;text-shadow:0 1px 3px rgba(3,48,31,.5)}
.pm-card-art{flex:1;display:grid;place-items:center;width:100%;border-radius:50%;background:radial-gradient(circle at 50% 52%,rgba(2,24,15,.34),rgba(2,24,15,.08) 56%,rgba(2,24,15,0) 74%);filter:drop-shadow(0 14px 20px rgba(0,0,0,.55))}
.pm-card-art svg{width:120px;height:120px;display:block}
.pm-info-card{flex-direction:row;align-items:center;gap:12px;min-height:104px;padding:12px 14px;text-align:right}
.pm-info-card .pm-card-art{flex:0 0 auto;width:78px;height:78px;display:grid;place-items:center}
.pm-info-card .pm-card-art svg{width:78px;height:78px}
.pm-info-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.pm-info-txt b{font-size:17px;font-weight:900;color:#fff;-webkit-text-stroke:.4px rgba(3,48,31,.4);text-shadow:0 2px 0 rgba(3,48,31,.6),0 5px 12px rgba(0,0,0,.32)}
.pm-info-txt small{font-size:12px;font-weight:800;color:#f2fff9;text-shadow:0 1px 3px rgba(3,48,31,.5)}
.pm-gold{position:relative;display:block;width:100%;min-height:108px;padding:0;border-radius:24px;cursor:pointer;text-align:right;overflow:hidden;border:3px solid #4a3006;
  background:linear-gradient(180deg,#ffeeb8 0%,#f6c65a 26%,#cf8f26 56%,#7d4c07 100%);
  box-shadow:inset 0 4px 0 rgba(255,255,255,.6),inset 0 -14px 0 rgba(0,0,0,.14),0 8px 0 #4a3006,0 18px 26px -10px rgba(0,0,0,.5)}
.pm-gold::before{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,.34),transparent 36%);pointer-events:none}
.pm-gold::after{content:"";position:absolute;top:-42%;left:-18%;width:52%;height:172%;transform:rotate(14deg);filter:blur(6px);background:linear-gradient(90deg,transparent,rgba(255,255,255,.36),transparent);pointer-events:none}
.pm-gold-art{position:absolute;right:10px;left:auto;bottom:-8px;width:94px;height:94px;border-radius:50%;background:radial-gradient(circle at 50% 56%,rgba(64,40,4,.38),rgba(64,40,4,.08) 56%,rgba(64,40,4,0) 74%);filter:drop-shadow(0 14px 20px rgba(0,0,0,.55))}
.pm-gold-art svg{width:100%;height:100%;display:block}
.pm-gold-txt{position:absolute;right:104px;top:52%;transform:translateY(-46%);left:18px;text-align:right}
.pm-gold-txt b{display:block;font-size:18px;font-weight:900;color:#fff;-webkit-text-stroke:.5px rgba(92,56,6,.45);text-shadow:0 2px 0 rgba(92,56,6,.85),0 5px 12px rgba(0,0,0,.35)}
.pm-gold-txt small{display:block;margin-top:5px;font-size:12px;color:#fff8e4;font-weight:800;text-shadow:0 1px 3px rgba(92,56,6,.55)}
.pm-hero:active,.pm-card:active,.pm-gold:active{transform:scale(.985);filter:brightness(1.06)}
/* كارت «الدوري الخاص بي»: نسخة ذهبية أقصر من كارت الموسمي */
.play-menu .pm-league{flex:96 1 96px;max-height:108px}
/* على الشاشات القصيرة: مساحة أكبر لأيقونات وضع المدرب/الدريفت */
@media (max-height:700px){
  .play-menu .pm-row{flex:236 1 236px}
  .play-menu .pm-hero{flex:196 1 196px}
  .play-menu .pm-hero-art{width:auto;height:72%;margin-bottom:-6px}
}
@media (max-height:800px){
  .pm-hero{min-height:186px}
  .pm-hero-art{width:166px;height:138px;right:-8px;bottom:-12px}
  .pm-hero-txt{right:158px;left:14px;top:56px}
  .pm-hero-txt b{font-size:26px}
  .pm-card{min-height:172px}
  .pm-card-art svg{width:96px;height:96px}
  .pm-gold{min-height:90px}
  .pm-gold-art{width:74px;height:74px}
}
`;
      document.head.appendChild(st);
    }

    function screenModes() {
      gameLive = false;
      cancelGameTimers(); killNet();
      _origPush(screenModes);
      injectPlayStyle();
      app.innerHTML = `
  <main class="pm play-menu">
    <header class="pm-head"><h1>اختار طريقة اللعب</h1><button class="pm-back" id="bk" type="button">رجوع</button></header>
    <button class="pm-hero" id="mClub" type="button">
      <span class="pm-tag">تنافسي</span>
      <span class="pm-hero-art">${PM_ART.stadium}</span>
      <span class="pm-hero-txt"><b>ديفيجن</b><small>نافس وارتقِ في الترتيب</small></span>
    </button>
    <button class="pm-card pm-info-card pm-quick" id="mQuick" type="button">
      <span class="pm-tag">سريع</span>
      <span class="pm-card-art">${PM_ART.quick}</span>
      <span class="pm-info-txt"><b>مباراة سريعة</b><small>ماتش واحد بتشكيلتك</small></span>
    </button>
    <button class="pm-gold pm-league" id="mLeague" type="button">
      <span class="pm-tag gold">جديد</span>
      <span class="pm-gold-art">${PM_ART.league}</span>
      <span class="pm-gold-txt"><b>الدوري الخاص بي</b><small>دوريك بـ20 نادي</small></span>
    </button>
    <button class="pm-card pm-info-card" id="mSeason" type="button">
      <span class="pm-tag">جديد</span>
      <span class="pm-card-art">${window.ggSeason ? window.ggSeason.art : ""}</span>
      <span class="pm-info-txt"><b>الموسم</b><small>دُر موسم كامل بنادي حقيقي</small></span>
    </button>
    <div class="pm-row">
      <button class="pm-card" id="mCoach" type="button">
        <span class="pm-card-art">${PM_ART.tactics}</span>
        <b>وضع المدرب</b><small>خطط وأدر فريقك</small>
      </button>
      <button class="pm-card" id="mDraft" type="button">
        <span class="pm-card-art">${PM_ART.cards}</span>
        <b>دريفت الكروت</b><small>كوّن تشكيلتك</small>
      </button>
    </div>
    <button class="pm-card pm-info-card" id="mInfo" type="button">
      <span class="pm-tag">جديد</span>
      <span class="pm-card-art">${window.GGGuess ? GGGuess.art : ""}</span>
      <span class="pm-info-txt"><b>تحديات</b><small>أسئلة وتحديات كورة</small></span>
    </button>
    <button class="pm-gold" id="mEvents" type="button">
      <span class="pm-tag gold">موسمي</span>
      <span class="pm-gold-art">${PM_ART.trophy}</span>
      <span class="pm-gold-txt"><b>الأحداث والبطولات</b><small>جوائز ومنافسات خاصة</small></span>
    </button>
  </main>`;
      $("bk").onclick = screenHome;
      $("mClub").onclick = () => { if (window.ggLeague) window.ggLeague.open(); else screenModes(); };
      /* «مباراة سريعة»: ماتش واحد بتشكيلتك — الشاشة نفسها في js/05i-quick.js */
      $("mQuick").onclick = () => {
        if (window.ggQuick && typeof window.ggQuick.open === "function") window.ggQuick.open();
        else toast("مباراة سريعة مش جاهزة");
      };
      $("mCoach").onclick = () => {
        if (window.ggCoach && typeof window.ggCoach.open === "function") window.ggCoach.open();
      };
      /* «الدوري الخاص بي»: لما ملفات الدوري الجديدة (15a/15b) تنزل، بتتفتح من هنا لوحدها؛
         لحد ما تنزل بيفتح نفس شاشة الدوري اللي بيفتحها «ديفيجن» دلوقتي — مفيش سلوك جديد. */
      $("mLeague").onclick = () => {
        const ml = window.ggMyLeague;
        if (ml && typeof ml.open === "function") return ml.open();
        screenModes();
      };
      $("mSeason").onclick = () => {
        if (window.ggSeason && typeof window.ggSeason.open === "function") window.ggSeason.open();
        else toast("مود الموسم مش جاهز");
      };
      $("mDraft").onclick = screenDraftModes;
      $("mEvents").onclick = screenEvents;
      $("mInfo").onclick = () => {
        if (window.GGGuess && typeof window.GGGuess.info === "function") window.GGGuess.info();
        else if (window.GGGuess) window.GGGuess.open();
      };
    }

    /* الوحدة: نفس الشاشة من مكان واحد واضح */
    window.GGGames = {
      screen: screenModes,
      modes: [
        { id: "club", label: "مباريات تشكيلتي" },
        { id: "quick", label: "مباراة سريعة" },
        { id: "coach", label: "وضع المدرب" },
        { id: "draft", label: "دريفت الكروت" },
        { id: "events", label: "الأحداث والبطولات" }
      ]
    };
