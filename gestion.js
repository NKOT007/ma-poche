// Gestionnaire de fichiers : travaille dans les dossiers que l'utilisateur autorise
import { el, auDepart } from './app.js';
import { ouvrirDoc } from './docs.js';
import { convertir } from './convert.js';

const base = new Promise((ok, ko) => { const r = indexedDB.open('poche-fichiers', 1); r.onupgradeneeded = () => r.result.createObjectStore('dossiers', { autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const bd = async (mode, fn) => { const t = (await base).transaction('dossiers', mode), r = fn(t.objectStore('dossiers')); return new Promise((ok, ko) => { t.oncomplete = () => ok(r.result); t.onerror = () => ko(t.error); }); };

let chemin = [], presse = null; // chemin : dossiers ouverts ; presse : éléments copiés ou coupés

const taille = n => n < 1024 ? n + ' o' : n < 1048576 ? (n / 1024).toFixed(0) + ' Ko' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' Mo' : (n / 1073741824).toFixed(2) + ' Go';
const ext = n => n.includes('.') ? n.split('.').pop().toLowerCase() : '';
const genre = n => { const e = ext(n); return /^(mp3|m4a|aac|wav|ogg|oga|flac|opus|wma|amr|aiff?)$/.test(e) ? 'audio' : /^(mp4|mkv|webm|avi|mov|3gp|wmv|flv|m4v|mpe?g|ts)$/.test(e) ? 'video' : /^(jpe?g|png|gif|webp|bmp|svg|avif)$/.test(e) ? 'image' : /^(pdf|docx|xlsx|pptx)$/.test(e) ? 'doc' : /^(txt|md|csv|json|html?|css|js|xml|log|ini|py|php|sql|lrc|srt|yml)$/.test(e) ? 'texte' : e === 'zip' ? 'zip' : 'autre'; };
const nomValide = n => { n = (n || '').trim(); return n && !/[\\/]/.test(n) && n !== '.' && n !== '..' ? n : null; };

async function existe(dir, nom) {
  for await (const k of dir.keys()) if (k.toLowerCase() === nom.toLowerCase()) return true;
  return false;
}
// Jamais d'écrasement : « nom (2).ext »
async function libre(dir, nom) {
  if (!await existe(dir, nom)) return nom;
  const i = nom.lastIndexOf('.'), [a, b] = i > 0 ? [nom.slice(0, i), nom.slice(i)] : [nom, ''];
  let n = 2; while (await existe(dir, `${a} (${n})${b}`)) n++;
  return `${a} (${n})${b}`;
}
async function ecrire(dir, nom, contenu) {
  const f = await dir.getFileHandle(nom, { create: true }), w = await f.createWritable();
  try { await w.write(contenu); await w.close(); } catch (e) { await w.abort().catch(() => {}); await dir.removeEntry(nom).catch(() => {}); throw e; }
}
async function copier(h, dest, nom) {
  if (h.kind === 'file') return ecrire(dest, nom, await h.getFile());
  const d = await dest.getDirectoryHandle(nom, { create: true });
  for await (const [n, enfant] of h.entries()) await copier(enfant, d, n);
}

export function gestionnaire(vue) {
  let vivant = true, tri = 'nom', filtre = '', selection = new Set(), elements = [];
  auDepart(() => { vivant = false; fermer(); });
  if (!window.showDirectoryPicker) return vue.append(el('p', { className: 'vide', textContent: 'Le gestionnaire a besoin de Chrome ou Edge à jour (Android ou PC). Ce navigateur ne permet pas d\'ouvrir des dossiers. Le reste de l\'application fonctionne normalement.' }));
  const zone = el('div'), etat = el('p', { className: 'centre annonce', role: 'status' });
  vue.append(zone, etat);
  const ici = () => chemin.at(-1);
  const bouton = (texte, onclick, classe = 'puce') => el('button', { className: classe, textContent: texte, onclick });
  let occupe = false;
  async function faire(travail, message = 'Patiente…') {
    if (occupe) return;
    occupe = true; etat.textContent = message;
    let fin = '';
    try { fin = await travail() || ''; } catch (e) { fin = e.name === 'QuotaExceededError' ? 'Espace insuffisant.' : e.name === 'NotAllowedError' ? 'Accès refusé.' : 'Opération impossible : ' + (e.message || e.name); }
    occupe = false; selection.clear(); if (vivant) { await montrer(); etat.textContent = fin; }
  }

  // --- Accueil : dossiers autorisés
  async function accueil() {
    const cles = await bd('readonly', s => s.getAllKeys()), liste = await bd('readonly', s => s.getAll());
    zone.replaceChildren(
      el('div', { className: 'ligne' }, bouton('Ajouter un dossier', async () => {
        try {
          const h = await showDirectoryPicker({ mode: 'readwrite' });
          for (const a of liste) if (await a.isSameEntry(h)) return;
          await bd('readwrite', s => s.add(h)); accueil();
        } catch (e) { if (e.name !== 'AbortError') etat.textContent = 'Ce dossier ne peut pas être ouvert. Choisis-en un autre.'; }
      }, 'btn')),
      ...liste.map((h, i) => el('div', { className: 'item' }, el('button', { className: 'nom', onclick: async () => {
        const o = { mode: 'readwrite' };
        if (await h.queryPermission(o) !== 'granted' && await h.requestPermission(o) !== 'granted') return etat.textContent = 'Accès refusé.';
        chemin = [h]; filtre = ''; selection.clear(); montrer();
      } }, el('span', {}, el('b', { textContent: h.name || 'Dossier' }), el('small', { textContent: 'Dossier autorisé' }))), bouton('Retirer', () => bd('readwrite', s => s.delete(cles[i])).then(accueil)))),
      el('p', { className: 'vide', textContent: liste.length ? 'Retirer un dossier ne supprime aucun fichier.' : 'Choisis les dossiers à gérer (Documents, Musique, Images…). Le système bloque certains dossiers, comme la racine du stockage.' }));
  }

  // --- Contenu d'un dossier
  async function montrer() {
    if (!chemin.length) return accueil();
    const dir = ici(); elements = [];
    try {
      for await (const [nom, h] of dir.entries()) {
        const e = { nom, h, taille: 0, date: 0 };
        if (h.kind === 'file') try { const f = await h.getFile(); e.taille = f.size; e.date = f.lastModified; } catch {}
        elements.push(e);
      }
    } catch { etat.textContent = 'Ce dossier n\'est plus accessible.'; chemin.pop(); return montrer(); }
    if (!vivant || dir !== ici()) return;
    const recherche = el('input', { type: 'search', placeholder: 'Chercher dans ce dossier', value: filtre, oninput: e => { filtre = e.target.value.toLowerCase(); lignes(); } });
    const choixTri = el('select', { ariaLabel: 'Trier', onchange: e => { tri = e.target.value; lignes(); } }, ...[['nom', 'Nom'], ['date', 'Récents'], ['taille', 'Taille'], ['type', 'Type']].map(([value, textContent]) => el('option', { value, textContent, selected: tri === value })));
    const fil = el('div', { className: 'fil' }, bouton('Dossiers', () => { chemin = []; montrer(); }), ...chemin.map((h, i) => bouton(h.name || 'Dossier', () => { chemin = chemin.slice(0, i + 1); selection.clear(); montrer(); })));
    const liste = el('div'), barre = el('div', { className: 'ligne' });
    const lignes = () => {
      const vus = elements.filter(e => e.nom.toLowerCase().includes(filtre)).sort((a, b) => (a.h.kind === 'file') - (b.h.kind === 'file') || (tri === 'date' ? b.date - a.date : tri === 'taille' ? b.taille - a.taille : tri === 'type' ? ext(a.nom).localeCompare(ext(b.nom)) : 0) || a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
      liste.replaceChildren(...vus.map(e => {
        const coche = el('input', { type: 'checkbox', checked: selection.has(e), ariaLabel: 'Sélectionner ' + e.nom, onchange: () => { coche.checked ? selection.add(e) : selection.delete(e); actions(); } });
        const dossier = e.h.kind === 'directory';
        return el('div', { className: 'item' }, coche, el('button', { className: 'nom', onclick: () => { if (dossier) { chemin.push(e.h); filtre = ''; selection.clear(); montrer(); } else ouvrir(e); } },
          el('em', { className: 'type ' + (dossier ? 'dossier' : ''), textContent: dossier ? '' : (ext(e.nom) || '?').slice(0, 4) }),
          el('span', {}, el('b', { textContent: e.nom }), el('small', { textContent: dossier ? 'Dossier' : `${taille(e.taille)} · ${new Date(e.date).toLocaleDateString('fr-FR')}` }))));
      }));
      if (!vus.length) liste.append(el('p', { className: 'vide', textContent: elements.length ? 'Aucun résultat.' : 'Dossier vide.' }));
    };
    function actions() {
      const s = [...selection], un = s.length === 1 ? s[0] : null;
      barre.replaceChildren(...(s.length ? [
        bouton('Copier', () => prendre(s, false)), bouton('Couper', () => prendre(s, true)), bouton('Supprimer', () => supprimer(s)), bouton('Compresser', () => compresser(s)),
        ...(un ? [bouton('Renommer', () => renommer(un)), bouton('Détails', () => details(un))] : []),
        ...(s.every(e => e.h.kind === 'file') ? [bouton('Partager', () => partager(s)), bouton('Télécharger', () => s.forEach(telecharger))] : []),
        ...(un && genre(un.nom) === 'zip' && un.h.kind === 'file' ? [bouton('Extraire', () => extraire(un))] : []),
      ] : [
        bouton('Nouveau dossier', nouveauDossier), bouton('Nouveau texte', nouveauTexte), bouton('Importer', importer),
        ...(elements.length ? [bouton('Tout sélectionner', () => { elements.filter(e => e.nom.toLowerCase().includes(filtre)).forEach(e => selection.add(e)); lignes(); actions(); })] : []),
        ...(presse ? [bouton(`Coller (${presse.liste.length})`, coller, 'puce on')] : []),
      ]), ...(s.length ? [bouton('Annuler', () => { selection.clear(); lignes(); actions(); })] : []));
    }
    zone.replaceChildren(fil, el('div', { className: 'ligne' }, recherche, choixTri), barre, liste);
    lignes(); actions();
  }

  // --- Actions
  function prendre(s, couper) { presse = { couper, depuis: ici(), liste: s.map(e => ({ nom: e.nom, h: e.h })) }; selection.clear(); montrer(); etat.textContent = 'Ouvre le dossier voulu puis touche Coller.'; }
  const coller = () => faire(async () => {
    const dest = ici(), { couper, depuis, liste } = presse;
    if (couper && await depuis.isSameEntry(dest)) return 'Les éléments sont déjà dans ce dossier.';
    for (const e of liste) if (e.h.kind === 'directory' && (await e.h.isSameEntry(dest) || await e.h.resolve(dest))) return 'Impossible de placer un dossier dans lui-même.';
    for (const e of liste) {
      await copier(e.h, dest, await libre(dest, e.nom));
      if (couper) await depuis.removeEntry(e.nom, { recursive: true }); // seulement après une copie réussie
    }
    if (couper) presse = null;
    return couper ? 'Déplacé.' : 'Copié.';
  });
  function supprimer(s) {
    if (!confirm(`Supprimer définitivement ${s.length === 1 ? `« ${s[0].nom} »` : s.length + ' éléments'} ? Il n'y a pas de corbeille.`)) return;
    faire(async () => { for (const e of s) await ici().removeEntry(e.nom, { recursive: true }); return 'Supprimé.'; });
  }
  function renommer(e) {
    const n = nomValide(prompt('Nouveau nom', e.nom));
    if (!n || n === e.nom) return;
    faire(async () => {
      if (await existe(ici(), n)) return 'Ce nom existe déjà (majuscules comprises).';
      await copier(e.h, ici(), n); await ici().removeEntry(e.nom, { recursive: true }); return 'Renommé.';
    });
  }
  function nouveauDossier() { const n = nomValide(prompt('Nom du dossier')); if (n) faire(async () => { await ici().getDirectoryHandle(await libre(ici(), n), { create: true }); return 'Dossier créé.'; }); }
  function nouveauTexte() { const n = nomValide(prompt('Nom du fichier', 'note.txt')); if (n) faire(async () => { await ecrire(ici(), await libre(ici(), n), ''); return 'Fichier créé. Touche-le pour écrire.'; }); }
  function importer() {
    const i = el('input', { type: 'file', multiple: true, hidden: true, onchange: () => { const f = [...i.files]; i.remove(); faire(async () => { for (const x of f) await ecrire(ici(), await libre(ici(), x.name), x); return f.length + ' fichier(s) importé(s).'; }); } });
    document.body.append(i); i.click();
  }
  const details = e => alert(e.h.kind === 'directory' ? `${e.nom}\nDossier` : `${e.nom}\nTaille : ${taille(e.taille)}\nModifié : ${new Date(e.date).toLocaleString('fr-FR')}\nType : ${ext(e.nom) || 'inconnu'}`);
  async function partager(s) {
    const files = await Promise.all(s.map(e => e.h.getFile()));
    if (!navigator.canShare?.({ files })) return etat.textContent = 'Le partage de ces fichiers n\'est pas pris en charge ici.';
    navigator.share({ files }).catch(() => {});
  }
  async function telecharger(e) {
    const url = URL.createObjectURL(await e.h.getFile()), a = el('a', { href: url, download: e.nom });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function zipper(zip, h, nom) {
    if (h.kind === 'file') return zip.file(nom, await h.getFile());
    const z = zip.folder(nom); for await (const [n, x] of h.entries()) await zipper(z, x, n);
  }
  const compresser = s => faire(async () => {
    const zip = new JSZip(); for (const e of s) await zipper(zip, e.h, e.nom);
    await ecrire(ici(), await libre(ici(), (s.length === 1 ? s[0].nom.replace(/\.[^.]+$/, '') : 'archive') + '.zip'), await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }));
    return 'Archive créée.';
  }, 'Compression…');
  const extraire = e => faire(async () => {
    const zip = await JSZip.loadAsync(await e.h.getFile()), dest = await ici().getDirectoryHandle(await libre(ici(), e.nom.replace(/\.zip$/i, '')), { create: true });
    for (const f of Object.values(zip.files)) {
      if (f.dir) continue;
      const parties = f.name.split('/').filter(p => nomValide(p)), nom = parties.pop(); if (!nom) continue;
      let d = dest; for (const p of parties) d = await d.getDirectoryHandle(p, { create: true });
      await ecrire(d, nom, await f.async('blob'));
    }
    return 'Archive extraite.';
  }, 'Extraction…');

  // --- Aperçu d'un fichier
  async function ouvrir(e) {
    let f; try { f = await e.h.getFile(); } catch { return etat.textContent = 'Fichier inaccessible.'; }
    const g = genre(e.nom), corps = el('div'), url = URL.createObjectURL(f);
    fermer();
    const fond = el('div', { id: 'apercu' }, el('div', { className: 'tete' }, el('b', { textContent: e.nom }), bouton('Fermer', fermer)), corps);
    fond.url = url; document.body.append(fond);
    if (g === 'image') corps.append(el('img', { src: url, alt: e.nom }));
    else if (g === 'audio' || g === 'video') {
      document.querySelector('#audio').pause();
      const m = el(g, { controls: true, autoplay: true, playsInline: true, src: url }), info = el('p', { className: 'vide' });
      let essaye = false;
      m.onerror = async () => {
        if (essaye) return info.textContent = 'Lecture impossible.';
        essaye = true;
        try { const b = await convertir(f, g === 'video', t => info.textContent = t); if (fond.isConnected) { info.textContent = ''; URL.revokeObjectURL(fond.url); m.src = fond.url = URL.createObjectURL(b); } }
        catch (x) { info.textContent = x.message || 'Conversion impossible.'; }
      };
      corps.append(m, info);
    } else if (g === 'doc') ouvrirDoc(f, corps);
    else if (g === 'texte' && f.size < 1048576) {
      const t = el('textarea', { rows: 18, value: await f.text() });
      corps.append(t, bouton('Enregistrer', () => { const v = t.value; fermer(); faire(async () => { await ecrire(ici(), e.nom, v); return 'Enregistré.'; }); }, 'btn'));
    } else corps.append(el('p', { className: 'vide', textContent: 'Pas d\'aperçu pour ce type de fichier.' }), el('div', { className: 'centre' }, bouton('Télécharger', () => telecharger(e), 'btn')));
  }
  function fermer() { const a = document.querySelector('#apercu'); if (a) { a.querySelectorAll('audio,video').forEach(m => { m.onerror = null; m.pause(); }); URL.revokeObjectURL(a.url); a.remove(); } }
  montrer();
}
