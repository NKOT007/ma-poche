// Conversion sur le téléphone des formats que le navigateur ne sait pas lire
let moteur;
async function charger() {
  if (!moteur) moteur = (async () => {
    const { FFmpeg } = await import('./vendor/ff/index.js'), f = new FFmpeg();
    await f.load({ coreURL: new URL('./vendor/ff/ffmpeg-core.js', import.meta.url).href, wasmURL: new URL('./vendor/ff/ffmpeg-core.wasm', import.meta.url).href });
    return f;
  })().catch(e => { moteur = null; throw e; });
  return moteur;
}
let attente = Promise.resolve();
export function convertir(fichier, video, suivi = () => {}) {
  const travail = attente.then(async () => {
    if (fichier.size > (video ? 700 : 300) * 1048576) throw new Error('Fichier trop gros pour être converti sur le téléphone.');
    suivi('Préparation du convertisseur (long la première fois)…');
    const f = await charger(), ext = (fichier.name || 'a').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, ''), entree = 'entree.' + ext, sortie = video ? 'sortie.mp4' : 'sortie.m4a';
    const progres = ({ progress }) => progress > 0 && progress <= 1 && suivi(`Conversion… ${Math.round(progress * 100)} %`);
    f.on('progress', progres);
    try {
      await f.writeFile(entree, new Uint8Array(await fichier.arrayBuffer()));
      suivi('Conversion…');
      const essais = video
        ? [['-c:v', 'copy', '-c:a', 'aac', '-movflags', '+faststart'], ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-vf', "scale='min(854,iw)':-2", '-pix_fmt', 'yuv420p', '-c:a', 'aac']]
        : [['-vn', '-c:a', 'aac', '-b:a', '160k']];
      let donnees;
      for (const [i, options] of essais.entries()) {
        // Première tentative vidéo : simple changement d'enveloppe, seulement si l'image est déjà en H.264
        if (video && i === 0) { let h264 = false; const lire = ({ message }) => { if (/Video: h264/.test(message)) h264 = true; }; f.on('log', lire); await f.exec(['-i', entree]); f.off('log', lire); if (!h264) continue; }
        if (await f.exec(['-i', entree, ...options, sortie]) === 0) { donnees = await f.readFile(sortie); break; }
      }
      if (!donnees?.length) throw new Error('Ce format n\'a pas pu être converti.');
      return new Blob([donnees], { type: video ? 'video/mp4' : 'audio/mp4' });
    } finally {
      f.off('progress', progres);
      await f.deleteFile(entree).catch(() => {}); await f.deleteFile(sortie).catch(() => {});
    }
  });
  attente = travail.catch(() => {});
  return travail;
}
