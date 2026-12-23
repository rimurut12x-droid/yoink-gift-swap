// Narration with the macOS "Samantha" voice: one clip per sentence, laid end to end with short
// pauses. Writes src/words.ts: CLIPS (audio placement), WORDS (caption timings), SCENES (start of each scene).
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";

// Only allow fixed, unwriteable directories in PATH (sonar:S4036)
process.env.PATH = "/usr/bin:/bin";

const RATE = process.env.RATE || "185";
// [scene, caption text, spoken text (optional)]
const S = [
  ["hook", "Every December, one party game turns friends into thieves."],
  ["hook", "The white elephant gift swap."],
  ["title", "This is Yoink!", "This is Yoink!"],
  ["title", "A live gift swap you play from any phone."],
  ["wrap", "Everyone wraps one gift. Nobody sees what's inside."],
  ["wrap", "Friends join with a four-letter code. Short on people? Add an elf bot."],
  ["play", "On your turn, unwrap a mystery box, or yoink a gift someone already opened."],
  ["play", "The person you robbed goes next. No take-backs, and three yoinks locks a gift."],
  ["final", "Then the first player gets one final yoink, and the awards roll in."],
  ["server", "It all runs on Netlify Server."],
  ["server", "One long-lived process holds every room in memory, with a WebSocket to every player."],
  ["server", "It runs the turn clock and the elf bots, even when nobody is clicking."],
  ["blobs", "When it scales to zero, a shutdown hook saves every party to Netlify Blobs, and the next instance picks up right where it left off."],
  ["close", "Bring a gift. Unwrap a mystery. Yoink the good stuff!"],
];

mkdirSync("public/vo", { recursive: true });
const clips = [];
const words = [];
const scenes = {};
let t = 0.3;
let prevScene = null;
S.forEach(([scene, text, spoken], i) => {
  if (prevScene && scene !== prevScene) t += 0.55;
  if (!(scene in scenes)) scenes[scene] = Number(Math.max(0, t - 0.25).toFixed(3));
  prevScene = scene;
  const aiff = `/tmp/yk_vo_${i}.aiff`;
  const wav = `public/vo/s${String(i).padStart(2, "0")}.wav`;
  execFileSync("/usr/bin/say", ["-v", "Samantha", "-r", RATE, "-o", aiff, spoken || text]);
  execFileSync("/usr/bin/afconvert", ["-f", "WAVE", "-d", "LEI16@44100", aiff, wav]);
  const dur = Number(/estimated duration: ([\d.]+)/.exec(execFileSync("/usr/bin/afinfo", [wav]).toString())[1]);
  clips.push({ src: wav.replace("public/", ""), at: Number(t.toFixed(3)), dur: Number(dur.toFixed(3)) });
  const ws = text.split(" ");
  const weight = ws.map((w) => w.replace(/[^A-Za-z0-9]/g, "").length + 2);
  const total = weight.reduce((a, b) => a + b, 0);
  const pad = Math.min(0.12, dur * 0.05);
  let x = t + pad;
  ws.forEach((w, k) => {
    const d = (weight[k] / total) * (dur - 2 * pad);
    words.push({ t: w, s: Number(x.toFixed(3)), e: Number((x + d * 0.9).toFixed(3)) });
    x += d;
  });
  t += dur + 0.3;
});
console.log("narration ends at", t.toFixed(2), scenes);
writeFileSync("src/words.ts", `// Narration: macOS "Samantha" voice, one clip per sentence (make-voice.mjs). Word times are spread over each clip.\nexport const CLIPS = ${JSON.stringify(clips)};\nexport const WORDS = ${JSON.stringify(words)};\nexport const SCENES: Record<string, number> = ${JSON.stringify(scenes)};\nexport const END = ${t.toFixed(3)};\n`);
