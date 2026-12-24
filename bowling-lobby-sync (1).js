// Firebase Realtime Database Lobby Sync Module for detox-bowling (index.html)
const FIREBASE_DB_URL = "https://YOUR_PROJECT-default-rtdb.firebaseio.com";

export function getLobbyIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("lobby") || null;
}

export async function createLobby(lobbyId, hostName) {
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

  await fetch(`${FIREBASE_DB_URL}/lobbies/${encodeURIComponent(lobbyId)}.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  return payload;
}

export async function joinLobby(lobbyId, guestName) {
  const res = await fetch(`${FIREBASE_DB_URL}/lobbies/${encodeURIComponent(lobbyId)}.json`);
  const current = await res.json();
  if (!current) {
    throw new Error("Лобі не знайдено");
  }

  const patch = {
    guest: guestName,
    status: current.host ? "ready" : "waiting",
    updatedAt: Date.now(),
  };

  await fetch(`${FIREBASE_DB_URL}/lobbies/${encodeURIComponent(lobbyId)}.json`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });

  return { ...current, ...patch };
}

export async function patchLobby(lobbyId, patch) {
  await fetch(`${FIREBASE_DB_URL}/lobbies/${encodeURIComponent(lobbyId)}.json`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...patch, updatedAt: Date.now() }),
  });
}

export function watchLobby(lobbyId, onUpdate) {
  const url = `${FIREBASE_DB_URL}/lobbies/${encodeURIComponent(lobbyId)}.json`;
  const es = new EventSource(url);

  es.addEventListener("put", (event) => {
    try {
      const parsed = JSON.parse(event.data);
      if (parsed && parsed.data) {
        onUpdate(parsed.data);
      }
    } catch (_) {}
  });

  es.addEventListener("patch", (event) => {
    try {
      const parsed = JSON.parse(event.data);
      if (parsed && parsed.data) {
        onUpdate((prev) => ({ ...(prev || {}), ...parsed.data }));
      }
    } catch (_) {}
  });

  return () => es.close();
}
