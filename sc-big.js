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
    #sc-big .top .close { margin-left: auto; width: 40px; height: 40px; background: rgba(0,0,0,.35); }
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
    #sc-big canvas { width: 100%; height: 110px; display: block; cursor: pointer; }
    #sc-big .times { display: flex; justify-content: space-between; font-size: 13px; color: rgba(255,255,255,.75); margin: 6px 0 10px; font-variant-numeric: tabular-nums; }
    #sc-big .ctrl { display: flex; align-items: center; justify-content: center; gap: 20px; }
    #sc-big .ctrl .play { background: #fff; color: #000; width: 64px; height: 64px; }
    #sc-big .ctrl .play:hover { color: #000; }
    #sc-big .ctrl .on { color: var(--sc-accent); }
    #sc-big .like { position: absolute; right: 48px; }
    #sc-big .like.on { color: var(--sc-accent); }
    #sc-panel .big-btn { margin-left: auto; background: none; border: 0; color: #b3b3b3; cursor: pointer; padding: 8px; display: inline-flex; border-radius: 50%; }
    #sc-panel .big-btn:hover { color: #fff; background: #1f1f1f; }
  `;
  document.head.appendChild(style);
  stops.push(() => style.remove());

  let view = null, stateAt = 0, lastKey = "";
  const onState = () => { stateAt = Date.now(); };
  addEventListener("sc-player", onState);
  stops.push(() => removeEventListener("sc-player", onState));

  // What plays now, from whichever source is active (sc-bar.js sets __scNow while SoundCloud is active).
  function now() {
    if (window.__scNow) {
      const s = window.__scPlayerState || {}, t = window.__scTrackInfo;
      const info = t && path(t.url) === path(s.url) ? t : null;
      const pos = Math.min(s.duration || 0, (s.position || 0) + (s.playing ? (Date.now() - stateAt) / 1000 : 0));
      return { src: "soundcloud", title: window.__scNow.pending ? "Loading…" : s.title, artist: s.artist, url: s.url,
        cover: info?.artwork || (s.artwork || "").replace(/-t\d+x\d+\./, "-t500x500."), playing: !!s.playing,
        pos, dur: s.duration || 0, shuffle: !!s.shuffle, repeat: s.repeat || "none", liked: !!s.liked,
        wave: info?.waveform || [], stats: info ? [["play", info.plays], ["heart", info.likes], ["repeat", info.reposts]] : [] };
    }
    const item = P()?.data?.item, m = item?.metadata || {};
    const st = window.Spicetify?.Platform?.PlayerAPI?._state || {};
    return { src: "spotify", title: item?.name || m.title || "", artist: (item?.artists || []).map((a) => a.name).join(", ") || m.artist_name || "",
      cover: m.image_xlarge_url || m.image_large_url || m.image_url || "", playing: st.isPaused === false,
      pos: (P()?.getProgress?.() || 0) / 1000, dur: (P()?.getDuration?.() || item?.duration?.milliseconds || 0) / 1000,
      shuffle: !!P()?.getShuffle?.(), repeat: ["none", "all", "one"][P()?.getRepeat?.() || 0], liked: !!P()?.getHeart?.(), wave: [], stats: [] };
  }

  function open() {
    if (view) return;
    view = document.createElement("div");
    view.id = "sc-big";
    view.setAttribute("role", "dialog");
    view.setAttribute("aria-label", "Big view");
    view.innerHTML = `<div class="bg"></div>
      <div class="top"><span class="who"></span><button class="close" aria-label="Close big view" title="Close (Esc)">${icon("minimize", 18)}</button></div>
      <div class="mid"><img class="cover" alt=""><div class="info"><div class="src"></div><div class="title"></div><div class="artist"></div><div class="stats"></div></div></div>
      <div class="bottom"><canvas aria-label="Seek" role="slider"></canvas><div class="times"><span class="t1"></span><span class="t2"></span></div>
        <div class="ctrl">
          <button class="shuffle" aria-label="Shuffle">${icon("shuffle", 20)}</button>
          <button class="prev" aria-label="Previous">${icon("skip-back", 24)}</button>
          <button class="play" aria-label="Play"></button>
          <button class="next" aria-label="Next">${icon("skip-forward", 24)}</button>
          <button class="repeat" aria-label="Repeat"></button>
          <button class="like" aria-label="Like"></button>
        </div></div>`;
    const $ = (s) => view.querySelector(s);
    const act = (sc, sp) => () => (window.__scNow ? sc() : sp());
    $(".close").onclick = close;
    $(".play").onclick = act(() => scCmd("toggle"), () => P()?.togglePlay());
    $(".next").onclick = act(() => scCmd("next"), () => P()?.next());
    $(".prev").onclick = act(() => scCmd("prev"), () => P()?.back());
    $(".shuffle").onclick = act(() => scCmd("shuffle"), () => P()?.toggleShuffle());
    $(".repeat").onclick = act(() => scCmd("repeat"), () => P()?.toggleRepeat());
    $(".like").onclick = act(() => scCmd("like"), () => P()?.toggleHeart());
    $("canvas").onclick = (e) => {
      const r = e.currentTarget.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), n = now();
      if (n.src === "soundcloud") scCmd("seek", f); else if (n.dur) P()?.seek(Math.round(f * n.dur * 1000));
      seekShown = { f, at: Date.now() };
    };
    document.body.appendChild(view);
    lastKey = "";
    draw();
    $(".close").focus();
  }
  function close() { view?.remove(); view = null; }
  window.__scBigOpen = open;
  const onKey = (e) => { if (view && e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);
  stops.push(() => delete window.__scBigOpen, () => document.removeEventListener("keydown", onKey, true), close);

  let seekShown = null; // right after a click the cursor jumps there, before the player reports the new position
  function draw() {
    if (!view) return;
    const n = now(), $ = (s) => view.querySelector(s);
    const key = n.src + "|" + n.title + "|" + n.cover + "|" + n.wave.length + "|" + n.stats.map((s) => s[1]).join();
    if (key !== lastKey) { // the track changed: texts and pictures
      lastKey = key;
      view.style.setProperty("--sc-accent", n.src === "soundcloud" ? "#ff5500" : "#1ed760");
      $(".bg").style.backgroundImage = n.cover ? `url("${encodeURI(n.cover)}")` : "";
      $(".cover").src = n.cover || "";
      $(".cover").style.visibility = n.cover ? "" : "hidden";
      $(".src").innerHTML = n.src === "soundcloud" ? `${SC_LOGO(14)} Playing from SoundCloud` : `${SP_LOGO(16)} Playing on Spotify`;
      $(".who").textContent = "";
      $(".title").textContent = n.title;
      $(".artist").textContent = n.artist;
      $(".stats").innerHTML = n.stats.filter((s) => s[1] != null).map(([i, v]) => `<span>${icon(i, 11)} ${num(v)}</span>`).join("");
    }
    $(".play").innerHTML = icon(n.playing ? "pause" : "play", 24);
    $(".play").setAttribute("aria-label", n.playing ? "Pause" : "Play");
    $(".shuffle").classList.toggle("on", n.shuffle);
    $(".repeat").classList.toggle("on", n.repeat !== "none");
    $(".repeat").innerHTML = icon(n.repeat === "one" ? "repeat-once" : "repeat", 20);
    $(".like").classList.toggle("on", n.liked);
    $(".like").innerHTML = icon(n.liked ? "heart-active" : "heart", 22);
    $(".like").setAttribute("aria-pressed", String(n.liked));
    let f = n.dur ? n.pos / n.dur : 0;
    if (seekShown && Date.now() - seekShown.at < 1500) f = seekShown.f;
    $(".t1").textContent = time(f * n.dur);
    $(".t2").textContent = time(n.dur);
    const c = $("canvas");
    c.setAttribute("aria-valuenow", String(Math.round(f * 100)));
    paintWave(c, n.wave, f, n.src === "soundcloud" ? "#ff5500" : "#1ed760");
  }
  // SoundCloud: the waveform's bars, played part in orange. Spotify (no waveform): a thick progress bar.
  function paintWave(c, wave, f, color) {
    const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (!wave.length) {
      const y = h / 2 - 3;
      g.fillStyle = "rgba(255,255,255,.3)"; g.beginPath(); g.roundRect(0, y, w, 6, 3); g.fill();
      g.fillStyle = color; g.beginPath(); g.roundRect(0, y, Math.max(6, w * f), 6, 3); g.fill();
      return;
    }
    // Loud masters fill SoundCloud's waveform nearly to the top: stretch the range so the shape shows.
    const lo = Math.min(...wave), hi = Math.max(...wave), span = hi - lo || 1;
    const bars = Math.min(wave.length, Math.floor(w / 4)), bw = w / bars;
    for (let i = 0; i < bars; i++) {
      const v = wave[Math.floor(i * wave.length / bars)];
      const bh = Math.max(4, (0.2 + 0.8 * (v - lo) / span) * h);
      g.fillStyle = (i + 0.5) / bars <= f ? color : "rgba(255,255,255,.35)";
      g.fillRect(i * bw + 0.5, (h - bh) / 2, Math.max(1, bw - 1.5), bh);
    }
  }
  const tick = setInterval(draw, 250);
  addEventListener("resize", draw);
  stops.push(() => clearInterval(tick), () => removeEventListener("resize", draw));
})();
