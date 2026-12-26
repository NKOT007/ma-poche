import { el } from './app.js';

const xml = async (zip, chemin) => { const f = zip.file(chemin); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; };
const tags = (d, n) => [...d.getElementsByTagName('*')].filter(e => e.localName === n);
const page = (...c) => el('div', { className: 'page' }, ...c);

async function pdf(f, zone) {
  const lib = await import('./vendor/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
  const doc = await lib.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise;
  let suivant = 1;
  const plus = el('button', { className: 'btn', textContent: 'Pages suivantes' });
  const charger = async () => {
    plus.disabled = true;
    for (const fin = Math.min(doc.numPages, suivant + 4); suivant <= fin; suivant++) {
      const p = await doc.getPage(suivant), v = p.getViewport({ scale: 1.6 }), c = el('canvas', { width: v.width, height: v.height });
      await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; zone.insertBefore(page(c), plus);
    }
    plus.disabled = false; if (suivant > doc.numPages) plus.remove();
  };
  zone.append(plus); await charger(); plus.onclick = charger;
}
async function word(f, zone) {
  if (!window.mammoth) await new Promise((ok, ko) => document.head.append(el('script', { src: 'vendor/mammoth.browser.min.js', onload: ok, onerror: ko })));
  const { value } = await window.mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() });
  const d = new DOMParser().parseFromString(value, 'text/html');
  d.querySelectorAll('script,iframe,object,embed,style').forEach(e => e.remove());
  d.querySelectorAll('a').forEach(a => a.removeAttribute('href'));
  zone.append(page(...d.body.childNodes));
}
async function excel(f, zone) {
  const zip = await window.JSZip.loadAsync(f), ss = await xml(zip, 'xl/sharedStrings.xml'), wb = await xml(zip, 'xl/workbook.xml'), rels = await xml(zip, 'xl/_rels/workbook.xml.rels'), st = await xml(zip, 'xl/styles.xml');
  const textes = ss ? tags(ss, 'si').map(si => tags(si, 't').map(t => t.textContent).join('')) : [];
  const perso = Object.fromEntries(st ? tags(st, 'numFmt').map(n => [n.getAttribute('numFmtId'), n.getAttribute('formatCode')]) : []);
  const styles = st ? tags(tags(st, 'cellXfs')[0] || st, 'xf').map(x => +x.getAttribute('numFmtId')) : [];
  const estDate = s => { const id = styles[s]; return (id >= 14 && id <= 22) || /[dy]/i.test((perso[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, '')); };
  const liens = Object.fromEntries(tags(rels, 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
  for (const s of tags(wb, 'sheet')) {
    const cible = liens[s.getAttribute('r:id')], feuille = await xml(zip, cible.startsWith('/') ? cible.slice(1) : 'xl/' + cible);
    if (!feuille) continue;
    const table = el('table');
    for (const ligne of tags(feuille, 'row').slice(0, 1000)) {
      const tr = el('tr'); let col = 0;
      for (const c of tags(ligne, 'c')) {
        const lettres = (c.getAttribute('r') || '').replace(/\d/g, ''), n = [...lettres].reduce((a, l) => a * 26 + l.charCodeAt(0) - 64, 0) - 1;
        while (col < Math.min(n, 100)) { tr.append(el('td')); col++; }
        let v = tags(c, 'v')[0]?.textContent ?? tags(c, 't')[0]?.textContent ?? '';
        if (c.getAttribute('t') === 's') v = textes[+v] ?? '';
        else if (v && (c.getAttribute('t') || 'n') === 'n' && estDate(+c.getAttribute('s'))) v = new Date(Math.round((v - 25569) * 86400000)).toLocaleDateString('fr-FR', { timeZone: 'UTC' });
        tr.append(el('td', { textContent: v })); col++;
      }
      table.append(tr);
    }
    zone.append(el('h3', { textContent: s.getAttribute('name') }), page(table));
  }
}
async function powerpoint(f, zone) {
  const zip = await window.JSZip.loadAsync(f);
  const diapos = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  for (const [i, chemin] of diapos.entries()) {
    const d = await xml(zip, chemin), bloc = page(el('small', { textContent: `Diapositive ${i + 1} / ${diapos.length}` }));
    for (const p of tags(d, 'p')) { const t = tags(p, 't').map(x => x.textContent).join(''); if (t.trim()) bloc.append(el('p', { textContent: t })); }
    const rels = await xml(zip, chemin.replace('slides/', 'slides/_rels/') + '.rels');
    for (const r of rels ? tags(rels, 'Relationship') : []) {
      const cible = r.getAttribute('Target');
      if (!/\.(png|jpe?g|gif)$/i.test(cible)) continue;
      const img = zip.file('ppt/' + cible.replace('../', ''));
      if (img) bloc.append(el('img', { alt: '', src: URL.createObjectURL(await img.async('blob')) }));
    }
    zone.append(bloc);
  }
}
export async function ouvrirDoc(f, zone) {
  const type = f.name.split('.').pop().toLowerCase(), lecteur = { pdf, docx: word, xlsx: excel, pptx: powerpoint }[type];
  zone.replaceChildren(el('h2', { textContent: f.name }));
  if (!lecteur) return zone.append(el('p', { textContent: 'Format non pris en charge. Utilise PDF, DOCX, XLSX ou PPTX.' }));
  const attente = el('div', { className: 'charge' }, el('i'), 'Chargement en cours…'), contenu = el('div');
  zone.append(attente, contenu);
  try { await lecteur(f, contenu); } catch (e) { console.error(e); contenu.append(el('p', { textContent: 'Impossible de lire ce fichier : il est peut-être abîmé ou protégé par mot de passe.' })); }
  attente.remove();
}
