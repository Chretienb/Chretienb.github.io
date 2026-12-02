// Arch component: a low thorn-tree bough over one lane, held up by two leaning stumps. Slide under it.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { materials, mat4, placed } from "../scenery.js";
import { LANE } from "./track.js";

let geo;
export function createArch() {
  const m = materials();
  if (!geo) {
    const post = new THREE.CylinderGeometry(0.1, 0.16, 1.3, 7); post.translate(0, 0.65, 0);
    const bough = new THREE.CylinderGeometry(0.14, 0.2, LANE * 1.2, 9); bough.rotateZ(Math.PI / 2);
    const thorn = new THREE.CylinderGeometry(0.015, 0.04, 0.5, 4); thorn.translate(0, -0.25, 0);
    const parts = [placed(post, mat4(-LANE * 0.52, 0, 0, 0, 0, 0.12)), placed(post, mat4(LANE * 0.52, 0, 0, 0, 0, -0.1)), placed(bough, mat4(0, 1.32, 0, 0, 0, 0.04))];
    for (let i = 0; i < 9; i++) parts.push(placed(thorn, mat4(-0.9 + i * 0.22, 1.24, (i % 2 ? 0.08 : -0.08), (i % 2 ? 0.4 : -0.4), 0, (i % 3 - 1) * 0.3)));
    geo = mergeGeometries(parts);
  }
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(geo, m.bark); mesh.castShadow = true;
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), m.canopy); leaves.scale.set(1.6, 0.35, 0.8); leaves.position.set(0.2, 1.55, 0);
  g.add(mesh, leaves);
  // The bough's underside is about 1.15 m up: sliding (0.95 m) passes, standing (1.95 m) does not.
  g.userData.collider = { kind: "arch", halfDepth: 0.4, blocks: (p) => p.top > 1.1 && p.y < 1.45 };
  return g;
}
