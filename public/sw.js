const CACHE = "myMuslim-v29";
const SHELL = [
  "/",
  "/read",
  "/mushaf",
  "/audio",
  "/hafazan",
  "/tadarus",
  "/prayer-times",
  "/lock",
  "/sky.svg",
  "/quran.svg",
  "/manifest.webmanifest",
  "/icon.svg",
];

const CACHEABLE_HOSTS = new Set([
  "api.mp3quran.net",
  "apiquran.mp3quran.net",
  "api.alquran.cloud",
  "api.quran.com",
  "everyayah.com",
  "audio.qurancdn.com",
]);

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
        "/tadarus",
        "/prayer-times",
        "/lock",
      ]) {
        const res = await cache.match(url);
        if (!res) continue;
        const html = await res.text();
        const files = new Set(
          Array.from(
            html.matchAll(
              /(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g,
            ),
            (match) => match[1],
          ),
        );
        await Promise.allSettled([...files].map((f) => cache.add(f)));
      }
      const fonts = await cache.keys();
      for (const request of fonts.filter((r) => r.url.endsWith(".css"))) {
        const res = await cache.match(request);
        if (!res) continue;
        const css = await res.text();
        const urls = Array.from(
          css.matchAll(/url\(["']?([^"'()]+\.woff2)["']?\)/g),
          (m) => new URL(m[1], request.url),
        );
        await Promise.allSettled(
          urls
            .filter((u) => u.origin === self.location.origin)
            .map((u) => cache.add(u.href)),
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
    !CACHEABLE_HOSTS.has(url.hostname)
  )
    return;

  const isImmutable =
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname.endsWith(".woff2"));

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (isImmutable) {
        const hit = await cache.match(request);
        if (hit) return hit;
      }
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
  let payload = {};
  try {
    payload = event.data?.json() || {};
  } catch {
    payload = {};
  }
  const { kind, tag, prayer, time, lead } = payload;
  const prayerBody = prayer
    ? lead > 0
      ? `${prayer} at ${time} · Prayer reminder`
      : `Waktu ${prayer}${time ? " (" + time + ")" : ""} — tap for prayer times.`
    : "It’s time for prayer — tap for prayer times.";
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
            ? "/prayer-times?" + prayerParams.toString()
            : ["night", "handoff"].includes(kind)
              ? "/tadarus"
              : "/",
      },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(self.clients.openWindow(target));
});
