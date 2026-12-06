import { test } from "node:test";
import assert from "node:assert/strict";
import * as G from "../netlify/server/game.mjs";

function seeded(seed = 42) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

function setup(n = 4) {
  const rand = seeded();
  const room = G.createRoom("TEST", 0);
  G.addPlayer(room, { id: "h", name: "Host", giftLabel: "Scarf", giftEmoji: "🧣" }, rand, 0);
  for (let i = 1; i < n; i++) G.addBot(room, rand, 0);
  G.startGame(room, "h", rand, 0);
  return { room, rand };
}

test("join validation", () => {
  const room = G.createRoom("ABCD", 0);
  assert.throws(() => G.addPlayer(room, { id: "a", name: "", giftLabel: "x" }), G.GameError);
  assert.throws(() => G.addPlayer(room, { id: "a", name: "A", giftLabel: "" }), G.GameError);
  G.addPlayer(room, { id: "a", name: "Ann", giftLabel: "<b>Socks</b>", giftEmoji: "🧦🧦" });
  assert.equal(room.gifts[0].label, "bSocks/b");
  assert.equal(room.gifts[0].emoji, "🧦");
  assert.throws(() => G.addPlayer(room, { id: "b", name: "ann", giftLabel: "x" }), /taken/);
  assert.throws(() => G.startGame(room, "a"), /at least/);
});

test("unopened gifts stay secret except your own", () => {
  const { room } = setup();
  const v = G.view(room, "h");
  for (const g of v.gifts) {
    if (g.mine) assert.equal(g.label, "Scarf");
    else assert.equal(g.label, undefined);
    if (!g.mine) assert.equal(g.from, undefined);
  }
});

test("yoink chain: victim acts next and can't take back", () => {
  const { room } = setup(4);
  const [a, b] = room.order;
  const first = G.legalMoves(room).open[0];
  G.openGift(room, a, first, 1);
  assert.equal(room.active, b);
  G.yoinkGift(room, b, first, 2);
  assert.equal(room.active, a, "victim goes next");
  assert.equal(room.blocked, first);
  assert.throws(() => G.yoinkGift(room, a, first, 3), /take-backs/);
  const next = G.legalMoves(room).open[0];
  G.openGift(room, a, next, 4);
  assert.equal(room.active, room.order[2]);
});

test("gift locks after 3 yoinks", () => {
  const room = G.createRoom("LOCK", 0);
  const rand = seeded(7);
  for (const id of ["a", "b", "c", "d", "e"]) G.addPlayer(room, { id, name: id.toUpperCase(), giftLabel: "g" + id }, rand, 0);
  G.startGame(room, "a", rand, 0);
  const o = room.order;
  const g = G.legalMoves(room).open[0];
  G.openGift(room, o[0], g);
  G.yoinkGift(room, o[1], g); // 1
  G.openGift(room, o[0], G.legalMoves(room).open[0]);
  G.yoinkGift(room, o[2], g); // 2
  G.openGift(room, o[1], G.legalMoves(room).open[0]);
  G.yoinkGift(room, o[3], g); // 3 -> locked
  assert.equal(room.gifts.find((x) => x.id === g).yoinks, 3);
  assert.ok(!G.legalMoves(room).yoink.includes(g));
});

test("full bot game reaches done with everyone holding one gift", () => {
  const rand = seeded(99);
  const room = G.createRoom("BOTS", 0);
  for (let i = 0; i < 6; i++) G.addBot(room, rand, 0);
  room.hostId = room.players[0].id;
  G.startGame(room, room.hostId, rand, 0);
  let t = 0;
  let guard = 0;
  while (room.phase !== "done" && guard++ < 500) {
    t += 60_000;
    G.tick(room, rand, t);
  }
  assert.equal(room.phase, "done");
  const held = room.players.map((p) => p.holding);
  assert.equal(new Set(held).size, room.players.length);
  for (const g of room.gifts) assert.ok(g.opened);
  assert.ok(G.view(room, "x").awards);
});

test("timeout auto-opens for humans and final keep", () => {
  const { room, rand } = setup(3);
  let t = 0;
  let guard = 0;
  while (room.phase !== "done" && guard++ < 200) {
    t += G.TURN_MS + 1;
    G.tick(room, rand, t);
  }
  assert.equal(room.phase, "done");
});

test("hearts toggle and require opened gift", () => {
  const { room } = setup(3);
  const g = G.legalMoves(room).open[0];
  assert.throws(() => G.toggleHeart(room, "h", g), /Unwrap/);
  G.openGift(room, room.active, g);
  G.toggleHeart(room, "h", g);
  assert.equal(G.view(room, "h").gifts.find((x) => x.id === g).hearts, 1);
  G.toggleHeart(room, "h", g);
  assert.equal(G.view(room, "h").gifts.find((x) => x.id === g).hearts, 0);
});
