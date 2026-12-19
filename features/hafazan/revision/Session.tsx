"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { Mic } from "lucide-react";
import { Meaning } from "../Meaning";
import { LocalAudioNote } from "../LocalAudioNote";
import { Recite } from "./Recite";
import { useAyah, label, date } from "../ayah";
import { grade, type Journal, type Pace } from "../../goals/model";
import { LiveAyahLine } from "@/features/voice/LiveAyahLine";
import { VoiceBar } from "@/features/voice/VoiceBar";
import { useLiveRecitation } from "@/features/voice/useLiveRecitation";
import type { AlignmentState } from "@/features/voice/align";
import s from "../Hafazan.module.css";

type Rating = boolean | "help";
const stages = ["Listen", "Repeat", "Recall", "Review"];

function suggestRating(
  snapshot: AlignmentState | null,
  hintCount: number,
): Rating | null {
  if (!snapshot || !snapshot.words.length) return null;
  if (snapshot.matched === 0 && snapshot.mistakes === 0) return null;
  if (snapshot.mistakes > 0) return false;
  const corrected = snapshot.words.some((w) => w.status === "corrected");
  if (hintCount > 0 || corrected) return "help";
  if (snapshot.matched === snapshot.words.length) return true;
  return "help";
}

function Prompt({
  id,
  rate,
  direct,
}: {
  id: string;
  rate: (r: Rating) => void;
  direct: boolean;
}) {
  const { verse, failed, retry } = useAyah(id);
  const [stage, move] = useState(direct ? 2 : 0);
  const [hint, show] = useState(0);
  const [recording, capture] = useState(false);
  const [recorded, ready] = useState(false);
  const [liveUsed, setLiveUsed] = useState(false);
  const [snapshot, setSnapshot] = useState<AlignmentState | null>(null);
  const [chapter, n] = id.split(":").map(Number);
  const title = useRef<HTMLHeadingElement>(null);

  const words = useMemo(() => verse?.words ?? [], [verse]);
  const live = useLiveRecitation({
    words,
    ayahKey: id,
    onComplete: ({ state }) => {
      setSnapshot(state);
      setLiveUsed(true);
      move(3);
    },
  });

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "nearest" });
  }, [stage]);

  useEffect(() => {
    if (
      stage !== 2 &&
      (live.status === "listening" || live.status === "starting")
    ) {
      live.stop();
    }
  }, [stage, live]);

  function go(next: number) {
    if (recording) return;
    if (live.status === "listening" || live.status === "starting") {
      setSnapshot(live.state);
      live.stop();
    }
    if (next === 3 && liveUsed)
      setSnapshot(
        live.state.matched || live.state.mistakes ? live.state : null,
      );
    if (next === 2) {
      setSnapshot(null);
      setLiveUsed(false);
      live.reset();
    }
    if (next !== 3) show(0);
    move(next);
  }

  const suggestion = stage === 3 ? suggestRating(snapshot, hint) : null;
  const listening = live.status === "listening" || live.status === "starting";

  return (
    <>
      <h2 ref={title} tabIndex={-1}>
        {label(id)}
      </h2>
      <div className={s.steps} role="group" aria-label="Memorisation stages">
        {stages.map((name, i) => (
          <button
            key={name}
            disabled={recording}
            aria-pressed={stage === i}
            onClick={() => {
              if (i !== stage) go(i);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {failed ? (
        <p role="alert">
          Ayah unavailable. Check your connection or download this surah.{" "}
          <button onClick={retry}>Retry</button>
        </p>
      ) : !verse ? (
        <p role="status">Opening ayah…</p>
      ) : (
        <>
          <p>
            {
              [
                "Follow the reciter and notice where each phrase ends.",
                "Read along three times. Try the last repetition on your own.",
                "Recite from memory. Live recall reveals matched words. You can also check the ayah yourself.",
                "Check your recitation against the text before rating it.",
              ][stage]
            }
          </p>
          <div className={s.prompt}>
            {stage === 2 ? (
              <p className={s.arabic} lang="ar" dir="rtl">
                <LiveAyahLine
                  words={live.state.words}
                  hidden
                  peekCount={hint}
                />
              </p>
            ) : stage === 3 && snapshot ? (
              <p className={s.arabic} lang="ar" dir="rtl">
                <LiveAyahLine words={snapshot.words} />
              </p>
            ) : (
              <p className={s.arabic} lang="ar" dir="rtl">
                {verse.arabic}
              </p>
            )}
          </div>

          {stage === 2 &&
            !recording &&
            (listening || liveUsed || live.notice) && (
              <VoiceBar
                label={label(id)}
                status={live.status}
                mode={live.mode}
                cloudAvailable={live.cloudAvailable}
                onModeChange={live.setMode}
                state={live.state}
                notice={live.notice}
                onStart={() => {
                  setLiveUsed(true);
                  live.start();
                }}
                onStop={() => {
                  setSnapshot(live.state);
                  live.stop();
                }}
                onReset={() => {
                  setSnapshot(null);
                  live.reset();
                }}
                onRetry={live.retry}
                onSkip={live.skipCurrent}
                hiddenMode
              />
            )}

          {stage !== 2 && !recording && (
            <Recite key={stage} ids={[id]} repeating={stage === 1} />
          )}
          {stage === 0 && <Meaning chapter={chapter} verse={n} />}
          <div className={s.controls}>
            {stage === 0 && (
              <button className={s.primary} onClick={() => go(1)}>
                Repeat aloud →
              </button>
            )}
            {stage === 1 && (
              <button
                disabled={recording}
                className={s.primary}
                onClick={() => go(2)}
              >
                Hide and recall →
              </button>
            )}
            {stage === 2 && (
              <>
                {!liveUsed && (
                  <button
                    type="button"
                    disabled={recording}
                    className={s.primary}
                    onClick={() => setLiveUsed(true)}
                  >
                    <Mic size={16} aria-hidden="true" /> Live recall
                  </button>
                )}
                {hint < verse.words.length - 1 && (
                  <button disabled={recording} onClick={() => show(hint + 1)}>
                    {hint ? "Peek next word" : "Peek first word"}
                  </button>
                )}
                <button
                  disabled={recording}
                  onClick={() => {
                    if (
                      liveUsed ||
                      live.state.matched > 0 ||
                      live.state.mistakes > 0
                    ) {
                      setSnapshot(live.state);
                    }
                    go(3);
                  }}
                >
                  Reveal ayah
                </button>
              </>
            )}
            {stage === 3 && (
              <>
                {snapshot && (
                  <small role="status">
                    Voice check · {snapshot.matched}/{snapshot.words.length}{" "}
                    words matched
                    {snapshot.mistakes > 0
                      ? ` · ${snapshot.mistakes} to check`
                      : snapshot.completed
                        ? " · all words matched"
                        : " · incomplete"}
                    {suggestion !== null
                      ? ` · Suggested: ${
                          suggestion === true
                            ? "Remembered"
                            : suggestion === "help"
                              ? "With help"
                              : "Try again"
                        }`
                      : ""}
                  </small>
                )}
                {snapshot && !snapshot.completed && (
                  <small>
                    Retry without the mic to rate your own recall, or finish
                    matching the ayah.
                  </small>
                )}
                {hint > 0 && (
                  <small>
                    You used a hint. Choose With help or try again without
                    hints.
                  </small>
                )}
                <button
                  disabled={recording}
                  className={suggestion === false ? s.primary : undefined}
                  onClick={() => rate(false)}
                >
                  Try again
                </button>
                <button
                  disabled={recording}
                  className={
                    suggestion === "help" || (suggestion === null && hint > 0)
                      ? s.primary
                      : undefined
                  }
                  onClick={() => rate("help")}
                >
                  With help
                </button>
                <button
                  disabled={
                    recording || !!hint || !!(snapshot && !snapshot.completed)
                  }
                  className={
                    !hint &&
                    !(snapshot && !snapshot.completed) &&
                    (suggestion === true || suggestion === null)
                      ? s.primary
                      : undefined
                  }
                  onClick={() => rate(true)}
                >
                  Remembered
                </button>
              </>
            )}
          </div>
          {stage === 3 && (
            <button disabled={recording} onClick={() => go(2)}>
              Hide and retry
            </button>
          )}
          {!listening && (
            <details
              className={s.take}
              onToggle={(e) => {
                if (recording) e.currentTarget.open = true;
              }}
            >
              <summary>
                {recording
                  ? "Recording in progress"
                  : recorded
                    ? "Play your recording"
                    : "Record yourself · Optional"}
              </summary>
              <LocalAudioNote
                reference={id}
                onCaptureChange={capture}
                onComplete={() => ready(true)}
              />
            </details>
          )}
          <Link href={"/read?bookmark=" + chapter + ":" + n}>
            Open in Reader ↗
          </Link>
        </>
      )}
    </>
  );
}

export function Session({
  ids,
  recallOnly,
  journal,
  pace,
  update,
  finish,
}: {
  ids: string[];
  recallOnly: boolean;
  journal: Journal;
  pace?: Pace;
  update: (fn: (j: Journal) => Journal) => void;
  finish: () => void;
}) {
  const [round, setRound] = useState(ids);
  const [results, setResults] = useState<Rating[]>([]);
  const [notice, tell] = useState("");
  const id = round[results.length];
  useEffect(() => {
    document.querySelectorAll("audio").forEach((a) => a.pause());
  }, []);
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, [id]);
  const missed = round.filter((_, i) => results[i] === false);
  function rate(r: Rating) {
    const card = grade(journal, id, r, pace).cards[id];
    update((j) => grade(j, id, r, pace));
    setResults([...results, r]);
    tell(
      id +
        " · " +
        (r === false ? "Due again today" : "Next review " + date(card.due)),
    );
  }
  return (
    <section
      ref={top}
      className={s.panel + " " + s.session}
      aria-label="Personal Hafazan"
    >
      <div className={s.row}>
        <strong>
          {results.length} / {round.length} practised
        </strong>
        <button onClick={finish}>{id ? "End session" : "Done"}</button>
      </div>
      <progress
        max={round.length}
        value={results.length}
        aria-label="Practice session"
      />
      <div className={s.notice} role="status">
        {notice}
      </div>
      {id ? (
        <Prompt direct={recallOnly} key={id} id={id} rate={rate} />
      ) : (
        <>
          <h2>Session complete</h2>
          <p>
            {results.filter((x) => x === true).length} remembered ·{" "}
            {results.filter((x) => x === "help").length} with help ·{" "}
            {missed.length} to retry
          </p>
          {missed.length > 0 && (
            <button
              className={s.primary}
              onClick={() => {
                setRound(missed);
                setResults([]);
                tell("");
              }}
            >
              Retry missed ayat ({missed.length})
            </button>
          )}
          <p>
            Each ayah counts once toward today’s goal, even if you repeat it.
          </p>
        </>
      )}
    </section>
  );
}
