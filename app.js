
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";

import {
  getMessaging,
  getToken,
  onMessage
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging.js";

import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
  collection,
  addDoc,
  onSnapshot,
  updateDoc,
  arrayUnion,
  increment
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

/* =====================================================
   CLUBLOGO'S
===================================================== */

const CLUB_LOGOS = [
  { name: "VV Zwaagwesteinde", aliases: ["zwaagwesteinde"], src: "./VVZ%20Logo.png" },
  { name: "VV Drachten", aliases: ["drachten"], src: "./IMG_7449.png" },
  { name: "VEV '67", aliases: ["vev 67"], src: "./IMG_7450.png" },
  { name: "VV Oerterp", aliases: ["oerterp"], src: "./IMG_7451.png" },
  { name: "VV ONT", aliases: ["ont"], src: "./IMG_7452.png" },
  { name: "VV Aduard 2000", aliases: ["aduard 2000"], src: "./IMG_7453.png" },
  { name: "VV Niekerk", aliases: ["niekerk"], src: "./IMG_7454.png" },
  { name: "VV Opende", aliases: ["opende"], src: "./IMG_7455.png" },
  { name: "VV Zuidhorn", aliases: ["zuidhorn"], src: "./IMG_7456.png" },
  { name: "VV ONR", aliases: ["onr"], src: "./IMG_7457.png" },
  { name: "FC Grootegast", aliases: ["grootegast"], src: "./IMG_7458.png" },
  { name: "Be Quick Dokkum", aliases: ["be quick dokkum", "bequick dokkum"], src: "./IMG_7459.png" },
  { name: "VV Noordbergum", aliases: ["noordbergum"], src: "./IMG_7460.png" },
  { name: "SV Oosterwolde", aliases: ["oosterwolde"], src: "./IMG_7461.png" }
];

function normalizeClubName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function findClubLogo(teamName) {
  const normalized = normalizeClubName(teamName);
  if (!normalized) return "";

  const words = normalized.split(" ");

  const club = CLUB_LOGOS.find(item =>
    item.aliases.some(alias => {
      const aliasWords = normalizeClubName(alias).split(" ");
      return aliasWords.every(word => words.includes(word));
    })
  );

  return club ? club.src : "";
}

function getInitials(teamName) {
  const words = String(teamName || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";

  if (words.length === 1) {
    return words[0].substring(0, 3).toUpperCase();
  }

  const meaningful = words.filter(word =>
    !["vv", "sv", "fc", "sc"].includes(word.toLowerCase())
  );

  if (meaningful.length >= 2) {
    return meaningful.slice(0, 2).map(word => word[0]).join("").toUpperCase();
  }

  return words[0].substring(0, 3).toUpperCase();
}

function createTeamSide(teamName) {
  const side = document.createElement("div");
  side.className = "home-team-side";

  const logoBox = document.createElement("div");
  logoBox.className = "home-team-logo-box";

  const logoUrl = findClubLogo(teamName);

  if (logoUrl) {
    const image = document.createElement("img");
    image.className = "home-team-logo";
    image.src = logoUrl;
    image.alt = `Logo ${teamName}`;
    image.loading = "eager";

    image.addEventListener("error", () => {
      const placeholder = document.createElement("span");
      placeholder.className = "home-team-placeholder";
      placeholder.textContent = getInitials(teamName);
      image.replaceWith(placeholder);
    });

    logoBox.appendChild(image);
  } else {
    const placeholder = document.createElement("span");
    placeholder.className = "home-team-placeholder";
    placeholder.textContent = getInitials(teamName);
    logoBox.appendChild(placeholder);
  }

  const name = document.createElement("span");
  name.className = "home-team-name";
  name.textContent = teamName || "Onbekende club";

  side.append(logoBox, name);
  return side;
}

function renderMatchup(containerId, homeName, awayName, centerText) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.replaceChildren();

  if (!homeName && !awayName) {
    container.hidden = true;
    return;
  }

  container.hidden = false;

  const homeSide = createTeamSide(homeName || "Thuisploeg");
  const awaySide = createTeamSide(awayName || "Uitploeg");

  const center = document.createElement("span");
  center.className = "home-team-center";
  center.textContent = centerText || "VS";

  container.append(homeSide, center, awaySide);
}

/* =====================================================
   ALGEMENE FUNCTIES
===================================================== */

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

/* =====================================================
   FIREBASE INITIALISEREN
===================================================== */

let firebaseMessaging = null;
let firebaseAuth = null;
let firestore = null;
let isAdmin = false;
let liveMatches = [];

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
  startLiveMatchListener();
} catch (error) {
  console.error("Firebase kon niet worden gestart:", error);
}

/* =====================================================
   HOMEPAGEGEGEVENS
===================================================== */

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

    if (nextMatch?.homeTeam || nextMatch?.awayTeam) {
      renderMatchup(
        "homeNextMatchLogos",
        nextMatch.homeTeam,
        nextMatch.awayTeam,
        "VS"
      );
    }

    setHomepageLink("homeNextMatchLink", nextMatch?.url, "#wedstrijden");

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

    if (result?.home || result?.away) {
      renderMatchup(
        "homeLatestResultLogos",
        result.home,
        result.away,
        result.score || "-"
      );
    }

    setHomepageLink("homeLatestResultLink", result?.url, "#wedstrijden");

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

/* =====================================================
   BEHEERDERSLOGIN EN ROLCONTROLE
===================================================== */

const loginForm = document.getElementById("adminLoginForm");
const loginPanel = document.getElementById("adminLoginPanel");
const adminPanel = document.getElementById("adminPanel");
const loginStatus = document.getElementById("adminLoginStatus");
const adminWelcome = document.getElementById("adminWelcome");

function setLoginStatus(message) {
  if (loginStatus) loginStatus.textContent = message;
}

function showAdminState(user) {
  if (loginPanel) loginPanel.hidden = isAdmin;
  if (adminPanel) adminPanel.hidden = !isAdmin;

  if (isAdmin && user) {
    if (adminWelcome) {
      adminWelcome.textContent = `Je bent ingelogd als ${user.email}.`;
    }

    setLoginStatus("");
    renderAdminMatchManagement();
  } else {
    const management = document.getElementById("adminMatchManagement");

    if (management) management.replaceChildren();
  }
}

if (loginForm) {
  loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!firebaseAuth) {
      setLoginStatus("Firebase is niet beschikbaar.");
      return;
    }

    const email = document.getElementById("adminEmail")?.value.trim();
    const password = document.getElementById("adminPassword")?.value;

    if (!email || !password) {
      setLoginStatus("Vul je e-mailadres en wachtwoord in.");
      return;
    }

    const button = document.getElementById("adminLoginButton");

    if (button) {
      button.disabled = true;
      button.textContent = "Bezig met inloggen...";
    }

    try {
      await signInWithEmailAndPassword(firebaseAuth, email, password);
      loginForm.reset();
    } catch (error) {
      console.error("Inloggen mislukt:", error);

      setLoginStatus(
        "Inloggen is niet gelukt. Controleer je e-mailadres en wachtwoord."
      );
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = "Inloggen";
      }
    }
  });
}

document.getElementById("adminLogoutButton")?.addEventListener("click", async () => {
  try {
    await signOut(firebaseAuth);
    isAdmin = false;
    showToast("Je bent uitgelogd.");
  } catch (error) {
    console.error("Uitloggen mislukt:", error);
    showToast("Uitloggen is niet gelukt.");
  }
});

/* =====================================================
   UITGEBREIDE CONTROLE BEHEERDERSRECHTEN
===================================================== */

let adminCheckVersion = 0;

if (firebaseAuth) {
  onAuthStateChanged(firebaseAuth, async user => {
    const currentCheck = ++adminCheckVersion;

    isAdmin = false;

    console.log("====================================");
    console.log("CONTROLE FIREBASE-BEHEERDERSACCOUNT");
    console.log("====================================");

    if (!user) {
      console.log("Er is geen gebruiker ingelogd.");

      showAdminState(null);
      setLoginStatus("Log in met je beheerdersaccount.");

      return;
    }

    console.log("Firebase UID:", user.uid);
    console.log("E-mailadres:", user.email);
    console.log("Is anoniem:", user.isAnonymous);
    console.log("Firebase-project:", firebaseConfig.projectId);

    if (user.isAnonymous) {
      console.warn("Dit is een anoniem account, geen beheerdersaccount.");

      setLoginStatus(
        "Je bent anoniem ingelogd. Log in met je beheerdersaccount."
      );

      showAdminState(user);
      return;
    }

    try {
      const adminRef = doc(firestore, "Admins", user.uid);
      const adminDoc = await getDoc(adminRef);

      // Controleer of dit nog steeds de meest recente login is.
      if (
        currentCheck !== adminCheckVersion ||
        firebaseAuth.currentUser?.uid !== user.uid
      ) {
        console.log("Oudere controle overgeslagen.");
        return;
      }

      console.log("Admin-document bestaat:", adminDoc.exists());

      if (!adminDoc.exists()) {
        console.error(
          "Geen beheerdersdocument gevonden voor UID:",
          user.uid
        );
setLoginStatus(
  "Geen beheerdersdocument gevonden. UID: " + user.uid +
  " | Project: " + firebaseConfig.projectId
);
        
        );

        showAdminState(user);
        return;
      }

      const adminData = adminDoc.data();
      const role = adminData.Role;

      console.log("Admin-documentgegevens:", adminData);
      console.log("Role-waarde:", role);
      console.log("Type Role:", typeof role);

      isAdmin = role === "Owner" || role === "Admin";

      if (isAdmin) {
        console.log("BEHEERDERSRECHTEN BEVESTIGD.");
        setLoginStatus("Beheerdersrechten bevestigd.");
      } else {
        console.error(
          "De gebruiker heeft geen geldige beheerdersrol.",
          role
        );

        setLoginStatus(
          "Geen beheerdersrechten gevonden. Controleer de Role-waarde in Firestore."
        );
      }

    } catch (error) {
      console.error(
        "FOUT BIJ CONTROLEREN BEHEERDERSRECHTEN:",
        error
      );

      console.error("Foutcode:", error.code);
      console.error("Foutmelding:", error.message);

      if (currentCheck === adminCheckVersion) {
        isAdmin = false;

        setLoginStatus(
          "Firebase-fout bij controleren beheerdersrechten: " +
          (error.code || error.message)
        );
      }
    }

    if (
      currentCheck === adminCheckVersion &&
      firebaseAuth.currentUser?.uid === user.uid
    ) {
      showAdminState(user);
    }
  });
}

/* =====================================================
   LIVE WEDSTRIJDEN - SUPPORTERS
===================================================== */

function createTextElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  element.textContent = text || "";

  return element;
}

function getStatusLabel(status) {
  const labels = {
    live: "LIVE",
    halftime: "RUST",
    secondhalf: "TWEEDE HELFT",
    finished: "AFGELOPEN"
  };

  return labels[status] || "WEDSTRIJD";
}

function getEventLabel(event) {
  const labels = {
    "goal-home": "⚽ Doelpunt thuisploeg",
    "goal-away": "⚽ Doelpunt uitploeg",
    yellow: "🟨 Gele kaart",
    red: "🟥 Rode kaart",
    substitution: "🔄 Wissel",
    text: "📢 Wedstrijdbericht",
    halftime: "⏸️ Rust",
    secondhalf: "▶️ Tweede helft",
    finished: "🏁 Einde wedstrijd"
  };

  return labels[event.type] || "Wedstrijdgebeurtenis";
}

function renderLiveMatches() {
  const container = document.getElementById("liveMatchesList");
  if (!container) return;

  container.replaceChildren();

  if (!liveMatches.length) {
    container.appendChild(
      createTextElement(
        "p",
        "muted",
        "Er zijn op dit moment nog geen live wedstrijdverslagen beschikbaar."
      )
    );
    return;
  }

  liveMatches.forEach(match => {
    const card = document.createElement("article");
    card.className = "live-match-card";

    const status = createTextElement(
      "span",
      "live-match-status",
      getStatusLabel(match.status)
    );

    const teams = document.createElement("div");
    teams.className = "live-match-score";

    teams.append(
      createTextElement("strong", "", match.homeTeam || "Thuisploeg"),
      createTextElement(
        "span",
        "live-score",
        `${match.homeScore || 0} - ${match.awayScore || 0}`
      ),
      createTextElement("strong", "", match.awayTeam || "Uitploeg")
    );

    const eventTitle = createTextElement("h3", "", "Wedstrijdverloop");
    const eventList = document.createElement("div");
    eventList.className = "live-event-list";

    const events = Array.isArray(match.events) ? [...match.events] : [];
    events.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (!events.length) {
      eventList.appendChild(
        createTextElement("p", "muted", "Er zijn nog geen gebeurtenissen geplaatst.")
      );
    } else {
      events.forEach(event => {
        const item = document.createElement("div");
        item.className = "live-event-item";

        const minute = event.minute ? `${event.minute}'` : "";

        item.append(
          createTextElement("strong", "live-event-minute", minute),
          createTextElement(
            "span",
            "live-event-description",
            `${getEventLabel(event)}${event.description ? " – " + event.description : ""}`
          )
        );

        eventList.appendChild(item);
      });
    }

    card.append(status, teams, eventTitle, eventList);
    container.appendChild(card);
  });
}

/* Live wijzigingen automatisch ophalen uit Firestore */
function startLiveMatchListener() {
  if (!firestore) return;

  onSnapshot(
    collection(firestore, "liveMatches"),
    snapshot => {
      liveMatches = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      liveMatches.sort((a, b) => {
        const aTime = a.updatedAt?.toMillis?.() || 0;
        const bTime = b.updatedAt?.toMillis?.() || 0;
        return bTime - aTime;
      });

      renderLiveMatches();

      if (isAdmin) renderAdminMatchManagement();
    },
    error => {
      console.error("Live wedstrijden ophalen mislukt:", error);

      const container = document.getElementById("liveMatchesList");

      if (container) {
        container.textContent = "De live wedstrijden konden niet worden geladen.";
      }
    }
  );
}

/* =====================================================
   BEHEERDERSCHERM - WEDSTRIJD AANMAKEN
===================================================== */

function renderAdminMatchManagement() {
  const container = document.getElementById("adminMatchManagement");

  if (!container || !isAdmin) return;

  container.replaceChildren();

  const heading = createTextElement("h3", "", "Nieuwe live wedstrijd");
  const form = document.createElement("form");
  form.id = "createLiveMatchForm";

  form.innerHTML = `
    <label for="liveHomeTeam">Thuisploeg</label>
    <input id="liveHomeTeam" type="text" required placeholder="Bijvoorbeeld VV Zwaagwesteinde">

    <label for="liveAwayTeam">Uitploeg</label>
    <input id="liveAwayTeam" type="text" required placeholder="Naam tegenstander">

    <label for="liveMatchDate">Wedstrijddatum en tijd</label>
    <input id="liveMatchDate" type="datetime-local">

    <button class="primary-button full-button" type="submit">
      Live wedstrijd aanmaken
    </button>
  `;

  const message = createTextElement(
    "p",
    "status-message",
    "Na het aanmaken kunnen supporters de wedstrijd hier volgen."
  );

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin || !firebaseAuth?.currentUser) {
      showToast("Je hebt geen beheerdersrechten.");
      return;
    }

    const homeTeam = document.getElementById("liveHomeTeam").value.trim();
    const awayTeam = document.getElementById("liveAwayTeam").value.trim();
    const matchDate = document.getElementById("liveMatchDate").value;

    if (!homeTeam || !awayTeam) {
      message.textContent = "Vul beide clubnamen in.";
      return;
    }

    const submitButton = form.querySelector("button");
    submitButton.disabled = true;
    submitButton.textContent = "Wedstrijd aanmaken...";

    try {
      await addDoc(collection(firestore, "liveMatches"), {
        homeTeam,
        awayTeam,
        matchDate: matchDate || "",
        homeScore: 0,
        awayScore: 0,
        status: "live",
        events: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      form.reset();
      message.textContent = "De live wedstrijd is aangemaakt.";
      showToast("Live wedstrijd aangemaakt.");
    } catch (error) {
      console.error("Wedstrijd aanmaken mislukt:", error);
      message.textContent = "Wedstrijd aanmaken is niet gelukt: " + error.message;
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Live wedstrijd aanmaken";
    }
  });

  container.append(heading, form, message);

  const activeHeading = createTextElement("h3", "", "Wedstrijden beheren");
  container.appendChild(activeHeading);

  if (!liveMatches.length) {
    container.appendChild(
      createTextElement("p", "muted", "Er zijn nog geen wedstrijden aangemaakt.")
    );
    return;
  }

  liveMatches.forEach(match => {
    container.appendChild(createAdminMatchCard(match));
  });
}

/* =====================================================
   BEHEERDERSCHERM - GEBEURTENISSEN TOEVOEGEN
===================================================== */

function createAdminMatchCard(match) {
  const card = document.createElement("div");
  card.className = "admin-match-card";

  const title = createTextElement(
    "h4",
    "",
    `${match.homeTeam} – ${match.awayTeam}`
  );

  const score = createTextElement(
    "p",
    "admin-match-score",
    `Stand: ${match.homeScore || 0} - ${match.awayScore || 0}`
  );

  const status = createTextElement(
    "p",
    "muted",
    `Status: ${getStatusLabel(match.status)}`
  );

  const form = document.createElement("form");
  form.className = "admin-event-form";

  form.innerHTML = `
    <label>Gebeurtenis</label>
    <select class="event-type">
      <option value="goal-home">Doelpunt thuisploeg</option>
      <option value="goal-away">Doelpunt uitploeg</option>
      <option value="yellow">Gele kaart</option>
      <option value="red">Rode kaart</option>
      <option value="substitution">Wissel</option>
      <option value="text">Wedstrijdbericht</option>
      <option value="halftime">Rust</option>
      <option value="secondhalf">Tweede helft</option>
      <option value="finished">Einde wedstrijd</option>
    </select>

    <label>Minuut</label>
    <input class="event-minute" type="text" placeholder="Bijvoorbeeld 23">

    <label>Toelichting (optioneel)</label>
    <input class="event-description" type="text" placeholder="Naam speler of toelichting">

    <button class="primary-button full-button" type="submit">
      Gebeurtenis plaatsen
    </button>
  `;

  const feedback = createTextElement("p", "status-message", "");

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin || !firebaseAuth?.currentUser) {
      feedback.textContent = "Je hebt geen beheerdersrechten.";
      return;
    }

    const type = form.querySelector(".event-type").value;
    const minute = form.querySelector(".event-minute").value.trim();
    const description = form.querySelector(".event-description").value.trim();

    const eventData = {
      type,
      minute,
      description,
      createdAt: Date.now()
    };

    const button = form.querySelector("button");
    button.disabled = true;
    button.textContent = "Bezig...";

    try {
      const changes = {
        events: arrayUnion(eventData),
        updatedAt: serverTimestamp()
      };

      if (type === "goal-home") {
        changes.homeScore = increment(1);
      }

      if (type === "goal-away") {
        changes.awayScore = increment(1);
      }

      if (type === "halftime") {
        changes.status = "halftime";
      }

      if (type === "secondhalf") {
        changes.status = "secondhalf";
      }

      if (type === "finished") {
        changes.status = "finished";
      }

      await updateDoc(
        doc(firestore, "liveMatches", match.id),
        changes
      );

      form.reset();
      feedback.textContent = "Gebeurtenis geplaatst.";
      showToast("Wedstrijd bijgewerkt.");
    } catch (error) {
      console.error("Gebeurtenis plaatsen mislukt:", error);
      feedback.textContent = "Opslaan mislukt: " + error.message;
    } finally {
      button.disabled = false;
      button.textContent = "Gebeurtenis plaatsen";
    }
  });

  card.append(title, score, status, form, feedback);

  return card;
}

/* =====================================================
   PUSHMELDINGEN
===================================================== */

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

async function saveDeviceData() {
  if (!firebaseAuth?.currentUser || !firestore) return;

  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;

  try {
    await setDoc(
      doc(firestore, "devices", firebaseAuth.currentUser.uid),
      {
        token,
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

    /*
      Alleen anoniem aanmelden als er nog geen gebruiker is.
      Zo blijft een ingelogde beheerder ingelogd.
    */
    if (!firebaseAuth.currentUser) {
      await signInAnonymously(firebaseAuth);
    }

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

/* =====================================================
   SERVICE WORKER
===================================================== */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .catch(error => console.warn("Service worker registratie mislukt:", error));
  });
}
