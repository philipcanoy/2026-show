// Eén kleine database-laag met twee uitvoeringen:
//  - Firebase Realtime Database (als FIREBASE_CONFIG is ingevuld)
//  - demomodus via localStorage (alleen tabbladen in dezelfde browser)
window.DB = (function () {
  const cfg = window.FIREBASE_CONFIG;
  const api = { mode: cfg && cfg.databaseURL ? 'firebase' : 'demo' };

  function loadScript(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Kon ' + src + ' niet laden'));
      document.head.appendChild(s);
    });
  }

  if (api.mode === 'firebase') {
    let db;
    const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
    api.init = async () => {
      await loadScript(V + 'firebase-app-compat.js');
      await loadScript(V + 'firebase-database-compat.js');
      firebase.initializeApp(cfg);
      db = firebase.database();
    };
    api.set = (p, v) => db.ref(p).set(v);
    api.update = (p, v) => db.ref(p).update(v);
    api.get = async (p) => (await db.ref(p).get()).val();
    api.on = (p, cb) => db.ref(p).on('value', (s) => cb(s.val()));
    return api;
  }

  // ---- demomodus ----
  const KEY = 'show-demo-db';
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel(KEY) : null;
  const listeners = [];
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const keys = (p) => p.split('/').filter(Boolean);
  function getAt(tree, p) {
    let o = tree;
    for (const k of keys(p)) { if (o == null) return null; o = o[k]; }
    return o === undefined ? null : o;
  }
  function setAt(tree, p, v) {
    const ks = keys(p); let o = tree;
    for (let i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {};
      o = o[ks[i]];
    }
    if (v === null || v === undefined) delete o[ks[ks.length - 1]];
    else o[ks[ks.length - 1]] = v;
  }
  function notify() {
    const t = read();
    listeners.forEach((l) => {
      const v = getAt(t, l.path), j = JSON.stringify(v);
      if (j !== l.last) { l.last = j; l.cb(v); }
    });
  }
  function write(fn) {
    const t = read(); fn(t);
    localStorage.setItem(KEY, JSON.stringify(t));
    if (bc) bc.postMessage(1);
    notify();
    return Promise.resolve();
  }
  if (bc) bc.onmessage = notify;
  window.addEventListener('storage', (e) => { if (e.key === KEY) notify(); });

  api.init = async () => {};
  api.set = (p, v) => write((t) => setAt(t, p, v));
  api.update = (p, v) => write((t) => Object.keys(v).forEach((k) => setAt(t, p + '/' + k, v[k])));
  api.get = async (p) => getAt(read(), p);
  api.on = (p, cb) => { const l = { path: p, cb, last: undefined }; listeners.push(l); setTimeout(notify, 0); };
  return api;
})();
