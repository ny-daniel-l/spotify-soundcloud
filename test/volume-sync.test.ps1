# Tests how volume-sync.ps1 picks Spotify's level from its several sound sessions.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File test\volume-sync.test.ps1
. "$PSScriptRoot\..\volume-sync.ps1" # no -HelperPid: loads the types only
$fail = 0
function Test-Pick($name, $pids, $vs, $ms, $active, $level, $muted) {
  [Mix]::Pick([uint32[]]$pids, [float[]]$vs, [bool[]]$ms, [bool[]]$active)
  $ok = ([Math]::Abs([Mix]::Level - $level) -lt 0.001) -and ([Mix]::Muted -eq $muted)
  if (-not $ok) { $script:fail++ }
  "{0} {1} (level {2}, muted {3})" -f ($(if ($ok) { "ok  " } else { "FAIL" })), $name, [Mix]::Level, [Mix]::Muted
}
[Mix]::Reset()
Test-Pick "first look: the playing session counts" @(1, 2) @(1.0, 0.5) @($false, $false) @($false, $true) 0.5 $false
Test-Pick "mixer moves only the idle session" @(1, 2) @(0.3, 0.5) @($false, $false) @($false, $true) 0.3 $false
Test-Pick "nothing changes: level stays" @(1, 2) @(0.3, 0.5) @($false, $false) @($false, $true) 0.3 $false
Test-Pick "mixer moves the other session" @(1, 2) @(0.3, 0.8) @($false, $false) @($false, $true) 0.8 $false
Test-Pick "mute on one session only" @(1, 2) @(0.3, 0.8) @($false, $true) @($false, $true) 0.8 $true
Test-Pick "unmute" @(1, 2) @(0.3, 0.8) @($false, $false) @($false, $true) 0.8 $false
Test-Pick "Spotify restarted: new sessions" @(7, 8) @(0.6, 0.4) @($false, $false) @($true, $false) 0.6 $false
Test-Pick "Spotify closed" @() @() @() @() -1 $false
if ($fail) { "$fail failed"; exit 1 } else { "all passed" }
