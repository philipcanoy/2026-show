// Telefoonscherm van een speler: meedoen, avatar kiezen en antwoorden.
(async function () {
  const app = document.querySelector('#app');
  const S = window.SHOW;
  const EMOJI = ['🦊', '🐼', '🦄', '🐸', '🐙', '🦁', '🐧', '🐨', '🦖', '🐝', '🍕', '🍩',
    '🌮', '🍾', '🎸', '🚀', '👽', '🤖', '👻', '🤡', '🥳', '😎', '🧙', '🦸'];
  const KLEUR = ['#ef476f', '#ff9f1c', '#ffd166', '#06d6a0', '#118ab2', '#7b5cff', '#f15bb5', '#8d99ae'];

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

  const pidKey = 'show-pid-' + room;
  let pid = localStorage.getItem(pidKey);
  let me = pid ? await DB.get(`${base}/players/${pid}`) : null;
  let players = {}, joined = false, listening = false, viewKey = '', tick = null;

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
    const cur = EV[state.current];
    const tl = state.timeline || [];
    let h = `<div class="pq"><span>${cur.emoji}</span><b>${esc(cur.titel)}</b></div>
      <div class="pbar"><i id="pbar"></i></div>
      <p class="hint">Tik op de plek waar dit in de tijdlijn hoort</p><div class="ptl">`;
    for (let i = 0; i <= tl.length; i++) {
      const label = tl.length && i === 0 ? 'Hiervoor' : i === tl.length ? 'Hierna' : 'Hiertussen';
      h += `<button class="gap" data-slot="${i}">${label}</button>`;
      if (i < tl.length) {
        const e = EV[tl[i]];
        h += `<div class="pcard"><span class="m">${MAANDEN[e.maand].slice(0, 3)}</span><span>${e.emoji} ${esc(e.titel)}</span></div>`;
      }
    }
    return h + '</div>';
  }

  function markChoice() {
    const v = localStorage.getItem(ansKey());
    app.querySelectorAll('.gap').forEach((b) => {
      const on = v !== null && b.dataset.slot === v;
      b.classList.toggle('on', on);
      if (on) b.textContent = '📍 Hier';
    });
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
    if (state.phase === 'intro') return '<div class="big">📅</div><h2>De Tijdlijn van 2026</h2><p class="sub">Kijk naar de tv voor de uitleg. Zo meteen kies je hier je antwoord.</p>';
    return `<div class="big wave">👋</div><h2>Je bent binnen, ${esc(me.naam)}!</h2><p class="sub">Kijk naar de tv. De show begint zo.</p>`;
  }

  function render() {
    if (!joined) return;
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
      markChoice();
      const t0 = Date.now(), dur = (state.dur || S.tijdPerVraag) * 1000;
      tick = setInterval(() => {
        const left = Math.max(0, 1 - (Date.now() - t0) / dur);
        const bar = document.querySelector('#pbar');
        if (bar) bar.style.width = left * 100 + '%';
        if (!left) { clearInterval(tick); app.querySelectorAll('.gap').forEach((b) => (b.disabled = true)); }
      }, 100);
    }
  }

  app.addEventListener('click', (e) => {
    const gap = e.target.closest('.gap');
    if (!gap || gap.disabled || state.phase !== 'question') return;
    const slot = Number(gap.dataset.slot);
    localStorage.setItem(ansKey(), String(slot));
    app.querySelectorAll('.gap').forEach((b, i, all) => {
      b.textContent = all.length > 1 && i === 0 ? 'Hiervoor' : i === all.length - 1 ? 'Hierna' : 'Hiertussen';
    });
    markChoice();
    if (navigator.vibrate) navigator.vibrate(20);
    DB.set(`${base}/answers/q${state.q}/${pid}`, { slot });
  });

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

  if (me) start(); else joinForm();
})();
