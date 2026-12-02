// Zebra: darts across the trail. Too tall to jump, so change lanes.
import * as THREE from "three";
import { quadruped } from "./quadruped.js";
import { hides } from "./hides.js";
import { wearModel } from "./skin.js";

export function createZebra() {
  const h = hides();
  const a = quadruped({ hide: h.zebra, len: 1.9, girth: 0.42, width: 0.36, legLen: 1.0, legW: 0.09, neckLen: 0.66, neckR: 0.18, neckTilt: 0.95, headDown: 0.55, headSize: [0.2, 0.26, 0.5], snout: [0.16, 0.12], earSize: 0.08, tailLen: 0.7, tailTuft: 0x151515, hoof: 0x151515, stride: 0.7, bob: 0.07, snoutMat: h.dark });
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.75), h.zebra); mane.position.set(0, 0.2, -0.32); a.neck.add(mane);
  a.kind = "zebra"; a.collider = { halfL: 1.05, halfW: 0.35, height: 1.9, jumpable: false };
  return wearModel(a, "zebra", { bounce: 0.14, rock: 0.08 });
}
