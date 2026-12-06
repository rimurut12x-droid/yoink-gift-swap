import React from "react";
import { AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame } from "remotion";
import { loadFont as loadBricolage } from "@remotion/google-fonts/BricolageGrotesque";
import { loadFont as loadDM } from "@remotion/google-fonts/DMSans";
import { CLIPS, WORDS, SCENES as AT, END } from "./words";
import MARKS from "./marks.json";

const { fontFamily: DISPLAY } = loadBricolage("normal", { weights: ["500", "800"], subsets: ["latin"] });
const { fontFamily: BODY } = loadDM("normal", { weights: ["400", "500", "700"], subsets: ["latin"] });

export const FPS = 30;
const VO = 0.3;
const fr = (t: number) => Math.round((t + VO) * FPS);
export const DURATION = fr(END) + Math.round(3.2 * FPS);

const C = { bg: "#0e2a22", felt: "#17463a", cream: "#fbf3e4", ink: "#1b1b1b", muted: "#b9cfc6", red: "#d7263d", red2: "#a8152a", gold: "#f2c14e", line: "rgba(251,243,228,0.16)" };
export const SITE = process.env.REMOTION_SITE || "yoink-gift-swap.netlify.app";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const prog = (t: number, a: number, b: number) => interpolate(t, [a, b], [0, 1], { ...clamp, easing: ease });
const pop = (t: number, at: number, damping = 12) => spring({ frame: Math.round((t - at) * FPS), fps: FPS, config: { damping, stiffness: 170, mass: 0.8 } });
const useT = (from: number) => (useCurrentFrame() + from) / FPS - VO;
const mark = (what: string, who?: string) => MARKS.marks.find((m) => m.what === what && (!who || m.who === who))?.t ?? 0;

/* ---------- shared ---------- */

const SENTENCES = (() => {
  const out: { s: number; words: { t: string; s: number; e: number }[] }[] = [];
  let cur: { t: string; s: number; e: number }[] = [];
  for (const w of WORDS) {
    cur.push(w);
    if (/[.!?]$/.test(w.t) || cur.length >= 10) { out.push({ s: cur[0].s, words: cur }); cur = []; }
  }
  if (cur.length) out.push({ s: cur[0].s, words: cur });
  return out;
})();

const Captions: React.FC = () => {
  const t = useT(0);
  const i = SENTENCES.findIndex((x, k) => t >= x.s - 0.05 && t < (SENTENCES[k + 1]?.s ?? 99) - 0.05);
  if (i < 0 || t > END) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 44, display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10, padding: "0 200px", zIndex: 50 }}>
      {SENTENCES[i].words.map((w, k) => {
        const p = pop(t, w.s - 0.04, 14);
        const live = t >= w.s - 0.02 && t <= w.e + 0.12;
        return <span key={k} style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 42, letterSpacing: "-0.02em", color: live ? C.ink : C.cream, opacity: p, transform: `translateY(${(1 - p) * 16}px)`, background: live ? C.gold : "rgba(14,42,34,0.78)", padding: "2px 12px", borderRadius: 10 }}>{w.t}</span>;
      })}
    </div>
  );
};

const Snow: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: 0.45 }}>
      {Array.from({ length: 70 }, (_, i) => {
        const x = (i * 137.5) % 1920;
        const sp = 0.6 + ((i * 7) % 10) / 10;
        const y = ((i * 263 + f * 2.2 * sp) % 1180) - 60;
        const s = 2 + (i % 4);
        return <div key={i} style={{ position: "absolute", left: x + Math.sin((f + i * 20) / 30) * 14, top: y, width: s, height: s, borderRadius: 99, background: "#fff" }} />;
      })}
    </AbsoluteFill>
  );
};

const BG: React.FC = () => (
  <AbsoluteFill style={{ background: `radial-gradient(1400px 700px at 85% -10%, rgba(242,193,78,0.16), transparent 60%), radial-gradient(1000px 600px at -10% 110%, rgba(215,38,61,0.2), transparent 60%), ${C.bg}` }} />
);

const PATTERNS: Record<string, (c1: string, c2: string) => string> = {
  stripes: (c1, c2) => `repeating-linear-gradient(45deg, ${c1} 0 20px, ${c2} 20px 40px)`,
  dots: (c1, c2) => `radial-gradient(${c2} 6px, transparent 7px) 0 0 / 28px 28px, ${c1}`,
  plaid: (c1, c2) => `repeating-linear-gradient(0deg, transparent 0 16px, ${c2}88 16px 24px), repeating-linear-gradient(90deg, transparent 0 16px, ${c2}88 16px 24px), ${c1}`,
};
const Gift: React.FC<{ size: number; c1: string; c2: string; pattern: keyof typeof PATTERNS; ribbon?: string; style?: React.CSSProperties }> = ({ size, c1, c2, pattern, ribbon = C.gold, style }) => (
  <div style={{ position: "relative", width: size, height: size * 0.9, borderRadius: size * 0.1, background: PATTERNS[pattern](c1, c2), boxShadow: `inset 0 -${size * 0.1}px 0 rgba(0,0,0,0.18), 0 ${size * 0.08}px ${size * 0.2}px rgba(0,0,0,0.35)`, ...style }}>
    <div style={{ position: "absolute", left: "50%", top: 0, bottom: 0, width: size * 0.15, transform: "translateX(-50%)", background: ribbon }} />
    <div style={{ position: "absolute", top: "50%", left: 0, right: 0, height: size * 0.15, transform: "translateY(-50%)", background: ribbon }} />
    <div style={{ position: "absolute", top: -size * 0.24, left: "50%", transform: "translateX(-50%)", fontSize: size * 0.36 }}>🎀</div>
  </div>
);

const Headline: React.FC<{ text: string; t: number; at: number; size?: number; color?: string }> = ({ text, t, at, size = 96, color = C.cream }) => (
  <div style={{ display: "flex", flexWrap: "wrap", gap: size * 0.24, justifyContent: "center", maxWidth: 1500 }}>
    {text.split(" ").map((w, i) => {
      const k = pop(t, at + i * 0.07);
      const hot = w.toLowerCase().startsWith("yoink") || w.toLowerCase().startsWith("thieves");
      return <span key={i} style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: size, letterSpacing: "-0.035em", lineHeight: 1.02, color: hot ? C.red : color, background: hot ? C.cream : "transparent", padding: hot ? "0 14px" : 0, borderRadius: 14, display: "inline-block", opacity: k, transform: `translateY(${(1 - k) * 40}px) rotate(${hot ? -3 : 0}deg)`, filter: `blur(${(1 - k) * 8}px)` }}>{w}</span>;
    })}
  </div>
);

/* ---------- device frames playing the real recordings ---------- */

const Laptop: React.FC<{ from: number; rate: number; w: number; style?: React.CSSProperties }> = ({ from, rate, w, style }) => {
  const h = (w * 740) / 1180;
  return (
    <div style={{ width: w, borderRadius: 18, overflow: "hidden", background: "#0a1f19", boxShadow: "0 40px 90px rgba(0,0,0,0.5)", border: `2px solid ${C.line}`, ...style }}>
      <div style={{ height: 40, display: "flex", alignItems: "center", gap: 8, padding: "0 16px", background: "#0b231c" }}>
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => <div key={c} style={{ width: 12, height: 12, borderRadius: 9, background: c }} />)}
        <div style={{ marginLeft: 16, flex: 1, height: 24, borderRadius: 8, background: "rgba(255,255,255,0.07)", color: C.muted, fontFamily: BODY, fontSize: 15, display: "flex", alignItems: "center", paddingLeft: 12 }}>{SITE}</div>
      </div>
      <OffthreadVideo src={staticFile("laptop.webm")} trimBefore={Math.round(from * FPS)} playbackRate={rate} muted style={{ width: w, height: h, display: "block" }} />
    </div>
  );
};

const Phone: React.FC<{ from: number; rate: number; h: number; style?: React.CSSProperties }> = ({ from, rate, h, style }) => {
  const w = (h * 390) / 844;
  return (
    <div style={{ padding: 12, borderRadius: 54, background: "#05110d", boxShadow: "0 40px 90px rgba(0,0,0,0.55)", border: `2px solid ${C.line}`, ...style }}>
      <div style={{ width: w, height: h, borderRadius: 42, overflow: "hidden", position: "relative" }}>
        <OffthreadVideo src={staticFile("phone.webm")} trimBefore={Math.round(from * FPS)} playbackRate={rate} muted style={{ width: w, height: h, display: "block" }} />
      </div>
    </div>
  );
};

const Tag: React.FC<{ children: React.ReactNode; t: number; at: number; style?: React.CSSProperties }> = ({ children, t, at, style }) => {
  const k = pop(t, at);
  return <div style={{ position: "absolute", fontFamily: DISPLAY, fontWeight: 800, fontSize: 34, background: C.gold, color: C.ink, padding: "10px 22px", borderRadius: 14, transform: `scale(${k}) rotate(-3deg)`, opacity: k, boxShadow: "0 8px 0 rgba(0,0,0,0.25)", ...style }}>{children}</div>;
};

/* ---------- scenes ---------- */

const Hook: React.FC<{ from: number }> = ({ from }) => {
  const t = useT(from);
  const gifts = [
    { x: 260, y: 700, s: 190, c1: "#c8102e", c2: "#f6e7c1", p: "stripes" as const, at: 0.2 },
    { x: 1460, y: 660, s: 230, c1: "#0b6e4f", c2: "#f2c14e", p: "dots" as const, at: 0.4 },
    { x: 560, y: 160, s: 130, c1: "#7b2cbf", c2: "#ffd6ff", p: "plaid" as const, at: 0.6 },
    { x: 1300, y: 150, s: 150, c1: "#1d3557", c2: "#e9c46a", p: "stripes" as const, at: 0.8 },
  ];
  const second = AT.title - 2.2;
  return (
    <AbsoluteFill>
      {gifts.map((g, i) => {
        const k = pop(t, g.at, 10);
        const bob = Math.sin((t + i) * 2) * 8;
        return <div key={i} style={{ position: "absolute", left: g.x, top: g.y + bob, transform: `scale(${k}) rotate(${(i % 2 ? 1 : -1) * 8}deg)` }}><Gift size={g.s} c1={g.c1} c2={g.c2} pattern={g.p} /></div>;
      })}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 60 }}>
        <div style={{ opacity: 1 - prog(t, second - 0.3, second) }}>
          <Headline text="Every December, one party game turns friends into thieves." t={t} at={0.3} size={92} />
        </div>
        <div style={{ position: "absolute", opacity: prog(t, second - 0.1, second + 0.2) }}>
          <Headline text="The white elephant gift swap." t={t} at={second} size={104} color={C.gold} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Title: React.FC<{ from: number }> = ({ from }) => {
  const t = useT(from);
  const k = pop(t, AT.title + 0.2, 9);
  const sub = pop(t, CLIPS[3].at);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 80 }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 260, letterSpacing: "-0.04em", color: C.cream, transform: `scale(${k}) rotate(${(1 - k) * -12}deg)`, lineHeight: 1 }}>
        Yoink<span style={{ color: C.red }}>!</span>
      </div>
      <div style={{ fontFamily: BODY, fontWeight: 500, fontSize: 46, color: C.muted, opacity: sub, transform: `translateY(${(1 - sub) * 20}px)`, marginTop: 10 }}>A live gift swap you play from any phone.</div>
    </AbsoluteFill>
  );
};

// Fits a recording segment [a, b] (seconds) into a scene that lasts `len` seconds.
const fit = (a: number, b: number, len: number) => ({ from: Math.max(0, a), rate: Math.min(1.8, Math.max(0.8, (b - a) / len)) });

const Gameplay: React.FC<{ from: number; seg: { from: number; rate: number }; tags?: { at: number; text: string; x: number; y: number }[] }> = ({ from, seg, tags = [] }) => {
  const t = useT(from);
  const k = pop(t, from / FPS - VO, 16);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 90, top: 70, transform: `translateY(${(1 - k) * 60}px)`, opacity: k }}>
        <Laptop from={seg.from} rate={seg.rate} w={1240} />
      </div>
      <div style={{ position: "absolute", right: 120, top: 60, transform: `translateY(${(1 - k) * 90}px)`, opacity: k }}>
        <Phone from={seg.from} rate={seg.rate} h={800} />
      </div>
      {tags.map((g, i) => <Tag key={i} t={t} at={g.at} style={{ left: g.x, top: g.y }}>{g.text}</Tag>)}
    </AbsoluteFill>
  );
};

const Box: React.FC<{ x: number; y: number; w: number; h: number; title: string; lines: string[]; t: number; at: number; hot?: boolean }> = ({ x, y, w, h, title, lines, t, at, hot }) => {
  const k = pop(t, at, 14);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, borderRadius: 26, background: hot ? C.cream : "rgba(251,243,228,0.06)", color: hot ? C.ink : C.cream, border: `2px solid ${hot ? "transparent" : C.line}`, padding: 28, opacity: k, transform: `scale(${0.85 + 0.15 * k})`, boxShadow: hot ? "0 30px 80px rgba(0,0,0,0.4)" : "none" }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 38, marginBottom: 14 }}>{title}</div>
      {lines.map((l, i) => {
        const q = pop(t, at + 0.25 + i * 0.35);
        return <div key={i} style={{ fontFamily: BODY, fontWeight: 500, fontSize: 31, lineHeight: 1.6, opacity: q, transform: `translateX(${(1 - q) * 20}px)` }}>{l}</div>;
      })}
    </div>
  );
};

const Server: React.FC<{ from: number }> = ({ from }) => {
  const t = useT(from);
  const sockAt = CLIPS[10].at + 0.4;
  const clockAt = CLIPS[11].at + 0.2;
  const blobAt = AT.blobs + 0.4;
  const pulse = (lane: number) => ((t * 1.3 + lane * 0.33) % 1);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 70, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <Headline text="Powered by Netlify Server" t={t} at={AT.server + 0.1} size={84} />
      </div>
      {/* players */}
      {["💻 Maya", "📱 Sam", "👀 Watchers"].map((p, i) => {
        const k = pop(t, sockAt - 0.3 + i * 0.12);
        return <div key={i} style={{ position: "absolute", left: 110, top: 290 + i * 170, width: 320, height: 120, borderRadius: 22, background: C.felt, border: `2px solid ${C.line}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: DISPLAY, fontWeight: 800, fontSize: 36, color: C.cream, opacity: k, transform: `translateX(${(1 - k) * -40}px)` }}>{p}</div>;
      })}
      {/* websocket lanes */}
      {[0, 1, 2].map((i) => {
        const vis = prog(t, sockAt, sockAt + 0.6);
        return (
          <div key={i} style={{ position: "absolute", left: 440, top: 347 + i * 170, width: 230 * vis, height: 6, borderRadius: 3, background: C.gold, opacity: 0.85 }}>
            {vis > 0.95 && <div style={{ position: "absolute", top: -7, left: `${pulse(i) * 100}%`, width: 20, height: 20, borderRadius: 99, background: C.cream, boxShadow: `0 0 16px ${C.gold}` }} />}
          </div>
        );
      })}
      {prog(t, sockAt, sockAt + 0.6) > 0.5 && <div style={{ position: "absolute", left: 470, top: 250, fontFamily: BODY, fontWeight: 700, fontSize: 28, color: C.gold, opacity: prog(t, sockAt + 0.3, sockAt + 0.8) }}>WebSockets</div>}
      <Box x={680} y={260} w={640} h={520} t={t} at={AT.server + 0.6} hot title="One long-lived process" lines={["🎁 every room in memory", "⏱️ 30-second turn clock", "🧝 elf bots that steal the most-loved gifts", "📈 onHealthCheck: sockets, rooms, games"]} />
      <div style={{ position: "absolute", left: 1320, top: 500, width: 140 * prog(t, blobAt, blobAt + 0.5), height: 6, background: C.gold, borderRadius: 3 }} />
      <Box x={1470} y={300} w={370} h={440} t={t} at={blobAt} title="Netlify Blobs" lines={["onShutdown: save rooms", "sockets close with 1012", "onStart: restore rooms", "the party continues"]} />
      <div style={{ position: "absolute", left: 690, top: 800, fontFamily: BODY, fontSize: 28, color: C.muted, opacity: prog(t, clockAt, clockAt + 0.5) }}>netlify/server/index.mjs · scales to zero · no other backend</div>
    </AbsoluteFill>
  );
};

const Close: React.FC<{ from: number }> = ({ from }) => {
  const t = useT(from);
  const k = pop(t, AT.close + 0.1, 10);
  const url = pop(t, END - 0.6);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", paddingBottom: 90 }}>
      <div style={{ display: "flex", gap: 40, marginBottom: 40 }}>
        {(["stripes", "dots", "plaid"] as const).map((p, i) => {
          const q = pop(t, AT.close + 0.2 + i * 0.15, 9);
          return <div key={p} style={{ transform: `scale(${q}) rotate(${(i - 1) * 8}deg) translateY(${Math.sin(t * 2 + i) * 8}px)` }}><Gift size={130} c1={["#c8102e", "#0b6e4f", "#7b2cbf"][i]} c2={["#f6e7c1", "#f2c14e", "#ffd6ff"][i]} pattern={p} /></div>;
        })}
      </div>
      <div style={{ fontFamily: DISPLAY, fontWeight: 800, fontSize: 200, letterSpacing: "-0.04em", color: C.cream, transform: `scale(${k})`, lineHeight: 1 }}>Yoink<span style={{ color: C.red }}>!</span></div>
      <div style={{ marginTop: 28, fontFamily: DISPLAY, fontWeight: 800, fontSize: 48, color: C.ink, background: C.gold, padding: "10px 30px", borderRadius: 16, opacity: url, transform: `translateY(${(1 - url) * 20}px)` }}>{SITE}</div>
      <div style={{ marginTop: 22, fontFamily: BODY, fontSize: 28, color: C.muted, opacity: url }}>Built on Netlify Server · #NetlifyUnwrapped</div>
    </AbsoluteFill>
  );
};

/* ---------- timeline ---------- */

export const Yoink: React.FC = () => {
  const S = (k: string) => fr(AT[k]);
  const order = ["hook", "title", "wrap", "play", "final", "server", "blobs", "close"];
  const next = (k: string) => (order[order.indexOf(k) + 1] ? S(order[order.indexOf(k) + 1]) : DURATION);
  const dur = (k: string) => next(k) - S(k);
  const len = (k: string) => dur(k) / FPS;

  const host = mark("host");
  const start = mark("start");
  const yoink = mark("yoink");
  const fin = mark("final-yoink") || mark("keep");
  const awards = mark("awards");
  const wrapSeg = fit(host - 0.4, start - 0.6, len("wrap"));
  const playSeg = fit(start - 0.3, Math.max(yoink + 3, start + 12), len("play"));
  const finSeg = fit(fin - 2.4, awards + 4.5, len("final"));

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <BG />
      <Snow />
      <Sequence from={0} durationInFrames={S("title")}><Hook from={0} /></Sequence>
      <Sequence from={S("title")} durationInFrames={dur("title")}><Title from={S("title")} /></Sequence>
      <Sequence from={S("wrap")} durationInFrames={dur("wrap")}>
        <Gameplay from={S("wrap")} seg={wrapSeg} tags={[{ at: CLIPS[5].at + 0.3, text: "Joined from a phone", x: 1330, y: 20 }]} />
      </Sequence>
      <Sequence from={S("play")} durationInFrames={dur("play")}>
        <Gameplay from={S("play")} seg={playSeg} tags={[{ at: AT.play + (yoink - start) / playSeg.rate, text: "YOINK!", x: 640, y: 40 }]} />
      </Sequence>
      <Sequence from={S("final")} durationInFrames={dur("final")}>
        <Gameplay from={S("final")} seg={finSeg} tags={[{ at: AT.final + 1.2, text: "Awards for the Grinch 😈", x: 520, y: 20 }]} />
      </Sequence>
      <Sequence from={S("server")} durationInFrames={next("blobs") - S("server")}><Server from={S("server")} /></Sequence>
      <Sequence from={S("close")} durationInFrames={dur("close")}><Close from={S("close")} /></Sequence>
      <Captions />
      {CLIPS.map((c, i) => <Sequence key={i} from={fr(c.at)}><Audio src={staticFile(c.src)} /></Sequence>)}
      <Audio src={staticFile("music.wav")} volume={(f) => interpolate(f, [0, 20, DURATION - 45, DURATION], [0, 0.16, 0.16, 0], clamp)} />
    </AbsoluteFill>
  );
};
