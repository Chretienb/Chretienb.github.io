// Motion transfer: copies a real motion-captured run (Adobe Mixamo's "run", played on the X Bot model
// that the game already loads) onto the skeleton built for your runner. Each frame it reads how every
// X Bot bone has turned away from its rest pose and turns the matching bone of your runner the same way.
// The two rest poses differ (X Bot rests in a T-pose with arms out; your runner stands with arms down),
// so each limb is first lined up with the X Bot's, then given the same motion.
import * as THREE from "three";

// your runner's bone -> [X Bot bone, its end point] and [your bone's end point]
const MAP = [
  ["hips", "Hips", "Spine", "spine"],
  ["spine", "Spine1", "Spine2", "chest"],
  ["chest", "Spine2", "Neck", "head"],
  ["head", "Head", "HeadTop_End", "headTop"],
  ["armL", "LeftArm", "LeftForeArm", "foreL"], ["foreL", "LeftForeArm", "LeftHand", "handL"],
  ["armR", "RightArm", "RightForeArm", "foreR"], ["foreR", "RightForeArm", "RightHand", "handR"],
  ["thighL", "LeftUpLeg", "LeftLeg", "shinL"], ["shinL", "LeftLeg", "LeftFoot", "footL"], ["footL", "LeftFoot", "LeftToeBase", "toeL"],
  ["thighR", "RightUpLeg", "RightLeg", "shinR"], ["shinR", "RightLeg", "RightFoot", "footR"], ["footR", "RightFoot", "RightToeBase", "toeR"],
];

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), m1 = new THREE.Matrix4();

// rotation / position of `o` as seen from `frame`
const relQuat = (o, frame, out) => { o.getWorldQuaternion(out); frame.getWorldQuaternion(q2); return out.premultiply(q2.invert()); };
const relPos = (o, frame, out) => { o.getWorldPosition(out); return frame.worldToLocal(out); };

// Call right after the X Bot loads, before its animation has moved anything (it is still in its rest pose).
export function captureRest(xbot, frame) {
  const get = (n) => xbot.getObjectByName("mixamorig" + n) || xbot.getObjectByName("mixamorig:" + n);
  frame.updateMatrixWorld(true);
  const rest = {};
  for (const [, xb, xEnd] of MAP) {
    const b = get(xb), e = get(xEnd);
    if (!b || !e) continue;
    rest[xb] = { bone: b, quat: relQuat(b, frame, new THREE.Quaternion()), dir: relPos(e, frame, new THREE.Vector3()).sub(relPos(b, frame, new THREE.Vector3())).normalize(), y: relPos(b, frame, new THREE.Vector3()).y };
  }
  return rest;
}

// ours: your rigged runner (straight after cloning, still in its rest pose). frame: the runner's root.
export function createMocapRetarget(ours, rest, frame) {
  const bone = (n) => ours.getObjectByName("rig_" + n);
  // rest positions of your bones in the model's own space (rest rotations are all zero, so offsets just add up)
  const at = {};
  const walk = (b, base) => { const p = base.clone().add(b.position); at[b.name.slice(4)] = p; b.children.forEach((c) => c.isBone && walk(c, p)); };
  const root = bone("hips"); if (!root) return null;
  walk(root, new THREE.Vector3());
  const links = [];
  for (const [mine, xb, , myEnd] of MAP) {
    const b = bone(mine), r = rest[xb];
    if (!b || !r || !at[myEnd]) continue;
    const myDir = at[myEnd].clone().sub(at[mine]).normalize();
    // align: turn my limb's rest direction onto the X Bot's rest direction
    links.push({ b, r, align: new THREE.Quaternion().setFromUnitVectors(myDir, r.dir), parent: b.parent && b.parent.isBone ? b.parent : null, target: new THREE.Quaternion() });
  }
  const byBone = new Map(links.map((l) => [l.b, l]));
  const hipY = root.position.y, hipsRest = rest.Hips;
  const scale = at.head && rest.Head ? at.head.y / rest.Head.y : 1;   // your runner's size vs the X Bot's

  return () => {
    for (const l of links) {
      relQuat(l.r.bone, frame, q1);                       // X Bot bone now
      q1.multiply(q2.copy(l.r.quat).invert());           // ...minus its rest pose = how it has turned
      l.target.copy(q1).multiply(l.align);                // same turn, applied to my lined-up limb
      const p = l.parent && byBone.get(l.parent);
      if (p) l.b.quaternion.copy(p.target).invert().multiply(l.target);
      else l.b.quaternion.copy(l.target);
    }
    if (hipsRest) {                                        // the up-and-down of each stride
      relPos(hipsRest.bone, frame, v2);
      root.position.y = hipY + (v2.y - hipsRest.y) * scale;
    }
  };
}
