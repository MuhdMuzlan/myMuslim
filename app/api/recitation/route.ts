import { error, json, session } from "@/server/http";
import {
  allowRecitationRequest,
  detectCloudProvider,
  MAX_AUDIO_BYTES,
} from "@/features/voice/cloud";

export async function GET() {
  const provider = detectCloudProvider();
  return json({ cloudAvailable: Boolean(provider), provider });
}

async function transcribeWithOpenAI(audio: Blob, prompt: string) {
  const form = new FormData();
  form.append("file", audio, "recitation.webm");
  form.append("model", "whisper-1");
  form.append("language", "ar");
  if (prompt) form.append("prompt", prompt.slice(0, 400));

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.OPENAI_API_KEY },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error("OpenAI transcription failed");
  const data = (await response.json()) as { text?: string };
  return data.text?.trim() ?? "";
}

async function transcribeWithGemini(audio: Blob, prompt: string) {
  const base64 = Buffer.from(await audio.arrayBuffer()).toString("base64");
  const mimeType = audio.type || "audio/webm";
  const instruction =
    "Transcribe only the spoken Arabic Quranic recitation verbatim in Arabic script without commentary or translation." +
    (prompt ? " Context ayah: " + prompt.slice(0, 400) : "");

  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
    encodeURIComponent(process.env.GEMINI_API_KEY!);

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: instruction },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error("Gemini transcription failed");
  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  return (
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join(" ")
      .trim() ?? ""
  );
}

export async function POST(request: Request) {
  const provider = detectCloudProvider();
  if (!provider) {
    return error("Cloud transcription is not configured on this server.", 501);
  }

  const origin = request.headers.get("origin");
  if (process.env.BETTER_AUTH_URL && origin) {
    try {
      if (origin !== new URL(process.env.BETTER_AUTH_URL).origin) {
        return error("Origin rejected", 403);
      }
    } catch {
      return error("Origin rejected", 403);
    }
  }

  const user = await session(request);
  if (!user) return error("Sign in to use cloud transcription.", 401);
  if (!allowRecitationRequest(user.id)) {
    return error("Too many transcription requests. Wait a moment and retry.", 429);
  }

  try {
    const form = await request.formData();
    const audio = form.get("audio");
    const prompt = String(form.get("prompt") ?? "");
    if (!(audio instanceof Blob) || audio.size === 0) {
      return error("Missing audio chunk.", 400);
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return error("Audio chunk exceeds 2 MB limit.", 413);
    }

    const text =
      provider === "openai"
        ? await transcribeWithOpenAI(audio, prompt)
        : await transcribeWithGemini(audio, prompt);

    return json({ text, provider });
  } catch {
    return error("Transcription unavailable. Try browser voice mode.", 503);
  }
}
