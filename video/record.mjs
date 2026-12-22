// Records a real 2-human + 2-bot game of Yoink! from two browsers (laptop + phone).
import { chromium } from "playwright";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve, normalize, relative } from "node:path";

const BASE = process.argv[2] || "http://localhost:8888";

const OUT = (() => {
  const raw = process.argv[3] || "/tmp/yoink-rec/out";
  const base = "/tmp/yoink-rec";
  const resolved = normalize(resolve(raw));
  const rel = relative(base, resolved);
  if (!rel || rel.startsWith("..") || resolve(base, rel) !== resolved) {
    console.error("rejecting unsafe OUT path:", raw);
    process.exit(1);
  }
  return resolved;
})();
mkdirSync(OUT, { recursive: true });
const exe = `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1254/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
const browser = await chromium.launch({ executablePath: exe, headless: true });
const t0 = Date.now();
const marks = [];
const mark = (who, what) => { const m = { t: +((Date.now() - t0) / 1000).toFixed(2), who, what }; marks.push(m); console.log(m.t, who, what); };

const A = await browser.newContext({ viewport: { width: 1180, height: 740 }, recordVideo: { dir: `${OUT}/a`, size: { width: 1180, height: 740 } } });
const B = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir: `${OUT}/b`, size: { width: 390, height: 844 } } });
await A.addInitScript(() => localStorage.setItem("yoink.muted", "1"));
await B.addInitScript(() => localStorage.setItem("yoink.muted", "1"));
const a = await A.newPage();
const b = await B.newPage();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function slowType(page, sel, text) {
  await page.click(sel);
  await page.type(sel, text, { delay: 45 });
}

await a.goto(BASE);
await b.goto(BASE);
await sleep(2500);
mark("a", "host");
await a.click("#host");
await a.waitForURL(/\/r\/[A-Z]{4}/);
const code = a.url().match(/\/r\/([A-Z]{4})/)[1];
await sleep(800);
await slowType(a, "#nameInput", "Maya");
await slowType(a, "#giftInput", "A tiny disco ball");
await slowType(a, "#noteInput", "For your desk. Obviously.");
await a.click('#emojiPick [data-e="🎲"]');
await sleep(400);
await a.click('#wrapForm button[type="submit"]');
mark("a", "joined");

// phone joins with the code
await sleep(600);
await b.click("#codeInput");
await b.type("#codeInput", code, { delay: 120 });
await b.click('#joinForm button[type="submit"]');
await b.waitForURL(/\/r\//);
await sleep(600);
await slowType(b, "#nameInput", "Sam");
await slowType(b, "#giftInput", "Glow-in-the-dark star map");
await slowType(b, "#noteInput", "For the ceiling.");
await b.click('#emojiPick [data-e="📚"]');
await b.click('#wrapForm button[type="submit"]');
mark("b", "joined");
await sleep(1200);
await a.click("#addBot");
mark("a", "bot");
await sleep(900);
await a.click("#addBot");
mark("a", "bot");
await sleep(1800);
await a.click("#startBtn");
mark("a", "start");

const yoinked = { a: 0, b: 0 };
async function act(page, who) {
  const mine = await page.$(".turn.mine");
  const stage = await page.isVisible("#stage");
  if (!mine || stage) return;
  await sleep(1300);
  if (!(await page.$(".turn.mine"))) return;
  const res = await page.evaluate((canYoink) => {
    const ys = [...document.querySelectorAll("[data-yoink]")];
    const keep = !document.getElementById("keepBtn").hidden;
    const click = (el) => { el.scrollIntoView({ block: "center", behavior: "smooth" }); setTimeout(() => el.click(), 500); };
    if (keep) { if (ys.length) { click(ys[0]); return "final-yoink"; } document.getElementById("keepBtn").click(); return "keep"; }
    if (ys.length && canYoink) { click(ys[ys.length - 1]); return "yoink"; }
    const box = document.querySelector(".box.can");
    if (box) { box.click(); return "open"; }
    return null;
  }, yoinked[who] < 1);
  if (!res) return;
  mark(who, res);
  if (res === "yoink") {
    yoinked[who] += 1;
    await sleep(1400);
    const other = who === "a" ? b : a;
    await other.evaluate(() => document.querySelector('#reactions [data-e="😱"]').click());
  }
  await sleep(700);
}

let hearted = false;
while (true) {
  await act(a, "a");
  await act(b, "b");
  if (!hearted) {
    const ok = await b.evaluate(() => { const h = document.querySelector("[data-heart]:not([disabled])"); if (!h || !document.getElementById("stage").hidden) return false; h.click(); return true; });
    if (ok) { hearted = true; mark("b", "heart"); }
  }
  if (await a.isVisible("#awards")) break;
  if (Date.now() - t0 > 240000) break;
  await sleep(350);
}
mark("a", "awards");
await sleep(1500);
await a.click('#reactions [data-e="🎉"]').catch(() => {});
await b.click('#reactions [data-e="🎄"]').catch(() => {});
await sleep(1500);
await a.evaluate(() => document.getElementById("awards").scrollIntoView({ behavior: "smooth" }));
await b.evaluate(() => document.getElementById("awards").scrollIntoView({ behavior: "smooth" }));
await sleep(5000);
const va = await a.video().path();
const vb = await b.video().path();
await A.close();
await B.close();
await browser.close();
renameSync(va, `${OUT}/laptop.webm`);
renameSync(vb, `${OUT}/phone.webm`);
writeFileSync(`${OUT}/marks.json`, JSON.stringify({ code, marks }, null, 1));
console.log("done", code);
