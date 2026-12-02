// Log component: a fallen dead tree across one lane. Jump over it.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { materials, mat4, placed } from "../scenery.js";
import { LANE } from "./track.js";

let geo;
export function createLog() {
  const m = materials();
  if (!geo) {
    const trunk = new THREE.CylinderGeometry(0.3, 0.38, LANE * 1.05, 12); trunk.rotateZ(Math.PI / 2);
    const twig = new THREE.CylinderGeometry(0.03, 0.07, 0.8, 5); twig.translate(0, 0.4, 0);
    geo = mergeGeometries([trunk, placed(twig, mat4(0.5, 0.15, 0, 0.3, 0, -0.9)), placed(twig, mat4(-0.4, 0.2, 0.05, -0.2, 0, 0.7, 1, 0.8, 1)), placed(twig, mat4(0.1, 0.25, -0.1, -0.6, 0, -0.2, 1, 0.6, 1))]);
  }
  const g = new THREE.Group();
  const log = new THREE.Mesh(geo, m.bark); log.position.y = 0.34; log.castShadow = true; log.receiveShadow = true;
  g.add(log);
  g.userData.collider = { kind: "log", halfDepth: 0.45, blocks: (p) => p.y < 0.68 };
  g.userData.reset = () => { log.rotation.y = (Math.random() - 0.5) * 0.25; };
  return g;
}
