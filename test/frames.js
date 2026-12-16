// Dev tool: prints the frame tree of Spotify's page.
(async () => {
  const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const ws = new WebSocket(pages.find((p) => p.url.includes("xpui")).webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ id: 1, method: "Page.getFrameTree" }));
  const walk = (n, d) => {
    console.log(" ".repeat(d * 2) + n.frame.url.slice(0, 100), n.frame.unreachableUrl || "");
    (n.childFrames || []).forEach((c) => walk(c, d + 1));
  };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) { walk(m.result.frameTree, 0); ws.close(); } };
})();
