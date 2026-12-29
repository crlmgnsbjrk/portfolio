(function () {
  // Own visits stay out of Vercel Analytics: open /?me once per browser to switch counting off, /?me=on to switch it back
  try {
    const me = new URLSearchParams(location.search).get("me");
    if (me === "on") localStorage.removeItem("own-visit");
    else if (me !== null) localStorage.setItem("own-visit", "1");
    if (me !== null) alert(me === "on" ? "Dina besök räknas igen." : "Dina besök räknas inte i den här webbläsaren.");
    if (localStorage.getItem("own-visit")) (window.vaq = window.vaq || []).push(["beforeSend", () => null]);
  } catch (e) {}  // storage blocked: the visit is counted as usual

  const linkColors = ["#3604FE", "#24DD4F", "#F4452A", "#852AF4"];
  const randomColor = linkColors[Math.floor(Math.random() * linkColors.length)];
  document.documentElement.style.setProperty("--link-color", randomColor);

  const header = document.querySelector(".site-header");
  const year = document.getElementById("y");

  if (year) {
    year.textContent = String(new Date().getFullYear());
  }

  // Swap pixelated placeholders for the real image once it has loaded
  document.documentElement.classList.add("js");
  document.querySelectorAll("img[data-lqip]").forEach((img) => {
    const done = () => img.classList.add("is-loaded");
    if (img.complete && img.naturalWidth) done();
    else img.addEventListener("load", done, { once: true });
  });
  document.querySelectorAll("video[data-lqip]").forEach((video) => {
    const poster = new Image();
    poster.onload = () => video.classList.add("is-loaded");
    poster.src = video.poster;
  });

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Hover pan: the image follows the pointer inside its box; clip-path keeps it there.
  // Eased per frame here, not with CSS transitions: Safari stutters when every pointermove restarts one.
  if (!reducedMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const S = 1.06, D = 3, EASE = 0.08; // zoom, max drift in % (at most (S - 1) * 50 or an edge shows), share of the way per frame
    document.querySelectorAll("main img, .ph img").forEach((img) => {
      const cur = { x: 0, y: 0, s: 1 }, to = { x: 0, y: 0, s: 1 };
      let frame = 0;
      const tick = () => {
        let moving = false;
        for (const key in cur) {
          cur[key] += (to[key] - cur[key]) * EASE;
          if (Math.abs(to[key] - cur[key]) > 0.001) moving = true;
          else cur[key] = to[key];
        }
        const k = (v) => (50 - (50 + v) / cur.s).toFixed(3) + "%";
        img.style.transform = `translate(${cur.x.toFixed(3)}%, ${cur.y.toFixed(3)}%) scale(${cur.s.toFixed(4)})`;
        img.style.clipPath = `inset(${k(cur.y)} ${k(-cur.x)} ${k(-cur.y)} ${k(cur.x)})`;
        frame = moving ? requestAnimationFrame(tick) : 0;
      };
      const go = () => { if (!frame) frame = requestAnimationFrame(tick); };
      img.addEventListener("pointermove", (e) => {
        // Pointer position in the untransformed box, undoing the current translate + scale
        const r = img.getBoundingClientRect();
        const w = r.width / cur.s, h = r.height / cur.s;
        const c = (v) => Math.max(-0.5, Math.min(0.5, v));
        const px = c((e.clientX - (r.left + r.width / 2 - (cur.x / 100) * w)) / w);
        const py = c((e.clientY - (r.top + r.height / 2 - (cur.y / 100) * h)) / h);
        Object.assign(to, { x: -px * 2 * D, y: -py * 2 * D, s: S });
        go();
      });
      img.addEventListener("pointerleave", () => { Object.assign(to, { x: 0, y: 0, s: 1 }); go(); });
    });
  }
  initTextMode();
  initDitherCards();
  initTileShows();
  initBounce();
  initSoundToggles();
  initScrollShows();
  initMixGrids();
  initTicks();

  // Press T: the whole site as a 90s text-only browser would render it
  function initTextMode() {
    const root = document.documentElement;
    document.querySelectorAll("img, video").forEach((el) => {
      const label = el.tagName === "IMG" ? el.alt : el.getAttribute("aria-label");
      if (!label) return;
      const alt = document.createElement("span");
      alt.className = "text-mode-alt";
      alt.textContent = (el.tagName === "IMG" ? "[IMG] " : "[VIDEO] ") + label;
      (el.parentElement.tagName === "PICTURE" ? el.parentElement : el).after(alt);
    });
    const apply = (on) => {
      root.classList.toggle("text-mode", on);
      try {
        on ? sessionStorage.setItem("textMode", "1") : sessionStorage.removeItem("textMode");
      } catch (e) {}
    };
    try {
      if (sessionStorage.getItem("textMode")) apply(true);
    } catch (e) {}
    document.addEventListener("keydown", (e) => {
      if (e.key.toLowerCase() !== "t" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      apply(!root.classList.contains("text-mode"));
    });
  }

  // The marks between the marquee's items take turns being each of the glyphs
  function initTicks() {
    const marks = document.querySelectorAll(".contact-marquee .tick");
    if (!marks.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // \uFE0E: draw as text, never as a colour emoji
    const glyphs = ["✺", "✴\uFE0E", "⚡\uFE0E", "☯\uFE0E", "♥\uFE0E", "✩"];
    let turn = 0;
    window.setInterval(() => {
      turn++;
      marks.forEach((mark, i) => { mark.textContent = glyphs[(i + turn) % glyphs.length]; });
    }, 700);
  }

  // Mix grids: ten cells from data-tiles ("path/name": name.avif, or name.jpg where AVIF won't load);
  // every data-interval ms one random cell swaps to a picture not on show, once it has loaded.
  function initMixGrids() {
    document.querySelectorAll(".mix-grid[data-tiles]").forEach((grid) => {
      const pool = grid.dataset.tiles.trim().split(/\s+/).map((p) => "/" + p.replace(/^\//, ""));
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const probe = new Image();
      probe.onload = () => start(".avif");
      probe.onerror = () => start(".jpg");
      probe.src = pool[0] + ".avif";
      function start(ext) {
        const cells = pool.slice(0, 10).map((path) => {
          const img = document.createElement("img");
          img.alt = "";
          img.src = path + ext;
          grid.appendChild(img);
          return img;
        });
        if (reducedMotion || pool.length <= cells.length) return;
        let waiting = false;
        window.setInterval(() => {
          if (document.hidden || waiting) return;
          const shown = cells.map((c) => c.getAttribute("src"));
          const free = pool.map((p) => p + ext).filter((src) => !shown.includes(src));
          const src = free[Math.floor(Math.random() * free.length)];
          const cell = cells[Math.floor(Math.random() * cells.length)];
          const next = new Image();
          waiting = true;
          next.onload = next.onerror = () => { waiting = false; cell.src = src; };
          next.src = src;
        }, Number(grid.dataset.interval) || 400);
      }
    });
  }

  // Scroll slideshows: the sticky frame shows the picture for how far the section has scrolled.
  function initScrollShows() {
    document.querySelectorAll(".scroll-show").forEach((show) => {
      const figs = show.querySelectorAll("figure");
      const frame = show.querySelector(".scroll-show-frame");
      if (window.matchMedia("(max-width: 720px)").matches) { // phones: the standing versions, from data-portrait
        show.querySelectorAll("figure[data-portrait]").forEach((f) => {
          const p = f.dataset.portrait, img = f.querySelector("img"), src = f.querySelector("source");
          if (src) src.srcset = p + ".avif";
          img.src = p + ".jpg"; img.width = 1080; img.height = 1340; img.style.backgroundImage = "";
        });
      }
      const first = show.querySelector("img");
      // The frame takes the first picture's shape, so the sticky stretch ends right under it
      if (first && first.getAttribute("width")) frame.style.aspectRatio = first.getAttribute("width") + " / " + first.getAttribute("height");
      const step = () => 0.6 * window.innerHeight;  // scroll per picture
      let last = -1;
      const size = () => {
        document.documentElement.style.setProperty("--header-h", document.querySelector(".site-header").offsetHeight + "px");
        show.style.height = frame.offsetHeight + figs.length * step() + "px";
        const head = document.querySelector(".site-header").offsetHeight; // centre the frame in the space under the header
        frame.style.top = Math.max(head, (window.innerHeight + head - frame.offsetHeight) / 2) + "px";
      };
      const update = () => {
        const top = parseFloat(frame.style.top);
        const p = (top - show.getBoundingClientRect().top) / (figs.length * step());
        const i = Math.max(0, Math.min(figs.length - 1, Math.floor(p * figs.length)));
        if (i !== last) { figs.forEach((f, j) => f.classList.toggle("is-active", j === i)); last = i; }
      };
      size();
      update();
      window.addEventListener("scroll", update, { passive: true });
      window.addEventListener("resize", () => { size(); update(); });
    });
  }

  // Muted autoplay films (video[data-sound]) get a button that turns the sound on and starts over
  // Films: a small control box at the bottom right. Films marked data-play run muted while in view,
  // until someone pauses them or they end; ♪ turns sound on or off on films that have it.
  function initSoundToggles() {
    document.querySelectorAll("video[data-sound], video[data-play]").forEach((video) => {
      const box = document.createElement("div");
      box.className = "video-controls";
      if (video.hasAttribute("data-play")) {
        const play = document.createElement("button");
        play.type = "button";
        play.className = "sound-toggle play-toggle";
        const show = () => {
          play.textContent = video.paused ? "▶" : "";
          play.classList.toggle("is-playing", !video.paused);
          play.setAttribute("aria-label", video.paused ? "Play" : "Pause");
          play.title = play.getAttribute("aria-label");
        };
        let held = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const toggle = () => {
          held = !video.paused;
          if (video.paused) video.play();
          else video.pause();
        };
        video.addEventListener("ended", () => { held = true; });
        new IntersectionObserver(([entry]) => {
          if (!entry.isIntersecting) video.pause();
          else if (!held) video.play().catch(() => {});  // blocked (iOS low power): the ▶ is still there
        }, { threshold: 0.5 }).observe(video);
        play.addEventListener("click", toggle);
        video.addEventListener("click", toggle);
        video.style.cursor = "pointer";
        ["play", "pause", "ended", "volumechange"].forEach((ev) => video.addEventListener(ev, () => {
          show();
          if (sound) label();
        }));
        show();
        box.appendChild(play);
      }
      let sound = null;
      const label = () => {
        sound.classList.toggle("is-muted", video.muted);
        sound.setAttribute("aria-label", video.muted ? "Sound on" : "Sound off");
        sound.title = video.muted ? "Sound on" : "Sound off";
      };
      if (video.hasAttribute("data-sound")) {
        // Only the note is shown; struck through while muted. The label carries the words.
        sound = document.createElement("button");
        sound.type = "button";
        sound.className = "sound-toggle";
        sound.textContent = "♪";
        label();
        sound.addEventListener("click", () => {
          video.muted = !video.muted;
          if (!video.muted) {
            video.currentTime = 0;
            video.play();
          }
          label();
        });
        box.prepend(sound);
      }
      video.after(box);
    });
  }


  // Slideshows (.tile-show): data-tiles lists images, either "path/name" (name.avif + name.jpg) or a
  // full fallback file "path/name.jpg|png" (name.avif tried first). Each image loads just before it is
  // shown; data-shuffle mixes the order on every visit; data-interval sets ms per image (3000).
  function initTileShows() {
    document.querySelectorAll(".tile-show[data-tiles]").forEach((show) => {
      // Paths count from the site root, so slideshows work on pages in subfolders too
      let paths = show.dataset.tiles.trim().split(/\s+/).map((p) => (p.startsWith("/") ? p : "/" + p));
      if (show.hasAttribute("data-shuffle")) {
        for (let i = paths.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [paths[i], paths[j]] = [paths[j], paths[i]];
        }
      }
      const layers = paths.map((path) => {
        const layer = document.createElement("div");
        layer.className = "tile-layer";
        const ext = path.match(/\.(jpe?g|png)$/i);
        const base = ext ? path.slice(0, -ext[0].length) : path;
        const fallback = ext ? path : path + ".jpg";
        layer.dataset.bg =
          `image-set(url("${base}.avif") type("image/avif"), url("${fallback}") type("image/${ext && ext[1].toLowerCase() === "png" ? "png" : "jpeg"}"))`;
        layer.dataset.fallback = `url("${fallback}")`;
        show.appendChild(layer);
        return layer;
      });
      if (!layers.length) return;
      const load = (i) => {
        const layer = layers[i % layers.length];
        if (layer.style.backgroundImage) return;
        layer.style.backgroundImage = layer.dataset.bg;
        if (!layer.style.backgroundImage) layer.style.backgroundImage = layer.dataset.fallback;
      };
      let current = 0;
      load(0);
      load(1);
      layers[0].classList.add("is-active");
      if (layers.length < 2) return;
      const next = () => {
        layers[current].classList.remove("is-active");
        current = (current + 1) % layers.length;
        layers[current].classList.add("is-active");
        load(current + 1);
        // Let go of the picture before last, or phones run out of memory
        if (layers.length > 3) layers[(current + layers.length - 2) % layers.length].style.backgroundImage = "";
        if (show.dataset.fx === "projector") {
          // restart the flash: drop the class, force a reflow, add it again
          show.classList.remove("is-flashing");
          void show.offsetWidth;
          show.classList.add("is-flashing");
        }
      };
      // A bouncing slideshow (data-bounce) changes image when it hits an edge; the others on a timer
      show.addEventListener("tile-next", next);
      if (show.hasAttribute("data-bounce") && !reducedMotion) return;
      window.setInterval(() => {
        if (!document.hidden) next();
      }, Number(show.dataset.interval) || 3000);
    });
  }

  // An element drifting around the window like an old screensaver, bouncing off the edges.
  // A bouncing slideshow (.tile-show[data-bounce]) changes image on every bounce.
  function bounce(el, speed = 90) {
    if (reducedMotion) return;
    el.classList.add("is-bouncing");
    let x = Math.random() * Math.max(0, window.innerWidth - el.offsetWidth);
    let y = Math.random() * Math.max(0, window.innerHeight - el.offsetHeight);
    let dx = Math.random() < 0.5 ? -1 : 1;
    let dy = Math.random() < 0.5 ? -1 : 1;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const maxX = window.innerWidth - el.offsetWidth;
      const maxY = window.innerHeight - el.offsetHeight;
      x += dx * speed * dt;
      y += dy * speed * dt;
      let hit = false;
      if (x <= 0 || x >= maxX) {
        dx = x <= 0 ? 1 : -1;
        x = Math.max(0, Math.min(x, maxX));
        hit = true;
      }
      if (y <= 0 || y >= maxY) {
        dy = y <= 0 ? 1 : -1;
        y = Math.max(0, Math.min(y, maxY));
        hit = true;
      }
      if (hit) el.dispatchEvent(new Event("tile-next"));
      el.style.transform = `translate(${x}px, ${y}px)`;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function initBounce() {
    document.querySelectorAll(".tile-show[data-bounce]").forEach((show) => bounce(show));
  }


  // Card images turn into 1-bit Atkinson-dithered pictures on hover, like an old Mac screen
  function initDitherCards() {
    document.querySelectorAll(".card .thumb").forEach((thumb) => {
      const img = thumb.querySelector("img");
      if (!img) return;
      let canvas = null;
      thumb.addEventListener("mouseenter", () => {
        if (canvas || !img.complete || !img.naturalWidth) return;
        canvas = ditherImage(img, thumb.clientWidth, thumb.clientHeight);
        thumb.appendChild(canvas);
      });
    });
  }

  function ditherImage(img, boxW, boxH) {
    const pixel = 2; // each dither dot is 2x2 screen pixels
    const w = Math.max(1, Math.round(boxW / pixel));
    const h = Math.max(1, Math.round(boxH / pixel));
    const canvas = document.createElement("canvas");
    canvas.className = "dither";
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    // object-fit: cover
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);

    const image = ctx.getImageData(0, 0, w, h);
    const px = image.data;
    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      gray[i] = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2];
    }
    const spread = (x, y, err) => {
      if (x >= 0 && x < w && y < h) gray[y * w + x] += err;
    };
    const dark = [17, 17, 17];
    const light = [246, 246, 244];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const on = gray[i] >= 128;
        const err = (gray[i] - (on ? 255 : 0)) / 8;
        spread(x + 1, y, err);
        spread(x + 2, y, err);
        spread(x - 1, y + 1, err);
        spread(x, y + 1, err);
        spread(x + 1, y + 1, err);
        spread(x, y + 2, err);
        const c = on ? light : dark;
        px[i * 4] = c[0];
        px[i * 4 + 1] = c[1];
        px[i * 4 + 2] = c[2];
        px[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  if (!header) {
    return;
  }

  // Header text tone: the logo and the menu each turn black or white, whichever contrasts more with
  // what is actually behind them. Behind an image or video that is read from its embedded pixel
  // placeholder (see lqip.py), so light images get black text and dark ones white.
  const toneTargets = [header.querySelector(".brand"), header.querySelector("nav")].filter(Boolean);
  const placeholders = new WeakMap();

  function parseColor(color) {
    const match = color.match(/rgba?\(([^)]+)\)/);
    if (!match) {
      return null;
    }
    const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  }

  // Relative luminance (WCAG) of an sRGB colour, 0 = black, 1 = white
  function luminance(r, g, b) {
    const lin = (c) => {
      c /= 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  // Background colour of an element, blending semi-transparent layers onto what is below them
  function backgroundLuminance(el) {
    const layers = [];
    for (let current = el; current; current = current.parentElement) {
      const color = parseColor(window.getComputedStyle(current).backgroundColor);
      if (color && color[3] > 0) {
        layers.push(color);
        if (color[3] >= 1) break;
      }
    }
    let rgb = [255, 255, 255];
    for (let i = layers.length - 1; i >= 0; i--) {
      const [r, g, b, a] = layers[i];
      rgb = [r * a + rgb[0] * (1 - a), g * a + rgb[1] * (1 - a), b * a + rgb[2] * (1 - a)];
    }
    return luminance(rgb[0], rgb[1], rgb[2]);
  }

  // Luminance of an image or video at a point on screen, from its placeholder; null if the point
  // falls outside the picture (letterboxing) or the placeholder is not decoded yet
  function mediaLuminance(el, x, y) {
    const data = placeholders.get(el);
    if (!data) return null;
    const rect = el.getBoundingClientRect();
    const naturalW = Number(el.getAttribute("width")) || el.naturalWidth || el.videoWidth;
    const naturalH = Number(el.getAttribute("height")) || el.naturalHeight || el.videoHeight;
    if (!naturalW || !naturalH) return null;

    let w = rect.width;
    let h = rect.height;
    const fit = window.getComputedStyle(el).objectFit;
    if (fit === "cover" || fit === "contain") {
      const scaleX = rect.width / naturalW;
      const scaleY = rect.height / naturalH;
      const scale = fit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);
      w = naturalW * scale;
      h = naturalH * scale;
    }
    const u = (x - rect.left - (rect.width - w) / 2) / w;
    const v = (y - rect.top - (rect.height - h) / 2) / h;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;

    const i = (Math.floor(v * data.height) * data.width + Math.floor(u * data.width)) * 4;
    return luminance(data.data[i], data.data[i + 1], data.data[i + 2]);
  }

  function luminanceAt(x, y) {
    const under = document.elementsFromPoint(x, y).find((el) => el !== header && !header.contains(el));
    if (!under) return null;
    if (under.tagName === "IMG" || under.tagName === "VIDEO") {
      const fromMedia = mediaLuminance(under, x, y);
      if (fromMedia !== null) return fromMedia;
      return backgroundLuminance(under.parentElement);
    }
    return backgroundLuminance(under);
  }

  function updateHeaderColor() {
    toneTargets.forEach((target) => {
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      // A small grid of points over the text itself
      let sum = 0;
      let count = 0;
      for (const fx of [0.1, 0.5, 0.9]) {
        for (const fy of [0.3, 0.7]) {
          const value = luminanceAt(rect.left + rect.width * fx, rect.top + rect.height * fy);
          if (value !== null) {
            sum += value;
            count++;
          }
        }
      }
      if (!count) return;
      const L = sum / count;
      const dark = (L + 0.05) / 0.05 >= 1.05 / (L + 0.05); // black text contrasts more than white
      target.classList.toggle("tone-dark", dark);
      target.classList.toggle("tone-light", !dark);
    });
  }

  // Decode every placeholder once into pixels, then re-evaluate the header
  Promise.all(
    [...document.querySelectorAll("[data-lqip]")].map(
      (el) =>
        new Promise((resolve) => {
          const match = el.style.backgroundImage.match(/url\("?(data:[^")]+)"?\)/);
          if (!match) return resolve();
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            placeholders.set(el, ctx.getImageData(0, 0, canvas.width, canvas.height));
            resolve();
          };
          img.onerror = resolve;
          img.src = match[1];
        })
    )
  ).then(() => window.requestAnimationFrame(updateHeaderColor));

  const onScroll = () => window.requestAnimationFrame(updateHeaderColor);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  updateHeaderColor();
  initPortrait();
  initStockholmTime();
  initMenu();
  initFooterMarquee();
  initWorkRow();
  initThemeToggle();
  initLoops();

  // Typeface pages: a light/dark switch, remembered per visitor (the head sets it before paint)
  function initThemeToggle() {
    const button = document.querySelector(".theme-toggle");
    if (!button) return;
    const root = document.documentElement;
    const sync = () => {
      const dark = root.dataset.theme === "dark";
      button.setAttribute("aria-pressed", String(dark));
      button.textContent = dark ? "Light" : "Dark";
    };
    button.addEventListener("click", () => {
      const dark = root.dataset.theme !== "dark";
      if (dark) root.dataset.theme = "dark";
      else delete root.dataset.theme;
      try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch (e) {}
      sync();
    });
    sync();
  }

  // Clean Work page: a normal mouse wheel scrolls the project row sideways until it reaches an end
  function initWorkRow() {
    const row = document.querySelector(".work-row");
    if (!row) return;
    row.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;  // trackpads already scroll sideways
      const max = row.scrollWidth - row.clientWidth;
      if ((e.deltaY > 0 && row.scrollLeft < max - 1) || (e.deltaY < 0 && row.scrollLeft > 0)) {
        e.preventDefault();
        row.scrollBy({ left: e.deltaY, behavior: "auto" });
      }
    }, { passive: false });
  }

  // Clean start page: a hidden copy of the footer line makes the phone marquee loop seamlessly
  function initFooterMarquee() {
    const track = document.querySelector(".footer-track");
    if (!track) return;
    const copy = track.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    copy.querySelectorAll("a").forEach((a) => a.setAttribute("tabindex", "-1"));
    const time = track.querySelector("time");
    const copyTime = copy.querySelector("time");
    if (copyTime) copyTime.removeAttribute("id");
    track.after(copy);
    if (time && copyTime) {
      const sync = () => { copyTime.textContent = time.textContent; };
      new MutationObserver(sync).observe(time, { childList: true, characterData: true, subtree: true });
      sync();
    }
  }

  // Clean start page: the phone menu button opens the full-screen nav
  function initMenu() {
    const button = document.querySelector(".menu-toggle");
    if (!button) return;
    const setOpen = (open) => {
      document.body.classList.toggle("menu-open", open);
      button.setAttribute("aria-expanded", String(open));
      button.setAttribute("aria-label", open ? "Close menu" : "Menu");
    };
    button.addEventListener("click", () => setOpen(!document.body.classList.contains("menu-open")));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
  }

  // About: the portrait follows the pointer over the name; a click opens it in an overlay
  function initPortrait() {
    const link = document.querySelector("a[data-portrait], button[data-portrait]");
    if (!link) {
      return;
    }
    const src = link.dataset.portrait;
    const float = document.createElement("img");
    float.className = "portrait-float";
    float.src = src;
    float.alt = "";
    float.setAttribute("aria-hidden", "true");
    document.body.appendChild(float);
    // On screens with a pointer the portrait bounces around the window; touch screens show it inline
    if (window.matchMedia("(hover: hover)").matches) {
      float.classList.add("is-visible");
      const start = () => bounce(float, 110);
      if (float.complete) start();
      else float.addEventListener("load", start, { once: true });
    }

    const overlay = document.createElement("div");
    overlay.className = "portrait-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", "Portrait of Carl Magnus Björk");
    overlay.innerHTML = `<img src="${src}" alt="Carl Magnus Björk behind frosted glass, one hand against it"><button type="button" class="portrait-close" aria-label="Close">×</button>`;
    document.body.appendChild(overlay);
    const close = () => {
      overlay.classList.remove("is-open");
      if (window.matchMedia("(hover: hover)").matches) float.classList.add("is-visible");
      link.focus();
    };
    link.addEventListener("click", (e) => {
      e.preventDefault();
      float.classList.remove("is-visible");
      overlay.classList.add("is-open");
      overlay.querySelector("button").focus();
    });
    overlay.addEventListener("click", close);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && overlay.classList.contains("is-open")) close();
    });
  }

  // Muted looping films (Frames): Safari sometimes stops at the end or leaves a film paused after it
  // scrolls out of view, so restart on "ended" and play again whenever it is back on screen.
  function initLoops() {
    const play = (v) => v.play().catch(() => {});  // blocked (Low Power Mode): the poster stays
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting && e.target.paused) play(e.target);
    }));
    document.querySelectorAll("video[autoplay][loop]").forEach((v) => {
      v.muted = true;  // Safari only autoplays films it knows are muted
      v.addEventListener("ended", () => { v.currentTime = 0; play(v); });
      seen.observe(v);
    });
  }

  function initStockholmTime() {
    const time = document.getElementById("stockholm-time");
    if (!time) {
      return;
    }
    const formatter = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Stockholm",
      timeZoneName: "short",
    });

    function updateTime() {
      const now = new Date();
      time.textContent = formatter.format(now);
      time.dateTime = now.toISOString();
    }

    updateTime();
    window.setInterval(updateTime, 60000);
  }
})();
