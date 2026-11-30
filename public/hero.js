// Hero graphic: "signal over noise". Three zones in one composition:
//   sources (grey particle field)  ->  filter (a thin lens)  ->  insights (three cards).
// Most particles fade before the lens; a few mint signals pass through, travel a single line, branch,
// and settle into a card. Slow and calm: no flashing, one accent colour. No numbers, no libraries.
(function () {
  const cv = document.getElementById('heroCv');
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, col = {}, frame = 0, busy = false;
  const dots = [], cards = [{ lit: 0.6 }, { lit: 0.3 }, { lit: 0.45 }];

  function readColors() {
    const s = getComputedStyle(document.documentElement), v = k => s.getPropertyValue(k).trim();
    col = { mint: v('--co'), mute: v('--mute'), line: v('--line2'), raise: v('--raise'), ink2: v('--ink2') };
  }
  function size() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // Layout of the three zones, recomputed from the canvas size.
  function geo() {
    const narrow = W < 620, slim = H < 100;
    const pad = slim ? 6 : 12, gap = slim ? 5 : 10;
    // Four equal columns, matching the step labels below: Read | Filter (lens) | Summarise (branches) | Tailor (cards).
    const lx = W * 0.375;                                  // lens centre = centre of column 2
    const cardX = W * 0.75 + (narrow ? 2 : 8), cardW = W - cardX - 2;
    const ch = (H - 2 * pad - 2 * gap) / 3;
    return { narrow, slim, pad, gap, lx, ly: H / 2, rx: Math.max(3, H * 0.045), ry: H * 0.36,
      fieldStart: W * 0.06, bx: lx + (cardX - lx) * 0.45, cardX, cardW, ch,
      cy: i => pad + i * (ch + gap) + ch / 2 };
  }
  const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const cubic = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };

  function spawn(g) {
    const sel = Math.random() < 0.028;
    dots.push({ x: -6 - Math.random() * 20, y0: g.pad + Math.random() * (H - 2 * g.pad), v: 0.75 + Math.random() * 0.5,
      r: sel ? 1.9 : 0.7 + Math.random() * 1.3, a: 0.18 + Math.random() * 0.42, sel, card: Math.floor(Math.random() * 3), t: 0, phase: 'field' });
  }
  function step() {
    const g = geo(), sp = (busy ? 1.8 : 1) * Math.max(0.55, W / 1080);
    let n = (busy ? 1.9 : 1.1) * (W / 1000) * (H / 168);
    while (n > 0) { if (n >= 1 || Math.random() < n) spawn(g); n--; }
    for (let i = dots.length - 1; i >= 0; i--) {
      const d = dots[i];
      if (d.phase === 'field') {
        d.x += d.v * sp;
        // Converge towards the lens: grey particles narrow to its height, signals to its centre line.
        const k = smooth((d.x - g.fieldStart) / (g.lx - g.fieldStart));
        d.y = g.ly + (d.y0 - g.ly) * (1 - (d.sel ? 1 : 0.82) * k);
        if (!d.sel) {
          const span = g.lx - g.fieldStart;
          d.fade = smooth((d.x - (g.lx - span * 0.45)) / (span * 0.42));
          if (d.fade >= 1) dots.splice(i, 1);
          continue;
        }
        if (d.x >= g.bx) { d.phase = 'branch'; d.t = 0; }
      } else {
        // Branch: a gentle S-curve from the single line to the card's dot.
        d.t += (d.v * sp) / Math.max(40, (g.cardX + 14) - g.bx) * 0.9;
        const ex = g.cardX + 14, ey = g.cy(d.card), mx = (g.bx + ex) / 2;
        d.x = cubic(g.bx, mx, mx, ex, d.t); d.y = cubic(g.ly, g.ly, ey, ey, d.t);
        if (d.t >= 1) { cards[d.card].lit = 1; dots.splice(i, 1); }
      }
    }
    if (dots.length > 1100) dots.splice(1100); // safety cap: drop the newest, never the ones mid-journey
    for (const c of cards) c.lit = Math.max(0.28, c.lit - 0.0035); // settles slowly back to a calm resting state
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function draw() {
    const g = geo();
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    // Faint guide curves drawing the field into the lens.
    ctx.strokeStyle = col.mute; ctx.lineWidth = 1; ctx.globalAlpha = 0.07;
    for (let k = 0; k < 6; k++) {
      const y0 = g.pad + (k + 0.5) * (H - 2 * g.pad) / 6, x0 = g.lx - (g.lx - g.fieldStart) * 0.62;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo((x0 + g.lx) / 2, y0, g.lx - g.rx * 6, g.ly + (y0 - g.ly) * 0.22, g.lx - g.rx, g.ly + (y0 - g.ly) * 0.18); ctx.stroke();
    }
    // Incoming information: muted grey, fading as it is filtered out.
    ctx.fillStyle = col.mute;
    for (const d of dots) {
      if (d.sel) continue;
      const a = d.a * (1 - (d.fade || 0)) * smooth(d.x / (W * 0.1)); // soft left edge
      if (a < 0.01) continue;
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
    // The filter: one thin mint lens with a whisper of fill.
    ctx.globalAlpha = 0.07; ctx.fillStyle = col.mint;
    ctx.beginPath(); ctx.ellipse(g.lx, g.ly, g.rx, g.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.6; ctx.strokeStyle = col.mint; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(g.lx, g.ly, g.rx, g.ry, 0, 0, Math.PI * 2); ctx.stroke();
    // Output line and branches to the cards.
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.moveTo(g.lx + g.rx, g.ly); ctx.lineTo(g.bx, g.ly); ctx.stroke();
    cards.forEach((c, i) => {
      const ex = g.cardX, ey = g.cy(i), mx = (g.bx + ex) / 2;
      ctx.globalAlpha = 0.14 + 0.14 * c.lit;
      ctx.beginPath(); ctx.moveTo(g.bx, g.ly); ctx.bezierCurveTo(mx, g.ly, mx, ey, ex, ey); ctx.stroke();
    });
    // Selected signals, drawn over the lens so they visibly pass through it.
    ctx.fillStyle = col.mint;
    for (const d of dots) {
      if (!d.sel) continue;
      const k = d.phase === 'field' ? smooth((d.x - g.fieldStart) / (g.lx - g.fieldStart)) : 1;
      ctx.globalAlpha = (0.35 + 0.6 * k) * (d.phase === 'field' ? smooth(d.x / (W * 0.1)) : 1);
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
    // Insight cards: same size, dark surface, hairline border, a mint dot, two lines, a quiet arrow.
    cards.forEach((c, i) => {
      const y = g.cy(i) - g.ch / 2, h = g.ch, x = g.cardX, w = g.cardW, r = Math.min(10, h * 0.28);
      ctx.globalAlpha = 1; rr(x, y, w, h, r); ctx.fillStyle = col.raise; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = col.line; ctx.stroke();
      ctx.globalAlpha = 0.22 * (c.lit - 0.28) / 0.72; ctx.strokeStyle = col.mint; ctx.stroke();
      const dx = x + Math.max(10, h * 0.42), dr = Math.max(2.2, Math.min(4, h * 0.1));
      ctx.globalAlpha = 0.45 + 0.55 * c.lit; ctx.fillStyle = col.mint;
      ctx.beginPath(); ctx.arc(dx, y + h / 2, dr, 0, Math.PI * 2); ctx.fill();
      const tx = dx + Math.max(9, h * 0.38), arrowW = g.narrow || g.slim ? 0 : 26, tw = w - (tx - x) - arrowW - 12;
      const lh = g.slim ? 2.5 : 3.5;
      ctx.globalAlpha = 0.6; ctx.fillStyle = col.ink2;
      rr(tx, y + h * 0.36 - lh / 2, tw * [0.72, 0.62, 0.68][i], lh, lh / 2); ctx.fill();
      ctx.globalAlpha = 0.28; ctx.fillStyle = col.mute;
      rr(tx, y + h * 0.64 - lh / 2, tw * [0.92, 0.8, 0.86][i], lh, lh / 2); ctx.fill();
      if (arrowW) {
        const ax = x + w - 22, ay = y + h / 2;
        ctx.globalAlpha = 0.55; ctx.strokeStyle = col.mute; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(ax - 6, ay); ctx.lineTo(ax + 5, ay); ctx.moveTo(ax + 1, ay - 4); ctx.lineTo(ax + 5, ay); ctx.lineTo(ax + 1, ay + 4); ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;
  }
  function loop() {
    requestAnimationFrame(loop);
    if (!cv.offsetParent || document.hidden || !W) return;
    if (++frame % 60 === 0) readColors();
    step(); draw();
  }
  readColors(); size();
  if (window.ResizeObserver) new ResizeObserver(() => { size(); if (still) draw(); }).observe(cv);
  else window.addEventListener('resize', () => { size(); if (still) draw(); });
  new MutationObserver(() => { readColors(); if (still) draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (W) for (let i = 0; i < 900; i++) step(); // start mid-flow, so the first view is already moving
  if (still) draw(); else loop();
  window.frHero = { busy: on => { busy = !!on; } };
})();
