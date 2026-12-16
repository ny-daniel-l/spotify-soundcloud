// Dev tool: reloads the test frame with an error catcher inside it, then prints what SoundCloud reported.
const url = process.argv[2] || "https://soundcloud.com/discover";
const catcher = `if (location.hostname === "soundcloud.com") {
  window.__errs = ["catcher on"];
  const put = (s) => window.__errs.push(String(s).slice(0, 300));
  addEventListener("error", (e) => put("ERR " + (e.error?.stack || e.message) + " @" + (e.filename || e.target?.src || "")), true);
  addEventListener("unhandledrejection", (e) => put("REJ " + (e.reason?.stack || e.reason)));
  const ce = console.error; console.error = (...a) => { put("CON " + a.map(String).join(" ")); ce(...a); };
  const cw = console.warn; console.warn = (...a) => { put("WARN " + a.map(String).join(" ")); cw(...a); };
}`;
(async () => {
  const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const ws = new WebSocket(pages.find((p) => p.url.includes("xpui")).webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  await send("Page.enable");
  const { result } = await send("Page.addScriptToEvaluateOnNewDocument", { source: catcher });
  await send("Runtime.evaluate", { expression: `(() => { document.getElementById('sc-test')?.remove(); const f = document.createElement('iframe'); f.id='sc-test'; f.allow='autoplay; encrypted-media; clipboard-write'; f.src=${JSON.stringify(url)}; f.style.cssText='position:fixed;inset:60px 40px 100px 300px;width:calc(100% - 340px);height:calc(100% - 160px);z-index:99999;border:3px solid #f50;background:#fff'; document.body.appendChild(f); })()` });
  await new Promise((r) => setTimeout(r, 12000));
  await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: result.identifier });
  ws.close();
})();
