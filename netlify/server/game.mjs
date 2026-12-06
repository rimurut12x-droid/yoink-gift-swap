// Pure game rules for Yoink! — a white-elephant style gift swap.
// No I/O here, so it can be unit tested and serialized to Netlify Blobs.

export const MAX_PLAYERS = 12;
export const MIN_PLAYERS = 3;
export const MAX_YOINKS = 3; // a gift is "locked" after being yoinked this many times
export const TURN_MS = 30_000;

const WRAP_PATTERNS = ["stripes", "dots", "zigzag", "plaid", "stars", "confetti"];
const WRAP_PALETTES = [
  ["#c8102e", "#f6e7c1"],
  ["#0b6e4f", "#f2c14e"],
  ["#1d3557", "#e9c46a"],
  ["#7b2cbf", "#ffd6ff"],
  ["#e76f51", "#264653"],
  ["#2a9d8f", "#fefae0"],
  ["#d62828", "#003049"],
  ["#ff006e", "#ffbe0b"],
];

export const BOT_NAMES = [
  "Elf Jingle", "Elf Tinsel", "Elf Pudding", "Elf Sprocket",
  "Elf Marzipan", "Elf Nutmeg", "Elf Biscuit", "Elf Glimmer",
];

export const BOT_GIFTS = [
  { emoji: "🧦", label: "Heated socks", note: "Toes deserve joy too." },
  { emoji: "🎧", label: "Noise-cancelling headphones", note: "For family dinners." },
  { emoji: "🪴", label: "A suspiciously healthy cactus", note: "Do not water. Ever." },
  { emoji: "🧁", label: "Cupcake of the month club", note: "Twelve months. Twelve cupcakes." },
  { emoji: "🦆", label: "Rubber duck debugger", note: "Explain your bug to it." },
  { emoji: "🕯️", label: "Candle that smells like a new laptop", note: "Limited edition." },
  { emoji: "🎲", label: "Pocket board game", note: "Arguments included." },
  { emoji: "🧣", label: "Extremely long scarf", note: "Shareable with three friends." },
  { emoji: "🍫", label: "Dark chocolate sampler", note: "Do not let the elves near it." },
  { emoji: "📸", label: "Instant camera", note: "Film not included (classic)." },
  { emoji: "🪁", label: "Winter kite", note: "Bold choice for December." },
  { emoji: "🧩", label: "1000-piece puzzle of a blank wall", note: "Hard mode." },
  { emoji: "☕", label: "Mug that says WORLD'S OKAYEST", note: "Honest gifting." },
  { emoji: "🛼", label: "Glitter roller skates", note: "Sparkle with speed." },
  { emoji: "🎮", label: "Retro handheld console", note: "Preloaded with nostalgia." },
  { emoji: "🌶️", label: "Hot sauce flight", note: "Mild, medium, regret." },
  { emoji: "🧸", label: "Weighted teddy bear", note: "Hugs back, kind of." },
  { emoji: "🎟️", label: "Two tickets to anywhere by train", note: "Pick a direction." },
];

export function makeCode(rand = Math.random) {
  const letters = "BCDFGHJKLMNPQRSTVWXZ";
  let s = "";
  for (let i = 0; i < 4; i++) s += letters[Math.floor(rand() * letters.length)];
  return s;
}

export function makeId(rand = Math.random) {
  return Math.floor(rand() * 2 ** 48).toString(36).padStart(9, "0");
}

function pick(arr, rand) {
  return arr[Math.floor(rand() * arr.length)];
}

export function createRoom(code, now = Date.now()) {
  return {
    code,
    hostId: null,
    phase: "lobby", // lobby | play | final | done
    players: [],
    gifts: [],
    order: [],
    turnIdx: 0,
    active: null,
    blocked: null, // gift id the active player may not take back right now
    turnEndsAt: null,
    nextBotAt: null,
    seq: 0,
    log: [],
    lastEvent: null,
    createdAt: now,
    updatedAt: now,
  };
}

function clean(s, max) {
  return String(s ?? "")
    .replace(/[\u0000-\u001f<>]/g, "")
    .trim()
    .slice(0, max);
}

function firstGrapheme(s) {
  const str = String(s ?? "").trim();
  if (!str) return "🎁";
  try {
    const seg = new Intl.Segmenter("en", { granularity: "grapheme" });
    const first = seg.segment(str)[Symbol.iterator]().next().value;
    return first ? first.segment : "🎁";
  } catch {
    return [...str][0] ?? "🎁";
  }
}

function makeWrap(rand) {
  return { pattern: pick(WRAP_PATTERNS, rand), colors: pick(WRAP_PALETTES, rand), ribbon: rand() < 0.5 ? "gold" : "silver" };
}

function event(room, type, data, now) {
  room.seq += 1;
  room.lastEvent = { seq: room.seq, type, at: now, ...data };
  room.updatedAt = now;
}

function say(room, text, now) {
  room.log.push({ at: now, text });
  if (room.log.length > 40) room.log.shift();
}

const player = (room, id) => room.players.find((p) => p.id === id);
const gift = (room, id) => room.gifts.find((g) => g.id === id);

export function addPlayer(room, { id, name, bot = false, giftLabel, giftEmoji, giftNote }, rand = Math.random, now = Date.now()) {
  if (room.phase !== "lobby") throw new GameError("The swap already started. You can still watch!");
  if (player(room, id)) throw new GameError("You already joined.");
  if (room.players.length >= MAX_PLAYERS) throw new GameError(`This party is full (${MAX_PLAYERS} max).`);
  const n = clean(name, 18);
  const label = clean(giftLabel, 40);
  if (!n) throw new GameError("Pick a name.");
  if (!label) throw new GameError("Describe the gift you're bringing.");
  if (room.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) throw new GameError("That name is taken in this room.");
  const g = {
    id: makeId(rand),
    from: id,
    label,
    emoji: firstGrapheme(giftEmoji),
    note: clean(giftNote, 60),
    wrap: makeWrap(rand),
    opened: false,
    holder: null,
    yoinks: 0,
    hearts: [],
  };
  room.gifts.push(g);
  room.players.push({ id, name: n, bot, connected: !bot, holding: null, yoinksMade: 0, yoinked: 0 });
  if (!room.hostId && !bot) room.hostId = id;
  say(room, `${n} put a wrapped gift under the tree.`, now);
  event(room, "join", { player: id }, now);
  return g;
}

export function addBot(room, rand = Math.random, now = Date.now()) {
  const used = new Set(room.players.map((p) => p.name));
  const name = BOT_NAMES.find((b) => !used.has(b));
  if (!name) throw new GameError("All the elves are busy.");
  const usedGifts = new Set(room.gifts.map((g) => g.label));
  const pool = BOT_GIFTS.filter((g) => !usedGifts.has(g.label));
  const g = pick(pool.length ? pool : BOT_GIFTS, rand);
  const id = "bot_" + makeId(rand);
  addPlayer(room, { id, name, bot: true, giftLabel: g.label, giftEmoji: g.emoji, giftNote: g.note }, rand, now);
  return id;
}

export function startGame(room, byId, rand = Math.random, now = Date.now()) {
  if (room.phase !== "lobby") throw new GameError("Already started.");
  if (byId !== room.hostId) throw new GameError("Only the host can start the swap.");
  if (room.players.length < MIN_PLAYERS) throw new GameError(`Need at least ${MIN_PLAYERS} players. Add an elf!`);
  const order = room.players.map((p) => p.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  room.order = order;
  room.phase = "play";
  room.turnIdx = 0;
  beginTurn(room, order[0], null, now);
  say(room, `The swap is on! ${player(room, order[0]).name} goes first.`, now);
  event(room, "start", {}, now);
}

function beginTurn(room, actorId, blocked, now) {
  room.active = actorId;
  room.blocked = blocked;
  room.turnEndsAt = now + TURN_MS;
  const p = player(room, actorId);
  room.nextBotAt = p?.bot ? now + 3200 + Math.floor(Math.random() * 1500) : null;
}

export function legalMoves(room) {
  const me = player(room, room.active);
  if (!me) return { open: [], yoink: [], canKeep: false };
  if (room.phase === "final") {
    const yoink = room.gifts.filter((g) => g.opened && g.holder !== me.id && g.yoinks < MAX_YOINKS).map((g) => g.id);
    return { open: [], yoink, canKeep: true };
  }
  if (room.phase !== "play") return { open: [], yoink: [], canKeep: false };
  const closed = room.gifts.filter((g) => !g.opened);
  const notMine = closed.filter((g) => g.from !== me.id);
  const open = (notMine.length ? notMine : closed).map((g) => g.id);
  const yoink = room.gifts
    .filter((g) => g.opened && g.holder !== me.id && g.yoinks < MAX_YOINKS && g.id !== room.blocked)
    .map((g) => g.id);
  return { open, yoink, canKeep: false };
}

export function openGift(room, byId, giftId, now = Date.now()) {
  if (room.phase !== "play") throw new GameError("No gifts to open right now.");
  if (byId !== room.active) throw new GameError("Not your turn.");
  if (!legalMoves(room).open.includes(giftId)) throw new GameError("You can't open that one.");
  const g = gift(room, giftId);
  const me = player(room, byId);
  g.opened = true;
  g.holder = me.id;
  me.holding = g.id;
  say(room, `${me.name} unwrapped ${g.emoji} ${g.label}.`, now);
  event(room, "open", { gift: g.id, by: me.id }, now);
  advance(room, now);
}

export function yoinkGift(room, byId, giftId, now = Date.now()) {
  if (room.phase !== "play" && room.phase !== "final") throw new GameError("No yoinking right now.");
  if (byId !== room.active) throw new GameError("Not your turn.");
  if (!legalMoves(room).yoink.includes(giftId)) {
    const g = gift(room, giftId);
    if (g && g.id === room.blocked) throw new GameError("No instant take-backs!");
    if (g && g.yoinks >= MAX_YOINKS) throw new GameError("That gift is locked. It's been yoinked 3 times.");
    throw new GameError("You can't yoink that.");
  }
  const g = gift(room, giftId);
  const me = player(room, byId);
  const victim = player(room, g.holder);
  g.yoinks += 1;
  me.yoinksMade += 1;
  victim.yoinked += 1;
  const locked = g.yoinks >= MAX_YOINKS ? " It's now LOCKED." : "";

  if (room.phase === "final") {
    // Final yoink is a swap: the first player trades their gift for this one.
    const mine = gift(room, me.holding);
    mine.holder = victim.id;
    victim.holding = mine.id;
    g.holder = me.id;
    me.holding = g.id;
    say(room, `FINAL YOINK! ${me.name} swapped ${mine.emoji} for ${victim.name}'s ${g.emoji}.${locked}`, now);
    event(room, "yoink", { gift: g.id, by: me.id, from: victim.id, final: true }, now);
    finish(room, now);
    return;
  }

  g.holder = me.id;
  me.holding = g.id;
  victim.holding = null;
  say(room, `${me.name} YOINKED ${g.emoji} ${g.label} from ${victim.name}!${locked}`, now);
  event(room, "yoink", { gift: g.id, by: me.id, from: victim.id }, now);
  // The victim acts next, but can't immediately take that gift back.
  beginTurn(room, victim.id, g.id, now);
}

export function keepGift(room, byId, now = Date.now()) {
  if (room.phase !== "final") throw new GameError("Nothing to keep yet.");
  if (byId !== room.active) throw new GameError("Not your turn.");
  const me = player(room, byId);
  say(room, `${me.name} kept their gift. Merry everything!`, now);
  event(room, "keep", { by: me.id }, now);
  finish(room, now);
}

function advance(room, now) {
  room.turnIdx += 1;
  if (room.turnIdx < room.order.length) {
    const next = player(room, room.order[room.turnIdx]);
    beginTurn(room, next.id, null, now);
    return;
  }
  // Everyone has a gift. The first player gets the final yoink.
  room.phase = "final";
  const first = player(room, room.order[0]);
  beginTurn(room, first.id, null, now);
  say(room, `All gifts are open. ${first.name} gets the FINAL YOINK.`, now);
  event(room, "final", {}, now);
}

function finish(room, now) {
  room.phase = "done";
  room.active = null;
  room.turnEndsAt = null;
  room.nextBotAt = null;
  say(room, "That's a wrap! 🎄", now);
  event(room, "done", {}, now);
}

export function toggleHeart(room, byId, giftId, now = Date.now()) {
  const g = gift(room, giftId);
  if (!g || !g.opened) throw new GameError("Unwrap it first.");
  if (!player(room, byId)) throw new GameError("Join to vote.");
  const i = g.hearts.indexOf(byId);
  if (i >= 0) g.hearts.splice(i, 1);
  else g.hearts.push(byId);
  room.updatedAt = now;
}

// Bots: love gifts with hearts, love chaos a little.
export function botMove(room, rand = Math.random) {
  const moves = legalMoves(room);
  const me = player(room, room.active);
  const score = (g) => g.hearts.length * 2 + (g.yoinks + 1) * 0.8 + rand() * 3;
  const best = moves.yoink
    .map((id) => gift(room, id))
    .map((g) => ({ g, s: score(g) }))
    .sort((a, b) => b.s - a.s)[0];
  if (room.phase === "final") {
    const mine = gift(room, me.holding);
    if (best && best.s > score(mine) + 1.5) return { type: "yoink", gift: best.g.id };
    return { type: "keep" };
  }
  if (best && (moves.open.length === 0 || (best.s > 3.2 && rand() < 0.6))) return { type: "yoink", gift: best.g.id };
  return { type: "open", gift: pick(moves.open, rand) };
}

// Called on a timer. Runs bot moves and auto-plays for players who ran out of time.
export function tick(room, rand = Math.random, now = Date.now()) {
  if (room.phase !== "play" && room.phase !== "final") return false;
  const me = player(room, room.active);
  if (!me) return false;
  const botDue = me.bot && room.nextBotAt && now >= room.nextBotAt;
  const timedOut = room.turnEndsAt && now >= room.turnEndsAt;
  if (!botDue && !timedOut) return false;
  let move;
  if (me.bot) move = botMove(room, rand);
  else if (room.phase === "final") move = { type: "keep" };
  else {
    const { open } = legalMoves(room);
    move = { type: "open", gift: pick(open, rand) };
    say(room, `⏰ ${me.name} ran out of time, so the tree chose for them.`, now);
  }
  if (move.type === "open") openGift(room, me.id, move.gift, now);
  else if (move.type === "yoink") yoinkGift(room, me.id, move.gift, now);
  else keepGift(room, me.id, now);
  return true;
}

export function awards(room) {
  if (room.phase !== "done") return null;
  const most = (arr, f) => arr.reduce((a, b) => (f(b) > f(a) ? b : a), arr[0]);
  const yoinkiest = most(room.players, (p) => p.yoinksMade);
  const victim = most(room.players, (p) => p.yoinked);
  const hottest = most(room.gifts, (g) => g.yoinks);
  const loved = most(room.gifts, (g) => g.hearts.length);
  return {
    grinch: yoinkiest.yoinksMade ? { player: yoinkiest.id, n: yoinkiest.yoinksMade } : null,
    victim: victim.yoinked ? { player: victim.id, n: victim.yoinked } : null,
    hottest: hottest.yoinks ? { gift: hottest.id, n: hottest.yoinks } : null,
    loved: loved.hearts.length ? { gift: loved.id, n: loved.hearts.length } : null,
  };
}

// What a given viewer is allowed to see. Unopened gifts stay secret,
// and who brought what is only revealed at the end.
export function view(room, viewerId) {
  const done = room.phase === "done";
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    players: room.players.map(({ id, name, bot, connected, holding, yoinksMade, yoinked }) => ({ id, name, bot, connected, holding, yoinksMade, yoinked })),
    gifts: room.gifts.map((g) => {
      const mine = g.from === viewerId;
      const base = { id: g.id, wrap: g.wrap, opened: g.opened, holder: g.holder, yoinks: g.yoinks, locked: g.yoinks >= MAX_YOINKS, hearts: g.hearts.length, hearted: g.hearts.includes(viewerId), mine };
      if (g.opened || done || mine) Object.assign(base, { label: g.label, emoji: g.emoji, note: g.note });
      if (done || mine) base.from = g.from;
      return base;
    }),
    order: room.order,
    turnIdx: room.turnIdx,
    active: room.active,
    blocked: room.blocked,
    turnEndsAt: room.turnEndsAt,
    moves: room.active === viewerId ? legalMoves(room) : null,
    log: room.log.slice(-12),
    lastEvent: room.lastEvent,
    awards: awards(room),
    maxYoinks: MAX_YOINKS,
  };
}

export class GameError extends Error {}
