import { useState } from "react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { mastery, type Journal } from "../../goals/model";
import s from "../Hafazan.module.css";
const labels = {
  unseen: "Not started",
  learning: "Learning",
  due: "Needs revision",
  recalled: "Recalled",
  consistent: "Consistent",
};
export function SurahMap({
  journal,
  start,
}: {
  journal: Journal;
  start: (ids: string[]) => void;
}) {
  const [selected, choose] = useState<number>();
  const [query, find] = useState("");
  const [filter, set] = useState("all");
  const chapters = chapterCatalog.map((c) => {
    const ids = Array.from(
      { length: c.verseCount },
      (_, i) => c.id + ":" + (i + 1),
    );
    const states = ids.map((id) => mastery(journal, id));
    const done = states.filter((state) => state !== "unseen").length;
    const state = states.includes("due")
      ? "due"
      : !done
        ? "unseen"
        : states.every((v) => v === "consistent")
          ? "consistent"
          : done < c.verseCount || states.includes("learning")
            ? "learning"
            : "recalled";
    return { ...c, ids, states, done, state } as const;
  });
  const current = selected ? chapters[selected - 1] : null;
  const visible = chapters.filter(
    (c) =>
      (filter === "all" || c.state === filter) &&
      (!query.trim() ||
        String(c.id) === query.trim() ||
        c.name
          .toLowerCase()
          .replace(/[^a-z]/g, "")
          .includes(query.toLowerCase().replace(/[ '-]/g, "")) ||
        c.arabic.includes(query.trim())),
  );
  const due = current?.ids.filter((_, i) => current.states[i] === "due") ?? [];
  const fresh =
    current?.ids.filter((_, i) => current.states[i] === "unseen") ?? [];
  return (
    <section className={s.panel}>
      <div className={s.row}>
        <h2>Memorisation map</h2>
        <small>
          {chapters.filter((c) => c.done).length} / 114 surahs started
        </small>
      </div>
      <div className={s.legend}>
        {Object.entries(labels).map(([key, title]) => (
          <span key={key}>
            <i data-level={key} />
            {title}
          </span>
        ))}
      </div>
      {current ? (
        <>
          <div className={s.row}>
            <button onClick={() => choose(undefined)}>← All surahs</button>
            <strong>
              {current.name} · {current.done}/{current.verseCount}
            </strong>
          </div>
          <small>
            Select any ayah to practise. Consistent means three or more
            successful scheduled recalls.
          </small>
          <div className={s.row}>
            {due.length > 0 && (
              <button className={s.primary} onClick={() => start(due)}>
                Review {Math.min(20, due.length)} due
              </button>
            )}
            {!!fresh.length && (
              <button onClick={() => start(fresh.slice(0, 3))}>
                Learn next {Math.min(3, fresh.length)}
              </button>
            )}
          </div>
          <div className={s.tileGrid}>
            {current.ids.map((id, i) => (
              <button
                key={id}
                data-level={current.states[i]}
                title={labels[current.states[i]]}
                aria-label={id + " · " + labels[current.states[i]]}
                onClick={() => start([id])}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className={s.fields}>
            <label>
              Find surah
              <input
                type="search"
                value={query}
                onChange={(e) => find(e.target.value)}
                placeholder="Name or number"
              />
            </label>
            <label>
              Progress
              <select value={filter} onChange={(e) => set(e.target.value)}>
                <option value="all">All stages</option>
                {Object.entries(labels).map(([key, title]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small>
            Choose a surah to see individual ayat. A due ayah takes priority
            over the surah’s other stages.
          </small>
          <div className={s.map}>
            {visible.map((c) => (
              <button
                key={c.id}
                onClick={() => choose(c.id)}
                aria-label={
                  c.id +
                  ". " +
                  c.name +
                  " · " +
                  labels[c.state] +
                  " · " +
                  c.done +
                  " of " +
                  c.verseCount
                }
              >
                <span>
                  <i data-level={c.state} />
                  {c.id}. {c.name}
                </span>
                <small>
                  {c.done} / {c.verseCount}
                </small>
                <progress
                  aria-hidden="true"
                  value={c.done}
                  max={c.verseCount}
                />
              </button>
            ))}
          </div>
          {!visible.length && (
            <p>No matching surahs. Try a different name or stage.</p>
          )}
        </>
      )}
    </section>
  );
}
