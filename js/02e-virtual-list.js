/* ================= VIRTUAL LIST · 02e-virtual-list.js ================= */
/* قايمة طويلة بترسم عدد صغير من العناصر الأول، وبتزوّد اللي بعده لما المستخدم يقرب من آخر القايمة.
   مشتركة: أي شاشة عندها مئات/آلاف العناصر (السوق دلوقتي) تستخدمها بدل ما ترسم كل حاجة مرة واحدة.
   الاستخدام:
     const list = GGVirtualList.create({ container, pageSize: 48, renderItem: item => html });
     list.setItems(items);
   كل عنصر لازم يتحط عليه data-vlist-item عشان يتشال ويتعاد رسمه لوحده. */
(function () {
  "use strict";

  function create(options) {
    const container = options.container;
    if (!container) throw new Error("GGVirtualList: container مطلوب");
    const pageSize = Math.max(8, Number(options.pageSize) || 48);
    const renderItem = options.renderItem;
    const rootMargin = options.rootMargin || "2400px 0px";
    let items = [];
    let rendered = 0;
    let sentinel = null;
    let observer = null;

    function clearRendered() {
      const old = container.querySelectorAll("[data-vlist-item]");
      for (let i = 0; i < old.length; i++) old[i].remove();
      if (sentinel && sentinel.parentNode === container) sentinel.remove();
      sentinel = null;
    }

    function ensureSentinel() {
      if (sentinel && sentinel.parentNode === container) return sentinel;
      sentinel = document.createElement("div");
      sentinel.className = "gg-vlist-sentinel";
      sentinel.setAttribute("aria-hidden", "true");
      container.appendChild(sentinel);
      return sentinel;
    }

    function appendNext() {
      if (rendered >= items.length) return false;
      const slice = items.slice(rendered, rendered + pageSize);
      let html = "";
      for (let i = 0; i < slice.length; i++) html += renderItem(slice[i], rendered + i);
      rendered += slice.length;
      ensureSentinel().insertAdjacentHTML("beforebegin", html);
      return rendered < items.length;
    }

    /* لو أول صفحة مش مالية الشاشة، نكمّل لحد ما الشاشة تتملي أو القايمة تخلص */
    function fillViewport() {
      let guard = 0;
      while (rendered < items.length && sentinel && guard++ < 60) {
        if (sentinel.getBoundingClientRect().top > window.innerHeight + 2400) break;
        appendNext();
      }
    }

    function observe() {
      if (typeof IntersectionObserver !== "function") return;
      if (observer) observer.disconnect();
      observer = new IntersectionObserver(entries => {
        for (let i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          if (appendNext()) fillViewport();
        }
      }, { rootMargin });
      observer.observe(ensureSentinel());
    }

    function setItems(next) {
      items = Array.isArray(next) ? next.slice() : [];
      rendered = 0;
      clearRendered();
      appendNext();
      fillViewport();
      observe();
    }

    return {
      setItems,
      appendNext,
      renderedCount: () => rendered,
      total: () => items.length
    };
  }

  window.GGVirtualList = { create };
})();
