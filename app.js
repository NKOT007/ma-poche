import { ouvrirDoc } from './docs.js';
import { cartes, bulles } from './jeux.js';
import { convertir } from './convert.js';
import { reglages, appliquerReglages, reglage } from './reglages.js';
import { installerSon } from './son-lecteur.js';

const $ = s => document.querySelector(s), vue = $('#vue'), audio = $('#audio');
export const el = (tag, props = {}, ...enfants) => { const e = Object.assign(document.createElement(tag), props); e.append(...enfants); return e; };
const P = { play: 'M8 5v14l11-7z', pause: 'M7 5h4v14H7zM13 5h4v14h-4z', prev: 'M6 5h2v14H6zM20 5v14L9 12z', next: 'M16 5h2v14h-2zM4 5l11 7-11 7z', bas: 'M6 9l6 6 6-6', retour: 'M15 5l-7 7 7 7',
  shuffle: 'M3 6h4l10 12h4M3 18h4l3-4M14 10l3-4h4M18 3l3 3-3 3M18 15l3 3-3 3', repeat: 'M5 11V9a3 3 0 013-3h11M16 3l3 3-3 3M19 13v2a3 3 0 01-3 3H5M8 21l-3-3 3-3', coeur: 'M12 20S4 15 4 9a4 4 0 018-1 4 4 0 018 1c0 6-8 11-8 11z',
  musique: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z', video: 'M3 6h13v12H3zM16 10l5-3v10l-5-3', doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', cartes: 'M4 6l10-3 4 15-10 3zM18 6l3 1-3 12', bulles: 'M8 12a4 4 0 100-8 4 4 0 000 8zM17 14a3 3 0 100-6 3 3 0 000 6zM11 21a3.500 3.500 0 100-7 3.500 3.500 0 000 7z', x: 'M6 6l12 12M18 6L6 18', reglages: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4' };
export function icone(n) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'), plein = ['play', 'pause', 'prev', 'next'].includes(n);
  s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', P[n]); p.setAttribute('fill', plein ? 'currentColor' : 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', plein ? '1' : '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.append(p); return s;
}

// Stockage local : la musique reste dans le téléphone
const base = new Promise((ok, ko) => { const r = indexedDB.open('poche', 1); r.onupgradeneeded = () => r.result.createObjectStore('pistes', { keyPath: 'id', autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const bd = async (mode, fn) => { const t = (await base).transaction('pistes', mode), r = fn(t.objectStore('pistes')); return new Promise((ok, ko) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => ko(t.error); }); };
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem('poche_' + k)) ?? d; } catch { return d; } };
const garder = (k, v) => { try { localStorage.setItem('poche_' + k, JSON.stringify(v)); } catch {} };

let effacer;
function message(texte, duree) {
  let m = $('#toast'); if (!m) document.body.append(m = el('div', { id: 'toast', role: 'status' }));
  m.textContent = texte; m.hidden = !texte; clearTimeout(effacer); if (duree) effacer = setTimeout(() => m.hidden = true, duree);
}

// Lecteur audio
let autoLecture = false, conversion = null, pistes = [], file = [], courant = null, url = null, shuffle = lire('shuffle', false), repeat = lire('repeat', 1), minuteur = null, filtre = '', favoris = false;
const nom = p => { const s = p.nom.replace(/\.[^.]+$/, '').replace(/_/g, ' '), i = s.indexOf(' - '); return i > 0 ? { artiste: s.slice(0, i), titre: s.slice(i + 3) } : { artiste: 'Artiste inconnu', titre: s }; };
const temps = s => isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
async function jouer(p, depart = 0, auto = true) {
  if (!p) return;
  courant = p; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(p.blob); audio.src = url;
  if (depart) audio.addEventListener('loadedmetadata', () => audio.currentTime = depart, { once: true });
  audio.playbackRate = lire('vitesse', 1);
  if (auto) await audio.play().catch(() => {});
  autoLecture = auto;
  const { titre, artiste } = nom(p);
  $('#m-titre').textContent = $('#l-titre').textContent = titre; $('#m-artiste').textContent = $('#l-artiste').textContent = artiste; $('#mini').hidden = false;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: titre, artist: artiste, album: 'Ma Poche', artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
  garder('dernier', p.id); majBoutons(); $('#liste') && liste();
}
function voisin(sens) {
  if (!file.length) return;
  const i = file.findIndex(p => p.id === courant?.id);
  if (shuffle && file.length > 1) { let j; do j = Math.floor(Math.random() * file.length); while (j === i); return jouer(file[j]); }
  jouer(file[(i + sens + file.length) % file.length]);
}
const actions = {
  play: () => courant && (audio.paused ? audio.play() : audio.pause()), next: () => voisin(1),
  prev: () => audio.currentTime > 4 ? audio.currentTime = 0 : voisin(-1),
  recule: () => audio.currentTime = Math.max(0, audio.currentTime - 10), avance: () => audio.currentTime += 10,
  shuffle: () => { shuffle = !shuffle; garder('shuffle', shuffle); majBoutons(); },
  repeat: () => { repeat = (repeat + 1) % 3; garder('repeat', repeat); majBoutons(); },
  vitesse: () => { const v = [1, 1.25, 1.5, 2, 0.75], n = v[(v.indexOf(audio.playbackRate) + 1) % v.length]; audio.playbackRate = n; garder('vitesse', n); majBoutons(); },
  minuteur: () => { const durees = [0, 15, 30, 60], n = durees[(durees.indexOf(+($('#min').dataset.n || 0)) + 1) % 4]; clearTimeout(minuteur); if (n) minuteur = setTimeout(() => { audio.pause(); $('#min').dataset.n = 0; majBoutons(); }, n * 60000); $('#min').dataset.n = n; majBoutons(); },
  fav: async () => { if (!courant) return; courant.fav = !courant.fav; await bd('readwrite', s => s.put(courant)); majBoutons(); $('#liste') && liste(); },
  fermer: () => history.back(),
};
function majBoutons() {
  const joue = !audio.paused;
  document.querySelectorAll('[data-a=play]').forEach(b => b.replaceChildren(icone(joue ? 'pause' : 'play')));
  $('#lecteur').classList.toggle('joue', joue); $('#mini').classList.toggle('joue', joue); document.querySelector('.egal')?.classList.toggle('stop', !joue);
  $('[data-a=shuffle]').classList.toggle('on', shuffle);
  const r = $('#lecteur [data-a=repeat]'); r.classList.toggle('on', repeat > 0); r.replaceChildren(icone('repeat'), ...(repeat === 2 ? [el('small', { textContent: '1' })] : []));
  $('#vit').textContent = audio.playbackRate + 'x'; const n = +($('#min').dataset.n || 0); $('#min').textContent = n ? `Arrêt ${n} min` : 'Minuteur'; $('#min').classList.toggle('on', n > 0);
  $('#fav').classList.toggle('on', !!courant?.fav); $('#fav').replaceChildren(icone('coeur'));
}
audio.onplay = audio.onpause = majBoutons;
audio.ontimeupdate = () => { if (audio.duration) $('#barre').value = audio.currentTime / audio.duration * 1000; $('#t1').textContent = temps(audio.currentTime); $('#t2').textContent = temps(audio.duration); garder('position', audio.currentTime); };
audio.onended = () => { if (repeat === 2) { audio.currentTime = 0; audio.play(); } else if (repeat === 1 || shuffle || file.findIndex(p => p.id === courant.id) < file.length - 1) voisin(1); };
// Format non lu par le téléphone : conversion une seule fois, puis enregistrement
audio.onerror = async () => {
  const p = courant;
  if (!p || conversion === p.id) return;
  if (p.converti) return message('Ce fichier ne peut pas être lu.', 4000);
  conversion = p.id;
  try {
    const blob = await convertir(new File([p.blob], p.nom), false, t => message(t));
    p.blob = blob; p.converti = true; await bd('readwrite', s => s.put(p)); message('');
    if (courant === p) await jouer(p, 0, autoLecture);
  } catch (e) { message(e.message || 'Conversion impossible.', 5000); }
  conversion = null;
};
$('#barre').oninput = e => { if (audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration; };
if ('mediaSession' in navigator) for (const [a, f] of [['play', () => audio.play()], ['pause', () => audio.pause()], ['previoustrack', actions.prev], ['nexttrack', actions.next], ['seekbackward', actions.recule], ['seekforward', actions.avance], ['seekto', d => audio.currentTime = d.seekTime]]) { try { navigator.mediaSession.setActionHandler(a, f); } catch {} }
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('button'); if (!b || b.closest('.scene')) return;
  const r = b.getBoundingClientRect(), o = el('i', { className: 'onde' });
  o.style.left = e.clientX - r.left + 'px'; o.style.top = e.clientY - r.top + 'px'; b.append(o); setTimeout(() => o.remove(), 600);
});
document.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) actions[a](); });
// Widget flottant : une petite fenêtre (image dans l'image) qui reste à l'écran par-dessus les autres applications.
const toile = el('canvas', { width: 640, height: 360 }), mini = el('video', { muted: true, playsInline: true });
let horloge = null;
function peindre() {
  const c = toile.getContext('2d'), { titre, artiste } = courant ? nom(courant) : { titre: 'Ma Poche', artiste: '' }, part = audio.duration ? audio.currentTime / audio.duration : 0;
  c.fillStyle = '#05302A'; c.fillRect(0, 0, 640, 360); c.textAlign = 'center';
  c.fillStyle = '#fff'; c.font = 'bold 40px system-ui, sans-serif'; c.fillText(titre, 320, 90, 600);
  c.fillStyle = '#9FD5C4'; c.font = '28px system-ui, sans-serif'; c.fillText(artiste, 320, 135, 600);
  c.fillStyle = '#F2B636';
  for (let i = 0; i < 24; i++) { const haut = audio.paused ? 8 : 14 + Math.abs(Math.sin(audio.currentTime * 5 + i * 1.7)) * 80; c.fillRect(56 + i * 22, 250 - haut, 14, haut); }
  c.fillStyle = '#ffffff33'; c.fillRect(40, 285, 560, 8); c.fillStyle = '#F2B636'; c.fillRect(40, 285, 560 * part, 8);
  c.fillStyle = '#fff'; c.font = '24px system-ui, sans-serif'; c.fillText(temps(audio.currentTime) + ' / ' + temps(audio.duration), 320, 335);
}
if (document.pictureInPictureEnabled && toile.captureStream) {
  $('#b-flotte').hidden = false;
  $('#b-flotte').onclick = async () => {
    if (!courant) return message('Lance d\'abord une musique.', 3000);
    try {
      peindre(); if (!mini.srcObject) mini.srcObject = toile.captureStream(10);
      horloge ||= setInterval(peindre, 200);
      await mini.play(); await mini.requestPictureInPicture();
    } catch { clearInterval(horloge); horloge = null; message('Ton téléphone ne permet pas la fenêtre flottante ici.', 4000); }
  };
  mini.addEventListener('leavepictureinpicture', () => { clearInterval(horloge); horloge = null; mini.pause(); });
}
// Le lecteur des notifications et de l'écran verrouillé suit l'état et la position.
if ('mediaSession' in navigator) for (const ev of ['play', 'pause', 'loadedmetadata', 'seeked', 'ratechange']) audio.addEventListener(ev, () => {
  navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
  if (isFinite(audio.duration) && audio.duration > 0) try { navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate }); } catch {}
});
const animer = installerSon({ audio, piste: () => courant, sauver: p => bd('readwrite', s => s.put(p)), message });
$('#ouvrir').onclick = () => { history.pushState({ lecteur: 1 }, '', location.hash); $('#lecteur').hidden = false; animer(); };
addEventListener('popstate', () => $('#lecteur').hidden = true);

function liste() {
  const zone = $('#liste');
  const vus = pistes.filter(p => (!favoris || p.fav) && p.nom.toLowerCase().includes(filtre));
  file = vus.length ? vus : pistes;
  zone.replaceChildren(...vus.map(p => {
    const { titre, artiste } = nom(p);
    const ouvrir = el('button', { className: 'nom', onclick: () => jouer(p) }, el('span', {}, el('b', { textContent: titre }), el('small', { textContent: artiste + (p.fav ? ' · favori' : '') })));
    const supprimer = el('button', { ariaLabel: 'Retirer', onclick: async () => { if (!confirm(`Retirer « ${titre} » de l'application ?`)) return; await bd('readwrite', s => s.delete(p.id)); pistes = pistes.filter(x => x.id !== p.id); liste(); } }, icone('x'));
    const actif = p.id === courant?.id, egal = el('span', { className: 'egal' + (audio.paused ? ' stop' : '') }, el('i'), el('i'), el('i'));
    return el('div', { className: 'item' + (actif ? ' on' : '') }, ouvrir, ...(actif ? [egal] : []), supprimer);
  }));
  if (!vus.length) zone.append(el('p', { className: 'vide', textContent: pistes.length ? 'Aucun morceau trouvé.' : 'Ajoute tes morceaux : ils seront gardés dans l\'application, même sans connexion.' }));
}
const choisir = (accept, multiple, fn) => { const i = el('input', { type: 'file', accept, multiple, hidden: true }); i.onchange = () => { if (i.files.length) fn([...i.files]); i.remove(); }; document.body.append(i); i.click(); };
function musique() {
  const ajouter = () => choisir('', true, async fichiers => {
    try {
      for (const f of fichiers.filter(f => !/\.(jpe?g|png|gif|webp|pdf|docx?|xlsx?|pptx?|txt|apk|zip)$/i.test(f.name))) if (!pistes.some(p => p.nom === f.name && p.blob.size === f.size)) { const p = { nom: f.name, blob: f, fav: false }; p.id = await bd('readwrite', s => s.add(p)); pistes.push(p); }
      navigator.storage?.persist?.();
    } catch { alert('Espace insuffisant sur le téléphone pour ajouter ces morceaux.'); }
    liste();
  });
  const fav = el('button', { className: 'puce' + (favoris ? ' on' : ''), textContent: 'Favoris', onclick: () => { favoris = !favoris; fav.classList.toggle('on', favoris); liste(); } });
  vue.append(el('div', { className: 'ligne' }, el('button', { className: 'btn', textContent: 'Ajouter de la musique', onclick: ajouter }), fav, el('button', { className: 'puce', textContent: 'Tout lire', onclick: () => jouer(file[shuffle ? Math.floor(Math.random() * file.length) : 0]) })),
    el('div', { className: 'ligne' }, el('input', { type: 'search', placeholder: 'Chercher un titre ou un artiste', value: filtre, oninput: e => { filtre = e.target.value.toLowerCase(); liste(); } })), el('div', { id: 'liste' }));
  liste();
}
let urlVideo;
function video() {
  const v = el('video', { controls: true, playsInline: true, hidden: true }), titre = el('p', { className: 'vide', textContent: 'Choisis une vidéo, quel que soit son format.' });
  let fichier, converti = false, present = true;
  auDepart(() => present = false);
  const charger = blob => { URL.revokeObjectURL(urlVideo); urlVideo = URL.createObjectURL(blob); v.src = urlVideo; v.hidden = false; v.play().catch(() => {}); };
  const secours = async () => {
    if (converti) return titre.textContent = 'Cette vidéo ne peut pas être lue.';
    converti = true; v.hidden = true;
    try { const blob = await convertir(fichier, true, t => titre.textContent = t + ' Garde cet écran ouvert.'); if (present) { titre.textContent = fichier.name; charger(blob); } }
    catch (e) { titre.textContent = e.message || 'Conversion impossible.'; }
  };
  v.onplay = () => audio.pause(); v.onerror = secours;
  v.onloadedmetadata = () => { if (!v.videoWidth) secours(); }; // son seul : image non prise en charge
  vue.append(el('button', { className: 'btn', textContent: 'Ouvrir une vidéo', onclick: () => choisir('', false, ([f]) => { fichier = f; converti = false; titre.textContent = f.name; charger(f); }) }), titre, v);
}
function documents() {
  const zone = el('div');
  vue.append(el('button', { className: 'btn', textContent: 'Ouvrir un document', onclick: () => choisir('.pdf,.docx,.xlsx,.pptx', false, ([f]) => ouvrirDoc(f, zone)) }), el('p', { className: 'vide', textContent: 'PDF, Word (.docx), Excel (.xlsx) et PowerPoint (.pptx)' }), zone);
}
function accueil() {
  const tuile = (h, i, t, s, c = '') => el('button', { className: 'tuile ' + c, onclick: () => location.hash = h }, icone(i), el('span', {}, t, el('small', { textContent: s })));
  vue.append(el('div', { className: 'grille' }, tuile('musique', 'musique', 'Musique', `${pistes.length} morceau(x)`, 'star'), tuile('video', 'video', 'Vidéos', 'Lecteur'), tuile('documents', 'doc', 'Documents', 'PDF, Word, Excel'), tuile('cartes', 'cartes', 'Gobelets', 'Trouve la pièce'), tuile('bulles', 'bulles', 'Bulles', 'Tire et éclate'), tuile('reglages', 'reglages', 'Réglages', 'Thème, photo de fond, paroles', 'large')));
}

const ecrans = { '': ['Ma Poche', accueil], reglages: ['Réglages', () => reglages(vue)], musique: ['Musique', musique], video: ['Vidéos', video], documents: ['Documents', documents], cartes: ['Gobelets', () => cartes(vue)], bulles: ['Bulles', () => bulles(vue)] };
let quitter = null;
export const auDepart = f => quitter = f;
function afficher() {
  quitter?.(); quitter = null;
  const [titre, rendu] = ecrans[location.hash.slice(1)] || ecrans[''];
  $('#titre').textContent = location.hash.slice(1) ? titre : reglage('nom') || titre; $('#retour').hidden = !location.hash.slice(1); vue.replaceChildren(); rendu(); scrollTo(0, 0);
  vue.classList.remove('entre'); void vue.offsetWidth; vue.classList.add('entre');
}
addEventListener('hashchange', afficher);
$('#retour').append(icone('retour')); $('#retour').onclick = () => location.hash = '';
for (const [s, n] of [['[data-a=prev]', 'prev'], ['[data-a=next]', 'next'], ['[data-a=shuffle]', 'shuffle'], ['[data-a=fermer]', 'bas']]) document.querySelectorAll(s).forEach(b => b.replaceChildren(icone(n)));
let invite;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; $('#installer').hidden = false; });
$('#installer').onclick = () => { invite.prompt(); $('#installer').hidden = true; };
navigator.serviceWorker?.register('sw.js');
indexedDB.deleteDatabase('poche-fichiers'); // ancien gestionnaire retiré : aucun fichier du téléphone n'est touché
appliquerReglages();
try { pistes = await bd('readonly', s => s.getAll()); } catch { alert('Le stockage est indisponible (navigation privée ?).'); }
file = pistes;
const dernier = pistes.find(p => p.id === lire('dernier'));
if (dernier) await jouer(dernier, lire('position', 0), false);
majBoutons(); afficher(); $('#boot').remove();
