// Obstacle rows on the trail (logs, low boughs, termite mounds, coins).
// Layouts vary, and every row is checked so a lane stays open that the runner can reach in time.
import { createLog } from "./components/log.js";
import { createArch } from "./components/arch.js";
import { createBarrier } from "./components/barrier.js";
import { createCoin } from "./components/coin.js";
import { laneX } from "./components/track.js";

const MAKE = { log: createLog, arch: createArch, barrier: createBarrier, coin: createCoin };
const LANES = [-1, 0, 1];
const shuffle = (a) => a.sort(() => Math.random() - 0.5);

// Row layouts: each returns obstacle kinds for 3 lanes (null = open) and where coins go.
const LAYOUTS = [
  () => ({ row: ["barrier", null, null], coins: "open" }),
  () => ({ row: ["barrier", "barrier", null], coins: "open" }),
  () => ({ row: ["log", "log", "log"], coins: "arc" }),
  () => ({ row: ["arch", "arch", "arch"], coins: "low" }),
  () => ({ row: ["log", "arch", null], coins: "open" }),
  () => ({ row: ["barrier", "log", "arch"], coins: "arc" }),
  () => ({ row: ["log", null, null], coins: "arc" }),
  () => ({ row: ["arch", "barrier", null], coins: "open" }),
  () => ({ row: [null, null, null], coins: "zigzag" }),
];

export function createLevel(scene) {
  const pools = { log: [], arch: [], barrier: [], coin: [] };
  const items = [];
  let gapLeft = 30, safe = new Set(LANES), lastSpeed = 15;

  const put = (kind, lane, z, y = 0) => {
    const o = pools[kind].pop() || MAKE[kind]();
    o.userData.reset?.();
    o.position.set(laneX(lane), y, z); o.visible = true; scene.add(o);
    items.push({ o, kind, lane, collider: o.userData.collider });
  };
  const coinLine = (lane, z, n, shape) => {
    for (let i = 0; i < n; i++) {
      const zz = z + 4 - i * 2.1;
      let y = 1.0, l = lane;
      if (shape === "arc") { const k = (zz - z) / 5; y = 1.0 + Math.max(0, 1 - k * k) * 0.9; }
      if (shape === "low") y = 0.55;
      if (shape === "zigzag") l = LANES[(i >> 1) % 3];
      put("coin", l, zz, y);
    }
  };

  // Which lanes can the runner reach before the next row, starting from any currently safe lane?
  function reachable(gap, speed) {
    const steps = Math.max(1, Math.floor((gap / speed) / 0.28));
    return new Set(LANES.filter((l) => [...safe].some((s) => Math.abs(s - l) <= steps)));
  }

  function spawnRow(z, speed) {
    const can = reachable(gapLeftUsed, speed);
    for (let tries = 0; tries < 12; tries++) {
      const { row, coins } = LAYOUTS[(Math.random() * LAYOUTS.length) | 0]();
      const lanes = shuffle([...LANES]);
      const at = {}; lanes.forEach((l, i) => (at[l] = row[i]));
      const passable = LANES.filter((l) => at[l] !== "barrier");
      const ok = passable.filter((l) => can.has(l));
      if (!ok.length) continue;
      for (const l of LANES) if (at[l]) put(at[l], l, z);
      const open = ok[(Math.random() * ok.length) | 0];
      if (coins === "open" || coins === "zigzag") coinLine(coins === "zigzag" ? 0 : open, z, coins === "zigzag" ? 8 : 5, coins);
      else if (coins === "arc") { const l = ok.find((k) => at[k] === "log") ?? open; coinLine(l, z, 5, at[l] === "log" ? "arc" : "line"); }
      else if (coins === "low") coinLine(open, z, 5, "low");
      safe = new Set(ok);
      return;
    }
    safe = new Set(LANES);                     // nothing fit: leave this stretch open
  }
  let gapLeftUsed = 20;

  return {
    items,
    get obstaclesAhead() { return items.some((it) => it.kind !== "coin" && it.o.position.z < 2); },
    update(dt, v, spawnRows, spawnCoins) {
      lastSpeed = v;
      gapLeft -= v * dt;
      if (gapLeft <= 0) {
        const gap = 15 + Math.random() * 9 + v * 0.3;
        if (spawnRows) { gapLeftUsed = gap; spawnRow(-125, v); }
        else if (spawnCoins) coinLine(LANES[(Math.random() * 3) | 0], -125, 6, "line");
        gapLeft = gap;
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.o.position.z += v * dt;
        if (it.kind === "coin") it.o.userData.spin(dt);
        if (it.o.position.z > 9) { scene.remove(it.o); pools[it.kind].push(it.o); items.splice(i, 1); }
      }
    },
    // Returns "hit", or the number of coins picked up this frame.
    check(p) {
      let coins = 0;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i], z = it.o.position.z;
        if (Math.abs(it.o.position.x - p.x) > 0.95) continue;
        if (it.kind === "coin") {
          if (Math.abs(z) < 0.7 && Math.abs(it.o.position.y - (p.y + 1.0)) < 1.1) { scene.remove(it.o); pools.coin.push(it.o); items.splice(i, 1); coins++; }
          continue;
        }
        if (Math.abs(z) < it.collider.halfDepth + 0.3 && it.collider.blocks(p)) return "hit";
      }
      return coins;
    },
    resetSafe() { safe = new Set(LANES); },
    warm() {
      const made = Object.keys(MAKE).map((k) => { const o = MAKE[k](); o.position.set(0, -50, 0); scene.add(o); return [k, o]; });
      return () => made.forEach(([k, o]) => { scene.remove(o); pools[k].push(o); });
    },
    clear() { items.forEach((it) => { scene.remove(it.o); pools[it.kind].push(it.o); }); items.length = 0; gapLeft = 30; safe = new Set(LANES); },
  };
}
