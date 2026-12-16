// Dev tool: loads a URL in a test frame inside Spotify and prints why it failed.
const url = process.argv[2] || "https://soundcloud.com/discover";
(async () => {
  const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const ws = new WebSocket(pages.find((p) => p.url.includes("xpui")).webSocketDebuggerUrl);
  let id = 0;
  const send = (method, params = {}) => ws.send(JSON.stringify({ id: ++id, method, params }));
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.method === "Network.requestWillBeSent") urls[m.params.requestId] = m.params.request.url;
    if (m.method === "Network.loadingFailed") console.log("FAILED", m.params.errorText, m.params.blockedReason || "", urls[m.params.requestId]?.slice(0, 120));
    if (m.method === "Network.responseReceived" && (m.params.type === "Document" || m.params.response.status >= 400)) console.log(m.params.type, m.params.response.url.slice(0, 120), m.params.response.status);
    if (m.method === "Runtime.exceptionThrown") console.log("EXCEPTION", m.params.exceptionDetails.exception?.description?.slice(0, 300) || m.params.exceptionDetails.text, m.params.exceptionDetails.url?.slice(0, 100));
    if (logReady && m.method === "Log.entryAdded" && m.params.entry.level === "error") console.log("LOG", m.params.entry.text.slice(0, 300));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") console.log("CONSOLE", JSON.stringify(m.params.args.map((a) => a.value ?? a.description)).slice(0, 300));
  };
  const urls = {};
  let logReady = false;
  await new Promise((r) => (ws.onopen = r));
  send("Network.enable");
  send("Runtime.enable");
  // Log.enable replays old entries; only show entries from now on.
  await new Promise((r) => setTimeout(r, 300));
  send("Log.enable");
  await new Promise((r) => setTimeout(r, 300));
  logReady = true;
  send("Runtime.evaluate", { expression: `(() => { document.getElementById('sc-test')?.remove(); const f = document.createElement('iframe'); f.id='sc-test'; f.allow='autoplay; encrypted-media; clipboard-write'; f.src=${JSON.stringify(url)}; f.style.cssText='position:fixed;inset:60px 40px 100px 300px;width:calc(100% - 340px);height:calc(100% - 160px);z-index:99999;border:3px solid #f50;background:#fff'; document.body.appendChild(f); })()` });
  setTimeout(() => process.exit(0), 12000);
})();
