export type PrayerKey = "subuh" | "zohor" | "asar" | "maghrib" | "isyak";
export type AdzanSound = "makkah" | "madinah" | "chime" | "silent";

export type AdzanSettings = {
  enabled: boolean;
  prayers: Record<PrayerKey, boolean>;
  leadMinutes: 0 | 5 | 10;
  sound: AdzanSound;
  volume: number;
  gradual: boolean;
  sounds: Partial<Record<PrayerKey, AdzanSound>>;
  quiet: { start: string; end: string } | null;
};

export const ADZAN_PRAYERS: readonly {
  key: PrayerKey;
  label: string;
  index: number;
}[] = [
  { key: "subuh", label: "Subuh", index: 0 },
  { key: "zohor", label: "Zohor", index: 2 },
  { key: "asar", label: "Asar", index: 3 },
  { key: "maghrib", label: "Maghrib", index: 4 },
  { key: "isyak", label: "Isyak", index: 5 },
] as const;

export const ADZAN_PRAYER_INDEX: Record<PrayerKey, number> = {
  subuh: 0,
  zohor: 2,
  asar: 3,
  maghrib: 4,
  isyak: 5,
};

export const DEFAULT_ADZAN: AdzanSettings = {
  enabled: true,
  prayers: {
    subuh: true,
    zohor: true,
    asar: true,
    maghrib: true,
    isyak: true,
  },
  leadMinutes: 0,
  sound: "makkah",
  volume: 0.8,
  gradual: false,
  sounds: {},
  quiet: null,
};

export function subtractMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const total = (((h * 60 + m - minutes) % 1440) + 1440) % 1440;
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return String(nh).padStart(2, "0") + ":" + String(nm).padStart(2, "0");
}

export const recordings = {
  makkah: "https://cdn.aladhan.com/audio/adhans/a1.mp3",
  madinah: "https://cdn.aladhan.com/audio/adhans/a2.mp3",
};
export type Recording = keyof typeof recordings;
export const labels: Record<AdzanSound, string> = {
  makkah: "Makkah Adzan",
  madinah: "Madinah Adzan",
  chime: "Soft chime",
  silent: "Banner only",
};
function isSound(value: unknown): value is AdzanSound {
  return typeof value === "string" && Object.hasOwn(labels, value);
}
export function validTime(t: unknown): t is string {
  return typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}
export function quietAt(q: AdzanSettings["quiet"], time: string) {
  return (
    !!q &&
    (q.start < q.end
      ? time >= q.start && time < q.end
      : time >= q.start || time < q.end)
  );
}
export function normalizeAdzan(raw: unknown): AdzanSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_ADZAN;
  const obj = raw as Partial<AdzanSettings>;
  const prayers = { ...DEFAULT_ADZAN.prayers };
  const sounds: AdzanSettings["sounds"] = {};
  for (const { key } of ADZAN_PRAYERS) {
    const enabled = obj.prayers?.[key];
    if (typeof enabled === "boolean") prayers[key] = enabled;
    const sound = obj.sounds?.[key];
    if (isSound(sound)) sounds[key] = sound;
  }
  const q = obj.quiet;
  const quiet =
    q && validTime(q.start) && validTime(q.end) && q.start !== q.end
      ? { start: q.start, end: q.end }
      : null;
  const lead =
    obj.leadMinutes === 5 || obj.leadMinutes === 10 ? obj.leadMinutes : 0;
  const sound: AdzanSound = isSound(obj.sound) ? obj.sound : "makkah";
  const volume =
    typeof obj.volume === "number" && Number.isFinite(obj.volume)
      ? Math.max(0.2, Math.min(1, obj.volume))
      : DEFAULT_ADZAN.volume;

  return {
    enabled:
      typeof obj.enabled === "boolean" ? obj.enabled : DEFAULT_ADZAN.enabled,
    prayers,
    sounds,
    quiet,
    gradual: obj.gradual === true,
    leadMinutes: lead,
    sound,
    volume,
  };
}

export type AdzanTrigger = {
  key: string;
  prayer: string;
  prayerKey: PrayerKey;
  prayerTime: string;
  leadMinutes: number;
};

export function matchAdzanTrigger(
  settings: AdzanSettings,
  days: { date: string; times: string[] }[],
  date: string,
  time: string,
  quiet?: (hhmm: string) => boolean,
): AdzanTrigger | null {
  if (!settings.enabled || !date || !time) return null;
  if (quietAt(settings.quiet, time) || quiet?.(time)) return null;

  const today = days.find((d) => d.date === date);
  if (!today) return null;

  for (const item of ADZAN_PRAYERS) {
    if (!settings.prayers[item.key]) continue;
    const prayerTime = today.times[item.index];
    if (!validTime(prayerTime)) continue;
    const triggerTime =
      settings.leadMinutes > 0
        ? subtractMinutes(prayerTime, settings.leadMinutes)
        : prayerTime;
    if (triggerTime === time) {
      return {
        key: `${date}-${item.key}-${settings.leadMinutes}`,
        prayer: item.label,
        prayerKey: item.key,
        prayerTime,
        leadMinutes: settings.leadMinutes,
      };
    }
  }
  return null;
}

export function nextReminder(
  settings: AdzanSettings,
  days: { date: string; times: string[] }[],
  date: string,
  time: string,
  mutedDay: string,
  quiet?: (t: string) => boolean,
) {
  if (!settings.enabled || !date || !time) return;
  for (const day of days) {
    if (day.date < date || day.date === mutedDay) continue;
    for (const item of ADZAN_PRAYERS) {
      const at = day.times[item.index];
      if (!validTime(at) || !settings.prayers[item.key]) continue;
      const trigger = subtractMinutes(at, settings.leadMinutes);
      if (
        (day.date === date && trigger <= time) ||
        quietAt(settings.quiet, trigger) ||
        quiet?.(trigger)
      )
        continue;
      return {
        date: day.date,
        time: trigger,
        prayer: item.label,
        sound: settings.sounds[item.key] ?? settings.sound,
      };
    }
  }
}
