# Netlify Unwrapped — submission (week 1)

Submit at https://www.netlify.com/unwrapped/submit/ (sign in with the Netlify account that owns the site).
Deadline: Monday 2026-12-07 23:59 PT = **2026-12-08 07:59 UTC**. No production deploys after that until winners (2026-12-18).

| Field | Answer |
| --- | --- |
| Name | 0xmaxzz |
| Email | (the email on your Netlify account) |
| App name | Yoink! |
| One-line description | A live white-elephant gift swap: wrap a gift, unwrap a mystery box, or yoink the gift you really want, from any phone. |
| Live Netlify site URL | https://yoink-gift-swap.netlify.app |
| Netlify team | rimurut12x-droid’s team |
| Theme | Gifting or games (week 1) |
| Netlify primitive | Netlify Server |
| How the app uses it | One long-lived Netlify Server process is the whole game backend: it holds every party in memory, keeps a WebSocket open to every player (upgradeWebSocket), and runs the 30-second turn clock and the elf bots on a timer. onShutdown saves every room to Netlify Blobs and closes sockets with 1012, onStart restores them, so a party survives scale-to-zero and redeploys; onHealthCheck reports sockets, rooms and games. |
| Code link (optional) | https://github.com/rimurut12x-droid/yoink-gift-swap |
| Demo video (if asked / for social) | https://youtu.be/v3WdRJVlmUs |
| X handle | @0xmaxzz |

## Longer description (if there is a free-text field)

Yoink! turns the classic holiday white-elephant gift swap into a real-time party game. Everyone wraps one gift and nobody sees what's inside. On your turn you unwrap a mystery box from under the tree or yoink an unwrapped gift from someone else, and the person you robbed goes next, with no take-backs. A gift yoinked three times is locked. When everything is open, the first player gets a final yoink, and the party hands out awards: Grinch of the night, Most robbed, Hottest gift and Most loved. Friends join from their phones with a 4-letter code; short on people, you can fill the table with elf bots that go after the most-hearted gifts.

The backend is a single Netlify Server entry file. It needs a long-lived process: WebSockets to every player, authoritative game state in memory, and timers that keep the game moving (turn clock, bots) even when nobody is clicking. Lifecycle hooks make it robust: onShutdown snapshots rooms to Netlify Blobs and closes sockets with code 1012 so clients reconnect at once, and onStart restores them on the next instance. The footer shows the live instance id, uptime, rooms in memory, open sockets, and how many rooms were restored from Blobs on boot.

## Social post (optional, #NetlifyUnwrapped)

> Made Yoink!, a live white-elephant gift swap for the holidays. Wrap a gift, unwrap a mystery, or yoink the good stuff from your friends. One Netlify Server process runs every party over WebSockets, and lifecycle hooks save the game to Blobs when it scales to zero. #NetlifyUnwrapped
> https://yoink-gift-swap.netlify.app
