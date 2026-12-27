/* Syncora — "Reel & Ember" motion layer
 * 1. Film-leader splash countdown (3-2-1) that pairs with the logo reveal.
 * 2. Duplicates the marquee strip so the loop is seamless in both directions.
 * 3. Quiet scroll state on the landing header.
 * Strictly transform/opacity/text updates, reduced-motion safe, no layout reads in loops.
 */
(function initReelRoom() {
  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 1. Leader countdown
  const counter = document.getElementById("rr-leader-count");
  if (counter) {
    if (prefersReduced) {
      counter.textContent = "3";
    } else {
      let n = 3;
      counter.textContent = String(n);
      const tick = window.setInterval(() => {
        n -= 1;
        if (n <= 0) {
          window.clearInterval(tick);
          counter.textContent = "1";
          return;
        }
        counter.textContent = String(n);
      }, 300);
    }
  }

  // 2. Marquee: repeat the phrase list once more so -50% loops with no seam
  const track = document.getElementById("rr-marquee-track");
  if (track) {
    const items = Array.from(track.children);
    items.forEach((node) => {
      const clone = node.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      if (!clone.hasAttribute("data-i18n")) {
        // i18n applies on language change through the shared observer below
      }
      track.appendChild(clone);
    });
  }

  // 3. Header hairline state on scroll (rAF-throttled, class only)
  const header = document.querySelector(".studio-header");
  if (header) {
    let raf = 0;
    const update = () => {
      raf = 0;
      header.classList.toggle("rr-scrolled", window.scrollY > 8);
    };
    window.addEventListener(
      "scroll",
      () => {
        if (!raf) raf = window.requestAnimationFrame(update);
      },
      { passive: true }
    );
    update();
  }

  // 4. Keyboard users: "/" jumps to the lobby search when the lobby is visible
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
    const lobby = document.getElementById("lobby-view");
    if (!lobby || lobby.classList.contains("hidden")) return;
    const target = event.target;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    const search = document.getElementById("rooms-search-input");
    if (search && search.offsetParent !== null) {
      event.preventDefault();
      search.focus();
    }
  });
})();
