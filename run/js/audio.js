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
  } else if (name === "jump") {
    noise(t, 0.15, 1200, 1, 0.06, "bandpass");
  }
}
