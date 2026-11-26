// ===== ENT OT Register — Service worker =====
// Makes the app open fast, installable, and streams videos from Google Drive.
// When you change any app file later, increase the version number below (v2 -> v3) so phones get the update.
const VERSION = 'ent-ot-v3';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'player.js', 'config.js', 'manifest.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Video streaming: the player asks for  __media/<fileId>?t=<token>
// and this forwards it to Google Drive piece by piece (so playback starts fast and you can jump around).
async function streamFromDrive(request, url) {
  const id = decodeURIComponent(url.pathname.split('/__media/')[1] || '');
  const token = url.searchParams.get('t') || '';
  const headers = { Authorization: 'Bearer ' + token };
  const range = request.headers.get('Range');
  if (range) headers.Range = range;
  return fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`, { headers });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (url.pathname.includes('/__media/')) {
    e.respondWith(streamFromDrive(e.request, url));
    return;
  }

  // App files: show the saved copy instantly, refresh it in the background.
  // Google data (cases, videos, photos) is never saved here.
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(e.request, { ignoreSearch: true });
      const fresh = fetch(e.request).then((res) => {
        if (res && res.ok) cache.put(e.request, res.clone());
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});