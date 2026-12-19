import type { Recording } from "./model";
const store = "adzan-recordings-v1";
const url = (id: Recording) => "/api/adzan?sound=" + id;
export async function savedAudio(id: Recording) {
  const cache = await caches.open(store);
  return (await cache.match(url(id)))?.blob();
}
export async function setOffline(id: Recording, save: boolean) {
  const cache = await caches.open(store);
  if (!save) {
    await cache.delete(url(id));
    return;
  }
  const res = await fetch(url(id), { signal: AbortSignal.timeout(30000) });
  if (!res.ok || !res.headers.get("content-type")?.startsWith("audio/"))
    throw Error();
  const blob = await res.blob();
  if (blob.size < 10000) throw Error();
  await cache.put(
    url(id),
    new Response(blob, { headers: { "Content-Type": "audio/mpeg" } }),
  );
}
