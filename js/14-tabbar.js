/* ================= BOTTOM TAB BAR · 14-tabbar.js ================= */
/* ملف جديد، متبني على repo HEAD fbe0513 (index.html e4d6c76b، sw.js cb24a802). */
/* شريط تبويبات سفلي عايم: الرئيسية · فريقي · ابدأ اللعب · السوق · حسابي.
   ملف مستقل بيلف حوالين الشاشات الحالية من غير ما يعدّل فيها: بيراقب #app
   ويعرف الشاشة اللي ظهرت (من الـ DOM)، فيظهر الشريط على شاشات التبويبات
   وشاشاتها الفرعية، ويختفي في المباراة والدريفت ووضع المدرب وأي شاشة
   مالهاش علاقة بالتبويب اللي جاي منه. جوه التبويب الأساسي مفيش زر رجوع.
   كمان بيضيف padding سفلي عام عشان الشريط ما يغطيش حاجة وبيخفي زر الرجوع في   الشاشات الأساسية. تعديلات الشاشات نفسها (الرئيسية، فريقي، السوق) في ملفاتها.
   التحميل: يتضاف "js/14-tabbar.js" في قائمة السكريبتات في index.html بعد
   "js/13-team-identity.js"، ويتحط "./js/14-tabbar.js" في قائمة SHELL في sw.js. */
(function () {
     "use strict";
     if (window.__ggTabBar) return;

   var TABS = [
      { id: "home", label: "الرئيسية", icon: '<path d="M3.5 11 12 4l8.5 7v9a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z"/>' },
      { id: "team", label: "فريقي", icon: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 7.6 7.5 9.5 4.4-1.9 7.5-4.9 7.5-9.5V6z"/>' },
      { id: "play", label: "ابدأ اللعب", icon: '<path d="M8 5.5v13l11-6.5z"/>' },    { id: "market", label: "السوق", icon: '<path d="M5 8h14l-1.2 12H6.2zM9 8a3 3 0 0 1 6 0"/>' },
      { id: "acct", label: "حسابي", icon: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.5-4 3.8-6 7.5-6s7 2 7.5 6"/>' }
        ];

   /* شاشات فرعية بتفضل الشريط ظاهر عليها (باسم الدالة اللي في سجل التنقل) */
   var RELATED = {
          screenClubFormations: 1, screenOwnedClubFormations: 1, screenClubStore: 1, screenClubCoaches: 1,
          screenPacks: 1, screenPackDetails: 1, screenStarKeeperPackDetails: 1,    screenSeason: 1, screenClubModes: 1, screenDraftModes: 1, screenQuickMatch: 1, screenEvents: 1, screenFriends: 1, screenRecord: 1, screenTopup: 1, screenHow: 1
   };

   var CSS = [
          ":root{--gg-bar-h:68px;--gg-bar-gap:12px}",
          ".gg-tabbar{position:fixed;left:12px;right:12px;bottom:calc(var(--gg-bar-gap) + env(safe-area-inset-bottom,0px));height:var(--gg-bar-h);display:none;gap:4px;align-items:center;padding:6px;border-radius:26px;direction:ltr;z-index:900;max-width:520px;margin-inline:auto;",    "background:linear-gradient(180deg,rgba(15,44,30,.95) 0%,rgba(6,24,17,.97) 60%,rgba(4,16,12,.98) 100%);border:1.5px solid rgba(245,196,81,.32);box-shadow:0 18px 40px -14px rgba(0,0,0,.95),0 0 22px rgba(245,196,81,.12),inset 0 1px 0 rgba(255,255,255,.10);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}",
          "body.gg-bar-on .gg-tabbar{display:flex}",    ".gg-tab{flex:1;height:56px;border:0;border-radius:22px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:700 10.5px Cairo,sans-serif;color:#e8d8a8;background:transparent;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent;transition:background .15s,color .15s}",
          ".gg-tab svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linejoin:round;stroke-linecap:round;filter:drop-shadow(0 0 6px rgba(245,196,81,.28))}",
          ".gg-tab.on svg{filter:drop-shadow(0 1px 0 rgba(255,255,255,.5))}",    ".gg-tab.on{color:#3a2405;background:radial-gradient(120% 130% at 50% 0%,#fff3c4 0%,#f5c451 46%,#c98a14 100%);border:1px solid rgba(255,240,190,.95);box-shadow:0 0 0 1px rgba(4,21,13,.55),0 0 26px rgba(245,196,81,.6),inset 0 1px 0 rgba(255,255,255,.8),inset 0 0 14px rgba(255,255,255,.3)}",
          ".gg-tab.on svg{fill:rgba(58,36,5,.25);stroke:#3a2405;filter:none}",
          /* مساحة سفلية لكل الشاشات اللي عليها الشريط */
          "body.gg-bar-on #app{padding-bottom:calc(var(--gg-bar-h) + var(--gg-bar-gap) + 16px + env(safe-area-inset-bottom,0px)) !important}",
          /* مفيش رجوع جوه التبويب الأساسي */    "body[data-gg-root] .squad-screen .squad-back{visibility:hidden !important;pointer-events:none !important}",
          "body[data-gg-root] #app > .hdr #bk,body[data-gg-root] #app .play-menu #bk,body[data-gg-root] #ggc-back{display:none !important}"
        ].join("\n");

   var bar = null, lastTab = null, scheduled = false;

   function go(id) {
          try {
                   if (id === "home") return screenHome();
                   if (id === "team") return screenMyTeam();
                   if (id === "play") return screenModes();
                   if (id === "market") return openMarket("ALL", null, "home");      if (id === "acct") { if (window.ggCloud && typeof window.ggCloud.open === "function") window.ggCloud.open(); }
          } catch (e) { console.warn("tab bar:", e); }
   }

   function build() {
          if (bar) return;
          var st = document.createElement("style");
          st.id = "gg-tabbar-style";
          st.textContent = CSS;
          document.head.appendChild(st);
          bar = document.createElement("nav");
          bar.className = "gg-tabbar";
          bar.setAttribute("aria-label", "التنقل الرئيسي");
          TABS.forEach(function (t) {
                   var b = document.createElement("button");
                   b.type = "button";
                   b.className = "gg-tab";
                   b.dataset.tab = t.id;      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + t.icon + "</svg><span>" + t.label + "</span>";
                   b.addEventListener("click", function () { go(t.id); });
                   bar.appendChild(b);
          });
          document.body.appendChild(bar);
   }

   function topName() {
          try {
                   var f = _navStack[_navStack.length - 1];
                   return (f && f.name) || "";
          } catch (e) { return ""; }
   }

   /* بيرجّع { tab, root } أو null لو الشريط لازم يختفي */
   function classify() {
          var app = document.getElementById("app");
          if (!app) return null;
          if (app.querySelector("#match, .choice-draft-screen, [id^=\"ggm-\"]")) return null;    /* شاشات الموسم كلها (.ss) + تشكيلة الموسم (.ss-season-squad) + معاينة فريق
             في اللوبي (.ss-pv-screen) من غير تاب بار: الشريط مش بتاع المود ده، وكان
             بيغطي زراير الشاشة، ومساحة الـpadding السفلية بتتشال معاه */
       if (app.querySelector(".ss, .ss-squad-screen, .ss-season-squad, .ss-pv-screen")) return null;
          if (app.querySelector(".start-screen")) return { tab: "home", root: true };
          if (app.querySelector(".squad-screen")) return { tab: "team", root: true };
          if (app.querySelector(".play-menu") && topName() === "screenModes") return { tab: "play", root: true };    if (app.querySelector("#ggc-login, #ggc-signup, .ggc-account-card")) return { tab: "acct", root: true };
          if (app.querySelector("#market-wallet")) {
                   var ctx = null;
                   try { ctx = marketContext; } catch (e) { }
                   if (ctx && ctx.returnTo === "home" && !ctx.target) return { tab: "market", root: true };
                   return { tab: "team", root: false };
          }
          if (app.querySelector("#open-star-keeper-pack, [data-open-pack]")) return { tab: "home", root: true, packs: true };
          var tn = topName();
          if (tn === "screenClubModes" || tn === "screenDraftModes" || tn === "screenEvents") return { tab: "play", root: false };    if (RELATED[tn] && lastTab) return { tab: lastTab, root: false };
          return null;
   }

   function update() {
          scheduled = false;
          build();
          var c = classify();
          if (!c) {
                   document.body.classList.remove("gg-bar-on");
                   document.body.removeAttribute("data-gg-root");
                   return;
          }
          lastTab = c.tab;
          document.body.classList.add("gg-bar-on");
          if (c.root) document.body.setAttribute("data-gg-root", c.tab); else document.body.removeAttribute("data-gg-root");
          bar.querySelectorAll(".gg-tab").forEach(function (b) {
                   var on = b.dataset.tab === c.tab;
                   b.classList.toggle("on", on);      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
          });
   }

   function schedule() {
          if (scheduled) return;
          scheduled = true;
          requestAnimationFrame(update);
   }

   function start() {
          var app = document.getElementById("app");
          if (!app) return;
          build();
          new MutationObserver(schedule).observe(app, { childList: true });
          window.addEventListener("popstate", schedule);
          update();
   }

   window.__ggTabBar = { update: update, classify: classify };
     if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
