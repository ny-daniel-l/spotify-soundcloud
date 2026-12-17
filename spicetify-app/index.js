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
    document.body.appendChild(f);
  }
  return f;
}

// Spotify's own buttons, found by their (translated) labels, since Spicetify has no panel API.
const npvButton = (key) =>
  document.querySelector(`button[aria-label="${Spicetify.Platform.Translations[key]}"]`);
const npvOpen = () => (document.querySelector(".Root__right-sidebar")?.getBoundingClientRect().width || 0) > 100;

function FullSite() {
  const [rect, setRect] = react.useState(null);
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
        left: r.left + "px", top: r.top + "px", width: r.width / s + "px", height: (r.height - BAR) / s + "px",
        transform: `scale(${s})`, transformOrigin: "0 0", visibility: "visible", borderRadius: "8px 8px 0 0",
      });
      setRect({ left: r.left, top: r.bottom - BAR, width: r.width });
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
  return rect && h(MiniPlayer, { rect }); // position: fixed, laid over the frame's bottom edge
}

// --- Mini player: SoundCloud's sound comes from the helper's invisible player (Spotify can't play
// most SoundCloud audio). The helper sends its state every second; buttons send commands back. ---
const BAR = 72;
const command = (cmd, value) => typeof window.__scPlayer === "function" && window.__scPlayer(JSON.stringify({ cmd, value }));
const time = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");
const icon = (name, size = 16) => h("svg", { viewBox: "0 0 16 16", width: size, height: size, fill: "currentColor", "aria-hidden": true,
  dangerouslySetInnerHTML: { __html: Spicetify.SVGIcons[name] || "" } });

function MiniPlayer({ rect }) {
  const [s, setS] = react.useState(() => window.__scPlayerState && { ...window.__scPlayerState, at: Date.now() });
  const [, tick] = react.useState(0);
  const [vol, setVol] = react.useState(() => +(localStorage.getItem("soundcloud-tab:volume") ?? 1));
  react.useEffect(() => {
    const on = () => setS({ ...window.__scPlayerState, at: Date.now() });
    window.addEventListener("sc-player", on);
    const t = setInterval(() => tick((x) => x + 1), 250); // smooth progress between the helper's updates
    command("volume", vol);
    return () => { window.removeEventListener("sc-player", on); clearInterval(t); };
  }, []);

  // Spotify's view has will-change: transform, which makes position: fixed relative to it rather than the window:
  // measure where the bar really landed and shift it by that offset.
  const ref = react.useRef(null);
  const [cb, setCb] = react.useState({ x: 0, y: 0 });
  react.useLayoutEffect(() => {
    const r = ref.current.getBoundingClientRect();
    const x = Math.round(r.left - (rect.left - cb.x)), y = Math.round(r.top - (rect.top - cb.y));
    if (x !== cb.x || y !== cb.y) setCb({ x, y });
  });

  const pos = s ? Math.min(s.duration || 0, s.position + (s.playing ? (Date.now() - s.at) / 1000 : 0)) : 0;
  const frac = s?.duration ? pos / s.duration : 0;
  const btn = (label, onClick, child, extra = {}) => h("button", { "aria-label": label, title: label, onClick, disabled: !s?.title,
    style: { background: "none", border: 0, color: "var(--text-subdued, #b3b3b3)", cursor: "pointer", padding: 8, display: "flex", ...extra } }, child);
  const toggle = () => { command("toggle"); s && setS({ ...s, position: pos, at: Date.now(), playing: !s.playing }); };

  return h("div", { ref, style: { position: "fixed", left: rect.left - cb.x, top: rect.top - cb.y, width: rect.width, height: BAR, zIndex: 6,
    display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.4fr) minmax(0,1fr)", alignItems: "center", gap: 16, padding: "0 16px",
    boxSizing: "border-box", background: "#181818", borderTop: "1px solid #282828", borderRadius: "0 0 8px 8px", color: "#fff" } },
    // Now playing
    h("div", { style: { display: "flex", alignItems: "center", gap: 12, minWidth: 0 } },
      s?.artwork ? h("img", { src: s.artwork.replace("-t50x50", "-t120x120"), alt: "", width: 48, height: 48, style: { borderRadius: 4 } })
        : h("div", { style: { width: 48, height: 48, borderRadius: 4, background: "#282828" } }),
      h("div", { style: { minWidth: 0 } },
        h("div", { style: { fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", cursor: s?.url ? "pointer" : "default" },
          onClick: () => s?.url && (scFrame().src = s.url), title: s?.title }, s?.title || "Nothing playing from SoundCloud"),
        h("div", { style: { fontSize: 12, color: "#b3b3b3", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } }, s?.artist || ""))),
    // Controls and progress
    h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 4 } },
      h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
        btn("Previous", () => command("prev"), icon("skip-back")),
        btn(s?.playing ? "Pause" : "Play", toggle, icon(s?.playing ? "pause" : "play"),
          { background: "#fff", color: "#000", borderRadius: "50%", width: 32, height: 32, padding: 0, alignItems: "center", justifyContent: "center" }),
        btn("Next", () => command("next"), icon("skip-forward"))),
      h("div", { style: { display: "flex", alignItems: "center", gap: 8, width: "100%", fontSize: 11, color: "#b3b3b3" } },
        h("span", { style: { minWidth: 32, textAlign: "right" } }, time(pos)),
        h("div", { role: "slider", "aria-label": "Position", "aria-valuemin": 0, "aria-valuemax": Math.round(s?.duration || 0), "aria-valuenow": Math.round(pos),
          tabIndex: 0, style: { flex: 1, height: 12, display: "flex", alignItems: "center", cursor: "pointer" },
          onClick: (e) => { const r = e.currentTarget.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
            command("seek", f); s && setS({ ...s, position: f * s.duration, at: Date.now() }); },
          onKeyDown: (e) => { if (!s?.duration || !/Arrow(Left|Right)/.test(e.key)) return; const f = Math.max(0, Math.min(1, frac + (e.key === "ArrowRight" ? 0.05 : -0.05)));
            command("seek", f); setS({ ...s, position: f * s.duration, at: Date.now() }); } },
          h("div", { style: { flex: 1, height: 4, borderRadius: 2, background: "#4d4d4d", overflow: "hidden" } },
            h("div", { style: { width: frac * 100 + "%", height: "100%", background: "#fff" } }))),
        h("span", { style: { minWidth: 32 } }, time(s?.duration)))),
    // Volume
    h("div", { style: { display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8, color: "#b3b3b3" } },
      icon("volume"),
      h("input", { type: "range", min: 0, max: 1, step: 0.01, value: vol, "aria-label": "SoundCloud volume", style: { width: 100, accentColor: "#fff" },
        onChange: (e) => { const v = +e.target.value; setVol(v); localStorage.setItem("soundcloud-tab:volume", v); command("volume", v); } })));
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
