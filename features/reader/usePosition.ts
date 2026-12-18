"use client";
import { read, write } from "@/features/account/storage";
import { useEffect, useState } from "react";
import { chapterCatalog } from "@/lib/quran-data.json";
import type { ReadingPosition } from "./ReaderView";

const key = "quran-companion:position";
export function usePosition() {
  const [position, setPosition] = useState<ReadingPosition | null>(null);
  const [saved, mark] = useState(false);
  useEffect(() => {
    function refresh() {
      try {
        const p = JSON.parse(read(key) ?? "null");
        if (
          Number.isInteger(p?.chapter) &&
          Number.isInteger(p.verse) &&
          p.verse > 0 &&
          chapterCatalog[p.chapter - 1]?.verseCount >= p.verse
        ) {
          mark(true);
          setPosition(p);
          return;
        }
      } catch {}
      setPosition({ chapter: 1, verse: 1 });
    }
    const sync = (event: Event) => {
      if ((event as CustomEvent).detail.key === key) refresh();
    };
    refresh();
    window.addEventListener("profile-change", sync);
    return () => window.removeEventListener("profile-change", sync);
  }, []);
  function save(p: ReadingPosition) {
    setPosition(p);
    try {
      write(key, JSON.stringify(p));
      mark(true);
      return true;
    } catch {
      return false;
    }
  }
  return { position, saved, save };
}
