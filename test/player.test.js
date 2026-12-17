// Live test (needs the helper running, signed in): plays a protected track in the invisible player,
// checks it is playing and moving, then pauses it.  Usage: node test/player.test.js [trackUrl]
const assert = require("assert");
const { startEngine, playerPlayTrack, playerState, playerToggle } = require("../helper");
const url = process.argv[2] || "https://soundcloud.com/ninesomnia/makaveli";
const sleep = (t) => new Promise((r) => setTimeout(r, t));

(async () => {
  assert.ok(await startEngine(), "player not running");
  await playerPlayTrack(url);
  await sleep(4000);
  const a = await playerState();
  await sleep(3000);
  const b = await playerState();
  console.log(JSON.stringify(b));
  assert.strictEqual(b.url, url, "wrong track in the player bar");
  assert.ok(b.playing, "not playing");
  assert.ok(b.position > a.position + 2, `position not moving (${a.position} -> ${b.position})`);
  assert.ok(b.title && b.artist && b.duration > 0, "missing title/artist/duration");
  await playerToggle();
  await sleep(1500);
  assert.ok(!(await playerState()).playing, "pause did not work");
  console.log("player test passed");
  process.exit(0);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
