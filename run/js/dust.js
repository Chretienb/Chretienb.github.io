// Kicked-up red dust behind running animals: a small pool of soft sprites.
import * as THREE from "three";
import { puff } from "./textures.js";

export function createDust(scene, count = 60) {
  const mat = new THREE.SpriteMaterial({ map: puff(), color: 0xc98a5f, transparent: true, depthWrite: false, opacity: 0 });
  const pool = [];
  for (let i = 0; i < count; i++) { const s = new THREE.Sprite(mat.clone()); s.visible = false; scene.add(s); pool.push({ s, life: 0, max: 1, vx: 0, vy: 0 }); }
  let next = 0;
  return {
    emit(x, y, z, size = 1.4) {
      const p = pool[next++ % count];
      p.s.visible = true; p.s.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
      p.life = 0; p.max = 0.9 + Math.random() * 0.6; p.size = size; p.vx = (Math.random() - 0.5) * 0.8; p.vy = 0.4 + Math.random() * 0.6;
    },
    update(dt, scroll) {
      for (const p of pool) {
        if (!p.s.visible) continue;
        p.life += dt; const k = p.life / p.max;
        if (k >= 1) { p.s.visible = false; continue; }
        p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += scroll * dt;
        p.s.scale.setScalar(p.size * (0.6 + k * 1.6)); p.s.material.opacity = 0.45 * (1 - k);
      }
    },
    clear() { pool.forEach((p) => (p.s.visible = false)); },
  };
}
