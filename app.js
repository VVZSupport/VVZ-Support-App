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

let firebaseMessaging = null;
let firebaseAuth = null;
let firestore = null;

function showToast(message) {
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add("show");

  window.setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
}

function setStatus(message) {
  if (statusEl) {
    statusEl.textContent = message;
  }
}

// VOORKEUREN BEWAREN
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

// APPARAATTOKEN TONEN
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

  if (field) {
    field.value = token;
  }
}

// CLUBLOGO'S UIT DE EIGEN GITHUB-MAP
const TEAM_LOGOS = {
  "vvzwaagwesteinde": "./VVZ%20Logo.png",
  "zwaagwesteinde": "./VVZ%20Logo.png",

  "vvdrachten": "./IMG_7449.png",
  "drachten": "./IMG_7449.png",

  "vev67": "./IMG_7450.png",

  "vvoerterp": "./IMG_7451.png",
  "oerterp": "./IMG_7451.png",

  "vvont": "./IMG_7452.png",
  "ont": "./IMG_7452.png",

  "vvaduard2000": "./IMG_7453.png",
  "aduard2000": "./IMG_7453.png",

  "vvniekerk": "./IMG_7454.png",
  "niekerk": "./IMG_7454.png",

  "vvopende": "./IMG_7455.png",
  "opende": "./IMG_7455.png",

  "vvzuidhorn": "./IMG_7456.png",
  "zuidhorn": "./IMG_7456.png",

  "vvonr": "./IMG_7457.png",
  "onr": "./IMG_7457.png",

  "fcgrootegast": "./IMG_7458.png",
  "grootegast": "./IMG_7458.png",

  "bequickdokkum": "./IMG_7459.png",

  "vvnoordbergum": "./IMG_7460.png",
  "noordbergum": "./IMG_7460.png",

  "svoosterwolde": "./IMG_7461.png",
  "oosterwolde": "./IMG_7461.png"
};

function normalizeTeamName(name) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function getTeamLogo(name) {
  const normalized = normalizeTeamName(name);

  if (normalized.includes("zwaagwesteinde")) {
    return "./VVZ%20Logo.png";
  }

  return TEAM_LOGOS[normalized] || null;
}

function getTeamInitials(name) {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length > 1) {
    return words.slice(0, 2)
      .map(word => word[0])
      .join("")
      .toUpperCase();
  }

  return (words[0] || "?").slice(0, 3).toUpperCase();
}

// TWEE CLUBLOGO'S OP DE HOMEPAGE TONEN
function renderTeamMatchup(containerId, homeName, awayName, centerText) {
  const container = document.getElementById(containerId);

  if (!container) return;

  container.replaceChildren();

  if (!homeName && !awayName) {
    return;
  }

  const teams = [
    { name: homeName || "Thuisploeg" },
    { name: awayName || "Uitploeg" }
  ];

  teams.forEach((team, index) => {
    const side = document.createElement("div");
    side.className = "home-team-side";

    const logoPath = getTeamLogo(team.name);

    if (logoPath) {
      const image = document.createElement("img");

      image.className = "home-team-logo";
      image.src = logoPath;
      image.alt = "Logo " + team.name;
      image.loading = "lazy";

      image.addEventListener("error", () => {
        const placeholder = document.createElement("div");

        placeholder.className = "home-team-placeholder";
        placeholder.textContent = getTeamInitials(team.name);

        image.replaceWith(placeholder);
      }, { once: true });

      side.appendChild(image);
    } else {
      const placeholder = document.createElement("div");

      placeholder.className = "home-team-placeholder";
      placeholder.textContent = getTeamInitials(team.name);

      side.appendChild(placeholder);
    }

    const label = document.createElement("span");
    label.className = "home-team-name";
    label.textContent = team.name;

    side.appendChild(label);
    container.appendChild(side);

    if (index === 0) {
      const center = document.createElement("span");

      center.className = "home-team-center";
      center.textContent = centerText || "VS";

      container.appendChild(center);
    }
  });
}

// HOMEPAGELINKS CONTROLEREN
function setHomepageLink(id, url, fallback) {
  const link = document.getElementById(id);

  if (!link) return;

  try {
    const parsedUrl = new URL(url);

    if (parsedUrl.protocol !== "https:") {
      throw new Error("Ongeldige link");
    }

    link.href = parsedUrl.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  } catch (error) {
    link.href = fallback;
    link.removeAttribute("target");
    link.removeAttribute("rel");
  }
}

// DATUM EN TIJD NETJES WEERGEVEN
function formatMatchDate(dateValue) {
  if (!dateValue) return "";

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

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

// HOMEPAGEGEGEVENS OPHALEN UIT FIREBASE
async function loadHomepage() {
  if (!firestore) return;

  try {
    const snapshot = await getDoc(
      doc(firestore, "public", "homepage")
    );

    if (!snapshot.exists()) {
      console.warn("Er zijn nog geen homepagegegevens in Firebase.");
      return;
    }

    const data = snapshot.data();

    // EERSTVOLGENDE WEDSTRIJD
    const nextMatch = data.nextMatch;
    const matchTitle = document.getElementById("homeNextMatch");
    const matchDate = document.getElementById("homeNextMatchDate");

    if (matchTitle) {
      matchTitle.textContent =
        nextMatch?.name || "Er staat nog geen wedstrijd gepland.";
    }

    if (matchDate) {
      matchDate.textContent = nextMatch?.startDate
        ? formatMatchDate(nextMatch.startDate)
        : "";
    }

    renderTeamMatchup(
      "homeNextMatchLogos",
      nextMatch?.homeTeam,
      nextMatch?.awayTeam,
      "VS"
    );

    setHomepageLink(
      "homeNextMatchLink",
      nextMatch?.url,
      "#wedstrijden"
    );

    // LAATSTE UITSLAG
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

    renderTeamMatchup(
      "homeLatestResultLogos",
      result?.home,
      result?.away,
      result?.score || "VS"
    );

    setHomepageLink(
      "homeLatestResultLink",
      result?.url,
      "#wedstrijden"
    );

    // LAATSTE NIEUWSBERICHT
    const news = data.news;
    const newsTitle = document.getElementById("homeLatestNews");

    if (newsTitle) {
      newsTitle.textContent =
        news?.title || "Geen nieuwsbericht beschikbaar.";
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

// FIREBASE STARTEN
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

// APPARAATGEGEVENS OPSLAAN IN FIRESTORE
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

    setStatus(
      "Aanmelding gelukt, maar opslaan in de database is niet gelukt: " +
      error.message
    );
  }
}

// VOORKEUREN LADEN EN WIJZIGINGEN OPSLAAN
readPreferences();

categoryInputs.forEach(input => {
  input.addEventListener("change", savePreferences);
});

// PUSHMELDINGEN INSCHAKELEN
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

    setStatus(
      "Aanmelden is niet gelukt: " +
      (error?.message || "onbekende fout")
    );
  }
});

// LOKALE TESTMELDING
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

// NAAR MELDINGEN SCROLLEN
document.getElementById("notifyBtn")?.addEventListener("click", () => {
  document.getElementById("meldingen")?.scrollIntoView({
    behavior: "smooth"
  });
});

// SERVICE WORKER REGISTREREN
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .catch(error => {
        console.warn("Service worker registratie mislukt:", error);
      });
  });
}
