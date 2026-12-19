"use client";

import { useEffect, useRef } from "react";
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
  const line = useRef<HTMLSpanElement>(null);
  const index = words.findIndex(
    (w) =>
      w.status === "active" || w.status === "mistake" || w.status === "hearing",
  );
  useEffect(() => {
    if (
      index < 0 ||
      !words.some((w) => w.status === "matched" || w.status === "corrected")
    )
      return;
    const target = line.current?.children[index];
    if (!target) return;
    const box = target.getBoundingClientRect();
    const bar = document.querySelector("." + s.bar)?.getBoundingClientRect();
    if (
      box.bottom > window.innerHeight - 96 ||
      box.top < (bar && bar.top < 150 ? bar.bottom : 0)
    ) {
      target.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [index, words]);
  return (
    <span ref={line} className={s.line} lang="ar" dir="rtl">
      {words.map((word, index) => {
        const revealed =
          !hidden ||
          index < peekCount ||
          word.status === "matched" ||
          word.status === "corrected";

        if (!revealed) {
          const slotClass =
            word.status === "hearing"
              ? s.slot + " " + s.hearing
              : word.status === "mistake"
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
                  ? `Check word ${word.position}`
                  : `Hidden word ${word.position}`
              }
            >
              {"\u00A0".repeat(Math.max(3, Math.min(8, word.text.length)))}
            </span>
          );
        }

        const cls =
          word.status === "hearing"
            ? s.word + " " + s.hearing
            : word.status === "matched"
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
