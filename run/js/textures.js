// Painted textures, drawn once on canvases (no image files to download).
import * as THREE from "three";

let seed = 20261201;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const r = rnd;
const pick = (a) => a[(r() * a.length) | 0];
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };

function finish(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  return t;
}
function grain(x, w, h, n, cols, a0 = 0.05, a1 = 0.25, s0 = 1, s1 = 3) {
  for (let i = 0; i < n; i++) {
    x.globalAlpha = a0 + r() * (a1 - a0); x.fillStyle = pick(cols);
    const s = s0 + r() * (s1 - s0); x.fillRect(r() * w, r() * h, s, s);
  }
  x.globalAlpha = 1;
}
function tuft(x, px, py, cols = ["#c9a24e", "#b38b3c", "#dcb866", "#a37a33", "#8d8a3e"]) {
  x.lineWidth = 1.6;
  for (let k = 0; k < 7; k++) { x.strokeStyle = pick(cols); x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 16, py - 6 - r() * 18); x.stroke(); }
}

// Red dirt trail with two worn tyre tracks, pebbles and grassy edges.
export function dirt() {
  const W = 512, H = 1024, [c, x] = canvas(W, H);
  x.fillStyle = "#9a4b2c"; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    x.globalAlpha = 0.18; x.fillStyle = pick(["#b25a35", "#8a4127", "#a85434", "#c06a42", "#7d3b23"]);
    x.beginPath(); x.ellipse(r() * W, r() * H, 20 + r() * 60, 30 + r() * 90, 0, 0, 7); x.fill();
  }
  x.globalAlpha = 1;
  for (const cx of [0.36, 0.64]) {                 // worn tracks
    const g = x.createLinearGradient(W * cx - 46, 0, W * cx + 46, 0);
    g.addColorStop(0, "rgba(200,120,80,0)"); g.addColorStop(0.5, "rgba(214,138,92,.45)"); g.addColorStop(1, "rgba(200,120,80,0)");
    x.fillStyle = g; x.fillRect(W * cx - 46, 0, 92, H);
  }
  grain(x, W, H, 16000, ["#5a2a17", "#e2a27a", "#7a3a22", "#c98a5f"], 0.06, 0.3);
  for (let i = 0; i < 260; i++) {                  // pebbles
    x.fillStyle = pick(["#c9b49a", "#8c7a68", "#d8c2a2", "#6e5a48"]); x.globalAlpha = 0.85;
    x.beginPath(); x.ellipse(r() * W, r() * H, 1.5 + r() * 4, 1.2 + r() * 3, r() * 3, 0, 7); x.fill();
  }
  x.globalAlpha = 1;
  for (const [a, b] of [[0, 40], [W - 40, W]]) {   // grass creeping in at the edges
    const g = x.createLinearGradient(a, 0, b, 0);
    const from = a === 0 ? "rgba(184,150,62,.85)" : "rgba(184,150,62,0)", to = a === 0 ? "rgba(184,150,62,0)" : "rgba(184,150,62,.85)";
    g.addColorStop(0, from); g.addColorStop(1, to); x.fillStyle = g; x.fillRect(a, 0, b - a, H);
  }
  for (let i = 0; i < 160; i++) tuft(x, r() < 0.5 ? 2 + r() * 34 : W - 2 - r() * 34, r() * H);
  return finish(c);
}

// Dry golden ground beside the trail.
export function veld() {
  const W = 512, H = 512, [c, x] = canvas(W, H);
  x.fillStyle = "#a9853f"; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    x.globalAlpha = 0.35; x.fillStyle = pick(["#c49d4e", "#8f6e35", "#b88c45", "#9a5a35", "#7d7a3a"]);
    x.beginPath(); x.ellipse(r() * W, r() * H, 20 + r() * 50, 15 + r() * 40, r() * 3, 0, 7); x.fill();
  }
  x.globalAlpha = 1;
  grain(x, W, H, 9000, ["#5c4320", "#e3c27a"], 0.08, 0.3);
  for (let i = 0; i < 600; i++) tuft(x, r() * W, r() * H);
  return finish(c, 2, 2);
}

// Granite for boulders and the rocky hills.
export function granite() {
  const W = 256, H = 256, [c, x] = canvas(W, H);
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#c9a98a"); g.addColorStop(1, "#a7866a");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { x.globalAlpha = 0.2; x.fillStyle = pick(["#dcc0a2", "#8f705a", "#b39073", "#e8d4bc"]); x.beginPath(); x.ellipse(r() * W, r() * H, 10 + r() * 40, 8 + r() * 30, r() * 3, 0, 7); x.fill(); }
  x.globalAlpha = 1;
  grain(x, W, H, 8000, ["#4a3a2e", "#f3e3cf", "#7a6050"], 0.06, 0.3);
  return finish(c);
}

// Sun-bleached dead wood for fallen trees, branches and trunks.
export function bark() {
  const W = 512, H = 256, [c, x] = canvas(W, H);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#8b7b68"); g.addColorStop(1, "#6a5b4b");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 520; i++) {
    x.globalAlpha = 0.25 + r() * 0.35; x.strokeStyle = pick(["#3f352c", "#b3a38f", "#5a4d40", "#cfc2ad", "#4c4034"]); x.lineWidth = 0.8 + r() * 2.2;
    const y0 = r() * H, x0 = r() * W, len = 60 + r() * 260;
    x.beginPath(); x.moveTo(x0, y0); x.bezierCurveTo(x0 + len * 0.3, y0 + (r() - 0.5) * 8, x0 + len * 0.7, y0 + (r() - 0.5) * 8, x0 + len, y0 + (r() - 0.5) * 6); x.stroke();
  }
  x.globalAlpha = 1;
  return finish(c);
}

// Gold coin with an engraved acacia tree.
export function coinFace() {
  const S = 256, [c, x] = canvas(S, S), m = S / 2;
  const g = x.createRadialGradient(100, 90, 10, m, m, m); g.addColorStop(0, "#ffe9a3"); g.addColorStop(0.55, "#d9a743"); g.addColorStop(1, "#9a6c22");
  x.fillStyle = g; x.beginPath(); x.arc(m, m, 127, 0, 7); x.fill();
  x.strokeStyle = "#7a5418"; x.lineWidth = 10; x.beginPath(); x.arc(m, m, 114, 0, 7); x.stroke();
  x.lineWidth = 3; x.beginPath(); x.arc(m, m, 102, 0, 7); x.stroke();
  x.fillStyle = "rgba(105,66,14,.7)";
  x.beginPath(); x.ellipse(m, 104, 66, 20, 0, 0, 7); x.fill();               // flat canopy
  x.fillRect(m - 6, 104, 12, 70);                                           // trunk
  x.beginPath(); x.moveTo(m, 140); x.lineTo(m - 34, 112); x.lineTo(m - 28, 108); x.lineTo(m, 128); x.fill();
  x.beginPath(); x.moveTo(m, 136); x.lineTo(m + 36, 110); x.lineTo(m + 30, 106); x.lineTo(m, 124); x.fill();
  x.fillRect(m - 60, 172, 120, 6);                                          // ground
  grain(x, S, S, 1500, ["#fff2c0", "#7a5418"], 0.05, 0.2);
  return finish(c);
}

// ---------- animal hides ----------
export function hide(base, marks, kind) {
  const W = 512, H = 256, [c, x] = canvas(W, H);
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  grain(x, W, H, 6000, ["rgba(0,0,0,.6)", "rgba(255,255,255,.6)"], 0.03, 0.12);
  x.fillStyle = marks;
  if (kind === "stripes") {
    for (let i = 0; i < 26; i++) {
      const x0 = (i / 26) * W, w = 7 + r() * 9;
      x.beginPath();
      for (let y = 0; y <= H; y += 8) x.lineTo(x0 + Math.sin(y / 30 + i) * 8, y);
      for (let y = H; y >= 0; y -= 8) x.lineTo(x0 + w + Math.sin(y / 30 + i) * 8, y);
      x.fill();
    }
  } else if (kind === "spots") {
    for (let i = 0; i < 140; i++) { x.globalAlpha = 0.75; x.beginPath(); x.ellipse(r() * W, r() * H, 4 + r() * 7, 3 + r() * 6, r() * 3, 0, 7); x.fill(); }
  } else if (kind === "wrinkles") {
    x.strokeStyle = marks; x.lineWidth = 1.2;
    for (let i = 0; i < 300; i++) { x.globalAlpha = 0.25; const y = r() * H, x0 = r() * W; x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + 15, y + (r() - 0.5) * 8, x0 + 30 + r() * 30, y + (r() - 0.5) * 6); x.stroke(); }
  }
  x.globalAlpha = 1;
  return finish(c);
}

// Soft round puff for dust clouds.
export function puff() {
  const S = 64, [c, x] = canvas(S, S);
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); return t;
}

// Sunset sky for the background.
export function sky() {
  const [c, x] = canvas(2, 256);
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#6f86a8"); g.addColorStop(0.45, "#d9a77a"); g.addColorStop(0.75, "#f4c07c"); g.addColorStop(1, "#ffd99a");
  x.fillStyle = g; x.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
