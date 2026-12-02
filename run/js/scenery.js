// Shared materials plus the savanna dressing: golden grass, thorn trees, bushes, rocks and the rocky hills.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as T from "./textures.js";

const M = {};
export function materials() {
  if (M.dirt) return M;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o });
  M.dirt = std({ map: T.dirt() });
  M.veld = std({ map: T.veld(), roughness: 1 });
  M.granite = std({ map: T.granite() });
  M.bark = std({ map: T.bark(), roughness: 0.95 });
  M.grass = std({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide });
  M.canopy = std({ color: 0x5d6b33, flatShading: true, roughness: 0.9 });
  M.bush = std({ color: 0x7a7a3a, flatShading: true, roughness: 1 });
  M.termite = std({ color: 0xa4552f, flatShading: true, roughness: 1 });
  M.gold = std({ color: 0xd8a63c, metalness: 0.45, roughness: 0.35, emissive: 0x3a2400, emissiveIntensity: 0.6 });
  M.coin = std({ map: T.coinFace(), metalness: 0.35, roughness: 0.4, emissive: 0x2a1a00, emissiveIntensity: 0.5 });
  return M;
}

export const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
export const placed = (geo, m4) => geo.clone().applyMatrix4(m4);

// ---------- tall golden grass (one clump geometry, drawn many times) ----------
let clumpGeo;
export function grassClumpGeometry() {
  if (clumpGeo) return clumpGeo;
  const blade = new THREE.ConeGeometry(0.045, 1, 3, 1); blade.translate(0, 0.5, 0);
  const parts = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2, d = 0.05 + (i % 3) * 0.07;
    parts.push(placed(blade, mat4(Math.cos(a) * d, 0, Math.sin(a) * d, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35, 1, 0.8 + ((i * 7) % 6) / 10, 1)));
  }
  clumpGeo = mergeGeometries(parts);
  return clumpGeo;
}
const GOLDS = [0xd8b25c, 0xc9a24e, 0xe3c27a, 0xb38b3c, 0xcfae63, 0xa98b45];
export function makeGrassField(count) {
  const mesh = new THREE.InstancedMesh(grassClumpGeometry(), materials().grass, count);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, c.setHex(GOLDS[i % GOLDS.length]));
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- umbrella thorn tree (acacia) ----------
let acaciaGeo;
export function makeAcacia() {
  const m = materials();
  if (!acaciaGeo) {
    const trunk = new THREE.CylinderGeometry(0.12, 0.22, 2.8, 7); trunk.translate(0, 1.4, 0);
    const branch = new THREE.CylinderGeometry(0.05, 0.1, 2.0, 6); branch.translate(0, 1.0, 0);
    const crown = new THREE.IcosahedronGeometry(1, 1);
    acaciaGeo = {
      wood: mergeGeometries([trunk, placed(branch, mat4(0, 2.4, 0, 0, 0, 0.8)), placed(branch, mat4(0, 2.3, 0, 0.25, 0, -0.85)), placed(branch, mat4(0, 2.5, 0, -0.7, 0, 0.15)), placed(branch, mat4(0, 2.6, 0, 0.6, 0.4, 0.2))]),
      crown: mergeGeometries([mat4(-1.4, 3.5, 0, 0, 0, 0, 1.9, 0.32, 1.5), mat4(1.3, 3.4, 0.2, 0, 0.5, 0, 1.8, 0.3, 1.4), mat4(0, 3.85, -0.4, 0, 0, 0, 2.2, 0.35, 1.7), mat4(0.2, 3.6, 1.2, 0, 0, 0, 1.5, 0.28, 1.2)].map((s) => placed(crown, s))),
    };
  }
  const g = new THREE.Group();
  const w = new THREE.Mesh(acaciaGeo.wood, m.bark), c = new THREE.Mesh(acaciaGeo.crown, m.canopy);
  w.castShadow = c.castShadow = true;
  g.add(w, c);
  return g;
}

// ---------- low bush ----------
let bushGeo;
export function makeBush() {
  if (!bushGeo) { const b = new THREE.IcosahedronGeometry(0.6, 1); bushGeo = mergeGeometries([placed(b, mat4(0, 0.4, 0, 0, 0, 0, 1.2, 0.7, 1)), placed(b, mat4(0.5, 0.35, 0.2, 0, 0, 0, 0.8, 0.6, 0.8)), placed(b, mat4(-0.4, 0.3, -0.2, 0, 0, 0, 0.8, 0.55, 0.9))]); }
  return new THREE.Mesh(bushGeo, materials().bush);
}

// ---------- granite boulder ----------
let boulderGeo;
export function boulderGeometry() {
  if (!boulderGeo) {
    const g = new THREE.DodecahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3(), jitter = new Map();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const k = v.toArray().map((n) => n.toFixed(3)).join();
      if (!jitter.has(k)) jitter.set(k, 0.82 + Math.random() * 0.3);
      v.multiplyScalar(jitter.get(k)); p.setXYZ(i, v.x, v.y * 0.72, v.z);
    }
    g.computeVertexNormals(); boulderGeo = g;
  }
  return boulderGeo;
}
export function makeBoulder() { const b = new THREE.Mesh(boulderGeometry(), materials().granite); b.receiveShadow = true; b.castShadow = true; return b; }

// ---------- dead branches lying in the grass (decoration) ----------
export function makeDeadBranch() {
  const m = materials(), parts = [];
  const limb = new THREE.CylinderGeometry(0.05, 0.12, 1, 6);
  parts.push(placed(limb, mat4(0, 0.12, 0, 0, 0, Math.PI / 2, 1, 3.2, 1)));
  for (const [x, a, l] of [[-0.8, 0.9, 1.1], [0.2, -0.8, 0.9], [0.9, 0.7, 1.3], [-0.2, 0.6, 0.7]]) parts.push(placed(limb, mat4(x, 0.45, 0, 0, 0, a, 0.6, l, 0.6)));
  return new THREE.Mesh(mergeGeometries(parts), m.bark);
}

// ---------- the far landscape: rocky hills (kopjes) and acacias on the horizon ----------
export function makeHorizon(scene) {
  const m = materials(), far = [];
  const plain = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), m.veld);
  plain.material = plain.material.clone(); plain.material.map = plain.material.map.clone(); plain.material.map.repeat.set(60, 60);
  plain.rotation.x = -Math.PI / 2; plain.position.set(0, -0.6, -400); plain.receiveShadow = false; scene.add(plain);
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x8a7650, roughness: 1, flatShading: true });
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group(), side = i % 2 ? 1 : -1;
    const base = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    const w = 30 + Math.random() * 50, h = 8 + Math.random() * 14; base.scale.set(w, h, w * 0.7); g.add(base);
    const n = 4 + ((Math.random() * 6) | 0);              // granite boulders piled on top
    for (let k = 0; k < n; k++) {
      const b = new THREE.Mesh(boulderGeometry(), m.granite), s = 3 + Math.random() * 6;
      b.scale.set(s * 1.3, s, s); b.position.set((Math.random() - 0.5) * w * 0.8, h * 0.75 + Math.random() * s, (Math.random() - 0.5) * w * 0.4); b.rotation.y = Math.random() * 6;
      g.add(b);
    }
    g.position.set(side * (60 + Math.random() * 120), -1, 60 - i * 55);
    scene.add(g); far.push(g);
  }
  for (let i = 0; i < 30; i++) {                         // acacias on the plain
    const t = makeAcacia(), side = i % 2 ? 1 : -1, s = 1 + Math.random() * 1.2;
    t.scale.setScalar(s); t.position.set(side * (22 + Math.random() * 60), -0.6, 40 - i * 32); t.rotation.y = Math.random() * 6;
    t.children.forEach((c) => (c.castShadow = false));
    scene.add(t); far.push(t);
  }
  return far;
}
