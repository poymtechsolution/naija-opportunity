const C = 'naija-v5';
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(C)
      .then((cache) => cache.addAll(['/', '/logo.png', '/favicon.png', '/hero-people.jpg']))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== C).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(C).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {
    data = { title: 'Naija Opportunity', body: event.data ? event.data.text() : 'A verified opportunity needs your attention.' };
  }
  const title = data.title || 'Naija Opportunity';
  const options = {
    body: data.body || 'Open Naija Opportunity to see the verified details.',
    icon: data.icon || '/logo.png',
    badge: data.badge || '/favicon.png',
    tag: data.tag || 'naija-opportunity',
    renotify: true,
    timestamp: Date.now(),
    data: { url: data.url || '/#alerts' },
    actions: [{ action: 'open', title: 'Open opportunity' }]
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/#alerts', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
        await client.navigate(target).catch(() => {});
        return client.focus();
      }
    }
    return clients.openWindow(target);
  })());
});
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const oldSubscription = event.oldSubscription;
    const applicationServerKey = oldSubscription && oldSubscription.options
      ? oldSubscription.options.applicationServerKey
      : null;
    if (!applicationServerKey) return;
    const subscription = event.newSubscription || await self.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey
    });
    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subscription: subscription.toJSON(), prefs: { new: true, closing: true, cats: '' }, renewed: true })
    });
    if (oldSubscription && oldSubscription.endpoint !== subscription.endpoint) {
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: oldSubscription.endpoint })
      }).catch(() => {});
    }
  })());
});
