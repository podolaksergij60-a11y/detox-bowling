// Firebase Realtime Database Lobby Sync Module for detox-bowling (index.html)
// Заміни URL нижче на реальний адрес твоєї Firebase Realtime Database
const FIREBASE_DB_URL = "https://YOUR_PROJECT-default-rtdb.firebaseio.com";

function getDbBaseUrl() {
  const base = (FIREBASE_DB_URL || "").trim().replace(/\/+$/, "");
  if (!base || base.includes("YOUR_PROJECT")) {
    throw new Error("Не вказано реальний FIREBASE_DB_URL у bowling-lobby-sync.js");
  }
  return base;
}

function lobbyEndpoint(lobbyId) {
  return `${getDbBaseUrl()}/lobbies/${encodeURIComponent(lobbyId)}.json`;
}

export function getLobbyIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("lobby") || params.get("duel") || null;
}

export async function createLobby(lobbyId, hostName = "Гравець 1") {
  if (!lobbyId) throw new Error("Не вказано ID лобі");

  const payload = {
    id: lobbyId,
    host: hostName,
    guest: null,
    status: "waiting",
    turn: "host",
    frame: 1,
    scores: { host: 0, guest: 0 },
    lastThrow: null,
    updatedAt: Date.now(),
  };

  const res = await fetch(lobbyEndpoint(lobbyId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Помилка створення лобі (${res.status})`);
  }

  return payload;
}

export async function joinLobby(lobbyId, guestName = "Гравець 2") {
  if (!lobbyId) throw new Error("Не вказано ID лобі");

  const getRes = await fetch(lobbyEndpoint(lobbyId));
  if (!getRes.ok) {
    throw new Error(`Помилка читання лобі (${getRes.status})`);
  }

  const current = await getRes.json();
  if (!current) {
    throw new Error("Лобі не знайдено");
  }

  const patch = {
    guest: guestName,
    status: current.host ? "ready" : "waiting",
    updatedAt: Date.now(),
  };

  const patchRes = await fetch(lobbyEndpoint(lobbyId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });

  if (!patchRes.ok) {
    throw new Error(`Помилка входу в лобі (${patchRes.status})`);
  }

  return { ...current, ...patch };
}

export async function patchLobby(lobbyId, patch) {
  if (!lobbyId) throw new Error("Не вказано ID лобі");

  const res = await fetch(lobbyEndpoint(lobbyId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...patch, updatedAt: Date.now() }),
  });

  if (!res.ok) {
    throw new Error(`Помилка оновлення лобі (${res.status})`);
  }

  return res.json();
}

export function watchLobby(lobbyId, onUpdate, onError) {
  if (!lobbyId) throw new Error("Не вказано ID лобі");

  let currentState = null;
  let closed = false;
  const es = new EventSource(lobbyEndpoint(lobbyId));

  es.addEventListener("put", (event) => {
    if (closed) return;
    try {
      const parsed = JSON.parse(event.data);
      if (!parsed) return;

      if (parsed.path === "/" || !parsed.path) {
        currentState = parsed.data || null;
        onUpdate(currentState);
        return;
      }

      if (currentState && typeof currentState === "object") {
        const key = String(parsed.path).replace(/^\//, "");
        if (key) {
          currentState = { ...currentState, [key]: parsed.data };
          onUpdate(currentState);
        }
      }
    } catch (err) {
      if (onError) onError(err);
    }
  });

  es.addEventListener("patch", (event) => {
    if (closed) return;
    try {
      const parsed = JSON.parse(event.data);
      if (parsed && parsed.data && typeof parsed.data === "object") {
        currentState = { ...(currentState || {}), ...parsed.data };
        onUpdate(currentState);
      }
    } catch (err) {
      if (onError) onError(err);
    }
  });

  es.onerror = (err) => {
    if (!closed && onError) {
      onError(err);
    }
  };

  return () => {
    closed = true;
    es.close();
  };
}
