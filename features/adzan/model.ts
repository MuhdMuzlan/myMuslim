export type PrayerKey = "subuh" | "zohor" | "asar" | "maghrib" | "isyak";
export type AdzanSound = "makkah" | "madinah" | "chime";

export type AdzanSettings = {
  enabled: boolean;
  prayers: Record<PrayerKey, boolean>;
  leadMinutes: 0 | 5 | 10;
  sound: AdzanSound;
  volume: number;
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
};

export function subtractMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const total = ((h * 60 + m - minutes) % 1440 + 1440) % 1440;
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return String(nh).padStart(2, "0") + ":" + String(nm).padStart(2, "0");
}

export function normalizeAdzan(raw: unknown): AdzanSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_ADZAN;
  const obj = raw as Partial<AdzanSettings>;
  const prayers = {
    subuh: obj.prayers?.subuh ?? DEFAULT_ADZAN.prayers.subuh,
    zohor: obj.prayers?.zohor ?? DEFAULT_ADZAN.prayers.zohor,
    asar: obj.prayers?.asar ?? DEFAULT_ADZAN.prayers.asar,
    maghrib: obj.prayers?.maghrib ?? DEFAULT_ADZAN.prayers.maghrib,
    isyak: obj.prayers?.isyak ?? DEFAULT_ADZAN.prayers.isyak,
  };
  const lead =
    obj.leadMinutes === 5 || obj.leadMinutes === 10 ? obj.leadMinutes : 0;
  const sound: AdzanSound =
    obj.sound === "madinah" || obj.sound === "chime" ? obj.sound : "makkah";
  const volume =
    typeof obj.volume === "number" && Number.isFinite(obj.volume)
      ? Math.max(0.2, Math.min(1, obj.volume))
      : DEFAULT_ADZAN.volume;

  return {
    enabled: typeof obj.enabled === "boolean" ? obj.enabled : DEFAULT_ADZAN.enabled,
    prayers,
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
  if (quiet?.(time)) return null;

  const today = days.find((d) => d.date === date);
  if (!today) return null;

  for (const item of ADZAN_PRAYERS) {
    if (!settings.prayers[item.key]) continue;
    const prayerTime = today.times[item.index];
    if (!prayerTime) continue;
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
