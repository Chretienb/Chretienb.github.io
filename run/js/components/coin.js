// Coin component: a spinning gold coin with an acacia on its face. Run through it to collect.
import * as THREE from "three";
import { materials } from "../scenery.js";

let geo;
export function createCoin() {
  const m = materials();
  if (!geo) { geo = new THREE.CylinderGeometry(0.34, 0.34, 0.07, 32); geo.rotateX(Math.PI / 2); }
  const coin = new THREE.Mesh(geo, [m.gold, m.coin, m.coin]);
  coin.castShadow = true;
  coin.userData.collider = { kind: "coin" };
  coin.userData.spin = (dt) => { coin.rotation.y += dt * 3.2; };
  return coin;
}
