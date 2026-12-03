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
import { hostRace, joinRace, raceLink, codeFromLink } from "./net.js";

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

// ---------- runners (1 or 2 players) ----------
const XBOT = "../assets/models/runner.glb";
const RUNNERS = [{ key: "runner", name: "Sipho", tag: "Orange jacket · cargo pants" }, { key: "runnerFemale", name: "Zanele", tag: "Teal jacket · trail boots" }];
const nameOf = (key) => (RUNNERS.find((r) => r.key === key) || RUNNERS[0]).name;
const otherKey = (key) => (key === "runner" ? "runnerFemale" : "runner");
const pickRunner = () => { try { return localStorage.getItem("lowveld-runner") || "runner"; } catch { return "runner"; } };
const pickTwo = () => { try { return localStorage.getItem("lowveld-players") === "2"; } catch { return false; } };
const makeRunner = (key) => { const r = createRunner(XBOT, key); r.key = key; scene.add(r.root); return r; };
const runners = [makeRunner(pickRunner()), null];
const blob = () => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; scene.add(m); return m; };
const blobs = [blob(), blob()];

setInterval(() => {
  const need = S.two ? [runners[0], runners[1]] : [runners[0]];
  const base = world.ready && need.every((r) => r && r.ready);
  if (base && !warmed && !warming) warmUp();
  if (base && !animalsAsked) { animalsAsked = true; preload(ANIMAL_KEYS); }
  if (warmed) for (const k of ANIMAL_KEYS) if (ready(k) && !warmedAnimals.has(k)) { warmAnimal(k); break; }
  const ok = base && warmed;
  loadPct = Math.max(loadPct, Math.min(99, progress(["lowveld.glb", ...need.map((r) => MODELS[r.key]?.file || "runner.glb")])));
  const online = S.online ? onlineButton() : null;
  playBtn.disabled = !ok || (online && online.wait);
  const pct = ok ? 100 : Math.min(base ? 99 : 96, loadPct);
  playLbl.textContent = ok ? (online ? online.label : "Play") : `Loading ${pct}%`;
  playBar.style.width = pct + "%";
  if (S.online) $("hint2").textContent = onlineHint();
  // online: tell the other phone once this one has loaded, so the race only starts when both are ready
  if (S.online && O.connected && ok && NET.readySent !== runners[0].key) { NET.readySent = runners[0].key; NET.link.send({ t: "ready" }); }
}, 200);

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
  scene.remove(runners[0].root); runners[0] = makeRunner(key);
  if (runners[1]) { scene.remove(runners[1].root); runners[1] = null; }
  if (S.two) runners[1] = makeRunner(otherKey(key));
  showRunner(key);
}
const stepRunner = (d) => { const i = RUNNERS.findIndex((r) => r.key === pickRunner()); setRunner(RUNNERS[(i + d + RUNNERS.length) % RUNNERS.length].key); play("jump"); };

// Red glow on the lanes an animal is about to use.
const glowMat = new THREE.MeshBasicMaterial({ color: 0xff1e10, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const glows = [-1, 0, 1].map((l) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 0.92, 130), glowMat.clone()); m.rotation.x = -Math.PI / 2; m.position.set(laneX(l), 0.03, -55); m.visible = false; scene.add(m); return m; });

// ---------- state ----------
// S: the shared race (road, speed, animals). P: each player's own runner state.
const S = { mode: "show", cineT: 0, running: false, paused: false, over: false, overT: 0, speed: 15, phase: "rows", phaseT: 0, countShown: -1, two: false, online: false };
const newPlayer = () => ({ lane: 0, x: 0, y: 0, vy: 0, slide: 0, dead: false, deadT: 0, z: 0, dist: 0, coins: 0, power: null, powerT: 0, grace: 0, flyK: 0, dashK: 0, shake: 0 });
const P = [newPlayer(), newPlayer()];
const players = () => (S.two ? P : [P[0]]);
const living = () => players().filter((p) => !p.dead);
const scoreOf = (p) => Math.floor(p.dist) + p.coins * 10;
const getBest = () => { try { return +localStorage.getItem("lowveld-best") || 0; } catch { return 0; } };
const setBest = (v) => { try { localStorage.setItem("lowveld-best", String(v)); } catch {} };

// ---------- HUD ----------
const $ = (id) => document.getElementById(id);
const cue = $("cue");
let cueTimer = 0;
const ctx = {
  scene, dust,
  speed: () => S.speed,
  // the animals go after whoever is still running (player 1 first)
  player: { get lane() { return (living()[0] || P[0]).lane; }, get x() { return (living()[0] || P[0]).x; } },
  warn(text, lanes) {
    cue.textContent = text; cue.classList.add("show"); cueTimer = 3.5;
    glows.forEach((g, i) => (g.visible = lanes.includes(i - 1)));
  },
  clearWarn() { cue.classList.remove("show"); glows.forEach((g) => (g.visible = false)); cueTimer = 0; },
  sound: play,
  shake: (k) => { for (const p of players()) p.shake = Math.max(p.shake, k); },
};
ctx.modelReady = ready;
const director = createDirector(ctx);

// Each player's power-up timer and (in 2 players) score pill.
const pw = [0, 1].map((i) => {
  const el = i === 0 ? $("power") : $("power").cloneNode(true);
  if (i === 1) { el.removeAttribute("id"); el.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id")); document.body.appendChild(el); }
  return { el, icon: el.querySelector("img"), name: el.querySelector("span"), bar: el.querySelector("i") };
});
const ps = [0, 1].map(() => {
  const el = document.createElement("div"); el.className = "pscore glass"; el.innerHTML = `<span class="who"></span><b class="num">0</b><span class="num cn"><i></i><em>0</em></span>`;
  document.body.appendChild(el); return { el, who: el.querySelector(".who"), score: el.querySelector("b"), coins: el.querySelector("em") };
});
const split = document.createElement("div"); split.className = "split"; document.body.appendChild(split);

// Where each player's half of the screen is (left/right on wide screens, top/bottom on tall ones).
const wide = () => innerWidth >= innerHeight;
function half(i) {
  const w = innerWidth, h = innerHeight;
  return wide() ? { x: i * w / 2, y: 0, w: w / 2, h } : { x: 0, y: i * h / 2, w, h: h / 2 };
}
function layoutHud() {
  document.body.classList.toggle("two", S.two);
  document.body.classList.toggle("wide", wide());
  for (let i = 0; i < 2; i++) {
    const s = pw[i].el.style, q = ps[i].el.style;
    if (S.online) { s.left = s.bottom = ""; q.left = (i ? 70 : 30) + "%"; q.top = "62px"; continue; }
    if (!S.two) { s.left = s.bottom = ""; continue; }
    const r = half(i);
    s.left = r.x + r.w / 2 + "px"; s.bottom = innerHeight - (r.y + r.h) + 16 + "px";
    q.left = r.x + r.w / 2 + "px"; q.top = (r.y === 0 ? 62 : r.y + 12) + "px";
  }
  const touch = matchMedia("(pointer: coarse)").matches;
  $("hint2").textContent = touch
    ? (wide() ? `Left side steers ${nameOf(runners[0].key)} · right side steers ${nameOf(otherKey(runners[0].key))}` : `Top half steers ${nameOf(runners[0].key)} · bottom half steers ${nameOf(otherKey(runners[0].key))}`)
    : `${nameOf(runners[0].key)}: W A S D · ${nameOf(otherKey(runners[0].key))}: arrow keys`;
}
function setMode(m) {
  S.online = m === "online";
  if (S.online) { S.two = false; if (runners[1]) runners[1].root.visible = false; }
  setTwo(m === "2", S.online);
  document.querySelectorAll("#modeSeg button").forEach((b) => { const on = b.dataset.n === m; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  $("modeSeg").style.setProperty("--i", ["1", "2", "online"].indexOf(m));
  document.body.classList.toggle("online", S.online);
}
function setTwo(on, keepOnline) {
  S.two = on;
  if (!keepOnline) S.online = false;
  if (!keepOnline || on) try { localStorage.setItem("lowveld-players", on ? "2" : "1"); } catch {}
  if (on && !runners[1]) { loadPct = 0; runners[1] = makeRunner(otherKey(runners[0].key)); }
  if (runners[1]) runners[1].root.visible = on;
  $("tip").textContent = on ? "" : "Swipe to change lanes · up to jump · down to slide";
  if (S.mode === "show") placeForMenu();
  layoutHud();
}
function placeForMenu() {
  // facing the menu camera, +x is on screen-left: player 1 stands left, as in the race
  Object.assign(P[0], newPlayer(), S.two || (S.online && O.connected) ? { x: 0.8, lane: -1 } : {});
  Object.assign(P[1], newPlayer(), { x: -0.8, lane: 1 });
}

// ---------- online race (each player on their own phone) ----------
// O: the friend's runner, as their phone reports it. It shows here as a see-through "ghost".
const O = { connected: false, ready: false, key: null, x: 0, y: 0, slide: 0, fly: false, dead: false, deadT: 0, dist: 0, score: 0, coins: 0, tx: 0, ty: 0 };
const NET = { role: null, state: "idle", link: null, err: "", code: codeFromLink(), sentAt: 0 };
let ghost = null;
function setGhost(key) {
  if (ghost && ghost.key === key) return;
  if (ghost) scene.remove(ghost.root);
  ghost = makeRunner(key); ghost.root.visible = false; ghost.ghosted = false;
}
function ghostify(r) {                                        // see-through, no shadow: you can't bump into your friend
  r.ghosted = true;
  r.root.traverse((o) => { if (!o.isMesh) return; o.castShadow = false;
    o.material = [].concat(o.material).map((m) => { const c = m.clone(); c.transparent = true; c.opacity = 0.45; c.depthWrite = false; return c; });
    if (o.material.length === 1) o.material = o.material[0]; });
}
const oppName = () => nameOf(O.key || otherKey(runners[0].key));
const handlers = {
  onOpen() { O.connected = true; NET.state = "connected"; NET.link.send({ t: "hello", key: runners[0].key }); if (S.mode === "show") placeForMenu(); },
  onData(m) {
    if (!m || typeof m !== "object") return;
    if (m.t === "hello" && typeof m.key === "string" && RUNNERS.some((r) => r.key === m.key)) {
      if (NET.role === "guest" && m.key === runners[0].key) { setRunner(otherKey(m.key)); NET.link.send({ t: "hello", key: runners[0].key }); }
      if (O.key !== m.key) O.ready = false;
      O.key = m.key; setGhost(m.key); if (S.mode === "show") placeForMenu();
    } else if (m.t === "start") { if (S.mode === "show") start(); else if (S.over) quickRestart(); }
    else if (m.t === "again") { if (S.over) quickRestart(); }
    else if (m.t === "ready") O.ready = true;
    else if (m.t === "full") { NET.state = "error"; NET.err = "That race already has two runners"; }
    else if (m.t === "s") {
      O.tx = +m.x || 0; O.ty = +m.y || 0; O.slide = +m.sl || 0; O.fly = !!m.f; O.dist = +m.di || 0; O.score = +m.sc || 0; O.coins = +m.c || 0;
      if (m.d && !O.dead) { O.dead = true; O.deadT = 0; } else if (!m.d) O.dead = false;
    }
  },
  onClose() {
    if (!O.connected && NET.state !== "connected") return;
    O.connected = false; NET.state = "left"; if (ghost) ghost.root.visible = false;
    cue.textContent = `${oppName()} left the race`; cue.classList.add("show"); cueTimer = 3;
  },
  onError(t) { if (NET.state !== "connected") { NET.state = "error"; NET.err = t; } },
};
function onlineButton() {
  if (NET.role === "guest") return NET.state === "connected" ? { label: `Waiting for ${oppName()}…`, wait: true } : NET.state === "joining" ? { label: "Joining…", wait: true } : { label: "Join race", wait: false };
  if (NET.state === "connected") return O.ready ? { label: "Start race", wait: false } : { label: `${oppName()} is loading…`, wait: true };
  if (NET.state === "opening") return { label: "Getting a link…", wait: true };
  if (NET.state === "waiting") return { label: "Send the link again", wait: false };
  return { label: "Invite a friend", wait: false };
}
function onlineHint() {
  if (NET.state === "error") return NET.err || "Couldn't connect. Check your connection and try again.";
  if (NET.state === "left") return "Your friend left. Invite someone new.";
  if (NET.state === "connected") return NET.role === "host" ? `${oppName()} is here. Start when you're both ready.` : `You're in! ${oppName()} starts the race.`;
  if (NET.state === "waiting") return "Waiting for your friend to open the link…";
  if (NET.role === "guest") return "You've been invited to a race. Each of you plays on your own phone.";
  return "Send a friend a link. You race at the same time, each on your own phone.";
}
async function invite() {
  if (NET.state === "waiting" && NET.link) return shareLink();
  NET.role = "host"; NET.state = "opening";
  try { NET.link = await hostRace(handlers); NET.state = "waiting"; shareLink(); }
  catch { NET.state = "error"; NET.err = "Couldn't make a link. Check your connection and try again."; }
}
async function join() {
  NET.role = "guest"; NET.state = "joining";
  try { NET.link = await joinRace(NET.code, handlers); }
  catch { NET.state = "error"; NET.err = "Couldn't connect. Check your connection and try again."; }
}
function shareLink() {
  const url = raceLink(NET.link.code);
  const told = () => { cue.textContent = "Link copied. Send it to your friend."; cue.classList.add("show"); cueTimer = 3; };
  if (navigator.share) navigator.share({ title: "Dustbound", text: "Race me in Dustbound!", url }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(url).then(told, () => {});
}
function onlinePlay() {
  if (NET.role === "guest") { if (NET.state !== "connected" && NET.state !== "joining") join(); return; }
  if (NET.state === "connected") { NET.link.send({ t: "start" }); start(); return; }
  invite();
}

function reset(running) {
  initAudio();
  director.stop(); level.clear(); dust.clear(); ctx.clearWarn();
  Object.assign(S, { running, paused: false, over: false, overT: 0, speed: 15, phase: "rows", phaseT: 0 });
  Object.assign(P[0], newPlayer(), S.two ? { lane: -1, x: laneX(-1) } : {});
  Object.assign(P[1], newPlayer(), { lane: 1, x: laneX(1) });
  Object.assign(O, { dead: false, deadT: 0, dist: 0, score: 0, coins: 0, x: 0, y: 0, tx: 0, ty: 0 });
  pw.forEach((p) => p.el.classList.remove("show"));
  ["start", "over", "paused"].forEach((id) => $(id).classList.add("hidden"));
  $("againBtn").hidden = false;
}
// From the start screen: the camera swoops behind the runner, then 3 · 2 · 1 · GO!
function start() { if (S.mode !== "show" && !S.over) return; reset(false); S.mode = "cine"; S.cineT = 0; S.countShown = -1; document.body.classList.remove("menu"); }
// After a crash: straight back into it
function quickRestart() { reset(true); S.mode = "play"; document.body.classList.remove("menu"); startMusic(); }
function toMenu() { stopMusic(0.4); reset(false); S.mode = "show"; placeForMenu(); $("start").classList.remove("hidden"); $("bestTop").textContent = getBest(); document.body.classList.add("menu"); }
function die(pl) {
  if (pl.dead) return;
  const i = P.indexOf(pl);
  pl.power = null; pw[i].el.classList.remove("show");
  pl.dead = true; pl.deadT = 0; pl.shake = 0.45; play("thud");
  if (!living().length) endGame();
}
function endGame() {
  S.running = false; S.over = true; S.overT = 0; stopMusic(1.5);
  const scores = players().map(scoreOf), best = Math.max(getBest(), ...scores); setBest(best);
  if (S.online && O.connected) { overOnline(); $("best").textContent = best; setTimeout(() => S.over && $("over").classList.remove("hidden"), 600); return; }
  if (S.two) {
    const n0 = nameOf(runners[0].key), n1 = nameOf(runners[1].key);
    $("overTitle").textContent = scores[0] === scores[1] ? "It's a tie!" : `${scores[0] > scores[1] ? n0 : n1} wins!`;
    $("overText").textContent = "Both runners are out. Run it back?";
    $("final").textContent = scores[0]; $("statA").textContent = n0;
    $("finalCoins").textContent = scores[1]; $("statB").textContent = n1;
    $("menuBtn").textContent = "Main Menu";
  } else {
    $("overTitle").textContent = "Caught!"; $("overText").textContent = "The Lowveld got you this time.";
    $("final").textContent = scores[0]; $("statA").textContent = "Score";
    $("finalCoins").textContent = P[0].coins; $("statB").textContent = "Coins";
    $("menuBtn").textContent = "Change Runner";
  }
  $("best").textContent = best;
  setTimeout(() => S.over && $("over").classList.remove("hidden"), 600);
}
// Online result: wait while the friend is still running, then say who won.
function overOnline() {
  const me = scoreOf(P[0]), them = O.score, done = O.dead || !O.connected;
  $("overTitle").textContent = !done ? "You're out" : !O.connected ? "You win!" : me === them ? "It's a tie!" : me > them ? "You win!" : `${oppName()} wins!`;
  $("overText").textContent = !done ? `${oppName()} is still running…` : !O.connected ? `${oppName()} left the race.` : "Race again?";
  $("final").textContent = me; $("statA").textContent = "You";
  $("finalCoins").textContent = them; $("statB").textContent = oppName();
  $("menuBtn").textContent = "Main Menu";
  $("againBtn").hidden = !done || !O.connected;
}
function togglePause() {
  if (S.online && O.connected) return;                        // a live race can't pause: your friend is still running
  if (!S.running) return; S.paused = !S.paused; $("paused").classList.toggle("hidden", !S.paused); if (S.paused) stopMusic(0.3); else startMusic(); }

// ---------- super powers ----------
function startPower(pl, kind) {
  const i = P.indexOf(pl);
  pl.power = kind; pl.powerT = POWERS[kind].time;
  pw[i].icon.src = powerIcon(kind).toDataURL(); pw[i].name.textContent = POWERS[kind].name;
  pw[i].el.style.setProperty("--c", POWERS[kind].color); pw[i].el.classList.add("show");
  play("power"); if (kind === "fly") { pl.slide = 0; play("whoosh"); }
}
function endPower(pl) {
  if (pl.power === "fly") { pl.vy = 0; pl.grace = 1.3; }          // glide back down; a moment to land safely
  if (pl.power === "dash") pl.grace = 0.8;
  pl.power = null; pw[P.indexOf(pl)].el.classList.remove("show");
}

// ---------- controls: keyboard + swipe ----------
const canAct = (pl) => S.running && !S.paused && !pl.dead;
const move = (pl, d) => { if (canAct(pl)) pl.lane = Math.max(-1, Math.min(1, pl.lane + d)); };
const jump = (pl) => { if (canAct(pl) && pl.y <= 0.001 && pl.power !== "fly") { pl.vy = 9.8; pl.slide = 0; play("jump"); } };
const slide = (pl) => {
  if (!canAct(pl) || pl.power === "fly") return;
  if (pl.y > 0.001) pl.vy = -22;
  if (pl.slide <= 0) for (let i = 0; i < 8; i++) dust.emit(pl.x + (Math.random() - 0.5) * 0.8, 0.15, -0.2 - Math.random(), 0.9);   // a burst of red dust
  pl.slide = 0.85;
};
const act = (pl, a) => (a === "left" ? move(pl, -1) : a === "right" ? move(pl, 1) : a === "up" ? jump(pl) : slide(pl));
const WASD = { a: "left", d: "right", w: "up", s: "down" }, ARROWS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
addEventListener("keydown", (e) => {
  const k = e.key, lk = k.length === 1 ? k.toLowerCase() : k;
  if (k.startsWith("Arrow") || k === " ") e.preventDefault();
  if (k === "p" || k === "P" || k === "Escape") return togglePause();
  if (k === "m" || k === "M") return toggleMute();
  if (S.mode === "show") {
    if (!S.two && (k === "ArrowLeft" || k === "ArrowRight")) return stepRunner(k === "ArrowLeft" ? -1 : 1);
    if ((k === "Enter" || k === " " || k === "ArrowUp" || lk === "w") && !playBtn.disabled) start();
    return;
  }
  if (S.over) { if (["Enter", " ", "r", "R", "ArrowUp", "w", "W"].includes(k)) quickRestart(); return; }
  if (!S.running) return;
  if (S.two) { if (WASD[lk]) act(P[0], WASD[lk]); else if (ARROWS[k]) act(P[1], ARROWS[k]); }
  else { const a = WASD[lk] || ARROWS[k] || (k === " " ? "up" : null); if (a) act(P[0], a); }
});
// Swipes: in 2 players, a swipe belongs to whoever's half of the screen it started in.
const touches = new Map();
canvas.addEventListener("touchstart", (e) => { for (const t of e.changedTouches) touches.set(t.identifier, [t.clientX, t.clientY]); }, { passive: true });
canvas.addEventListener("touchend", (e) => {
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier); touches.delete(t.identifier); if (!s) continue;
    const dx = t.clientX - s[0], dy = t.clientY - s[1];
    if (S.mode === "show") { if (!S.two && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) stepRunner(dx < 0 ? 1 : -1); continue; }
    if (S.over) { if (Math.hypot(dx, dy) < 24) quickRestart(); continue; }
    if (!S.running) continue;
    const pl = S.two ? P[(wide() ? s[0] >= innerWidth / 2 : s[1] >= innerHeight / 2) ? 1 : 0] : P[0];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) act(pl, "up");
    else if (Math.abs(dx) > Math.abs(dy)) act(pl, dx > 0 ? "right" : "left"); else act(pl, dy < 0 ? "up" : "down");
  }
}, { passive: true });
function toggleMute() { setMuted(!isMuted()); $("muteBtn").classList.toggle("muted", isMuted()); $("muteBtn").setAttribute("aria-label", isMuted() ? "Turn sound on" : "Mute sound"); }
$("playBtn").onclick = () => { if (playBtn.disabled) return; if (S.online) onlinePlay(); else start(); };
document.querySelectorAll("#seg button").forEach((b) => (b.onclick = () => { if (b.dataset.key !== pickRunner()) { setRunner(b.dataset.key); play("jump"); } }));
document.querySelectorAll("#modeSeg button").forEach((b) => (b.onclick = () => { setMode(b.dataset.n); play("jump"); }));
{ // swipe left/right on the start screen to switch runner (1 player)
  let sx = 0; const el = $("start");
  el.addEventListener("touchstart", (e) => { sx = e.changedTouches[0].clientX; }, { passive: true });
  el.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - sx; if (!S.two && Math.abs(dx) > 50 && !e.target.closest("button")) stepRunner(dx < 0 ? 1 : -1); }, { passive: true });
}
showRunner(pickRunner()); setMode(NET.code ? "online" : pickTwo() ? "2" : "1"); $("bestTop").textContent = getBest(); document.body.classList.add("menu");
if (NET.code) { NET.role = "guest"; document.body.classList.add("guest"); }   // the invited friend gets whichever runner the host didn't pick
$("againBtn").onclick = () => { if (S.online && O.connected) NET.link.send({ t: "again" }); quickRestart(); }; $("menuBtn").onclick = toMenu;
$("pauseBtn").onclick = togglePause; $("resumeBtn").onclick = togglePause; $("muteBtn").onclick = toggleMute;
document.addEventListener("visibilitychange", () => { if (document.hidden && S.running && !S.paused && !(S.online && O.connected)) togglePause(); });
$("best").textContent = getBest();

// ---------- loop ----------
const camera2 = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
const cams = [camera, camera2];
renderer.shadowMap.autoUpdate = false;                       // drawn once per frame, even with two views
let last = performance.now(), menuT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const live = S.running && !S.paused;
  const lead = living()[0];
  // the road's speed: one player can stretch it with Dash; with two players it stays shared
  const v = live ? S.speed * (!S.two && P[0].power === "dash" ? 1.8 : 1) : S.over ? Math.max(0, S.speed * (1 - S.overT * 3)) : 0;

  // the swoop + countdown, then go
  if (S.mode === "cine") {
    S.cineT += dt;
    const marks = [0.55, 1.15, 1.75, 2.35], labels = ["3", "2", "1", "GO!"];
    const n = marks.filter((m) => S.cineT >= m).length - 1;
    if (n > S.countShown) {
      S.countShown = n;
      $("count").innerHTML = `<span class="${n === 3 ? "go-word" : ""}">${labels[n]}</span>`;
      play(n === 3 ? "go" : "tick");
      if (!S.two) $("tip").classList.add("show");
      if (n === 3) { S.running = true; S.mode = "play"; startMusic(); setTimeout(() => $("tip").classList.remove("show"), 1600); }
    }
  }

  if (live) {
    S.speed = Math.min(30, S.speed + dt * 0.28);
    // rhythm: obstacle rows -> clear the trail -> a wildlife encounter -> rows again
    S.phaseT += dt;
    if (S.phase === "rows" && S.phaseT > 9 + Math.random() * 0.02) { S.phase = "clearing"; S.phaseT = 0; }
    else if (S.phase === "clearing" && !level.obstaclesAhead) { if (director.start()) { S.phase = "encounter"; S.phaseT = 0; } else if (S.phaseT > 4) { S.phase = "rows"; S.phaseT = 0; } }
    else if (S.phase === "encounter" && !director.busy) { S.phase = "rows"; S.phaseT = 0; level.resetSafe(); }
  }
  if (S.over) S.overT += dt;

  // each player: steer, jump/fly, power timers
  for (const pl of players()) {
    if (S.mode !== "show") pl.x += (laneX(pl.lane) - pl.x) * (1 - Math.exp(-dt * 16));
    if (pl.dead) {                                             // a fallen runner drops to the ground and (with 2 players) falls behind
      pl.deadT += dt; if (pl.y > 0) { pl.vy -= 27 * dt; pl.y = Math.max(0, pl.y + pl.vy * dt); }
      if (S.two && !S.over) pl.z += v * dt; continue;
    }
    if (!live) continue;
    pl.dist += v * dt * 0.5;
    if (pl.power === "fly") { pl.y += (3.2 + Math.sin(now / 320) * 0.15 - pl.y) * (1 - Math.exp(-dt * 4)); pl.vy = 0; }
    else { pl.vy -= 27 * dt; pl.y = Math.max(0, pl.y + pl.vy * dt); if (pl.y === 0 && pl.vy < 0) pl.vy = 0; }
    if (pl.power && (pl.powerT -= dt) <= 0) endPower(pl);
    pl.grace = Math.max(0, pl.grace - dt);
    pl.slide = Math.max(0, pl.slide - dt);
    const i = P.indexOf(pl);
    pw[i].bar.style.transform = pl.power ? `scaleX(${pl.powerT / POWERS[pl.power].time})` : "";
  }

  // world scrolls toward the camera
  for (const s of sections) { s.group.position.z += v * dt; if (s.group.position.z > SECTION * 1.5) { s.group.position.z -= NT * SECTION; s.reset(); } }
  world.update(dt, v);
  for (const f of far) { f.position.z += v * dt * 0.35; if (f.position.z > 80) f.position.z -= 1000; }
  level.update(dt, v, live && S.phase === "rows", live && S.phase === "clearing", live && living().some((p) => p.power === "fly" && p.powerT > 2));
  director.update(dt, v);
  dust.update(dt, v);

  if (live) for (const pl of living()) {
    const p = { x: pl.x, y: pl.y, top: pl.y + (pl.slide > 0 ? 0.95 : 1.95), lane: pl.lane,
      smash: pl.power === "dash", ghost: pl.power === "fly" || pl.grace > 0 };
    if (pl.power === "magnet") level.attract(p, dt);
    const r = level.check(p);
    if (r.coins) { pl.coins += r.coins; play("coin"); }
    if (r.power) startPower(pl, r.power);
    if (r.smashed) { play("smash"); pl.shake = Math.max(pl.shake, 0.2); for (let i = 0; i < 14; i++) dust.emit(pl.x + (Math.random() - 0.5) * 1.4, 0.4 + Math.random(), -1 - Math.random() * 2, 1.2); }
    if (r.hit) die(pl);
    else if (!pl.power && pl.grace <= 0 && director.hit(p)) die(pl);
  }

  // runners
  for (let i = 0; i < 2; i++) {
    const pl = P[i], rn = runners[i], on = i === 0 || S.two;
    blobs[i].visible = !!rn && on && pl.z < 10;
    if (!rn || !on) continue;
    rn.root.visible = pl.z < 14;
    rn.root.position.set(pl.x, pl.y, pl.z);
    rn.update(dt, { running: S.running && !pl.dead, dead: pl.dead, deadT: pl.deadT, speed: S.speed * (pl.power === "dash" ? 1.6 : 1), y: pl.y, slide: pl.slide, fly: pl.power === "fly", tilt: (laneX(pl.lane) - pl.x) * 0.15 });
    blobs[i].position.set(pl.x, 0.02, pl.z); blobs[i].scale.setScalar(1 - Math.min(0.6, pl.y * 0.18));
    if (live && !pl.dead && pl.y === 0 && Math.random() < (pl.power === "dash" ? 0.9 : pl.slide > 0 ? 0.6 : 0.12)) dust.emit(pl.x, 0.1, pl.slide > 0 ? -0.4 : 0.4, pl.slide > 0 ? 0.8 : 0.5);
  }

  // online: your friend's ghost (ahead of or behind you by how much further they've run), and your state to them
  if (S.online && O.connected) {
    if (ghost && ghost.ready && !ghost.ghosted) ghostify(ghost);
    const k = 1 - Math.exp(-dt * 12);
    O.x += (O.tx - O.x) * k; O.y += (O.ty - O.y) * k; if (O.dead) O.deadT += dt;
    if (ghost) {
      const z = S.mode === "show" ? 0 : Math.max(-45, Math.min(14, (P[0].dist - O.dist) * 2));
      ghost.root.visible = z < 13;
      ghost.root.position.set(S.mode === "show" ? -0.8 : O.x, O.y, z);
      ghost.update(dt, { running: S.running && !O.dead, dead: O.dead, deadT: O.deadT, speed: S.speed, y: O.y, slide: O.slide, fly: O.fly, tilt: 0 });
    }
    if (S.mode !== "show" && now - NET.sentAt > 80) {
      NET.sentAt = now;
      NET.link.send({ t: "s", x: +P[0].x.toFixed(2), y: +P[0].y.toFixed(2), sl: P[0].slide > 0 ? 1 : 0, f: P[0].power === "fly" ? 1 : 0, d: P[0].dead ? 1 : 0, di: +P[0].dist.toFixed(1), sc: scoreOf(P[0]), c: P[0].coins });
    }
    if (S.over) overOnline();
  } else if (ghost) ghost.root.visible = false;

  // warning glow pulses; banner times out
  const pulse = 0.26 + Math.sin(now / 110) * 0.1;
  glows.forEach((g) => (g.material.opacity = pulse));
  if (cueTimer > 0 && (cueTimer -= dt) <= 0) cue.classList.remove("show");

  // cameras: behind and above each runner (a player who is out watches the other one)
  const portrait = innerHeight > innerWidth;
  menuT += dt;
  const th = 0.55 + Math.sin(menuT / 5.2) * 0.45, r = portrait ? 4.8 : 3.8;     // slow orbit in front of the runner
  const showPos = new THREE.Vector3(Math.sin(th) * r, portrait ? 1.35 : 1.3, -Math.cos(th) * r);
  const showLook = new THREE.Vector3(0, portrait ? 0.15 : 0.45, 0);           // aim low so he stands above the bottom panel
  const views = S.two && S.mode !== "show" ? 2 : 1;
  for (let i = 0; i < views; i++) {
    const pl = P[i], cam = cams[i], follow = S.two && pl.dead && lead && !S.over ? lead : pl;
    pl.shake = Math.max(0, pl.shake - dt);
    const sh = pl.shake * 0.5;
    pl.flyK += ((pl.power === "fly" ? 1 : 0) - pl.flyK) * (1 - Math.exp(-dt * 3));
    pl.dashK += ((pl.power === "dash" ? 1 : 0) - pl.dashK) * (1 - Math.exp(-dt * 5));
    const rect = views === 2 ? half(i) : { w: innerWidth, h: innerHeight };
    const aspect = rect.w / rect.h, fov = (aspect < 1 ? 74 : 62) + pl.dashK * 12;   // dash: the view stretches with speed
    if (Math.abs(cam.fov - fov) > 0.01 || Math.abs(cam.aspect - aspect) > 0.001) { cam.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix(); }
    const fk = follow.flyK, fx = follow.x, fy = follow.y;
    const playPos = new THREE.Vector3(fx * 0.55 + (Math.random() - 0.5) * sh, 3.5 + fy * (0.35 + 0.2 * fk) + (Math.random() - 0.5) * sh, 6.6 + 2.2 * fk);
    const playLook = new THREE.Vector3(fx * 0.75, 1.35 + fy * (0.2 + 0.35 * fk), -8);
    if (S.mode === "show") { cam.position.copy(showPos); cam.lookAt(showLook); }
    else if (S.mode === "cine") {
      const k = Math.min(1, S.cineT / 1.5), e = k * k * (3 - 2 * k);
      if (views === 2) {                                        // two players: drop down behind each runner
        cam.position.set(playPos.x, playPos.y + 5 * (1 - e), playPos.z + 6 * (1 - e)); cam.lookAt(playLook);
      } else {                                                  // swing around the runner's side on the way behind him
        const ang = th + e * (Math.PI - th), rad = r + (6.6 - r) * e;
        cam.position.set(Math.sin(ang) * rad * (1 - e) + playPos.x * e, showPos.y + (playPos.y - showPos.y) * e, -Math.cos(ang) * rad);
        cam.lookAt(showLook.clone().lerp(playLook, e));
      }
    } else { cam.position.copy(playPos); cam.lookAt(playLook); }
  }
  const sx = players().reduce((a, p) => a + p.x, 0) / players().length;
  sun.position.set(sx - 18, 16, -22); sun.target.position.set(sx, 0, -6);

  // scores
  $("score").textContent = scoreOf(P[0]);
  $("coins").textContent = P[0].coins;
  const pills = (S.two && views === 2) || (S.online && O.connected && S.mode !== "show");
  document.body.classList.toggle("pills", pills);
  if (S.online && O.connected) {
    ps[0].who.textContent = "You"; ps[0].score.textContent = scoreOf(P[0]); ps[0].coins.textContent = P[0].coins; ps[0].el.classList.toggle("out", P[0].dead);
    ps[1].who.textContent = oppName(); ps[1].score.textContent = O.score; ps[1].coins.textContent = O.coins; ps[1].el.classList.toggle("out", O.dead);
  } else if (S.two) for (let i = 0; i < 2; i++) {
    ps[i].who.textContent = runners[i] ? nameOf(runners[i].key) : "";
    ps[i].score.textContent = scoreOf(P[i]); ps[i].coins.textContent = P[i].coins;
    ps[i].el.classList.toggle("out", P[i].dead);
  }

  // draw: one view, or two side by side (shadows are worked out once and shared)
  renderer.shadowMap.needsUpdate = true;
  if (views === 2) {
    renderer.setScissorTest(true);
    for (let i = 0; i < 2; i++) {
      const h = half(i), y = innerHeight - (h.y + h.h);          // the renderer counts from the bottom
      renderer.setViewport(h.x, y, h.w, h.h); renderer.setScissor(h.x, y, h.w, h.h);
      renderer.render(scene, cams[i]);
      renderer.shadowMap.needsUpdate = false;
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
  } else renderer.render(scene, camera);
  document.body.classList.toggle("split-on", views === 2);
  requestAnimationFrame(frame);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix();
  layoutHud();
}
addEventListener("resize", resize); resize();
requestAnimationFrame(frame);

// for quick checks from the console
window.__game = { S, P, O, NET, director, level, start, startPower: (k, i = 0) => startPower(P[i], k), die: (i = 0) => die(P[i]), setTwo, scene, camera, renderer, world, get runner() { return runners[0]; }, runners };
