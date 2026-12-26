import { el, auDepart } from './app.js';

const lire = k => { try { return +localStorage.getItem(k) || 0; } catch { return 0; } };
const noter = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const pause = ms => new Promise(r => setTimeout(r, ms));

export function cartes(vue) {
  let gains = 0, niveau = 1, actif = true, choix = false, argent = 0;
  auDepart(() => actif = false);
  const info = el('p', { className: 'centre', textContent: 'Repère la carte qui cache l\'argent. Argent fictif, juste pour jouer.' });
  const g = el('b', { textContent: '0' }), n = el('b', { textContent: '1' }), r = el('b', { textContent: lire('poche_record_cartes') });
  const tapis = el('div', { className: 'tapis' }), bouton = el('button', { className: 'btn', textContent: 'Jouer' });
  const jeu = Array.from({ length: 5 }, (_, i) => { const c = el('button', { className: 'carte', ariaLabel: 'Carte' }, el('b'), el('i')); c.onclick = () => deviner(i); tapis.append(c); return c; });
  let places = [0, 1, 2, 3, 4];
  const placer = () => jeu.forEach((c, i) => c.style.left = `calc(${places[i] * 20}% + 1%)`);
  const montrer = (i, oui) => { jeu[i].classList.toggle('levee', oui); jeu[i].querySelector('b').textContent = oui && i === argent ? '5 000 F' : oui ? 'Rien' : ''; };
  bouton.onclick = async () => {
    bouton.disabled = true; choix = false; jeu.forEach((_, i) => montrer(i, false));
    argent = Math.floor(Math.random() * 5); info.textContent = 'Regarde bien…'; montrer(argent, true); await pause(1200); montrer(argent, false); await pause(400);
    const vitesse = Math.max(130, 420 - niveau * 35);
    tapis.style.setProperty('--v', vitesse / 1000 + 's');
    for (let t = 0; t < 4 + niveau * 2 && actif; t++) {
      const a = Math.floor(Math.random() * 5), b = (a + 1 + Math.floor(Math.random() * 4)) % 5;
      [places[a], places[b]] = [places[b], places[a]]; placer(); await pause(vitesse + 40);
    }
    choix = true; info.textContent = 'Où est l\'argent ?';
  };
  function deviner(i) {
    if (!choix) return;
    choix = false; montrer(i, true);
    if (i === argent) { gains += 5000 * niveau; niveau++; info.textContent = 'Bien vu !'; }
    else { montrer(argent, true); gains = 0; niveau = 1; info.textContent = 'Raté, l\'argent était ailleurs. On repart du niveau 1.'; }
    g.textContent = gains.toLocaleString('fr-FR'); n.textContent = niveau;
    if (gains > lire('poche_record_cartes')) noter('poche_record_cartes', gains);
    r.textContent = lire('poche_record_cartes').toLocaleString('fr-FR'); bouton.disabled = false; bouton.textContent = 'Rejouer';
  }
  placer();
  vue.append(el('div', { className: 'score' }, el('div', {}, 'Gains (F)', g), el('div', {}, 'Niveau', n), el('div', {}, 'Record', r)), info, tapis, el('div', { className: 'centre' }, bouton));
}

export function bulles(vue) {
  const W = 360, H = 520, R = 20, COLS = 9, PAS = R * Math.sqrt(3), C = ['#f43f5e', '#22d3ee', '#facc15', '#4ade80', '#a78bfa'];
  const toile = el('canvas', { id: 'bulles', width: W, height: H }), x = toile.getContext('2d');
  let grille, tir, suivante, balle, angle, score, rates, fini, image;
  const pos = (l, c) => ({ x: R + c * R * 2 + (l % 2 ? R : 0), y: R + l * PAS });
  const largeur = l => l % 2 ? COLS - 1 : COLS;
  const couleur = () => { const v = [...new Set(grille.flat().filter(k => k !== null && k !== undefined))]; const l = v.length ? v : [0, 1, 2, 3, 4]; return l[Math.floor(Math.random() * l.length)]; };
  const nouvelleLigne = l => Array.from({ length: l % 2 ? COLS - 1 : COLS }, () => Math.floor(Math.random() * C.length));
  function debut() { grille = Array.from({ length: 5 }, (_, l) => nouvelleLigne(l)); score = 0; rates = 0; fini = ''; balle = null; angle = -Math.PI / 2; tir = couleur(); suivante = couleur(); }
  const voisins = (l, c) => { const d = l % 2 ? [0, 1] : [-1, 0]; return [[l, c - 1], [l, c + 1], [l - 1, c + d[0]], [l - 1, c + d[1]], [l + 1, c + d[0]], [l + 1, c + d[1]]].filter(([a, b]) => a >= 0 && b >= 0 && b < largeur(a)); };
  const val = (l, c) => grille[l]?.[c] ?? null;
  function groupe(depart, garde) {
    const vus = new Set(depart.map(String)), pile = [...depart];
    while (pile.length) { const [l, c] = pile.pop(); for (const v of voisins(l, c)) if (!vus.has(String(v)) && val(...v) !== null && garde(val(...v))) { vus.add(String(v)); pile.push(v); } }
    return [...vus].map(s => s.split(',').map(Number));
  }
  function coller() {
    let meilleur, dist = 1e9;
    for (let l = 0; l < 14; l++) for (let c = 0; c < largeur(l); c++) if (val(l, c) === null && (l === 0 || voisins(l, c).some(v => val(...v) !== null))) { const p = pos(l, c), d = Math.hypot(p.x - balle.x, p.y - balle.y); if (d < dist) { dist = d; meilleur = [l, c]; } }
    const [l, c] = meilleur; (grille[l] ||= [])[c] = balle.k; balle = null;
    const meme = groupe([[l, c]], k => k === grille[l][c]);
    if (meme.length >= 3) {
      meme.forEach(([a, b]) => grille[a][b] = null);
      const haut = []; for (let b = 0; b < COLS; b++) if (val(0, b) !== null) haut.push([0, b]);
      const tenus = new Set(groupe(haut, () => true).map(String)); let tombees = 0;
      grille.forEach((li, a) => li.forEach((k, b) => { if (k !== null && k !== undefined && !tenus.has(`${a},${b}`)) { li[b] = null; tombees++; } }));
      score += meme.length * 10 + tombees * 20;
    } else if (++rates >= 6) { rates = 0;
      // Ajout d'une rangée : deux à la fois pour garder le décalage
      grille = [nouvelleLigne(0), nouvelleLigne(1), ...grille]; }
    if (!grille.flat().some(k => k !== null && k !== undefined)) fini = 'Gagné !';
    else if (grille.some((li, a) => a >= 11 && li.some(k => k !== null && k !== undefined))) fini = 'Perdu';
    if (score > lire('poche_record_bulles')) noter('poche_record_bulles', score);
  }
  const rond = (p, k, r = R - 1) => { x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fillStyle = C[k]; x.fill(); x.beginPath(); x.arc(p.x - r / 3, p.y - r / 3, r / 4, 0, 7); x.fillStyle = '#fff8'; x.fill(); };
  const canon = { x: W / 2, y: H - 34 };
  function dessin() {
    if (balle) for (let i = 0; i < 4 && balle; i++) {
      balle.x += balle.vx; balle.y += balle.vy;
      if (balle.x < R || balle.x > W - R) { balle.vx *= -1; balle.x = Math.max(R, Math.min(W - R, balle.x)); }
      if (balle.y <= R || grille.some((li, l) => li.some((k, c) => { if (k === null || k === undefined) return false; const p = pos(l, c); return Math.hypot(p.x - balle.x, p.y - balle.y) < R * 1.8; }))) coller();
    }
    x.clearRect(0, 0, W, H);
    grille.forEach((li, l) => li.forEach((k, c) => { if (k !== null && k !== undefined) rond(pos(l, c), k); }));
    x.strokeStyle = '#ffffff66'; x.setLineDash([4, 8]); x.beginPath(); x.moveTo(canon.x, canon.y); x.lineTo(canon.x + Math.cos(angle) * 90, canon.y + Math.sin(angle) * 90); x.stroke(); x.setLineDash([]);
    if (!balle) rond(canon, tir); else rond(balle, balle.k);
    rond({ x: 40, y: H - 24 }, suivante, 12);
    x.fillStyle = '#fff'; x.font = '600 14px system-ui'; x.textAlign = 'right'; x.fillText(`Score ${score}`, W - 10, H - 28); x.fillText(`Record ${lire('poche_record_bulles')}`, W - 10, H - 10);
    if (fini) { x.fillStyle = '#000b'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 32px system-ui'; x.fillText(fini, W / 2, H / 2); x.font = '16px system-ui'; x.fillText('Touche pour rejouer', W / 2, H / 2 + 34); }
    image = requestAnimationFrame(dessin);
  }
  const viser = e => { const b = toile.getBoundingClientRect(), px = (e.clientX - b.left) * W / b.width, py = (e.clientY - b.top) * H / b.height; angle = Math.max(-Math.PI + .2, Math.min(-.2, Math.atan2(Math.min(py, canon.y - 10) - canon.y, px - canon.x))); };
  toile.onpointerdown = toile.onpointermove = viser;
  toile.onpointerup = e => { if (fini) return debut(); if (balle) return; viser(e); balle = { x: canon.x, y: canon.y, vx: Math.cos(angle) * 3, vy: Math.sin(angle) * 3, k: tir }; tir = suivante; suivante = couleur(); };
  debut(); dessin(); auDepart(() => cancelAnimationFrame(image));
  vue.append(el('p', { className: 'centre', textContent: 'Vise puis relâche. Trois bulles de même couleur éclatent.' }), toile);
}
