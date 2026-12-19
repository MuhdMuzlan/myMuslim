import { useState, Fragment, useRef, useEffect } from "react";
import { loadArabic } from "@/lib/quran";
import { chapterCatalog } from "@/lib/quran-data.json";
import { useAyah, label } from "../ayah";
import { Recite } from "../revision/Recite";
import { useAccount } from "../../account/Session";
import { differences, closestWording, makeQuiz } from "./differences";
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
  const { profile } = useAccount();
  const storage = "myMuslim:mutasyabihat:" + (profile?.id ?? "guest");
  const [saved, keep] = useState<string[][]>([]);
  const [storageError, storageWarn] = useState(false);
  const [quiz, ask] = useState<ReturnType<typeof makeQuiz>>();
  const [sync, link] = useState(true);
  const panes = useRef<(HTMLParagraphElement | null)[]>([]);
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem(storage) ?? "[]");
      if (Array.isArray(list))
        keep(
          list.filter(
            (p) =>
              Array.isArray(p) &&
              p.length === 2 &&
              p[0] !== p[1] &&
              p.every((id) => {
                if (typeof id !== "string" || !/^\d+:\d+$/.test(id))
                  return false;
                const [c, n] = id.split(":").map(Number);
                return n >= 1 && chapterCatalog[c - 1]?.verseCount >= n;
              }),
          ),
        );
    } catch {
      storageWarn(true);
    }
  }, [storage]);
  function remember(ids: string[], remove = false) {
    const clean = saved.filter((p) => !p.every((id) => ids.includes(id)));
    const next = remove ? clean : [ids.slice(0, 2), ...clean];
    keep(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      storageWarn(true);
    }
  }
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
  const isSaved = saved.some((p) => p.every((id) => pair.includes(id)));
  if (quiz)
    return (
      <Quiz
        questions={quiz}
        save={remember}
        error={storageError}
        close={() => ask(undefined)}
        retry={(list) => ask(makeQuiz(list))}
        practise={start}
      />
    );
  return (
    <section className={s.panel}>
      <h2>Mutasyabihat · Similar ayat</h2>
      <div className={s.row}>
        <button className={s.primary} onClick={() => ask(makeQuiz(pairs))}>
          Mixed quiz · {pairs.length}
        </button>
        {saved.length > 0 && (
          <button onClick={() => ask(makeQuiz(saved))}>
            Quiz saved · {saved.length}
          </button>
        )}
      </div>
      {storageError && (
        <small role="alert">Saved pairs may only last this visit.</small>
      )}
      {saved.length > 0 && (
        <label>
          Saved pairs on this device
          <select
            value=""
            onChange={(e) => {
              pending.current?.abort();
              wait(false);
              find(false);
              setCustom(true);
              choose(saved[Number(e.target.value)]);
            }}
          >
            <option value="" disabled>
              Open saved pair
            </option>
            {saved.map((p, i) => (
              <option key={i} value={i}>
                {p.join(" & ")}
              </option>
            ))}
          </select>
        </label>
      )}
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
          key={pair.join(",")}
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
          <div className={s.row}>
            <button
              disabled={!isSaved && !changed}
              aria-pressed={isSaved}
              onClick={() => remember(pair, isSaved)}
            >
              {isSaved ? "Remove saved pair" : "Save pair"}
            </button>
            {changed && (
              <button aria-pressed={hidden} onClick={() => hide(!hidden)}>
                {hidden ? "Show differences" : "Hide differences"}
              </button>
            )}
          </div>
          <Recite ids={pair} />
          {Math.max(...words.map((w) => w.length)) > 15 && (
            <button aria-pressed={sync} onClick={() => link(!sync)}>
              Linked scrolling · {sync ? "On" : "Off"}
            </button>
          )}
          <div className={s.pair}>
            {pair.map((id, k) => (
              <article key={id}>
                <strong>{label(id)}</strong>
                <p
                  ref={(el) => {
                    panes.current[k] = el;
                  }}
                  className={s.arabic}
                  lang="ar"
                  dir="rtl"
                  tabIndex={0}
                  onScroll={(event) => {
                    const el = event.currentTarget,
                      other = panes.current[1 - k];
                    if (!sync || !other || el.scrollHeight <= el.clientHeight)
                      return;
                    const top =
                      (el.scrollTop / (el.scrollHeight - el.clientHeight)) *
                      (other.scrollHeight - other.clientHeight);
                    if (Math.abs(top - other.scrollTop) > 1)
                      other.scrollTop = top;
                  }}
                >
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
            <button disabled={!changed} onClick={() => ask(makeQuiz([pair]))}>
              Quiz this pair
            </button>
            <button className={s.primary} onClick={() => start(pair)}>
              Practise both
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function Quiz({
  questions,
  close,
  save,
  retry,
  practise,
  error,
}: {
  questions: ReturnType<typeof makeQuiz>;
  close: () => void;
  save: (ids: string[]) => void;
  retry: (pairs: string[][]) => void;
  practise: (ids: string[]) => void;
  error: boolean;
}) {
  const [at, next] = useState(0);
  const [picked, answer] = useState<number>();
  const [misses, miss] = useState<string[][]>([]);
  const question = questions[at];
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, [at]);
  return (
    <section ref={top} className={s.panel}>
      <div className={s.row}>
        <strong>Mutasyabihat quiz</strong>
        <button onClick={close}>Back to pairs</button>
      </div>
      {question ? (
        <>
          <small>
            Question {at + 1} of {questions.length} · Match the Arabic to its
            reference
          </small>
          <progress
            max={questions.length}
            value={at + (picked === undefined ? 0 : 1)}
            aria-label="Quiz progress"
          />
          <Question
            key={at}
            question={question}
            picked={picked}
            pick={(choice) => {
              if (picked !== undefined) return;
              answer(choice);
              if (choice !== question.answer) {
                save(question.pair);
                miss([...misses, question.pair]);
              }
            }}
          />
          {picked !== undefined && (
            <button
              className={s.primary}
              onClick={() => {
                answer(undefined);
                next(at + 1);
              }}
            >
              {at + 1 === questions.length ? "See results" : "Next question"}
            </button>
          )}
        </>
      ) : (
        <>
          <h2>
            {questions.length - misses.length} of {questions.length} correct
          </h2>
          <p>
            Quiz answers do not change your Hafazan ratings.{" "}
            {misses.length > 0 && "Pairs to revisit are saved on this device."}
          </p>
          {misses.length > 0 && (
            <>
              <button
                className={s.primary}
                onClick={() => {
                  next(0);
                  miss([]);
                  retry(misses);
                }}
              >
                Retry missed pairs
              </button>
              {misses.map((p) => (
                <button key={p.join()} onClick={() => practise(p)}>
                  Practise {p.join(" & ")}
                </button>
              ))}
            </>
          )}
          <button
            onClick={() => {
              next(0);
              miss([]);
              retry(questions.map((q) => q.pair));
            }}
          >
            Shuffle and retry
          </button>
        </>
      )}
      {error && (
        <p role="alert">
          Pair storage unavailable. Review these before leaving.
        </p>
      )}
    </section>
  );
}
function Question({
  question,
  picked,
  pick,
}: {
  question: ReturnType<typeof makeQuiz>[number];
  picked?: number;
  pick: (choice: number) => void;
}) {
  const { pair, answer } = question;
  const a = useAyah(pair[answer]),
    b = useAyah(pair[1 - answer]);
  if (a.failed || b.failed)
    return (
      <div role="alert">
        Could not load both ayat.{" "}
        <button
          onClick={() => {
            a.retry();
            b.retry();
          }}
        >
          Retry
        </button>
      </div>
    );
  if (!a.verse || !b.verse) return <p role="status">Opening question…</p>;
  const words = [a.verse, b.verse].map((v) => v.words.map((w) => w.text));
  const masks = differences(words[0], words[1]);
  const changed = masks.some((m) => m.some(Boolean));
  if (!changed)
    return (
      <p>
        The wording is identical for this comparison. Return to pairs and choose
        another example.
      </p>
    );
  return (
    <>
      <div className={s.prompt}>
        <p className={s.arabic} dir="rtl" lang="ar">
          {picked === undefined
            ? a.verse.arabic
            : words[0].map((word, i) => (
                <Fragment key={i}>
                  {" "}
                  {masks[0][i] ? <mark>{word}</mark> : word}
                </Fragment>
              ))}
        </p>
      </div>
      <div className={s.choices}>
        {pair.map((id, i) => (
          <button
            key={id}
            aria-pressed={picked === i}
            disabled={picked !== undefined}
            onClick={() => pick(i)}
          >
            {label(id)}
          </button>
        ))}
      </div>
      {picked !== undefined && (
        <>
          <strong role="status">
            {picked === answer ? "Correct" : "Saved for review"} ·{" "}
            {label(pair[answer])}
          </strong>
          <small>Compare with {label(pair[1 - answer])}</small>
          <p className={s.arabic} dir="rtl" lang="ar">
            {words[1].map((word, i) => (
              <Fragment key={i}>
                {" "}
                {masks[1][i] ? <mark>{word}</mark> : word}
              </Fragment>
            ))}
          </p>
          <Recite ids={[pair[answer], pair[1 - answer]]} />
        </>
      )}
    </>
  );
}
