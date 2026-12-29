// Telefoonscherm van een speler: meedoen, avatar kiezen en antwoorden.
(async function () {
  const app = document.querySelector('#app');
  const S = window.SHOW;
  const EMOJI = ['🦊', '🐼', '🦄', '🐸', '🐙', '🦁', '🐧', '🐨', '🦖', '🐝', '🍕', '🍩',
    '🌮', '🍾', '🎸', '🚀', '👽', '🤖', '👻', '🤡', '🥳', '😎', '🧙', '🦸'];
  const KLEUR = ['#ef476f', '#ff9f1c', '#ffd166', '#06d6a0', '#118ab2', '#7b5cff', '#f15bb5', '#8d99ae'];

  if (await versieCheck('index.html')) return;
  // Proefmodus (index.html?proef=1): elk telefoonscherm los bekijken, zonder kamer, tv of server.
  const PROEF = new URLSearchParams(location.search).has('proef');
  if (PROEF) { DB.init = async () => {}; DB.get = async () => null; DB.set = async () => {}; DB.on = () => {}; }
  try { await DB.init(); } catch (e) {
    app.innerHTML = `<p class="loading">Kan geen verbinding maken. Probeer het opnieuw.</p>`;
    return;
  }

  const room = PROEF ? 'PROEF' : (new URLSearchParams(location.search).get('room') || '')
    .toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

  function codeForm(msg) {
    app.innerHTML = `<section class="join">
      <h1 class="logo">${esc(S.titel)}</h1>
      ${msg ? `<p class="error">${esc(msg)}</p>` : ''}
      <form id="cf">
        <label for="code">Welke code staat er op de tv?</label>
        <input id="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="ABCD" required>
        <button class="primary" type="submit">Verder</button>
      </form></section>`;
    app.querySelector('#cf').onsubmit = (e) => {
      e.preventDefault();
      location.search = '?room=' + encodeURIComponent(app.querySelector('#code').value.trim().toUpperCase());
    };
  }

  if (!room) return codeForm();
  const base = 'rooms/' + room;
  let state = PROEF ? { phase: 'lobby', v: window.V } : await DB.get(base + '/state');
  if (!state) return codeForm(`De code ${room} ken ik niet. Kijk nog even op de tv.`);

  if (/^[A-Z]{4}$/.test(state.naar || '')) return location.replace('index.html?room=' + state.naar + '&v=' + (window.V || ''));

  const pidKey = 'show-pid-' + room;
  let pid = PROEF ? 'proef' : localStorage.getItem(pidKey);
  let me = PROEF ? { naam: 'Jij', emoji: '🦊', kleur: '#7b5cff', t: 1 } : pid ? await DB.get(`${base}/players/${pid}`) : null;
  let players = {}, joined = false, listening = false, viewKey = '', tick = null, dicht = false, sleep = null;

  // ---------- meedoen ----------
  function joinForm() {
    joined = false; viewKey = '';
    const draft = { naam: '', emoji: EMOJI[Math.floor(Math.random() * EMOJI.length)],
      kleur: KLEUR[Math.floor(Math.random() * KLEUR.length)], foto: null };
    app.innerHTML = `<section class="join">
      <h1 class="logo">${esc(S.titel)}</h1>
      <form id="jf">
        <div id="preview" class="preview"></div>
        <div id="snijder" class="snijder" hidden>
          <canvas id="snij" width="240" height="240"></canvas>
          <label class="snij-zoom"><span>➖</span><input id="zoom" type="range" min="1" max="4" step="0.01" value="1"><span>➕</span></label>
          <p class="hint">Sleep de foto tot je goed in het rondje staat en zoom met de schuif</p>
        </div>
        <label for="naam">Hoe heet je vanavond?</label>
        <input id="naam" maxlength="14" autocomplete="off" placeholder="Je naam" required>
        <label>Kies je avatar</label>
        <div class="grid" id="emojis">${EMOJI.map((e) => `<button type="button" data-e="${e}">${e}</button>`).join('')}</div>
        <div class="colors" id="colors">${KLEUR.map((k) => `<button type="button" data-k="${k}" style="background:${k}" aria-label="kleur"></button>`).join('')}</div>
        <label>Of gebruik een foto van jezelf</label>
        <div class="foto-keuze">
          <label class="selfie">📸 Maak een selfie
            <input id="foto" type="file" accept="image/*" capture="user" hidden></label>
          <label class="selfie">🖼️ Kies een foto
            <input id="foto2" type="file" accept="image/*" hidden></label>
        </div>
        <button class="primary" type="submit">Ik doe mee!</button>
      </form></section>`;
    const paint = () => {
      app.querySelector('#preview').innerHTML = avatarHTML(draft, 'xl');
      app.querySelectorAll('#emojis button').forEach((b) => b.classList.toggle('on', !draft.foto && b.dataset.e === draft.emoji));
      app.querySelectorAll('#colors button').forEach((b) => b.classList.toggle('on', !draft.foto && b.dataset.k === draft.kleur));
    };
    app.querySelector('#emojis').onclick = (e) => { const b = e.target.closest('button'); if (b) { draft.emoji = b.dataset.e; draft.foto = null; paint(); } };
    app.querySelector('#colors').onclick = (e) => { const b = e.target.closest('button'); if (b) { draft.kleur = b.dataset.k; draft.foto = null; paint(); } };
    // Eigen foto: de speler schuift en zoomt zelf tot hij goed in het rondje staat.
    const snijder = app.querySelector('#snijder'), doek = app.querySelector('#snij'), zoom = app.querySelector('#zoom');
    let beeld = null, sx = 0, sy = 0, greep = null;
    const snij = () => {
      if (!beeld) return;
      const s = (240 / Math.min(beeld.width, beeld.height)) * Number(zoom.value);
      const w = beeld.width * s, h = beeld.height * s;
      sx = Math.max(-(w - 240) / 2, Math.min((w - 240) / 2, sx));      // nooit een lege rand in het rondje
      sy = Math.max(-(h - 240) / 2, Math.min((h - 240) / 2, sy));
      const c = doek.getContext('2d');
      c.fillStyle = '#000'; c.fillRect(0, 0, 240, 240);
      c.drawImage(beeld, 120 - w / 2 + sx, 120 - h / 2 + sy, w, h);
      draft.foto = doek.toDataURL('image/jpeg', 0.7);
    };
    const toonSnijder = (aan) => { snijder.hidden = !aan; app.querySelector('#preview').hidden = aan; };
    app.querySelector('#emojis').addEventListener('click', () => toonSnijder(false));
    app.querySelector('#colors').addEventListener('click', () => toonSnijder(false));
    zoom.oninput = snij;
    doek.addEventListener('pointerdown', (e) => { greep = { x: e.clientX, y: e.clientY, sx, sy }; try { doek.setPointerCapture(e.pointerId); } catch (err) { /* niet erg */ } });
    doek.addEventListener('pointermove', (e) => {
      if (!greep) return;
      const f = 240 / doek.getBoundingClientRect().width;      // schermpixels naar pixels van de foto
      sx = greep.sx + (e.clientX - greep.x) * f; sy = greep.sy + (e.clientY - greep.y) * f;
      snij();
    });
    ['pointerup', 'pointercancel'].forEach((n) => doek.addEventListener(n, () => { greep = null; }));
    app.querySelector('#foto').onchange = app.querySelector('#foto2').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => { beeld = img; sx = sy = 0; zoom.value = 1; toonSnijder(true); snij(); paint(); };
      img.onerror = () => { alert('Deze foto kan ik niet openen. Probeer een andere.'); };
      e.target.value = '';
      img.src = URL.createObjectURL(f);
    };
    app.querySelector('#jf').onsubmit = async (e) => {
      e.preventDefault();
      const naam = app.querySelector('#naam').value.trim().slice(0, 14);
      if (!naam) return;
      if (!pid) { pid = 'p' + Math.random().toString(36).slice(2, 10); localStorage.setItem(pidKey, pid); }
      me = { naam, emoji: draft.emoji, kleur: draft.kleur, t: Date.now() };
      if (draft.foto) me.foto = draft.foto;
      await DB.set(`${base}/players/${pid}`, me);
      start();
    };
    paint();
  }

  // ---------- spelen ----------
  const isE = () => state.ronde === 'emoji';          // Emoji Decode: werkt als Wazig!, met emoji's op de tv
  const isG = () => state.ronde === 'geluid';         // geluidsronde: werkt als Emoji Decode, met een geluid op de tv
  const isW = () => state.ronde === 'wazig' || isE() || isG();
  const isS = () => state.ronde === 'schat';
  const isP = () => state.ronde === 'wrap';          // ronde 4: Spotify Wrapped
  const isT = () => isW() || isP();                  // rondes waarin je een antwoord intypt
  const isL = () => state.ronde === 'top';           // ronde 5: de Top 10
  const ansKey = () => `show-ans-${room}-${state.spel || 0}-${isL() ? 't' : isS() ? 's' : isP() ? 'p' : isG() ? 'g' : isE() ? 'e' : isW() ? 'w' : ''}${state.q}`;
  const heeftNamen = () => isT() && Array.isArray(state.namen) && state.namen.length > 1;
  const plat = (s) => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  let wKeus = '';           // de naam die is aangetikt maar nog niet ingestuurd
  // Vier keuzes voor halve punten: de tv zet dat open (mcHalf), en je kiest er per vraag zelf voor. Eenmaal gekozen blijft het zo.
  const mcKan = () => !!(state.mcHalf && Array.isArray(state.mc) && state.mc.length);
  const mcZelf = () => mcKan() && localStorage.getItem(ansKey() + '-mc') === '1';
  const heeftMc = () => mcZelf() || !!(state.koop && state.koop[pid] && state.koop[pid].mc && Array.isArray(state.mc) && state.mc.length);
  const getal = (n) => Number(n).toLocaleString('nl-NL', { maximumFractionDigits: 2 });
  // "1.250", "1250", "12,5" en "12.5" worden allemaal begrepen.
  function leesGetal(t) {
    t = String(t).replace(/\s/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const n = Number(t);
    return t !== '' && isFinite(n) ? n : null;
  }
  let sGetal = null;        // ingestuurde schatting in de ronde Dichtst erbij!
  let tLijst = [];          // wat je hebt ingevuld in de ronde De Top 10
  let wTekst = null;        // ingestuurd antwoord in de ronde Wazig!
  const myScore = () => (state.scores && state.scores[pid]) || 0;

  // De rij zoals de speler hem nu heeft staan, en of hij is vastgezet.
  let orde = [], vast = false;
  const kaartHTML = (id) => {
    const e = EV[id];
    return `<li class="v-kaart" data-id="${esc(id)}">
      <span class="v-emo">${e.emoji}</span><b>${esc(e.kort || e.titel)}</b>
      <span class="v-greep" aria-hidden="true">☰</span></li>`;
  };
  function questionHTML() {
    return `<p class="s-vraag">Zet ze op volgorde</p>
      <p class="v-rand">⬆ Het eerst gebeurd</p>
      <ol class="v-lijst" id="lijst">${orde.map(kaartHTML).join('')}</ol>
      <p class="v-rand">⬇ Het meest recent</p>
      <div class="pbar"><i id="pbar"></i></div>
      <button class="primary" id="klaar">Klaar!</button>
      <p class="hint">Hou een kaart vast met je duim en sleep hem naar zijn plek</p>`;
  }

  // Voorbeeld voor de uitleg: vier feiten uit 2025, in de goede volgorde genummerd 0 t/m 3.
  const DEMO = [
    { emoji: '🇺🇸', titel: 'Trump wordt opnieuw beëdigd als president', maand: '20 januari' },
    { emoji: '⛪', titel: 'Leo XIV wordt de nieuwe paus', maand: '8 mei' },
    { emoji: '🗳️', titel: 'D66 wint de Tweede Kamerverkiezingen', maand: '29 oktober' },
    { emoji: '🏎️', titel: 'Lando Norris wordt wereldkampioen Formule 1', maand: '7 december' }
  ];
  const DEMO_STAPPEN = [
    { orde: [2, 0, 3, 1], tekst: 'Je krijgt steeds vier nieuwsfeiten, door elkaar.' },
    { orde: [0, 2, 3, 1], pak: 0, tekst: 'Hou een kaart vast met je duim en sleep hem naar zijn plek.' },
    { orde: [0, 1, 2, 3], pak: 1, tekst: 'Wat het eerst gebeurde zet je bovenaan. Het meest recente nieuws komt helemaal onderaan.' },
    { orde: [0, 1, 2, 3], druk: true, tekst: 'Tevreden? Druk op Klaar! Hoe sneller, hoe meer punten.' },
    { orde: [0, 1, 2, 3], goed: true, tekst: '🎉 Alles goed! Januari bovenaan, december onderaan.' },
    { orde: [0, 1, 2, 3], goed: true, tekst: `Elke kaart op de goede plek is ${Math.round(S.punten / 4)} punten. Alles goed is ${S.punten}, plus tot ${S.snelheidsbonus} extra voor snelheid.` }
  ];
  // Voorbeelden voor de andere rondes: zelfde doortik-uitleg als bij Op een rij, met een verzonnen raadsel dat niet in de show zit.
  const vbTv = (h) => `<div class="vb-tv"><small>📺 Op de tv</small>${h}</div>`;
  const vbIn = (t, knop) => `<div class="vb-in${t ? '' : ' leeg'}">${t || 'Jouw antwoord'}</div><div class="vb-knop">${knop || 'Stuur in'}</div>`;
  const vbGoed = (p) => `<div class="vb-goed">🎉 Goed! <b>+${p}</b></div>`;
  const vbKeuzes = (l, k) => `<div class="vb-half">½ Halve punten</div><div class="vb-keuzes">${l.map((t, i) => `<span class="${i === k ? 'aan' : ''}" style="--kl:${['#ffd166', '#4cc9f0', '#ff8fab', '#80ed99'][i]}">${t}</span>`).join('')}</div>`;
  const vbNamen = (l, k, letter) => `<div class="vb-in">🔍 ${letter}</div><div class="vb-namen">${l.map((t, i) => `<span class="${i === k ? 'aan' : ''}">${t}</span>`).join('')}</div>`;
  const vbEmo = vbTv('<div class="vb-emo">🧊 🚢 💔</div>'), vbOor = vbTv('<div class="vb-emo klein">🔊 <i>ding-dong…</i></div>');
  const vbFoto = (blur) => vbTv(`<div class="vb-foto" style="--b:${blur}">👶</div>`);
  const vbWrap = (n) => vbTv(`<div class="vb-wrap">${[['Topartiest', 'De Feestband'], ['Topnummer', 'Oud en Nieuw'], ['Minuten', '34.775']].map(([k, w], i) => `<p><small>${k}</small><b class="${i < n ? '' : 'dicht'}">${i < n ? w : '?'}</b></p>`).join('')}</div>`);
  const vbTop = (l, uit) => `<p class="vb-kop">De 4 grootste planeten</p><div class="vb-top">${l.map((t, i) => `<div class="${t ? 'vol' : ''}${uit ? ' u' + uit[i][0] : ''}"><b>${i + 1}</b><span>${t || 'Tik om te kiezen'}</span>${uit ? `<i>${uit[i][1]}</i>` : ''}</div>`).join('')}</div>`;
  const PT = `van ${S.punten + S.snelheidsbonus} naar ${S.snelheidsbonus}`;
  const UITLEG = {
    emoji: ['Emoji Decode', [
      [vbEmo, 'Op de tv komt een rijtje emoji\'s. Welke film, persoon, plaats of welk merk wordt ermee bedoeld?'],
      [vbEmo + vbIn('Titanic'), 'Typ hier je antwoord en stuur in. Je hebt één kans per raadsel.'],
      [vbEmo + vbGoed(132), `Hoe eerder goed, hoe meer punten: ${PT}. Let op je spelling: alleen één tikfoutje in een lang woord telt nog goed.`],
      [vbTv('<div class="vb-emo">🧊 🚢 💔</div><div class="vb-hint">💡 Welke film zoeken we?</div>'), 'De laatste 10 seconden komt er een hint bij.'],
      [vbEmo + vbKeuzes(['Frozen', 'Titanic', 'Jaws', 'Vaiana'], 1), 'Weet je het niet? Vraag dan 4 keuzes. Een goed antwoord levert dan de helft van de punten op.']]],
    geluid: ['Oren open!', [
      [vbOor, 'Op de tv hoor je een geluid. Waar komt het van, of wat gebeurt er?'],
      [vbOor + vbIn('deurbel'), 'Typ hier wat je hoort en stuur in. Je hebt één kans per geluid.'],
      [vbOor + vbGoed(128), `Hoe eerder goed, hoe meer punten: ${PT}. Let op je spelling: alleen één tikfoutje in een lang woord telt nog goed.`],
      [vbTv('<div class="vb-emo klein">🔊 <i>ding-dong…</i></div><div class="vb-hint">💡 Bij de voordeur</div>'), 'De laatste 10 seconden komt er een hint bij.'],
      [vbOor + vbKeuzes(['Fietsbel', 'Wekker', 'Deurbel', 'Magnetron'], 2), 'Weet je het niet? Vraag dan 4 keuzes. Een goed antwoord levert dan de helft van de punten op.']]],
    wazig: ['Wazig!', [
      [vbFoto('.55rem'), 'Op de tv komt een wazige kinderfoto die langzaam scherp wordt. Van wie is hij?'],
      [vbFoto('.35rem') + vbNamen(['Kees', 'Koen', 'Karin'], -1, 'K'), 'Typ hier de eerste letter van de naam. Je ziet dan alle namen met die letter.'],
      [vbFoto('.2rem') + vbNamen(['Kees', 'Koen', 'Karin'], 1, 'K') + '<div class="vb-knop">Stuur in: Koen</div>', 'Tik de naam aan en stuur in. Je hebt één kans per foto.'],
      [vbFoto('0') + vbGoed(141), `Hoe eerder goed, hoe meer punten: ${PT}. Wachten tot de foto scherp is kost dus punten.`]]],
    wrap: ['Spotify Wrapped', [
      [vbWrap(1), 'Op de tv komt iemands Spotify Wrapped. De gegevens gaan één voor één open.'],
      [vbWrap(2) + vbNamen(['Kees', 'Koen', 'Karin'], 2, 'K') + '<div class="vb-knop">Stuur in: Karin</div>', 'Van wie is hij? Typ de eerste letter, tik de naam aan en stuur in. Je hebt één kans.'],
      [vbWrap(2) + vbGoed(137), `Hoe eerder goed, hoe meer punten: ${PT}.`],
      [vbWrap(3) + '<div class="vb-goed stil">🤫 Dit is die van jou!</div>', 'Is het die van jou? Laat niets merken: jij krijgt punten voor iedereen die het niet raadt.']]],
    top: ['De Top 10', [
      [vbTop(['', '', '', '']), 'Op de tv komt een vraag naar een top 10. Jij vult hier alle plekken in. Dit voorbeeld heeft er maar vier.'],
      [vbTop(['Jupiter', 'Uranus', '', '']), 'Tik op een plek, zoek in de balk en kies. Zo vul je ze allemaal.'],
      [vbTop(['Jupiter', 'Uranus', 'Mars', 'Saturnus']), 'Wisselen kan tot de tijd om is: tik gewoon weer op een plek. Inleveren gaat vanzelf.'],
      [vbTop(['Jupiter', 'Uranus', 'Mars', 'Saturnus'], [['goed', '+50'], ['bijna', '+30'], ['fout', '0'], ['lijst', '+10']]), 'Precies goed: 50 punten. Eén plek ernaast: 30. Wel in de lijst maar verder weg: 10. Fout kost niets.']]]
  };
  const uitlegNu = () => UITLEG[state.ronde];
  // De speler tikt zelf door de uitleg.
  let demoN = 0;
  function demo() {
    const vb = document.querySelector('#vb');
    if (vb) {
      const st = uitlegNu()[1], n = Math.min(demoN, st.length - 1);
      vb.innerHTML = st[n][0];
      document.querySelector('#demo-t').textContent = st[n][1];
      document.querySelector('#demo-verder').textContent = n === st.length - 1 ? 'Nog een keer ↺' : 'Volgende ▶';
      document.querySelector('#demo-terug').disabled = n === 0;
      document.querySelector('#demo-dots').innerHTML = st.map((_, i) => `<i class="${i === n ? 'aan' : ''}"></i>`).join('');
      return;
    }
    const lijst = document.querySelector('#demo');
    if (!lijst) return;
    const s = DEMO_STAPPEN[demoN];
    const laatste = demoN === DEMO_STAPPEN.length - 1;
    document.querySelector('#demo-t').textContent = s.tekst;
    lijst.classList.toggle('goed', !!s.goed);
    document.querySelector('#demo-k').classList.toggle('druk', !!s.druk);
    document.querySelector('#demo-verder').textContent = laatste ? 'Nog een keer ↺' : 'Volgende ▶';
    document.querySelector('#demo-terug').disabled = demoN === 0;
    document.querySelector('#demo-dots').innerHTML = DEMO_STAPPEN.map((_, i) => `<i class="${i === demoN ? 'aan' : ''}"></i>`).join('');
    [...lijst.children].forEach((li) => {
      const d = Number(li.dataset.d);
      li.style.setProperty('--p', s.orde.indexOf(d));
      li.classList.toggle('pak', s.pak === d);
    });
  }

  // Gifje bij de uitslag. Welke lijst je krijgt hangt af van je plek op die vraag (dat rekent de tv uit);
  // binnen de lijst krijgt elke speler per vraag een ander gifje, maar steeds hetzelfde zolang het scherm staat.
  const GIFS = window.SHOW.gifs || {};
  function gifVan(soort) {
    const lijst = (GIFS[soort] || []).filter(Boolean);
    if (!lijst.length) return '';
    let h = 0;
    for (const c of `${pid}|${state.ronde || ''}|${state.q}|${state.spel || ''}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return lijst[h % lijst.length];
  }
  // Tijdens de vraag halen we alvast de gifjes op die deze speler straks kan krijgen.
  let gehaald = '';
  function gifsKlaarzetten() {
    const k = `${state.ronde || ''}|${state.q}|${state.spel || ''}`;
    if (k === gehaald) return;
    gehaald = k;
    Object.keys(GIFS).forEach((s) => { const u = gifVan(s); if (u) new Image().src = u; });
  }
  function uitslagBeeld(r, emoji) {
    const u = r && r.snelste ? gifVan('snelste') || gifVan('top') : gifVan((r && r.niveau) || 'slecht');
    if (!u) return `<div class="big">${emoji}</div>`;
    return `<div class="uitslag-gif"><img src="${esc(u)}" alt="" onerror="this.parentNode.outerHTML='<div class=&quot;big&quot;>${emoji}</div>'"></div>`;
  }
  // Regeltje onder de uitslag: was je de snelste, en op welke plek stond je op deze vraag?
  const reeksTekst = (r) => { const n = state.reeks && state.reeks[pid]; return n ? `<p class="snelste">🔥 ${n} op rij goed!${r && r.reeks ? ` +${r.reeks} bonus` : ''}</p>` : ''; };
  const plekTekst = (r) => (!r ? '' : reeksTekst(r) + (r.snelste ? '<p class="snelste">⚡ Je was de snelste!</p>' : '')
    + (r.plek && r.van > 1 ? `<p class="sub plek">Plek ${r.plek} van ${r.van} op ${isG() ? 'dit' : 'deze'} ${isL() ? 'lijst' : isS() ? 'vraag' : isP() ? 'Wrapped' : isG() ? 'geluid' : isE() ? 'emoji' : isW() ? 'foto' : 'rij'}</p>` : ''));

  function schatVraagHTML() {
    const s = state.s || {};
    return `<p class="s-vraag">${esc(s.vraag || '')}</p>
      <form class="sc-form" id="sc-form">
        <div class="sc-veld"><input id="sc-in" inputmode="decimal" maxlength="12" autocomplete="off" placeholder="Jouw schatting" enterkeyhint="send"><span>${esc(s.eenheid || '')}</span></div>
        <button class="primary" type="submit">Stuur in</button>
      </form>
      <div class="pbar"><i id="pbar"></i></div>
      <p class="hint" id="sc-hint"></p>`;
  }
  function scMark() {
    const f = app.querySelector('#sc-form');
    if (!f) return;
    const op = sGetal != null || dicht;
    f.querySelector('input').disabled = f.querySelector('button').disabled = op;
    if (sGetal != null) f.querySelector('input').value = getal(sGetal);
    app.querySelector('#sc-hint').textContent = sGetal != null ? 'Ingestuurd ✓ Kijk naar de tv' : dicht ? 'Tijd is om'
      : 'Je hebt één kans. Wie er het dichtst bij zit, krijgt de meeste punten.';
  }

  // De Top 10: tien genummerde plekken. Tik op een plek, zoek in de balk en kies; tot de tijd om is mag je wisselen.
  const tMax = () => (state.w && state.w.max) || 10;
  const tOpties = () => (window.OPTIES && state.w && window.OPTIES[state.w.opt]) || null;
  const tPunt = () => (state.w && state.w.punt) || [50, 30, 10];
  let tActief = 0;          // de plek waar je volgende keuze terechtkomt
  const tLeeg = () => Array.from({ length: tMax() }, () => '');
  function tVolgende(vanaf) {
    for (let k = 0; k < tMax(); k++) { const i = (vanaf + k) % tMax(); if (!tLijst[i]) return i; }
    return vanaf % tMax();
  }
  function topVraagHTML() {
    const w = state.w || {}, pt = tPunt();
    return `<p class="s-vraag">${esc(w.vraag || '')}</p>
      <p class="sub tp-sub">Precies goed <b>${pt[0]}</b> · één plek ernaast <b>${pt[1]}</b> · wel in de lijst <b>${pt[2]}</b></p>
      <div class="tp-zoek">
        <input id="tp-in" maxlength="40" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
        <div class="wz-namen" id="tp-sug"></div>
      </div>
      <div class="tp-plekken" id="tp-plekken"></div>
      <div class="pbar"><i id="pbar"></i></div>
      <p class="hint" id="tp-hint"></p>`;
  }
  function tpSug() {
    const inp = app.querySelector('#tp-in'), doos = app.querySelector('#tp-sug');
    if (!inp || !doos) return;
    const z = plat(inp.value), opt = tOpties();
    let lijst = [];
    if (z && !dicht) {
      if (opt) {
        const begin = [], rest = [];
        opt.forEach((o) => {
          const k = plat(o);
          if (k.startsWith(z) || o.split(/[^A-Za-zÀ-ÿ0-9']+/).some((d) => plat(d).startsWith(z))) begin.push(o);
          else if (z.length >= 3 && k.includes(z)) rest.push(o);
        });
        lijst = begin.concat(rest).slice(0, 12);
      } else lijst = [inp.value.trim().slice(0, 40)];
    }
    doos.innerHTML = lijst.map((o) => `<button type="button" class="wz-naam${tLijst.includes(o) ? ' al' : ''}" data-sug="${esc(o)}">${esc(o)}</button>`).join('')
      || (z && !dicht ? '<p class="tp-niets">Staat niet in de keuzelijst</p>' : '');
  }
  function tpMark() {
    const doos = app.querySelector('#tp-plekken');
    if (!doos) return;
    if (tLijst.length !== tMax()) tLijst = tLeeg().map((x, i) => tLijst[i] || '');
    const n = tLijst.filter(Boolean).length, inp = app.querySelector('#tp-in');
    doos.classList.toggle('vast', dicht);
    const hf = state.w && state.w.helften;
    doos.innerHTML = tLijst.map((t, i) => `${hf && i % 5 === 0 ? `<p class="tp-kop">${esc(hf[i / 5])}</p>` : ''}<div class="tp-plek${i === tActief && !dicht ? ' actief' : ''}${t ? ' vol' : ''}" data-plek="${i}"><b>${hf ? i % 5 + 1 : i + 1}</b><span>${t ? esc(t) : i === tActief && !dicht ? 'zoek hierboven' : ''}</span>${t && !dicht ? `<button type="button" data-tpweg="${i}" aria-label="Weghalen">×</button>` : ''}</div>`).join('');
    inp.disabled = dicht;
    inp.placeholder = dicht ? 'Tijd is om' : hf ? `🔍 ${hf[tActief < 5 ? 0 : 1]} ${tActief % 5 + 1}: typ om te zoeken` : `🔍 Plek ${tActief + 1}: typ om te zoeken`;
    if (dicht) app.querySelector('#tp-sug').innerHTML = '';
    app.querySelector('#tp-hint').textContent = dicht ? 'Tijd is om. Kijk naar de tv' : n >= tMax() ? 'Alle tien ingevuld. Tik op een plek om te wisselen.'
      : `${n} van ${tMax()} ingevuld. Tik op een plek om die te kiezen.`;
  }
  function tpStuur() {
    localStorage.setItem(ansKey(), JSON.stringify({ lijst: tLijst }));
    DB.set(`${base}/answers/t${state.q}/${pid}`, tLijst.some(Boolean) ? { lijst: tLijst } : null);
    tpMark(); winkel();
  }

  // Iedere telefoon zet de vier keuzes in een eigen volgorde, zodat afkijken bij de buren niet helpt.
  function mcOrde() {
    const n = state.mc.length, van = [...String(pid)].reduce((s, c) => s + c.charCodeAt(0), 0) % n;
    return state.mc.map((_, i) => { const j = (i + van) % n; return [state.mc[j], j]; });
  }
  function wazigVraagHTML() {
    const w = state.w || {};
    const invoer = heeftMc()
      ? `${mcZelf() ? '<p class="mc-half-balk">½ Halve punten bij deze vraag</p>' : ''}<div class="wz-knoppen" id="mc-knoppen">${mcOrde().map(([o, i], n) => `<button type="button" class="wz-knop" data-mc="${i}" style="--kl:${['#ffd166', '#4cc9f0', '#ff8fab', '#c77dff'][n % 4]}"><b>${'ABCD'[n]}</b><span>${esc(o)}</span></button>`).join('')}</div>`
      : heeftNamen()
      ? `<form class="wz-form" id="wz-form" data-namen="1">
        <input id="wz-in" maxlength="40" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" placeholder="🔍 Typ een naam" enterkeyhint="send">
        <div class="wz-namen" id="wz-namen">${state.namen.map((n) => `<button type="button" class="wz-naam" data-naam="${esc(n)}">${esc(n)}</button>`).join('')}</div>
        <button class="primary" type="submit" id="wz-stuur" disabled>Kies een naam</button>
      </form>`
      : `<form class="wz-form" id="wz-form">
        <input id="wz-in" maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${isP() ? 'Naam' : 'Jouw antwoord'}" enterkeyhint="send">
        <button class="primary" type="submit">Stuur in</button>
      </form>${mcKan() ? `<div class="mc-vraag" id="mc-vraag-doos"><p>Weet je het niet?</p><button type="button" id="mc-vraag">🔢 Geef me 4 keuzes<small>voor halve punten</small></button></div>` : ''}`;
    return `<p class="s-vraag">${esc(w.vraag || '')}</p>
      <p class="sub">${isG() ? '👂 Luister goed en ' : '👀 Kijk naar de tv en '}${heeftMc() ? 'kies een antwoord' : heeftNamen() ? 'zoek de naam' : isP() ? 'typ de naam' : isG() ? 'typ wat je hoort' : isE() ? 'typ wat er bedoeld wordt' : 'typ wat je ziet'}</p>
      ${w.cat ? `<p class="em-cat" id="em-cat" hidden>💡 ${esc(w.cat)}</p>` : ''}
      ${invoer}
      ${w.bonus ? `<p class="wz-bonus">⭐ ${esc(w.bonus)}: +${w.bonusPts}</p>` : ''}
      <div class="pbar"><i id="pbar"></i></div>
      <p class="hint" id="wz-hint"></p>`;
  }
  function wzMark() {
    const mk = app.querySelector('#mc-knoppen');
    if (mk) {
      const op = wTekst != null || dicht;
      mk.classList.toggle('vast', op);
      mk.querySelectorAll('button').forEach((b) => { b.disabled = op; b.classList.toggle('gekozen', wTekst != null && state.mc[b.dataset.mc] === wTekst); });
      app.querySelector('#wz-hint').textContent = wTekst != null ? 'Ingestuurd ✓ Kijk naar de tv' : dicht ? 'Tijd is om' : 'Je hebt één kans. Hoe eerder goed, hoe meer punten.';
      return;
    }
    const f = app.querySelector('#wz-form');
    if (!f) return;
    const op = wTekst != null || dicht;
    const md = app.querySelector('#mc-vraag-doos'); if (md) md.hidden = op;
    if (f.dataset.namen) return namenMark();
    f.querySelector('input').disabled = f.querySelector('button').disabled = op;
    if (wTekst != null) f.querySelector('input').value = wTekst;
    f.classList.toggle('vast', wTekst != null);
    app.querySelector('#wz-hint').textContent = wTekst != null ? 'Ingestuurd ✓ Kijk naar de tv' : dicht ? 'Tijd is om'
      : 'Je hebt één kans. Hoe eerder goed, hoe meer punten. Let op je spelling: alleen één tikfoutje in een lang woord telt nog goed.';
  }

  // Keuzelijst met namen: typen maakt de lijst korter, een tik kiest, 'Stuur in' maakt het definitief.
  function namenMark() {
    const f = app.querySelector('#wz-form'), inp = f.querySelector('input'), st = f.querySelector('#wz-stuur');
    const op = wTekst != null || dicht, z = plat(inp.value);
    if (wKeus && plat(wKeus) !== z) wKeus = '';
    const over = [];
    f.querySelectorAll('.wz-naam').forEach((b) => {
      const n = b.dataset.naam, past = !z || plat(n).startsWith(z) || n.split(/\s+/).some((d) => plat(d).startsWith(z));
      b.hidden = op ? n !== wTekst : !z || !past;      // net als een zoekbalk: pas suggesties als je iets typt
      b.disabled = op;
      b.classList.toggle('gekozen', n === (op ? wTekst : wKeus));
      if (past) over.push(n);
    });
    const exact = over.filter((n) => plat(n) === z);
    if (!op && !wKeus && z && (over.length === 1 || exact.length === 1)) wKeus = exact[0] || over[0];      // nog maar één naam past: die is het
    if (!op && wKeus) f.querySelectorAll('.wz-naam').forEach((b) => b.classList.toggle('gekozen', b.dataset.naam === wKeus));
    inp.disabled = op; inp.hidden = op;
    st.disabled = op || !wKeus;
    st.textContent = op ? (wTekst != null ? 'Ingestuurd ✓' : 'Tijd is om') : wKeus ? `Stuur in: ${wKeus}` : !z ? 'Typ de eerste letter' : over.length ? 'Tik op een naam' : 'Die naam staat er niet bij';
    f.classList.toggle('vast', wTekst != null);
    app.querySelector('#wz-hint').textContent = wTekst != null ? 'Ingestuurd ✓ Kijk naar de tv' : dicht ? 'Tijd is om' : 'Je hebt één kans. Hoe eerder goed, hoe meer punten.';
  }
  app.addEventListener('input', (e) => { if (e.target.id === 'wz-in' && e.target.form && e.target.form.dataset.namen) namenMark(); });
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-naam]');
    if (!b || wTekst != null || dicht || state.phase !== 'question') return;
    wKeus = b.dataset.naam;
    const inp = app.querySelector('#wz-in');
    inp.value = wKeus; inp.blur();
    namenMark();
  });

  function laadOrde() {
    if (isL()) {
      let b = null;
      try { b = JSON.parse(localStorage.getItem(ansKey()) || 'null'); } catch (e) { /* niets bewaard */ }
      tLijst = tLeeg().map((x, i) => (b && Array.isArray(b.lijst) && typeof b.lijst[i] === 'string' ? b.lijst[i] : ''));
      tActief = tVolgende(0);
      return;
    }
    if (isS()) {
      let b = null;
      try { b = JSON.parse(localStorage.getItem(ansKey()) || 'null'); } catch (e) { /* niets bewaard */ }
      sGetal = b && typeof b.getal === 'number' ? b.getal : null;
      return;
    }
    if (isT()) {
      let b = null;
      try { b = JSON.parse(localStorage.getItem(ansKey()) || 'null'); } catch (e) { /* niets bewaard */ }
      wTekst = b && typeof b.tekst === 'string' ? b.tekst : null;
      wKeus = '';
      return;
    }
    let bewaard = null;
    try { bewaard = JSON.parse(localStorage.getItem(ansKey()) || 'null'); } catch (e) { /* niets bewaard */ }
    const kaarten = state.kaarten || [];
    const klopt = bewaard && Array.isArray(bewaard.orde) && bewaard.orde.length === kaarten.length
      && kaarten.every((id) => bewaard.orde.includes(id));
    orde = klopt ? bewaard.orde : [...kaarten];
    vast = !!(klopt && bewaard.vast);
  }

  // Zet de kaarten in de lijst in de volgorde van `orde` en werk de knoppen bij.
  function markChoice() {
    const lijst = app.querySelector('#lijst');
    if (!lijst) return;
    // Verplaats nooit de kaart die gesleept wordt: die zou anders uit je vinger schieten.
    orde.forEach((id, i) => {
      const moet = lijst.querySelector(`[data-id="${id}"]`), staat = lijst.children[i];
      if (moet === staat) return;
      if (sleep && moet === sleep.k) lijst.insertBefore(staat, moet.nextSibling);
      else lijst.insertBefore(moet, staat);
    });
    const op = vast || dicht;
    lijst.classList.toggle('vast', op);
    lijst.querySelectorAll('button').forEach((b) => (b.disabled = op));
    const k = app.querySelector('#klaar');
    k.disabled = op;
    k.textContent = vast ? 'Vastgezet ✓' : dicht ? 'Tijd is om' : 'Klaar!';
  }

  function stuur() {
    if (state.phase !== 'question' || dicht) return;
    localStorage.setItem(ansKey(), JSON.stringify({ orde, vast }));
    DB.set(`${base}/answers/q${state.q}/${pid}`, { volgorde: orde });
  }

  function verplaats(id, stap) {
    const i = orde.indexOf(id), j = i + stap;
    if (vast || dicht || i < 0 || j < 0 || j >= orde.length) return false;
    [orde[i], orde[j]] = [orde[j], orde[i]];
    markChoice();
    return true;
  }

  // Je plek in de totaalstand, en hoeveel punten je nodig hebt om de speler boven je in te halen.
  function mijnPlek() {
    const rank = ranglijst(players, state.scores), i = rank.findIndex((p) => p.id === pid);
    return { rank, pos: i + 1, boven: i > 0 ? rank[i - 1] : null, onder: rank[i + 1] || null, ik: rank[i] };
  }
  const GEHEIM = () => state.ronde === 'top' && state.phase !== 'end';
  function standRegel() {
    const { rank, pos, boven, onder, ik } = mijnPlek();
    if (GEHEIM()) return '';                    // in de laatste ronde blijft de stand geheim tot de eindstand op tv
    if (!ik || rank.length < 2 || !rank[0].score) return '';
    const jaag = boven ? `Nog <b>${boven.score - ik.score + 1}</b> ${boven.score - ik.score + 1 === 1 ? 'punt' : 'punten'} om ${esc(boven.naam)} in te halen`
      : onder ? `Je staat bovenaan! <b>${ik.score - onder.score}</b> ${ik.score - onder.score === 1 ? 'punt' : 'punten'} voor op ${esc(onder.naam)}` : '';
    return `<div class="stand-regel"><p>Je staat nu op <b>nummer ${pos}</b> van ${rank.length}</p><p>${jaag}</p></div>`;
  }

  // ---------- winkel, cadeau en slokken ----------
  // Staat onder het gewone scherm en wordt los daarvan bijgewerkt, zodat een aankoop meteen zichtbaar is.
  const PRIJS = Object.assign({ x2: 40, hint: 40, schild: 50, mc: 40 }, S.prijzen || {});
  const FACTOR = [0.5, 1, 2], GROEP = ['de losers', 'de middenmoot', 'de winnaars'], MAXHINT = 2;
  const NAAM = { x2: 'Verdubbelaar', hint: 'Hint', schild: 'Schild', mc: 'Multiple choice' };
  const ICOON = { x2: '×2', hint: '💡', schild: '🛡', mc: '🔠' };
  const rondeNu = () => (isL() ? 'top' : isS() ? 'schat' : isP() ? 'wrap' : isG() ? 'geluid' : isE() ? 'emoji' : isW() ? 'wazig' : 'rij');
  const rk = () => `${state.spel}|${rondeNu()}`;
  const aantalQ = () => (isS() ? (window.SCHAT || []).filter((s) => s.vraag && typeof s.antwoord === 'number').length : isT() || isL() ? state.wn || 0 : (state.sets || []).length);
  const volgendeQ = () => (state.phase === 'titel' ? 1 : state.phase === 'aftel' ? (state.aftelNaar || 1) : state.phase === 'reveal' && state.q < aantalQ() ? state.q + 1 : 0);
  let verzoek = {}, geef = {}, geefKey = '', kadoGevraagd = '', slokGestuurd = '', wLaatst = '';
  const slk = (n) => `${n} ${n === 1 ? 'slok' : 'slokken'}`;
  function winkelHTML() {
    if (!joined || !me || state.titelscherm || state.showScores) return '';
    const ph = state.phase, mijn = (state.koop && state.koop[pid]) || {}, sc = myScore(), drank = state.drank !== false;
    const groep = state.tier && state.tier[pid] != null ? state.tier[pid] : 1;
    const voorraad = (state.hints && state.hints[pid]) || 0;
    const laatste = !!(state.last && state.last[pid]);
    const prijs = (k) => (groep === 0 && ((k === 'hint' && !mijn.hk) || (k === 'x2' && laatste)) ? 0 : Math.round(PRIJS[k] * (k === 'x2' ? aantalQ() : 1) * FACTOR[groep]));
    const nm = (id) => esc((players[id] || {}).naam || '?');
    if (verzoek.rk !== rk()) verzoek = {};
    const kaart = (k, uitleg, rechts) => `<div class="wk-kaart${rechts.aan ? ' aan' : ''}"><span class="wk-ic">${ICOON[k]}</span>
      <div class="wk-tekst"><b>${NAAM[k]}</b><span>${uitleg}</span></div>${rechts.html}</div>`;
    const knop = (k, bezig) => {
      const pr = prijs(k);
      if (bezig) return { html: '<span class="wk-vast">…</span>' };
      if (sc < pr) return { html: `<span class="wk-uit">${pr} punten<br>te duur</span>` };
      return { html: `<button class="primary wk-koop" data-koop="${k}">${pr ? pr + ' punten' : 'Gratis'}</button>` };
    };
    const vast = (t) => ({ aan: true, html: `<span class="wk-vast">${t}</span>` });
    let uit = '';

    // slokken: uitdelen, krijgen, tegenhouden
    if (ph === 'rondeuit' && drank) {
      const pod = (state.pod || []).find((x) => x.id === pid), lijst = state.uit || [];
      if (pod && !(state.slok && state.slok[pid])) {
        if (geefKey !== rk()) { geef = {}; geefKey = rk(); }
        const over = pod.n - Object.values(geef).reduce((s, n) => s + n, 0);
        const anderen = ranglijst(players, state.scores).filter((x) => x.id !== pid);
        uit += `<div class="wk-blok"><h3>🥂 Deel ${slk(pod.n)} uit</h3>
          <p class="wk-sub">${slokGestuurd === rk() ? 'Verstuurd…' : over ? `Nog <b>${over}</b> te verdelen` : 'Alles verdeeld. Druk op Uitdelen.'}</p>
          ${anderen.map((x) => `<div class="wk-rij${geef[x.id] ? ' aan' : ''}">${avatarHTML(x, 'sm')}<span class="wk-naam">${esc(x.naam)}</span>
            <button class="ghost wk-pm" data-slok="-1" data-wie="${esc(x.id)}" aria-label="Eén slok minder voor ${esc(x.naam)}"${geef[x.id] ? '' : ' disabled'}>−</button><b>${geef[x.id] || 0}</b>
            <button class="primary wk-pm" data-slok="1" data-wie="${esc(x.id)}" aria-label="Eén slok meer voor ${esc(x.naam)}"${over ? '' : ' disabled'}>+</button></div>`).join('')}
          <button class="primary" id="slok-ok"${over || slokGestuurd === rk() ? ' disabled' : ''}>${over ? `Eerst alle ${pod.n} verdelen` : 'Uitdelen 🥂'}</button></div>`;
      } else if (pod) uit += '<div class="wk-blok"><p class="wk-sub">🥂 Uitgedeeld ✓ Kijk naar de tv.</p></div>';
      const voorMij = lijst.filter((u) => u.aan === pid), terug = lijst.filter((u) => u.van === pid && u.schild);
      if (voorMij.length || terug.length) {
        uit += `<div class="wk-blok">${voorMij.map((u) => (u.schild
          ? `<p class="wk-meld goed">🛡 Je schild hield ${slk(u.n)} van ${nm(u.van)} tegen</p>`
          : `<p class="wk-meld">🥂 Je krijgt <b>${slk(u.n)}</b> van ${nm(u.van)}</p>`)).join('')}
          ${terug.map((u) => `<p class="wk-meld">🛡 ${nm(u.aan)} had een schild: <b>${slk(u.n)}</b> terug naar jou</p>`).join('')}</div>`;
      }
    }

    const BOETE = S.boete == null ? 50 : S.boete;
    const x2Uitleg = isS() ? `Hele ronde dubbele punten. Zit je bij de verste helft? Dan ${BOETE} eraf.` : `Hele ronde: goed telt dubbel, fout of niets kost ${BOETE} punten.`;
    const nQ = aantalQ(), som = (pr) => [...new Set([1, .8, .6, .5, .4].map((f) => Math.round(nQ * f)))].filter((x) => x > 0).map((g) => {
      const v = g * 100 - (nQ - g) * BOETE - pr;
      return `<span>${g} ${isS() ? 'raak' : 'goed'} <b class="${v < 0 ? 'min' : 'plus'}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}</b></span>`;
    }).join('');
    // de winkel: alleen open vóór een ronde
    if (ph === 'winkel') {
      const rijen = [];
      rijen.push(kaart('x2', x2Uitleg, mijn.x2 ? vast('Gekocht ✓') : knop('x2', verzoek.x2 && !mijn.x2)));
      if (!mijn.x2 && nQ) rijen.push(`<p class="wk-som"><em>Verdubbelaar levert jou op (van ${nQ} vragen):</em>${som(prijs('x2'))}</p>`);
      const hk = mijn.hk || 0;
      rijen.push(kaart('hint', `Hulp bij één vraag naar keuze. Je hebt er nu <b>${voorraad}</b>.`,
        hk >= MAXHINT ? vast(`${MAXHINT} gekocht ✓`) : knop('hint', (verzoek.hk || 0) > hk)));
      if (isT()) rijen.push(kaart('mc', 'Hele ronde: kies uit vier antwoorden in plaats van zelf te typen.', mijn.mc ? vast('Gekocht ✓') : knop('mc', verzoek.mc && !mijn.mc)));
      if (drank) rijen.push(groep === 0 ? kaart('schild', 'Niet te koop voor losers', { html: '<span class="wk-uit">✕</span>' }) : kaart('schild', 'Houdt slokken tegen na deze ronde', mijn.schild ? vast('Gekocht ✓') : knop('schild', verzoek.schild && !mijn.schild)));
      const uitleg = groep === 0 ? (laatste ? '⭐ Je staat laatste: de verdubbelaar en je eerste hint zijn gratis.' : '🎁 Je eerste hint is gratis. De rest is halve prijs.')
        : groep === 2 ? 'Jij betaalt de dubbele prijs.' : 'Jij betaalt de gewone prijs.';
      uit += `<div class="wk-blok"><h3>🛒 Winkel <small>je hebt ${sc} punten</small></h3>
        <p class="wk-sub">Je hoort bij <b>${GROEP[groep]}</b>. ${uitleg}</p>${rijen.join('')}</div>`;
    }
    // tijdens de ronde: wat staat er aan, en een hint inzetten
    if (['titel', 'aftel', 'question', 'reveal'].includes(ph)) {
      const rijen = [];
      if (mijn.x2 && ph === 'reveal') {
        const b = state.boete && pid in state.boete ? state.boete[pid] : null;
        rijen.push(kaart('x2', b != null ? `Mis: ${b} punten eraf` : 'Raak: je punten zijn verdubbeld', vast(b != null ? '😬' : '🎉')));
      } else if (mijn.x2) rijen.push(kaart('x2', x2Uitleg, vast('Staat aan')));
      if (ph === 'question') {
        const klaar = isL() ? false : isS() ? sGetal != null : isT() ? wTekst != null : vast_();
        if (mijn.hint === state.q) rijen.push(kaart('hint', esc((mijn.h && mijn.h.t) || ''), vast('💡')));
        else if (voorraad > 0 && !klaar && !dicht) rijen.push(kaart('hint', isL() ? 'Een artiest uit de onderste helft' : isS() ? 'Hoger of lager dan een richtgetal' : isP() ? 'De eerste letter van de naam' : isW() ? 'De eerste letter van het antwoord' : 'De goede plek van één kaart',
          verzoek.gebruik === state.q ? { html: '<span class="wk-vast">…</span>' } : { html: `<button class="primary wk-koop" data-gebruik="1">Gebruik<br>(nog ${voorraad})</button>` }));
      } else if (voorraad > 0) rijen.push(kaart('hint', 'Inzetten kan tijdens een vraag', vast(`${voorraad} over`)));
      if (mijn.mc && isT() && ph !== 'question') rijen.push(kaart('mc', 'Je kiest deze ronde uit vier antwoorden', vast('Staat aan')));
      if (drank && mijn.schild === 1) rijen.push(kaart('schild', 'Houdt slokken tegen na deze ronde', vast('Actief ✓')));
      if (rijen.length) uit += `<div class="wk-blok"><h3>Jouw inzetten</h3>${rijen.join('')}</div>`;
    }
    return uit;
  }
  const vast_ = () => vast;
  function winkel() {
    const el = app.querySelector('#winkel');
    if (!el) return;
    const html = winkelHTML();
    if (html !== wLaatst || !el.firstChild !== !html) { wLaatst = html; el.innerHTML = html; }
    const b = app.querySelector('header.me b');
    if (b) b.textContent = myScore();
  }
  app.addEventListener('click', (e) => {
    const k = e.target.closest('[data-koop]'), g = e.target.closest('[data-gebruik]'), s = e.target.closest('[data-slok]');
    if (k || g) {
      const mijn = (state.koop && state.koop[pid]) || {};
      if (verzoek.rk !== rk()) verzoek = {};
      if (g) verzoek = { ...verzoek, rk: rk(), gebruik: state.q };
      else if (k.dataset.koop === 'hint') verzoek = { ...verzoek, rk: rk(), hk: (mijn.hk || 0) + 1 };
      else verzoek = { ...verzoek, rk: rk(), [k.dataset.koop]: 1 };
      DB.set(`${base}/answers/koop/${pid}`, verzoek);
      if (navigator.vibrate) navigator.vibrate(20);
      return winkel();
    }
    if (s) {
      const wie = s.dataset.wie, n = (geef[wie] || 0) + Number(s.dataset.slok);
      if (n > 0) geef[wie] = n; else delete geef[wie];
      return winkel();
    }
    if (e.target.closest('#slok-ok')) {
      slokGestuurd = rk();
      DB.set(`${base}/answers/slok/${pid}`, { rk: rk(), geef });
      return winkel();
    }
  });

  function body() {
    const rank = ranglijst(players, state.scores);
    const pos = rank.findIndex((p) => p.id === pid) + 1;
    if (state.titelscherm) return '<div class="big">🥂</div><h2>Even pauze</h2><p class="sub">We gaan zo weer verder. Kijk naar de tv.</p>';
    if (state.phase === 'uitleg') return '<div class="big">📺</div><h2>Zo werkt het</h2><p class="sub">Kijk naar de tv voor de uitleg.' + (state.winkel !== false ? ' Na ronde 1 gaat hier de winkel open.' : '') + '</p>';
    if (state.phase === 'winkel' && !state.showScores) return `<div class="big">🛒</div><h2>De winkel is open</h2><p class="sub">Kies hieronder wat je wilt kopen voor de ronde ${isL() ? 'De Top 10' : isS() ? 'Dichtst erbij' : isP() ? 'Spotify Wrapped' : isG() ? 'Oren open' : isE() ? 'Emoji Decode' : isW() ? 'Wazig' : 'die komt'}. Niets kopen mag ook.</p>`;
    if (state.phase === 'rondeuit' && !state.showScores && !state.stand) {
      const rq = state.rq || {};      // de punten van alle vragen in deze ronde bij elkaar, net als op de tv
      const rl = Object.keys(players).map((id) => ({ id, pt: Object.keys(rq).reduce((t, q) => t + ((rq[q] || {})[id] || 0), 0) })).sort((x, y) => y.pt - x.pt);
      const ik = rl.findIndex((x) => x.id === pid);
      const naam = isL() ? 'De Top 10' : isS() ? 'Dichtst erbij!' : isP() ? 'Spotify Wrapped' : isG() ? 'Oren open!' : isE() ? 'Emoji Decode' : isW() ? 'Wazig!' : 'Op een rij!';
      return `<div class="big">${ik === 0 ? '🥇' : ik === 1 ? '🥈' : ik === 2 ? '🥉' : '🏅'}</div>
        <h2>${esc(naam)} zit erop</h2>
        ${ik >= 0 ? `<p class="sub">In deze ronde werd je <b>nummer ${ik + 1}</b> van ${rl.length}</p><p class="score-big">${rl[ik].pt} punten</p>` : ''}
        <p class="sub">Kijk naar de tv voor de winnaars</p>${standRegel()}`;
    }
    if (state.phase === 'end' && state.eind != null && state.eind < 4) {      // de tv onthult de top 3 één voor één: nog niets verklappen
      return `<div class="big">🥁</div><h2>De eindstand</h2><p class="sub">Kijk naar de tv. Daar worden de winnaars één voor één bekendgemaakt.</p>`;
    }
    if (state.phase === 'end' || state.showScores || (state.phase === 'rondeuit' && state.stand)) {
      return `<div class="big">${state.phase === 'end' ? '🎉' : '🏆'}</div>
        <h2>Je staat op nummer ${pos} van ${rank.length}</h2>
        <p class="score-big">${myScore()} punten</p>
        ${state.phase === 'end' ? '' : standRegel().replace(/<p>Je staat nu[^]*?<\/p>/, '')}
        <div class="mini">${rank.slice(0, 3).map((p, i) => `<div>${['🥇', '🥈', '🥉'][i]} ${esc(p.naam)} <b>${p.score}</b></div>`).join('')}</div>`;
    }
    if (state.phase === 'aftel') return '<p class="s-vraag">' + (state.aftelNaar > 1 ? (isL() ? 'Volgende lijst!' : isS() ? 'Volgende vraag!' : isP() ? 'Volgende Wrapped!' : isG() ? 'Volgend geluid!' : isE() ? 'Volgende emoji!' : isW() ? 'Volgende foto!' : 'Volgende rij!') : 'Daar gaan we!') + '</p><div class="p-aftel" id="p-aftel"></div><p class="sub">Kijk naar de tv</p>';
    if (state.phase === 'question') gifsKlaarzetten();
    if (isL() && state.phase === 'question') return topVraagHTML();
    if (isL() && state.phase === 'reveal') {
      // De tv onthult van plek 10 naar plek 1; hier verschijnt jouw treffer pas als die plek op de tv staat.
      const r = state.results && state.results[pid], tp = state.top || {}, open = tp.open || 0, klaar = open >= 10;
      if (!r) return `<div class="big">⏰</div><h2>Niets ingevuld</h2><p class="sub">Kijk naar de tv voor de lijst</p>${klaar ? standRegel() : ''}`;
      const te = (x) => x.r && x.r > 10 - open;
      const nu = r.g.filter(te).reduce((s, x) => s + x.pts, 0);
      const hf = state.w && state.w.helften, kort = (n) => (hf ? hf[n > 5 ? 1 : 0].charAt(0) + ((n - 1) % 5 + 1) : n), waar = (x) => (hf ? ((x.p > 5) !== (x.r > 5) ? `staat bij de ${hf[x.r > 5 ? 1 : 0].toLowerCase()} op ${(x.r - 1) % 5 + 1}` : `staat op ${(x.r - 1) % 5 + 1}`) : `staat op ${x.r}`);
      const lijst = `<div class="tp-uit">${r.g.map((x) => `<span class="${te(x) ? (x.p === x.r ? 'raak' : 'bijna') : klaar ? 'mis' : ''}"><i>${kort(x.p)}</i><em>${esc(x.t)}${te(x) && x.p !== x.r ? `<small>${waar(x)}</small>` : klaar && !x.r ? '<small>staat er niet in</small>' : ''}</em>${te(x) ? `<b>+${x.pts}</b>` : ''}</span>`).join('')}</div>`;
      if (!klaar) return `<div class="big">🥁</div><h2>${hf ? `${hf[10 - open > 5 ? 1 : 0]}, plek ${(Math.max(1, 10 - open) - 1) % 5 + 1}` : `Plek ${Math.max(1, 10 - open)}`}…</h2><p class="sub">Kijk naar de tv${nu ? ` · tot nu toe <b>+${nu}</b>` : ''}</p>${lijst}`;
      return `${uitslagBeeld(r, r.pts ? '🎉' : '😬')}<h2>${r.pts ? `${r.n} precies goed, +${r.pts}` : 'Helaas, geen één goed'}</h2>${plekTekst(r)}${lijst}${standRegel()}`;
    }
    if (uitlegNu() && (state.phase === 'intro' || state.phase === 'titel')) {
      return `<p class="s-vraag">${uitlegNu()[0]}: zo werkt het</p>
        <p class="demo-t" id="demo-t"></p>
        <div class="vb" id="vb"></div>
        <p class="hint">Dit is een voorbeeld</p>
        <p class="demo-dots" id="demo-dots"></p>
        <div class="demo-nav"><button class="ghost" id="demo-terug">◀</button><button class="primary" id="demo-verder">Volgende ▶</button></div>`;
    }
    if (isL() && (state.phase === 'intro' || state.phase === 'titel')) {
      return `<div class="big">🔟</div><h2>De Top 10</h2>
        <p class="sub">Op de tv komt een vraag naar een top 10. Zet hier op je telefoon de tien op de goede plek: zoek in de balk en kies.</p>
        <p class="sub">Precies goed: 50 punten. Eén plek ernaast: 30. Wel in de lijst maar verder weg: 10. Fout kost niets.</p>`;
    }
    if (isS() && state.phase === 'question') return schatVraagHTML();
    if (isS() && state.phase === 'reveal') {
      const r = state.results && state.results[pid], s = state.s || {};
      const head = r ? `${uitslagBeeld(r, r.raak ? '🎯' : '📏')}<h2>${r.raak ? 'Precies goed!' : `${getal(r.naast)} ernaast`} +${r.pts}</h2>
        <p class="sub">Jij zei ${getal(r.getal)} ${esc(s.eenheid || '')}</p>${plekTekst(r)}` : '<div class="big">⏰</div><h2>Niets ingestuurd</h2>';
      return `${head}<p class="sub">Het goede antwoord:</p><p class="score-big wz-antwoord">${getal(state.antwoord)} ${esc(s.eenheid || '')}</p>${standRegel()}`;
    }
    if (isS() && (state.phase === 'intro' || state.phase === 'titel')) {
      return `<div class="big">🎯</div><h2>Dichtst erbij!</h2>
        <p class="sub">Op de tv komt een vraag met een getal als antwoord. Typ hier je schatting.</p>
        <p class="sub">Je hebt één kans per vraag. Wie er het dichtst bij zit krijgt 150 punten, de verste 20. Precies goed? Dan 50 erbij.</p>`;
    }
    if (isT() && state.phase === 'question') return wazigVraagHTML();
    if (isP() && state.phase === 'reveal') {
      const r = state.results && state.results[pid];
      if (r && r.eigen) return `<div class="big">🤫</div><h2>Dit was die van jou!</h2><p class="sub">${r.mis} van ${r.van} wisten het niet</p><p class="score-big">+${r.pts}</p>${standRegel()}`;
      const head = r && r.ok ? `${uitslagBeeld(r, '🎉')}<h2>Goed! +${r.pts}</h2>${plekTekst(r)}`
        : r ? `${uitslagBeeld(r, '😬')}<h2>Helaas, fout</h2><p class="sub">Jij koos: ${esc(r.tekst || '')}</p>` : '<div class="big">⏰</div><h2>Niets ingestuurd</h2>';
      return `${head}<p class="sub">Deze Wrapped is van:</p><p class="score-big wz-antwoord">${esc(state.antwoord || '')}</p>${standRegel()}`;
    }
    if (isP() && (state.phase === 'intro' || state.phase === 'titel')) {
      return `<div class="big">🎧</div><h2>Spotify Wrapped</h2>
        <p class="sub">Op de tv komt iemands Wrapped, regel voor regel. Van wie is hij? Typ hier de eerste letter en tik de naam aan.</p>
        <p class="sub">Je hebt één kans per Wrapped. Hoe eerder goed, hoe meer punten: van 150 naar 50.</p>
        <p class="sub">Is het die van jou? Laat niets merken: jij krijgt punten voor iedereen die het niet raadt.</p>`;
    }
    if (isW() && state.phase === 'reveal') {
      const r = state.results && state.results[pid], w = state.w || {};
      const head = r && r.ok ? `${uitslagBeeld(r, '🎉')}<h2>Goed! +${r.pts}</h2>${r.mc ? `<p class="sub mc-half-uit">½ Halve punten, met keuzes. Zonder keuzes was het +${r.vol} geweest.</p>` : ''}${plekTekst(r)}${r.bonus ? `<p class="sub">⭐ Inclusief ${w.bonusPts} bonuspunten</p>` : ''}`
        : r ? `${uitslagBeeld(r, '😬')}<h2>Helaas, fout</h2><p class="sub">Jij ${r.mc || Array.isArray(state.namen) ? 'koos' : 'typte'}: ${esc(r.tekst || '')}</p>` : '<div class="big">⏰</div><h2>Niets ingestuurd</h2>';
      return `${head}<p class="sub">Het goede antwoord:</p><p class="score-big wz-antwoord">${esc(state.antwoord || '')}</p>${standRegel()}`;
    }
    if (isG() && (state.phase === 'intro' || state.phase === 'titel')) {
      return `<div class="big">🔊</div><h2>Oren open!</h2>
        <p class="sub">Op de tv hoor je een geluid. Waar komt het van, of wat gebeurt er? Typ hier je antwoord.</p>
        <p class="sub">Je hebt één kans per geluid. Hoe eerder goed, hoe meer punten: van 150 naar 50. Let op je spelling: alleen één tikfoutje in een lang woord telt nog goed.</p>
        <p class="sub">De laatste 10 seconden komt er een hint bij.</p>
        <p class="sub">Weet je het niet? Vraag dan 4 keuzes. Een goed antwoord levert dan de helft van de punten op.</p>`;
    }
    if (isE() && (state.phase === 'intro' || state.phase === 'titel')) {
      return `<div class="big">🤔</div><h2>Emoji Decode</h2>
        <p class="sub">Op de tv komt een rijtje emoji's. Welke film, persoon, plaats of band wordt ermee bedoeld? Typ hier je antwoord.</p>
        <p class="sub">Je hebt één kans per raadsel. Hoe eerder goed, hoe meer punten: van 150 naar 50. Let op je spelling: alleen één tikfoutje in een lang woord telt nog goed.</p>
        <p class="sub">De laatste 10 seconden komt er een hint bij.</p>
        <p class="sub">Weet je het niet? Vraag dan 4 keuzes. Een goed antwoord levert dan de helft van de punten op.</p>`;
    }
    if (isW() && (state.phase === 'intro' || state.phase === 'titel')) {
      return `<div class="big">🔍</div><h2>Wazig!</h2>
        <p class="sub">Op de tv komt een wazige kinderfoto die langzaam scherp wordt. Van wie is hij? Typ hier de eerste letter en tik de naam aan.</p>
        <p class="sub">Je hebt één kans per foto. Hoe eerder je het goed hebt, hoe meer punten: van 150 naar 50.</p>`;
    }
    if (state.phase === 'question') return questionHTML();
    if (state.phase === 'reveal') {
      const r = state.results && state.results[pid];
      const head = r && r.ok ? `${uitslagBeeld(r, '🎉')}<h2>Alles goed! +${r.pts}</h2>${plekTekst(r)}`
        : r && r.goed ? `${uitslagBeeld(r, '👍')}<h2>${r.goed} van ${state.juist.length} goed, +${r.pts}</h2>${plekTekst(r)}`
          : r ? `${uitslagBeeld(r, '😬')}<h2>Geen kaart op de goede plek</h2>${plekTekst(r)}`
            : '<div class="big">⏰</div><h2>Geen rij ingeleverd</h2>';
      return `${head}<ol class="v-uitslag">${state.juist.map((id, i) => {
        const e = EV[id];
        const ok = r && r.volgorde && r.volgorde[i] === id;
        return `<li class="${r ? (ok ? 'ok' : 'fout') : ''}"><span>${e.emoji}</span><b>${esc(e.kort || e.titel)}</b><i>${datum(e)}</i></li>`;
      }).join('')}</ol>${standRegel()}`;
    }
    if (state.phase === 'intro' || state.phase === 'titel') {
      return `<p class="s-vraag">Op een rij! Zo werkt het</p>
        <p class="demo-t" id="demo-t"></p>
        <p class="v-rand">⬆ Het eerst gebeurd</p>
        <ol class="demo" id="demo">${DEMO.map((d, i) => `<li class="v-kaart" data-d="${i}">
          <span class="v-emo">${d.emoji}</span><b>${d.titel}</b><i>${d.maand}</i></li>`).join('')}</ol>
        <p class="v-rand">⬇ Het meest recent</p>
        <button class="primary demo-knop" id="demo-k">Klaar!</button>
        <p class="hint">Dit is een voorbeeld met nieuws uit 2025</p>
        <p class="demo-dots" id="demo-dots"></p>
        <div class="demo-nav"><button class="ghost" id="demo-terug">◀</button><button class="primary" id="demo-verder">Volgende ▶</button></div>`;
    }
    if (state.phase === 'intro' || state.phase === 'titel') return '<div class="big">📅</div><h2>Op een rij!</h2><p class="sub">Kijk naar de tv voor de uitleg. Zo meteen zet je hier vier nieuwsfeiten op volgorde.</p>';
    return `<div class="big wave">👋</div><h2>Je bent binnen, ${esc(me.naam)}!</h2><p class="sub">Kijk naar de tv. De show begint zo.</p>
      <p class="hint">Iedereen begint op 0 punten.${state.winkel !== false ? ' Na ronde 1 gaat de winkel open: daar koop je met je punten een verdubbelaar, hints of een schild.' : ''}</p>`;
  }

  // Draait deze telefoon een andere versie dan de tv, of kent hij een nieuwsfeit niet?
  // Dan één keer vers laden; lukt dat niet, dan zeggen wat er aan de hand is.
  function verouderd() {
    if (PROEF) return false;
    if (state.v && window.V && state.v !== window.V) return true;
    if (isT() || isS() || isL()) return false;
    const ids = state.phase === 'question' ? state.kaarten : state.phase === 'reveal' ? state.juist : [];
    return !Array.isArray(ids) || !ids.every((id) => EV[id]);
  }
  function herlaad() {
    const k = 'show-herlaad-' + room + '-' + (state.v || 'x');
    if (!sessionStorage.getItem(k)) {
      sessionStorage.setItem(k, '1');
      location.replace(`index.html?room=${room}&v=${encodeURIComponent(state.v || 'x')}&t=${Date.now()}`);
      return;
    }
    // De telefoon is al bij; dan loopt de tv achter of is dit een oude kamer.
    viewKey = '';
    clearInterval(tick);
    app.innerHTML = `<section class="join"><div class="big">📺</div><h2>Deze code is verlopen</h2>
      <p class="sub">Scan de QR-code op de tv opnieuw, of typ hier de code die er nu staat.</p>
      <form id="cf"><input id="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="ABCD" required>
        <button class="primary" type="submit">Verder</button></form>
      <p class="hint">Staat op de tv nog steeds ${esc(room)}? Dan moet de tv ververst worden met Cmd+Shift+R.</p></section>`;
    app.querySelector('#cf').onsubmit = (e) => {
      e.preventDefault();
      location.search = '?room=' + encodeURIComponent(app.querySelector('#code').value.trim().toUpperCase());
    };
  }

  function render() {
    if (/^[A-Z]{4}$/.test(state.naar || '')) return location.replace('index.html?room=' + state.naar + '&v=' + (window.V || ''));
    if (!joined) return;
    if (verouderd()) return herlaad();
    try { teken(); winkel(); } catch (e) { console.error(e); if (PROEF) { app.innerHTML = `<p class="error">Fout in dit scherm: ${esc(e.message)}</p>`; return; } herlaad(); }
  }

  function teken() {
    const key = [state.spel, state.ronde, state.phase, state.q, !!state.showScores, !!state.titelscherm, !!state.stand].join('|');
    const live = state.phase === 'question' && !state.showScores;
    const uitleg = (uitlegNu() || (!isT() && !isS() && !isL())) && (state.phase === 'intro' || state.phase === 'titel') && !state.showScores && !state.titelscherm;
    if ((live || uitleg || state.phase === 'aftel') && key === viewKey) return;        // tijdens een vraag of de uitleg niet opnieuw opbouwen
    const fresh = key !== viewKey;
    viewKey = key;
    if (live) laadOrde();
    app.innerHTML = `<header class="me">${avatarHTML(me, 'sm')}<span>${esc(me.naam)}</span>${mijnPlek().pos && mijnPlek().rank[0].score && !GEHEIM() && !(state.phase === 'end' && state.eind != null && state.eind < 4) ? `<i class="nr">#${mijnPlek().pos}</i>` : ''}<b>${myScore()}</b></header>
      <section class="view ${fresh ? 'in' : ''}">${body()}</section><div id="winkel" class="winkel"></div>`;
    wLaatst = '';
    clearInterval(tick);
    if (uitleg) { demoN = 0; demo(); }
    if (state.phase === 'aftel' && !state.showScores) {
      // elke telefoon telt vanaf het moment dat hij het sein krijgt; zo loopt een scheve klok niet uit de pas
      const t0 = Date.now(), n = state.aftel || 5;
      let vorig = -1;
      const stap = () => {
        const i = Math.min(n, Math.floor((Date.now() - t0) / 1000)), el = document.querySelector('#p-aftel');
        if (!el || i === vorig) return;
        vorig = i;
        el.style.setProperty('--kleur', i === n ? '#fff3c4' : ['#ffd166', '#ff9f1c', '#ff8fab', '#c77dff', '#4cc9f0'][Math.min(4, n - 1 - i)]);
        el.innerHTML = `<i class="af-ring"></i><b class="${i === n ? 'go' : ''}">${i === n ? 'GO!' : n - i}</b>`;
        if (navigator.vibrate) { try { navigator.vibrate(i === n ? 60 : 12); } catch (e) { /* mag niet */ } }
      };
      stap();
      tick = setInterval(stap, 40);
    }
    if (fresh && !state.showScores && !state.titelscherm) {
      const r = state.results && state.results[pid];
      if (state.phase === 'reveal' && r && r.ok) Vuurwerk.knal(3);
      if (state.phase === 'end') Vuurwerk.knal(6);
    }
    if (live) {
      dicht = false;
      markChoice(); wzMark(); scMark(); tpMark();
      const t0 = Date.now(), dur = (state.dur || S.tijdPerVraag) * 1000;
      tick = setInterval(() => {
        const left = Math.max(0, 1 - (Date.now() - t0) / dur);
        const bar = document.querySelector('#pbar');
        if (bar) bar.style.width = left * 100 + '%';
        const cat = document.querySelector('#em-cat');
        if (cat && cat.hidden && left * dur <= ((state.w && state.w.catBij) || 10) * 1000) cat.hidden = false;
        if (!left) { clearInterval(tick); los(); dicht = true; markChoice(); wzMark(); scMark(); tpMark(); winkel(); }
      }, 100);
    }
  }

  app.addEventListener('submit', (e) => {
    if (e.target.id !== 'sc-form') return;
    e.preventDefault();
    const n = leesGetal(e.target.querySelector('input').value);
    if (sGetal != null || dicht || state.phase !== 'question') return;
    if (n == null) { app.querySelector('#sc-hint').textContent = 'Typ een getal, bijvoorbeeld 120'; return; }
    sGetal = n;
    localStorage.setItem(ansKey(), JSON.stringify({ getal: n }));
    DB.set(`${base}/answers/s${state.q}/${pid}`, { getal: n });
    scMark(); winkel();
    if (navigator.vibrate) navigator.vibrate(30);
    document.activeElement && document.activeElement.blur();
  });
  app.addEventListener('submit', (e) => {
    if (e.target.id !== 'wz-form') return;
    e.preventDefault();
    const tekst = e.target.dataset.namen ? wKeus : e.target.querySelector('input').value.trim().slice(0, 40);
    if (!tekst || wTekst != null || dicht || state.phase !== 'question') return;
    wTekst = tekst; wKeus = '';
    localStorage.setItem(ansKey(), JSON.stringify({ tekst }));
    DB.set(`${base}/answers/${isP() ? 'p' : isG() ? 'g' : isE() ? 'e' : 'w'}${state.q}/${pid}`, { tekst });
    wzMark(); scMark(); winkel();
    if (navigator.vibrate) navigator.vibrate(30);
    document.activeElement && document.activeElement.blur();
  });
  app.addEventListener('input', (e) => { if (e.target.id === 'tp-in') tpSug(); });
  app.addEventListener('click', (e) => {
    if (dicht || state.phase !== 'question' || !isL()) return;
    const inp = app.querySelector('#tp-in');
    const weg = e.target.closest('[data-tpweg]'), sug = e.target.closest('[data-sug]'), plek = e.target.closest('[data-plek]');
    if (weg) { tActief = Number(weg.dataset.tpweg); tLijst[tActief] = ''; tpStuur(); tpSug(); return; }
    if (sug) {
      const o = sug.dataset.sug;
      tLijst = tLijst.map((t) => (t === o ? '' : t));      // stond hij al ergens: dan verhuist hij
      tLijst[tActief] = o;
      tActief = tVolgende(tActief + 1);
      inp.value = '';
      tpStuur(); tpSug();
      if (navigator.vibrate) navigator.vibrate(20);
      if (tLijst.some((t) => !t)) inp.focus(); else inp.blur();
      return;
    }
    if (plek) { tActief = Number(plek.dataset.plek); tpMark(); inp.focus(); }
  });
  // Om vier keuzes vragen: het typvak maakt plaats voor de knoppen, en terug kan niet meer.
  app.addEventListener('click', (e) => {
    if (!e.target.closest('#mc-vraag') || wTekst != null || dicht || state.phase !== 'question' || !mcKan()) return;
    localStorage.setItem(ansKey() + '-mc', '1');
    document.activeElement && document.activeElement.blur();
    viewKey = ''; teken(); winkel();
    if (navigator.vibrate) navigator.vibrate(30);
  });
  // Multiple choice: een tik op een antwoord stuurt het in, net als een ingetypt antwoord.
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mc]');
    if (!b || wTekst != null || dicht || state.phase !== 'question' || !heeftMc()) return;
    const tekst = String(state.mc[b.dataset.mc] || '');
    if (!tekst) return;
    wTekst = tekst;
    localStorage.setItem(ansKey(), JSON.stringify({ tekst }));
    DB.set(`${base}/answers/${isP() ? 'p' : isG() ? 'g' : isE() ? 'e' : 'w'}${state.q}/${pid}`, mcZelf() ? { tekst, mc: 1 } : { tekst });
    wzMark(); winkel();
    if (navigator.vibrate) navigator.vibrate(30);
  });
  app.addEventListener('click', (e) => {
    if (e.target.closest('#demo-verder')) { demoN = (demoN + 1) % (uitlegNu() ? uitlegNu()[1] : DEMO_STAPPEN).length; return demo(); }
    if (e.target.closest('#demo-terug')) { demoN = Math.max(0, demoN - 1); return demo(); }
    if (e.target.closest('#klaar') && !vast && !dicht) {
      vast = true;
      stuur();
      markChoice(); winkel();
      if (navigator.vibrate) navigator.vibrate(30);
    }
  });

  // Slepen: de kaart volgt je vinger en wisselt van plek zodra hij een buurkaart half voorbij is.
  app.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('.v-kaart');
    if (!k || k.closest('.demo') || vast || dicht || state.phase !== 'question') return;
    sleep = { y: e.clientY, k, id: k.dataset.id, bewogen: false };
    k.classList.add('drag');
    try { k.setPointerCapture(e.pointerId); } catch (err) { /* niet erg */ }
  });
  app.addEventListener('pointermove', (e) => {
    if (!sleep) return;
    const k = sleep.k;
    const gat = parseFloat(getComputedStyle(k.parentNode).rowGap || 0);
    let dy = e.clientY - sleep.y;
    for (let i = 0; i < 4; i++) {
      // wissel zodra je de buurkaart voor de helft voorbij bent
      const buur = dy > 0 ? k.nextElementSibling : k.previousElementSibling;
      if (!buur || Math.abs(dy) < (buur.offsetHeight + gat) / 2) break;
      const kTop = k.offsetTop, bTop = buur.offsetTop;
      if (!verplaats(sleep.id, dy > 0 ? 1 : -1)) break;
      sleep.y += k.offsetTop - kTop;          // de kaart blijft onder je duim
      sleep.bewogen = true;
      if (buur.animate) buur.animate([{ transform: `translateY(${bTop - buur.offsetTop}px)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
      if (navigator.vibrate) navigator.vibrate(8);
      dy = e.clientY - sleep.y;
    }
    k.style.transform = `translateY(${dy}px) scale(1.03)`;
  });
  // iPhone: voorkom dat de pagina meescrolt of tekst selecteert tijdens het slepen
  app.addEventListener('touchmove', (e) => { if (sleep) e.preventDefault(); }, { passive: false });
  app.addEventListener('contextmenu', (e) => { if (e.target.closest('.v-kaart')) e.preventDefault(); });
  const los = () => {
    if (!sleep) return;
    sleep.k.classList.remove('drag');
    sleep.k.style.transform = '';
    const bewogen = sleep.bewogen;
    sleep = null;
    if (bewogen) stuur();
  };
  app.addEventListener('pointerup', los);
  app.addEventListener('pointercancel', los);

  function start() {
    joined = true;
    if (listening) return render();
    listening = true;
    DB.on(base + '/state', (s) => { state = s || { phase: 'lobby' }; render(); });
    DB.on(base + '/players', (p) => {
      players = p || {};
      if (!players[pid]) { if (joined) joinForm(); return; }
      me = players[pid]; render();
    });
  }

  // ---------- proefmodus ----------
  function proefStart() {
    const T = window.TIJDLIJN || [], SCH = (window.SCHAT || [])[0] || { vraag: 'Hoe hoog is de toren?', antwoord: 100, eenheid: 'meter' }, TOP = window.TOP10 || [];
    const kaarten = T.slice(0, 4).map((e) => e.id), juist = [...kaarten].sort((a, b) => (EV[a].maand - EV[b].maand) || ((EV[a].dag || 0) - (EV[b].dag || 0)));
    const namen = ['Bram', 'Daan', 'Fleur', 'Iris', 'Lena', 'Leo', 'Lieke', 'Loes', 'Luuk', 'Noa', 'Ruben', 'Sanne', 'Thijs', 'Tim'];
    players = { proef: me, a: { naam: 'Sanne', emoji: '🐼', kleur: '#ef476f', t: 2 }, b: { naam: 'Daan', emoji: '🚀', kleur: '#06d6a0', t: 3 }, c: { naam: 'Lieke', emoji: '🍕', kleur: '#ff9f1c', t: 4 } };
    const basis = () => ({ v: window.V, spel: 1, winkel: false, drank: false, scores: { proef: 320, a: 410, b: 250, c: 100 } });
    const vraag = (extra) => ({ ...basis(), phase: 'question', q: 1, dur: 3600, start: Date.now(), deadline: Date.now() + 3600000, ...extra });
    const res = (r) => ({ results: { proef: { plek: 2, van: 4, niveau: 'matig', ...r } } });
    const label = (x) => x.t + (x.a ? ' · ' + x.a : '');
    const S_ = [
      ['Lobby: je bent binnen', () => ({ ...basis(), phase: 'lobby', scores: {} })],
      ['Uitleg op de tv', () => ({ ...basis(), phase: 'uitleg' })],
      ['Aftellen', () => ({ ...basis(), phase: 'aftel', ronde: 'rij', q: 0, aftel: 5, aftelNaar: 1 })],
      ['1 Op een rij · uitleg', () => ({ ...basis(), phase: 'titel', ronde: 'rij', q: 0 })],
      ['1 Op een rij · vraag', () => vraag({ ronde: 'rij', kaarten })],
      ['1 Op een rij · uitslag alles goed', () => ({ ...basis(), phase: 'reveal', ronde: 'rij', q: 1, juist, ...res({ ok: true, goed: 4, pts: 130, volgorde: juist, plek: 1, niveau: 'top', snelste: true }) })],
      ['1 Op een rij · uitslag half goed', () => ({ ...basis(), phase: 'reveal', ronde: 'rij', q: 1, juist, ...res({ ok: false, goed: 2, pts: 50, volgorde: [juist[0], juist[2], juist[1], juist[3]] }) })],
      ['1 Op een rij · niets ingeleverd', () => ({ ...basis(), phase: 'reveal', ronde: 'rij', q: 1, juist, results: {} })],
      ['2 Wazig · uitleg', () => ({ ...basis(), phase: 'titel', ronde: 'wazig', q: 0 })],
      ['2 Wazig · vraag (namen zoeken)', () => vraag({ ronde: 'wazig', w: { vraag: 'Wie is dit?' }, namen })],
      ['2 Wazig · uitslag goed', () => ({ ...basis(), phase: 'reveal', ronde: 'wazig', q: 1, w: { vraag: 'Wie is dit?' }, antwoord: 'Sanne', ...res({ ok: true, pts: 120, tekst: 'Sanne', plek: 1, niveau: 'top', snelste: true }) })],
      ['2 Wazig · uitslag fout', () => ({ ...basis(), phase: 'reveal', ronde: 'wazig', q: 1, w: { vraag: 'Wie is dit?' }, antwoord: 'Sanne', ...res({ ok: false, pts: 0, tekst: 'Lieke', plek: 4, niveau: 'ergst' }) })],
      ['3 Geluid · uitleg', () => ({ ...basis(), phase: 'titel', ronde: 'geluid', q: 0 })],
      ['3 Geluid · vraag (hint na 20 s)', () => ({ ...basis(), phase: 'question', ronde: 'geluid', q: 1, dur: 30, start: Date.now(), deadline: Date.now() + 30000, w: { vraag: 'Welk geluid is dit?', cat: 'Welke game zoeken we?', catBij: 10, geluid: true } })],
      ['3 Geluid · uitslag goed', () => ({ ...basis(), phase: 'reveal', ronde: 'geluid', q: 1, w: {}, antwoord: 'Angry Birds', ...res({ ok: true, pts: 130, tekst: 'angry birds', plek: 1, niveau: 'top' }) })],
      ['3 Geluid · uitslag fout', () => ({ ...basis(), phase: 'reveal', ronde: 'geluid', q: 1, w: {}, antwoord: 'Angry Birds', ...res({ ok: false, pts: 0, tekst: 'Candy Crush', plek: 4, niveau: 'ergst' }) })],
      ['4 Emoji · uitleg', () => ({ ...basis(), phase: 'titel', ronde: 'emoji', q: 0 })],
      ['4 Emoji · vraag (hint na 20 s)', () => ({ ...basis(), phase: 'question', ronde: 'emoji', q: 1, dur: 30, start: Date.now(), deadline: Date.now() + 30000, w: { vraag: 'Wat wordt hier bedoeld?', cat: 'Welke film zoeken we?', catBij: 10 } })],
      ['4 Emoji · uitslag goed', () => ({ ...basis(), phase: 'reveal', ronde: 'emoji', q: 1, w: {}, antwoord: 'The Lion King', ...res({ ok: true, pts: 130, tekst: 'lion king', plek: 1, niveau: 'top' }) })],
      ['4 Emoji · uitslag fout', () => ({ ...basis(), phase: 'reveal', ronde: 'emoji', q: 1, w: {}, antwoord: 'The Lion King', ...res({ ok: false, pts: 0, tekst: 'Madagascar', plek: 4, niveau: 'ergst' }) })],
      ['5 Wrapped · uitleg', () => ({ ...basis(), phase: 'titel', ronde: 'wrap', q: 0 })],
      ['5 Wrapped · vraag (namen zoeken)', () => vraag({ ronde: 'wrap', w: { vraag: 'Van wie is deze Wrapped?' }, namen })],
      ['5 Wrapped · uitslag goed', () => ({ ...basis(), phase: 'reveal', ronde: 'wrap', q: 1, antwoord: 'Daan', ...res({ ok: true, pts: 140, tekst: 'Daan', plek: 1, niveau: 'top' }) })],
      ['5 Wrapped · uitslag fout', () => ({ ...basis(), phase: 'reveal', ronde: 'wrap', q: 1, antwoord: 'Daan', ...res({ ok: false, pts: 0, tekst: 'Luuk', plek: 3, niveau: 'slecht' }) })],
      ['5 Wrapped · het was die van jou', () => ({ ...basis(), phase: 'reveal', ronde: 'wrap', q: 1, antwoord: 'Jij', ...res({ eigen: true, mis: 2, van: 3, pts: 100 }) })],
      ['6 Top 10 · uitleg', () => ({ ...basis(), phase: 'titel', ronde: 'top', q: 0 })],
    ];
    TOP.forEach((l, n) => {
      const w = { vraag: l.vraag || l.titel, titel: l.titel || '', max: 10, punt: [50, 30, 10], opt: (window.OPTIES && window.OPTIES[l.opties]) ? l.opties : '', soort: l.soort || 'nummers', helften: l.helften || null };
      S_.push([`6 Top 10 · invullen: ${l.titel}`, () => vraag({ ronde: 'top', q: n + 1, w })]);
      if (n === 0) {
        const x = l.lijst, g = [[1, 1, 50], [2, 3, 30], [3, 9, 10], [4, 4, 50]].map(([pl, r, pts]) => ({ p: pl, r, pts, t: label(x[r - 1]) })).concat([{ p: 5, r: 0, pts: 0, t: 'Iets dat er niet in staat' }]);
        S_.push([`6 Top 10 · uitslag: ${l.titel}`, () => ({ ...basis(), phase: 'reveal', ronde: 'top', q: 1, w, top: { open: 10 }, ...res({ ok: true, pts: 140, n: 2, m: 4, g }) })]);
        S_.push(['6 Top 10 · niets ingevuld', () => ({ ...basis(), phase: 'reveal', ronde: 'top', q: 1, w, top: { open: 10 }, results: {} })]);
      }
    });
    S_.push(['Einde van een ronde', () => ({ ...basis(), phase: 'rondeuit', ronde: 'top', q: 5, rq: { 1: { proef: 140, a: 200, b: 90, c: 30 }, 2: { proef: 60, a: 40, b: 80, c: 0 } } })]);
    S_.push(['Scorebord', () => ({ ...basis(), phase: 'reveal', ronde: 'rij', q: 1, juist, showScores: true, results: {} })]);
    S_.push(['Pauze (titelscherm)', () => ({ ...basis(), phase: 'lobby', titelscherm: true })]);
    S_.push(['Eindstand', () => ({ ...basis(), phase: 'end' })]);
    const balk = document.createElement('div');
    balk.id = 'proef-balk';
    balk.innerHTML = `<button type="button" id="proef-terug" aria-label="Vorige">◀</button><select id="proef-kies">${S_.map((s, i) => `<option value="${i}">${i + 1}. ${esc(s[0])}</option>`).join('')}</select><button type="button" id="proef-verder" aria-label="Volgende">▶</button>`;
    document.body.appendChild(balk);
    document.body.classList.add('proef');
    const kies = balk.querySelector('select');
    let nr = Math.max(0, Math.min(S_.length - 1, (Number(new URLSearchParams(location.search).get('proef')) || 1) - 1));
    const toon = () => {
      Object.keys(localStorage).filter((k) => k.startsWith('show-ans-PROEF')).forEach((k) => localStorage.removeItem(k));
      kies.value = nr; viewKey = ''; clearInterval(tick);
      state = S_[nr][1]();
      joined = true; render(); window.scrollTo(0, 0);
    };
    kies.onchange = () => { nr = Number(kies.value); toon(); };
    balk.querySelector('#proef-terug').onclick = () => { nr = (nr + S_.length - 1) % S_.length; toon(); };
    balk.querySelector('#proef-verder').onclick = () => { nr = (nr + 1) % S_.length; toon(); };
    toon();
  }
  if (PROEF) return proefStart();

  if (verouderd()) return herlaad();
  if (me) start(); else joinForm();
})();
