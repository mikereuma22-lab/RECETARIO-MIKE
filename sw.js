// =========================================================================
// Service Worker - Recetario Médico Digital (Dr. Miguel Angel Apaza Quispe)
// Permite instalación PWA y funcionamiento sin internet en PC y Android.
// Para publicar futuras actualizaciones, cambia v1 -> v2, v3, etc.
// =========================================================================

const CACHE_NAME = 'recetario-apaza-v1';

// Archivos propios de la aplicación (rutas relativas para GitHub Pages)
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];

// Librerías y tipografías externas usadas por index.html
const EXTERNAL_CDNS = [
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Lora:ital,wght@0,600;0,700;1,600;1,700&display=swap'
];

/**
 * Evento install:
 * Guarda los archivos locales y precarga las librerías externas.
 * Se usa Promise.allSettled para que un recurso opcional faltante
 * (o una falla temporal de red) no impida la instalación del Service Worker.
 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.allSettled(
          APP_SHELL.map(async (url) => {
            try {
              await cache.add(url);
            } catch (err) {
              // Ignora si algún ícono opcional aún no ha sido subido
            }
          })
        );

        await Promise.allSettled(
          EXTERNAL_CDNS.map(async (url) => {
            try {
              const response = await fetch(url);
              if (response && (response.ok || response.type === 'opaque')) {
                await cache.put(url, response.clone());
              }
            } catch (err) {
              // Si no hay conexión durante la instalación, se intentará luego
            }
          })
        );
      })
      .then(() => self.skipWaiting())
  );
});

/**
 * Evento activate:
 * Elimina cachés de versiones anteriores al incrementar CACHE_NAME.
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

/**
 * Evento fetch:
 * - Navegación (index.html): estrategia Network-First para recibir cambios rápido
 *   y usar la copia guardada si se pierde la conexión.
 * - Archivos estáticos y CDNs: estrategia Stale-While-Revalidate para abrir
 *   al instante y refrescar la caché en segundo plano.
 */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (err) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Peticiones de documento HTML (recarga / apertura de la app)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches.match('./index.html').then((cached) => cached || caches.match('./'))
        )
    );
    return;
  }

  // Peticiones de íconos, scripts, fuentes y hojas de estilo
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((response) => {
          if (response && (response.ok || response.type === 'opaque')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});