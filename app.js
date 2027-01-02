
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js";

import {
  getMessaging,
  getToken,
  onMessage,
  isSupported
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging.js";

import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  getIdToken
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
  deleteDoc,
  arrayUnion,
  increment
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

import {
  TEAMS,
  TEAM_GROUPS
} from "./teams.js";

/* =====================================================
   FIREBASE CONFIGURATIE
===================================================== */

const firebaseConfig = {
  apiKey: "AIzaSyC_4JVD5kI9hyl18OLWcsPNdDKwDp3Mr00",
  authDomain: "vvz-support.firebaseapp.com",
  projectId: "vvz-support",
  storageBucket: "vvz-support.firebasestorage.app",
  messagingSenderId: "64817598943",
  appId: "1:64817598943:web:17f7064f000c8a8d0bb46a"
};

const VAPID_KEY =
  "BJYhisAC1wqxw5U416OQEPUMvShyIbC3CzHBepTBATMlNcdPoPzeqODF7JJg8u7Vy-tyW2pbdaqftgsKxTU8HWM";

const STORAGE_KEY = "vvz-notification-categories";
const TOKEN_KEY = "vvz-fcm-registration-token";
const FOLLOWED_TEAMS_KEY = "vvz-followed-teams";

const APP_URL =
  "https://vvzsupport.github.io/VVZ-Support-App/";

const PUSH_WORKER_URL =
  "https://vvz-support-push.vvztv3686.workers.dev/";

/* =====================================================
   ALGEMENE VARIABELEN
===================================================== */

const toast = document.getElementById("toast");
const statusEl = document.getElementById("notificationStatus");

const categoryInputs = [
  ...document.querySelectorAll("[data-category]")
];

let firebaseApp = null;
let firebaseMessaging = null;
let firebaseAuth = null;
let firestore = null;

let isAdmin = false;
let liveMatches = [];
let adminCheckVersion = 0;
let anonymousSignInPromise = null;
let serviceWorkerRegistrationPromise = null;

let followedTeams = [];

/* =====================================================
   ALGEMENE FUNCTIES
===================================================== */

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

function createTextElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  element.textContent = text || "";

  return element;
}

function formatMatchDate(dateValue) {
  if (!dateValue) return "";

  let date;

  if (typeof dateValue?.toDate === "function") {
    date = dateValue.toDate();
  } else if (typeof dateValue?.seconds === "number") {
    date = new Date(dateValue.seconds * 1000);
  } else {
    date = new Date(dateValue);
  }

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

function getMatchTime(match) {
  const value = match.matchDate;

  if (!value) return 0;

  if (typeof value?.toDate === "function") {
    return value.toDate().getTime();
  }

  if (typeof value?.seconds === "number") {
    return value.seconds * 1000;
  }

  const parsed = new Date(value).getTime();

  return Number.isNaN(parsed) ? 0 : parsed;
}

/* =====================================================
   TEAMS - VOLGEN EN OPSLAAN
===================================================== */

function readFollowedTeams() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(FOLLOWED_TEAMS_KEY) || "[]"
    );

    return Array.isArray(saved)
      ? saved.filter(id => TEAMS.some(team => team.id === id))
      : [];

  } catch {
    return [];
  }
}

function saveFollowedTeamsLocally() {
  localStorage.setItem(
    FOLLOWED_TEAMS_KEY,
    JSON.stringify(followedTeams)
  );
}

async function loadFollowedTeams(user = firebaseAuth?.currentUser) {
  followedTeams = readFollowedTeams();

  if (user && firestore) {
    try {
      const snapshot = await getDoc(
        doc(firestore, "devices", user.uid)
      );

      if (snapshot.exists()) {
        const saved = snapshot.data().followedTeams;

        if (Array.isArray(saved)) {
          followedTeams = saved.filter(id =>
            TEAMS.some(team => team.id === id)
          );

          saveFollowedTeamsLocally();
        }
      }
    } catch (error) {
      console.warn(
        "Gevolgde teams konden niet uit Firebase worden geladen:",
        error
      );
    }
  }

  renderTeamRoute();
}

async function saveFollowedTeams() {
  saveFollowedTeamsLocally();

  const token = localStorage.getItem(TOKEN_KEY);

  if (token) {
    try {
      await ensureFirebaseUser();
      await saveDeviceData(token);
    } catch (error) {
      console.error(
        "Gevolgde teams opslaan in Firebase mislukt:",
        error
      );

      showToast(
        "Teamkeuze lokaal opgeslagen. Synchroniseren is niet gelukt."
      );
    }
  }

  renderTeamRoute();
}

async function toggleFollowTeam(teamId) {
  if (!TEAMS.some(team => team.id === teamId)) {
    return;
  }

  if (followedTeams.includes(teamId)) {
    followedTeams = followedTeams.filter(
      id => id !== teamId
    );

    showToast("Je volgt dit team niet meer.");

  } else {
    followedTeams = [...followedTeams, teamId];

    showToast("Team toegevoegd aan je gevolgde teams.");
  }

  await saveFollowedTeams();
}

/* =====================================================
   TEAMS - OVERZICHT
===================================================== */

function createTeamCard(team) {
  const card = document.createElement("article");
  card.className = "team-card";

  const name = createTextElement(
    "h3",
    "",
    team.name
  );

  const followed = followedTeams.includes(team.id);

  const status = createTextElement(
    "p",
    "muted",
    followed ? "★ Je volgt dit team" : "Bekijk de teampagina"
  );

  const openLink = document.createElement("a");
  openLink.className = "primary-button full-button";
  openLink.href = `#team/${team.id}`;
  openLink.textContent = "Bekijk team →";

  card.append(name, status, openLink);

  return card;
}

function renderTeamsOverview(container) {
  container.replaceChildren();

  TEAM_GROUPS.forEach(group => {
    const teamsInGroup = TEAMS.filter(
      team => team.group === group
    );

    const heading = createTextElement(
      "h3",
      "teams-group-heading",
      group
    );

    const grid = document.createElement("div");
    grid.className = "teams-grid";

    teamsInGroup.forEach(team => {
      grid.appendChild(createTeamCard(team));
    });

    container.append(heading, grid);
  });
}

/* =====================================================
   TEAMS - WEDSTRIJDEN PER TEAM
===================================================== */

function getTeamMatches(team) {
  return liveMatches.filter(
    match => match.teamId === team.id
  );
}

function createTeamMatchCard(match, type) {
  const card = document.createElement("article");
  card.className = "live-match-card";

  card.append(
    createTextElement(
      "span",
      "live-match-status",
      getStatusLabel(match.status)
    ),
    createTextElement(
      "h3",
      "",
      `${match.homeTeam || "Thuisploeg"} – ${match.awayTeam || "Uitploeg"}`
    )
  );

  if (type === "upcoming") {
    card.appendChild(
      createTextElement(
        "p",
        "muted",
        formatMatchDate(match.matchDate) || "Datum nog niet bekend."
      )
    );
  } else {
    card.appendChild(
      createTextElement(
        "p",
        "live-score",
        `${match.homeScore || 0} - ${match.awayScore || 0}`
      )
    );
  }

  if (type === "live") {
    const events = Array.isArray(match.events)
      ? [...match.events].sort(
          (a, b) =>
            Number(b.createdAt || 0) -
            Number(a.createdAt || 0)
        )
      : [];

    events.forEach(event => {
      card.appendChild(
        createTextElement(
          "p",
          "live-event-description",
          `${event.minute ? event.minute + "' – " : ""}${getEventLabel(event)}${event.description ? " – " + event.description : ""}`
        )
      );
    });
  }

  return card;
}

function createTeamMatchSection(
  title,
  matches,
  type,
  emptyMessage
) {
  const section = document.createElement("div");
  section.className = "team-match-section";

  section.appendChild(
    createTextElement("h3", "", title)
  );

  if (!matches.length) {
    section.appendChild(
      createTextElement("p", "muted", emptyMessage)
    );

    return section;
  }

  matches.forEach(match => {
    section.appendChild(
      createTeamMatchCard(match, type)
    );
  });

  return section;
}

function renderTeamDetail(container, team) {
  container.replaceChildren();

  const backLink = document.createElement("a");
  backLink.href = "#teams";
  backLink.className = "team-back-link";
  backLink.textContent = "← Terug naar alle teams";

  const heading = createTextElement(
    "h2",
    "",
    team.name
  );

  const group = createTextElement(
    "p",
    "muted",
    team.group
  );

  const isFollowed = followedTeams.includes(team.id);

  const followButton = createTextElement(
    "button",
    isFollowed
      ? "secondary-button full-button"
      : "primary-button full-button",
    isFollowed
      ? "★ Je volgt dit team – niet meer volgen"
      : "☆ Volg dit team"
  );

  followButton.type = "button";

  followButton.addEventListener("click", async () => {
    followButton.disabled = true;

    try {
      await toggleFollowTeam(team.id);
    } finally {
      followButton.disabled = false;
    }
  });

  const followInfo = createTextElement(
    "p",
    "muted",
    "Volg dit team om de teamkeuze op dit apparaat te bewaren. Als je pushmeldingen hebt ingeschakeld, kan dit apparaat teamgerichte meldingen ontvangen."
  );

  const teamMatches = getTeamMatches(team);

  const liveStatuses = [
    "live",
    "halftime",
    "secondhalf"
  ];

  const live = teamMatches.filter(match =>
    liveStatuses.includes(match.status)
  );

  const upcoming = teamMatches
    .filter(match => match.status === "scheduled")
    .sort((a, b) => getMatchTime(a) - getMatchTime(b));

  const results = teamMatches
    .filter(match => match.status === "finished")
    .sort((a, b) => getMatchTime(b) - getMatchTime(a));

  container.append(
    backLink,
    heading,
    group,
    followButton,
    followInfo,
    createTeamMatchSection(
      "Live wedstrijden",
      live,
      "live",
      "Er is momenteel geen live wedstrijd."
    ),
    createTeamMatchSection(
      "Komend programma",
      upcoming,
      "upcoming",
      "Er zijn nog geen wedstrijden ingepland voor dit team."
    ),
    createTeamMatchSection(
      "Uitslagen",
      results,
      "result",
      "Er zijn nog geen uitslagen voor dit team."
    )
  );
}

function renderTeamRoute() {
  const section = document.getElementById("teams");
  const overview = document.getElementById("teamsOverview");
  const detail = document.getElementById("teamDetail");

  if (!section || !overview || !detail) return;

  const route = window.location.hash;

  if (route === "#teams") {
    overview.hidden = false;
    detail.hidden = true;

    renderTeamsOverview(overview);
    return;
  }

  if (route.startsWith("#team/")) {
    const teamId = route.substring("#team/".length);
    const team = TEAMS.find(item => item.id === teamId);

    overview.hidden = true;
    detail.hidden = false;

    if (team) {
      renderTeamDetail(detail, team);
    } else {
      detail.replaceChildren(
        createTextElement(
          "p",
          "muted",
          "Dit team kon niet worden gevonden."
        )
      );
    }

    return;
  }

  overview.hidden = true;
  detail.hidden = true;
}

window.addEventListener("hashchange", renderTeamRoute);

/* =====================================================
   CLUBLOGO'S
===================================================== */

const CLUB_LOGOS = [
  {
    name: "VV Zwaagwesteinde",
    aliases: ["zwaagwesteinde"],
    src: "./VVZ%20Logo.png"
  },
  {
    name: "VV Drachten",
    aliases: ["drachten"],
    src: "./IMG_7449.png"
  },
  {
    name: "VEV '67",
    aliases: ["vev 67"],
    src: "./IMG_7450.png"
  },
  {
    name: "VV Oerterp",
    aliases: ["oerterp"],
    src: "./IMG_7451.png"
  },
  {
    name: "VV ONT",
    aliases: ["ont"],
    src: "./IMG_7452.png"
  },
  {
    name: "VV Aduard 2000",
    aliases: ["aduard 2000"],
    src: "./IMG_7453.png"
  },
  {
    name: "VV Niekerk",
    aliases: ["niekerk"],
    src: "./IMG_7454.png"
  },
  {
    name: "VV Opende",
    aliases: ["opende"],
    src: "./IMG_7455.png"
  },
  {
    name: "VV Zuidhorn",
    aliases: ["zuidhorn"],
    src: "./IMG_7456.png"
  },
  {
    name: "VV ONR",
    aliases: ["onr"],
    src: "./IMG_7457.png"
  },
  {
    name: "FC Grootegast",
    aliases: ["grootegast"],
    src: "./IMG_7458.png"
  },
  {
    name: "Be Quick Dokkum",
    aliases: ["be quick dokkum", "bequick dokkum"],
    src: "./IMG_7459.png"
  },
  {
    name: "VV Noordbergum",
    aliases: ["noordbergum"],
    src: "./IMG_7460.png"
  },
  {
    name: "SV Oosterwolde",
    aliases: ["oosterwolde"],
    src: "./IMG_7461.png"
  }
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
      const aliasWords =
        normalizeClubName(alias).split(" ");

      return aliasWords.every(word =>
        words.includes(word)
      );
    })
  );

  return club ? club.src : "";
}

function getInitials(teamName) {
  const words = String(teamName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!words.length) return "?";

  const meaningful = words.filter(word =>
    !["vv", "sv", "fc", "sc"].includes(
      word.toLowerCase()
    )
  );

  if (meaningful.length >= 2) {
    return meaningful
      .slice(0, 2)
      .map(word => word[0])
      .join("")
      .toUpperCase();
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
      const placeholder = createTextElement(
        "span",
        "home-team-placeholder",
        getInitials(teamName)
      );

      image.replaceWith(placeholder);
    });

    logoBox.appendChild(image);

  } else {
    logoBox.appendChild(
      createTextElement(
        "span",
        "home-team-placeholder",
        getInitials(teamName)
      )
    );
  }

  const name = createTextElement(
    "span",
    "home-team-name",
    teamName || "Onbekende club"
  );

  side.append(logoBox, name);

  return side;
}

function renderMatchup(
  containerId,
  homeName,
  awayName,
  centerText
) {
  const container =
    document.getElementById(containerId);

  if (!container) return;

  container.replaceChildren();

  if (!homeName && !awayName) {
    container.hidden = true;
    return;
  }

  container.hidden = false;

  container.append(
    createTeamSide(homeName || "Thuisploeg"),
    createTextElement(
      "span",
      "home-team-center",
      centerText || "VS"
    ),
    createTeamSide(awayName || "Uitploeg")
  );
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

  } catch {
    link.href = fallback;
    link.removeAttribute("target");
    link.removeAttribute("rel");
  }
}

async function loadHomepage() {
  if (!firestore) return;

  try {
    const snapshot = await getDoc(
      doc(firestore, "public", "homepage")
    );

    if (!snapshot.exists()) {
      const nextMatch =
        document.getElementById("homeNextMatch");

      const latestResult =
        document.getElementById("homeLatestResult");

      const latestNews =
        document.getElementById("homeLatestNews");

      if (nextMatch) {
        nextMatch.textContent =
          "Er staat nog geen wedstrijd gepland.";
      }

      if (latestResult) {
        latestResult.textContent =
          "Nog geen uitslag beschikbaar.";
      }

      if (latestNews) {
        latestNews.textContent =
          "Geen nieuwsbericht beschikbaar.";
      }

      return;
    }

    const data = snapshot.data();
    const nextMatch = data.nextMatch || {};

    const matchTitle =
      document.getElementById("homeNextMatch");

    const matchDate =
      document.getElementById("homeNextMatchDate");

    if (matchTitle) {
      matchTitle.textContent =
        nextMatch.name ||
        "Er staat nog geen wedstrijd gepland.";
    }

    if (matchDate) {
      matchDate.textContent =
        formatMatchDate(nextMatch.startDate);
    }

    renderMatchup(
      "homeNextMatchLogos",
      nextMatch.homeTeam,
      nextMatch.awayTeam,
      "VS"
    );

    setHomepageLink(
      "homeNextMatchLink",
      nextMatch.url,
      "#wedstrijden"
    );

    const result = data.latestResult || {};

    const resultTitle =
      document.getElementById("homeLatestResult");

    const resultScore =
      document.getElementById("homeLatestResultScore");

    if (resultTitle) {
      resultTitle.textContent =
        result.home && result.away
          ? `${result.home} - ${result.away}`
          : "Nog geen uitslag beschikbaar.";
    }

    if (resultScore) {
      resultScore.textContent = result.score || "";
    }

    renderMatchup(
      "homeLatestResultLogos",
      result.home,
      result.away,
      result.score || "-"
    );

    setHomepageLink(
      "homeLatestResultLink",
      result.url,
      "#wedstrijden"
    );

    const news = data.news || {};

    const newsTitle =
      document.getElementById("homeLatestNews");

    if (newsTitle) {
      newsTitle.textContent =
        news.title || "Geen nieuwsbericht beschikbaar.";
    }

    setHomepageLink(
      "homeLatestNewsLink",
      news.url,
      "https://www.vvzwaagwesteinde.nl/nieuws"
    );

    console.log("VVZ Support homepagegegevens geladen.");

  } catch (error) {
    console.error(
      "Homepagegegevens laden mislukt:",
      error
    );

    const nextMatch =
      document.getElementById("homeNextMatch");

    const latestResult =
      document.getElementById("homeLatestResult");

    const latestNews =
      document.getElementById("homeLatestNews");

    if (nextMatch) {
      nextMatch.textContent =
        "Wedstrijdgegevens konden niet worden geladen.";
    }

    if (latestResult) {
      latestResult.textContent =
        "Uitslag kon niet worden geladen.";
    }

    if (latestNews) {
      latestNews.textContent =
        "Nieuws kon niet worden geladen.";
    }
  }
}

/* =====================================================
   BEHEERDERSLOGIN
===================================================== */

const loginForm =
  document.getElementById("adminLoginForm");

const loginPanel =
  document.getElementById("adminLoginPanel");

const adminPanel =
  document.getElementById("adminPanel");

const loginStatus =
  document.getElementById("adminLoginStatus");

const adminWelcome =
  document.getElementById("adminWelcome");

function setLoginStatus(message) {
  if (loginStatus) {
    loginStatus.textContent = message;
  }

  let diagnostic =
    document.getElementById("adminDiagnostic");

  if (!diagnostic && loginStatus) {
    diagnostic = document.createElement("pre");
    diagnostic.id = "adminDiagnostic";

    diagnostic.style.cssText = `
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      padding: 12px;
      margin-top: 12px;
      border: 1px solid #999;
      border-radius: 10px;
      font-size: 13px;
      background: #f5f5f5;
      color: #222;
    `;

    loginStatus.insertAdjacentElement(
      "afterend",
      diagnostic
    );
  }

  if (diagnostic) {
    diagnostic.textContent = message;
  }
}

function showAdminState(user) {
  if (loginPanel) {
    loginPanel.hidden = isAdmin;
  }

  if (adminPanel) {
    adminPanel.hidden = !isAdmin;
  }

  if (isAdmin && user) {
    if (adminWelcome) {
      adminWelcome.textContent =
        `Je bent ingelogd als ${user.email || "beheerder"}.`;
    }

    renderAdminMatchManagement();

  } else {
    const management =
      document.getElementById("adminMatchManagement");

    if (management) {
      management.replaceChildren();
    }
  }
}

if (loginForm) {
  loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!firebaseAuth) {
      setLoginStatus("Firebase is niet beschikbaar.");
      return;
    }

    const email =
      document.getElementById("adminEmail")?.value.trim();

    const password =
      document.getElementById("adminPassword")?.value;

    if (!email || !password) {
      setLoginStatus(
        "Vul je e-mailadres en wachtwoord in."
      );
      return;
    }

    const button =
      document.getElementById("adminLoginButton");

    if (button) {
      button.disabled = true;
      button.textContent = "Bezig met inloggen...";
    }

    setLoginStatus(
      "Verbinding maken met Firebase..."
    );

    const loginWatchdog = window.setTimeout(() => {
      setLoginStatus(
        "Firebase reageert niet binnen 15 seconden. Controleer je internetverbinding."
      );
    }, 15000);

    try {
      await signInWithEmailAndPassword(
        firebaseAuth,
        email,
        password
      );

      loginForm.reset();

      setLoginStatus(
        "Inloggen gelukt. Beheerdersrechten worden gecontroleerd..."
      );

    } catch (error) {
      console.error("Inloggen mislukt:", error);

      const messages = {
        "auth/invalid-credential":
          "E-mailadres of wachtwoord is niet juist.",
        "auth/user-not-found":
          "Dit beheerdersaccount bestaat niet.",
        "auth/wrong-password":
          "Het wachtwoord is niet juist.",
        "auth/invalid-email":
          "Het e-mailadres is ongeldig.",
        "auth/too-many-requests":
          "Te veel pogingen. Probeer het later opnieuw.",
        "auth/network-request-failed":
          "Geen verbinding met Firebase. Controleer je internet.",
        "auth/unauthorized-domain":
          "Dit domein is niet toegestaan in Firebase Authentication."
      };

      setLoginStatus(
        messages[error.code] ||
        `Inloggen mislukt: ${error.code || error.message}`
      );

    } finally {
      window.clearTimeout(loginWatchdog);

      if (button) {
        button.disabled = false;
        button.textContent = "Inloggen";
      }
    }
  });
}

/* =====================================================
   UITLOGGEN
===================================================== */

document
  .getElementById("adminLogoutButton")
  ?.addEventListener("click", async () => {
    if (!firebaseAuth) return;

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
   LIVE WEDSTRIJDEN - SUPPORTERS
===================================================== */

function getStatusLabel(status) {
  const labels = {
    scheduled: "GEPLAND",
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
    started: "▶️ Wedstrijd begonnen",
    halftime: "⏸️ Rust",
    secondhalf: "▶️ Tweede helft",
    finished: "🏁 Einde wedstrijd"
  };

  return labels[event.type] || "Wedstrijdgebeurtenis";
}

function renderLiveMatches() {
  const container =
    document.getElementById("liveMatchesList");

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

    const homeTeam = createTeamSide(
      match.homeTeam || "Thuisploeg"
    );

    const score = createTextElement(
      "span",
      "live-score",
      `${match.homeScore || 0} - ${match.awayScore || 0}`
    );

    const awayTeam = createTeamSide(
      match.awayTeam || "Uitploeg"
    );

    teams.append(homeTeam, score, awayTeam);

    const eventTitle = createTextElement(
      "h3",
      "",
      "Wedstrijdverloop"
    );

    const eventList = document.createElement("div");
    eventList.className = "live-event-list";

    const events = Array.isArray(match.events)
      ? [...match.events]
      : [];

    events.sort(
      (a, b) =>
        Number(b.createdAt || 0) -
        Number(a.createdAt || 0)
    );

    if (!events.length) {
      eventList.appendChild(
        createTextElement(
          "p",
          "muted",
          "Er zijn nog geen gebeurtenissen geplaatst."
        )
      );

    } else {
      events.forEach(event => {
        const item = document.createElement("div");
        item.className = "live-event-item";

        const minute = event.minute
          ? `${event.minute}'`
          : "";

        item.append(
          createTextElement(
            "strong",
            "live-event-minute",
            minute
          ),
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

/* =====================================================
   LIVE WEDSTRIJDEN - FIRESTORE LISTENER
===================================================== */

function startLiveMatchListener() {
  if (!firestore) {
    console.warn(
      "Livewedstrijdlistener niet gestart: Firestore ontbreekt."
    );
    return;
  }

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
      renderTeamRoute();

      if (isAdmin) {
        renderAdminMatchManagement();
      }

      console.log(
        "Live wedstrijden ontvangen:",
        liveMatches.length
      );
    },

    error => {
      console.error(
        "Live wedstrijden ophalen mislukt:",
        error
      );

      const container =
        document.getElementById("liveMatchesList");

      if (container) {
        container.textContent =
          "De live wedstrijden konden niet worden geladen.";
      }
    }
  );
}

/* =====================================================
   AUTOMATISCHE PUSHMELDING
===================================================== */

function createAutomaticPushMessage(
  match,
  eventData,
  homeScore,
  awayScore
) {
  const home = match.homeTeam || "Thuisploeg";
  const away = match.awayTeam || "Uitploeg";
  const score = `${homeScore} - ${awayScore}`;

  const minute = eventData.minute
    ? ` (${eventData.minute}')`
    : "";

  const description = eventData.description
    ? ` ${eventData.description}`
    : "";

  switch (eventData.type) {
    case "started":
      return `▶️ De wedstrijd ${home} - ${away} is begonnen!`;

    case "goal-home":
      return `⚽ DOELPUNT ${home}!${minute} Stand: ${score}.${description}`;

    case "goal-away":
      return `⚽ Doelpunt ${away}.${minute} Stand: ${score}.${description}`;

    case "yellow":
      return `🟨 Gele kaart.${minute}${description} Stand: ${score}`;

    case "red":
      return `🟥 Rode kaart.${minute}${description} Stand: ${score}`;

    case "substitution":
      return `🔄 Wissel.${minute}${description} Stand: ${score}`;

    case "text":
      return `📢 ${eventData.description || "Nieuw wedstrijdbericht"} Stand: ${score}`;

    case "halftime":
      return `⏸️ Rust! Tussenstand ${home} - ${away}: ${score}`;

    case "secondhalf":
      return `▶️ De tweede helft is begonnen! Stand: ${score}`;

    case "finished":
      return `🏁 Einde wedstrijd! Eindstand ${home} - ${away}: ${score}`;

    default:
      return "";
  }
}

async function sendAutomaticPush(match, message) {
  if (!isAdmin || !firebaseAuth?.currentUser) {
    throw new Error(
      "Je moet als beheerder ingelogd zijn om een pushmelding te versturen."
    );
  }

  if (!match.teamId) {
    throw new Error(
      "Deze wedstrijd is niet aan een team gekoppeld. Pas eerst de wedstrijd aan."
    );
  }

  const idToken = await getIdToken(
    firebaseAuth.currentUser,
    true
  );

  const resultResponse = await fetch(
    PUSH_WORKER_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${idToken}`
      },
      body: JSON.stringify({
        matchId: match.id,
        message
      })
    }
  );

  let result;

  try {
    result = await resultResponse.json();
  } catch {
    throw new Error(
      `Pushdienst gaf geen geldig antwoord (HTTP ${resultResponse.status}).`
    );
  }

  if (!resultResponse.ok || result.success === false) {
    throw new Error(
      result.details ||
      result.error ||
      `Push versturen mislukt (HTTP ${resultResponse.status}).`
    );
  }

  return result.sentCount ?? result.sent ?? 0;
}

/* =====================================================
   BEHEERDERSCHERM - NIEUWE WEDSTRIJD
===================================================== */

function renderAdminMatchManagement() {
  const container =
    document.getElementById("adminMatchManagement");

  if (!container || !isAdmin) return;

  container.replaceChildren();

  const heading = createTextElement(
    "h3",
    "",
    "Nieuwe wedstrijd plannen"
  );

  const form = document.createElement("form");
  form.id = "createLiveMatchForm";

  const teamOptions = TEAM_GROUPS.map(group => {
    const options = TEAMS
      .filter(team => team.group === group)
      .map(team =>
        `<option value="${team.id}">${team.name}</option>`
      )
      .join("");

    return `<optgroup label="${group}">${options}</optgroup>`;
  }).join("");

  form.innerHTML = `
    <label for="liveTeamId">Selecteer het team</label>
    <select id="liveTeamId" required>
      <option value="">Kies een team</option>
      ${teamOptions}
    </select>

    <label for="liveHomeTeam">Thuisploeg</label>
    <input id="liveHomeTeam" type="text" required
      placeholder="Bijvoorbeeld VV Zwaagwesteinde">

    <label for="liveAwayTeam">Uitploeg</label>
    <input id="liveAwayTeam" type="text" required
      placeholder="Naam tegenstander">

    <label for="liveMatchDate">Wedstrijddatum en tijd</label>
    <input id="liveMatchDate" type="datetime-local">

    <button class="primary-button full-button" type="submit">
      Wedstrijd plannen
    </button>
  `;

  const message = createTextElement(
    "p",
    "status-message",
    "Selecteer het team waarvoor je de wedstrijd aanmaakt."
  );

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin || !firebaseAuth?.currentUser) {
      showToast("Je hebt geen beheerdersrechten.");
      return;
    }

    const selectedTeamId =
      document.getElementById("liveTeamId").value;

    const selectedTeam = TEAMS.find(
      team => team.id === selectedTeamId
    );

    const homeTeam =
      document.getElementById("liveHomeTeam").value.trim();

    const awayTeam =
      document.getElementById("liveAwayTeam").value.trim();

    const matchDate =
      document.getElementById("liveMatchDate").value;

    if (!selectedTeam || !homeTeam || !awayTeam) {
      message.textContent =
        "Kies een team en vul beide clubnamen in.";
      return;
    }

    const button = form.querySelector("button");
    button.disabled = true;
    button.textContent = "Wedstrijd plannen...";

    try {
      await addDoc(
        collection(firestore, "liveMatches"),
        {
          teamId: selectedTeam.id,
          teamName: selectedTeam.name,
          homeTeam,
          awayTeam,
          matchDate: matchDate || "",
          homeScore: 0,
          awayScore: 0,
          status: "scheduled",
          events: [],
          pushStatus: "not-sent",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }
      );

      form.reset();

      message.textContent =
        `Wedstrijd ingepland voor ${selectedTeam.name}.`;

      showToast("Wedstrijd ingepland.");

    } catch (error) {
      console.error(
        "Wedstrijd plannen mislukt:",
        error
      );

      message.textContent =
        "Wedstrijd plannen is niet gelukt: " + error.message;

    } finally {
      button.disabled = false;
      button.textContent = "Wedstrijd plannen";
    }
  });

  container.append(
    heading,
    form,
    message,
    createTextElement("h3", "", "Wedstrijden beheren")
  );

  if (!liveMatches.length) {
    container.appendChild(
      createTextElement(
        "p",
        "muted",
        "Er zijn nog geen wedstrijden aangemaakt."
      )
    );

    return;
  }

  liveMatches.forEach(match => {
    container.appendChild(createAdminMatchCard(match));
  });
}

/* =====================================================
   BEHEERDERSCHERM - WEDSTRIJDEN BEHEREN
===================================================== */

function createAdminMatchCard(match) {
  const card = document.createElement("div");
  card.className = "admin-match-card";

  const title = createTextElement(
    "h4",
    "",
    `${match.homeTeam} – ${match.awayTeam}`
  );

  const teamLabel = createTextElement(
    "p",
    "muted",
    match.teamName
      ? `Team: ${match.teamName}`
      : "Let op: deze wedstrijd heeft nog geen team."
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

  const actions = document.createElement("div");
  actions.className = "admin-match-actions";

  /* WEDSTRIJD BEGINNEN */

  if (match.status === "scheduled") {
    const startButton = createTextElement(
      "button",
      "primary-button full-button",
      "▶ Begin wedstrijd"
    );

    startButton.type = "button";

    startButton.addEventListener("click", async () => {
      if (!isAdmin || !firebaseAuth?.currentUser) {
        showToast("Je hebt geen beheerdersrechten.");
        return;
      }

      if (!match.teamId) {
        showToast(
          "Deze wedstrijd heeft nog geen team. Maak hem opnieuw aan met een teamkeuze."
        );
        return;
      }

      const confirmed = window.confirm(
        `Wil je de wedstrijd ${match.homeTeam} – ${match.awayTeam} beginnen?`
      );

      if (!confirmed) return;

      startButton.disabled = true;
      startButton.textContent = "Wedstrijd starten...";

      const eventData = {
        type: "started",
        minute: "",
        description: "De wedstrijd is begonnen.",
        createdAt: Date.now()
      };

      try {
        await updateDoc(
          doc(firestore, "liveMatches", match.id),
          {
            status: "live",
            events: arrayUnion(eventData),
            updatedAt: serverTimestamp()
          }
        );

        showToast("De wedstrijd is begonnen.");

        try {
          const sent = await sendAutomaticPush(
            match,
            createAutomaticPushMessage(
              match,
              eventData,
              match.homeScore || 0,
              match.awayScore || 0
            )
          );

          console.log(
            "Startmelding verstuurd naar apparaten:",
            sent
          );

        } catch (pushError) {
          console.error(
            "Automatische startmelding mislukt:",
            pushError
          );

          showToast(
            "Wedstrijd gestart, maar pushmelding is niet verstuurd."
          );
        }

      } catch (error) {
        console.error(error);

        showToast("Wedstrijd starten is niet gelukt.");

        startButton.disabled = false;
        startButton.textContent = "▶ Begin wedstrijd";
      }
    });

    actions.appendChild(startButton);
  }

  /* HANDMATIGE PUSHMELDING */

  const pushButton = createTextElement(
    "button",
    "secondary-button full-button",
    "Stuur pushmelding"
  );

  pushButton.type = "button";

  pushButton.addEventListener("click", async () => {
    if (!isAdmin || !firebaseAuth?.currentUser) {
      showToast("Je hebt geen beheerdersrechten.");
      return;
    }

    if (!match.teamId) {
      showToast(
        "Deze wedstrijd is nog niet aan een team gekoppeld."
      );
      return;
    }

    const defaultMessage =
      `Bericht over de wedstrijd ${match.homeTeam} - ${match.awayTeam}.`;

    const message = window.prompt(
      `Welk bericht wil je versturen naar de volgers van ${match.teamName || "dit team"}?`,
      defaultMessage
    );

    if (message === null) return;

    if (!message.trim()) {
      showToast("Vul eerst een bericht in.");
      return;
    }

    const confirmed = window.confirm(
      `Deze pushmelding wordt alleen verstuurd naar apparaten die ${match.teamName || "dit team"} volgen en pushmeldingen hebben ingeschakeld.\n\n${message.trim()}\n\nWil je de melding versturen?`
    );

    if (!confirmed) return;

    pushButton.disabled = true;
    pushButton.textContent = "Pushmelding versturen...";

    try {
      const sentCount = await sendAutomaticPush(
        match,
        message.trim()
      );

      pushButton.textContent = "Pushmelding verzonden";

      showToast(
        `Pushmelding geaccepteerd door Firebase voor ${sentCount} apparaten.`
      );

    } catch (error) {
      console.error(
        "Pushmelding versturen mislukt:",
        error
      );

      pushButton.disabled = false;
      pushButton.textContent = "Opnieuw proberen";

      window.alert(
        "Pushmelding versturen mislukt:\n\n" +
        (error.message || "Onbekende fout")
      );
    }
  });

  actions.appendChild(pushButton);

  /* WEDSTRIJD VERWIJDEREN */

  const deleteButton = createTextElement(
    "button",
    "secondary-button full-button",
    "Verwijder wedstrijd"
  );

  deleteButton.type = "button";

  deleteButton.addEventListener("click", async () => {
    if (!isAdmin || !firebaseAuth?.currentUser) {
      showToast("Je hebt geen beheerdersrechten.");
      return;
    }

    const confirmed = window.confirm(
      `Weet je zeker dat je deze wedstrijd wilt verwijderen?\n\n${match.homeTeam} – ${match.awayTeam}\n\nDit kan niet ongedaan worden gemaakt.`
    );

    if (!confirmed) return;

    deleteButton.disabled = true;
    deleteButton.textContent = "Verwijderen...";

    try {
      await deleteDoc(
        doc(firestore, "liveMatches", match.id)
      );

      showToast("Wedstrijd verwijderd.");

    } catch (error) {
      console.error(
        "Wedstrijd verwijderen mislukt:",
        error
      );

      showToast("Wedstrijd verwijderen is niet gelukt.");

      deleteButton.disabled = false;
      deleteButton.textContent = "Verwijder wedstrijd";
    }
  });

  actions.appendChild(deleteButton);

  /* GEBEURTENISSENFORMULIER */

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
    <input class="event-minute" type="text"
      placeholder="Bijvoorbeeld 23">

    <label>Toelichting (optioneel)</label>
    <input class="event-description" type="text"
      placeholder="Naam speler of toelichting">

    <button class="primary-button full-button" type="submit">
      Gebeurtenis plaatsen
    </button>
  `;

  const feedback = createTextElement(
    "p",
    "status-message",
    ""
  );

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin || !firebaseAuth?.currentUser) {
      feedback.textContent =
        "Je hebt geen beheerdersrechten.";
      return;
    }

    if (!match.teamId) {
      feedback.textContent =
        "Deze wedstrijd heeft nog geen team. Maak een nieuwe wedstrijd aan met een teamkeuze.";
      return;
    }

    const type =
      form.querySelector(".event-type").value;

    const minute =
      form.querySelector(".event-minute").value.trim();

    const description =
      form.querySelector(".event-description").value.trim();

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
      const currentHomeScore =
        Number(match.homeScore || 0);

      const currentAwayScore =
        Number(match.awayScore || 0);

      const nextHomeScore =
        currentHomeScore + (type === "goal-home" ? 1 : 0);

      const nextAwayScore =
        currentAwayScore + (type === "goal-away" ? 1 : 0);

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

      const pushMessage =
        createAutomaticPushMessage(
          match,
          eventData,
          nextHomeScore,
          nextAwayScore
        );

      if (pushMessage) {
        try {
          const sent = await sendAutomaticPush(
            match,
            pushMessage
          );

          console.log(
            "Automatische push verstuurd:",
            type,
            "Apparaten:",
            sent
          );

        } catch (pushError) {
          console.error(
            "Automatische pushmelding mislukt:",
            pushError
          );

          feedback.textContent =
            "Gebeurtenis opgeslagen, maar pushmelding versturen is mislukt: " +
            pushError.message;

          showToast(
            "Wedstrijd bijgewerkt, pushmelding niet verstuurd."
          );
        }
      }

    } catch (error) {
      console.error(
        "Gebeurtenis plaatsen mislukt:",
        error
      );

      feedback.textContent =
        "Opslaan mislukt: " + error.message;

    } finally {
      button.disabled = false;
      button.textContent = "Gebeurtenis plaatsen";
    }
  });

  card.append(
    title,
    teamLabel,
    score,
    status,
    actions,
    form,
    feedback
  );

  return card;
}

/* =====================================================
   PUSHMELDINGEN - VOORKEUREN
===================================================== */

function getPreferences() {
  return categoryInputs
    .filter(input => input.checked)
    .map(input => input.dataset.category)
    .filter(Boolean);
}

function readPreferences() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return [];

    const categories = JSON.parse(saved);

    return Array.isArray(categories)
      ? categories
      : [];

  } catch (error) {
    console.error(
      "Voorkeuren lezen mislukt:",
      error
    );

    return [];
  }
}

async function savePreferences() {
  const categories = getPreferences();

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(categories)
    );
  } catch (error) {
    console.error("Lokaal opslaan mislukt:", error);
    showToast("Voorkeuren konden niet worden opgeslagen.");
    return;
  }

  const token = localStorage.getItem(TOKEN_KEY);

  if (!token) {
    showToast("Voorkeuren opgeslagen op dit apparaat.");
    return;
  }

  try {
    await ensureFirebaseUser();
    await saveDeviceData(token);

    showToast("Voorkeuren opgeslagen.");

  } catch (error) {
    console.error(
      "Voorkeuren opslaan in Firebase mislukt:",
      error
    );

    showToast(
      "Lokaal opgeslagen. Firebase-fout: " +
      (error.code || error.message || "Onbekende fout")
    );
  }
}

function loadPreferences() {
  const savedCategories = readPreferences();

  categoryInputs.forEach(input => {
    input.checked =
      savedCategories.includes(input.dataset.category);
  });
}

/* =====================================================
   FIREBASE AUTH - GEBRUIKER BESCHIKBAAR MAKEN
===================================================== */

async function ensureFirebaseUser() {
  if (!firebaseAuth) {
    throw new Error(
      "Firebase Authentication is nog niet beschikbaar."
    );
  }

  if (firebaseAuth.currentUser) {
    return firebaseAuth.currentUser;
  }

  if (!anonymousSignInPromise) {
    anonymousSignInPromise =
      signInAnonymously(firebaseAuth)
        .then(result => result.user)
        .finally(() => {
          anonymousSignInPromise = null;
        });
  }

  return anonymousSignInPromise;
}

/* =====================================================
   PUSHMELDINGEN - APPARAAT OPSLAAN
===================================================== */

async function saveDeviceData(token = null) {
  if (!firebaseAuth?.currentUser || !firestore) {
    throw new Error(
      "Er is geen Firebase-gebruiker beschikbaar."
    );
  }

  const registrationToken =
    token || localStorage.getItem(TOKEN_KEY);

  if (!registrationToken) {
    throw new Error(
      "Er is nog geen push-token beschikbaar."
    );
  }

  const uid = firebaseAuth.currentUser.uid;

  await setDoc(
    doc(firestore, "devices", uid),
    {
      token: registrationToken,
      categories: getPreferences(),
      followedTeams: followedTeams,
      updatedAt: serverTimestamp(),
      platform: "web"
    },
    {
      merge: true
    }
  );

  console.log("Pushapparaat opgeslagen in Firestore.");
}

/* =====================================================
   SERVICE WORKER - REGISTRATIE
===================================================== */

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    throw new Error(
      "Deze browser ondersteunt geen service workers."
    );
  }

  if (!serviceWorkerRegistrationPromise) {
    serviceWorkerRegistrationPromise =
      navigator.serviceWorker.register("./sw.js")
        .then(async registration => {
          await navigator.serviceWorker.ready;

          console.log(
            "Service worker geregistreerd:",
            registration.scope
          );

          return registration;
        })
        .catch(error => {
          serviceWorkerRegistrationPromise = null;
          throw error;
        });
  }

  return serviceWorkerRegistrationPromise;
}

/* =====================================================
   PUSHMELDINGEN - VOORBEREIDEN
===================================================== */

async function showTokenTools() {
  try {
    await ensureFirebaseUser();

    if (!("Notification" in window)) {
      throw new Error(
        "Deze browser ondersteunt geen meldingen."
      );
    }

    const registration =
      await registerServiceWorker();

    if (!registration) {
      throw new Error(
        "De service worker is niet beschikbaar."
      );
    }

    return registration;

  } catch (error) {
    console.error(
      "Pushvoorbereiding mislukt:",
      error
    );

    showToast(
      error.message ||
      "Pushmeldingen voorbereiden is niet gelukt."
    );

    return null;
  }
}

/* =====================================================
   PUSHMELDINGEN - INSCHAKELEN
===================================================== */

const enableNotificationsButton =
  document.getElementById("enableNotifications");

if (enableNotificationsButton) {
  enableNotificationsButton.addEventListener("click", async () => {
    enableNotificationsButton.disabled = true;
    enableNotificationsButton.textContent =
      "Pushmeldingen inschakelen...";

    try {
      if (!("Notification" in window)) {
        throw new Error(
          "Meldingen worden niet ondersteund op dit apparaat."
        );
      }

      const permission =
        await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error(
          "Toestemming voor meldingen is niet gegeven."
        );
      }

      await ensureFirebaseUser();

      const registration =
        await showTokenTools();

      if (!registration) {
        throw new Error(
          "De service worker is niet beschikbaar."
        );
      }

      if (!firebaseMessaging) {
        throw new Error(
          "Firebase Messaging is nog niet gestart. Vernieuw de app en probeer opnieuw."
        );
      }

      const token = await getToken(
        firebaseMessaging,
        {
          vapidKey: VAPID_KEY,
          serviceWorkerRegistration: registration
        }
      );

      if (!token) {
        throw new Error(
          "Firebase heeft geen push-token teruggegeven."
        );
      }

      localStorage.setItem(TOKEN_KEY, token);

      await saveDeviceData(token);

      showToast("Pushmeldingen zijn ingeschakeld!");

      enableNotificationsButton.textContent =
        "Pushmeldingen ingeschakeld";

    } catch (error) {
      console.error(
        "Pushmeldingen inschakelen mislukt:",
        error
      );

      showToast(
        error.message ||
        "Pushmeldingen inschakelen is niet gelukt."
      );

      enableNotificationsButton.textContent =
        "Pushmeldingen inschakelen";

    } finally {
      enableNotificationsButton.disabled = false;
    }
  });
}

/* =====================================================
   PUSHMELDINGEN - LOKALE TEST
===================================================== */

const testNotificationButton =
  document.getElementById("testNotification");

if (testNotificationButton) {
  testNotificationButton.addEventListener("click", async () => {
    testNotificationButton.disabled = true;

    try {
      if (
        !("Notification" in window) ||
        Notification.permission !== "granted"
      ) {
        throw new Error(
          "Schakel eerst pushmeldingen in."
        );
      }

      const registration =
        await registerServiceWorker();

      await registration.showNotification(
        "VVZ Support",
        {
          body: "Testmelding: meldingen werken op dit apparaat.",
          icon: "./icon-192.png",
          badge: "./icon-192.png",
          tag: "vvz-testmelding"
        }
      );

      showToast("Testmelding verstuurd.");

    } catch (error) {
      console.error(
        "Testmelding mislukt:",
        error
      );

      showToast(
        error.message ||
        "Testmelding kon niet worden getoond."
      );

    } finally {
      testNotificationButton.disabled = false;
    }
  });
}

/* =====================================================
   FIREBASE INITIALISEREN
===================================================== */

try {
  firebaseApp = initializeApp(firebaseConfig);

  firebaseAuth = getAuth(firebaseApp);

  firestore = getFirestore(firebaseApp);

  console.log("Firebase is gestart.");

  registerServiceWorker().catch(error => {
    console.error(
      "Service worker registreren mislukt:",
      error
    );
  });

  /* INLOGSTATUS CONTROLEREN */

  onAuthStateChanged(firebaseAuth, async user => {
    const checkVersion = ++adminCheckVersion;

    isAdmin = false;

    if (!user) {
      showAdminState(null);

      try {
        await ensureFirebaseUser();
      } catch (error) {
        console.error(
          "Anoniem aanmelden mislukt:",
          error
        );

        setStatus(
          "Apparaat aanmelden is niet gelukt. Controleer je internetverbinding."
        );
      }

      return;
    }

    try {
      const adminReference = doc(
        firestore,
        "Admins",
        user.uid
      );

      const adminSnapshot =
        await getDoc(adminReference);

      if (checkVersion !== adminCheckVersion) {
        return;
      }

      if (adminSnapshot.exists()) {
        const adminData = adminSnapshot.data();

        isAdmin = [
          "Owner",
          "Admin"
        ].includes(adminData.Role);
      }

      showAdminState(user);
      await loadFollowedTeams(user);

      if (isAdmin) {
        console.log("Beheerdersrechten bevestigd.");
      }

    } catch (error) {
      if (checkVersion !== adminCheckVersion) {
        return;
      }

      console.error(
        "Beheerderscontrole mislukt:",
        error
      );

      isAdmin = false;
      showAdminState(null);
    }
  });

  /* HOMEPAGE LADEN */

  loadHomepage();

  /* LIVE WEDSTRIJDEN VOLGEN */

  startLiveMatchListener();

  /* FIREBASE MESSAGING STARTEN */

  isSupported()
    .then(async supported => {
      if (!supported) {
        console.warn(
          "Firebase Messaging wordt niet ondersteund."
        );
        return;
      }

      firebaseMessaging = getMessaging(firebaseApp);

      onMessage(firebaseMessaging, async payload => {
        const title =
          payload?.notification?.title || "VVZ Support";

        const body =
          payload?.notification?.body ||
          "Er is een nieuw bericht.";

        showToast(`${title}: ${body}`);

        if (
          "Notification" in window &&
          Notification.permission === "granted" &&
          "serviceWorker" in navigator
        ) {
          try {
            const registration =
              await registerServiceWorker();

            await registration.showNotification(
              title,
              {
                body,
                icon: "./icon-192.png",
                badge: "./icon-192.png",
                tag: payload?.data?.matchId
                  ? `vvz-match-${payload.data.matchId}`
                  : "vvz-support-notification",
                data: {
                  url: payload?.data?.url || APP_URL
                }
              }
            );

          } catch (error) {
            console.error(
              "Pushmelding tonen mislukt:",
              error
            );
          }
        }
      });

      console.log("Firebase Messaging gestart.");
    })
    .catch(error => {
      console.warn(
        "Firebase Messaging kon niet worden gestart:",
        error
      );
    });

} catch (error) {
  console.error(
    "Firebase initialiseren mislukt:",
    error
  );

  setLoginStatus(
    "Firebase kon niet worden gestart. Vernieuw de app en probeer opnieuw."
  );
}

/* =====================================================
   VOORKEUREN LADEN EN OPSLAAN
===================================================== */

loadPreferences();

followedTeams = readFollowedTeams();

renderTeamRoute();

categoryInputs.forEach(input => {
  input.addEventListener("change", savePreferences);
});
