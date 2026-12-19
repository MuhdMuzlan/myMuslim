import quranData from "../../lib/quran-data.json" with { type: "json" };
import mushafStarts from "../../lib/mushaf-pages.json" with { type: "json" };

const { chapterCatalog } = quranData;

const PAGE_COUNT = mushafStarts.length;

function pageOf(chapter: number, verse: number): number {
  return (
    1 +
    mushafStarts.findLastIndex(
      ([s, a]) => s < chapter || (s === chapter && a <= verse),
    )
  );
}

function startOf(page: number): { chapter: number; verse: number } {
  const [chapter, verse] = mushafStarts[page - 1];
  return { chapter, verse };
}

export type LockPrayerKey = "subuh" | "zohor" | "asar" | "maghrib" | "isyak";

export type LockSchedule = {
  id: string;
  label: string;
  enabled: boolean;
  kind: "time" | "prayer";
  time: string;
  prayer?: LockPrayerKey;
  offsetMinutes?: number;
  days: number[];
};

export type LockTarget = {
  unit: "ayat" | "page";
  count: number;
  source: "progress" | "surah";
  chapter: number;
  verse: number;
};

export type PhoneLockSettings = {
  enabled: boolean;
  target: LockTarget;
  schedules: LockSchedule[];
  emergencyNumber: string;
};

export type AyahRef = {
  chapter: number;
  verse: number;
};

export type PrayerTimesMap = Partial<Record<LockPrayerKey, string>>;

export type LockTriggerMatch = {
  scheduleId: string;
  label: string;
  time: string;
  triggerKey: string;
};

export type NextLockSummary = {
  scheduleId: string;
  label: string;
  time: string;
  dayOffset: number;
  minutesUntil: number;
};

export type AndroidAlarmItem = {
  id: string;
  label: string;
  hour: number;
  minute: number;
  days: number[];
};

export const LOCK_PRAYERS: LockPrayerKey[] = [
  "subuh",
  "zohor",
  "asar",
  "maghrib",
  "isyak",
];

export const LOCK_PRAYER_LABELS: Record<LockPrayerKey, string> = {
  subuh: "Subuh",
  zohor: "Zohor",
  asar: "Asar",
  maghrib: "Maghrib",
  isyak: "Isyak",
};

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export const DEFAULT_PHONE_LOCK: PhoneLockSettings = {
  enabled: false,
  target: {
    unit: "ayat",
    count: 5,
    source: "progress",
    chapter: 1,
    verse: 1,
  },
  schedules: [
    {
      id: "morning-quran",
      label: "Morning Quran",
      enabled: true,
      kind: "time",
      time: "07:00",
      days: [0, 1, 2, 3, 4, 5, 6],
    },
    {
      id: "after-maghrib",
      label: "After Maghrib",
      enabled: false,
      kind: "prayer",
      time: "19:30",
      prayer: "maghrib",
      offsetMinutes: 10,
      days: [0, 1, 2, 3, 4, 5, 6],
    },
  ],
  emergencyNumber: "999",
};

export function validLockTime(value: unknown): value is string {
  return (
    typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  );
}

export function validEmergencyNumber(value: unknown): string {
  if (typeof value !== "string") return "999";
  const cleaned = value.replace(/[^0-9+*#]/g, "").slice(0, 16);
  return cleaned || "999";
}

export function addMinutesToTime(hhmm: string, offset: number): string {
  if (!validLockTime(hhmm)) return "07:00";
  const [h, m] = hhmm.split(":").map(Number);
  const total = (((h * 60 + m + Math.trunc(offset)) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function clampAyahRef(ref: Partial<AyahRef> | null | undefined): AyahRef {
  const chapter =
    typeof ref?.chapter === "number" &&
    Number.isInteger(ref.chapter) &&
    ref.chapter >= 1 &&
    ref.chapter <= chapterCatalog.length
      ? ref.chapter
      : 1;
  const maxVerse = chapterCatalog[chapter - 1]?.verseCount ?? 7;
  const verse =
    typeof ref?.verse === "number" &&
    Number.isInteger(ref.verse) &&
    ref.verse >= 1 &&
    ref.verse <= maxVerse
      ? ref.verse
      : 1;
  return { chapter, verse };
}

export function normalizePhoneLock(
  raw?: Partial<PhoneLockSettings> | null,
): PhoneLockSettings {
  const targetRaw = raw?.target;
  const unit: "ayat" | "page" = targetRaw?.unit === "page" ? "page" : "ayat";
  const maxCount = unit === "page" ? 2 : 20;
  const fallbackCount = unit === "page" ? 1 : 5;
  const rawCount =
    typeof targetRaw?.count === "number" && Number.isInteger(targetRaw.count)
      ? targetRaw.count
      : fallbackCount;
  const count = Math.max(1, Math.min(maxCount, rawCount));
  const source: "progress" | "surah" =
    targetRaw?.source === "surah" ? "surah" : "progress";
  const clamped = clampAyahRef(targetRaw);

  const schedulesRaw = Array.isArray(raw?.schedules)
    ? raw.schedules
    : DEFAULT_PHONE_LOCK.schedules;

  const seenIds = new Set<string>();
  const schedules: LockSchedule[] = [];
  for (const item of schedulesRaw.slice(0, 12)) {
    if (!item || typeof item !== "object") continue;
    const baseId =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim().slice(0, 48)
        : `lock-${schedules.length + 1}`;
    const id = seenIds.has(baseId) ? `${baseId}-${schedules.length + 1}` : baseId;
    seenIds.add(id);

    const kind: "time" | "prayer" = item.kind === "prayer" ? "prayer" : "time";
    const prayer = LOCK_PRAYERS.includes(item.prayer as LockPrayerKey)
      ? (item.prayer as LockPrayerKey)
      : "maghrib";
    const offset =
      typeof item.offsetMinutes === "number" && Number.isFinite(item.offsetMinutes)
        ? Math.max(0, Math.min(60, Math.trunc(item.offsetMinutes)))
        : 0;
    const days = Array.isArray(item.days)
      ? Array.from(
          new Set(
            item.days.filter(
              (d): d is number => Number.isInteger(d) && d >= 0 && d <= 6,
            ),
          ),
        ).sort((a, b) => a - b)
      : [...ALL_DAYS];

    schedules.push({
      id,
      label:
        typeof item.label === "string" && item.label.trim()
          ? item.label.trim().slice(0, 48)
          : kind === "prayer"
            ? `After ${LOCK_PRAYER_LABELS[prayer]}`
            : "Quran Lock",
      enabled: Boolean(item.enabled),
      kind,
      time: validLockTime(item.time) ? item.time : "07:00",
      prayer: kind === "prayer" ? prayer : undefined,
      offsetMinutes: kind === "prayer" ? offset : undefined,
      days: days.length ? days : [...ALL_DAYS],
    });
  }

  return {
    enabled: Boolean(raw?.enabled),
    target: {
      unit,
      count,
      source,
      chapter: clamped.chapter,
      verse: clamped.verse,
    },
    schedules,
    emergencyNumber: validEmergencyNumber(raw?.emergencyNumber),
  };
}

export function stepAyah(ref: AyahRef): AyahRef {
  const current = clampAyahRef(ref);
  const maxVerse = chapterCatalog[current.chapter - 1]?.verseCount ?? 7;
  if (current.verse < maxVerse) {
    return { chapter: current.chapter, verse: current.verse + 1 };
  }
  const nextChapter =
    current.chapter < chapterCatalog.length ? current.chapter + 1 : 1;
  return { chapter: nextChapter, verse: 1 };
}

export function compareAyah(a: AyahRef, b: AyahRef): number {
  return a.chapter !== b.chapter ? a.chapter - b.chapter : a.verse - b.verse;
}

export function resolveLockPassage(
  target: LockTarget,
  currentPosition: AyahRef | null | undefined,
): {
  refs: AyahRef[];
  startPage: number;
  endPage: number;
} {
  const anchor =
    target.source === "surah"
      ? clampAyahRef({ chapter: target.chapter, verse: target.verse })
      : clampAyahRef(currentPosition);

  if (target.unit === "page") {
    const startPage = Math.max(1, Math.min(PAGE_COUNT, pageOf(anchor.chapter, anchor.verse)));
    const endPage = Math.min(PAGE_COUNT, startPage + Math.max(1, Math.min(2, target.count)) - 1);
    const first = startOf(startPage);
    const stopExclusive =
      endPage < PAGE_COUNT ? startOf(endPage + 1) : null;

    const refs: AyahRef[] = [];
    let cursor = clampAyahRef(first);
    while (refs.length < 120) {
      if (stopExclusive && compareAyah(cursor, stopExclusive) >= 0) break;
      refs.push(cursor);
      const isLastAyahOfQuran =
        cursor.chapter === chapterCatalog.length &&
        cursor.verse === chapterCatalog[chapterCatalog.length - 1].verseCount;
      if (isLastAyahOfQuran) break;
      cursor = stepAyah(cursor);
    }
    return { refs, startPage, endPage };
  }

  const total = Math.max(1, Math.min(20, Math.trunc(target.count || 5)));
  const refs: AyahRef[] = [];
  let cursor = anchor;
  for (let i = 0; i < total; i++) {
    refs.push(cursor);
    cursor = stepAyah(cursor);
  }
  const startPage = pageOf(refs[0].chapter, refs[0].verse);
  const last = refs[refs.length - 1];
  const endPage = pageOf(last.chapter, last.verse);
  return { refs, startPage, endPage };
}

export function nextPositionAfterPassage(refs: AyahRef[]): AyahRef {
  if (!refs.length) return { chapter: 1, verse: 1 };
  return stepAyah(refs[refs.length - 1]);
}

export function resolveScheduleTime(
  schedule: LockSchedule,
  prayerTimes?: PrayerTimesMap | null,
): string | null {
  if (schedule.kind === "prayer") {
    const slot = schedule.prayer;
    const base = slot ? prayerTimes?.[slot] : undefined;
    if (!validLockTime(base)) return null;
    return addMinutesToTime(base, schedule.offsetMinutes ?? 0);
  }
  return validLockTime(schedule.time) ? schedule.time : null;
}

function localParts(now: Date): {
  dateKey: string;
  weekday: number;
  hhmm: string;
  minutes: number;
} {
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const h = now.getHours();
  const m = now.getMinutes();
  return {
    dateKey: `${y}-${mo}-${d}`,
    weekday: now.getDay(),
    hhmm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
    minutes: h * 60 + m,
  };
}

export function matchLockTrigger(
  settings: PhoneLockSettings,
  now: Date,
  prayerTimes?: PrayerTimesMap | null,
): LockTriggerMatch | null {
  if (!settings.enabled) return null;
  const { dateKey, weekday, hhmm } = localParts(now);

  for (const schedule of settings.schedules) {
    if (!schedule.enabled) continue;
    if (!schedule.days.includes(weekday)) continue;
    const resolved = resolveScheduleTime(schedule, prayerTimes);
    if (!resolved || resolved !== hhmm) continue;
    return {
      scheduleId: schedule.id,
      label: schedule.label,
      time: resolved,
      triggerKey: `${schedule.id}:${dateKey}:${resolved}`,
    };
  }
  return null;
}

export function nextLockSchedule(
  settings: PhoneLockSettings,
  now: Date,
  prayerTimes?: PrayerTimesMap | null,
): NextLockSummary | null {
  if (!settings.enabled) return null;
  const { weekday, minutes } = localParts(now);

  let best: NextLockSummary | null = null;
  for (const schedule of settings.schedules) {
    if (!schedule.enabled || !schedule.days.length) continue;
    const resolved = resolveScheduleTime(schedule, prayerTimes);
    if (!resolved) continue;
    const [h, m] = resolved.split(":").map(Number);
    const targetMin = h * 60 + m;

    for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
      const checkDay = (weekday + dayOffset) % 7;
      if (!schedule.days.includes(checkDay)) continue;
      const diff = dayOffset * 1440 + (targetMin - minutes);
      if (diff <= 0) continue;
      if (!best || diff < best.minutesUntil) {
        best = {
          scheduleId: schedule.id,
          label: schedule.label,
          time: resolved,
          dayOffset,
          minutesUntil: diff,
        };
      }
      break;
    }
  }
  return best;
}

export function toAndroidAlarmPayload(
  settings: PhoneLockSettings,
  prayerTimes?: PrayerTimesMap | null,
): AndroidAlarmItem[] {
  if (!settings.enabled) return [];
  const items: AndroidAlarmItem[] = [];
  for (const schedule of settings.schedules) {
    if (!schedule.enabled || !schedule.days.length) continue;
    const resolved = resolveScheduleTime(schedule, prayerTimes);
    if (!resolved) continue;
    const [hour, minute] = resolved.split(":").map(Number);
    items.push({
      id: schedule.id,
      label: schedule.label,
      hour,
      minute,
      days: [...schedule.days],
    });
  }
  return items;
}

export function describeLockTarget(
  target: LockTarget,
  currentPosition: AyahRef | null | undefined,
): string {
  const { refs, startPage, endPage } = resolveLockPassage(target, currentPosition);
  const first = refs[0];
  const surahName = chapterCatalog[(first?.chapter ?? 1) - 1]?.name ?? "Al-Fatihah";
  if (target.unit === "page") {
    const pageRange =
      startPage === endPage ? `Page ${startPage}` : `Pages ${startPage}–${endPage}`;
    return `${pageRange} (${refs.length} ayat · from ${surahName} ${first.chapter}:${first.verse})`;
  }
  return `${refs.length} ${refs.length === 1 ? "ayah" : "ayat"} from ${surahName} ${first.chapter}:${first.verse}`;
}
