// Online races: two phones connect directly (WebRTC through PeerJS's free public servers, with their
// free relay for networks that block direct links). The host makes a link; the friend opens it.
const PEERJS = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
const PREFIX = "dustbound-race-";
const ICE = { iceServers: [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" },
] };

let loading = null;
function loadPeer() {
  if (window.Peer) return Promise.resolve();
  return (loading ||= new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = PEERJS; s.onload = res; s.onerror = () => { loading = null; rej(new Error("load")); };
    document.head.appendChild(s);
  }));
}
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[b % 31]).join("");
export const raceLink = (code) => `${location.origin}${location.pathname}#race-${code}`;
export const codeFromLink = () => (location.hash.match(/^#race-([A-Z0-9]{5})$/) || [])[1] || null;

// h: { onOpen(), onData(msg), onClose(), onError(text) }. Returns { code, send(msg), close() }.
export async function hostRace(h) {
  await loadPeer();
  const code = newCode();
  const peer = new window.Peer(PREFIX + code, { config: ICE });
  let conn = null;
  peer.on("connection", (c) => {
    if (conn && conn.open) { c.on("open", () => { c.send({ t: "full" }); setTimeout(() => c.close(), 300); }); return; }
    conn = c; wire(conn, h);
  });
  // the link only works once this phone is registered, so wait for that before handing it out
  await new Promise((res, rej) => { peer.on("open", res); peer.on("error", (e) => rej(e)); setTimeout(() => rej(new Error("timeout")), 12000); });
  peer.on("error", (e) => h.onError(e.type === "unavailable-id" ? "Try again" : "Couldn't connect"));
  return { code, send: (m) => conn && conn.open && conn.send(m), close: () => { try { conn?.close(); peer.destroy(); } catch {} } };
}
export async function joinRace(code, h) {
  await loadPeer();
  const peer = new window.Peer({ config: ICE });
  let conn = null;
  peer.on("open", () => { conn = peer.connect(PREFIX + code, { reliable: true }); wire(conn, h); });
  peer.on("error", (e) => h.onError(e.type === "peer-unavailable" ? "That race has ended" : "Couldn't connect"));
  return { code, send: (m) => conn && conn.open && conn.send(m), close: () => { try { conn?.close(); peer.destroy(); } catch {} } };
}
function wire(conn, h) {
  conn.on("open", () => h.onOpen());
  conn.on("data", (m) => h.onData(m));
  conn.on("close", () => h.onClose());
  conn.on("error", () => h.onClose());
}
