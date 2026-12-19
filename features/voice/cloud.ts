export type CloudProvider = "openai" | "gemini";

export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const WINDOW_MS = 60_000;
const buckets = new Map<string, number[]>();

export function detectCloudProvider(
  env: Record<string, string | undefined> = process.env,
): CloudProvider | null {
  if (env.OPENAI_API_KEY?.trim()) return "openai";
  if (env.GEMINI_API_KEY?.trim()) return "gemini";
  return null;
}

export function allowRecitationRequest(
  userId: string,
  now = Date.now(),
  limit = 30,
): boolean {
  const cutoff = now - WINDOW_MS;
  const recent = (buckets.get(userId) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= limit) {
    buckets.set(userId, recent);
    return false;
  }
  recent.push(now);
  buckets.set(userId, recent);
  return true;
}
