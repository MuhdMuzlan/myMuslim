"use client";
export type Profile = {
  name: string;
  id: string;
  email: string;
  editor: boolean;
  reviewer: boolean;
};
export type State = {
  profile: Profile | null;
  configured: boolean;
  emailEnabled: boolean;
  registrationOpen?: boolean;
  publicKey: string | null;
  records: { key: string; value: unknown; revision: number }[];
};
let uid = "";
let values = new Map<string, string>();
const revisions = new Map<string, number>();
const pending = new Map<string, Promise<void>>();
let failed = false;
export function initialise(s: State) {
  uid = s.profile?.id ?? "";
  values = new Map(s.records.map((r) => [r.key, JSON.stringify(r.value)]));
  revisions.clear();
  for (const row of s.records) revisions.set(row.key, row.revision);
}
export async function api(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
) {
  const response = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", "x-profile": uid },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(data?.error || data?.message || "Request failed");
  return data;
}
export function read(key: string) {
  return uid ? (values.get(key) ?? null) : localStorage.getItem(key);
}
export function write(key: string, raw: string) {
  if (!uid) {
    localStorage.setItem(key, raw);
    return;
  }
  if (values.get(key) === raw) return;
  values.set(key, raw);
  const otherBalance =
    key === "myMuslim:paid"
      ? "myMuslim:owed"
      : key === "myMuslim:owed"
        ? "myMuslim:paid"
        : "";
  const chain = Promise.all([pending.get(key), pending.get(otherBalance)])
    .then(async () => {
      const { revision } = await api("account", {
        key,
        value: JSON.parse(raw),
        revision: revisions.get(key) ?? 0,
      });
      revisions.set(key, revision);
      if (failed) {
        failed = false;
        window.dispatchEvent(new Event("sync-recovered"));
      }
    })
    .catch(() => {
      failed = true;
      window.dispatchEvent(new Event("sync-failed"));
    })
    .finally(() => {
      if (pending.get(key) === chain) pending.delete(key);
    });
  pending.set(key, chain);
}
export function busy() {
  return pending.size > 0 || failed;
}
export async function refresh() {
  if (pending.size > 0) return;
  const result: State = await api("account");
  if (failed) {
    failed = false;
    window.dispatchEvent(new Event("sync-recovered"));
  }
  if ((result.profile?.id ?? "") !== uid) {
    location.reload();
    return;
  }
  if (!uid || pending.size > 0) return;
  for (const row of result.records) {
    if (row.revision > (revisions.get(row.key) ?? 0)) {
      const raw = JSON.stringify(row.value);
      values.set(row.key, raw);
      revisions.set(row.key, row.revision);
      window.dispatchEvent(
        new CustomEvent("profile-change", {
          detail: { key: row.key, newValue: raw },
        }),
      );
    }
  }
}
export function guestEntries() {
  return Object.keys(localStorage)
    .filter((k) =>
      /^(myMuslim:(quranGoals|quranJournal|readingView|location|adzan|hidePrayerTotals|zone|events|juz|owed|paid|tasbih|fasts|ramadan|solat-\d{4}-\d\d-\d\d)|quran-companion:(arabic-size|bookmarks|position)|quran-companion-learning-v1)$/.test(
        k,
      ),
    )
    .map((k) => [k, JSON.parse(localStorage.getItem(k)!)]);
}
