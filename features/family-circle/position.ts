import ranges from "./ranges.json";
import { chapterCatalog } from "@/lib/quran-data.json";
import type { ReadingPosition } from "../reader/ReaderView";

export type Scope = { id: string; cycle: number };
export type Reservation = {
  juz: number;
  reader: string;
  recipient: string | null;
  offered?: string | null;
  assignment?: string | null;
  starting?: string | null;
};
export type FamilyScope = Scope & {
  reserved: Reservation[];
  members: { id: string; name: string }[];
  completed: { juz: number }[];
};
export const pinKey = (juz: number) => "myMuslim:juzPin-" + juz;
export function inJuz(juz: number, p: ReadingPosition) {
  const range = ranges[juz - 1];
  return (
    !!range &&
    Number.isInteger(p?.chapter) &&
    Number.isInteger(p?.verse) &&
    p.verse > 0 &&
    chapterCatalog[p.chapter - 1]?.verseCount >= p.verse &&
    (p.chapter > range.first.chapter ||
      (p.chapter === range.first.chapter && p.verse >= range.first.verse)) &&
    (p.chapter < range.last.chapter ||
      (p.chapter === range.last.chapter && p.verse <= range.last.verse))
  );
}
export function parseRef(juz: number, value?: string | null) {
  if (!value || !/^\d{1,3}:\d{1,3}$/.test(value)) return null;
  const [chapter, verse] = value.split(":").map(Number);
  return inJuz(juz, { chapter, verse }) ? { chapter, verse } : null;
}
export function checkpoint(
  juz: number,
  group: Scope | null,
  raw: string | null,
) {
  try {
    const pin = JSON.parse(raw ?? "null");
    if (
      pin &&
      pin.circle === (group?.id ?? null) &&
      pin.cycle === (group?.cycle ?? 0) &&
      inJuz(juz, pin)
    )
      return {
        chapter: pin.chapter as number,
        verse: pin.verse as number,
        assignment: pin.assignment as string | undefined,
      };
  } catch {}
  return null;
}
export const reference = (p: ReadingPosition) => p.chapter + ":" + p.verse;
