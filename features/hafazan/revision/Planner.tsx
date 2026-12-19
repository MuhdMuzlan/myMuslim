import { useState } from "react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { schedules, type Pace, type LearningGoals } from "../../goals/model";
import s from "../Hafazan.module.css";

export function Planner({
  goals,
  save,
  cancel,
}: {
  goals: LearningGoals;
  save: (next: LearningGoals) => void;
  cancel: () => void;
}) {
  const [chapter, choose] = useState(
    goals.passage?.chapter ?? (goals.reviewsOnly ? 0 : 1),
  );
  const max = chapterCatalog[chapter - 1]?.verseCount ?? 1;
  const [first, setFirst] = useState(String(goals.passage?.first ?? 1));
  const [last, setLast] = useState(String(goals.passage?.last ?? max));
  const [pace, change] = useState<Pace>(goals.pace ?? "steady");
  return (
    <form
      className={s.plan}
      onSubmit={(e) => {
        e.preventDefault();
        save({
          ...goals,
          pace,
          reviewsOnly: !chapter,
          sessionMinutes: Number(new FormData(e.currentTarget).get("minutes")),
          newPerSession: Number(new FormData(e.currentTarget).get("new")),
          recall: Number(new FormData(e.currentTarget).get("goal")),
          passage: chapter
            ? { chapter, first: Number(first), last: Number(last) }
            : undefined,
        });
      }}
    >
      <h2 id="plan-heading">Revision plan</h2>
      <label>
        Surah
        <select
          value={chapter}
          onChange={(e) => {
            const id = Number(e.target.value);
            choose(id);
            setFirst("1");
            setLast(String(chapterCatalog[id - 1]?.verseCount ?? 1));
          }}
        >
          <option value={0}>Existing reviews only</option>
          {chapterCatalog.map((c) => (
            <option key={c.id} value={c.id}>
              {c.id}. {c.name}
            </option>
          ))}
        </select>
      </label>
      {chapter > 0 && (
        <div className={s.fields}>
          <label>
            First ayah
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              value={first}
              onChange={(e) => setFirst(e.target.value)}
              required
            />
          </label>
          <label>
            Last ayah
            <input
              type="number"
              inputMode="numeric"
              min={Number(first) || 1}
              max={max}
              value={last}
              onChange={(e) => setLast(e.target.value)}
              required
            />
          </label>
        </div>
      )}
      <label>
        Ayat per day
        <input
          name="goal"
          type="number"
          inputMode="numeric"
          min={0}
          max={6236}
          required
          defaultValue={goals.recall}
        />
      </label>
      <small>
        Shared with Daily goals. Zero lets you practise at your own pace.
      </small>
      <div className={s.fields}>
        <label>
          Session length
          <select name="minutes" defaultValue={goals.sessionMinutes ?? 0}>
            <option value={0}>Flexible</option>
            {[3, 5, 10, 15, 20, 30].map((m) => (
              <option key={m} value={m}>
                About {m} min
              </option>
            ))}
          </select>
        </label>
        <label>
          New ayat per session
          <input
            name="new"
            type="number"
            required
            min={0}
            max={20}
            defaultValue={goals.newPerSession ?? 20}
          />
        </label>
      </div>
      <small>
        New ayat are a maximum. Set zero for revision only. Time estimates guide
        the queue and never stop your recitation.
      </small>
      <label>
        Review spacing
        <select value={pace} onChange={(e) => change(e.target.value as Pace)}>
          <option value="frequent">Frequent</option>
          <option value="steady">Steady</option>
          <option value="extended">Extended</option>
        </select>
      </label>
      <p>
        After each successful review, wait{" "}
        {schedules[pace].slice(1).join(" → ")} days. Changes apply to future
        ratings. Existing review dates stay in place.
      </p>
      <div className={s.row}>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button className={s.primary}>Save plan</button>
      </div>
    </form>
  );
}
