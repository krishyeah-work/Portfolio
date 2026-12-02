// intro.js — the homepage intro ([data-ripple]) and the ways to reach me.
// - On the first visit in a session the words come into focus one after another (home.css); the contact row and the
//   work follow straight after. Later in the same visit Home is simply there, and clicking my name at the top while on
//   Home glides back to the top instead of reloading the page and playing it all again.
// - With a mouse or trackpad, letters near the pointer thicken in a soft swell along that line only and ease back as
//   it moves on. They thicken with an outline stroke, which never changes their width, so nothing around them moves.
// - Hovering Email shows the address with a Copy button.
// Holds still for reduced motion.

(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- the intro plays once per visit ----------
  try { sessionStorage.setItem("introPlayed", "1"); } catch (e) { /* storage blocked: it plays each time */ }

  // ---------- my name, on Home: back to the top, no reload ----------
  // Click it a few times in a row (3 within 3 s) and a small note says you're already here.
  const brand = document.querySelector(".brand");
  let brandClicks = [], noteTimer = 0;
  brand?.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // a new tab still works as usual
    e.preventDefault();
    if (location.hash) history.replaceState(null, "", location.pathname);
    scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    const now = Date.now();
    brandClicks = brandClicks.filter((t) => now - t < 3000).concat(now);
    if (brandClicks.length < 3) return;
    brandClicks = [];
    let note = document.querySelector(".home-note");
    if (!note) {
      note = document.createElement("span");
      note.className = "home-note"; note.setAttribute("role", "status");
      brand.parentElement.append(note);
    }
    note.textContent = "You're already home 🙂";
    note.classList.remove("is-on"); void note.offsetWidth; note.classList.add("is-on");
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => note.classList.remove("is-on"), 2200);
  });

  // ---------- copy the email address ----------
  // on touch screens a tap on Email opens the address and Copy button instead of the mail app; tapping elsewhere closes it
  if (matchMedia("(hover: none)").matches) {
    document.querySelectorAll(".mail").forEach((mail) => {
      mail.querySelector("a").addEventListener("click", (e) => { e.preventDefault(); mail.classList.toggle("is-open"); });
      document.addEventListener("pointerdown", (e) => { if (!mail.contains(e.target)) mail.classList.remove("is-open"); });
    });
  }
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    let timer = 0;
    btn.addEventListener("click", async () => {
      const value = btn.dataset.copy;
      try { await navigator.clipboard.writeText(value); }
      catch (e) {
        const field = Object.assign(document.createElement("textarea"), { value });
        field.style.cssText = "position:fixed;opacity:0";
        document.body.append(field); field.select(); document.execCommand("copy"); field.remove();
      }
      btn.textContent = "Copied";
      btn.classList.add("is-done");
      clearTimeout(timer);
      timer = setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("is-done"); }, 1600);
    });
  });

  // ---------- the intro paragraph ----------
  const text = document.querySelector("[data-ripple]");
  if (!text) { root.classList.remove("intro-wait"); return; }
  const ripple = matchMedia("(hover: hover) and (pointer: fine)").matches && !reduce;

  // wrap each word (and, for the ripple, each letter) in a span; links, spaces and line breaks stay as they are
  const letters = [];
  let words = 0;
  const split = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) { split(child); continue; }
      if (child.nodeType !== 3 || !child.textContent.trim()) continue;
      const frag = document.createDocumentFragment();
      for (const part of child.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(part); continue; }
        const w = document.createElement("span");
        w.className = "w";
        w.style.setProperty("--wi", words++);
        if (ripple) {
          for (const ch of part) { const c = document.createElement("span"); c.className = "c"; c.textContent = ch; w.append(c); letters.push(c); }
        } else w.textContent = part;
        frag.append(w);
      }
      child.replaceWith(frag);
    }
  };
  split(text);
  root.classList.remove("intro-wait");
  if (!ripple) return;

  // where each letter sits, relative to the text block, grouped into lines
  let boxes = null, lines = [];
  const layout = () => {
    const base = text.getBoundingClientRect(), byLine = new Map();
    boxes = letters.map((c) => {
      const r = c.getBoundingClientRect(), line = Math.round(r.top - base.top);
      byLine.set(line, (r.top + r.bottom) / 2 - base.top);
      return { x: r.left - base.left + r.width / 2, line };
    });
    lines = [...byLine];
  };

  const now = new Float32Array(letters.length), aim = new Float32Array(letters.length);
  let line = null, px = 0, raf = 0, last = 0;
  const target = () => {
    const spread = parseFloat(getComputedStyle(text).fontSize) * 1.5; // the swell reaches about three letters either side
    for (let i = 0; i < letters.length; i++) aim[i] = boxes[i].line === line ? Math.exp(-(((boxes[i].x - px) / spread) ** 2)) : 0;
  };
  const tick = (t) => {
    const ease = 1 - Math.pow(0.86, Math.min(4, (t - (last || t - 16.7)) / 16.7)); // same feel at 60 and 120 frames a second
    last = t;
    let busy = false;
    for (let i = 0; i < letters.length; i++) {
      const d = aim[i] - now[i];
      if (!d) continue;
      if (Math.abs(d) < 0.004) now[i] = aim[i];
      else { now[i] += d * ease; busy = true; }
      if (now[i]) letters[i].style.setProperty("--t", now[i].toFixed(3));
      else letters[i].style.removeProperty("--t");
    }
    raf = busy ? requestAnimationFrame(tick) : 0;
    if (!busy) last = 0;
  };
  const run = () => { if (!raf) raf = requestAnimationFrame(tick); };

  text.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    if (!boxes) layout();
    const r = text.getBoundingClientRect(), y = e.clientY - r.top;
    px = e.clientX - r.left;
    let best = Infinity;
    for (const [key, mid] of lines) if (Math.abs(mid - y) < best) { best = Math.abs(mid - y); line = key; }
    target();
    run();
  });
  text.addEventListener("pointerleave", () => { line = null; if (boxes) { target(); run(); } });
  const refresh = () => { boxes = null; };
  document.fonts?.ready.then(refresh); // positions change once Geist has loaded
  window.addEventListener("resize", refresh, { passive: true });
})();
