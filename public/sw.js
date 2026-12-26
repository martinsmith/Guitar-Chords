// Offline support: network-first for pages (so deploys show up), cache-first for hashed assets.
const CACHE = 'guitar-v1';
const PRECACHE = ['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
	self.skipWaiting();
});

self.addEventListener('activate', (e) => {
	e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
	self.clients.claim();
});

self.addEventListener('fetch', (e) => {
	const url = new URL(e.request.url);
	if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
	e.respondWith(
		caches.open(CACHE).then(async (cache) => {
			if (e.request.mode === 'navigate') {
				try {
					const res = await fetch(e.request);
					if (res.ok) cache.put('/', res.clone());
					return res;
				} catch {
					return (await cache.match('/')) ?? Response.error();
				}
			}
			const hit = await cache.match(e.request);
			if (hit) return hit;
			const res = await fetch(e.request);
			if (res.ok) cache.put(e.request, res.clone());
			return res;
		})
	);
});
