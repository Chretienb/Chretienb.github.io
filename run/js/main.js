// Lowveld Run: the game loop, controls, camera and HUD.
import * as THREE from "three";
import { createTrackSection, SECTION, LANE, laneX } from "./components/track.js";
import { makeHorizon } from "./scenery.js";
import { sky } from "./textures.js";
import { createLevel } from "./level.js";
import { createDirector } from "./encounters.js";
import { createRunner } from "./runner.js";
import { createDust } from "./dust.js";
import { initAudio, play, setMuted, isMuted, startMusic, stopMusic } from "./audio.js";
import { createWorld } from "./world.js";
import { manager, preload, ready, progress, MODELS, setRenderer } from "./models.js";
import { POWERS, powerIcon } from "./components/power.js";

// ---------- renderer, scene, light ----------
const canvas = document.getElementById("c");
const small = Math.min(innerWidth, innerHeight) < 700;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = sky();
scene.fog = new THREE.Fog(0xe6d6bd, 90, 260);          // light, far haze so your scenery keeps its own colours
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
setRenderer(renderer, camera, scene);

scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8670, 1.25));
const sun = new THREE.DirectionalLight(0xfff3e2, 2.3);           // near-white sun, ahead and to the left
sun.castShadow = true;
sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 16, bottom: -16, near: 1, far: 80 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
{ // the sun's glow on the horizon
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, "rgba(255,244,214,1)"); g.addColorStop(0.25, "rgba(255,214,140,.7)"); g.addColorStop(1, "rgba(255,190,120,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), fog: false, depthWrite: false, transparent: true }));
  s.position.set(-150, 22, -330); s.scale.setScalar(120); scene.add(s);
}

// ---------- world ----------
const NT = 9;
const sections = [];
for (let i = 0; i < NT; i++) { const s = createTrackSection(); s.group.position.z = SECTION / 2 - i * SECTION + SECTION / 2; scene.add(s.group); sections.push(s); }
const far = makeHorizon(scene);
const level = createLevel(scene);
const dust = createDust(scene);
// Your Lowveld road loads first; the Run button waits for it, so you always run on your road.
const playBtn = document.getElementById("playBtn");
playBtn.disabled = true;
const world = createWorld(scene, "lowveld", () => sections.forEach((s) => (s.group.visible = false)));
// Play unlocks only when both your road and your runner are ready, so nobody ever sees a stand-in
let loadPct = 0;
const playBar = document.getElementById("playBar"), playLbl = document.getElementById("playLbl");
// Play unlocks as soon as your road and runner are ready. The animals then load in the background
// (each one is pre-drawn off-screen as it arrives), and encounters only use animals that have loaded.
const ANIMAL_KEYS = ["lion", "hyena", "elephant", "buffalo", "zebra", "warthog"];
let warmed = false, warming = false, animalsAsked = false;
const warmedAnimals = new Set();
function warmUp() {
  warming = true;
  const undoL = level.warm();
  // prepare every material without blocking the screen, then draw once off-screen
  const prep = renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera));
  prep.catch(() => {}).then(() => requestAnimationFrame(() => { undoL(); warmed = true; }));
}
// Upload one animal's textures and shaders a little at a time so a run in progress never stutters.
function warmAnimal(key) {
  warmedAnimals.add(key);
  const undo = director.warmModel(key);
  setTimeout(() => {
    const tex = new Set();
    scene.traverse((o) => { if (o.isMesh && o.position && o.visible) for (const m of [].concat(o.material)) for (const k in m) if (m[k] && m[k].isTexture) tex.add(m[k]); });
    const list = [...tex]; let i = 0;
    const step = () => {
      if (i < list.length) { renderer.initTexture(list[i++]); setTimeout(step, 30); return; }
      (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera))).finally(undo);
    };
    step();
  }, 30);
}
setInterval(() => {
  const base = world.ready && runner.ready;
  if (base && !warmed && !warming) warmUp();
  if (base && !animalsAsked) { animalsAsked = true; preload(ANIMAL_KEYS); }
  if (warmed) for (const k of ANIMAL_KEYS) if (ready(k) && !warmedAnimals.has(k)) { warmAnimal(k); break; }
  const ok = base && warmed;
  loadPct = Math.max(loadPct, Math.min(99, progress(["lowveld.glb", MODELS[pickRunner()]?.file || "runner.glb"])));
  playBtn.disabled = !ok;
  const pct = ok ? 100 : Math.min(base ? 99 : 96, loadPct);
  playLbl.textContent = ok ? "Play" : `Loading ${pct}%`;
  playBar.style.width = pct + "%";
}, 200);
// Runner choice (your two Dustbound runners); the animated stand-in shows until the model loads.
const pickRunner = () => { try { return localStorage.getItem("lowveld-runner") || "runner"; } catch { return "runner"; } };
let runner = createRunner("../assets/models/runner.glb", pickRunner());
scene.add(runner.root);
const RUNNERS = [{ key: "runner", name: "Sipho", tag: "Orange jacket · cargo pants" }, { key: "runnerFemale", name: "Zanele", tag: "Teal jacket · trail boots" }];
function showRunner(key) {
  const i = Math.max(0, RUNNERS.findIndex((r) => r.key === key));
  document.getElementById("whoName").textContent = RUNNERS[i].name;
  document.getElementById("whoTag").textContent = RUNNERS[i].tag;
  document.querySelectorAll("#seg button").forEach((b, j) => { b.classList.toggle("on", j === i); b.setAttribute("aria-selected", j === i); });
  document.getElementById("seg").classList.toggle("right", i === 1);
}
function setRunner(key) {
  try { localStorage.setItem("lowveld-runner", key); } catch {}
  loadPct = 0;
  scene.remove(runner.root); runner = createRunner("../assets/models/runner.glb", key); scene.add(runner.root);
  showRunner(key);
}
const stepRunner = (d) => { const i = RUNNERS.findIndex((r) => r.key === pickRunner()); setRunner(RUNNERS[(i + d + RUNNERS.length) % RUNNERS.length].key); play("jump"); };
const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.position.y = 0.02; scene.add(shadowBlob);

// Red glow on the lanes an animal is about to use.
const glowMat = new THREE.MeshBasicMaterial({ color: 0xff1e10, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const glows = [-1, 0, 1].map((l) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 0.92, 130), glowMat.clone()); m.rotation.x = -Math.PI / 2; m.position.set(laneX(l), 0.03, -55); m.visible = false; scene.add(m); return m; });

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const cue = $("cue");
let cueTimer = 0;
const ctx = {
  scene, dust,
  speed: () => S.speed,
  player: { get lane() { return S.lane; }, get x() { return S.x; } },
  warn(text, lanes) {
    cue.textContent = text; cue.classList.add("show"); cueTimer = 3.5;
    glows.forEach((g, i) => (g.visible = lanes.includes(i - 1)));
  },
  clearWarn() { cue.classList.remove("show"); glows.forEach((g) => (g.visible = false)); cueTimer = 0; },
  sound: play,
  shake: (k) => { S.shake = Math.max(S.shake, k); },
};
ctx.modelReady = ready;
const director = createDirector(ctx);

// ---------- state ----------
const S = { mode: "show", cineT: 0, running: false, paused: false, dead: false, lane: 0, x: 0, y: 0, vy: 0, slide: 0, speed: 15, dist: 0, coins: 0, deadT: 0, phase: "rows", phaseT: 0, shake: 0, power: null, powerT: 0, grace: 0, flyK: 0, dashK: 0 };
const getBest = () => { try { return +localStorage.getItem("lowveld-best") || 0; } catch { return 0; } };
const setBest = (v) => { try { localStorage.setItem("lowveld-best", String(v)); } catch {} };
const score = () => Math.floor(S.dist) + S.coins * 10;

function reset(running) {
  initAudio();
  director.stop(); level.clear(); dust.clear(); ctx.clearWarn();
  Object.assign(S, { running, paused: false, dead: false, lane: 0, x: 0, y: 0, vy: 0, slide: 0, speed: 15, dist: 0, coins: 0, deadT: 0, phase: "rows", phaseT: 0, shake: 0, power: null, powerT: 0, grace: 0, flyK: 0, dashK: 0 });
  $("power").classList.remove("show");
  ["start", "over", "paused"].forEach((id) => $(id).classList.add("hidden"));
}
// From the start screen: the camera swoops behind the runner, then 3 · 2 · 1 · GO!
function start() { if (S.mode !== "show" && !S.dead) return; reset(false); S.mode = "cine"; S.cineT = 0; S.countShown = -1; document.body.classList.remove("menu"); }
// After a crash: straight back into it
function quickRestart() { reset(true); S.mode = "play"; document.body.classList.remove("menu"); startMusic(); }
function toMenu() { stopMusic(0.4); reset(false); S.mode = "show"; $("start").classList.remove("hidden"); $("bestTop").textContent = getBest(); document.body.classList.add("menu"); }
function die() {
  if (S.dead) return;
  S.power = null; $("power").classList.remove("show");
  S.dead = true; S.running = false; S.deadT = 0; S.shake = 0.45; play("thud"); stopMusic(1.5);
  const sc = score(), best = Math.max(getBest(), sc); setBest(best);
  $("final").textContent = sc; $("finalCoins").textContent = S.coins; $("best").textContent = best;
  setTimeout(() => S.dead && $("over").classList.remove("hidden"), 600);
}
function togglePause() { if (!S.running) return; S.paused = !S.paused; $("paused").classList.toggle("hidden", !S.paused); if (S.paused) stopMusic(0.3); else startMusic(); }

// ---------- super powers ----------
function startPower(kind) {
  S.power = kind; S.powerT = POWERS[kind].time;
  $("powerIcon").src = powerIcon(kind).toDataURL(); $("powerName").textContent = POWERS[kind].name;
  $("power").style.setProperty("--c", POWERS[kind].color); $("power").classList.add("show");
  play("power"); if (kind === "fly") { S.slide = 0; play("whoosh"); }
}
function endPower() {
  if (S.power === "fly") { S.vy = 0; S.grace = 1.3; }          // glide back down; a moment to land safely
  if (S.power === "dash") S.grace = 0.8;
  S.power = null; $("power").classList.remove("show");
}

// ---------- controls: keyboard + swipe ----------
const move = (d) => { if (S.running && !S.paused) S.lane = Math.max(-1, Math.min(1, S.lane + d)); };
const jump = () => { if (S.running && !S.paused && S.y <= 0.001) { S.vy = 9.8; S.slide = 0; play("jump"); } };
const slide = () => {
  if (!S.running || S.paused || S.power === "fly") return;
  if (S.y > 0.001) S.vy = -22;
  if (S.slide <= 0) for (let i = 0; i < 8; i++) dust.emit(S.x + (Math.random() - 0.5) * 0.8, 0.15, -0.2 - Math.random(), 0.9);   // a burst of red dust
  S.slide = 0.85;
};
addEventListener("keydown", (e) => {
  const k = e.key;
  if (S.mode === "show" && ["ArrowLeft", "ArrowRight"].includes(k)) { stepRunner(k === "ArrowLeft" ? -1 : 1); e.preventDefault(); return; }
  if (["ArrowLeft", "a", "A"].includes(k)) move(-1);
  else if (["ArrowRight", "d", "D"].includes(k)) move(1);
  else if (["ArrowUp", "w", "W", " "].includes(k)) { if (S.running) jump(); else if (S.dead) quickRestart(); else if (S.mode === "show" && !playBtn.disabled) start(); }
  else if (["ArrowDown", "s", "S"].includes(k)) slide();
  else if (k === "Enter" || k === "r" || k === "R") { if (S.dead) quickRestart(); else if (S.mode === "show" && !playBtn.disabled) start(); }
  else if (k === "p" || k === "P" || k === "Escape") togglePause();
  else if (k === "m" || k === "M") toggleMute();
  if (k.startsWith("Arrow") || k === " ") e.preventDefault();
});
let tx = 0, ty = 0;
canvas.addEventListener("touchstart", (e) => { const p = e.changedTouches[0]; tx = p.clientX; ty = p.clientY; }, { passive: true });
canvas.addEventListener("touchend", (e) => {
  const p = e.changedTouches[0], dx = p.clientX - tx, dy = p.clientY - ty;
  if (S.mode === "show") { if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) stepRunner(dx < 0 ? 1 : -1); return; }
  if (!S.running) { if (S.dead && Math.hypot(dx, dy) < 24) quickRestart(); return; }
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) { jump(); return; }
  if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1); else if (dy < 0) jump(); else slide();
}, { passive: true });
function toggleMute() { setMuted(!isMuted()); $("muteBtn").classList.toggle("muted", isMuted()); $("muteBtn").setAttribute("aria-label", isMuted() ? "Turn sound on" : "Mute sound"); }
$("playBtn").onclick = () => { if (!playBtn.disabled) start(); };
document.querySelectorAll("#seg button").forEach((b) => (b.onclick = () => { if (b.dataset.key !== pickRunner()) { setRunner(b.dataset.key); play("jump"); } }));
{ // swipe left/right on the start screen to switch runner
  let sx = 0; const el = $("start");
  el.addEventListener("touchstart", (e) => { sx = e.changedTouches[0].clientX; }, { passive: true });
  el.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50 && !e.target.closest("button")) stepRunner(dx < 0 ? 1 : -1); }, { passive: true });
}
showRunner(pickRunner()); $("bestTop").textContent = getBest(); document.body.classList.add("menu");
$("againBtn").onclick = quickRestart; $("menuBtn").onclick = toMenu;
$("pauseBtn").onclick = togglePause; $("resumeBtn").onclick = togglePause; $("muteBtn").onclick = toggleMute;
document.addEventListener("visibilitychange", () => { if (document.hidden && S.running && !S.paused) togglePause(); });
$("best").textContent = getBest();

// ---------- loop ----------
let last = performance.now(), menuT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const live = S.running && !S.paused;
  const v = live ? S.speed * (S.power === "dash" ? 1.8 : 1) : S.dead ? Math.max(0, S.speed * (1 - S.deadT * 3)) : 0;

  // the swoop + countdown, then go
  if (S.mode === "cine") {
    S.cineT += dt;
    const marks = [0.55, 1.15, 1.75, 2.35], labels = ["3", "2", "1", "GO!"];
    const n = marks.filter((m) => S.cineT >= m).length - 1;
    if (n > S.countShown) {
      S.countShown = n;
      $("count").innerHTML = `<span class="${n === 3 ? "go-word" : ""}">${labels[n]}</span>`;
      play(n === 3 ? "go" : "tick");
      $("tip").classList.add("show");
      if (n === 3) { S.running = true; S.mode = "play"; startMusic(); setTimeout(() => $("tip").classList.remove("show"), 1600); }
    }
  }

  if (live) {
    S.speed = Math.min(30, S.speed + dt * 0.28);
    S.dist += v * dt * 0.5;
    S.x += (laneX(S.lane) - S.x) * (1 - Math.exp(-dt * 16));
    if (S.power === "fly") { S.y += (3.2 + Math.sin(now / 320) * 0.15 - S.y) * (1 - Math.exp(-dt * 4)); S.vy = 0; }
    else { S.vy -= 27 * dt; S.y = Math.max(0, S.y + S.vy * dt); if (S.y === 0 && S.vy < 0) S.vy = 0; }
    if (S.power && (S.powerT -= dt) <= 0) endPower();
    S.grace = Math.max(0, S.grace - dt);
    $("powerBar").style.transform = S.power ? `scaleX(${S.powerT / POWERS[S.power].time})` : "";
    S.slide = Math.max(0, S.slide - dt);

    // rhythm: obstacle rows -> clear the trail -> a wildlife encounter -> rows again
    S.phaseT += dt;
    if (S.phase === "rows" && S.phaseT > 9 + Math.random() * 0.02) { S.phase = "clearing"; S.phaseT = 0; }
    else if (S.phase === "clearing" && !level.obstaclesAhead) { if (director.start()) { S.phase = "encounter"; S.phaseT = 0; } else if (S.phaseT > 4) { S.phase = "rows"; S.phaseT = 0; } }
    else if (S.phase === "encounter" && !director.busy) { S.phase = "rows"; S.phaseT = 0; level.resetSafe(); }
  }
  if (S.dead) S.deadT += dt;

  // world scrolls toward the camera
  for (const s of sections) { s.group.position.z += v * dt; if (s.group.position.z > SECTION * 1.5) { s.group.position.z -= NT * SECTION; s.reset(); } }
  world.update(dt, v);
  for (const f of far) { f.position.z += v * dt * 0.35; if (f.position.z > 80) f.position.z -= 1000; }
  level.update(dt, v, live && S.phase === "rows", live && S.phase === "clearing", live && S.power === "fly" && S.powerT > 2);
  director.update(dt, v);
  dust.update(dt, v);

  if (live) {
    const p = { x: S.x, y: S.y, top: S.y + (S.slide > 0 ? 0.95 : 1.95), lane: S.lane,
      smash: S.power === "dash", ghost: S.power === "fly" || S.grace > 0 };
    if (S.power === "magnet") level.attract(p, dt);
    const r = level.check(p);
    if (r.coins) { S.coins += r.coins; play("coin"); }
    if (r.power) startPower(r.power);
    if (r.smashed) { play("smash"); S.shake = Math.max(S.shake, 0.2); for (let i = 0; i < 14; i++) dust.emit(S.x + (Math.random() - 0.5) * 1.4, 0.4 + Math.random(), -1 - Math.random() * 2, 1.2); }
    if (r.hit) die();
    else if (!S.power && S.grace <= 0 && director.hit(p)) die();
  }

  // runner
  runner.root.position.set(S.x, S.y, 0);
  runner.update(dt, { running: S.running, dead: S.dead, deadT: S.deadT, speed: S.speed * (S.power === "dash" ? 1.6 : 1), y: S.y, slide: S.slide, fly: S.power === "fly", tilt: (laneX(S.lane) - S.x) * 0.15 });
  shadowBlob.position.x = S.x; shadowBlob.scale.setScalar(1 - Math.min(0.6, S.y * 0.18));
  if (live && S.y === 0 && Math.random() < (S.power === "dash" ? 0.9 : S.slide > 0 ? 0.6 : 0.12)) dust.emit(S.x, 0.1, S.slide > 0 ? -0.4 : 0.4, S.slide > 0 ? 0.8 : 0.5);

  // warning glow pulses; banner times out
  const pulse = 0.26 + Math.sin(now / 110) * 0.1;
  glows.forEach((g) => (g.material.opacity = pulse));
  if (cueTimer > 0 && (cueTimer -= dt) <= 0) cue.classList.remove("show");

  // camera: behind and above, easing with the lane
  S.shake = Math.max(0, S.shake - dt);
  const sh = S.shake * 0.5;
  S.flyK += ((S.power === "fly" ? 1 : 0) - S.flyK) * (1 - Math.exp(-dt * 3));
  S.dashK += ((S.power === "dash" ? 1 : 0) - S.dashK) * (1 - Math.exp(-dt * 5));
  const fov = baseFov + S.dashK * 12;                           // dash: the view stretches with speed
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const playPos = new THREE.Vector3(S.x * 0.55 + (Math.random() - 0.5) * sh, 3.5 + S.y * (0.35 + 0.2 * S.flyK) + (Math.random() - 0.5) * sh, 6.6 + 2.2 * S.flyK);
  const playLook = new THREE.Vector3(S.x * 0.75, 1.35 + S.y * (0.2 + 0.35 * S.flyK), -8);
  const portrait = innerHeight > innerWidth;
  menuT += dt;
  const th = 0.55 + Math.sin(menuT / 5.2) * 0.45, r = portrait ? 4.8 : 3.8;     // slow orbit in front of the runner
  const showPos = new THREE.Vector3(Math.sin(th) * r, portrait ? 1.35 : 1.3, -Math.cos(th) * r);
  const showLook = new THREE.Vector3(0, portrait ? 0.15 : 0.45, 0);           // aim low so he stands above the bottom panel
  if (S.mode === "show") { camera.position.copy(showPos); camera.lookAt(showLook); }
  else if (S.mode === "cine") {
    const k = Math.min(1, S.cineT / 1.5), e = k * k * (3 - 2 * k);
    // swing around the runner's side on the way behind him
    const ang = th + e * (Math.PI - th), rad = r + (6.6 - r) * e;
    camera.position.set(Math.sin(ang) * rad * (1 - e) + playPos.x * e, showPos.y + (playPos.y - showPos.y) * e, -Math.cos(ang) * rad);
    camera.lookAt(showLook.clone().lerp(playLook, e));
  } else { camera.position.copy(playPos); camera.lookAt(playLook); }
  sun.position.set(S.x - 18, 16, -22); sun.target.position.set(S.x, 0, -6);

  $("score").textContent = score();
  $("coins").textContent = S.coins;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

let baseFov = 62;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; baseFov = w < h ? 74 : 62; camera.fov = baseFov; camera.updateProjectionMatrix();
}
addEventListener("resize", resize); resize();
requestAnimationFrame(frame);

// for quick checks from the console
window.__game = { S, director, level, start, startPower, scene, camera, renderer, world, get runner() { return runner; } };
