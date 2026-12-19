"use client";
import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { SlidersHorizontal, ArrowRight } from "lucide-react";
import { useJournal } from "../goals/useJournal";
import { passageProgress, dailyRevision, dueCards } from "../goals/model";
import { chapterCatalog } from "@/lib/quran-data.json";
import { Planner } from "./revision/Planner";
import { Session } from "./revision/Session";
import { Progress } from "./progress/Progress";
import { Compare } from "./compare/Compare";
import { label, date } from "./ayah";
import s from "./Hafazan.module.css";

const tabs = ["Practice", "Mutasyabihat", "Progress"] as const;
export function Hafazan() {
  const { goals, setGoals, journal, update } = useJournal();
  const [tab, setTab] = useState<(typeof tabs)[number]>("Practice");
  const params = useSearchParams();
  const chapter = Number(params.get("chapter")),
    verse = Number(params.get("verse"));
  const [session, startSession] = useState<string[] | undefined>(() =>
    Number.isInteger(verse) &&
    verse > 0 &&
    chapterCatalog[chapter - 1]?.verseCount >= verse
      ? [chapter + ":" + verse]
      : undefined,
  );
  const [opening, setOpening] = useState(0);
  const planner = useRef<HTMLDialogElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const plan = passageProgress(journal, goals.passage);
  const daily = dailyRevision(journal, goals);
  const due = dueCards(journal);
  const next = Object.values(journal.cards)
    .map((c) => c.due)
    .sort()[0];
  const openPlan = () => {
    setOpening((n) => n + 1);
    planner.current?.showModal();
  };
  function start(ids: string[], direct = false) {
    skip(direct);
    startSession(ids.slice(0, 20));
    anchor.current?.scrollIntoView({ block: "start" });
  }
  const done = journal.recall.length;
  const p = goals.passage;
  const quick = daily.ids;
  const [recallOnly, skip] = useState(false);
  return (
    <div className={"page " + s.root}>
      <header className={s.row}>
        <h1>Hafazan</h1>
        {!session && (
          <button onClick={openPlan}>
            <SlidersHorizontal size={16} />
            Edit plan
          </button>
        )}
      </header>
      <div ref={anchor} className={s.anchor} />
      {session && (
        <Session
          ids={session}
          recallOnly={recallOnly}
          journal={journal}
          pace={goals.pace}
          update={update}
          finish={() => {
            startSession(undefined);
            if (params.has("chapter"))
              history.replaceState(null, "", "/hafazan");
            anchor.current?.scrollIntoView({ block: "start" });
          }}
        />
      )}
      <div hidden={!!session}>
        <div role="group" aria-label="Hafazan tools" className={s.tabs}>
          {tabs.map((t) => (
            <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === "Mutasyabihat" ? (
          <Compare
            start={start}
            seed={plan?.target ?? journal.last ?? "94:5"}
          />
        ) : tab === "Progress" ? (
          <Progress journal={journal} start={start} />
        ) : (
          <>
            <section className={s.hero}>
              <small>{date(journal.day)} · Malaysia time</small>
              <h2>
                {due.length
                  ? due.length + " due for review"
                  : goals.recall && done >= goals.recall
                    ? "Daily goal met"
                    : quick.length
                      ? "Today’s practice"
                      : "Reviews up to date"}
              </h2>
              <p>
                {done}
                {goals.recall ? " / " + goals.recall : ""} ayat practised today
              </p>
              {goals.recall > 0 && (
                <progress
                  value={Math.min(done, goals.recall)}
                  max={goals.recall}
                  aria-label="Daily Hafazan goal"
                />
              )}
              {quick.length ? (
                <>
                  <div className={s.breakdown}>
                    {[
                      [daily.fresh, "New"],
                      [daily.reviews, "Review"],
                      [daily.difficult, "Revisit"],
                    ].map(([n, title]) => (
                      <div key={title}>
                        <b>{n}</b>
                        {title}
                      </div>
                    ))}
                  </div>
                  <small>
                    {daily.extra ? "Optional extra review · " : ""}About{" "}
                    {daily.minutes} min · {label(quick[0])} first
                  </small>
                  <div className={s.row}>
                    <button onClick={() => start(quick)}>
                      Start guided
                      <ArrowRight size={17} />
                    </button>
                    <button
                      className={s.fast}
                      onClick={() => start(quick, true)}
                    >
                      Recall only
                    </button>
                  </div>
                  <details>
                    <summary>Today’s queue · {quick.length}</summary>
                    {quick.map((id) => (
                      <p key={id}>
                        {label(id)} ·{" "}
                        {!journal.cards[id]
                          ? "New"
                          : journal.cards[id].level === 0
                            ? "Revisit"
                            : "Due"}
                      </p>
                    ))}
                  </details>
                </>
              ) : (
                <>
                  {next && <p>Next review · {date(next)}</p>}
                  {journal.last && (
                    <button onClick={() => start([journal.last!])}>
                      Repeat {journal.last}
                    </button>
                  )}
                </>
              )}
            </section>
            <section className={s.panel}>
              <small>My passage · {goals.pace ?? "steady"} reviews</small>
              {p && plan ? (
                <>
                  <h2>
                    {chapterCatalog[p.chapter - 1].name} · {p.first}–{p.last}
                  </h2>
                  <progress
                    value={plan.ready}
                    max={plan.ids.length}
                    aria-label="Remembered in passage"
                  />
                  <p>
                    {plan.ready} of {plan.ids.length} remembered ·{" "}
                    {plan.due.length} due · {plan.fresh} new
                    {plan.assisted > 0 && " · " + plan.assisted + " with help"}
                  </p>
                  <div className={s.row}>
                    <button
                      onClick={() =>
                        start([
                          ...plan.due,
                          ...plan.ids.filter((id) => !journal.cards[id]),
                          ...plan.ids.filter(
                            (id) => journal.cards[id]?.due > journal.day,
                          ),
                        ])
                      }
                    >
                      Practise passage{plan.ids.length > 20 ? " · 20 ayat" : ""}
                    </button>
                    {plan.ids.length > 1 && (
                      <button
                        onClick={() => {
                          const shuffled = [...plan.ids];
                          for (let i = shuffled.length - 1; i > 0; i--) {
                            const j = Math.floor(Math.random() * (i + 1));
                            [shuffled[i], shuffled[j]] = [
                              shuffled[j],
                              shuffled[i],
                            ];
                          }
                          start(shuffled);
                        }}
                      >
                        Shuffle
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h2>
                    {goals.reviewsOnly
                      ? "Existing reviews only"
                      : "Choose your passage"}
                  </h2>
                  {!goals.reviewsOnly && (
                    <small>
                      Start with Al-Fatihah or set your own passage.
                    </small>
                  )}
                  <p>
                    Pick a surah and ayah range. Due reviews come first,
                    followed by new ayat up to your daily goal.
                  </p>
                  <button onClick={openPlan}>Choose passage</button>
                </>
              )}
            </section>
            {due.length > 0 && (
              <section className={s.panel}>
                <h2>Due now</h2>
                {due.slice(0, 5).map((id) => (
                  <div className={s.item} key={id}>
                    <span>{label(id)}</span>
                    <button onClick={() => start([id])}>Review {id}</button>
                  </div>
                ))}
                {due.length > 5 && (
                  <button onClick={() => setTab("Progress")}>
                    See all reviews
                  </button>
                )}
              </section>
            )}
          </>
        )}
      </div>
      {!session && (
        <Link href="/family-hafazan" style={{ marginBottom: 12 }}>
          Practise together · Family Hafazan
        </Link>
      )}
      <dialog ref={planner} aria-labelledby="plan-heading">
        <Planner
          key={opening}
          goals={goals}
          save={(next) => {
            setGoals(next);
            setTab("Practice");
            planner.current?.close();
          }}
          cancel={() => planner.current?.close()}
        />
      </dialog>
    </div>
  );
}
