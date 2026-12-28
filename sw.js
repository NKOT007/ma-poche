// Toute l'application fonctionne sans connexion
const C = 'poche-6';
const F = ['./', 'index.html', 'style.css', 'app.js', 'jeux.js', 'docs.js', 'convert.js', 'effets.js', 'son-lecteur.js', 'reglages.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'vendor/jszip.min.js', 'vendor/mammoth.browser.min.js', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== C && n !== 'poche-ff').map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = e.request.url;
  if (e.request.method !== 'GET' || !u.startsWith(self.registration.scope)) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(async rep => {
    // Le convertisseur (volumineux) est gardé après sa première utilisation
    if (rep.ok && u.includes('/vendor/ff/')) (await caches.open('poche-ff')).put(e.request, rep.clone());
    return rep;
  })));
});
