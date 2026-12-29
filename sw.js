/*
 * Copyright (c) 2026 Deivis Cortez (Necio).
 * Polar. Todos los derechos reservados. / All rights reserved.
 * Queda prohibida la copia, modificación, distribución o reutilización
 * del código, el diseño, el nombre «Polar» o los recursos sin autorización escrita.
 * Ver LICENSE.
 */
const CACHE_NAME = 'polar-elite-cache-v25';
// v25: la copia en uso sale siempre del mismo caché, para no mezclar
// archivos viejos y nuevos. El aviso compara huellas HEAD de los archivos
// publicados. El service worker nuevo espera el toque en Actualizar.
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './polar-logo.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './styles.css',
  './styles.css?v=25',
  './app.js',
  './app.js?v=25',
  './polar-update.js',
  './polar-update.js?v=25',
  './supabase.js',
  './html2pdf.bundle.min.js',
  'https://fonts.googleapis.com/css2?family=Nunito:wght@500;600;700;800;900&display=swap'
];

function versionDeCache(nombre) {
  const m = String(nombre || '').match(/polar-elite-cache-v(\d+)/);
  return m ? Number(m[1]) : 0;
}

async function refrescarCache() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(ASSETS_TO_CACHE.map(async (url) => {
    const destino = new URL(url, self.location).href;
    const req = destino.startsWith(self.location.origin)
      ? new Request(destino, { cache: 'reload' })
      : destino;
    try {
      const res = await fetch(req);
      if (res && (res.status === 200 || res.type === 'opaque')) await cache.put(req, res.clone());
    } catch (e) {}
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(ASSETS_TO_CACHE.map((url) => {
        const destino = new URL(url, self.location).href;
        const req = destino.startsWith(self.location.origin)
          ? new Request(destino, { cache: 'reload' })
          : destino;
        return cache.add(req).catch((e) => console.warn('No se pudo cachear', url, e));
      }))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const viejas = names.filter((n) => n !== CACHE_NAME);
    await Promise.all(viejas.map((n) => caches.delete(n)));
    await self.clients.claim();
    if (!viejas.length) return;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const migrarSinAviso = viejas.some((n) => versionDeCache(n) < 23);
    if (migrarSinAviso) {
      const recargar = () => {
        for (const client of windows) {
          if (typeof client.navigate !== 'function') continue;
          const destino = new URL('./index.html', client.url).href;
          client.navigate(destino).catch((e) => console.warn('No se pudo recargar', destino, String(e)));
        }
      };
      setTimeout(recargar, 0);
      return;
    }
    for (const client of windows) {
      try { client.postMessage({ type: 'POLAR_ACTUALIZACION_LISTA', cache: CACHE_NAME }); } catch (e) {}
    }
  })());
});

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data) return;
  if (data.type === 'POLAR_SKIP_WAITING') self.skipWaiting();
  if (data.type === 'POLAR_REFRESCAR') {
    event.waitUntil(refrescarCache().then(() => {
      if (event.ports && event.ports[0]) event.ports[0].postMessage({ ok: true });
    }));
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('supabase.co')) return;

  const guardar = (res) => {
    if (res && (res.status === 200 || res.type === 'opaque')) {
      const copia = res.clone();
      caches.open(CACHE_NAME).then((c) => c.put(req, copia)).catch(() => {});
    }
    return res;
  };

  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const enCache = await cache.match(req);
      if (enCache) return enCache;
      const porRuta = await cache.match(url.pathname);
      if (porRuta) return porRuta;
      try {
        const fresco = await fetch(new Request(req.url, { cache: 'reload', credentials: 'same-origin' }));
        return guardar(fresco);
      } catch (e) {
        const respaldo = await caches.match(req);
        if (respaldo) return respaldo;
        if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0) {
          const html = await caches.match('./index.html') || await caches.match('./');
          if (html) return html;
        }
        return new Response('', { status: 503, statusText: 'Sin conexion' });
      }
    })());
  } else {
    event.respondWith(caches.match(req).then((r) => r || fetch(req).then(guardar)));
  }
});

self.addEventListener('push', (event) => {
  let data = { title: 'Alerta Polar', body: 'Notificación del sistema Polar', icon: 'icon-192.png' };
  if (event.data) {
    try { data = event.data.json(); } catch (e) { data.body = event.data.text(); }
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon,
      badge: 'icon-192.png',
      vibrate: [200, 100, 200, 100, 200],
      tag: 'polar-alert',
      renotify: true
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      if (windowClients.length > 0) return windowClients[0].focus();
      return clients.openWindow('./');
    })
  );
});
