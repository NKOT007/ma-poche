// Ondes, table de mixage et paroles du lecteur
import { el } from './app.js';
import { reglage } from './reglages.js';
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem('poche_' + k)) ?? d; } catch { return d; } };
const garder = (k, v) => { try { localStorage.setItem('poche_' + k, JSON.stringify(v)); } catch {} };

export function installerSon({ audio, piste, sauver, message }) {
  const $ = s => document.querySelector(s), lecteur = $('#lecteur'), toile = $('#ondes'), x = toile.getContext('2d'), panneau = $('#panneau');

  // --- Ondes : on lit le morceau une fois, sans toucher à la lecture (elle continue écran éteint)
  let env = null, pour = null, boucle = 0;
  async function analyser() {
    const p = piste(); if (!p || pour === p.id) return;
    pour = p.id; env = null;
    if (p.blob.size > 40e6) return;
    try {
      const b = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await p.blob.arrayBuffer()), d = b.getChannelData(0), pas = 266, e = [];
      let grave = 0;
      for (let i = 0; i < d.length; i += pas) {
        let s = 0, g = 0, n = 0;
        for (let j = i; j < i + pas && j < d.length; j++) { grave += .11 * (d[j] - grave); s += d[j] * d[j]; g += grave * grave; n++; }
        e.push(Math.sqrt(s / n) + 1.6 * Math.sqrt(g / n)); // force totale + coups de basse
      }
      // contraste : le plus faible du morceau devient plat, le plus fort remplit l'écran
      const t = [...e].sort((a, b) => a - b), bas = t[Math.floor(t.length * .05)] || 0, haut = t[Math.floor(t.length * .97)] || 1;
      if (pour === p.id) env = e.map(v => Math.min(1.1, Math.max(0, (v - bas) / (haut - bas || 1))) ** 1.7);
    } catch {}
  }
  let force = 0, phase = 0;
  function dessiner() {
    boucle = 0; if (lecteur.hidden || document.hidden) return;
    const w = toile.width, h = toile.height, joue = !audio.paused, now = performance.now() / 1000;
    const cible = !joue ? 0 : env ? env[Math.floor(audio.currentTime * 8000 / 266)] || 0 : .35 + .25 * Math.sin(now * 6);
    force += (cible - force) * (cible > force ? .55 : .14); // monte vite, redescend doucement
    phase += .03 + force * .16;
    const css = getComputedStyle(document.body), couleurs = [css.getPropertyValue('--a'), css.getPropertyValue('--b2') || '#34d399', '#ffffff'];
    x.clearRect(0, 0, w, h);
    [[1, 2.2, 0, .85], [.75, 3.3, 2, .6], [.5, 4.6, 4, .45]].forEach(([ampli, freq, dec, alpha], n) => {
      const a = 3 + force * h * .46 * ampli, y = u => Math.sin(u * Math.PI) ** 1.3 * a * Math.sin(u * freq * Math.PI * 2 + phase * (n + 1) * .8 + dec);
      x.beginPath(); for (let i = 0; i <= 90; i++) x.lineTo(i / 90 * w, h / 2 + y(i / 90)); for (let i = 90; i >= 0; i--) x.lineTo(i / 90 * w, h / 2 - y(i / 90) * .55);
      x.globalAlpha = alpha * .28; x.fillStyle = couleurs[n]; x.fill(); x.globalAlpha = alpha; x.strokeStyle = couleurs[n]; x.lineWidth = 3; x.shadowColor = couleurs[n]; x.shadowBlur = 6 + force * 26; x.stroke(); x.shadowBlur = 0;
    });
    x.globalAlpha = 1;
    boucle = requestAnimationFrame(dessiner);
  }
  const relancer = () => { paroles.charger(); if (lecteur.hidden) return; analyser(); if (!boucle) boucle = requestAnimationFrame(dessiner); };

  // --- Table de mixage
  const mix = { volume: 1, basses: 0, mediums: 0, aigus: 0, balance: 0, ...lire('mix', {}) };
  let ctx, filtres, balance;
  const reglagesSon = () => mix.basses || mix.mediums || mix.aigus || mix.balance;
  function brancher() {
    if (ctx) return ctx.resume();
    ctx = new AudioContext({ latencyHint: 'playback' });
    filtres = [['lowshelf', 200], ['peaking', 1200], ['highshelf', 4000]].map(([type, f]) => Object.assign(ctx.createBiquadFilter(), { type })).map((n, i) => (n.frequency.value = [200, 1200, 4000][i], n));
    balance = ctx.createStereoPanner();
    ctx.createMediaElementSource(audio).connect(filtres[0]).connect(filtres[1]).connect(filtres[2]).connect(balance).connect(ctx.destination);
    ctx.resume();
  }
  function appliquer() {
    audio.volume = mix.volume;
    if (reglagesSon()) brancher();
    if (ctx) { ['basses', 'mediums', 'aigus'].forEach((k, i) => filtres[i].gain.value = mix[k]); balance.pan.value = mix.balance; }
    garder('mix', mix);
  }
  audio.volume = mix.volume;
  audio.addEventListener('play', () => { if (reglagesSon()) appliquer(); else ctx?.resume(); relancer(); });
  audio.addEventListener('loadedmetadata', relancer);

  const curseur = (nom, min, max, pas, valeur, format, changer) => {
    const v = el('small', { textContent: format(valeur) }), i = el('input', { type: 'range', min, max, step: pas, value: valeur, ariaLabel: nom });
    i.oninput = () => { changer(+i.value); v.textContent = format(+i.value); };
    return el('label', { className: 'piste' }, el('span', {}, nom, v), i);
  };
  const db = v => (v > 0 ? '+' : '') + v + ' dB', pc = v => Math.round(v * 100) + ' %';
  function table() {
    const muet = el('button', { className: 'puce' + (audio.muted ? ' on' : ''), textContent: audio.muted ? 'Son coupé' : 'Couper le son' });
    muet.onclick = () => { audio.muted = !audio.muted; table(); };
    const regle = k => v => { mix[k] = v; appliquer(); };
    ouvrir('mix', 'Table de mixage',
      curseur('Volume', 0, 1, .01, mix.volume, pc, regle('volume')),
      curseur('Basses', -12, 12, 1, mix.basses, db, regle('basses')),
      curseur('Médiums', -12, 12, 1, mix.mediums, db, regle('mediums')),
      curseur('Aigus', -12, 12, 1, mix.aigus, db, regle('aigus')),
      curseur('Balance', -1, 1, .1, mix.balance, v => !v ? 'centre' : (v < 0 ? 'gauche ' : 'droite ') + pc(Math.abs(v)), regle('balance')),
      curseur('Vitesse', .5, 2, .05, audio.playbackRate, v => v + 'x', v => { audio.playbackRate = v; garder('vitesse', v); $('#vit').textContent = v + 'x'; }),
      el('div', { className: 'ligne centre' }, muet, el('button', { className: 'puce', textContent: 'Réinitialiser', onclick: () => { Object.assign(mix, { volume: 1, basses: 0, mediums: 0, aigus: 0, balance: 0 }); audio.muted = false; audio.playbackRate = 1; garder('vitesse', 1); $('#vit').textContent = '1x'; appliquer(); table(); } })),
      el('small', { textContent: 'Si la lecture s\'arrête écran éteint après un réglage de tonalité, réinitialise puis relance l\'application.' }));
  }

  // --- Paroles : trouvées toutes seules d'après le titre, gardées, puis affichées au rythme du morceau
  const paroles = (() => {
    let lignes = [], sync = false, pour = null, actif = -2;
    const enCours = new Set();
    async function etiquettes(blob) { // titre, artiste et paroles intégrés aux MP3
      const out = {}, h = new Uint8Array(await blob.slice(0, 10).arrayBuffer());
      if (String.fromCharCode(...h.slice(0, 3)) !== 'ID3' || h[3] < 3) return out;
      const sync4 = a => a.reduce((n, o) => n * 128 + o, 0), gros = a => a.reduce((n, o) => n * 256 + o, 0);
      const d = new Uint8Array(await blob.slice(10, 10 + Math.min(sync4(h.slice(6)), 4e6)).arrayBuffer());
      const lire = (c, enc) => new TextDecoder(['iso-8859-1', 'utf-16', 'utf-16be', 'utf-8'][enc] || 'utf-8').decode(c).replace(/\0+$/, '');
      for (let i = 0; i + 10 < d.length && d[i];) {
        const nom = String.fromCharCode(...d.slice(i, i + 4)), n = (h[3] === 4 ? sync4 : gros)(d.slice(i + 4, i + 8)), c = d.slice(i + 10, i + 10 + n);
        if (nom === 'TIT2') out.titre = lire(c.slice(1), c[0]);
        if (nom === 'TPE1') out.artiste = lire(c.slice(1), c[0]);
        if (nom === 'USLT') { const large = c[0] === 1 || c[0] === 2; let j = 4; while (j < c.length && (large ? c[j] || c[j + 1] : c[j])) j += large ? 2 : 1; out.paroles = lire(c.slice(j + (large ? 2 : 1)), c[0]); }
        i += 10 + n;
      }
      return out;
    }
    const propre = s => (s || '').replace(/_/g, ' ').replace(/\(.*?\)|\[.*?\]|\{.*?\}/g, ' ').replace(/\b(official|officiel|video|vidéo|clip|audio|lyrics?|paroles|hd|4k|\d{2,3} ?kbps|mp3)\b/gi, ' ').replace(/\b(www\.)?[\w-]+\.(com|net|org)\b/gi, ' ').replace(/^\s*\d{1,3}\s*[.\-]\s*/, '').replace(/\s+/g, ' ').trim();
    async function identite(p) {
      const e = await etiquettes(p.blob).catch(() => ({}));
      const nom = p.nom.replace(/\.[^.]+$/, '').replace(/_/g, ' '), i = nom.indexOf(' - ');
      return { titre: propre(e.titre || (i > 0 ? nom.slice(i + 3) : nom)), artiste: propre(e.artiste || (i > 0 ? nom.slice(0, i) : '')), paroles: e.paroles };
    }
    async function requete(params) { const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams(params)); if (!r.ok) throw 0; return (await r.json()).filter(a => a.syncedLyrics || a.plainLyrics); }
    function meilleure(l, duree) {
      const ecart = a => duree && a.duration ? Math.abs(a.duration - duree) : 99;
      const calees = l.filter(a => a.syncedLyrics).sort((a, b) => ecart(a) - ecart(b));
      return calees[0]?.syncedLyrics || [...l].sort((a, b) => ecart(a) - ecart(b))[0]?.plainLyrics || '';
    }
    async function enregistrer(p, texte) { p.paroles = texte; p.cherche = true; await sauver(p); if (piste() === p) { pour = null; preparer(); if (!panneau.hidden && panneau.dataset.type === 'paroles') panneauParoles(); } }
    function decouper(texte) {
      const out = [];
      for (const l of texte.split(/\r?\n/)) {
        const temps = [...l.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)], mot = l.replace(/\[[^\]]*\]/g, '').trim();
        if (temps.length) temps.forEach(m => out.push({ t: +m[1] * 60 + +m[2], mot }));
        else if (!/^\[[a-z]+:/i.test(l)) out.push({ t: null, mot: l.trim() });
      }
      sync = out.some(l => l.t !== null);
      return sync ? out.filter(l => l.t !== null).sort((a, b) => a.t - b.t) : out.filter(l => l.mot);
    }
    const ecrire = (a, b = '') => { $('#chant b').textContent = a; $('#chant small').textContent = b; };
    function preparer() {
      const p = piste(); pour = p?.id; actif = -2; lignes = p?.paroles ? decouper(p.paroles) : [];
      if (!lignes.length) ecrire(enCours.has(p?.id) ? 'Recherche des paroles…' : 'Pas encore de paroles', enCours.has(p?.id) ? '' : 'Touche ici pour les chercher');
      else suivre();
    }
    async function charger() {
      const p = piste(); if (!p) return;
      if (pour !== p.id) preparer();
      if (p.paroles || p.cherche || enCours.has(p.id) || !audio.duration) return;
      enCours.add(p.id);
      try {
        const id = await identite(p);
        if (id.paroles) await enregistrer(p, id.paroles);
        else if (navigator.onLine && reglage('auto') !== false && id.titre) {
          if (piste() === p) preparer();
          let l = id.artiste ? await requete({ track_name: id.titre, artist_name: id.artiste }) : [];
          if (!l.length) l = await requete({ q: `${id.artiste} ${id.titre}`.trim() });
          const t = meilleure(l, audio.duration);
          if (piste() === p) { if (t) await enregistrer(p, t); else { p.cherche = true; await sauver(p); } }
        }
      } catch {} // hors ligne ou service indisponible : nouvel essai à la prochaine écoute
      enCours.delete(p.id); if (piste() === p) preparer();
    }
    function suivre() {
      if (!lignes.length) return;
      const decalage = piste()?.decalage || 0;
      let n;
      if (sync) { n = -1; while (n + 1 < lignes.length && lignes[n + 1].t + decalage <= audio.currentTime + .25) n++; }
      else n = audio.duration ? Math.min(lignes.length - 1, Math.floor(Math.max(0, audio.currentTime / audio.duration - .05) / .9 * lignes.length)) : 0;
      if (n === actif) return;
      actif = n;
      ecrire(n < 0 ? '♪' : lignes[n].mot || '♪', lignes[n + 1]?.mot || '');
      const ps = panneau.querySelectorAll('#texte p'); if (panneau.hidden || !ps.length) return;
      panneau.querySelector('#texte .ici')?.classList.remove('ici');
      if (ps[n]) { ps[n].classList.add('ici'); const z = $('#texte'); z.scrollTo({ top: ps[n].offsetTop - z.clientHeight / 2, behavior: 'smooth' }); }
    }
    audio.addEventListener('timeupdate', () => { if (pour === piste()?.id) suivre(); });
    audio.addEventListener('durationchange', () => charger());
    addEventListener('online', () => charger());

    async function panneauParoles() {
      const p = piste(); if (!p) return;
      preparer();
      const id = await identite(p);
      const champ = el('input', { type: 'search', value: `${id.artiste} ${id.titre}`.trim(), ariaLabel: 'Titre et artiste' }), choix = el('div');
      const saisie = el('textarea', { rows: 4, placeholder: 'Ou colle les paroles ici', value: p.paroles || '' });
      const chercher = async () => {
        if (!navigator.onLine) return message('Connecte-toi à internet pour la recherche.', 4000);
        message('Recherche…');
        try {
          const l = (await requete({ q: champ.value })).slice(0, 8); message('');
          if (!l.length) return message('Aucune parole trouvée. Corrige le titre ou colle le texte.', 5000);
          choix.replaceChildren(...l.map(a => el('button', { className: 'item choix', onclick: () => enregistrer(p, a.syncedLyrics || a.plainLyrics) }, el('span', {}, el('b', { textContent: a.trackName }), el('small', { textContent: a.artistName + (a.syncedLyrics ? ' · calées sur la musique' : '') })))));
        } catch { message('La recherche a échoué. Réessaie plus tard.', 4000); }
      };
      const caler = d => async () => { p.decalage = (p.decalage || 0) + d; await sauver(p); actif = -2; suivre(); message(`Décalage : ${p.decalage > 0 ? '+' : ''}${p.decalage} s`, 1500); };
      const outils = el('div', { hidden: !!lignes.length },
        el('div', { className: 'ligne' }, champ, el('button', { className: 'btn', textContent: 'Chercher', onclick: chercher })), choix,
        saisie, el('div', { className: 'ligne centre' }, el('button', { className: 'puce', textContent: 'Enregistrer le texte', onclick: () => enregistrer(p, saisie.value) })));
      ouvrir('paroles', 'Paroles',
        ...(lignes.length ? [el('div', { id: 'texte' }, ...lignes.map(l => el('p', { textContent: l.mot || '♪', onclick: () => l.t !== null && (audio.currentTime = l.t + (p.decalage || 0)) }))),
          ...(sync ? [el('div', { className: 'ligne centre' }, el('button', { className: 'puce', textContent: 'Paroles plus tôt', onclick: caler(-.5) }), el('button', { className: 'puce', textContent: 'Plus tard', onclick: caler(.5) }))] : [el('small', { textContent: 'Paroles non calées : le défilement est approximatif.' })]),
          el('div', { className: 'centre' }, el('button', { className: 'puce', textContent: 'Mauvaise chanson ?', onclick: () => outils.hidden = !outils.hidden }))] : []), outils);
      actif = -2; suivre();
    }
    return { charger, ouvrir: panneauParoles };
  })();

  function ouvrir(type, titre, ...contenu) {
    panneau.dataset.type = type; panneau.hidden = false;
    panneau.replaceChildren(el('div', { className: 'tete' }, el('b', { textContent: titre }), el('button', { className: 'puce', textContent: 'Fermer', onclick: () => panneau.hidden = true })), ...contenu);
  }
  $('#b-mix').onclick = table; $('#b-paroles').onclick = $('#chant').onclick = paroles.ouvrir;
  addEventListener('popstate', () => panneau.hidden = true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) relancer(); });
  return relancer;
}
