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

// Spotify blocks popups, which SoundCloud's Google/Apple/Facebook sign-in needs. When SoundCloud's
// popup is blocked, ask the helper (binding __scLogin) to run the sign-in in a real browser window.
const POPUP_PATCH = `\nif (/(^|\\.)soundcloud\\.com$/.test(location.hostname) && window !== top) {
  const open = window.open;
  window.open = function (...a) {
    const w = open.apply(this, a);
    if (!w && typeof __scLogin === "function") __scLogin("");
    return w;
  };
}`;

// Sends play/pause clicks in SoundCloud frames to the invisible player (binding __scPlay).
const PLAY_INTERCEPT = "\n" + require("fs").readFileSync(require("path").join(__dirname, "play-intercept.js"), "utf8");

const SC_BAR = ["sc-bar.js", "sc-search.js", "sc-panel.js", "sc-big.js"].map((f) => require("fs").readFileSync(require("path").join(__dirname, f), "utf8")).join("\n;\n");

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
    // A closed browser never answers: fail what's still waiting instead of hanging forever.
    ws.addEventListener("close", () => { for (const p of pending.values()) p.rej(new Error("connection closed")); pending.clear(); });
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

let xpuiSession = null; // Spotify's main page, while connected
let tellNow = async () => {}; // pushes the player's state to Spotify's page now (also every 0.5 s)
let inSpotifyPage = () => {}; // runs JS in it

async function run() {
  const { ws, send } = await connect(await browserWs());
  const patterns = [{ urlPattern: "*soundcloud.com*", resourceType: "Document", requestStage: "Request" }];
  // Interception must be enabled per page/frame session, so attach to every target Spotify opens.
  const watch = (sessionId) =>
    Promise.all([
      send("Fetch.enable", { patterns }, sessionId),
      send("Page.enable", {}, sessionId)
        .then(() => send("Page.addScriptToEvaluateOnNewDocument", { source: COOKIE_PATCH + POPUP_PATCH + PLAY_INTERCEPT + HELPER_MARK }, sessionId)),
      // Without Runtime.enable the bindings only reach frames that already exist.
      send("Runtime.enable", {}, sessionId).then(() => Promise.all(["__scLogin", "__scPlay", "__scPlayer", "__scSearch"].map((name) => send("Runtime.addBinding", { name }, sessionId)))),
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
      const sessionId = msg.params.sessionId;
      watch(sessionId);
      if (type === "page" && url.startsWith("https://xpui.app.spotify.com")) {
        xpuiSession = sessionId;
        // One player bar for Spotify and SoundCloud (sc-bar.js): now, and after every reload of Spotify's page.
        send("Page.addScriptToEvaluateOnNewDocument", { source: SC_BAR }, sessionId).catch(() => {});
        send("Runtime.evaluate", { expression: SC_BAR }, sessionId).catch(() => {});
      }
      return;
    }
    // Re-mark after every load: on startup we can attach just before Spotify's page is replaced.
    if (msg.method === "Page.loadEventFired") return void send("Runtime.evaluate", { expression: HELPER_MARK }, msg.sessionId).catch(() => {});
    if (msg.method === "Runtime.bindingCalled" && msg.params.name === "__scLogin") return void browserLogin();
    if (msg.method === "Runtime.bindingCalled" && msg.params.name === "__scPlay") return void onPlayClick(msg.params.payload);
    if (msg.method === "Runtime.bindingCalled" && msg.params.name === "__scPlayer") return void onPlayerCommand(msg.params.payload);
    if (msg.method === "Runtime.bindingCalled" && msg.params.name === "__scSearch") return void onSearch(msg.params.payload);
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
  startEngine();
  inSpotifyPage = (expression) => xpuiSession && send("Runtime.evaluate", { expression }, xpuiSession).catch(() => {});
  // Tell Spotify's page what the invisible player is doing (the player bar, sc-bar.js, shows it).
  let telling = false;
  tellNow = async () => {
    if (!engine || !xpuiSession || telling) return;
    telling = true;
    const s = await playerState().catch(() => null);
    telling = false;
    if (s) inSpotifyPage(`window.__scPlayerState = ${JSON.stringify(s)}; window.dispatchEvent(new Event("sc-player"))`);
  };
  const tell = setInterval(tellNow, 500);
  await new Promise((r) => (ws.onclose = r));
  clearInterval(tell);
  xpuiSession = null;
  inSpotifyPage = () => {};
  log("Spotify closed");
  engineWanted = false;
  await stopEngine();
}

// Social sign-in in a small Edge window (its own profile, so it doesn't touch your normal Edge).
// Once SoundCloud's login cookie appears there, copy SoundCloud's cookies into Spotify and reload the tab.
const fs = require("fs");
const path = require("path");
const LOGIN_PORT = 9224;
const LOGIN_PROFILE = path.join(process.env.LOCALAPPDATA || __dirname, "spotify-soundcloud", "login-browser");
const isScCookie = (c) => /(^|\.)soundcloud\.com$/.test(c.domain.replace(/^\./, ""));
// datadome is SoundCloud's bot check, tied to the browser that got it; Spotify keeps its own.
const toSpotifyCookie = (c) => ({
  name: c.name, value: c.value, domain: c.domain, path: c.path, httpOnly: c.httpOnly,
  secure: true, sameSite: "None", ...(c.expires > 0 && { expires: c.expires }),
});
let loginRunning = false;

// Runs one step in Spotify's page over a fresh connection: Spotify may have restarted since the sign-in began.
async function inSpotify(step) {
  const { ws, send } = await connect(await browserWs());
  try {
    const page = (await send("Target.getTargets")).targetInfos.find((t) => t.type === "page" && t.url.includes("xpui"));
    if (!page) throw new Error("Spotify page not found");
    const { sessionId } = await send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
    return await Promise.race([step((m, p) => send(m, p, sessionId)), sleep(10000).then(() => { throw new Error("Spotify did not answer"); })]);
  } finally {
    ws.close();
  }
}
const notify = (text) => inSpotify((send) => send("Runtime.evaluate", { expression: `Spicetify.showNotification(${JSON.stringify(text)})` }))
  .catch((e) => log("notify failed", e.message));

async function browserLogin() {
  if (loginRunning) return;
  loginRunning = true;
  log("SoundCloud popup blocked; opening sign-in in Edge");
  notify("SoundCloud sign-in opens in a separate window");
  let edge, cdp;
  try {
    // The player uses the same profile, and one profile can't be open twice.
    await stopEngine();
    edge = spawn(edgeExe(), [`--user-data-dir=${LOGIN_PROFILE}`, `--remote-debugging-port=${LOGIN_PORT}`, ...EDGE_QUIET,
      "--window-size=520,780", "--app=https://soundcloud.com/signin"], { stdio: "ignore" });
    cdp = await edgeCdp(LOGIN_PORT);
    // Started from a background program, Windows may open the window behind Spotify: ask for the front.
    spawn("powershell.exe", ["-NoProfile", "-Command", `(New-Object -ComObject WScript.Shell).AppActivate(${edge.pid})`], { stdio: "ignore" });
    // When Edge exits, the socket isn't always reported closed: never wait on it for long.
    const ask = (method) => Promise.race([cdp.send(method), sleep(5000).then(() => null)]).catch(() => null);
    let cookies = [];
    // Until signed in, the window is closed, or 10 minutes pass.
    for (const end = Date.now() + 10 * 60e3; Date.now() < end; await sleep(1500)) {
      const targets = await ask("Target.getTargets");
      if (!targets?.targetInfos.some((t) => t.type === "page" && /^https?:/.test(t.url))) break;
      const got = await ask("Storage.getCookies");
      if (!got) break;
      cookies = got.cookies.filter(isScCookie);
      if (cookies.some((c) => c.name === "oauth_token")) break;
    }
    if (!cookies.some((c) => c.name === "oauth_token")) return log("sign-in window closed without signing in");
    cookies = cookies.filter((c) => c.name !== "datadome");
    await inSpotify(async (send) => {
      await send("Network.setCookies", { cookies: cookies.map(toSpotifyCookie) });
      await send("Runtime.evaluate", { expression: `document.getElementById("sc-frame")?.setAttribute("src", "https://soundcloud.com/discover")` });
    });
    log("signed in to SoundCloud via Edge; copied", cookies.length, "cookies to Spotify");
    notify("Signed in to SoundCloud");
  } catch (e) {
    log("Edge sign-in failed", e.message);
  } finally {
    if (cdp) await Promise.race([cdp.send("Browser.close").catch(() => {}), sleep(2000)]);
    cdp?.ws.close();
    edge?.kill();
    loginRunning = false;
    if (engineWanted) startEngine();
  }
}

function edgeExe() {
  const exe = [process.env["ProgramFiles(x86)"], process.env.ProgramFiles].filter(Boolean)
    .map((d) => path.join(d, "Microsoft", "Edge", "Application", "msedge.exe")).find((p) => fs.existsSync(p));
  if (!exe) throw new Error("Microsoft Edge not found");
  return exe;
}
// No first-run pages, and no Edge sync / Windows-account sign-in dialog in this profile.
const EDGE_QUIET = ["--no-first-run", "--no-default-browser-check", "--disable-sync", "--disable-features=msImplicitSignin"];
// Connects to an Edge debug port once it is open (up to 15 s).
async function edgeCdp(port) {
  for (let i = 0; i < 30; i++) {
    const v = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => null);
    if (v) return connect(v.webSocketDebuggerUrl);
    await sleep(500);
  }
  throw new Error(`Edge did not open debug port ${port}`);
}

// --- Player --------------------------------------------------------------------------------------
// Spotify's browser can't decode AAC, which most SoundCloud tracks (and all protected ones) use.
// So the sound comes from an invisible (headless) Edge that the helper controls. It uses the
// sign-in profile, so it is signed in to the same SoundCloud account.
const ENGINE_PORT = 9225;
let engine = null; // { cdp, send } while running
let engineWanted = false; // true while Spotify is connected
let engineStarting = null;

function startEngine() {
  engineWanted = true;
  if (engine || loginRunning) return Promise.resolve(engine);
  return (engineStarting ??= (async () => {
    try {
      // A player left over from an earlier helper is reused instead of starting a second one.
      const running = await fetch(`http://127.0.0.1:${ENGINE_PORT}/json/version`).then(() => true, () => false);
      if (!running) spawn(edgeExe(), ["--headless=new", `--user-data-dir=${LOGIN_PROFILE}`, `--remote-debugging-port=${ENGINE_PORT}`,
        // detached: its own console, so restarting the helper doesn't end the player (and the music) with it.
        ...EDGE_QUIET, "--autoplay-policy=no-user-gesture-required", "about:blank"], { stdio: "ignore", detached: true, windowsHide: true }).unref();
      const cdp = await edgeCdp(ENGINE_PORT);
      const page = (await cdp.send("Target.getTargets")).targetInfos.find((t) => t.type === "page");
      const { sessionId } = await cdp.send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
      const send = (method, params) => Promise.race([cdp.send(method, params, sessionId), sleep(15000).then(() => { throw new Error(method + " timed out"); })]);
      await send("Page.enable");
      await send("Runtime.enable");
      await send("Page.addScriptToEvaluateOnNewDocument", { source: MEDIA_HOOK });
      if (!page.url.startsWith("https://soundcloud.com")) await send("Page.navigate", { url: "https://soundcloud.com/discover" });
      engine = { cdp, send };
      cdp.ws.addEventListener("close", () => { if (engine?.cdp === cdp) engine = null; });
      log(running ? "player reconnected" : "player started");
      return engine;
    } catch (e) {
      log("player failed to start", e.message);
      return null;
    } finally {
      engineStarting = null;
    }
  })());
}

// SoundCloud's audio elements aren't always in the page; remember every one that plays.
// The volume chosen in Spotify's mini player is applied to every track SoundCloud starts.
const MEDIA_HOOK = `window.__media = [];
const __play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () {
  if (!__media.includes(this)) __media.push(this);
  if (typeof window.__vol === "number") this.volume = window.__vol;
  return __play.apply(this, arguments);
};`;

// Clicks the big play button of the track page at \`path\` (newer track pages put it in an inner frame).
const clickHeroPlay = (path) => `(() => {
  if (location.pathname !== ${JSON.stringify(path)}) return false;
  document.querySelector("#onetrust-reject-all-handler")?.click();
  // Newer pages render in a visible inner frame: only press there once it shows this page, not still the previous one.
  const inner = document.querySelector("iframe.webiIframe:not(.sc-hidden)")?.contentDocument;
  if (inner && inner.location.pathname !== "/n" + ${JSON.stringify(path)}) return false;
  const docs = [inner, document].filter(Boolean);
  for (const d of docs) {
    const b = [...d.querySelectorAll("button, a")].find((b) =>
      /^(play|pause|abspielen|pausieren)$/i.test(b.getAttribute("aria-label") || b.title || "") && b.getBoundingClientRect().width >= 40);
    // Its label can be stale (it may say pause while another track plays), so the caller checks what really plays.
    if (b) { b.click(); return true; }
  }
  return false;
})()`;

// What the player is doing, read from SoundCloud's own player bar and the playing audio element.
const PLAYER_STATE = `(() => {
  const media = window.__media || [];
  const m = media.filter((x) => !x.paused).pop() || media[media.length - 1];
  const link = document.querySelector(".playbackSoundBadge__titleLink");
  const art = document.querySelector(".playbackSoundBadge span.sc-artwork, .playbackSoundBadge .image__full");
  const secs = (sel) => (document.querySelector(sel + " span[aria-hidden]")?.textContent || "").split(":").reduce((a, b) => a * 60 + +b, 0);
  return {
    title: link?.title || "", url: link ? new URL(link.getAttribute("href"), location.origin).href : "",
    artist: document.querySelector(".playbackSoundBadge__lightLink")?.title || "",
    artwork: (art && getComputedStyle(art).backgroundImage.match(/url\\("?(.*?)"?\\)/)?.[1]) || "",
    playing: !!document.querySelector(".playControls__play.playing"),
    shuffle: !!document.querySelector(".shuffleControl.m-shuffling"),
    repeat: document.querySelector(".repeatControl.m-one") ? "one" : document.querySelector(".repeatControl.m-all") ? "all" : "none",
    liked: !!document.querySelector(".playbackSoundBadge__like.sc-button-selected"),
    position: m ? m.currentTime : secs(".playbackTimeline__timePassed"),
    duration: m && isFinite(m.duration) ? m.duration : secs(".playbackTimeline__duration"),
  };
})()`;

const inEngine = async (expression) => {
  const e = engine ?? (await startEngine());
  if (!e) throw new Error("player not running");
  const r = await e.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

// Plays one track from its soundcloud.com link.
// Shows a page in the player. Inside SoundCloud's running app its own router does it (much faster than loading
// the whole site again); if that doesn't show within 4 s, a normal load. (The title alone is no sign: while
// music plays it names the playing track.)
async function openInEngine(url) {
  const { pathname, search } = new URL(url);
  const routed = await inEngine(`(async () => {
    if (!/(^|\\.)soundcloud\\.com$/.test(location.hostname) || document.readyState !== "complete") return false;
    const before = document.title;
    const visibleInner = () => document.querySelector("iframe.webiIframe:not(.sc-hidden)")?.contentWindow;
    const hadInner = !!visibleInner();
    history.pushState(null, "", ${JSON.stringify(pathname + search)});
    dispatchEvent(new PopStateEvent("popstate", { state: null }));
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const inner = visibleInner();
      // Newer page: its frame shows it. Older page (e.g. playlists): the frame was hidden, or the title changed.
      if (inner ? inner.location.pathname === "/n" + ${JSON.stringify(pathname)} : hadInner || document.title !== before) return true;
    }
    return false;
  })()`).catch(() => false);
  if (!routed) await inEngine(`location.href = ${JSON.stringify(url)}`);
}

// Is this track, or a track from this playlist (its link carries the playlist), playing?
const isPlaying = (s, pathname) => !!s?.playing && !!s.url &&
  (new URL(s.url).pathname === pathname || (pathname.includes("/sets/") && decodeURIComponent(s.url).includes(pathname.split("/").pop())));
async function playerPlayTrack(url) {
  const { pathname } = new URL(url);
  // Already on that page: navigating again would only reload it, so just press play.
  const start = Date.now();
  if ((await inEngine("location.pathname")) !== pathname) await openInEngine(url);
  const shown = Date.now() - start;
  let clicked = 0;
  const presses = [];
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    if (isPlaying(await playerState().catch(() => null), pathname)) {
      return log("player: playing", url, `(page ${shown}ms, pressed at ${presses.join("/") || "-"}ms, playing at ${Date.now() - start}ms)`);
    }
    // The page's big play button; again if 2 s later it still isn't playing (the first press can hit a stale pause).
    if (Date.now() - clicked > 2000 && (await inEngine(clickHeroPlay(pathname)).catch(() => false))) {
      clicked = Date.now();
      presses.push(clicked - start);
    }
  }
  throw new Error(clicked ? "did not start playing: " + url : "play button not found on " + url);
}
const playerState = () => inEngine(PLAYER_STATE);
const playerToggle = () => inEngine(`document.querySelector(".playControls__play")?.click()`);

// Asks SoundCloud's API (the one soundcloud.com uses) from the signed-in player: the login never leaves it.
async function scApi(path, params = {}) {
  const res = await inEngine(`(async () => {
    // The web app's id, as its own requests use it (it can change; the known one is the fallback).
    const fromPage = performance.getEntriesByType("resource").map((e) => e.name)
      .find((n) => n.startsWith("https://api-v2.soundcloud.com/") && n.includes("client_id="));
    const clientId = (fromPage && new URL(fromPage).searchParams.get("client_id")) || "QhVEWrrJKvW4uSU5u5EoI0FTXYUGzy5k";
    const token = document.cookie.match(/(?:^|; )oauth_token=([^;]+)/)?.[1];
    const url = "https://api-v2.soundcloud.com" + ${JSON.stringify(path)} + "?" + new URLSearchParams({ ...${JSON.stringify(params)}, client_id: clientId });
    const r = await fetch(url, { headers: token ? { Authorization: "OAuth " + token } : {} });
    return r.ok ? { json: await r.json() } : { error: r.status };
  })()`);
  if (res.error) throw new Error(`SoundCloud ${path} failed: HTTP ${res.error}`);
  return res.json;
}
const trackOf = (t) => ({
  title: t.title, artist: t.publisher_metadata?.artist || t.user?.username || "", url: t.permalink_url,
  artwork: t.artwork_url || t.user?.avatar_url || "", duration: Math.round((t.full_duration || t.duration || 0) / 1000),
  preview: t.policy === "SNIP", // only a 30 s preview without SoundCloud Go+
});

// Searches SoundCloud for tracks, as soundcloud.com does.
async function scSearch(q, limit = 20) {
  const { collection = [] } = await scApi("/search/tracks", { q, limit });
  return collection.map(trackOf).filter((t) => isItemUrl(t.url));
}

// Everything the Now Playing panel shows for a track: details, its uploader, related tracks.
async function scInfo(url) {
  const t = await scApi("/resolve", { url: url.split("?")[0] });
  if (t.kind !== "track") throw new Error("not a track: " + t.kind);
  const [u, rel, com] = await Promise.all([
    scApi(`/users/${t.user.id}`).catch(() => t.user),
    scApi(`/tracks/${t.id}/related`, { limit: 10 }).catch(() => ({ collection: [] })),
    scApi(`/tracks/${t.id}/comments`, { threaded: 0, filter_replies: 1, limit: 200, offset: 0 }).catch(() => ({ collection: [] })),
  ]);
  const big = (img) => (img || "").replace("-large.", "-t500x500.");
  // The waveform as SoundCloud draws it: 1800 heights, averaged down to 300 values 0..1 for the big view.
  const wave = !/^https:\/\/wave\.sndcdn\.com\//.test(t.waveform_url || "") ? [] : await inEngine(`fetch(${JSON.stringify(String(t.waveform_url || ""))}).then((r) => r.json()).then((w) => {
    const s = w.samples || [], n = 300, out = [];
    for (let i = 0; i < n; i++) { const part = s.slice(Math.floor(i * s.length / n), Math.floor((i + 1) * s.length / n)); out.push(part.length ? part.reduce((a, b) => a + b, 0) / part.length / (w.height || 140) : 0); }
    return s.length ? out.map((v) => Math.round(v * 1000) / 1000) : [];
  }).catch(() => [])`).catch(() => []);
  return {
    ...trackOf(t), artwork: big(t.artwork_url || u.avatar_url),
    plays: t.playback_count ?? null, likes: t.likes_count ?? null, reposts: t.reposts_count ?? null, comments: t.comment_count ?? null,
    waveform: wave,
    // Timed comments, as SoundCloud shows them on the waveform.
    comments: (com.collection || []).filter((c) => typeof c.timestamp === "number" && c.body)
      .map((c) => ({ at: c.timestamp / 1000, body: String(c.body).slice(0, 300), user: c.user?.username || "", avatar: c.user?.avatar_url || "" }))
      .sort((a, b) => a.at - b.at),
    genre: t.genre || "", created: t.release_date || t.display_date || t.created_at || "",
    user: { name: u.username || "", url: u.permalink_url || "", avatar: big(u.avatar_url), followers: u.followers_count ?? null,
      description: (u.description || "").slice(0, 600), city: u.city || "", verified: !!u.verified },
    related: (rel.collection || []).map(trackOf).filter((r) => isItemUrl(r.url)),
  };
}

// Spotify's page asks (sc-search.js, sc-panel.js): {id, q, limit} searches, {id, info: url} gets a track's details.
async function onSearch(payload) {
  let id, q, limit, info;
  try { ({ id, q, limit = 20, info } = JSON.parse(payload)); } catch {}
  const reply = (res) => inSpotifyPage(`window.__scSearchDone?.(${id}, ${JSON.stringify(res)})`);
  if (Number.isInteger(id) && typeof info === "string" && isItemUrl(info))
    return reply(await scInfo(info).then((track) => ({ track }), (e) => (log("track info failed", e.message), { error: true })));
  if (!Number.isInteger(id) || typeof q !== "string" || !q.trim() || q.length > 200 || !(Number.isInteger(limit) && limit >= 1 && limit <= 20))
    return log("search ignored:", String(payload).slice(0, 120));
  reply(await scSearch(q, limit).then((tracks) => ({ tracks }), (e) => (log("search failed", e.message), { error: true })));
}

// Commands from the mini player in Spotify's SoundCloud tab (binding __scPlayer).
const PLAYER_COMMANDS = {
  toggle: () => `document.querySelector(".playControls__play")?.click()`,
  pause: () => `document.querySelector(".playControls__play.playing")?.click()`,
  next: () => `document.querySelector(".skipControl__next")?.click()`,
  prev: () => `document.querySelector(".skipControl__previous")?.click()`,
  shuffle: () => `document.querySelector(".shuffleControl")?.click()`,
  repeat: () => `document.querySelector(".repeatControl")?.click()`,
  like: () => `document.querySelector(".playbackSoundBadge__like")?.click()`,
  // SoundCloud keeps its own idea of the position, so seek through its progress bar, not the audio element.
  seek: (f) => `(() => {
    const w = document.querySelector(".playbackTimeline__progressWrapper");
    if (!w) return false;
    const r = w.getBoundingClientRect(), x = r.left + r.width * ${f}, y = r.top + r.height / 2;
    for (const type of ["mousedown", "mouseup", "click"]) w.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 }));
    return true;
  })()`,
  volume: (v) => `window.__vol = ${v}; (window.__media || []).forEach((m) => (m.volume = ${v}))`,
};
// The binding is callable from any page in Spotify: accept only known commands and numbers in 0..1.
function onPlayerCommand(payload) {
  let cmd, value;
  try { ({ cmd, value } = JSON.parse(payload)); } catch {}
  const needsValue = cmd === "seek" || cmd === "volume";
  if (!Object.hasOwn(PLAYER_COMMANDS, cmd) || (needsValue && !(typeof value === "number" && value >= 0 && value <= 1))) {
    return log("player command ignored:", String(payload).slice(0, 80));
  }
  const queued = Date.now();
  clicks = clicks.then(() => inEngine(PLAYER_COMMANDS[cmd](value)))
    // Show the result at once, not at the next regular update (a click on SoundCloud's button takes effect quickly).
    .then(() => new Promise((r) => setTimeout(r, 120))).then(() => tellNow())
    .then(() => Date.now() - queued > 2000 && log("player command slow", cmd, Date.now() - queued + "ms"))
    .catch((e) => log("player command failed", cmd, e.message));
}

// Any page in Spotify can call the binding: only real SoundCloud track/playlist links get played.
const isItemUrl = (u) => typeof u === "string" && /^https:\/\/soundcloud\.com\/[^/?#]+\/[^/?#]+(\/[^/?#]+)?$/.test(u);
let lastItem = "";
let clicks = Promise.resolve();
// A play button in Spotify's SoundCloud tab was clicked: the same item again pauses/resumes, another one plays.
function onPlayClick(payload) {
  clicks = clicks.then(async () => {
    let url, seek;
    try { ({ url, seek } = JSON.parse(payload)); } catch {}
    const badSeek = seek !== undefined && !(typeof seek === "number" && seek >= 0 && seek <= 1);
    if (!isItemUrl(url) || badSeek) return log("play click ignored:", String(payload).slice(0, 120));
    try {
      const now = await playerState();
      // A click on a track's waveform: jump there; if another track plays, start this one there.
      if (seek !== undefined) {
        const same = !!now.url && new URL(now.url).pathname === new URL(url).pathname;
        if (!same) {
          lastItem = url;
          inSpotifyPage(`window.__scStarting?.(${JSON.stringify(url)})`);
          await playerPlayTrack(url);
        } else if (!now.playing) {
          inSpotifyPage("window.__scStarting?.()");
          await playerToggle();
        }
        return void (await inEngine(PLAYER_COMMANDS.seek(seek)));
      }
      if (url === lastItem && now.title) {
        if (!now.playing) inSpotifyPage("window.__scStarting?.()");
        return void (await playerToggle());
      }
      lastItem = url;
      inSpotifyPage(`window.__scStarting?.(${JSON.stringify(url)})`); // Spotify pauses now, not when the sound starts
      await playerPlayTrack(url);
    } catch (e) {
      log("play failed", url, e.message);
    }
  });
}

async function stopEngine() {
  await engineStarting;
  const e = engine;
  engine = null;
  // Close by port too: a player can be running without this helper knowing it (left over).
  const portOpen = () => fetch(`http://127.0.0.1:${ENGINE_PORT}/json/version`).then(() => true, () => false);
  const cdp = e?.cdp ?? ((await portOpen()) ? await edgeCdp(ENGINE_PORT).catch(() => null) : null);
  if (!cdp) return;
  await Promise.race([cdp.send("Browser.close").catch(() => {}), sleep(3000)]);
  cdp.ws.close();
  // Wait until the profile is free again (the browser has really exited).
  for (let i = 0; i < 20 && (await portOpen()); i++) await sleep(250);
  await sleep(500);
  log("player stopped");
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
    // Windows mixer: the invisible player follows Spotify's level (volume-sync.ps1 exits with the helper).
    const sync = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", require("path").join(__dirname, "volume-sync.ps1"),
      "-HelperPid", String(process.pid)], { windowsHide: true });
    sync.stdout.on("data", (d) => String(d).trim() && log(String(d).trim()));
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

module.exports = { cleanHeaders, crossSiteCookie, argsOf, addLook, isScCookie, toSpotifyCookie, browserLogin,
  startEngine, playerPlayTrack, playerState, playerToggle, isItemUrl, inEngine, isPlaying, scSearch, scInfo };
