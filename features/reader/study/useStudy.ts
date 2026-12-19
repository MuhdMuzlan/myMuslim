import { useEffect, useState } from "react";
import { loadTranslation } from "@/lib/quran";
import { chapterCatalog } from "@/lib/quran-data.json";
import { loadWords } from "./data";

export type Preferences = {
  english: boolean; // Existing translation visibility flag for saved profiles.
  focus: boolean;
  flow?: boolean;
  theme?: "paper" | "white" | "night" | "black";
  spacing?: number;
  translationSize?: number;
  script?: "quran" | "system";
  zoom?: boolean;
  spread?: boolean;
  awake?: boolean;
  edition?: "ms.basmeih" | "en.sahih";
  tajwid?: boolean;
  words?: boolean;
  inline?: boolean;
};

function useResource<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
) {
  const [attempt, retry] = useState(0);
  const [state, set] = useState<{ key: string; value?: T; error?: boolean }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    let active = true;
    load(controller.signal)
      .then((value) => {
        if (active) set({ key, value });
      })
      .catch(() => {
        if (active) set({ key, error: true });
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [key, attempt]);
  const result = key && state?.key === key ? state : undefined;
  return {
    data: result?.value,
    failed: result?.error,
    pending: !!key && !result,
    retry() {
      set(undefined);
      retry((n) => n + 1);
    },
  };
}

export function useStudy(id: number, view: Preferences) {
  const edition = view.edition ?? "ms.basmeih";
  const translation = useResource(view.english ? edition + id : "", (signal) =>
    loadTranslation(id, edition, signal),
  );
  const words = useResource(
    view.words || view.tajwid ? String(id) : "",
    (signal) => loadWords(id, chapterCatalog[id - 1].verseCount, signal),
  );
  return { edition, translation, words };
}
