export const malaysia = (date) =>
  new Date(date.getTime() + 28800000).toISOString().slice(0, 16);

const PRAYER_SLOTS = [
  { key: "subuh", label: "Subuh", index: 0 },
  { key: "zohor", label: "Zohor", index: 2 },
  { key: "asar", label: "Asar", index: 3 },
  { key: "maghrib", label: "Maghrib", index: 4 },
  { key: "isyak", label: "Isyak", index: 5 },
];

function subtractMinutes(hhmm, minutes) {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const total = (((h * 60 + m - minutes) % 1440) + 1440) % 1440;
  return (
    String(Math.floor(total / 60)).padStart(2, "0") +
    ":" +
    String(total % 60).padStart(2, "0")
  );
}

export function alerts(settings, record, days, now) {
  const alerts = new Map();
  const local = malaysia(now);
  const clock = local.slice(11);
  const { quiet_start: a, quiet_end: b } = settings;
  const muted = (t) => a && b && (a < b ? t >= a && t < b : t >= a || t < b);
  if (muted(clock)) return [];

  const adzan = record?.adzan;
  const q = adzan?.quiet;
  const adzanQuiet = (t) =>
    q &&
    (q.start < q.end ? t >= q.start && t < q.end : t >= q.start || t < q.end);
  const adzanEnabled = adzan ? adzan.enabled !== false : true;
  const lead =
    adzan?.leadMinutes === 5 || adzan?.leadMinutes === 10
      ? adzan.leadMinutes
      : 0;

  for (let i = 0; i < 3; i++) {
    const minute = new Date(now.getTime() - i * 60000);
    const stamp = malaysia(minute),
      date = stamp.slice(0, 10),
      time = stamp.slice(11);
    if (muted(time)) continue;

    if (settings.family)
      for (const item of settings.familyDue || []) {
        if (item.at === stamp)
          alerts.set(item.kind + "-" + item.id + "-" + stamp, [
            item.kind,
            undefined,
          ]);
      }

    if (
      settings.prayers &&
      adzanEnabled &&
      record?.adzanMutedDay !== date &&
      !adzanQuiet(clock) &&
      !adzanQuiet(time)
    ) {
      const day = days.find((d) => d.date === date);
      if (day) {
        for (const slot of PRAYER_SLOTS) {
          if (adzan?.prayers && adzan.prayers[slot.key] === false) continue;
          const prayerTime = day.times?.[slot.index];
          if (!prayerTime) continue;
          const trigger =
            lead > 0 ? subtractMinutes(prayerTime, lead) : prayerTime;
          if (trigger === time) {
            alerts.set("prayer-" + date + "-" + slot.index + "-" + lead, [
              "prayer",
              { prayer: slot.label, time: prayerTime, lead },
            ]);
          }
        }
      }
    }
  }
  return [...alerts.entries()].map(([key, [kind, meta]]) =>
    meta ? [key, kind, meta] : [key, kind],
  );
}
