export const malaysia = (date) =>
  new Date(date.getTime() + 28800000).toISOString().slice(0, 16);
export function alerts(settings, record, days, now) {
  const alerts = new Map();
  const local = malaysia(now);
  const clock = local.slice(11);
  const { quiet_start: a, quiet_end: b } = settings;
  const muted = (t) => a && b && (a < b ? t >= a && t < b : t >= a || t < b);
  if (muted(clock)) return [];
  for (let i = 0; i < 3; i++) {
    const minute = new Date(now.getTime() - i * 60000);
    const stamp = malaysia(minute),
      date = stamp.slice(0, 10),
      time = stamp.slice(11);
    if (muted(time)) continue;
    if (settings.family)
      for (const item of settings.familyDue || []) {
        if (item.at === stamp)
          alerts.set(item.kind + "-" + item.id + "-" + stamp, item.kind);
      }
    for (const g of record.goals || [])
      if (g.time === time && g.done !== date)
        alerts.set("goal-" + date + "-" + g.id, "goal");
    for (const e of record.events || [])
      if (e.start === malaysia(new Date(minute.getTime() + 900000)))
        alerts.set("event-" + e.start + "-" + e.id, "event");
    const index = days.find((d) => d.date === date)?.times.indexOf(time) ?? -1;
    if (settings.prayers && index >= 0 && index !== 1)
      alerts.set("prayer-" + date + "-" + index, "prayer");
  }
  return [...alerts];
}
