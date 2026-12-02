// Sound cues, synthesized in the browser (no audio files): roar, cackle, trumpet, snort, hooves, coin, thud.
let ctx = null, master = null, noiseBuf = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.55; }
export const isMuted = () => muted;

const now = () => ctx.currentTime;
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function noise(t, dur, freq, q = 1, peak = 0.5, type = "lowpass") {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.02, peak, dur);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.1);
  return f;
}
function tone(t, dur, type, f0, f1, peak = 0.3, filterHz = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); env(g, t, 0.03, peak, dur);
  let node = o;
  if (filterHz) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = filterHz; node = o.connect(f); }
  node.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.1);
  return o;
}

export function play(name) {
  if (!ctx || muted) return;
  const t = now();
  if (name === "roar") {                    // lion: deep rumbling growl that swells
    tone(t, 1.3, "sawtooth", 95, 55, 0.35, 420);
    tone(t + 0.05, 1.2, "square", 70, 48, 0.12, 300);
    noise(t, 1.3, 380, 2, 0.35);
  } else if (name === "cackle") {           // hyena: rising "whoop" giggles
    for (let i = 0; i < 6; i++) tone(t + i * 0.11, 0.09, "square", 520 + i * 70 + Math.random() * 80, 900 + i * 60, 0.08, 1800);
  } else if (name === "trumpet") {          // elephant: brassy rising blast
    const o = tone(t, 1.0, "sawtooth", 330, 520, 0.22, 2400);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 9; lg.gain.value = 18; lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + 1.1);
    noise(t, 0.6, 1500, 1, 0.08, "bandpass");
  } else if (name === "snort") {            // buffalo: two short heavy snorts plus rustling grass
    noise(t, 0.25, 700, 1, 0.5); noise(t + 0.35, 0.3, 600, 1, 0.5);
    noise(t, 1.0, 3500, 0.7, 0.12, "highpass");
  } else if (name === "hooves") {           // zebra / warthog: quick drumming hooves
    for (let i = 0; i < 8; i++) { tone(t + i * 0.09, 0.06, "sine", 120, 60, 0.35); noise(t + i * 0.09, 0.05, 900, 1, 0.12); }
  } else if (name === "coin") {
    tone(t, 0.08, "triangle", 1046, 1046, 0.18); tone(t + 0.07, 0.14, "triangle", 1568, 1568, 0.16);
  } else if (name === "thud") {
    tone(t, 0.35, "sine", 110, 40, 0.6); noise(t, 0.3, 500, 1, 0.4);
  } else if (name === "tick") {
    tone(t, 0.12, "triangle", 660, 660, 0.25);
  } else if (name === "go") {
    tone(t, 0.35, "triangle", 880, 1320, 0.28); tone(t + 0.05, 0.35, "sawtooth", 440, 660, 0.08, 2000);
  } else if (name === "power") {           // bright rising arpeggio
    [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.06, 0.18, "triangle", f, f, 0.16));
  } else if (name === "whoosh") {
    const f = noise(t, 0.7, 400, 1.2, 0.18, "bandpass"); f.frequency.exponentialRampToValueAtTime(2600, t + 0.6);
  } else if (name === "smash") {
    noise(t, 0.35, 900, 0.8, 0.5); tone(t, 0.25, "sine", 160, 50, 0.4);
  } else if (name === "jump") {
    noise(t, 0.15, 1200, 1, 0.06, "bandpass");
  }
}

// ---------- music: a looping Lowveld groove (kalimba melody, marimba bass, kick and shaker) ----------
// Composed here in code; a small scheduler books notes a moment ahead so the beat stays steady.
const BPM = 112, STEP = 60 / BPM / 4;                         // sixteenth notes
const A = 220;                                               // A minor pentatonic: A C D E G
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
const hz = (semi, base = A) => base * Math.pow(2, semi / 12);
const BASS = [0, -5, -2, -7];                                 // a bar each: A, E, G, D (one octave down)
const MELODY = [                                             // 2 bars x 16 steps; numbers index PENTA, null = rest
  [4, null, 6, null, 5, null, 4, null, 2, null, 3, 4, null, null, 1, null],
  [2, null, 4, null, 5, 6, null, 5, 4, null, 2, null, 3, null, null, null],
  [7, null, 6, null, 5, null, 4, 5, 6, null, 4, null, 2, null, 3, null],
  [4, null, 3, 2, null, 1, null, 2, 4, null, null, null, 0, null, null, null],
];
let musicGain = null, timer = null, nextT = 0, step = 0;

function kalimba(t, f, v = 0.16) {
  for (const [mul, amp, dec] of [[1, 1, 0.9], [2.01, 0.25, 0.35], [5.4, 0.08, 0.12]]) {   // tine + overtones
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.value = f * mul;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * amp, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g).connect(musicGain); o.start(t); o.stop(t + dec + 0.05);
  }
}
function marimba(t, f) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "triangle"; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  o.connect(g).connect(musicGain); o.start(t); o.stop(t + 0.5);
}
function kick(t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  o.connect(g).connect(musicGain); o.start(t); o.stop(t + 0.3);
}
function shaker(t, v) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 6500;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  s.connect(f).connect(g).connect(musicGain); s.start(t, Math.random()); s.stop(t + 0.07);
}
function bookStep(t, i) {
  const bar = Math.floor(i / 16) % 4, s16 = i % 16;
  if (s16 === 0 || s16 === 10) kick(t);
  if (s16 === 8) kick(t);
  shaker(t, s16 % 4 === 2 ? 0.07 : 0.035);
  if (s16 % 4 === 0 || s16 === 6 || s16 === 14) marimba(t, hz(BASS[bar] + (s16 === 6 || s16 === 14 ? 7 : 0), A / 4));
  const n = MELODY[bar][s16];
  if (n != null) kalimba(t, hz(PENTA[n], A * 2), 0.13);
}
export function startMusic() {
  if (!ctx || timer) return;
  musicGain = ctx.createGain(); musicGain.gain.value = 0.0001; musicGain.connect(master);
  musicGain.gain.exponentialRampToValueAtTime(0.55, ctx.currentTime + 1.2);
  nextT = ctx.currentTime + 0.05; step = 0;
  timer = setInterval(() => { while (nextT < ctx.currentTime + 0.15) { bookStep(nextT, step++); nextT += STEP; } }, 25);
}
export function stopMusic(fade = 1.2) {
  if (!timer) return;
  clearInterval(timer); timer = null;
  const g = musicGain; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + fade);
  setTimeout(() => g.disconnect(), fade * 1000 + 300);
}
