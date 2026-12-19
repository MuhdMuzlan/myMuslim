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
  hiddenMode = false,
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
  onSkip: () => void;
  hiddenMode?: boolean;
}) {
  const listening = status === "listening";
  const total = state.words.length;

  return (
    <div className={s.bar} role="region" aria-label="Live voice tracking">
      <div className={s.top}>
        <div className={s.status}>
          <span
            className={listening ? `${s.dot} ${s.dotLive}` : s.dot}
            aria-hidden="true"
          />
          <strong>
            {listening ? "Listening" : "Live recitation"} · {label}
          </strong>
          <span className={s.stats}>
            {state.matched}/{total} words
            {state.mistakes > 0 ? ` · ${state.mistakes} mistake${state.mistakes > 1 ? "s" : ""}` : ""}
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

          {listening ? (
            <button type="button" className={s.stopBtn} onClick={onStop}>
              <Square size={14} aria-hidden="true" />
              Stop
            </button>
          ) : (
            <button type="button" className={s.startBtn} onClick={onStart}>
              <Mic size={15} aria-hidden="true" />
              {state.matched > 0 ? "Resume mic" : "Start mic"}
            </button>
          )}

          {!state.completed && total > 0 && (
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

      {state.lastMistake && (
        <p className={s.mistakeNote} role="status" aria-live="polite">
          Check word {state.lastMistake.position}
          {!hiddenMode && (
            <>
              {" · expected "}
              <span lang="ar" dir="rtl">
                {state.lastMistake.expected}
              </span>
            </>
          )}
          {" · heard "}
          <span lang="ar" dir="rtl">
            {state.lastMistake.spoken}
          </span>
        </p>
      )}

      {notice && (
        <p className={s.notice} role="alert">
          {notice}
        </p>
      )}
    </div>
  );
}
