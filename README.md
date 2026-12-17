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
- If the helper isn't running, the tab falls back to a simple "paste a SoundCloud link" player.

## After a Spotify update
Run `spicetify backup apply` (as for all of Spicetify).

## Turn it off
- Stop the autostart: `Remove-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run -Name SoundCloudInSpotify`
- Stop the running helper: end the `node.exe` process that runs `helper.js` in Task Manager (Details tab).
- Remove the tab: `spicetify config custom_apps soundcloud-` then `spicetify apply`

## Good to know
- While Spotify runs with the debug port, other programs on this PC can control Spotify (it is local only, not reachable from the internet).
  The same goes for the Edge sign-in window (port 9224) while it is open.
- Log: `helper.log` in this folder (cleared on each start).
- Tests: `node test\headers.test.js`. The other files in `test\` are tools for checking Spotify while it runs.
