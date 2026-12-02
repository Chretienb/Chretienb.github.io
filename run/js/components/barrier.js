// Barrier component: a tall termite mound filling one lane. You can't jump it, so change lanes.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { materials, mat4, placed } from "../scenery.js";

let geo;
export function createBarrier() {
  const m = materials();
  if (!geo) {
    const spire = new THREE.ConeGeometry(0.6, 2.6, 8, 3); spire.translate(0, 1.3, 0);
    const side = new THREE.ConeGeometry(0.4, 1.6, 7, 2); side.translate(0, 0.8, 0);
    const base = new THREE.SphereGeometry(0.85, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    geo = mergeGeometries([spire, placed(side, mat4(0.45, 0, 0.1, 0, 0, -0.2)), placed(side, mat4(-0.4, 0, -0.15, 0, 0, 0.25, 0.8, 0.8, 0.8)), placed(base, mat4(0, 0, 0, 0, 0, 0, 1.1, 0.5, 0.9))]);
    const p = geo.attributes.position, v = new THREE.Vector3();   // lumpy, like dried mud
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + Math.sin(v.y * 9 + v.x * 5) * 0.05; p.setXYZ(i, v.x * n, v.y, v.z * n); }
    geo.computeVertexNormals();
  }
  const g = new THREE.Group();
  const mound = new THREE.Mesh(geo, m.termite); mound.castShadow = true; mound.receiveShadow = true;
  g.add(mound);
  g.userData.collider = { kind: "barrier", halfDepth: 0.55, blocks: (p) => p.y < 2.4 };
  g.userData.reset = () => { mound.rotation.y = Math.random() * 6; };
  return g;
}
