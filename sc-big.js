// Injected by helper.js into Spotify's page: the big view, opened from the button at the top right of the SoundCloud
// Now Playing panel (sc-panel.js). It fills Spotify's window: blurred cover behind, big cover, title, and the track's
// waveform with the played part in orange (click to seek), plus the player controls. It stays open when Spotify
// takes over: then it shows Spotify's song with a progress bar and controls Spotify.
(() => {
  if (location.hostname !== "xpui.app.spotify.com") return;
  window.__scBigStop?.();
  const stops = [];
  window.__scBigStop = () => stops.forEach((f) => f());

  const icon = (name, size = 16) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="currentColor" aria-hidden="true">${window.Spicetify?.SVGIcons?.[name] || ""}</svg>`;
  const SC_LOGO = (size) => `<svg viewBox="0 0 24 16" width="${size * 1.5}" height="${size}" fill="#ff5500" aria-hidden="true">
    <path d="M19.4 6.3A6.2 6.2 0 0 0 8.2 3.9v11.6h11.2a4.6 4.6 0 0 0 0-9.2zM6.7 5.3h1v10.2h-1zm-2 1.7h1v8.5h-1zm-2 1.6h1v6.9h-1zM.7 10.2h1v5.3h-1z"/></svg>`;
  const SP_LOGO = (size) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="#1ed760" aria-hidden="true">${window.Spicetify?.SVGIcons?.spotify || ""}</svg>`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const num = (n) => (n == null ? "" : new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n));
  const time = (s) => (s >= 0 && isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");
  const path = (u) => { try { return new URL(u).pathname; } catch { return ""; } };
  const scCmd = (cmd, value) => window.__scPlayer?.(JSON.stringify({ cmd, value }));
  const P = () => window.Spicetify?.Player;

  const style = document.createElement("style");
  style.textContent = `
    #sc-big { position: fixed; inset: 0; z-index: 1000; background: #121212; color: #fff; overflow: hidden;
      display: grid; grid-template-rows: auto 1fr auto; font-family: inherit; }
    #sc-big .bg { position: absolute; inset: -80px; background-size: cover; background-position: center; filter: blur(70px) brightness(.4) saturate(1.3); z-index: 0; transition: background-image .6s; }
    #sc-big > :not(.bg) { position: relative; z-index: 1; }
    #sc-big .top { display: flex; align-items: center; gap: 10px; padding: 24px 32px 0; font-weight: 700; font-size: 14px; color: rgba(255,255,255,.8); }
    #sc-big .top { height: 24px; }
    #sc-big .ctrl .close { position: absolute; right: 48px; width: 40px; height: 40px; }
    #sc-big button { background: none; border: 0; color: rgba(255,255,255,.75); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 8px; border-radius: 50%; }
    #sc-big button:hover { color: #fff; transform: scale(1.06); }
    #sc-big button:focus-visible { outline: 2px solid #fff; }
    #sc-big .mid { display: flex; align-items: flex-end; gap: 40px; padding: 24px 48px; min-height: 0; }
    #sc-big .cover { height: min(52vh, 42vw); aspect-ratio: 1; border-radius: 8px; object-fit: cover; box-shadow: 0 16px 48px rgba(0,0,0,.6); background: #282828; flex: none; }
    #sc-big .info { min-width: 0; padding-bottom: 8px; }
    #sc-big .src { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 700; color: rgba(255,255,255,.8); margin-bottom: 12px; }
    #sc-big .title { font-size: clamp(32px, 5vw, 72px); font-weight: 900; line-height: 1.05; letter-spacing: -.02em; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
    #sc-big .artist { font-size: clamp(18px, 2vw, 28px); color: rgba(255,255,255,.75); margin-top: 12px; }
    #sc-big .stats { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
    #sc-big .stats span { background: rgba(255,255,255,.12); border-radius: 12px; padding: 4px 10px; font-size: 13px; display: inline-flex; gap: 4px; align-items: center; }
    #sc-big .bottom { padding: 0 48px 28px; }
    #sc-big .wave { position: relative; }
    #sc-big canvas { width: 100%; height: 130px; display: block; cursor: pointer; touch-action: none; }
    #sc-big canvas:focus-visible { outline: 2px solid rgba(255,255,255,.6); outline-offset: 4px; }
    #sc-big .coms { position: absolute; left: 0; right: 0; top: 91px; height: 20px; pointer-events: none; }
    #sc-big .coms img { position: absolute; top: 0; width: 20px; height: 20px; margin-left: -10px; border-radius: 2px; object-fit: cover;
      background: #333; pointer-events: auto; cursor: default; box-shadow: 0 1px 3px rgba(0,0,0,.5); }
    #sc-big .coms img:hover, #sc-big .coms img.on { outline: 2px solid #fff; z-index: 1; }
    #sc-big .hovert { position: absolute; top: 34px; transform: translateX(-50%); background: #ff5500; color: #fff; font-size: 12px;
      padding: 2px 6px; border-radius: 3px; pointer-events: none; font-variant-numeric: tabular-nums; }
    #sc-big .bubble { position: absolute; top: 116px; max-width: 360px; background: rgba(0,0,0,.75); backdrop-filter: blur(8px);
      color: #fff; font-size: 13px; padding: 6px 10px; border-radius: 4px; pointer-events: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #sc-big .bubble b { color: #ff7a33; margin-right: 6px; }
    #sc-big .times { display: flex; justify-content: space-between; font-size: 13px; color: rgba(255,255,255,.75); margin: 6px 0 10px; font-variant-numeric: tabular-nums; }
    #sc-big .ctrl { display: flex; align-items: center; justify-content: center; gap: 20px; }
    #sc-big .ctrl .play { background: #fff; color: #000; width: 64px; height: 64px; }
    #sc-big .ctrl .play:hover { color: #000; }
    #sc-big .ctrl .on { color: var(--sc-accent); }
    #sc-big .like { position: absolute; right: 100px; }
    #sc-big .ctrl .coms-btn { position: absolute; left: 44px; width: 40px; height: 40px; }
    #sc-big .ctrl .set-btn { position: absolute; left: 92px; width: 40px; height: 40px; }
    #sc-big .set-menu { position: absolute; left: 92px; bottom: 52px; background: #282828; border-radius: 6px; padding: 4px; min-width: 190px;
      box-shadow: 0 16px 24px rgba(0,0,0,.4); }
    #sc-big .set-h { font-size: 12px; font-weight: 700; color: #b3b3b3; padding: 8px 10px 4px; }
    #sc-big .set-menu button { display: flex; width: 100%; justify-content: space-between; align-items: baseline; border-radius: 3px; padding: 10px; color: #fff; font-size: 14px; }
    #sc-big .set-menu button:hover { background: #3e3e3e; transform: none; }
    #sc-big .set-menu button small { color: #b3b3b3; font-size: 12px; }
    #sc-big .set-menu button[aria-checked=true] span { color: #ff5500; }
    #sc-big .ctrl .coms-btn[aria-pressed=true] { color: #ff5500; }
    #sc-big .ctrl .coms-btn[aria-pressed=true]::after { content: ""; position: absolute; bottom: 2px; left: 50%; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: currentColor; }
    /* Spotify not focused: only cover, title and waveform stay; the controls fade away. */
    #sc-big .ctrl, #sc-big .times, #sc-big .hovert { transition: opacity .5s ease; }
    #sc-big.calm .ctrl, #sc-big.calm .times { opacity: 0; pointer-events: none; }
    #sc-big.calm .hovert { opacity: 0; }
    #sc-big.no-coms .coms, #sc-big.no-coms .bubble, #sc-big.src-spotify .coms-btn { display: none !important; }
    #sc-big .like.on { color: var(--sc-accent); }
    #sc-panel .big-btn { margin-left: auto; background: none; border: 0; color: #b3b3b3; cursor: pointer; padding: 8px; display: inline-flex; border-radius: 50%; }
    #sc-panel .big-btn:hover { color: #fff; background: #1f1f1f; }
  `;
  document.head.appendChild(style);
  stops.push(() => style.remove());

  let view = null, stateAt = 0, lastKey = "";
  const COMS_KEY = "soundcloud-tab:big-comments", showComs = () => localStorage.getItem(COMS_KEY) !== "off";
  // The setting for how often the waveform moves: smooth looks best, light saves a slow laptop's CPU.
  const SPEED_KEY = "soundcloud-tab:big-speed";
  const SPEEDS = { smooth: { fps: 60, label: "Smooth", note: "60 fps" }, normal: { fps: 30, label: "Normal", note: "30 fps" },
    light: { fps: 8, label: "Light", note: "saves CPU" } };
  const speed = () => SPEEDS[localStorage.getItem(SPEED_KEY)] ? localStorage.getItem(SPEED_KEY) : "smooth";
  const onState = () => { stateAt = Date.now(); };
  addEventListener("sc-player", onState);
  stops.push(() => removeEventListener("sc-player", onState));

  // Clicked but not yet confirmed by the player: shown as clicked for up to 3 s.
  let expected = {};
  const expect = (key, value) => { expected[key] = { value, until: performance.now() + 3000 }; };
  function now() {
    const n = rawNow();
    for (const [k, e] of Object.entries(expected)) {
      if (n[k] === e.value || performance.now() > e.until) delete expected[k];
      else n[k] = e.value;
    }
    return n;
  }
  // What plays now, from whichever source is active (sc-bar.js sets __scNow while SoundCloud is active).
  function rawNow() {
    if (window.__scNow) {
      const s = window.__scPlayerState || {}, t = window.__scTrackInfo;
      const info = t && path(t.url) === path(s.url) ? t : null;
      const pos = Math.min(s.duration || 0, (s.position || 0) + (s.playing ? (Date.now() - stateAt) / 1000 : 0));
      return { src: "soundcloud", title: window.__scNow.pending ? "Loading…" : s.title, artist: s.artist, url: s.url,
        cover: info?.artwork || (s.artwork || "").replace(/-t\d+x\d+\./, "-t500x500."), playing: !!s.playing,
        pos, dur: s.duration || 0, shuffle: !!s.shuffle, repeat: s.repeat || "none", liked: !!s.liked,
        wave: info?.waveform || [], comments: info?.comments || [], stats: info ? [["play", info.plays], ["heart", info.likes], ["repeat", info.reposts]] : [] };
    }
    const item = P()?.data?.item, m = item?.metadata || {};
    const st = window.Spicetify?.Platform?.PlayerAPI?._state || {};
    return { src: "spotify", title: item?.name || m.title || "", artist: (item?.artists || []).map((a) => a.name).join(", ") || m.artist_name || "",
      cover: m.image_xlarge_url || m.image_large_url || m.image_url || "", playing: st.isPaused === false,
      pos: (P()?.getProgress?.() || 0) / 1000, dur: (P()?.getDuration?.() || item?.duration?.milliseconds || 0) / 1000,
      shuffle: !!P()?.getShuffle?.(), repeat: ["none", "all", "one"][P()?.getRepeat?.() || 0], liked: !!P()?.getHeart?.(), wave: [], comments: [], stats: [] };
  }

  function open() {
    if (view) return;
    view = document.createElement("div");
    view.id = "sc-big";
    view.setAttribute("role", "dialog");
    view.setAttribute("aria-label", "Big view");
    view.innerHTML = `<div class="bg"></div>
      <div class="top"></div>
      <div class="mid"><img class="cover" alt=""><div class="info"><div class="src"></div><div class="title"></div><div class="artist"></div><div class="stats"></div></div></div>
      <div class="bottom"><div class="wave"><canvas aria-label="Seek" role="slider" tabindex="0"></canvas><div class="coms"></div><div class="hovert" hidden></div><div class="bubble" hidden></div></div><div class="times"><span class="t1"></span><span class="t2"></span></div>
        <div class="ctrl">
          <button class="coms-btn" aria-pressed="true" aria-label="Comments on the waveform"><svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3h11a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H8l-3 2.5v-2.5H2.5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M5 6.5h6M5 8.75h4"/></svg></button>
          <button class="set-btn" aria-label="Waveform settings" aria-haspopup="menu" title="Waveform speed"><svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M2.2 11.5a6 6 0 1 1 11.6 0"/><path d="M8 9.5l3-3.5"/><circle cx="8" cy="9.6" r=".9" fill="currentColor" stroke="none"/></svg></button>
          <div class="set-menu" role="menu" hidden aria-label="Waveform speed">
            <div class="set-h">Waveform speed</div>
            ${Object.entries(SPEEDS).map(([k, v]) => `<button role="menuitemradio" data-speed="${k}"><span>${v.label}</span><small>${v.note}</small></button>`).join("")}
          </div>
          <button class="shuffle" aria-label="Shuffle">${icon("shuffle", 20)}</button>
          <button class="prev" aria-label="Previous">${icon("skip-back", 24)}</button>
          <button class="play" aria-label="Play"></button>
          <button class="next" aria-label="Next">${icon("skip-forward", 24)}</button>
          <button class="repeat" aria-label="Repeat"></button>
          <button class="like" aria-label="Like"></button>
          <button class="close" aria-label="Close big view" title="Close (Esc)">${icon("minimize", 18)}</button>
        </div></div>`;
    const $ = (s) => view.querySelector(s);
    const act = (sc, sp) => () => (window.__scNow ? sc() : sp());
    $(".close").onclick = close;
    // The setting: comments on the waveform on or off (remembered).
    const paintComs = () => { view.classList.toggle("no-coms", !showComs()); $(".coms-btn").setAttribute("aria-pressed", String(showComs())); $(".coms-btn").title = (showComs() ? "Hide" : "Show") + " comments"; };
    $(".coms-btn").onclick = () => { localStorage.setItem(COMS_KEY, showComs() ? "off" : "on"); paintComs(); comKey = ""; placeComments(now()); };
    paintComs();
    const menu = $(".set-menu");
    const paintSpeed = () => menu.querySelectorAll("[data-speed]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.speed === speed())));
    $(".set-btn").onclick = () => { menu.hidden = !menu.hidden; paintSpeed(); };
    menu.onclick = (e) => { const b = e.target.closest("[data-speed]"); if (b) { localStorage.setItem(SPEED_KEY, b.dataset.speed); paintSpeed(); menu.hidden = true; } };
    view.addEventListener("pointerdown", (e) => { if (!e.target.closest(".set-menu, .set-btn")) menu.hidden = true; });
    // Every button shows its result at once; the player confirms a moment later (or the view goes back after 3 s).
    const press = (key, value, sc, sp) => () => { if (key) expect(key, value(now())); (window.__scNow ? sc : sp)(); draw(); };
    const nextRepeat = (n) => (n.src === "soundcloud" ? { none: "one", one: "all", all: "none" } : { none: "all", all: "one", one: "none" })[n.repeat];
    $(".play").onclick = press("playing", (n) => !n.playing, () => scCmd("toggle"), () => P()?.togglePlay());
    $(".next").onclick = press(null, null, () => scCmd("next"), () => P()?.next());
    $(".prev").onclick = press(null, null, () => scCmd("prev"), () => P()?.back());
    $(".shuffle").onclick = press("shuffle", (n) => !n.shuffle, () => scCmd("shuffle"), () => P()?.toggleShuffle());
    $(".repeat").onclick = press("repeat", nextRepeat, () => scCmd("repeat"), () => P()?.toggleRepeat());
    $(".like").onclick = press("liked", (n) => !n.liked, () => scCmd("like"), () => P()?.toggleHeart());
    const c = $("canvas"), fOf = (e) => { const r = c.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
    c.onpointermove = (e) => { hoverF = fOf(e); };
    c.onpointerleave = () => { if (!dragging) hoverF = null; };
    c.onpointerdown = (e) => { dragging = true; hoverF = fOf(e); c.setPointerCapture(e.pointerId); };
    c.onpointerup = (e) => { if (!dragging) return; dragging = false; seek(fOf(e)); if (e.pointerType !== "mouse") hoverF = null; };
    c.onkeydown = (e) => {
      const n = now(), step = { ArrowRight: 5, ArrowLeft: -5 }[e.key];
      if (step && n.dur) { e.preventDefault(); seek(Math.max(0, Math.min(1, (shownPos(n) + step) / n.dur))); }
    };
    document.body.appendChild(view);
    titlebar(false);
    calm(!document.hasFocus());
    lastKey = "";
    draw();
    $(".close").focus();
  }
  function close() { view?.remove(); view = null; titlebar(true); clearTimeout(barTimer); clearTimeout(calmTimer); }

  // Calm: with Spotify in the background the controls fade out; a mouse moving over the view brings them back
  // for a moment, focusing Spotify brings them back for good.
  let calmTimer = 0;
  const calm = (on) => view?.classList.toggle("calm", on);
  const onBlur = () => calm(true), onFocus = () => { clearTimeout(calmTimer); calm(false); };
  const onWake = () => {
    if (!view || document.hasFocus()) return;
    calm(false);
    clearTimeout(calmTimer);
    calmTimer = setTimeout(() => !document.hasFocus() && calm(true), 2500);
  };
  addEventListener("blur", onBlur);
  addEventListener("focus", onFocus);
  document.addEventListener("pointermove", onWake, true);
  stops.push(() => removeEventListener("blur", onBlur), () => removeEventListener("focus", onFocus), () => document.removeEventListener("pointermove", onWake, true));

  // Spotify's window buttons (minimize, maximize, close) would sit on the big view: hide them while it's open.
  // Resting the mouse at the very top brings them back; moving away hides them again.
  // Height as Spotify itself sets it: 64 times the zoom factor of its zoom level.
  const ZOOM = { "-200": .694444418, "-150": .7607257962, "-100": .8333333135, "-50": .9128709435, 0: 1, 50: 1.095445156, 100: 1.200000048,
    150: 1.314534187, 200: 1.440000057, 250: 1.577440977, 300: 1.728000045, 350: 1.892929196, 400: 2.073600054 };
  let barShown = true, barTimer = 0;
  async function titlebar(show) {
    if (show === barShown) return;
    barShown = show;
    const api = window.Spicetify?.Platform?.ControlMessageAPI;
    const level = await window.Spicetify?.Platform?.ZoomAPI?.getZoomLevel?.().catch?.(() => 0) ?? 0;
    api?.setTitlebarHeight?.(show ? Math.round(64 * (ZOOM[String(Math.round(level))] || 1)) : 1)?.catch?.(() => {});
  }
  const onMove = (e) => {
    if (!view) return;
    const atTop = e.clientY < 40;
    clearTimeout(barTimer);
    if (atTop && !barShown) barTimer = setTimeout(() => titlebar(true), 600);
    else if (!atTop && barShown && e.clientY > 90) barTimer = setTimeout(() => view && titlebar(false), 1500);
  };
  document.addEventListener("pointermove", onMove, true);
  stops.push(() => document.removeEventListener("pointermove", onMove, true));
  window.__scBigOpen = open;
  const onKey = (e) => { if (view && e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);
  stops.push(() => delete window.__scBigOpen, () => document.removeEventListener("keydown", onKey, true), close);

  // The position shown runs on its own clock, so it moves smoothly between the player's reports (every 0.5 s)
  // and doesn't jitter: it only snaps when the player is really somewhere else (a seek, a new track).
  let clock = null, hoverF = null, dragging = false, seekHold = null, comKey = "", popUntil = 0, popIdx = -1;
  function shownPos(n) {
    const t = performance.now();
    if (seekHold) { // right after a seek: at the new spot at once, until the player confirms it
      const want = seekHold.pos + (n.playing ? (t - seekHold.t) / 1000 : 0);
      if (Math.abs(n.pos - want) < 1.5 || t - seekHold.t > 5000) seekHold = null; else return want;
    }
    const key = n.src + "|" + n.title;
    const predicted = clock && clock.key === key ? clock.pos + (clock.playing ? (t - clock.t) / 1000 : 0) : null;
    if (predicted == null || Math.abs(predicted - n.pos) > 0.6 || clock.playing !== n.playing) clock = { key, pos: n.pos, t, playing: n.playing };
    else clock = { key, pos: predicted + (n.pos - predicted) * 0.05, t, playing: n.playing }; // drift back gently
    return Math.min(n.dur || 0, clock.pos);
  }
  function seek(f) {
    const n = now();
    if (!n.dur) return;
    if (n.src === "soundcloud") scCmd("seek", f); else P()?.seek(Math.round(f * n.dur * 1000));
    seekHold = { pos: f * n.dur, t: performance.now() };
    clock = null;
  }

  // Texts, pictures and buttons: 4 times a second is plenty.
  function draw() {
    if (!view) return;
    const n = now(), $ = (s) => view.querySelector(s);
    const key = n.src + "|" + n.title + "|" + n.cover + "|" + n.wave.length + "|" + n.stats.map((s) => s[1]).join();
    if (key !== lastKey) { // the track changed: texts and pictures
      lastKey = key;
      view.style.setProperty("--sc-accent", n.src === "soundcloud" ? "#ff5500" : "#1ed760");
      view.classList.toggle("src-spotify", n.src === "spotify");
      $(".bg").style.backgroundImage = n.cover ? `url("${encodeURI(n.cover)}")` : "";
      $(".cover").src = n.cover || "";
      $(".cover").style.visibility = n.cover ? "" : "hidden";
      $(".src").innerHTML = n.src === "soundcloud" ? `${SC_LOGO(14)} Playing from SoundCloud` : `${SP_LOGO(16)} Playing on Spotify`;
      $(".title").textContent = n.title;
      $(".artist").textContent = n.artist;
      $(".stats").innerHTML = n.stats.filter((s) => s[1] != null).map(([i, v]) => `<span>${icon(i, 11)} ${num(v)}</span>`).join("");
    }
    // Only when something changed: replacing a button's icon between mouse down and up loses the click.
    const set = (sel, key, html) => { const b = $(sel); if (b.dataset.k !== key) { b.dataset.k = key; b.innerHTML = html; } };
    set(".play", String(n.playing), icon(n.playing ? "pause" : "play", 24));
    $(".play").setAttribute("aria-label", n.playing ? "Pause" : "Play");
    $(".shuffle").classList.toggle("on", n.shuffle);
    $(".repeat").classList.toggle("on", n.repeat !== "none");
    set(".repeat", n.repeat, icon(n.repeat === "one" ? "repeat-once" : "repeat", 20));
    $(".like").classList.toggle("on", n.liked);
    set(".like", String(n.liked), icon(n.liked ? "heart-active" : "heart", 22));
    $(".like").setAttribute("aria-pressed", String(n.liked));
    $(".like").setAttribute("aria-label", n.liked ? "Unlike" : "Like");
    $(".t2").textContent = time(n.dur);
    placeComments(n);
  }
  // Comment avatars at their moment in the track (one per 22 px, like SoundCloud when they crowd).
  function placeComments(n) {
    if (!showComs()) return; // hidden: no width to place them by
    const box = view.querySelector(".coms"), w = box.clientWidth;
    const key = n.title + "|" + n.comments.length + "|" + n.dur + "|" + w;
    if (key === comKey) return;
    comKey = key; popIdx = -1;
    let last = -99;
    box.innerHTML = n.dur ? n.comments.map((c, i) => {
      const x = (c.at / n.dur) * w;
      if (x - last < 22 || x > w) return "";
      last = x;
      return `<img data-i="${i}" style="left:${x.toFixed(1)}px" src="${esc(c.avatar)}" alt="" loading="lazy">`;
    }).join("") : "";
    box.onmouseover = (e) => { const i = e.target.dataset?.i; if (i != null) showBubble(n.comments[+i], e.target, 2500); };
  }
  function showBubble(c, img, ms) {
    const b = view.querySelector(".bubble");
    b.innerHTML = `<b>${esc(c.user)}</b>${esc(c.body)}`;
    b.hidden = false;
    const w = view.querySelector(".wave").clientWidth;
    b.style.left = Math.max(0, Math.min(w - b.offsetWidth, parseFloat(img.style.left) - 10)) + "px";
    view.querySelectorAll(".coms img.on").forEach((e) => e.classList.remove("on"));
    img.classList.add("on");
    popUntil = performance.now() + ms;
  }

  // The waveform: every frame while the view is open, so it moves smoothly.
  let lastFrame = 0, paintKey = "";
  function frame(t) {
    if (!view) return;
    requestAnimationFrame(frame);
    if (t - lastFrame < 1000 / SPEEDS[speed()].fps - 2) return;
    lastFrame = t;
    const n = now(), pos = shownPos(n), f = n.dur ? pos / n.dur : 0;
    const shownF = dragging && hoverF != null ? hoverF : f;
    view.querySelector(".t1").textContent = time(shownF * n.dur);
    const c = view.querySelector("canvas");
    c.setAttribute("aria-valuenow", String(Math.round(shownF * 100)));
    c.setAttribute("aria-valuetext", time(shownF * n.dur) + " of " + time(n.dur));
    // Repaint only when the picture changes: the played part moved a pixel, the mouse moved, a new track.
    const px = (x) => (x == null ? -1 : Math.round(x * c.clientWidth));
    const key = [px(f), px(hoverF), c.clientWidth, n.wave.length, n.src, n.title].join("|");
    if (key !== paintKey) { paintKey = key; paintWave(c, n.wave, f, hoverF, n.src === "soundcloud"); }
    const ht = view.querySelector(".hovert");
    ht.hidden = hoverF == null || !n.dur;
    if (!ht.hidden) { ht.textContent = time(hoverF * n.dur); ht.style.left = hoverF * c.clientWidth + "px"; }
    // While playing, a comment pops up as its moment passes (like on SoundCloud).
    const now_ = performance.now();
    if (n.playing && n.comments.length && showComs()) {
      let i = -1;
      for (let k = 0; k < n.comments.length && n.comments[k].at <= pos; k++) i = k;
      if (i !== popIdx && i >= 0 && pos - n.comments[i].at < 1) {
        popIdx = i;
        const img = view.querySelector(`.coms img[data-i="${i}"]`) || [...view.querySelectorAll(".coms img")].filter((e) => +e.dataset.i <= i).pop();
        if (img) showBubble(n.comments[i], img, 3000);
      }
    }
    if (now_ > popUntil && !view.querySelector(".bubble").hidden) {
      view.querySelector(".bubble").hidden = true;
      view.querySelectorAll(".coms img.on").forEach((e) => e.classList.remove("on"));
    }
  }
  const ranges = new WeakMap();
  const range = (w) => ranges.get(w) || (ranges.set(w, { lo: Math.min(...w), hi: Math.max(...w) }), ranges.get(w));
  // SoundCloud style: bars above a baseline with a fainter reflection below. Played part orange; under the mouse
  // the part up to the cursor lights up. Spotify (no waveform): a progress bar that grows on hover.
  function paintWave(c, wave, f, hf, sc) {
    const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const accent = sc ? "#ff5500" : "#1ed760";
    if (!wave.length) {
      const bh = hf != null ? 8 : 6, y = 70 - bh / 2;
      g.fillStyle = "rgba(255,255,255,.3)"; g.beginPath(); g.roundRect(0, y, w, bh, bh / 2); g.fill();
      if (hf != null) { g.fillStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.roundRect(0, y, w * hf, bh, bh / 2); g.fill(); }
      g.fillStyle = hf != null ? accent : "#fff"; g.beginPath(); g.roundRect(0, y, Math.max(bh, w * f), bh, bh / 2); g.fill();
      return;
    }
    // Loud masters fill SoundCloud's waveform nearly to the top: stretch the range so the shape shows.
    const { lo, hi } = range(wave), span = hi - lo || 1;
    const base = 90, up = 86, down = 34, step = 3, bars = Math.floor(w / step);
    const top = g.createLinearGradient(0, base - up, 0, base);
    top.addColorStop(0, "#ff7a00"); top.addColorStop(1, "#ff3300");
    for (let i = 0; i < bars; i++) {
      const v = wave[Math.min(wave.length - 1, Math.floor(i * wave.length / bars))];
      const k = 0.18 + 0.82 * (v - lo) / span, x = i * step, at = (i + 0.5) / bars;
      const played = at <= f, lit = hf != null && (hf > f ? at > f && at <= hf : at > hf && at <= f);
      g.fillStyle = played ? (lit ? "#a33a10" : top) : lit ? "rgba(255,170,120,.6)" : "rgba(255,255,255,.62)";
      g.fillRect(x, base - k * up, 2, k * up);
      g.fillStyle = played ? "rgba(255,85,0,.45)" : lit ? "rgba(255,170,120,.28)" : "rgba(255,255,255,.22)";
      g.fillRect(x, base + 1, 2, k * down);
    }
  }

  const tick = setInterval(draw, 250);
  addEventListener("resize", draw);
  stops.push(() => clearInterval(tick), () => removeEventListener("resize", draw));
  const opened = open;
  window.__scBigOpen = () => { const was = !!view; opened(); if (!was && view) requestAnimationFrame(frame); };
})();
