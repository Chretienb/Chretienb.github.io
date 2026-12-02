// African elephant: charges down a lane, or crosses the trail with its herd. Too big to jump.
import * as THREE from "three";
import { quadruped } from "./quadruped.js";
import { hides } from "./hides.js";
import { wearModel } from "./skin.js";

export function createElephant(scale = 1) {
  const h = hides();
  const a = quadruped({ hide: h.elephant, len: 3.0, girth: 1.05, width: 0.95, legLen: 1.45, legW: 0.3, lowerLegW: 0.28, neckLen: 0.2, neckR: 0.6, neckTilt: 0.15, headSize: [0.7, 0.78, 0.75], snout: null, earSize: 0, tailLen: 0.9, tailTuft: 0x2a2420, hoof: 0x6f6a64, stride: 0.38, bob: 0.08 });
  // big ears, trunk and tusks
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.75, 18), h.elephant);
    ear.material = h.elephant.clone(); ear.material.side = THREE.DoubleSide;
    ear.scale.set(0.85, 1.15, 1); ear.position.set(s * 0.62, 0.05, -0.05); ear.rotation.y = s * 1.2; a.head.add(ear);
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.85, 10), h.ivory);
    tusk.position.set(s * 0.3, -0.55, -0.85); tusk.rotation.x = -2.0; tusk.rotation.z = s * 0.15; a.head.add(tusk);
  }
  let prev = a.head, len = 0.55, r = 0.2;
  const trunk = [];
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group(); seg.position.set(0, i ? -len : -0.35, i ? 0 : -0.75);
    const g = new THREE.CylinderGeometry(r * 0.85, r, len, 10); g.translate(0, -len / 2, 0);
    seg.add(new THREE.Mesh(g, h.elephant)); seg.rotation.x = i ? -0.18 : 0.25;
    prev.add(seg); trunk.push(seg); prev = seg; r *= 0.8; len *= 0.92;
  }
  const baseAnimate = a.animate;
  let t = 0;
  a.animate = (dt, pace = 1) => { baseAnimate(dt, pace); t += dt * 6; trunk.forEach((s, i) => (s.rotation.x = (i ? -0.18 : 0.25) + Math.sin(t + i) * 0.12 * (pace + 0.3))); };
  a.root.scale.setScalar(scale);
  a.kind = "elephant"; a.collider = { halfL: 1.9 * scale, halfW: 1.0 * scale, height: 3.4 * scale, jumpable: false };
  return wearModel(a, "elephant", { bounce: 0.06, rock: 0.03, rate: 0.6 });
}
