# Started by helper.js: keeps the invisible SoundCloud player at the same Windows mixer level (and mute) as Spotify.
# Only touches the player's own Edge processes (profile "login-browser"), never your normal Edge.
# Stops by itself when the helper exits.
param([int]$HelperPid)
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Collections.Generic; using System.Diagnostics;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator {}
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
interface IMMDeviceEnumerator { int NotImpl1(); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice dev); }
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("D666063F-1587-4E43-81F1-B948E807363F")]
interface IMMDevice { int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F")]
interface IAudioSessionManager2 { int NotImpl1(); int NotImpl2(); int GetSessionEnumerator(out IAudioSessionEnumerator e); }
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8")]
interface IAudioSessionEnumerator { int GetCount(out int c); int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object s); }
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d")]
interface IAudioSessionControl2 { int GetState(out int s); int b(); int c(); int d(); int e(); int f(); int g(); int h(); int i(); int j(); int k(); int GetProcessId(out uint pid); }
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8")]
interface ISimpleAudioVolume { int SetMasterVolume(float l, ref Guid g); int GetMasterVolume(out float l); int SetMute(bool m, ref Guid g); int GetMute(out bool m); }
public static class Mix {
  static List<KeyValuePair<uint, object>> Sessions() {
    var res = new List<KeyValuePair<uint, object>>();
    var en = (IMMDeviceEnumerator)new MMDeviceEnumerator(); IMMDevice dev; en.GetDefaultAudioEndpoint(0, 1, out dev);
    var iid = typeof(IAudioSessionManager2).GUID; object o; dev.Activate(ref iid, 23, IntPtr.Zero, out o);
    IAudioSessionEnumerator se; ((IAudioSessionManager2)o).GetSessionEnumerator(out se); int n; se.GetCount(out n);
    for (int i = 0; i < n; i++) { object s; se.GetSession(i, out s); uint pid; ((IAudioSessionControl2)s).GetProcessId(out pid);
      res.Add(new KeyValuePair<uint, object>(pid, s)); }
    return res;
  }
  public static uint[] Pids() { var l = new List<uint>(); foreach (var s in Sessions()) l.Add(s.Key); return l.ToArray(); }
  // Spotify has several sound sessions (its main process and its audio service) and the mixer may move only one
  // of them, so Spotify's level is the session that changed last; until one changes, the one that is playing.
  static Dictionary<uint, float> seenV = new Dictionary<uint, float>();
  static Dictionary<uint, bool> seenM = new Dictionary<uint, bool>();
  static float level = -1; static bool muted;
  // pids, levels, mutes and "playing" of Spotify's sessions now; updates level/muted. Pure apart from the fields above.
  public static void Pick(uint[] pids, float[] vs, bool[] ms, bool[] active) {
    bool anyKnown = false;
    for (int i = 0; i < pids.Length; i++) {
      float pv; bool pm;
      if (seenV.TryGetValue(pids[i], out pv)) {
        anyKnown = true;
        if (Math.Abs(vs[i] - pv) > 0.005) level = vs[i];
        if (seenM.TryGetValue(pids[i], out pm) && pm != ms[i]) muted = ms[i];
      }
    }
    if (!anyKnown && pids.Length > 0) { // first look, or Spotify restarted: start from the playing session
      int pick = 0; for (int i = 0; i < pids.Length; i++) if (active[i]) { pick = i; break; }
      level = vs[pick]; muted = ms[pick];
    }
    seenV.Clear(); seenM.Clear();
    for (int i = 0; i < pids.Length; i++) { seenV[pids[i]] = vs[i]; seenM[pids[i]] = ms[i]; }
    if (pids.Length == 0) level = -1;
  }
  public static float Level { get { return level; } }
  public static bool Muted { get { return muted; } }
  public static void Reset() { seenV.Clear(); seenM.Clear(); level = -1; muted = false; }
  // Copies Spotify's level to the player's sessions; returns what it did, or "" if nothing changed.
  public static string Sync(HashSet<uint> player) {
    var all = Sessions();
    var pids = new List<uint>(); var vs = new List<float>(); var ms = new List<bool>(); var act = new List<bool>();
    foreach (var s in all) {
      string name; try { name = Process.GetProcessById((int)s.Key).ProcessName; } catch { continue; }
      if (name != "Spotify") continue;
      float v; bool m; int st; ((ISimpleAudioVolume)s.Value).GetMasterVolume(out v); ((ISimpleAudioVolume)s.Value).GetMute(out m);
      ((IAudioSessionControl2)s.Value).GetState(out st);
      pids.Add(s.Key); vs.Add(v); ms.Add(m); act.Add(st == 1); // 1 = AudioSessionStateActive
    }
    Pick(pids.ToArray(), vs.ToArray(), ms.ToArray(), act.ToArray());
    if (level < 0) return ""; // Spotify has no sound session (not running)
    float vol = level; bool mute = muted;
    string done = ""; var g = Guid.Empty;
    foreach (var kv in all) {
      if (!player.Contains(kv.Key)) continue;
      var s = new KeyValuePair<uint, ISimpleAudioVolume>(kv.Key, (ISimpleAudioVolume)kv.Value);
      float v; bool m; s.Value.GetMasterVolume(out v); s.Value.GetMute(out m);
      if (Math.Abs(v - vol) > 0.005) { s.Value.SetMasterVolume(vol, ref g); done = "level " + Math.Round(vol * 100) + "%"; }
      if (m != mute) { s.Value.SetMute(mute, ref g); done += " mute " + mute; }
    }
    return done;
  }
}
'@
if (-not $HelperPid) { return } # dot-sourced by test\volume-sync.test.ps1: types only
$player = New-Object 'System.Collections.Generic.HashSet[uint32]'
$known = @{}
while (Get-Process -Id $HelperPid -ErrorAction SilentlyContinue) {
  try {
    foreach ($id in [Mix]::Pids()) {
      if ($known.ContainsKey($id)) { continue }
      $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue
      $parent = if ($p) { Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)" -ErrorAction SilentlyContinue }
      $known[$id] = $true
      if ($p.Name -eq "msedge.exe" -and "$($p.CommandLine) $($parent.CommandLine)" -match "spotify-soundcloud\\login-browser") { [void]$player.Add($id) }
    }
    $done = [Mix]::Sync($player)
    if ($done) { "volume sync: $done" }
  } catch { "volume sync error: $($_.Exception.Message)" }
  Start-Sleep -Seconds 1
}
