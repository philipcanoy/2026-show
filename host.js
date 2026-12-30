// Tv-scherm + bediening van de presentator. Dit scherm is de baas over de
// spelstand: het schrijft de stand naar de database, telefoons lezen mee.
(async function () {
  const $ = (s) => document.querySelector(s);
  const stage = $('#stage');
  const S = window.SHOW;

  if (await versieCheck('host.html')) return;
  try { await DB.init(); } catch (e) {
    stage.innerHTML = `<p class="loading">Kan geen verbinding maken: ${esc(e.message)}</p>`;
    return;
  }

  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

  let room = localStorage.getItem('show-host-room');
  let state = room ? await DB.get(`rooms/${room}/state`) : null;
  if (!state) {
    room = newCode();
    localStorage.setItem('show-host-room', room);
    state = { phase: 'welkom', v: window.V };
    await DB.set(`rooms/${room}/state`, state);
  }
  // Een kamer die nog halverwege een ronde van een oudere versie zit, gaat terug naar de lobby.
  const kent = (id) => !id || !!EV[id];
  if (!(state.sets || []).flat().every(kent) || state.order
      || (['question', 'reveal'].includes(state.phase) && !state.kaarten && !state.ronde)) {
    state = { phase: 'lobby', scores: state.scores || {} };
  }
  const base = 'rooms/' + room;
  const joinURL = new URL('index.html?room=' + room + '&v=' + window.V, location.href).href;
  const kortURL = new URL('./?room=' + room, location.href).href.replace(/^https?:\/\//, '');
  let DRANK = localStorage.getItem('show-drank') !== '0';
  let WINKEL = localStorage.getItem('show-winkel-aan') === '1';      // uit: geen winkel, verdubbelaars, hints of schild
  const save = () => { state.v = window.V; state.drank = DRANK; state.winkel = WINKEL; return DB.set(base + '/state', state); };
  if (state.v !== window.V) await save();

  let players = {}, answers = {}, seen = {}, screenKey = '', lastFx = '';
  const known = new Set();

  $('#mode').textContent = DB.mode === 'demo'
    ? 'Demomodus: alleen tabbladen in deze browser kunnen meedoen'
    : 'Live · code ' + room;

  // ---------- spelverloop ----------
  const fotos = {};
  const RIJEN = S.rijen || 5;       // aantal keer dat je een rij moet maken
  const PER_RIJ = 4;                 // nieuwsfeiten per rij
  // Ronde 2, "Wazig!": foto's die langzaam scherp worden
  // Wazig!: de vaste foto's uit vragen.js, en daarna elke geladen kinderfoto (kinderfoto-NAAM.jpg): 'Wie is dit?'
  const WZ0 = (window.WAZIG || []).filter((w) => Array.isArray(w.goed) && w.goed.length), WZ = WZ0.slice();
  const WT = S.wazigTijd || 20, W_WACHT = 5;      // na W_WACHT seconden verschijnen de antwoorden
  const SC = [];      // De ronde Dichtst erbij! is vervangen door de geluidsronde. De vragen staan nog in vragen.js (window.SCHAT).
  // Ronde 4, "Spotify Wrapped": van wie is deze Wrapped? De gegevens staan niet op de site:
  // de presentator laadt het bestand wrapped.json op de tv (toets D), net als de foto's.
  const leesWrapped = (v) => (Array.isArray(v) ? v : []).filter((w) => w && typeof w.naam === 'string' && w.naam.trim())
    .map((w) => ({ naam: w.naam.trim(), ook: [].concat(w.ook || []).map(String), minuten: w.minuten, nummer: String(w.nummer || ''), artiesten: [].concat(w.artiesten || []).map(String).slice(0, 5) }));
  let WR = [], WRA = [], WJ = [];      // WR = de Wrappeds die deze show langskomen, WRA = allemaal (voor de namenlijst)
  try { WJ = leesWrapped(JSON.parse(localStorage.getItem('show-wrapped') || '[]')); } catch (e) { WJ = []; }
  // Namen van wie meedoet zonder Wrapped of kinderfoto: uit namen.txt (laden met D), bewaard in deze browser.
  let EXTRA = [];
  try { EXTRA = JSON.parse(localStorage.getItem('show-namen') || '[]').filter((x) => typeof x === 'string'); } catch (e) { EXTRA = []; }
  const leesNamen = (t) => String(t).split(/[\n,;]+/).map((x) => x.trim().slice(0, 30)).filter(Boolean).slice(0, 40);
  // Een Wrapped kan ook een afbeelding zijn: het plaatje dat Spotify laat delen, opgeslagen als wrapped-NAAM.jpg.
  // De naam in de bestandsnaam is het antwoord. De volgorde is door elkaar, maar elke keer dezelfde.
  const wSlug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  // Schudt een lijst. De volgorde hangt af van de kamercode: elke show anders, maar na verversen dezelfde.
  const schudVast = (arr, zout) => {
    let s = 2166136261;
    for (const c of room + '|' + zout) s = Math.imul(s ^ c.charCodeAt(0), 16777619) >>> 0;
    const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  };
  const wHash = (s) => { let x = 7; for (const c of wSlug(s)) x = (x * 31 + c.charCodeAt(0)) % 9973; return x; };
  // Een topgenre van twee regels schuift de lijstjes op de afbeelding omhoog. Per afbeelding meten we waar
  // het kopje 'Topartiesten' begint; de vakjes schuiven evenveel mee (in procenten van de hoogte).
  const WRDY = {}, WRG = {};
  function meetWR(k) {
    if (k in WRDY || !fotos[k]) return;
    WRDY[k] = 0;
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = 270; c.height = 480;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0, 270, 480);
        const d = g.getImageData(20, 250, 55, 36).data;   // links, tussen 52% en 60% van de hoogte
        for (let y = 0; y < 36; y++) {
          let n = 0;
          for (let x = 0; x < 55; x++) { const i = (y * 55 + x) * 4; if (d[i] > 120 && d[i + 2] < 200) n++; }
          if (n > 2) { WRDY[k] = Math.max(-4, Math.min(2, (250 + y) / 480 * 100 - 56.9)); break; }
        }
        // Spotify maakt de letters groter of kleiner naar de lengte van de namen, dus de regels staan niet op elke
        // kaart even ver uit elkaar. We zoeken de regels zelf op: in de linkerkolom staan onder elkaar het kopje,
        // vijf artiesten, het kopje van de minuten en het getal. Lukt dat niet, dan gelden de vaste plekken.
        const H = 960, B = 540, y0 = Math.round(H * .52), y1 = Math.round(H * .92);
        c.width = B; c.height = H; g.drawImage(im, 0, 0, B, H);
        // Een ander soort kaart: de vijf topnummers, elk met een hoesje dat per plek kleiner wordt. Links staan
        // de cijfers 1 tot en met 5, elk midden voor zijn hoesje. Daaruit rekenen we uit waar de rijen liggen.
        // De vakjes gaan open van plek 5 naar plek 1, steeds eerst het hoesje en dan de titel.
        {
          const sx = Math.round(B * .05), sb = Math.round(B * .055), sy = Math.round(H * .22), sh = Math.round(H * .63);
          const q = g.getImageData(sx, sy, sb, sh).data, cij = [];
          let v = -1, lg = 0, vol = 0;   // vol: een rij die bijna helemaal oplicht is de kleurengloed, geen cijfer
          for (let y = 0; y <= sh; y++) {
            let n = 0;
            if (y < sh) for (let x = 0; x < sb; x++) { const i = (y * sb + x) * 4; if (q[i] > 140 && q[i] - q[i + 2] > 40) n++; }
            if (n > 0) { if (v < 0) { v = y; vol = 0; } lg = 0; if (n > sb * .6) vol = 1; }
            else if (v >= 0 && ++lg > 2) { const t = (sy + v) / H * 100, o = (sy + y - lg + 1) / H * 100; if (!vol && o - t > .8 && o - t < 4) cij.push((t + o) / 2); v = -1; }
          }
          if (cij.length === 5) {
            const D = [1, 2, 3, 4].map((i) => cij[i] - cij[i - 1]), d = (D[0] - D[3]) / 3, h1 = (D[0] + D[1] + D[2] + D[3]) / 4 + 2 * d;
            if (d >= 0 && d < 2.5 && h1 > 6 && h1 < 16) {
              const st = []; let t = cij[0] - h1 / 2;
              for (let i = 0; i < 5; i++) { const h = h1 - i * d, b = h * 16 / 9 + 1.2; st.push([[[12, t - .2, b, h + .4]], [[12 + b, t - .2, 88 - b, h + .4]]]); t += h; }
              WRG[k] = st.reverse().flat();
              return;
            }
          }
        }
        const p = g.getImageData(Math.round(B * .07), y0, Math.round(B * .36), y1 - y0), pb = p.width, banden = [];
        let van = -1, leeg = 0;
        for (let y = 0; y <= p.height; y++) {
          let n = 0;
          if (y < p.height) for (let x = 0; x < pb; x++) { if (p.data[(y * pb + x) * 4] > 110) n++; }
          if (n > 1) { if (van < 0) van = y; leeg = 0; }
          else if (van >= 0 && ++leeg > 2) { banden.push([(y0 + van) / H * 100, (y0 + y - leeg + 1) / H * 100]); van = -1; }
        }
        if (banden.length === 8) {
          const r = banden.slice(1, 6), tus = (r[1][0] - r[0][1]) / 2, nr = banden[7];
          const vak = (x, b, i) => { const t = i ? (r[i - 1][1] + r[i][0]) / 2 : r[0][0] - tus, o = i < 4 ? (r[i][1] + r[i + 1][0]) / 2 : r[4][1] + tus; return [x, t, b, o - t]; };
          const mt = nr[0] - 1, mh = nr[1] - nr[0] + 2;
          WRG[k] = [[[6, mt, 40, mh]], [vak(6, 42, 0), [15, 5.5, 70, 39.4]], [vak(51, 43, 0)],
            [vak(6, 42, 1)], [vak(6, 42, 2)], [vak(6, 42, 3)], [vak(6, 42, 4)],
            [vak(51, 43, 1)], [vak(51, 43, 2)], [vak(51, 43, 3)], [vak(51, 43, 4)], [[51, mt, 44, 91.5 - mt]]];
        }
      } catch (e) { /* dan blijven de vakjes op de gewone plek */ }
    };
    im.src = fotos[k];
  }
  function bouwWR() {
    const beelden = Object.keys(fotos).filter((k) => /^wrapped-./.test(k)), gebruikt = {};
    beelden.forEach(meetWR);
    const lijst = WJ.map((w) => {
      const b = beelden.find((k) => k === 'wrapped-' + wSlug(w.naam) || k === 'wrapped-' + wSlug(w.naam.split(/\s+/)[0]));
      if (b) gebruikt[b] = 1;
      return { ...w, beeld: b || '' };
    });
    beelden.filter((k) => !gebruikt[k]).forEach((k) => {
      const naam = k.slice(8).split('-').filter(Boolean).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
      lijst.push({ naam, ook: [], artiesten: [], nummer: '', beeld: k });
    });
    WR = schudVast(lijst.sort((a, b) => (a.naam < b.naam ? -1 : 1)), 'wrapped');
    const kind = Object.keys(fotos).filter((k) => /^kinderfoto-./.test(k)).map((k) => {
      const naam = k.slice(11).split('-').filter(Boolean).map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
      return { id: k, kind: true, vraag: 'Wie is dit?', toon: naam, goed: [naam.toLowerCase(), naam.split(' ')[0].toLowerCase()] };
    }).sort((a, b) => (a.toon < b.toon ? -1 : 1));
    schudVast(kind, 'kinderfoto');
    // Wazig en Wrapped beginnen niet met dezelfde persoon.
    const voor = (s) => wSlug(String(s || '').split(/\s+/)[0]);
    if (kind.length && WR.length > 1 && voor(kind[0].toon) === voor(WR[0].naam)) WR.push(WR.shift());
    WRA = WR.slice();
    if (S.wrappedAantal > 0 && WR.length > S.wrappedAantal) WR = WR.slice(0, S.wrappedAantal);     // niet allemaal: de eerste zoveel na het schudden
    WZ.length = 0; WZ.push(...WZ0, ...kind);
  }
  bouwWR();
  const PT = S.wrapTijd || 40;
  // Emoji Decode: werkt als Wazig! (antwoord intypen, snelheid telt), met emoji's in plaats van een foto.
  const EM = (window.EMOJI || []).filter((x) => x && x.emoji && x.toon && Array.isArray(x.goed)).map((x) => ({ ...x, vraag: 'Wat wordt hier bedoeld?' }));
  // Per show een andere volgorde (vast per kamercode), zonder twee keer dezelfde categorie achter elkaar.
  schudVast(EM, 'emoji');
  for (let i = 1; i < EM.length; i++) {
    if (EM[i].cat !== EM[i - 1].cat) continue;
    const j = EM.findIndex((x, k) => k !== i && k !== i - 1 && x.cat !== EM[i].cat && (!EM[k - 1] || EM[k - 1].cat !== EM[i].cat) && (!EM[k + 1] || EM[k + 1].cat !== EM[i].cat) && (!EM[i + 1] || EM[i + 1].cat !== x.cat) && EM[i - 1].cat !== x.cat);
    if (j >= 0) [EM[i], EM[j]] = [EM[j], EM[i]];
  }
  const ET = S.emojiTijd || 30, ECAT = 10;      // de laatste ECAT seconden staat de categorie erbij
  const isE = () => state.ronde === 'emoji';
  // Geluidsronde: werkt als Emoji Decode, met een geluid in plaats van emoji's. De geluiden zelf staan niet op de site:
  // de presentator laadt ze met D als geluid-<id>.mp3 en ze blijven in deze browser. S speelt het geluid opnieuw af.
  const GL = (window.GELUID || []).filter((x) => x && x.id && x.toon && Array.isArray(x.goed)).map((x) => ({ ...x, gid: 'geluid-' + x.id, vraag: 'Welk geluid is dit?' }));
  schudVast(GL, 'geluid');
  for (let i = 1; i < GL.length; i++) {
    if (GL[i].cat !== GL[i - 1].cat) continue;
    const j = GL.findIndex((x, k) => k !== i && k !== i - 1 && x.cat !== GL[i].cat && (!GL[k - 1] || GL[k - 1].cat !== GL[i].cat) && (!GL[k + 1] || GL[k + 1].cat !== GL[i].cat) && (!GL[i + 1] || GL[i + 1].cat !== x.cat) && GL[i - 1].cat !== x.cat);
    if (j >= 0) [GL[i], GL[j]] = [GL[j], GL[i]];
  }
  const GT = S.geluidTijd || 30;
  const isG = () => state.ronde === 'geluid';
  const isEG = () => isE() || isG();
  const stopGeluiden = () => GL.forEach((w) => Geluid.stop(w.gid));
  function speelGeluid() {
    const w = isG() && GL[state.q - 1];
    if (!w) return;
    if (!Geluid.heeft(w.gid)) return melding(`Dit geluid is niet geladen. Druk op D en kies ${w.gid}.mp3`, 7000);
    Geluid.cue(w.gid, 0, { lus: state.phase === 'question' });      // tijdens de vraag blijft het geluid zich herhalen
  }
  // De golfvorm van het geluid op tv: staafjes die laten zien hoe hard het geluid op elk moment is.
  // Wat al gespeeld is kleurt goud en de staafjes bij het afspeelpunt bewegen mee.
  const GOLF_N = 72, golfData = {};
  function tekenGolf() {
    requestAnimationFrame(tekenGolf);
    const c = isG() && document.getElementById('gl-golf'), w = c && GL[state.q - 1];
    if (!w) return;
    if (!(w.gid in golfData) && Geluid.heeft(w.gid)) { golfData[w.gid] = null; Geluid.golf(w.gid, GOLF_N).then((p) => { golfData[w.gid] = p || null; }); }
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (!W || !H) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const x = c.getContext('2d'), p = golfData[w.gid], t = Geluid.tijd(w.gid), nu = performance.now() / 1000;
    const speelt = !!(t && t.speelt && t.d), kop = speelt ? (t.t / t.d) * GOLF_N : -9;
    const stap = W / GOLF_N, br = stap * 0.6;
    x.clearRect(0, 0, W, H);
    for (let i = 0; i < GOLF_N; i++) {
      let a = p ? 0.06 + 0.94 * p[i] : 0.3 + 0.25 * Math.sin(i * 0.45);      // geen golfvorm bekend: een rustige golf
      if (speelt) { const d = Math.abs(i - kop); a *= 0.86 + 0.14 * Math.sin(nu * 10 + i * 1.9); if (d < 5) a *= 1 + 0.3 * (1 - d / 5); }
      const hh = Math.max(br, Math.min(1, a) * H * 0.94);
      x.fillStyle = speelt && i <= kop ? '#ffd166' : speelt ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.2)';
      x.beginPath();
      if (x.roundRect) x.roundRect(i * stap + (stap - br) / 2, (H - hh) / 2, br, hh, br / 2); else x.rect(i * stap + (stap - br) / 2, (H - hh) / 2, br, hh);
      x.fill();
    }
  }
  requestAnimationFrame(tekenGolf);
  const isW = () => state.ronde === 'wazig' || isE() || isG();
  const WL = () => (isG() ? GL : isE() ? EM : WZ);          // de lijst van deze ronde
  const isS = () => state.ronde === 'schat';
  const isP = () => state.ronde === 'wrap';
  const isT = () => isW() || isP();                 // rondes waarin je een antwoord intypt
  // Ronde 5: de Top 10. Een echte lijst van tien; zet ze op de goede plek. Precies goed 50, één plek ernaast 30, wel in de lijst 10.
  const TPUNT = [50, 30, 10];
  const tLabel = (x) => x.t + (x.a ? ' · ' + x.a : '');      // zo staat een antwoord in de keuzelijst (opties.js)
  const TP = (window.TOP10 || []).filter((l) => l && Array.isArray(l.lijst) && l.lijst.length === 10 && l.lijst.every((x) => x && x.t));
  schudVast(SC, 'schat'); schudVast(TP, 'top');      // ook deze rondes per show in een andere volgorde
  const TT = S.topTijd || 120, TPP = S.topPunten || 10, TMAX = 10, TSTAP = (S.topStap || 2.5) * 1000;
  const isL = () => state.ronde === 'top';
  const LETTER = { rij: 'q', wazig: 'w', schat: 's', geluid: 'g', emoji: 'e', wrap: 'p', top: 't' };
  const rondeNu = () => (isG() ? 'geluid' : isE() ? 'emoji' : isW() ? 'wazig' : isS() ? 'schat' : isP() ? 'wrap' : isL() ? 'top' : 'rij');
  const akey = () => LETTER[rondeNu()] + state.q;
  const total = () => (isL() ? TP.length : isS() ? SC.length : isP() ? state.wn || WR.length : isG() ? GL.length : isE() ? EM.length : isW() ? state.wn || WZ.length : state.sets ? state.sets.length : RIJEN);
  const heeftRonde = { wazig: () => WZ.length, schat: () => SC.length, geluid: () => GL.length, emoji: () => EM.length, wrap: () => WR.length, top: () => TP.length };
  const volgendeRonde = () => { const o = ['rij', 'wazig', 'geluid', 'schat', 'emoji', 'wrap', 'top']; return o.slice(o.indexOf(rondeNu()) + 1).find((r) => heeftRonde[r]()); };
  const getal = (n) => Number(n).toLocaleString('nl-NL', { maximumFractionDigits: 2 });
  const schud = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  const opVolgorde = (ids) => [...ids].sort((a, b) => (eerder(EV[a], EV[b]) ? -1 : 1));

  // Kies per rij vier feiten van vier verschillende dagen; geen feit komt twee keer voor.
  function kiesRijen() {
    for (let poging = 0; poging < 50; poging++) {
      const pot = schud(window.TIJDLIJN.map((e) => e.id));
      const sets = [];
      while (sets.length < RIJEN) {
        const rij = [];
        for (const id of [...pot]) {
          if (rij.length < PER_RIJ && rij.every((x) => EV[x].maand !== EV[id].maand || EV[x].dag !== EV[id].dag)) {
            rij.push(id); pot.splice(pot.indexOf(id), 1);
          }
        }
        if (rij.length < PER_RIJ) break;
        // nooit al in de goede volgorde aanbieden
        let toon = schud(rij);
        while (toon.join() === opVolgorde(rij).join()) toon = schud(rij);
        sets.push(toon);
      }
      if (sets.length === RIJEN) return sets;
    }
    return [];
  }

  function startRound() {
    DB.set(base + '/answers', null); statWeg();      // nieuwe show: de bonusprijzen tellen opnieuw
    state = { phase: 'titel', spel: Date.now(), sets: kiesRijen(), q: 0, scores: state.scores || {}, basis: { ...(state.scores || {}) } };
    startPunten();
    save();
  }

  // ---------- winkel, cadeau en drankspel ----------
  // Iedereen begint met een startbedrag. Daarmee koop je per ronde één verdubbelaar, één hint en één schild.
  // De tv beslist: telefoons vragen iets aan onder answers/koop, de tv controleert het en rekent af.
  // Nieuwe opzet: niemand begint met punten. Ronde 1 is zonder winkel; vóór ronde 2 en 3 gaat de winkel open.
  // De prijs hangt af van je plek in de stand: onderste derde halve prijs en het eerste item gratis,
  // middenmoot de gewone prijs, bovenste derde het dubbele. Verdubbelaar en schild gelden de hele ronde;
  // hints koop je los (hooguit twee per ronde) en gebruik je bij een vraag naar keuze.
  const PRIJS = Object.assign({ x2: 40, hint: 40, schild: 50, mc: 40 }, S.prijzen || {});
  const START = S.startPunten == null ? 0 : S.startPunten;
  const FACTOR = [0.5, 1, 2], GROEP = ['Losers', 'Middenmoot', 'Winnaars'], MAXHINT = 2;
  const groepVan = (p) => (state.tier && state.tier[p] != null ? state.tier[p] : 1);
  // De verdubbelaar kost een bedrag per vraag in de ronde: hoe langer de ronde, hoe duurder.
  const prijsIn = (g, k) => Math.round(PRIJS[k] * (k === 'x2' ? total() : 1) * FACTOR[g]);
  function maakGroepen() {
    const r = ranglijst(players, state.scores), n = r.length, d = Math.floor(n / 3), t = {};
    r.forEach((p) => { t[p.id] = 1; });
    if (d && r[0].score !== r[n - 1].score) {
      const onder = r[n - d].score, net = r[d].score;      // bij een gelijke stand op de grens: de goedkopere groep
      r.forEach((p) => { if (p.score <= onder) t[p.id] = 0; else if (p.score > net) t[p.id] = 2; });
    }
    return t;
  }
  // De allerlaatste (bij een gelijke stand allemaal) krijgt ook de verdubbelaar gratis.
  function maakLaatste(t) {
    const r = ranglijst(players, state.scores), l = {};
    if (r.length > 1) r.forEach((p) => { if (t[p.id] === 0 && p.score === r[r.length - 1].score) l[p.id] = 1; });
    return Object.keys(l).length ? l : null;
  }
  const isLaatste = (p) => !!(state.last && state.last[p]);
  function openWinkel() { if (!WINKEL) { state.koop = null; state.tier = null; state.last = null; return; } state.tier = maakGroepen(); state.last = maakLaatste(state.tier); state.koop = null; state.phase = 'winkel'; }
  const SLOK = S.slokken || [5, 3, 1];
  function startPunten() {
    if (['welkom', 'lobby', 'uitleg'].includes(state.phase)) return false;
    const sc = state.scores || (state.scores = {});
    let n = 0;
    Object.keys(players).forEach((p) => {
      if (sc[p] == null) { sc[p] = START; state.basis = state.basis || {}; state.basis[p] = START; n++; }
    });
    return n > 0;
  }
  const rk = () => `${state.spel}|${rondeNu()}`;
  const koopVan = (p) => (state.koop && state.koop[p]) || {};
  // Losers: de eerste hint is gratis en een schild is niet te koop. De allerlaatste krijgt ook de verdubbelaar gratis.
  const prijsVoor = (p, k) => (groepVan(p) === 0 && ((k === 'hint' && !koopVan(p).hk) || (k === 'x2' && isLaatste(p))) ? 0 : prijsIn(groepVan(p), k));
  // De vraag waarvoor je nu een verdubbelaar kunt inzetten: altijd de eerstvolgende.
  const volgendeQ = () => (state.phase === 'titel' ? 1 : state.phase === 'aftel' ? (state.aftelNaar || 1) : state.phase === 'reveal' && state.q < total() ? state.q + 1 : 0);
  function maakHint() {
    if (isS()) {
      const a = SC[state.q - 1].antwoord, f = Math.random() < .5 ? .5 + Math.random() * .3 : 1.25 + Math.random() * .55;
      let r = Number((a * f).toPrecision(2));
      if (r === a) r = a + (a || 1);
      return { t: `${a > r ? 'Hoger' : 'Lager'} dan ${getal(r)}` };
    }
    if (isL()) { const l = TP[state.q - 1].lijst.slice(5).filter((x) => x.a), x = l[Math.floor(Math.random() * l.length)], o = TP[state.q - 1].lijst[5 + Math.floor(Math.random() * 5)]; return { t: x ? `In de onderste helft staat een nummer van ${x.a}` : `In de onderste helft staat iets met de letter ${o.t.charAt(0).toUpperCase()}` }; }
    if (isP()) return { t: `De naam begint met de letter ${WR[state.q - 1].naam.charAt(0).toUpperCase()}` };
    if (isW()) {
      const t = String(WL()[state.q - 1].toon || '').trim().replace(/^(de|het|een)\s+/i, '');
      return { t: `Begint met de letter ${t.charAt(0).toUpperCase()}` };
    }
    const juist = opVolgorde(state.kaarten), i = Math.floor(Math.random() * juist.length), e = EV[juist[i]];
    return { t: `${e.kort || e.titel}: plek ${i + 1} van boven` };
  }
  function koop(p, k) {
    if (!players[p] || !PRIJS[k] || state.phase !== 'winkel' || (k === 'schild' && (!DRANK || groepVan(p) === 0)) || (k === 'mc' && !isT())) return false;
    const sc = state.scores || (state.scores = {}), mijn = koopVan(p), pr = prijsVoor(p, k);
    if (k === 'hint' ? (mijn.hk || 0) >= MAXHINT : mijn[k]) return false;
    if ((sc[p] || 0) < pr) return false;
    const nw = { ...mijn };
    if (!pr) nw.gratis = k;
    if (k === 'hint') { nw.hk = (mijn.hk || 0) + 1; state.hints = state.hints || {}; state.hints[p] = (state.hints[p] || 0) + 1; } else nw[k] = 1;
    state.koop = state.koop || {};
    state.koop[p] = nw;
    sc[p] = (sc[p] || 0) - pr;
    return true;
  }
  // Een gekochte hint inzetten bij de vraag die nu loopt.
  function gebruikHint(p) {
    if (state.phase !== 'question' || !players[p] || !(state.hints && state.hints[p] > 0)) return false;
    const mijn = koopVan(p);
    if (mijn.hint === state.q) return false;
    state.hints[p]--;
    state.koop = state.koop || {};
    state.koop[p] = { ...mijn, hint: state.q, h: maakHint() };
    return true;
  }
  // Reeksbonus: wie drie of meer vragen achter elkaar goed heeft, krijgt bij elk volgend goed antwoord een vast bedrag erbij.
  // Een vast bedrag en geen vermenigvuldiging: makkelijk uit te leggen, en de verdubbelaar en halve punten veranderen er niets aan.
  // De Top 10 en je eigen Wrapped tellen niet mee voor de reeks (zie telStat, dat de reeks zelf bijhoudt).
  const REEKS = S.reeksBonus == null ? 20 : S.reeksBonus;
  function reeksBonus(results, scores) {
    if (!REEKS || isL()) return;
    const geteld = !!stat.k[(state.ronde || 'rij') + state.q];      // vraag opnieuw getoond: de reeks is al bijgewerkt
    Object.keys(results).forEach((p) => {
      const r = results[p];
      if (!r.ok || r.eigen || !players[p]) return;
      const n = ((stat.p[p] && stat.p[p].r) || 0) + (geteld ? 0 : 1);
      if (n < 3) return;
      r.reeks = REEKS; r.pts = (r.pts || 0) + REEKS;
      if (scores) scores[p] = (scores[p] || 0) + REEKS;
    });
  }
  // Verdubbelaar verrekenen bij de uitslag: goed is dubbel, fout levert niets op (de prijs was al betaald).
  // Rondepunten: per vraag onthouden wat iedereen verdiende. Het rondepodium telt die vragen bij elkaar op.
  // Los van de stand, zodat inzetten kopen of terugspringen naar een vraag de rondepunten niet verandert.
  function telRonde(results, scores) {
    reeksBonus(results, scores);
    const v = {};
    Object.keys(results).forEach((p) => { if (results[p].pts > 0) v[p] = results[p].pts; });
    // Wordt een vraag opnieuw gespeeld (teruggesprongen), dan gaan de punten van de vorige keer er eerst af:
    // anders telt die vraag dubbel in de stand en klopt "verdiend deze ronde" niet meer met het totaal.
    const oud = (state.rq || {})['q' + state.q];
    if (oud && scores) Object.keys(oud).forEach((p) => { if (p !== '_' && scores[p] != null) scores[p] = Math.max(0, scores[p] - (oud[p] || 0)); });
    state.rq = state.rq || {}; state.rq['q' + state.q] = Object.keys(v).length ? v : { _: 0 };
  }
  // Verdubbelaar: de hele ronde telt een goed antwoord dubbel, maar een misser kost punten.
  // Mis = fout of niets ingestuurd. Bij Dichtst erbij (waar iedereen punten krijgt): bij de verste helft zitten.
  const BOETE = S.boete == null ? 50 : S.boete;
  function verdubbel(results, scores) {
    const boete = {}, alle = Object.values(results).map((r) => r.pts || 0);
    const mis = (r) => !r || !r.pts || (isS() && !r.raak && alle.filter((x) => x > r.pts).length * 2 >= alle.length);
    Object.keys(players).forEach((p) => {
      const k = koopVan(p), r = results[p];
      if (k.x2 && !(r && r.eigen)) {
        if (mis(r)) {
          const b = Math.min(BOETE, Math.max(0, scores[p] || 0));      // onder nul kom je niet
          scores[p] = (scores[p] || 0) - b; boete[p] = b;
          if (r) { r.x2 = 1; r.mis = 1; r.boete = b; }
        } else { r.x2 = 1; scores[p] = (scores[p] || 0) + r.pts; r.pts *= 2; }
      }
      if (r && k.hint === state.q) r.hint = 1;
    });
    state.boete = Object.keys(boete).length ? boete : null;
  }
  const bdg = (r) => (r.x2 ? ' <s class="bdg">×2</s>' : '') + (r.hint ? ' <s class="bdg h">hint</s>' : '');
  function inzetHTML() {
    if (state.phase !== 'reveal') return '';
    const k = state.koop || {}, res = state.results || {};
    const x = Object.keys(k).filter((p) => k[p].x2 && players[p]), raak = x.filter((p) => res[p] && !res[p].mis).length;
    const hn = Object.keys(k).filter((p) => k[p].hint === state.q).length, d = [];
    if (x.length) d.push(`<span class="inzet"><i>×2</i>${x.length} ${x.length === 1 ? 'verdubbelaar' : 'verdubbelaars'}<em>${raak} raak</em><u>${x.length - raak} mis${x.length - raak ? ', −' + BOETE : ''}</u></span>`);
    if (hn) d.push(`<span class="inzet"><i class="h">💡</i>${hn} ${hn === 1 ? 'hint' : 'hints'}</span>`);
    return d.join('');
  }
  // Einde van een ronde: wie deelt er slokken uit, en wie krijgt een cadeau voor de volgende ronde?
  function rondeKlaar() {
    state.pod = null; state.slok = null; state.uit = null;
    if (DRANK) state.pod = rondeLijst().slice(0, 3).filter((p) => p.score > 0).map((p, i) => ({ id: p.id, n: SLOK[i] }));
  }
  function kiesKado(p, v) {
    const kd = state.kado;
    if (!kd || !v || v.s !== state.spel || v.voor !== kd.voor || !(kd.onder || []).includes(p)) return false;
    if ((kd.keuze && kd.keuze[p]) || !PRIJS[v.k] || (v.k === 'schild' && !DRANK)) return false;
    if (state.phase !== 'rondeuit' && kd.voor !== rondeNu()) return false;
    kd.keuze = kd.keuze || {}; kd.keuze[p] = v.k;
    return true;
  }
  function deelUit(p, v) {
    const pod = (state.pod || []).find((x) => x.id === p);
    if (state.phase !== 'rondeuit' || !pod || !v || v.rk !== rk() || (state.slok && state.slok[p])) return false;
    const geef = v.geef || {}, doel = Object.keys(geef).filter((t) => geef[t] > 0);
    if (doel.some((t) => t === p || !players[t] || geef[t] !== Math.floor(geef[t])) || doel.reduce((s, t) => s + geef[t], 0) !== pod.n) return false;
    state.slok = state.slok || {}; state.slok[p] = 1;
    state.uit = state.uit || [];
    doel.forEach((t) => {
      const sch = koopVan(t).schild === 1;       // een schild houdt één uitdeelbeurt tegen
      if (sch) state.koop[t].schild = 2;
      state.uit.push(sch ? { van: p, aan: t, n: geef[t], schild: 1 } : { van: p, aan: t, n: geef[t] });
    });
    return true;
  }
  function verwerk() {
    let ch = false;
    const k = answers.koop || {}, s = answers.slok || {};
    Object.keys(k).forEach((p) => {
      const v = k[p] || {};
      if (v.rk !== rk()) return;
      if (v.x2 && koop(p, 'x2')) ch = true;
      if (v.schild && koop(p, 'schild')) ch = true;
      if (v.mc && koop(p, 'mc')) ch = true;
      while ((koopVan(p).hk || 0) < Math.min(MAXHINT, v.hk || 0) && koop(p, 'hint')) ch = true;
      if (v.gebruik && v.gebruik === state.q && gebruikHint(p)) ch = true;
    });
    Object.keys(s).forEach((p) => { if (deelUit(p, s[p])) ch = true; });
    if (ch) save();
  }
  function toggleWinkel() {
    WINKEL = !WINKEL;
    localStorage.setItem('show-winkel-aan', WINKEL ? '1' : '0');
    if (!WINKEL && state.phase === 'winkel') state.phase = 'titel';      // stond de winkel net open: dicht, de ronde begint
    if (!WINKEL && state.phase === 'uitleg' && !DRANK) return startRound();
    save();
    melding(WINKEL ? '🛒 Winkel aan: vóór de volgende ronde gaat hij open' : '🛒 Winkel uit: geen verdubbelaars, hints of schild meer te koop');
  }
  function toggleDrank() {
    DRANK = !DRANK;
    localStorage.setItem('show-drank', DRANK ? '1' : '0');
    save();
    melding(DRANK ? '🥂 Drankspel aan: de top 3 van elke ronde deelt slokken uit' : '🥂 Drankspel uit');
  }

  // Eigen venster in de pagina; pop-ups van de browser worden niet overal getoond.
  function dialoog(tekst, knoppen, invoer) {
    return new Promise((ok) => {
      const d = document.createElement('div');
      d.className = 'modal';
      d.innerHTML = `<div class="modal-box"><p>${esc(tekst)}</p>
        ${invoer != null ? `<input id="modal-in" type="number" value="${esc(invoer)}">` : ''}
        <div class="modal-btns">${knoppen.map((k, i) =>
    `<button class="${k.primair ? 'primary' : 'ghost'}" data-i="${i}">${esc(k.label)}</button>`).join('')}</div></div>`;
      document.body.appendChild(d);
      const inp = d.querySelector('#modal-in');
      if (inp) { inp.focus(); inp.select(); } else d.querySelector('button.primary, button').focus();
      const klaar = (v) => { d.remove(); ok(v); };
      d.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (b) { const k = knoppen[b.dataset.i]; klaar(inp && k.waarde ? Number(inp.value) || 0 : k.waarde); }
        else if (e.target === d) klaar(null);
      });
      d.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') klaar(null);
        else if (e.key === 'Enter' && inp) klaar(Number(inp.value) || 0);
      });
    });
  }

  // Aftellen voor de eerste vraag van een ronde. De vraag en zijn klok beginnen pas na GO!
  const AFTEL = S.aftellen == null ? 5 : S.aftellen;
  // Voor de eerste vraag van een ronde tellen we lang af (5), voor elke volgende kort (3).
  const AFTEL_KORT = S.aftellenKort == null ? 3 : S.aftellenKort;
  function aftellen(q) {
    q = q || 1;
    const n = q === 1 ? AFTEL : AFTEL_KORT;
    if (!n || !Geluid.inst.aftellen) return ask(q);
    state.phase = 'aftel'; state.aftel = n; state.aftelNaar = q; state.aftelStart = Date.now(); state.showScores = false;
    save();
  }

  // Direct naar een ronde, vraag of de eindstand springen, zonder alles ervoor te doorlopen.
  // q = 0 is de titelkaart van de ronde. De punten en spelers blijven staan; de antwoorden
  // op die vraag worden gewist, zodat je hem opnieuw kunt spelen.
  let bewaardeSets = null;
  function spring(ronde, q) {
    const scores = state.scores || {};
    const zelfde = q > 0 && state.phase !== 'end' && rondeNu() === ronde, oudRq = state.rq, oudBasis = state.basis;
    const oudHints = state.hints || null, oudKoop = state.koop || null, oudTier = state.tier || null, oudLast = state.last || null;   // binnen dezelfde ronde blijven de rondepunten staan
    // Terug naar de titelkaart van de ronde waar je in zit = die ronde opnieuw: wat er in die ronde al verdiend was, gaat eraf.
    if (q === 0 && state.phase !== 'end' && rondeNu() === ronde && oudRq) {
      Object.keys(oudRq).forEach((k) => Object.keys(oudRq[k] || {}).forEach((p) => { if (p !== '_' && scores[p] != null) scores[p] = Math.max(0, scores[p] - (oudRq[k][p] || 0)); }));
    }
    bewaardeSets = state.sets || bewaardeSets || kiesRijen();
    const spel = Date.now();            // nieuw spelnummer: telefoons vergeten hun oude antwoord
    Geluid.stop && ['aftel', 'scorebord', 'eindstand', 'klok', 'bonus-roffel', 'bonus-tada'].concat(SPAN).forEach((n) => Geluid.stop(n));
    if (ronde === 'eind') { state = { phase: 'end', bonus: {}, eind: -5, eindT: Date.now(), spel, scores, ronde: TP.length ? 'top' : WR.length ? 'wrap' : SC.length ? 'schat' : WZ.length ? 'wazig' : null, wn: TP.length || WR.length || WZ.length, sets: TP.length || SC.length || WZ.length ? null : bewaardeSets }; return save(); }
    state = ronde === 'top' ? { phase: 'titel', ronde: 'top', spel, q: 0, wn: TP.length, scores }
      : ronde === 'wrap' ? { phase: 'titel', ronde: 'wrap', spel, q: 0, wn: WR.length, scores }
      : ronde === 'schat' ? { phase: 'titel', ronde: 'schat', spel, q: 0, scores }
      : ronde === 'geluid' ? { phase: 'titel', ronde: 'geluid', spel, q: 0, scores }
      : ronde === 'emoji' ? { phase: 'titel', ronde: 'emoji', spel, q: 0, scores }
      : ronde === 'wazig' ? { phase: 'titel', ronde: 'wazig', spel, q: 0, wn: WZ.length, scores }
        : { phase: 'titel', spel, sets: bewaardeSets, q: 0, scores };
    state.basis = zelfde && oudBasis ? oudBasis : { ...scores }; if (zelfde && oudRq) state.rq = oudRq; podiumStart = 0; startPunten();
    state.hints = oudHints;
    if (zelfde) { state.koop = oudKoop; state.tier = oudTier; state.last = oudLast; }      // binnen de ronde blijft staan wat er gekocht is
    if (!q) { if (ronde !== 'rij') openWinkel(); return save(); }
    DB.set(`${base}/answers/${LETTER[ronde]}${q}`, null);
    ask(q);
  }
  // Alle plekken in de show op volgorde, om doorheen te navigeren.
  const plekken = () => [...Array.from({ length: RIJEN + 1 }, (_, q) => ['rij', q]),
    ...(WZ.length ? Array.from({ length: WZ.length + 1 }, (_, q) => ['wazig', q]) : []),
    ...(SC.length ? Array.from({ length: SC.length + 1 }, (_, q) => ['schat', q]) : []),
    ...(GL.length ? Array.from({ length: GL.length + 1 }, (_, q) => ['geluid', q]) : []),
    ...(EM.length ? Array.from({ length: EM.length + 1 }, (_, q) => ['emoji', q]) : []),
    ...(WR.length ? Array.from({ length: WR.length + 1 }, (_, q) => ['wrap', q]) : []),
    ...(TP.length ? Array.from({ length: TP.length + 1 }, (_, q) => ['top', q]) : []), ['eind', 0]];
  function plekNu() {
    if (state.phase === 'end') return plekken().length - 1;
    if (state.phase === 'rondeuit') return plekken().findIndex((p) => p[0] === rondeNu() && p[1] === total()) + 1;
    if (!['titel', 'aftel', 'question', 'reveal', 'intro'].includes(state.phase)) return -1;
    if (state.phase === 'winkel') return plekken().findIndex((p) => p[0] === rondeNu() && p[1] === 0);
    const r = rondeNu(), q = state.phase === 'titel' ? 0 : state.phase === 'aftel' ? (state.aftelNaar || 1) : state.q;
    return plekken().findIndex((p) => p[0] === r && p[1] === q);
  }
  // Pijltje naar links: één vraag terug.
  function vorige() {
    const i = plekNu();
    if (i < 1) return melding('Je staat aan het begin. Druk op N om te kiezen waar je heen wilt.');
    spring(...plekken()[i - 1]);
  }
  function springMenu() {
    if ($('.modal')) return;
    const d = document.createElement('div');
    d.className = 'modal';
    const nu = plekken()[plekNu()] || [];
    const knop = (r, q, t) => `<button class="ghost${nu[0] === r && nu[1] === q ? ' nu' : ''}" data-r="${r}" data-q="${q}">${esc(t)}</button>`;
    d.innerHTML = `<div class="modal-box menu spring"><h2>Navigeren</h2>
      <p class="menu-status">Tik aan waar je heen wilt. Je staat er meteen, zonder aftellen; punten en spelers blijven staan.<br>Met ← ga je één vraag terug, met H of → verder.</p>
      <h3>Ronde 1 · Op een rij!</h3>
      <div class="spring-rij">${knop('rij', 0, 'Titelkaart')}${Array.from({ length: RIJEN }, (_, i) => knop('rij', i + 1, `Rij ${i + 1}`)).join('')}</div>
      ${WZ.length ? `<h3>Ronde 2 · Wazig!</h3>
      <div class="spring-rij">${knop('wazig', 0, 'Titelkaart')}${WZ.map((w, i) => knop('wazig', i + 1, `Foto ${i + 1}${fotos[w.id] ? '' : ' (niet geladen)'}`)).join('')}</div>` : ''}
      ${SC.length ? `<h3>Ronde 3 · Dichtst erbij!</h3>
      <div class="spring-rij">${knop('schat', 0, 'Titelkaart')}${SC.map((s, i) => knop('schat', i + 1, `Vraag ${i + 1}${!s.id || fotos[s.id] ? '' : ' (geen foto)'}`)).join('')}</div>` : ''}
      ${GL.length ? `<h3>Ronde 3 · Oren open!</h3>
      <div class="spring-rij">${knop('geluid', 0, 'Titelkaart')}${GL.map((w, i) => knop('geluid', i + 1, `Geluid ${i + 1}${Geluid.heeft(w.gid) ? '' : ' (niet geladen)'}`)).join('')}</div>` : ''}
      ${EM.length ? `<h3>Ronde 4 · Emoji Decode</h3>
      <div class="spring-rij">${knop('emoji', 0, 'Titelkaart')}${EM.map((w, i) => knop('emoji', i + 1, `${i + 1}. ${w.emoji}`)).join('')}</div>` : ''}
      ${WR.length ? `<h3>Ronde 5 · Spotify Wrapped</h3>
      <div class="spring-rij">${knop('wrap', 0, 'Titelkaart')}${WR.map((w, i) => knop('wrap', i + 1, `${i + 1}. ${w.naam}${w.beeld ? ' 🖼' : ''}`)).join('')}</div>` : ''}
      ${TP.length ? `<h3>Ronde 6 · De Top 10</h3>
      <div class="spring-rij">${knop('top', 0, 'Titelkaart')}${TP.map((l, i) => knop('top', i + 1, `${i + 1}. ${l.titel || 'Lijst'}`)).join('')}</div>` : ''}
      <h3>Slot</h3>
      <div class="spring-rij">${knop('eind', 0, 'Eindstand met podium')}</div>
      <div class="modal-btns"><button class="primary" data-sluit>Sluiten</button></div></div>`;
    document.body.appendChild(d);
    const sluit = () => { d.remove(); document.removeEventListener('keydown', toets, true); };
    const toets = (e) => { e.stopPropagation(); if (e.key === 'Escape' || e.key.toLowerCase() === 'n') { e.preventDefault(); sluit(); } };
    document.addEventListener('keydown', toets, true);
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (e.target === d || (b && 'sluit' in b.dataset)) return sluit();
      if (b) { sluit(); spring(b.dataset.r, Number(b.dataset.q)); }
    });
  }

  // ---------- ronde 3: Dichtst erbij! ----------
  const ST = S.schatTijd || 30;
  function startSchat() {
    state = { phase: 'titel', ronde: 'schat', spel: state.spel, q: 0, scores: state.scores || {}, basis: { ...(state.scores || {}) }, hints: state.hints || null };
    openWinkel();
    save();
  }
  function askS(q) {
    seen = {};
    const s = SC[q - 1];
    state.phase = 'question'; state.q = q;
    state.s = { vraag: s.vraag, eenheid: s.eenheid || '', id: s.id || '' };
    state.dur = ST; state.start = Date.now(); state.deadline = state.start + ST * 1000;
    state.results = null; state.antwoord = null; state.showScores = false;
    save();
  }
  // Wie er het dichtst bij zit krijgt 150 punten, de verste 20, de rest ertussenin.
  // Even ver ernaast is evenveel punten. Precies goed is 50 extra.
  function revealS() {
    const s = SC[state.q - 1], given = answers[akey()] || {}, scores = state.scores || {}, results = {};
    const ids = Object.keys(players).filter((p) => given[p] && typeof given[p].getal === 'number' && isFinite(given[p].getal));
    const naast = (p) => Math.abs(given[p].getal - s.antwoord);
    const afstanden = [...new Set(ids.map(naast))].sort((a, b) => a - b);
    ids.forEach((pid) => {
      const d = naast(pid), rang = afstanden.indexOf(d);
      const raak = d === 0;
      const pts = Math.round(150 - (afstanden.length > 1 ? rang * 130 / (afstanden.length - 1) : 0)) + (raak ? 50 : 0);
      results[pid] = { ok: raak, raak, pts, getal: given[pid].getal, naast: d };
      scores[pid] = (scores[pid] || 0) + pts;
    });
    verdubbel(results, scores); telRonde(results, scores);
    rangschik(results, true);
    Object.values(results).forEach((r) => { delete r.snelste; });   // snelheid telt hier niet
    state.antwoord = s.antwoord; telStat(results); state.results = results; state.scores = scores; state.phase = 'reveal';
    save();
  }

  // ---------- ronde 4: Spotify Wrapped ----------
  function startWrap() {
    state = { phase: 'titel', ronde: 'wrap', spel: state.spel, q: 0, wn: WR.length, scores: state.scores || {}, basis: { ...(state.scores || {}) }, hints: state.hints || null };
    openWinkel();
    save();
  }
  // Wat er na elkaar in beeld komt: minuten, topartiest, topnummer, daarna artiest 2 tot en met 5.
  function wrapRegels(w) {
    const a = w.artiesten || [], r = [];
    if (w.minuten != null && w.minuten !== '') r.push(['⏱', 'Geluisterde minuten', typeof w.minuten === 'number' ? getal(w.minuten) : String(w.minuten)]);
    if (a[0]) r.push(['🎤', 'Topartiest', a[0]]);
    if (w.nummer) r.push(['🎵', 'Topnummer', w.nummer]);
    a.slice(1).forEach((x, i) => r.push(['🎤', `Artiest nummer ${i + 2}`, x]));
    return r;
  }
  // Hoeveel regels zijn er nu open? De eerste meteen, de laatste op 80% van de tijd.
  function wrapOpen(n) {
    if (state.phase !== 'question') return n;
    const p = (Date.now() - state.start) / (state.dur * 1000);
    return Math.min(n, 1 + Math.floor(p / 0.6 * (n - 1) + 1e-9));
  }
  // Alle namen waaruit je op je telefoon kiest: van de Wrappeds, de kinderfoto's en namen.txt. Op alfabet.
  function namenLijst() {
    const uit = [], al = {};
    WRA.map((x) => x.naam).concat(WZ.filter((x) => x.kind).map((x) => x.toon), EXTRA).forEach((n) => { const k = kaal(n); if (k && !al[k]) { al[k] = 1; uit.push(n); } });
    return uit.sort((a, b) => a.localeCompare(b, 'nl'));
  }
  // De voornaam telt alleen als hij van niemand anders is: 'Lisa' is niet 'Lisa Mae' als er ook een Lisa meedoet.
  const wrapNamen = (w) => { const v = w.naam.split(/\s+/)[0]; return [w.naam].concat(v !== w.naam && namenLijst().some((n) => n !== w.naam && kaal(n) === kaal(v)) ? [] : [v], w.ook || []); };
  const isVan = (tekst, w) => wrapNamen(w).some((v) => bevat(tekst, v));
  // Vier keuzes voor wie Multiple choice kocht: het goede antwoord en drie andere.
  function maakKeuzes(goed, andere) {
    const uit = [], al = [kaal(goed)];
    schud(andere).forEach((x) => { if (uit.length < 3 && x && !al.includes(kaal(x))) { uit.push(x); al.push(kaal(x)); } });
    return uit.length ? schud([goed, ...uit]) : null;
  }
  function askP(q) {
    seen = {};
    const w = WR[q - 1];
    state.phase = 'question'; state.q = q;
    state.w = { vraag: 'Van wie is deze Wrapped?' };
    state.mcHalf = null;
    state.mc = maakKeuzes(w.naam, WR.filter((x) => x !== w).map((x) => x.naam).concat(Object.values(players).filter((p) => !isVan(p.naam, w)).map((p) => p.naam)));
    state.namen = namenLijst();
    state.dur = PT; state.start = Date.now(); state.deadline = state.start + PT * 1000;
    state.results = null; state.antwoord = null; state.showScores = false;
    save();
  }
  // Goed geraden: 150 punten aan het begin, aflopend naar 50. De eigenaar raadt niet mee:
  // die krijgt punten voor iedereen die hem niet raadde, tot 150 als niemand het wist.
  function revealP() {
    const w = WR[state.q - 1], given = answers[akey()] || {}, scores = state.scores || {}, results = {};
    const eigenaar = Object.keys(players).filter((p) => isVan(players[p].naam, w));
    const rest = Object.keys(players).filter((p) => !eigenaar.includes(p));
    let goed = 0;
    rest.forEach((pid) => {
      const a = given[pid];
      if (!a || typeof a.tekst !== 'string') return;
      const ok = Array.isArray(state.namen) ? kaal(a.tekst) === kaal(w.naam) : isVan(a.tekst, w);
      const t = seen[pid] ? seen[pid].t : state.deadline;
      const frac = Math.max(0, Math.min(1, (state.deadline - t) / (state.dur * 1000)));
      const pts = ok ? 50 + Math.round(100 * frac) : 0;
      if (ok) goed++;
      results[pid] = { ok, pts, tekst: a.tekst.slice(0, 40) };
      if (pts) scores[pid] = (scores[pid] || 0) + pts;
    });
    verdubbel(results, scores);
    rangschik(results);
    eigenaar.forEach((pid) => {
      const pts = rest.length ? Math.round(150 * (rest.length - goed) / rest.length) : 0;
      results[pid] = { ok: false, eigen: 1, pts, mis: rest.length - goed, van: rest.length, niveau: pts >= 75 ? 'top' : 'matig' };
      if (pts) scores[pid] = (scores[pid] || 0) + pts;
    });
    telRonde(results, scores);
    state.antwoord = w.naam; telStat(results); state.results = results; state.scores = scores; state.phase = 'reveal';
    save();
  }

  // ---------- ronde 5: de Top 10 ----------
  function startTop() {
    state = { phase: 'titel', ronde: 'top', spel: state.spel, q: 0, wn: TP.length, scores: state.scores || {}, basis: { ...(state.scores || {}) }, hints: state.hints || null };
    openWinkel();
    save();
  }
  function askL(q) {
    seen = {};
    const l = TP[q - 1];
    state.phase = 'question'; state.q = q;
    state.w = { vraag: l.vraag || l.titel || 'Wat staat er in de top 10?', titel: l.titel || '', max: TMAX, punt: TPUNT, opt: (window.OPTIES && window.OPTIES[l.opties]) ? l.opties : '', soort: l.soort || 'nummers', helften: Array.isArray(l.helften) ? l.helften : null, hoes: l.lijst.some((x) => x.hoes) ? (l.breed ? 2 : 1) : 0 };
    state.mc = null; state.mcHalf = null; state.top = null;
    state.dur = TT; state.start = Date.now(); state.deadline = state.start + TT * 1000;
    state.results = null; state.antwoord = null; state.showScores = false;
    save();
  }
  // Is dit geraden nummer deze titel? De naam van de artiest mag erbij staan; de rest moet (op een tikfout na) de titel zijn.
  function isTitel(tekst, x) {
    const weg = String(x.a || '').toLowerCase().normalize('NFD').split(/[^a-z0-9]+/).map(kaal).filter(Boolean).concat(['van', 'by', 'door']);
    const woorden = String(tekst).toLowerCase().normalize('NFD').split(/[^a-z0-9\u0300-\u036f']+/).map(kaal).filter(Boolean);
    const g = [woorden.filter((w) => !weg.includes(w)).join(''), woorden.join('')];
    return [x.t].concat(x.ook || []).some((v) => {
      const k = kaal(v), mag = x.precies || k.length <= 4 ? 0 : k.length <= 7 ? 1 : k.length <= 12 ? 2 : 3;
      return g.some((s) => s && Math.abs(s.length - k.length) <= mag && afstand(s, k) <= mag);
    });
  }
  // Tien plekken. Precies op de goede plek: 50. Eén plek ernaast: 30. Wel in de lijst, maar verder weg: 10.
  function revealL() {
    const l = TP[state.q - 1], given = answers[akey()] || {}, scores = state.scores || {}, results = {}, tel = l.lijst.map(() => 0), bij = l.lijst.map(() => 0);
    const keuze = !!(window.OPTIES && window.OPTIES[l.opties]);      // met een keuzelijst telt alleen precies die keuze
    Object.keys(players).forEach((pid) => {
      const a = given[pid], sl = a && a.lijst ? Array.from({ length: TMAX }, (_, i) => (typeof a.lijst[i] === 'string' ? a.lijst[i].trim() : '')) : [];
      if (!sl.some(Boolean)) return;
      const bezet = {}, g = [];
      sl.forEach((t, i) => {
        if (!t) return;
        const n = l.lijst.findIndex((x, k) => !bezet[k] && (kaal(t) === kaal(tLabel(x)) || kaal(t) === kaal(x.t) || (!keuze && isTitel(t, x))));
        if (n >= 0) bezet[n] = 1;
        // Bij een lijst in twee helften (top 5 + top 5) telt 'één plek ernaast' alleen binnen dezelfde helft.
        const d0 = n < 0 ? -1 : Math.abs(n - i), d = d0 === 1 && l.helften && (n < 5) !== (i < 5) ? 2 : d0, pts = d < 0 ? 0 : d === 0 ? TPUNT[0] : d === 1 ? TPUNT[1] : TPUNT[2];
        if (d === 0) tel[n]++; else if (d > 0) bij[n]++;
        g.push({ t: t.slice(0, 60), p: i + 1, r: n + 1, pts });
      });
      const pts = g.reduce((s, x) => s + x.pts, 0);
      results[pid] = { ok: pts > 0, pts, n: g.filter((x) => x.pts === TPUNT[0]).length, m: g.filter((x) => x.pts).length, g };
      if (pts) scores[pid] = (scores[pid] || 0) + pts;
    });
    verdubbel(results, scores);
    rangschik(results);
    Object.values(results).forEach((r) => { delete r.snelste; });   // snelheid telt hier niet
    telRonde(results, scores);
    // 'open' is hoeveel plekken er te zien zijn. Standaard staat de hele lijst er in één keer;
    // met topStap in config.js (seconden) komt hij plek voor plek, van 10 naar 1.
    state.top = { lijst: l.lijst.map((x) => ({ t: x.t, a: x.a || x.sub || '', h: x.hoes || '' })), tel, bij, open: S.topStap ? 0 : 10, bron: l.bron || '' };
    state.antwoord = l.titel || ''; telStat(results); state.results = results; state.scores = scores; state.phase = 'reveal';
    topKlok = Date.now();
    save();
  }
  let topKlok = 0;
  const topKlaar = () => !isL() || !state.top || state.top.open >= 10;

  function startGeluid() {
    state = { phase: 'titel', ronde: 'geluid', spel: state.spel, q: 0, scores: state.scores || {}, basis: { ...(state.scores || {}) }, hints: state.hints || null };
    openWinkel();
    save();
  }
  function startEmoji() {
    state = { phase: 'titel', ronde: 'emoji', spel: state.spel, q: 0, scores: state.scores || {}, basis: { ...(state.scores || {}) }, hints: state.hints || null };
    openWinkel();
    save();
  }
  function startWazig() {
    state = { phase: 'titel', ronde: 'wazig', spel: state.spel, q: 0, wn: WZ.length, scores: state.scores || {}, basis: { ...(state.scores || {}) }, hints: state.hints || null };
    openWinkel();
    save();
  }
  // Nakijken van een ingetypt antwoord. Hoofdletters, accenten en spaties tellen niet,
  // één tikfout mag bij woorden van zes letters of meer, en er mag tekst omheen staan.
  const kaal = (s) => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  function afstand(a, b) {
    let rij = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const nieuw = [i];
      for (let j = 1; j <= b.length; j++) nieuw[j] = Math.min(rij[j] + 1, nieuw[j - 1] + 1, rij[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rij = nieuw;
    }
    return rij[b.length];
  }
  // Staat `variant` ergens in `tekst`? We proberen elk stukje van één tot vijf woorden achter elkaar.
  function bevat(tekst, variant) {
    const v = kaal(variant), mag = v.length >= 6 ? 1 : 0;      // streng: alleen bij woorden van zes letters of meer mag er één tikfout in
    const w = String(tekst).toLowerCase().normalize('NFD').split(/[^a-z0-9\u0300-\u036f']+/).map(kaal).filter(Boolean);
    for (let i = 0; i < w.length; i++) {
      let stuk = '';
      for (let j = i; j < Math.min(w.length, i + 5); j++) {
        stuk += w[j];
        if (Math.abs(stuk.length - v.length) <= mag && afstand(stuk, v) <= mag) return true;
      }
    }
    return false;
  }
  // Eén manier om het goed te hebben: een los woord, of groepjes waarvan er uit elk één moet voorkomen.
  const klopt = (tekst, manier) => (typeof manier === 'string' ? bevat(tekst, manier)
    : manier.every((groep) => [].concat(groep).some((variant) => bevat(tekst, variant))));
  const isGoed = (tekst, w) => w.goed.some((m) => klopt(tekst, m));

  // Na elke vraag: wie was de snelste met een goed antwoord, en op welke plek eindigde iedereen
  // op deze vraag? De plek bepaalt welk soort gifje je op je telefoon krijgt. Bij 15 spelers:
  // plek 1-3 top, 4-7 matig, 8-12 slecht, 13-15 ergst. Bij minder spelers schuift dat mee.
  function rangschik(results, opAfstand) {
    const tijd = (p) => (seen[p] ? seen[p].t : Infinity);
    // Bij Dichtst erbij telt wie er het dichtst bij zat; een verdubbelaar geeft meer punten maar geen hogere plek.
    const ids = Object.keys(results).sort((a, b) => (opAfstand ? results[a].naast - results[b].naast : 0) || (results[b].pts - (results[b].reeks || 0)) - (results[a].pts - (results[a].reeks || 0)) || tijd(a) - tijd(b));
    const n = Math.max(ids.length, Object.keys(players).length, 1);
    const grens = (k) => Math.max(1, Math.ceil(k * n / 15));
    ids.forEach((p, i) => {
      const r = results[p], plek = i + 1;
      let niveau = plek <= grens(3) ? 'top' : plek <= grens(7) ? 'matig' : plek <= grens(12) ? 'slecht' : 'ergst';
      if (!r.pts && (niveau === 'top' || niveau === 'matig')) niveau = 'slecht';   // nul punten is nooit goed
      if (r.ok && (niveau === 'slecht' || niveau === 'ergst')) niveau = 'matig';   // alles goed is nooit slecht
      r.plek = plek; r.van = n; r.niveau = niveau;
    });
    const snelste = ids.filter((p) => results[p].ok && !results[p].mc && seen[p]).sort((a, b) => tijd(a) - tijd(b))[0];
    if (snelste) results[snelste].snelste = true;
  }

  function askW(q) {
    seen = {};
    const w = WL()[q - 1], tijd = isG() ? GT : isE() ? ET : WT;
    state.phase = 'question'; state.q = q;
    state.w = { id: w.id || '', vraag: w.vraag };
    if (isE()) state.w.emoji = w.emoji;
    if (isEG()) { state.w.cat = w.cat || ''; state.w.catBij = ECAT; }
    if (isG()) { state.w.geluid = true; stopGeluiden(); speelGeluid(); }
    // Bij een kinderfoto zijn de foute keuzes andere namen: van de andere kinderfoto's, de Wrappeds en de spelers.
    const namen = w.kind ? WZ.filter((x) => x.kind).map((x) => x.toon).concat(WRA.map((x) => x.naam.split(/\s+/)[0]), Object.values(players).map((p) => String(p.naam || '').trim().split(/\s+/)[0])).filter(Boolean) : null;
    state.mc = w.kind ? (namen.length > 1 ? maakKeuzes(w.toon, namen) : null) : Array.isArray(w.fout) ? maakKeuzes(w.mcGoed || w.toon, w.fout) : null;
    // Zonder winkel: bij geluiden en emoji's mag iedereen zelf om vier keuzes vragen, voor de helft van de punten.
    state.mcHalf = isEG() && !WINKEL && !!state.mc;
    state.namen = w.kind ? namenLijst() : null;
    if (w.bonus) { state.w.bonus = w.bonus.vraag; state.w.bonusPts = w.bonus.punten; }
    state.dur = tijd; state.start = Date.now(); state.deadline = state.start + tijd * 1000;
    state.results = null; state.antwoord = null; state.showScores = false;
    save();
  }
  // Goed antwoord: 150 punten aan het begin, aflopend naar 50 als de foto scherp is.
  function revealW() {
    const w = WL()[state.q - 1], given = answers[akey()] || {}, scores = state.scores || {}, results = {};
    Object.keys(players).forEach((pid) => {
      const a = given[pid];
      if (!a || typeof a.tekst !== 'string') return;
      const half = !!(a.mc && state.mcHalf);      // koos uit vier antwoorden: alleen precies het goede telt, voor halve punten
      // Wie in één antwoord ook een fout antwoord noemt ('netflix disney videoland') gokt met een rijtje: dat telt niet.
      const gok = !half && (w.fout || []).concat(w.mis || []).some((f) => bevat(a.tekst, f));
      const ok = half ? kaal(a.tekst) === kaal(w.mcGoed || w.toon) : w.kind && Array.isArray(state.namen) ? kaal(a.tekst) === kaal(w.toon) : isGoed(a.tekst, w) && !gok;
      const t = seen[pid] ? seen[pid].t : state.deadline;
      const frac = Math.max(0, Math.min(1, (state.deadline - t) / (state.dur * 1000)));
      const bonus = !!(ok && w.bonus && w.bonus.goed.some((g) => bevat(a.tekst, g)));
      const vol = ok ? 50 + Math.round(100 * frac) + (bonus ? w.bonus.punten : 0) : 0, pts = half ? Math.round(vol / 2) : vol;
      results[pid] = { ok, pts, bonus, tekst: a.tekst.slice(0, 40) };
      if (half) { results[pid].mc = 1; results[pid].vol = vol; }
      if (pts) scores[pid] = (scores[pid] || 0) + pts;
    });
    verdubbel(results, scores); telRonde(results, scores);
    rangschik(results);
    state.antwoord = w.toon; telStat(results); state.results = results; state.scores = scores; state.phase = 'reveal';
    save();
  }

  function ask(q) {
    if (isS()) return askS(q);
    if (isL()) return askL(q);
    if (isP()) return askP(q);
    if (isW()) return askW(q);
    seen = {};
    state.phase = 'question';
    state.q = q;
    state.kaarten = state.sets[q - 1];
    state.juist = null;
    state.dur = S.tijdPerVraag;
    state.start = Date.now(); state.deadline = state.start + S.tijdPerVraag * 1000;
    state.results = null;
    state.showScores = false;
    save();
  }

  function reveal() {
    if (state.phase !== 'question') return;
    if (isS()) return revealS();
    if (isL()) return revealL();
    if (isP()) return revealP();
    if (isW()) return revealW();
    const juist = opVolgorde(state.kaarten);
    const given = answers['q' + state.q] || {};
    const scores = state.scores || {};
    const results = {};
    const perKaart = Math.round(S.punten / PER_RIJ);
    Object.keys(players).forEach((pid) => {
      const a = given[pid];
      if (!a || !Array.isArray(a.volgorde)) return;
      const goed = juist.filter((id, i) => a.volgorde[i] === id).length;
      const ok = goed === juist.length;
      let pts = goed * perKaart;
      if (ok) {
        const t = seen[pid] ? seen[pid].t : state.deadline;
        const frac = Math.max(0, Math.min(1, (state.deadline - t) / (state.dur * 1000)));
        pts = S.punten + Math.round(S.snelheidsbonus * frac);
      }
      results[pid] = { ok, goed, pts, volgorde: a.volgorde };
      if (pts) scores[pid] = (scores[pid] || 0) + pts;
    });
    verdubbel(results, scores); telRonde(results, scores);
    rangschik(results);
    state.juist = juist;
    telStat(results); state.results = results;
    state.scores = scores;
    state.phase = 'reveal';
    save();
  }

  function next() {
    if (state.titelscherm) { state.titelscherm = false; save(); return; }
    if (state.showScores && state.phase !== 'end') { state.showScores = false; save(); return; }
    if (state.phase === 'end') { if ((state.eind == null ? 4 : state.eind) < 4) eindStap(); return; }
    switch (state.phase) {
      case 'welkom': state.phase = 'lobby'; return save();
      case 'lobby': if (!WINKEL && !DRANK) return startRound();    // niets uit te leggen: meteen ronde 1
        state.phase = 'uitleg'; return save();       // eerst de uitleg van de winkel
      case 'uitleg': return startRound();
      case 'winkel': state.phase = 'titel'; return save();        // winkel dicht, de ronde begint
      case 'titel': {
        // titelkaart klapt eerst in en schuift weg, daarna pas de uitleg
        const tk = $('.tk');
        if (!tk) return aftellen();
        if (tk.classList.contains('uit')) return;
        tk.classList.add('uit');
        stilte(1); Geluid.muziek(null);      // eigen muziek dooft uit, zodat het aftelgeluid alleen klinkt
        return setTimeout(() => { if (state.phase === 'titel') aftellen(); }, 900);
      }
      case 'intro': return ask(1);
      case 'aftel': Geluid.stop('aftel'); return ask(state.aftelNaar || 1);   // verder tijdens het aftellen = aftellen overslaan
      case 'question':
        // Dubbele tik op spatie: een vraag die net begonnen is gaat niet meteen weer dicht. De eerste 3 seconden gebeurt er niets.
        if (state.start && Date.now() - state.start < 3000) return;
        return reveal();
      case 'reveal':
        if (!topKlaar()) { state.top.open = 10; return save(); }     // verder tijdens het onthullen = meteen de hele lijst
        if (state.q < total()) return aftellen(state.q + 1);
        // eerst het podium van deze ronde, daarna pas verder
        podiumStart = 0; state.phase = 'rondeuit'; state.showScores = false; rondeKlaar(); return save();
      case 'rondeuit':
        if (!state.stand && volgendeRonde()) { state.stand = true; return save(); }     // na het podium eerst de stand, behalve na de laatste ronde: de eindstand blijft geheim
        podiumStart = 0; state.stand = null;
        { const v = volgendeRonde(); if (v === 'wazig') return startWazig(); if (v === 'geluid') return startGeluid(); if (v === 'schat') return startSchat(); if (v === 'emoji') return startEmoji(); if (v === 'wrap') return startWrap(); if (v === 'top') return startTop(); }
        state.phase = 'end'; state.showScores = false; state.bonus = {}; state.eind = -5; state.eindT = Date.now(); return save();
    }
  }

  // ---------- schermen ----------
  function tlHTML(ids, hi) {
    return (ids || []).map((id) => {
      const e = EV[id];
      return `<div class="tl-item ${id === hi ? 'new' : ''}">
        <span class="tl-m">${datum(e)}</span>
        <span class="tl-e">${e.emoji}</span>
        <span class="tl-t">${esc(e.titel)}</span></div>`;
    }).join('');
  }

  // Eindstand als erepodium: eerst nummer 3, dan 2, dan de winnaar. De animatie loopt op
  // de klok, zodat hij niet opnieuw begint als het scherm tussendoor opnieuw wordt opgebouwd.
  let podiumStart = 0;
  // De punten die in deze ronde zijn gehaald: alle vragen van de ronde bij elkaar opgeteld.
  function rondeLijst() {
    const rq = state.rq || {}, r = {};
    Object.keys(players).forEach((p) => { r[p] = Object.keys(rq).reduce((s, q) => s + ((rq[q] || {})[p] || 0), 0); });
    return ranglijst(players, r);
  }
  // De eindstand wordt in stappen onthuld, elke stap met H of spatie:
  // 0 = plek 4 en lager, 1 = nummer 3, 2 = nummer 2, 3 = de winnaar, 4 = het hele podium.
  const ESLOK = Array.isArray(S.eindSlokken) ? S.eindSlokken : [10, 5, 3];      // slokken die nummer 1, 2 en 3 van de hele show uitdelen
  const eindWacht = (stap) => (stap === 3 ? 4.2 : 3);                          // seconden tromgeroffel voordat de naam verschijnt
  // ---------- bonusprijzen aan het eind ----------
  // Tijdens de hele show houdt de tv per speler bij: de langste reeks goede antwoorden, de hoogste score
  // op één vraag en hoe vaak iemand de snelste was. Dat staat alleen in deze browser, niet op de telefoons.
  const BONUS = Object.assign({ snel: 500, bloei: 500, slak: 500 }, S.bonus || {});
  const BSTAP = ['snel', 'bloei', 'slak'], STATK = 'show-stat';
  const HELFT2 = ['emoji', 'wrap', 'top'];      // de tweede helft van de show, voor de late bloeier
  let stat = (() => { try { return JSON.parse(localStorage.getItem(STATK)) || null; } catch (e) { return null; } })();
  if (!stat || !stat.p) stat = { p: {}, k: {}, g: {} };
  const statBewaar = () => { try { localStorage.setItem(STATK, JSON.stringify(stat)); } catch (e) {} };
  const statWeg = () => { stat = { p: {}, k: {}, g: {} }; try { localStorage.removeItem(STATK); } catch (e) {} };
  // Per speler: r = reeks nu, m = langste reeks, s = keer de snelste, l = keer als laatste goed, h1/h2 = punten in de eerste/tweede helft.
  function telStat(results) {
    const k = (state.ronde || 'rij') + state.q, lijst = isL();
    if (!stat.k[k]) {                            // dezelfde vraag nog een keer tonen telt niet dubbel
      stat.k[k] = 1;
      const goed = lijst ? [] : Object.keys(results).filter((p) => results[p].ok && !results[p].eigen && seen[p]).sort((x, y) => seen[y].t - seen[x].t);
      const laatste = goed.length > 1 ? goed[0] : null;      // met maar één goed antwoord is er geen laatste
      Object.keys(players).forEach((pid) => {
        const r = results[pid], s = stat.p[pid] || (stat.p[pid] = { r: 0, m: 0, s: 0, t: 0, l: 0, h1: 0, h2: 0 });
        if (r && r.pts) { const h = HELFT2.includes(state.ronde) ? 'h2' : 'h1'; s[h] = (s[h] || 0) + r.pts; }
        if (lijst || (r && r.eigen)) return;       // een Top 10-lijst en je eigen Wrapped tellen niet mee voor reeks en snelheid
        if (r && r.ok) { s.r++; if (s.r > s.m) s.m = s.r; } else s.r = 0;
        if (r && r.snelste) s.s++;
        if (pid === laatste) s.l = (s.l || 0) + 1;
      });
      statBewaar();
    }
    // Wie nu een reeks van drie of meer heeft, komt bij het antwoord in beeld (tv en eigen telefoon). De punten daarvoor geeft reeksBonus.
    const reeks = {};
    if (!lijst) Object.keys(results).forEach((p) => { if (results[p].ok && !results[p].eigen && stat.p[p] && stat.p[p].r >= 3) reeks[p] = stat.p[p].r; });
    state.reeks = Object.keys(reeks).length ? reeks : null;
  }
  // Eén prijs per persoon: wie al een prijs heeft, doet bij de volgende niet meer mee.
  function bonusWin(k) {
    const al = {}; BSTAP.forEach((x) => { if (x !== k && stat.g[x]) (stat.g[x].ids || []).forEach((p) => { al[p] = 1; }); });
    const ids = Object.keys(players).filter((p) => stat.p[p] && !al[p]), leeg = { ids: [], w: 0, pts: BONUS[k] };
    if (k === 'bloei') {                          // plek in de eerste helft tegenover plek in de tweede helft
      const alle = Object.keys(players).filter((p) => stat.p[p]), h = (p, f) => stat.p[p][f] || 0;
      if (!alle.some((p) => h(p, 'h1')) || !alle.some((p) => h(p, 'h2'))) return leeg;
      const plek = (f) => { const o = alle.slice().sort((x, y) => h(y, f) - h(x, f)); return (p) => o.indexOf(p) + 1; }, p1 = plek('h1'), p2 = plek('h2');
      const beste = ids.slice().sort((x, y) => (p1(y) - p2(y)) - (p1(x) - p2(x)) || h(y, 'h2') - h(x, 'h2'))[0];
      return beste && p1(beste) - p2(beste) > 0 ? { ids: [beste], w: p1(beste) - p2(beste), van: p1(beste), naar: p2(beste), pts: BONUS[k] } : leeg;
    }
    const f = { snel: 's', slak: 'l' }[k], w = Math.max(0, ...ids.map((p) => stat.p[p][f] || 0));
    return w >= 1 ? { ids: ids.filter((p) => (stat.p[p][f] || 0) === w), w, pts: BONUS[k] } : leeg;
  }
  const bonusKan = () => BSTAP.some((k) => BONUS[k] > 0 && ((stat.g[k] ? stat.g[k].ids : bonusWin(k).ids) || []).length);
  function geefBonus(k) {
    if (!stat.g[k]) {                            // punten maar één keer uitdelen, ook als je terugspringt
      const b = bonusWin(k), scores = state.scores || {};
      b.ids.forEach((p) => { scores[p] = (scores[p] || 0) + b.pts; });
      state.scores = scores; stat.g[k] = b; statBewaar();
    }
    state.bonus = state.bonus || {}; state.bonus[k] = stat.g[k];
  }
  const BINFO = { snel: ['⚡', 'Snelste vingers', 'Het vaakst als eerste goed', (b) => `${b.w}× de snelste`],
    bloei: ['🌱', 'Laatbloeier', 'Kwam pas in de tweede helft op stoom', (b) => `van plek ${b.van} naar plek ${b.naar}`],
    slak: ['🐌', "Op z'n slakkengangetje", 'Rustig aan, maar wel raak', (b) => `${b.w}× als laatste goed`] };

  // ---------- zoeklicht: elke bonusprijs krijgt zijn eigen moment ----------
  // Donker toneel met alle spelers, een lichtbundel zoekt rond en blijft hangen bij de winnaar. Dan gaan de lichten aan.
  const ZOEK = S.bonusZoeklicht !== false;      // false = de drie tegels van vroeger
  const zoekRnd = (zaad) => { let a = (zaad >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // Waar iedereen staat: een rooster met een beetje speling, elke show anders maar vast zolang de show loopt. x en y van 0 tot 1.
  function zoekVeld() {
    const ids = Object.keys(players).sort(), n = ids.length, rnd = zoekRnd(Math.floor((state.spel || 1) % 2147483647));
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const kol = Math.max(1, Math.ceil(Math.sqrt(n * 2.4))), rij = Math.max(1, Math.ceil(n / kol)), plek = {};
    ids.forEach((p, i) => { const r = Math.floor(i / kol), inRij = r === rij - 1 ? n - r * kol : kol, c = i - r * kol;
      plek[p] = [(c + .5 + (rnd() - .5) * .3) / inRij * .9 + .05, (r + .5 + (rnd() - .5) * .25) / rij * .56 + .34]; });     // onder de titel, over de hele breedte van het scherm
    return { ids, plek };
  }
  // Spanningsmuziek uit de eigen map: loopt vanaf het begin van het zoeken, wegvallen of groeien en stopt precies op de klap.
  // Is er zo'n bestand geladen, dan vervangt het de losse roffel; de eindklap (bonus-klap) vervangt de tada.
  const SPAN = ['bonus-finale', 'bonus-val', 'bonus-podium'];
  const spanStop = () => { SPAN.forEach((n) => Geluid.stop(n)); Geluid.stop('bonus-roffel'); };
  const klap = () => Geluid.cue(Geluid.heeft('bonus-klap') ? 'bonus-klap' : Geluid.heeft('bonus-tada') ? 'bonus-tada' : 'winnaar');
  const zoekDuur = () => { const f = Geluid.duur('bonus-finale') || 0, d = Geluid.duur('bonus-roffel') || 0; return f > 3 ? f : Math.max(S.bonusZoekTijd || 8, d ? d - .25 : 0); };
  let zoekPad = null, zoekLoopt = false, zoekAan = '';
  // De route van een licht: een rij spelers, steeds langzamer, met op het eind wat getwijfel en dan de winnaar.
  // Bij een gedeelde prijs krijgt elke winnaar een eigen licht (hooguit drie), elk met een eigen route.
  const zoekWin = (e) => (((state.bonus || {})[BSTAP[e + 3]] || {}).ids || []).filter((p) => players[p]).slice(0, 3);
  function zoekPlek(t, e, j) {
    const D = state.eindD || 8, sleutel = [state.spel, e, state.eindT, Object.keys(players).length].join('|');
    if (!zoekPad || zoekPad.sleutel !== sleutel) {
      const { ids, plek } = zoekVeld(), wins = zoekWin(e);
      zoekPad = { sleutel, paden: (wins.length ? wins : [ids[0]]).map((win, n) => {
        const rnd = zoekRnd(Math.floor((state.eindT || 1) % 2147483647) + e + 9 + n * 7919);
        const rest = ids.filter((p) => !wins.includes(p)), kies = () => rest[Math.floor(rnd() * rest.length)] || win, stops = [];
        for (let i = 0; i < 6; i++) { let p = kies(); if (stops.length && p === stops[stops.length - 1]) p = kies(); stops.push(p); }
        const a = kies(), c = kies();
        stops.push(a, win, c, win);
        const pt = [[n % 2 ? 1.05 : -.05, n > 1 ? 1.1 : -.1]].concat(stops.map((p) => plek[p] || [.5, .5])), duur = stops.map((_, i) => 1 + i * .28 + rnd() * .5), som = duur.reduce((x, y) => x + y, 0), tijd = [0];
        duur.forEach((d) => tijd.push(tijd[tijd.length - 1] + d / som * (D - .7)));     // de laatste 0,7 s staat het licht stil op de winnaar
        return { pt, tijd, fase: rnd() * 6 };
      }) };
    }
    const { pt, tijd, fase } = zoekPad.paden[j] || zoekPad.paden[0];
    let i = 0; while (i < tijd.length - 2 && t > tijd[i + 1]) i++;
    let f = Math.max(0, Math.min(1, (t - tijd[i]) / (tijd[i + 1] - tijd[i]) * 1.25)); f = f * f * (3 - 2 * f);   // even blijven hangen bij elke speler
    const tril = t < D - .7 ? .012 : 0;
    return [pt[i][0] + (pt[i + 1][0] - pt[i][0]) * f + Math.sin(t * 5.1 + fase) * tril, pt[i][1] + (pt[i + 1][1] - pt[i][1]) * f + Math.cos(t * 4.3 + fase) * tril * 1.4];
  }
  // Hoe goed je een speler ziet: helder in een lichtbundel, bijna onzichtbaar erbuiten.
  function zoekZicht(plek, lichten) {
    const W = window.innerWidth, H = window.innerHeight, R = W * .085;
    const d = Math.min(...lichten.map(([x, y]) => Math.hypot((plek[0] - x) * W, (plek[1] - y) * H)));
    return Math.max(.03, Math.min(1, 1 - (d - R * .75) / (R * .6)));
  }
  function zoekKlaar(e) {
    const sleutel = state.spel + '|' + e;
    if (zoekAan === sleutel || state.phase !== 'end' || state.eind !== e) return;
    zoekAan = sleutel;
    spanStop();
    klap();
    Vuurwerk.knal(7);
    setTimeout(() => log('bonus lichten aan · tada: ' + Geluid.status('bonus-tada')), 600);
    const el = $('.zl'); if (el) el.classList.add('aan');
  }
  function zoekTik() {
    const el = $('.zl'), e = state.eind;
    if (!el || state.phase !== 'end' || !(e < 0 && e > -4)) { zoekLoopt = false; return; }
    const t = (Date.now() - (state.eindT || 0)) / 1000, D = state.eindD || 8, W = window.innerWidth, H = window.innerHeight;
    if (t < D + 1) {
      const lichten = [...el.querySelectorAll('.zl-licht')].map((l, j) => { const p = zoekPlek(Math.min(t, D), e, j); l.style.transform = `translate(${(p[0] * W).toFixed(1)}px, ${(p[1] * H).toFixed(1)}px)`; return p; });
      if (lichten.length && zoekTik.plek) el.querySelectorAll('.zl-sp').forEach((s) => { const p = zoekTik.plek[s.dataset.p]; if (p) s.style.opacity = zoekZicht(p, lichten).toFixed(2); });
    }
    if (t >= D) zoekKlaar(e);
    requestAnimationFrame(zoekTik);
  }
  function zoekHTML(e) {
    const k = BSTAP[e + 3], [ic, naam, uitleg, wat] = BINFO[k], b = (state.bonus || {})[k] || {}, win = (b.ids || []).filter((p) => players[p]);
    const t = (Date.now() - (state.eindT || Date.now())) / 1000, D = state.eindD || 8, aan = t >= D, { ids, plek } = zoekVeld();
    const lichten = (zoekWin(e).length ? zoekWin(e) : [0]).map((_, j) => zoekPlek(Math.min(t, D), e, j));
    const eerder = BSTAP.slice(0, e + 3).map((x2) => { const g = (state.bonus || {})[x2], w = g ? (g.ids || []).map((p) => players[p]).filter(Boolean) : []; return w.length ? `<span>${BINFO[x2][0]} ${w.map((p) => esc(p.naam)).join(' & ')}</span>` : ''; }).join('');
    zoekTik.plek = plek;
    if (!zoekLoopt) { zoekLoopt = true; requestAnimationFrame(zoekTik); }
    return `<section class="scores eo zl${aan ? ' aan' : ''}" style="--t:-${Math.max(0, t - D).toFixed(2)}s">
      <p class="eo-kicker">Bonusprijs ${e + 4} van ${BSTAP.length} · +${BONUS[k]} punten</p>
      <h1 class="eo-plek">${ic} ${naam}</h1>
      <p class="zl-uitleg">${uitleg}</p>
      <div class="zl-toneel">
        <div class="zl-donker"></div>
        ${lichten.map(([x, y]) => `<div class="zl-licht" style="transform:translate(${(x * 100).toFixed(2)}vw, ${(y * 100).toFixed(2)}vh)"></div>`).join('')}
        ${ids.map((p) => `<div class="zl-sp${win.includes(p) ? ' win' : ''}" data-p="${esc(p)}" style="left:${(plek[p][0] * 100).toFixed(2)}%;top:${(plek[p][1] * 100).toFixed(2)}%;opacity:${zoekZicht(plek[p], lichten).toFixed(2)}">${avatarHTML(players[p])}<span>${esc(players[p].naam)}</span></div>`).join('')}
        <div class="zl-win${win.length > 1 ? ' meer' : ''}"><div class="zl-avs">${win.length <= 4 ? win.map((p) => avatarHTML(players[p])).join('') : ''}</div>
          <span class="eo-naam">${win.map((p) => esc(players[p].naam)).join(win.length > 2 ? ', ' : ' & ')}</span>
          <span class="zl-wat">${wat(b)}</span><span class="eo-slok">+${BONUS[k]} punten${win.length > 1 ? ' elk' : ''}</span></div>
      </div>
      ${eerder ? `<div class="zl-al">${eerder}</div>` : ''}
    </section>`;
  }
  // Proef-eindstand: verzonnen scores en prijzen, zodat het einde te bekijken is zonder eerst een hele show te spelen.
  function proefEind() {
    const sc = state.scores || {};
    if (Object.keys(players).some((p) => !players[p].bot && sc[p]) && !confirm('Dit vervangt de scores van nu door verzonnen scores. Alleen doen om te oefenen. Doorgaan?')) return;
    if (Object.keys(players).length < 6) BOTS.slice(0, 15).forEach(([naam, emoji, kleur], i) => { const v = { naam, emoji, kleur, t: Date.now() + i, bot: true }; players['bot' + (i + 1)] = v; DB.set(`${base}/players/bot${i + 1}`, v); });
    statWeg();
    const scores = {}, r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    Object.keys(players).forEach((p) => { const h1 = r(500, 2000), h2 = r(500, 2400); scores[p] = h1 + h2; stat.p[p] = { r: 0, m: r(2, 8), s: r(0, 9), t: 150, l: r(0, 8), h1, h2 }; });
    statBewaar(); state.scores = scores;
    spring('eind');
    melding('🧪 Proef-eindstand: verzonnen scores. Druk op spatie om de prijzen te zien.', 6000);
  }
  function reeksHTML() {
    if (state.phase !== 'reveal' || state.showScores || state.titelscherm || !state.reeks) return '';
    const r = Object.keys(state.reeks).filter((p) => players[p]).sort((x, y) => state.reeks[y] - state.reeks[x]);
    if (!r.length) return '';
    // Eén smal blokje rechtsboven: de twee langste reeksen, de rest als aantal. Zo blijft de titel in het midden vrij.
    return `<div class="reeks-balk"><span>🔥 ${r.slice(0, 2).map((p) => `<b>${esc(players[p].naam)}</b> ${state.reeks[p]} op rij`).join(' · ')}${REEKS ? ` · +${REEKS}` : ''}${r.length > 2 ? ` · +${r.length - 2}` : ''}</span></div>`;
  }
  function bonusHTML(e) {
    const open = ZOEK ? 0 : e + 4, info = BINFO;
    const kaart = (k, i) => {
      const [ic, naam, uitleg, wat] = info[k], b = i < open ? (state.bonus || {})[k] : null;
      const wie = b ? (b.ids || []).map((p) => players[p]).filter(Boolean) : [];     // de database bewaart een lege lijst niet: zonder winnaar is er geen ids
      return `<div class="bn-kaart${b ? ' open' : ''}${b && i === open - 1 ? ' nieuw' : ''}"><span class="bn-ic">${ic}</span><b>${naam}</b><i>${uitleg}</i>
        ${b ? (wie.length ? `<div class="bn-wie">${wie.length <= 3 ? wie.map((p) => avatarHTML(p)).join('') : ''}<strong>${wie.map((p) => esc(p.naam)).join(wie.length > 2 ? ', ' : ' & ')}</strong></div><p class="bn-wat">${wat(b)}</p>` : '<div class="bn-wie"><strong>Niemand</strong></div>')
          : '<div class="bn-dicht">?</div>'}<em>+${BONUS[k]} punten${b && wie.length > 1 ? ' elk' : ''}</em></div>`;
    };
    return `<section class="scores eo bn">
      <p class="eo-kicker">Nog één ding…</p>
      <h1 class="eo-plek">Bonuspunten!</h1>
      <div class="bn-kaarten">${BSTAP.map(kaart).join('')}</div>
      <p class="tp-straks">${ZOEK || open < 3 ? 'Dit kan de eindstand nog omgooien' : 'En dan nu… de eindstand'}</p>
    </section>`;
  }
  function eindStap() {
    const list = ranglijst(players, state.scores);
    if (ZOEK && state.eind < 0 && state.eind > -4 && state.eindD && Date.now() < state.eindT + state.eindD * 1000) {   // spatie tijdens het zoeken: meteen de lichten aan
      state.eindT = Date.now() - state.eindD * 1000; zoekKlaar(state.eind); return save();
    }
    if (state.eind >= 0 && state.eind < 2 && state.eindD && Date.now() < state.eindT + state.eindD * 1000) {             // spatie tijdens het wegvallen of groeien: meteen de uitkomst
      state.eindT = Date.now() - state.eindD * 1000; spanStop(); eindKnal(state.eind, true); return save();
    }
    let e = (state.eind || 0) + 1;
    if (e === -4) { if (bonusKan()) { state.eind = -4; state.eindT = Date.now(); return save(); } e = 0; }      // geen bonusprijzen te vergeven: door naar de eindstand
    if (ZOEK) {                                   // elke prijs zijn eigen zoeklicht; een prijs zonder winnaar slaan we over
      while (e < 0) { const k = BSTAP[e + 3]; geefBonus(k); if (BONUS[k] > 0 && (stat.g[k].ids || []).length) break; e++; }
      if (e < 0) {
        const D = zoekDuur(), rd = Geluid.duur('bonus-roffel') || 0, stap = e;
        state.eind = e; state.eindT = Date.now(); state.eindD = D; zoekPad = null; zoekAan = '';
        Geluid.stop('eindstand'); Geluid.stop('bonus-tada'); Geluid.stop('bonus-klap'); stilte(D + 3.5); Geluid.muziek(gewenst());     // de muziek zwijgt, zodat roffel en tada te horen zijn
        if (Geluid.heeft('bonus-finale')) Geluid.cue('bonus-finale');       // de spanningsmuziek duurt precies zo lang als het zoeken
        else if (rd) Geluid.cue('bonus-roffel', Math.max(0, D - (rd - .25)));    // de roffel eindigt precies als het licht stilstaat
        log('bonus begint · roffel: ' + Geluid.status('bonus-roffel') + ' · tada: ' + Geluid.status('bonus-tada'));
        setTimeout(() => log('bonus halverwege · roffel: ' + Geluid.status('bonus-roffel')), (D - 2) * 1000);
        setTimeout(() => { if (state.phase === 'end' && state.eind === stap && Date.now() >= state.eindT + state.eindD * 1000 - 60) zoekKlaar(stap); }, D * 1000);
        return save();
      }
    }
    if (e < 0) {                                  // een bonusprijs erbij: -3, -2 en -1
      geefBonus(BSTAP[e + 3]);
      state.eind = e; state.eindT = Date.now();
      Geluid.cue('goed'); Vuurwerk.knal(3);
      return save();
    }
    // 0 = iedereen in beeld en wegvallen tot de laatste drie, 1 = het podium groeit (3, dan 2, dan de winnaar), 4 = de hele ranglijst
    if (e === 0 && list.length <= 3) e = 1;
    if (e >= 2) e = 4;
    state.eind = e; state.eindT = Date.now(); podiumStart = 0; eindGeknald = {};
    state.eindD = e === 0 ? valTijden(list).klaar : e === 1 ? GROEI[0] + 1.5 : 0;
    spanStop(); Geluid.stop('bonus-tada'); Geluid.stop('bonus-klap');
    if (e < 2) {
      const rd = Geluid.duur('bonus-roffel') || 0, piek = e === 0 ? state.eindD : GROEI[1], stap = e, t0 = state.eindT;      // de roffel eindigt op het spannendste moment
      stilte(state.eindD + 3); Geluid.muziek(gewenst());
      const sp = e === 0 ? 'bonus-val' : 'bonus-podium';
      if (Geluid.heeft(sp)) Geluid.cue(sp);
      else if (rd) Geluid.cue('bonus-roffel', Math.max(0, piek - (rd - .25)));
      (e === 0 ? [state.eindD] : GROEI).forEach((s, i) => setTimeout(() => { if (state.phase === 'end' && state.eind === stap && state.eindT === t0) eindKnal(stap, false, i); }, s * 1000));
    } else Vuurwerk.knal(6);
    save();
  }
  // Het wegvallen: wie niet bij de laatste drie hoort, verdwijnt in willekeurige volgorde, eerst snel en dan steeds trager.
  function valTijden(list) {
    const weg = list.slice(3).map((p) => p.id), rnd = zoekRnd(Math.floor((state.spel || 1) % 2147483647) + 31), n = weg.length, t = {};
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [weg[i], weg[j]] = [weg[j], weg[i]]; }
    let nu = 1.8;
    weg.forEach((p, i) => { t[p] = nu; nu += .3 + 1.3 * Math.pow((i + 1) / Math.max(1, n), 2.2); });
    return { t, klaar: n ? nu + .3 : 1 };
  }
  // Het groeiende podium: na zoveel seconden stopt het blok van nummer 3, van nummer 2 en van de winnaar.
  const GROEI = [3.6, 7.2, 8.7], GROEI_VH = 4.4;      // op de tel van de spanningsmuziek (100 tellen per minuut): 6 en 12 tellen
  let eindGeknald = {};
  function eindKnal(stap, alles, i) {
    const doe = (k, f) => { if (!eindGeknald[stap + ':' + k]) { eindGeknald[stap + ':' + k] = 1; f(); } };
    if (stap === 0) return doe(0, () => { spanStop(); Geluid.cue('goed'); Vuurwerk.knal(4); });
    if (!alles && i === 0) return doe(0, () => { Geluid.cue('goed'); Vuurwerk.knal(3); });
    if (alles || i === 1) doe(1, () => { spanStop(); klap(); Vuurwerk.knal(10); setTimeout(() => Vuurwerk.knal(8), 1400); });
  }
  function telHTML() {
    return `<section class="scores eo tel">
      <p class="eo-kicker">Einde van de show</p>
      <h1 class="eo-plek">Dat was de laatste vraag!</h1>
      <div class="tel-ic">🧮</div>
      <p class="tel-sub">De punten worden geteld<span class="tel-p"><i>.</i><i>.</i><i>.</i></span></p>
    </section>`;
  }
  function valHTML(list) {
    const t = (Date.now() - (state.eindT || Date.now())) / 1000, { t: wanneer, klaar } = valTijden(list), { ids, plek } = zoekVeld(), top = list.slice(0, 3).map((p) => p.id);
    return `<section class="scores eo val${t >= klaar ? ' klaar' : ''}" style="--t:-${t.toFixed(2)}s;--klaar:${klaar.toFixed(2)}s">
      <p class="eo-kicker">De eindstand</p>
      <h1 class="eo-plek">Wie staan er op het podium?</h1>
      <p class="zl-uitleg val-uit">Wie blijft staan, hoort bij de laatste drie</p>
      <div class="val-veld">
        ${ids.map((p) => `<div class="val-sp${top.includes(p) ? ' blijft' : ''}" style="left:${(plek[p][0] * 100).toFixed(2)}%;top:${(plek[p][1] * 100).toFixed(2)}%;--val:${(wanneer[p] || 0).toFixed(2)}s">${avatarHTML(players[p])}<span>${esc(players[p].naam)}</span></div>`).join('')}
      </div>
    </section>`;
  }
  function groeiHTML(list) {
    const t = (Date.now() - (state.eindT || Date.now())) / 1000, top = list.slice(0, 3), rnd = zoekRnd(Math.floor((state.spel || 1) % 2147483647) + 77);
    const volg = top.map((p, i) => i);            // wie waar staat is willekeurig: de plek op het scherm verraadt niets
    for (let i = volg.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [volg[i], volg[j]] = [volg[j], volg[i]]; }
    const blok = (i) => {
      const p = top[i], stop = GROEI[2 - i], n = DRANK ? ESLOK[i] : 0;
      return `<div class="pg-kol p${i + 1}" style="--stop:${stop}s;--toon:${i === 0 ? GROEI[1] : stop}s;--h:${(stop * GROEI_VH).toFixed(1)}vh">
        <div class="pg-wie">${i === 0 ? '<span class="eo-kroon pg-na">👑</span>' : ''}${avatarHTML(p)}<span class="pg-naam">${esc(p.naam)}</span>
          <span class="pg-pts pg-na">${p.score} punten</span>${n ? `<span class="eo-slok pg-na">🥂 <i>${n} ${n === 1 ? 'slok' : 'slokken'}</i> uitdelen</span>` : ''}</div>
        <div class="pg-blok"><b class="pg-na">${i + 1}</b></div></div>`;
    };
    return `<section class="scores eo pg${t >= GROEI[1] ? ' beslist' : ''}" style="--t:-${t.toFixed(2)}s">
      <p class="eo-kicker">De eindstand</p>
      <h1 class="eo-plek"><span class="pg-voor">Wie wint De Grote 2026 Show?</span></h1>
      <div class="pg-podium">${volg.map(blok).join('')}</div>
    </section>`;
  }
  function ranglijstHTML(list) {
    const n = list.length, kol = n > 10 ? 3 : n > 5 ? 2 : 1, rijen = Math.ceil(n / kol);
    return `<section class="scores eo er">
      <h1 class="eo-plek">🎆 De eindstand</h1>
      <div class="er-lijst k${kol}" style="grid-template-rows:repeat(${rijen}, auto);grid-template-columns:repeat(${kol}, minmax(0, 1fr))">
        ${list.map((p, i) => `<div class="score-row er-rij${i < 3 ? ' top' + (i + 1) : ''}" data-pid="${esc(p.id)}"><span class="rank">${['🥇', '🥈', '🥉'][i] || i + 1}</span>${avatarHTML(p)}<span class="nm">${esc(p.naam)}</span>${i < 3 && DRANK && ESLOK[i] ? `<span class="er-slok">🥂 ${ESLOK[i]}</span>` : ''}<span class="pts">${p.score}</span></div>`).join('')}
      </div>
    </section>`;
  }
  function eindOnthulHTML(list) {
    const e = state.eind || 0;
    if (e === -5) return telHTML();
    if (e < 0) return ZOEK && e > -4 ? zoekHTML(e) : bonusHTML(e);
    return e === 0 ? valHTML(list) : groeiHTML(list);
  }
  function podiumHTML(list, titel, sub, ronde) {
    if (!podiumStart) podiumStart = Date.now();
    const t = ((Date.now() - podiumStart) / 1000).toFixed(2);
    const plek = (i) => {
      const p = list[i];
      if (!p) return `<div class="pod p${i + 1} leeg"></div>`;
      return `<div class="pod p${i + 1} score-row-pod" data-pid="${esc(p.id)}">
        <div class="pod-wie">${i === 0 ? '<span class="pod-kroon">👑</span>' : ''}${avatarHTML(p)}
          <span class="pod-naam">${esc(p.naam)}</span><span class="pod-pts">${p.score} punten</span></div>
        <div class="pod-blok${slok[p.id] ? ' met' : ''}"><b>${i + 1}</b>${slok[p.id] ? `<span class="pod-slok">🥂 deelt <i>${slok[p.id]} ${slok[p.id] === 1 ? 'slok' : 'slokken'}</i> uit</span>` : ''}</div></div>`;
    };
    const slok = {}, nm = (id) => esc((players[id] || {}).naam || '?');
    if (ronde) (state.pod || []).forEach((x) => { slok[x.id] = x.n; });
    else if (DRANK) list.slice(0, 3).forEach((p, i) => { if (ESLOK[i]) slok[p.id] = ESLOK[i]; });
    const uit = ronde ? state.uit || [] : [];
    // Wie deelt wat uit: per winnaar een kaartje, met het plaatje van wie de slokken krijgt en het aantal groot erbij.
    const av = (id) => (players[id] ? avatarHTML({ ...players[id], id }) : '');
    const proost = !ronde || !(state.pod || []).length ? '' : `<div class="pod-uit">${uit.length
      ? [1, 0, 2].map((i) => (state.pod || [])[i]).filter((x) => x && uit.some((u) => u.van === x.id)).map((x) => `<div class="pu-kaart"><div class="pu-van">${av(x.id)}<span><b>${nm(x.id)}</b> deelt uit</span></div>
        <div class="pu-aan">${uit.filter((u) => u.van === x.id).map((u) => `<div class="pu-chip${u.schild ? ' schild' : ''}">${av(u.aan)}<span class="pu-naam">${nm(u.aan)}</span><i>🥂 ${u.n}</i>${u.schild ? '<em>🛡 terug</em>' : ''}</div>`).join('')}</div></div>`).join('')
      : '<span class="pu-wacht">🥂 De top 3 deelt uit op de telefoon…</span>'}</div>`;
    const rest = [];      // alleen het podium: plek 4 en lager noemen we niet meer
    return `<section class="scores eind${proost ? ' proost' : ''}" style="--t:-${t}s">
      <h1>${titel || '🎆 Eindstand'}</h1>${sub ? `<p class="pod-sub">${sub}</p>` : ''}
      <div class="podium">${plek(1)}${plek(0)}${plek(2)}</div>
      ${rest.length ? `<div class="pod-rest">${rest.map((p, i) => `<div class="score-row" data-pid="${esc(p.id)}">
        <span class="rank">${i + 4}</span>${avatarHTML(p)}<span class="nm">${esc(p.naam)}</span><span class="pts">${p.score}</span></div>`).join('')}</div>` : ''}
      ${proost}
    </section>`;
  }
  // De beste spelers van deze vraag als rijtjes: plek, plaatje, naam, wat ze deden en hun punten.
  function besteRijen(max, wat) {
    const res = state.results || {};
    return Object.keys(res).filter((p) => players[p] && res[p].plek && res[p].pts > 0).sort((a, b) => res[a].plek - res[b].plek).slice(0, max)
      .map((p, i) => `<div class="sc-rij${res[p].plek === 1 && res[p].pts ? ' raak' : ''}" style="--n:${i}">
        <b>${res[p].plek}</b>${avatarHTML(players[p], 'sm')}<span class="sc-naam">${esc(players[p].naam)}${bdg(res[p])}${res[p].mc ? '<i class="mc-half" title="koos uit vier antwoorden">½</i>' : ''}</span>${wat(res[p])}<u>+${res[p].pts}${res[p].bonus ? ' ⭐' : ''}</u></div>`).join('');
  }
  function top3HTML() { return ''; }
  // De stand na een ronde. Iedereen staat eerst op de plek van vóór de ronde en schuift dan
  // naar de nieuwe plek; de top 3 van de ronde draagt een medaille.
  // Indeling: de top 5 groot aan de linkerkant, de rest kleiner rechts onder elkaar (bij veel spelers in twee kolommen).
  const ST_H = 66, ST_TOP = 5;                 // hoogte van het veld in vh, aantal grote rijen
  function standZet(i, n) {
    const rest = Math.max(0, n - ST_TOP), gb = 1.2, hb = (ST_H - (ST_TOP - 1) * gb) / ST_TOP;
    if (i < ST_TOP) return `left:0;top:${(i * (hb + gb)).toFixed(2)}vh;width:${rest ? 45 : 100}%;height:${hb.toFixed(2)}vh;font-size:min(${(hb / 2.7).toFixed(2)}vh,${rest ? 2.2 : 3}vw)`;
    const kol = rest > 20 ? 3 : rest > 8 ? 2 : 1, rijen = Math.ceil(rest / kol), gs = .8;
    const hs = Math.min(7.4, (ST_H - (rijen - 1) * gs) / rijen), j = i - ST_TOP, x = Math.floor(j / rijen), y = j % rijen;
    const b = (52 - (kol - 1) * 1.5) / kol;
    return `left:${(48 + x * (b + 1.5)).toFixed(2)}%;top:${(y * (hs + gs)).toFixed(2)}vh;width:${b.toFixed(2)}%;height:${hs.toFixed(2)}vh;font-size:min(${(hs / 2.9).toFixed(2)}vh,${kol === 1 ? 1.7 : kol === 2 ? 1.3 : .95}vw)`;
  }
  const standKlas = (i) => 'stand-rij' + (i < ST_TOP ? ' groot' : '') + (i < 3 ? ' p' + (i + 1) : '');
  function standHTML() {
    const oud = ranglijst(players, state.basis), n = oud.length;
    if (!n) return '<section class="scores"><h1>🏆 De stand</h1><p class="hint">Nog geen spelers</p></section>';
    const medaille = {}; rondeLijst().slice(0, 3).forEach((p, i) => { if (p.score > 0) medaille[p.id] = ['🥇', '🥈', '🥉'][i]; });
    return `<section class="scores stand">
      <h1>🏆 De stand</h1>
      <div class="stand-veld${n > ST_TOP ? '' : ' alleen'}" style="height:${ST_H}vh">
        ${oud.map((p, i) => `<div class="${standKlas(i)}" data-id="${esc(p.id)}" style="${standZet(i, n)}">
          <b class="st-plek">${i + 1}</b><span class="st-av">${avatarHTML(p)}${medaille[p.id] ? `<i class="st-med">${medaille[p.id]}</i>` : ''}</span>
          <span class="st-naam">${esc(p.naam)}</span><em class="st-wissel"></em><u class="st-erbij"></u><span class="st-pts">${p.score}</span></div>`).join('')}
      </div>
      <p class="stand-uitleg"><b>+</b> verdiend deze ronde<i>−</i> uitgegeven aan inzetten</p>
    </section>`;
  }
  function standAnimatie() {
    const veld = $('.stand-veld'); if (!veld) return;
    const oud = ranglijst(players, state.basis), nieuw = ranglijst(players, state.scores), n = nieuw.length, b = state.basis || {};
    const wacht = 1400 + Math.min(1200, n * 70);
    setTimeout(() => {
      if (!veld.isConnected) return;
      veld.classList.add('schuif');
      // Soepel schuiven: elke rij krijgt meteen zijn eindplek en eindmaat, en wordt met een verschuiving en schaal
      // teruggezet naar waar hij stond. Daarna laten we alleen die verschuiving wegglijden; dat tekent de browser
      // zonder de hele pagina steeds opnieuw in te delen.
      const rijen = nieuw.map((p) => veld.querySelector(`.stand-rij[data-id="${CSS.escape(p.id)}"]`));
      const oudR = rijen.map((el) => el && el.getBoundingClientRect());
      const ronde = {}; rondeLijst().forEach((p) => { ronde[p.id] = p.score; });     // verdiend met de vragen van deze ronde
      nieuw.forEach((p, i) => {
        const el = rijen[i]; if (!el) return;
        const was = oud.findIndex((o) => o.id === p.id), erbij = p.score - (b[p.id] || 0), van = b[p.id] || 0;
        el.style.cssText = standZet(i, n) + ';transition:none';
        el.className = standKlas(i) + (was > i ? ' op' : was < i ? ' neer' : '');
        el.querySelector('.st-plek').textContent = i + 1;
        el.querySelector('.st-wissel').textContent = was > i ? `▲ ${was - i}` : was < i ? `▼ ${i - was}` : '';
        // Groen: verdiend deze ronde (hetzelfde getal als op het rondepodium). Roze: uitgegeven aan inzetten.
        const verdiend = ronde[p.id] || 0, uit = Math.max(0, verdiend - erbij);
        el.querySelector('.st-erbij').innerHTML = (verdiend > 0 ? `+${verdiend}` : '') + (uit > 0 ? ` <s>−${uit}</s>` : '');
        const pts = el.querySelector('.st-pts'), t0 = performance.now() + i * 45;
        let beurt = 0;      // de teller hoeft niet elk beeldje te verspringen; dat scheelt rekenwerk tijdens het schuiven
        const tel = (t) => { const f = Math.max(0, Math.min(1, (t - t0) / 1800)); if (beurt++ % 4 === 0 || f >= 1) pts.textContent = Math.round(van + (p.score - van) * (1 - Math.pow(1 - f, 3))); if (f < 1 && pts.isConnected) requestAnimationFrame(tel); };
        requestAnimationFrame(tel);
        setTimeout(() => { if (pts.isConnected) pts.textContent = p.score; }, 2000 + i * 45);   // ook als het scherm niet in beeld is
      });
      rijen.forEach((el, i) => {
        if (!el || !oudR[i]) return;
        const nu = el.getBoundingClientRect(), s = nu.height ? oudR[i].height / nu.height : 1;
        el.style.transformOrigin = '0 0';
        el.style.transform = `translate3d(${(oudR[i].left - nu.left).toFixed(1)}px, ${(oudR[i].top - nu.top).toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
      });
      veld.getBoundingClientRect();          // de beginstand vastleggen voordat het glijden begint
      requestAnimationFrame(() => requestAnimationFrame(() => rijen.forEach((el, i) => {
        if (!el) return;
        el.style.transition = `transform 1.5s cubic-bezier(.4, 0, .15, 1) ${i * 40}ms, box-shadow .8s, background .8s`;   // van boven naar beneden, niet alles tegelijk
        el.style.transform = 'translate3d(0, 0, 0) scale(1)';
      })));
    }, wacht);
  }
  function scoreHTML(title) {
    const list = ranglijst(players, state.scores);
    const res = state.results || {};
    if (state.phase === 'end' && list.length) return (state.eind == null ? 4 : state.eind) < 4 ? eindOnthulHTML(list) : ranglijstHTML(list);
    podiumStart = 0;
    return `<section class="scores">
      <h1>${title}</h1>
      <div class="score-list ${list.length > 8 ? 'two' : ''}" style="--rijen:${Math.max(4, Math.min(8, list.length))}">
        ${list.map((p, i) => `<div class="score-row ${i < 3 ? 'top' + (i + 1) : ''}" data-pid="${esc(p.id)}">
          <span class="rank">${i + 1}</span>${avatarHTML(p)}
          <span class="nm">${esc(p.naam)}</span>
          ${res[p.id] && res[p.id].pts ? `<span class="delta">+${res[p.id].pts}</span>` : ''}
          <span class="pts">${p.score}</span></div>`).join('') || '<p class="hint">Nog geen spelers</p>'}
      </div>
      <p class="hint">Tik op een speler om punten te geven of af te pakken</p>
    </section>`;
  }

  // Titelkaart waarmee een ronde binnenkomt: de titel schuift het beeld in en
  // wordt daarna in omlijnde kopieën naar boven en beneden uit elkaar getrokken.
  const RONDE1 = { kicker: 'Ronde 1 · De tijdlijn van 2026', titel: 'Op een rij!' };
  const RONDE2 = { kicker: 'Ronde 2 · Steeds scherper', titel: 'Wazig!' };
  const RONDE3 = { kicker: 'Ronde 3 · Wie schat het best?', titel: 'Dichtst erbij!' };
  const RONDE_G = { kicker: 'Ronde 3 · Welk geluid is dit?', titel: 'Oren open!' };
  const RONDE_E = { kicker: 'Ronde 4 · Wat wordt hier bedoeld?', titel: 'Emoji Decode' };
  const RONDE4 = { kicker: 'Ronde 5 · Van wie is deze?', titel: 'Spotify Wrapped' };
  const RONDE5 = { kicker: 'Ronde 6 · Zet ze op de goede plek', titel: 'De Top 10' };
  const rondeInfo = () => (isL() ? RONDE5 : isP() ? RONDE4 : isS() ? RONDE3 : isG() ? RONDE_G : isE() ? RONDE_E : isW() ? RONDE2 : RONDE1);
  // Uitleg na de lobby: hoe de punten, de winkel en de drie items werken.
  const ITEMS = () => [['x2', '×2', 'Verdubbelaar', `De hele ronde: goed telt dubbel, een misser kost ${BOETE} punten.`],
    ['hint', '💡', 'Hint', `Hulp bij één vraag. Jij kiest welke. Hooguit ${MAXHINT} per ronde, bewaren mag.`]]
    .concat([['mc', '🔠', 'Multiple choice', 'Bij Wazig! en Spotify Wrapped: de hele ronde kies je uit vier antwoorden in plaats van zelf te typen.']])
    .concat(DRANK ? [['schild', '🛡', 'Schild', 'Houdt de slokken tegen die je na die ronde krijgt.']] : []);
  function uitlegHTML() {
    if (!WINKEL) {
      const rondes = [RONDE1.titel, WZ.length && RONDE2.titel, GL.length && RONDE_G.titel, EM.length && RONDE_E.titel, WR.length && RONDE4.titel, TP.length && RONDE5.titel].filter(Boolean);
      const telw = ['', 'Eén ronde', 'Twee rondes', 'Drie rondes', 'Vier rondes', 'Vijf rondes', 'Zes rondes', 'Zeven rondes'][rondes.length] || rondes.length + ' rondes';
      const prijzen = BSTAP.filter((k) => BONUS[k] > 0), slok = (n) => `<i>${n} ${n === 1 ? 'slok' : 'slokken'}</i>`, med = ['🥇', '🥈', '🥉'];
      return `<section class="uitleg u2">
      <p class="kicker">Voor we beginnen</p>
      <h1>Zo werkt het</h1>
      <div class="u2-rij">
        <div class="ul-stap u2-k"><h2>🎬 ${telw}</h2>
          <ol class="u2-rondes">${rondes.map((t, i) => `<li><b>${i + 1}</b>${esc(t)}</li>`).join('')}</ol>
          <p class="u2-voet">Antwoord op je telefoon. Goed én snel levert de meeste punten op.</p></div>
        ${DRANK ? `<div class="ul-stap u2-k"><h2>🥂 Ook een drankspel</h2>
          <p class="u2-sub">Na elke ronde deelt de top 3 uit:</p>
          <ul class="u2-lijst">${SLOK.slice(0, 3).map((n, i) => `<li><span>${med[i]}</span><div>Nummer ${i + 1}: ${slok(n)}</div></li>`).join('')}</ul>
          <p class="u2-voet">Aan het eind van de show: ${ESLOK.slice(0, 3).join(', ').replace(/, ([^,]*)$/, ' en $1')} slokken.</p></div>` : ''}
        ${prijzen.length ? `<div class="ul-stap u2-k"><h2>🏆 ${prijzen.length === 1 ? 'Eén prijs' : ['', '', 'Twee', 'Drie'][prijzen.length] + ' prijzen'} aan het eind</h2>
          <p class="u2-sub">Elk goed voor <i>+${BONUS[prijzen[0]]} punten</i>:</p>
          <ul class="u2-lijst pr">${prijzen.map((k) => `<li><span>${BINFO[k][0]}</span><div><b>${BINFO[k][1]}</b><small>${BINFO[k][2]}</small></div></li>`).join('')}</ul>
          <p class="u2-voet">Je kunt dus tot het laatst nog stijgen.</p></div>` : ''}
      </div>
    </section>`;
    }
    return `<section class="uitleg">
      <p class="kicker">Voor we beginnen</p>
      <h1>Zo werkt het</h1>
      <div class="ul-stappen${WINKEL ? '' : ' kort'}">
        <div class="ul-stap"><b>1</b><h2>${['Eén', 'Twee', 'Drie', 'Vier', 'Vijf'][2 + (WR.length ? 1 : 0) + (TP.length ? 1 : 0)]} rondes</h2><p>Antwoord op je telefoon. Goed en snel levert punten op. Iedereen begint op 0.</p></div>
${WINKEL ? `        <div class="ul-stap"><b>2</b><h2>🛒 De winkel</h2><p>Vanaf ronde 2 gaat vóór elke ronde de winkel open. Je betaalt met je punten.</p></div>
        <div class="ul-stap"><b>3</b><h2>Je plek bepaalt de prijs</h2><p><i class="g2">Winnaars</i> dubbele prijs<br><i class="g1">Middenmoot</i> gewone prijs<br><i class="g0">Losers</i> halve prijs, eerste hint gratis${DRANK ? ', geen schild' : ''}<br>⭐ De allerlaatste: verdubbelaar gratis</p></div>` : DRANK ? `        <div class="ul-stap"><b>2</b><h2>🥂 Slokken</h2><p>Na elke ronde deelt de top 3 slokken uit: ${SLOK.join(', ').replace(/, ([^,]*)$/, ' en $1')}.</p></div>` : ''}
      </div>
      ${WINKEL ? `<div class="ul-items">${ITEMS().map(([k, ic, naam, tekst]) => `<div class="ul-item"><span class="ul-ic${k === 'hint' ? ' h' : ''}">${ic}</span>
        <div><h3>${naam}<small>${PRIJS[k]} punten${k === 'x2' ? ' per vraag' : ''}</small></h3><p>${tekst}</p></div></div>`).join('')}</div>` : ''}
      ${DRANK && WINKEL ? `<p class="ul-drank">🥂 Na elke ronde deelt de top 3 slokken uit: ${SLOK.join(', ').replace(/, ([^,]*)$/, ' en $1')}.</p>` : ''}
    </section>`;
  }
  // De winkel op de tv: wie zit in welke groep, wat kost het, en wat is er al gekocht.
  // Rekenvoorbeeld bij de winkel: wat houd je over aan een verdubbelaar bij zoveel goed?
  // Gerekend met ongeveer 100 punten per goed antwoord, min de prijs en min de boete per misser.
  const voorbeeldN = (n) => [...new Set([1, .8, .6, .5, .4].map((f) => Math.round(n * f)))].filter((x) => x > 0);
  const x2Netto = (goed, n, prijs) => goed * 100 - (n - goed) * BOETE - prijs;
  function winkelTvHTML(R) {
    const k = state.koop || {}, ids = Object.keys(k), tel = (f) => ids.reduce((s, p) => s + f(k[p]), 0);
    const nx = tel((v) => (v.x2 ? 1 : 0)), nh = tel((v) => v.hk || 0), ns = tel((v) => (v.schild ? 1 : 0));
    const r = ranglijst(players, state.scores), n = total(), woord = isS() ? 'raak' : 'goed';
    const kaart = (g) => {
      const wie = r.filter((p) => groepVan(p.id) === g), pr = prijsIn(g, 'x2'), kost = pr;
      let vanaf = 0;
      for (let a = 1; a <= n && !vanaf; a++) if (x2Netto(a, n, kost) > 0) vanaf = a;
      const cel = voorbeeldN(n).map((a) => { const v = x2Netto(a, n, kost); return `<span><small>${a} ${woord}</small><b class="${v < 0 ? 'min' : v > 0 ? 'plus' : ''}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}</b></span>`; }).join('');
      return `<div class="wk-tv-g g${g}">
          <div class="wk-tv-kop"><h2>${GROEP[g]}</h2><span>${g === 0 ? 'halve prijs' : g === 2 ? 'dubbele prijs' : 'gewone prijs'}</span></div>
          <div class="wk-tv-x2">
            <div class="wk-tv-x2k"><i>×2</i><span>Verdubbelaar</span><b>${pr}</b></div>
            <p>${vanaf ? `Winst vanaf <b>${vanaf} ${woord}</b> van de ${n}` : 'Levert hier niets op'}</p>
            <div class="wk-tv-som">${cel}</div>
          </div>
          <div class="wk-tv-klein"><span><i class="h">💡</i>Hint<b>${g === 0 ? '<s>1e gratis</s>' : prijsIn(g, 'hint')}</b></span>${DRANK ? `<span class="${g === 0 ? 'nee' : ''}"><i>🛡</i>Schild<b>${g === 0 ? 'niet' : prijsIn(g, 'schild')}</b></span>` : ''}${isT() ? `<span><i class="mc">🔠</i>Multiple choice<b>${prijsIn(g, 'mc')}</b></span>` : ''}</div>
          ${g === 0 && state.last ? '<p class="wk-tv-last">⭐ Allerlaatste: verdubbelaar gratis</p>' : ''}
          <div class="wk-tv-wie">${wie.map((p) => `<span class="${k[p.id] ? 'kocht' : ''}">${avatarHTML(p, 'sm')}${isLaatste(p.id) ? '⭐ ' : ''}${esc(p.naam)}</span>`).join('') || '<em>niemand</em>'}</div></div>`;
    };
    return `<section class="wk-tv">
      <p class="kicker">Voor ${esc(R.kicker.split(' · ')[0])} · ${esc(R.titel)}</p>
      <h1>🛒 De winkel is open</h1>
      <div class="wk-tv-groepen">${[2, 1, 0].map(kaart).join('')}</div>
      <p class="wk-tv-tel">📱 Koop op je telefoon<span>Gekocht: <b>${nx}</b> ${nx === 1 ? 'verdubbelaar' : 'verdubbelaars'} · <b>${nh}</b> ${nh === 1 ? 'hint' : 'hints'}${DRANK ? ` · <b>${ns}</b> ${ns === 1 ? 'schild' : 'schilden'}` : ''}${isT() ? ` · <b>${tel((v) => (v.mc ? 1 : 0))}</b> multiple choice` : ''}</span></p>
      <p class="wk-tv-noot">De groene en roze getallen: zoveel punten win of verlies je met een verdubbelaar. Gerekend met 100 punten per goed antwoord; ${isS() ? 'zit je bij de verste helft, dan' : 'elk fout antwoord'} kost ${BOETE}.</p>
    </section>`;
  }
  function titelkaart(kicker, titel) {
    const t = esc(titel);
    const echo = [-4, -3, -2, -1, 1, 2, 3, 4].map((i) =>
      `<span class="tk-echo" style="--i:${i};--o:${(1 - Math.abs(i) * 0.2).toFixed(2)}" aria-hidden="true">${t}</span>`).join('');
    const stralen = [[6, 24], [22, 14], [38, 6], [62, -6], [78, -14], [94, -24]].map(([x, r], i) =>
      `<i style="--x:${x}%;--r:${r}deg;--d:${i * 0.4}s"></i>`).join('');
    return `<section class="tk">
      <div class="tk-beams">${stralen}</div>
      ${zweefAan() ? '<div class="zweef" id="zweef"></div>' : ''}
      <p class="tk-kicker"><b>${esc(kicker.split(" · ")[0])}</b><span>${esc(kicker.split(" · ")[1] || "")}</span></p>
      <h1 class="tk-stack">${echo}<span class="tk-main">${t}</span></h1>
    </section>`;
  }

  // Hoe wazig is de foto nu? Helemaal wazig aan het begin, daarna snel helderder: halverwege
  // zie je al vormen, na 15 seconden (wazigScherp in config.js) is hij helemaal scherp.
  function wazigheid() {
    if (state.phase !== 'question') return 0;
    const p = (Date.now() - state.start) / (Math.min(S.wazigScherp || 15, state.dur * .85) * 1000);
    return Math.pow(Math.max(0, 1 - p), 2.4) * 6.5;      // in vmin
  }
  function schatHTML() {
    const s = state.s || {}, rev = state.phase === 'reveal', res = state.results || {}, src = fotos[s.id];
    const rij = Object.keys(res).filter((p) => players[p]).sort((a, b) => res[a].plek - res[b].plek);
    return `<section class="sc">
      <p class="kicker">Vraag ${state.q} van ${total()}${inzetHTML()}</p>
      <h1 class="rij-vraag">${esc(s.vraag || '')}</h1>
      ${rev ? `<div class="sc-uit">
        <div class="sc-antwoord">${src ? `<img class="sc-foto klein" src="${src}" alt="">` : ''}<p class="wz-label">Het antwoord</p><p class="sc-getal">${getal(state.antwoord)}</p><p class="sc-eenheid">${esc(s.eenheid || '')}</p></div>
        <div class="sc-lijst groot${rij.length > 8 ? ' veel' : ''}" style="--rijen:${Math.max(4, rij.length > 8 ? Math.ceil(rij.length / 2) : rij.length)};--kolom:${Math.ceil(rij.length / 2)}">${rij.map((p, i) => `<div class="sc-rij${res[p].raak ? ' precies' : ''}${res[p].x2 ? ' x2' : ''}" style="--n:${i}">
          <b>${res[p].plek}</b>${avatarHTML(players[p], 'sm')}<span class="sc-naam">${esc(players[p].naam)}${res[p].hint ? ' <s class="bdg h">hint</s>' : ''}</span>
          <i>${getal(res[p].getal)}</i><em>${res[p].raak ? '🎯 precies!' : getal(res[p].naast) + ' ernaast'}</em><u>${res[p].mis ? `<small class="mis">−${res[p].boete || 0}</small>` : res[p].x2 ? '<small>×2</small>' : ''}+${res[p].pts}</u></div>`).join('')
    || '<p class="hint">Niemand heeft iets ingestuurd.</p>'}</div>
      </div>${top3HTML()}`
    : `<div class="sc-wacht${src ? ' met-foto' : ''}">${src ? `<img class="sc-foto" src="${src}" alt="">` : '<p class="sc-vraagteken">?</p>'}<p class="sc-eenheid">Antwoord in ${esc(s.eenheid || '')}</p>
        <p class="wz-typ">⌨️ Typ je schatting op je telefoon</p>
        <p class="wz-uitleg">Eén kans. Wie er het dichtst bij zit, krijgt de meeste punten.</p></div>
      <div class="status"><div id="timer" class="timer"></div><div class="answered"><b id="acount"></b><div id="alist" class="alist"></div></div></div>`}
    </section>`;
  }

  function wazigHTML() {
    const w = state.w || {}, src = fotos[w.id], rev = state.phase === 'reveal';
    const res = state.results || {};
    const fout = Object.keys(res).filter((p) => !res[p].ok && players[p] && res[p].plek > 5);
    const beste = rev ? besteRijen(3, () => '') : '';      // alleen de snelste drie, groot: achter in de kamer nog te lezen
    return `<section class="wz${rev ? ' rev' : ''}">
      <p class="kicker">${isG() ? 'Geluid' : isE() ? 'Emoji' : 'Foto'} ${state.q} van ${total()}${inzetHTML()}</p>
      <h1 class="rij-vraag">${esc(w.vraag || '')}</h1>
      <div class="wz-midden">
        <div class="wz-foto${isEG() ? ' em' : ''}">${isEG() ? `${isG() ? `<canvas class="gl-golf" id="gl-golf"></canvas>${Geluid.heeft((WL()[state.q - 1] || {}).gid) ? `<p class="gl-tip">${rev ? 'S = nog een keer afspelen' : 'Het geluid herhaalt zich · S = opnieuw vanaf het begin'}</p>` : `<p class="gl-tip mis">Geluid niet geladen. Druk op D en kies ${esc((WL()[state.q - 1] || {}).gid || '')}.mp3</p>`}` : `<p class="em-groot">${esc(w.emoji || '')}</p>`}${w.cat ? `<p class="em-cat" id="em-cat"${rev || (state.deadline - Date.now()) / 1000 <= ECAT ? '' : ' hidden'}>💡 ${esc(w.cat)}</p>` : ''}` : src ? `<img id="wz-img" src="${src}" alt="" style="filter:blur(${wazigheid().toFixed(2)}vmin)">`
    : `<p class="hint">Foto niet geladen.<br>Druk op D en kies ${esc(w.id || '')}.jpg</p>`}</div>
        <div class="wz-zij">${rev ? `${isEG() && (fotos[(WL()[state.q - 1] || {}).foto] || (WL()[state.q - 1] || {}).beeld) ? `<img class="em-beeld" src="${esc(fotos[WL()[state.q - 1].foto] || WL()[state.q - 1].beeld)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<p class="wz-label">Het antwoord</p><p class="wz-antwoord">${esc(state.antwoord || '')}</p>
          ${beste ? `<div class="sc-lijst smal top3">${beste}</div>` : ''}
          ${fout.length ? `<p class="wz-label">Ook geprobeerd</p><div class="wz-fout">${fout.map((p) => `<span>${avatarHTML(players[p], 'sm')}<i>${esc(res[p].tekst)}</i></span>`).join('')}</div>` : ''}`
    : `<p class="wz-typ">⌨️ Typ je antwoord op je telefoon</p>
          <p class="wz-uitleg">Eén kans. Hoe eerder goed, hoe meer punten.</p>
          ${w.bonus ? `<p class="wz-bonus">⭐ ${esc(w.bonus)}: +${w.bonusPts}</p>` : ''}`}</div>
      </div>
      ${rev ? '<div id="result" class="result"></div>' + top3HTML()
    : '<div class="status"><div id="timer" class="timer"></div><div class="answered"><b id="acount"></b><div id="alist" class="alist"></div></div></div>'}
    </section>`;
  }

  // Afdekvakjes op de afbeelding, in procenten (links, boven, breedte, hoogte), in de volgorde waarin ze opengaan:
  // minuten, topartiest met de foto, topnummer, daarna artiest 2 tot en met 5.
  const wrRij = (i) => 59.1 + i * 2.92;
  const WR_DEK = [[[6, 80.2, 40, 6.2]], [[6, wrRij(0), 42, 3.4], [15, 5.5, 70, 39.4]], [[51, wrRij(0), 43, 3.4]],
    [[6, wrRij(1), 42, 3.4]], [[6, wrRij(2), 42, 3.4]], [[6, wrRij(3), 42, 3.4]], [[6, wrRij(4), 42, 3.4]],
    [[51, wrRij(1), 43, 3.4]], [[51, wrRij(2), 43, 3.4]], [[51, wrRij(3), 43, 3.4]], [[51, wrRij(4), 43, 3.4]], [[51, 80.2, 44, 9.2]]];   // daarna topnummer 2 tot 5 en het topgenre
  const WR_REST = [];
  function topHTML() {
    const rev = state.phase === 'reveal', tp = state.top || {}, open = rev ? tp.open || 0 : 0, klaar = rev && open >= 10;
    const hf = state.w && state.w.helften, plekNaam = (p) => (hf ? `${hf[p > 5 ? 1 : 0]}, plek ${p > 5 ? p - 5 : p}` : `Plek ${p}`);
    const rij = (r) => {
      const x = rev && r > 10 - open ? tp.lijst[r - 1] : null, n = x ? tp.tel[r - 1] : 0, m = x && tp.bij ? tp.bij[r - 1] : 0;
      return `<div class="tp-rij${x ? ' open' : ''}${x && r === 11 - open && !klaar ? ' nieuw' : ''}"><b>${hf && r > 5 ? r - 5 : r}</b>${x && x.h ? `<img class="tp-hoes${state.w && state.w.hoes === 2 ? ' breed' : ''}" src="${esc(x.h)}" alt="" onerror="this.remove()">` : x || !(state.w && state.w.hoes) ? '' : `<i class="tp-hoes leeg${state.w.hoes === 2 ? ' breed' : ''}">?</i>`}${x ? `<span><strong>${esc(x.t)}</strong><i>${esc(x.a)}</i><i class="tp-n">${n ? `${n}× precies goed` : 'niemand precies goed'}${m ? ` · ${m}× andere plek` : ''}</i></span>` : '<span class="tp-leeg"></span>'}</div>`;
    };
    const rijen = Array.from({ length: 10 }, (_, i) => rij(i + 1));
    const beste = klaar ? besteRijen(5, (r) => `<em>${r.n} precies</em>`) : '';
    return `<section class="wz tp${rev ? ' rev' : ''}${state.w && /^(namen|steden)$/.test(state.w.soort) ? ' namen' : ''}">
      <p class="kicker">${TP.length > 1 ? `Lijst ${state.q} van ${total()}` : 'De Top 10'}${klaar ? inzetHTML() : ''}</p>
      <h1 class="rij-vraag">${esc((state.w && state.w.vraag) || '')}</h1>
      ${rev ? '' : `<div class="tp-uitleg">
        <p class="tp-doe">📱 ${hf ? `Vul op je telefoon de top 5 ${esc(hf[0].toLowerCase())} en de top 5 ${esc(hf[1].toLowerCase())} in` : 'Vul op je telefoon jouw top 10 in, van 1 tot en met 10'}</p>
        <div class="tp-kaarten">
          <div class="tp-kaart k1"><span>🎯</span><b>${TPUNT[0]}</b><i>punten</i><p>Precies op de goede plek</p></div>
          <div class="tp-kaart k2"><span>↔️</span><b>${TPUNT[1]}</b><i>punten</i><p>Eén plek ernaast</p></div>
          <div class="tp-kaart k3"><span>📋</span><b>${TPUNT[2]}</b><i>punten</i><p>${hf ? 'Wel in de lijst' : 'Wel in de top 10'}, andere plek</p></div>
        </div>
        <p class="tp-straks">Straks onthullen we de lijst, van onder naar boven</p>
      </div>`}
      <div class="wz-midden"${rev ? '' : ' hidden'}>
        <div class="tp-lijst"><div class="tp-kolom${hf ? ' kop' : ''}">${hf ? `<p class="tp-kop">${esc(hf[0])}</p>` : ''}${rijen.slice(0, 5).join('')}</div><div class="tp-kolom${hf ? ' kop' : ''}">${hf ? `<p class="tp-kop">${esc(hf[1])}</p>` : ''}${rijen.slice(5).join('')}</div></div>
        <div class="wz-zij">${klaar ? `<p class="wz-label">De meeste punten</p>${beste ? `<div class="sc-lijst smal">${beste}</div>` : '<p class="wz-uitleg">Niemand had er één in de lijst</p>'}${tp.bron ? `<p class="tp-bron">Bron: ${esc(tp.bron)}</p>` : ''}`
    : rev ? `<p class="wz-typ">🥁 ${plekNaam(Math.max(1, 10 - open))}…</p><p class="wz-uitleg">${hf ? `Eerst de ${esc(hf[1].toLowerCase())}, dan de ${esc(hf[0].toLowerCase())}` : 'Van plek 10 naar plek 1'}</p>`
      : `<p class="wz-typ">🔟 Zet ze op de goede plek</p>
          <p class="wz-uitleg">Precies goed: <b>${TPUNT[0]}</b> punten</p>
          <p class="wz-uitleg">Eén plek ernaast: <b>${TPUNT[1]}</b> punten</p>
          <p class="wz-uitleg">${hf ? 'Wel in de lijst' : 'Wel in de top 10'}, andere plek: <b>${TPUNT[2]}</b> punten</p>`}</div>
      </div>
      ${rev ? '' : '<div class="status"><div id="timer" class="timer"></div><div class="answered"><b id="acount"></b><div id="alist" class="alist"></div></div></div>'}
    </section>`;
  }
  function wrapHTML() {
    const w = WR[state.q - 1] || { naam: '?', artiesten: [] }, rev = state.phase === 'reveal', res = state.results || {};
    const src = w.beeld && fotos[w.beeld];
    const regels = wrapRegels(w), open = wrapOpen(src ? (WRG[w.beeld] || WR_DEK).length : regels.length);
    // De afbeelding van Spotify heeft altijd dezelfde indeling: de vakjes dekken de gegevens af en verdwijnen één voor één.
    const kaart = src ? `<div class="wr-beeld" id="wr-kaart"><div class="wr-plaat"><img src="${src}" alt="">${(WRG[w.beeld] || WR_DEK).map((vakken, i) => vakken.map(([x, y, b, hh]) =>
      `<i class="wr-dek${i < open ? ' open' : ''}" data-stap="${i}" style="left:${x}%;top:${y > 50 && !WRG[w.beeld] ? y + (WRDY[w.beeld] || 0) : y}%;width:${b}%;height:${hh}%"></i>`).join('')).join('')}${WR_REST.map(([x, y, b, hh]) =>
      `<i class="wr-dek${rev ? ' open' : ''}" data-stap="99" style="left:${x}%;top:${y}%;width:${b}%;height:${hh}%"></i>`).join('')}</div></div>`
      : `<div class="wr-kaart" id="wr-kaart">${regels.map(([ic, kop, tekst], i) => `<div class="wr-regel${i === 0 ? ' groot' : ''}${i < open ? ' open' : ''}" data-stap="${i}" style="--n:${i}">
          <span class="wr-ic">${ic}</span><span class="wr-kop">${esc(kop)}</span><b>${esc(tekst)}</b><i class="wr-dicht">?</i></div>`).join('')}</div>`;
    // Tijdens de vraag: één liggende kaart over de hele breedte, opgebouwd uit twee uitsneden van hetzelfde plaatje.
    // Links de foto van de topartiest met de achtergrond, rechts de lijstjes, de minuten en het genre, zo groot mogelijk.
    // De vakjes liggen er net zo overheen en gaan in dezelfde volgorde open. Bij de uitslag komt het hele staande plaatje.
    let zoom = '';
    if (src && !rev) {
      const eigen = !!WRG[w.beeld], dek = (WRG[w.beeld] || WR_DEK).map((vakken) => vakken.map(([x, y, b, hh]) => [x, y > 50 && !eigen ? y + (WRDY[w.beeld] || 0) : y, b, hh]));
      const deks = dek.map((vakken, i) => vakken.map(([x, y, b, k]) => `<i class="wr-dek${i < open ? ' open' : ''}" data-stap="${i}" style="left:${x}%;top:${y}%;width:${b}%;height:${k}%"></i>`).join('')).join('');
      const lst = dek[dek.length - 1][0];      // het vak van het topgenre: dat kan twee regels hoog zijn
      const y0 = dek[1][0][1] - 4.8, y1 = Math.max(dek[0][0][1] + dek[0][0][3] + 1.6, Math.min(92, lst[1] + lst[3] + .4));
      const raam = (x, y, b, hh, kl) => { const ar = (9 * b) / (16 * hh); return [ar, `<div class="wr-raam ${kl}" style="aspect-ratio:${ar.toFixed(4)}"><div class="wr-raam-in" style="width:${(10000 / b).toFixed(2)}%;left:${(-x / b * 100).toFixed(2)}%;top:${(-y / hh * 100).toFixed(2)}%"><img src="${src}" alt="">${deks}</div></div>`]; };
      // De andere soort kaart (vijf topnummers met hoesjes, tien vakjes): links plek 1 en 2, rechts plek 3 tot en met 5.
      const rij = (r) => dek[(5 - r) * 2][0];
      const [a1, foto] = dek.length === 10 ? raam(4, rij(1)[1], 92, rij(2)[1] + rij(2)[3] - rij(1)[1], 'tekst') : raam(10, 2, 80, 46, 'foto');
      const [a2, tekst] = dek.length === 10 ? raam(4, rij(3)[1], 92, rij(5)[1] + rij(5)[3] - rij(3)[1], 'tekst') : raam(4, y0, 92, y1 - y0, 'tekst');
      zoom = `${dek.length === 10 ? '<p class="wz-label">De vijf topnummers van deze persoon</p>' : ''}<div class="wr-breed" id="wr-kaart" style="height:min(58vh, ${(92 / (a1 + a2)).toFixed(2)}vw)">${foto}${tekst}</div>
        <p class="wr-onder">⌨️ <b>Typ de naam op je telefoon</b> · Eén kans, hoe eerder hoe meer punten · Is hij van jou? Hou je gezicht in de plooi</p>`;
    }
    const eig = Object.keys(res).filter((p) => res[p].eigen && players[p]);
    const fout = Object.keys(res).filter((p) => !res[p].ok && !res[p].eigen && players[p] && res[p].plek > 5);
    const beste = rev ? besteRijen(3, () => '') : '';      // alleen de snelste drie, groot: achter in de kamer nog te lezen
    return `<section class="wz wr${rev ? ' rev' : ''}${zoom ? ' metzoom' : ''}">
      <p class="kicker">Wrapped ${state.q} van ${total()}${inzetHTML()}</p>
      <h1 class="rij-vraag">Van wie is deze Wrapped?</h1>
      ${zoom ? `<div class="wr-breed-doos">${zoom}</div>` : ''}
      <div class="wz-midden"${zoom ? ' hidden' : ''}>
        ${zoom ? '' : kaart}
        <div class="wz-zij">${rev ? `<p class="wz-label">Deze Wrapped is van</p><p class="wz-antwoord">${esc(state.antwoord || '')}</p>
          ${eig.map((p) => `<p class="wr-eigen">${avatarHTML(players[p], 'sm')} ${res[p].mis} van ${res[p].van} wisten het niet: <b>+${res[p].pts}</b></p>`).join('')}
          ${beste ? `<div class="sc-lijst smal top3">${beste}</div>` : ''}
          ${fout.length ? `<p class="wz-label">Ook geprobeerd</p><div class="wz-fout">${fout.map((p) => `<span>${avatarHTML(players[p], 'sm')}<i>${esc(res[p].tekst)}</i></span>`).join('')}</div>` : ''}`
    : `<p class="wz-typ">⌨️ Typ de naam op je telefoon</p>
          <p class="wz-uitleg">Eén kans. Hoe eerder goed, hoe meer punten.</p>
          <p class="wz-uitleg">Is hij van jou? Hou je gezicht in de plooi: jij krijgt punten voor iedereen die het niet raadt.</p>`}</div>
      </div>
      ${rev ? '<div id="result" class="result"></div>'
    : '<div class="status"><div id="timer" class="timer"></div><div class="answered"><b id="acount"></b><div id="alist" class="alist"></div></div></div>'}
    </section>`;
  }

  function skeleton() {
    const cur = state.current && EV[state.current];
    if (state.phase === 'welkom' || state.titelscherm) {
      return `<section class="welkom-scherm">
        ${zweefAan() ? '<div class="zweef" id="zweef"></div>' : ''}
        <p class="welkom">Welkom bij</p>
        <div class="logo-adem"><h1 class="logo">${esc(S.titel)}</h1></div>
      </section>`;
    }
    if (state.phase === 'rondeuit' && !state.showScores && state.stand) return standHTML();
    if (state.phase === 'rondeuit' && !state.showScores) {
      const R = rondeInfo(), lijst = rondeLijst().slice(0, 5);
      return lijst.length ? podiumHTML(lijst, `🏅 Winnaars van ${esc(R.titel)}`, 'De top 3 van deze ronde', true)
        : '<section class="scores"><h1>🏅 Ronde klaar</h1><p class="hint">Nog geen spelers</p></section>';
    }
    if (state.phase === 'end') return scoreHTML('🎆 Eindstand');
    if (state.showScores) return scoreHTML('🏆 Scorebord');
    if (state.phase === 'lobby') {
      return `<section class="lobby">
        <div class="lobby-left">
          <p class="welkom">Welkom bij</p>
          <div class="logo-adem"><h1 class="logo">${esc(S.titel)}</h1></div>
          ${S.gif ? `<img class="lobby-gif" src="${esc(S.gif)}" alt="">` : ''}
        </div>
        <div class="lobby-right">
          <h2><span id="count">0</span> <span id="count-l">spelers</span> binnen</h2>
          <div class="players" id="players"></div>
        </div>
      </section>`;
    }
    const RONDE = rondeInfo();
    if (state.phase === 'uitleg') return uitlegHTML();
    if (state.phase === 'winkel') return winkelTvHTML(RONDE);
    if (state.phase === 'titel') return titelkaart(RONDE.kicker, RONDE.titel);
    if (state.phase === 'intro') {
      return `<section class="intro">
        <p class="kicker">${esc(RONDE.kicker)}</p>
        <h1 class="logo">${esc(RONDE.titel)}</h1>
        <ol class="rules">
          <li>Je krijgt ${RIJEN} keer vier nieuwsfeiten uit 2026 te zien.</li>
          <li>Zet ze op je telefoon op volgorde: bovenaan wat het eerst gebeurde, onderaan het meest recente.</li>
          <li>Elke kaart op de goede plek is ${Math.round(S.punten / PER_RIJ)} punten. Alles goed? Dan krijg je tot ${S.snelheidsbonus} extra voor snelheid.</li>
        </ol>
      </section>`;
    }
    if (state.phase === 'aftel') return '<section class="aftel" id="aftel"><i class="af-stralen"></i><div class="af-stap" id="af-stap"></div></section>';
    if (isS()) return schatHTML();
    if (isL()) return topHTML();
    if (isP()) return wrapHTML();
    if (isW()) return wazigHTML();
    const isReveal = state.phase === 'reveal';
    const kaart = (id, i) => {
      const e = EV[id];
      const src = fotos[id];
      // met foto: tijdens de vraag is de kaart de uitsnede zelf (foto, bron en kop)
      if (src && !isReveal) {
        return `<div class="rij-kol"><p class="rij-kop"><span>${e.emoji}</span> ${esc(e.kort || e.titel)}</p><div class="rij-kaart knip" style="--n:${i}"><img src="${src}" alt="${esc(e.titel)}"></div></div>`;
      }
      if (isReveal) {
        return `<div class="zo" style="--n:${i}">
          <p class="zo-maand"><span>${i + 1}</span>${datum(e)}</p>
          <div class="zo-beeld">${src ? `<img src="${src}" alt="">` : `<span class="zo-groot">${e.emoji}</span>`}${src ? `<span class="zo-emo">${e.emoji}</span>` : ''}</div>
          <p class="zo-tekst">${e.bron ? `<em>${esc(e.bron)}</em>` : ''}<b>${esc(e.titel)}</b></p>
        </div>`;
      }
      return `<div class="rij-kaart" style="--n:${i}"><span class="rij-emo">${e.emoji}</span><span class="rij-tekst">${e.bron ? `<em>${esc(e.bron)}</em>` : ''}<b>${esc(e.titel)}</b></span></div>`;
    };
    return `<section class="rij">
      <p class="kicker">Rij ${state.q} van ${total()}${inzetHTML()}</p>
      <h1 class="rij-vraag">${isReveal ? 'Zo was de volgorde' : 'Wat gebeurde het eerst, wat het laatst?'}</h1>
      <div class="${isReveal ? 'zo-rij' : 'rij-kaarten'}">${(isReveal ? state.juist : state.kaarten).map(kaart).join('')}</div>
      ${isReveal ? `<div class="sc-lijst plat">${besteRijen(3, (r) => `<em>${r.goed == null ? '' : r.goed + ' van 4 goed'}</em>`)}</div><div id="result" class="result"></div>` + top3HTML()
    : '<div class="status"><div id="timer" class="timer"></div><div class="answered"><b id="acount"></b><div id="alist" class="alist"></div></div></div>'}
    </section>`;
  }

  function drawQR() {
    const el = $('#qr');
    if (!el || typeof qrcode !== 'function') { if (el) el.innerHTML = '<p class="hint">QR-code kon niet laden</p>'; return; }
    const qr = qrcode(0, 'M'); qr.addData(joinURL); qr.make();
    el.innerHTML = qr.createSvgTag({ scalable: true, margin: 2 });
  }

  function update() {
    const list = Object.keys(players).map((id) => ({ id, ...players[id] })).sort((a, b) => (a.t || 0) - (b.t || 0));
    if ($('#players')) {
      $('#count').textContent = list.length;
      $('#count-l').textContent = list.length === 1 ? 'speler' : 'spelers';
      $('#players').innerHTML = list.map((p) =>
        `<button class="chip ${known.has(p.id) ? '' : 'pop'}" data-pid="${esc(p.id)}" title="Tik om te verwijderen">
          ${avatarHTML(p)}<span>${esc(p.naam)}</span></button>`).join('')
        || '<p class="hint">Wachten op de eerste speler…</p>';
      list.forEach((p) => known.add(p.id));
    }
    if ($('#alist')) {
      const given = answers[akey()] || {};
      const done = list.filter((p) => given[p.id]);
      const n2 = Object.keys(state.koop || {}).filter((p) => state.koop[p].x2 && players[p]).length;
      const tekst = `${done.length} van ${list.length} hebben ${isL() ? 'iets ingevuld' : isS() ? 'geschat' : isT() ? 'geantwoord' : 'een rij gemaakt'}`
        + (n2 ? `<span class="inzet"><i>×2</i>${n2} ${n2 === 1 ? 'speler verdubbelt' : 'spelers verdubbelen'}</span>` : '');
      if ($('#acount').innerHTML !== tekst) $('#acount').innerHTML = tekst;
      $('#alist').innerHTML = done.map((p) => avatarHTML(p, 'sm')).join('');
    }
    if ($('#result')) {
      const res = state.results || {};
      const good = list.filter((p) => res[p.id] && res[p.id].ok);
      const punten = list.filter((p) => res[p.id] && res[p.id].pts).sort((a, b) => res[b.id].pts - res[a.id].pts);
      const n = Object.keys(res).length;
      $('#result').innerHTML = `<b>${good.length} van ${list.length} hadden ${isT() ? 'het' : 'alles'} goed</b>
        ${n < list.length ? `<span class="hint"> · ${list.length - n} zonder antwoord</span>` : ''}`;
    }
    const labels = { welkom: 'Naar de lobby ▶', lobby: 'Start de show ▶', titel: isL() ? 'Start de lijst ▶' : isS() ? 'Eerste vraag ▶' : isP() ? 'Eerste Wrapped ▶' : isG() ? 'Eerste geluid ▶' : isE() ? 'Eerste emoji ▶' : isW() ? 'Eerste foto ▶' : 'Eerste rij ▶', intro: 'Eerste rij ▶', aftel: 'Daar gaan we…', rondeuit: !state.stand ? 'De stand ▶' : volgendeRonde() ? 'Volgende ronde ▶' : 'Eindstand ▶', question: isS() || isT() ? 'Onthul antwoord ▶' : 'Onthul volgorde ▶',
      reveal: !topKlaar() ? 'Hele lijst tonen ▶' : state.q < total() ? (isL() ? 'Volgende lijst ▶' : isS() ? 'Volgende vraag ▶' : isP() ? 'Volgende Wrapped ▶' : isG() ? 'Volgende geluid ▶' : isE() ? 'Volgende emoji ▶' : isW() ? 'Volgende foto ▶' : 'Volgende rij ▶') : 'Winnaars van de ronde ▶', end: (state.eind == null ? 4 : state.eind) < 4 ? (state.eind === -5 ? 'Verder ▶' : state.eind < 0 ? (state.eind === -1 ? 'Naar de eindstand ▶' : 'Volgende bonus ▶') : state.eind === 0 ? 'Het podium ▶' : 'De hele ranglijst ▶') : 'Afgelopen' };
    $('#btn-next').textContent = state.titelscherm ? 'Verder ▶' : state.showScores && state.phase !== 'end' ? 'Verder ▶' : labels[state.phase];
    $('#btn-next').disabled = state.phase === 'end' && (state.eind == null ? 4 : state.eind) >= 4;
  }

  // Safari liet na een schermwissel soms een strookje van het vorige scherm staan.
  // Een doorzichtige laag over het hele beeld die telkens een fractie verandert, dwingt het hele beeld opnieuw te tekenen.
  let veegN = 0;
  function veegSchoon() {
    let v = document.getElementById('veeg');
    if (!v) { v = document.createElement('div'); v.id = 'veeg'; v.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3'; document.body.appendChild(v); }
    const zet = () => { veegN++; v.style.background = `rgba(0,0,0,${veegN % 2 ? 0.004 : 0.008})`; v.style.transform = `translateZ(0) scale(${veegN % 2 ? 1 : 1.0001})`; };
    stage.style.display = 'none'; void stage.offsetHeight; stage.style.display = '';
    zet(); requestAnimationFrame(zet); setTimeout(zet, 120); setTimeout(zet, 600);
  }
  function render() {
    const key = [state.spel, state.ronde, state.phase, state.q, !!state.showScores, !!state.titelscherm, !!state.stand,
      state.phase === 'reveal' || state.phase === 'rondeuit' ? Object.keys(players).length : '', state.phase === 'reveal' && state.top ? state.top.open : '',
      state.phase === 'winkel' ? Object.keys(players).length + JSON.stringify(state.koop || '') : ''].join('|');   // de stand en de lijst met schattingen hebben de spelers nodig
    const opStand = state.phase === 'rondeuit' && !!state.stand && !state.showScores;   // loopt één keer af, niet steeds opnieuw opbouwen
    const isScores = (state.phase === 'end' || state.phase === 'rondeuit' || state.showScores) && !state.titelscherm && !opStand;
    if (key !== screenKey || isScores) {
      screenKey = key;
      stage.innerHTML = skeleton() + reeksHTML();
      veegSchoon();
      if (opStand) standAnimatie();
      if (state.phase === 'lobby' && !state.showScores) drawQR();
      if (key !== lastFx) {
        lastFx = key;
        geluidBij();
        Vuurwerk.niveau(state.titelscherm || state.phase === 'welkom' ? 2 : state.phase === 'end' ? 3 : state.phase === 'rondeuit' ? 2 : ['lobby', 'uitleg', 'winkel', 'titel', 'intro', 'aftel'].includes(state.phase) || state.showScores ? 1 : 0);
        if (state.phase === 'titel') Vuurwerk.knal(5);
        const res = state.results || {};
        if (state.phase === 'reveal' && !state.showScores && Object.keys(res).some((p) => res[p].ok)) Vuurwerk.knal(4);
      }
    }
    update();
    Geluid.muziek(gewenst());
  }

  // ---------- geluid ----------
  // Welke achtergrondmuziek hoort bij de stand van het spel? En welk los geluid bij een wissel?
  let muziekVanaf = 0, faseKey = '', stondOpScores = false, klokKey = '';
  function gewenst() {
    if (state.titelscherm) return 'eigen';
    if (Date.now() < muziekVanaf) return null;
    if (state.showScores || ['welkom', 'lobby', 'uitleg', 'winkel', 'titel', 'end', 'rondeuit', 'reveal'].includes(state.phase)) return 'eigen';     // ook op het antwoordscherm: geen stilte
    if (state.phase === 'question') {
      if (isG()) return null;      // geluidsronde: geen muziek onder het geluid dat je moet raden
      const rest = state.deadline - Date.now();
      if (Geluid.heeft('klok')) return rest <= Geluid.duur('klok') * 1000 ? null : 'quiz';     // laatste seconden: alleen het klokgeluid
      return rest <= 5000 ? 'spanning' : 'quiz';
    }
    return null;
  }
  function stilte(sec) {
    muziekVanaf = Date.now() + sec * 1000;
    setTimeout(() => Geluid.muziek(gewenst()), sec * 1000 + 30);
  }
  function geluidBij() {
    const fk = [state.spel, state.phase, state.q].join('|');
    const scores = !!state.showScores && state.phase !== 'end';
    // Scorebord, het podium na een ronde en De stand daarna: één keer het zelfgekozen scorebordgeluid,
    // dat gewoon doorloopt als je van het podium naar De stand gaat.
    const bord = scores || state.phase === 'rondeuit';
    if (bord && !stondOpScores) Geluid.stop('winnaar');
    if (bord && !stondOpScores && faseKey !== '' && Geluid.heeft('scorebord')) { Geluid.cue('scorebord'); stilte(Geluid.duur('scorebord') + 0.3); }
    if (!bord && stondOpScores) { Geluid.stop('scorebord'); muziekVanaf = 0; }
    stondOpScores = bord;
    if (fk === faseKey) return;
    if (state.phase !== 'end') Geluid.stop('eindstand');
    if (state.phase !== 'question') Geluid.stop('klok');
    if (!(isG() && state.phase === 'question')) stopGeluiden();      // het raadgeluid stopt zodra je verder gaat; S speelt het opnieuw
    const wasAftel = faseKey.split('|')[1] === 'aftel';
    const eerste = faseKey === '';           // pagina net geladen: geen geluid voor een stand die er al was
    faseKey = fk;
    log('nieuw scherm');
    if (eerste || scores) return;
    // Ingesproken stem: een geluid met de naam stem-rij, stem-wazig, stem-schat, stem-winkel, stem-uitleg of stem-eind
    // klinkt vanzelf bij dat scherm, over de muziek heen.
    const stem = 'roep-stem-' + ({ titel: rondeNu(), winkel: 'winkel', uitleg: 'uitleg', end: 'eind' }[state.phase] || '-');
    if (Geluid.heeft(stem)) Geluid.cue(stem, state.phase === 'titel' ? 0.7 : 0.4);
    if (state.phase === 'question') {
      // na het aftellen klinkt het aftelgeluid nog even uit; anders begint de quizmuziek meteen
      if (wasAftel) stilte(0.5);      // de quizmuziek begint vrijwel meteen na GO
    } else if (state.phase === 'reveal') { Geluid.cue('goed', 0.35); stilte(1.6); }   // eerst het belletje, dan de muziek      // altijd hetzelfde vrolijke geluid
    else if (state.phase === 'rondeuit') { if (!Geluid.heeft('scorebord')) { Geluid.cue('winnaar'); stilte(7.5); } }
    else if (state.phase === 'end') {
      if (Geluid.heeft('eindstand')) { Geluid.cue('eindstand'); stilte(Geluid.duur('eindstand') + 0.3); }
      else { Geluid.cue('winnaar'); stilte(7.5); }
    }
  }

  // ---------- aftellen ----------
  // Loopt op de klok en niet op het tekenen van het scherm, dus het begint nooit opnieuw.
  let aftelStap = -1, aftelKlonk = 0;
  setInterval(() => {
    if (state.phase !== 'aftel') { aftelStap = -1; return; }
    const n = state.aftel || 5, i = Math.floor((Date.now() - state.aftelStart) / 1000);
    if (i > n) return ask(state.aftelNaar || 1);
    if (i === aftelStap || i < 0) return;
    aftelStap = i;
    // Het aftelgeluid: bij elke aftelling één keer starten, de tikken zitten er al in. Bij het korte aftellen (3)
    // beginnen we verderop in het bestand, zodat het einde gelijk valt met GO. Dat geldt ook voor een zelfgekozen geluid.
    const opname = Geluid.heeft('aftel');
    if (opname && aftelKlonk !== state.aftelStart && i < n) {
      aftelKlonk = state.aftelStart;
      Geluid.cue('aftel', 0, { vanaf: Math.max(0, AFTEL - n) + Math.max(0, (Date.now() - state.aftelStart) / 1000) });
    }
    const el = $('#af-stap');
    if (!el) return;
    const go = i === n;
    const kleur = go ? '#fff3c4' : ['#ffd166', '#ff9f1c', '#ff8fab', '#c77dff', '#4cc9f0'][Math.min(4, n - 1 - i)];
    const aantal = go ? 28 : 14;
    const vonken = Array.from({ length: aantal }, (_, k) =>
      `<i style="--h:${(360 / aantal) * k + (i % 2) * 12}deg;--l:${(0.7 + Math.random() * 0.6).toFixed(2)}"></i>`).join('');
    $('#aftel').classList.toggle('go', go);
    el.style.setProperty('--kleur', kleur);
    el.innerHTML = `<i class="af-flits"></i><i class="af-ring"></i><i class="af-ring twee"></i>
      <span class="af-vonken">${vonken}</span>
      ${go ? '' : '<svg class="af-klok" viewBox="0 0 100 100"><circle class="spoor" cx="50" cy="50" r="46"/><circle class="loop" cx="50" cy="50" r="46"/></svg>'}
      <b class="af-n ${go ? 'go' : ''}">${go ? 'GO!' : n - i}</b>`;
    if (!opname) { if (go) Geluid.cue('go'); else Geluid.cue('tel', 0, { i, n }); }
    if (go) Vuurwerk.knal(10);
  }, 30);

  // ---------- gegevens ----------
  DB.on(base + '/state', (s) => { if (s) { state = s; render(); } });
  DB.on(base + '/players', (v) => { players = v || {}; if (startPunten()) save(); render(); });
  DB.on(base + '/answers', (v) => {
    answers = v || {};
    const given = answers[akey()] || {};
    Object.keys(given).forEach((pid) => {
      const k = isL() ? Object.values(given[pid].lijst || []).join('|') : isS() ? String(given[pid].getal) : isT() ? String(given[pid].tekst) : (given[pid].volgorde || []).join();
        if (!seen[pid] || seen[pid].k !== k) seen[pid] = { k, t: Date.now() };
    });
    verwerk();
    render();
  });

  // Alarm in de laatste vijf seconden: rode gloed die op elke tel opflitst, met een ronddraaiend zwaailicht.
  // Loopt via het script en niet via css, omdat Safari css-animaties op volledig scherm stilzet.
  const alarm = document.createElement('div');
  alarm.id = 'alarm';
  alarm.innerHTML = '<i class="al-licht"></i><i class="al-tint"></i><i class="al-gloed"></i><i class="al-balk boven"></i><i class="al-balk onder"></i>';
  document.body.appendChild(alarm);
  const rustig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let alarmAan = false;
  function alarmBeeld() {
    if (!alarmAan) return;
    const rest = Math.max(0, state.deadline - Date.now()) / 1000, f = rest % 1;      // f loopt binnen elke seconde van 1 naar 0
    const p = rustig ? .5 : Math.pow(f, 2.2);                                          // felle flits aan het begin van de tel, dan uitdoven
    document.body.style.setProperty('--al-p', p.toFixed(3));
    document.body.style.setProperty('--al-r', rustig ? '0' : ((5 - rest) * 300).toFixed(1));
    document.body.style.setProperty('--al-s', rustig ? '0' : ((5 - rest) * 9).toFixed(2));
    requestAnimationFrame(alarmBeeld);
  }
  function zetAlarm(aan) {
    if (aan === alarmAan) return;
    alarmAan = aan;
    document.body.classList.toggle('alarm', aan);
    if (aan) requestAnimationFrame(alarmBeeld);
  }
  setInterval(() => {
    if (state.phase !== 'reveal' || topKlaar() || state.showScores || state.titelscherm) return;
    if (!topKlok) topKlok = Date.now();
    if (Date.now() - topKlok < (state.top.open ? TSTAP : 1500)) return;
    topKlok = Date.now(); state.top.open++; save();
  }, 200);
  setInterval(() => {
    if (state.phase !== 'question' || state.showScores) return zetAlarm(false);
    zetAlarm(state.deadline - Date.now() <= 5000 && state.deadline - Date.now() > 0);
    const rem = Math.ceil((state.deadline - Date.now()) / 1000);
    const el = $('#timer');
    if (el) { el.textContent = Math.max(0, rem); el.classList.toggle('low', rem <= 5); el.classList.toggle('lang', rem >= 100); }
    if (isEG()) { const c = $('#em-cat'); if (c && c.hidden && rem <= ECAT) c.hidden = false; }
    if (isW()) {
      const img = $('#wz-img');
      if (img) img.style.filter = `blur(${wazigheid().toFixed(2)}vmin)`;
    }
    if (isP()) {
      const rg = document.querySelectorAll('.wr [data-stap]'), open = wrapOpen(Math.max(0, ...[...rg].map((el) => Number(el.dataset.stap)).filter((x) => x < 99)) + 1);
      rg.forEach((el) => { if (Number(el.dataset.stap) < open) el.classList.add('open'); });
    }
    const kd = Geluid.duur('klok'), rest = (state.deadline - Date.now()) / 1000, kk = [state.spel, rondeNu(), state.q, state.deadline].join('|');
    if (kd && !isG() && rest > 0.4 && rest <= kd && klokKey !== kk) {      // geluidsronde: geen aftelgeluid over het raadgeluid heen
      klokKey = kk; Geluid.cue('klok', 0, { vanaf: kd - rest }); }
    Geluid.muziek(gewenst());
    if (rem <= 0) reveal();
  }, 200);

  // De titel op de voorpagina ademt. Dit loopt via het script en niet via css,
  // omdat Safari de css-animatie op volledig scherm stilzet.
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => {
      const t = performance.now();
      const el = document.querySelector('.logo-adem');
      if (el) {
        // op het titelscherm komt de titel eerst binnenvallen, daarna ademt hij
        if (!el.dataset.t0) el.dataset.t0 = t;
        const x = Math.min(1, (t - el.dataset.t0) / 900), groot = !!el.closest('.welkom-scherm');
        const c1 = 1.70158, c3 = c1 + 1, e = groot ? 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2) : 1;
        const f = (1 - Math.cos((t / 2800) * 2 * Math.PI)) / 2;
        el.style.transform = `scale(${((0.96 + 0.14 * f) * (0.15 + 0.85 * e)).toFixed(4)}) rotate(${(0.6 - 2.1 * f).toFixed(3)}deg)`;
        const w = groot && el.previousElementSibling;
        if (w) w.style.transform = `translateX(${((x - 1) * (x - 1) * -40).toFixed(2)}vw) rotate(${(-4 - (1 - x) * 10).toFixed(2)}deg)`;
      }
    }, 33);
  }

  // ---------- bediening ----------
  $('#btn-nav').onclick = (e) => { e.currentTarget.blur(); springMenu(); };
  $('#btn-next').onclick = (e) => { e.currentTarget.blur(); next(); };
  $('#btn-scores').onclick = (e) => { e.currentTarget.blur(); toggleScores(); };
  $('#btn-full').onclick = (e) => { e.currentTarget.blur(); fullscreen(); };
  async function naarLobby() {
    if (!await dialoog('Terug naar de lobby? De punten gaan op nul, de spelers blijven.', [{ label: 'Annuleer', waarde: null }, { label: 'Ja, naar de lobby', waarde: true, primair: true }])) return;
    DB.set(base + '/answers', null);
    state = { phase: 'lobby' };
    save();
  }
  async function nieuweShow() {
    if (!await dialoog('Helemaal nieuwe show met een nieuwe code?', [{ label: 'Annuleer', waarde: null }, { label: 'Ja, nieuwe show', waarde: true, primair: true }])) return;
    // telefoons die nog op de oude code zitten, gaan vanzelf mee naar de nieuwe
    const nieuw = newCode();
    await DB.set(`rooms/${nieuw}/state`, { phase: 'welkom', v: window.V });
    await DB.set(base + '/state', { phase: 'lobby', naar: nieuw, v: window.V });
    localStorage.setItem('show-host-room', nieuw);
    location.reload();
  }
  // Titelscherm: voor de lobby, en verder op elk rustig moment (pauze) erover te leggen.
  function titelscherm() {
    if (state.phase === 'welkom') { state.phase = 'lobby'; return save(); }
    if (['question', 'aftel'].includes(state.phase)) return melding('Tijdens een vraag kan het titelscherm niet');
    state.titelscherm = !state.titelscherm; save();
  }
  // ---------- testspelers: vullen de zaal en antwoorden vanzelf, om alleen te kunnen oefenen ----------
  const BOTS = [['Robo Rob', '🤖', '#4cc9f0'], ['Testje Tess', '🦊', '#f72585'], ['Proef Piet', '🐸', '#ffd166'], ['Demo Daan', '🐼', '#06d6a0'], ['Nep Noor', '🦄', '#b388ff'],
    ['Sanne', '🐱', '#ff9f1c'], ['Bram', '🐶', '#4cc9f0'], ['Lotte', '🐰', '#f72585'], ['Joris', '🦁', '#ffd166'], ['Fleur', '🐨', '#06d6a0'],
    ['Thijs', '🐯', '#b388ff'], ['Emma', '🐙', '#ff9f1c'], ['Ruben', '🐵', '#4cc9f0'], ['Iris', '🦉', '#f72585'], ['Koen', '🐧', '#ffd166'],
    ['Maud', '🦋', '#06d6a0'], ['Stijn', '🐢', '#b388ff'], ['Julia', '🐝', '#ff9f1c'], ['Wouter', '🦖', '#4cc9f0'], ['Nina', '🐬', '#f72585']];
  const botIds = () => Object.keys(players).filter((p) => players[p] && players[p].bot);
  function botsErbij() {
    BOTS.forEach(([naam, emoji, kleur], i) => DB.set(`${base}/players/bot${i + 1}`, { naam, emoji, kleur, t: Date.now() + i, bot: true }));
    melding('🤖 Simulatie aan: 20 nepspelers spelen vanzelf mee');
  }
  function botsWeg() {
    const scores = state.scores || {};
    botIds().forEach((p) => { DB.set(`${base}/players/${p}`, null); delete scores[p]; });
    state.scores = scores; save();
  }
  const kans = (p) => Math.random() < p;
  function botAntwoord() {
    if (isS()) {
      const s = SC[state.q - 1]; if (!s) return null;
      return { getal: kans(.12) ? s.antwoord : Math.max(0, Math.round(s.antwoord * (.45 + Math.random() * 1.2))) };
    }
    if (isL()) {
      const l = TP[state.q - 1]; if (!l) return null;
      const goed = schud(l.lijst.map((x) => x.t)).slice(0, Math.floor(Math.random() * 6));
      const uit = Array.from({ length: 10 }, () => ''); schud(goed).forEach((t) => { const vrij = uit.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0); if (vrij.length) uit[vrij[Math.floor(Math.random() * vrij.length)]] = t; }); return { lijst: uit };
    }
    if (isP()) {
      const w = WR[state.q - 1]; if (!w) return null;
      const n = Object.values(players).map((p) => p.naam);
      return { tekst: kans(.5) ? w.naam : n[Math.floor(Math.random() * n.length)] || 'geen idee' };
    }
    if (isW()) {
      const w = WL()[state.q - 1]; if (!w) return null;
      return { tekst: kans(.6) ? w.toon : ['geen idee', 'voetbal', 'Donald Duck', 'de Eiffeltoren', 'mijn buurman'][Math.floor(Math.random() * 5)] };
    }
    if (!state.kaarten) return null;
    const goed = opVolgorde(state.kaarten);
    if (kans(.35)) return { volgorde: goed };
    if (kans(.5)) { const v = [...goed], i = Math.floor(Math.random() * 3); [v[i], v[i + 1]] = [v[i + 1], v[i]]; return { volgorde: v }; }
    return { volgorde: schud(goed) };
  }
  let botVraag = '';
  setInterval(() => {
    if (state.phase !== 'question' || state.showScores) return;
    const vraag = [state.spel, state.ronde, state.q].join('|');
    if (vraag === botVraag) return;
    botVraag = vraag;
    const k = akey(), al = answers[k] || {}, duur = (state.dur || 20) * 1000;
    botIds().filter((p) => !al[p]).forEach((p) => setTimeout(() => {
      if (state.phase !== 'question' || [state.spel, state.ronde, state.q].join('|') !== vraag || !players[p]) return;
      const a = botAntwoord();
      if (a) DB.set(`${base}/answers/${k}/${p}`, a);
    }, 1500 + Math.random() * Math.max(1500, duur * .55)));
  }, 400);

  // De nepspelers kopen af en toe iets, kiezen hun cadeau en delen slokken uit.
  const botGedaan = {};
  const eens = (k) => (botGedaan[k] ? false : (botGedaan[k] = true));
  setInterval(() => {
    const bots = botIds();
    if (!bots.length || state.showScores || state.titelscherm) return;
    let ch = false;
    const vq = volgendeQ();
    if (state.phase === 'winkel') bots.forEach((p) => {
      if (!eens(`wk|${rk()}|${p}`)) return;
      if (kans(isLaatste(p) ? .9 : .4) && koop(p, 'x2')) ch = true;
      if (kans(.5) && koop(p, 'hint')) ch = true;
      if (kans(.3) && koop(p, 'schild')) ch = true;
      if (kans(.3) && koop(p, 'mc')) ch = true;
    });
    if (state.phase === 'question' && eens(`hint|${rk()}|${state.q}`)) bots.forEach((p) => { if (kans(.35) && gebruikHint(p)) ch = true; });
    if (state.phase === 'rondeuit') {
      const t = (botGedaan.sinds = botGedaan.sindsKey === rk() ? botGedaan.sinds : Date.now()); botGedaan.sindsKey = rk();
      (state.pod || []).forEach((x, i) => {
        if (!bots.includes(x.id) || (state.slok && state.slok[x.id]) || Date.now() - t < 9000 + i * 1500) return;
        const rest = Object.keys(players).filter((p) => p !== x.id), geef = {};
        for (let n = 0; n < x.n && rest.length; n++) { const d = rest[Math.floor(Math.random() * Math.min(rest.length, 4))]; geef[d] = (geef[d] || 0) + 1; }
        if (deelUit(x.id, { rk: rk(), geef })) ch = true;
      });
    }
    if (ch) save();
  }, 700);

  // Zwevende gifjes op het grote titelscherm: kaartjes drijven langzaam achter de titel langs.
  // Hooguit zes tegelijk en van elk gifje de kleine versie van Giphy, zodat de browser het bijhoudt.
  // De gifjes staan niet op de site: de tv haalt ze rechtstreeks bij Giphy op.
  const ZWEEF = Array.isArray(S.titelGifs) ? S.titelGifs : [];
  const ZWEEF_MAX = 9;
  const zweefAan = () => ZWEEF.length > 0 && localStorage.getItem('show-zweef') !== '0';
  // Eerst laden, dan pas zweven: sommige gifjes zijn groot, en een kaartje dat vertrekt terwijl zijn plaatje nog
  // onderweg is, zweeft onzichtbaar voorbij. Daarom de kleinere webp-versie, met de gif als reserve.
  const zweefKlaar = [];
  let zweefGeladen = false, zweefRij = [], zweefKlok = 0, zweefBeurt = 0, zweefDwars = 0;
  function zweefLaad() {
    if (zweefGeladen) return;
    zweefGeladen = true;
    schud(ZWEEF.slice()).forEach((id) => {
      const img = new Image(), webp = `https://media.giphy.com/media/${id}/200w.webp`, gif = `https://media.giphy.com/media/${id}/200w.gif`;
      img.onload = () => zweefKlaar.push(img.src);
      img.onerror = () => { if (img.src !== gif) img.src = gif; };
      img.src = webp;
    });
  }
  // Vier stroken om de titel heen (boven, onder, links, rechts), elk met een vaste richting en snelheid, zodat kaartjes
  // in dezelfde strook elkaar niet inhalen. Ze lopen een beetje schuin. Af en toe steekt er één dwars door het beeld.
  const kant = () => Math.random() < .5, schuin = () => Math.round(Math.random() * 14 - 7);
  const ZBAAN = [
    { staand: false, vast: 1.5, heen: kant(), duur: 21, drift: schuin(), laatst: 0 },
    { staand: false, vast: 77, heen: kant(), duur: 23, drift: -Math.abs(schuin()), laatst: 0 },
    { staand: true, vast: -2.5, heen: kant(), duur: 16, drift: 0, laatst: 0 },
    { staand: true, vast: 91.5, heen: kant(), duur: 18, drift: 0, laatst: 0 }
  ];
  function zweefKaart(veld, z, voortgang) {
    if (!zweefRij.length) zweefRij = schud(zweefKlaar.slice());
    const src = zweefRij.pop();
    if (!src) return;
    const k = document.createElement('div');
    let vx, vy, nx, ny;
    if (z.dwars) {            // van een hoek naar de overkant, dwars achter de titel langs
      const links = kant(), boven = kant();
      vx = links ? '-40vh' : '100vw'; nx = links ? '100vw' : '-40vh'; vy = boven ? '-10vh' : '80vh'; ny = boven ? '80vh' : '-10vh';
    } else if (z.staand) {
      vx = nx = z.vast + 'vw'; vy = z.heen ? '-45vh' : '100vh'; ny = z.heen ? '100vh' : '-45vh';
    } else {
      vy = z.vast + 'vh'; ny = (z.vast + z.drift) + 'vh'; vx = z.heen ? '-45vh' : '100vw'; nx = z.heen ? '100vw' : '-45vh';
    }
    k.className = 'zweef-k klaar' + (z.staand ? '' : ' lig');
    k.style.cssText = `--vx:${vx};--vy:${vy};--nx:${nx};--ny:${ny};--draai:${(Math.random() * 8 - 4).toFixed(1)}deg;animation-duration:${z.duur}s;animation-delay:${(-z.duur * (voortgang || 0)).toFixed(1)}s`;
    const img = new Image();
    img.alt = ''; img.src = src;
    k.appendChild(img);
    k.addEventListener('animationend', () => k.remove());
    veld.appendChild(k);
    z.laatst = Date.now();
  }
  setInterval(() => {
    const veld = document.getElementById('zweef');
    if (!veld || document.hidden) return;
    zweefLaad();
    if (!zweefKlaar.length) return;
    const nu = Date.now();
    // Bij het openen staan er meteen al kaartjes onderweg, zodat het beeld niet leeg begint.
    if (!veld.dataset.begonnen) {
      if (zweefKlaar.length < Math.min(4, ZWEEF.length) && nu - (Number(veld.dataset.sinds) || (veld.dataset.sinds = nu)) < 4000) return;
      veld.dataset.begonnen = '1';
      ZBAAN.forEach((z) => { zweefKaart(veld, z, 0.2 + Math.random() * 0.1); zweefKaart(veld, z, 0.6 + Math.random() * 0.1); });
      zweefKlok = nu; zweefDwars = nu;
      return;
    }
    if (veld.children.length >= ZWEEF_MAX || nu - zweefKlok < 2400) return;
    if (nu - zweefDwars > 26000) { zweefDwars = nu; zweefKlok = nu; return zweefKaart(veld, { dwars: true, duur: 20 }, 0); }
    const z = ZBAAN[zweefBeurt++ % ZBAAN.length];
    if (nu - z.laatst < 6500) return;      // genoeg tussenruimte in dezelfde strook
    zweefKaart(veld, z, 0); zweefKlok = nu;
  }, 400);
  function toggleZweef() {
    const aan = !zweefAan();
    localStorage.setItem('show-zweef', aan ? '1' : '0');
    melding(aan ? '🎞 Zwevende gifjes aan' : '🎞 Zwevende gifjes uit');
    screenKey = ''; render();
  }

  // Punten corrigeren (via het menu): voor als iemand terecht klaagt. Per speler een antwoord alsnog goed rekenen
  // of los punten erbij of eraf. De stand, het rondepodium en de telefoon van die speler lopen meteen mee.
  function corrigeer() {
    if ($('.modal')) return;
    const d = document.createElement('div');
    d.className = 'modal';
    const kanGoed = () => state.phase === 'reveal' && isT() && state.q > 0;
    const zetRq = (p, delta) => {
      state.rq = state.rq || {};
      const k = 'q' + (state.q || 0), v = state.rq[k] && typeof state.rq[k] === 'object' ? state.rq[k] : {};
      v[p] = (v[p] || 0) + delta; if (!v[p]) delete v[p]; delete v._;
      state.rq[k] = Object.keys(v).length ? v : { _: 0 };
    };
    const klaar = () => { save(); screenKey = ''; render(); teken(); };
    const plusmin = (p, delta) => {
      const scores = state.scores = state.scores || {}, oud = scores[p] || 0, nieuw = Math.max(0, oud + delta);
      if (nieuw === oud) return;
      scores[p] = nieuw; zetRq(p, nieuw - oud);
      log(`correctie: ${players[p].naam} ${nieuw - oud > 0 ? '+' : ''}${nieuw - oud}`);
      klaar();
    };
    const rekenGoed = (p) => {
      if (!kanGoed()) return;
      const results = state.results = state.results || {}, r = results[p];
      if (r && r.ok) return;
      const a = (answers[akey()] || {})[p], half = !!(a && a.mc && state.mcHalf);
      const frac = seen[p] && state.dur ? Math.max(0, Math.min(1, (state.deadline - seen[p].t) / (state.dur * 1000))) : .5;
      const vol = 50 + Math.round(100 * frac), pts = half ? Math.round(vol / 2) : vol;
      results[p] = { ok: true, pts, tekst: (r && r.tekst) || (a && typeof a.tekst === 'string' ? a.tekst.slice(0, 40) : 'goed gerekend'), corr: 1 };
      if (half) { results[p].mc = 1; results[p].vol = vol; }
      state.scores = state.scores || {}; state.scores[p] = (state.scores[p] || 0) + pts; zetRq(p, pts);
      rangschik(results);
      log(`correctie: ${players[p].naam} goed gerekend +${pts}`);
      klaar();
    };
    function teken() {
      const res = state.results || {}, goed = kanGoed();
      const ids = Object.keys(players).sort((x, y) => String(players[x].naam).localeCompare(String(players[y].naam), 'nl'));
      const rij = (p) => {
        const r = res[p], antw = !goed ? '' : r ? `<span class="cor-antw ${r.ok ? 'ja' : 'nee'}">${r.ok ? '✓' : '✗'} ${esc(r.tekst || '')}${r.ok ? ` · +${r.pts}` : ''}</span>` : '<span class="cor-antw nee">niets ingestuurd</span>';
        return `<div class="cor-rij" data-p="${esc(p)}">${avatarHTML({ ...players[p], id: p })}<span class="cor-naam">${esc(players[p].naam)}${antw}</span>
          <span class="cor-pts">${(state.scores || {})[p] || 0}</span>
          ${goed ? `<button class="primary cor-goed" data-goed${r && r.ok ? ' disabled' : ''}>✓ Goed</button>` : ''}
          <button class="ghost" data-d="-50">−50</button><button class="ghost" data-d="-10">−10</button><button class="ghost" data-d="10">+10</button><button class="ghost" data-d="50">+50</button></div>`;
      };
      const boven = d.querySelector('.cor-lijst') ? d.querySelector('.modal-box').scrollTop : 0;
      d.innerHTML = `<div class="modal-box menu cor"><h2>Punten corrigeren</h2>
        <p class="menu-status">${goed ? `Vraag ${state.q}: het goede antwoord was <b>${esc(state.antwoord || '')}</b>. Met <b>✓ Goed</b> telt iemands antwoord alsnog mee.` : 'Geef iemand punten erbij of eraf. Een antwoord goed rekenen kan zolang het antwoord van een typvraag op de tv staat.'}<br>Alles is meteen zichtbaar op het scorebord en op de telefoon.</p>
        <div class="cor-lijst">${ids.length ? ids.map(rij).join('') : '<p>Nog geen spelers.</p>'}</div>
        <div class="modal-btns"><button class="primary" data-sluit>Klaar</button></div></div>`;
      d.querySelector('.modal-box').scrollTop = boven;
    }
    teken();
    document.body.appendChild(d);
    const sluit = () => { d.remove(); document.removeEventListener('keydown', toets, true); };
    const toets = (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); sluit(); } };
    document.addEventListener('keydown', toets, true);
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (e.target === d || (b && 'sluit' in b.dataset)) return sluit();
      const rij = b && b.closest('.cor-rij'), p = rij && rij.dataset.p;
      if (!p || !players[p]) return;
      if ('goed' in b.dataset) rekenGoed(p); else plusmin(p, Number(b.dataset.d) || 0);
    });
  }

  // Menu (A): alle knoppen bij elkaar. De letters werken ook zonder het menu.
  function menu() {
    if ($('.modal')) return;
    // [toets, tekst, actie, groep]: 'show' staat meteen in beeld, 'inst' zit onder Instellingen.
    const items = [
      ['h', '▶ Verder', next, 'show'], ['n', '🧭 Navigeren', springMenu, 'show'],
      ['g', '🏆 Scorebord', toggleScores, 'show'], ['z', state.titelscherm || state.phase === 'welkom' ? '🎬 Titelscherm weg' : '🎬 Titelscherm', titelscherm, 'show'],
      ['m', Geluid.inst.dempen ? '🔊 Geluid aan' : '🔇 Geluid uit', dempen, 'show'], ['f', '⛶ Volledig scherm', fullscreen, 'show'],
      ['x', '🔄 Geluid herstellen', herstelGeluid, 'show'],
      ['', '✏️ Punten corrigeren', corrigeer, 'show'],
      ['k', '', kopieerLink, 'link'],
      ['l', '🎚 Volume en geluiden', geluidspaneel, 'inst'], ['', heeftMuziek ? '🎵 Ander muzieknummer' : '🎵 Muzieknummer kiezen', () => kiezer.click(), 'inst'],
      ['d', '📂 Materiaal laden', () => fkiezer.click(), 'inst'], ['', '💾 Materiaal opslaan', bewaarMateriaal, 'inst'],
      ['', '🛒 Winkel en verdubbelaars', toggleWinkel, 'inst', WINKEL], ['', '🥂 Drankspel', toggleDrank, 'inst', DRANK],
      ['', '🤖 Simulatie', botIds().length ? () => { botsWeg(); melding('🤖 Simulatie uit: de nepspelers zijn weg'); } : botsErbij, 'inst', botIds().length > 0],
      ['', '🎞 Zwevende gifjes op het titelscherm', toggleZweef, 'inst', zweefAan()],
      ['', '🧪 Proef-eindstand', proefEind, 'inst'],
      ['', '↩ Terug naar de lobby', naarLobby, 'inst'], ['', '✨ Nieuwe show', nieuweShow, 'inst']
    ];
    const d = document.createElement('div');
    d.className = 'modal';
    const st = (ok, t) => `<span class="${ok ? 'ja' : 'nee'}">${ok ? '✓' : '✗'} ${t}</span>`;
    const status = st(heeftMuziek, 'muziek') + st(Geluid.gekozen('aftel'), 'aftelgeluid') + st(Geluid.gekozen('scorebord'), 'scorebord') + st(Geluid.gekozen('eindstand'), 'eindstand') + st(Geluid.gekozen('klok'), 'klok laatste 5 s')
      + '<br>' + st(window.TIJDLIJN.every((e) => fotos[e.id]), "foto's Op een rij") + st(WZ.length > 0 && WZ.every((w) => fotos[w.id]), `foto's Wazig (${WZ.filter((w) => fotos[w.id]).length}/${WZ.length})`) + st(SC.every((s) => !s.id || fotos[s.id]), `foto's Dichtst erbij (${SC.filter((s) => fotos[s.id]).length}/${SC.filter((s) => s.id).length})`);
    const bord = roepLijst().length ? '<p class="menu-status menu-bord">🎙 Soundboard: ' + roepLijst().slice(0, ROEPTOETS.length).map((r, i) => `<span><b class="g-toets">${ROEPTOETS[i].toUpperCase()}</b>${esc(roepNaam(r))}</span>`).join('') + '</p>' : '';
    const knop = (it) => `<button class="ghost" data-i="${items.indexOf(it)}"><kbd>${it[0] ? it[0].toUpperCase() : ''}</kbd><span>${esc(it[1])}</span>${it.length > 4 ? `<em class="schuif${it[4] ? ' aan' : ''}">${it[4] ? 'aan' : 'uit'}</em>` : ''}</button>`;
    const groep = (g) => items.filter((it) => it[3] === g).map(knop).join('');
    const n = Object.keys(players).length;
    d.innerHTML = `<div class="modal-box menu"><h2>Menu</h2>
      <div class="menu-kop">
        <p class="menu-code"><b>${esc(room)}</b><span>${n} ${n === 1 ? 'speler' : 'spelers'} binnen</span></p>
        <button class="menu-link" data-i="${items.findIndex((it) => it[3] === 'link')}"><span>Meedoen:</span><b>${esc(kortURL)}</b><kbd>K</kbd><i>kopieer</i></button>
      </div>
      <div class="menu-lijst">${groep('show')}</div>
      ${bord}
      <details class="menu-meer"><summary><kbd>I</kbd>⚙️ Instellingen</summary>
        <div class="menu-lijst">${groep('inst')}</div>
        <p class="menu-status">${status}</p>
        <p class="menu-status">${esc(geluidStatus())}</p>
      </details>
      <div class="modal-btns"><button class="primary" data-sluit>Sluiten</button></div></div>`;
    document.body.appendChild(d);
    const sluit = () => { d.remove(); document.removeEventListener('keydown', toets, true); };
    const doe = (i) => { sluit(); items[i][2](); };
    // Instellingen open: schuif het venster door, zodat de onderste knoppen in beeld komen.
    d.querySelector('.menu-meer').addEventListener('toggle', (e) => { if (e.target.open) { const b = d.querySelector('.modal-box'); b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); } });
    const toets = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase(), i = items.findIndex((it) => it[0] === k);
      e.stopPropagation(); e.preventDefault();
      if (k === 'escape' || k === 'a') sluit(); else if (k === 'i') { const m = d.querySelector('.menu-meer'); m.open = !m.open; } else if (k && i >= 0) doe(i);
    };
    document.addEventListener('keydown', toets, true);
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (e.target === d || (b && 'sluit' in b.dataset)) return sluit();
      if (b && b.dataset.i) doe(Number(b.dataset.i));
    });
  }
  $('#btn-new').onclick = (e) => { e.currentTarget.blur(); menu(); };
  // Muziek: de presentator kiest een bestand van zijn eigen computer. Het
  // wordt alleen in deze browser bewaard en nergens naartoe geüpload.
  const muziek = new Audio();
  Geluid.eigen(muziek);
  let heeftMuziek = false, muziekNaam = '';
  const kiezer = $('#muziek-file'), mknop = $('#btn-music');
  const opslag = () => new Promise((ok, fail) => {
    const r = indexedDB.open('show-muziek', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
  function zetMuziek(file) {
    muziek.src = URL.createObjectURL(file);
    heeftMuziek = true;
    muziekNaam = file.name;
    mknop.title = `Eigen muziek: ${file.name}. Klik voor een ander nummer`;
    mknop.classList.add('on');
    muziek.onerror = () => melding(`⚠️ "${file.name}" is geen afspeelbaar muziekbestand. Kies een ander nummer via het menu (A).`);
  }
  const speel = () => Geluid.nieuwNummer();
  opslag().then((d) => {
    const q = d.transaction('f').objectStore('f').get('muziek');
    q.onsuccess = () => { if (q.result) { zetMuziek(q.result); speel(); } };
  }).catch(() => {});
  kiezer.onchange = () => {
    const f = kiezer.files[0];
    if (!f) return;
    zetMuziek(f); speel();
    opslag().then((d) => d.transaction('f', 'readwrite').objectStore('f').put(f, 'muziek')).catch(() => {});
  };
  // Eén regel die zegt wat het geluid nu doet, om snel te zien waarom het stil is.
  function geluidStatus() {
    const t = Geluid.toestand(), g = Geluid.inst, d = [];
    d.push(g.dempen ? 'ALLES GEDEMPT (druk op M)' : 'niet gedempt');
    d.push(`muziekvolume ${Math.round(g.volMuziek * 100)}%`);
    d.push(t.ctx === 'running' ? 'effecten aan' : `EFFECTEN NOG NIET GESTART (${t.ctx}; druk op een toets)`);
    d.push(`effectvolume ${Math.round(g.volFx * 100)}%`);
    if (t.els) d.push(`geluidsbestanden: ${t.els}`);
    d.push(`quizmuziek: ${t.quiz === 'geen' ? 'via de effecten' : t.quiz}`);
    if (!heeftMuziek) d.push('GEEN EIGEN MUZIEK GEKOZEN (kies een nummer in dit menu)');
    else {
      let s = `eigen muziek "${muziekNaam}": `;
      if (t.fout) s += 'BESTAND NIET AF TE SPELEN';
      else if (t.wil !== 'eigen') s += 'wacht, hoort niet bij dit scherm';
      else if (t.pauze) s += t.blok ? `DOOR DE BROWSER TEGENGEHOUDEN (${t.blok})` : 'STAAT STIL';
      else s += `speelt, volume ${Math.round(t.vol * 100)}%`;
      d.push(s);
    }
    if (t.synth) d.push(`ingebouwde muziek: ${t.synth}`);
    return 'Geluid nu: ' + d.join(' · ');
  }
  mknop.onclick = (e) => { e.currentTarget.blur(); kiezer.click(); };
  // Scorebordgeluid: ook een eigen bestand, op dezelfde manier alleen in deze browser bewaard.
  const skiezer = document.createElement('input');
  skiezer.type = 'file'; skiezer.accept = 'audio/*'; skiezer.hidden = true;
  document.body.appendChild(skiezer);
  const EIGEN = { scorebord: 'Geluid bij het scorebord', aftel: 'Eigen aftelgeluid (in plaats van het standaardgeluid)', eindstand: 'Geluid bij de eindstand', klok: 'Geluid bij de laatste 5 seconden van de klok in een vraag',
    'bonus-roffel': 'Tromgeroffel bij een bonusprijs (bonus-roffel.mp3)', 'bonus-tada': 'Tada bij een bonusprijs (bonus-tada.mp3)',
    'bonus-finale': 'Spanningsmuziek bij een bonusprijs, zolang het zoeklicht zoekt (bonus-finale.mp3)', 'bonus-val': 'Spanningsmuziek bij het wegvallen tot de laatste drie (bonus-val.mp3)',
    'bonus-podium': 'Spanningsmuziek bij het groeiende podium (bonus-podium.mp3)', 'bonus-klap': 'Eindklap op de winnaar, in plaats van de tada (bonus-klap.mp3)' };
  const namen = {};
  opslag().then((d) => {
    Object.keys(EIGEN).forEach((naam) => {
      const q = d.transaction('f').objectStore('f').get(naam);
      q.onsuccess = () => { if (q.result) { namen[naam] = q.result.name; Geluid.laad(naam, q.result); } };
    });
  }).catch(() => {});
  // Roepjes: korte losse geluiden die op het titelscherm af en toe willekeurig over de muziek heen klinken.
  // Net als de muziek staan ze alleen in deze browser. Elk geluidsbestand met een onbekende naam wordt een roepje.
  const roepen = [];
  const roepId = (id) => 'roep-' + id.replace(/^roep-/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const zetRoep = (id, f) => { if (!roepen.includes(id)) roepen.push(id); Geluid.laad(id, f); };
  opslag().then((d) => {
    const st = d.transaction('f').objectStore('f'), k = st.getAllKeys(), v = st.getAll();
    v.onsuccess = () => k.result.forEach((id, i) => { if (/^roep-/.test(id) && v.result[i]) zetRoep(id, v.result[i]); else if (/^geluid-/.test(id) && v.result[i]) Geluid.laad(id, v.result[i]); });
  }).catch(() => {});
  function wisRoepen() {
    opslag().then((d) => { const t = d.transaction('f', 'readwrite'); roepen.forEach((id) => t.objectStore('f').delete(id)); t.oncomplete = () => location.reload(); }).catch(() => {});
  }
  // Soundboard: de roepjes zitten op de bovenste rij toetsen, op alfabet. Jij bepaalt wanneer ze klinken.
  const ROEPTOETS = 'qwertyuop';
  const isStem = (id) => /^roep-stem-/.test(id);
  const roepLijst = () => roepen.filter((id) => !isStem(id)).sort();       // stemmen horen bij een scherm, niet op het soundboard
  const roepNaam = (id) => id.slice(5).replace(/-/g, ' ');
  function roepToets(k) {
    const i = ROEPTOETS.indexOf(k), id = i < 0 ? '' : roepLijst()[i];
    if (!id) return false;
    if (Geluid.heeft(id)) Geluid.cue(id);
    return true;
  }
  skiezer.onchange = () => {
    const f = skiezer.files[0], naam = skiezer.dataset.naam;
    if (!f || !EIGEN[naam]) return;
    namen[naam] = f.name;
    Geluid.laad(naam, f);
    opslag().then((d) => d.transaction('f', 'readwrite').objectStore('f').put(f, naam)).catch(() => {});
    melding('Geladen: ' + f.name);
    const st = $('#g-' + naam); if (st) st.textContent = f.name;
    skiezer.value = '';
  };
  window.addEventListener('geluidfout', (e) => melding('Dit bestand kan de browser niet afspelen (' + (EIGEN[e.detail] || e.detail) + '). Probeer een mp3.'));
  function wisEigen(naam) {
    opslag().then((d) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').delete(naam); t.oncomplete = () => location.reload(); }).catch(() => {});
  }
  // Foto's bij de nieuwsfeiten: net als de muziek alleen in deze browser
  // bewaard en nergens naartoe geüpload. Bestandsnaam = id van het feit.
  const fkiezer = $('#fotos-file'), fknop = $('#btn-fotos');
  const fopslag = () => new Promise((ok, fail) => {
    const r = indexedDB.open('show-fotos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
  function toonFotos() {
    bouwWR();
    const n = window.TIJDLIJN.filter((e) => fotos[e.id]).length;
    fknop.classList.toggle('on', n > 0);
    fknop.title = n ? `${n} van ${window.TIJDLIJN.length} foto's geladen. Klik om andere te kiezen` : "Kies de foto's bij de nieuwsfeiten van je computer";
    screenKey = ''; render();
  }
  const zetFoto = (id, blob) => { if (fotos[id]) URL.revokeObjectURL(fotos[id]); fotos[id] = URL.createObjectURL(blob); };
  fopslag().then((d) => {
    const st = d.transaction('f').objectStore('f');
    const k = st.getAllKeys(), v = st.getAll();
    v.onsuccess = () => { k.result.forEach((id, i) => zetFoto(id, v.result[i])); toonFotos(); };
  }).catch(() => {});
  // ---------- materiaal: foto's en geluiden in één keer laden, of alles in één bestand opslaan om te delen ----------
  const SOORT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', aac: 'audio/aac' };
  const uitgang = (naam) => ((naam || '').match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
  const fotoId = (id) => /^(wrapped|kinderfoto|emoji|plaatje)-./.test(id) || EV[id] || (window.WAZIG || []).some((w) => w.id === id) || (window.SCHAT || []).some((s) => s.id === id);
  const crc32 = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return (u8) => { let c = ~0; for (let i = 0; i < u8.length; i++) c = t[(c ^ u8[i]) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  })();
  async function maakZip(lijst) {
    const enc = new TextEncoder(), delen = [], cd = [];
    let pos = 0;
    for (const [naam, blob] of lijst) {
      const data = new Uint8Array(await blob.arrayBuffer()), n = enc.encode(naam), crc = crc32(data);
      const kop = new DataView(new ArrayBuffer(30));
      kop.setUint32(0, 0x04034b50, true); kop.setUint16(4, 20, true); kop.setUint16(6, 0x800, true); kop.setUint16(12, 0x21, true);
      kop.setUint32(14, crc, true); kop.setUint32(18, data.length, true); kop.setUint32(22, data.length, true); kop.setUint16(26, n.length, true);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, n.length, true); c.setUint32(42, pos, true);
      delen.push(kop, n, data); cd.push(c, n); pos += 30 + n.length + data.length;
    }
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, lijst.length, true); e.setUint16(10, lijst.length, true);
    e.setUint32(12, cd.reduce((s, x) => s + x.byteLength, 0), true); e.setUint32(16, pos, true);
    return new Blob([...delen, ...cd, e], { type: 'application/zip' });
  }
  async function leesZip(file) {
    const buf = await file.arrayBuffer(), dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder(), uit = [];
    let e = buf.byteLength - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('geen zip');
    let p = dv.getUint32(e + 16, true);
    for (let i = dv.getUint16(e + 10, true); i > 0; i--) {
      const methode = dv.getUint16(p + 10, true), groot = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), lok = dv.getUint32(p + 42, true);
      const naam = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
      const kort = naam.split('/').pop();
      if (!kort || kort[0] === '.' || naam.includes('__MACOSX')) continue;
      const start = lok + 30 + dv.getUint16(lok + 26, true) + dv.getUint16(lok + 28, true);
      let blob = new Blob([u8.subarray(start, start + groot)]);
      if (methode === 8) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      else if (methode !== 0) continue;
      uit.push(new File([blob], kort, { type: SOORT[uitgang(kort)] || '' }));
    }
    return uit;
  }
  // Bestandsnaam bepaalt wat het is: muziek, scorebord, eindstand, aftel, klok, of het id van een foto.
  async function laadBestanden(lijst) {
    let alle = [];
    for (const f of lijst) {
      if (uitgang(f.name) === 'zip') { try { alle = alle.concat(await leesZip(f)); } catch (e) { melding(`⚠️ "${f.name}" kan ik niet openen.`, 6000); } } else alle.push(f);
    }
    const nf = [], ng = [];
    let nw = -1;
    for (const f of alle.filter((x) => /^wrapped.*\.json$/i.test(x.name))) {
      try { const v = leesWrapped(JSON.parse(await f.text())); localStorage.setItem('show-wrapped', JSON.stringify(v)); WJ = v; bouwWR(); nw = v.length; screenKey = ''; render(); }
      catch (e) { melding(`⚠️ "${f.name}" kan ik niet lezen. Klopt de opmaak?`, 7000); }
    }
    let nn = -1;
    for (const f of alle.filter((x) => /^namen.*\.txt$/i.test(x.name))) {
      EXTRA = leesNamen(await f.text()); localStorage.setItem('show-namen', JSON.stringify(EXTRA)); nn = EXTRA.length;
    }
    if (nn >= 0 && alle.length === 1) return melding(`Geladen: ${nn} extra namen voor de keuzelijst`, 5000);
    alle = alle.filter((x) => !/\.(json|txt)$/i.test(x.name));
    alle.forEach((f) => {
      let id = f.name.replace(/\.[^.]+$/, '').toLowerCase();
      if (/^audio\//.test(f.type) && /second-countdown|^klok/.test(id)) id = 'klok';
      if (id === 'muziek' || (alle.length === 1 && !heeftMuziek && /^audio\//.test(f.type) && !EIGEN[id] && !/^(roep|geluid)-/.test(id))) { zetMuziek(f); speel(); ng.push(['muziek', f]); }
      else if (EIGEN[id]) { namen[id] = f.name; Geluid.laad(id, f); ng.push([id, f]); }
      else if (/^geluid-/.test(id) && (/^audio\//.test(f.type) || /^(mp3|wav|m4a|ogg|aac)$/.test(uitgang(f.name)))) { const g = 'geluid-' + id.slice(7).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); Geluid.laad(g, f); ng.push([g, f]); }
      else if (/^audio\//.test(f.type) || /^(mp3|wav|m4a|ogg|aac)$/.test(uitgang(f.name))) { const r = roepId(id); if (r !== 'roep-') { zetRoep(r, f); ng.push([r, f]); } }
      else if (fotoId(id)) { zetFoto(id, f); nf.push([id, f]); }
    });
    if (nw >= 0 && !nf.length && !ng.length) return melding(`Geladen: ${nw} Wrappeds voor ronde 4`, 5000);
    if (!nf.length && !ng.length) return melding('Geen bestanden herkend. De naam van een bestand zegt wat het is, bijvoorbeeld muziek.mp3 of goud.jpg.', 7000);
    if (nf.length) { toonFotos(); fopslag().then((d) => { const st = d.transaction('f', 'readwrite').objectStore('f'); nf.forEach(([id, f]) => st.put(f, id)); }).catch(() => {}); }
    if (ng.length) opslag().then((d) => { const st = d.transaction('f', 'readwrite').objectStore('f'); ng.forEach(([id, f]) => st.put(f, id)); }).catch(() => {});
    melding(`Geladen: ${nf.length} foto's en ${ng.length} ${ng.length === 1 ? 'geluid' : 'geluiden'}${nw >= 0 ? ` en ${nw} Wrappeds` : ''}`, 5000);
  }
  fkiezer.onchange = () => { const l = [...fkiezer.files]; fkiezer.value = ''; if (l.length) laadBestanden(l); };
  const alles = (open) => open().then((d) => new Promise((ok) => {
    const st = d.transaction('f').objectStore('f'), k = st.getAllKeys(), v = st.getAll();
    v.onsuccess = () => ok(k.result.map((id, i) => [id, v.result[i]]));
    v.onerror = () => ok([]);
  })).catch(() => []);
  async function bewaarMateriaal() {
    const lijst = (await alles(fopslag)).concat(await alles(opslag)).filter(([, b]) => b)
      .map(([id, b]) => [`${id}.${uitgang(b.name) || Object.keys(SOORT).find((x) => SOORT[x] === b.type) || 'bin'}`, b]);
    if (!lijst.length) return melding('Er is nog niets geladen in deze browser.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await maakZip(lijst));
    a.download = '2026-show-materiaal.zip';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    melding(`Opgeslagen: 2026-show-materiaal.zip met ${lijst.length} bestanden. Kijk in je map Downloads.`, 7000);
  }
  fknop.onclick = (e) => { e.currentTarget.blur(); fkiezer.click(); };
  function toggleScores() {
    if (state.titelscherm || ['welkom', 'end', 'question', 'aftel'].includes(state.phase)) return;
    state.showScores = !state.showScores; save();
  }
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  }
  // Noodknop: valt het geluid weg, dan zet R alles opnieuw aan (dempen uit, geluidssysteem opnieuw gestart, muziek weer aan).
  function herstelGeluid() {
    Geluid.herstel();
    muziekVanaf = 0;
    Geluid.muziek(gewenst());
    const w = gewenst();
    melding('🔄 Geluid opnieuw gestart' + (w === 'eigen' ? (heeftMuziek ? ': je muziek speelt weer' : '. Er is nog geen muzieknummer gekozen (menu → Instellingen)') : w ? ': de quizmuziek speelt weer' : '. Hier is het even stil; de muziek komt zo terug'), 5000);
  }
  // Dempen en het geluidspaneel
  const dknop = $('#btn-dempen');
  const dbadge = document.createElement('div');
  dbadge.id = 'dempbadge'; dbadge.textContent = '🔇 Geluid staat uit · M = weer aan'; dbadge.hidden = true;
  document.body.appendChild(dbadge);
  const toonDempen = () => { dknop.textContent = Geluid.inst.dempen ? '🔇 Gedempt' : '🔊 Dempen'; dknop.classList.toggle('on', Geluid.inst.dempen); dbadge.hidden = !Geluid.inst.dempen; };
  Geluid.bij(toonDempen); toonDempen();
  function dempen() {
    Geluid.zet({ dempen: !Geluid.inst.dempen });
    melding(Geluid.inst.dempen ? '🔇 Geluid uit' : '🔊 Geluid aan');
  }
  dknop.onclick = (e) => { e.currentTarget.blur(); dempen(); };
  const CUE_NAMEN = { 'bonus-roffel': '🥁 Bonus-roffel', 'bonus-tada': '🎉 Bonus-tada', 'bonus-finale': '🎻 Bonus-spanning', 'bonus-val': '🎻 Wegval-spanning', 'bonus-podium': '🎻 Podium-spanning', 'bonus-klap': '💥 Eindklap', klok: 'Klok laatste 5 s', aftel: 'Aftelgeluid', scorebord: 'Scorebord', eindstand: 'Eindstand', ronde: 'Nieuwe ronde', sting: 'Ronde-start', vraag: 'Vraag verschijnt', goed: 'Goed', fout: 'Fout', score: 'Score',
    tussenstand: 'Tussenstand', finale: 'Finale', winnaar: 'Winnaar', tel: 'Tel (gemaakt)', go: 'GO! (gemaakt)' };
  function geluidspaneel() {
    if ($('.modal')) return;
    const g = Geluid.inst, d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = `<div class="modal-box geluid">
      <h2>Geluid</h2>
      <label class="g-rij"><i></i><span>Muziek</span>
        <input type="range" min="0" max="100" data-v="volMuziek" value="${Math.round(g.volMuziek * 100)}"></label>
      <label class="g-rij"><i></i><span>Geluidseffecten</span>
        <input type="range" min="0" max="100" data-v="volFx" value="${Math.round(g.volFx * 100)}"></label>
      <label class="g-rij"><input type="checkbox" data-k="aftellen" ${g.aftellen ? 'checked' : ''}><span>Aftellen: ${AFTEL} tellen voor de eerste vraag, ${AFTEL_KORT} voor elke volgende</span></label>
      <p class="menu-status">Geluid helemaal uit of aan doe je met M.</p>
      ${Object.keys(EIGEN).map((naam) => `<p class="g-kop">${EIGEN[naam]}</p>
      <div class="g-rij g-bestand"><button class="ghost" data-kies="${naam}">Kies bestand…</button><span id="g-${naam}">${Geluid.gekozen(naam) ? esc(namen[naam] || 'Geladen') : 'Niets gekozen'}</span>
        ${Geluid.gekozen(naam) ? `<button class="ghost" data-wis="${naam}">Weghalen</button>` : ''}</div>`).join('')}
      <p class="g-kop">Soundboard: roepjes onder de toetsen Q W E R T Y (werkt op elk scherm)</p>
      <div class="g-rij g-bestand"><span>${roepen.length ? roepen.length + ' geladen. Druk op de toets, of klik hieronder om te testen.' : 'Nog geen. Laad ze met Materiaal laden (D).'}</span>
        ${roepen.length ? '<button class="ghost" data-wisroep="1">Alle weghalen</button>' : ''}</div>
      <div class="g-test">${roepLijst().map((r, i) => `<button class="ghost" data-cue="${r}">${ROEPTOETS[i] ? '<b class="g-toets">' + ROEPTOETS[i].toUpperCase() + '</b> ' : ''}${esc(roepNaam(r))}</button>`).join('')}${roepen.filter(isStem).sort().map((r) => `<button class="ghost" data-cue="${r}">🎙 ${esc(roepNaam(r))}</button>`).join('')}</div>
      <p class="g-kop">Geluidstest</p>
      <div class="g-test">${['scorebord', 'eindstand', 'klok', 'bonus-roffel', 'bonus-tada', 'bonus-finale', 'bonus-val', 'bonus-podium', 'bonus-klap'].filter((c) => Geluid.gekozen(c)).concat(Geluid.cues).map((c) => `<button class="ghost" data-cue="${c}">${CUE_NAMEN[c] || c}</button>`).join('')}
        <button class="ghost" data-track="quiz">Quizmuziek</button><button class="ghost" data-track="spanning">Laatste 10 seconden</button></div>
      <div class="modal-btns"><button class="primary" data-sluit>Sluiten</button></div></div>`;
    document.body.appendChild(d);
    let proef = null;
    const sluit = () => { if (proef) Geluid.muziek(gewenst()); d.remove(); document.removeEventListener('keydown', toets, true); };
    const toets = (e) => { if (e.key === 'Escape' || e.key.toLowerCase() === 'l') { e.stopPropagation(); e.preventDefault(); sluit(); } };
    document.addEventListener('keydown', toets, true);
    d.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.k) Geluid.zet({ [el.dataset.k]: el.checked });
      if (el.dataset.v) Geluid.zet({ [el.dataset.v]: el.value / 100 });
    });
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (e.target === d || (b && 'sluit' in b.dataset)) return sluit();
      if (!b) return;
      b.blur();
      if (b.dataset.kies) { skiezer.dataset.naam = b.dataset.kies; return skiezer.click(); }
      if (b.dataset.wis) return wisEigen(b.dataset.wis);
      if (b.dataset.wisroep) return wisRoepen();
      if (b.dataset.cue) Geluid.cue(b.dataset.cue, 0, { i: 4, n: 5 });
      if (b.dataset.track) { proef = proef === b.dataset.track ? null : b.dataset.track; Geluid.muziek(proef || gewenst()); }
    });
  }
  $('#btn-geluid').onclick = (e) => { e.currentTarget.blur(); geluidspaneel(); };
  // Korte melding onderin beeld
  function melding(tekst, ms) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = tekst;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms || 2600);
  }
  function kopieerLink() {
    const ok = () => melding(`Link gekopieerd, plak hem in de groepsapp · code ${room}`);
    const mis = () => melding(`Kopiëren lukt niet. De link is ${joinURL.replace(/^https?:\/\//, '')}`, 9000);
    try { navigator.clipboard.writeText(joinURL).then(ok, mis); } catch (err) { mis(); }
  }
  // Logboek: de show schrijft op wat hij doet (elke toets, elk nieuw scherm, elke fout of hapering), in deze browser.
  // Loopt het scherm vast, dan staat na het verversen onder de B-toets wat er vlak daarvoor gebeurde.
  const LOGK = 'show-logboek';
  const logLees = () => { try { return JSON.parse(localStorage.getItem(LOGK) || '[]'); } catch (e) { return []; } };
  function log(wat) {
    try {
      const l = logLees();
      l.push([Date.now(), String(wat).slice(0, 140), [state.phase, state.ronde || 'rij', state.q || 0, state.showScores ? 'stand' : ''].join(' ').trim()]);
      localStorage.setItem(LOGK, JSON.stringify(l.slice(-150)));
    } catch (e) { /* opslag vol of geblokkeerd: dan geen logboek */ }
  }
  { const hart = Number(localStorage.getItem('show-hart') || 0);
    log(`pagina geladen · versie ${window.V || '?'}${hart ? ` · vorige keer voor het laatst actief ${Math.round((Date.now() - hart) / 1000)} s geleden` : ''}`); }
  let logTik = Date.now();
  setInterval(() => {
    const nu = Date.now(), gat = nu - logTik;
    logTik = nu;
    if (gat > 2500 && !document.hidden) log(`hapering: het scherm stond ${(gat / 1000).toFixed(1)} s stil`);
    try { localStorage.setItem('show-hart', String(nu)); } catch (e) { /* geen opslag */ }
  }, 500);
  window.addEventListener('error', (e) => log(`fout: ${e.message} (regel ${e.lineno || '?'})`));
  window.addEventListener('unhandledrejection', (e) => log(`fout: ${e.reason && e.reason.message ? e.reason.message : e.reason}`));
  document.addEventListener('keydown', (e) => { if (!e.repeat && !(e.target.matches && e.target.matches('input, textarea')) && !e.metaKey && !e.ctrlKey) log(`toets ${e.key === ' ' ? 'spatie' : e.key}${document.querySelector('.modal') ? ' (venster open)' : ''}`); }, true);
  function logboek() {
    if ($('.modal')) return;
    const d = document.createElement('div');
    d.className = 'modal';
    const tekst = logLees().slice(-60).map(([t, w, s]) => `${new Date(t).toLocaleTimeString('nl-NL')}  ${w}  [${s}]`).join('\n');
    d.innerHTML = `<div class="modal-box menu"><h2>Logboek</h2>
      <p class="menu-status">Wat de show het laatst deed, het nieuwste onderaan. Liep het scherm vast? Maak hier een schermfoto van.</p>
      <pre class="logboek">${esc(tekst)}</pre>
      <div class="modal-btns"><button class="primary" id="lb-kop">Kopieer</button><button class="ghost" id="lb-dicht">Sluiten</button></div></div>`;
    document.body.appendChild(d);
    const pre = d.querySelector('.logboek'); pre.scrollTop = pre.scrollHeight;
    const dicht = () => { d.remove(); document.removeEventListener('keydown', toets, true); };
    const toets = (e) => { if (e.key === 'Escape') dicht(); };
    document.addEventListener('keydown', toets, true);
    d.querySelector('#lb-dicht').onclick = dicht;
    d.querySelector('#lb-kop').onclick = () => { try { navigator.clipboard.writeText(tekst).then(() => melding('Logboek gekopieerd'), () => melding('Kopiëren lukt niet, maak een schermfoto')); } catch (e) { melding('Kopiëren lukt niet, maak een schermfoto'); } };
  }
  // Sneltoetsen: de knoppenbalk is verborgen, alles gaat met het toetsenbord.
  let laatsteStap = 0;
  document.addEventListener('keydown', (e) => {
    if ((e.target.matches && e.target.matches('input, textarea')) || document.querySelector('.modal')) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'arrowright' || k === 'enter' || k === 'h') {
      // Ingedrukt houden of razendsnel achter elkaar drukken telt niet mee: hooguit één stap per 0,3 s.
      // Anders stapelen schermen, geluiden en opslaan zich op en loopt de browser vast.
      e.preventDefault();
      const nu = Date.now();
      if (e.repeat || nu - laatsteStap < 300) return;
      laatsteStap = nu; next();
    }
    else if (k === 'z') titelscherm();
    else if (k === 'a') menu();
    else if (k === 'n') springMenu();
    else if (k === 'arrowleft') { e.preventDefault(); vorige(); }
    else if (k === 'd') fkiezer.click();
    else if (k === 'f') fullscreen();
    else if (k === 'g') toggleScores();
    else if (k === 'k') kopieerLink();
    else if (k === 'l') geluidspaneel();
    else if (k === 'm') dempen();
    else if (k === 'x') herstelGeluid();
    else if (k === 'b') logboek();
    else if (k === 's' && isG() && (state.phase === 'question' || state.phase === 'reveal')) speelGeluid();
    else if (roepToets(k)) e.preventDefault();
    else if (k === 'j') document.body.classList.toggle('balk');
  });
  if (!sessionStorage.getItem('show-tip')) {
    sessionStorage.setItem('show-tip', '1');
    setTimeout(() => melding('A = menu met alle knoppen · Z = naar de lobby · H = verder', 7000), 800);
  }
  stage.addEventListener('click', async (e) => {
    const chip = e.target.closest('.chip');
    if (chip) {
      const pid = chip.dataset.pid, p = players[pid];
      if (!p) return;
      const ja = await dialoog(`${p.naam} uit de show verwijderen?`,
        [{ label: 'Annuleer', waarde: null }, { label: 'Verwijder', waarde: true, primair: true }]);
      if (ja) DB.set(`${base}/players/${pid}`, null);
      return;
    }
    const row = e.target.closest('.score-row, .pod[data-pid]');
    if (row) {
      const p = players[row.dataset.pid];
      if (!p) return;
      const n = await dialoog(`Punten voor ${p.naam}. Gebruik een min om punten af te pakken.`,
        [{ label: 'Annuleer', waarde: null }, { label: 'Toepassen', waarde: true, primair: true }], 50);
      if (!n) return;
      const scores = state.scores || {};
      scores[row.dataset.pid] = (scores[row.dataset.pid] || 0) + n;
      state.scores = scores; save();
    }
  });

  render();
})();

// ---------- klokje linksboven: hoe laat het is en hoe lang nog tot het nieuwe jaar ----------
(function () {
  const el = document.createElement('div');
  el.id = 'tijd';
  document.body.appendChild(el);
  function teken() {
    const nu = new Date(), uur = nu.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
    let rest;
    if (nu.getMonth() === 0 && nu.getDate() === 1) rest = `🎆 Gelukkig ${nu.getFullYear()}!`;      // op nieuwjaarsdag zelf
    else {
      const jaar = nu.getFullYear() + 1, min = Math.max(1, Math.ceil((new Date(jaar, 0, 1) - nu) / 60000));
      const d = Math.floor(min / 1440), u = Math.floor((min % 1440) / 60), m = min % 60;
      rest = `nog ${d ? `${d} d ${u} u` : u ? `${u} u ${m} min` : `${m} min`} tot ${jaar}`;
    }
    const t = `<b>${uur}</b><span>${rest}</span>`;
    if (el.innerHTML !== t) el.innerHTML = t;
  }
  teken();
  setInterval(teken, 5000);
})();
