// Vuurwerk op een canvas achter de inhoud.
//   Vuurwerk.niveau(0..3)  doorlopend vuurwerk: 0 = uit, 3 = finale
//   Vuurwerk.knal(n)       n pijlen direct achter elkaar
window.Vuurwerk = (function () {
  const rustig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const KLEUREN = ['#ffd166', '#ef476f', '#06d6a0', '#c77dff', '#ff9f1c', '#ffffff', '#4cc9f0'];
  const PAUZE = [0, 1.1, 0.6, 0.22];   // seconden tussen pijlen per niveau
  const c = document.createElement('canvas');
  c.id = 'vuurwerk';
  document.body.prepend(c);
  const g = c.getContext('2d');
  let W = 0, H = 0, pijlen = [], vonken = [], niveau = 0, vorige = 0, wacht = 0, loopt = false;

  function maat() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    c.width = W * dpr; c.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', maat);
  maat();

  const kies = (a) => a[Math.floor(Math.random() * a.length)];

  function pijl() {
    const tx = W * (0.08 + Math.random() * 0.84), ty = H * (0.15 + Math.random() * 0.4);
    pijlen.push({ x0: tx + (Math.random() - 0.5) * W * 0.12, tx, ty, t: 0, d: 0.7 + Math.random() * 0.4, k: kies(KLEUREN) });
  }

  function ontplof(x, y, k) {
    const groot = Math.random() < 0.35;
    const n = (groot ? 150 : 90) + Math.floor(Math.random() * 50), kracht = H * (groot ? 0.42 : 0.26) * (0.8 + Math.random() * 0.5);
    const k2 = Math.random() < 0.4 ? kies(KLEUREN) : k;
    for (let i = 0; i < n; i++) {
      const h = Math.random() * Math.PI * 2, v = kracht * (0.35 + Math.random() * 0.65);
      vonken.push({ x, y, px: x, py: y, vx: Math.cos(h) * v, vy: Math.sin(h) * v,
        t: 0, d: 1.2 + Math.random() * 1.2, k: i % 2 ? k : k2 });
    }
  }

  function beeld(nu) {
    const dt = Math.min(0.05, (nu - vorige) / 1000 || 0);
    vorige = nu;
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';

    if (niveau > 0) {
      wacht -= dt;
      if (wacht <= 0) { pijl(); wacht = PAUZE[niveau] * (0.5 + Math.random()); }
    }

    pijlen = pijlen.filter((p) => {
      p.t += dt;
      const f = Math.min(1, p.t / p.d), e = 1 - (1 - f) * (1 - f);
      const x = p.x0 + (p.tx - p.x0) * e, y = H + (p.ty - H) * e;
      g.strokeStyle = p.k; g.globalAlpha = 0.9; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + H * 0.03 * (1 - f) + 4); g.stroke();
      if (f >= 1) { ontplof(p.tx, p.ty, p.k); return false; }
      return true;
    });

    vonken = vonken.filter((s) => {
      s.t += dt;
      if (s.t >= s.d) return false;
      s.px = s.x; s.py = s.y;
      s.vx *= 1 - 1.6 * dt; s.vy = s.vy * (1 - 1.6 * dt) + H * 0.12 * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      g.globalAlpha = Math.max(0, 1 - s.t / s.d);
      g.strokeStyle = s.k; g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(s.px, s.py); g.lineTo(s.x, s.y); g.stroke();
      return true;
    });

    g.globalAlpha = 1;
    if (niveau > 0 || pijlen.length || vonken.length) requestAnimationFrame(beeld);
    else { loopt = false; g.clearRect(0, 0, W, H); }
  }

  function start() {
    if (rustig || loopt) return;
    loopt = true; vorige = performance.now();
    requestAnimationFrame(beeld);
  }

  return {
    niveau(n) { niveau = rustig ? 0 : n; if (niveau > 0) start(); },
    knal(n) { if (rustig) return; for (let i = 0; i < (n || 1); i++) setTimeout(pijl, i * 180); start(); }
  };
})();
