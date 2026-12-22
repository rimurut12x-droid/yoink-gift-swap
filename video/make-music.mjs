// Original festive music bed, synthesized from scratch (no samples): 128 bpm, C-Am-F-G.
import { writeFileSync } from "node:fs";
import path from "node:path";
const SR = 44100, BPM = 128, BEAT = 60 / BPM, LEN = Number(process.argv[2] || 72);
const N = Math.floor(SR * LEN);
const L = new Float32Array(N), R = new Float32Array(N);
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function add(t0, dur, fn, pan = 0) {
  const s0 = Math.floor(t0 * SR), s1 = Math.min(N, Math.floor((t0 + dur) * SR));
  for (let i = s0; i < s1; i++) { const t = (i - s0) / SR; const v = fn(t); L[i] += v * (1 - pan) * 0.5 * 2; R[i] += v * (1 + pan) * 0.5 * 2; }
}
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
const chords = [[48, [60, 64, 67]], [45, [57, 60, 64]], [41, [57, 60, 65]], [43, [55, 59, 62]]];
const melody = [76, 79, 81, 79, 76, 74, 72, 74, 76, 76, 79, 76, 74, 72, 74, 72];
const bars = Math.ceil(LEN / (BEAT * 4));
for (let b = 0; b < bars; b++) {
  const [root, triad] = chords[b % 4];
  const t = b * BEAT * 4;
  const intro = b < 2, outro = t > LEN - BEAT * 8;
  // pad chord
  for (const n of triad) add(t, BEAT * 4, (x) => 0.035 * env(x, 0.08, 1.6) * (Math.sin(2 * Math.PI * midi(n) * x) + 0.3 * Math.sin(4 * Math.PI * midi(n) * x)), (n % 3) * 0.2 - 0.2);
  for (let e = 0; e < 8; e++) {
    const te = t + e * BEAT / 2;
    // bass
    if (!intro) add(te, BEAT / 2, (x) => 0.09 * env(x, 0.005, 0.18) * Math.sin(2 * Math.PI * midi(root + (e % 4 === 3 ? 7 : 0)) * x));
    // sleigh bells: noise bursts on 16ths
    for (let s = 0; s < 2; s++) add(te + s * BEAT / 4, 0.06, (x) => (s ? 0.02 : 0.035) * env(x, 0.001, 0.02) * (rnd() * 2 - 1) * Math.sin(2 * Math.PI * 9000 * x), 0.4);
    // bell melody (glockenspiel-ish)
    if (!intro && !outro && (b % 8) >= 0) {
      const n = melody[(b % 2) * 8 + e];
      if ((e + b) % 3 !== 2) add(te, 0.9, (x) => 0.05 * env(x, 0.002, 0.35) * (Math.sin(2 * Math.PI * midi(n) * x) + 0.4 * Math.sin(2 * Math.PI * midi(n) * 2.76 * x)), -0.3);
    }
  }
  // kick + clap
  for (let q = 0; q < 4; q++) {
    const tq = t + q * BEAT;
    if (!intro) add(tq, 0.25, (x) => 0.22 * env(x, 0.002, 0.07) * Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-x * 30)) * x));
    if (!intro && q % 2 === 1) add(tq, 0.15, (x) => 0.06 * env(x, 0.002, 0.05) * (rnd() * 2 - 1));
  }
}
// fade in/out + normalize
let peak = 0;
for (let i = 0; i < N; i++) { const t = i / SR; const f = Math.min(1, t / 1.5, (LEN - t) / 3); L[i] *= f; R[i] *= f; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
const buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round((L[i] / peak) * 0.9 * 32767), 44 + i * 4); buf.writeInt16LE(Math.round((R[i] / peak) * 0.9 * 32767), 46 + i * 4); }
writeFileSync(path.basename(process.argv[3] || "music.wav"), buf);
console.log("wrote", LEN, "s");
