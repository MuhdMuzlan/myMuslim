import { recordings } from "@/features/adzan/model";

// The audio host streams to media elements but does not permit cross-origin cache downloads.
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("sound");
  if (id !== "makkah" && id !== "madinah")
    return new Response(null, { status: 400 });
  try {
    const upstream = await fetch(recordings[id], {
      signal: AbortSignal.timeout(20000),
      redirect: "error",
    });
    const length = Number(upstream.headers.get("content-length"));
    if (
      !upstream.ok ||
      !upstream.headers.get("content-type")?.startsWith("audio/") ||
      length > 4200000
    )
      throw Error();
    const bytes = await upstream.arrayBuffer();
    if (
      bytes.byteLength < 10000 ||
      bytes.byteLength > 4200000 ||
      (length && length !== bytes.byteLength)
    )
      throw Error();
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
