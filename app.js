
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
  getDocFromServer,
  serverTimestamp,
  collection,
  addDoc,
  onSnapshot,
  updateDoc,
  deleteDoc,
  arrayUnion,
  increment
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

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

async function loadHomepage() {
  if (!firestore) return;

  try {
    const snapshot = await getDoc(
      doc(firestore, "public", "homepage")
    );

    if (!snapshot.exists()) {
      console.warn(
        "Er zijn nog geen homepagegegevens in Firebase."
      );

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

    console.log(
      "VVZ Support homepagegegevens geladen."
    );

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
        `Je bent ingelogd als ${user.email}.`;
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
  loginForm.addEventListener(
    "submit",
    async event => {
      event.preventDefault();

      if (!firebaseAuth) {
        setLoginStatus(
          "Firebase is niet beschikbaar."
        );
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
        console.error(
          "Inloggen mislukt:",
          error
        );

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
    }
  );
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
      console.error(
        "Uitloggen mislukt:",
        error
      );

      showToast(
        "Uitloggen is niet gelukt."
      );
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

  return labels[event.type] ||
    "Wedstrijdgebeurtenis";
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

    teams.append(
      homeTeam,
      score,
      awayTeam
    );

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

    card.append(
      status,
      teams,
      eventTitle,
      eventList
    );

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
        const aTime =
          a.updatedAt?.toMillis?.() || 0;

        const bTime =
          b.updatedAt?.toMillis?.() || 0;

        return bTime - aTime;
      });

      renderLiveMatches();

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

  form.innerHTML = `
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
    "De wedstrijd wordt eerst ingepland. Je kunt hem later starten."
  );

  form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!isAdmin || !firebaseAuth?.currentUser) {
      showToast(
        "Je hebt geen beheerdersrechten."
      );
      return;
    }

    const homeTeam =
      document.getElementById("liveHomeTeam").value.trim();

    const awayTeam =
      document.getElementById("liveAwayTeam").value.trim();

    const matchDate =
      document.getElementById("liveMatchDate").value;

    if (!homeTeam || !awayTeam) {
      message.textContent =
        "Vul beide clubnamen in.";
      return;
    }

    const button = form.querySelector("button");

    button.disabled = true;
    button.textContent = "Wedstrijd plannen...";

    try {
      await addDoc(
        collection(firestore, "liveMatches"),
        {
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
        "De wedstrijd is ingepland.";

      showToast(
        "Wedstrijd ingepland."
      );

    } catch (error) {
      console.error(
        "Wedstrijd plannen mislukt:",
        error
      );

      message.textContent =
        "Wedstrijd plannen is niet gelukt: " +
        error.message;

    } finally {
      button.disabled = false;
      button.textContent =
        "Wedstrijd plannen";
    }
  });

  container.append(
    heading,
    form,
    message
  );

  container.appendChild(
    createTextElement(
      "h3",
      "",
      "Wedstrijden beheren"
    )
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
    container.appendChild(
      createAdminMatchCard(match)
    );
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

      const confirmed = window.confirm(
        `Wil je de wedstrijd ${match.homeTeam} – ${match.awayTeam} beginnen?`
      );

      if (!confirmed) return;

      startButton.disabled = true;
      startButton.textContent = "Wedstrijd starten...";

      try {
        await updateDoc(
          doc(firestore, "liveMatches", match.id),
          {
            status: "live",
            events: arrayUnion({
              type: "started",
              minute: "",
              description: "De wedstrijd is begonnen.",
              createdAt: Date.now()
            }),
            updatedAt: serverTimestamp()
          }
        );

        showToast("De wedstrijd is begonnen.");

      } catch (error) {
        console.error(error);

        showToast(
          "Wedstrijd starten is niet gelukt."
        );

        startButton.disabled = false;
        startButton.textContent = "▶ Begin wedstrijd";
      }
    });

    actions.appendChild(startButton);
  }

  /* EENMALIGE PUSHMELDING VIA CLOUDFLARE */

  const pushButton = createTextElement(
    "button",
    "secondary-button full-button",
    match.pushStatus === "sent"
      ? "Pushmelding verzonden"
      : "Stuur pushmelding"
  );

  pushButton.type = "button";

  pushButton.disabled =
    match.pushStatus === "sent" ||
    match.pushStatus === "sending";

  pushButton.addEventListener("click", async () => {
    if (!isAdmin || !firebaseAuth?.currentUser) {
      showToast("Je hebt geen beheerdersrechten.");
      return;
    }

    const defaultMessage =
      `De wedstrijd tussen ${match.homeTeam} en ${match.awayTeam} is begonnen!`;

    const message = window.prompt(
      "Welk bericht wil je versturen naar iedereen met pushmeldingen ingeschakeld?",
      defaultMessage
    );

    if (message === null) return;

    if (!message.trim()) {
      showToast("Vul eerst een bericht in.");
      return;
    }

    const confirmed = window.confirm(
      `Deze pushmelding wordt naar alle geregistreerde apparaten met pushmeldingen gestuurd.\n\n${message.trim()}\n\nWil je de melding versturen?`
    );

    if (!confirmed) return;

    pushButton.disabled = true;
    pushButton.textContent = "Pushmelding versturen...";

    try {
      const user = firebaseAuth.currentUser;
      const idToken = await getIdToken(user, true);

      const response = await fetch(
        PUSH_WORKER_URL,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${idToken}`
          },
          body: JSON.stringify({
            matchId: match.id,
            message: message.trim()
          })
        }
      );

      let result;

      try {
        result = await response.json();
      } catch {
        throw new Error(
          `De pushdienst gaf geen geldig antwoord. HTTP-status: ${response.status}.`
        );
      }

      if (!response.ok || result.success === false) {
        const errorMessage = [
          result.error || "Pushmelding versturen mislukt.",
          `HTTP-status: ${response.status}`,
          result.stage ? `Stap: ${result.stage}` : "",
          result.details ? `Details: ${result.details}` : ""
        ].filter(Boolean).join("\n");

        throw new Error(errorMessage);
      }

      const sentCount =
        result.sentCount ??
        result.sent ??
        0;

      await updateDoc(
        doc(firestore, "liveMatches", match.id),
        {
          pushStatus: "sent",
          pushSentAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }
      );

      pushButton.textContent = "Pushmelding verzonden";

      showToast(
        `Pushmelding verstuurd. ${sentCount} apparaten bereikt.`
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

      showToast(
        "Wedstrijd verwijderen is niet gelukt."
      );

      deleteButton.disabled = false;
      deleteButton.textContent =
        "Verwijder wedstrijd";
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

      feedback.textContent =
        "Gebeurtenis geplaatst.";

      showToast("Wedstrijd bijgewerkt.");

    } catch (error) {
      console.error(
        "Gebeurtenis plaatsen mislukt:",
        error
      );

      feedback.textContent =
        "Opslaan mislukt: " + error.message;

    } finally {
      button.disabled = false;
      button.textContent =
        "Gebeurtenis plaatsen";
    }
  });

  card.append(
    title,
    score,
    status,
    actions,
    form,
    feedback
  );

  return card;
}

/* =====================================================
   MELDINGSVOORKEUREN
===================================================== */

function readPreferences() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "null"
    );

    if (saved && typeof saved === "object") {
      categoryInputs.forEach(input => {
        const category = input.dataset.category;

        if (typeof saved[category] === "boolean") {
          input.checked = saved[category];
        }
      });
    }

  } catch (error) {
    console.warn(
      "Voorkeuren konden niet worden gelezen.",
      error
    );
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
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(getPreferences())
    );

  } catch (error) {
    console.warn(
      "Voorkeuren konden niet worden opgeslagen.",
      error
    );
  }

  saveDeviceData();
}

/* =====================================================
   APPARAAT OPSLAAN IN FIRESTORE
===================================================== */

async function saveDeviceData() {
  if (!firebaseAuth?.currentUser || !firestore) {
    return;
  }

  const token = localStorage.getItem(TOKEN_KEY);

  if (!token) return;

  try {
    await setDoc(
      doc(
        firestore,
        "devices",
        firebaseAuth.currentUser.uid
      ),
      {
        token,
        categories: getPreferences(),
        updatedAt: serverTimestamp(),
        platform: "web"
      },
      { merge: true }
    );

    console.log(
      "VVZ Support-apparaat opgeslagen in Firestore."
    );

  } catch (error) {
    console.error(
      "Opslaan in Firestore mislukt:",
      error
    );

    setStatus(
      "Aanmelding gelukt, maar opslaan in de database is niet gelukt: " +
      error.message
    );
  }
}

/* =====================================================
   PUSHMELDINGEN - TOKEN TONEN
===================================================== */

function showTokenTools(token) {
  let wrap =
    document.getElementById("fcmTokenTools");

  if (!wrap && statusEl) {
    wrap = document.createElement("div");
    wrap.id = "fcmTokenTools";

    wrap.style.cssText =
      "margin-top:12px;padding:12px;border:1px solid #ccc;border-radius:10px;overflow-wrap:anywhere";

    const label = createTextElement(
      "p",
      "",
      "Apparaattoken voor een testmelding vanuit Firebase (houd deze privé):"
    );

    label.style.cssText =
      "font-weight:600;margin:0 0 8px";

    const field = document.createElement("textarea");

    field.id = "fcmTokenValue";
    field.readOnly = true;
    field.rows = 4;

    field.style.cssText =
      "box-sizing:border-box;width:100%;font-size:12px";

    const button = document.createElement("button");

    button.type = "button";
    button.className =
      "secondary-button full-button";

    button.textContent =
      "Kopieer apparaattoken";

    button.addEventListener("click", async () => {
      const value =
        document.getElementById("fcmTokenValue").value;

      try {
        await navigator.clipboard.writeText(value);

        showToast("Apparaattoken gekopieerd.");

      } catch {
        field.focus();
        field.select();

        showToast(
          "Selecteer en kopieer de token handmatig."
        );
      }
    });

    wrap.append(
      label,
      field,
      button
    );

    statusEl.insertAdjacentElement(
      "afterend",
      wrap
    );
  }

  const field =
    document.getElementById("fcmTokenValue");

  if (field) {
    field.value = token;
  }
}

/* =====================================================
   PUSHMELDINGEN - INSCHAKELEN
===================================================== */

document
  .getElementById("enableNotifications")
  ?.addEventListener("click", async () => {
    savePreferences();

    if (
      !firebaseMessaging ||
      !firebaseAuth ||
      !firestore
    ) {
      setStatus(
        "Firebase-meldingen zijn niet beschikbaar in deze browser."
      );
      return;
    }

    if (
      !("Notification" in window) ||
      !("serviceWorker" in navigator)
    ) {
      setStatus(
        "Deze browser ondersteunt geen webpush. Voeg VVZ Support eerst toe aan het beginscherm."
      );
      return;
    }

    if (Notification.permission === "denied") {
      setStatus(
        "Meldingen zijn eerder geblokkeerd. Sta meldingen toe via de instellingen van je telefoon."
      );
      return;
    }

    try {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();

      if (permission !== "granted") {
        setStatus(
          "Je hebt geen toestemming gegeven voor meldingen."
        );
        return;
      }

      setStatus(
        "Bezig met aanmelden bij Firebase..."
      );

      const registration =
        await navigator.serviceWorker.register("./sw.js");

      await navigator.serviceWorker.ready;

      if (!firebaseAuth.currentUser) {
        await signInAnonymously(firebaseAuth);
      }

      const token = await getToken(
        firebaseMessaging,
        {
          vapidKey: VAPID_KEY,
          serviceWorkerRegistration: registration
        }
      );

      if (!token) {
        setStatus(
          "Firebase heeft geen apparaattoken afgegeven."
        );
        return;
      }

      localStorage.setItem(TOKEN_KEY, token);

      showTokenTools(token);

      await saveDeviceData();

      setStatus(
        "Gelukt! Dit toestel is aangemeld en de registratie is opgeslagen in Firebase."
      );

      showToast(
        "VVZ Support is aangemeld voor pushmeldingen."
      );

    } catch (error) {
      console.error(
        "Aanmelden voor push is mislukt:",
        error
      );

      setStatus(
        "Aanmelden is niet gelukt: " +
        (error?.message || "onbekende fout")
      );
    }
  });

/* =====================================================
   TESTMELDING
===================================================== */

document
  .getElementById("testNotification")
  ?.addEventListener("click", async () => {
    if (
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      showToast(
        "Schakel eerst meldingen in op dit toestel."
      );
      return;
    }

    try {
      const registration =
        await navigator.serviceWorker.ready;

      await registration.showNotification(
        "VVZ Support",
        {
          body: "Dit is een lokale testmelding op dit toestel.",
          icon: "./icon-192.png",
          badge: "./icon-192.png",
          tag: "vvz-test-notification"
        }
      );

    } catch (error) {
      console.error(
        "Testmelding mislukt:",
        error
      );

      showToast(
        "De testmelding kon niet worden getoond."
      );
    }
  });

/* =====================================================
   MELDINGENKNOP
===================================================== */

document
  .getElementById("notifyBtn")
  ?.addEventListener("click", () => {
    document
      .getElementById("meldingen")
      ?.scrollIntoView({
        behavior: "smooth"
      });
  });

/* =====================================================
   FIREBASE INITIALISEREN
===================================================== */

try {
  firebaseApp = initializeApp(firebaseConfig);
  firebaseAuth = getAuth(firebaseApp);
  firestore = getFirestore(firebaseApp);

  console.log(
    "Firebase Auth en Firestore gestart.",
    {
      projectId: firebaseApp.options.projectId,
      appId: firebaseApp.options.appId,
      databaseId: "(default)"
    }
  );

  /* AUTHENTICATIE EN BEHEERDERSCONTROLE */

  onAuthStateChanged(
    firebaseAuth,
    async user => {
      const currentCheck = ++adminCheckVersion;

      isAdmin = false;

      if (!user) {
        showAdminState(null);

        setLoginStatus(
          "Niet ingelogd. Log in met je beheerdersaccount."
        );

        return;
      }

      const details = [
        "FIREBASE-DIAGNOSE",
        "Projectnaam: VVZ Support",
        "Project-ID: " + firebaseApp.options.projectId,
        "App-ID: " + firebaseApp.options.appId,
        "Database: (default)",
        "UID: " + user.uid,
        "E-mail: " + (user.email || "Geen e-mailadres"),
        "Anoniem: " + user.isAnonymous,
        "Status: Ingelogd bij Firebase."
      ];

      console.log(
        "Firebase gebruikersgegevens:",
        user
      );

      console.log(
        "Firestore-verbinding:",
        {
          projectId: firestore.app.options.projectId,
          databaseId: "(default)",
          uid: user.uid,
          documentPad: "Admins/" + user.uid
        }
      );

      if (user.isAnonymous) {
        showAdminState(user);

        setLoginStatus(
          details.join("\n") +
          "\n\nJe bent anoniem ingelogd. Gebruik je beheerdersaccount."
        );

        return;
      }

      showAdminState(user);

      setLoginStatus(
        details.join("\n") +
        "\n\nBeheerdersdocument wordt gecontroleerd..."
      );

      const adminRef = doc(
        firestore,
        "Admins",
        user.uid
      );

      details.push(
        "Gezocht document: " + adminRef.path
      );

      setLoginStatus(details.join("\n"));

      try {
        /* TEST 1: FIREBASE SDK */

        const sdkResult =
          await getDocFromServer(adminRef);

        details.push("");
        details.push("=== TEST 1: FIREBASE SDK ===");
        details.push(
          "Document gevonden: " + sdkResult.exists()
        );
        details.push(
          "Documentpad: " + sdkResult.ref.path
        );
        details.push(
          "Uit cache: " + sdkResult.metadata.fromCache
        );

        /* TEST 2: FIRESTORE REST API */

        const idToken = await getIdToken(user, true);

        const restUrl =
          "https://firestore.googleapis.com/v1/projects/" +
          firebaseApp.options.projectId +
          "/databases/(default)/documents/Admins/" +
          encodeURIComponent(user.uid);

        const controller = new AbortController();

        const timeoutId = window.setTimeout(
          () => controller.abort(),
          15000
        );

        let restResponse;

        try {
          restResponse = await fetch(restUrl, {
            method: "GET",
            headers: {
              Authorization: "Bearer " + idToken
            },
            signal: controller.signal
          });

        } finally {
          window.clearTimeout(timeoutId);
        }

        details.push("");
        details.push("=== TEST 2: FIRESTORE REST ===");
        details.push(
          "HTTP-status: " + restResponse.status
        );

        const restData = await restResponse.json();

        if (restResponse.ok) {
          const restRole =
            restData.fields?.Role?.stringValue || "";

          details.push(
            "REST-document gevonden: JA"
          );

          details.push(
            "REST-documentpad: " + restData.name
          );

          details.push(
            "REST-Role: " + restRole
          );

          isAdmin =
            restRole === "Owner" ||
            restRole === "Admin";

          details.push(
            "Beheerdersrechten: " +
            (isAdmin ? "JA" : "NEE")
          );

        } else {
          details.push(
            "REST-document gevonden: NEE"
          );

          details.push(
            "REST-fout: " +
            (restData.error?.message || "Onbekende fout")
          );

          isAdmin = false;
        }

        details.push("");
        details.push("=== VERGELIJKING ===");

        details.push(
          "SDK vindt document: " + sdkResult.exists()
        );

        details.push(
          "REST vindt document: " + restResponse.ok
        );

        if (
          sdkResult.exists() &&
          restResponse.ok
        ) {
          details.push(
            "RESULTAAT: Beide methoden vinden het document."
          );

        } else if (
          !sdkResult.exists() &&
          restResponse.ok
        ) {
          details.push(
            "RESULTAAT: REST vindt het document, maar de SDK niet."
          );

        } else if (
          !sdkResult.exists() &&
          !restResponse.ok
        ) {
          details.push(
            "RESULTAAT: Beide methoden vinden het document niet."
          );

        } else {
          details.push(
            "RESULTAAT: De SDK en REST geven verschillende resultaten."
          );
        }

        if (currentCheck !== adminCheckVersion) {
          return;
        }

        setLoginStatus(details.join("\n"));
        showAdminState(user);

      } catch (error) {
        console.error(
          "Uitgebreide beheerderscontrole mislukt:",
          error
        );

        if (currentCheck !== adminCheckVersion) {
          return;
        }

        isAdmin = false;

        details.push("");
        details.push("=== FOUT BIJ DIAGNOSE ===");

        details.push(
          "FOUTCODE: " + (error.code || "onbekend")
        );

        details.push(
          "FOUTMELDING: " +
          (error.message || String(error))
        );

        setLoginStatus(details.join("\n"));
        showAdminState(user);
      }
    }
  );

  /* HOMEPAGEGEGEVENS OPHALEN */

  loadHomepage();

  /* LIVE WEDSTRIJDEN OPHALEN */

  startLiveMatchListener();


  /* =====================================================
     FIREBASE MESSAGING STARTEN
  ===================================================== */

  isSupported()
    .then(supported => {
      if (!supported) {
        console.warn(
          "Firebase Messaging wordt niet ondersteund in deze browser."
        );
        return;
      }

      firebaseMessaging = getMessaging(firebaseApp);

      onMessage(
        firebaseMessaging,
        async payload => {
          const title =
            payload?.notification?.title ||
            "VVZ Support";

          const body =
            payload?.notification?.body ||
            "Er is een nieuw bericht.";

          // Toon de melding in de app
          showToast(`${title}: ${body}`);

          // Toon ook een melding op het toestel
          if (
            "Notification" in window &&
            Notification.permission === "granted" &&
            "serviceWorker" in navigator
          ) {
            try {
              const registration =
                await navigator.serviceWorker.ready;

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
                    url: APP_URL
                  }
                }
              );

            } catch (error) {
              console.error(
                "iPhone-melding tonen mislukt:",
                error
              );
            }
          }
        }
      );

      console.log(
        "Firebase Messaging gestart."
      );
    })
    .catch(error => {
      console.warn(
        "Firebase Messaging kon niet worden gestart:",
        error
      );
    });

      } catch (error) {
        console.error(
          "iPhone-melding tonen mislukt:",
          error
        );
      }
    }
  }
);

          try {
            const registration =
              await navigator.serviceWorker.ready;

            await registration.showNotification(title, {
              body,
              icon: "./icon-192.png",
              badge: "./icon-192.png",
              tag: payload?.data?.matchId
                ? `vvz-match-${payload.data.matchId}`
                : "vvz-support-notification"
            });

          } catch (error) {
            console.error(
              "Pushmelding tonen mislukt:",
              error
            );
          }
        }
      );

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
    "Firebase kon niet worden gestart:",
    error
  );

  setLoginStatus(
    "Firebase kon niet worden gestart: " +
    (error.code || error.message)
  );
}

/* =====================================================
   VOORKEUREN LADEN EN OPSLAAN
===================================================== */

readPreferences();

categoryInputs.forEach(input => {
  input.addEventListener(
    "change",
    savePreferences
  );
});

/* =====================================================
   SERVICE WORKER
===================================================== */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .catch(error => {
        console.warn(
          "Service worker registratie mislukt:",
          error
        );
      });
  });
}
