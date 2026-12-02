// Warthog: scurries across the trail. Small enough to jump.
import * as THREE from "three";
import { quadruped } from "./quadruped.js";
import { hides } from "./hides.js";
import { wearModel } from "./skin.js";

export function createWarthog() {
  const h = hides();
  const a = quadruped({ hide: h.warthog, len: 1.05, girth: 0.3, width: 0.27, legLen: 0.36, legW: 0.07, neckLen: 0.1, neckR: 0.18, neckTilt: 0.05, headDown: 0.2, headSize: [0.24, 0.24, 0.36], snout: [0.16, 0.12], earSize: 0.06, tailLen: 0.45, tailTuft: 0x2a1d12, tailUp: true, stride: 0.8, bob: 0.06 });
  for (const s of [-1, 1]) {
    const tusk = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 6, 10, Math.PI * 0.8), h.ivory);
    tusk.position.set(s * 0.14, -0.1, -0.5); tusk.rotation.set(0, Math.PI / 2, s > 0 ? 0.3 : Math.PI - 0.3); a.head.add(tusk);
  }
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.7), h.dark); mane.position.set(0, a.bodyY + 0.3, -0.1); a.root.children[0].add(mane);
  a.kind = "warthog"; a.collider = { halfL: 0.65, halfW: 0.32, height: 0.95, jumpable: true };
  return wearModel(a, "warthog", { bounce: 0.08, rock: 0.06, rate: 1.3 });
}
