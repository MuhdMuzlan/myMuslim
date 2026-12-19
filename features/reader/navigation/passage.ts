import ranges from "../../family-circle/ranges.json" with { type: "json" };
import pages from "../../../lib/mushaf-pages.json" with { type: "json" };

type Position = { chapter: number; verse: number };
export type Destination = "Ayah" | "Page" | "Juz";

export function juzOf(pos: Position) {
  return (
    1 +
    ranges.findLastIndex(
      ({ first }) =>
        first.chapter < pos.chapter ||
        (first.chapter === pos.chapter && first.verse <= pos.verse),
    )
  );
}

export function limits(
  kind: Destination,
  pos: Position,
  verseCount: number,
  juz?: number,
) {
  const range = juz ? ranges[juz - 1] : undefined;
  if (kind === "Juz") return [juz ?? 1, juz ?? ranges.length];
  if (kind === "Page") {
    const page = (p: Position) =>
      1 +
      pages.findLastIndex(
        ([c, v]) => c < p.chapter || (c === p.chapter && v <= p.verse),
      );
    return range ? [page(range.first), page(range.last)] : [1, pages.length];
  }
  return [
    range?.first.chapter === pos.chapter ? range.first.verse : 1,
    range?.last.chapter === pos.chapter ? range.last.verse : verseCount,
  ];
}

export function destination(
  kind: Destination,
  value: string,
  pos: Position,
  verseCount: number,
  juz?: number,
): Position | null {
  const digits = value
    .trim()
    .replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) % 16));
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  const [min, max] = limits(kind, pos, verseCount, juz);
  if (n < min || n > max) return null;
  if (kind === "Juz") return ranges[n - 1].first;
  if (kind === "Page") {
    if (juz && n === min) return ranges[juz - 1].first;
    const [chapter, verse] = pages[n - 1];
    return { chapter, verse };
  }
  return { chapter: pos.chapter, verse: n };
}

export function adjacent(
  pos: Position,
  step: -1 | 1,
  chapters: { verseCount: number }[],
  juz?: number,
): Position | null {
  const current = chapters[pos.chapter - 1];
  if (!current) return null;
  let next = { ...pos, verse: pos.verse + step };
  if (next.verse > current.verseCount)
    next = { chapter: pos.chapter + 1, verse: 1 };
  if (next.verse < 1)
    next = {
      chapter: pos.chapter - 1,
      verse: chapters[pos.chapter - 2]?.verseCount,
    };
  if (!chapters[next.chapter - 1] || (juz && juzOf(next) !== juz)) return null;
  return next;
}
