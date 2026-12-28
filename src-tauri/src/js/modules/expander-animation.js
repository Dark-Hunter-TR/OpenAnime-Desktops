// ============================================================================
// 📁 MODULE: Site Orijinal Expander Animasyonu (Paylaşılan)
// ─── Ayarlar sayfasındaki Svelte Expander bileşeninin açılma/kapanma
//    animasyonunu birebir uygular:
//    • süre: --fds-control-normal-duration * 2 (.25s -> 500ms)
//    • easing: cubicOut  ((t - 1)^3 + 1)
//    • .expander-content-anchor üzerinde height + opacity + padding/margin/
//      border-width ölçeklemesi (sitenin custom slide fonksiyonu)
//    • .expander-chevron svg: --fds-control-fast-duration ile 180° dönüş
// ============================================================================

(function () {
  if (window.__oaSiteExpander) return;

  function readDurationMs() {
    try {
      const raw = getComputedStyle(document.documentElement)
        .getPropertyValue("--fds-control-normal-duration")
        .trim();
      const value = parseFloat(raw);
      if (!isNaN(value) && value > 0) {
        return (raw.endsWith("ms") ? value : value * 1000) * 2;
      }
    } catch (_) {}
    return 500;
  }

  // Sitenin `ve` easing fonksiyonu: function ve(t){ const e=t-1; return e*e*e+1; }
  function cubicOut(t) {
    const e = t - 1;
    return e * e * e + 1;
  }

  function findScrollParent(node) {
    if (!node) return document.documentElement;
    let parent = node.parentNode;
    while (
      parent &&
      parent !== document.body &&
      parent !== document.documentElement
    ) {
      if (parent.scrollHeight > parent.clientHeight) {
        const style = window.getComputedStyle(parent);
        if (style.overflowY === "auto" || style.overflowY === "scroll") {
          return parent;
        }
      }
      parent = parent.parentNode;
    }
    return document.documentElement;
  }

  function readMetrics(el) {
    const cs = getComputedStyle(el);
    return {
      opacity: parseFloat(cs.opacity) || 0,
      height: parseFloat(cs.height) || 0,
      pt: parseFloat(cs.paddingTop) || 0,
      pb: parseFloat(cs.paddingBottom) || 0,
      mt: parseFloat(cs.marginTop) || 0,
      mb: parseFloat(cs.marginBottom) || 0,
      bt: parseFloat(cs.borderTopWidth) || 0,
      bb: parseFloat(cs.borderBottomWidth) || 0,
    };
  }

  function applyFrame(el, m, t) {
    el.style.setProperty("overflow", "hidden", "important");
    el.style.setProperty("opacity", `${Math.min(t * 20, 1) * m.opacity}`, "important");
    el.style.setProperty("height", `${t * m.height}px`, "important");
    el.style.setProperty("padding-top", `${t * m.pt}px`, "important");
    el.style.setProperty("padding-bottom", `${t * m.pb}px`, "important");
    el.style.setProperty("margin-top", `${t * m.mt}px`, "important");
    el.style.setProperty("margin-bottom", `${t * m.mb}px`, "important");
    el.style.setProperty("border-top-width", `${t * m.bt}px`, "important");
    el.style.setProperty("border-bottom-width", `${t * m.bb}px`, "important");
  }

  function clearFrame(el) {
    [
      "height",
      "opacity",
      "padding-top",
      "padding-bottom",
      "margin-top",
      "margin-bottom",
      "border-top-width",
      "border-bottom-width",
      "overflow",
    ].forEach((prop) => el.style.removeProperty(prop));
  }

  function updateChevron(card, chevron, expanded) {
    const svg =
      (chevron && (chevron.querySelector("svg") || (chevron.tagName === "svg" ? chevron : null))) ||
      card.querySelector(".expander-chevron svg");
    if (!svg) return;
    svg.style.setProperty(
      "transition",
      "transform var(--fds-control-fast-duration, 167ms) var(--fds-control-fast-out-slow-in-easing, cubic-bezier(0, 0, 0, 1))",
      "important",
    );
    svg.style.setProperty(
      "transform",
      expanded ? "rotate(180deg)" : "rotate(0deg)",
      "important",
    );
  }

  function animate(card, content, expanding, opts) {
    const state = (card.__oaExpanderAnim = card.__oaExpanderAnim || {
      raf: null,
      token: 0,
    });
    if (state.raf) cancelAnimationFrame(state.raf);
    const token = ++state.token;
    const duration = readDurationMs();
    const scrollParent = (opts && opts.scrollParent) || findScrollParent(card);

    // Doğal (tam) ölçüleri al
    clearFrame(content);
    if (expanding) {
      content.style.setProperty("display", "block", "important");
    }
    content.offsetHeight; // reflow
    const metrics = readMetrics(content);

    const startT = expanding ? 0 : 1;
    const endT = expanding ? 1 : 0;
    const startTime = performance.now();

    applyFrame(content, metrics, startT);

    function keepInView() {
      if (!scrollParent) return;
      const cardRect = card.getBoundingClientRect();
      const parentRect =
        scrollParent === document.documentElement ||
        scrollParent === document.body
          ? { bottom: window.innerHeight }
          : scrollParent.getBoundingClientRect();
      if (cardRect.bottom > parentRect.bottom) {
        const diff = cardRect.bottom - parentRect.bottom;
        if (
          scrollParent === document.documentElement ||
          scrollParent === document.body
        ) {
          window.scrollBy(0, diff);
        } else {
          scrollParent.scrollTop += diff;
        }
      }
    }

    function step(now) {
      if (token !== state.token) return;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = cubicOut(progress);
      applyFrame(content, metrics, startT + (endT - startT) * eased);
      if (expanding) keepInView();

      if (progress < 1) {
        state.raf = requestAnimationFrame(step);
        return;
      }

      state.raf = null;
      clearFrame(content);
      if (expanding) {
        content.style.setProperty("display", "block", "important");
        if (card.classList.contains("expanded")) {
          card.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      } else {
        content.style.setProperty("display", "none", "important");
      }
    }

    state.raf = requestAnimationFrame(step);
  }

  // Kartın başlığına (ve oka) sitenin orijinal aç/kapat animasyonunu bağlar.
  function bind(card, options) {
    const opts = options || {};
    const header = opts.header || (card && card.querySelector(".expander-header"));
    const content =
      opts.content || (card && card.querySelector(".expander-content-anchor"));
    const chevron =
      opts.chevron || (card && card.querySelector(".expander-chevron"));
    if (!card || !header || !content || header.dataset.oaExpanderBound === "1") {
      return;
    }
    header.dataset.oaExpanderBound = "1";

    updateChevron(card, chevron, false);

    header.addEventListener("click", () => {
      if (opts.beforeToggle) opts.beforeToggle();
      const expanded = !card.classList.contains("expanded");
      card.classList.toggle("expanded", expanded);
      header.setAttribute("aria-expanded", expanded ? "true" : "false");
      updateChevron(card, chevron, expanded);
      animate(card, content, expanded, opts);
      if (opts.onToggle) opts.onToggle(expanded);
    });

    if (chevron) {
      chevron.addEventListener("click", (e) => {
        e.stopPropagation();
        header.click();
      });
    }
  }

  window.__oaSiteExpander = { bind, animate, readDurationMs };
})();
