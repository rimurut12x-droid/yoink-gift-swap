// Yoink! client. One WebSocket to the Netlify Server instance that owns the room.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const pid = (() => {
  let id = localStorage.getItem("yoink.pid");
  if (!id || !/^[a-z0-9]{6,20}$/.test(id)) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("") + "x";
    localStorage.setItem("yoink.pid", id);
  }
  return id;
})();

let ws = null;
let code = null;
let state = null;
let lastSeq = 0;
let firstState = true;
let muted = localStorage.getItem("yoink.muted") === "1";
let chosenEmoji = "🎁";
let skew = 0; // server clock minus local clock

// ---------- sound (tiny WebAudio synth, no assets) ----------
let ac;
function tone(freqs, dur = 0.12, type = "triangle", gap = 0.07, vol = 0.12) {
  if (muted) return;
  try {
    ac ??= new AudioContext();
    freqs.forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.value = f;
      const t = ac.currentTime + i * gap;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur);
    });
  } catch {}
}
const sfx = {
  open: () => tone([523, 659, 784, 1046], 0.18),
  yoink: () => tone([880, 440, 220], 0.16, "sawtooth", 0.06, 0.08),
  turn: () => tone([660, 990], 0.12, "sine"),
  done: () => tone([523, 659, 784, 659, 784, 1046], 0.2, "triangle", 0.11),
  pop: () => tone([1200], 0.05, "sine", 0, 0.05),
};
$("mute").textContent = muted ? "🔇" : "🔊";
$("mute").onclick = () => {
  muted = !muted;
  localStorage.setItem("yoink.muted", muted ? "1" : "0");
  $("mute").textContent = muted ? "🔇" : "🔊";
};

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.h);
  toast.h = setTimeout(() => t.classList.remove("show"), 2600);
}

// ---------- routing ----------
function route() {
  const m = location.pathname.match(/^\/r\/([A-Za-z]{4})\/?$/);
  if (m) enterRoom(m[1].toUpperCase());
  else showHome();
}

function showHome() {
  $("home").hidden = false;
  $("room").hidden = true;
  $("reactions").hidden = true;
  fetch("/api/stats").then((r) => r.json()).then(showServer).catch(() => ($("serverInfo").textContent = "Party server is waking up…"));
}

$("host").onclick = async () => {
  $("host").disabled = true;
  try {
    const r = await fetch("/api/rooms", { method: "POST" });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    history.pushState({}, "", `/r/${j.code}`);
    route();
  } catch (e) {
    $("homeErr").textContent = e.message || "Could not start a party.";
  } finally {
    $("host").disabled = false;
  }
};

$("joinForm").onsubmit = async (e) => {
  e.preventDefault();
  const c = $("codeInput").value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(c)) return ($("homeErr").textContent = "Codes are 4 letters.");
  const r = await fetch(`/api/rooms/${c}`);
  if (!r.ok) return ($("homeErr").textContent = (await r.json()).error);
  history.pushState({}, "", `/r/${c}`);
  route();
};

window.onpopstate = route;

// ---------- room ----------
function enterRoom(c) {
  code = c;
  $("home").hidden = true;
  $("room").hidden = false;
  $("reactions").hidden = false;
  $("roomCode").textContent = c;
  document.title = `Yoink! · ${c}`;
  connect();
}

function connect() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/api/ws?room=${code}&pid=${pid}`);
  $("status").textContent = "Connecting…";
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.t === "state") {
      if (msg.now) skew = msg.now - Date.now();
      if (msg.server) showServer(msg.server);
      render(msg.state);
    } else if (msg.t === "error") {
      toast(msg.msg);
    } else if (msg.t === "react") {
      floatEmoji(msg.emoji);
    } else if (msg.t === "gone") {
      ws.onclose = null;
      toast("That party doesn't exist (or it ended a while ago).");
      setTimeout(() => {
        history.pushState({}, "", "/");
        route();
      }, 1500);
    }
  };
  ws.onclose = (ev) => {
    $("status").textContent = "Reconnecting…";
    if (ev.code === 4004) return;
    setTimeout(connect, ev.code === 1012 ? 0 : 1200);
  };
}

function sendMsg(m) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
}

function showServer(s) {
  const up = s.upSec < 120 ? `${s.upSec}s` : `${Math.round(s.upSec / 60)}m`;
  $("serverInfo").innerHTML = `Party server instance <b>${esc(s.instance)}</b> · up ${up} · <b>${s.rooms}</b> rooms in memory · <b>${s.online}</b> live sockets${s.restored ? ` · ${s.restored} restored from Blobs on boot` : ""}`;
}

// ---------- join form ----------
const EMOJIS = ["🎁", "🧦", "🍪", "🕯️", "🎧", "📚", "🧸", "🪴", "☕", "🎮", "🧣", "🍫", "🎲", "🦆"];
$("emojiPick").innerHTML = EMOJIS.map((e, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-e="${e}">${e}</button>`).join("");
$("emojiPick").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  chosenEmoji = b.dataset.e;
  for (const x of $("emojiPick").children) x.setAttribute("aria-checked", String(x === b));
};
$("nameInput").value = localStorage.getItem("yoink.name") ?? "";
$("wrapForm").onsubmit = (e) => {
  e.preventDefault();
  localStorage.setItem("yoink.name", $("nameInput").value.trim());
  sendMsg({ t: "join", name: $("nameInput").value, label: $("giftInput").value, note: $("noteInput").value, emoji: chosenEmoji });
};

$("copyLink").onclick = async () => {
  const url = `${location.origin}/r/${code}`;
  try {
    await navigator.clipboard.writeText(url);
    toast("Invite link copied!");
  } catch {
    toast(url);
  }
};
$("addBot").onclick = () => sendMsg({ t: "bot" });
$("startBtn").onclick = () => sendMsg({ t: "start" });
$("keepBtn").onclick = () => sendMsg({ t: "keep" });
$("reactions").onclick = (e) => {
  const b = e.target.closest("button");
  if (b) sendMsg({ t: "react", emoji: b.dataset.e });
};

function floatEmoji(e) {
  const f = document.createElement("div");
  f.className = "floater";
  f.textContent = e;
  f.style.left = `${10 + Math.random() * 80}%`;
  f.style.setProperty("--r", `${Math.round(Math.random() * 60 - 30)}deg`);
  $("floaters").appendChild(f);
  sfx.pop();
  setTimeout(() => f.remove(), 2500);
}

// ---------- render ----------
const nameOf = (id) => state.players.find((p) => p.id === id)?.name ?? "Someone";
const giftOf = (id) => state.gifts.find((g) => g.id === id);

function boxHTML(g, { can = false, big = false } = {}) {
  const [c1, c2] = g.wrap.colors;
  const ribbon = g.wrap.ribbon === "gold" ? "#f2c14e" : "#dfe6ea";
  const tag = g.mine ? `<span class="tag">yours</span>` : "";
  return `<button class="box ${g.wrap.pattern} ${can ? "can" : ""} ${big ? "big-box" : ""}" ${can ? "" : "disabled"} data-open="${g.id}"
    style="--c1:${c1};--c2:${c2};--ribbon:${ribbon}" aria-label="${can ? "Unwrap this gift" : "Wrapped gift"}"><span class="bow">🎀</span>${tag}</button>`;
}

function render(s) {
  const prev = state;
  state = s;
  const me = s.players.find((p) => p.id === pid);
  const myTurn = s.active === pid;
  const moves = s.moves ?? { open: [], yoink: [], canKeep: false };

  // moments (skip the first state after (re)connecting)
  if (s.lastEvent && s.lastEvent.seq > lastSeq && !firstState) moment(s.lastEvent);
  if (s.lastEvent) lastSeq = s.lastEvent.seq;
  if (myTurn && prev?.active !== pid && !firstState) sfx.turn();
  firstState = false;

  // status
  const phaseText = { lobby: "Waiting for guests", play: "Swap in progress", final: "Final yoink!", done: "That's a wrap" }[s.phase];
  $("status").textContent = `${phaseText} · ${s.players.length} ${s.players.length === 1 ? "guest" : "guests"}${me ? "" : " · you're watching"}`;

  // join panel
  $("joinPanel").hidden = !(s.phase === "lobby" && !me);

  // lobby controls
  $("lobbyActions").hidden = !(s.phase === "lobby" && me);
  const isHost = s.hostId === pid;
  $("startBtn").hidden = !isHost;
  $("startBtn").disabled = s.players.length < 3;
  $("lobbyHint").textContent = isHost
    ? s.players.length < 3
      ? "You need at least 3 players. Share the link, or add elf bots."
      : "Everyone in? Hit start."
    : `Waiting for ${nameOf(s.hostId)} to start the swap.`;

  // turn banner
  const playing = s.phase === "play" || s.phase === "final";
  $("turnBanner").hidden = !playing;
  $("turnBanner").classList.toggle("mine", myTurn);
  if (playing) {
    if (s.phase === "final") {
      $("turnTitle").textContent = myTurn ? "Final yoink! Swap with anyone, or keep yours." : `${nameOf(s.active)} has the final yoink…`;
      $("turnSub").textContent = "One swap, then the party's over.";
    } else {
      const chained = s.blocked ? giftOf(s.blocked) : null;
      $("turnTitle").textContent = myTurn ? "Your turn! Unwrap a gift or yoink one." : `${nameOf(s.active)} is choosing…`;
      $("turnSub").textContent = chained ? `${nameOf(s.active)} just got robbed of ${chained.emoji} ${chained.label}, no take-backs.` : `Turn ${s.turnIdx + 1} of ${s.order.length}`;
    }
    $("keepBtn").hidden = !(myTurn && moves.canKeep);
  }

  // pile
  const closed = s.gifts.filter((g) => !g.opened);
  $("pileCount").textContent = `(${closed.length})`;
  $("pile").innerHTML = closed.length
    ? closed.map((g) => boxHTML(g, { can: myTurn && moves.open.includes(g.id) })).join("")
    : `<p class="hint">All unwrapped!</p>`;

  // table
  const order = s.order.length ? s.order : s.players.map((p) => p.id);
  $("table").innerHTML = order
    .map((id, i) => {
      const p = s.players.find((x) => x.id === id);
      const g = p.holding ? giftOf(p.holding) : null;
      const canYoink = g && myTurn && moves.yoink.includes(g.id);
      const isBlocked = g && myTurn && s.blocked === g.id;
      const pips = g ? `<span class="pips" title="Yoinked ${g.yoinks} of ${s.maxYoinks}">${Array.from({ length: s.maxYoinks }, (_, k) => `<i class="${k < g.yoinks ? "on" : ""}"></i>`).join("")}</span>` : "";
      return `<div class="seat ${s.active === id ? "active" : ""} ${id === pid ? "me" : ""} ${canYoink ? "can-yoink" : ""}">
        <div class="who"><span class="dot ${p.bot || p.connected ? "" : "off"}"></span>${esc(p.name)}${p.bot ? " <small>bot</small>" : ""}${id === pid ? " <small>you</small>" : ""}<span class="order">${s.order.length ? "#" + (i + 1) : ""}</span></div>
        ${g ? `<div class="held"><div><div class="em">${esc(g.emoji)}</div><div class="lbl">${esc(g.label)}</div>${g.note ? `<div class="note">${esc(g.note)}</div>` : ""}</div></div>` : `<div class="held empty">${s.phase === "lobby" ? "Gift wrapped ✓" : "Empty-handed"}</div>`}
        ${g ? `<div class="seat-foot">${pips}${g.locked ? `<span class="lock" title="Locked">🔒</span>` : ""}<button class="heart ${g.hearted ? "on" : ""}" data-heart="${g.id}" ${me ? "" : "disabled"}>❤ ${g.hearts}</button></div>` : ""}
        ${canYoink ? `<button class="yoink-btn" data-yoink="${g.id}">YOINK!</button>` : ""}
        ${isBlocked ? `<div class="blocked-note">No take-backs</div>` : ""}
      </div>`;
    })
    .join("");

  // feed
  $("feed").innerHTML = s.log.slice().reverse().map((l) => `<li>${esc(l.text)}</li>`).join("");

  // awards
  $("awards").hidden = s.phase !== "done";
  if (s.phase === "done") renderAwards(s);
}

function renderAwards(s) {
  const a = s.awards ?? {};
  const card = (t, v) => `<div class="award"><div class="t">${t}</div><div class="v">${v}</div></div>`;
  const cards = [
    a.grinch && card("Grinch of the night", `${esc(nameOf(a.grinch.player))} · ${a.grinch.n} yoinks`),
    a.victim && card("Most robbed", `${esc(nameOf(a.victim.player))} · ${a.victim.n} times`),
    a.hottest && card("Hottest gift", `${esc(giftOf(a.hottest.gift).emoji)} ${esc(giftOf(a.hottest.gift).label)}`),
    a.loved && card("Most loved", `${esc(giftOf(a.loved.gift).emoji)} ${esc(giftOf(a.loved.gift).label)} · ❤ ${a.loved.n}`),
  ].filter(Boolean);
  const reveal = s.gifts
    .map((g) => `<div>${esc(g.emoji)} <b>${esc(g.label)}</b><br/>brought by ${esc(nameOf(g.from))} → went home with <b>${esc(nameOf(g.holder))}</b></div>`)
    .join("");
  $("awards").innerHTML = `<h2>That's a wrap! 🎄</h2><div class="award-grid">${cards.join("") || card("Peaceful party", "Nobody yoinked anything. Suspicious.")}</div>
    <h3 class="sec" style="color:#6d6457">Who brought what</h3><div class="reveal">${reveal}</div>
    <p style="margin-top:20px"><a class="btn btn-red" href="/" style="text-decoration:none;display:inline-block">Host another party</a></p>`;
}

document.addEventListener("click", (e) => {
  const o = e.target.closest("[data-open]");
  if (o && !o.disabled) return sendMsg({ t: "open", gift: o.dataset.open });
  const y = e.target.closest("[data-yoink]");
  if (y) return sendMsg({ t: "yoink", gift: y.dataset.yoink });
  const h = e.target.closest("[data-heart]");
  if (h && !h.disabled) return sendMsg({ t: "heart", gift: h.dataset.heart });
});

// ---------- big moments ----------
let momentTimer;
function moment(ev) {
  const stage = $("stage");
  let html = "";
  let ms = 2300;
  if (ev.type === "open") {
    const g = giftOf(ev.gift);
    if (!g) return;
    html = `<div class="moment"><div id="m-box">${boxHTML(g, { big: true })}</div>
      <div id="m-in" hidden><div class="burst">${esc(g.emoji)}</div><h2>${esc(g.label)}</h2><p>${esc(nameOf(ev.by))} unwrapped it${g.note ? ` · “${esc(g.note)}”` : ""}</p></div></div>`;
    setTimeout(() => {
      const b = document.getElementById("m-box");
      const i = document.getElementById("m-in");
      if (b && i) {
        b.hidden = true;
        i.hidden = false;
        sfx.open();
      }
    }, 750);
    ms = 2600;
  } else if (ev.type === "yoink") {
    const g = giftOf(ev.gift);
    if (!g) return;
    html = `<div class="moment"><div class="stamp">YOINK!</div>
      <div class="swap">${esc(nameOf(ev.by))} took ${esc(g.emoji)} <b>${esc(g.label)}</b> from ${esc(nameOf(ev.from))}${ev.final ? " in the final swap" : ""}</div>
      ${ev.from === pid ? `<p style="margin-top:10px">You've been robbed. Your move!</p>` : ""}</div>`;
    sfx.yoink();
  } else if (ev.type === "start") {
    html = `<div class="moment"><div class="burst">🎄</div><h2>Let the swap begin!</h2><p>${esc(nameOf(state.active))} goes first.</p></div>`;
    sfx.turn();
    ms = 1800;
  } else if (ev.type === "final") {
    html = `<div class="moment"><div class="burst">⚡</div><h2>Final yoink!</h2><p>${esc(nameOf(state.active))} can swap with anyone.</p></div>`;
    ms = 2000;
  } else if (ev.type === "done") {
    html = `<div class="moment"><div class="burst">🎉</div><h2>That's a wrap!</h2></div>`;
    sfx.done();
    ms = 1800;
  } else return;
  stage.innerHTML = html;
  stage.hidden = false;
  clearTimeout(momentTimer);
  momentTimer = setTimeout(() => (stage.hidden = true), ms);
}
$("stage").onclick = () => ($("stage").hidden = true);

// ---------- turn clock ----------
setInterval(() => {
  if (!state?.turnEndsAt || $("turnBanner").hidden) return;
  const left = Math.max(0, state.turnEndsAt - (Date.now() + skew));
  $("ringText").textContent = Math.ceil(left / 1000);
  $("ringFg").style.strokeDashoffset = String(100.5 * (1 - left / 30000));
}, 250);

route();
