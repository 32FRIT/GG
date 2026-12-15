/* ================= NAVIGATION (Android back + iOS swipe) ================= */
    let _navStack = [screenHome];
    let _navKeys = [screenHome];
    let _navBackRender = false;
    let _navConfirmRestore = false;
    /* Screens restored by the browser back button must not push another entry,
       otherwise history grows on every back press. */
    let _navReplace = false;
    const _origPush = (fn, key) => {
      const id = key || fn;
      if (_navBackRender || _navKeys[_navKeys.length - 1] === id) return;
      /* شاشة بتحوّل لشاشة تانية (مفيش موسم، مفيش فريق...): بنستبدل الصفحة الحالية
         بدل ما نضيف صفحة زيادة، عشان الرجوع ما يقفش على نفس الشاشة مرتين. */
      if (_navReplace && _navStack.length) {
        _navStack[_navStack.length - 1] = fn;
        _navKeys[_navKeys.length - 1] = id;
        return;
      }
      history.pushState({}, "");
      _navStack.push(fn);
      _navKeys.push(id);
    };
    function navRedirect(fn) {
      if (typeof fn !== "function") return;
      _navReplace = true;
      try { fn(); } finally { _navReplace = false; }
    }
    /* زرار «رجوع» في أي شاشة بيرجع لآخر صفحة اتفتحت فعلًا (من سجل التنقل نفسه)،
       مش لشاشة ثابتة مكتوبة في الكود. history.back() بيشغّل نفس popstate اللي
       زرار رجوع الموبايل بيشغّله، فالسجل والشاشات بيفضلوا متطابقين.
       fallback بيتنفّذ بس لما يبقى مفيش صفحة قبلها (الشاشة الأولى). */
    function navBack(fallback) {
      const fb = (typeof fallback === "function") ? fallback : screenHome;
      try {
        if (_navStack.length > 1) { history.back(); return; }
      } catch (e) { }
      fb();
    }
    window.addEventListener("popstate", () => {
      if (_navConfirmRestore) {
        _navConfirmRestore = false;
        return;
      }
      /* Leaving mid-match would drop the game without telling the opponent
         or clearing timers, so ask first and tear the match down properly. */
      if (gameInProgress()) {
        if (!confirm("متأكد إنك عايز تنسحب من المباراة؟")) {
          _navConfirmRestore = true;
          history.forward();
          return;
        }
        quitActiveGame();
      }
      /* أي بحث أونلاين شغال لازم يتقفل هنا، وإلا مؤقتاته هترجّع اللاعب
         لشاشة الليج بعد شوية وهو واقف في مكان تاني. */
      try { if (window.ggLeague && typeof window.ggLeague.abort === "function") window.ggLeague.abort(); } catch (e) { }
      if (_navStack.length <= 1) return;
      _navStack.pop();
      _navKeys.pop();
      const prev = _navStack[_navStack.length - 1] || screenHome;
      _navBackRender = true;
      try { prev(); } finally { _navBackRender = false; }
    });
    let _swipeStartX = 0, _swipeStartY = 0;
    document.addEventListener("touchstart", e => {
      _swipeStartX = e.touches[0].clientX;
      _swipeStartY = e.touches[0].clientY;
    }, { passive: true });
    document.addEventListener("touchend", e => {
      const dx = e.changedTouches[0].clientX - _swipeStartX;
      const dy = Math.abs(e.changedTouches[0].clientY - _swipeStartY);
      if (_swipeStartX < 30 && dx > 60 && dy < 80) history.back();
    }, { passive: true });


/* ================= BOOT ================= */
    history.replaceState({}, "");
    if (!window.__GG_BOOT_ERROR) screenHome();

  
