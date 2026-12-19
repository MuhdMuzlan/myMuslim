import { useState } from "react";
import { label } from "../../hafazan/ayah";
import {
  begin,
  evenings,
  range,
  modes,
  plans,
  reviews,
  type Game,
  type Mode,
} from "../plans/model";
import { Share } from "../plans/Share";
import s from "../Family.module.css";

export function Dashboard({
  game,
  save,
  resume,
  replace,
  clear,
}: {
  game: Game;
  save: (g: Game) => void;
  resume: () => void;
  replace: () => void;
  clear: () => void;
}) {
  const schedule = evenings(game.settings);
  const tonight = schedule[game.day];
  const upcoming = reviews(game);
  const [activity, change] = useState<Mode>(tonight?.mode ?? "recall");
  const [confirm, ask] = useState(false);
  const total = new Set(
    game.history.filter((r) => !r.review).map((t) => t.chapter + ":" + t.verse),
  ).size;
  return (
    <>
      <section className={s.hero}>
        <small>
          {plans[game.settings.kind].name} · {game.day} / {schedule.length}{" "}
          evenings
        </small>
        <progress
          aria-label="Evenings completed"
          max={schedule.length}
          value={game.day}
        />
        <h2>
          {game.round?.review
            ? "Family review"
            : tonight
              ? range(tonight)
              : "Plan complete"}
        </h2>
        {game.round ? (
          <>
            <p>
              {game.round.index} of {game.round.turns.length} turns complete
            </p>
            <button onClick={resume}>Resume session</button>
          </>
        ) : tonight ? (
          <>
            <label>
              Evening {game.day + 1} activity
              <select
                value={activity}
                onChange={(e) => change(e.target.value as Mode)}
              >
                {Object.entries(modes).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <p>{modes[activity].guide}</p>
            <button onClick={() => save(begin(game, activity))}>
              Start evening {game.day + 1}
            </button>
          </>
        ) : (
          <p>
            You covered {total} different ayat together. Revisit tricky turns or
            choose a new plan.
          </p>
        )}
      </section>
      <section className={s.card}>
        <div className={s.row}>
          <h2>Family progress</h2>
          <strong>{total} ayat covered</strong>
        </div>
        {game.players.map((name, i) => {
          const turns = game.history.filter((t) => t.reader === i);
          const review = upcoming.filter((t) => t.reader === i);
          const solo = new Set(
            turns
              .filter((t) => t.rating === "solo")
              .map((t) => t.chapter + ":" + t.verse),
          );
          return (
            <div className={s.member} key={i}>
              <strong>{name}</strong>
              <small>
                {turns.length} {turns.length === 1 ? "turn" : "turns"} ·{" "}
                {solo.size} recalled ·{" "}
                {turns.filter((t) => t.rating === "assisted").length} with help
                · {review.length} to revisit
              </small>
              {review.length > 0 && (
                <small>
                  {review
                    .map((t) => label(t.chapter + ":" + t.verse))
                    .join(", ")}
                </small>
              )}
            </div>
          );
        })}
        {upcoming.length > 0 && !game.round && (
          <button
            className={s.primary}
            onClick={() => save(begin(game, "recall", true))}
          >
            Review tricky turns ({upcoming.length})
          </button>
        )}
        <small>
          Review turns go back to their original reader. Family ratings stay
          separate from personal goals.
        </small>
      </section>
      <section className={s.card}>
        <details open={schedule.length <= 7}>
          <summary>Evening guide</summary>
          <ol>
            {schedule.map((e, i) => (
              <li key={i}>
                <strong>{range(e)}</strong> ·{" "}
                {i < game.day ? "Complete" : modes[e.mode].name}
                {game.day === i ? " · Up next" : ""}
              </li>
            ))}
          </ol>
        </details>
        <Share spec={game.settings} />
        <div className={s.row}>
          <button onClick={replace}>New plan</button>
          <button onClick={() => ask(true)}>Clear family data</button>
        </div>
        {confirm && (
          <div role="alert">
            <p>
              Remove this family plan, nicknames and all its progress from this
              browser? This cannot be undone.
            </p>
            <div className={s.row}>
              <button onClick={() => ask(false)}>Keep plan</button>
              <button onClick={clear}>Yes, clear data</button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
