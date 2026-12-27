// Réglages : thème, photo de fond, nom, paroles et animations
import { el } from './app.js';

const THEMES = {
  emeraude: ['Émeraude et crème', '#05302A', '#0E4A40', '#12604f', '#12705c', '#1c6354', '#F6E3B4', '#34d399', '#a9c9bd'],
  nuit: ['Nuit bleue et or', '#0b1230', '#1a2452', '#23357a', '#2b4190', '#33428a', '#ffd166', '#5aa9ff', '#aab6e0'],
  prune: ['Prune et rose', '#23092c', '#44154f', '#631e6b', '#7a2a7d', '#6d2a78', '#ffc2d9', '#c77dff', '#d3b3da'],
  braise: ['Noir et orange', '#0d0d0f', '#1f1f24', '#33231a', '#4a2c17', '#3a3a42', '#ff9f43', '#ff5e62', '#b9b9c2'],
  ocean: ['Océan et corail', '#03263a', '#0a4260', '#0b5f7e', '#0e7490', '#14617f', '#ffb4a2', '#4cc9f0', '#a8cfe0'],
  cerise: ['Bordeaux et ivoire', '#2b0710', '#4e1020', '#6f1a2e', '#86243a', '#762438', '#fbf0d9', '#ff6b81', '#dbb6bd'],
};
let etat = {};
try { etat = JSON.parse(localStorage.getItem('poche_reglages')) || {}; } catch {}
const garder = () => { try { localStorage.setItem('poche_reglages', JSON.stringify(etat)); return true; } catch { return false; } };
export const reglage = k => etat[k];

export function appliquerReglages() {
  const t = THEMES[etat.theme] || THEMES.emeraude, s = document.body.style;
  ['--fond', '--carte', '--haut', '--vif', '--bord', '--a', '--b2', '--gris'].forEach((v, i) => s.setProperty(v, t[i + 1]));
  s.setProperty('--b', t[6]); s.setProperty('--sur', t[1]);
  document.querySelector('meta[name=theme-color]').content = t[1];
  if (etat.photo) s.setProperty('--image', `url("${etat.photo}")`);
  s.setProperty('--voile', (etat.voile ?? 55) / 100); s.setProperty('--voile-c', t[1] + Math.round((etat.voile ?? 55) * 2.55).toString(16).padStart(2, '0')); s.setProperty('--flou', (etat.flou ?? 0) + 'px');
  document.body.classList.toggle('photo', !!etat.photo); document.body.classList.toggle('calme', etat.animations === false);
}

async function reduire(fichier) {
  const img = await createImageBitmap(fichier), k = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .8);
}

export function reglages(vue) {
  const changer = (k, v) => { etat[k] = v; garder(); appliquerReglages(); };
  const redessiner = () => { vue.replaceChildren(); reglages(vue); };
  const themes = el('div', { className: 'themes' }, ...Object.entries(THEMES).map(([k, t]) => {
    const i = el('i'); i.style.background = `linear-gradient(135deg,${t[6]} 50%,${t[4]} 50%)`;
    const b = el('button', { className: (etat.theme || 'emeraude') === k ? 'on' : '', onclick: () => { changer('theme', k); redessiner(); } }, i, t[0]);
    b.style.background = t[2]; return b;
  }));
  const info = el('p', { className: 'centre annonce', role: 'status' });
  const choisir = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
    try {
      const avant = etat.photo; etat.photo = await reduire(choisir.files[0]);
      if (!garder()) { etat.photo = avant; info.textContent = 'Espace insuffisant pour cette photo.'; return; }
      appliquerReglages(); redessiner();
    } catch { info.textContent = 'Cette image ne peut pas être lue.'; }
  } });
  const curseur = (nom, k, max, defaut) => el('label', { className: 'piste' }, el('span', {}, nom), el('input', { type: 'range', min: 0, max, value: etat[k] ?? defaut, oninput: e => changer(k, +e.target.value) }));
  const bascule = (k, oui, non) => { const b = el('button', { className: 'puce' + (etat[k] !== false ? ' on' : ''), textContent: etat[k] !== false ? oui : non }); b.onclick = () => { changer(k, etat[k] === false); redessiner(); }; return b; };
  vue.append(el('h3', { textContent: 'Thème' }), themes,
    el('h3', { textContent: 'Photo de fond' }),
    el('div', { className: 'ligne' }, el('button', { className: 'btn', textContent: 'Choisir dans la galerie', onclick: () => choisir.click() }), ...(etat.photo ? [el('button', { className: 'puce', textContent: 'Retirer la photo', onclick: () => { delete etat.photo; garder(); appliquerReglages(); redessiner(); } })] : [])), choisir,
    ...(etat.photo ? [curseur('Assombrir la photo', 'voile', 90, 55), curseur('Flouter la photo', 'flou', 20, 0)] : []), info,
    el('h3', { textContent: 'Nom sur l\'accueil' }), el('input', { className: 'champ', maxLength: 24, placeholder: 'Ma Poche', value: etat.nom || '', oninput: e => changer('nom', e.target.value.trim()) }),
    el('h3', { textContent: 'Préférences' }),
    el('div', { className: 'ligne' }, bascule('auto', 'Paroles automatiques : oui', 'Paroles automatiques : non'), bascule('animations', 'Animations : oui', 'Animations : non')),
    el('small', { textContent: 'Paroles automatiques : avec internet, le titre du morceau est envoyé au service gratuit LRCLIB.' }));
}
