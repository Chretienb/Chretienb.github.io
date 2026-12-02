// Spotted hyena: flanks in from the side and cuts across the lanes. Can be jumped.
import * as THREE from "three";
import { quadruped } from "./quadruped.js";
import { hides } from "./hides.js";
import { wearModel } from "./skin.js";

export function createHyena() {
  const h = hides();
  const a = quadruped({ hide: h.hyena, len: 1.35, girth: 0.36, width: 0.33, legLen: 0.6, frontLegLen: 0.86, legW: 0.09, neckLen: 0.38, neckTilt: 0.35, headSize: [0.25, 0.26, 0.36], snout: [0.2, 0.1], earSize: 0.09, tailLen: 0.4, tailTuft: 0x2a1d12, stride: 0.7, bob: 0.07 });
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.9), h.dark); ridge.position.set(0, a.bodyY + 0.33, -0.1); ridge.rotation.x = 0.2; a.root.children[0].add(ridge);
  a.kind = "hyena"; a.collider = { halfL: 0.75, halfW: 0.35, height: 1.1, jumpable: true };
  return wearModel(a, "hyena", { bounce: 0.12, rock: 0.08 });
}
