// Injected by helper.js into Spotify's page: while SoundCloud plays, the Now Playing panel on the right shows the
// SoundCloud track (cover, title, artist, numbers, about the artist, related tracks) in Spotify's style.
// It lies over Spotify's own panel, so with that panel closed (or showing the queue) nothing shows.
// Track details come from the helper (window.__scAsk from sc-search.js); which track plays from sc-bar.js (__scNow).
(() => {
  if (location.hostname !== "xpui.app.spotify.com") return;
  window.__scPanelStop?.();
  const stops = [];
  window.__scPanelStop = () => stops.forEach((f) => f());

  const SC_LOGO = (size) => `<svg viewBox="0 0 24 16" width="${size * 1.5}" height="${size}" fill="#ff5500" aria-hidden="true">
    <path d="M19.4 6.3A6.2 6.2 0 0 0 8.2 3.9v11.6h11.2a4.6 4.6 0 0 0 0-9.2zM6.7 5.3h1v10.2h-1zm-2 1.7h1v8.5h-1zm-2 1.6h1v6.9h-1zM.7 10.2h1v5.3h-1z"/></svg>`;
  const icon = (name, size = 16) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="currentColor" aria-hidden="true">${window.Spicetify?.SVGIcons?.[name] || ""}</svg>`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const num = (n) => (n == null ? "" : new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n));
  const time = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "");
  const path = (u) => { try { return new URL(u).pathname; } catch { return ""; } };

  const style = document.createElement("style");
  style.textContent = `
    #sc-panel { position: absolute; inset: 0; z-index: 3; background: #121212; overflow-y: auto; color: #fff; padding: 0 16px 16px;
      scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.3) transparent; }
    #sc-panel .head { position: sticky; top: 0; z-index: 1; background: #121212; display: flex; align-items: center; gap: 8px; height: 64px; }
    #sc-panel .head b { font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #sc-panel .cover { width: 100%; aspect-ratio: 1; border-radius: 8px; background: #282828; display: block; object-fit: cover; }
    #sc-panel.loading .cover { animation: sc-panel-pulse 1.2s ease-in-out infinite; }
    @keyframes sc-panel-pulse { 50% { background: #3a3a3a; } }
    #sc-panel .name { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; margin: 16px 0 4px; }
    #sc-panel .t { font-size: 24px; font-weight: 700; line-height: 1.2; cursor: pointer; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    #sc-panel .a { color: #b3b3b3; font-size: 16px; cursor: pointer; }
    #sc-panel .t:hover, #sc-panel .a:hover, #sc-panel .u:hover { text-decoration: underline; color: #fff; }
    #sc-panel .like { background: none; border: 0; color: #b3b3b3; cursor: pointer; padding: 8px; }
    #sc-panel .like:hover { color: #fff; transform: scale(1.04); }
    #sc-panel .like.on { color: #ff5500; }
    #sc-panel .stats { display: flex; flex-wrap: wrap; gap: 6px; margin: 12px 0 24px; }
    #sc-panel .stats span { background: #242424; color: #b3b3b3; border-radius: 12px; padding: 4px 10px; font-size: 12px; display: inline-flex; gap: 4px; align-items: center; }
    #sc-panel .card { background: #242424; border-radius: 8px; overflow: hidden; margin-bottom: 16px; }
    #sc-panel .card h3 { font-size: 16px; font-weight: 700; margin: 0; padding: 16px 16px 12px; }
    #sc-panel .artistimg { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; display: block; background: #333; }
    #sc-panel .about { padding: 16px; }
    #sc-panel .u { font-size: 16px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
    #sc-panel .f { color: #b3b3b3; font-size: 14px; margin: 6px 0 10px; }
    #sc-panel .desc { color: #b3b3b3; font-size: 14px; white-space: pre-line; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
    #sc-panel .rel { display: grid; grid-template-columns: 48px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 8px 16px; cursor: pointer; }
    #sc-panel .rel:hover, #sc-panel .rel:focus-visible { background: rgba(255,255,255,.1); outline: none; }
    #sc-panel .rel img, #sc-panel .rel .noart { width: 48px; height: 48px; border-radius: 4px; display: block; background: #333; }
    #sc-panel .rt { font-size: 15px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
    #sc-panel .ra, #sc-panel .rd { color: #b3b3b3; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #sc-panel .note { color: #b3b3b3; font-size: 14px; padding: 0 16px 16px; }
    #sc-panel .verified { color: #3d9bff; display: inline-flex; }
  `;
  document.head.appendChild(style);
  stops.push(() => style.remove());

  let panel = null, shownUrl = null, info = null, infoFor = null;
  function load(url) {
    infoFor = url; info = null;
    window.__scAsk?.({ info: url }).then((res) => { if (infoFor === url) { info = res; window.__scTrackInfo = res?.track || null; paint(); } });
  }
  function render() {
    const now = window.__scNow;
    const host = document.querySelector(".main-nowPlayingView-container");
    const url = now && !now.pending ? now.url?.split("?")[0] : null;
    if (url && path(url) !== path(infoFor)) load(url); // also with the panel closed: the big view (sc-big.js) uses it
    if (!now || !host) { panel?.remove(); return; }
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "sc-panel";
      panel.setAttribute("role", "complementary");
      panel.setAttribute("aria-label", "SoundCloud now playing");
      panel.onclick = (e) => {
        if (e.target.closest(".big-btn")) return window.__scBigOpen?.();
        const go = e.target.closest("[data-open]");
        if (go) return window.__scOpenInTab?.(go.dataset.open);
        if (e.target.closest(".like")) return window.__scPlayer?.(JSON.stringify({ cmd: "like" }));
        const rel = e.target.closest(".rel");
        if (rel) window.__scPlay?.(JSON.stringify({ url: rel.dataset.url }));
      };
      panel.onkeydown = (e) => { if (e.key === "Enter" && e.target.matches(".rel, [data-open]")) e.target.click(); };
    }
    if (panel.parentElement !== host) host.appendChild(panel);
    if (url !== shownUrl || panel.dataset.liked !== String(now.liked)) { shownUrl = url; panel.dataset.liked = String(now.liked); paint(); }
  }
  function paint() {
    if (!panel) return;
    const now = window.__scNow;
    const t = shownUrl && info?.track && path(info.track.url) === path(shownUrl) ? info.track : null;
    const failed = shownUrl && info?.error && path(infoFor) === path(shownUrl);
    const st = window.__scPlayerState || {};
    // Until the details arrive: what the player already knows.
    const v = t || (now?.pending ? { title: "Loading…", artist: "" } : { title: st.title || "", artist: st.artist || "", url: st.url, artwork: (st.artwork || "").replace(/-t\d+x\d+\./, "-t500x500.") });
    panel.classList.toggle("loading", !t && !failed);
    window.__scTrackInfo = t; // sc-big.js shows its waveform and numbers
    const scroll = panel.scrollTop;
    panel.innerHTML = `
      <div class="head">${SC_LOGO(14)}<b>${esc(v.title)}</b><button class="big-btn" aria-label="Open big view" title="Big view">${icon("fullscreen", 16)}</button></div>
      ${v.artwork ? `<img class="cover" src="${esc(v.artwork)}" alt="">` : `<div class="cover"></div>`}
      <div class="name">
        <div style="min-width:0">
          <div class="t" ${v.url ? `data-open="${esc(v.url)}" tabindex="0" role="link"` : ""} title="Open in the SoundCloud tab">${esc(v.title)}</div>
          <div class="a" ${t?.user?.url ? `data-open="${esc(t.user.url)}" tabindex="0" role="link"` : ""}>${esc(v.artist)}</div>
        </div>
        ${v.url ? `<button class="like${now?.liked ? " on" : ""}" aria-pressed="${!!now?.liked}" aria-label="${now?.liked ? "Unlike" : "Like"} on SoundCloud">${icon(now?.liked ? "heart-active" : "heart", 20)}</button>` : ""}
      </div>
      ${t ? `<div class="stats">
        ${t.plays != null ? `<span title="Plays">${icon("play", 10)} ${num(t.plays)}</span>` : ""}
        ${t.likes != null ? `<span title="Likes">${icon("heart", 10)} ${num(t.likes)}</span>` : ""}
        ${t.reposts != null ? `<span title="Reposts">${icon("repeat", 10)} ${num(t.reposts)}</span>` : ""}
        ${t.genre ? `<span>${esc(t.genre)}</span>` : ""}
        ${t.created ? `<span>${new Date(t.created).getFullYear() || ""}</span>` : ""}
      </div>
      <div class="card">
        <h3>About the artist</h3>
        ${t.user.avatar ? `<img class="artistimg" src="${esc(t.user.avatar)}" alt="">` : ""}
        <div class="about">
          <div class="u" data-open="${esc(t.user.url)}" tabindex="0" role="link">${esc(t.user.name)}${t.user.verified ? `<span class="verified" title="Verified">${icon("check-alt-fill", 14)}</span>` : ""}</div>
          ${t.user.followers != null ? `<div class="f">${num(t.user.followers)} followers${t.user.city ? " · " + esc(t.user.city) : ""}</div>` : ""}
          ${t.user.description ? `<div class="desc">${esc(t.user.description)}</div>` : ""}
        </div>
      </div>
      <div class="card">
        <h3>Related tracks</h3>
        ${t.related.length ? t.related.map((r) => `
          <div class="rel" role="button" tabindex="0" data-url="${esc(r.url)}" aria-label="Play ${esc(r.title)} by ${esc(r.artist)}">
            ${r.artwork ? `<img src="${esc(r.artwork)}" alt="" loading="lazy">` : `<div class="noart"></div>`}
            <div style="min-width:0"><div class="rt">${esc(r.title)}</div><div class="ra">${esc(r.artist)}</div></div>
            <div class="rd">${time(r.duration)}</div>
          </div>`).join("") : `<div class="note">No related tracks.</div>`}
      </div>` : failed ? `<div class="note" style="padding:16px 0">SoundCloud details are not available right now.</div>` : ""}`;
    panel.scrollTop = scroll;
  }

  window.__scPanelRender = render;
  const tick = setInterval(render, 1000);
  addEventListener("sc-player", render);
  stops.push(() => delete window.__scPanelRender, () => clearInterval(tick), () => removeEventListener("sc-player", render), () => panel?.remove());
  render();
})();
