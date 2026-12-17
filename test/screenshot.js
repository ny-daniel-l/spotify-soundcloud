// Dev tool: runs JS in Spotify's page and saves a screenshot.
// Usage: node screenshot.js out.png [js-to-evaluate | @file.js] [waitMs]   (out "-" = evaluate only)
const fs = require("fs");
let [out, js, wait = "8000"] = process.argv.slice(2);
if (js?.startsWith("@")) js = fs.readFileSync(js.slice(1), "utf8");

setTimeout(() => { console.log("timed out (is the Spotify window minimized?)"); process.exit(1); }, 30000);
(async () => {
  const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const page = pages.find((p) => p.url.includes("xpui"));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  if (js) console.log(JSON.stringify((await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true })).result));
  if (out === "-") process.exit(0); // evaluate only
  await new Promise((r) => setTimeout(r, +wait));
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log("saved", out);
  process.exit(0);
})();
