# Yoink! — the live gift swap

**Bring a gift. Unwrap a mystery. Yoink the good stuff.**

Yoink! is a real-time white-elephant gift swap you play in the browser. Everyone wraps one gift. On your turn you either unwrap a mystery box from under the tree, or *yoink* an unwrapped gift from someone else. The person you robbed goes next. A gift that's been yoinked three times is locked. When everything is open, the first player gets one final yoink, and then the party hands out awards: Grinch of the night, Most robbed, Hottest gift and Most loved.

Play with friends on any phone (share the 4-letter code), or fill the empty seats with elf bots and play solo.

- **Live app:** https://yoink-gift-swap.netlify.app
- **Demo video:** https://youtu.be/v3WdRJVlmUs
- Built for Netlify Unwrapped, week 1 (gifting or games), on **Netlify Server**.

## How it uses Netlify Server

The whole game backend is one file, [`netlify/server/index.mjs`](netlify/server/index.mjs), running as a long-lived Netlify Server process. It does things a serverless function can't:

| Server feature | What Yoink! does with it |
| --- | --- |
| **WebSockets** (`upgradeWebSocket`) | Every player holds one socket to `/api/ws`. Unwraps, yoinks, hearts and emoji reactions reach everyone in the room instantly. |
| **In-memory state** | All rooms live in a `Map` inside the process. The authoritative game state, turn order and rules run on the server, so nobody can cheat from the browser. |
| **Long-running timers** | A 400 ms game clock runs the 30-second turn timer (auto-play when time runs out) and the elf bots, who pick gifts based on how many hearts they have. No client has to be online for the game to keep moving. |
| **`onShutdown`** | When the instance scales to zero or a new deploy replaces it, every room is written to **Netlify Blobs**, then sockets are closed with code `1012` so clients reconnect at once. |
| **`onStart`** | A fresh instance reloads every recent room from Blobs before it takes traffic, so a party survives the server going to sleep. |
| **`onHealthCheck`** | Reports socket utilization plus `rooms`, `players_online` and `games_finished` as named metrics. |
| **`config`** | `path: "/api/*"` keeps static files on the CDN; `scale: { max: 1 }` keeps every room in one process. |

The footer of the app shows the live instance: its id, uptime, rooms in memory, open sockets, and how many rooms it restored from Blobs on boot.

Game rules live in a pure module, [`netlify/server/game.mjs`](netlify/server/game.mjs), with unit tests in [`tests/`](tests/).

## Run it locally

Needs Node.js 24+ and Netlify CLI 27.17+ (installed as a dev dependency).

```bash
npm install
npx netlify dev
```

Open http://localhost:8888, host a party, add three elf bots and start the swap.

```bash
npm test
```

## Deploy

```bash
npx netlify deploy --prod
```

Netlify finds `netlify/server/index.mjs`, bundles it, and deploys it with the static frontend in `public/`.

## Project layout

```
public/               static frontend (HTML, CSS, vanilla JS, no build step)
netlify/server/
  index.mjs           Netlify Server entry: HTTP + WebSockets + lifecycle hooks
  game.mjs            pure game rules (open, yoink, lock, final swap, bots, awards)
tests/                node:test unit tests for the rules
netlify.toml          publish dir, Node 24, /r/* room links
```

## License

MIT
