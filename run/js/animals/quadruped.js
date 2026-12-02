// Shared four-legged body builder with a gallop cycle. Each animal file passes its own proportions and extras.
// Models face -Z (down the trail). The hips/shoulders are pivots, so the legs swing and the knees bend.
import * as THREE from "three";

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });

export function quadruped(o) {
  const {
    hide, len, girth, width, legLen, frontLegLen = legLen, legW, lowerLegW = legW * 0.75,
    neckLen, neckR = girth * 0.45, neckTilt, headSize, snout, earSize = 0.08, tailLen = 0.6,
    hoof = 0x2a2420, stride = 0.6, bob = 0.06,
  } = o;
  const skin = hide.isMaterial ? hide : std(hide);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();                 // everything that bobs
  root.add(bodyGroup);

  const bodyY = (legLen + frontLegLen) / 2 + girth * 0.35;
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);
  body.scale.set(width, girth, len / 2);
  body.position.y = bodyY;
  body.rotation.x = Math.atan2(frontLegLen - legLen, len) * 0.9;
  bodyGroup.add(body);

  // neck + head
  const neck = new THREE.Group();
  neck.position.set(0, bodyY + girth * 0.35 + (frontLegLen - legLen) * 0.4, -len * 0.4);
  neck.rotation.x = neckTilt;
  const neckGeo = new THREE.CylinderGeometry(neckR * 0.8, neckR, neckLen + neckR, 12);
  neckGeo.translate(0, (neckLen + neckR) / 2 - neckR * 0.5, 0); neckGeo.rotateX(-Math.PI / 2);
  neck.add(new THREE.Mesh(neckGeo, skin));
  const head = new THREE.Group();
  head.position.z = -neckLen;
  head.rotation.x = -neckTilt - (o.headDown || 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), skin);
  skull.scale.set(headSize[0], headSize[1], headSize[2]); skull.position.z = -headSize[2] * 0.4;
  head.add(skull);
  if (snout) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(snout[1] * 0.9, snout[1], snout[0], 12), o.snoutMat || skin);
    s.rotation.x = Math.PI / 2; s.position.set(0, -headSize[1] * 0.25, -headSize[2] * 0.95 - snout[0] * 0.3);
    head.add(s);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(snout[1] * 0.75, 10, 8), std({ color: 0x1d1714 }));
    nose.position.set(0, -headSize[1] * 0.2, -headSize[2] * 0.95 - snout[0] * 0.78); nose.scale.set(1, 0.7, 0.4);
    head.add(nose);
  }
  for (const s of [-1, 1]) {                         // eyes and ears
    const eye = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.025, headSize[0] * 0.09), 8, 6), std({ color: 0x120c08, roughness: 0.2 }));
    eye.position.set(s * headSize[0] * 0.72, headSize[1] * 0.25, -headSize[2] * 0.75); head.add(eye);
    if (earSize) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(earSize, earSize * 2.2, 8), skin);
      ear.position.set(s * headSize[0] * 0.6, headSize[1] * 0.95, -headSize[2] * 0.1); ear.rotation.z = -s * 0.35; ear.scale.z = 0.5;
      head.add(ear);
    }
  }
  neck.add(head);
  bodyGroup.add(neck);

  // legs: hip pivot -> upper leg -> knee pivot -> lower leg -> hoof/paw
  const hoofMat = std({ color: hoof, roughness: 0.6 });
  const legs = [];
  const makeLeg = (x, z, L, phase, front) => {
    const hip = new THREE.Group(); hip.position.set(x, L, z);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(legW, legW * 0.85, L * 0.55, 10), skin); up.position.y = -L * 0.27;
    const knee = new THREE.Group(); knee.position.y = -L * 0.52;
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(lowerLegW, lowerLegW * 0.9, L * 0.5, 8), o.lowerLegMat || skin); lo.position.y = -L * 0.24;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(lowerLegW * 1.05, lowerLegW * 1.2, L * 0.08, 10), hoofMat); foot.position.y = -L * 0.47;
    knee.add(lo, foot); hip.add(up, knee);
    [up, lo, foot].forEach((m) => (m.castShadow = true));
    root.add(hip);
    legs.push({ hip, knee, phase, front });
  };
  const lx = width * 0.55, fz = -len * 0.32, bz = len * 0.32;
  makeLeg(-lx, fz, frontLegLen, 0, true); makeLeg(lx, fz, frontLegLen, 0.35, true);
  makeLeg(-lx, bz, legLen, Math.PI, false); makeLeg(lx, bz, legLen, Math.PI + 0.35, false);

  // tail
  const tail = new THREE.Group();
  tail.position.set(0, bodyY + girth * 0.4, len * 0.48);
  const tailGeo = new THREE.CylinderGeometry(0.015, 0.035, tailLen, 6); tailGeo.translate(0, -tailLen / 2, 0);
  tail.add(new THREE.Mesh(tailGeo, skin)); tail.rotation.x = o.tailUp ? -2.6 : 0.5;
  if (o.tailTuft) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), std({ color: o.tailTuft })); t.position.y = -tailLen; t.scale.y = 1.8; tail.add(t); }
  bodyGroup.add(tail);

  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });

  let t = Math.random() * 10;
  const api = {
    root, body, neck, head, legs, tail, skin, bodyY,
    height: bodyY + girth + neckLen * Math.sin(neckTilt) + headSize[1],
    // pace: 0 = standing, 1 = full gallop
    animate(dt, pace = 1) {
      t += dt * (5 + pace * 7);
      for (const l of legs) {
        const s = Math.sin(t + l.phase);
        l.hip.rotation.x = s * stride * pace;
        l.knee.rotation.x = (l.front ? 1 : -1) * Math.max(0, Math.sin(t + l.phase + 1.1)) * stride * 1.3 * pace;
      }
      bodyGroup.position.y = Math.abs(Math.sin(t)) * bob * pace;
      body.rotation.z = Math.sin(t * 0.5) * 0.02 * pace;
      neck.rotation.x = neckTilt + Math.sin(t) * 0.06 * pace;
      tail.rotation.z = Math.sin(t * 0.7) * 0.3;
    },
  };
  return api;
}

export { std };
