// The level scenery from your Dustbound scene file. Its 8 m road runs straight for 48 m,
// so copies are laid end to end and the one behind the camera is moved to the far end.
import { loadScene, MOBILE } from "./models.js";

export const LEVELS = {
  lowveld: { file: "lowveld.glb", length: 48, offsetX: 0, copies: 4, hide: ["log"] },   // the baked-in log has no collision, so it's hidden
};

export function createWorld(scene, levelKey, onReady) {
  const L = { ...LEVELS[levelKey] }, chunks = [];
  if (MOBILE) L.copies = 3;
  let ready = false;
  loadScene(L.file).then((src) => {
    for (const name of L.hide) { const n = src.getObjectByName(name); if (n) n.visible = false; }
    for (let i = 0; i < L.copies; i++) {
      const c = i === 0 ? src : src.clone();
      c.position.set(L.offsetX, 0, 30 - i * L.length);      // each copy spans z from its position back 48 m
      scene.add(c); chunks.push(c);
    }
    ready = true; onReady?.();
  }).catch(() => {});
  return {
    get ready() { return ready; },
    update(dt, v) {
      for (const c of chunks) {
        c.position.z += v * dt;
        if (c.position.z - L.length > 12) c.position.z -= L.copies * L.length;
      }
    },
  };
}
