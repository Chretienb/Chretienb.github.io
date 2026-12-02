// Loads the Dustbound .glb models (compressed: WebP textures at full size, Draco shapes; they look the same),
// then sizes each one, stands it on the ground and turns it to face down the trail (-Z).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { rigHumanoid, rigQuadruped } from "./autorig.js";

const BASE = "../assets/models/dustbound/";
export const manager = new THREE.LoadingManager();
const loader = new GLTFLoader(manager);
// The models' shapes are stored Draco-compressed (same shapes, about 5x smaller downloads).
loader.setDRACOLoader(new DRACOLoader().setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/"));
const cache = new Map();
// Download progress per file, in bytes, so the Play button can show a real percentage.
const bytes = {};
const track = (file) => (e) => { bytes[file] = [e.loaded, e.total || e.loaded]; };
export function progress(files) {
  let got = 0, all = 0;
  for (const f of files) { const b = bytes[f]; if (!b) return Math.round(got / Math.max(all, 1) * 50); got += b[0]; all += b[1]; }
  return all ? Math.round((got / all) * 100) : 0;
}

// Phones can't hold these textures at full size (4096 px maps need ~1.3 GB of graphics memory in total),
// so phones load copies made with 1024 px textures (dustbound/mobile/). Computers get full resolution.
// Anything still bigger than the limit is shrunk as it loads.
export const MOBILE = matchMedia("(pointer: coarse)").matches || Math.min(screen.width, screen.height) < 820;
const MAX_TEX = MOBILE ? 1024 : 8192;
const TEX_KEYS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "alphaMap", "bumpMap"];
async function fitTextures(root) {
  const done = new Set(), jobs = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) for (const k of TEX_KEYS) {
      const t = m[k]; if (!t || done.has(t) || !t.image) continue;
      done.add(t);
      const img = t.image, w = img.width, h = img.height;
      if (Math.max(w, h) <= MAX_TEX) continue;
      const f = MAX_TEX / Math.max(w, h), W = Math.round(w * f), H = Math.round(h * f);
      jobs.push((async () => {
        let small = null;
        try { small = await createImageBitmap(img, { resizeWidth: W, resizeHeight: H, resizeQuality: "high" }); } catch {}
        if (!small || small.width !== W) {                // older browsers: shrink on a canvas instead
          small?.close?.(); small = document.createElement("canvas"); small.width = W; small.height = H;
          small.getContext("2d").drawImage(img, 0, 0, W, H);
        }
        img.close?.();                                   // free the full-size copy
        t.image = small; t.needsUpdate = true;
      })());
    }
  });
  await Promise.all(jobs);
}
// Let the screen draw a frame between the heavy steps of setting up a model, so loading never freezes it.
const breathe = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
// Before a model is shown, get the graphics card ready for it a little at a time (its shaders, then
// one texture per frame), so it doesn't all happen in the frame where the model first appears.
let R = null;
export function setRenderer(renderer, camera, scene) { R = { renderer, camera, scene }; }
async function prepare(obj) {
  if (!R) return;
  try { await (R.renderer.compileAsync ? R.renderer.compileAsync(obj, R.camera, R.scene) : R.renderer.compile(obj, R.camera, R.scene)); } catch {}
  await breathe();
  const tex = new Set();
  obj.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k of TEX_KEYS) if (m[k]) tex.add(m[k]); });
  for (const t of tex) { R.renderer.initTexture(t); await breathe(); }
}
// On phones, load one model at a time so only one full-size texture is in memory at once.
let queue = Promise.resolve();
const gate = (job) => (MOBILE ? (queue = queue.then(job, job)) : job());

// size: { length } for animals (nose to tail along the body) or { height } for people.
// facing: which way the model looks in its file: "+x", "-x", "+z" or "-z".
export const MODELS = {
  runner:        { file: "runner.glb",        height: 1.85, facing: "+x", rig: "human" },
  runnerFemale:  { file: "runner-female.glb", height: 1.75, facing: "+z", rig: "human" },
  lion:          { file: "lion.glb",          length: 2.7,  facing: "+x", rig: "quad", belly: 0.48 },
  hyena:         { file: "hyena.glb",         length: 1.8,  facing: "+x", rig: "quad", belly: 0.5 },
  elephant:      { file: "elephant.glb",      length: 4.6,  facing: "+x", rig: "quad", belly: 0.42, neck: 0.3 },
  buffalo:       { file: "buffalo.glb",       length: 3.0,  facing: "+x", rig: "quad", belly: 0.42 },
  zebra:         { file: "zebra.glb",         length: 2.5,  facing: "+x", rig: "quad", belly: 0.5, neck: 0.3 },
  warthog:       { file: "warthog.glb",       length: 1.5,  facing: "+x", rig: "quad", belly: 0.42 },
};
const TURN = { "+x": Math.PI / 2, "-x": -Math.PI / 2, "+z": Math.PI, "-z": 0 };

function normalize(scene, spec) {
  const inner = scene;
  inner.rotation.y = TURN[spec.facing];
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner), size = box.getSize(new THREE.Vector3());
  const s = spec.height ? spec.height / size.y : spec.length / Math.max(size.x, size.z);
  inner.scale.multiplyScalar(s);
  inner.updateMatrixWorld(true);
  box.setFromObject(inner);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.x -= c.x; inner.position.z -= c.z; inner.position.y -= box.min.y;   // centred, feet on the ground
  inner.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const wrap = new THREE.Group(); wrap.add(inner);
  return wrap;
}

// Resolves to a fresh copy each call (geometry and textures are shared, so copies are cheap).
export function loadModel(key) {
  if (cache.has(key)) return cache.get(key).then((m) => SkeletonUtils.clone(m));
  const spec = MODELS[key];
  if (!cache.has(key)) cache.set(key, gate(() => new Promise((res, rej) => loader.load(BASE + (MOBILE ? "mobile/" : "") + spec.file, async (g) => {
    try {
      await fitTextures(g.scene); await breathe();
      const m = normalize(g.scene, spec); await breathe();
      // give the frozen model a skeleton so its legs (and arms) can move
      if (spec.rig === "human") await rigHumanoid(m);
      else if (spec.rig === "quad") await rigQuadruped(m, spec);
      await breathe(); await prepare(m);
      res(m);
    } catch (e) { rej(e); }
  }, track(spec.file), rej))));
  return cache.get(key).then((m) => SkeletonUtils.clone(m));
}

// Whole scenes (level pieces) load as-is.
export function loadScene(file) {
  if (!cache.has(file)) cache.set(file, gate(() => new Promise((res, rej) => loader.load(BASE + file, async (g) => {
    await fitTextures(g.scene); await breathe();
    g.scene.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = false; } });
    await prepare(g.scene);
    res(g.scene);
  }, track(file), rej))));
  return cache.get(file);
}

// Start loading models early; ready(key) tells whether a model has finished.
const done = new Set();
export function preload(keys) { for (const k of keys) loadModel(k).then(() => done.add(k)).catch(() => done.add(k)); }
export const ready = (key) => done.has(key);
