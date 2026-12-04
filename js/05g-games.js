/* ================= شاشة "ابدأ اللعب" — كل أوضاع اللعب ================= */
/* ملف مستقل بيملك شاشة اختيار طريقة اللعب بس (الأوضاع نفسها في ملفاتها):
   مباريات تشكيلتي · وضع المدرب · دريفت الكروت · الأحداث والبطولات.
   الاسم العام screenModes() لسه شغال زي ما هو لأن ملفات تانية بتناديه،
   والوحدة نفسها متاحة كـ window.GGGames. */
    function screenModes() {
      gameLive = false;
      cancelGameTimers(); killNet();
      _origPush(screenModes);
      app.innerHTML = `
  <main class="play-menu">
    <header class="hdr"><div class="l"><span class="pos">اختار طريقة اللعب</span></div><button class="btn g sm" id="bk">رجوع</button></header>
    <button class="play-club-card" id="mClub"><span class="play-mode-icon">🏟️</span><span class="play-mode-copy"><b>ديفيجن</b></span><span class="play-mode-arrow">‹</span></button>
    <button class="play-club-card secondary" id="mCoach"><span class="play-mode-icon">🎯</span><span class="play-mode-copy"><b>وضع المدرب</b></span><span class="play-mode-arrow">‹</span></button>
    <button class="play-club-card secondary" id="mDraft"><span class="play-mode-icon">🃏</span><span class="play-mode-copy"><b>دريفت الكروت</b></span><span class="play-mode-arrow">‹</span></button>
    <button class="play-club-card secondary" id="mEvents"><span class="play-mode-icon">🏆</span><span class="play-mode-copy"><b>الأحداث والبطولات</b></span><span class="play-mode-arrow">‹</span></button>
  </main>`;
      $("bk").onclick = screenHome;
      $("mClub").onclick = () => { if (window.ggLeague) window.ggLeague.open(); else screenClubModes(); };
      $("mCoach").onclick = () => {
        if (window.ggCoach && typeof window.ggCoach.open === "function") window.ggCoach.open();
      };
      $("mDraft").onclick = screenDraftModes;
      $("mEvents").onclick = screenEvents;
    }

    /* الوحدة: نفس الشاشة من مكان واحد واضح */
    window.GGGames = {
      screen: screenModes,
      modes: [
        { id: "club", label: "مباريات تشكيلتي" },
        { id: "coach", label: "وضع المدرب" },
        { id: "draft", label: "دريفت الكروت" },
        { id: "events", label: "الأحداث والبطولات" }
      ]
    };
