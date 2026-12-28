
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";
import {
  getMessaging,
  getToken,
  onMessage
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging.js";
import {
  getAuth,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyC_4JVD5kI9hyl18OLWcsPNdDKwDp3Mr00",
  authDomain: "vvz-support.firebaseapp.com",
  projectId: "vvz-support",
  storageBucket: "vvz-support.firebasestorage.app",
  messagingSenderId: "64817598943",
  appId: "1:64817598943:web:17f7064f000c8a8d0bb46a"
};

const VAPID_KEY = "BFV5v1Laz1SaX3yGW5ZyL9l44FnMFPWtkxGI6CVNL65-OCFZ277nw-BmRA-O-J-dUGMj5ZrF0rSCX4FXKjRF7FA4";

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

function getPreferences() {
  const prefs = {};
  categoryInputs.forEach(input => {
    prefs[input.dataset.category] = input.checked;
  });
  return prefs;
}

function savePreferences() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(getPreferences()));
  } catch (error) {
    console.warn("Voorkeuren konden niet worden opgeslagen.", error);
  }

  saveDeviceData();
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

// Homepagegegevens ophalen uit Firebase
function setHomepageLink(id, url, fallback) {
  const link = document.getElementById(id);
  if (!link) return;

  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== "https:") throw new Error("Ongeldige link");

    link.href = parsedUrl.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  } catch (error) {
    link.href = fallback;
    link.removeAttribute("target");
    link.removeAttribute("rel");
  }
}

function formatMatchDate(dateValue) {
  if (!dateValue) return "";

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

async function loadHomepage() {
  if (!firestore) return;

  try {
    const snapshot = await getDoc(doc(firestore, "public", "homepage"));

    if (!snapshot.exists()) {
      console.warn("Er zijn nog geen homepagegegevens in Firebase.");
      return;
    }

    const data = snapshot.data();

    // Eerstvolgende wedstrijd
    const nextMatch = data.nextMatch;
    const matchTitle = document.getElementById("homeNextMatch");
    const matchDate = document.getElementById("homeNextMatchDate");

    if (matchTitle) {
      matchTitle.textContent = nextMatch?.name || "Er staat nog geen wedstrijd gepland.";
    }

    if (matchDate) {
      matchDate.textContent = nextMatch?.startDate
        ? formatMatchDate(nextMatch.startDate)
        : "";
    }

    setHomepageLink(
      "homeNextMatchLink",
      nextMatch?.url,
      "#wedstrijden"
    );

    // Laatste uitslag
    const result = data.latestResult;
    const resultTitle = document.getElementById("homeLatestResult");
    const resultScore = document.getElementById("homeLatestResultScore");

    if (resultTitle) {
      resultTitle.textContent = result
        ? `${result.home} - ${result.away}`
        : "Nog geen uitslag beschikbaar.";
    }

    if (resultScore) {
      resultScore.textContent = result?.score || "";
    }

    setHomepageLink(
      "homeLatestResultLink",
      result?.url,
      "#wedstrijden"
    );

    // Laatste nieuwsbericht
    const news = data.news;
    const newsTitle = document.getElementById("homeLatestNews");

    if (newsTitle) {
      newsTitle.textContent = news?.title || "Geen nieuwsbericht beschikbaar.";
    }

    setHomepageLink(
      "homeLatestNewsLink",
      news?.url,
      "https://www.vvzwaagwesteinde.nl/nieuws"
    );

    console.log("VVZ Support homepagegegevens geladen.");
  } catch (error) {
    console.error("Homepagegegevens laden mislukt:", error);
  }
}

let firebaseMessaging = null;
let firebaseAuth = null;
let firestore = null;

try {
  const app = initializeApp(firebaseConfig);
  firebaseMessaging = getMessaging(app);
  firebaseAuth = getAuth(app);
  firestore = getFirestore(app);

  onMessage(firebaseMessaging, payload => {
    const title = payload?.notification?.title || "VVZ Support";
    const body = payload?.notification?.body || "Er is een nieuw bericht.";
    showToast(`${title}: ${body}`);
  });

  loadHomepage();
} catch (error) {
  console.error("Firebase kon niet worden gestart:", error);
}

async function saveDeviceData() {
  if (!firebaseAuth?.currentUser || !firestore) return;

  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;

  try {
    await setDoc(
      doc(firestore, "devices", firebaseAuth.currentUser.uid),
      {
        token: token,
        categories: getPreferences(),
        updatedAt: serverTimestamp(),
        platform: "web"
      },
      { merge: true }
    );

    console.log("VVZ Support-apparaat opgeslagen in Firestore.");
  } catch (error) {
    console.error("Opslaan in Firestore mislukt:", error);
    setStatus("Aanmelding gelukt, maar opslaan in de database is niet gelukt: " + error.message);
  }
}

readPreferences();
categoryInputs.forEach(input => {
  input.addEventListener("change", savePreferences);
});

document.getElementById("enableNotifications")?.addEventListener("click", async () => {
  savePreferences();

  if (!firebaseMessaging || !firebaseAuth || !firestore) {
    setStatus("Firebase kon niet worden gestart. Controleer je internetverbinding.");
    return;
  }

  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    setStatus("Deze browser ondersteunt geen webpush. Voeg VVZ Support op je iPhone eerst toe aan het beginscherm.");
    return;
  }

  if (Notification.permission === "denied") {
    setStatus("Meldingen zijn eerder geblokkeerd. Sta meldingen toe via de instellingen van je telefoon.");
    return;
  }

  try {
    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();

    if (permission !== "granted") {
      setStatus("Je hebt geen toestemming gegeven voor meldingen.");
      return;
    }

    setStatus("Bezig met aanmelden bij Firebase...");

    const registration = await navigator.serviceWorker.register("./sw.js");
    await navigator.serviceWorker.ready;

    await signInAnonymously(firebaseAuth);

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
      setStatus("Firebase heeft geen apparaattoken afgegeven.");
      return;
    }

    localStorage.setItem(TOKEN_KEY, token);
    showTokenTools(token);

    await saveDeviceData();

    setStatus("Gelukt! Dit toestel is aangemeld en de registratie is opgeslagen in Firebase.");
    showToast("VVZ Support is aangemeld voor pushmeldingen.");

  } catch (error) {
    console.error("Aanmelden voor push is mislukt:", error);
    setStatus("Aanmelden is niet gelukt: " + (error?.message || "onbekende fout"));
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
