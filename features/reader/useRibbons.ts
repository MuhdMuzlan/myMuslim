import { useEffect, useState } from "react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { read, write } from "../account/storage";
import type { ReadingPosition } from "./ReaderView";
export const ribbons = {
  Reading: "#168663",
  Hafazan: "#3672c7",
  Family: "#b07b16",
  Favourite: "#9153c0",
  Revision: "#cf4d50",
};
export type Ribbon = keyof typeof ribbons;
type Mark = ReadingPosition & { ribbon?: Ribbon };
const key = "quran-companion:bookmarks";
export function useRibbons() {
  const [marks, set] = useState<Mark[]>([]);
  const [error, warn] = useState(false);
  useEffect(() => {
    function load() {
      try {
        const list = JSON.parse(read(key) ?? "[]");
        set(
          Array.isArray(list)
            ? list.filter(
                (m) =>
                  Number.isInteger(m?.chapter) &&
                  Number.isInteger(m.verse) &&
                  m.verse > 0 &&
                  chapterCatalog[m.chapter - 1]?.verseCount >= m.verse,
              )
            : [],
        );
      } catch {
        warn(true);
      }
    }
    load();
    function sync(e: StorageEvent) {
      if (e.key === key || !e.key) load();
    }
    window.addEventListener("storage", sync);
    window.addEventListener("profile-change", load);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("profile-change", load);
    };
  }, []);
  function change({ chapter, verse }: ReadingPosition, ribbon?: Ribbon) {
    const next = marks.filter(
      (m) => m.chapter !== chapter || m.verse !== verse,
    );
    if (ribbon) next.push({ chapter, verse, ribbon });
    set(next);
    try {
      write(key, JSON.stringify(next));
      warn(false);
    } catch {
      warn(true);
    }
  }
  return { marks, change, error };
}
