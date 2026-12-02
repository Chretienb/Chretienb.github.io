// Cape buffalo: waits in the tall grass, then bursts out and charges down a lane.
import * as THREE from "three";
import { quadruped } from "./quadruped.js";
import { hides } from "./hides.js";
import { wearModel } from "./skin.js";

export function createBuffalo() {
  const h = hides();
  const a = quadruped({ hide: h.buffalo, len: 2.3, girth: 0.66, width: 0.6, legLen: 0.78, legW: 0.15, neckLen: 0.3, neckR: 0.42, neckTilt: 0.02, headDown: 0.25, headSize: [0.36, 0.38, 0.5], snout: [0.18, 0.17], earSize: 0.1, tailLen: 0.7, tailTuft: 0x1a1512, stride: 0.6, bob: 0.08 });
  // the heavy horns: a boss across the head that curves down and up at the tips
  const boss = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.35, 6, 10), h.horn); boss.rotation.z = Math.PI / 2; boss.position.set(0, 0.3, -0.05); a.head.add(boss);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 16, Math.PI * 0.95), h.horn);
    horn.position.set(s * 0.38, 0.12, -0.05); horn.rotation.set(0, Math.PI / 2, s > 0 ? -0.2 : Math.PI + 0.2); horn.scale.set(1, 1, 0.8); a.head.add(horn);
  }
  a.kind = "buffalo"; a.collider = { halfL: 1.3, halfW: 0.65, height: 1.7, jumpable: false };
  return wearModel(a, "buffalo", { bounce: 0.1, rock: 0.06 });
}
