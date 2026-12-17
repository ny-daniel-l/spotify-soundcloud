// Injected by helper.js into Spotify's page: one search for Spotify and SoundCloud.
// A switch next to Spotify's search field picks Both / Spotify / SoundCloud (remembered). On Spotify's search
// page ("All" tab), SoundCloud tracks get their own section under the filter chips; in SoundCloud mode Spotify's
// own results are hidden. Results come from the helper (binding __scSearch -> window.__scSearchDone).
(() => {
  if (location.hostname !== "xpui.app.spotify.com") return;
  // A newer copy (the helper injects it again when it restarts) replaces the running one.
  window.__scSearchStop?.();
  const stops = [];
  window.__scSearchStop = () => stops.forEach((f) => f());

  const KEY = "soundcloud-tab:search-mode";
  const MODES = { both: "Spotify + SoundCloud", spotify: "Spotify only", soundcloud: "SoundCloud only" };
  let mode = MODES[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : "both";
  const SC_LOGO = (size = 16) => `<svg viewBox="0 0 24 16" width="${size * 1.5}" height="${size}" fill="#ff5500" aria-hidden="true">
    <path d="M19.4 6.3A6.2 6.2 0 0 0 8.2 3.9v11.6h11.2a4.6 4.6 0 0 0 0-9.2zM6.7 5.3h1v10.2h-1zm-2 1.7h1v8.5h-1zm-2 1.6h1v6.9h-1zM.7 10.2h1v5.3h-1z"/></svg>`;
  const SP_LOGO = (size = 16) =>
    `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="#1ed760" aria-hidden="true">${window.Spicetify?.SVGIcons?.spotify || ""}</svg>`;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const time = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "");

  const style = document.createElement("style");
  style.textContent = `
    #sc-search-mode { position: absolute; left: calc(100% + 8px); top: 4px; height: 40px; z-index: 10; } /* above the SoundCloud frame (5) */
    /* Spotify's top 60px are a window-drag strip (.body-drag-top): without this, Windows takes the click as a window drag */
    #sc-search-mode, #sc-search-mode * { app-region: no-drag; }
    #sc-search-mode > button { height: 40px; min-width: 56px; padding: 0 12px; border: 0; border-radius: 20px; cursor: pointer;
      background: #1f1f1f; color: #b3b3b3; display: flex; align-items: center; gap: 6px; }
    #sc-search-mode > button:hover { background: #2a2a2a; color: #fff; }
    #sc-search-mode [role=menu] { position: absolute; right: 0; top: 46px; background: #282828; border-radius: 4px; padding: 4px;
      box-shadow: 0 16px 24px rgba(0,0,0,.3), 0 6px 8px rgba(0,0,0,.2); min-width: 210px; }
    #sc-search-mode [role=menuitemradio] { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 8px 12px 12px; border: 0;
      background: none; color: #fff; font-size: 14px; text-align: left; cursor: pointer; border-radius: 2px; }
    #sc-search-mode [role=menuitemradio]:hover { background: #3e3e3e; }
    #sc-search-mode [role=menuitemradio][aria-checked=true] { color: #1ed760; }
    #sc-search-mode .check { margin-left: auto; }
    #sc-results { margin: 0 0 32px; padding: 0 var(--content-spacing, 24px); }
    #sc-results h2 { display: flex; align-items: center; gap: 10px; font-size: 24px; font-weight: 700; margin: 8px 0 12px; color: #fff; }
    #sc-results .more { margin-left: auto; font-size: 14px; font-weight: 700; color: #b3b3b3; background: none; border: 0; cursor: pointer; }
    #sc-results .more:hover { color: #fff; text-decoration: underline; }
    #sc-results .row { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 12px; align-items: center; height: 56px;
      padding: 0 16px 0 8px; border-radius: 4px; cursor: pointer; }
    #sc-results .row:hover, #sc-results .row:focus-visible { background: rgba(255,255,255,.1); outline: none; }
    #sc-results img, #sc-results .noart { width: 40px; height: 40px; border-radius: 4px; background: #282828; display: block; }
    #sc-results .t { color: #fff; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #sc-results .t:hover { text-decoration: underline; }
    #sc-results .row.now .t { color: #ff5500; }
    #sc-results .a { color: #b3b3b3; font-size: 14px; display: flex; align-items: center; gap: 6px; min-width: 0; }
    #sc-results .a span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #sc-results .d { color: #b3b3b3; font-size: 14px; }
    #sc-results .note { color: #b3b3b3; font-size: 14px; padding: 8px; }
    #search-dropdown.sc-only ul[role=grid], #search-dropdown.sc-only ul[role=grid] ~ :not(#sc-suggest) { display: none !important; }
    #search-dropdown > #sc-suggest { background: #2a2a2a; border-radius: 8px; }
    #sc-suggest { padding: 8px 0; border-top: 1px solid rgba(255,255,255,.1); }
    #search-dropdown.sc-only #sc-suggest { border-top: 0; }
    #sc-suggest .sh { display: flex; align-items: center; gap: 8px; padding: 6px 16px; color: #fff; font-size: 14px; font-weight: 700; }
    #sc-suggest .srow { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 12px; align-items: center; padding: 6px 16px; cursor: pointer; }
    #sc-suggest .srow:hover { background: rgba(255,255,255,.1); }
    #sc-suggest img, #sc-suggest .noart { width: 48px; height: 48px; border-radius: 4px; background: #282828; display: block; }
    #sc-suggest .st { color: #fff; font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #sc-suggest .sa { color: #b3b3b3; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    #sc-suggest .snote { color: #b3b3b3; font-size: 14px; padding: 6px 16px; }
    .sc-origin { display: inline-flex; vertical-align: middle; margin-right: 6px; }
  `;
  document.head.appendChild(style);
  stops.push(() => style.remove());

  // --- The switch next to the search field ---
  let switcher = null;
  function placeSwitch() {
    const host = document.querySelector(".main-globalNav-searchInputSection");
    if (!host || host.contains(switcher)) return;
    if (switcher) return void host.appendChild(switcher); // Spotify redrew its search area: the same switch goes back
    switcher = document.createElement("div");
    switcher.id = "sc-search-mode";
    switcher.innerHTML = `<button aria-haspopup="menu" aria-expanded="false"></button><div role="menu" hidden aria-label="Search in"></div>`;
    const btn = switcher.querySelector("button"), menu = switcher.querySelector("[role=menu]");
    const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
    btn.onclick = () => { menu.hidden = !menu.hidden; btn.setAttribute("aria-expanded", String(!menu.hidden)); if (!menu.hidden) menu.querySelector("[aria-checked=true]")?.focus(); };
    menu.onclick = (e) => {
      const item = e.target.closest("[data-mode]");
      if (!item) return;
      mode = item.dataset.mode;
      localStorage.setItem(KEY, mode);
      close();
      paintSwitch();
      lastQuery = null; // search again in the new mode
      paintSuggest(); updateSuggest();
      update();
    };
    switcher.onkeydown = (e) => { if (e.key === "Escape") { close(); btn.focus(); } };
    // It sits inside Spotify's search field area: keep Spotify from treating these clicks as "open search".
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "focusin", "keydown"]) switcher.addEventListener(t, (e) => e.stopPropagation());
    const outside = (e) => { if (!switcher.contains(e.target)) close(); };
    document.addEventListener("mousedown", outside);
    stops.push(() => document.removeEventListener("mousedown", outside), () => switcher?.remove());
    host.appendChild(switcher);
    paintSwitch();
  }
  function paintSwitch() {
    const btn = switcher.querySelector("button");
    btn.innerHTML = mode === "both" ? SP_LOGO() + SC_LOGO() : mode === "spotify" ? SP_LOGO() : SC_LOGO();
    btn.setAttribute("aria-label", "Search in: " + MODES[mode]);
    btn.title = "Search in: " + MODES[mode];
    switcher.querySelector("[role=menu]").innerHTML = Object.entries(MODES).map(([m, label]) =>
      `<button role="menuitemradio" data-mode="${m}" aria-checked="${m === mode}">
        ${m === "both" ? SP_LOGO() + SC_LOGO() : m === "spotify" ? SP_LOGO() : SC_LOGO()}<span>${label}</span>
        ${m === mode ? `<svg class="check" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">${window.Spicetify?.SVGIcons?.check || ""}</svg>` : ""}
      </button>`).join("");
  }

  // --- SoundCloud results on Spotify's search page ---
  let chipsHidden = null, lastQuery = null, reqId = 0, results = null, expanded = false, section = null, timer = 0;
  const query = () => {
    const m = (window.Spicetify?.Platform?.History?.location?.pathname || "").match(/^\/search\/([^/]+)\/?$/);
    return m ? decodeURIComponent(m[1]) : null;
  };
  // Searches go to the helper (binding __scSearch) and come back through __scSearchDone.
  const waiting = new Map();
  let nextId = 0;
  window.__scSearchDone = (id, res) => { waiting.get(id)?.(res); waiting.delete(id); };
  stops.push(() => delete window.__scSearchDone);
  const request = (body) => new Promise((done) => {
    if (typeof window.__scSearch !== "function") return done({ error: true });
    const id = ++nextId;
    waiting.set(id, done);
    window.__scSearch(JSON.stringify({ ...body, id }));
    setTimeout(() => waiting.delete(id) && done({ error: true }), 15000);
  });
  const ask = (q, limit) => request({ q, limit });
  window.__scAsk = request; // sc-panel.js asks for track details the same way
  stops.push(() => delete window.__scAsk);

  // The (sticky) header with Spotify's filter chips; its next sibling holds Spotify's results.
  function chipsBlock() {
    const isResults = (n) => !!n && n !== section && (n.offsetHeight > 100 || n.dataset.scHidden !== undefined);
    let e = document.querySelector('.Root__main-view [aria-label="Filter search results"]');
    while (e && !e.matches("main") && !isResults(e.nextElementSibling) && !(e.nextElementSibling === section && isResults(section.nextElementSibling))) e = e.parentElement;
    return e && !e.matches("main") ? e : null; // null until Spotify's results are there
  }
  function showSpotifyResults(show) {
    for (const el of document.querySelectorAll("[data-sc-hidden]")) if (show || !el.isConnected) { el.style.display = ""; el.removeAttribute("data-sc-hidden"); }
    if (show || !section?.isConnected) return;
    for (let el = section.nextElementSibling; el; el = el.nextElementSibling) { el.dataset.scHidden = ""; el.style.display = "none"; }
  }
  function update() {
    placeSwitch();
    const q = query();
    if (mode === "spotify" || !q) {
      section?.remove(); section = null; showSpotifyResults(true); markSpotifySongs(false);
      if (chipsHidden) chipsHidden.style.display = ""; chipsHidden = null;
      return;
    }
    if (q !== lastQuery) {
      lastQuery = q; results = null; expanded = false;
      const id = ++reqId;
      clearTimeout(timer);
      timer = setTimeout(() => ask(q, 20).then((res) => { if (id === reqId) { results = res; renderSection(); } }), 250);
      renderSection();
    }
    const block = chipsBlock();
    if (block && section && block.nextElementSibling !== section) block.after(section);
    if (block && !section) { renderSection(); block.after(section); }
    showSpotifyResults(mode !== "soundcloud");
    markSpotifySongs(mode === "both");
    if (block) { block.style.display = mode === "soundcloud" ? "none" : ""; chipsHidden = block; } // Spotify's filters (Songs, Albums…)
  }
  // With both sources on one page: a green Spotify mark before the artists of Spotify's songs.
  function markSpotifySongs(on) {
    if (!on) return document.querySelectorAll(".sc-origin.sp").forEach((e) => e.remove());
    for (const row of document.querySelectorAll('.Root__main-view [role=row]')) {
      if (!row.querySelector('a[href^="/track/"]') || row.querySelector(".sc-origin.sp")) continue;
      const artists = row.querySelector('a[href^="/artist/"]')?.parentElement;
      artists?.prepend(Object.assign(document.createElement("span"), { className: "sc-origin sp", title: "On Spotify", innerHTML: SP_LOGO(12) }));
    }
  }
  function renderSection() {
    if (!section) {
      section = document.createElement("section");
      section.id = "sc-results";
      section.setAttribute("aria-label", "SoundCloud");
      section.onclick = (e) => {
        if (e.target.closest(".more")) { expanded = !expanded; return renderSection(); }
        const row = e.target.closest(".row");
        if (!row) return;
        if (e.target.closest(".t") && typeof window.__scOpenInTab === "function") return window.__scOpenInTab(row.dataset.url);
        if (typeof window.__scPlay === "function") window.__scPlay(JSON.stringify({ url: row.dataset.url }));
      };
      section.onkeydown = (e) => { if (e.key === "Enter" && e.target.classList.contains("row")) e.target.click(); };
    }
    const all = mode === "soundcloud" || expanded;
    const tracks = results?.tracks || [];
    const playing = window.__scPlayerState?.playing && window.__scPlayerState.url;
    section.innerHTML = `<h2>${SC_LOGO(20)} SoundCloud${!all && tracks.length > 5 ? `<button class="more">Show all</button>` : expanded ? `<button class="more">Show less</button>` : ""}</h2>` + (
      !results ? `<div class="note">Searching SoundCloud…</div>`
      : results.error ? `<div class="note">SoundCloud search is not available right now.</div>`
      : !tracks.length ? `<div class="note">No SoundCloud results.</div>`
      : tracks.slice(0, all ? 20 : 5).map((t) => `
        <div class="row${playing && playing.split("?")[0] === t.url ? " now" : ""}" role="button" tabindex="0" data-url="${esc(t.url)}"
          aria-label="Play ${esc(t.title)} by ${esc(t.artist)} on SoundCloud">
          ${t.artwork ? `<img src="${esc(t.artwork)}" alt="" loading="lazy">` : `<div class="noart"></div>`}
          <div style="min-width:0"><div class="t" title="Open ${esc(t.title)}">${esc(t.title)}</div>
            <div class="a"><span class="sc-origin" title="On SoundCloud">${SC_LOGO(12)}</span><span>${esc(t.artist)}${t.preview ? " · Preview" : ""}</span></div></div>
          <div class="d">${time(t.duration)}</div>
        </div>`).join(""));
  }

  // --- SoundCloud suggestions in Spotify's dropdown while typing ---
  let suggestFor = null, suggest = null, suggestTimer = 0, suggestRes = null;
  const input = () => document.querySelector('input[aria-controls="search-dropdown"]');
  function updateSuggest() {
    const dd = document.getElementById("search-dropdown");
    const q = input()?.value.trim() || "";
    const on = !!dd && !!q && mode !== "spotify";
    dd?.classList.toggle("sc-only", on && mode === "soundcloud");
    if (!on) { suggest?.remove(); return; }
    if (!suggest) {
      suggest = document.createElement("div");
      suggest.id = "sc-suggest";
      suggest.onmousedown = (e) => e.preventDefault(); // keep the field focused, so the dropdown stays open for the click
      suggest.onclick = (e) => {
        const row = e.target.closest(".srow");
        if (!row) return;
        if (typeof window.__scPlay === "function") window.__scPlay(JSON.stringify({ url: row.dataset.url }));
        input()?.blur();
      };
    }
    if (q !== suggestFor) {
      suggestFor = q; suggestRes = null;
      clearTimeout(suggestTimer);
      suggestTimer = setTimeout(() => ask(q, 8).then((res) => { if (q === suggestFor) { suggestRes = res; paintSuggest(); } }), 200);
      paintSuggest();
    }
    // Inside Spotify's scrolling list, right after its suggestions (in SoundCloud-only mode those are hidden).
    const list = dd.querySelector("ul[role=grid]");
    if (list && list.nextElementSibling !== suggest) list.after(suggest);
    else if (!list && suggest.parentElement !== dd) dd.append(suggest);
  }
  function paintSuggest() {
    if (!suggest) return;
    const tracks = (suggestRes?.tracks || []).slice(0, mode === "soundcloud" ? 8 : 4);
    suggest.innerHTML = `<div class="sh">${SC_LOGO(14)} SoundCloud</div>` + (
      !suggestRes ? `<div class="snote">Searching…</div>`
      : suggestRes.error ? `<div class="snote">SoundCloud search is not available right now.</div>`
      : !tracks.length ? `<div class="snote">No SoundCloud results.</div>`
      : tracks.map((t) => `<div class="srow" role="option" data-url="${esc(t.url)}" aria-label="Play ${esc(t.title)} by ${esc(t.artist)} on SoundCloud">
          ${t.artwork ? `<img src="${esc(t.artwork)}" alt="">` : `<div class="noart"></div>`}
          <div style="min-width:0"><div class="st">${esc(t.title)}</div><div class="sa">Song • ${esc(t.artist)}</div></div></div>`).join(""));
  }
  const onType = (e) => { if (e.target?.matches?.('input[aria-controls="search-dropdown"]')) setTimeout(updateSuggest, 0); };
  document.addEventListener("input", onType, true);
  document.addEventListener("focusin", onType, true);
  const navMo = new MutationObserver(() => { placeSwitch(); updateSuggest(); }); // Spotify redraws the search area: put the switch back at once
  const navNow = () => { const n = document.querySelector(".main-globalNav-searchSection"); if (n) navMo.observe(n, { childList: true, subtree: true }); return !!n; };
  const watchNav = navNow() ? 0 : setInterval(() => navNow() && clearInterval(watchNav), 500);
  stops.push(() => document.removeEventListener("input", onType, true), () => document.removeEventListener("focusin", onType, true),
    () => navMo.disconnect(), () => clearInterval(watchNav), () => { suggest?.remove(); document.getElementById("search-dropdown")?.classList.remove("sc-only"); });

  // Spotify re-renders its pages: check on navigation, on page changes and now and then.
  const unlisten = window.Spicetify?.Platform?.History?.listen?.(() => setTimeout(update, 50));
  if (typeof unlisten === "function") stops.push(unlisten);
  let pendingCheck = 0;
  const mo = new MutationObserver(() => { clearTimeout(pendingCheck); pendingCheck = setTimeout(update, 150); });
  const watchMain = () => { const main = document.querySelector(".Root__main-view"); if (main) mo.observe(main, { childList: true, subtree: true }); return !!main; };
  const tryWatch = watchMain() ? 0 : setInterval(() => { if (watchMain()) clearInterval(tryWatch); }, 500);
  const tick = setInterval(update, 1000);
  stops.push(() => mo.disconnect(), () => clearInterval(tryWatch), () => clearInterval(tick), () => { section?.remove(); showSpotifyResults(true); markSpotifySongs(false); });
  update();
})();
