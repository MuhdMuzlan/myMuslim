export type Day = { date: string; hijri: string; times: string[] };
export const names = ["Subuh", "Syuruk", "Zohor", "Asar", "Maghrib", "Isyak"];
export type Entry = {
  timing: "unspecified" | "onTime" | "qada";
  jemaah: boolean;
};
export type Log = Record<string, number | Entry>;
export function entry(value: Log[string]): Entry | null {
  if (!value) return null;
  if (typeof value === "object") return value;
  return {
    timing: value === 1 ? "onTime" : value === 3 ? "qada" : "unspecified",
    jemaah: value === 2,
  };
}
const minutes = (v: string) =>
  Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
export function upcoming(days: Day[], date: string, time: string) {
  if (!date || !time) return;
  const today = days.find((d) => d.date === date);
  if (!today) return;
  const index = today.times.findIndex((t, i) => i !== 1 && t > time);
  const tomorrow = new Date(Date.parse(date) + 86400000)
    .toISOString()
    .slice(0, 10);
  const at =
    index < 0
      ? days.find((d) => d.date === tomorrow)?.times[0]
      : today.times[index];
  if (!at) return;
  const remaining = minutes(at) - minutes(time) + (index < 0 ? 1440 : 0);
  return { index, at, name: names[Math.max(index, 0)], remaining };
}
