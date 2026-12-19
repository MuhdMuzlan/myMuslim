"use client";
import { Mic } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useJournal } from "../goals/useJournal";
import { dueCards, grade, passageProgress } from "../goals/model";
import styles from "./Recall.module.css";
export function Recall({
  id,
  words,
  masked,
  reveal,
  go,
  next,
}: {
  id: string;
  words: { text: string }[];
  masked: boolean;
  reveal: (visible: boolean) => void;
  go: (id: string) => void;
  next?: string;
}) {
  const [hint, setHint] = useState(0);
  const { journal, goals, update } = useJournal();
  const card = journal.cards[id];
  const due = dueCards(journal);
  const plan = passageProgress(journal, goals.passage);
  const within = plan?.ids.includes(id);
  const another = due.find((key) => key !== id && !plan?.ids.includes(key));
  const count = journal.recall.length;
  const nextInPlan =
    plan?.due.find((key) => key !== id) ??
    plan?.ids.find((key) => key !== id && !journal.cards[key]);
  function rate(success: boolean) {
    update((j) => grade(j, id, success, goals.pace));
    setHint(0);
    reveal(false);
  }
  return (
    <div className={styles.recall}>
      <Link href="/hafazan" style={{ color: "var(--studio-gold)" }}>
        Revision plan &amp; similar ayat
      </Link>
      {masked && hint > 0 && (
        <p lang="ar" dir="rtl">
          {words
            .slice(0, hint)
            .map((w) => w.text)
            .join(" ")}{" "}
          …
        </p>
      )}
      <div className={styles.options}>
        <button
          type="button"
          className={styles.recordLink}
          onClick={() => {
            const control = document.getElementById("practice-record");
            control?.focus({ preventScroll: true });
            control?.scrollIntoView({ block: "center" });
          }}
        >
          <Mic size={16} /> Recording
        </button>
        {masked && hint < words.length - 1 && (
          <button onClick={() => setHint(hint + 1)}>
            {hint ? "Next word" : "First word"}
          </button>
        )}
        <button
          onClick={() => {
            setHint(0);
            reveal(masked);
          }}
        >
          {masked ? "Reveal ayah" : "Hide ayah"}
        </button>
        {!masked && (
          <>
            <button onClick={() => rate(false)}>Try again</button>
            <button onClick={() => rate(true)}>Remembered</button>
          </>
        )}
      </div>
      <div className={styles.progress} role="status">
        <strong>
          {count} {count === 1 ? "ayah" : "ayat"} practised today
        </strong>
        {goals.recall > 0 && (
          <span>
            {count >= goals.recall
              ? "Daily goal met"
              : "Daily goal · " + goals.recall}
          </span>
        )}
        <small>
          {card
            ? card.due <= journal.day
              ? "Try again · " + id + " needs review"
              : "Next review · " + card.due
            : "Reveal and rate your recall"}
        </small>
        {plan && (
          <div className={styles.passage}>
            <strong>
              {plan.ready} of {plan.ids.length} remembered in this passage
            </strong>
            <progress
              aria-label="Passage remembered"
              max={plan.ids.length}
              value={plan.ready}
            />
            <small>
              {plan.due.length} due for review · {plan.fresh} new
            </small>
          </div>
        )}
      </div>
      <div className={styles.options}>
        {nextInPlan && (
          <button onClick={() => go(nextInPlan)}>
            {plan?.due.includes(nextInPlan) ? "Review " : "Practise "}
            {nextInPlan}
          </button>
        )}
        {another && (
          <button onClick={() => go(another)}>Review {another}</button>
        )}
        {next &&
          (!within || plan?.ids.includes(next)) &&
          next !== another &&
          next !== nextInPlan && (
            <button onClick={() => go(next)}>Next ayah →</button>
          )}
      </div>
      {plan && (
        <label className={styles.jump}>
          Passage
          <select value={within ? id : ""} onChange={(e) => go(e.target.value)}>
            {!within && (
              <option value="" disabled>
                Choose ayah
              </option>
            )}
            {plan.ids.map((key) => (
              <option key={key} value={key}>
                {key} ·{" "}
                {!journal.cards[key]
                  ? "New"
                  : journal.cards[key].due <= journal.day
                    ? "Review due"
                    : journal.cards[key].level === 0
                      ? "With help"
                      : "Remembered"}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
