/* Le service worker du Hub : il ne fait que rendre le Hub installable comme une
 * application (une fenêtre à part sur le Quest, parmi les autres fenêtres).
 * Il ne garde rien en cache : chaque visite lit le Hub à jour sur le réseau. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (ev) => ev.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => { /* le réseau, comme sans service worker */ })
