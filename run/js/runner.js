// The runner: a motion-captured human (Mixamo "X Bot" from the Three.js examples) dressed to match the
// character sheet: rust-orange hooded jacket, slate cargo pants, tan hiking shoes, short black hair.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { loadModel } from "./models.js";
import { humanAnimator } from "./autorig.js";
import { captureRest, createMocapRetarget } from "./mocap.js";

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
const C = {
  skin: std({ color: 0x4f2f1f, roughness: 0.55 }),
  jacket: std({ color: 0xb4512a, roughness: 0.8 }),
  jacketDark: std({ color: 0x8e3c1d, roughness: 0.85 }),
  zip: std({ color: 0x2a2420, roughness: 0.5 }),
  pants: std({ color: 0x50565e, roughness: 0.95 }),
  pocket: std({ color: 0x474d55, roughness: 0.95 }),
  shoe: std({ color: 0xb89470, roughness: 0.9 }),
  sole: std({ color: 0x4a3c30, roughness: 0.9 }),
  hair: std({ color: 0x14100d, roughness: 1 }),
};

export function createRunner(url, modelKey) {
  const root = new THREE.Group();

  // Stand-in figure shown until the model has loaded (and kept if it can't load).
  const stand = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 0.55, 6, 12), C.jacket); torso.position.y = 1.15;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), C.skin); head.position.y = 1.8;
  const legs = [-0.15, 0.15].map((x) => { const p = new THREE.Group(); p.position.set(x, 0.78, 0); const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.75, 0.2), C.pants); l.position.y = -0.38; p.add(l); stand.add(p); return p; });
  stand.add(torso, head); stand.traverse((m) => m.isMesh && (m.castShadow = true));
  root.add(stand);
  if (modelKey) stand.visible = false;           // with your model, show nothing until it has loaded

  const api = { root, model: null, mixer: null, run: null, idle: null, ready: !modelKey };
  let t = 0;

  new GLTFLoader().load(url, (gltf) => {
    const model = gltf.scene;
    model.scale.setScalar(1.12);
    model.rotation.y = Math.PI;                                   // face down the trail
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (/joint/i.test(o.material.name)) o.visible = false; o.material = C.skin; } });
    model.updateMatrixWorld(true);
    const bone = (n) => model.getObjectByName(n) || model.getObjectByName(n.replace("mixamorig", "mixamorig:"));
    const wear = (boneName, geo, mat, x = 0, y = 0, z = 0) => {
      const b = bone(boneName); if (!b) return;
      const ws = new THREE.Vector3(); b.getWorldScale(ws);
      const k = (1 / ws.x) * 1.12, m = new THREE.Mesh(geo, mat);
      m.scale.setScalar(k); m.position.set(x * k, y * k, z * k); m.castShadow = true; b.add(m);
    };
    const cyl = (r0, r1, h, sx = 1, sz = 1) => { const g = new THREE.CylinderGeometry(r0, r1, h, 18); g.scale(sx, 1, sz); return g; };
    // A tube from one joint to the next, following the bone's real direction (this rig's bones don't point along +Y).
    const Y = new THREE.Vector3(0, 1, 0);
    const span = (from, to, geo, mat, start = 0, end = 1) => {
      const b = bone(from), c = bone(to); if (!b || !c) return;
      const ws = new THREE.Vector3(); b.getWorldScale(ws);
      const k = (1 / ws.x) * 1.12, v = c.position.clone(), L = v.length(), dir = v.normalize();
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(k, L * (end - start), k);
      m.quaternion.setFromUnitVectors(Y, dir);
      m.position.copy(dir).multiplyScalar(L * (start + end) / 2);
      m.castShadow = true; b.add(m);
    };
    const tube = (r0, r1) => new THREE.CylinderGeometry(r1, r0, 1, 16);   // r0 at the joint, r1 at the far end
    // jacket
    wear("mixamorigSpine", cyl(0.155, 0.15, 0.2, 1.08, 0.86), C.jacket, 0, 0.07, 0);
    wear("mixamorigSpine1", cyl(0.168, 0.155, 0.22, 1.1, 0.85), C.jacket, 0, 0.1, 0);
    wear("mixamorigSpine2", cyl(0.17, 0.168, 0.24, 1.18, 0.84), C.jacket, 0, 0.1, 0);
    wear("mixamorigSpine", cyl(0.16, 0.16, 0.05, 1.08, 0.88), C.jacketDark, 0, -0.03, 0);        // elastic hem
    wear("mixamorigSpine1", new THREE.BoxGeometry(0.012, 0.42, 0.012), C.zip, 0, 0.12, 0.145);    // zipper
    wear("mixamorigNeck", cyl(0.085, 0.1, 0.1), C.jacket, 0, 0.03, 0);                           // collar
    const hood = new THREE.SphereGeometry(0.13, 16, 10); hood.scale(1.05, 0.62, 0.62);
    wear("mixamorigNeck", hood, C.jacketDark, 0, 0.02, -0.1);                                     // hood down on the back
    for (const s of ["Left", "Right"]) {
      span(`mixamorig${s}Shoulder`, `mixamorig${s}Arm`, tube(0.07, 0.072), C.jacket, 0.3, 1.05);    // shoulder cap
      span(`mixamorig${s}Arm`, `mixamorig${s}ForeArm`, tube(0.076, 0.066), C.jacket, -0.08, 1.08);   // sleeve
      span(`mixamorig${s}ForeArm`, `mixamorig${s}Hand`, tube(0.066, 0.054), C.jacket, -0.04, 0.92);       // forearm sleeve
      span(`mixamorig${s}ForeArm`, `mixamorig${s}Hand`, tube(0.053, 0.053), C.jacketDark, 0.9, 1.0); // cuff
      // cargo pants (a little baggy at the thigh)
      span(`mixamorig${s}UpLeg`, `mixamorig${s}Leg`, tube(0.118, 0.09), C.pants, -0.12, 1.06);
      span(`mixamorig${s}UpLeg`, `mixamorig${s}Leg`, tube(0.112, 0.108), C.pocket, 0.42, 0.62);    // cargo pocket band
      span(`mixamorig${s}Leg`, `mixamorig${s}Foot`, tube(0.09, 0.078), C.pants, -0.06, 1.0);
      // hiking shoes along the foot
      span(`mixamorig${s}Foot`, `mixamorig${s}ToeBase`, new THREE.BoxGeometry(0.12, 1, 0.11), C.shoe, -0.35, 1.45);
      span(`mixamorig${s}Foot`, `mixamorig${s}ToeBase`, new THREE.BoxGeometry(0.13, 1, 0.03), C.sole, -0.35, 1.5);
    }
    wear("mixamorigHips", cyl(0.17, 0.2, 0.3, 1.08, 0.92), C.pants, 0, -0.05, 0);
    const hair = new THREE.SphereGeometry(0.114, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); hair.scale(1, 0.78, 1.04);
    wear("mixamorigHead", hair, C.hair, 0, 0.115, -0.01);

    const mixer = new THREE.AnimationMixer(model);
    const clip = (n) => gltf.animations.find((a) => a.name === n);
    api.run = mixer.clipAction(clip("run")); api.idle = mixer.clipAction(clip("idle"));
    api.idle.play(); api.run.play(); api.run.setEffectiveWeight(0);
    api.mixer = mixer; api.model = model;
    root.add(model); stand.visible = false; if (modelKey) model.visible = false;   // the mocap figure only drives your runner; it is never shown
    xrest = captureRest(model, root);                 // its rest pose, before the animation moves it
    linkMocap();
  });

  // Your Dustbound runner (a sculpted model with no skeleton): once loaded it replaces the stand-in.
  let custom = null, ct = 0, stride = null, xrest = null, mocap = null;
  // once both your runner and the mocap figure are loaded, connect them
  const linkMocap = () => { if (custom && xrest && !mocap) mocap = createMocapRetarget(custom, xrest, root); };
  if (modelKey) loadModel(modelKey).then((m) => {
    custom = m; root.add(m); stride = humanAnimator(m); linkMocap(); api.ready = true;
    stand.visible = false; if (api.model) api.model.visible = false;
  }).catch(() => { stand.visible = true; api.ready = true; });   // if your model can't load, fall back to the stand-in
  const updateCustom = (dt, s) => {
    ct += dt * (s.running && !s.dead ? 9 + s.speed * 0.25 : 2);
    const run = s.running && !s.dead && s.y === 0 ? 1 : 0;
    const special = (s.y > 0 && !s.dead) || s.slide > 0 || s.dead;   // jump, slide or fall: hand-made poses
    if (api.model) {                                                    // keep the mocap figure playing (it stays hidden)
      const w = THREE.MathUtils.lerp(api.run.getEffectiveWeight(), run, 1 - Math.exp(-dt * 8));
      api.run.setEffectiveWeight(w); api.idle.setEffectiveWeight(1 - w);
      api.run.timeScale = 0.85 + s.speed / 34;                          // faster run as the game speeds up
      api.mixer.update(dt);
    }
    if (mocap && !special) mocap();
    else stride?.(dt, { run, speed: s.speed, air: s.y > 0 && !s.dead, slide: s.slide > 0, dead: s.dead });
    const drop = s.slide > 0 && !s.dead ? -0.5 : 0;                   // sit the hips down on the dirt while sliding
    custom.position.y += (drop - custom.position.y) * (1 - Math.exp(-dt * 18));
    // slide: tip the whole body back (feet first, about 65 degrees) so he slides low under the branch
    const lean = s.dead ? -Math.min(1.5, s.deadT * 5) : s.fly ? -0.6 : s.slide > 0 ? 0.78 : mocap ? -0.06 * run : -0.1 * run;   // fly: lean into it like a superhero
    custom.rotation.x += (lean - custom.rotation.x) * (1 - Math.exp(-dt * (s.slide > 0 ? 18 : 12)));  // lean forward, slide back, fall
    custom.rotation.z = s.tilt;
  };

  // s: { running, dead, deadT, speed, y, slide, tilt, fly }
  api.update = (dt, s) => {
    if (custom) { updateCustom(dt, s); return; }
    if (api.model) {
      const w = THREE.MathUtils.lerp(api.run.getEffectiveWeight(), s.running && !s.dead ? 1 : 0, 1 - Math.exp(-dt * 8));
      api.run.setEffectiveWeight(w); api.idle.setEffectiveWeight(1 - w);
      api.run.timeScale = s.y > 0 ? 0.35 : 0.75 + s.speed / 40;
      api.mixer.update(s.dead ? dt * 0.2 : dt);
      const m = api.model, sq = s.slide > 0 ? 0.55 : 1;
      m.scale.y += (1.12 * sq - m.scale.y) * (1 - Math.exp(-dt * 20));
      m.rotation.x = s.dead ? -Math.min(1.45, s.deadT * 5) : s.slide > 0 ? -0.35 : s.y > 0 ? -0.12 : 0;
      m.rotation.z = s.tilt;
    } else {
      t += dt * (s.running ? 10 : 0); legs[0].rotation.x = Math.sin(t) * 0.8; legs[1].rotation.x = -Math.sin(t) * 0.8;
      stand.scale.y = s.slide > 0 ? 0.55 : 1; stand.rotation.x = s.dead ? -Math.min(1.4, s.deadT * 5) : 0;
    }
  };
  return api;
}
