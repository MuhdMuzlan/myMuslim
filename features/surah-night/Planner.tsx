import { useState } from "react";
import { chapterCatalog } from "@/lib/quran-data.json";
import { splitTurns, rangeText, myt } from "./model";
import s from "./Night.module.css";
export function Planner({
  create,
  busy,
}: {
  create: (data: object) => void;
  busy: boolean;
}) {
  const [chapter, pick] = useState(67),
    [ends, set] = useState(splitTurns(30, 6)),
    [later, plan] = useState(false);
  const max = chapterCatalog[chapter - 1].verseCount;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        create({
          chapter,
          ends,
          starts: later ? f.get("starts") : myt(),
          weekly: f.has("weekly"),
        });
      }}
    >
      <label>
        Surah
        <select
          value={chapter}
          onChange={(e) => {
            const id = Number(e.target.value);
            pick(id);
            set(splitTurns(chapterCatalog[id - 1].verseCount, ends.length));
          }}
        >
          {chapterCatalog.map((c) => (
            <option key={c.id} value={c.id}>
              {c.id}. {c.name} · {c.verseCount} ayat
            </option>
          ))}
        </select>
      </label>
      <label>
        Number of turns
        <select
          value={ends.length}
          onChange={(e) => set(splitTurns(max, Number(e.target.value)))}
        >
          {Array.from({ length: Math.min(max, 30) }, (_, i) => (
            <option key={i}>{i + 1}</option>
          ))}
        </select>
      </label>
      <details>
        <summary>Adjust turns · {max} ayat covered</summary>
        <small>Change an ending ayah to move the next starting point.</small>
        {ends.map((v, i) => {
          const first = (ends[i - 1] || 0) + 1;
          return (
            <label className={s.bound} key={i}>
              Part {i + 1} · {rangeText(first, v)}
              {i < ends.length - 1 && (
                <select
                  aria-label={"Last ayah of part " + (i + 1)}
                  value={v}
                  onChange={(e) =>
                    set(
                      ends.map((a, k) =>
                        i === k ? Number(e.target.value) : a,
                      ),
                    )
                  }
                >
                  {Array.from({ length: ends[i + 1] - first }, (_, j) => (
                    <option key={j}>{first + j}</option>
                  ))}
                </select>
              )}
            </label>
          );
        })}
      </details>
      <label>
        Start time
        <select
          value={later ? "later" : "now"}
          onChange={(e) => plan(e.target.value === "later")}
        >
          <option value="now">Start now</option>
          <option value="later">Schedule for later · MYT</option>
        </select>
      </label>
      {later && (
        <label>
          Date and time (MYT)
          <input type="datetime-local" name="starts" min={myt()} required />
        </label>
      )}
      <label className="checkline">
        <input type="checkbox" name="weekly" />
        Repeat weekly at this time
      </label>
      <small>
        Everyone in your circle can take a turn. A weekly session waits until
        all parts are finished before starting the next round.
      </small>
      <button className={s.main} disabled={busy}>
        {later ? "Schedule session" : "Start reading together"}
      </button>
    </form>
  );
}
