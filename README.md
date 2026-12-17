<div align="center">

<img src="docs/readme/banner.svg" width="100%" alt="SoundCloud in Spotify: the whole soundcloud.com as a tab inside Spotify, with one search, one player bar and one Now Playing" />

[![Release](https://img.shields.io/github/v/release/ny-daniel-l/spotify-soundcloud?style=for-the-badge&color=ff5500&label=release)](https://github.com/ny-daniel-l/spotify-soundcloud/releases/latest)
[![Spicetify](https://img.shields.io/badge/Spicetify-custom%20app-1ed760?style=for-the-badge&logo=spotify&logoColor=white)](https://spicetify.app)
[![SoundCloud](https://img.shields.io/badge/SoundCloud-full%20site-ff5500?style=for-the-badge&logo=soundcloud&logoColor=white)](https://soundcloud.com)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=for-the-badge&logo=windows&logoColor=white)](#-setup)

[![Node.js](https://img.shields.io/badge/Node.js-no%20dependencies-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](helper.js)
[![Chrome DevTools Protocol](https://img.shields.io/badge/CDP-port%209222-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#-how-it-works)
[![Microsoft Edge](https://img.shields.io/badge/Edge-invisible%20player-0078D7?style=flat-square&logo=microsoftedge&logoColor=white)](#-how-it-works)

**The full soundcloud.com as a tab in Spotify**: the SoundCloud icon sits at the top left, next to Marketplace.
Search both at once, play both from **one player bar**, see both in **one Now Playing**, and never leave Spotify.

[Latest release](https://github.com/ny-daniel-l/spotify-soundcloud/releases/latest) · [Features](#-what-you-get) · [How it works](#-how-it-works) · [Setup](#-setup) · [Turn it off](#-turn-it-off) · [Good to know](#-good-to-know)

</div>

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt="" /></p>

## ✨ What you get

<table>
<tr>
<td width="33%" valign="top">

### ☁️ All of SoundCloud
The real soundcloud.com, not a stripped-down player: your feed, likes,
playlists and comments. It **stays loaded** when you switch to another
Spotify page, so music keeps playing. Links that would open a new window
open **in the tab** instead.

</td>
<td width="33%" valign="top">

### 🔎 One search
Spotify's search field **also searches SoundCloud**. A switch next to it
picks **Spotify + SoundCloud**, **Spotify only** or **SoundCloud only**.
SoundCloud tracks get an **orange cloud**, Spotify songs a **green mark**,
and SoundCloud suggestions show while you type.

</td>
<td width="33%" valign="top">

### 🎚 One player bar
Whoever starts playing **last** wins, and the other one **pauses**. While
SoundCloud plays, its controls take over Spotify's bar on every page:
play/pause, previous, next, seek, shuffle, repeat, like and volume.

</td>
</tr>
<tr>
<td valign="top">

### 🌊 Live waveform
On a track page, the played part of the waveform **turns orange**, and
**clicking it seeks** the player.

</td>
<td valign="top">

### 🎨 Looks like Spotify
SoundCloud gets Spotify's **font and greys**, thin scrollbars, and no
upsell banners or footer. Spotify's Now Playing panel steps aside while
the tab is open.

</td>
<td valign="top">

### 🔐 Sign-in that works
Google, Apple and Facebook sign-in need popups, which Spotify blocks.
Click one and a small **Edge window** opens with SoundCloud's sign-in;
it closes by itself and the tab reloads **signed in**.

</td>
</tr>
<tr>
<td valign="top">

### 💿 SoundCloud Now Playing
While SoundCloud plays, the panel on the right shows the **SoundCloud
track**: big cover, like, plays and likes, **about the artist** and
**related tracks** you can play with one click.

</td>
<td valign="top">

### 🖥 Big view
The button at the top right of that panel opens a **big view**: huge cover,
blurred background and the track's **waveform** with its **timed comments**,
like on SoundCloud. Hover, click or drag to seek, arrow keys skip 5 s.
Comments can be **turned off**, the waveform speed is yours to pick
(**Smooth / Normal / Light**), and the controls **fade out** while Spotify
isn't focused. It stays open when Spotify takes over and shows Spotify's
song. **Esc** closes it.

</td>
<td valign="top">

### 🎧 Every track plays
Spotify's built-in browser can't play most SoundCloud audio (AAC and
protected tracks). Here it plays in an **invisible Edge**, and its volume
in the Windows mixer **follows Spotify's**.

</td>
</tr>
</table>

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt="" /></p>

## 🧩 How it works

```mermaid
flowchart LR
  H["🛠 helper.js<br/>hidden, starts with Windows"] -- "restarts a fresh Spotify once<br/>with --remote-debugging-port=9222" --> S["🟢 Spotify<br/>+ Spicetify tab"]
  H -- "fixes headers and cookies,<br/>adds spotify-look.css" --> T["☁️ SoundCloud tab<br/>spicetify-app/"]
  T -- "play clicks<br/>(play-intercept.js)" --> E["🔊 Invisible Edge<br/>plays the audio"]
  H -- "starts / stops with Spotify" --> E
  B["🎚 sc-bar.js<br/>one player bar"] -- controls --> E
  S --- B
  S --- N["💿 sc-panel.js<br/>Now Playing"]
  N -- "opens" --> V["🖥 sc-big.js<br/>big view"]
  V -- controls --> E
  L["🔐 Edge sign-in window"] -- "login cookies" --> T
```

- **The helper.** `helper.js` runs hidden in the background and starts when you log in to Windows. When Spotify
  starts, the helper restarts it once, within a few seconds, with a local debug port
  (`--remote-debugging-port=9222`). It only does this for a Spotify that started **less than a minute ago**, so
  music that's already playing is never interrupted. Through that port it removes SoundCloud's "don't embed me"
  header and fixes SoundCloud's cookies, so the site can run inside Spotify.
- **The tab** is a Spicetify custom app in [`spicetify-app/`](spicetify-app). `%APPDATA%\spicetify\CustomApps\soundcloud`
  is a link (junction) to that folder, so edit it here, then run `spicetify apply`.
- **The look.** [`spotify-look.css`](spotify-look.css) is put into every SoundCloud page by the helper; after editing it,
  restart the helper.
- **Playing music.** Spotify's built-in browser can't decode most SoundCloud audio (AAC, and the DRM-protected
  tracks). So the sound comes from an **invisible Microsoft Edge** (headless, same profile as the sign-in) that the
  helper starts and stops together with Spotify. Play buttons in the tab ([`play-intercept.js`](play-intercept.js))
  send the track or playlist there, and the volume in the Windows mixer follows Spotify's
  ([`volume-sync.ps1`](volume-sync.ps1)).
- **One player bar.** [`sc-bar.js`](sc-bar.js) is put into Spotify's page by the helper. Clicking the title opens the
  track big in the SoundCloud tab.
- **One search.** [`sc-search.js`](sc-search.js) asks SoundCloud's search through the signed-in invisible player.
  Click a row to play it, or the title to open it in the tab. SoundCloud's own search field in the tab is hidden.
- **Now Playing panel.** [`sc-panel.js`](sc-panel.js) lies over Spotify's Now Playing panel while SoundCloud is active;
  the helper gets the track, its uploader and related tracks from SoundCloud's API through the invisible player.
- **Big view.** [`sc-big.js`](sc-big.js) draws the waveform (SoundCloud's own samples, fetched with the track
  details) on a canvas, repainted only when something moved (Smooth 60 fps, Normal 30, Light 8); with Spotify
  active it shows Spotify's song and controls Spotify.
- **Signing in.** Email + password sign-in works directly in the tab. The Edge sign-in window uses its own profile
  in `%LOCALAPPDATA%\spotify-soundcloud\login-browser` (delete that folder to forget that login). The helper
  copies SoundCloud's login cookies into Spotify.
- **Fallback.** If the helper isn't running, the tab falls back to a simple "paste a SoundCloud link" player.

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt="" /></p>

## 🚀 Setup

<details open>
<summary><b>On a new PC</b></summary>

You need [Spotify desktop](https://www.spotify.com/download) with [Spicetify](https://spicetify.app),
[Node.js](https://nodejs.org) and Microsoft Edge (built into Windows).

```powershell
# 1. link the tab into Spicetify
New-Item -ItemType Junction -Path "$env:APPDATA\spicetify\CustomApps\soundcloud" -Target "<repo>\spicetify-app"
spicetify config custom_apps soundcloud
spicetify apply

# 2. start the helper with Windows, hidden
Set-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run -Name SoundCloudInSpotify `
  -Value 'conhost.exe --headless "C:\Program Files\nodejs\node.exe" "<repo>\helper.js"'
```

Then log out and back in to Windows (or start that command once yourself) and open Spotify.

</details>

<details>
<summary><b>After a Spotify update</b></summary>

Run `spicetify backup apply` (as for all of Spicetify).

</details>

## 🛑 Turn it off

| What | How |
|---|---|
| Stop the autostart | `Remove-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run -Name SoundCloudInSpotify` |
| Stop the running helper | End the `node.exe` process that runs `helper.js` in Task Manager (Details tab) |
| Remove the tab | `spicetify config custom_apps soundcloud-` then `spicetify apply` |

<p align="center"><img src="docs/readme/divider.svg" width="100%" alt="" /></p>

## 🔒 Good to know

> [!IMPORTANT]
> While Spotify runs with the debug port, **other programs on this PC can control Spotify**. It is local only,
> not reachable from the internet. The same goes for the Edge sign-in window (port 9224) while it is open, and the
> invisible player (port 9225) while Spotify runs.

- **Not there yet:** autoplay of a SoundCloud queue inside Spotify's own queue. SoundCloud continues with its own
  next track.
- **Log:** `helper.log` in this folder (cleared on each start).
- **Tests:** `node test\headers.test.js` and `powershell -ExecutionPolicy Bypass -File test\volume-sync.test.ps1`. With Spotify and the helper running (and signed in):
  `node test\player.test.js`, `node test\miniplayer.test.js`, `node test\onebar.test.js`
  (these play music, so pause Spotify first). The other files in [`test/`](test) are tools for checking Spotify
  while it runs.

<details>
<summary><b>Files</b></summary>

```
helper.js           the background helper: debug port, headers, cookies, sign-in, invisible player
spicetify-app/      the SoundCloud tab (Spicetify custom app)
spotify-look.css    makes SoundCloud look like Spotify
play-intercept.js   catches play clicks in the tab and sends them to the invisible player
sc-bar.js           SoundCloud's controls inside Spotify's player bar
sc-search.js        SoundCloud results and suggestions in Spotify's search
sc-panel.js         the SoundCloud track in Spotify's Now Playing panel
sc-big.js           the big view: huge cover, waveform with timed comments
volume-sync.ps1     the player's Windows mixer level follows Spotify
test/               tests and tools for checking Spotify while it runs
```

</details>

<sub>An independent hobby project, not made or endorsed by Spotify, SoundCloud or Spicetify.</sub>

<p align="center"><img src="docs/readme/footer.svg" width="60%" alt="An equalizer, half Spotify green and half SoundCloud orange: made for late-night crate digging" /></p>
