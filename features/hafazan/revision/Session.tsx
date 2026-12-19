import { useState } from "react";
import Link from "next/link";
import { useAyah, label, date } from "../ayah";
import { grade, type Journal, type Pace } from "../../goals/model";
import s from "../Hafazan.module.css";

type Rating = boolean | "help";
function Prompt({ id, rate }: { id: string; rate: (r: Rating) => void }) {
  const { verse, failed, retry } = useAyah(id);
  const [hint, show] = useState(0);
  const [revealed, reveal] = useState(false);
  const [chapter, n] = id.split(":");
  return (
    <>
      <h2>{label(id)}</h2>
      {failed ? (
        <p role="alert">
          Ayah unavailable. Check your connection or download this surah.{" "}
          <button onClick={retry}>Retry</button>
        </p>
      ) : !verse ? (
        <p role="status">Opening ayah…</p>
      ) : (
        <>
          <div className={s.prompt}>
            {!revealed && !hint ? (
              <p>Recite from memory, then reveal the ayah to check.</p>
            ) : (
              <p className={s.arabic} lang="ar" dir="rtl">
                {revealed
                  ? verse.arabic
                  : verse.words
                      .slice(0, hint)
                      .map((w) => w.text)
                      .join(" ") + " …"}
              </p>
            )}
          </div>
          {!revealed ? (
            <div className={s.row}>
              {hint < verse.words.length - 1 && (
                <button onClick={() => show(hint + 1)}>
                  {hint ? "Next word" : "First word"}
                </button>
              )}
              <button className={s.primary} onClick={() => reveal(true)}>
                Reveal ayah
              </button>
            </div>
          ) : (
            <>
              <p>
                How did you do?{" "}
                {hint > 0
                  ? "You used a hint. Choose With help to revisit tomorrow."
                  : ""}
              </p>
              <div className={s.row}>
                <button onClick={() => rate(false)}>Try again</button>
                <button onClick={() => rate("help")}>With help</button>
                <button className={s.primary} onClick={() => rate(true)}>
                  Remembered
                </button>
              </div>
              <button
                onClick={() => {
                  reveal(false);
                  show(0);
                }}
              >
                Hide and retry
              </button>
            </>
          )}
          <Link
            href={"/studio?mode=hafazan&chapter=" + chapter + "&verse=" + n}
          >
            Listen or record in Studio
          </Link>
        </>
      )}
    </>
  );
}

export function Session({
  ids,
  journal,
  pace,
  update,
  finish,
}: {
  ids: string[];
  journal: Journal;
  pace?: Pace;
  update: (fn: (j: Journal) => Journal) => void;
  finish: () => void;
}) {
  const [round, setRound] = useState(ids);
  const [results, setResults] = useState<Rating[]>([]);
  const [notice, tell] = useState("");
  const id = round[results.length];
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
    <section className={s.panel}>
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
        <Prompt key={id} id={id} rate={rate} />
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
