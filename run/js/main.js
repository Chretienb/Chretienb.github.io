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

// ---------- your runner ----------
const XBOT = "../assets/models/runner.glb";
const RUNNERS = [{ key: "runner", name: "Sipho", tag: "Orange jacket · cargo pants" }, { key: "runnerFemale", name: "Zanele", tag: "Teal jacket · trail boots" }];
const nameOf = (key) => (RUNNERS.find((r) => r.key === key) || RUNNERS[0]).name;
const otherKey = (key) => (key === "runner" ? "runnerFemale" : "runner");
const pickRunner = () => { try { return localStorage.getItem("lowveld-runner") || "runner"; } catch { return "runner"; } };
const makeRunner = (key) => { const r = createRunner(XBOT, key); r.key = key; scene.add(r.root); return r; };
let runner = makeRunner(pickRunner());
const shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.position.y = 0.02; scene.add(shadowBlob);

setInterval(() => {
  const base = world.ready && runner.ready;
  if (base && !warmed && !warming) warmUp();
  if (base && !animalsAsked) { animalsAsked = true; preload(ANIMAL_KEYS); }
  if (warmed) for (const k of ANIMAL_KEYS) if (ready(k) && !warmedAnimals.has(k)) { warmAnimal(k); break; }
  const ok = base && warmed;
  loadPct = Math.max(loadPct, Math.min(99, progress(["lowveld.glb", MODELS[runner.key]?.file || "runner.glb"])));
  const online = S.online ? onlineButton() : null;
  playBtn.disabled = !ok || (online && online.wait);
  const pct = ok ? 100 : Math.min(base ? 99 : 96, loadPct);
  playLbl.textContent = ok ? (online ? online.label : "Play") : `Loading ${pct}%`;
  playBar.style.width = pct + "%";
  if (S.online) { const h = onlineHint(); $("hint2").textContent = h.text; $("hint2").dataset.tone = h.tone || ""; }
  // online: while this phone loads, tell the other one how far along it is
  if (S.online && O.connected && !ok && NET.sentPct !== pct) { NET.sentPct = pct; NET.link.send({ t: "loading", pct }); }
  // online: tell the other phone once this one has loaded, so the race only starts when both are ready
  if (S.online && O.connected && ok && NET.readySent !== runner.key) { NET.readySent = runner.key; NET.link.send({ t: "ready" }); }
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
  scene.remove(runner.root); runner = makeRunner(key);
  showRunner(key);
}
const stepRunner = (d) => { const i = RUNNERS.findIndex((r) => r.key === pickRunner()); setRunner(RUNNERS[(i + d + RUNNERS.length) % RUNNERS.length].key); play("jump"); };

// Red glow on the lanes an animal is about to use.
const glowMat = new THREE.MeshBasicMaterial({ color: 0xff1e10, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const glows = [-1, 0, 1].map((l) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 0.92, 130), glowMat.clone()); m.rotation.x = -Math.PI / 2; m.position.set(laneX(l), 0.03, -55); m.visible = false; scene.add(m); return m; });

// ---------- state ----------
// S: the run (road, speed, animals). Y: your runner.
const S = { mode: "show", cineT: 0, running: false, paused: false, over: false, overT: 0, speed: 15, phase: "rows", phaseT: 0, countShown: -1, online: false };
const newPlayer = () => ({ lane: 0, x: 0, y: 0, vy: 0, slide: 0, dead: false, deadT: 0, dist: 0, coins: 0, power: null, powerT: 0, grace: 0, flyK: 0, dashK: 0, shake: 0 });
const Y = newPlayer();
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
  player: { get lane() { return Y.lane; }, get x() { return Y.x; } },
  warn(text, lanes) {
    cue.textContent = text; cue.classList.remove("info"); cue.classList.add("show"); cueTimer = 3.5;
    glows.forEach((g, i) => (g.visible = lanes.includes(i - 1)));
  },
  clearWarn() { cue.classList.remove("show"); glows.forEach((g) => (g.visible = false)); cueTimer = 0; },
  sound: play,
  shake: (k) => { Y.shake = Math.max(Y.shake, k); },
};
ctx.modelReady = ready;
const director = createDirector(ctx);

// Score pills for an online race: you and your friend.
const ps = [0, 1].map((i) => {
  const el = document.createElement("div"); el.className = "pscore glass"; el.innerHTML = `<span class="who"></span><b class="num">0</b><span class="num cn"><i></i><em>0</em></span>`;
  el.style.left = i ? "70%" : "30%"; el.style.top = "62px";
  document.body.appendChild(el); return { el, who: el.querySelector(".who"), score: el.querySelector("b"), coins: el.querySelector("em") };
});
function setMode(m) {
  S.online = m === "online";
  document.querySelectorAll("#modeSeg button").forEach((b) => { const on = b.dataset.n === m; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  $("modeSeg").classList.toggle("right", S.online);
  document.body.classList.toggle("online", S.online);
  if (S.mode === "show") placeForMenu();
}
function placeForMenu() { Object.assign(Y, newPlayer(), S.online && O.connected ? { x: 0.8 } : {}); }

// ---------- online race (each player on their own phone) ----------
// O: the friend's runner, as their phone reports it. It shows here as a see-through "ghost".
const O = { connected: false, ready: false, loadPct: 0, key: null, x: 0, y: 0, slide: 0, fly: false, dead: false, deadT: 0, dist: 0, score: 0, coins: 0, tx: 0, ty: 0 };
const NET = { role: null, state: "idle", link: null, err: "", code: codeFromLink(), sentAt: 0 };
let ghost = null;
function setGhost(key) {
  if (ghost && ghost.key === key) return;
  if (ghost) scene.remove(ghost.root);
  ghost = makeRunner(key); ghost.root.visible = false; ghost.ghosted = false;
  ghost.root.add(nameTag(nameOf(key)));
}
// A label with your friend's name that floats above their head and stays readable far away.
function nameTag(text) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 72; const x = c.getContext("2d");
  x.font = "600 34px -apple-system, system-ui, sans-serif";
  const w = Math.min(244, x.measureText(text).width + 44);
  x.fillStyle = "rgba(28,28,30,.78)"; x.beginPath(); x.roundRect((256 - w) / 2, 4, w, 50, 25); x.fill();
  x.beginPath(); x.moveTo(118, 54); x.lineTo(128, 66); x.lineTo(138, 54); x.fill();          // a little pointer down to them
  x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 128, 30);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  tag.scale.set(1.7, 0.48, 1); tag.position.y = 2.45; tag.renderOrder = 10;
  return tag;
}
function ghostify(r) {                                        // a little see-through, no shadow: you can't bump into your friend
  r.ghosted = true;
  r.root.traverse((o) => { if (!o.isMesh || o.isSprite) return; o.castShadow = false;
    o.material = [].concat(o.material).map((m) => { const c = m.clone(); c.transparent = true; c.opacity = 0.8; return c; });
    if (o.material.length === 1) o.material = o.material[0]; });
}
const oppName = () => nameOf(O.key || otherKey(runner.key));
function news(text, sound = "coin", good = true) { cue.textContent = text; cue.classList.toggle("info", good); cue.classList.add("show"); cueTimer = 3; initAudio(); play(sound); }
const handlers = {
  onOpen() {
    O.connected = true; NET.state = "connected"; NET.link.send({ t: "hello", key: runner.key }); if (S.mode === "show") placeForMenu();
    if (NET.role === "host") news("Your friend opened your link!", "power");
  },
  onData(m) {
    if (!m || typeof m !== "object") return;
    if (m.t === "hello" && typeof m.key === "string" && RUNNERS.some((r) => r.key === m.key)) {
      if (NET.role === "guest" && m.key === runner.key) { setRunner(otherKey(m.key)); NET.link.send({ t: "hello", key: runner.key }); }
      if (O.key !== m.key) O.ready = false;
      O.key = m.key; setGhost(m.key); if (S.mode === "show") placeForMenu();
    } else if (m.t === "start") { if (S.mode === "show") start(); else if (S.over) quickRestart(); }
    else if (m.t === "again") { if (S.over) quickRestart(); }
    else if (m.t === "ready") { if (!O.ready && NET.role === "host" && S.mode === "show") news("Your friend is ready!"); O.ready = true; O.loadPct = 100; }
    else if (m.t === "loading") O.loadPct = Math.max(0, Math.min(100, +m.pct || 0));
    else if (m.t === "full") { NET.state = "error"; NET.err = "That race already has two runners"; }
    else if (m.t === "s") {
      O.tx = +m.x || 0; O.ty = +m.y || 0; O.slide = +m.sl || 0; O.fly = !!m.f; O.dist = +m.di || 0; O.score = +m.sc || 0; O.coins = +m.c || 0;
      if (m.d && !O.dead) { O.dead = true; O.deadT = 0; } else if (!m.d) O.dead = false;
    }
  },
  onClose() {
    if (!O.connected && NET.state !== "connected") return;
    O.connected = false; NET.state = "left"; if (ghost) ghost.root.visible = false;
    news("Your friend left the race", "thud", false);
  },
  onError(t) { if (NET.state !== "connected") { NET.state = "error"; NET.err = t; } },
};
function onlineButton() {
  if (NET.role === "guest") {
    if (NET.state === "error") return { label: "Try again", wait: false };
    if (NET.state !== "connected") return { label: "Joining…", wait: true };
    return { label: S.mode === "show" ? "Waiting to start…" : "Play", wait: true };
  }
  if (NET.state === "connected") return O.ready ? { label: "Start race", wait: false } : { label: `Getting ready… ${O.loadPct}%`, wait: true };
  if (NET.state === "opening") return { label: "Getting your link…", wait: true };
  if (NET.state === "waiting") return { label: "Send the link again", wait: false };
  return { label: "Invite a friend", wait: false };
}
// The line under the button: what's happening right now, in plain words. tone: wait (amber dot) / go (green dot).
function onlineHint() {
  const as = oppName();
  if (NET.state === "error") return { text: NET.err || "Couldn't connect. Check your connection and try again." };
  if (NET.state === "left") return { text: "Your friend left. Invite someone new." };
  if (NET.role === "guest") {
    if (NET.state !== "connected") return { text: "Joining your friend's race…", tone: "wait" };
    return { text: NET.readySent ? "Ready! Waiting for your friend to start…" : `You're in! You'll run as ${nameOf(runner.key)}. Getting ready…`, tone: NET.readySent ? "go" : "wait" };
  }
  if (NET.state === "connected") return O.ready
    ? { text: `Your friend is ready, running as ${as}. Tap Start when you are!`, tone: "go" }
    : { text: `Your friend opened the link and is getting ready… ${O.loadPct}%`, tone: "wait" };
  if (NET.state === "opening") return { text: "Making your race link…", tone: "wait" };
  if (NET.state === "waiting") return { text: "Link ready. Waiting for your friend to open it…", tone: "wait" };
  return { text: "Send a friend a link. You race at the same time, each on your own phone." };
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
  if (NET.role === "guest") { if (NET.state === "error" || NET.state === "left") join(); return; }
  if (NET.state === "connected") { NET.link.send({ t: "start" }); start(); return; }
  invite();
}

function reset(running) {
  initAudio();
  director.stop(); level.clear(); dust.clear(); ctx.clearWarn();
  Object.assign(S, { running, paused: false, over: false, overT: 0, speed: 15, phase: "rows", phaseT: 0 });
  Object.assign(Y, newPlayer());
  Object.assign(O, { dead: false, deadT: 0, dist: 0, score: 0, coins: 0, x: 0, y: 0, tx: 0, ty: 0 });
  $("power").classList.remove("show");
  ["start", "over", "paused"].forEach((id) => $(id).classList.add("hidden"));
  $("againBtn").hidden = false;
}
// From the start screen: the camera swoops behind the runner, then 3 · 2 · 1 · GO!
function start() { if (S.mode !== "show" && !S.over) return; reset(false); S.mode = "cine"; S.cineT = 0; S.countShown = -1; document.body.classList.remove("menu"); }
// After a crash: straight back into it
function quickRestart() { reset(true); S.mode = "play"; document.body.classList.remove("menu"); startMusic(); }
function toMenu() { stopMusic(0.4); reset(false); S.mode = "show"; placeForMenu(); $("start").classList.remove("hidden"); $("bestTop").textContent = getBest(); document.body.classList.add("menu"); }
function die() {
  if (Y.dead) return;
  Y.power = null; $("power").classList.remove("show");
  Y.dead = true; Y.deadT = 0; Y.shake = 0.45; play("thud");
  S.running = false; S.over = true; S.overT = 0; stopMusic(1.5);
  const sc = scoreOf(Y), best = Math.max(getBest(), sc); setBest(best);
  $("best").textContent = best;
  if (S.online && O.connected) overOnline();
  else {
    $("overTitle").textContent = "Caught!"; $("overText").textContent = "The Lowveld got you this time.";
    $("final").textContent = sc; $("statA").textContent = "Score";
    $("finalCoins").textContent = Y.coins; $("statB").textContent = "Coins";
    $("menuBtn").textContent = "Change Runner";
  }
  setTimeout(() => S.over && $("over").classList.remove("hidden"), 600);
}
// Online result: wait while the friend is still running, then say who won.
function overOnline() {
  const me = scoreOf(Y), them = O.score, done = O.dead || !O.connected;
  $("overTitle").textContent = !done ? "You're out" : !O.connected ? "You win!" : me === them ? "It's a tie!" : me > them ? "You win!" : `${oppName()} wins!`;
  $("overText").textContent = !done ? `${oppName()} is still running…` : !O.connected ? `${oppName()} left the race.` : "Race again?";
  $("final").textContent = me; $("statA").textContent = "You";
  $("finalCoins").textContent = them; $("statB").textContent = oppName();
  $("menuBtn").textContent = "Main Menu";
  $("againBtn").hidden = !done || !O.connected;
}
function togglePause() {
  if (S.online && O.connected) return;                        // a live race can't pause: your friend is still running
  if (!S.running) return;
  S.paused = !S.paused; $("paused").classList.toggle("hidden", !S.paused); if (S.paused) stopMusic(0.3); else startMusic();
}

// ---------- super powers ----------
function startPower(kind) {
  Y.power = kind; Y.powerT = POWERS[kind].time;
  $("powerIcon").src = powerIcon(kind).toDataURL(); $("powerName").textContent = POWERS[kind].name;
  $("power").style.setProperty("--c", POWERS[kind].color); $("power").classList.add("show");
  play("power"); if (kind === "fly") { Y.slide = 0; play("whoosh"); }
}
function endPower() {
  if (Y.power === "fly") { Y.vy = 0; Y.grace = 1.3; }          // glide back down; a moment to land safely
  if (Y.power === "dash") Y.grace = 0.8;
  Y.power = null; $("power").classList.remove("show");
}

// ---------- controls: keyboard + swipe ----------
const canAct = () => S.running && !S.paused && !Y.dead;
const move = (d) => { if (canAct()) Y.lane = Math.max(-1, Math.min(1, Y.lane + d)); };
const jump = () => { if (canAct() && Y.y <= 0.001 && Y.power !== "fly") { Y.vy = 9.8; Y.slide = 0; play("jump"); } };
const slide = () => {
  if (!canAct() || Y.power === "fly") return;
  if (Y.y > 0.001) Y.vy = -22;
  if (Y.slide <= 0) for (let i = 0; i < 8; i++) dust.emit(Y.x + (Math.random() - 0.5) * 0.8, 0.15, -0.2 - Math.random(), 0.9);   // a burst of red dust
  Y.slide = 0.85;
};
const KEYS = { a: "left", d: "right", w: "up", s: "down", " ": "up", ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
const act = (a) => (a === "left" ? move(-1) : a === "right" ? move(1) : a === "up" ? jump() : slide());
addEventListener("keydown", (e) => {
  const k = e.key, lk = k.length === 1 ? k.toLowerCase() : k;
  if (k.startsWith("Arrow") || k === " ") e.preventDefault();
  if (k === "p" || k === "P" || k === "Escape") return togglePause();
  if (k === "m" || k === "M") return toggleMute();
  if (S.mode === "show") {
    if (k === "ArrowLeft" || k === "ArrowRight") return stepRunner(k === "ArrowLeft" ? -1 : 1);
    if ((k === "Enter" || k === " " || k === "ArrowUp" || lk === "w") && !playBtn.disabled) playBtn.click();
    return;
  }
  if (S.over) { if (["Enter", " ", "r", "R", "ArrowUp", "w", "W"].includes(k) && !$("againBtn").hidden) $("againBtn").click(); return; }
  if (S.running && KEYS[lk]) act(KEYS[lk]);
});
let tx = 0, ty = 0;
canvas.addEventListener("touchstart", (e) => { const p = e.changedTouches[0]; tx = p.clientX; ty = p.clientY; }, { passive: true });
canvas.addEventListener("touchend", (e) => {
  const p = e.changedTouches[0], dx = p.clientX - tx, dy = p.clientY - ty;
  if (S.mode === "show") { if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) stepRunner(dx < 0 ? 1 : -1); return; }
  if (S.over) { if (Math.hypot(dx, dy) < 24 && !$("againBtn").hidden) $("againBtn").click(); return; }
  if (!S.running) return;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) act("up");
  else if (Math.abs(dx) > Math.abs(dy)) act(dx > 0 ? "right" : "left"); else act(dy < 0 ? "up" : "down");
}, { passive: true });
function toggleMute() { setMuted(!isMuted()); $("muteBtn").classList.toggle("muted", isMuted()); $("muteBtn").setAttribute("aria-label", isMuted() ? "Turn sound on" : "Mute sound"); }
$("playBtn").onclick = () => { if (playBtn.disabled) return; if (S.online) onlinePlay(); else start(); };
document.querySelectorAll("#seg button").forEach((b) => (b.onclick = () => { if (b.dataset.key !== pickRunner()) { setRunner(b.dataset.key); play("jump"); } }));
document.querySelectorAll("#modeSeg button").forEach((b) => (b.onclick = () => { setMode(b.dataset.n); play("jump"); }));
{ // swipe left/right on the start screen to switch runner
  let sx = 0; const el = $("start");
  el.addEventListener("touchstart", (e) => { sx = e.changedTouches[0].clientX; }, { passive: true });
  el.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50 && !e.target.closest("button")) stepRunner(dx < 0 ? 1 : -1); }, { passive: true });
}
showRunner(pickRunner()); setMode(NET.code ? "online" : "1"); $("bestTop").textContent = getBest(); document.body.classList.add("menu");
if (NET.code) { NET.role = "guest"; document.body.classList.add("guest"); join(); }   // the invited friend joins straight away and gets whichever runner the host didn't pick
$("againBtn").onclick = () => { if (S.online && O.connected) NET.link.send({ t: "again" }); quickRestart(); }; $("menuBtn").onclick = toMenu;
$("pauseBtn").onclick = togglePause; $("resumeBtn").onclick = togglePause; $("muteBtn").onclick = toggleMute;
document.addEventListener("visibilitychange", () => { if (document.hidden && S.running && !S.paused && !(S.online && O.connected)) togglePause(); });
$("best").textContent = getBest();

// ---------- loop ----------
let last = performance.now(), menuT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const live = S.running && !S.paused;
  const v = live ? S.speed * (Y.power === "dash" ? 1.8 : 1) : S.over ? Math.max(0, S.speed * (1 - S.overT * 3)) : 0;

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
    Y.dist += v * dt * 0.5;
    Y.x += (laneX(Y.lane) - Y.x) * (1 - Math.exp(-dt * 16));
    if (Y.power === "fly") { Y.y += (3.2 + Math.sin(now / 320) * 0.15 - Y.y) * (1 - Math.exp(-dt * 4)); Y.vy = 0; }
    else { Y.vy -= 27 * dt; Y.y = Math.max(0, Y.y + Y.vy * dt); if (Y.y === 0 && Y.vy < 0) Y.vy = 0; }
    if (Y.power && (Y.powerT -= dt) <= 0) endPower();
    Y.grace = Math.max(0, Y.grace - dt);
    $("powerBar").style.transform = Y.power ? `scaleX(${Y.powerT / POWERS[Y.power].time})` : "";
    Y.slide = Math.max(0, Y.slide - dt);

    // rhythm: obstacle rows -> clear the trail -> a wildlife encounter -> rows again
    S.phaseT += dt;
    if (S.phase === "rows" && S.phaseT > 9 + Math.random() * 0.02) { S.phase = "clearing"; S.phaseT = 0; }
    else if (S.phase === "clearing" && !level.obstaclesAhead) { if (director.start()) { S.phase = "encounter"; S.phaseT = 0; } else if (S.phaseT > 4) { S.phase = "rows"; S.phaseT = 0; } }
    else if (S.phase === "encounter" && !director.busy) { S.phase = "rows"; S.phaseT = 0; level.resetSafe(); }
  }
  if (S.over) { S.overT += dt; Y.deadT += dt; if (Y.y > 0) { Y.vy -= 27 * dt; Y.y = Math.max(0, Y.y + Y.vy * dt); } }

  // world scrolls toward the camera
  for (const s of sections) { s.group.position.z += v * dt; if (s.group.position.z > SECTION * 1.5) { s.group.position.z -= NT * SECTION; s.reset(); } }
  world.update(dt, v);
  for (const f of far) { f.position.z += v * dt * 0.35; if (f.position.z > 80) f.position.z -= 1000; }
  level.update(dt, v, live && S.phase === "rows", live && S.phase === "clearing", live && Y.power === "fly" && Y.powerT > 2);
  director.update(dt, v);
  dust.update(dt, v);

  if (live) {
    const p = { x: Y.x, y: Y.y, top: Y.y + (Y.slide > 0 ? 0.95 : 1.95), lane: Y.lane,
      smash: Y.power === "dash", ghost: Y.power === "fly" || Y.grace > 0 };
    if (Y.power === "magnet") level.attract(p, dt);
    const r = level.check(p);
    if (r.coins) { Y.coins += r.coins; play("coin"); }
    if (r.power) startPower(r.power);
    if (r.smashed) { play("smash"); Y.shake = Math.max(Y.shake, 0.2); for (let i = 0; i < 14; i++) dust.emit(Y.x + (Math.random() - 0.5) * 1.4, 0.4 + Math.random(), -1 - Math.random() * 2, 1.2); }
    if (r.hit) die();
    else if (!Y.power && Y.grace <= 0 && director.hit(p)) die();
  }

  // runner
  runner.root.position.set(Y.x, Y.y, 0);
  runner.update(dt, { running: S.running, dead: Y.dead, deadT: Y.deadT, speed: S.speed * (Y.power === "dash" ? 1.6 : 1), y: Y.y, slide: Y.slide, fly: Y.power === "fly", tilt: (laneX(Y.lane) - Y.x) * 0.15 });
  shadowBlob.position.x = Y.x; shadowBlob.scale.setScalar(1 - Math.min(0.6, Y.y * 0.18));
  if (live && Y.y === 0 && Math.random() < (Y.power === "dash" ? 0.9 : Y.slide > 0 ? 0.6 : 0.12)) dust.emit(Y.x, 0.1, Y.slide > 0 ? -0.4 : 0.4, Y.slide > 0 ? 0.8 : 0.5);

  // online: your friend's ghost (ahead of or behind you by how much further they've run), and your state to them
  if (S.online && O.connected) {
    if (ghost && ghost.ready && !ghost.ghosted) ghostify(ghost);
    const k = 1 - Math.exp(-dt * 12);
    O.x += (O.tx - O.x) * k; O.y += (O.ty - O.y) * k; if (O.dead) O.deadT += dt;
    if (O.ty === 0 && O.y < 0.03) O.y = 0;                     // back on the ground exactly, so their legs run (not a frozen jump)
    if (ghost) {
      // how far ahead (-) or behind (+) they are; kept on screen, and never hidden inside your own runner
      let z = S.mode === "show" ? 0 : Math.max(-45, Math.min(3, (Y.dist - O.dist) * 2));
      if (S.mode !== "show" && Math.abs(O.x - Y.x) < 1.2 && z > -3.2) z = -3.2;
      ghost.root.visible = true;
      ghost.root.position.set(S.mode === "show" ? -0.8 : O.x, O.y, z);
      ghost.update(dt, { running: S.running && !O.dead, dead: O.dead, deadT: O.deadT, speed: S.speed, y: O.y, slide: O.slide, fly: O.fly, tilt: 0 });
    }
    if (S.mode !== "show" && now - NET.sentAt > 80) {
      NET.sentAt = now;
      NET.link.send({ t: "s", x: +Y.x.toFixed(2), y: +Y.y.toFixed(2), sl: Y.slide > 0 ? 1 : 0, f: Y.power === "fly" ? 1 : 0, d: Y.dead ? 1 : 0, di: +Y.dist.toFixed(1), sc: scoreOf(Y), c: Y.coins });
    }
    if (S.over) overOnline();
  } else if (ghost) ghost.root.visible = false;

  // warning glow pulses; banner times out
  const pulse = 0.26 + Math.sin(now / 110) * 0.1;
  glows.forEach((g) => (g.material.opacity = pulse));
  if (cueTimer > 0 && (cueTimer -= dt) <= 0) cue.classList.remove("show");

  // camera: behind and above, easing with the lane
  Y.shake = Math.max(0, Y.shake - dt);
  const sh = Y.shake * 0.5;
  Y.flyK += ((Y.power === "fly" ? 1 : 0) - Y.flyK) * (1 - Math.exp(-dt * 3));
  Y.dashK += ((Y.power === "dash" ? 1 : 0) - Y.dashK) * (1 - Math.exp(-dt * 5));
  const fov = baseFov + Y.dashK * 12;                           // dash: the view stretches with speed
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const playPos = new THREE.Vector3(Y.x * 0.55 + (Math.random() - 0.5) * sh, 3.5 + Y.y * (0.35 + 0.2 * Y.flyK) + (Math.random() - 0.5) * sh, 6.6 + 2.2 * Y.flyK);
  const playLook = new THREE.Vector3(Y.x * 0.75, 1.35 + Y.y * (0.2 + 0.35 * Y.flyK), -8);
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
  sun.position.set(Y.x - 18, 16, -22); sun.target.position.set(Y.x, 0, -6);

  // scores (an online race shows you and your friend)
  $("score").textContent = scoreOf(Y);
  $("coins").textContent = Y.coins;
  const pills = S.online && O.connected && S.mode !== "show";
  document.body.classList.toggle("pills", pills);
  if (pills) {
    ps[0].who.textContent = "You"; ps[0].score.textContent = scoreOf(Y); ps[0].coins.textContent = Y.coins; ps[0].el.classList.toggle("out", Y.dead);
    ps[1].who.textContent = oppName(); ps[1].score.textContent = O.score; ps[1].coins.textContent = O.coins; ps[1].el.classList.toggle("out", O.dead);
  }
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
window.__game = { get ghost() { return ghost; }, S, Y, O, NET, director, level, start, startPower, die, scene, camera, renderer, world, get runner() { return runner; } };
