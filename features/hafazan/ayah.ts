import { chapterCatalog } from "@/lib/quran-data.json";
import { loadArabic, type Verse } from "@/lib/quran";
import { useState, useEffect } from "react";

export function label(id: string) {
  const [chapter, verse] = id.split(":").map(Number);
  return chapterCatalog[chapter - 1].name + " · " + chapter + ":" + verse;
}
export function date(day: string) {
  return new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function useAyah(id: string) {
  const [version, setVersion] = useState(0);
  const [result, set] = useState<{ id: string; verse?: Verse }>();
  useEffect(() => {
    const controller = new AbortController();
    const [chapter, n] = id.split(":").map(Number);
    loadArabic(chapter, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) set({ id, verse: data.verses[n - 1] });
      })
      .catch(() => {
        if (!controller.signal.aborted) set({ id });
      });
    return () => controller.abort();
  }, [id, version]);
  const active = result?.id === id ? result : undefined;
  return {
    verse: active?.verse,
    failed: !!active && !active.verse,
    retry() {
      set(undefined);
      setVersion((v) => v + 1);
    },
  };
}
