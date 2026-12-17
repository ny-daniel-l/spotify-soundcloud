// Live test (helper running, Spotify open and paused, signed in): one player bar for Spotify and SoundCloud.
// Whoever starts last is active and the other pauses; the bar covers Spotify's while SoundCloud is active.
// Leaves both paused and Spotify's volume as it was. Does not press "like" (that would like a track on your account).
const assert = require("assert");
const { playerPlayTrack, playerState, inEngine } = require("../helper");
const sleep = (t) => new Promise((r) => setTimeout(r, t));

async function spotify() {
  const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const ws = new WebSocket(pages.find((p) => p.url.includes("xpui")).webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  const ev = (expression) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, returnByValue: true, awaitPromise: true } })); })
    .then((r) => { if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; });
  return { ev, close: () => ws.close() };
}
const until = async (what, check, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) if (await check()) return;
  throw new Error("timed out waiting for: " + what);
};

let sp;
(async () => {
  sp = await spotify();
  const spotifyPlaying = () => sp.ev("Spicetify.Platform.PlayerAPI._state.isPaused === false");
  const barShown = () => sp.ev(`getComputedStyle(document.getElementById("sc-bar") || document.body).display === "grid"`);
  assert.ok(!(await spotifyPlaying()), "Spotify is playing: pause it before this test");
  const volumeBefore = await sp.ev("Spicetify.Platform.PlaybackAPI.getVolume()");

  await playerPlayTrack("https://soundcloud.com/ninesomnia/makaveli");
  await until("bar shows Makaveli", async () => (await barShown()) && (await sp.ev(`document.querySelector("#sc-bar .title").textContent`)) === "Makaveli", 15000);
  const bar = await sp.ev(`(() => { const b = document.getElementById("sc-bar").getBoundingClientRect(), s = document.querySelector(".main-nowPlayingBar-nowPlayingBar").getBoundingClientRect();
    return { covers: Math.abs(b.top - s.top) < 1 && Math.abs(b.width - s.width) < 1, title: document.querySelector("#sc-bar .title").textContent }; })()`);
  assert.ok(bar.covers, "bar is not on top of Spotify's");
  assert.strictEqual(bar.title, "Makaveli");
  console.log("1. SoundCloud plays -> bar shows it over Spotify's:", bar.title);

  await sp.ev("Spicetify.Platform.PlayerAPI.resume()");
  await until("SoundCloud pauses when Spotify starts", async () => !(await playerState()).playing);
  await until("bar goes back to Spotify", async () => !(await barShown()));
  console.log("2. Spotify plays -> SoundCloud paused, Spotify's bar back");

  await sp.ev(`document.getElementById("sc-bar").querySelector(".play").click()`); // hidden, but the command path is the same
  await until("Spotify pauses when SoundCloud starts", async () => !(await spotifyPlaying()));
  await until("bar shows SoundCloud again", barShown);
  assert.ok((await playerState()).playing, "SoundCloud did not start");
  console.log("3. SoundCloud plays again -> Spotify paused, bar back");

  const before = await playerState();
  await sp.ev(`document.querySelector("#sc-bar .shuffle").click()`);
  await until("shuffle toggles", async () => (await playerState()).shuffle !== before.shuffle);
  await sp.ev(`document.querySelector("#sc-bar .shuffle").click()`);
  await until("shuffle back", async () => (await playerState()).shuffle === before.shuffle);
  const modes = [];
  for (let i = 0; i < 3; i++) { await sp.ev(`document.querySelector("#sc-bar .repeat").click()`); await sleep(400); modes.push((await playerState()).repeat); }
  assert.strictEqual(new Set(modes).size, 3, "repeat did not cycle: " + modes);
  assert.strictEqual(modes[2], before.repeat, "repeat not back where it was");
  console.log("4. shuffle and repeat work:", modes.join(" -> "));

  await sp.ev(`document.querySelector("#sc-bar .next").click()`);
  await until("next track playing", async () => { const st = await playerState(); return st.title !== "Makaveli" && st.playing && st.position > 1; }, 15000);
  console.log("5. next:", (await playerState()).title);

  await sp.ev("Spicetify.Platform.PlaybackAPI.setVolume(0.5)");
  await until("SoundCloud follows Spotify's volume", async () => (await inEngine("(window.__media||[]).map((m) => m.volume)")).every((v) => Math.abs(v - 0.5) < 0.01));
  await sp.ev(`Spicetify.Platform.PlaybackAPI.setVolume(${volumeBefore})`);
  console.log("6. volume follows Spotify's (0.5), restored to", volumeBefore);

  await sp.ev(`document.querySelector("#sc-bar .play").click()`);
  await until("SoundCloud paused", async () => !(await playerState()).playing);
  assert.ok(!(await spotifyPlaying()), "Spotify should stay paused");
  sp.close();
  console.log("one bar test passed");
  setTimeout(() => process.exit(0), 100);
})().catch(async (e) => {
  console.error("FAILED:", e.message);
  await sp?.ev("Spicetify.Platform.PlayerAPI.pause()").catch(() => {}); // the test started with Spotify paused
  await inEngine(`document.querySelector(".playControls__play.playing")?.click()`).catch(() => {});
  setTimeout(() => process.exit(1), 100);
});
