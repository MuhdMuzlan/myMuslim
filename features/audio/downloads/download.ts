import { loadChapter, loadTranslation, loadRecitation } from "@/lib/quran";
import { stream, type Track } from "../tracks";
import { storeTrack } from "./storage";

export async function download(
  track: Track,
  signal: AbortSignal,
  progress: (received: number, total: number) => void,
) {
  const { chapter: id, voice } = track;
  const [chapter, malay, recitation] = await Promise.all([
    loadChapter(id, signal),
    loadTranslation(id, "ms.basmeih", signal),
    loadRecitation(id, signal, voice),
  ]);
  if (recitation.source !== stream(track) || !recitation.timings.length)
    throw Error("Recording details unavailable.");
  const res = await fetch(recitation.source, { signal });
  if (
    res.status !== 200 ||
    !res.body ||
    !res.headers.get("content-type")?.startsWith("audio/")
  )
    throw Error("Recording unavailable.");
  const total = Number(res.headers.get("content-length")) || 0;
  const space = await navigator.storage?.estimate?.().catch(() => undefined);
  if (space?.quota && total > space.quota - (space.usage ?? 0))
    throw Error("Not enough storage. Remove another download first.");
  const reader = res.body.getReader();
  let received = 0;
  const chunks: BlobPart[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    chunks.push(value as Uint8Array<ArrayBuffer>);
    progress(received, total);
  }
  if (received < 1024 || (total && received !== total))
    throw Error("Download incomplete. Try again.");
  const blob = new Blob(chunks, { type: "audio/mpeg" });
  // Check the browser can open the file before committing the offline pack.
  const url = URL.createObjectURL(blob);
  const audio = new Audio();
  try {
    await new Promise<void>((resolve, reject) => {
      const stop = () => reject(Error("Unable to verify this recording."));
      const timer = setTimeout(stop, 15000);
      function finish(ok: boolean) {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
        if (ok) resolve();
        else stop();
      }
      signal.throwIfAborted();
      signal.addEventListener("abort", stop, { once: true });
      audio.onloadedmetadata = () =>
        finish(Number.isFinite(audio.duration) && audio.duration > 0);
      audio.onerror = () => finish(false);
      audio.preload = "metadata";
      audio.src = url;
    });
  } finally {
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
  }
  await storeTrack(
    track,
    { pack: { chapter, malay, recitation }, blob },
    signal,
  );
}
