const assert = require("assert");
const { cleanHeaders, crossSiteCookie, argsOf, addLook, isScCookie, toSpotifyCookie, isItemUrl } = require("../helper");

assert.ok(isItemUrl("https://soundcloud.com/ninesomnia/makaveli"));
assert.ok(isItemUrl("https://soundcloud.com/buzzing-playlists/sets/buzzing-pop"));
for (const bad of ["https://evil.com/a/b", "https://soundcloud.com.evil.com/a/b", "https://soundcloud.com/a", "javascript:alert(1)//soundcloud.com/a/b",
  "https://soundcloud.com/a/b?x=1", "https://soundcloud.com/a/b/c/d", 42, undefined]) assert.ok(!isItemUrl(bad), String(bad));

assert.ok(isScCookie({ domain: ".soundcloud.com" }) && isScCookie({ domain: "secure.soundcloud.com" }));
assert.ok(!isScCookie({ domain: ".google.com" }) && !isScCookie({ domain: "evilsoundcloud.com" }));
assert.deepStrictEqual(
  toSpotifyCookie({ name: "oauth_token", value: "t", domain: ".soundcloud.com", path: "/", httpOnly: false, secure: false, sameSite: "Lax", expires: 1900000000, size: 12 }),
  { name: "oauth_token", value: "t", domain: ".soundcloud.com", path: "/", httpOnly: false, secure: true, sameSite: "None", expires: 1900000000 });
assert.strictEqual("expires" in toSpotifyCookie({ name: "s", value: "1", domain: "soundcloud.com", path: "/", httpOnly: true, expires: -1 }), false);

const page = addLook("<html><head><title>x</title></HEAD><body></body></html>");
assert.match(page, /<title>x<\/title><style id="spotify-look">[\s\S]*SpotifyMixUI[\s\S]*<\/style><\/HEAD><body>/);
assert.strictEqual(addLook("no head here"), "no head here");

assert.deepStrictEqual(argsOf('"C:\\Users\\X\\AppData\\Roaming\\Spotify\\Spotify.exe" --autostart --minimized'), ["--autostart", "--minimized"]);
assert.deepStrictEqual(argsOf("C:\\Users\\X\\AppData\\Roaming\\Spotify\\spotify.exe"), []);
assert.deepStrictEqual(argsOf('"C:\\Program Files\\Spotify.exe"  --uri=spotify:track:1 '), ["--uri=spotify:track:1"]);

assert.strictEqual(crossSiteCookie("sc_theme=dark; path=/; SameSite=Lax"), "sc_theme=dark; path=/; SameSite=None; Secure");
assert.strictEqual(crossSiteCookie("a=1; Secure; samesite=strict; HttpOnly"), "a=1; HttpOnly; SameSite=None; Secure");
assert.strictEqual(crossSiteCookie("a=1"), "a=1; SameSite=None; Secure");

const out = cleanHeaders([
  { name: "X-Frame-Options", value: "SAMEORIGIN" },
  { name: "Content-Security-Policy", value: "default-src 'self'; frame-ancestors 'self'; img-src *" },
  { name: "content-security-policy", value: "frame-ancestors 'none'" },
  { name: "Content-Type", value: "text/html" },
  { name: "content-encoding", value: "gzip" },
  { name: "set-cookie", value: "x=1; Path=/" },
]);
assert.deepStrictEqual(out, [
  { name: "Content-Security-Policy", value: "default-src 'self'; img-src *" },
  { name: "Content-Type", value: "text/html" },
  { name: "set-cookie", value: "x=1; Path=/; SameSite=None; Secure" },
]);
console.log("headers test passed");

const { isPlaying } = require("../helper");
const st = (url, playing = true) => ({ url, playing });
assert.ok(isPlaying(st("https://soundcloud.com/ninesomnia/makaveli"), "/ninesomnia/makaveli"));
assert.ok(!isPlaying(st("https://soundcloud.com/ninesomnia/makaveli", false), "/ninesomnia/makaveli"));
assert.ok(!isPlaying(st("https://soundcloud.com/nine-vicious-vault/homage"), "/ninesomnia/makaveli"));
assert.ok(isPlaying(st("https://soundcloud.com/a/b?in=user/sets/my-list"), "/user/sets/my-list"));
assert.ok(isPlaying(st("https://soundcloud.com/a/b?in_system_playlist=personalized-tracks%3A%3Adani%3A12"), "/discover/sets/personalized-tracks::dani:12"));
assert.ok(!isPlaying(st(""), "/a/b"));
console.log("isPlaying test passed");
