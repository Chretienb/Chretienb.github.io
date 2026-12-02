// Automatic rigging for the Dustbound models (they arrive as single frozen meshes with no skeleton).
// When a model loads, this finds its body parts from the shape itself, places bones at the joints,
// works out which bones move each part of the surface (blending smoothly at the joints), and turns
// the mesh into a skinned mesh. The animators below then drive a running stride or a gallop.
// Everything happens in memory; the .glb files are never changed.
import * as THREE from "three";

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mean = (arr, i) => arr.reduce((s, p) => s + p[i], 0) / Math.max(1, arr.length);
// min/max with a loop: Safari refuses Math.max(...bigArray) past ~65k values, and these models have more
const maxOf = (arr, f) => { let m = -Infinity; for (const p of arr) { const v = f(p); if (v > m) m = v; } return m; };
const minOf = (arr, f) => { let m = Infinity; for (const p of arr) { const v = f(p); if (v < m) m = v; } return m; };

// Bring every mesh into the model's own space (metres, facing -Z, feet at y = 0) and detach it.
function bake(wrapper) {
  wrapper.updateMatrixWorld(true);
  const inv = wrapper.matrixWorld.clone().invert(), parts = [];
  wrapper.traverse((o) => { if (o.isMesh) parts.push(o); });
  const out = parts.map((m) => {
    const g = m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    return { g, material: m.material };
  });
  [...wrapper.children].forEach((c) => wrapper.remove(c));
  return out;
}
function sample(parts, max = 60000) {
  const P = [];
  for (const { g } of parts) {
    const a = g.attributes.position, step = Math.max(1, Math.floor(a.count / max));
    for (let i = 0; i < a.count; i += step) P.push([a.getX(i), a.getY(i), a.getZ(i)]);
  }
  return P;
}
function makeBones(defs) {
  const map = {}, list = [];
  for (const [name, parent, x, y, z] of defs) {
    const b = new THREE.Bone(); b.name = "rig_" + name; b.userData.at = new THREE.Vector3(x, y, z);
    if (parent) { map[parent].add(b); b.position.copy(b.userData.at).sub(map[parent].userData.at); } else b.position.set(x, y, z);
    map[name] = b; b.userData.index = list.length; list.push(b);
  }
  return { map, list };
}
// Let the screen draw between chunks of work, so setting up a model never freezes the game.
const pause = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
async function skin(wrapper, parts, bones, weigh) {
  const v = new THREE.Vector3();
  for (const { g, material } of parts) {
    const pos = g.attributes.position, n = pos.count;
    const idx = new Uint16Array(n * 4), wts = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      if ((i & 4095) === 4095) await pause();
      v.fromBufferAttribute(pos, i);
      const w = weigh(v); let sum = 0, k = 0;
      for (const [name, wt] of w) { if (wt <= 0.001 || k > 3) continue; idx[i * 4 + k] = bones.map[name].userData.index; wts[i * 4 + k] = wt; sum += wt; k++; }
      if (!sum) { wts[i * 4] = 1; } else for (let j = 0; j < k; j++) wts[i * 4 + j] /= sum;
    }
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(idx, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(wts, 4));
    const sm = new THREE.SkinnedMesh(g, material);
    sm.castShadow = sm.receiveShadow = true; sm.frustumCulled = false;
    wrapper.add(sm);
  }
  wrapper.add(bones.list[0]);
  wrapper.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones.list);
  wrapper.traverse((o) => { if (o.isSkinnedMesh) o.bind(skeleton); });
}

// ---------------- people ----------------
export async function rigHumanoid(wrapper) {
  const parts = bake(wrapper), P = sample(parts);
  const H = maxOf(P, (p) => p[1]);
  const band = (a, b) => P.filter((p) => p[1] >= a * H && p[1] < b * H);
  const legs = band(0.12, 0.36), zc = mean(legs, 2);
  const legX = Math.max(0.04 * H, (mean(legs.filter((p) => p[0] > 0), 0) - mean(legs.filter((p) => p[0] < 0), 0)) / 2);
  const k = H / 1.85;                                                   // sizes below are for a 1.85 m person

  // Trace each arm through the model: at a given height, the arm is the cluster of points
  // separated from the body by a gap. Shoulder -> elbow -> wrist.
  const cluster = (lo, hi, side) => {
    const v = band(lo, hi).filter((p) => Math.sign(p[0]) === side).map((p) => [Math.abs(p[0]), p[2]]).sort((a, b) => a[0] - b[0]);
    if (v.length < 12) return null;
    let gi = -1, g = 0.025 * k;
    for (let i = 1; i < v.length; i++) { const d = v[i][0] - v[i - 1][0]; if (d > g) { g = d; gi = i; } }
    if (gi < 0) return null;
    const outer = v.slice(gi); return outer.length > 6 ? { x: mean(outer, 0), z: mean(outer, 1) } : null;
  };
  const shoulderX = maxOf(band(0.78, 0.83), (p) => Math.abs(p[0])) * 0.8;
  const arm = {};
  for (const side of [-1, 1]) {
    const S = new THREE.Vector3(side * shoulderX, 0.8 * H, zc);
    const w = cluster(0.42, 0.48, side) || cluster(0.46, 0.52, side);
    const W = w ? new THREE.Vector3(side * w.x, 0.45 * H, w.z) : new THREE.Vector3(side * (shoulderX + 0.06 * k), 0.45 * H, zc);
    const e = cluster(0.58, 0.64, side) || cluster(0.55, 0.61, side) || cluster(0.52, 0.58, side);
    const E = e ? new THREE.Vector3(side * e.x, 0.62 * H, e.z) : S.clone().lerp(W, 0.52);
    const T = W.clone().add(W.clone().sub(E).setLength(0.09 * k));     // fingertips
    arm[side] = { S, E, W, T, up: S.distanceTo(E), lo: E.distanceTo(T) };
  }
  await pause();
  const L = arm[-1], R = arm[1];
  const B = makeBones([
    ["hips", null, 0, 0.52 * H, zc], ["spine", "hips", 0, 0.63 * H, zc], ["chest", "spine", 0, 0.74 * H, zc], ["head", "chest", 0, 0.86 * H, zc],
    ["armL", "chest", L.S.x, L.S.y, L.S.z], ["foreL", "armL", L.E.x, L.E.y, L.E.z],
    ["armR", "chest", R.S.x, R.S.y, R.S.z], ["foreR", "armR", R.E.x, R.E.y, R.E.z],
    ["thighL", "hips", -legX, 0.5 * H, zc], ["shinL", "thighL", -legX, 0.28 * H, zc], ["footL", "shinL", -legX, 0.06 * H, zc],
    ["thighR", "hips", legX, 0.5 * H, zc], ["shinR", "thighR", legX, 0.28 * H, zc], ["footR", "shinR", legX, 0.06 * H, zc],
    // end points (no skin attached): they tell the motion transfer which way each limb points
    ["handL", "foreL", L.W.x, L.W.y, L.W.z], ["handR", "foreR", R.W.x, R.W.y, R.W.z],
    ["toeL", "footL", -legX, 0.015 * H, zc - 0.12 * H], ["toeR", "footR", legX, 0.015 * H, zc - 0.12 * H],
    ["headTop", "head", 0, H, zc],
  ]);

  // Where the gap between body and arm is, height by height (every 2% of height), per side.
  const gapAt = { "-1": [], "1": [] };
  for (let i = 0; i < 30; i++) {
    if (i % 6 === 5) await pause();
    const lo = 0.34 + i * 0.02;
    for (const side of [-1, 1]) {
      const v = band(lo, lo + 0.02).filter((p) => Math.sign(p[0]) === side).map((p) => Math.abs(p[0])).sort((a, b) => a - b);
      let gi = -1, g = 0.02 * k;
      for (let j = 1; j < v.length; j++) { const d = v[j] - v[j - 1]; if (d > g) { g = d; gi = j; } }
      gapAt[side][i] = gi > 0 ? (v[gi - 1] + v[gi]) / 2 : null;
    }
  }
  // where one side shows no gap (the arm touches the body there), borrow the other side's gap at that height
  for (let i = 0; i < 30; i++) for (const side of [-1, 1]) if (gapAt[side][i] == null) gapAt[side][i] = gapAt[-side][i];
  const bodySide = (v, h) => { const i = Math.floor((h - 0.34) / 0.02), g = i >= 0 && i < 30 ? gapAt[Math.sign(v.x) || 1][i] : null; return g != null && Math.abs(v.x) < g; };
  // how far out the arm's line is at a given height (the inside edge of the sleeve is a little inside it)
  const lineX = (A, y) => { const pts = [A.S, A.E, A.W, A.T]; for (let i = 0; i < 3; i++) { const a = pts[i], b = pts[i + 1]; if ((y <= a.y && y >= b.y) || (y >= a.y && y <= b.y)) { const t = (y - a.y) / ((b.y - a.y) || 1); return Math.abs(a.x + (b.x - a.x) * t); } } return Math.abs(y > A.S.y ? A.S.x : A.T.x); };

  // distance from a point to a segment, and how far along it (0..1)
  const seg = (v, a, b) => { const ab = b.clone().sub(a), t = Math.min(1, Math.max(0, v.clone().sub(a).dot(ab) / ab.lengthSq())); return [v.distanceTo(a.clone().addScaledVector(ab, t)), t]; };
  const RAD = 0.078 * k;                                                 // sleeve radius around the arm's line
  const torso = (v, h) => {
    if (h < 0.53) {
      const s = v.x < 0 ? "L" : "R", toHips = smooth(0.44, 0.53, h), knee = smooth(0.25, 0.31, h), ankle = smooth(0.05, 0.09, h);
      return [["foot" + s, (1 - ankle) * (1 - toHips)], ["shin" + s, ankle * (1 - knee) * (1 - toHips)], ["thigh" + s, knee * (1 - toHips)], ["hips", toHips]];
    }
    if (h < 0.84) { const a = smooth(0.56, 0.66, h), b = smooth(0.68, 0.78, h); return [["hips", 1 - a], ["spine", a * (1 - b)], ["chest", b]]; }
    const hd = smooth(0.83, 0.88, h); return [["chest", 1 - hd], ["head", hd]];
  };
  await pause();
  await skin(wrapper, parts, B, (v) => {
    const h = v.y / H;
    const base = torso(v, h);
    if (h < 0.34 || h > 0.86 || Math.abs(v.x) < 0.07 * k || bodySide(v, h)) return base;
    const A = v.x < 0 ? L : R, s = v.x < 0 ? "L" : "R";
    if (Math.abs(v.x) < lineX(A, v.y) - RAD * 0.75) return base;          // inside the sleeve's inner edge: that's body, not arm
    const [du, tu] = seg(v, A.S, A.E), [dl] = seg(v, A.E, A.T);
    const d = Math.min(du, dl);
    const onArm = 1 - smooth(RAD * 0.85, RAD * 1.35, d);                 // only the sleeve around the arm's line moves with it
    if (onArm <= 0) return base;
    const fore = dl < du ? 1 : smooth(0.8, 1.0, tu) * 0.5;                // blend across the elbow
    const shoulder = du <= dl ? 1 - smooth(0.0, 0.3, tu) : 0;             // blend into the chest at the shoulder
    const armW = onArm * (1 - shoulder * 0.6);
    return [["fore" + s, armW * fore], ["arm" + s, armW * (1 - fore)], ...base.map(([n, w]) => [n, w * (1 - armW)])];
  });
  return wrapper;
}

// Drives a rigged person. s: { run (0..1), speed, air, slide, dead }
export function humanAnimator(root) {
  const b = (n) => root.getObjectByName("rig_" + n);
  const J = { hips: b("hips"), spine: b("spine"), chest: b("chest"), head: b("head"), armL: b("armL"), armR: b("armR"), foreL: b("foreL"), foreR: b("foreR"),
              thighL: b("thighL"), thighR: b("thighR"), shinL: b("shinL"), shinR: b("shinR"), footL: b("footL"), footR: b("footR") };
  if (!J.hips) return null;
  const hipY = J.hips.position.y;
  let t = 0;
  const ease = (o, k, target, dt) => { o.rotation.x += (target - o.rotation.x) * (1 - Math.exp(-dt * k)); };
  return (dt, s) => {
    const r = s.run;
    t += dt * (11 + (s.speed || 15) * 0.42) * (r > 0 ? 1 : 0.25);              // fast cadence
    const sw = Math.sin(t);
    const drive = (x) => (x > 0 ? x * 1.15 : x * 0.75);                          // knee drives high forward, shorter push back
    let thL = drive(-sw) * r, thR = drive(sw) * r;
    let shL = -(Math.max(0, Math.sin(t + Math.PI + 1.5)) * 2.0 + 0.2) * r, shR = -(Math.max(0, Math.sin(t + 1.5)) * 2.0 + 0.2) * r;   // heels kick up
    let arL = sw * 1.05 * r, arR = -sw * 1.05 * r, foL = (1.45 + sw * 0.25) * r, foR = (1.45 - sw * 0.25) * r, lean = -0.34 * r;      // hard arm pump, bent elbows, chest forward
    if (s.air) { thL = 0.9; thR = 0.25; shL = -1.2; shR = -0.4; arL = -0.6; arR = 0.7; foL = foR = 1.1; lean = -0.1; }
    if (s.slide) { thL = 0.95; thR = 0.75; shL = 0; shR = -1.35; arL = -0.95; arR = -0.55; foL = 0.3; foR = 0.55; lean = -0.4; }   // lead leg flat out, back leg tucked, hands back
    if (s.dead) { thL = thR = 0.2; shL = shR = -0.3; arL = arR = -1.2; foL = foR = 0.4; lean = -0.3; }
    const k = 22;
    ease(J.thighL, k, thL, dt); ease(J.thighR, k, thR, dt); ease(J.shinL, k, shL, dt); ease(J.shinR, k, shR, dt);
    ease(J.armL, k, arL, dt); ease(J.armR, k, arR, dt); ease(J.foreL, k, foL, dt); ease(J.foreR, k, foR, dt);
    ease(J.spine, 10, lean, dt);
    J.footL.rotation.x = -J.shinL.rotation.x * 0.4; J.footR.rotation.x = -J.shinR.rotation.x * 0.4;
    J.chest.rotation.y = sw * 0.2 * r;                                   // shoulders turn against the hips
    J.hips.rotation.y = -sw * 0.12 * r;
    J.hips.position.y = hipY + (Math.abs(Math.cos(t)) - 0.55) * 0.1 * r;   // airborne bound between strides
    J.head.rotation.x = 0.22 * r;                                        // eyes up the trail
  };
}

// ---------------- four-legged animals ----------------
export async function rigQuadruped(wrapper, opts = {}) {
  const parts = bake(wrapper), P = sample(parts);
  const H = maxOf(P, (p) => p[1]);
  const minZ = minOf(P, (p) => p[2]), maxZ = maxOf(P, (p) => p[2]), L = maxZ - minZ, cz = (minZ + maxZ) / 2;
  const belly = (opts.belly ?? 0.46) * H;                             // below this height, it's leg
  const legPts = P.filter((p) => p[1] < belly);
  const group = (front, left) => legPts.filter((p) => (p[2] < cz) === front && (p[0] < 0) === left);
  const top = (pts) => { const t = pts.filter((p) => p[1] > belly - 0.15 * H); const u = t.length ? t : pts; return [mean(u, 0), mean(u, 2)]; };
  const knee = (pts) => { const k = pts.filter((p) => Math.abs(p[1] - belly * 0.5) < 0.08 * H); const u = k.length ? k : pts; return [mean(u, 0), mean(u, 2)]; };
  const legs = { FL: group(true, true), FR: group(true, false), BL: group(false, true), BR: group(false, false) };
  const defs = [["body", null, 0, belly + 0.18 * H, cz]];
  for (const [n, pts] of Object.entries(legs)) {
    const [tx, tz] = top(pts), [kx, kz] = knee(pts);
    defs.push(["up" + n, "body", tx || (n.endsWith("L") ? -0.1 : 0.1), belly + 0.06 * H, tz || cz]);
    defs.push(["lo" + n, "up" + n, kx || tx || 0, belly * 0.5, kz || tz || cz]);
  }
  const neckZ = minZ + L * (opts.neck ?? 0.28), tailZ = maxZ - L * (opts.tail ?? 0.13);
  defs.push(["head", "body", 0, belly + 0.25 * H, neckZ], ["tail", "body", 0, belly + 0.2 * H, tailZ]);
  const B = makeBones(defs);
  await pause();
  await skin(wrapper, parts, B, (v) => {
    if (v.y < belly + 0.04 * H) {
      const n = (v.z < cz ? "F" : "B") + (v.x < 0 ? "L" : "R");
      const toBody = smooth(belly - 0.12 * H, belly + 0.04 * H, v.y);
      const lower = 1 - smooth(belly * 0.42, belly * 0.6, v.y);
      return [["lo" + n, lower * (1 - toBody)], ["up" + n, (1 - lower) * (1 - toBody)], ["body", toBody]];
    }
    if (v.z < neckZ + 0.05 * L) { const hw = smooth(neckZ + 0.05 * L, neckZ - 0.05 * L, v.z); return [["head", hw], ["body", 1 - hw]]; }
    if (v.z > tailZ - 0.03 * L) { const tw = smooth(tailZ - 0.03 * L, tailZ + 0.05 * L, v.z); return [["tail", tw], ["body", 1 - tw]]; }
    return [["body", 1]];
  });
  return wrapper;
}

// Drives a rigged animal. pace: 0 = standing, 1 = full gallop.
export function quadAnimator(root, opts = {}) {
  const b = (n) => root.getObjectByName("rig_" + n);
  const body = b("body"); if (!body) return null;
  const legs = ["FL", "FR", "BL", "BR"].map((n, i) => ({ up: b("up" + n), lo: b("lo" + n), phase: [0, 0.4, Math.PI, Math.PI + 0.4][i], front: n[0] === "F" }));
  const head = b("head"), tail = b("tail"), y0 = body.position.y;
  const { swing = 0.45, bend = 0.7, rate = 1, bob = 0.06 } = opts;
  let t = Math.random() * 10;
  return (dt, pace = 1) => {
    t += dt * (5 + pace * 8) * rate;
    for (const l of legs) {
      const s = Math.sin(t + l.phase);
      l.up.rotation.x = s * swing * pace;
      l.lo.rotation.x = (l.front ? 1 : -1) * Math.max(0, Math.sin(t + l.phase + 1.2)) * bend * pace;
    }
    body.position.y = y0 + Math.abs(Math.sin(t)) * bob * pace;
    body.rotation.x = Math.sin(t) * 0.05 * pace;
    head.rotation.x = Math.sin(t + 0.6) * 0.08 * pace;
    tail.rotation.y = Math.sin(t * 0.8) * 0.35;
  };
}
