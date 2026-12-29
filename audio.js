// Centraal geluidssysteem van de show. Alles loopt via window.Geluid:
//   Geluid.cue('goed')        een los geluid (zie CUES)
//   Geluid.muziek('quiz')     achtergrondmuziek; er speelt er altijd maar één (zie TRACKS)
//   Geluid.muziek(null)       achtergrondmuziek uit, met fade
//   Geluid.zet({ ... })       instellingen wijzigen (worden bewaard)
// Alle geluiden worden in de browser zelf gemaakt, er zijn geen muziekbestanden nodig.
// Een nieuw geluid toevoegen = een functie toevoegen aan CUES of een patroon aan TRACKS.
window.Geluid = (function () {
  const OPSLAG = 'show-geluid';
  const inst = { muziek: true, fx: true, volMuziek: 0.7, volFx: 0.8, dempen: false, aftellen: true };
  try { Object.assign(inst, JSON.parse(localStorage.getItem(OPSLAG) || '{}')); } catch (e) { /* standaard */ }
  // Er is maar één knop voor stil: M. Die begint elke keer op 'aan', en muziek en effecten kunnen niet los uit staan.
  inst.muziek = true; inst.fx = true; inst.dempen = false;
  if (!(inst.volMuziek >= 0.1)) inst.volMuziek = 0.7;
  if (!(inst.volFx >= 0.1)) inst.volFx = 0.8;

  let ctx = null, master, busM, busF, galm, ruisBuf;
  let wil = null;            // de achtergrondtrack die nu hoort te spelen
  let actief = null;         // de synthtrack die nu loopt
  let speelFout = '';
  let eigenEl = null, eigenAan = true, eigenF = 0, eigenTimer = null, vrij = false;   // eigen mp3 van de presentator
  let quizEl = null, quizF = 0, quizTimer = null;      // de quizmuziek als gewoon audiobestand (zie maakQuiz)
  const luisteraars = [];
  // Opgenomen geluiden. Staat hier een bestand voor een naam, dan wint dat van het gemaakte geluid met dezelfde naam.
  const BESTANDEN = { aftel: 'aftel.wav' };      // aftel.wav: vijf tikken en een lange toon, precies een seconde uit elkaar
  // Een opgenomen geluid speelt via een gewoon audio-element, net als de eigen muziek. Dat is de weg die in
  // Safari bewezen werkt; de gemaakte geluiden (CUES en TRACKS) lopen via de AudioContext.
  const lokaal = {}, els = {}, golven = {};
  const fxVol = () => (inst.fx && !inst.dempen ? Math.max(0, Math.min(1, inst.volFx * 0.75)) : 0);
  // Roepjes moeten boven de muziek uitkomen: die spelen op vol effectvolume, en de muziek zakt even weg (duik).
  const elVol = (naam) => (/^(roep|geluid|bonus)-/.test(naam) ? (inst.fx && !inst.dempen ? Math.max(0, Math.min(1, inst.volFx * 1.25)) : 0) : fxVol());
  let duikTot = 0, duikF = 1;
  function maakEl(naam, url) {
    if (els[naam]) { try { els[naam].pause(); } catch (e) { /* al weg */ } }
    const el = new Audio();
    el.preload = 'auto'; el.volume = fxVol(); el.src = url;
    el.addEventListener('loadedmetadata', () => luisteraars.forEach((f) => f()));
    el.addEventListener('ended', () => {
      // Een geluid dat in een lus speelt (het raadgeluid van de geluidsronde) begint na een korte pauze opnieuw.
      if (el.lus) { clearTimeout(el.timer); el.timer = setTimeout(() => { if (!el.lus) return; try { el.currentTime = 0; } catch (e) { /* begin dan waar hij is */ } const p = el.play(); if (p && p.catch) p.catch(() => {}); }, 1500); return; }
      el.wil = false;
    });      // klaar met spelen: niet meer 'gewenst'
    el.addEventListener('error', () => {
      if (els[naam] !== el) return;
      delete els[naam];
      if (lokaal[naam]) {
        delete lokaal[naam];
        window.dispatchEvent(new CustomEvent('geluidfout', { detail: naam }));
        if (BESTANDEN[naam]) maakEl(naam, BESTANDEN[naam] + '?v=' + (window.V || ''));
      }
    });
    els[naam] = el;
  }
  const elKlaar = (naam) => !!els[naam] && els[naam].readyState >= 1 && isFinite(els[naam].duration);
  // Safari laat een audio-element pas vrij spelen nadat het één keer binnen een toets of klik is gestart.
  function maakVrij() {
    Object.keys(els).forEach((naam) => {
      const el = els[naam];
      if (el.vrij || el.bezig || !el.paused) return;
      el.bezig = true; el.wil = false; el.muted = true; el.volume = 0;    // onhoorbaar vrijmaken
      let p;
      try { p = el.play(); } catch (e) { p = null; }
      const af = (ok) => { el.bezig = false; if (ok) el.vrij = true; if (!el.wil) { el.pause(); try { el.currentTime = 0; } catch (e) { /* nog niet geladen */ } el.volume = elVol(naam); } el.muted = false; };
      if (p && p.then) p.then(() => af(true), () => af(false)); else af(true);
    });
  }

  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ---------- opbouw ----------
  function bouw() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -14; master.ratio.value = 5; master.attack.value = 0.004; master.release.value = 0.2;
    const uit = ctx.createGain(); uit.gain.value = 0.9;
    master.connect(uit); uit.connect(ctx.destination);
    // galm: een zaaltje, gemaakt van uitstervende ruis
    galm = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    galm.buffer = ir;
    const nat = ctx.createGain(); nat.gain.value = 0.22;
    galm.connect(nat); nat.connect(master);
    busM = ctx.createGain(); busF = ctx.createGain();
    [busM, busF].forEach((b) => { b.connect(master); b.connect(galm); });
    ruisBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const r = ruisBuf.getChannelData(0);
    for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
    volumes();
    return true;
  }
  function volumes() {
    if (ctx) {
      const t = ctx.currentTime;
      busM.gain.setTargetAtTime(inst.muziek && !inst.dempen ? inst.volMuziek * 0.55 : 0, t, 0.05);
      busF.gain.setTargetAtTime(inst.fx && !inst.dempen ? inst.volFx * 0.6 : 0, t, 0.05);
    }
    Object.keys(els).forEach((naam) => { els[naam].volume = elVol(naam); });
    if (eigenEl) eigenEl.volume = Math.max(0, Math.min(1, (inst.muziek && !inst.dempen ? inst.volMuziek * 0.7 : 0) * eigenF * duikF));
    if (quizEl) quizEl.volume = Math.max(0, Math.min(1, (inst.muziek && !inst.dempen ? inst.volMuziek * 0.7 : 0) * quizF * duikF));
  }
  // Browsers laten pas geluid toe na een toets of klik van de gebruiker.
  function ontgrendel() {
    // Eerst de AudioContext, dan pas de audio-elementen: zo krijgt elk zijn eigen start binnen deze toets of klik.
    if (!ctx) bouw();
    if (ctx && ctx.state !== 'running') { try { ctx.resume().then(() => zetMuziek(), () => {}); } catch (e) { /* oude browser */ } }
    maakVrij();
    if (quizEl && quizEl.fout && !quizEl.error) { quizEl.fout = ''; quizEl.vrij = false; }      // tegengehouden: binnen deze toets opnieuw proberen
    if (quizEl && !quizEl.vrij && !quizEl.bezig && quizEl.paused) {      // onhoorbaar vrijmaken, net als de losse geluiden
      const el = quizEl; el.bezig = true; el.muted = true;
      let p; try { p = el.play(); } catch (e) { p = null; }
      const af = (ok) => { el.bezig = false; if (ok) el.vrij = true; if (wil !== 'quiz') { el.pause(); try { el.currentTime = 0; } catch (e) { /* nog niet geladen */ } } el.muted = false; };
      if (p && p.then) p.then(() => af(true), () => af(false)); else af(true);
    }
    // Safari start een muziekbestand alleen binnen de toetsaanslag of klik zelf. Daarom hier meteen, en niet pas even later.
    if (eigenEl && eigenEl.src && eigenEl.paused && !eigenEl.error) {
      const moet = () => wil === 'eigen' && eigenAan;
      if (moet() || !vrij) {
        if (!moet()) { eigenF = 0; volumes(); }
        try {
          eigenEl.play().then(() => { vrij = true; speelFout = ''; if (moet()) zetMuziek(); else if (!eigenF) eigenEl.pause(); },
            (e) => { if (!e || e.name !== 'AbortError') speelFout = (e && e.name) || 'fout'; });
        } catch (e) { /* oude browser */ }
      }
    }
    zetMuziek();
  }
  Object.keys(BESTANDEN).forEach((naam) => maakEl(naam, BESTANDEN[naam] + '?v=' + (window.V || '')));
  ['keydown', 'pointerdown'].forEach((ev) => document.addEventListener(ev, ontgrendel, true));
  const klaar = () => ctx && ctx.state === 'running';

  // ---------- instrumenten ----------
  function omh(t, a, d, piek, dest) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, piek), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(dest);
    return g;
  }
  function toon(type, f, t, dur, dest, detune) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (detune) o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(t + dur + 0.1);
    return o;
  }
  function ruis(t, dur, dest) {
    const s = ctx.createBufferSource();
    s.buffer = ruisBuf; s.loop = true;
    s.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.1);
    return s;
  }
  function filter(type, f, q, dest) {
    const fl = ctx.createBiquadFilter();
    fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7;
    fl.connect(dest);
    return fl;
  }
  const I = {
    kick(t, d, v) {
      const g = omh(t, 0.004, 0.3, (v || 1) * 0.9, d);
      const o = toon('sine', 150, t, 0.35, g);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    },
    snare(t, d, v) {
      v = v || 1;
      ruis(t, 0.2, filter('bandpass', 1900, 0.8, omh(t, 0.002, 0.17, v * 0.55, d)));
      toon('triangle', 190, t, 0.1, omh(t, 0.002, 0.09, v * 0.4, d));
    },
    hat(t, d, v, open) {
      ruis(t, open ? 0.3 : 0.06, filter('highpass', 7500, 0.7, omh(t, 0.002, open ? 0.26 : 0.045, (v || 1) * 0.22, d)));
    },
    crash(t, d, v, dur) {
      ruis(t, dur || 1.8, filter('highpass', 4200, 0.5, omh(t, 0.004, dur || 1.8, (v || 1) * 0.4, d)));
    },
    klap(t, d, v) {
      [0, 0.012, 0.026].forEach((x) => ruis(t + x, 0.12, filter('bandpass', 1300, 1.2, omh(t + x, 0.002, 0.11, (v || 1) * 0.35, d))));
    },
    tik(t, d, v, f) {
      toon('sine', f || 1900, t, 0.05, omh(t, 0.001, 0.045, (v || 1) * 0.3, d));
    },
    pauk(t, d, m, v) {
      const g = omh(t, 0.006, 0.9, (v || 1) * 0.8, d);
      const o = toon('sine', hz(m) * 1.25, t, 1, g);
      o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.08);
      ruis(t, 0.15, filter('lowpass', 300, 0.7, omh(t, 0.003, 0.12, (v || 1) * 0.5, d)));
    },
    bas(t, d, m, dur, v) {
      const g = omh(t, 0.008, dur, (v || 1) * 0.5, d);
      const fl = filter('lowpass', 900, 3, g);
      fl.frequency.setValueAtTime(1100, t); fl.frequency.exponentialRampToValueAtTime(260, t + dur * 0.8);
      toon('sawtooth', hz(m), t, dur, fl);
      toon('sine', hz(m), t, dur, g);
    },
    // blazers: twee licht ontstemde zaagtanden per noot, het filter opent bij de aanzet
    koper(t, d, noten, dur, v) {
      v = (v || 1) * 0.16 / Math.sqrt(noten.length);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.035);
      g.gain.setValueAtTime(v, t + Math.max(0.04, dur - 0.06));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
      g.connect(d);
      const fl = filter('lowpass', 500, 1.4, g);
      fl.frequency.setValueAtTime(500, t);
      fl.frequency.exponentialRampToValueAtTime(3600, t + 0.05);
      fl.frequency.exponentialRampToValueAtTime(1700, t + Math.max(0.1, dur));
      noten.forEach((m) => {
        [-9, 8].forEach((det) => {
          const o = toon('sawtooth', hz(m), t, dur + 0.15, fl, det);
          if (dur > 0.5) {           // lange noten krijgen een licht vibrato
            const l = ctx.createOscillator(), lg = ctx.createGain();
            l.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(hz(m) * 0.006, t + 0.5);
            l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.2);
          }
        });
      });
      return fl;
    },
    strijk(t, d, noten, dur, v, aanzet) {
      v = (v || 1) * 0.11 / Math.sqrt(noten.length);
      const a = aanzet == null ? 0.25 : aanzet;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + a);
      g.gain.setValueAtTime(v, t + Math.max(a, dur - 0.05));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
      g.connect(d);
      const fl = filter('lowpass', 2200, 0.6, g);
      noten.forEach((m) => [-13, 0, 12].forEach((det) => toon('sawtooth', hz(m), t, dur + 0.35, fl, det)));
    },
    pluk(t, d, m, dur, v, type) {
      const g = omh(t, 0.004, dur, (v || 1) * 0.16, d);
      const fl = filter('lowpass', 2600, 1, g);
      toon(type || 'square', hz(m), t, dur, fl);
    },
    bel(t, d, m, v, dur) {
      dur = dur || 1;
      toon('sine', hz(m), t, dur, omh(t, 0.003, dur, (v || 1) * 0.28, d));
      toon('sine', hz(m) * 2.76, t, dur * 0.5, omh(t, 0.003, dur * 0.4, (v || 1) * 0.07, d));
      toon('sine', hz(m) * 2, t, dur * 0.7, omh(t, 0.003, dur * 0.6, (v || 1) * 0.09, d));
    },
    zwiep(t, d, v, dur, omlaag) {
      dur = dur || 0.4;
      const fl = filter('bandpass', 500, 1.5, omh(t, dur * 0.6, dur * 0.4, (v || 1) * 0.3, d));
      fl.frequency.setValueAtTime(omlaag ? 5000 : 400, t);
      fl.frequency.exponentialRampToValueAtTime(omlaag ? 300 : 5000, t + dur);
      ruis(t, dur, fl);
    },
    dreun(t, d, v) {           // diepe, warme basklap
      const g = omh(t, 0.005, 0.7, (v || 1) * 0.9, d);
      const o = toon('sine', 95, t, 0.8, g);
      o.frequency.exponentialRampToValueAtTime(36, t + 0.35);
      ruis(t, 0.25, filter('lowpass', 500, 0.7, omh(t, 0.003, 0.22, (v || 1) * 0.5, d)));
    },
    roffel(t, d, dur, v) {
      const n = Math.floor(dur / 0.045);
      for (let i = 0; i < n; i++) I.snare(t + i * 0.045, d, (v || 1) * (0.15 + 0.6 * (i / n)) * (i % 2 ? 0.8 : 1));
    }
  };

  // ---------- losse geluiden ----------
  // Elke functie krijgt (t = starttijd, d = uitgang, o = opties) en plant zijn noten in.
  const CUES = {
    // Nieuwe ronde: swingende bigband-fanfare, ruim zes seconden
    ronde(t, d) {
      const b = 60 / 138;
      const B = (x) => t + (Math.floor(x) + (x % 1 ? 0.66 : 0)) * b;     // tellen, met swing op de 'en'
      const loop = [46, 50, 53, 55, 51, 55, 58, 60, 53, 57, 60, 63];        // lopende bas
      loop.forEach((m, i) => I.bas(B(i), d, m - 12, b * 0.9, 0.9));
      for (let i = 0; i < 12; i++) {
        I.hat(B(i), d, 0.9); if (i % 2) { I.hat(B(i + 0.5), d, 0.6); I.snare(B(i), d, 0.35); }
        if (i % 4 === 0) I.kick(B(i), d, 0.8);
      }
      const Bb6 = [58, 62, 65, 67], Eb9 = [55, 58, 61, 65], F7 = [57, 60, 63, 65];
      I.koper(B(0), d, Bb6, 0.16, 1); I.koper(B(1.5), d, Bb6, 0.14, 0.9); I.koper(B(3), d, Bb6, 0.3, 1);
      I.koper(B(4), d, Eb9, 0.16, 1); I.koper(B(5.5), d, Eb9, 0.14, 0.9); I.koper(B(7), d, Eb9, 0.3, 1);
      [65, 67, 70, 72, 74, 75, 77].forEach((m, i) => I.koper(B(8 + i * 0.5), d, [m, m - 12], 0.14, 0.9));
      I.koper(B(8), d, F7, b * 3.4, 0.5);
      I.roffel(B(11), d, b, 0.7);
      const e = B(12);
      I.koper(e, d, [46, 58, 62, 65, 70, 74, 77], 1.7, 1.5);
      I.crash(e, d, 1, 2.2); I.kick(e, d, 1); I.pauk(e, d, 34, 0.9); I.bas(e, d, 34, 1.4, 1);
      I.koper(e + 0.01, d, [82], 0.5, 0.5);
    },
    // Ronde-start: korte sting, 'ba-da-DAAH'
    sting(t, d) {
      I.koper(t, d, [55, 59, 62, 67], 0.1, 1); I.snare(t, d, 0.6);
      I.koper(t + 0.16, d, [55, 59, 62, 67], 0.1, 1); I.snare(t + 0.16, d, 0.6);
      I.koper(t + 0.34, d, [48, 60, 64, 67, 72, 76], 0.75, 1.4);
      I.kick(t + 0.34, d, 1); I.crash(t + 0.34, d, 0.7, 1.2); I.bas(t + 0.34, d, 36, 0.7, 1);
    },
    // Vraag verschijnt: subtiel
    vraag(t, d) {
      I.zwiep(t, d, 0.6, 0.35);
      I.bel(t + 0.3, d, 79, 0.5, 0.7); I.bel(t + 0.4, d, 84, 0.4, 0.8);
    },
    goed(t, d) {
      [72, 76, 79, 84].forEach((m, i) => I.bel(t + i * 0.085, d, m, 0.9, 0.9));
    },
    // Fout: de treurige trombone, 'wah wah wah waaah'
    fout(t, d) {
      const noten = [58, 57, 56, 55], lengtes = [0.36, 0.36, 0.36, 1.1];
      let x = t;
      noten.forEach((m, i) => {
        const dur = lengtes[i];
        const g = omh(x, 0.03, dur, 0.34, d);
        const fl = filter('lowpass', 500, 4, g);
        fl.frequency.setValueAtTime(380, x); fl.frequency.linearRampToValueAtTime(1300, x + dur * 0.35); fl.frequency.linearRampToValueAtTime(420, x + dur);
        const o = toon('sawtooth', hz(m), x, dur, fl), o2 = toon('sawtooth', hz(m - 12), x, dur, fl, 6);
        if (i === 3) {
          [o, o2].forEach((oo, k) => {
            oo.frequency.setValueAtTime(hz(m - 12 * k), x + 0.35);
            oo.frequency.exponentialRampToValueAtTime(hz(m - 12 * k - 3), x + dur);
            const l = ctx.createOscillator(), lg = ctx.createGain();
            l.frequency.value = 6; lg.gain.value = hz(m) * 0.02;
            l.connect(lg); lg.connect(oo.frequency); l.start(x); l.stop(x + dur + 0.1);
          });
        }
        x += dur + 0.03;
      });
    },
    // Score-update: kort rinkelend jingletje
    score(t, d) {
      [76, 79, 83, 88].forEach((m, i) => I.pluk(t + i * 0.06, d, m, 0.16, 0.8));
      I.bel(t + 0.26, d, 88, 0.8, 0.9); I.bel(t + 0.26, d, 95, 0.5, 0.9);
    },
    // Tussenstand: roffel, klap, groot akkoord
    tussenstand(t, d) {
      I.roffel(t, d, 1.5, 0.9);
      I.strijk(t, d, [38, 50, 57], 1.5, 1.2, 1.2);
      for (let i = 0; i < 6; i++) I.pauk(t + 0.9 + i * 0.1, d, 38, 0.3 + i * 0.1);
      const e = t + 1.55;
      I.koper(e, d, [38, 50, 57, 62, 65, 69], 0.28, 1.3); I.kick(e, d, 1); I.pauk(e, d, 38, 1);
      I.koper(e + 0.42, d, [43, 55, 62, 67, 71, 74, 79], 1.4, 1.5);
      I.crash(e + 0.42, d, 1, 2.2); I.kick(e + 0.42, d, 1); I.pauk(e + 0.42, d, 31, 1); I.bas(e + 0.42, d, 31, 1.2, 1);
    },
    // Finale: theatrale opbouw met pauken en strijkers, daarna drie klappen
    finale(t, d) {
      I.strijk(t, d, [38, 45, 50], 1.9, 1.4, 1.4);
      I.strijk(t + 0.9, d, [62, 65, 69], 1.0, 1, 0.8);
      for (let i = 0; i < 16; i++) I.pauk(t + i * 0.115, d, i % 4 === 3 ? 33 : 38, 0.25 + i * 0.045);
      I.roffel(t + 0.9, d, 0.95, 0.8);
      I.zwiep(t + 1.2, d, 0.7, 0.7);
      const e = t + 1.9;
      [[38, 50, 57, 62, 65], [34, 46, 53, 58, 62], [33, 45, 52, 57, 61]].forEach((ak, i) => {
        const x = e + i * 0.32;
        I.koper(x, d, ak, 0.2, 1.3); I.kick(x, d, 1); I.pauk(x, d, ak[0], 0.9); I.snare(x, d, 0.5);
      });
      const z = e + 0.98;
      I.koper(z, d, [38, 50, 57, 62, 66, 69, 74, 78], 1.5, 1.6);
      I.crash(z, d, 1.1, 2.4); I.kick(z, d, 1); I.pauk(z, d, 26, 1); I.bas(z, d, 26, 1.4, 1);
    },
    // Winnaar: overwinningsfanfare
    winnaar(t, d) {
      const tr = 0.13;
      const mel = [[67, 0], [67, tr], [67, tr * 2], [72, tr * 3, 0.5], [67, 0.95], [72, 0.95 + tr], [76, 0.95 + tr * 2], [79, 0.95 + tr * 3, 0.55],
        [76, 1.95], [79, 1.95 + tr], [84, 1.95 + tr * 2, 0.4], [79, 2.75, 0.14], [84, 2.95, 1.9]];
      mel.forEach(([m, x, dur]) => I.koper(t + x, d, [m, m - 12], dur || 0.1, 1.1));
      I.koper(t + tr * 3, d, [48, 55, 60, 64], 0.5, 0.9); I.koper(t + 0.95 + tr * 3, d, [48, 55, 60, 64], 0.55, 0.9);
      I.koper(t + 1.95 + tr * 2, d, [53, 57, 60, 65], 0.4, 0.9); I.koper(t + 2.75, d, [55, 59, 62, 67], 0.14, 0.9);
      I.koper(t + 2.95, d, [48, 55, 60, 64, 67, 72, 76], 1.9, 1.5);
      [tr * 3, 0.95 + tr * 3, 1.95 + tr * 2, 2.95].forEach((x, i) => { I.kick(t + x, d, 1); I.crash(t + x, d, i === 3 ? 1.1 : 0.5, i === 3 ? 2.8 : 0.9); I.bas(t + x, d, i === 2 ? 41 : 36, 0.5, 1); });
      [0, tr, tr * 2, 0.95, 0.95 + tr, 0.95 + tr * 2, 1.95, 1.95 + tr].forEach((x) => I.snare(t + x, d, 0.6));
      I.roffel(t + 2.3, d, 0.65, 0.8); I.pauk(t + 2.95, d, 36, 1);
      for (let i = 0; i < 16; i++) I.bel(t + 3.05 + i * 0.1, d, [84, 88, 91, 96][i % 4] + (i > 7 ? 0 : -12), 0.5, 0.8);
      I.koper(t + 4.95, d, [48, 60, 64, 67, 72], 0.12, 1.2); I.kick(t + 4.95, d, 1);
      I.koper(t + 5.25, d, [48, 60, 64, 67, 72, 76, 84], 1.2, 1.5); I.kick(t + 5.25, d, 1); I.crash(t + 5.25, d, 1.1, 2.6); I.pauk(t + 5.25, d, 36, 1);
    },
    // Aftellen: elke tel één klap, steeds heftiger. o.i = hoeveelste tel, o.n = aantal tellen
    tel(t, d, o) {
      const f = o.n > 1 ? o.i / (o.n - 1) : 1;            // 0 = eerste tel, 1 = laatste
      I.dreun(t, d, 0.75 + 0.25 * f); I.kick(t, d, 0.9); I.klap(t, d, 0.5 + 0.5 * f);
      const m = 69 + o.i * 2;
      I.pluk(t, d, m, 0.22, 1.1 + f); I.pluk(t + 0.07, d, m + 12, 0.16, 0.6 + f * 0.6);
      I.strijk(t, d, [45 + o.i, 57 + o.i, 60 + o.i], 0.85, 0.6 + f * 0.9, 0.5);
      const tikken = 1 + Math.round(f * 3);                // steeds meer tikken tussen de tellen
      for (let k = 1; k <= tikken; k++) I.hat(t + k / (tikken + 1), d, 0.5 + f * 0.5);
      if (o.i === o.n - 1) { I.roffel(t + 0.45, d, 0.5, 1); I.zwiep(t + 0.4, d, 0.9, 0.58); }
    },
    go(t, d) {
      I.dreun(t, d, 1); I.kick(t, d, 1); I.crash(t, d, 1.2, 2.6); I.pauk(t, d, 34, 1);
      ruis(t, 0.9, filter('lowpass', 900, 0.7, omh(t, 0.005, 0.8, 0.5, d)));
      I.koper(t, d, [46, 58, 62, 65, 70, 74, 77, 82], 1.25, 1.7); I.bas(t, d, 34, 1.1, 1);
      [70, 74, 77, 82, 86, 89, 94].forEach((m, i) => I.pluk(t + 0.04 + i * 0.05, d, m, 0.2, 0.9));
      I.koper(t + 0.5, d, [89], 0.6, 0.5);
    }
  };

  // ---------- achtergrondmuziek ----------
  // Een track is een patroon van zestiende noten dat eindeloos doorloopt; omdat elke
  // noot los wordt ingepland, zit er geen hoorbare naad tussen de herhalingen.
  const TRACKS = {
    // Quizmuziek: funky, elektronisch, niet te druk
    quiz: {
      bpm: 108,
      stap(s, t, d) {
        const maat = Math.floor(s / 16) % 4, x = s % 16, dt = 60 / 108 / 4;
        const grond = [45, 45, 50, 52][maat];
        const akk = [[57, 60, 64, 67], [57, 60, 64, 67], [57, 60, 62, 65], [56, 59, 62, 64]][maat];
        if (x === 0 || x === 10) I.kick(t, d, 0.8);
        if (x === 7) I.kick(t, d, 0.45);
        if (x === 4 || x === 12) { I.klap(t, d, 0.7); I.snare(t, d, 0.3); }
        if (x % 2 === 0) I.hat(t, d, x % 4 === 2 ? 0.9 : 0.55, x === 14 && maat === 3);
        else if (x === 3 || x === 11) I.hat(t, d, 0.3);
        const bas = { 0: 0, 3: 0, 6: 12, 8: 0, 11: 7, 13: 10, 14: 12 }[x];
        if (bas != null) I.bas(t, d, grond - 12 + bas, dt * (x === 0 ? 2.4 : 1.3), 0.9);
        if (x === 3 || x === 10) akk.forEach((m) => I.pluk(t, d, m + 12, 0.14, 0.5, 'sawtooth'));
        if (maat % 2 === 1 && x % 2 === 0 && x >= 8) {        // arcade-loopje aan het eind van elke tweede maat
          const pent = [0, 3, 5, 7, 10, 12];
          I.pluk(t, d, grond + 36 + pent[(x / 2 + maat) % 6], 0.09, 0.42);
        }
        if (maat === 0 && x === 0 && s > 0) I.bel(t, d, 81, 0.25, 0.8);
      }
    },
    // Laatste tien seconden: tikkende klok, strijkers die elke maat een halve toon stijgen
    spanning: {
      bpm: 132,
      stap(s, t, d) {
        const maat = Math.floor(s / 16), x = s % 16, tr = Math.min(maat, 7);
        const druk = maat >= 2;
        if (x % 4 === 0) { I.tik(t, d, 1, 1900); I.kick(t, d, x === 0 ? 0.9 : 0.5); }
        if (x % 4 === 2) I.tik(t, d, 0.7, 1500);
        if (druk && x % 2 === 1) I.tik(t, d, 0.4, 2300);
        if (x % 2 === 0) I.strijk(t, d, [(x % 4 === 0 ? 50 : 53) + tr], 0.1, 1.3, 0.02);
        if (x === 0) { I.strijk(t, d, [38 + tr, 45 + tr], 1.7, 1.1, 0.3); I.bas(t, d, 26 + tr, 0.5, 0.9); }
        if (maat >= 3 && x % 4 === 0) I.pauk(t, d, 38 + tr, 0.5);
        if (maat >= 4 && x >= 8) I.snare(t, d, 0.2 + (x - 8) * 0.05);
      }
    }
  };

  function stopTrack(tr, fade) {
    if (!tr) return;
    clearInterval(tr.timer);
    const t = ctx.currentTime;
    tr.g.gain.cancelScheduledValues(t);
    tr.g.gain.setTargetAtTime(0, t, (fade || 0.35) / 3);
    setTimeout(() => { try { tr.g.disconnect(); } catch (e) { /* al weg */ } }, 1200);
  }
  function startTrack(naam) {
    const def = TRACKS[naam], dt = 60 / def.bpm / 4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 0.5);
    g.connect(busM);
    const tr = { naam, g, s: 0, t: ctx.currentTime + 0.1 };
    const plan = () => {
      if (tr.t < ctx.currentTime) tr.t = ctx.currentTime + 0.05;   // na een pauze van het tabblad weer aanhaken
      while (tr.t < ctx.currentTime + 0.3) { def.stap(tr.s, tr.t, g); tr.s++; tr.t += dt; }
    };
    plan();
    tr.timer = setInterval(plan, 60);
    return tr;
  }
  function fadeEigen(doel) {
    if (!eigenEl) return;
    clearInterval(eigenTimer);
    if (doel > 0 && eigenEl.paused) eigenEl.play().then(() => { vrij = true; speelFout = ''; }, (e) => { if (!e || e.name !== 'AbortError') speelFout = (e && e.name) || 'fout'; });
    eigenTimer = setInterval(() => {
      eigenF += Math.sign(doel - eigenF) * 0.06;
      if (Math.abs(doel - eigenF) < 0.07) {
        eigenF = doel; clearInterval(eigenTimer);
        if (!doel) eigenEl.pause();
      }
      volumes();
    }, 40);
  }
  function fadeQuiz(doel) {
    clearInterval(quizTimer);
    if (doel > 0 && quizEl.paused) {
      quizF = 0; volumes();
      try { quizEl.currentTime = 0; } catch (e) { /* begin dan waar hij stond */ }
      const p = quizEl.play();
      if (p && p.then) p.then(() => { quizEl.vrij = true; }, (e) => { if (!e || e.name !== 'AbortError') { quizEl.fout = (e && e.name) || 'fout'; zetMuziek(); } });
    }
    quizTimer = setInterval(() => {
      quizF += Math.sign(doel - quizF) * 0.12;
      if (Math.abs(doel - quizF) < 0.13) { quizF = doel; clearInterval(quizTimer); if (!doel) quizEl.pause(); }
      volumes();
    }, 40);
  }
  // De quizmuziek één keer vooruit uitrekenen en als audiobestand klaarzetten. Een gewoon audio-element is de weg
  // die in Safari bewezen werkt; lukt dit niet, dan speelt de muziek zoals voorheen via de AudioContext.
  async function maakQuiz() {
    try {
      const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!OC || quizEl) return;
      const SR = 44100, def = TRACKS.quiz, dt = 60 / def.bpm / 4, lus = Math.round(64 * dt * SR), N = 8;     // lus = vier maten
      const off = new OC(1, lus * 2, SR), oud = [ctx, busM, busF, ruisBuf];
      ctx = off; busM = busF = off.destination;
      ruisBuf = off.createBuffer(1, SR * 2, SR);
      const r = ruisBuf.getChannelData(0);
      for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
      try { for (let s = 0; s < 128; s++) def.stap(s, s * dt, off.destination); } finally { [ctx, busM, busF, ruisBuf] = oud; }
      // de tweede helft is een naadloze lus: daar klinkt de uitloop van de vorige maten al in door
      const d = (await off.startRendering()).getChannelData(0).subarray(lus, lus * 2);
      let piek = 0;
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > piek) piek = v; }
      if (!(piek > 0.001)) return;
      const k = 0.5 / piek, buf = new ArrayBuffer(44 + lus * N * 2), dv = new DataView(buf);
      const tekst = (o, t) => { for (let i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); };
      tekst(0, 'RIFF'); dv.setUint32(4, 36 + lus * N * 2, true); tekst(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); tekst(36, 'data'); dv.setUint32(40, lus * N * 2, true);
      for (let n = 0; n < N; n++) for (let i = 0; i < lus; i++) dv.setInt16(44 + (n * lus + i) * 2, Math.max(-1, Math.min(1, d[i] * k)) * 32767, true);
      const el = new Audio();
      el.preload = 'auto'; el.loop = true; el.volume = 0; el.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
      el.addEventListener('canplaythrough', () => zetMuziek(), { once: true });
      el.addEventListener('error', () => { el.fout = 'fout'; zetMuziek(); });
      quizEl = el;
    } catch (e) { console.error(e); }
  }
  setTimeout(maakQuiz, 800);
  // Breng wat er speelt in lijn met wat er hoort te spelen. Meermaals aanroepen kan geen kwaad.
  function zetMuziek() {
    const viaEl = wil === 'quiz' && quizEl && quizEl.readyState >= 2 && !quizEl.fout;      // quizmuziek als bestand: werkt ook als Safari de AudioContext tegenhoudt
    const synth = TRACKS[wil] && !viaEl ? wil : null;
    if (quizEl) {
      if (viaEl && (quizEl.paused || quizF < 1)) fadeQuiz(1);
      else if (!viaEl && (!quizEl.paused || quizF > 0) && !quizEl.bezig) fadeQuiz(0);
    }
    if (klaar()) {
      if (actief && actief.naam !== synth) { stopTrack(actief); actief = null; }
      if (synth && !actief) actief = startTrack(synth);
    }
    const eigenDoel = wil === 'eigen' && eigenAan ? 1 : 0;
    if (eigenEl && (eigenDoel ? eigenEl.paused || eigenF < 1 : !eigenEl.paused)) fadeEigen(eigenDoel);
  }

  // De duik: zolang een roepje klinkt, zakt de muziek naar 40% en komt daarna vloeiend terug.
  setInterval(() => {
    const doel = Date.now() < duikTot ? 0.4 : 1;
    if (duikF === doel) return;
    duikF += Math.sign(doel - duikF) * (doel < duikF ? 0.2 : 0.06);
    if (Math.abs(doel - duikF) < 0.07) duikF = doel;
    volumes();
  }, 40);

  // Bewaker: houdt de browser de muziek tegen of valt ze stil, dan pakt dit ze vanzelf weer op zodra het mag.
  setInterval(() => {
    if (ctx && ctx.state !== 'running') { try { ctx.resume().then(() => zetMuziek(), () => {}); } catch (e) { /* oude browser */ } }
    if (eigenEl && eigenEl.src && wil === 'eigen' && eigenAan && eigenEl.paused && !eigenEl.error) zetMuziek();
  }, 1500);

  const bewaar = () => { try { localStorage.setItem(OPSLAG, JSON.stringify(inst)); } catch (e) { /* jammer */ } };

  return {
    inst,
    cues: Object.keys(BESTANDEN).concat(Object.keys(CUES)),
    heeft: elKlaar,
    duur: (naam) => (elKlaar(naam) ? els[naam].duration : 0),
    // Een opgenomen geluid van de eigen computer (blijft in deze browser, wordt nergens geüpload).
    laad(naam, blob) { lokaal[naam] = blob; delete golven[naam]; maakEl(naam, URL.createObjectURL(blob)); },
    // De golfvorm van een eigen geluid: n waarden van 0 tot 1 (hoe hard het op dat moment is), voor de tekening op tv.
    golf(naam, n) {
      if (golven[naam]) return golven[naam];
      const b = lokaal[naam];
      if (!b || !b.arrayBuffer) return Promise.resolve(null);
      return (golven[naam] = b.arrayBuffer().then((buf) => new Promise((ok) => {
        const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!OC) return ok(null);
        const klaar = (ab) => {
          const d = ab.getChannelData(0), st = Math.max(1, Math.floor(d.length / n)), p = [];
          let max = 0;
          for (let i = 0; i < n; i++) { let m = 0; for (let j = i * st, e = Math.min(d.length, j + st); j < e; j += 8) { const v = Math.abs(d[j]); if (v > m) m = v; } p.push(m); if (m > max) max = m; }
          ok(p.map((x) => (max ? x / max : 0)));
        };
        try { const r = new OC(1, 44100, 44100).decodeAudioData(buf, klaar, () => ok(null)); if (r && r.catch) r.catch(() => ok(null)); } catch (e) { ok(null); }
      })).catch(() => null));
    },
    tijd(naam) { const el = els[naam]; return el ? { t: el.currentTime || 0, d: isFinite(el.duration) ? el.duration : 0, speelt: !el.paused && !el.muted } : null; },
    gekozen: (naam) => !!lokaal[naam],
    // Hoe een eigen geluid ervoor staat, voor het logboek.
    status(naam) { const el = els[naam]; return !lokaal[naam] ? 'niet geladen' : !el ? 'kan niet afspelen' : (elKlaar(naam) ? 'klaar' : 'laadt nog') + (el.vrij ? ', vrij' : ', NIET vrij') + (el.fout ? ', fout ' + el.fout : '') + ', volume ' + el.volume.toFixed(2) + (el.paused ? ', stil' : ', speelt op ' + el.currentTime.toFixed(1) + ' s'); },
    stop(naam) {
      const el = els[naam];
      if (!el) return;
      clearTimeout(el.timer); el.wil = false; el.lus = false;
      if (el.bezig) return;      // wordt net onhoorbaar vrijgemaakt voor Safari: niet onderbreken, anders mag hij daarna nooit spelen
      try { el.pause(); } catch (e) { /* al klaar */ }
    },
    // Speel een los geluid. wacht = seconden uitstel, o = opties voor het geluid.
    cue(naam, wacht, o) {
      if (elKlaar(naam)) {
        const el = els[naam];
        clearTimeout(el.timer);
        const start = () => {
          el.wil = true; el.muted = false; el.volume = elVol(naam); el.lus = !!(o && o.lus);
          if (/^(roep|bonus)-/.test(naam)) duikTot = Date.now() + (isFinite(el.duration) ? el.duration : 2) * 1000 + 150;
          try { el.currentTime = Math.max(0, (o && o.vanaf) || 0); } catch (e) { /* begin dan bij het begin */ }
          const p = el.play();
          if (p && p.then) p.then(() => { el.vrij = true; el.fout = ''; }, (e) => { if (!e || e.name !== 'AbortError') el.fout = (e && e.name) || 'fout'; });
        };
        if (wacht) el.timer = setTimeout(start, wacht * 1000); else start();
        return;
      }
      if (ctx && ctx.state !== 'running') { try { ctx.resume().catch(() => {}); } catch (e) { /* oude browser */ } }
      if (!klaar() || !CUES[naam]) return;
      try { CUES[naam](ctx.currentTime + 0.03 + (wacht || 0), busF, o || {}); } catch (e) { console.error(e); }
    },
    // Kies de achtergrondmuziek: 'quiz', 'spanning', 'eigen' (de mp3 van de presentator) of null.
    muziek(naam) {
      if (naam === wil) return;
      wil = naam || null;
      zetMuziek();
    },
    // De eigen mp3 van de presentator loopt ook via dit systeem, zodat er nooit twee tracks tegelijk spelen.
    eigen(el) { eigenEl = el; el.loop = true; eigenF = 0; volumes(); },
    nieuwNummer() { eigenF = 0; volumes(); zetMuziek(); },
    // Alles opnieuw starten. Aanroepen vanuit een toets of klik, anders houdt de browser het tegen.
    herstel() {
      inst.dempen = false; inst.muziek = true; inst.fx = true;
      if (!(inst.volMuziek >= 0.3)) inst.volMuziek = 0.7;
      if (!(inst.volFx >= 0.3)) inst.volFx = 0.8;
      bewaar();
      if (actief) { clearInterval(actief.timer); actief = null; }
      if (ctx) { try { ctx.close().catch(() => {}); } catch (e) { /* al dicht */ } }
      ctx = null;
      // Losse geluiden die nog lopen stoppen; ze niet opnieuw 'vrijmaken', want dat speelde ze allemaal tegelijk af.
      Object.keys(els).forEach((n) => { const el = els[n]; clearTimeout(el.timer); el.wil = false; el.fout = ''; if (!el.bezig) { try { el.pause(); el.currentTime = 0; } catch (e) { /* stond al stil */ } } });
      speelFout = ''; vrij = false;
      if (eigenEl) { clearInterval(eigenTimer); try { eigenEl.pause(); } catch (e) { /* stond al stil */ } eigenF = 0; }
      if (quizEl) { clearInterval(quizTimer); try { quizEl.pause(); } catch (e) { /* stond al stil */ } quizF = 0; quizEl.fout = ''; quizEl.vrij = false; }
      ontgrendel();
      volumes();
      luisteraars.forEach((f) => f());
    },
    eigenAan(aan) { eigenAan = !!aan; zetMuziek(); luisteraars.forEach((f) => f()); },
    speeltEigen: () => eigenAan,
    // Voor de statusregel in het menu: wat doet het geluid op dit moment?
    toestand: () => ({ ctx: ctx ? ctx.state : 'uit', wil, eigenAan, pauze: eigenEl ? eigenEl.paused : true, vol: eigenEl ? eigenEl.volume : 0,
      fout: eigenEl && eigenEl.error ? eigenEl.error.code : 0, blok: speelFout, synth: actief ? actief.naam : '', quizT: quizEl ? quizEl.currentTime : 0, quizVol: quizEl ? quizEl.volume : 0, quiz: !quizEl ? 'geen' : quizEl.fout ? 'TEGENGEHOUDEN' : quizEl.paused ? (quizEl.vrij ? 'klaar' : 'wacht op toets') : 'speelt',
      els: Object.keys(els).map((n) => n + (lokaal[n] ? ' (eigen)' : '') + (els[n].fout ? ' TEGENGEHOUDEN' : !elKlaar(n) ? ' laadt' : els[n].vrij ? ' klaar' : ' wacht op toets')).join(', ') }),
    // Zelftest: rekent een geluid of track door zonder het af te spelen en geeft piek en gemiddeld niveau.
    async meet(naam, sec) {
      const oud = [ctx, busM, busF, ruisBuf];
      const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100 * sec, 44100);
      ctx = off; busM = busF = off.destination;
      ruisBuf = off.createBuffer(1, 88200, 44100);
      const r = ruisBuf.getChannelData(0);
      for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
      try {
        if (CUES[naam]) CUES[naam](0.05, off.destination, { i: 4, n: 5 });
        else { const def = TRACKS[naam], dt = 60 / def.bpm / 4; for (let s = 0, t = 0.05; t < sec; s++, t += dt) def.stap(s, t, off.destination); }
      } finally { [ctx, busM, busF, ruisBuf] = oud; }
      const d = (await off.startRendering()).getChannelData(0);
      let piek = 0, som = 0, laatste = 0;
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > piek) piek = v; som += v * v; if (v > 0.01) laatste = i; }
      return { piek: +piek.toFixed(2), rms: +Math.sqrt(som / d.length).toFixed(3), duur: +(laatste / 44100).toFixed(2), nan: d.some((v) => v !== v) };
    },
    zet(w) { Object.assign(inst, w); bewaar(); volumes(); luisteraars.forEach((f) => f()); },
    bij(f) { luisteraars.push(f); }
  };
})();
