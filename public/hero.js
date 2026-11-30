// Hero graphic: a stream of articles (dots) narrows into a few brief cards. Most dots fade out (filtered);
// a few make it through and light up a card. No numbers, no libraries. Speeds up while a brief is being prepared.
(function () {
  const cv = document.getElementById('heroCv');
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, col = {}, frame = 0, busy = false;
  const dots = [], cards = [{ g: 0 }, { g: 0 }, { g: 0 }];
  const TOPICS = ['--co', '--reg', '--comp', '--ind', '--geo'];

  function readColors() {
    const s = getComputedStyle(document.documentElement);
    const v = k => s.getPropertyValue(k).trim();
    col = { mute: v('--mute'), line: v('--line2'), raise: v('--raise'), ink2: v('--ink2'), topics: TOPICS.map(v) };
  }
  function size() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const geo = () => {
    const slim = H < 90, gap = slim ? 5 : 9, top = slim ? 6 : 12;
    const cx = W * (W < 520 ? 0.60 : 0.66), cw = W - cx - 12, ch = (H - 2 * gap - 2 * top) / 3;
    return { neck: cx - W * 0.08, cx, cw, ch, gap, top };
  };
  function spawn() {
    const keep = Math.random() < 0.07;
    dots.push({ x: -4, y: 6 + Math.random() * (H - 12), v: 0.5 + Math.random() * 0.9, r: keep ? 2.2 : 1.1 + Math.random() * 0.9, keep, card: Math.floor(Math.random() * 3), c: Math.floor(Math.random() * TOPICS.length), a: 0.15 + Math.random() * 0.45 });
  }
  function step() {
    const g = geo(), speed = busy ? 2.2 : 1;
    const rate = (busy ? 3 : 0.9) * (W / 760);
    for (let k = rate; k > 0; k--) if (k >= 1 || Math.random() < k) spawn();
    for (let i = dots.length - 1; i >= 0; i--) {
      const d = dots[i];
      d.x += d.v * speed * (W / 760 + 0.4);
      const t = Math.max(0, Math.min(1, (d.x - W * 0.25) / (g.neck - W * 0.25)));
      if (d.keep) {
        const ty = g.top + d.card * (g.ch + g.gap) + g.ch / 2;
        const pull = d.x > g.neck ? 0.12 : 0.02 + t * 0.05;
        d.y += ((d.x > g.neck ? ty : H / 2 + (ty - H / 2) * 0.4) - d.y) * pull;
        if (d.x >= g.cx + 8) { cards[d.card].g = 1; cards[d.card].c = d.c; dots.splice(i, 1); }
      } else {
        d.y += (H / 2 - d.y) * 0.03 * t;
        d.fade = t;
        if (t >= 1 || d.x > g.neck) dots.splice(i, 1);
      }
    }
    if (dots.length > 340) dots.splice(0, dots.length - 340);
    for (const c of cards) c.g *= busy ? 0.955 : 0.975;
  }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function draw() {
    const g = geo();
    ctx.clearRect(0, 0, W, H);
    for (const d of dots) {
      const a = d.keep ? 0.95 : d.a * (1 - (d.fade || 0));
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = d.keep ? col.topics[d.c] : col.mute;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
    }
    cards.forEach((c, i) => {
      const y = g.top + i * (g.ch + g.gap), tc = col.topics[c.c ?? i];
      ctx.globalAlpha = 1;
      if (c.g > 0.02) { ctx.shadowColor = tc; ctx.shadowBlur = 16 * c.g; }
      rr(g.cx, y, g.cw, g.ch, 8); ctx.fillStyle = col.raise; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1; ctx.strokeStyle = col.line; ctx.stroke();
      if (c.g > 0.02) { ctx.globalAlpha = 0.6 * c.g; ctx.strokeStyle = tc; ctx.stroke(); }
      const p = Math.min(14, g.ch * 0.32), lx = g.cx + p + 12;
      ctx.globalAlpha = 0.5 + 0.5 * c.g; ctx.fillStyle = tc;
      ctx.beginPath(); ctx.arc(g.cx + p + 2, y + g.ch / 2, 3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.55; ctx.fillStyle = col.ink2;
      rr(lx, y + g.ch * 0.30, (g.cw - (lx - g.cx) - p) * (0.92 - i * 0.12), 4, 2); ctx.fill();
      ctx.globalAlpha = 0.3;
      rr(lx, y + g.ch * 0.58, (g.cw - (lx - g.cx) - p) * (0.55 - i * 0.06), 4, 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  function loop() {
    requestAnimationFrame(loop);
    if (!cv.offsetParent || document.hidden) return; // hidden once a brief is showing
    if (++frame % 60 === 0) readColors();
    step(); draw();
  }
  readColors(); size();
  // Re-measure whenever the canvas changes size (window resize, or the slim strip once a brief is showing).
  if (window.ResizeObserver) new ResizeObserver(() => { size(); if (still) draw(); }).observe(cv);
  else window.addEventListener('resize', () => { size(); if (still) draw(); });
  new MutationObserver(() => { readColors(); if (still) draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (still) { for (let i = 0; i < 500; i++) step(); cards.forEach(c => (c.g = 0.6)); draw(); }
  else { for (let i = 0; i < 420; i++) step(); loop(); } // start mid-flow, so the first view is already moving
  window.frHero = { busy: on => { busy = !!on; } };
})();
