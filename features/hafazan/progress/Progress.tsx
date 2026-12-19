import { SurahMap } from "./Map";
import { useState } from "react";
import { offset, type Journal } from "../../goals/model";
import { date, label } from "../ayah";
import { chapterCatalog } from "@/lib/quran-data.json";
import s from "../Hafazan.module.css";

export function Progress({
  journal,
  start,
}: {
  journal: Journal;
  start: (ids: string[]) => void;
}) {
  const [filter, select] = useState("all");
  const ids = Object.keys(journal.cards).sort(
    (a, b) =>
      journal.cards[a].due.localeCompare(journal.cards[b].due) ||
      a.localeCompare(b, "en", { numeric: true }),
  );
  const [limit, show] = useState(20);
  const chapters = new Set(ids.map((id) => Number(id.split(":")[0])));
  const [surah, choose] = useState(0);
  const due = (id: string) => journal.cards[id].due;
  const matches = ids.filter((id) => !surah || id.startsWith(surah + ":"));
  const visible = matches.filter(
    (id) =>
      filter === "all" ||
      (filter === journal.day ? due(id) <= filter : due(id) === filter),
  );
  const strong = matches.filter((id) => journal.cards[id].level >= 3).length;
  const max = surah ? chapterCatalog[surah - 1].verseCount : 6236;
  return (
    <>
      <SurahMap journal={journal} start={start} />
      <section className={s.panel}>
        <h2>Memorisation progress</h2>
        <label>
          Show progress for
          <select
            value={surah}
            onChange={(e) => {
              choose(Number(e.target.value));
              select("all");
              show(20);
            }}
          >
            <option value="0">All surahs</option>
            {chapterCatalog
              .filter((c) => chapters.has(c.id))
              .map((c) => (
                <option value={c.id} key={c.id}>
                  {c.id}. {c.name}
                </option>
              ))}
          </select>
        </label>
        <div className={s.stats}>
          <div>
            <b>{matches.length}</b>Practised
          </div>
          <div>
            <b>{strong}</b>Level 3+
          </div>
          <div>
            <b>{max - matches.length}</b>Unseen
          </div>
        </div>
        <progress
          value={matches.length}
          max={max}
          aria-label="Ayat practised"
        />
        <p>
          Level 3+ means at least three successful recall ratings on separate
          due dates. This tracks self-assessment.
        </p>
        <h3>Next seven days</h3>
        <small>
          Malaysia time · Today includes overdue ayat. Select a date to see its
          reviews.
        </small>
        <div className={s.week}>
          {Array.from({ length: 7 }, (_, i) => {
            const day = offset(journal.day, i);
            const count = matches.filter((id) =>
              i ? due(id) === day : due(id) <= day,
            ).length;
            return (
              <button
                key={day}
                aria-label={date(day) + ", " + count + " due"}
                aria-pressed={filter === day}
                onClick={() => {
                  select(filter === day ? "all" : day);
                  show(20);
                }}
              >
                <span>{i ? date(day).split(",")[0].slice(0, 3) : "Today"}</span>
                {Number(day.slice(-2))}
                <strong>{count}</strong>
              </button>
            );
          })}
        </div>
        <div className={s.row}>
          <h3>
            {filter === "all" ? "All reviews" : date(filter)} · {visible.length}
          </h3>
          {filter !== "all" && (
            <button onClick={() => select("all")}>Show all</button>
          )}
        </div>
        {!visible.length && (
          <p>
            {ids.length
              ? "No reviews for this date."
              : "Rate an ayah in Practice to start tracking."}
          </p>
        )}
        {visible.slice(0, limit).map((id) => (
          <div key={id} className={s.item}>
            <div>
              <strong>{label(id)}</strong>
              <small>
                Level {journal.cards[id].level} of 5 ·{" "}
                {due(id) <= journal.day ? "Due now" : date(due(id))}
              </small>
            </div>
            <button onClick={() => start([id])}>Review {id}</button>
          </div>
        ))}
        {visible.length > limit && (
          <button onClick={() => show(limit + 20)}>Show more</button>
        )}
      </section>
    </>
  );
}
