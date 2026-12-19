import { recordings } from "@/features/adzan/model";

const MAX_BYTES = 4_200_000;
const MIN_BYTES = 10_000;

// The audio host streams to media elements but does not permit cross-origin cache downloads.
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("sound");
  if (id !== "makkah" && id !== "madinah")
    return new Response(null, { status: 400 });
  try {
    const upstream = await fetch(recordings[id], {
      signal: AbortSignal.timeout(20000),
      redirect: "follow",
    });
    const finalUrl = new URL(upstream.url);
    const length = Number(upstream.headers.get("content-length") || "0");
    if (
      finalUrl.protocol !== "https:" ||
      !upstream.ok ||
      !upstream.headers.get("content-type")?.startsWith("audio/") ||
      length > MAX_BYTES ||
      !upstream.body
    )
      throw Error();

    // Stream with a strict byte cap so missing Content-Length cannot buffer unbounded data.
    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw Error();
      }
      chunks.push(value);
    }
    if (total < MIN_BYTES || (length && length !== total)) throw Error();

    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return new Response(bytes, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400, s-maxage=604800",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
