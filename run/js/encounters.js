// Wildlife encounters. Each one: a cue (sound + banner + red glow on the dangerous lanes),
// then the animals act. Every encounter starts on a clear trail and always leaves a lane
// the runner can reach in time (or lets them jump the smaller animals).
import * as THREE from "three";
import { ANIMALS, createElephant } from "./animals/index.js";
import { grassClumpGeometry, materials } from "./scenery.js";
import { laneX, TRACK_W } from "./components/track.js";

const CREATE = { ...ANIMALS, calf: () => createElephant(0.58), herdAdult: () => createElephant(0.82) };
const sign = () => (Math.random() < 0.5 ? -1 : 1);
const face = (a, dx, dz) => { a.root.rotation.y = Math.atan2(-dx, -dz); };

// Does this animal touch the runner? Uses a box that turns with the animal.
function touches(a, p) {
  const h = a.root.rotation.y, c = a.collider;
  const hx = Math.abs(Math.sin(h)) * c.halfL + Math.abs(Math.cos(h)) * c.halfW;
  const hz = Math.abs(Math.cos(h)) * c.halfL + Math.abs(Math.sin(h)) * c.halfW;
  if (Math.abs(a.root.position.x - p.x) > hx + 0.3 || Math.abs(a.root.position.z) > hz + 0.25) return false;
  return !(c.jumpable && p.y > c.height - 0.25);
}

export function createDirector(ctx) {
  const pools = {};
  const get = (key) => {
    const a = (pools[key] ||= []).pop() || CREATE[key]();
    a.key = key; a.root.visible = true; a.root.position.set(0, 0, 0); a.root.rotation.set(0, 0, 0);
    ctx.scene.add(a.root); return a;
  };
  const release = (a) => { ctx.scene.remove(a.root); pools[a.key].push(a); };
  const kick = (a, back = 1) => { if (Math.random() < 0.45) ctx.dust.emit(a.root.position.x, 0.25, a.root.position.z + back * (a.collider.halfL * 0.8), a.collider.height * 0.9); };

  const TYPES = {
    // Lion: sprints up from behind in your lane. Move over (or jump it at the last moment).
    lion() {
      const L = ctx.player.lane, a = get("lion");
      a.root.position.set(laneX(L), 0, 16); face(a, 0, -1);
      ctx.warn("Lion behind you! Change lanes", [L]); ctx.sound("roar");
      let t = 0;
      return {
        animals: [a],
        update(dt) {
          t += dt;
          if (t > 1.5) { a.root.position.z -= 15 * dt; a.animate(dt, 1); kick(a); } else a.animate(dt, 0.2);
          if (t > 1.5 && a.root.position.z < 4) ctx.clearWarn();
          return a.root.position.z > -70;
        },
        hit: (p) => touches(a, p),
      };
    },

    // Hyena: comes in from behind on one side and cuts across the lanes.
    hyena() {
      const s = sign(), T = ctx.player.lane, tx = laneX(T), t0 = 1.8, a = get("hyena");
      ctx.warn(`Hyena from the ${s > 0 ? "right" : "left"}!`, [T]); ctx.sound("cackle");
      let t = 0, px = s * 7, pz = 9;
      a.root.position.set(px, 0, pz);
      return {
        animals: [a],
        update(dt) {
          t += dt;
          const x = t < t0 ? s * 7 + (tx - s * 7) * (t / t0) : tx + (-s * 8 - tx) * Math.min(1, (t - t0) / 1.3);
          const z = 9 - (9 / t0) * t;
          face(a, x - px, z - pz); px = x; pz = z; a.root.position.set(x, 0, z);
          a.animate(dt, 1); kick(a);
          if (t > t0 + 0.2) ctx.clearWarn();
          return t < t0 + 3;
        },
        hit: (p) => touches(a, p),
      };
    },

    // Elephant: chases you from behind in your lane, then thunders past. Too big to jump: change lanes.
    elephantCharge() {
      const L = ctx.player.lane, a = get("elephant");
      a.root.position.set(laneX(L), 0, 26); face(a, 0, -1);
      ctx.warn("Elephant behind you! Change lanes", [L]); ctx.sound("trumpet");
      let t = 0, blew = false;
      return {
        animals: [a],
        update(dt) {
          t += dt;
          const z = a.root.position.z;
          a.root.position.z -= (t < 1.6 ? 8 : 13) * dt;            // closes in, then surges past
          a.animate(dt, 1); kick(a);
          if (!blew && t > 1.5) { blew = true; ctx.sound("trumpet"); }
          if (z < 16 && z > -6) ctx.shake?.(0.12 * (1 - Math.abs(z - 4) / 12));   // the ground rumbles as it passes
          if (z < 1) ctx.clearWarn();
          return z > -80;
        },
        hit: (p) => touches(a, p),
      };
    },

    // Elephant herd: adults and calves crossing the trail, leaving one lane open.
    herd() {
      const gap = [-1, 0, 1][(Math.random() * 3) | 0], blocked = [-1, 0, 1].filter((l) => l !== gap), dir = sign(), z0 = -118;
      const herd = [], decor = [];
      for (const l of blocked) {
        const adult = get("herdAdult"); adult.root.position.set(laneX(l) + (l - gap) * 0.12, 0, z0); face(adult, dir, 0); herd.push(adult);
        const calf = get("calf"); calf.root.position.set(laneX(l) + (l - gap) * 0.12, 0, z0 + 2.4); face(calf, dir, 0); herd.push(calf);
      }
      for (const s of [-1, 1]) { const e = get("elephant"); e.root.position.set(s * (TRACK_W / 2 + 4 + Math.random() * 3), 0, z0 - 3 + s * 2); face(e, dir, 0); decor.push(e); }
      ctx.warn("Elephant herd crossing! Find the gap", blocked); ctx.sound("trumpet");
      return {
        animals: [...herd, ...decor],
        update(dt, v) {
          for (const a of herd.concat(decor)) { a.root.position.z += v * dt; a.animate(dt, 0.35); }
          if (herd[0].root.position.z > 2) ctx.clearWarn();
          return herd[0].root.position.z < 16;
        },
        hit: (p) => blocked.some((l) => Math.abs(p.x - laneX(l)) < 0.95) && Math.abs(herd[0].root.position.z - 1.2) < 2.2,
      };
    },

    // Cape buffalo: rustles in the tall grass, then bursts out and charges down a lane.
    buffalo() {
      const s = sign(), T = ctx.player.lane, a = get("buffalo");
      a.root.position.set(s * 7.4, -0.25, -56); face(a, -s, 0);
      const grass = [];
      for (let i = 0; i < 5; i++) {
        const g = new THREE.Mesh(grassClumpGeometry(), materials().grass); g.scale.set(2.2, 1.5 + Math.random() * 0.4, 2.2);
        g.position.set(s * (6.4 + Math.random() * 2.2), 0, -56 + (Math.random() - 0.5) * 3); ctx.scene.add(g); grass.push(g);
      }
      ctx.warn("Buffalo in the grass!", [T]); ctx.sound("snort");
      let phase = 0, t = 0;
      return {
        animals: [a],
        update(dt, v) {
          t += dt;
          for (const g of grass) { g.position.z += v * dt; g.rotation.z = phase === 0 ? Math.sin(t * 22 + g.position.x) * 0.12 : g.rotation.z * 0.9; }
          if (phase === 0) {
            a.root.position.z += v * dt; a.animate(dt, 0.12);
            if (a.root.position.z > -30) { phase = 1; t = 0; ctx.sound("snort"); }
          } else if (phase === 1) {
            const k = Math.min(1, t / 0.5);
            a.root.position.x = s * 7.4 + (laneX(T) - s * 7.4) * k; a.root.position.y = -0.25 * (1 - k); a.root.position.z += v * dt;
            face(a, -s * (1 - k), k); a.animate(dt, 1); kick(a);
            if (k >= 1) phase = 2;
          } else {
            a.root.position.z += (v + 6) * dt; face(a, 0, 1); a.animate(dt, 1); kick(a, -1);
            if (a.root.position.z > -1) ctx.clearWarn();
          }
          return a.root.position.z < 14;
        },
        hit: (p) => phase > 0 && touches(a, p),
        dispose: () => grass.forEach((g) => ctx.scene.remove(g)),
      };
    },

    // Zebra and warthog: dart across the trail and reach your lane just as you arrive.
    zebra() { return darter("zebra", "Zebra crossing!"); },
    warthog() { return darter("warthog", "Warthog! Jump it or dodge"); },
  };

  function darter(kind, text) {
    const s = sign(), T = ctx.player.lane, a = get(kind), z0 = -44, v0 = Math.max(10, ctx.speed());
    const x0 = s * 8.5, vx = (laneX(T) - x0) / (-z0 / v0);
    a.root.position.set(x0, 0, z0); face(a, Math.sign(vx) || -s, 0);
    ctx.warn(text, [T]); ctx.sound("hooves");
    return {
      animals: [a],
      update(dt, v) {
        a.root.position.x += vx * dt; a.root.position.z += v * dt; a.animate(dt, 1); kick(a);
        if (a.root.position.z > 0) ctx.clearWarn();
        return a.root.position.z < 14 && Math.abs(a.root.position.x) < 14;
      },
      hit: (p) => touches(a, p),
    };
  }

  let active = null, bag = [];
  const MODEL_OF = { lion: "lion", hyena: "hyena", elephantCharge: "elephant", herd: "elephant", buffalo: "buffalo", zebra: "zebra", warthog: "warthog" };
  // next encounter whose realistic model has loaded (so the animal never shows up as a placeholder)
  const next = () => {
    if (!bag.length) bag = Object.keys(TYPES).sort(() => Math.random() - 0.5);
    const i = bag.findIndex((k) => !ctx.modelReady || ctx.modelReady(MODEL_OF[k]));
    return i < 0 ? null : bag.splice(i, 1)[0];
  };

  return {
    get busy() { return !!active; },
    // Build one of every animal now (off-screen) so the first encounter never stutters.
    warm() {
      const made = Object.keys(CREATE).map((k) => { const a = get(k); a.root.position.set(0, -50, 0); a.animate?.(0.016, 1); return a; });
      return () => made.forEach(release);
    },
    // Build the encounter animals that use one model (off-screen), once that model has loaded.
    warmModel(model) {
      const made = Object.keys(CREATE).filter((k) => (k === "calf" || k === "herdAdult" ? "elephant" : k) === model)
        .map((k) => { const a = get(k); a.root.position.set(0, -50, 0); a.animate?.(0.016, 1); return a; });
      return () => made.forEach((a) => { if (!active || !active.animals.includes(a)) release(a); });
    },
    start(kind = next()) { if (!kind) return null; active = TYPES[kind](); return kind; },
    update(dt, v) {
      if (!active) return;
      if (!active.update(dt, v)) this.stop();
    },
    hit(p) { return !!active && active.hit(p); },
    stop() {
      if (!active) return;
      active.animals.forEach(release); active.dispose?.(); active = null; ctx.clearWarn();
    },
  };
}
