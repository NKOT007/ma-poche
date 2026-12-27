// Ondes, table de mixage et paroles du lecteur
import { el } from './app.js';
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
      const b = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await p.blob.arrayBuffer()), d = b.getChannelData(0), pas = 400, e = [];
      for (let i = 0; i < d.length; i += pas) { let s = 0, n = 0; for (let j = i; j < i + pas && j < d.length; j += 4) { s += d[j] * d[j]; n++; } e.push(Math.sqrt(s / n)); }
      const max = e.reduce((a, v) => Math.max(a, v), .01);
      if (pour === p.id) env = e.map(v => v / max);
    } catch {}
  }
  function dessiner() {
    boucle = 0; if (lecteur.hidden || document.hidden) return;
    const w = toile.width, h = toile.height, N = 48, t = audio.currentTime * 20, joue = !audio.paused, now = performance.now() / 1000;
    x.clearRect(0, 0, w, h);
    for (let i = 0; i < N; i++) {
      const k = Math.floor(t) + i - N / 2, v = env ? env[k] || 0 : joue ? .25 + .2 * Math.sin(now * 6 + i * .5) : .05;
      const a = Math.max(4, v * h * .92 * (joue ? 1 + .08 * Math.sin(now * 14 + i) : 1));
      x.fillStyle = i < N / 2 ? '#F6E3B4' : '#34d39988'; x.fillRect(i * w / N + 2, (h - a) / 2, w / N - 4, a);
    }
    boucle = requestAnimationFrame(dessiner);
  }
  const relancer = () => { if (lecteur.hidden) return; analyser(); paroles.charger(); if (!boucle) boucle = requestAnimationFrame(dessiner); };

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

  // --- Paroles : dans le fichier, importées, collées ou cherchées sur internet, puis gardées
  const paroles = (() => {
    let lignes = [], montrees = null, actif = -1;
    async function id3(blob) { // paroles intégrées aux MP3
      const h = new Uint8Array(await blob.slice(0, 10).arrayBuffer());
      if (String.fromCharCode(...h.slice(0, 3)) !== 'ID3' || h[3] < 3) return '';
      const sync = a => a.reduce((n, o) => n * 128 + o, 0), gros = a => a.reduce((n, o) => n * 256 + o, 0);
      const d = new Uint8Array(await blob.slice(10, 10 + Math.min(sync(h.slice(6)), 4e6)).arrayBuffer());
      for (let i = 0; i + 10 < d.length && d[i];) {
        const nom = String.fromCharCode(...d.slice(i, i + 4)), n = (h[3] === 4 ? sync : gros)(d.slice(i + 4, i + 8));
        if (nom === 'USLT') {
          const c = d.slice(i + 10, i + 10 + n), enc = c[0], large = enc === 1 || enc === 2; let j = 4;
          while (j < c.length && (large ? c[j] || c[j + 1] : c[j])) j += large ? 2 : 1;
          return new TextDecoder(['iso-8859-1', 'utf-16', 'utf-16be', 'utf-8'][enc] || 'utf-8').decode(c.slice(j + (large ? 2 : 1))).replace(/\0+$/, '');
        }
        i += 10 + n;
      }
      return '';
    }
    function decouper(texte) {
      const out = [];
      for (const l of texte.split(/\r?\n/)) {
        const temps = [...l.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)], mot = l.replace(/\[[^\]]*\]/g, '').trim();
        if (temps.length) temps.forEach(m => out.push({ t: +m[1] * 60 + +m[2], mot }));
        else if (!/^\[[a-z]+:/i.test(l)) out.push({ t: null, mot: l });
      }
      return out.some(l => l.t !== null) ? out.filter(l => l.t !== null).sort((a, b) => a.t - b.t) : out;
    }
    async function enregistrer(p, texte) { p.paroles = texte; await sauver(p); montrees = null; if (piste() === p) afficher(); }
    async function chercher(p, titre, artiste) {
      if (!navigator.onLine) return message('Connecte-toi à internet pour la recherche.', 4000);
      message('Recherche des paroles…');
      try {
        const q = new URLSearchParams({ q: `${artiste === 'Artiste inconnu' ? '' : artiste} ${titre}`.replace(/\(.*?\)|\[.*?\]/g, '').trim() });
        const r = await fetch('https://lrclib.net/api/search?' + q); if (!r.ok) throw 0;
        const l = (await r.json()).filter(a => a.syncedLyrics || a.plainLyrics).slice(0, 8);
        message('');
        if (!l.length) return message('Aucune parole trouvée. Corrige le titre ou colle le texte.', 5000);
        ouvrir('paroles', 'Choisis la bonne version', ...l.map(a => el('button', { className: 'item choix', onclick: () => enregistrer(p, a.syncedLyrics || a.plainLyrics) }, el('span', {}, el('b', { textContent: a.trackName }), el('small', { textContent: a.artistName + (a.syncedLyrics ? ' · synchronisées' : '') })))));
      } catch { message('La recherche a échoué. Réessaie plus tard.', 4000); }
    }
    function afficher() {
      const p = piste(); if (!p) return;
      montrees = p.id; actif = -1; lignes = p.paroles ? decouper(p.paroles) : [];
      const nom = p.nom.replace(/\.[^.]+$/, '').replace(/_/g, ' '), i = nom.indexOf(' - '), artiste = i > 0 ? nom.slice(0, i) : 'Artiste inconnu', titre = i > 0 ? nom.slice(i + 3) : nom;
      const champ = el('input', { type: 'search', value: (i > 0 ? artiste + ' ' : '') + titre, ariaLabel: 'Titre à chercher' });
      const saisie = el('textarea', { rows: 5, placeholder: 'Ou colle les paroles ici', value: p.paroles || '' });
      const fichier = el('input', { type: 'file', accept: '.lrc,.txt,text/plain', hidden: true, onchange: async e => e.target.files[0] && enregistrer(p, await e.target.files[0].text()) });
      const outils = el('div', { hidden: !!lignes.length },
        el('div', { className: 'ligne' }, champ, el('button', { className: 'btn', textContent: 'Chercher en ligne', onclick: () => chercher(p, champ.value, 'Artiste inconnu') })),
        saisie, el('div', { className: 'ligne centre' }, el('button', { className: 'puce', textContent: 'Enregistrer le texte', onclick: () => enregistrer(p, saisie.value) }), el('button', { className: 'puce', textContent: 'Importer un .lrc', onclick: () => fichier.click() })), fichier);
      ouvrir('paroles', 'Paroles',
        ...(lignes.length ? [el('div', { id: 'texte' }, ...lignes.map(l => el('p', { textContent: l.mot || '♪', onclick: () => l.t !== null && (audio.currentTime = l.t) }))), el('button', { className: 'puce', textContent: 'Modifier les paroles', onclick: () => outils.hidden = !outils.hidden })] : []), outils);
    }
    async function charger() {
      const p = piste(); if (!p || panneau.dataset.type !== 'paroles' || panneau.hidden || montrees === p.id) return;
      if (p.paroles === undefined) { const t = await id3(p.blob).catch(() => ''); if (t) p.paroles = t; }
      if (piste() === p) afficher();
    }
    audio.addEventListener('timeupdate', () => {
      if (panneau.hidden || panneau.dataset.type !== 'paroles' || !lignes.length || lignes[0].t === null) return;
      let n = -1; while (n + 1 < lignes.length && lignes[n + 1].t <= audio.currentTime + .2) n++;
      const ps = panneau.querySelectorAll('#texte p'); if (n === actif || !ps.length) return;
      ps[actif]?.classList.remove('ici'); actif = n;
      if (ps[n]) { ps[n].classList.add('ici'); const z = $('#texte'); z.scrollTo({ top: ps[n].offsetTop - z.clientHeight / 2, behavior: 'smooth' }); }
    });
    return { charger, ouvrir: () => { montrees = null; panneau.dataset.type = 'paroles'; panneau.hidden = false; panneau.replaceChildren(); charger(); } };
  })();

  function ouvrir(type, titre, ...contenu) {
    panneau.dataset.type = type; panneau.hidden = false;
    panneau.replaceChildren(el('div', { className: 'tete' }, el('b', { textContent: titre }), el('button', { className: 'puce', textContent: 'Fermer', onclick: () => panneau.hidden = true })), ...contenu);
  }
  $('#b-mix').onclick = table; $('#b-paroles').onclick = paroles.ouvrir;
  addEventListener('popstate', () => panneau.hidden = true);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) relancer(); });
  return relancer;
}
