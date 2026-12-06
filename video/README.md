# Demo video

1. Record a real game (laptop + phone, 2 humans + 2 elf bots) with Playwright against the live site:
   `node record.mjs https://<site>.netlify.app /tmp/yoink-rec/prod` (needs `playwright` installed), then copy `laptop.webm`, `phone.webm` to `public/` and `marks.json` to `src/`.
2. `node make-voice.mjs` (macOS `say`, Samantha voice) and `node make-music.mjs 72 public/music.wav` (synthesized music bed).
3. `npx remotion render Yoink out/yoink-demo.mp4`
