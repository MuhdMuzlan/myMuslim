"use client";
import Link from "next/link";
import { chapterCatalog } from "@/lib/quran-data.json";
import { useRef, useState } from "react";
import {
  BookOpen,
  Brain,
  GraduationCap,
  SlidersHorizontal,
  ChevronRight,
} from "lucide-react";
import { tracks, counts, dueCards, offset, passageProgress } from "./model";
import { useJournal } from "./useJournal";
import styles from "./DailyPlan.module.css";
export function DailyPlan() {
  const { journal, goals, setGoals } = useJournal();
  const dialog = useRef<HTMLDialogElement>(null);
  const due = dueCards(journal);
  const p = goals.passage,
    progress = passageProgress(journal, p);
  const [surah, setSurah] = useState(0);
  const [first, setFirst] = useState(1);
  const max = chapterCatalog[surah - 1]?.verseCount;
  const [opening, setOpening] = useState(0);
  const [chapter, verse] = (
    due[0] ??
    progress?.target ??
    journal.last ??
    ""
  ).split(":");
  const done = counts(journal);
  const labels = { read: "Ayat read", recall: "Hafazan", lessons: "Lessons" };
  const links = {
    read: "/read",
    recall:
      "/studio?mode=hafazan" +
      (chapter ? "&chapter=" + chapter + "&verse=" + verse : ""),
    lessons: "/learn",
  };
  const icons = { read: BookOpen, recall: Brain, lessons: GraduationCap };
  const week = { ...journal.history, [journal.day]: done };
  const active = Object.values(week).filter((row) =>
    tracks.some((k) => row[k] > 0),
  ).length;
  return (
    <article className={"box " + styles.plan}>
      <div className={styles.bar}>
        <h3>Daily goals</h3>
        <button
          onClick={() => {
            setSurah(p?.chapter ?? 0);
            setFirst(p?.first ?? 1);
            setOpening((v) => v + 1);
            dialog.current?.showModal();
          }}
        >
          <SlidersHorizontal size={16} />
          Edit goals
        </button>
      </div>
      <div className={styles.grid}>
        {tracks.map((k) => {
          const Icon = icons[k],
            goal = goals[k],
            met = goal > 0 && done[k] >= goal;
          return (
            <Link href={links[k]} key={k}>
              <span>
                <Icon size={18} />
                {labels[k]}
                <ChevronRight size={16} />
              </span>
              <strong>
                {done[k]}
                {goal > 0 && !met && " / " + goal}
                {k === "recall" && (
                  <span className={styles.practised}>practised</span>
                )}
              </strong>
              {met && <span className={styles.met}>✓ Goal met</span>}
              {goal > 0 && (
                <progress
                  aria-label={labels[k]}
                  max={goal}
                  value={Math.min(goal, done[k])}
                />
              )}
              <small
                className={
                  k === "recall" && due.length ? styles.due : undefined
                }
              >
                {k === "recall" && due.length
                  ? due.length + " due · Review " + due[0]
                  : !goal
                    ? "At your pace"
                    : done[k] >= goal
                      ? "Target · " + goal
                      : k === "read"
                        ? "Mark each ayah as read"
                        : k === "recall"
                          ? "Reveal and rate"
                          : "Study or review"}
              </small>
            </Link>
          );
        })}
      </div>
      <div className={styles.bar}>
        {p && progress && (
          <Link
            className={styles.passage}
            href={
              "/studio?mode=hafazan&chapter=" +
              p.chapter +
              "&verse=" +
              progress.target.split(":")[1]
            }
          >
            <span>
              Hafazan · {chapterCatalog[p.chapter - 1].name} {p.first}–{p.last}
              <small>
                {progress.ready} of {progress.ids.length} remembered ·{" "}
                {progress.ready === progress.ids.length
                  ? "Practise again"
                  : "Continue at " + progress.target}
              </small>
            </span>
            <ChevronRight size={18} />
          </Link>
        )}
        <details className={styles.history}>
          <summary>Last 7 days · {active} active</summary>
          <small>Malaysia time · Each ayah counts once per activity</small>
          <div className={styles.week}>
            {Array.from({ length: 7 }, (_, i) => {
              const day = offset(journal.day, i - 6),
                row = week[day];
              return (
                <div
                  key={day}
                  data-active={!!row && tracks.some((k) => row[k] > 0)}
                >
                  <strong>
                    {new Date(day).toLocaleDateString("en-GB", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </strong>
                  <span>
                    {row && tracks.some((k) => row[k] > 0)
                      ? row.read +
                        " read · " +
                        row.recall +
                        " practised · " +
                        row.lessons +
                        " lessons"
                      : "No activity"}
                  </span>
                </div>
              );
            })}
          </div>
        </details>
      </div>
      <dialog
        onCancel={(e) => e.currentTarget.querySelector("form")?.reset()}
        ref={dialog}
        aria-label="Daily learning goals"
      >
        <form
          key={opening}
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            setGoals({
              ...goals,
              read: Number(form.get("read")),
              recall: Number(form.get("recall")),
              lessons: Number(form.get("lessons")),
              passage: surah
                ? {
                    chapter: surah,
                    first: Number(form.get("first")),
                    last: Number(form.get("last")),
                  }
                : undefined,
            });
            dialog.current?.close();
          }}
        >
          <h3>Daily learning goals</h3>
          <p>
            Choose your pace. Set a goal to zero to track without a target. Each
            ayah or lesson counts once per activity per day, resetting at
            midnight in Malaysia.
          </p>
          {tracks.map((k) => (
            <label key={k}>
              {k === "recall"
                ? "Ayat to practise from memory"
                : k === "lessons"
                  ? "Lessons or reviews"
                  : "Ayat to read"}
              <input
                required
                type="number"
                min={0}
                max={k === "lessons" ? 4 : 6236}
                name={k}
                defaultValue={goals[k]}
              />
            </label>
          ))}
          <label className={styles.surah}>
            Hafazan passage
            <select
              value={surah}
              onChange={(e) => {
                setSurah(Number(e.target.value));
                setFirst(p?.chapter === Number(e.target.value) ? p.first : 1);
              }}
            >
              <option value={0}>Any surah</option>
              {chapterCatalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id}. {c.name}
                </option>
              ))}
            </select>
          </label>
          {surah > 0 && (
            <div key={surah}>
              <label>
                First ayah
                <input
                  name="first"
                  type="number"
                  min={1}
                  max={max}
                  required
                  defaultValue={p?.chapter === surah ? p.first : 1}
                  onChange={(e) => setFirst(Number(e.target.value))}
                />
              </label>
              <label>
                Last ayah
                <input
                  type="number"
                  name="last"
                  required
                  min={Math.max(1, first)}
                  max={max}
                  defaultValue={p?.chapter === surah ? p.last : max}
                />
              </label>
            </div>
          )}
          <div className={styles.bar}>
            <button
              type="button"
              className={styles.cancel}
              onClick={(e) => {
                e.currentTarget.form?.reset();
                dialog.current?.close();
              }}
            >
              Cancel
            </button>
            <button className="primary">Save goals</button>
          </div>
        </form>
      </dialog>
    </article>
  );
}
