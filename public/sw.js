const CACHE = "myMuslim-v23";
const SHELL = [
  "/",
  "/read",
  "/mushaf",
  "/audio",
  "/hafazan",
  "/prayer-times",
  "/sky.svg",
  "/quran.svg",
  "/manifest.webmanifest",
  "/icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      for (const url of [
        "/",
        "/read",
        "/mushaf",
        "/audio",
        "/hafazan",
        "/prayer-times",
      ]) {
        const html = await (await cache.match(url)).text();
        const files = new Set(
          Array.from(
            html.matchAll(
              /(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g,
            ),
            (match) => match[1],
          ),
        );
        await cache.addAll([...files]);
      }
      const fonts = await cache.keys();
      for (const request of fonts.filter((r) => r.url.endsWith(".css"))) {
        const css = await (await cache.match(request)).text();
        const urls = Array.from(
          css.matchAll(/url\(["']?([^"'()]+\.woff2)["']?\)/g),
          (m) => new URL(m[1], request.url),
        );
        await Promise.all(
          urls
            .filter((u) => u.origin === self.location.origin)
            .map((u) => cache.add(u.href).catch(() => {})),
        );
      }
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (
          key === "quran-companion-v1" ||
          (key.startsWith("myMuslim-") && key !== CACHE)
        )
          await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    (url.pathname.startsWith("/api/") &&
      url.pathname !== "/api/prayer-times") ||
    request.headers.has("range") ||
    request.headers.has("rsc")
  )
    return;
  if (
    url.origin !== self.location.origin &&
    !["api.mp3quran.net", "api.alquran.cloud", "api.quran.com"].includes(
      url.hostname,
    )
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request);
        if (response.ok && response.status === 200)
          await cache.put(request, response.clone()).catch(() => {});
        return response;
      } catch {
        return (
          (await cache.match(request)) ||
          (request.mode === "navigate" && (await cache.match(url.pathname))) ||
          (request.mode === "navigate"
            ? await cache.match("/")
            : Response.error())
        );
      }
    })(),
  );
});

self.addEventListener("push", (event) => {
  const { kind, tag, prayer, time, lead } = event.data?.json() || {};
  const prayerBody = prayer
    ? lead > 0
      ? `${prayer} in ${lead} min (${time}) — tap to open Adzan.`
      : `Waktu ${prayer}${time ? " (" + time + ")" : ""} — tap to open Adzan.`
    : "It’s time for prayer — tap to open Adzan.";
  const body =
    kind === "test"
      ? "Your test notification arrived."
      : kind === "handoff"
        ? "A Tadarus group handoff is waiting."
        : kind === "night"
          ? "Your Tadarus reading session is starting."
          : kind === "prayer"
            ? prayerBody
            : "You have a new myMuslim update.";
  const prayerParams = new URLSearchParams({ adzan: "1" });
  if (prayer) prayerParams.set("prayer", prayer);
  if (time) prayerParams.set("time", time);
  if (lead) prayerParams.set("lead", String(lead));
  event.waitUntil(
    self.registration.showNotification("myMuslim", {
      body,
      tag,
      icon: "/icon.svg",
      data: {
        url:
          kind === "prayer"
            ? "/?" + prayerParams.toString() + "#prayer"
            : ["night", "handoff"].includes(kind)
              ? "/#tadarus"
              : "/",
      },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
