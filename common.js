// Gedeelde hulpjes voor tv-scherm en telefoon
const MAANDEN = ['', 'januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli',
  'augustus', 'september', 'oktober', 'november', 'december'];
const EV = Object.fromEntries(window.TIJDLIJN.map((e) => [e.id, e]));

// De datum voluit: 3 januari
const datum = (e) => (e.dag ? e.dag + ' ' : '') + MAANDEN[e.maand];

// Gebeurde a eerder in het jaar dan b?
const eerder = (a, b) => a.maand * 100 + (a.dag || 0) < b.maand * 100 + (b.dag || 0);

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Avatar van een speler: selfie of emoji op een kleur. Alles wat van een
// telefoon komt wordt eerst gecontroleerd voordat het in de pagina belandt.
function avatarHTML(p, cls) {
  p = p || {};
  const c = 'av ' + (cls || '');
  if (typeof p.foto === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.foto)) {
    return `<span class="${c}" style="background-image:url(${p.foto})"></span>`;
  }
  const kleur = /^#[0-9a-fA-F]{6}$/.test(p.kleur) ? p.kleur : '#7b5cff';
  return `<span class="${c}" style="background:${kleur}">${esc(p.emoji || '🙂')}</span>`;
}

function ranglijst(players, scores) {
  scores = scores || {};
  return Object.keys(players || {})
    .map((id) => ({ id, ...players[id], score: scores[id] || 0 }))
    .sort((a, b) => b.score - a.score || String(a.naam).localeCompare(String(b.naam)));
}

// Staat er een nieuwere versie online dan deze pagina heeft geladen? Dan één keer
// vers laden, zodat tv en telefoons nooit met verschillende versies spelen.
async function versieCheck(pagina) {
  try {
    const html = await (await fetch(pagina + '?nc=' + Date.now(), { cache: 'no-store' })).text();
    const m = html.match(/window\.V = '(\w+)'/);
    if (!m || m[1] === window.V || sessionStorage.getItem('show-versie-' + m[1])) return false;
    sessionStorage.setItem('show-versie-' + m[1], '1');
    const u = new URL(location.href);
    u.searchParams.set('v', m[1]);
    location.replace(u.href);
    return true;
  } catch (e) { return false; }
}
