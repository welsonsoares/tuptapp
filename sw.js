const CACHE_NAME = 'tupta-app-shell-v20';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/screens.css',
  './css/modules.css',
  './assets/logo-tupta.svg',
  './assets/logo-tupta.png',
  './assets/banner-conga.svg',
  './assets/banner-guias.svg',
  './assets/fundo-tupta.jpeg',
  './assets/gira-cafe.svg',
  './js/app.js',
  './js/router.js',
  './js/store.js',
  './js/supabase-config.js',
  './js/utils/format.js',
  './js/utils/icons.js',
  './js/components/shell.js',
  './js/components/signature-pad.js',
  './js/services/supabase.service.js',
  './js/views/admin-dashboard.view.js',
  './js/views/apostila.view.js',
  './js/views/auth.view.js',
  './js/views/calendar.view.js',
  './js/views/fee-details.view.js',
  './js/views/fila-gira.view.js',
  './js/views/medium-home.view.js',
  './js/views/medium-band.view.js',
  './js/views/mediuns.view.js',
  './js/views/public.view.js',
  './js/views/secondary.view.js',
  './assets/banner-hero.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (
    url.origin !== self.location.origin ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('supabase.in') ||
    url.pathname.startsWith('/rest/') ||
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/storage/')
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'TUPTA — Tenda de Umbanda Pai Tomé das Almas',
    body: 'Você tem uma nova atualização na casa.',
    url: './index.html'
  };
  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './assets/logo-tupta.svg',
      badge: './assets/logo-tupta.svg',
      data: { url: payload.url || './index.html' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || './index.html';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
