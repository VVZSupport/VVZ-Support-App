import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import {
  getMessaging,
  getToken,
  onMessage
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging.js";

const firebaseConfig = {
  apiKey: "AIzaSyC_4JVD5kI9hyl18OLWcsPNdDKwDp3Mr00",
  authDomain: "vvz-support.firebaseapp.com",
  projectId: "vvz-support",
  storageBucket: "vvz-support.firebasestorage.app",
  messagingSenderId: "64817598943",
  appId: "1:64817598943:web:17f7064f000c8a8d0bb46a"
};

const VAPID_KEY = "BFV5v1Laz1SaX3yGW5ZyL9l44FnMFPWtkxGI6CVNL65-OCFZ277nw-BmRAO-J-dUGMj5ZrF0rSCX4FXKjRF7FA4";

const toast = document.getElementById("toast");
const statusEl = document.getElementById("notificationStatus");
const categoryInputs = [...document.querySelectorAll("[data-category]")];
const STORAGE_KEY = "vvz-notification-categories";
const TOKEN_KEY = "vvz-fcm-registration-token";

function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2800);
}
function setStatus(message) {
  if (statusEl) statusEl.textContent = message;
}
function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && typeof saved === "object") {
      categoryInputs.forEach(input => {
        if (typeof saved[input.dataset.category] === "boolean") {
          input.checked = saved[input.dataset.category];
        }
      });
    }
  } catch (error) {
    console.warn("Voorkeuren konden niet worden gelezen.", error);
  }
}
function savePreferences() {
  const prefs = {};
  categoryInputs.forEach(input => prefs[input.dataset.category] = input.checked);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (error) {}
}
function showTokenTools(token) {
  let wrap = document.getElementById("fcmTokenTools");
  if (!wrap && statusEl) {
    wrap = document.createElement("div");
    wrap.id = "fcmTokenTools";
    wrap.style.cssText = "margin-top:12px;padding:12px;border:1px solid #ccc;border-radius:10px;overflow-wrap:anywhere";
    const label = document.createElement("p");
    label.textContent = "Apparaattoken voor een testmelding vanuit Firebase (houd deze privé):";
    label.style.cssText = "font-weight:600;margin:0 0 8px";
    const field = document.createElement("textarea");
    field.id = "fcmTokenValue";
    field.readOnly = true;
    field.rows = 4;
    field.style.cssText = "box-sizing:border-box;width:100%;font-size:12px";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary-button full-button";
    button.textContent = "Kopieer apparaattoken";
    button.addEventListener("click", async () => {
      const value = document.getElementById("fcmTokenValue").value;
      try {
        await navigator.clipboard.writeText(value);
        showToast("Apparaattoken gekopieerd.");
      } catch (error) {
        const field = document.getElementById("fcmTokenValue");
        field.focus();
        field.select();
        showToast("Selecteer en kopieer de token handmatig.");
      }
    });
    wrap.append(label, field, button);
    statusEl.insertAdjacentElement("afterend", wrap);
  }
  const field = document.getElementById("fcmTokenValue");
  if (field) field.value = token;
}

readPreferences();
categoryInputs.forEach(input => input.addEventListener("change", savePreferences));

let firebaseMessaging = null;
try {
  const app = initializeApp(firebaseConfig);
  firebaseMessaging = getMessaging(app);
  onMessage(firebaseMessaging, payload => {
    const title = payload?.notification?.title || "VVZ Support";
    const body = payload?.notification?.body || "Er is een nieuw bericht.";
    showToast(`${title}: ${body}`);
  });
} catch (error) {
  console.error("Firebase kon niet worden gestart:", error);
}

document.getElementById("enableNotifications")?.addEventListener("click", async () => {
  savePreferences();

  if (!firebaseMessaging) {
    setStatus("Firebase kon niet worden gestart. Controleer je internetverbinding en probeer opnieuw.");
    return;
  }
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    setStatus("Deze browser ondersteunt geen webpush. Op iPhone moet VVZ Support eerst aan het beginscherm zijn toegevoegd.");
    return;
  }
  if (Notification.permission === "denied") {
    setStatus("Meldingen zijn eerder geblokkeerd. Sta meldingen toe via de instellingen van je browser of telefoon.");
    return;
  }

  try {
    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();

    if (permission !== "granted") {
      setStatus("Je hebt geen toestemming gegeven. Je kunt dit later wijzigen via de instellingen van je telefoon.");
      return;
    }

    setStatus("Bezig met aanmelden bij Firebase...");
    const registration = await navigator.serviceWorker.register("./sw.js");
    await navigator.serviceWorker.ready;

    const applicationServerKey = Uint8Array.from(
  atob(
    VAPID_KEY
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(VAPID_KEY.length / 4) * 4, "=")
  ),
  c => c.charCodeAt(0)
);

if (
  applicationServerKey.length !== 65 ||
  applicationServerKey[0] !== 4
) {
  throw new Error("De VAPID-sleutel is geen geldige P-256-sleutel.");
}

const token = await getToken(firebaseMessaging, {
  vapidKey: VAPID_KEY,
  serviceWorkerRegistration: registration
});

    if (!token) {
      setStatus("Firebase heeft nog geen apparaattoken afgegeven. Controleer of meldingen op dit toestel zijn toegestaan.");
      return;
    }

    localStorage.setItem(TOKEN_KEY, token);
    showTokenTools(token);
    setStatus("Gelukt! Dit toestel is aangemeld voor Firebase-pushmeldingen. De token staat hieronder. Je kunt nu een testmelding versturen vanuit Firebase Console.");
    showToast("VVZ Support is aangemeld voor pushmeldingen.");
  } catch (error) {
    console.error("Aanmelden voor push is mislukt:", error);
    setStatus("Aanmelden is niet gelukt: " + (error?.message || "onbekende fout") + ". Controleer de Firebase Cloud Messaging-instellingen.");
  }
});

document.getElementById("testNotification")?.addEventListener("click", async () => {
  if (!("Notification" in window) || Notification.permission !== "granted") {
    showToast("Schakel eerst meldingen in op dit toestel.");
    return;
  }
  try {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification("VVZ Support", {
      body: "Dit is een lokale testmelding op dit toestel.",
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      tag: "vvz-test-notification"
    });
  } catch (error) {
    showToast("De testmelding kon niet worden getoond.");
  }
});

document.getElementById("notifyBtn")?.addEventListener("click", () => {
  document.getElementById("meldingen")?.scrollIntoView({ behavior: "smooth" });
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .catch(error => console.warn("Service worker registratie mislukt:", error));
  });
}
