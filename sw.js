/* Handel klikken op meldingen af vóór het laden van Firebase Messaging. */
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.FCM_MSG?.notification?.click_action || "./", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});

/* Firebase Cloud Messaging voor VVZ Support. */
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js");
const CACHE = "vvz-support-v5";
const FILES = ["./", "./index.html", "./style.css", "./app.js", "./manifest.webmanifest"];

firebase.initializeApp({
  apiKey: "AIzaSyC_4JVD5kI9hyl18OLWcsPNdDKwDp3Mr00",
  authDomain: "vvz-support.firebaseapp.com",
  projectId: "vvz-support",
  storageBucket: "vvz-support.firebasestorage.app",
  messagingSenderId: "64817598943",
  appId: "1:64817598943:web:17f7064f000c8a8d0bb46a"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage(payload => {
  // Firebase toont standaard de notification-payload op de achtergrond.
  // Deze callback is beschikbaar voor latere, aangepaste afhandeling.
  console.log("[VVZ Support] Pushbericht ontvangen:", payload);
});

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request).then(cached => cached || fetch(event.request))
  );
});

