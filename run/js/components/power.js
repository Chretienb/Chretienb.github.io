// Power-ups: a glowing orb with an icon, floating over the trail. Run through it to use it.
//   dash   — double speed, smash through anything
//   fly    — lift into the air and glide over everything
//   magnet — coins from every lane fly to you
import * as THREE from "three";

export const POWERS = {
  dash:   { name: "Dash",   color: "#FF6B2C", time: 5 },
  fly:    { name: "Fly",    color: "#40C8FF", time: 7 },
  magnet: { name: "Magnet", color: "#BF5AF2", time: 8 },
};

// The icon, drawn once per power (also used by the on-screen timer).
const icons = {};
export function powerIcon(kind) {
  if (icons[kind]) return icons[kind];
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = POWERS[kind].color; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
  x.fillStyle = x.strokeStyle = "#fff"; x.lineCap = x.lineJoin = "round";
  if (kind === "dash") {                       // lightning bolt
    x.beginPath(); x.moveTo(72, 18); x.lineTo(36, 70); x.lineTo(60, 70); x.lineTo(52, 110); x.lineTo(92, 54); x.lineTo(67, 54); x.closePath(); x.fill();
  } else if (kind === "fly") {                 // a pair of wings
    for (const s of [-1, 1]) {
      x.beginPath(); x.moveTo(64, 72);
      x.bezierCurveTo(64 + s * 18, 40, 64 + s * 40, 34, 64 + s * 50, 38);
      x.bezierCurveTo(64 + s * 44, 52, 64 + s * 40, 58, 64 + s * 30, 62);
      x.bezierCurveTo(64 + s * 36, 66, 64 + s * 32, 74, 64 + s * 22, 76);
      x.bezierCurveTo(64 + s * 24, 82, 64 + s * 16, 88, 64, 84); x.closePath(); x.fill();
    }
  } else {                                     // horseshoe magnet
    x.lineWidth = 17; x.beginPath(); x.moveTo(40, 36); x.lineTo(40, 66); x.arc(64, 66, 24, Math.PI, 0, true); x.lineTo(88, 36); x.stroke();
    x.fillStyle = "rgba(255,255,255,.55)"; x.fillRect(31.5, 26, 17, 14); x.fillRect(79.5, 26, 17, 14);
  }
  return (icons[kind] = c);
}

const glowTex = (() => {
  let t; return () => {
    if (t) return t;
    const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
    const g = x.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(0.4, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (t = new THREE.CanvasTexture(c));
  };
})();

export function createPower(kind) {
  const g = new THREE.Group();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: POWERS[kind].color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.scale.setScalar(1.9);
  const tex = new THREE.CanvasTexture(powerIcon(kind)); tex.colorSpace = THREE.SRGBColorSpace;
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  icon.scale.setScalar(0.85);
  g.add(glow, icon);
  let t = Math.random() * 6;
  g.userData.collider = { kind: "power" };
  g.userData.spin = (dt) => { t += dt; icon.position.y = Math.sin(t * 3) * 0.12; glow.position.y = icon.position.y; glow.material.opacity = 0.75 + Math.sin(t * 6) * 0.2; };
  return g;
}
