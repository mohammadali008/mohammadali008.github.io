(function () {
  document.documentElement.classList.add("js");

  const burger = document.getElementById("burger");
  const menu = document.getElementById("menu");
  const sheet = document.getElementById("mobile-sheet");
  const burgerIcon = burger?.querySelector("i");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function closeMenu() {
    menu?.classList.remove("is-open");
    sheet?.classList.remove("is-open");
    sheet?.setAttribute("hidden", "");
    burger?.setAttribute("aria-expanded", "false");
    burgerIcon?.classList.remove("fa-xmark");
    burgerIcon?.classList.add("fa-bars");
  }

  function openMenu() {
    sheet?.classList.add("is-open");
    sheet?.removeAttribute("hidden");
    menu?.classList.add("is-open");
    burger?.setAttribute("aria-expanded", "true");
    burgerIcon?.classList.remove("fa-bars");
    burgerIcon?.classList.add("fa-xmark");
  }

  burger?.addEventListener("click", () => {
    if (sheet?.classList.contains("is-open")) closeMenu();
    else openMenu();
  });

  sheet?.addEventListener("click", (e) => {
    if (e.target === sheet) closeMenu();
  });

  document.querySelectorAll(".menu a, .dock a").forEach((a) => a.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });

  const heroFrames = [...document.querySelectorAll("#hero-cine-bg img")];
  const frameImgs = [...document.querySelectorAll(".video-stage .reel-frame")];
  const dots = [...document.querySelectorAll(".video-dots button")];
  const tabs = [...document.querySelectorAll(".reel-tab[data-reel-index]")];
  const hotspots = [...document.querySelectorAll(".hotspot[data-reel-index]")];
  const caption = document.querySelector("[data-reel-caption]");
  const titles = JSON.parse(document.getElementById("reel-data")?.textContent || "[]");
  const toggleBtn = document.getElementById("reel-toggle");
  const exportBtn = document.getElementById("reel-export");
  const canvas = document.getElementById("reel-canvas");
  const stage = document.getElementById("video-stage") || document.querySelector(".video-stage");
  const scrub = document.getElementById("video-scrub");
  const progressEl = document.getElementById("reel-progress");

  const parallax = { x: 0, y: 0 };
  let images = [];
  let index = 0;
  let playing = true;
  let rafId;
  let slideStart = 0;
  let manualProgress = null;
  let scrubbing = false;
  const SLIDE_MS = 4800;

  function loadImages() {
    const urls = frameImgs.map((i) => i.getAttribute("src")).filter(Boolean);
    if (!urls.length) return Promise.resolve([]);
    return Promise.all(
      urls.map(
        (src) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
          })
      )
    ).then((loaded) => {
      images = loaded;
      return loaded;
    });
  }

  function draw(ctx, w, h, imgA, imgB, progress, px, py) {
    ctx.fillStyle = "#060508";
    ctx.fillRect(0, 0, w, h);
    const cover = (img, scale, alpha, ox, oy) => {
      if (!img?.width) return;
      const ir = img.width / img.height;
      const cr = w / h;
      let dw, dh;
      if (ir > cr) {
        dh = h * scale;
        dw = dh * ir;
      } else {
        dw = w * scale;
        dh = dw / ir;
      }
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, (w - dw) / 2 + ox, (h - dh) / 2 + oy, dw, dh);
      ctx.globalAlpha = 1;
    };
    const fade = Math.min(1, Math.max(0, (progress - 0.68) / 0.32));
    const ox = px * w * 0.05;
    const oy = py * h * 0.05;
    cover(imgA, 1.08 - progress * 0.08, 1 - fade, ox, oy);
    if (fade > 0) cover(imgB, 1.14 - progress * 0.08, fade, ox * 1.15, oy * 1.15);

    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "rgba(255,46,26,0.07)");
    g.addColorStop(0.5, "rgba(255,122,24,0.05)");
    g.addColorStop(1, "rgba(37,99,235,0.08)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function resizeCanvas() {
    if (!canvas || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(640, Math.floor(rect.width * dpr));
    canvas.height = Math.max(360, Math.floor(rect.height * dpr));
  }

  function syncUI() {
    if (!images.length) return;
    heroFrames.forEach((f, i) => f.classList.toggle("is-active", i === index));
    dots.forEach((d, i) => d.classList.toggle("is-active", i === index));
    tabs.forEach((t, i) => t.classList.toggle("is-active", i === index));
    hotspots.forEach((h, i) => h.classList.toggle("is-active", i === index));
    if (caption && titles[index]) {
      caption.querySelector("h3").textContent = titles[index].title;
      caption.querySelector("p").textContent = titles[index].text;
    }
  }

  function setSlide(next, resetClock = true) {
    if (!images.length) return;
    index = (next + images.length) % images.length;
    syncUI();
    if (resetClock) {
      slideStart = 0;
      manualProgress = null;
    }
  }

  function getProgress(now) {
    if (manualProgress !== null) return manualProgress;
    if (!slideStart) slideStart = now;
    return Math.min(1, (now - slideStart) / SLIDE_MS);
  }

  function paint(now) {
    if (!canvas || !images.length) return;
    const progress = getProgress(now);
    const next = (index + 1) % images.length;
    const ctx = canvas.getContext("2d");
    draw(ctx, canvas.width, canvas.height, images[index], images[next], progress, parallax.x, parallax.y);
    const total = (index + progress) / images.length;
    if (progressEl) progressEl.style.width = `${total * 100}%`;
    if (scrub) scrub.setAttribute("aria-valuenow", String(Math.round(total * 100)));

    if (playing && !reduce && manualProgress === null && progress >= 1) {
      setSlide(index + 1);
      slideStart = now;
    }
  }

  function tick(now) {
    if (!playing || reduce) return;
    paint(now);
    rafId = requestAnimationFrame(tick);
  }

  function startSlideshow() {
    cancelAnimationFrame(rafId);
    if (playing && !reduce && images.length) rafId = requestAnimationFrame(tick);
    else paint(performance.now());
  }

  function jumpTo(i) {
    setSlide(i);
    startSlideshow();
  }

  dots.forEach((dot, i) => dot.addEventListener("click", () => jumpTo(i)));
  tabs.forEach((tab) => tab.addEventListener("click", () => jumpTo(Number(tab.dataset.reelIndex))));
  hotspots.forEach((h) => h.addEventListener("click", () => jumpTo(Number(h.dataset.reelIndex))));

  stage?.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    parallax.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    parallax.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    if (!playing || reduce) paint(performance.now());
  });

  function scrubTo(clientX) {
    if (!scrub || !images.length) return;
    const rect = scrub.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const total = ratio * images.length;
    const newIndex = Math.min(images.length - 1, Math.floor(total));
    const frac = total - newIndex;
    if (newIndex !== index) setSlide(newIndex, false);
    manualProgress = frac;
    slideStart = performance.now();
    paint(performance.now());
  }

  scrub?.addEventListener("pointerdown", (e) => {
    scrubbing = true;
    scrub.setPointerCapture(e.pointerId);
    playing = false;
    toggleBtn?.querySelector("i")?.classList.replace("fa-pause", "fa-play");
    scrubTo(e.clientX);
  });
  scrub?.addEventListener("pointermove", (e) => {
    if (scrubbing) scrubTo(e.clientX);
  });
  scrub?.addEventListener("pointerup", () => {
    scrubbing = false;
    manualProgress = null;
    playing = true;
    toggleBtn?.querySelector("i")?.classList.replace("fa-play", "fa-pause");
    slideStart = performance.now();
    startSlideshow();
  });

  toggleBtn?.addEventListener("click", () => {
    playing = !playing;
    const icon = toggleBtn.querySelector("i");
    icon?.classList.toggle("fa-pause", playing);
    icon?.classList.toggle("fa-play", !playing);
    if (playing) startSlideshow();
    else {
      cancelAnimationFrame(rafId);
      paint(performance.now());
    }
  });

  exportBtn?.addEventListener("click", () => {
    if (!canvas?.captureStream || !images.length) return;
    exportBtn.disabled = true;
    const wasPlaying = playing;
    playing = true;
    manualProgress = null;
    startSlideshow();
    const rec = new MediaRecorder(canvas.captureStream(30), {
      mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm",
      videoBitsPerSecond: 4_500_000,
    });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(chunks, { type: "video/webm" }));
      a.download = exportBtn.dataset.exportName || "macv-reel-fa.webm";
      a.click();
      exportBtn.disabled = false;
      playing = wasPlaying;
      startSlideshow();
    };
    rec.start();
    setTimeout(() => rec.stop(), SLIDE_MS * images.length + 500);
  });

  window.addEventListener("resize", () => {
    resizeCanvas();
    startSlideshow();
  });

  loadImages()
    .then(() => {
      resizeCanvas();
      setSlide(0);
      startSlideshow();
    })
    .catch(() => {});

  document.querySelectorAll(".reveal, .skills").forEach((el) => {
    new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-inview");
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.12 }
    ).observe(el);
  });

  const navLinks = [
    ...document.querySelectorAll('.rail-nav a[href^="#"], .dock a[href^="#"], .menu a[href^="#"]'),
  ];
  const sectionIds = [...new Set(navLinks.map((l) => l.getAttribute("href")).filter((h) => h?.startsWith("#")))];
  const sections = sectionIds.map((id) => document.querySelector(id)).filter(Boolean);

  if (sections.length) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = `#${entry.target.id}`;
          navLinks.forEach((link) => link.classList.toggle("is-active", link.getAttribute("href") === id));
        });
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0 }
    );
    sections.forEach((s) => spy.observe(s));
  }
})();
