// Injected by helper.js into Spotify's page. One player bar for both: while SoundCloud is the active source, its
// controls take the place of Spotify's own bar. Whoever starts playing last becomes active, and the other pauses.
// The sound itself comes from the helper's invisible player (window.__scPlayerState in, __scPlayer commands out).
(() => {
  if (location.hostname !== "xpui.app.spotify.com") return;
  // A newer copy (the helper injects it again when it restarts) replaces the running one.
  window.__scBarStop?.();
  const stops = [];
  window.__scBarStop = () => stops.forEach((f) => f());
  window.__scBar = true;

  const cmd = (c, v) => typeof window.__scPlayer === "function" && window.__scPlayer(JSON.stringify({ cmd: c, value: v }));
  const api = () => window.Spicetify?.Platform?.PlayerAPI;
  let active = "spotify";
  let sc = null; // SoundCloud player state, as of scAt
  let scAt = 0;
  let scPausedByUs = 0; // when we paused SoundCloud; its state shows "playing" up to a second longer: not a new start
  let spotifyWasPlaying = null;
  let volume = null;
  let bar = null;
  let pending = null; // { path, since }: a clicked track that hasn't started yet

  const icon = (name, size = 16) =>
    `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="currentColor" aria-hidden="true">${window.Spicetify?.SVGIcons?.[name] || ""}</svg>`;
  const time = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");
  const scState = () => sc; // for render(), which shows a loading view in its place while a track starts
  const position = () => (sc && !pending ? Math.min(sc.duration || 0, sc.position + (sc.playing ? (Date.now() - scAt) / 1000 : 0)) : 0);

  // Opens a SoundCloud page big in the SoundCloud tab. Never by setting the frame's address: right after a click,
  // Spotify sends that to the default browser. The page goes as a message to the frame (play-intercept.js).
  function openInTab(url) {
    const existed = !!document.getElementById("sc-frame");
    window.Spicetify.Platform.History.push("/soundcloud");
    let tries = 0;
    const t = setInterval(() => {
      const f = document.getElementById("sc-frame");
      if (!f && ++tries < 30) return;
      clearInterval(t);
      if (!f) return;
      const send = () => f.contentWindow?.postMessage({ scOpen: url }, "https://soundcloud.com");
      // A frame the tab just created first loads SoundCloud's start page; its router needs a moment after that.
      if (existed) send(); else f.addEventListener("load", () => setTimeout(send, 1500), { once: true });
    }, 100);
  }

  // The helper calls this as soon as a SoundCloud play button is clicked: switch now, not when the sound starts.
  // With the clicked track or playlist, the bar shows "Loading" until exactly that plays (not the previous track).
  window.__scOpenInTab = openInTab; // the SoundCloud results on Spotify's search page use it too
  window.__scStarting = (url) => {
    active = "soundcloud";
    scPausedByUs = 0;
    if (url) pending = { path: new URL(url).pathname, since: Date.now() };
    if (api()?._state?.isPaused === false) api().pause();
    render();
  };
  // Is the clicked track, or a track of the clicked playlist (its link carries the playlist), playing?
  const isPending = (s) => !!s?.playing && !!s.url && (new URL(s.url).pathname === pending.path ||
    (pending.path.includes("/sets/") && decodeURIComponent(s.url).includes(pending.path.split("/").pop())));
  stops.push(() => delete window.__scStarting, () => delete window.__scOpenInTab);
  function seekTo(f) {
    f = Math.max(0, Math.min(1, f));
    cmd("seek", f);
    if (sc) { sc = { ...sc, position: f * sc.duration }; scAt = Date.now(); }
    render();
  }

  function build() {
    bar = document.createElement("div");
    bar.id = "sc-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "SoundCloud player");
    bar.innerHTML = `
<style>
  #sc-bar { position: fixed; z-index: 50; display: grid; grid-template-columns: 30% 40% 30%; align-items: center;
    background: #000; color: #fff; box-sizing: border-box; padding: 0 8px; font-family: inherit; }
  #sc-bar button { background: none; border: 0; color: #b3b3b3; cursor: pointer; padding: 8px; display: flex; align-items: center; justify-content: center; }
  #sc-bar button:hover { color: #fff; }
  #sc-bar button.on { color: #1ed760; }
  #sc-bar .play { background: #fff; color: #000; border-radius: 50%; width: 32px; height: 32px; padding: 0; margin: 0 8px; }
  #sc-bar .play:hover { color: #000; transform: scale(1.04); }
  #sc-bar .left { display: flex; align-items: center; gap: 12px; min-width: 0; padding-left: 8px; }
  #sc-bar .art { width: 56px; height: 56px; border-radius: 4px; flex: none; background: #282828; overflow: hidden; }
  #sc-bar .art img { width: 100%; height: 100%; display: block; }
  #sc-bar .art img[hidden] { display: none; }
  #sc-bar.loading .art { animation: sc-bar-pulse 1.2s ease-in-out infinite; }
  @keyframes sc-bar-pulse { 50% { background: #3e3e3e; } }
  #sc-bar .text { min-width: 0; }
  #sc-bar .title { font-size: 14px; color: #fff; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
  #sc-bar .title:hover { text-decoration: underline; }
  #sc-bar .artist { font-size: 12px; color: #b3b3b3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #sc-bar .center { display: flex; flex-direction: column; align-items: center; gap: 4px; }
  #sc-bar .controls { display: flex; align-items: center; gap: 8px; }
  #sc-bar .progress { display: flex; align-items: center; gap: 8px; width: 100%; font-size: 12px; color: #b3b3b3; }
  #sc-bar .progress span { min-width: 40px; }
  #sc-bar .track { flex: 1; height: 12px; display: flex; align-items: center; cursor: pointer; }
  #sc-bar .track > div { flex: 1; height: 4px; border-radius: 2px; background: #4d4d4d; overflow: hidden; }
  #sc-bar .fill { height: 100%; background: #fff; }
  #sc-bar .track:hover .fill { background: #1ed760; }
  #sc-bar .right { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding-right: 8px; color: #b3b3b3; }
  #sc-bar .source { font-size: 11px; color: #ff5500; font-weight: 700; letter-spacing: .02em; margin-right: 8px; }
  #sc-bar input[type=range] { width: 93px; accent-color: #fff; cursor: pointer; }
</style>
<div class="left">
  <div class="art"><img alt=""></div>
  <div class="text"><a class="title" tabindex="0" role="link"></a><div class="artist"></div></div>
  <button class="like" aria-label="Like on SoundCloud"></button>
</div>
<div class="center">
  <div class="controls">
    <button class="shuffle" aria-label="Shuffle">${icon("shuffle")}</button>
    <button class="prev" aria-label="Previous">${icon("skip-back")}</button>
    <button class="play" aria-label="Play"></button>
    <button class="next" aria-label="Next">${icon("skip-forward")}</button>
    <button class="repeat" aria-label="Repeat"></button>
  </div>
  <div class="progress">
    <span class="pos" style="text-align:right"></span>
    <div class="track" role="slider" tabindex="0" aria-label="Position"><div><div class="fill"></div></div></div>
    <span class="dur"></span>
  </div>
</div>
<div class="right">
  <span class="source">SoundCloud</span>
  ${icon("volume")}
  <input type="range" min="0" max="1" step="0.01" aria-label="Volume">
</div>`;
    const $ = (s) => bar.querySelector(s);
    $("img").onerror = (e) => { e.target.hidden = true; };
    $(".play").onclick = () => {
      cmd("toggle");
      if (sc && !sc.playing) {
        active = "soundcloud";
        scPausedByUs = 0;
        if (api()?._state?.isPaused === false) api().pause();
      }
      if (sc) { sc = { ...sc, position: position(), playing: !sc.playing }; scAt = Date.now(); }
      render();
    };
    $(".prev").onclick = () => cmd("prev");
    $(".next").onclick = () => cmd("next");
    $(".shuffle").onclick = () => cmd("shuffle");
    $(".repeat").onclick = () => cmd("repeat");
    $(".like").onclick = () => cmd("like");
    $(".title").onclick = () => sc?.url && openInTab(sc.url);
    $(".title").onkeydown = (e) => e.key === "Enter" && sc?.url && openInTab(sc.url);
    $(".track").onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); seekTo((e.clientX - r.left) / r.width); };
    $(".track").onkeydown = (e) => {
      if (!sc?.duration || !/Arrow(Left|Right)/.test(e.key)) return;
      seekTo(position() / sc.duration + (e.key === "ArrowRight" ? 0.05 : -0.05));
    };
    // One volume for both: this slider is Spotify's own volume, and SoundCloud follows it (see the poll below).
    $("input").oninput = (e) => window.Spicetify.Platform.PlaybackAPI.setVolume(+e.target.value);
    document.body.appendChild(bar);
  }

  function render() {
    const spot = document.querySelector(".main-nowPlayingBar-nowPlayingBar");
    const show = active === "soundcloud" && (pending || sc?.title) && spot;
    window.__scNow = show ? { pending: !!pending, url: sc?.url, liked: !!sc?.liked } : null; // sc-panel.js shows the same track
    window.__scPanelRender?.();
    if (!show) { if (bar) bar.style.display = "none"; return; }
    if (!bar) build();
    const r = spot.getBoundingClientRect();
    Object.assign(bar.style, { display: "grid", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    const $ = (s) => bar.querySelector(s);
    // While a clicked track loads: no details of the previous one.
    const v = pending ? { title: "Loading…", artist: "", artwork: "", playing: true, duration: 0, liked: false,
      shuffle: !!scState()?.shuffle, repeat: scState()?.repeat || "none" } : scState();
    const art = (v.artwork || "").replace("-t50x50", "-t120x120");
    // No cover (while loading, or a track without one): the grey box shows instead of a broken image.
    bar.classList.toggle("loading", !!pending);
    const img = $("img");
    if (!art) { img.removeAttribute("src"); img.hidden = true; }
    else if (img.getAttribute("src") !== art) { img.hidden = false; img.src = art; }
    $(".title").textContent = v.title;
    $(".title").title = v.title;
    $(".artist").textContent = v.artist;
    $(".play").innerHTML = icon(v.playing ? "pause" : "play");
    $(".play").setAttribute("aria-label", v.playing ? "Pause" : "Play");
    $(".shuffle").classList.toggle("on", !!v.shuffle);
    $(".shuffle").setAttribute("aria-pressed", String(!!v.shuffle));
    $(".repeat").classList.toggle("on", v.repeat !== "none");
    $(".repeat").innerHTML = icon(v.repeat === "one" ? "repeat-once" : "repeat");
    $(".repeat").setAttribute("aria-label", "Repeat: " + v.repeat);
    $(".like").classList.toggle("on", !!v.liked);
    $(".like").innerHTML = icon(v.liked ? "heart-active" : "heart");
    $(".like").setAttribute("aria-pressed", String(!!v.liked));
    const pos = position();
    $(".pos").textContent = time(pos);
    $(".dur").textContent = time(v.duration);
    $(".fill").style.width = (v.duration ? (pos / v.duration) * 100 : 0) + "%";
    $(".track").setAttribute("aria-valuemin", "0");
    $(".track").setAttribute("aria-valuemax", String(Math.round(v.duration || 0)));
    $(".track").setAttribute("aria-valuenow", String(Math.round(pos)));
    if (volume !== null && document.activeElement !== $("input")) $("input").value = volume;
  }

  // SoundCloud started playing: it becomes the active source, Spotify pauses.
  const onState = () => {
    const s = window.__scPlayerState;
    if (!s?.title) return; // the player is between pages: keep showing what we have
    // The tab shows the progress on the track's waveform (play-intercept.js).
    document.getElementById("sc-frame")?.contentWindow?.postMessage(
      { scState: { url: s.url, position: s.position, duration: s.duration, playing: s.playing } }, "https://soundcloud.com");
    if (pending && (isPending(s) || Date.now() - pending.since > 15000)) pending = null;
    if (!s.playing) scPausedByUs = 0; // our pause arrived
    const started = s.playing && !sc?.playing && !(scPausedByUs && Date.now() - scPausedByUs < 3000);
    sc = s;
    scAt = Date.now();
    if (started) {
      active = "soundcloud";
      if (api()?._state?.isPaused === false) api().pause();
    }
    render();
  };
  window.addEventListener("sc-player", onState);
  stops.push(() => window.removeEventListener("sc-player", onState));

  // Spotify started playing: it becomes the active source, SoundCloud pauses.
  function checkSpotify(state = api()?._state) {
    if (!state) return;
    const playing = state.isPaused === false;
    if (playing && spotifyWasPlaying === false) {
      active = "spotify";
      // Always "pause", not "toggle": SoundCloud may have started a moment ago, before its state got here.
      cmd("pause");
      if (sc) sc = { ...sc, playing: false };
      scPausedByUs = Date.now();
    }
    spotifyWasPlaying = playing;
    render();
  }
  // Spotify's own events: timers in a minimized Spotify only run about once a minute, events arrive at once.
  (function listen() {
    const emitter = api()?.getEvents?.()?._emitter;
    if (!emitter) { const t = setTimeout(listen, 500); return void stops.push(() => clearTimeout(t)); }
    const onUpdate = (e) => checkSpotify(e?.data && "isPaused" in e.data ? e.data : undefined);
    emitter.addListener("update", onUpdate);
    stops.push(() => emitter.removeListener("update", onUpdate));
  })();
  const tick = setInterval(checkSpotify, 250); // also moves the progress bar
  stops.push(() => clearInterval(tick), () => bar?.remove());

  // SoundCloud plays at Spotify's volume: on Spotify's volume event, and a slow check in case one is missed.
  const syncVolume = () => window.Spicetify?.Platform?.PlaybackAPI?.getVolume().then((v) => {
    if (typeof v === "number" && v >= 0 && v !== volume) { volume = v; cmd("volume", v); render(); } // -1 while Spotify starts
  }).catch(() => {});
  (function listenVolume() {
    const emitter = window.Spicetify?.Platform?.PlaybackAPI?.getEvents?.()?._emitter;
    if (!emitter) { const t = setTimeout(listenVolume, 500); return void stops.push(() => clearTimeout(t)); }
    emitter.addListener("volume", syncVolume);
    stops.push(() => emitter.removeListener("volume", syncVolume));
    syncVolume();
  })();
  const volumePoll = setInterval(syncVolume, 5000);
  stops.push(() => clearInterval(volumePoll));
})();
