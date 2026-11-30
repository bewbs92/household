self.addEventListener('install', event => {
  event.waitUntil(caches.open('pantrykeeper-shell-v1').then(cache => cache.addAll([
    '/', '/index.html', '/manifest.webmanifest', '/icons/pantrykeeper.svg',
  ])));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== 'pantrykeeper-shell-v1').map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Do not cache cross-origin Supabase or API requests, including private data.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open('pantrykeeper-shell-v1').then(cache => cache.put('/index.html', response.clone()));
      return response;
    }).catch(async () => (await caches.match('/index.html')) || Response.error()));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response.ok) caches.open('pantrykeeper-shell-v1').then(cache => cache.put(request, response.clone()));
      return response;
    })));
  }
});

self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch { payload = { body: event.data?.text() ?? 'A food item is nearing its expiry date.' }; }
  const title = payload.title || 'Pantrykeeper reminder';
  event.waitUntil(self.registration.showNotification(title, {
    body: payload.body || 'One of your active food items is expiring soon.',
    icon: '/icons/pantrykeeper.svg',
    badge: '/icons/pantrykeeper.svg',
    tag: payload.tag || 'pantrykeeper-expiry',
    data: { url: payload.url || '/' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const existing = windows.find(client => client.url === target);
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  }));
});
