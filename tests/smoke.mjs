import test from "node:test";
import assert from "node:assert/strict";

const origin = process.env.APP_URL || "http://127.0.0.1:3217";

for (const path of [
  "/",
  "/read",
  "/mushaf",
  "/audio",
  "/hafazan",
  "/tadarus",
  "/prayer-times",
  "/lock",
  "/sw.js",
  "/manifest.webmanifest",
]) {
  test("Active route " + path + " returns 200", async () => {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    if (path === "/") {
      const html = await response.text();
      assert.match(html, /Al-Quran/);
      assert.match(html, /Tadarus Groups/);
      assert.match(html, /Prayer Times/);
      assert.doesNotMatch(html, /Opening myMuslim…/);
      assert.match(html, /Set prayer area/);
    }
    if (path === "/tadarus") {
      const html = await response.text();
      assert.match(html, /Tadarus Groups/);
    }
    if (path === "/prayer-times") {
      const html = await response.text();
      assert.match(html, /Prayer times/);
      assert.match(html, /Adzan reminder/);
    }
    if (path === "/lock") {
      const html = await response.text();
      assert.match(html, /Recitation Phone Lock/);
      assert.match(html, /Emergency Call/);
    }
    if (path === "/manifest.webmanifest") {
      const manifest = await response.json();
      assert.match(manifest.description, /Al-Quran/);
      assert.doesNotMatch(manifest.description, /daily ibadah/);
    }
  });
}

for (const removed of ["/learn", "/studio", "/family-hafazan"]) {
  test("Removed route " + removed + " returns 404", async () => {
    const response = await fetch(origin + removed);
    assert.equal(response.status, 404);
  });
}

test("Recitation capability endpoint reports availability without leaking provider", async () => {
  const r = await fetch(origin + "/api/recitation");
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(typeof data.cloudAvailable, "boolean");
  assert.equal("provider" in data, false);
});

test("Unknown prayer zones are rejected", async () => {
  assert.equal(
    (await fetch(origin + "/api/prayer-times?zone=BAD")).status,
    400,
  );
});

test("Home and inner pages share dedicated 4-tab primary navigation", async () => {
  for (const path of [
    "/",
    "/read",
    "/read?juz=2",
    "/hafazan",
    "/tadarus",
    "/prayer-times",
    "/lock",
  ]) {
    const html = await (await fetch(origin + path)).text();
    const primary =
      html.match(/<nav aria-label="Primary">([\s\S]*?)<\/nav>/)?.[1] ?? "";
    assert.deepEqual(
      Array.from(primary.matchAll(/href="([^"]+)"/g), (m) => m[1]),
      ["/read", "/hafazan", "/tadarus", "/prayer-times"],
      path,
    );
  }
});
