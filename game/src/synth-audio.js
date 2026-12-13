// WebAudio synth: no audio files, every sound is oscillators + noise.
// Starts on first user gesture; M toggles mute. All calls are safe no-ops
// before the context exists (headless screenshots stay silent).
let ctx = null;
let muted = false;
export function audioUnlock() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  } catch { ctx = null; }
}
export function audioToggleMute() { muted = !muted; return muted; }
export function audioMuted() { return muted; }
function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noise(dur, gain = 0.1, delay = 0, lowpass = 1200) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lowpass;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t0);
}
export const sfx = {
  card: () => { noise(0.12, 0.05, 0, 2600); tone(520, 0.1, "triangle", 0.05, 780); },
  hit: () => { noise(0.16, 0.16, 0, 900); tone(150, 0.18, "square", 0.07, 60); },
  bigHit: () => { noise(0.3, 0.22, 0, 700); tone(90, 0.35, "sawtooth", 0.1, 38); },
  block: () => { tone(340, 0.14, "triangle", 0.1, 240); noise(0.08, 0.05, 0, 1800); },
  burn: () => { noise(0.35, 0.09, 0, 2400); tone(220, 0.3, "sawtooth", 0.04, 440); },
  heal: () => { tone(523, 0.22, "sine", 0.09); tone(784, 0.3, "sine", 0.09, null, 0.1); },
  gold: () => { tone(1180, 0.09, "square", 0.05); tone(1560, 0.14, "square", 0.05, null, 0.07); },
  hurt: () => { tone(196, 0.25, "sawtooth", 0.11, 98); noise(0.2, 0.1, 0, 800); },
  death: () => { tone(320, 0.7, "sawtooth", 0.09, 40); noise(0.6, 0.12, 0, 500); },
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, "triangle", 0.11, null, i * 0.13)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, "triangle", 0.1, null, i * 0.16)),
  click: () => tone(700, 0.05, "triangle", 0.05, 900),
  turn: () => { tone(440, 0.12, "triangle", 0.07); tone(660, 0.16, "triangle", 0.07, null, 0.09); },
  relic: () => [880, 1108, 1318].forEach((f, i) => tone(f, 0.35, "sine", 0.09, null, i * 0.09)),
};
