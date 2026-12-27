// Sons synthétisés, vibrations et confettis
let ctx;
const lire = () => { try { return localStorage.getItem('poche_muet') !== '1'; } catch { return true; } };
let actif = lire();
export const sonActif = () => actif;
export function basculerSon() { actif = !actif; try { localStorage.setItem('poche_muet', actif ? '0' : '1'); } catch {} return actif; }
export function note(f, duree = .12, type = 'sine', vol = .15, retard = 0, fin = f) {
  if (!actif) return;
  ctx ||= new AudioContext(); if (ctx.state === 'suspended') ctx.resume();
  const t = ctx.currentTime + retard, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, fin), t + duree);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + duree);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + duree);
}
export const son = {
  tir: () => note(500, .15, 'triangle', .2, 0, 160), colle: () => note(220, .07, 'sine', .2),
  eclate: n => { for (let i = 0; i < Math.min(n, 8); i++) note(420 + i * 90, .12, 'sine', .16, i * .045, 900 + i * 90); },
  gagne: () => [523, 659, 784, 1047].forEach((f, i) => note(f, .22, 'triangle', .18, i * .1)),
  perdu: () => [330, 262, 196].forEach((f, i) => note(f, .28, 'sawtooth', .1, i * .15)),
  glisse: () => note(180, .09, 'triangle', .08, 0, 320), piece: () => { note(988, .08, 'square', .08); note(1319, .25, 'square', .08, .08); }, boum: () => note(150, .5, 'sawtooth', .25, 0, 40),
};
export const vibrer = v => actif && navigator.vibrate?.(v);
export function confettis() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 36; i++) {
    const c = document.createElement('i'); c.className = 'confetti';
    c.style.cssText = `left:${Math.random() * 100}%;background:${['#F6E3B4', '#34d399', '#fb7185', '#60a5fa', '#fbbf24'][i % 5]};animation-delay:${Math.random() * .3}s;--dx:${(Math.random() - .5) * 160}px`;
    document.body.append(c); setTimeout(() => c.remove(), 2200);
  }
}

// Petite musique de fond du jeu, synthétisée (aucun fichier à télécharger)
let fond = null;
export function musiqueFond(marche) {
  clearInterval(fond); fond = null;
  if (!marche) return;
  const gamme = [262, 330, 392, 440, 523, 659], basses = [131, 110, 87, 98];
  let n = 0;
  const jouer = () => {
    if (document.hidden) return;
    if (n % 8 === 0) note(basses[(n / 8) % 4], 2.2, 'sine', .09);
    if (n % 2 === 0 || Math.random() < .35) note(gamme[(n * 3 + Math.floor(n / 8)) % 6], .32, 'triangle', .045);
    n++;
  };
  jouer(); fond = setInterval(jouer, 280);
}
