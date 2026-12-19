import type { Chapter, Recitation } from "@/lib/quran";
import { trackKey, type Track } from "../tracks";
export type Summary = Track & { bytes: number; key: string };
type Pack = { chapter: Chapter; malay: string[]; recitation: Recitation };
let connection: Promise<IDBDatabase> | undefined;
function db() {
  if (!connection)
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("myMuslim-audio", 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        d.createObjectStore("tracks", { keyPath: "key" }).createIndex(
          "chapter",
          "chapter",
        );
        d.createObjectStore("audio");
        d.createObjectStore("packs");
      };
      req.onsuccess = () => {
        req.result.onversionchange = () => {
          req.result.close();
          connection = undefined;
        };
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    });
  return connection;
}
function result<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function listDownloads(): Promise<Summary[]> {
  return result(
    (await db()).transaction("tracks").objectStore("tracks").getAll(),
  );
}
export async function packFor(
  id: number,
  voice?: number,
): Promise<Pack | undefined> {
  try {
    const tx = (await db()).transaction(["tracks", "packs"]);
    const key =
      voice === undefined
        ? await result(tx.objectStore("tracks").index("chapter").getKey(id))
        : trackKey({ chapter: id, voice });
    if (key) return await result(tx.objectStore("packs").get(key));
  } catch {
    /* Streaming remains available without device storage. */
  }
}
export async function localAudio(track: Track): Promise<Blob | undefined> {
  try {
    return await result(
      (await db())
        .transaction("audio")
        .objectStore("audio")
        .get(trackKey(track)),
    );
  } catch {
    return undefined;
  }
}
// Keep the audio, both translations, timing data and index in one atomic write.
export async function storeTrack(
  track: Track,
  data?: { pack: Pack; blob: Blob },
  signal?: AbortSignal,
) {
  const database = await db();
  signal?.throwIfAborted();
  const key = trackKey(track);
  await new Promise<void>((resolve, reject) => {
    const tx = database.transaction(["tracks", "audio", "packs"], "readwrite");
    const cancel = () => tx.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    tx.oncomplete = () => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    };
    tx.onabort = () => {
      signal?.removeEventListener("abort", cancel);
      reject(tx.error ?? new Error("Cancelled"));
    };
    if (!data) {
      for (const name of ["tracks", "audio", "packs"])
        tx.objectStore(name).delete(key);
    } else {
      tx.objectStore("tracks").put({
        key,
        chapter: track.chapter,
        voice: track.voice,
        bytes: data.blob.size,
      });
      tx.objectStore("audio").put(data.blob, key);
      tx.objectStore("packs").put(data.pack, key);
    }
  });
}
