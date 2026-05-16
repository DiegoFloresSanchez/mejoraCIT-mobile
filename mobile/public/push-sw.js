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
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(wins => {
      const target = event.notification.data?.url ?? '/app/';
      const existing = wins.find(w => w.url.includes('/app/'));
      if (existing) { existing.focus(); existing.navigate(target); return; }
      return clients.openWindow(target);
    })
  );
});
