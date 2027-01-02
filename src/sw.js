// Keeps a copy of the pages on the phone, so the site opens in a gym with no signal. The build fills in KEEP and NAME.
// With a signal, the newest page always wins. The coach page, /api/, recordings and videos are never kept.
const KEEP = '{{keep}}', NAME = '{{name}}', PATIENCE = 3000;
const kept = async path => (await caches.open(NAME)).match(path, { ignoreVary: true });

addEventListener('install', e => {
  skipWaiting();
  e.waitUntil(caches.open(NAME).then(c => c.addAll(KEEP.map(url => new Request(url, { cache: 'reload' })))));
});
addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('site-') && k !== NAME) await caches.delete(k);
  await clients.claim();
})()));

async function page(request, path) {
  const net = fetch(request), slow = new Promise(r => { setTimeout(r, PATIENCE); });
  const now = await Promise.race([net, slow]).catch(() => null);
  if (now && now.status < 500) return now;
  return await kept(path) || net;
}
addEventListener('fetch', e => {
  const { origin, pathname } = new URL(e.request.url);
  if (e.request.method !== 'GET' || origin !== location.origin || !KEEP.includes(pathname)) return;
  e.respondWith(e.request.mode === 'navigate' ? page(e.request, pathname) : kept(pathname).then(r => r || fetch(e.request)));
});
