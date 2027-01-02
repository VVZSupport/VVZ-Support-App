
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://vvzsupport.github.io",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function base64url(input) {
  const bytes = typeof input === "string"
    ? new TextEncoder().encode(input)
    : input;

  let binary = "";
  bytes.forEach(b => binary += String.fromCharCode(b));

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function pemToBytes(pem) {
  const clean = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, "")
    .replace(/-----END PRIVATE KEY-----/, "")
    .replace(/\s/g, "");

  const binary = atob(clean);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

async function getGoogleAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);

  const header = base64url(JSON.stringify({
    alg: "RS256",
    typ: "JWT",
  }));

  const claim = base64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));

  const unsigned = `${header}.${claim}`;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(serviceAccount.private_key),
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256",
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned)
  );

  const jwt = `${unsigned}.${base64url(
    new Uint8Array(signature)
  )}`;

  const result = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      }),
    }
  );

  const data = await result.json();

  if (!result.ok || !data.access_token) {
    throw new Error(
      `Google-toegang mislukt (HTTP ${result.status}).`
    );
  }

  return data.access_token;
}

async function googleRequest(url, accessToken) {
  const result = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const text = await result.text();

  let data = {};

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Firebase gaf geen geldig antwoord.");
  }

  if (!result.ok) {
    throw new Error(
      `Firebase-aanvraag mislukt (HTTP ${result.status}): ` +
      (data.error?.message || "Onbekende fout")
    );
  }

  return data;
}

/* =====================================================
   FIRESTORE-HULPFUNCTIES
===================================================== */

function getStringField(document, fieldName) {
  return document.fields?.[fieldName]?.stringValue || "";
}

function getArrayField(document, fieldName) {
  const values =
    document.fields?.[fieldName]?.arrayValue?.values || [];

  return values
    .map(item => item.stringValue)
    .filter(value => typeof value === "string");
}

async function getMatch(
  accessToken,
  projectId,
  matchId
) {
  const url =
    `https://firestore.googleapis.com/v1/projects/${projectId}` +
    `/databases/(default)/documents/liveMatches/` +
    encodeURIComponent(matchId);

  return googleRequest(url, accessToken);
}

/* =====================================================
   PUSHMELDING VERSTUREN
===================================================== */

async function sendPush(
  accessToken,
  projectId,
  token,
  message,
  matchId,
  teamId,
  teamName
) {
  const result = await fetch(
    `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token,
          notification: {
            title: "VVZ Support",
            body: message,
          },
          data: {
            matchId: String(matchId),
            teamId: String(teamId),
            teamName: String(teamName || ""),
            url: "https://vvzsupport.github.io/VVZ-Support-App/#team/" +
              encodeURIComponent(teamId),
          },
        },
      }),
    }
  );

  const responseText = await result.text();

  if (!result.ok) {
    console.error(
      "FCM verzendfout:",
      result.status,
      responseText
    );
  } else {
    console.log(
      "FCM bericht geaccepteerd:",
      responseText
    );
  }

  return result.ok;
}

/* =====================================================
   HOOFDPROGRAMMA
===================================================== */

export default {
  async fetch(request, env) {
    let currentStage = "start";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders,
      });
    }

    if (request.method !== "POST") {
      return response({
        error: "Methode niet toegestaan.",
      }, 405);
    }

    try {
      currentStage = "inloggen-controleren";

      const authorization =
        request.headers.get("Authorization") || "";

      const idToken = authorization.replace(
        /^Bearer\s+/i,
        ""
      );

      if (!idToken) {
        return response({
          error: "Je bent niet ingelogd.",
        }, 401);
      }

      if (
        !env.FIREBASE_SERVICE_ACCOUNT_JSON ||
        !env.FIREBASE_WEB_API_KEY
      ) {
        return response({
          error: "Serverinstellingen ontbreken.",
        }, 500);
      }

      currentStage = "service-account";

      const serviceAccount = JSON.parse(
        env.FIREBASE_SERVICE_ACCOUNT_JSON
      );

      const projectId = serviceAccount.project_id;

      if (projectId !== "vvz-support") {
        return response({
          error: "Onjuist Firebase-project.",
        }, 500);
      }

      currentStage = "bericht-controleren";

      const body = await request.json();
      const matchId = String(body.matchId || "").trim();
      const message = String(body.message || "").trim();

      if (
        !matchId ||
        !message ||
        message.length > 300
      ) {
        return response({
          error: "Wedstrijd of bericht ontbreekt.",
        }, 400);
      }

      currentStage = "firebase-login-controleren";

      const authResult = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${env.FIREBASE_WEB_API_KEY}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ idToken }),
        }
      );

      const authData = await authResult.json();
      const user = authData.users?.[0];

      if (!authResult.ok || !user?.localId) {
        return response({
          error: "Inloggen is niet geldig.",
        }, 401);
      }

      currentStage = "google-access-token";

      const accessToken =
        await getGoogleAccessToken(serviceAccount);

      currentStage = "admin-controle";

      const adminUrl =
        `https://firestore.googleapis.com/v1/projects/${projectId}` +
        `/databases/(default)/documents/Admins/${user.localId}`;

      const adminDoc = await googleRequest(
        adminUrl,
        accessToken
      );

      const role = getStringField(adminDoc, "Role");

      if (!["Owner", "Admin"].includes(role)) {
        return response({
          error: "Geen beheerderstoegang.",
        }, 403);
      }

      /* WEDSTRIJD OPHALEN EN TEAM CONTROLEREN */

      currentStage = "wedstrijd-team-ophalen";

      const matchDoc = await getMatch(
        accessToken,
        projectId,
        matchId
      );

      const teamId = getStringField(matchDoc, "teamId");
      const teamName = getStringField(matchDoc, "teamName");

      if (!teamId) {
        return response({
          success: false,
          error: "Deze wedstrijd is nog niet aan een team gekoppeld.",
          details: "Koppel de wedstrijd aan een team voordat je een pushmelding verstuurt.",
        }, 400);
      }

      /* APPARATEN OPHALEN */

      currentStage = "devices-ophalen";

      let documents = [];
      let pageToken = "";

      do {
        const url = new URL(
          `https://firestore.googleapis.com/v1/projects/${projectId}` +
          `/databases/(default)/documents/devices`
        );

        url.searchParams.set("pageSize", "1000");

        if (pageToken) {
          url.searchParams.set("pageToken", pageToken);
        }

        const page = await googleRequest(
          url.toString(),
          accessToken
        );

        documents = documents.concat(
          page.documents || []
        );

        pageToken = page.nextPageToken || "";
      } while (pageToken);

      /* ALLEEN VOLGERS VAN DIT TEAM SELECTEREN */

      const followers = documents
        .map(document => ({
          name: document.name,
          token: getStringField(document, "token"),
          followedTeams: getArrayField(
            document,
            "followedTeams"
          ),
        }))
        .filter(device =>
          device.token &&
          device.followedTeams.includes(teamId)
        );

      /* PUSH NAAR DE GESELECTEERDE VOLGERS */

      currentStage = "push-versturen";

      let sent = 0;
      let failed = 0;

      for (const device of followers) {
        try {
          const success = await sendPush(
            accessToken,
            projectId,
            device.token,
            message,
            matchId,
            teamId,
            teamName
          );

          if (success) {
            sent++;
          } else {
            failed++;
          }
        } catch (error) {
          console.error(
            "Push naar apparaat mislukt:",
            error
          );

          failed++;
        }
      }

      return response({
        success: true,
        teamId,
        teamName,
        sent,
        failed,
        attempted: followers.length,
        message: followers.length
          ? "Melding alleen naar volgers van dit team verstuurd."
          : "Er zijn nog geen apparaten die dit team volgen.",
      });

    } catch (error) {
      console.error(
        "VVZ Push fout:",
        currentStage,
        error
      );

      return response({
        success: false,
        error: "Internal",
        stage: currentStage,
        details: String(error?.message || error),
      }, 500);
    }
  },
};
