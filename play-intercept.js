// Runs inside SoundCloud frames in Spotify (helper.js injects it). Spotify's browser can't play most
// SoundCloud audio, so play/pause clicks are caught here and sent to the helper's invisible player.
(() => {
  if (!/(^|\.)soundcloud\.com$/.test(location.hostname) || window === top) return;

  // Top-level paths that are SoundCloud pages, not users.
  const RESERVED = ["discover", "search", "you", "stream", "feed", "charts", "tags", "stations", "upload", "settings",
    "messages", "notifications", "signin", "pages", "terms-of-use", "imprint", "people", "popular", "jobs", "go", "artists"];
  // Second path parts that are user sub-pages, not tracks.
  const USER_PAGES = ["likes", "followers", "following", "tracks", "albums", "sets", "reposts", "popular-tracks", "comments", "spotlight", "toptracks"];

  // The canonical link of a track (/user/track) or playlist (/user/sets/name, /discover/sets/mix), or "" if it is something else.
  const itemOf = (href, base) => {
    let u;
    try { u = new URL(href, base); } catch { return ""; }
    if (!/(^|\.)soundcloud\.com$/.test(u.hostname)) return "";
    const s = u.pathname.split("/").filter(Boolean);
    if (s[0] === "n") s.shift(); // newer pages live under /n/ in an inner frame
    if (s.length === 3 && s[0] === "discover" && s[1] === "sets") return "https://soundcloud.com/" + s.join("/"); // personal mixes
    if (!s.length || RESERVED.includes(s[0])) return "";
    const ok = (s.length === 2 && !USER_PAGES.includes(s[1])) || (s.length === 3 && s[1] === "sets");
    return ok ? "https://soundcloud.com/" + s.join("/") : "";
  };

  // The track/playlist a play button belongs to: the nearest surrounding item's link, else the page itself.
  const itemFor = (button) => {
    const base = button.ownerDocument.location.href;
    const page = itemOf(base, base);
    // The big button at the top of a track/playlist page plays that page.
    if (page && button.getBoundingClientRect().width >= 56) return page;
    for (let el = button, i = 0; el && el !== el.ownerDocument.body && i < 8; el = el.parentElement, i++) {
      const items = [...new Set([...el.querySelectorAll("a[href]")].map((a) => itemOf(a.getAttribute("href"), base)).filter(Boolean))];
      // Several different items at once: we climbed out of this button's own item (e.g. into "related tracks").
      if (items.length) return items.length === 1 || !page ? items[0] : page;
    }
    return page;
  };

  // SoundCloud labels them in the site's language (English or German here); older layouts use classes.
  // Its own bottom player bar is hidden in Spotify (spotify-look.css), so its buttons are left alone.
  const isPlayButton = (b) => !b.closest(".playControls")
    && (/^(play|pause|abspielen|pausieren)$/i.test((b.getAttribute("aria-label") || b.title || "").trim()) || b.matches(".sc-button-play, .playButton"));

  const onClick = (ev) => {
    const b = ev.target.closest?.("button, a, [role=button]");
    if (!b || !isPlayButton(b) || typeof __scPlay !== "function") return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    __scPlay(JSON.stringify({ url: itemFor(b) }));
  };

  // The SoundCloud page in Spotify's tab (inner frames sit inside it).
  const root = (() => { let w = window; try { while (w.parent !== top) w = w.parent; } catch {} return w; })();
  // A soundcloud.com page that should open in the tab, not in a new window (Spotify sends those to the default browser).
  const tabUrl = (href) => {
    try {
      const u = new URL(href, location.href);
      if (u.hostname !== "soundcloud.com" || /^\/(signin|connect|logout)/.test(u.pathname)) return "";
      return u.pathname.replace(/^\/n(?=\/)/, "") + u.search.replace(/[?&](crossfade|v2_layout|embedded|webi_embed_id|theme)=[^&]*/g, "").replace(/^&/, "?");
    } catch { return ""; }
  };
  // Navigates the tab inside SoundCloud's own app (its router follows history changes), so it stays fast.
  const openInTab = (path) => {
    root.history.pushState(null, "", path);
    root.dispatchEvent(new PopStateEvent("popstate", { state: null }));
  };
  // Links that would open a new window: SoundCloud's _blank links, Ctrl/Shift/middle clicks.
  const onLink = (ev) => {
    const a = ev.target.closest?.("a[href]");
    const path = a && tabUrl(a.href);
    if (!path || !(a.target === "_blank" || a.target === "_top" || ev.button === 1 || ev.ctrlKey || ev.shiftKey || ev.metaKey)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    openInTab(path);
  };

  // --- The waveform on a track page: it seeks the invisible player and shows its progress. ---
  const pageTrack = () => { const u = itemOf(root.location.href, root.location.href); return u && !u.includes("/sets/") ? u : ""; };
  const waveOf = (el) => {
    const w = el?.closest?.('[role="slider"]');
    return w && w.querySelector("svg") && w.getBoundingClientRect().width > 200 ? w : null;
  };
  const seekTo = (f) => {
    const url = pageTrack();
    if (url && typeof __scPlay === "function") __scPlay(JSON.stringify({ url, seek: Math.max(0, Math.min(1, f)) }));
  };
  // SoundCloud would play here, in Spotify, which can't: the waveform's own handlers never see these events.
  const onWave = (ev) => {
    const w = waveOf(ev.target);
    if (!w || !pageTrack()) return;
    if (ev.type === "keydown") {
      const s = root.__scEngineState;
      const step = { ArrowRight: 5, ArrowLeft: -5 }[ev.key];
      if (!step) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (s?.duration && new URL(s.url).pathname === new URL(pageTrack()).pathname) seekTo((s.position + step) / s.duration);
      return;
    }
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (ev.type !== "click") return;
    const r = w.getBoundingClientRect();
    seekTo((ev.clientX - r.left) / r.width);
  };
  const WAVE_EVENTS = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "touchstart", "keydown"];
  // The player's state, sent by the bar in Spotify (sc-bar.js): the played part of this track's waveform turns orange.
  const showProgress = (s) => {
    root.__scEngineState = s;
    let same = false;
    try { same = !!s.url && !!pageTrack() && new URL(s.url).pathname === new URL(pageTrack()).pathname; } catch {}
    const docs = [root.document, ...[...root.document.querySelectorAll("iframe")].map((f) => { try { return f.contentDocument; } catch { return null; } })];
    for (const d of docs) {
      if (!d || !/(^|\.)soundcloud\.com$/.test(d.location.hostname)) continue;
      for (const w of d.querySelectorAll('[role="slider"]')) {
        if (!waveOf(w.querySelector("svg"))) continue;
        let o = w.querySelector(":scope > .sc-progress");
        if (!same) { o?.remove(); continue; }
        if (!o) {
          o = d.createElement("div");
          o.className = "sc-progress";
          o.style.cssText = "position:absolute;left:0;top:0;bottom:0;pointer-events:none;background:#ff5500;mix-blend-mode:multiply;transition:width .5s linear";
          if (d.defaultView.getComputedStyle(w).position === "static") w.style.position = "relative";
          w.appendChild(o);
        }
        o.style.width = (s.duration ? Math.min(1, s.position / s.duration) * 100 : 0) + "%";
      }
    }
  };

  // SoundCloud's newer pages run in inner frames it preloads and switches internally, where the helper's
  // scripts don't always arrive: install the catchers into those same-site frames from here.
  const install = (win) => {
    try {
      if (win.__scPlayCatcher || !/(^|\.)soundcloud\.com$/.test(win.location.hostname)) return;
      win.__scPlayCatcher = true;
      win.document.addEventListener("click", onClick, true);
      win.document.addEventListener("click", onLink, true);
      win.document.addEventListener("auxclick", onLink, true);
      for (const type of WAVE_EVENTS) win.document.addEventListener(type, onWave, true);
      const open = win.open;
      win.open = function (url, ...rest) {
        const path = url && tabUrl(url);
        if (!path) return open.call(this, url, ...rest);
        openInTab(path);
        return null;
      };
    } catch {} // a frame from another site: not ours to touch
  };
  install(window);
  // The player bar in Spotify asks to show a track here. Changing the frame's address right after a click would make
  // Spotify open it in the default browser, so it sends the page as a message and SoundCloud's router shows it.
  if (window === root) {
    window.addEventListener("message", (e) => {
      if (e.origin !== "https://xpui.app.spotify.com") return;
      const s = e.data?.scState;
      if (s && typeof s.url === "string" && typeof s.position === "number" && typeof s.duration === "number") return showProgress(s);
      const path = typeof e.data?.scOpen === "string" && tabUrl(e.data.scOpen);
      if (path) openInTab(path);
    });
  }
  setInterval(() => { for (const f of document.querySelectorAll("iframe")) if (f.contentWindow) install(f.contentWindow); }, 1000);

  window.__scItemFor = itemFor; // for tests
})();
