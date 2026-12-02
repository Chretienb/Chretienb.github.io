// Lion: sprints up from behind the runner. Low enough to jump over.
import * as THREE from "three";
import { quadruped } from "./quadruped.js";
import { hides } from "./hides.js";
import { wearModel } from "./skin.js";

export function createLion() {
  const h = hides();
  const a = quadruped({ hide: h.lion, len: 1.9, girth: 0.42, width: 0.42, legLen: 0.78, legW: 0.11, neckLen: 0.32, neckTilt: 0.45, headSize: [0.3, 0.3, 0.38], snout: [0.16, 0.11], earSize: 0.07, tailLen: 0.95, tailTuft: 0x3a2413, stride: 0.75, bob: 0.1 });
  const mane = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), h.mane);
  mane.scale.set(1.15, 1.1, 0.85); mane.position.set(0, 0.05, 0.05); a.head.add(mane);
  a.kind = "lion"; a.collider = { halfL: 1.05, halfW: 0.45, height: 1.35, jumpable: true };
  return wearModel(a, "lion", { bounce: 0.14, rock: 0.08 });
}
