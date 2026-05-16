import { precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { get, set } from 'idb-keyval';

precacheAndRoute(self.__WB_MANIFEST);

registerRoute(
  ({ url }) => url.hostname.includes('cartocdn.com'),
  new CacheFirst({
    cacheName: 'map-tiles',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 500, maxAgeSeconds: 7 * 24 * 60 * 60 }),
    ],
  })
);

registerRoute(
  ({ url }) => url.pathname.includes('/api/mobile/incidents') && !url.search.includes('my=true'),
  new NetworkFirst({
    cacheName: 'api-incidents',
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxAgeSeconds: 24 * 60 * 60 }),
    ],
  })
);

self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? { title: 'MejoraCIT', body: 'Novedad en tu reporte' };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/app/icons/icon-192.png',
      badge: '/app/icons/icon-192.png',
      data: { url: data.url ?? '/app/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url ?? '/app/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(wins => {
      const existing = wins.find(w => w.url.includes('/app/'));
      if (existing) { existing.focus(); return existing.navigate(target); }
      return clients.openWindow(target);
    })
  );
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'outbox-sync') {
    event.waitUntil(drainOutbox());
  }
});

async function drainOutbox() {
  const outbox = (await get('report-outbox')) ?? [];
  if (outbox.length === 0) return;

  const sent = [];
  for (const report of outbox) {
    const { _id, _token, ...payload } = report;
    try {
      const res = await fetch('/api/mobile/incidents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(_token ? { Authorization: `Bearer ${_token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) sent.push(_id);
    } catch {
      // keep in outbox
    }
  }

  const remaining = outbox.filter(r => !sent.includes(r._id));
  await set('report-outbox', remaining);

  if (sent.length > 0) {
    await self.registration.showNotification('MejoraCIT', {
      body: `${sent.length} reporte${sent.length > 1 ? 's' : ''} enviado${sent.length > 1 ? 's' : ''} ✓`,
      icon: '/app/icons/icon-192.png',
    });
  }
}
