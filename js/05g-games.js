/* ================= شاشة "ابدأ اللعب" — كل أوضاع اللعب ================= */
/* ملف مستقل بيملك شاشة اختيار طريقة اللعب بس (الأوضاع نفسها في ملفاتها):
   ديفيجن · مباراة سريعة · الدوري الخاص بي · الموسم · وضع المدرب · دريفت الكروت · تحديات · الأحداث والبطولات.
   الشكل مبني على تصميم تاريك (11 ديسمبر 2026): خلفية ملعب مضاء، كروت جراديينت أخضر زجاجي،
   كروت ذهبية للحاجات المميزة، بادجات (تنافسي / سريع / جديد / موسمي)، وأيقونات مرسومة هنا.
   الاسم العام screenModes() لسه شغال زي ما هو لأن ملفات تانية بتناديه،
   والوحدة نفسها متاحة كـ window.GGGames. */
    /* ---------- رسومات الشاشة (SVG متجهة، مرسومة هنا — مفيش صور خارجية) ---------- */
    const PM_ART = {
      /* استاد 3D مضاء: بولة بمدرجات + ملعب أخضر + كشافات + شعار */
      stadium: `<svg viewBox="0 0 210 168" aria-hidden="true">
        <defs>
          <linearGradient id="p2Rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f2fff9"/><stop offset="26%" stop-color="#a8c4b7"/><stop offset="62%" stop-color="#40584c"/><stop offset="100%" stop-color="#0d1a14"/></linearGradient>
          <linearGradient id="p2Tier" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6d8d7c"/><stop offset="55%" stop-color="#2b4136"/><stop offset="100%" stop-color="#101c16"/></linearGradient>
          <linearGradient id="p2Pitch" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#b6ffe0"/><stop offset="38%" stop-color="#3ff09b"/><stop offset="100%" stop-color="#0a6b43"/></linearGradient>
          <linearGradient id="p2Base" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#33453b"/><stop offset="100%" stop-color="#060d0a"/></linearGradient>
          <linearGradient id="p2Sheen" x1=".1" y1="0" x2=".75" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".6"/><stop offset="62%" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <linearGradient id="p2Gold" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#fff8dc"/><stop offset="45%" stop-color="#f0c968"/><stop offset="100%" stop-color="#9a6a1c"/></linearGradient>
          <radialGradient id="p2Lamp" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#e6fff5" stop-opacity=".9"/><stop offset="100%" stop-color="#e6fff5" stop-opacity="0"/></radialGradient>
          <filter id="p2Soft" x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="3.6"/></filter>
        </defs>
        <ellipse cx="105" cy="143" rx="70" ry="11" fill="#000" opacity=".55" filter="url(#p2Soft)"/>
        <path d="M67 135 h76 a11 11 0 0 1 0 17 h-76 a11 11 0 0 1 0 -17 z" fill="url(#p2Base)"/>
        <ellipse cx="105" cy="135" rx="38" ry="8" fill="#3e5448" opacity=".95"/>
        <ellipse cx="105" cy="103" rx="92" ry="49" fill="url(#p2Rim)"/>
        <ellipse cx="105" cy="99" rx="84" ry="44" fill="url(#p2Tier)"/>
        <ellipse cx="105" cy="95" rx="72" ry="36" fill="#0b1510"/>
        <ellipse cx="105" cy="95" rx="63" ry="29" fill="url(#p2Pitch)"/>
        <g stroke="#f4fffa" stroke-opacity=".9" fill="none" stroke-width="1.5">
          <path d="M105 66 L105 124"/><ellipse cx="105" cy="95" rx="12" ry="5.4"/>
          <path d="M55 80 C63 74 73 70 81 68"/><path d="M55 110 C63 116 73 120 81 122"/>
          <path d="M155 80 C147 74 137 70 129 68"/><path d="M155 110 C147 116 137 120 129 122"/>
        </g>
        <path d="M12 99 a92 49 0 0 1 186 0" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="1.7"/>
        <g fill="#effff8" opacity=".92"><circle cx="84" cy="84" r="1.8"/><circle cx="96" cy="106" r="1.8"/><circle cx="124" cy="82" r="1.8"/><circle cx="133" cy="104" r="1.8"/></g>
        <ellipse cx="78" cy="76" rx="44" ry="18" fill="url(#p2Sheen)" opacity=".45"/>
        <g>
          <rect x="22" y="52" width="3.6" height="34" rx="1.8" fill="#22302a"/>
          <rect x="184" y="52" width="3.6" height="34" rx="1.8" fill="#22302a"/>
          <circle cx="23.8" cy="49" r="15" fill="url(#p2Lamp)" opacity=".8"/>
          <circle cx="185.8" cy="49" r="15" fill="url(#p2Lamp)" opacity=".8"/>
          <rect x="15.5" y="43" width="17" height="7.4" rx="3" fill="#fbfffd"/>
          <rect x="178.5" y="43" width="17" height="7.4" rx="3" fill="#fbfffd"/>
        </g>
        <g>
          <rect x="30" y="70" width="2.8" height="20" rx="1.4" fill="#1c2822" opacity=".9"/>
          <rect x="178" y="70" width="2.8" height="20" rx="1.4" fill="#1c2822" opacity=".9"/>
          <rect x="24" y="63" width="14" height="6" rx="2.4" fill="#f4fffb" opacity=".9"/>
          <rect x="172" y="63" width="14" height="6" rx="2.4" fill="#f4fffb" opacity=".9"/>
          <circle cx="31" cy="66" r="9" fill="url(#p2Lamp)" opacity=".5"/>
          <circle cx="179" cy="66" r="9" fill="url(#p2Lamp)" opacity=".5"/>
        </g>
        <g>
          <circle cx="105" cy="126" r="15" fill="url(#p2Gold)"/>
          <circle cx="105" cy="126" r="15" fill="none" stroke="#fffbe8" stroke-opacity=".65" stroke-width="1.6"/>
          <path d="M105 117 l3.4 6.9 7.6 1.1 -5.5 5.4 1.3 7.6 -6.8 -3.6 -6.8 3.6 1.3 -7.6 -5.5 -5.4 7.6 -1.1 z" fill="#7d5312" opacity=".85"/>
        </g>
      </svg>`,
      /* كورة فضية بشرارات سرعة */
      ball: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <radialGradient id="p2BallGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#9dffd0" stop-opacity=".45"/><stop offset="100%" stop-color="#9dffd0" stop-opacity="0"/></radialGradient>
          <radialGradient id="p2BallFill" cx="34%" cy="26%" r="78%"><stop offset="0%" stop-color="#ffffff"/><stop offset="42%" stop-color="#e7f6ef"/><stop offset="78%" stop-color="#9db9ac"/><stop offset="100%" stop-color="#5d7a6c"/></radialGradient>
          <linearGradient id="p2Speed" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ffffff" stop-opacity="0"/><stop offset="60%" stop-color="#d6ffe9" stop-opacity=".85"/><stop offset="100%" stop-color="#ffffff" stop-opacity=".95"/></linearGradient>
          <filter id="p2BallSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.6"/></filter>
        </defs>
        <circle cx="66" cy="60" r="52" fill="url(#p2BallGlow)"/>
        <ellipse cx="70" cy="106" rx="26" ry="5" fill="#000" opacity=".35" filter="url(#p2BallSoft)"/>
        <g opacity=".8">
          <path d="M16 52 q22 -9 42 -3" stroke="url(#p2Speed)" stroke-width="5" fill="none" stroke-linecap="round"/>
          <path d="M12 68 q24 -6 40 -1" stroke="url(#p2Speed)" stroke-width="4" fill="none" stroke-linecap="round" opacity=".75"/>
          <path d="M22 84 q18 -4 30 -1" stroke="url(#p2Speed)" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".55"/>
        </g>
        <circle cx="72" cy="62" r="30" fill="url(#p2BallFill)" stroke="#22362c" stroke-width="2.4"/>
        <path d="M72 42 l12.6 9.2 -4.8 14.8 h-15.6 l-4.8 -14.8 z" fill="#1d2f26" opacity=".9"/>
        <g stroke="#1d2f26" stroke-opacity=".55" stroke-width="2.4" fill="none" stroke-linecap="round">
          <path d="M52 52 l7.6 6.2"/><path d="M92 52 l-7.6 6.2"/>
          <path d="M60 84 l4.4 -9"/><path d="M84 84 l-4.4 -9"/>
        </g>
        <ellipse cx="60" cy="46" rx="10" ry="5.6" fill="#fff" opacity=".75" transform="rotate(-28 60 46)"/>
      </svg>`,
      /* درع ذهبي بنجمة وإكليل غار */
      shield: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="p2ShGold" x1=".12" y1="0" x2=".88" y2="1"><stop offset="0%" stop-color="#fffaea"/><stop offset="30%" stop-color="#f7dc95"/><stop offset="64%" stop-color="#d9a841"/><stop offset="100%" stop-color="#8a5c11"/></linearGradient>
          <linearGradient id="p2ShSheen" x1=".1" y1="0" x2=".7" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".85"/><stop offset="52%" stop-color="#fff" stop-opacity=".06"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <filter id="p2ShGlow" x="-45%" y="-45%" width="190%" height="190%"><feGaussianBlur stdDeviation="3.4"/></filter>
        </defs>
        <ellipse cx="60" cy="62" rx="42" ry="40" fill="#ffd977" opacity=".18" filter="url(#p2ShGlow)"/>
        <ellipse cx="60" cy="112" rx="24" ry="4.6" fill="#000" opacity=".4" filter="url(#p2ShGlow)"/>
        <g stroke="#c79a34" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".95">
          <path d="M25 52 q-6 16 6 27"/><path d="M27 60 q-3 10 4 17"/><path d="M30 68 q-2 7 3 12"/>
          <path d="M95 52 q6 16 -6 27"/><path d="M93 60 q3 10 -4 17"/><path d="M90 68 q2 7 -3 12"/>
        </g>
        <g fill="#d7ac48" opacity=".95">
          <ellipse cx="24" cy="49" rx="3.4" ry="2.2" transform="rotate(-38 24 49)"/><ellipse cx="96" cy="49" rx="3.4" ry="2.2" transform="rotate(38 96 49)"/>
          <ellipse cx="30" cy="57" rx="3" ry="2" transform="rotate(-30 30 57)"/><ellipse cx="90" cy="57" rx="3" ry="2" transform="rotate(30 90 57)"/>
        </g>
        <path d="M60 12 L94 24 v24 c0 24 -14 41 -34 52 C40 89 26 72 26 48 V24 z" fill="url(#p2ShGold)"/>
        <path d="M60 17 L89 27.4 v20.6 c0 21 -12 36 -29 45.6 C43 84 31 69 31 48 V27.4 z" fill="none" stroke="#fffdf4" stroke-opacity=".55" stroke-width="2.2"/>
        <path d="M60 12 L94 24 v24 c0 24 -14 41 -34 52 z" fill="url(#p2ShSheen)" opacity=".55"/>
        <path d="M60 30 l7.4 15 16.6 2.4 -12 11.7 2.8 16.4 -14.8 -7.8 -14.8 7.8 2.8 -16.4 -12 -11.7 16.6 -2.4 z" fill="#8a5c11" opacity=".82"/>
        <path d="M60 30 l7.4 15 16.6 2.4 -12 11.7 2.8 16.4 -14.8 -7.8 z" fill="#fff4cf" opacity=".45"/>
      </svg>`,
      /* تقويم كريمي + كأس ذهبي */
      calendar: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="p2CalFill" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#fffdf3"/><stop offset="45%" stop-color="#f3e3b8"/><stop offset="100%" stop-color="#c9a86a"/></linearGradient>
          <linearGradient id="p2CalHead" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f0dcb0"/></linearGradient>
          <linearGradient id="p2CalGold" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0%" stop-color="#fff9dd"/><stop offset="38%" stop-color="#f5d478"/><stop offset="100%" stop-color="#9d6d1c"/></linearGradient>
          <filter id="p2CalGlow" x="-45%" y="-45%" width="190%" height="190%"><feGaussianBlur stdDeviation="3"/></filter>
        </defs>
        <ellipse cx="58" cy="112" rx="26" ry="4.6" fill="#000" opacity=".38" filter="url(#p2CalGlow)"/>
        <g transform="rotate(-6 58 60)">
          <rect x="16" y="18" width="60" height="66" rx="11" fill="url(#p2CalFill)" stroke="#8d6c2c" stroke-width="1.8"/>
          <rect x="16" y="18" width="60" height="17" rx="9" fill="url(#p2CalHead)" stroke="#8d6c2c" stroke-width="1.8"/>
          <rect x="25" y="11" width="6" height="14" rx="3" fill="#8d6c2c"/><rect x="61" y="11" width="6" height="14" rx="3" fill="#8d6c2c"/>
          <g fill="#8d6c2c" opacity=".72">
            <rect x="25" y="43" width="8" height="8" rx="2.4"/><rect x="39" y="43" width="8" height="8" rx="2.4"/><rect x="53" y="43" width="8" height="8" rx="2.4"/>
            <rect x="25" y="57" width="8" height="8" rx="2.4"/><rect x="39" y="57" width="8" height="8" rx="2.4"/><rect x="53" y="57" width="8" height="8" rx="2.4"/>
            <rect x="25" y="71" width="8" height="8" rx="2.4"/><rect x="39" y="71" width="8" height="8" rx="2.4"/>
          </g>
          <rect x="22" y="21" width="48" height="4" rx="2" fill="#fff" opacity=".7"/>
        </g>
        <g>
          <ellipse cx="86" cy="70" rx="20" ry="18" fill="#ffd977" opacity=".2" filter="url(#p2CalGlow)"/>
          <path d="M70 44 h32 v11 c0 10 -7 17 -16 19 c-9 -2 -16 -9 -16 -19 z" fill="url(#p2CalGold)"/>
          <path d="M70 47 c-8 0 -11 5 -9 10 c1.6 5 6 7 10 7" fill="none" stroke="#c99a34" stroke-width="3.4" stroke-linecap="round"/>
          <path d="M102 47 c8 0 11 5 9 10 c-1.6 5 -6 7 -10 7" fill="none" stroke="#c99a34" stroke-width="3.4" stroke-linecap="round"/>
          <path d="M86 74 v6" stroke="#c99a34" stroke-width="5" stroke-linecap="round"/>
          <path d="M76 81 h20 l3 6 h-26 z" fill="#b98a2a"/>
          <rect x="72" y="87" width="28" height="6.4" rx="3" fill="url(#p2CalGold)"/>
          <path d="M86 49 l2.6 5.4 5.9 .8 -4.3 4.2 1 5.9 -5.2 -2.8 -5.2 2.8 1 -5.9 -4.3 -4.2 5.9 -.8 z" fill="#8a5c11" opacity=".8"/>
        </g>
      </svg>`,
      /* كروت تيل متداخلة + كورة في النص */
      cards: `<svg viewBox="0 0 132 132" aria-hidden="true">
        <defs>
          <linearGradient id="p2CdA" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a8f7d2"/><stop offset="100%" stop-color="#14624a"/></linearGradient>
          <linearGradient id="p2CdB" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f2fff9"/><stop offset="100%" stop-color="#5e8a76"/></linearGradient>
          <linearGradient id="p2CdC" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#2c6d51"/><stop offset="55%" stop-color="#0d3527"/><stop offset="100%" stop-color="#061814"/></linearGradient>
          <linearGradient id="p2CdEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#eafff5"/><stop offset="55%" stop-color="#5cf0a8"/><stop offset="100%" stop-color="#128a58"/></linearGradient>
          <linearGradient id="p2CdSheen" x1="0" y1="0" x2=".4" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".4"/><stop offset="70%" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <radialGradient id="p2CdBall" cx="34%" cy="26%" r="78%"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#e4f6ec"/><stop offset="100%" stop-color="#6e9081"/></radialGradient>
          <filter id="p2CdGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="4.2"/></filter>
        </defs>
        <ellipse cx="66" cy="70" rx="46" ry="42" fill="#2ee08a" opacity=".18" filter="url(#p2CdGlow)"/>
        <ellipse cx="66" cy="120" rx="34" ry="6" fill="#000" opacity=".36" filter="url(#p2CdGlow)"/>
        <g transform="rotate(-19 66 68)"><rect x="22" y="20" width="50" height="74" rx="12" fill="url(#p2CdB)" opacity=".5"/><rect x="22" y="20" width="50" height="74" rx="12" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/></g>
        <g transform="rotate(17 66 68)"><rect x="60" y="20" width="50" height="74" rx="12" fill="url(#p2CdA)" opacity=".55"/><rect x="60" y="20" width="50" height="74" rx="12" fill="none" stroke="#c8ffe4" stroke-opacity=".5" stroke-width="1.2"/></g>
        <g>
          <rect x="40" y="16" width="52" height="76" rx="13" fill="url(#p2CdC)"/>
          <rect x="40" y="16" width="52" height="76" rx="13" fill="none" stroke="url(#p2CdEdge)" stroke-width="2.2"/>
          <rect x="43" y="19" width="46" height="70" rx="11" fill="url(#p2CdSheen)"/>
          <rect x="50" y="76" width="32" height="4.6" rx="2.3" fill="#c8ffe4" opacity=".45"/>
          <rect x="56" y="84" width="20" height="2.8" rx="1.4" fill="#c8ffe4" opacity=".3"/>
        </g>
        <g>
          <circle cx="66" cy="60" r="21" fill="url(#p2CdBall)" stroke="#16352a" stroke-width="2"/>
          <path d="M66 46 l8.8 6.4 -3.4 10.4 h-10.8 l-3.4 -10.4 z" fill="#15372b" opacity=".88"/>
          <g stroke="#15372b" stroke-opacity=".5" stroke-width="1.8" fill="none" stroke-linecap="round">
            <path d="M52 53 l5.4 4.4"/><path d="M80 53 l-5.4 4.4"/><path d="M58 75 l3 -6.4"/><path d="M74 75 l-3 -6.4"/>
          </g>
          <ellipse cx="58" cy="50" rx="7" ry="4" fill="#fff" opacity=".7" transform="rotate(-28 58 50)"/>
        </g>
      </svg>`,
      /* كليبورد معدني + سهم تكتيك + صفارة */
      clipboard: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="p2ClBody" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="40%" stop-color="#dbe7e2"/><stop offset="100%" stop-color="#8ba39a"/></linearGradient>
          <linearGradient id="p2ClBoard" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#eaf4ef"/><stop offset="100%" stop-color="#b9cdc5"/></linearGradient>
          <linearGradient id="p2ClClip" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f6fbf9"/><stop offset="100%" stop-color="#9cb2a9"/></linearGradient>
          <linearGradient id="p2ClGreen" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a6ffcf"/><stop offset="100%" stop-color="#12a066"/></linearGradient>
          <filter id="p2ClGlow" x="-45%" y="-45%" width="190%" height="190%"><feGaussianBlur stdDeviation="3.4"/></filter>
        </defs>
        <ellipse cx="58" cy="112" rx="24" ry="4.4" fill="#000" opacity=".36" filter="url(#p2ClGlow)"/>
        <g transform="rotate(-5 58 58)">
          <rect x="22" y="16" width="58" height="80" rx="10" fill="url(#p2ClBody)" stroke="#5f7a6f" stroke-width="1.6"/>
          <rect x="27" y="27" width="48" height="63" rx="6" fill="url(#p2ClBoard)"/>
          <rect x="44" y="8" width="22" height="13" rx="4" fill="url(#p2ClClip)" stroke="#6b857a" stroke-width="1.4"/>
          <rect x="50" y="5" width="10" height="6" rx="3" fill="#cfdcd7" stroke="#6b857a" stroke-width="1.2"/>
          <rect x="31" y="31" width="40" height="3" rx="1.5" fill="#7e968c" opacity=".45"/>
          <path d="M36 82 L50 46" stroke="url(#p2ClGreen)" stroke-width="4.4" stroke-linecap="round" fill="none"/>
          <path d="M50 46 l-1 9.4 l8.4 -3.4" fill="none" stroke="url(#p2ClGreen)" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
          <g stroke="#8fa79d" stroke-width="3.2" stroke-linecap="round"><path d="M56 60 l7 7"/><path d="M63 60 l-7 7"/></g>
          <g fill="#9db3aa" opacity=".85"><circle cx="38" cy="66" r="2.4"/><circle cx="44" cy="72" r="2.4"/><circle cx="63" cy="82" r="2.4"/></g>
        </g>
        <g transform="rotate(14 86 82)">
          <path d="M74 74 h20 a7 7 0 0 1 7 7 v6 a7 7 0 0 1 -7 7 h-13 l-6 6 v-6 a7 7 0 0 1 -8 -7 v-6 a7 7 0 0 1 7 -7 z" fill="url(#p2ClClip)" stroke="#6b857a" stroke-width="1.6"/>
          <circle cx="84" cy="84" r="3.2" fill="#7d958a"/>
        </g>
      </svg>`,
      /* كروت بعلامة سؤال وتعجب + كور */
      quiz: `<svg viewBox="0 0 132 120" aria-hidden="true">
        <defs>
          <linearGradient id="p2QzA" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#b9ffe0"/><stop offset="100%" stop-color="#0f6d52"/></linearGradient>
          <linearGradient id="p2QzB" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e8fff6"/><stop offset="100%" stop-color="#5d8f7d"/></linearGradient>
          <linearGradient id="p2QzEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f2fffb"/><stop offset="100%" stop-color="#1a9c68"/></linearGradient>
          <radialGradient id="p2QzBall" cx="34%" cy="26%" r="78%"><stop offset="0%" stop-color="#ffffff"/><stop offset="60%" stop-color="#e2f5ec"/><stop offset="100%" stop-color="#6c9082"/></radialGradient>
          <filter id="p2QzGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.6"/></filter>
        </defs>
        <ellipse cx="66" cy="62" rx="46" ry="40" fill="#2ee08a" opacity=".16" filter="url(#p2QzGlow)"/>
        <g transform="rotate(-16 66 56)"><rect x="18" y="14" width="46" height="66" rx="11" fill="url(#p2QzB)" opacity=".55" stroke="#eafff5" stroke-opacity=".5" stroke-width="1.2"/></g>
        <g transform="rotate(16 66 56)"><rect x="66" y="14" width="46" height="66" rx="11" fill="url(#p2QzA)" opacity=".6" stroke="#d9fff0" stroke-opacity=".55" stroke-width="1.2"/></g>
        <g transform="rotate(-3 66 56)">
          <rect x="42" y="10" width="48" height="70" rx="12" fill="url(#p2QzA)" opacity=".95"/>
          <rect x="42" y="10" width="48" height="70" rx="12" fill="none" stroke="url(#p2QzEdge)" stroke-width="2.2"/>
          <text x="66" y="52" text-anchor="middle" font-family="Cairo,sans-serif" font-size="40" font-weight="900" fill="#0b4a34" opacity=".92">?</text>
        </g>
        <g transform="rotate(24 100 30)"><rect x="88" y="14" width="26" height="34" rx="8" fill="url(#p2QzB)" opacity=".8" stroke="#fff" stroke-opacity=".6" stroke-width="1.2"/>
          <text x="101" y="39" text-anchor="middle" font-family="Cairo,sans-serif" font-size="22" font-weight="900" fill="#0b4a34">!</text></g>
        <g>
          <circle cx="46" cy="88" r="15" fill="url(#p2QzBall)" stroke="#1b3b2f" stroke-width="1.8"/>
          <path d="M46 78 l6.3 4.6 -2.4 7.4 h-7.8 l-2.4 -7.4 z" fill="#17362a" opacity=".85"/>
          <circle cx="82" cy="92" r="12" fill="url(#p2QzBall)" stroke="#1b3b2f" stroke-width="1.6"/>
          <path d="M82 84 l5 3.7 -1.9 5.9 h-6.2 l-1.9 -5.9 z" fill="#17362a" opacity=".85"/>
        </g>
      </svg>`,
      /* كأس ذهبي + كونفيتي */
      trophy: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <linearGradient id="p2TrGold" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#fff9dd"/><stop offset="32%" stop-color="#ffdc82"/><stop offset="68%" stop-color="#e0a93c"/><stop offset="100%" stop-color="#8f6118"/></linearGradient>
          <linearGradient id="p2TrDeep" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f0c25e"/><stop offset="100%" stop-color="#7a5214"/></linearGradient>
          <linearGradient id="p2TrSheen" x1="0" y1="0" x2=".8" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity=".85"/><stop offset="42%" stop-color="#fff" stop-opacity=".06"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <filter id="p2TrGlow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3.2"/></filter>
        </defs>
        <ellipse cx="60" cy="60" rx="42" ry="38" fill="#ffd977" opacity=".2" filter="url(#p2TrGlow)"/>
        <ellipse cx="60" cy="110" rx="26" ry="5" fill="#000" opacity=".42" filter="url(#p2TrGlow)"/>
        <path d="M30 18 h60 v20 c0 19 -13 32 -30 36 c-17 -4 -30 -17 -30 -36 z" fill="url(#p2TrGold)"/>
        <path d="M33 20 c17 7 37 7 54 0 v7 c-17 7 -37 7 -54 0 z" fill="#fffbe8" opacity=".65"/>
        <path d="M38 22 c-7 9 -5 25 5 32 c-12 -3 -19 -14 -17 -25 c1.6 -8 6 -13 12 -16 z" fill="url(#p2TrSheen)"/>
        <path d="M30 24 c-14 0 -19 10 -16 20 c3 9 11 13.5 19 13.5" fill="none" stroke="url(#p2TrDeep)" stroke-width="6" stroke-linecap="round"/>
        <path d="M90 24 c14 0 19 10 16 20 c-3 9 -11 13.5 -19 13.5" fill="none" stroke="url(#p2TrDeep)" stroke-width="6" stroke-linecap="round"/>
        <path d="M60 74 v12" stroke="url(#p2TrDeep)" stroke-width="9" stroke-linecap="round"/>
        <path d="M40 86 h40 l5 12 h-50 z" fill="url(#p2TrDeep)"/>
        <rect x="28" y="97" width="64" height="11" rx="5" fill="url(#p2TrGold)"/>
        <rect x="28" y="97" width="64" height="4.4" rx="2.2" fill="#fffbe8" opacity=".55"/>
        <path d="M60 26 l4 8.2 9 1.2 -6.5 6.3 1.5 9 -8 -4.2 -8 4.2 1.5 -9 -6.5 -6.3 9 -1.2 z" fill="#8a5c12" opacity=".92"/>
        <path d="M60 26 l4 8.2 9 1.2 -6.5 6.3 1.5 9 -8 -4.2 z" fill="#fff3c8" opacity=".4"/>
        <g opacity=".9">
          <circle cx="22" cy="16" r="1.9" fill="#fffbe8"/><circle cx="98" cy="18" r="1.5" fill="#8dffc6"/><circle cx="16" cy="58" r="1.3" fill="#fffbe8"/>
          <rect x="100" y="46" width="5" height="2.4" rx="1.2" fill="#8dffc6" transform="rotate(24 100 46)"/>
          <rect x="12" y="40" width="5" height="2.4" rx="1.2" fill="#ffd977" transform="rotate(-28 12 40)"/>
          <rect x="92" y="8" width="4" height="2" rx="1" fill="#ffd977" transform="rotate(40 92 8)"/>
        </g>
      </svg>`
    };

    function injectPlayStyle() {
      if (document.getElementById("pm-style")) return;
      const st = document.createElement("style");
      st.id = "pm-style";
      st.textContent = `
/* ---------- خلفية الشاشة: ملعب مضاء (جراديينت + كشافات + أشعة، مفيش صور) ---------- */
body:has(.play-menu.pm){
  background:
    radial-gradient(64% 20% at 10% 1%,rgba(226,255,244,.34),rgba(226,255,244,0) 72%),
    radial-gradient(64% 20% at 90% 1%,rgba(226,255,244,.30),rgba(226,255,244,0) 72%),
    radial-gradient(126% 44% at 50% -12%,rgba(52,232,150,.34),rgba(52,232,150,0) 74%),
    radial-gradient(96% 36% at 50% 25%,rgba(18,116,84,.60),rgba(18,116,84,0) 78%),
    radial-gradient(80% 26% at 50% 58%,rgba(14,96,68,.45),rgba(14,96,68,0) 80%),
    linear-gradient(180deg,#06202a 0%,#083330 20%,#0a3d2b 38%,#072a1f 60%,#04180f 82%,#020f09 100%);
  background-attachment:fixed;
}
#app:has(.play-menu.pm){background:transparent !important}
.play-menu.pm{position:relative;isolation:isolate}
.play-menu.pm::before{content:"";position:absolute;left:-30%;right:-30%;top:-40%;height:120%;z-index:-1;pointer-events:none;
  background:repeating-conic-gradient(from 0deg at 50% 30%,rgba(198,255,226,.20) 0 4deg,transparent 4deg 16deg);
  -webkit-mask-image:radial-gradient(54% 40% at 50% 24%,#000 0%,transparent 74%);
  mask-image:radial-gradient(54% 40% at 50% 24%,#000 0%,transparent 74%);filter:blur(2px)}

/* ---------- العنوان ---------- */
.pm-head{display:flex;align-items:center;justify-content:flex-start;gap:8px;padding:0 2px 2px}
.pm-head h1{margin:0;font-size:clamp(19px,2.95dvh,26px);font-weight:900;letter-spacing:-.2px;color:#fff;
  text-shadow:0 0 16px rgba(120,255,200,.55),0 2px 0 rgba(3,40,26,.55),0 6px 16px rgba(0,0,0,.4)}
.pm-back{flex:0 0 auto;margin-inline-start:auto;padding:6px 12px;border-radius:999px;border:2px solid #04301f;
  background:linear-gradient(180deg,#a9ffd4,#2ee08a 55%,#0f9c63);color:#04301f;font:inherit;font-size:11.5px;font-weight:900;cursor:pointer;
  box-shadow:0 3px 0 #04301f,inset 0 2px 0 rgba(255,255,255,.6)}

/* ---------- الكارت الأخضر الزجاجي ---------- */
.pm-card{position:relative;display:flex;align-items:center;gap:10px;width:100%;padding:0 12px;border-radius:20px;
  border:1.5px solid rgba(150,255,206,.42);overflow:hidden;cursor:pointer;text-align:right;
  background:
    radial-gradient(120% 150% at 76% -20%,rgba(126,255,198,.20),rgba(126,255,198,0) 62%),
    linear-gradient(178deg,#1d5346 0%,#15463b 42%,#0c322a 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.30),inset 0 -12px 20px -14px rgba(0,0,0,.95),0 10px 20px -12px rgba(0,0,0,.85)}
.pm-card::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(104deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,0) 34%)}
.pm-card b{display:block;font-size:clamp(15px,2.25dvh,19px);font-weight:900;color:#fff;letter-spacing:-.2px;
  text-shadow:0 2px 4px rgba(2,26,17,.75),0 0 12px rgba(120,255,200,.28)}
.pm-card small{display:block;margin-top:2px;font-size:clamp(10.5px,1.5dvh,12.5px);font-weight:700;color:#dff8ec;
  text-shadow:0 1px 3px rgba(2,26,17,.7)}
.pm-txt{flex:1 1 auto;min-width:0}
.pm-art{flex:0 0 auto;display:grid;place-items:center;filter:drop-shadow(0 8px 12px rgba(0,0,0,.55))}
.pm-art svg{display:block;width:100%;height:100%}

/* ---------- بادجات ---------- */
.pm-badge{position:absolute;left:14px;top:50%;transform:translateY(-50%);z-index:2;
  padding:5px 12px;border-radius:999px;font-size:clamp(9.5px,1.35dvh,11px);font-weight:900;line-height:1.25;white-space:nowrap}
.pm-badge.gold{background:linear-gradient(180deg,#fff5d2,#e9c169);color:#3a2603;border:1.5px solid #7a5a1a;
  box-shadow:0 2px 0 #5c400f,inset 0 2px 0 rgba(255,255,255,.8)}
.pm-badge.orange{background:linear-gradient(180deg,#ffb877,#e8791f);color:#3a1a00;border:1.5px solid #8a3f0a;
  box-shadow:0 2px 0 #6b3108,inset 0 2px 0 rgba(255,255,255,.65)}
.pm-badge.cream{background:linear-gradient(180deg,#fffdf3,#eedcae);color:#4a3708;border:1.5px solid #8a6b30;
  box-shadow:0 2px 0 #6b5222,inset 0 2px 0 rgba(255,255,255,.85)}
.pm-badge.mint{background:linear-gradient(180deg,#e9fff4,#63e3a8);color:#06301f;border:1.5px solid #0d6b46;
  box-shadow:0 2px 0 #075236,inset 0 2px 0 rgba(255,255,255,.8)}

/* ---------- الكارت الذهبي ---------- */
.pm-gold{position:relative;display:flex;align-items:center;gap:10px;width:100%;padding:0 12px;border-radius:20px;overflow:hidden;cursor:pointer;text-align:right;
  border:1.5px solid rgba(255,238,190,.75);
  background:
    radial-gradient(120% 160% at 78% -24%,rgba(255,255,255,.55),rgba(255,255,255,0) 58%),
    linear-gradient(176deg,#fdf0cf 0%,#f0d79a 26%,#d2ac63 58%,#9a7638 84%,#6d5528 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.85),inset 0 -12px 20px -14px rgba(60,40,4,.85),0 10px 20px -12px rgba(0,0,0,.85)}
.pm-gold::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(104deg,rgba(255,255,255,.34) 0%,rgba(255,255,255,0) 40%)}
.pm-gold b{display:block;font-size:clamp(15px,2.25dvh,19px);font-weight:900;color:#fff;letter-spacing:-.2px;
  text-shadow:0 2px 0 rgba(92,56,6,.85),0 4px 10px rgba(60,36,2,.5)}
.pm-gold small{display:block;margin-top:2px;font-size:clamp(10.5px,1.5dvh,12.5px);font-weight:700;color:#fff8e4;
  text-shadow:0 1px 3px rgba(92,56,6,.75)}

/* ---------- كارت ديفيجن الكبير ---------- */
.pm-hero{position:relative;display:flex;align-items:center;gap:6px;width:100%;padding:0 14px;border-radius:22px;overflow:hidden;cursor:pointer;text-align:right;
  border:2px solid rgba(168,255,214,.62);
  background:
    radial-gradient(90% 120% at 22% 0%,rgba(80,255,170,.28),rgba(80,255,170,0) 60%),
    radial-gradient(70% 90% at 88% 110%,rgba(255,214,120,.22),rgba(255,214,120,0) 70%),
    linear-gradient(178deg,#2a8b63 0%,#1b6d4d 22%,#0e4433 58%,#072e22 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.42),inset 0 -16px 26px -16px rgba(0,0,0,.9),0 14px 26px -14px rgba(0,0,0,.9),0 0 22px -6px rgba(46,224,138,.45)}
.pm-hero::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(102deg,rgba(255,255,255,.22) 0%,rgba(255,255,255,0) 38%)}
.pm-hero .pm-art{height:88%;width:auto;aspect-ratio:210/168;align-self:flex-end;margin-bottom:-6px}
.pm-hero .pm-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;justify-content:center}
.pm-hero b{font-size:clamp(24px,4.2dvh,34px);font-weight:900;letter-spacing:-.8px;color:#fff;
  text-shadow:0 0 18px rgba(120,255,200,.75),0 2px 0 rgba(3,48,30,.6),0 8px 18px rgba(0,0,0,.45)}
.pm-hero small{margin-top:3px;font-size:clamp(11px,1.55dvh,13px);font-weight:700;color:#eafff5;
  text-shadow:0 1px 4px rgba(3,40,26,.8)}
.pm-hero .pm-badge{top:14px;transform:none}

/* ---------- صف الكارتين المربعين ---------- */
.pm-row{display:grid;grid-template-columns:1fr 1fr;gap:12px;direction:rtl}
.pm-tile{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:2px;padding:10px 8px 12px;border-radius:20px;overflow:hidden;cursor:pointer;text-align:center;
  border:1.5px solid rgba(150,255,206,.40);
  background:
    radial-gradient(110% 120% at 50% -10%,rgba(126,255,198,.22),rgba(126,255,198,0) 62%),
    linear-gradient(178deg,#1d5346 0%,#15463b 44%,#0b3028 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.30),inset 0 -12px 20px -14px rgba(0,0,0,.95),0 10px 20px -12px rgba(0,0,0,.85)}
.pm-tile::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient(104deg,rgba(255,255,255,.15) 0%,rgba(255,255,255,0) 36%)}
.pm-tile .pm-art{flex:1 1 auto;min-height:0;width:100%;padding:2px 0 4px}
.pm-tile .pm-art svg{width:auto;height:100%;max-width:100%;margin:0 auto}
.pm-tile b{font-size:clamp(14px,2.05dvh,18px);font-weight:900;color:#fff;letter-spacing:-.2px;
  text-shadow:0 2px 4px rgba(2,26,17,.75),0 0 12px rgba(120,255,200,.3)}
.pm-tile small{margin-top:1px;font-size:clamp(10px,1.4dvh,12px);font-weight:700;color:#dff8ec;
  text-shadow:0 1px 3px rgba(2,26,17,.7)}

.pm-hero:active,.pm-card:active,.pm-gold:active,.pm-tile:active{transform:scale(.988);filter:brightness(1.05)}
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
      <span class="pm-badge gold">تنافسي</span>
      <span class="pm-art">${PM_ART.stadium}</span>
      <span class="pm-txt"><b>ديفيجن</b><small>نافس وارتقِ في الترتيب</small></span>
    </button>
    <button class="pm-card" id="mQuick" type="button">
      <span class="pm-badge orange">سريع</span>
      <span class="pm-art">${PM_ART.ball}</span>
      <span class="pm-txt"><b>مباراة سريعة</b><small>ماتش واحد بتشكيلتك</small></span>
    </button>
    <button class="pm-gold" id="mLeague" type="button">
      <span class="pm-badge cream">جديد</span>
      <span class="pm-art">${PM_ART.shield}</span>
      <span class="pm-txt"><b>الدوري الخاص بي</b><small>دوريك بـ20 نادي</small></span>
    </button>
    <button class="pm-card" id="mSeason" type="button">
      <span class="pm-badge cream">جديد</span>
      <span class="pm-art">${PM_ART.calendar}</span>
      <span class="pm-txt"><b>الموسم</b><small>دُر موسم كامل بنادي حقيقي</small></span>
    </button>
    <div class="pm-row">
      <button class="pm-tile" id="mCoach" type="button">
        <span class="pm-art">${PM_ART.clipboard}</span>
        <b>وضع المدرب</b><small>خطط وأدر فريقك</small>
      </button>
      <button class="pm-tile" id="mDraft" type="button">
        <span class="pm-art">${PM_ART.cards}</span>
        <b>دريفت الكروت</b><small>كوّن تشكيلتك</small>
      </button>
    </div>
    <button class="pm-card" id="mInfo" type="button">
      <span class="pm-badge mint">جديد</span>
      <span class="pm-art">${PM_ART.quiz}</span>
      <span class="pm-txt"><b>تحديات</b><small>أسئلة وتحديات كورة</small></span>
    </button>
    <button class="pm-gold" id="mEvents" type="button">
      <span class="pm-badge cream">موسمي</span>
      <span class="pm-art">${PM_ART.trophy}</span>
      <span class="pm-txt"><b>الأحداث والبطولات</b><small>جوائز ومنافسات خاصة</small></span>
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
        { id: "club", label: "ديفيجن" },
        { id: "quick", label: "مباراة سريعة" },
        { id: "league", label: "الدوري الخاص بي" },
        { id: "season", label: "الموسم" },
        { id: "coach", label: "وضع المدرب" },
        { id: "draft", label: "دريفت الكروت" },
        { id: "guess", label: "تحديات" },
        { id: "events", label: "الأحداث والبطولات" }
      ]
    };
