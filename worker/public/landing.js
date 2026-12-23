(() => {
  "use strict";

  const root = document.documentElement;
  const header = document.getElementById("siteHeader");
  const menuToggle = document.getElementById("menuToggle");
  const mobileNav = document.getElementById("mobileNav");
  const year = document.getElementById("currentYear");
  const previewTabs = Array.from(document.querySelectorAll("[data-preview-tab]"));
  const previewPanels = Array.from(document.querySelectorAll("[data-preview-panel]"));
  const previewTitle = document.getElementById("previewTitle");
  const previewDescription = document.getElementById("previewDescription");
  const previewCopy = {
    script: {
      title: "Script workspace",
      description: "Source dan versi, tersusun dalam satu tempat."
    },
    pixel: {
      title: "Pixel Lab",
      description: "Ruang eksplorasi untuk ide visual dan aset kreatif."
    }
  };

  if (year) year.textContent = String(new Date().getFullYear());

  function setPreview(name) {
    const active = previewCopy[name] ? name : "script";
    previewTabs.forEach((tab) => {
      const selected = tab.dataset.previewTab === active;
      tab.classList.toggle("is-active", selected);
      tab.setAttribute("aria-pressed", String(selected));
    });
    previewPanels.forEach((panel) => {
      panel.hidden = panel.dataset.previewPanel !== active;
    });
    if (previewTitle) previewTitle.textContent = previewCopy[active].title;
    if (previewDescription) previewDescription.textContent = previewCopy[active].description;
  }

  previewTabs.forEach((tab) => {
    tab.addEventListener("click", () => setPreview(tab.dataset.previewTab));
  });

  function closeMobileNav(restoreFocus) {
    if (!menuToggle || !mobileNav) return;
    mobileNav.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Buka navigasi");
    if (restoreFocus) menuToggle.focus();
  }

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener("click", () => {
      const opening = mobileNav.hidden;
      mobileNav.hidden = !opening;
      menuToggle.setAttribute("aria-expanded", String(opening));
      menuToggle.setAttribute("aria-label", opening ? "Tutup navigasi" : "Buka navigasi");
      if (opening) {
        const firstLink = mobileNav.querySelector("a");
        if (firstLink) firstLink.focus();
      }
    });

    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => closeMobileNav(false));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !mobileNav.hidden) closeMobileNav(true);
    });

    document.addEventListener("click", (event) => {
      if (mobileNav.hidden || mobileNav.contains(event.target) || menuToggle.contains(event.target)) return;
      closeMobileNav(false);
    });
  }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const revealItems = Array.from(document.querySelectorAll("[data-reveal]"));
  if (!reduceMotion && "IntersectionObserver" in window && revealItems.length) {
    root.classList.add("has-motion");
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        currentObserver.unobserve(entry.target);
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -6% 0px" });
    revealItems.forEach((item) => observer.observe(item));
  }

  if (header) {
    let framePending = false;
    const updateHeader = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
      framePending = false;
    };
    window.addEventListener("scroll", () => {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(updateHeader);
    }, { passive: true });
    updateHeader();
  }

  setPreview("script");
})();
