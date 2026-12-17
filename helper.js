// Lets soundcloud.com load inside Spotify (for the Spicetify "soundcloud" custom app).
// Works through Spotify's local debug port: removes SoundCloud's anti-embed header, fixes its cookies
// for the embedded frame, and restarts a freshly started Spotify once so it has the port.
// Runs hidden at login (HKCU Run key "SoundCloudInSpotify"). See README.md.
const PORT = 9222;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOG_FILE = require("path").join(__dirname, "helper.log");
const log = (...a) => require("fs").appendFileSync(LOG_FILE, [new Date().toISOString(), ...a].join(" ") + "\n");

// Inside Spotify, SoundCloud is a third-party frame: the browser drops its cookies unless they are
// marked SameSite=None; Secure (without them SoundCloud loops forever saving its theme, and can't log in).
const crossSiteCookie = (c) => c.replace(/;\s*samesite=[^;]*/gi, "").replace(/;\s*secure\b/gi, "") + "; SameSite=None; Secure";
const COOKIE_PATCH = `if (/(^|\\.)soundcloud\\.com$/.test(location.hostname) && window !== top) {
  const d = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
  const fix = ${crossSiteCookie.toString()};
  Object.defineProperty(Document.prototype, "cookie", {
    configurable: true, enumerable: true,
    get() { return d.get.call(this); },
    set(v) { d.set.call(this, fix(String(v))); },
  });
}`;

// Tells the SoundCloud tab in Spotify that the full site can load.
const HELPER_MARK = `\nif (location.hostname === "xpui.app.spotify.com") window.__scHelper = true;`;

// Removes the headers that forbid framing; keeps the rest of the CSP intact.
function cleanHeaders(headers) {
  const out = [];
  for (const { name, value } of headers) {
    const n = name.toLowerCase();
    // Body is handed over already decoded, so the transfer headers no longer apply.
    if (["x-frame-options", "content-encoding", "content-length", "transfer-encoding"].includes(n)) continue;
    if (n === "content-security-policy") {
      const kept = value.split(";").filter((d) => !/^\s*frame-ancestors\b/i.test(d)).join(";").trim();
      if (kept) out.push({ name, value: kept });
      continue;
    }
    if (n === "set-cookie") { out.push({ name, value: crossSiteCookie(value) }); continue; }
    out.push({ name, value });
  }
  return out;
}

// Spotify look for SoundCloud, put straight into the HTML so the page never shows unstyled.
const LOOK = require("fs").readFileSync(require("path").join(__dirname, "spotify-look.css"), "utf8");
const addLook = (html) => html.replace(/<\/head>/i, (end) => `<style id="spotify-look">${LOOK}</style>${end}`);

// Fetches a page the way Spotify asked for it; returns Fetch.fulfillRequest params.
async function fetchPage(request, getCookies) {
  // Drop Accept-Encoding so Node picks encodings it can decode.
  const headers = Object.fromEntries(Object.entries(request.headers).filter(([k]) => k.toLowerCase() !== "accept-encoding"));
  const cookies = await getCookies(request.url);
  if (cookies.length) headers.Cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const res = await fetch(request.url, { method: request.method, headers, body: request.postData, redirect: "manual" });
  const list = [];
  res.headers.forEach((value, name) => name !== "set-cookie" && list.push({ name, value }));
  for (const c of res.headers.getSetCookie()) list.push({ name: "set-cookie", value: c });
  let buf = Buffer.from(await res.arrayBuffer());
  if (/text\/html/i.test(res.headers.get("content-type") || "")) buf = Buffer.from(addLook(buf.toString("utf8")));
  const body = buf.toString("base64");
  return { responseCode: res.status, responseHeaders: cleanHeaders(list), body };
}

async function browserWs() {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
  return (await res.json()).webSocketDebuggerUrl;
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const send = (method, params = {}, sessionId) =>
      new Promise((res, rej) => {
        const msgId = ++id;
        pending.set(msgId, { res, rej });
        ws.send(JSON.stringify({ id: msgId, method, params, sessionId }));
      });
    ws.onopen = () => resolve({ ws, send });
    ws.onerror = (e) => reject(e.error || new Error("websocket error"));
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? p.rej(new Error(msg.error.message)) : p.res(msg.result);
      } else if (msg.method) ws.dispatchEvent(Object.assign(new Event("cdp"), { msg }));
    };
  });
}

async function run() {
  const { ws, send } = await connect(await browserWs());
  const patterns = [{ urlPattern: "*soundcloud.com*", resourceType: "Document", requestStage: "Request" }];
  // Interception must be enabled per page/frame session, so attach to every target Spotify opens.
  const watch = (sessionId) =>
    Promise.all([
      send("Fetch.enable", { patterns }, sessionId),
      send("Page.enable", {}, sessionId)
        .then(() => send("Page.addScriptToEvaluateOnNewDocument", { source: COOKIE_PATCH + HELPER_MARK }, sessionId)),
      send("Runtime.evaluate", { expression: HELPER_MARK }, sessionId),
      // SoundCloud's service worker would serve its pages without passing through here.
      send("Network.enable", { maxTotalBufferSize: 0, maxResourceBufferSize: 0 }, sessionId)
        .then(() => send("Network.setBypassServiceWorker", { bypass: true }, sessionId)),
      send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, sessionId),
    ]).catch((e) => log("watch failed", sessionId, e.message)).finally(() => send("Runtime.runIfWaitingForDebugger", {}, sessionId).catch(() => {}));

  ws.addEventListener("cdp", ({ msg }) => {
    if (msg.method === "Target.attachedToTarget") {
      const { type, url } = msg.params.targetInfo;
      // Workers can't intercept requests; just let them start.
      if (type !== "page" && type !== "iframe") return void send("Runtime.runIfWaitingForDebugger", {}, msg.params.sessionId).catch(() => {});
      log("attached", type, url);
      return void watch(msg.params.sessionId);
    }
    // Re-mark after every load: on startup we can attach just before Spotify's page is replaced.
    if (msg.method === "Page.loadEventFired") return void send("Runtime.evaluate", { expression: HELPER_MARK }, msg.sessionId).catch(() => {});
    if (msg.method !== "Fetch.requestPaused") return;
    const p = msg.params;
    const s = msg.sessionId;
    // The URL pattern also matches e.g. evil.com/?q=soundcloud.com; only unblock real SoundCloud hosts.
    if (!/(^|\.)soundcloud\.com$/.test(new URL(p.request.url).hostname)) {
      return void send("Fetch.continueRequest", { requestId: p.requestId }, s).catch(() => {});
    }
    // Editing the response in place is ignored for frames in Spotify's browser, so fetch
    // the page ourselves (with Spotify's SoundCloud cookies) and hand back a clean copy.
    fetchPage(p.request, (url) => send("Network.getCookies", { urls: [url] }, s).then((r) => r.cookies))
      .then((res) => {
        log("unblocked", p.request.url, res.responseCode);
        return send("Fetch.fulfillRequest", { requestId: p.requestId, ...res }, s);
      })
      .catch((e) => {
        log("unblock failed", p.request.url, e.message);
        send("Fetch.continueRequest", { requestId: p.requestId }, s).catch(() => {});
      });
  });
  await send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  for (const t of (await send("Target.getTargets")).targetInfos) {
    if (t.type === "page" && !t.attached) await send("Target.attachToTarget", { targetId: t.targetId, flatten: true }).catch(() => {});
  }
  log("connected to Spotify, SoundCloud embedding enabled");
  await new Promise((r) => (ws.onclose = r));
  log("Spotify closed");
}

// Spotify started from a shortcut, its own autostart, an update or Spicetify has no debug port.
// If it started within the last minute, restart it once with the port (same arguments, e.g. --minimized).
// Older instances are left alone so playing music is never interrupted.
const { execFileSync, spawn } = require("child_process");
const FRESH_SECONDS = 60;

// Process ids of all Spotify processes ("" if none); a change means Spotify (re)started.
const spotifyPids = () =>
  [...execFileSync("tasklist", ["/FI", "IMAGENAME eq Spotify.exe", "/NH", "/FO", "CSV"], { windowsHide: true })
    .toString().matchAll(/^"Spotify\.exe","(\d+)"/gim)].map((m) => m[1]).sort().join(",");

function spotifyMainProcess() {
  const ps = `$p = Get-CimInstance Win32_Process -Filter "name='Spotify.exe'" | ? { $_.CommandLine -notmatch '--type=' } | select -First 1
if ($p) { [int]((Get-Date) - $p.CreationDate).TotalSeconds; $p.ExecutablePath; $p.CommandLine }`;
  const [age, exe, cmd] = execFileSync("powershell", ["-NoProfile", "-Command", ps], { windowsHide: true }).toString().trim().split(/\r?\n/);
  return exe ? { age: +age, exe, args: argsOf(cmd) } : null;
}

// Arguments after the exe path in a Windows command line (Spotify's own flags have no spaces).
const argsOf = (cmd) => cmd.replace(/^\s*("[^"]*"|\S+)\s*/, "").split(/\s+/).filter(Boolean);

function restartWithPort(p) {
  log(`Spotify started ${p.age}s ago without the debug port; restarting it with the port`);
  execFileSync("taskkill", ["/IM", "Spotify.exe", "/F"], { windowsHide: true, stdio: "ignore" });
  spawn(p.exe, [...p.args, `--remote-debugging-port=${PORT}`], { detached: true, stdio: "ignore" }).unref();
}

if (require.main === module) {
  // Only one helper at a time: holding this local port is the lock.
  require("net").createServer().once("error", () => process.exit(0)).listen(9223, "127.0.0.1", () => {
    require("fs").writeFileSync(LOG_FILE, ""); // fresh log each start
    main();
  });
}

async function main() {
  let seen = ""; // Spotify processes already checked
  for (;;) {
    try {
      await run();
    } catch {
      try {
        const pids = spotifyPids();
        if (pids && pids !== seen) {
          seen = pids;
          await sleep(2000); // the port may just be slow to open
          const portOpen = await fetch(`http://127.0.0.1:${PORT}/json/version`).then(() => true, () => false);
          const p = portOpen ? null : spotifyMainProcess();
          if (p && p.age < FRESH_SECONDS && !p.args.some((a) => a.startsWith("--remote-debugging-port"))) restartWithPort(p);
        }
      } catch (e) { log("check failed", e.message); }
    }
    await sleep(3000);
  }
}

module.exports = { cleanHeaders, crossSiteCookie, argsOf, addLook };
