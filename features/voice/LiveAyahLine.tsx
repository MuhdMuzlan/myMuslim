"use client";

import type { AlignedWord } from "./align";
import s from "./Voice.module.css";

export function LiveAyahLine({
  words,
  hidden = false,
  peekCount = 0,
}: {
  words: AlignedWord[];
  hidden?: boolean;
  peekCount?: number;
}) {
  return (
    <span className={s.line} lang="ar" dir="rtl">
      {words.map((word, index) => {
        const revealed =
          !hidden ||
          index < peekCount ||
          word.status === "matched" ||
          word.status === "corrected";

        if (!revealed) {
          const slotClass =
            word.status === "mistake"
              ? `${s.slot} ${s.slotMistake}`
              : word.status === "skipped"
                ? `${s.slot} ${s.slotSkipped}`
                : word.status === "active"
                  ? `${s.slot} ${s.slotActive}`
                  : s.slot;
          return (
            <span
              key={word.position}
              className={slotClass}
              title={
                word.status === "mistake" && word.spoken
                  ? `Heard: ${word.spoken}`
                  : word.status === "skipped"
                    ? "Skipped word"
                    : "Recite this word"
              }
              aria-label={
                word.status === "mistake"
                  ? `Mistake on word ${word.position}`
                  : `Hidden word ${word.position}`
              }
            >
              {"\u00A0".repeat(Math.max(3, Math.min(8, word.text.length)))}
            </span>
          );
        }

        const cls =
          word.status === "matched"
            ? `${s.word} ${s.matched}`
            : word.status === "corrected"
              ? `${s.word} ${s.corrected}`
              : word.status === "active"
                ? `${s.word} ${s.active}`
                : word.status === "mistake"
                  ? `${s.word} ${s.mistake}`
                  : word.status === "skipped"
                    ? `${s.word} ${s.skipped}`
                    : s.word;

        return (
          <span
            key={word.position}
            className={cls}
            title={
              word.status === "mistake" && word.spoken
                ? `Heard: ${word.spoken}`
                : word.status === "skipped"
                  ? "Skipped word"
                  : undefined
            }
          >
            {word.text}
          </span>
        );
      })}
    </span>
  );
}
