# Dev tool: shows which programs are making sound right now (peak level per audio session, like the Volume Mixer).
# Usage: powershell -File audiopeak.ps1 [seconds]
param([int]$Seconds = 3)
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Collections.Generic;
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
interface IAudioSessionControl2 { int a(); int b(); int c(); int d(); int e(); int f(); int g(); int h(); int i(); int j(); int k(); int GetProcessId(out uint pid); }
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064")]
interface IAudioMeterInformation { int GetPeakValue(out float peak); }
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8")]
interface ISimpleAudioVolume { int SetMasterVolume(float l, ref Guid g); int GetMasterVolume(out float l); int SetMute(bool m, ref Guid g); int GetMute(out bool m); }
public static class Peaks {
  public static Dictionary<uint, string> Mixer = new Dictionary<uint, string>();
  public static Dictionary<uint, float> Read() {
    var res = new Dictionary<uint, float>();
    var en = (IMMDeviceEnumerator)new MMDeviceEnumerator(); IMMDevice dev; en.GetDefaultAudioEndpoint(0, 1, out dev);
    var iid = typeof(IAudioSessionManager2).GUID; object o; dev.Activate(ref iid, 23, IntPtr.Zero, out o);
    IAudioSessionEnumerator se; ((IAudioSessionManager2)o).GetSessionEnumerator(out se); int n; se.GetCount(out n);
    for (int i = 0; i < n; i++) { object s; se.GetSession(i, out s); uint pid; ((IAudioSessionControl2)s).GetProcessId(out pid);
      float p; ((IAudioMeterInformation)s).GetPeakValue(out p);
      float lv; bool mu; ((ISimpleAudioVolume)s).GetMasterVolume(out lv); ((ISimpleAudioVolume)s).GetMute(out mu); Mixer[pid] = Math.Round(lv * 100) + "%" + (mu ? " MUTED" : ""); float old; res[pid] = res.TryGetValue(pid, out old) ? Math.Max(old, p) : p; }
    return res;
  }
}
'@
$max = @{}; $info = @{}
for ($t = 0; $t -lt $Seconds * 10; $t++) { foreach ($kv in [Peaks]::Read().GetEnumerator()) { if (-not $max.ContainsKey($kv.Key) -or $kv.Value -gt $max[$kv.Key]) { $max[$kv.Key] = $kv.Value }; if (-not $info.ContainsKey($kv.Key)) { $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($kv.Key)" -ErrorAction SilentlyContinue; $parent = if ($p) { Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)" -ErrorAction SilentlyContinue }; $info[$kv.Key] = @($p.Name, $(if ("$($p.CommandLine)$($parent.CommandLine)" -match "login-browser") { "login-browser" } else { "" })) } }; Start-Sleep -Milliseconds 100 }
$max.GetEnumerator() | Where-Object { $_.Key -ne 0 } | ForEach-Object {
  [pscustomobject]@{ pid = $_.Key; name = $info[$_.Key][0]; profile = $info[$_.Key][1]; peak = [math]::Round($_.Value, 3); mixer = [Peaks]::Mixer[$_.Key] }
} | Sort-Object peak -Descending | Format-Table -AutoSize


