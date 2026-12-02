// Track component: one 20 m stretch of red dirt trail with golden grass, trees and rocks on both sides.
// The game keeps a ring of these and moves the one that passes the camera back to the far end (reset()).
import * as THREE from "three";
import { materials, makeGrassField, makeAcacia, makeBush, makeBoulder, makeDeadBranch } from "../scenery.js";

export const SECTION = 20;
export const LANE = 1.9;
export const TRACK_W = LANE * 3 + 1.6;        // 7.3 m of trail
export const laneX = (lane) => lane * LANE;

const GRASS = 70;
const dummy = new THREE.Object3D();

export function createTrackSection(rng = Math.random) {
  const m = materials();
  const group = new THREE.Group();

  const trail = new THREE.Mesh(new THREE.BoxGeometry(TRACK_W, 0.5, SECTION), m.dirt);
  trail.position.y = -0.25; trail.receiveShadow = true;
  const bankGeo = new THREE.BoxGeometry(26, 0.5, SECTION);
  const left = new THREE.Mesh(bankGeo, m.veld), right = new THREE.Mesh(bankGeo, m.veld);
  left.position.set(-(TRACK_W / 2 + 13), -0.22, 0); right.position.set(TRACK_W / 2 + 13, -0.22, 0);
  left.receiveShadow = right.receiveShadow = true;
  group.add(trail, left, right);

  const grass = makeGrassField(GRASS);
  const trees = [makeAcacia(), makeAcacia()];
  const bushes = [makeBush(), makeBush(), makeBush()];
  const rocks = [makeBoulder(), makeBoulder()];
  const branch = makeDeadBranch();
  group.add(grass, ...trees, ...bushes, ...rocks, branch);

  const side = () => (rng() < 0.5 ? -1 : 1);
  const z = () => -SECTION / 2 + rng() * SECTION;

  function reset() {
    for (let i = 0; i < GRASS; i++) {
      const s = side(), near = rng() < 0.55;
      const x = s * (TRACK_W / 2 + (near ? 0.2 + rng() * 2.2 : 2.4 + rng() * 10));
      const h = near ? 0.9 + rng() * 0.6 : 0.8 + rng() * 0.9;
      dummy.position.set(x, 0, z()); dummy.rotation.set(0, rng() * 6, 0); dummy.scale.set(1.4 + rng() * 0.8, h, 1.4 + rng() * 0.8);
      dummy.updateMatrix(); grass.setMatrixAt(i, dummy.matrix);
    }
    grass.instanceMatrix.needsUpdate = true;
    trees.forEach((t, i) => {
      t.visible = rng() < (i ? 0.35 : 0.6);
      const s = side(); t.position.set(s * (TRACK_W / 2 + 3.5 + rng() * 9), 0, z()); t.rotation.y = rng() * 6; t.scale.setScalar(0.85 + rng() * 0.5);
    });
    bushes.forEach((b) => { b.visible = rng() < 0.7; b.position.set(side() * (TRACK_W / 2 + 1.5 + rng() * 8), 0, z()); b.scale.setScalar(0.7 + rng() * 0.7); });
    rocks.forEach((b) => { b.visible = rng() < 0.45; const s = 0.6 + rng() * 1.4; b.scale.set(s * 1.3, s, s); b.position.set(side() * (TRACK_W / 2 + 2 + rng() * 9), s * 0.35, z()); b.rotation.y = rng() * 6; });
    branch.visible = rng() < 0.25; branch.position.set(side() * (TRACK_W / 2 + 1.4 + rng() * 2), 0, z()); branch.rotation.y = rng() * 6;
  }
  reset();
  return { group, reset };
}
