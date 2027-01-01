
/* =====================================================
   FIREBASE PUSHMELDINGEN
===================================================== */

importScripts(
  "https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js"
);

firebase.initializeApp({
  apiKey: "AIzaSyC_4JVD5kI9hyl18OLWcsPNdDKwDp3Mr00",
  authDomain: "vvz-support.firebaseapp.com",
  projectId: "vvz-support",
  storageBucket: "vvz-support.firebasestorage.app",
  messagingSenderId: "64817598943",
  appId: "1:64817598943:web:17f7064f000c8a8d0bb46a"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log(
    "Achtergrond-pushmelding ontvangen:",
    payload
  );

  const title =
    payload.notification?.title || "VVZ Support";

  const options = {
    body:
      payload.notification?.body ||
      "Er is een nieuw bericht.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: payload.data?.matchId
      ? `vvz-match-${payload.data.matchId}`
      : "vvz-support-notification",
    data: {
      url:
        payload.fcmOptions?.link ||
        "https://vvzsupport.github.io/VVZ-Support-App/"
    }
  };

  return self.registration.showNotification(
    title,
    options
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const targetUrl =
    event.notification.data?.url ||
    "https://vvzsupport.github.io/VVZ-Support-App/";

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(
          "https://vvzsupport.github.io/VVZ-Support-App/"
        )) {
          return client.focus();
        }
      }

      return clients.openWindow(targetUrl);
    })
  );
});

/* =====================================================
   BESTAANDE CACHE
===================================================== */

const CACHE = "vvz-support-v10";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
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
