"use client";

import { useEffect, useState } from "react";
import { loadTranslation } from "@/lib/quran";
import s from "./Hafazan.module.css";

export function Meaning({
  chapter,
  verse,
}: {
  chapter: number;
  verse: number;
}) {
  const [language, set] = useState<"ms.basmeih" | "en.sahih">("ms.basmeih");
  const [value, show] = useState<string>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    loadTranslation(chapter, language, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) show(data[verse - 1]);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) show("");
      });
    return () => ctrl.abort();
  }, [language, chapter, verse, attempt]);
  return (
    <details>
      <summary>Ayah meaning</summary>
      <div className={s.row}>
        {(["ms.basmeih", "en.sahih"] as const).map((l) => (
          <button
            key={l}
            aria-pressed={l === language}
            onClick={() => {
              if (l !== language) {
                show(undefined);
                set(l);
              }
            }}
          >
            {l === "ms.basmeih" ? "Bahasa Melayu" : "English"}
          </button>
        ))}
      </div>
      {value === undefined ? (
        <p role="status">Loading…</p>
      ) : value ? (
        <>
          <p lang={language === "ms.basmeih" ? "ms" : "en"}>{value}</p>
          <small>
            {language === "ms.basmeih"
              ? "Abdullah Muhammad Basmeih"
              : "Saheeh International"}
          </small>
        </>
      ) : (
        <button
          onClick={() => {
            show(undefined);
            retry(attempt + 1);
          }}
        >
          Retry translation
        </button>
      )}
    </details>
  );
}
