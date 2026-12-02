// pal.js — Pal, the little companion in the footer.
// • Linked to Bengaluru time: asleep from 11:00 PM to 6:30 AM IST, awake the rest of the day.
// • First click says hello in the visitor's language (state-level in India, country elsewhere).
// • Click to chat. Keep clicking fast and Pal's mood climbs: happy, then annoyed (3 quick clicks),
//   then angry (5 quick clicks), with a calm-down line after. Three more pokes while angry and Pal bursts into dust,
//   then gathers itself back together and says it's back. Pal only sleeps at night in Bengaluru;
//   triple-click a sleeping Pal for an "emergency" wake-up. Circle the cursor around Pal twice and it gets dizzy.
// Markup: <span data-pal></span>. Character, lines and interactions from Krishna's Pal prototype.

(() => {
  const mount = document.querySelector("[data-pal]");
  if (!mount) return;

  mount.outerHTML = `
    <div class="pal-target" id="palTarget" tabindex="0" role="button" aria-label="Pal, a little companion. Click to chat.">
      <span class="pal" id="pal" aria-hidden="true">
        <span class="ears"><span class="ear left">/)</span><span class="ear right">/)</span></span>
        <span class="face"><span class="side">(</span><span class="eye">•</span><span class="eye-gap"> </span><span class="eye">•</span><span class="side">)</span></span>
      </span>
      <span class="bubble" id="palBubble" role="status" aria-live="polite"></span>
      <span class="zzz" aria-hidden="true"><span>Z</span><span>z</span><span>Z</span><span>z</span></span>
    </div>`;

  const target = document.getElementById("palTarget");
  const pal = document.getElementById("pal");
  const eyes = [...target.querySelectorAll(".eye")];
  const bubble = document.getElementById("palBubble");

  // casual and a little silly: no helper-bot offers, no pep talks
  const awakeLines = ["That's funny...", "Hey, human.", "Was that a fly?", "You seem nice.", "Name's Pal. Nice to meet you.", "Did you see that?", "Okay, zoomies!", "Boop.", "Nice cursor.", "Is it lunch yet?", "I was here first.", "Just vibing down here.", "Don't tell anyone I'm here.", "I tried coffee once. Never again."];
  const sleepLines = ["Lemme sleep.", "Good night.", "It's dark in here.", "Let's talk in the daytime.", "Just five more minutes.", "I was having a nice dream.", "Shhh... sleepy Pal.", "Wake me at sunrise.", "I am counting sheep."];
  const annoyedLines = ["Hey, that tickles.", "Easy, easy.", "Okay, I felt that.", "One poke at a time, please."];
  const angryLines = ["Okay, easy there! Pal needs a breather.", "Stop poking me!", "I'm getting grumpy.", "Hands off the Pal!"];
  const calmLines = ["...okay. I'm calm now.", "Okay. We're cool.", "Fine. Friends again?"];

  /* ---------- Bengaluru schedule ---------- */
  const istFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const preview = new URLSearchParams(location.search).get("pal"); // ?pal=awake or ?pal=asleep to preview a state
  const scheduledSleep = () => {
    if (preview === "awake") return false;
    if (preview === "asleep") return true;
    const [h, m] = istFmt.format(new Date()).split(":").map(Number);
    const mins = h * 60 + m;
    return mins >= 23 * 60 || mins < 6 * 60 + 30;
  };

  /* ---------- Hello in the visitor's language ---------- */
  const IN_STATES = {
    KA: ["Namaskara", "Kannada"], AP: ["Namaskaram", "Telugu"], TG: ["Namaskaram", "Telugu"], TS: ["Namaskaram", "Telugu"],
    TN: ["Vanakkam", "Tamil"], PY: ["Vanakkam", "Tamil"], KL: ["Namaskaram", "Malayalam"], MH: ["Namaskar", "Marathi"],
    GJ: ["Kem cho", "Gujarati"], PB: ["Sat Sri Akal", "Punjabi"], WB: ["Nomoshkar", "Bengali"], OR: ["Namaskar", "Odia"],
    OD: ["Namaskar", "Odia"], AS: ["Nomoskar", "Assamese"], GA: ["Namaskar", "Konkani"],
  };
  const COUNTRIES = {
    IN: ["Namaste", "Hindi"], JP: ["Konnichiwa", "Japanese"], CN: ["Ni hao", "Mandarin"], TW: ["Ni hao", "Mandarin"],
    KR: ["Annyeonghaseyo", "Korean"], FR: ["Bonjour", "French"], ES: ["Hola", "Spanish"], MX: ["Hola", "Spanish"],
    AR: ["Hola", "Spanish"], CO: ["Hola", "Spanish"], CL: ["Hola", "Spanish"], PE: ["Hola", "Spanish"],
    DE: ["Hallo", "German"], AT: ["Hallo", "German"], CH: ["Grüezi", "Swiss German"], IT: ["Ciao", "Italian"],
    PT: ["Olá", "Portuguese"], BR: ["Olá", "Portuguese"], NL: ["Hallo", "Dutch"], SE: ["Hej", "Swedish"],
    DK: ["Hej", "Danish"], NO: ["Hei", "Norwegian"], FI: ["Hei", "Finnish"], PL: ["Cześć", "Polish"],
    RU: ["Privet", "Russian"], UA: ["Pryvit", "Ukrainian"], TR: ["Merhaba", "Turkish"], GR: ["Yassou", "Greek"],
    AE: ["Marhaba", "Arabic"], SA: ["Marhaba", "Arabic"], EG: ["Marhaba", "Arabic"], QA: ["Marhaba", "Arabic"],
    IL: ["Shalom", "Hebrew"], ID: ["Halo", "Indonesian"], TH: ["Sawasdee", "Thai"], VN: ["Xin chào", "Vietnamese"],
    PH: ["Kumusta", "Filipino"], NP: ["Namaste", "Nepali"], LK: ["Ayubowan", "Sinhala"], BD: ["Nomoshkar", "Bengali"],
    PK: ["Assalam-o-Alaikum", "Urdu"],
  };
  const LANGS = {
    ja: "JP", zh: "CN", ko: "KR", fr: "FR", es: "ES", de: "DE", it: "IT", pt: "PT", nl: "NL", sv: "SE", da: "DK",
    nb: "NO", no: "NO", fi: "FI", pl: "PL", ru: "RU", uk: "UA", tr: "TR", el: "GR", ar: "AE", he: "IL", id: "ID",
    th: "TH", vi: "VN", ne: "NP", si: "LK", ur: "PK", hi: "IN",
  };
  const INDIAN_LANGS = { kn: "KA", te: "AP", ta: "TN", ml: "KL", mr: "MH", gu: "GJ", pa: "PB", bn: "WB", or: "OR", as: "AS" };
  const ZONES = {
    "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Tokyo": "JP", "Asia/Shanghai": "CN", "Asia/Taipei": "TW", "Asia/Seoul": "KR",
    "Europe/Paris": "FR", "Europe/Madrid": "ES", "Europe/Berlin": "DE", "Europe/Vienna": "AT", "Europe/Zurich": "CH", "Europe/Rome": "IT",
    "Europe/Lisbon": "PT", "America/Sao_Paulo": "BR", "Europe/Amsterdam": "NL", "Europe/Stockholm": "SE", "Europe/Copenhagen": "DK",
    "Europe/Oslo": "NO", "Europe/Helsinki": "FI", "Europe/Warsaw": "PL", "Europe/Moscow": "RU", "Europe/Kyiv": "UA", "Europe/Kiev": "UA",
    "Europe/Istanbul": "TR", "Europe/Athens": "GR", "Asia/Dubai": "AE", "Asia/Riyadh": "SA", "Africa/Cairo": "EG", "Asia/Jerusalem": "IL",
    "Asia/Jakarta": "ID", "Asia/Bangkok": "TH", "Asia/Ho_Chi_Minh": "VN", "Asia/Manila": "PH", "Asia/Kathmandu": "NP",
    "Asia/Colombo": "LK", "Asia/Dhaka": "BD", "Asia/Karachi": "PK", "America/Mexico_City": "MX",
  };

  let geo = null;
  let geoRequest = null;
  const loadGeo = () => {
    if (geoRequest) return geoRequest;
    const timeout = new Promise((r) => setTimeout(() => r(null), 1500));
    const req = fetch("/api/geo", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    geoRequest = Promise.race([req, timeout]).then((g) => (geo = g && g.country ? g : null));
    return geoRequest;
  };

  const greeting = () => {
    const langs = (navigator.languages || [navigator.language || ""]).map((l) => l.toLowerCase());
    const prefix = (l) => l.split("-")[0];
    let country = geo?.country || ZONES[Intl.DateTimeFormat().resolvedOptions().timeZone] || "";
    let region = geo?.region || "";
    if (!country) {
      const hit = langs.map(prefix).find((p) => LANGS[p] || INDIAN_LANGS[p]);
      if (hit) { country = LANGS[hit] || "IN"; if (INDIAN_LANGS[hit]) region = INDIAN_LANGS[hit]; }
    }
    if (country === "IN" && !region) {
      const hit = langs.map(prefix).find((p) => INDIAN_LANGS[p]);
      if (hit) region = INDIAN_LANGS[hit];
    }
    const pick = (country === "IN" && IN_STATES[region]) || COUNTRIES[country];
    return pick ? `${pick[0]}! That's hello in ${pick[1]}.` : "Hello there!";
  };

  /* ---------- Pal behaviour (from the prototype) ---------- */
  let awakeLineIndex = 0, sleepLineIndex = 0, annoyedIndex = 0, angryIndex = 0, calmIndex = 0;
  let isSleeping = false, wakingFromSleep = false, greeted = false;
  let happyUntil = 0, dizzyUntil = 0, annoyedUntil = 0, angryUntil = 0;
  let orbit = { angle: null, start: 0, rotation: 0, direction: 0 };
  let bubbleTimer, fadeTimer, wakeTimer, calmTimer;
  const awakeClicks = [], sleepingClicks = [];

  function showBubble(text, visibleFor = 1650, hideAfter = visibleFor + 400) {
    clearTimeout(bubbleTimer); clearTimeout(fadeTimer);
    bubble.textContent = text;
    bubble.classList.remove("fadeout");
    bubble.classList.add("visible");
    bubbleTimer = setTimeout(() => bubble.classList.add("fadeout"), visibleFor);
    fadeTimer = setTimeout(() => bubble.classList.remove("visible", "fadeout"), hideAfter);
  }

  // faces: normal • •, happy ^ ^, annoyed ¬ ¬ (side-eye), angry ò ó (frowning brows), dizzy ꩜, asleep - -
  const FACES = { normal: ["•", "•"], happy: ["^", "^"], annoyed: ["¬", "¬"], angry: ["ò", "ó"], dizzy: ["꩜", "꩜"], sleep: ["-", "-"] };
  function updateEyes() {
    const now = Date.now();
    const mode = isSleeping ? "sleep" : now < angryUntil ? "angry" : now < annoyedUntil ? "annoyed" : now < dizzyUntil ? "dizzy" : now < happyUntil ? "happy" : "normal";
    ["angry", "annoyed", "dizzy"].forEach((m) => pal.classList.toggle(m, mode === m));
    pal.classList.toggle("sleeping", mode === "sleep");
    eyes.forEach((eye, k) => { eye.textContent = FACES[mode][k]; });
  }
  // a short shake that restarts on every poke while Pal is angry
  function shake() {
    pal.classList.remove("shake"); void pal.offsetWidth; pal.classList.add("shake");
  }

  const resetOrbit = () => { orbit = { angle: null, start: 0, rotation: 0, direction: 0 }; };

  function setSleeping(sleeping) {
    isSleeping = sleeping;
    target.classList.toggle("sleeping", sleeping);
    target.setAttribute("aria-label", sleeping ? "Pal is asleep. Click to chat." : "Pal, a little companion. Click to chat.");
    if (sleeping) {
      happyUntil = dizzyUntil = annoyedUntil = angryUntil = 0;
      awakeClicks.length = 0; sleepingClicks.length = 0;
      clearTimeout(calmTimer);
      pal.classList.remove("shake");
      eyes.forEach((eye) => { eye.style.transform = ""; });
    }
    resetOrbit();
    updateEyes();
  }

  function wakeForEmergency() {
    setSleeping(false);
    wakingFromSleep = true;
    pal.classList.add("waking");
    showBubble("Is there an emergency?", 4100, 4500);
    wakeTimer = setTimeout(() => {
      wakingFromSleep = false;
      pal.classList.remove("waking");
      setSleeping(scheduledSleep()); // back to sleep only if it's night in Bengaluru
    }, 4500);
  }

  function recordOrbit(distance, angle, now) {
    if (distance < 40 || distance > 260) { resetOrbit(); return; }
    if (orbit.angle === null || now - orbit.start > 1000) { orbit = { angle, start: now, rotation: 0, direction: 0 }; return; }
    let delta = angle - orbit.angle;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    if (Math.abs(delta) > 1.1) { orbit = { angle, start: now, rotation: 0, direction: 0 }; return; }
    if (Math.abs(delta) <= 0.015) return;
    const direction = Math.sign(delta);
    if (orbit.direction && direction !== orbit.direction) { orbit = { angle, start: now, rotation: 0, direction: 0 }; return; }
    orbit.direction = direction;
    orbit.rotation += delta;
    orbit.angle = angle;
    if (Math.abs(orbit.rotation) >= Math.PI * 4 && now - orbit.start <= 1000) {
      dizzyUntil = Date.now() + 1400;
      updateEyes();
      setTimeout(updateEyes, 1450);
      resetOrbit();
    }
  }

  // Eye tracking only while Pal is on screen.
  let near = false, raf = 0, last = null;
  new IntersectionObserver(([e]) => { near = e.isIntersecting; }, { rootMargin: "200px" }).observe(target);
  window.addEventListener("pointermove", (event) => {
    if (!near) return;
    last = event;
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const rect = target.getBoundingClientRect();
      const dx = last.clientX - (rect.left + rect.width / 2);
      const dy = last.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy);
      if (isSleeping || wakingFromSleep) { eyes.forEach((eye) => { eye.style.transform = ""; }); resetOrbit(); return; }
      if (distance <= 288) {
        eyes.forEach((eye) => { eye.style.transform = `translate(${Math.max(-1, Math.min(1, dx / 288)) * 4}px, ${Math.max(-1, Math.min(1, dy / 288)) * 3}px)`; });
      } else {
        eyes.forEach((eye) => { eye.style.transform = ""; });
      }
      recordOrbit(distance, Math.atan2(dy, dx), performance.now());
    });
  }, { passive: true });

  // Angry: frowning eyes, a red tint, flattened ears and a shake. More pokes keep Pal angry;
  // once they stop, Pal cools down and says so.
  function getAngry(now) {
    angryUntil = now + 2600;
    annoyedUntil = 0;
    updateEyes();
    shake();
    showBubble(angryLines[angryIndex++ % angryLines.length], 2000);
    clearTimeout(calmTimer);
    calmTimer = setTimeout(() => {
      awakeClicks.length = 0; angryPokes = 0;
      updateEyes();
      if (!isSleeping) showBubble(calmLines[calmIndex++ % calmLines.length], 1800);
    }, 2650);
  }

  // ---------- Keep poking an angry Pal and it bursts into dust ----------
  // Three more pokes while Pal is angry: Pal breaks into tiny pixels that fly apart and drift like dust; after about
  // three seconds they float back together and Pal says it's back. The pixels are taken from Pal's own glyphs (drawn
  // on a canvas where they sit, then read back), so the dust is Pal's shape and colour. BURST sets how far the dust flies
  // (0 to 1; chosen at 0.6). Nothing happens with reduced motion: Pal just stays angry.
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BURST = 0.6;
  const backLines = ["I'm back!", "Ta-da. Back in one piece.", "Reassembled. Mostly.", "Did you miss me?", "Okay, I'm back. Gently now."];
  let angryPokes = 0, bursting = false, backIndex = 0;
  const rgb = (c) => (c.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
  function burst(amt = BURST) {
    bursting = true; angryPokes = 0;
    clearTimeout(calmTimer); clearTimeout(bubbleTimer); clearTimeout(fadeTimer);
    bubble.classList.remove("visible", "fadeout");
    pal.classList.remove("shake");
    const W = 560, H = 400, pr = pal.getBoundingClientRect();
    const left = pr.left + pr.width / 2 - W / 2, top = pr.top + pr.height / 2 - H / 2; // the canvas, in window coordinates
    // the colour Pal will come back in (calm), read before sampling the angry glyphs
    const angryNow = pal.classList.contains("angry");
    pal.classList.remove("angry"); const calm = rgb(getComputedStyle(pal).color); if (angryNow) pal.classList.add("angry");
    const off = document.createElement("canvas"); off.width = W; off.height = H;
    const o = off.getContext("2d", { willReadFrequently: true });
    const parts = [], STEP = 1; // every pixel of Pal becomes a speck
    pal.querySelectorAll(".ear, .side, .eye").forEach((el) => {
      const text = el.textContent.trim(); if (!text) return;
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el), col = rgb(cs.color);
      o.clearRect(0, 0, W, H);
      o.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; o.textAlign = "center"; o.textBaseline = "middle"; o.fillStyle = "#000";
      o.fillText(text, r.left - left + r.width / 2, r.top - top + r.height / 2);
      const x0 = Math.max(0, Math.floor(r.left - left - 4)), x1 = Math.min(W, Math.ceil(r.right - left + 4));
      const y0 = Math.max(0, Math.floor(r.top - top - 4)), y1 = Math.min(H, Math.ceil(r.bottom - top + 4));
      const data = o.getImageData(0, 0, W, H).data;
      for (let y = y0; y < y1; y += STEP) for (let x = x0; x < x1; x += STEP) {
        if (data[(y * W + x) * 4 + 3] < 70) continue;
        // a puff: specks leave Pal's centre in every direction, the far ones faster; intensity sets how far
        const ang = Math.atan2(y - H / 2, x - W / 2) + (Math.random() - 0.5) * 2.2;
        const sp = (0.5 + Math.random() * 2.3) * (0.35 + amt * 1.5);
        parts.push({ hx: x, hy: y, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.6 * (0.4 + amt), c: col, s: 1 + Math.random() * 0.8, d: Math.random() * 180, ph: Math.random() * 6.28 });
      }
    });
    if (!parts.length) { bursting = false; getAngry(Date.now()); return; }
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cv = document.createElement("canvas");
    cv.width = W * dpr; cv.height = H * dpr;
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = `position:absolute;left:${left + scrollX}px;top:${top + scrollY}px;width:${W}px;height:${H}px;pointer-events:none;z-index:80`;
    document.body.append(cv);
    const g = cv.getContext("2d"); g.scale(dpr, dpr);
    pal.style.visibility = "hidden";
    const t0 = performance.now(), FLY = 2700, BACK = 3000, DONE = 3750;
    let starts = null;
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const frame = (now) => {
      const t = now - t0;
      g.clearRect(0, 0, W, H);
      for (const p of parts) {
        let a = 1, c = p.c;
        if (t < BACK) {
          // flying apart, then drifting like dust: drag, a little gravity, a slow sway
          if (t < FLY) { p.vx *= 0.95; p.vy = p.vy * 0.95 + 0.012; } // drag, and only a little gravity: dust hangs in the air
          else { p.vx *= 0.9; p.vy *= 0.9; }
          p.x += p.vx + Math.sin(t / 380 + p.ph) * 0.15; p.y += p.vy + Math.cos(t / 520 + p.ph) * 0.06;
          a = Math.max(0.55, 1 - t / 1800);
        } else {
          if (!starts) starts = parts.map((q) => [q.x, q.y]);
          const k = ease(Math.min(1, Math.max(0, (t - BACK - p.d) / (DONE - BACK - 160))));
          const [sx, sy] = starts[parts.indexOf(p)];
          p.x = sx + (p.hx - sx) * k; p.y = sy + (p.hy - sy) * k;
          a = 0.5 + 0.5 * k;
          c = p.c.map((v, i) => Math.round(v + (calm[i] - v) * k));
        }
        g.globalAlpha = a; g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        g.fillRect(p.x, p.y, p.s, p.s);
      }
      if (t < DONE) { requestAnimationFrame(frame); return; }
      cv.remove();
      pal.style.visibility = "";
      angryUntil = annoyedUntil = 0; awakeClicks.length = 0; bursting = false;
      if (!isSleeping) { happyUntil = Date.now() + 1600; setTimeout(updateEyes, 1650); }
      updateEyes();
      showBubble(backLines[backIndex++ % backLines.length], 2000);
    };
    requestAnimationFrame(frame);
  }

  function handleAwakeClick() {
    const now = Date.now();
    awakeClicks.push(now);
    while (awakeClicks.length && now - awakeClicks[0] > 1400) awakeClicks.shift();
    const quick = awakeClicks.length;
    if (now < angryUntil || quick >= 5) {
      if (now < angryUntil) angryPokes++;
      if (angryPokes >= 3 && !reduceMotion) { burst(); return; } // three more pokes while angry: Pal bursts into dust
      getAngry(now); return;
    }
    if (quick >= 3) {
      annoyedUntil = now + 1600;
      updateEyes();
      setTimeout(updateEyes, 1650);
      showBubble(annoyedLines[annoyedIndex++ % annoyedLines.length]);
      return;
    }
    happyUntil = now + 1500;
    updateEyes();
    setTimeout(updateEyes, 1550);
    if (!greeted) {
      greeted = true;
      // the hello waits for the visitor's location; if more clicks arrive first, their lines win
      const clicksThen = clickCount;
      loadGeo().then(() => { if (clickCount === clicksThen) showBubble(greeting(), 2400); });
      return;
    }
    showBubble(awakeLines[awakeLineIndex % awakeLines.length]);
    awakeLineIndex++;
  }

  target.addEventListener("pointerenter", loadGeo, { once: true });
  target.addEventListener("focus", loadGeo, { once: true });

  let clickCount = 0;
  target.addEventListener("click", () => {
    clickCount++;
    if (wakingFromSleep || bursting) return;
    if (isSleeping) {
      const now = Date.now();
      sleepingClicks.push(now);
      while (sleepingClicks.length && now - sleepingClicks[0] > 900) sleepingClicks.shift();
      if (sleepingClicks.length >= 3) { sleepingClicks.length = 0; wakeForEmergency(); }
      else { showBubble(sleepLines[sleepLineIndex % sleepLines.length]); sleepLineIndex++; }
      return;
    }
    handleAwakeClick();
  });

  // double-clicks are just two quick clicks; stop the browser selecting Pal's glyphs on rapid clicks
  target.addEventListener("mousedown", (event) => { if (event.detail > 1) event.preventDefault(); });

  target.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); target.click(); }
  });

  /* ---------- Follow the clock ---------- */
  let scheduled = scheduledSleep();
  setSleeping(scheduled);
  setInterval(() => {
    const s = scheduledSleep();
    if (s !== scheduled) {          // only at the 11:00 PM / 6:30 AM boundaries
      scheduled = s;
      if (!wakingFromSleep) setSleeping(s);
      if (!s) showBubble("Good morning!", 2200);
    }
  }, 20000);
})();
