// First ayah on each Madani page, from https://api.alquran.cloud/v1/meta
import starts from "../../lib/mushaf-pages.json" with { type: "json" };

export const count = starts.length;
export function pageOf(chapter: number, verse: number) {
  return (
    1 +
    starts.findLastIndex(
      ([s, a]) => s < chapter || (s === chapter && a <= verse),
    )
  );
}

export function startOf(page: number) {
  const [chapter, verse] = starts[page - 1];
  return { chapter, verse };
}
