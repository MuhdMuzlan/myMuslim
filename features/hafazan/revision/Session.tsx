import { Meaning } from "../../family-hafazan/activities/Support";
import { LocalPractice } from "../../studio/LocalPractice";
import { Recite } from "./Recite";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useAyah, label, date } from "../ayah";
import { grade, type Journal, type Pace } from "../../goals/model";
import s from "../Hafazan.module.css";

type Rating = boolean | "help";
const stages = ["Listen", "Repeat", "Recall", "Review"];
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
  const [chapter, n] = id.split(":").map(Number);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "nearest" });
  }, [stage]);
  function go(next: number) {
    if (recording) return;
    if (next !== 3) show(0);
    move(next);
  }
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
                "Recite without looking. Reveal the ayah when you’re ready.",
                "Check your recitation against the text before rating it.",
              ][stage]
            }
          </p>
          <div className={s.prompt}>
            {stage === 2 && !hint ? (
              <strong>Ayah hidden · {verse.words.length} words</strong>
            ) : (
              <p className={s.arabic} lang="ar" dir="rtl">
                {stage === 2
                  ? verse.words
                      .slice(0, hint)
                      .map((w) => w.text)
                      .join(" ") + " …"
                  : verse.arabic}
              </p>
            )}
          </div>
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
                {hint < verse.words.length - 1 && (
                  <button disabled={recording} onClick={() => show(hint + 1)}>
                    {hint ? "Next word" : "First word"}
                  </button>
                )}
                <button
                  disabled={recording}
                  className={s.primary}
                  onClick={() => go(3)}
                >
                  Reveal ayah
                </button>
              </>
            )}
            {stage === 3 && (
              <>
                {hint > 0 && (
                  <small>
                    You used a hint. Choose With help or try again without
                    hints.
                  </small>
                )}
                <button disabled={recording} onClick={() => rate(false)}>
                  Try again
                </button>
                <button disabled={recording} onClick={() => rate("help")}>
                  With help
                </button>
                <button
                  disabled={recording || !!hint}
                  className={s.primary}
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
            <LocalPractice
              temporary
              reference={id}
              onCaptureChange={capture}
              onComplete={() => ready(true)}
            />
          </details>
          <Link
            href={"/studio?mode=hafazan&chapter=" + chapter + "&verse=" + n}
          >
            Open in Studio ↗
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
