"use client";

import { Mic, RotateCcw, SkipForward, Square } from "lucide-react";
import type { AlignmentState } from "./align";
import type { VoiceEngineMode, VoiceStatus } from "./useLiveRecitation";
import s from "./Voice.module.css";

export function VoiceBar({
  label,
  status,
  mode,
  cloudAvailable,
  onModeChange,
  state,
  notice,
  onStart,
  onStop,
  onReset,
  onSkip,
  onRetry,
  hiddenMode = false,
  allowSkip = true,
}: {
  label: string;
  status: VoiceStatus;
  mode: VoiceEngineMode;
  cloudAvailable: boolean;
  onModeChange: (mode: VoiceEngineMode) => void;
  state: AlignmentState;
  notice: string;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  onRetry: () => void;
  onSkip: () => void;
  hiddenMode?: boolean;
  allowSkip?: boolean;
}) {
  const listening = status === "listening";
  const total = state.words.length;
  const starting = status === "starting";
  const gaps = state.words.filter(
    (w) => w.status === "skipped" || w.status === "mistake",
  );
  const retry = gaps[0];
  const preview = state.words.some((w) => w.status === "hearing");

  if (!total) return null;
  return (
    <div className={s.bar} role="region" aria-label="Live voice tracking">
      <div className={s.top}>
        <div className={s.status}>
          <span
            className={listening ? `${s.dot} ${s.dotLive}` : s.dot}
            aria-hidden="true"
          />
          <strong>
            {starting
              ? "Starting mic…"
              : listening
                ? "Listening"
                : state.needsReview
                  ? "Review"
                  : state.completed
                    ? "Matched"
                    : "Recite"}{" "}
            · {label}
          </strong>
          <span className={s.stats}>
            {state.matched}/{total} matched
            {preview
              ? " · hearing…"
              : gaps.length > 0
                ? " · " + gaps.length + " to check"
                : ""}
          </span>
        </div>

        <div className={s.controls}>
          {cloudAvailable && (
            <div className={s.engine} role="group" aria-label="Voice engine">
              <button
                type="button"
                aria-pressed={mode === "browser"}
                onClick={() => onModeChange("browser")}
              >
                Browser
              </button>
              <button
                type="button"
                aria-pressed={mode === "cloud"}
                onClick={() => onModeChange("cloud")}
              >
                Cloud AI
              </button>
            </div>
          )}

          {starting || listening ? (
            <button type="button" className={s.stopBtn} onClick={onStop}>
              <Square size={14} aria-hidden="true" />
              {starting ? "Cancel" : "Stop"}
            </button>
          ) : (
            !state.needsReview &&
            !state.completed &&
            total > 0 && (
              <button type="button" className={s.startBtn} onClick={onStart}>
                <Mic size={15} aria-hidden="true" />
                {state.matched > 0 ? "Resume mic" : "Start mic"}
              </button>
            )
          )}

          {retry && (state.needsReview || retry.status === "skipped") && (
            <button type="button" className={s.startBtn} onClick={onRetry}>
              Retry from word {retry.position}
            </button>
          )}
          {allowSkip &&
            !starting &&
            !state.completed &&
            !state.needsReview &&
            total > 0 && (
            <button
              type="button"
              className={s.utilBtn}
              onClick={onSkip}
              title="Skip current word"
            >
              <SkipForward size={14} aria-hidden="true" />
              Skip word
            </button>
          )}

          <button
            type="button"
            className={s.utilBtn}
            onClick={onReset}
            title="Reset ayah tracking"
          >
            <RotateCcw size={14} aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {state.needsReview ? (
        <p className={s.notice} role="status">
          {hiddenMode ? "Recall incomplete." : "Reading progress unchanged."}{" "}
          Check {gaps.length === 1 ? "word" : "words"}{" "}
          {gaps
            .slice(0, 5)
            .map((w) => w.position)
            .join(", ")}
          {gaps.length > 5 ? "…" : ""}.
        </p>
      ) : (
        state.lastMistake && (
          <p className={s.mistakeNote} role="status" aria-live="polite">
            Try word {state.lastMistake.position} again
            {!hiddenMode && (
              <>
                {" · expected "}
                <span lang="ar" dir="rtl">
                  {state.lastMistake.expected}
                </span>
              </>
            )}
            {" · detected "}
            <span lang="ar" dir="rtl">
              {state.lastMistake.spoken}
            </span>
          </p>
        )
      )}

      {!listening &&
        !starting &&
        !state.needsReview &&
        !state.completed &&
        !notice && (
          <small className={s.help}>
            {mode === "cloud"
              ? "Signed-in cloud mode sends audio clips for transcription."
              : "Your browser may send speech to its recognition service."}{" "}
            Word matching only. Tajwid is not assessed.
          </small>
        )}
      {notice && (
        <p className={s.notice} role="alert">
          {notice}
        </p>
      )}
    </div>
  );
}
