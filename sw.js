
const CACHE = "vvz-support-v8";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js?v=2",
  "./manifest.webmanifest",
  "./VVZ%20Logo.png",
  "./IMG_7449.png",
  "./IMG_7450.png",
  "./IMG_7451.png",
  "./IMG_7452.png",
  "./IMG_7453.png",
  "./IMG_7454.png",
  "./IMG_7455.png",
  "./IMG_7456.png",
  "./IMG_7457.png",
  "./IMG_7458.png",
  "./IMG_7459.png",
  "./IMG_7460.png",
  "./IMG_7461.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(FILES_TO_CACHE)
    )
  );

  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => name !== CACHE)
          .map((name) => caches.delete(name))
      )
    )
  );

  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => {
            cache.put(event.request, copy);
          });
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
