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

  function questionHTML() {
    const cur = EV[state.current], ref = EV[state.ref];
    const beeld = cur.foto ? `<img class="s-foto" src="${esc(cur.foto)}" alt="">` : `<span class="s-emo">${cur.emoji}</span>`;
    return `<p class="s-vraag">Gebeurde dit vóór of ná…</p>
      <div class="s-ref"><span>${ref.emoji}</span><b>${esc(ref.titel)}</b><i>${MAANDEN[ref.maand]}</i></div>
      <div class="s-area"><div class="s-card" id="kaart">
        <span class="s-stamp voor">Ervoor</span><span class="s-stamp na">Erna</span>
        ${beeld}<b>${esc(cur.titel)}</b></div></div>
      <div class="pbar"><i id="pbar"></i></div>
      <div class="s-knoppen">
        <button class="s-knop" data-k="voor">← Ervoor</button>
        <button class="s-knop" data-k="na">Erna →</button>
      </div>
      <p class="hint">Swipe de kaart naar links of rechts, of tik op een knop</p>`;
  }

  // Laat zien wat er nu gekozen is: de kaart hangt naar die kant.
  function markChoice() {
    const v = localStorage.getItem(ansKey());
    const k = app.querySelector('#kaart');
    if (!k) return;
    k.classList.remove('drag', 'pre-voor', 'pre-na');
    k.classList.toggle('is-voor', v === 'voor');
    k.classList.toggle('is-na', v === 'na');
    k.style.transform = '';
    app.querySelectorAll('.s-knop').forEach((b) => b.classList.toggle('on', b.dataset.k === v));
  }

  function kies(k) {
    if (state.phase !== 'question' || dicht) return markChoice();
    localStorage.setItem(ansKey(), k);
    markChoice();
    if (navigator.vibrate) navigator.vibrate(20);
    DB.set(`${base}/answers/q${state.q}/${pid}`, { keuze: k });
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
      const cur = EV[state.current];
      const r = state.results && state.results[pid];
      const head = r && r.ok ? `<div class="big">🎉</div><h2>Goed! +${r.pts}</h2>`
        : r ? '<div class="big">😬</div><h2>Helaas, net niet</h2>'
          : '<div class="big">⏰</div><h2>Geen antwoord gegeven</h2>';
      return `${head}<p class="sub">${cur.emoji} ${esc(cur.titel)}</p>
        <p class="score-big month">${MAANDEN[cur.maand]} 2026</p>`;
    }
    if (state.phase === 'intro' || state.phase === 'titel') return '<div class="big">📅</div><h2>Ervoor of Erna?</h2><p class="sub">Kijk naar de tv voor de uitleg. Zo meteen kies je hier je antwoord.</p>';
    return `<div class="big wave">👋</div><h2>Je bent binnen, ${esc(me.naam)}!</h2><p class="sub">Kijk naar de tv. De show begint zo.</p>`;
  }

  // Draait deze telefoon een andere versie dan de tv, of kent hij een nieuwsfeit niet?
  // Dan één keer vers laden; lukt dat niet, dan zeggen wat er aan de hand is.
  function verouderd() {
    if (state.v && window.V && state.v !== window.V) return true;
    return ['question', 'reveal'].includes(state.phase) && (!EV[state.current] || (state.phase === 'question' && !EV[state.ref]));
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
        if (!left) { clearInterval(tick); dicht = true; app.querySelectorAll('.s-knop').forEach((b) => (b.disabled = true)); }
      }, 100);
    }
  }

  app.addEventListener('click', (e) => {
    const knop = e.target.closest('.s-knop');
    if (knop && !knop.disabled) kies(knop.dataset.k);
  });

  // Swipen: de kaart volgt je vinger; ver genoeg naar links of rechts is een keuze.
  app.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('#kaart');
    if (!k || dicht || state.phase !== 'question') return;
    sleep = { x: e.clientX, dx: 0, k };
    k.classList.add('drag');
    try { k.setPointerCapture(e.pointerId); } catch (err) { /* niet erg */ }
  });
  app.addEventListener('pointermove', (e) => {
    if (!sleep) return;
    sleep.dx = e.clientX - sleep.x;
    sleep.k.style.transform = `translateX(${sleep.dx}px) rotate(${sleep.dx / 18}deg)`;
    sleep.k.classList.toggle('pre-voor', sleep.dx < -40);
    sleep.k.classList.toggle('pre-na', sleep.dx > 40);
  });
  const los = () => {
    if (!sleep) return;
    const dx = sleep.dx;
    sleep = null;
    if (Math.abs(dx) > 70) kies(dx < 0 ? 'voor' : 'na'); else markChoice();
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
