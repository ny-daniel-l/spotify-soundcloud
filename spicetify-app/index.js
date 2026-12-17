// SoundCloud tab: the full soundcloud.com inside Spotify.
// Needs the helper (helper.js in this repo), which sets window.__scHelper.
// Without it, falls back to SoundCloud's embed player for pasted links.
const react = Spicetify.React;
const h = react.createElement;
const HOME = "https://soundcloud.com/discover";

// One frame for the whole Spotify session, kept outside React so music keeps
// playing when you switch to another Spotify page.
function scFrame() {
  let f = document.getElementById("sc-frame");
  if (!f) {
    f = document.createElement("iframe");
    f.id = "sc-frame";
    f.title = "SoundCloud";
    f.src = HOME;
    f.allow = "autoplay; encrypted-media; clipboard-write";
    f.style.cssText = "position:fixed;border:0;border-radius:8px;z-index:5;visibility:hidden;background:#121212";
    // Inside Spotify's own layer (not on top of it), so Spotify's menus, like the search dropdown, stay above it.
    (document.querySelector(".Root")?.parentElement || document.body).appendChild(f);
  }
  return f;
}

// Spotify's own buttons, found by their (translated) labels, since Spicetify has no panel API.
const npvButton = (key) =>
  document.querySelector(`button[aria-label="${Spicetify.Platform.Translations[key]}"]`);
const npvOpen = () => (document.querySelector(".Root__right-sidebar")?.getBoundingClientRect().width || 0) > 100;

function FullSite() {
  react.useEffect(() => {
    const f = scFrame();
    // SoundCloud needs the room: close the Now Playing panel while the tab is open, reopen it after.
    const closed = npvOpen();
    if (closed) npvButton("web-player.now-playing-view.hide")?.click();
    const view = document.querySelector(".Root__main-view");
    // SoundCloud's layout is fixed at 960px (letting it flow breaks its header); shrink it to fit narrower space.
    const MIN_WIDTH = 960 + 12; // + the scrollbar from spotify-look.css
    const place = () => {
      const r = view.getBoundingClientRect();
      const s = Math.min(1, r.width / MIN_WIDTH);
      Object.assign(f.style, {
        left: r.left + "px", top: r.top + "px", width: r.width / s + "px", height: r.height / s + "px",
        transform: `scale(${s})`, transformOrigin: "0 0", visibility: "visible",
      });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(view);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
      f.style.visibility = "hidden";
      if (closed && !npvOpen()) npvButton("web-player.cinema-mode.peek.show.now-playing-view")?.click();
    };
  }, []);
  return null;
}


// --- Fallback: embed player for pasted links (works without the helper) ---
const KEY = "soundcloud-tab:saved";
const isSoundCloud = (u) => /^https:\/\/(on\.|m\.)?soundcloud\.com\/\S+/.test(u.trim());
const widget = (u) =>
  "https://w.soundcloud.com/player/?visual=true&auto_play=true&show_comments=false&url=" + encodeURIComponent(u.trim());

function LinkPlayer() {
  const [saved, setSaved] = react.useState(() => JSON.parse(localStorage.getItem(KEY) || "[]"));
  const [input, setInput] = react.useState("");
  const [current, setCurrent] = react.useState(saved[0] || "");

  const store = (list) => { setSaved(list); localStorage.setItem(KEY, JSON.stringify(list)); };
  const play = () => {
    if (!isSoundCloud(input)) return Spicetify.showNotification("Paste a soundcloud.com link", true);
    const u = input.trim();
    setCurrent(u);
    if (!saved.includes(u)) store([u, ...saved]);
    setInput("");
  };
  const btn = { background: "#ff5500", color: "#fff", border: 0, borderRadius: 20, padding: "8px 18px", fontWeight: 700, cursor: "pointer" };

  return h("div", { style: { padding: "32px", display: "flex", flexDirection: "column", gap: 16 } },
    h("h1", { style: { margin: 0, color: "#ff5500" } }, "SoundCloud"),
    h("p", { style: { color: "#aaa", margin: 0 } },
      "The full SoundCloud site needs the helper, which isn't running. Restart Spotify from its normal shortcut to start it. Meanwhile you can play links here."),
    h("div", { style: { display: "flex", gap: 8 } },
      h("input", {
        value: input, placeholder: "Paste a SoundCloud track, playlist or artist link",
        "aria-label": "SoundCloud link",
        onChange: (e) => setInput(e.target.value),
        onKeyDown: (e) => e.key === "Enter" && play(),
        style: { flex: 1, padding: "8px 14px", borderRadius: 20, border: "1px solid #555", background: "#222", color: "#fff" },
      }),
      h("button", { onClick: play, style: btn }, "Play")),
    current && h("iframe", { key: current, src: widget(current), allow: "autoplay", title: "SoundCloud player", style: { width: "100%", height: 450, border: 0, borderRadius: 8 } }),
    saved.length > 0 && h("div", null,
      h("h3", null, "Saved"),
      saved.map((u) => h("div", { key: u, style: { display: "flex", gap: 8, alignItems: "center", padding: "4px 0" } },
        h("button", { onClick: () => setCurrent(u), style: { ...btn, padding: "4px 12px" }, "aria-label": "Play " + u }, "â–¶"),
        h("span", { style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: u === current ? "#ff5500" : "inherit" } },
          u.replace(/^https:\/\/(on\.|m\.)?soundcloud\.com\//, "")),
        h("button", { onClick: () => store(saved.filter((x) => x !== u)), style: { background: "none", border: 0, color: "#aaa", cursor: "pointer" }, "aria-label": "Remove " + u }, "âœ•")))));
}

function render() {
  return h(window.__scHelper ? FullSite : LinkPlayer);
}
