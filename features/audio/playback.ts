export type Step = {
  start: number;
  end: number;
  verse: number;
  last: number;
  pass: number;
};
export function sequence(
  timings: { start: number; end: number; verse: number }[],
  first: number,
  last: number,
  times: number,
  each: boolean,
) {
  if (
    ![first, last, times].every(Number.isInteger) ||
    first < 1 ||
    last < first ||
    last > 286 ||
    times < 1 ||
    times > 10
  )
    throw Error("Invalid passage");
  const range = timings.filter((t) => t.verse >= first && t.verse <= last);
  if (
    range.length !== last - first + 1 ||
    range.some(
      (t, i) =>
        t.verse !== first + i ||
        !Number.isFinite(t.start) ||
        !Number.isFinite(t.end) ||
        t.start < 0 ||
        t.end <= t.start ||
        (i > 0 && (t.start < range[i - 1].start || t.end <= range[i - 1].end)),
    )
  )
    throw Error("Timing unavailable");
  const passes = Array.from({ length: times }, (_, i) => i + 1);
  return each
    ? range.flatMap((t) =>
        passes.map((pass) => ({
          start: t.start,
          end: t.end,
          verse: t.verse,
          last: t.verse,
          pass,
        })),
      )
    : passes.map((pass) => ({
        verse: first,
        last,
        start: range[0].start,
        end: range[range.length - 1].end,
        pass,
      }));
}
export function clock(seconds: number) {
  const n = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
