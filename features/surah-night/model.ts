export type Turn = {
  first: number;
  last: number;
  resume: number;
  marker: number | null;
  reader: string | null;
  recipient: string | null;
  offered: number | null;
  done: boolean;
  version: number;
};
export type Night = {
  id: string;
  chapter: number;
  starts: string;
  weekly: boolean;
  turns: Turn[];
  notices: { id: string; first: number }[];
};
export function splitTurns(total: number, count: number) {
  const n = Math.max(1, Math.min(count, total, 30));
  return Array.from({ length: n }, (_, i) => Math.ceil((total * (i + 1)) / n));
}
export const rangeText = (a: number, b: number) =>
  a === b ? "Ayah " + a : "Ayat " + a + "–" + b;
export const myt = (d = new Date()) =>
  new Date(+d + 28800000).toISOString().slice(0, 16);
