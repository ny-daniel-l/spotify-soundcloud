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

  // SoundCloud's newer pages run in inner frames it preloads and switches internally, where the helper's
  // scripts don't always arrive: install the click catcher into those same-site frames from here.
  const install = (win) => {
    try {
      if (win.__scPlayCatcher || !/(^|\.)soundcloud\.com$/.test(win.location.hostname)) return;
      win.__scPlayCatcher = true;
      win.document.addEventListener("click", onClick, true);
    } catch {} // a frame from another site: not ours to touch
  };
  install(window);
  setInterval(() => { for (const f of document.querySelectorAll("iframe")) if (f.contentWindow) install(f.contentWindow); }, 1000);

  window.__scItemFor = itemFor; // for tests
})();
