(function () {
  "use strict";

  const root = document.documentElement;
  const header = document.getElementById("siteHeader");
  const progressBar = document.getElementById("readingProgress");
  const nav = document.getElementById("siteNav");
  const menuToggle = document.getElementById("menuToggle");
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));
  const sections = Array.from(document.querySelectorAll("main section[id]"));
  const themeToggle = document.getElementById("themeToggle");
  const themeLabel = document.getElementById("themeLabel");
  const themeColorMeta = document.getElementById("themeColorMeta");
  const copyrightYear = document.getElementById("copyrightYear");
  const headerPrintBtn = document.getElementById("headerPrintBtn");
  const resumePrintBtn = document.getElementById("resumePrintBtn");

  if (copyrightYear) {
    copyrightYear.textContent = String(Math.max(2026, new Date().getFullYear()));
  }

  // Restore saved reading theme (Paper default)
  const savedTheme = localStorage.getItem("preferred-theme");
  if (savedTheme === "ink" || savedTheme === "paper") {
    root.setAttribute("data-theme", savedTheme);
  }
  updateThemeLabel();

  function updateThemeLabel() {
    const current = root.getAttribute("data-theme");
    themeLabel.textContent = current === "ink" ? "Paper" : "Ink";
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        "content",
        current === "ink" ? "#161513" : "#faf8f4"
      );
    }
    themeToggle.setAttribute(
      "aria-label",
      current === "ink" ? "Switch to light paper theme" : "Switch to dark ink theme"
    );
  }

  themeToggle.addEventListener("click", function () {
    const next = root.getAttribute("data-theme") === "ink" ? "paper" : "ink";
    root.setAttribute("data-theme", next);
    localStorage.setItem("preferred-theme", next);
    updateThemeLabel();
  });

  // Mobile navigation toggle
  menuToggle.addEventListener("click", function () {
    const isOpen = nav.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  });

  navLinks.forEach(function (link) {
    link.addEventListener("click", function () {
      nav.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });

  // Print / Save Resume PDF
  function printResume() {
    window.print();
  }

  headerPrintBtn.addEventListener("click", printResume);
  resumePrintBtn.addEventListener("click", printResume);

  // Scroll progress bar, header hairline & accurate active nav link
  function updateActiveNav(scrollTop) {
    const headerOffset = header.offsetHeight || 68;
    const probeY = scrollTop + headerOffset + window.innerHeight * 0.25;
    let activeId = "";

    // Clear active underline while at the hero above the first section
    if (sections.length && probeY >= sections[0].offsetTop) {
      sections.forEach(function (section) {
        if (probeY >= section.offsetTop) {
          activeId = section.getAttribute("id") || "";
        }
      });
    }

    // Highlight Contact when scrolled to the bottom of the page
    const atBottom =
      window.innerHeight + scrollTop >=
      document.documentElement.scrollHeight - 8;
    if (atBottom && sections.length) {
      activeId = sections[sections.length - 1].getAttribute("id") || activeId;
    }

    navLinks.forEach(function (link) {
      link.classList.toggle(
        "active",
        activeId !== "" && link.getAttribute("href") === "#" + activeId
      );
    });
  }

  function onScroll() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight =
      document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;

    progressBar.style.width = pct + "%";
    header.classList.toggle("scrolled", scrollTop > 12);
    updateActiveNav(scrollTop);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Subtle reveal on scroll
  if ("IntersectionObserver" in window) {
    const reveals = Array.from(document.querySelectorAll(".reveal"));
    const revealObserver = new IntersectionObserver(
      function (entries, observer) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -20px 0px", threshold: 0.02 }
    );

    reveals.forEach(function (el) {
      revealObserver.observe(el);
    });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) {
      el.classList.add("visible");
    });
  }

  // Copy to clipboard buttons (email / phone)
  document.querySelectorAll(".copy-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const value = btn.getAttribute("data-copy");
      if (!value) return;

      const onSuccess = function () {
        const original = btn.textContent;
        btn.textContent = "Copied";
        btn.classList.add("copied");
        window.setTimeout(function () {
          btn.textContent = original;
          btn.classList.remove("copied");
        }, 1600);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(onSuccess).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }

      function fallbackCopy() {
        const area = document.createElement("textarea");
        area.value = value;
        area.setAttribute("readonly", "");
        area.style.position = "absolute";
        area.style.left = "-9999px";
        document.body.appendChild(area);
        area.select();
        try {
          document.execCommand("copy");
          onSuccess();
        } catch (err) {
          // Ignore silently
        }
        document.body.removeChild(area);
      }
    });
  });
})();
