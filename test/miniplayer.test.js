// Live test (helper running, Spotify open, signed in): drives the invisible player the way the tab's mini player does,
// through Spotify's page and the __scPlayer binding, and checks the state the helper reports back to Spotify.
const assert = require("assert");
const { playerPlayTrack } = require("../helper");
const sleep = (t) => new Promise((r) => setTimeout(r, t));

async function spotify() {
  const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const ws = new WebSocket(pages.find((p) => p.url.includes("xpui")).webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  const ev = (expression) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, returnByValue: true } })); }).then((r) => r.result.value);
  return { ev, close: () => ws.close() };
}

(async () => {
  const sp = await spotify();
  const state = async () => { await sleep(2500); return sp.ev("window.__scPlayerState"); };
  const cmd = (c, v) => sp.ev(`window.__scPlayer(${JSON.stringify(JSON.stringify({ cmd: c, value: v }))})`);

  await playerPlayTrack("https://soundcloud.com/ninesomnia/makaveli");
  let s = await state();
  assert.strictEqual(s?.title, "Makaveli", "state did not reach Spotify");
  assert.ok(s.playing, "not playing");
  console.log("state in Spotify:", s.title, "-", s.artist, Math.round(s.position) + "/" + Math.round(s.duration) + "s");

  await cmd("seek", 0.5);
  s = await state();
  assert.ok(Math.abs(s.position - s.duration / 2) < 8, `seek to half failed (at ${s.position})`);
  console.log("seek 50%:", Math.round(s.position) + "s");

  await cmd("volume", 0.3);
  await sleep(500);
  const vol = await require("../helper").inEngine("(window.__media||[]).map((m) => m.volume)");
  assert.ok(vol.length && vol.every((v) => Math.abs(v - 0.3) < 0.01), "volume not applied: " + vol);
  console.log("volume 30%:", vol.join(","));

  await cmd("next");
  s = await state();
  assert.ok(s.title && s.title !== "Makaveli", "next did not change the track");
  console.log("next:", s.title);

  await cmd("prev");
  s = await state();
  console.log("prev:", s.title);

  await cmd("toggle");
  s = await state();
  assert.ok(!s.playing, "pause failed");
  console.log("paused:", !s.playing);

  for (const bad of ['{"cmd":"seek","value":7}', '{"cmd":"eval","value":0}', "not json"]) await sp.ev(`window.__scPlayer(${JSON.stringify(bad)})`);
  await cmd("volume", 1);
  sp.close();
  console.log("mini player test passed");
  setTimeout(() => process.exit(0), 100);
})().catch((e) => { console.error("FAILED:", e.message); setTimeout(() => process.exit(1), 100); });
