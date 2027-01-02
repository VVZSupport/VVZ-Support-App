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
   VOORKEUREN
===================================================== */

function readPreferences() {
  try {
    const saved = localStorage.getItem("vvzPreferences");

    if (!saved) {
      return {
        categories: []
      };
    }

    return JSON.parse(saved);

  } catch (error) {
    console.warn("Voorkeuren konden niet worden gelezen:", error);

    return {
      categories: []
    };
  }
}

function getPreferences() {
  const selectedCategories = [];

  document
    .querySelectorAll(".category-checkbox:checked")
    .forEach(input => {
      selectedCategories.push(input.value);
    });

  return {
    categories: selectedCategories
  };
}

function savePreferences() {
  const preferences = getPreferences();

  localStorage.setItem(
    "vvzPreferences",
    JSON.stringify(preferences)
  );

  return preferences;
}


/* =====================================================
   PUSH-TOKEN OPSLAAN
===================================================== */

async function saveDeviceData(token) {
  if (!firebaseAuth.currentUser || !firestore || !token) {
    console.warn("Push-token kon niet worden opgeslagen.");
    return;
  }

  const uid = firebaseAuth.currentUser.uid;

  await setDoc(
    doc(firestore, "devices", uid),
    {
      token: token,
      categories: getPreferences().categories,
      updatedAt: serverTimestamp(),
      platform: "web"
    },
    {
      merge: true
    }
  );

  console.log("Push-token opgeslagen.");
}


/* =====================================================
   TOKEN TONEN
===================================================== */

function showTokenTools(token) {
  const tokenElement =
    document.getElementById("pushToken");

  if (tokenElement) {
    tokenElement.textContent = token;
  }

  const tokenPanel =
    document.getElementById("pushTokenPanel");

  if (tokenPanel) {
    tokenPanel.style.display = "block";
  }
}


/* =====================================================
   PUSHMELDINGEN INSCHAKELEN
===================================================== */

const enableNotificationsButton =
  document.getElementById("enableNotifications");

if (enableNotificationsButton) {
  enableNotificationsButton.addEventListener(
    "click",
    async () => {
      try {
        if (!("Notification" in window)) {
          alert("Meldingen worden niet ondersteund op dit toestel.");
          return;
        }

        if (!("serviceWorker" in navigator)) {
          alert("Service Workers worden niet ondersteund.");
          return;
        }

        const permission =
          await Notification.requestPermission();

        if (permission !== "granted") {
          alert("Je hebt meldingen niet toegestaan.");
          return;
        }

        const registration =
          await navigator.serviceWorker.ready;

        if (!firebaseAuth.currentUser) {
          await signInAnonymously(firebaseAuth);
        }

        const messagingSupported =
          await isSupported();

        if (!messagingSupported) {
          alert("Firebase Push wordt niet ondersteund in deze browser.");
          return;
        }

        const firebaseMessaging =
          getMessaging(firebaseApp);

        const token = await getToken(
          firebaseMessaging,
          {
            vapidKey: VAPID_KEY,
            serviceWorkerRegistration: registration
          }
        );

        if (!token) {
          alert("Er kon geen push-token worden aangemaakt.");
          return;
        }

        await saveDeviceData(token);

        localStorage.setItem(
          "vvzPushEnabled",
          "true"
        );

        showTokenTools(token);

        alert("Meldingen zijn ingeschakeld!");

      } catch (error) {
        console.error(
          "Meldingen inschakelen mislukt:",
          error
        );

        alert(
          "Meldingen inschakelen is niet gelukt: " +
          error.message
        );
      }
    }
  );
}


/* =====================================================
   LOKALE TESTMELDING
===================================================== */

const testNotificationButton =
  document.getElementById("testNotification");

if (testNotificationButton) {
  testNotificationButton.addEventListener(
    "click",
    async () => {
      try {
        if (Notification.permission !== "granted") {
          alert("Schakel eerst meldingen in.");
          return;
        }

        const registration =
          await navigator.serviceWorker.ready;

        await registration.showNotification(
          "VVZ Support",
          {
            body: "Dit is een testmelding.",
            icon: "./icon-192.png",
            badge: "./icon-192.png",
            tag: "vvz-testmelding"
          }
        );

      } catch (error) {
        console.error(
          "Testmelding mislukt:",
          error
        );

        alert(
          "Testmelding mislukt: " + error.message
        );
      }
    }
  );
}


/* =====================================================
   ADMIN: PUSHMELDING VERSTUREN
===================================================== */

const notifyButton =
  document.getElementById("notifyBtn");

if (notifyButton) {
  notifyButton.addEventListener(
    "click",
    async () => {
      try {
        if (!firebaseAuth.currentUser) {
          alert("Je moet eerst als beheerder inloggen.");
          return;
        }

        const matchSelect =
          document.getElementById("notifyMatch");

        const messageInput =
          document.getElementById("notifyMessage");

        const matchId =
          matchSelect?.value;

        const message =
          messageInput?.value?.trim();

        if (!matchId) {
          alert("Selecteer eerst een wedstrijd.");
          return;
        }

        if (!message) {
          alert("Vul eerst een bericht in.");
          return;
        }

        notifyButton.disabled = true;
        notifyButton.textContent = "Versturen...";

        const idToken =
          await getIdToken(firebaseAuth.currentUser);

        const response = await fetch(
          "https://vvz-support-push.vvztv3686.workers.dev/",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${idToken}`
            },
            body: JSON.stringify({
              matchId: matchId,
              message: message
            })
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.details ||
            result.error ||
            `Versturen mislukt (${response.status})`
          );
        }

        const sentCount =
          result.sentCount ?? result.sent ?? 0;

        alert(
          `Pushmelding verstuurd. ${sentCount} apparaten bereikt.`
        );

      } catch (error) {
        console.error(
          "Pushmelding versturen mislukt:",
          error
        );

        alert(
          "Pushmelding versturen mislukt: " +
          error.message
        );

      } finally {
        notifyButton.disabled = false;
        notifyButton.textContent = "Pushmelding versturen";
      }
    }
  );
}


/* =====================================================
   FIREBASE INITIALISEREN
===================================================== */

try {
  firebaseApp = initializeApp(firebaseConfig);

  firebaseAuth = getAuth(firebaseApp);

  firestore = getFirestore(firebaseApp);

  console.log("Firebase gestart.");


  /* ================================================
     INLOGSTATUS CONTROLEREN
  ================================================ */

  onAuthStateChanged(
    firebaseAuth,
    async user => {
      try {
        if (!user) {
          isAdmin = false;
          showAdminState(null);
          return;
        }

        let adminDocument = null;

        try {
          adminDocument = await getDoc(
            doc(firestore, "Admins", user.uid)
          );

        } catch (error) {
          console.warn(
            "Admincontrole via Firestore mislukt:",
            error
          );
        }

        if (adminDocument && adminDocument.exists()) {
          const adminData = adminDocument.data();

          isAdmin =
            adminData.Role === "Owner" ||
            adminData.Role === "Admin";

        } else {
          isAdmin = false;
        }

        showAdminState(user);

        if (isAdmin) {
          console.log("Beheerder ingelogd.");
          renderAdminMatchManagement();
        }

        renderLiveMatches();

      } catch (error) {
        console.error(
          "Controleren van de inlogstatus mislukt:",
          error
        );
      }
    }
  );


  /* ================================================
     PAGINA LADEN
  ================================================ */

  loadHomepage();

  startLiveMatchListener();


  /* ================================================
     FIREBASE MESSAGING STARTEN
  ================================================ */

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
                  body: body,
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
    "Firebase kon niet worden gestart:",
    error
  );
}


/* =====================================================
   VOORKEUREN INLADEN
===================================================== */

const savedPreferences = readPreferences();

document
  .querySelectorAll(".category-checkbox")
  .forEach(input => {
    input.checked =
      savedPreferences.categories.includes(input.value);

    input.addEventListener(
      "change",
      () => {
        savePreferences();
      }
    );
  });


/* =====================================================
   SERVICE WORKER REGISTREREN
===================================================== */

if ("serviceWorker" in navigator) {
  window.addEventListener(
    "load",
    async () => {
      try {
        const registration =
          await navigator.serviceWorker.register(
            "./sw.js"
          );

        console.log(
          "Service Worker geregistreerd:",
          registration.scope
        );

      } catch (error) {
        console.error(
          "Service Worker registreren mislukt:",
          error
        );
      }
    }
  );
}


