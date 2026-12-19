import { useState, Fragment, useRef, useEffect } from "react";
import { loadArabic } from "@/lib/quran";
import { chapterCatalog } from "@/lib/quran-data.json";
import { useAyah, label } from "../ayah";
import { differences, closestWording } from "./differences";
import s from "../Hafazan.module.css";

const pairs = [
  ["94:5", "94:6", "The first word"],
  ["109:3", "109:4", "Similar openings"],
  ["81:1", "82:1", "Two beginnings"],
  ["55:14", "55:15", "Parallel phrases"],
  ["2:35", "7:19", "Adam and the Garden"],
  ["2:58", "7:161", "A change in order"],
];
export function Compare({
  start,
  seed,
}: {
  start: (ids: string[]) => void;
  seed: string;
}) {
  const [pair, setPair] = useState(pairs[0].slice(0, 2));
  const [custom, setCustom] = useState(false);
  const [finding, find] = useState(false);
  const [found, setFound] = useState(false);
  const [busy, wait] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const [hidden, hide] = useState(false);
  const [error, warn] = useState("");
  const a = useAyah(pair[0]),
    b = useAyah(pair[1]);
  const words = [a, b].map((x) => x.verse?.words.map((w) => w.text) ?? []);
  const masks = differences(words[0], words[1]);
  const changed = masks.some((row) => row.some(Boolean));
  function choose(ids: string[]) {
    warn("");
    setPair(ids);
    hide(false);
  }
  return (
    <section className={s.panel}>
      <h2>Similar ayat</h2>
      <p>Compare the highlighted words, then hide them and recite both ayat.</p>
      <label>
        Comparison
        <select
          value={finding ? "find" : custom ? "custom" : pair.join(",")}
          onChange={(e) => {
            pending.current?.abort();
            wait(false);
            warn("");
            find(e.target.value === "find");
            setFound(false);
            setCustom(e.target.value === "custom");
            if (e.target.value.includes(",")) choose(e.target.value.split(","));
          }}
        >
          {pairs.map(([a, b, reason]) => (
            <option key={a} value={a + "," + b}>
              {a} &amp; {b} · {reason}
            </option>
          ))}
          <option value="custom">Choose any two ayat</option>
          <option value="find">Find similar wording</option>
        </select>
      </label>
      {finding && (
        <>
          <form
            className={s.fields}
            onSubmit={async (e) => {
              e.preventDefault();
              const id = String(
                new FormData(e.currentTarget).get("source"),
              ).trim();
              const [c, v] = id.split(":").map(Number);
              if (
                !/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(id) ||
                !(chapterCatalog[c - 1]?.verseCount >= v)
              )
                return warn("Enter a valid reference, for example 94:5.");
              const req = new AbortController();
              pending.current = req;
              wait(true);
              warn("");
              try {
                const data = await loadArabic(c, req.signal);
                if (req.signal.aborted) return;
                const match = closestWording(
                  data.verses.map((verse) => verse.words.map((w) => w.text)),
                  v - 1,
                );
                if (match === undefined)
                  return warn(
                    "No close wording match found in this surah. Try another ayah or choose a pair.",
                  );
                choose([id, c + ":" + (match + 1)]);
                setFound(true);
              } catch {
                if (!req.signal.aborted)
                  warn(
                    "Unable to open this surah. Check your connection or use a download.",
                  );
              } finally {
                if (!req.signal.aborted) wait(false);
              }
            }}
          >
            <label>
              Starting ayah
              <input
                name="source"
                readOnly={busy}
                required
                defaultValue={seed}
                onChange={() => {
                  setFound(false);
                  warn("");
                }}
              />
            </label>
            <button disabled={busy}>
              {busy ? "Searching…" : "Find match"}
            </button>
          </form>
          <small>
            Looks for shared words in the same order within one surah. Exact
            repetitions are skipped. This checks wording only.
          </small>
        </>
      )}
      {custom && (
        <form
          className={s.fields}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const ids = ["left", "right"].map((k) => String(f.get(k)).trim());
            if (
              ids.some((id) => {
                const [c, v] = id.split(":").map(Number);
                return (
                  !/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(id) ||
                  !(chapterCatalog[c - 1]?.verseCount >= v)
                );
              })
            )
              return warn(
                "Enter an existing surah and ayah, for example 2:255.",
              );
            if (ids[0] === ids[1]) return warn("Choose two different ayat.");
            choose(ids);
          }}
        >
          <label>
            First ayah
            <input name="left" required defaultValue={pair[0]} />
          </label>
          <label>
            Second ayah
            <input name="right" required defaultValue={pair[1]} />
          </label>
          <button>Compare ayat</button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {busy || error || (finding && !found) ? null : a.failed || b.failed ? (
        <p role="alert">
          Could not load both ayat.{" "}
          <button
            onClick={() => {
              a.retry();
              b.retry();
            }}
          >
            Retry
          </button>
        </p>
      ) : !a.verse || !b.verse ? (
        <p role="status">Opening ayat…</p>
      ) : (
        <>
          <div className={s.pair}>
            {pair.map((id, k) => (
              <article key={id}>
                <strong>{label(id)}</strong>
                <p className={s.arabic} lang="ar" dir="rtl">
                  {words[k].map((w, i) => (
                    <Fragment key={i}>
                      {i > 0 && " "}
                      {masks[k][i] ? (
                        hidden ? (
                          <span aria-label="Hidden word" className={s.blank}>
                            •••
                          </span>
                        ) : (
                          <mark>{w}</mark>
                        )
                      ) : (
                        w
                      )}
                    </Fragment>
                  ))}
                </p>
                <button onClick={() => start([id])}>Practise {id}</button>
              </article>
            ))}
          </div>
          <small>
            {changed
              ? "Highlights compare word order and spelling, ignoring vowel and recitation marks."
              : "The words match when vowel and recitation marks are ignored."}
          </small>
          <div className={s.row}>
            {changed && (
              <button aria-pressed={hidden} onClick={() => hide(!hidden)}>
                {hidden ? "Show differences" : "Hide differences"}
              </button>
            )}
            <button className={s.primary} onClick={() => start(pair)}>
              Practise both
            </button>
          </div>
        </>
      )}
    </section>
  );
}
