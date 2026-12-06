// Yoink! party server — one long-lived Netlify Server process holds every
// room in memory, keeps a WebSocket open to every player, runs the turn clock
// and the elf bots, and snapshots rooms to Netlify Blobs so a party survives
// the instance scaling to zero or being replaced by a new deploy.
import { upgradeWebSocket, getWebSockets, onStart, onShutdown, onHealthCheck } from "@netlify/server";
import { getStore } from "@netlify/blobs";
import * as G from "./game.mjs";

const rooms = new Map(); // code -> room (all game state lives here, in memory)
const sockets = new Map(); // code -> Set<{ socket, pid }>
const dirty = new Set(); // room codes waiting to be written to Blobs
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;

const boot = {
  id: Math.random().toString(36).slice(2, 8),
  startedAt: Date.now(),
  restored: 0,
  saves: 0,
  reason: "cold start",
};
let gamesFinished = 0;

const store = () => getStore({ name: "yoink-rooms", consistency: "strong" });

// ---------- lifecycle ----------

onStart(async () => {
  try {
    const { blobs } = await store().list({ prefix: "room/" });
    const now = Date.now();
    await Promise.all(
      blobs.map(async ({ key }) => {
        const room = await store().get(key, { type: "json" });
        if (!room || now - room.updatedAt > ROOM_TTL_MS) return;
        for (const p of room.players) if (!p.bot) p.connected = false;
        rooms.set(room.code, room);
        boot.restored += 1;
      }),
    );
    if (boot.restored) boot.reason = "restored from Blobs";
    console.log(`[yoink] instance ${boot.id} up, restored ${boot.restored} room(s)`);
  } catch (err) {
    console.log(`[yoink] blobs restore skipped: ${err.message}`);
  }
});

onShutdown(async ({ drained }) => {
  console.log(`[yoink] instance ${boot.id} shutting down, saving ${rooms.size} room(s)`);
  for (const code of rooms.keys()) dirty.add(code);
  await flush();
  // 1012 tells clients we're restarting so they reconnect to a fresh instance at once.
  for (const socket of getWebSockets()) socket.close(1012, "Server restarting");
  await drained;
});

onHealthCheck(() => {
  let players = 0;
  for (const set of sockets.values()) players += set.size;
  return {
    utilization: { party_sockets: Math.min(1, players / 180) },
    namedMetrics: { rooms: rooms.size, players_online: players, games_finished: gamesFinished },
  };
});

// ---------- persistence ----------

async function flush() {
  const codes = [...dirty];
  dirty.clear();
  await Promise.all(
    codes.map(async (code) => {
      const room = rooms.get(code);
      try {
        if (room) await store().setJSON(`room/${code}`, room);
        else await store().delete(`room/${code}`);
        boot.saves += 1;
      } catch (err) {
        console.log(`[yoink] save ${code} failed: ${err.message}`);
      }
    }),
  );
}
setInterval(() => dirty.size && flush(), 3000).unref();

// ---------- game clock + bots ----------

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    try {
      const wasDone = room.phase === "done";
      if (G.tick(room, Math.random, now)) {
        if (!wasDone && room.phase === "done") gamesFinished += 1;
        broadcast(room);
      }
    } catch (err) {
      console.log(`[yoink] tick ${room.code}: ${err.message}`);
    }
    if (now - room.updatedAt > ROOM_TTL_MS && !sockets.get(room.code)?.size) {
      rooms.delete(room.code);
      dirty.add(room.code);
    }
  }
}, 400).unref();

// ---------- realtime ----------

function send(socket, msg) {
  if (socket.readyState === 1) socket.send(JSON.stringify(msg));
}

function broadcast(room) {
  dirty.add(room.code);
  for (const { socket, pid } of sockets.get(room.code) ?? []) {
    send(socket, { t: "state", you: pid, now: Date.now(), state: G.view(room, pid), server: serverInfo() });
  }
}

function serverInfo() {
  let online = 0;
  for (const set of sockets.values()) online += set.size;
  return { instance: boot.id, upSec: Math.round((Date.now() - boot.startedAt) / 1000), rooms: rooms.size, online, restored: boot.restored };
}

function setConnected(room, pid) {
  const p = room.players.find((x) => x.id === pid);
  if (!p || p.bot) return;
  const online = [...(sockets.get(room.code) ?? [])].some((c) => c.pid === pid);
  if (p.connected !== online) {
    p.connected = online;
    return true;
  }
}

function handleSocket(req, code, pid) {
  const { socket, response } = upgradeWebSocket(req, { idleTimeout: 30 });
  const conn = { socket, pid };

  socket.onopen = () => {
    const room = rooms.get(code);
    if (!room) {
      send(socket, { t: "gone" });
      socket.close(4004, "No such room");
      return;
    }
    if (!sockets.has(code)) sockets.set(code, new Set());
    sockets.get(code).add(conn);
    setConnected(room, pid);
    broadcast(room);
  };

  socket.onmessage = (event) => {
    const room = rooms.get(code);
    if (!room) return;
    let msg;
    try {
      msg = JSON.parse(String(event.data));
    } catch {
      return;
    }
    const wasDone = room.phase === "done";
    try {
      switch (msg.t) {
        case "join":
          G.addPlayer(room, { id: pid, name: msg.name, giftLabel: msg.label, giftEmoji: msg.emoji, giftNote: msg.note });
          break;
        case "bot":
          if (!room.players.some((p) => p.id === pid)) throw new G.GameError("Join first.");
          G.addBot(room);
          break;
        case "start":
          G.startGame(room, pid);
          break;
        case "open":
          G.openGift(room, pid, msg.gift);
          break;
        case "yoink":
          G.yoinkGift(room, pid, msg.gift);
          break;
        case "keep":
          G.keepGift(room, pid);
          break;
        case "heart":
          G.toggleHeart(room, pid, msg.gift);
          break;
        case "react": {
          const emoji = ["🎉", "😱", "😂", "😈", "❤️", "🎄"].includes(msg.emoji) ? msg.emoji : null;
          if (!emoji) return;
          for (const c of sockets.get(code) ?? []) send(c.socket, { t: "react", emoji, from: pid });
          return;
        }
        default:
          return;
      }
      if (!wasDone && room.phase === "done") gamesFinished += 1;
      broadcast(room);
    } catch (err) {
      if (err instanceof G.GameError) send(socket, { t: "error", msg: err.message });
      else {
        console.log(`[yoink] ${code} ${msg.t}: ${err.stack}`);
        send(socket, { t: "error", msg: "Something went wrong." });
      }
    }
  };

  socket.onclose = () => {
    sockets.get(code)?.delete(conn);
    const room = rooms.get(code);
    if (room && setConnected(room, pid)) broadcast(room);
  };

  return response;
}

// ---------- http ----------

const json = (data, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "no-store" } });

export default async (req) => {
  const url = new URL(req.url);
  const { pathname } = url;

  if (pathname === "/api/ws") {
    if (req.headers.get("upgrade") !== "websocket") return new Response("WebSocket only", { status: 426 });
    const code = String(url.searchParams.get("room") ?? "").toUpperCase();
    const pid = String(url.searchParams.get("pid") ?? "");
    if (!/^[A-Z]{4}$/.test(code) || !/^[a-z0-9]{6,20}$/.test(pid)) return new Response("Bad room or player", { status: 400 });
    return handleSocket(req, code, pid);
  }

  if (pathname === "/api/rooms" && req.method === "POST") {
    if (rooms.size > 500) return json({ error: "Too many parties right now. Try again soon." }, 503);
    let code;
    do code = G.makeCode();
    while (rooms.has(code));
    const room = G.createRoom(code);
    rooms.set(code, room);
    dirty.add(code);
    return json({ code });
  }

  const m = pathname.match(/^\/api\/rooms\/([A-Za-z]{4})$/);
  if (m) {
    const room = rooms.get(m[1].toUpperCase());
    if (!room) return json({ error: "No party with that code." }, 404);
    return json({ code: room.code, phase: room.phase, players: room.players.length });
  }

  if (pathname === "/api/stats") return json(serverInfo());

  return json({ error: "Not found" }, 404);
};

export const config = {
  path: "/api/*",
  scale: { max: 1 }, // all rooms live in one process, so one instance owns them all
};
