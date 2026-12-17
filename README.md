# SoundCloud in Spotify

The full soundcloud.com as a tab in Spotify (SoundCloud icon at the top left, next to Marketplace).

## How it works
- `helper.js` runs hidden in the background (it starts when you log in to Windows).
- When Spotify starts, the helper restarts it once, within a few seconds, with a local debug port (`--remote-debugging-port=9222`).
  It only does this for a Spotify that started less than a minute ago, so music that's already playing is never interrupted.
- Through that port it removes SoundCloud's "don't embed me" header and fixes SoundCloud's cookies, so the site can run inside Spotify.
- The tab itself is a Spicetify custom app in `spicetify-app\`. `%APPDATA%\spicetify\CustomApps\soundcloud` is a link (junction) to that folder,
  so edit it here, then run `spicetify apply`. On a new PC: `New-Item -ItemType Junction -Path "$env:APPDATA\spicetify\CustomApps\soundcloud" -Target "<repo>\spicetify-app"`.
  SoundCloud stays loaded when you switch to another Spotify page, so music keeps playing.
- `spotify-look.css` makes SoundCloud look like Spotify (Spotify's font and greys, thin scrollbars, no upsell banners or footer).
  The helper puts it into every SoundCloud page; after editing it, restart the helper.
- While the tab is open, Spotify's Now Playing panel is closed to give SoundCloud room; it reopens when you leave the tab.
- **Signing in:** Spotify blocks popups, which SoundCloud's Google/Apple/Facebook sign-in needs. When you click one of
  those buttons, the helper opens a small Microsoft Edge window with SoundCloud's sign-in instead. Sign in there; the window
  closes by itself and the tab reloads signed in (the helper copies SoundCloud's login cookies into Spotify).
  Email + password sign-in works directly in the tab. The Edge window uses its own profile in
  `%LOCALAPPDATA%\spotify-soundcloud\login-browser` (delete that folder to forget that login).
- **Playing music:** Spotify's built-in browser can't decode most SoundCloud audio (AAC, and the DRM-protected tracks).
  So the sound comes from an invisible Microsoft Edge (headless, same profile as the sign-in) that the helper starts
  and stops together with Spotify. Play buttons in the tab (`play-intercept.js`) send the track or playlist there,
  and the volume in the Windows mixer follows Spotify's (`volume-sync.ps1`).
- **One player bar:** whoever starts playing last, Spotify or SoundCloud, is the active source, and the other one
  pauses. While SoundCloud is active, its controls take the place of Spotify's own bar at the bottom, on every page
  (`sc-bar.js`, put into Spotify's page by the helper): play/pause, previous, next, seek, shuffle, repeat, like,
  and Spotify's volume, which SoundCloud follows. Clicking the title opens the track big in the SoundCloud tab.
- SoundCloud links that would open a new window open in the tab instead (Spotify would hand them to your browser).
- **Waveform:** on a track page in the tab, the played part of the waveform turns orange; clicking it seeks the player.
- **One search:** Spotify's search field also searches SoundCloud (`sc-search.js`; the helper asks SoundCloud's search
  through the signed-in invisible player). A switch right of the search field picks Spotify + SoundCloud, Spotify only or
  SoundCloud only. SoundCloud tracks show under the filter chips with an orange cloud, Spotify songs get a green mark.
  Click a row to play it, the title to open it in the tab. SoundCloud's own search field in the tab is hidden.
  While typing, SoundCloud suggestions show in Spotify's dropdown (only those, in SoundCloud-only mode).
- If the helper isn't running, the tab falls back to a simple "paste a SoundCloud link" player.

## After a Spotify update
Run `spicetify backup apply` (as for all of Spicetify).

## Turn it off
- Stop the autostart: `Remove-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run -Name SoundCloudInSpotify`
- Stop the running helper: end the `node.exe` process that runs `helper.js` in Task Manager (Details tab).
- Remove the tab: `spicetify config custom_apps soundcloud-` then `spicetify apply`

## Good to know
- While Spotify runs with the debug port, other programs on this PC can control Spotify (it is local only, not reachable from the internet).
  The same goes for the Edge sign-in window (port 9224) while it is open, and the invisible player (port 9225) while Spotify runs.
- Log: `helper.log` in this folder (cleared on each start).
- Tests: `node test\headers.test.js`. With Spotify and the helper running (and signed in): `node test\player.test.js`,
  `node test\miniplayer.test.js`, `node test\onebar.test.js` (these play music; pause Spotify first). The other files in `test\` are tools for checking Spotify while it runs.
