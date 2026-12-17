// Dev tool: runs JS inside the SoundCloud frame in Spotify. Usage: node sc.js "<js>" [frame-url-regex]
(async () => {
  const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const ws = new WebSocket(pages.find((p) => p.url.includes("xpui")).webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const frames = [];
  const send = (method, params = {}, sessionId) =>
    new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === "Target.attachedToTarget") frames.push(m.params);
  };
  await new Promise((r) => (ws.onopen = r));
  const urlRe = new RegExp(process.argv[3] || "^https://soundcloud\\.com");
  const isSc = (u) => urlRe.test(u);
  let expression = process.argv[2];
  if (expression.startsWith("@")) expression = require("fs").readFileSync(expression.slice(1), "utf8");
  const opts = { expression, awaitPromise: true, returnByValue: true };

  // Out-of-process frame: evaluate in its own session.
  await send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await new Promise((r) => setTimeout(r, 300));
  const oopif = frames.find((f) => f.targetInfo.type === "iframe" && isSc(f.targetInfo.url));
  let res;
  if (oopif) res = await send("Runtime.evaluate", opts, oopif.sessionId);
  else {
    // Same-process frame: evaluate in that frame's own (main-world) context.
    const tree = (await send("Page.getFrameTree")).result.frameTree;
    const walk = (n) => [n, ...(n.childFrames || []).flatMap(walk)];
    const frame = walk(tree).find((n) => isSc(n.frame.url));
    if (!frame) { console.log("no SoundCloud frame open"); return ws.close(); }
    const contexts = [];
    const onCtx = ws.onmessage;
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === "Runtime.executionContextCreated") contexts.push(m.params.context); onCtx(e); };
    await send("Runtime.enable");
    const ctx = contexts.find((c) => c.auxData?.frameId === frame.frame.id && c.auxData?.isDefault);
    res = await send("Runtime.evaluate", { ...opts, contextId: ctx.id });
  }
  console.log(JSON.stringify(res.result?.result?.value ?? res.result?.exceptionDetails?.text ?? res));
  ws.close();
})();
