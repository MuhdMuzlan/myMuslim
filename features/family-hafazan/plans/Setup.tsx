import { useState } from "react";
import { chapterCatalog } from "@/lib/quran-data.json";
import {
  begin,
  initial,
  plans,
  modes,
  evenings,
  range,
  settings,
  type Settings,
  type Game,
  type Kind,
} from "./model";
import s from "../Family.module.css";
export function Setup({
  seed,
  current,
  save,
  cancel,
}: {
  seed: Settings;
  current?: Game;
  save: (g: Game) => void;
  cancel?: () => void;
}) {
  const [spec, set] = useState(seed);
  const [count, setCount] = useState(current?.players.length ?? 2);
  const [names, edit] = useState<string[]>(current?.players ?? []);
  const [error, warn] = useState("");
  const [confirm, ask] = useState(false);
  const [fields, fill] = useState({
    first: String(seed.first),
    last: String(seed.last),
    size: String(seed.size),
  });
  const max = chapterCatalog[spec.chapter - 1].verseCount;
  const parsed = settings.safeParse({
    ...spec,
    ...(spec.kind === "custom"
      ? {
          first: Number(fields.first),
          last: Number(fields.last),
          size: Number(fields.size),
        }
      : {}),
  });
  const days = parsed.success ? evenings(parsed.data) : [];
  return (
    <form
      className={s.card}
      onChange={() => {
        warn("");
        ask(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const players = Array.from(
          { length: count },
          (_, i) => names[i]?.trim() || "Reader " + (i + 1),
        );
        if (
          new Set(players.map((x) => x.toLowerCase())).size !== players.length
        )
          return warn("Give each reader a different nickname.");
        if (!parsed.success)
          return warn("Check your passage and evening length.");
        if (current && !confirm) return ask(true);
        save({ settings: parsed.data, players, day: 0, history: [] });
      }}
    >
      {!current &&
        seed === initial &&
        spec === seed &&
        count === 2 &&
        !names.length && (
          <div className={s.hero}>
            <small>Quick start · 2 readers</small>
            <h2>Al-Ikhlas together</h2>
            <p>
              Take turns reading four ayat. Start the three-surah plan with
              Reader 1 and Reader 2.
            </p>
            <button
              type="button"
              onClick={() =>
                save(
                  begin(
                    {
                      players: ["Reader 1", "Reader 2"],
                      settings: initial,
                      day: 0,
                      history: [],
                    },
                    "read",
                  ),
                )
              }
            >
              Start reading together
            </button>
          </div>
        )}
      <h2>Choose a family plan</h2>
      <div className={s.choices}>
        {(Object.keys(plans) as Kind[]).map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={spec.kind === kind}
            onClick={() => {
              set({ ...spec, kind });
              ask(false);
            }}
          >
            <strong>{plans[kind].name}</strong>
            <small>{plans[kind].description}</small>
          </button>
        ))}
      </div>
      {spec.kind === "custom" && (
        <>
          <label>
            Surah
            <select
              value={spec.chapter}
              onChange={(e) => {
                const chapter = Number(e.target.value);
                set({ ...spec, chapter });
                fill({
                  ...fields,
                  first: "1",
                  last: String(chapterCatalog[chapter - 1].verseCount),
                });
              }}
            >
              {chapterCatalog.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.id}. {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className={s.fields}>
            {(["first", "last", "size"] as const).map((k) => (
              <label key={k}>
                {k === "first"
                  ? "First ayah"
                  : k === "last"
                    ? "Last ayah"
                    : "Ayat per evening"}
                <input
                  required
                  type="number"
                  inputMode="numeric"
                  min={k === "last" ? Number(fields.first) || 1 : 1}
                  max={k === "size" ? 20 : max}
                  value={fields[k]}
                  onChange={(e) => fill({ ...fields, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
        </>
      )}
      <div className={s.fields}>
        <label>
          Activity
          <select
            value={spec.mode}
            onChange={(e) =>
              set({ ...spec, mode: e.target.value as Settings["mode"] })
            }
          >
            <option value="guided">Guided mix</option>
            {Object.entries(modes).map(([k, v]) => (
              <option value={k} key={k}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Readers
          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          >
            {[2, 3, 4, 5, 6].map((n) => (
              <option value={n} key={n}>
                {n} readers
              </option>
            ))}
          </select>
        </label>
      </div>
      <small>
        {spec.mode === "guided"
          ? "Rotate through reading relay, listen & echo and memory chain."
          : modes[spec.mode].guide}{" "}
        Short passages repeat so everyone gets a turn.
      </small>
      <details>
        <summary>Reader nicknames · optional</summary>
        <div className={s.fields}>
          {Array.from({ length: count }, (_, i) => (
            <label key={i}>
              Reader {i + 1}
              <input
                maxLength={22}
                value={names[i] ?? ""}
                autoComplete="off"
                placeholder={"Reader " + (i + 1)}
                onChange={(e) => {
                  const list = names.slice();
                  list[i] = e.target.value;
                  edit(list);
                }}
              />
            </label>
          ))}
        </div>
      </details>
      {days.length > 0 && (
        <details>
          <summary>
            {days.length} {days.length === 1 ? "evening" : "evenings"} · Preview
            plan
          </summary>
          <ol>
            {days.map((d, i) => (
              <li key={i}>
                {range(d)} · {modes[d.mode].name}
              </li>
            ))}
          </ol>
        </details>
      )}
      <small>
        One shared device. Anyone using this browser profile can see the family
        plan. Personal Hafazan and Tadarus totals stay separate.
      </small>
      {error && <p role="alert">{error}</p>}
      {confirm && (
        <p role="alert">
          Replacing this plan will clear its family progress and review list.
        </p>
      )}
      <div className={s.row}>
        {cancel && (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        )}
        <button className={s.primary}>
          {confirm
            ? "Replace family plan"
            : current
              ? "Review replacement"
              : "Create family plan"}
        </button>
      </div>
    </form>
  );
}
