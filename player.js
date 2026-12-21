// Telefoonscherm van een speler: meedoen, avatar kiezen en antwoorden.
(async function () {
  const app = document.querySelector('#app');
  const S = window.SHOW;
  const EMOJI = ['🦊', '🐼', '🦄', '🐸', '🐙', '🦁', '🐧', '🐨', '🦖', '🐝', '🍕', '🍩',
    '🌮', '🍾', '🎸', '🚀', '👽', '🤖', '👻', '🤡', '🥳', '😎', '🧙', '🦸'];
  const KLEUR = ['#ef476f', '#ff9f1c', '#ffd166', '#06d6a0', '#118ab2', '#7b5cff', '#f15bb5', '#8d99ae'];

  if (await versieCheck('index.html')) return;
  try { await DB.init(); } catch (e) {
    app.innerHTML = `<p class="loading">Kan geen verbinding maken. Probeer het opnieuw.</p>`;
    return;
  }

  const room = (new URLSearchParams(location.search).get('room') || '')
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
  let state = await DB.get(base + '/state');
  if (!state) return codeForm(`De code ${room} ken ik niet. Kijk nog even op de tv.`);

  if (/^[A-Z]{4}$/.test(state.naar || '')) return location.replace('index.html?room=' + state.naar + '&v=' + (window.V || ''));

  const pidKey = 'show-pid-' + room;
  let pid = localStorage.getItem(pidKey);
  let me = pid ? await DB.get(`${base}/players/${pid}`) : null;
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
        <label for="naam">Hoe heet je vanavond?</label>
        <input id="naam" maxlength="14" autocomplete="off" placeholder="Je naam" required>
        <label>Kies je avatar</label>
        <div class="grid" id="emojis">${EMOJI.map((e) => `<button type="button" data-e="${e}">${e}</button>`).join('')}</div>
        <div class="colors" id="colors">${KLEUR.map((k) => `<button type="button" data-k="${k}" style="background:${k}" aria-label="kleur"></button>`).join('')}</div>
        <label class="selfie">📸 Of maak een selfie
          <input id="foto" type="file" accept="image/*" capture="user" hidden></label>
        <button class="primary" type="submit">Ik doe mee!</button>
      </form></section>`;
    const paint = () => {
      app.querySelector('#preview').innerHTML = avatarHTML(draft, 'xl');
      app.querySelectorAll('#emojis button').forEach((b) => b.classList.toggle('on', !draft.foto && b.dataset.e === draft.emoji));
      app.querySelectorAll('#colors button').forEach((b) => b.classList.toggle('on', !draft.foto && b.dataset.k === draft.kleur));
    };
    app.querySelector('#emojis').onclick = (e) => { const b = e.target.closest('button'); if (b) { draft.emoji = b.dataset.e; draft.foto = null; paint(); } };
    app.querySelector('#colors').onclick = (e) => { const b = e.target.closest('button'); if (b) { draft.kleur = b.dataset.k; draft.foto = null; paint(); } };
    app.querySelector('#foto').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 160;
        const s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
        draft.foto = c.toDataURL('image/jpeg', 0.7);
        URL.revokeObjectURL(img.src); paint();
      };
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
  const ansKey = () => `show-ans-${room}-${state.spel || 0}-${state.q}`;
  const myScore = () => (state.scores && state.scores[pid]) || 0;

  // De rij zoals de speler hem nu heeft staan, en of hij is vastgezet.
  let orde = [], vast = false;
  const kaartHTML = (id) => {
    const e = EV[id];
    return `<li class="v-kaart" data-id="${esc(id)}">
      <span class="v-emo">${e.emoji}</span><span class="v-tekst">${e.bron ? `<em>${esc(e.bron)}</em>` : ''}<b>${esc(e.titel)}</b></span>
      <span class="v-pijlen"><button class="v-op" aria-label="omhoog">▲</button><button class="v-neer" aria-label="omlaag">▼</button></span></li>`;
  };
  function questionHTML() {
    return `<p class="s-vraag">Zet ze op volgorde</p>
      <p class="v-rand">⬆ Het eerst gebeurd</p>
      <ol class="v-lijst" id="lijst">${orde.map(kaartHTML).join('')}</ol>
      <p class="v-rand">⬇ Het meest recent</p>
      <div class="pbar"><i id="pbar"></i></div>
      <button class="primary" id="klaar">Klaar!</button>
      <p class="hint">Sleep een kaart of gebruik de pijltjes</p>`;
  }

  function laadOrde() {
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

  function body() {
    const rank = ranglijst(players, state.scores);
    const pos = rank.findIndex((p) => p.id === pid) + 1;
    if (state.phase === 'end' || state.showScores) {
      return `<div class="big">${state.phase === 'end' ? '🎉' : '🏆'}</div>
        <h2>Je staat op plek ${pos} van ${rank.length}</h2>
        <p class="score-big">${myScore()} punten</p>
        <div class="mini">${rank.slice(0, 3).map((p, i) => `<div>${['🥇', '🥈', '🥉'][i]} ${esc(p.naam)} <b>${p.score}</b></div>`).join('')}</div>`;
    }
    if (state.phase === 'question') return questionHTML();
    if (state.phase === 'reveal') {
      const r = state.results && state.results[pid];
      const head = r && r.ok ? `<div class="big">🎉</div><h2>Alles goed! +${r.pts}</h2>`
        : r && r.goed ? `<div class="big">👍</div><h2>${r.goed} van ${state.juist.length} goed, +${r.pts}</h2>`
          : r ? '<div class="big">😬</div><h2>Helaas, geen één goed</h2>'
            : '<div class="big">⏰</div><h2>Geen rij ingeleverd</h2>';
      return `${head}<ol class="v-uitslag">${state.juist.map((id, i) => {
        const e = EV[id];
        const ok = r && r.volgorde && r.volgorde[i] === id;
        return `<li class="${r ? (ok ? 'ok' : 'fout') : ''}"><span>${e.emoji}</span><b>${esc(e.titel)}</b><i>${MAANDEN[e.maand]}</i></li>`;
      }).join('')}</ol>`;
    }
    if (state.phase === 'intro' || state.phase === 'titel') return '<div class="big">📅</div><h2>Op een rij!</h2><p class="sub">Kijk naar de tv voor de uitleg. Zo meteen zet je hier vier nieuwsfeiten op volgorde.</p>';
    return `<div class="big wave">👋</div><h2>Je bent binnen, ${esc(me.naam)}!</h2><p class="sub">Kijk naar de tv. De show begint zo.</p>`;
  }

  // Draait deze telefoon een andere versie dan de tv, of kent hij een nieuwsfeit niet?
  // Dan één keer vers laden; lukt dat niet, dan zeggen wat er aan de hand is.
  function verouderd() {
    if (state.v && window.V && state.v !== window.V) return true;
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
    try { teken(); } catch (e) { console.error(e); herlaad(); }
  }

  function teken() {
    const key = [state.spel, state.phase, state.q, !!state.showScores].join('|');
    const live = state.phase === 'question' && !state.showScores;
    if (live && key === viewKey) return;        // tijdens een vraag niet opnieuw opbouwen
    const fresh = key !== viewKey;
    viewKey = key;
    if (live) laadOrde();
    app.innerHTML = `<header class="me">${avatarHTML(me, 'sm')}<span>${esc(me.naam)}</span><b>${myScore()}</b></header>
      <section class="view ${fresh ? 'in' : ''}">${body()}</section>`;
    clearInterval(tick);
    if (fresh && !state.showScores) {
      const r = state.results && state.results[pid];
      if (state.phase === 'reveal' && r && r.ok) Vuurwerk.knal(3);
      if (state.phase === 'end') Vuurwerk.knal(6);
    }
    if (live) {
      dicht = false;
      markChoice();
      const t0 = Date.now(), dur = (state.dur || S.tijdPerVraag) * 1000;
      tick = setInterval(() => {
        const left = Math.max(0, 1 - (Date.now() - t0) / dur);
        const bar = document.querySelector('#pbar');
        if (bar) bar.style.width = left * 100 + '%';
        if (!left) { clearInterval(tick); los(); dicht = true; markChoice(); }
      }, 100);
    }
  }

  app.addEventListener('click', (e) => {
    const pijl = e.target.closest('.v-op, .v-neer');
    if (pijl) {
      if (verplaats(pijl.closest('.v-kaart').dataset.id, pijl.classList.contains('v-op') ? -1 : 1)) stuur();
      return;
    }
    if (e.target.closest('#klaar') && !vast && !dicht) {
      vast = true;
      stuur();
      markChoice();
      if (navigator.vibrate) navigator.vibrate(30);
    }
  });

  // Slepen: de kaart volgt je vinger en wisselt van plek zodra hij een buurkaart half voorbij is.
  app.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('.v-kaart');
    if (!k || e.target.closest('button') || vast || dicht || state.phase !== 'question') return;
    sleep = { y: e.clientY, k, id: k.dataset.id, bewogen: false };
    k.classList.add('drag');
    try { k.setPointerCapture(e.pointerId); } catch (err) { /* niet erg */ }
  });
  app.addEventListener('pointermove', (e) => {
    if (!sleep) return;
    const k = sleep.k;
    const stap = k.offsetHeight + parseFloat(getComputedStyle(k.parentNode).rowGap || 0);
    let dy = e.clientY - sleep.y;
    while (Math.abs(dy) > stap / 2 && verplaats(sleep.id, dy > 0 ? 1 : -1)) {
      sleep.y += dy > 0 ? stap : -stap;
      sleep.bewogen = true;
      dy = e.clientY - sleep.y;
    }
    k.style.transform = `translateY(${dy}px) scale(1.03)`;
  });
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

  if (verouderd()) return herlaad();
  if (me) start(); else joinForm();
})();
