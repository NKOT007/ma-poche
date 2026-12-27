import { el, auDepart, icone } from './app.js';
import { son, vibrer, confettis, sonActif, basculerSon, musiqueFond } from './effets.js';

const lire = k => { try { return +localStorage.getItem(k) || 0; } catch { return 0; } };
const noter = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const pause = ms => new Promise(r => setTimeout(r, ms));
const boutonSon = () => { const b = el('button', { className: 'puce', textContent: sonActif() ? 'Son activé' : 'Son coupé' }); b.onclick = () => b.textContent = basculerSon() ? 'Son activé' : 'Son coupé'; return b; };

const GOBELET = `<svg viewBox="0 0 80 96" aria-hidden="true"><defs><linearGradient id="gb" x1="0" x2="1"><stop offset="0" stop-color="#b8935a"/><stop offset=".35" stop-color="#fff3d1"/><stop offset=".7" stop-color="#e5c887"/><stop offset="1" stop-color="#9a7740"/></linearGradient></defs><path d="M18 6h44l14 80H4z" fill="url(#gb)"/><ellipse cx="40" cy="6" rx="22" ry="5" fill="#fff3d1"/><path d="M12 40h56M9 58h62" stroke="#0e4a40" stroke-width="4" opacity=".55"/><ellipse cx="40" cy="87" rx="37" ry="8" fill="#c9a567"/></svg>`;

export function cartes(vue) {
  let vivant = true, niveau = 1, gains = 0, vies = 3, indices = 2, serie = 0, choix = false, piece = 0, n = 3;
  auDepart(() => vivant = false);
  const stat = () => { const b = el('b'); return b; };
  const [sg, sn, sv, si] = [stat(), stat(), stat(), stat()];
  const info = el('p', { className: 'centre annonce' }), scene = el('div', { className: 'scene' });
  const jouer = el('button', { className: 'btn grand', textContent: 'Lancer la manche' }), aide = el('button', { className: 'puce', textContent: 'Indice', disabled: true });
  let gobelets = [], places = [];
  const maj = () => { sg.textContent = gains.toLocaleString('fr-FR'); sn.textContent = niveau; sv.textContent = vies; si.textContent = indices; };
  const x = p => `${(p + .5) * 100 / n}%`;
  const poser = () => gobelets.forEach((g, i) => { g.style.left = x(places[i]); g.style.transform = ''; g.style.zIndex = 1; });
  function installer() {
    n = niveau < 4 ? 3 : niveau < 8 ? 4 : 5;
    places = Array.from({ length: n }, (_, i) => i);
    scene.dataset.n = n;
    gobelets = places.map(i => { const g = el('button', { className: 'gobelet', ariaLabel: 'Gobelet' }, el('span', { className: 'sous' }), el('span', { className: 'verre' })); g.querySelector('.verre').innerHTML = GOBELET; g.onclick = () => deviner(i); return g; });
    scene.replaceChildren(...gobelets); poser();
  }
  const lever = (i, oui) => { gobelets[i].classList.toggle('leve', oui); gobelets[i].querySelector('.sous').className = 'sous' + (i === piece ? ' piece' : ''); };
  async function echanger(a, b, duree) {
    const pa = places[a], pb = places[b], t0 = performance.now();
    son.glisse();
    await new Promise(fin => { const pas = t => {
      const k = Math.min(1, (t - t0) / duree), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, arc = Math.sin(Math.PI * k);
      gobelets[a].style.left = x(pa + (pb - pa) * e); gobelets[b].style.left = x(pb + (pa - pb) * e);
      gobelets[a].style.transform = `translate(-50%, ${arc * 22}px) scale(${1 + arc * .12})`; gobelets[b].style.transform = `translate(-50%, ${-arc * 22}px) scale(${1 - arc * .1})`;
      gobelets[a].style.zIndex = 3; gobelets[b].style.zIndex = 0;
      k < 1 && vivant ? requestAnimationFrame(pas) : fin();
    }; requestAnimationFrame(pas); });
    places[a] = pb; places[b] = pa; poser();
  }
  jouer.onclick = async () => {
    jouer.disabled = true; choix = false; aide.disabled = true;
    if (!vies) { niveau = 1; gains = 0; vies = 3; indices = 2; serie = 0; }
    maj(); installer(); piece = Math.floor(Math.random() * n);
    info.textContent = 'Suis bien la pièce…'; await pause(300); lever(piece, true); son.piece(); await pause(1400); lever(piece, false); await pause(400);
    const duree = Math.max(190, 640 - niveau * 45), tours = 3 + niveau;
    for (let t = 0; t < tours && vivant; t++) { const a = Math.floor(Math.random() * n), b = (a + 1 + Math.floor(Math.random() * (n - 1))) % n; await echanger(a, b, duree); }
    choix = true; info.textContent = 'Sous quel gobelet est la pièce ?'; aide.disabled = !indices;
  };
  aide.onclick = () => {
    if (!choix || !indices) return;
    const vides = gobelets.map((_, i) => i).filter(i => i !== piece && !gobelets[i].disabled);
    if (!vides.length) return;
    const i = vides[Math.floor(Math.random() * vides.length)];
    indices--; lever(i, true); gobelets[i].disabled = true; gobelets[i].classList.add('ecarte'); aide.disabled = true; maj(); info.textContent = 'Indice : celui-là est vide.';
  };
  async function deviner(i) {
    if (!choix) return;
    choix = false; aide.disabled = true; lever(i, true); vibrer(30); await pause(450);
    if (i === piece) {
      serie++; const gain = 500 * niveau * serie; gains += gain; niveau++;
      info.textContent = `Bravo ! +${gain.toLocaleString('fr-FR')} F${serie > 1 ? ` · série de ${serie}` : ''}`;
      if (serie % 3 === 0) { indices++; info.textContent += ' · un indice offert'; }
      son.gagne(); confettis(); jouer.textContent = 'Manche suivante';
    } else {
      serie = 0; vies--; lever(piece, true); son.perdu(); vibrer([60, 40, 60]); scene.classList.add('secoue'); setTimeout(() => scene.classList.remove('secoue'), 500);
      info.textContent = vies ? 'Raté ! La pièce était là.' : 'Partie terminée.'; jouer.textContent = vies ? 'Réessayer' : 'Nouvelle partie';
    }
    if (gains > lire('poche_record_cartes')) noter('poche_record_cartes', gains);
    maj(); jouer.disabled = false;
  }
  installer(); maj(); info.textContent = 'Trouve la pièce. Argent fictif, juste pour le plaisir.';
  vue.append(el('div', { className: 'score' }, el('div', {}, 'Gains', sg), el('div', {}, 'Niveau', sn), el('div', {}, 'Vies', sv), el('div', {}, 'Indices', si)), info, scene, el('div', { className: 'centre' }, jouer), el('div', { className: 'ligne centre' }, aide, boutonSon()));
}

export function bulles(vue) {
  const W = 360, H = 540, R = 20, COLS = 9, PAS = R * Math.sqrt(3), C = [['#ff8fa3', '#e11d48'], ['#a5f3fc', '#0891b2'], ['#fff0a8', '#eab308'], ['#bbf7d0', '#16a34a'], ['#ddd6fe', '#7c3aed']];
  const toile = el('canvas', { id: 'bulles', width: W * 2, height: H * 2 }), x = toile.getContext('2d');
  const canon = { x: W / 2, y: H - 44 };
  let grille, tir, suivante, balle, angle, score, rates, fini, image, niveau, eclats, chutes, textes, secousse, coups, t = 0;
  const pos = (l, c) => ({ x: R + c * R * 2 + (l % 2 ? R : 0), y: R + l * PAS });
  const larg = l => l % 2 ? COLS - 1 : COLS;
  const val = (l, c) => grille[l]?.[c] ?? null;
  const restantes = () => grille.flat().filter(k => k !== null && k !== undefined);
  const couleur = () => { const v = [...new Set(restantes())].filter(k => k >= 0); const l = v.length ? v : [0, 1, 2]; return l[Math.floor(Math.random() * l.length)]; };
  const nb = () => Math.min(5, 2 + niveau);
  const rangee = l => Array.from({ length: larg(l) }, () => Math.floor(Math.random() * nb()));
  function niveauSuivant(n) { niveau = n; grille = Array.from({ length: Math.min(8, 3 + n) }, (_, l) => rangee(l)); rates = 0; balle = null; tir = couleur(); suivante = couleur(); }
  function debut() { score = 0; coups = 0; fini = ''; angle = -Math.PI / 2; eclats = []; chutes = []; textes = []; secousse = 0; niveauSuivant(1); }
  const voisins = (l, c) => { const d = l % 2 ? [0, 1] : [-1, 0]; return [[l, c - 1], [l, c + 1], [l - 1, c + d[0]], [l - 1, c + d[1]], [l + 1, c + d[0]], [l + 1, c + d[1]]].filter(([a, b]) => a >= 0 && b >= 0 && b < larg(a)); };
  function groupe(depart, garde) {
    const vus = new Set(depart.map(String)), pile = [...depart];
    while (pile.length) { const [l, c] = pile.pop(); for (const v of voisins(l, c)) if (!vus.has(String(v)) && val(...v) !== null && garde(val(...v))) { vus.add(String(v)); pile.push(v); } }
    return [...vus].map(s => s.split(',').map(Number));
  }
  function exploser(l, c) {
    const p = pos(l, c), k = grille[l][c]; grille[l][c] = null;
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.3, v = 1 + Math.random() * 4; eclats.push({ ...p, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 1, k: k >= 0 ? k : i % 5 }); }
  }
  function coller() {
    let ou, dist = 1e9;
    for (let l = 0; l < 14; l++) for (let c = 0; c < larg(l); c++) if (val(l, c) === null && (l === 0 || voisins(l, c).some(v => val(...v) !== null))) { const p = pos(l, c), d = Math.hypot(p.x - balle.x, p.y - balle.y); if (d < dist) { dist = d; ou = [l, c]; } }
    const [l, c] = ou, k = balle.k; (grille[l] ||= [])[c] = k; balle = null; coups++;
    let meme;
    if (k === -1) { // bombe
      meme = [[l, c], ...voisins(l, c).flatMap(v => [v, ...voisins(...v)])].filter(v => val(...v) !== null);
      meme = [...new Set(meme.map(String))].map(s => s.split(',').map(Number)); son.boum(); secousse = 14;
    } else meme = groupe([[l, c]], v => v === k);
    if (k === -1 || meme.length >= 3) {
      meme.forEach(v => exploser(...v)); son.eclate(meme.length); vibrer(25);
      const haut = []; for (let b = 0; b < COLS; b++) if (val(0, b) !== null) haut.push([0, b]);
      const tenus = new Set(haut.length ? groupe(haut, () => true).map(String) : []); let tombees = 0;
      grille.forEach((li, a) => li.forEach((v, b) => { if (v !== null && v !== undefined && !tenus.has(`${a},${b}`)) { chutes.push({ ...pos(a, b), k: v, vx: (Math.random() - .5) * 3, vy: -2 - Math.random() * 2 }); li[b] = null; tombees++; } }));
      const gain = meme.length * 10 + tombees * 25; score += gain; rates = 0;
      textes.push({ ...pos(l, c), texte: (tombees ? 'Chute ! ' : meme.length > 4 ? 'Super ! ' : '') + '+' + gain, vie: 1 }); if (meme.length > 4 || tombees > 2) secousse = Math.max(secousse, 8);
    } else { son.colle(); if (++rates >= 6) { rates = 0; grille = [rangee(0), rangee(1), ...grille]; secousse = 10; son.boum(); } }
    if (!restantes().length) { score += 500 * niveau; son.gagne(); confettis(); textes.push({ x: W / 2, y: H / 2, texte: `Niveau ${niveau + 1} !`, vie: 2 }); niveauSuivant(niveau + 1); }
    else if (grille.some((li, a) => a >= 12 && li.some(v => v !== null && v !== undefined))) { fini = 'Perdu'; son.perdu(); }
    if (score > lire('poche_record_bulles')) noter('poche_record_bulles', score);
  }
  function bulle(p, k, r = R - 1) {
    const g = x.createRadialGradient(p.x - r / 3, p.y - r / 3, 1, p.x, p.y, r);
    if (k === -1) { g.addColorStop(0, '#888'); g.addColorStop(1, '#050505'); } else { g.addColorStop(0, C[k][0]); g.addColorStop(1, C[k][1]); }
    x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fillStyle = g; x.fill();
    x.beginPath(); x.ellipse(p.x - r / 3, p.y - r / 2.6, r / 3.2, r / 5, -.6, 0, 7); x.fillStyle = '#ffffffaa'; x.fill();
    if (k === -1) { x.fillStyle = `hsl(${30 + Math.sin(t / 4) * 20} 100% 60%)`; x.beginPath(); x.arc(p.x + r / 3, p.y - r * .8, 3.500, 0, 7); x.fill(); }
  }
  function visee() {
    let px = canon.x, py = canon.y, vx = Math.cos(angle) * 8, vy = Math.sin(angle) * 8;
    for (let i = 0; i < 70; i++) {
      px += vx; py += vy; if (px < R || px > W - R) { vx *= -1; px += vx; }
      if (py < R || grille.some((li, l) => li.some((k, c) => k !== null && k !== undefined && Math.hypot(pos(l, c).x - px, pos(l, c).y - py) < R * 1.7))) break;
      if (i % 3 === 2) { x.beginPath(); x.arc(px, py, i % 9 === (Math.floor(t / 4) % 3) * 3 + 2 ? 4 : 2.5, 0, 7); x.fillStyle = '#F6E3B4'; x.fill(); }
    }
  }
  function boucle() {
    t++;
    for (let i = 0; i < 5 && balle; i++) {
      balle.x += balle.vx; balle.y += balle.vy;
      if (balle.x < R || balle.x > W - R) { balle.vx *= -1; balle.x = Math.max(R, Math.min(W - R, balle.x)); note(); }
      if (balle.y <= R || grille.some((li, l) => li.some((k, c) => k !== null && k !== undefined && Math.hypot(pos(l, c).x - balle.x, pos(l, c).y - balle.y) < R * 1.75))) coller();
    }
    x.setTransform(2, 0, 0, 2, 0, 0); x.clearRect(0, 0, W, H);
    if (secousse > .3) { x.translate((Math.random() - .5) * secousse, (Math.random() - .5) * secousse); secousse *= .88; }
    for (let i = 0; i < 14; i++) { x.beginPath(); x.arc((i * 97 + Math.sin(t / 60 + i) * 14) % W, H - ((t * (.2 + i % 3 * .12) + i * 71) % H), 3 + i % 4 * 2, 0, 7); x.fillStyle = '#ffffff0d'; x.fill(); }
    x.fillStyle = '#fb718533'; x.fillRect(0, R + 11.5 * PAS, W, 2);
    grille.forEach((li, l) => li.forEach((k, c) => { if (k === null || k === undefined) return; const p = pos(l, c), danger = rates >= 5 ? Math.sin(t) * 1.5 : 0; bulle({ x: p.x + danger, y: p.y + Math.sin(t / 22 + c * .7 + l) * 1.3 }, k); }));
    if (!fini) { visee(); if (balle) bulle(balle, balle.k); else bulle(canon, tir, R + Math.sin(t / 10)); }
    bulle({ x: 36, y: H - 40 }, suivante, 17); x.fillStyle = '#F6E3B4'; x.font = 'bold 11px system-ui'; x.textAlign = 'center'; x.fillText('Suivante', 36, H - 10); x.beginPath(); x.arc(canon.x, canon.y, 27, 0, 7); x.strokeStyle = '#F6E3B4'; x.lineWidth = 2.5; x.stroke();
    eclats = eclats.filter(e => e.vie > 0); for (const e of eclats) { e.x += e.vx; e.y += e.vy; e.vy += .18; e.vie -= .03; x.globalAlpha = Math.max(0, e.vie); bulle(e, e.k, 5); }
    x.globalAlpha = 1; chutes = chutes.filter(o => o.y < H + R); for (const o of chutes) { o.x += o.vx; o.y += o.vy; o.vy += .35; bulle(o, o.k); }
    x.textAlign = 'center'; textes = textes.filter(o => o.vie > 0); for (const o of textes) { o.y -= .7; o.vie -= .018; x.globalAlpha = Math.max(0, Math.min(1, o.vie)); x.font = '800 24px system-ui'; x.fillStyle = '#F6E3B4'; x.fillText(o.texte, Math.max(80, Math.min(W - 80, o.x)), o.y); }
    x.globalAlpha = 1; x.fillStyle = '#fff'; x.font = '600 14px system-ui'; x.textAlign = 'right'; x.fillText(`Niveau ${niveau} · ${score}`, W - 10, H - 30); x.fillText(`Record ${lire('poche_record_bulles')}`, W - 10, H - 10);
    for (let i = 0; i < 6 - rates; i++) { x.beginPath(); x.arc(80 + i * 11, H - 14, 3.500, 0, 7); x.fillStyle = '#F6E3B4'; x.fill(); }
    if (fini) { x.fillStyle = '#000b'; x.fillRect(-20, -20, W + 40, H + 40); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '800 36px system-ui'; x.fillText(fini, W / 2, H / 2); x.font = '16px system-ui'; x.fillText(`Score ${score} · touche pour rejouer`, W / 2, H / 2 + 36); }
    image = requestAnimationFrame(boucle);
  }
  const note = () => son.colle();
  const viser = e => { const b = toile.getBoundingClientRect(), px = (e.clientX - b.left) * W / b.width, py = (e.clientY - b.top) * H / b.height; angle = Math.max(-Math.PI + .2, Math.min(-.2, Math.atan2(Math.min(py, canon.y - 10) - canon.y, px - canon.x))); };
  toile.onpointerdown = toile.onpointermove = viser;
  toile.onpointerup = e => {
    if (fini) return debut();
    if (balle) return;
    const b = toile.getBoundingClientRect();
    if ((e.clientY - b.top) * H / b.height > H - 60 && (e.clientX - b.left) * W / b.width < 80) { [tir, suivante] = [suivante, tir]; son.glisse(); return; }
    viser(e); son.tir(); balle = { x: canon.x, y: canon.y, vx: Math.cos(angle) * 3, vy: Math.sin(angle) * 3, k: tir }; tir = suivante; suivante = coups && coups % 9 === 0 ? -1 : couleur();
  };
  debut(); boucle(); auDepart(() => { cancelAnimationFrame(image); musiqueFond(false); ajuster.disconnect(); document.body.classList.remove('jeu'); });
  const changer = el('button', { className: 'btn', textContent: 'Changer de boule', onclick: () => { if (balle || fini) return; [tir, suivante] = [suivante, tir]; son.glisse(); } });
  let avecMusique = !lire('poche_sans_musique');
  const lancerMusique = () => musiqueFond(avecMusique && sonActif() && document.querySelector('#audio').paused);
  const musique = el('button', { className: 'puce', textContent: avecMusique ? 'Musique activée' : 'Musique coupée', onclick: () => { avecMusique = !avecMusique; noter('poche_sans_musique', avecMusique ? 0 : 1); musique.textContent = avecMusique ? 'Musique activée' : 'Musique coupée'; lancerMusique(); } });
  let commence = false;
  toile.addEventListener('pointerdown', () => { if (!commence) { commence = true; lancerMusique(); } });
  document.body.classList.add('jeu');
  const plateau = el('div', { className: 'plateau' }, toile);
  const ajuster = new ResizeObserver(() => { const l = Math.min(plateau.clientWidth, plateau.clientHeight * W / H); toile.style.width = l + 'px'; toile.style.height = l * H / W + 'px'; });
  ajuster.observe(plateau);
  vue.append(el('p', { className: 'centre', textContent: 'Vise puis relâche.' }), plateau, el('div', { className: 'ligne centre' }, changer, musique, boutonSon()));
}
