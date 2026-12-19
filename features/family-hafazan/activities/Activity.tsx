import { useState } from "react";
import { label, useAyah } from "../../hafazan/ayah";
import {
  modes,
  evenings,
  rate,
  undo,
  finish,
  reviews,
  type Game,
  type Result,
} from "../plans/model";
import { Listen, Meaning } from "./Support";
import s from "../Family.module.css";

type Props = { game: Game; save: (game: Game) => void };
function Turn({ game, save }: Props) {
  const round = game.round!;
  const { chapter, verse: n, reader } = round.turns[round.index];
  const id = chapter + ":" + n;
  const { verse, failed, retry } = useAyah(id);
  const person = game.players[reader],
    coach = game.players[(reader + 1) % game.players.length];
  const [step, set] = useState<"handoff" | "coach" | "recite" | "check">(
    "handoff",
  );
  const [hint, show] = useState(0);
  const echo = round.mode === "echo",
    read = round.mode === "read";
  const visible = step === "coach" || step === "check";
  const end = round.index + 1 === round.turns.length;
  const submit = (result: Result["rating"]) => save(rate(game, result));
  return (
    <>
      <div className={s.hero}>
        <small>{label(id)}</small>
        <h2>
          {step === "handoff"
            ? "Pass to " + (echo ? coach : person)
            : step === "coach"
              ? coach + " leads"
              : step === "check" && !read
                ? coach + " checks"
                : person + " reads"}
        </h2>
        <p>
          {step === "handoff"
            ? person + " is the reader. " + coach + " is the coach."
            : step === "coach"
              ? "Read aloud once, then hide the ayah and pass to " +
                person +
                "."
              : step === "recite"
                ? echo
                  ? "Repeat what you heard."
                  : "Recite the ayah from memory."
                : ""}
        </p>
        {step === "handoff" && (
          <button
            onClick={() => set(echo ? "coach" : read ? "check" : "recite")}
          >
            Ready
          </button>
        )}
      </div>
      {step !== "handoff" &&
        (failed ? (
          <div role="alert">
            Could not open the ayah. Check your connection or download this
            surah in Audio. <button onClick={retry}>Retry</button>
          </div>
        ) : !verse ? (
          <p role="status">Opening ayah…</p>
        ) : (
          <>
            {visible ? (
              <div className={s.text}>
                <p className={s.arabic} lang="ar" dir="rtl">
                  {verse.arabic}
                </p>
                <Listen chapter={chapter} verse={n} />
                <Meaning chapter={chapter} verse={n} />
              </div>
            ) : (
              <>
                {hint > 0 && (
                  <p className={s.arabic} lang="ar" dir="rtl">
                    {verse.words
                      .slice(0, hint)
                      .map((w) => w.text)
                      .join(" ")}{" "}
                    …
                  </p>
                )}
                <div className={s.row}>
                  {hint < verse.words.length - 1 && (
                    <button onClick={() => show(hint + 1)}>
                      {hint ? "Next word" : "First word"}
                    </button>
                  )}
                  <button className={s.primary} onClick={() => set("check")}>
                    Reveal and check
                  </button>
                </div>
              </>
            )}
            {step === "coach" && (
              <button className={s.primary} onClick={() => set("recite")}>
                Hide and pass to {person}
              </button>
            )}
            {step === "check" &&
              (read ? (
                <button className={s.primary} onClick={() => submit("read")}>
                  {end ? "Finish reading" : "Read · Next turn"}
                </button>
              ) : (
                <>
                  <p>
                    Check together. {hint ? "A hint was used. " : ""}“Practise
                    again” saves this ayah for {person}’s review.
                  </p>
                  <div className={s.row}>
                    <button
                      onClick={() => {
                        show(0);
                        set("recite");
                      }}
                    >
                      Hide and retry
                    </button>
                    <button onClick={() => submit("help")}>
                      Practise again
                    </button>
                    <button
                      className={s.primary}
                      onClick={() => submit("solo")}
                    >
                      Remembered
                    </button>
                  </div>
                </>
              ))}
          </>
        ))}
    </>
  );
}

export function Activity({ game, save, pause }: Props & { pause: () => void }) {
  const r = game.round!;
  const complete = r.index === r.turns.length;
  const night = evenings(game.settings)[game.day];
  return (
    <section className={s.card}>
      <div className={s.row}>
        <strong>{r.review ? "Family review" : modes[r.mode].name}</strong>
        <button onClick={pause}>Pause session</button>
      </div>
      <small role="status">
        {complete
          ? "All turns complete"
          : "Turn " + (r.index + 1) + " of " + r.turns.length}
      </small>
      <progress
        aria-label="Turns completed"
        max={r.turns.length}
        value={r.index}
      />
      {complete ? (
        <>
          <h2>
            {r.review
              ? "Review complete"
              : "Evening " + (game.day + 1) + " together"}
          </h2>
          <p>
            {r.index} turns completed · {reviews(game).length} saved for review
          </p>
          <div className={s.hero}>
            <small>Before you finish</small>
            <p>
              {r.review
                ? "Take turns sharing one thing your coach helped you remember."
                : night.prompt}
            </p>
          </div>
          <button className={s.primary} onClick={() => save(finish(game))}>
            {r.review ? "Finish review" : "Finish evening"}
          </button>
        </>
      ) : (
        <Turn key={r.index} game={game} save={save} />
      )}
      {r.index > 0 && (
        <button onClick={() => save(undo(game))}>Undo last turn</button>
      )}
    </section>
  );
}
